import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  brands,
  categories,
  complaints,
  distributorListings,
  distributors,
  favorites,
  notifications,
  priceHistory,
  products,
  promotions,
  retailers,
  supplierOrders,
  supportTickets,
  users,
} from './src/db/schema.ts';
import {
  getAdminOverview,
  getCartForUser,
  getCatalogData,
  getDistributorDashboardData,
  getOrdersForRetailer,
  getRetailerRecommendationsAndQuickReorder,
  ORDER_STATUSES,
  OrderStatus,
  placeMultiSupplierCheckout,
  recordAuditLog,
  updateOrderStatus,
  upsertCartItem,
  createNotification,
} from './src/db/queries.ts';
import { AuthRequest, optionalAuth, requireAdmin, requireAuth } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.resolve(__dirname, 'uploads');
const uploadProductsDir = path.resolve(uploadsRoot, 'products');
fs.mkdirSync(uploadProductsDir, { recursive: true });

function sanitizeProductImageUrl(input: unknown, fallback = '/src/assets/images/product_grocery_staples_1795641211179.jpg'): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/products/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return fallback;
}

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));
app.use('/uploads', express.static(uploadsRoot));

// Health endpoint (no eager DB probes)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'all-mart-api' });
});

// Public catalog & comparison endpoints
app.get('/api/catalog', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const categorySlug = typeof req.query.category === 'string' ? req.query.category : undefined;
    const brandId = req.query.brandId ? Number(req.query.brandId) : undefined;
    const distributorId = req.query.distributorId ? Number(req.query.distributorId) : undefined;
    const availability = typeof req.query.availability === 'string' ? req.query.availability : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;

    const data = await getCatalogData({
      q,
      categorySlug,
      brandId: Number.isFinite(brandId) ? brandId : undefined,
      distributorId: Number.isFinite(distributorId) ? distributorId : undefined,
      availability,
      sort,
    });

    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load catalog.' });
  }
});

// Auth session & profile
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const [cart, myNotifications, smartData, verifiedDistRows] = await Promise.all([
      getCartForUser(user.id),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(20),
      getRetailerRecommendationsAndQuickReorder(user.id, req.retailer?.id ?? null),
      db
        .select({
          id: distributors.id,
          businessName: distributors.businessName,
          city: distributors.city,
          deliveryZones: distributors.deliveryZones,
          deliverySchedule: distributors.deliverySchedule,
          phone: distributors.phone,
        })
        .from(distributors)
        .where(eq(distributors.verificationStatus, 'verified'))
        .orderBy(asc(distributors.businessName)),
    ]);

    const assignedDistributor =
      req.retailer?.assignedDistributorId != null
        ? verifiedDistRows.find((d) => d.id === req.retailer!.assignedDistributorId) ?? null
        : null;

    res.json({
      user,
      retailer: req.retailer ?? null,
      distributor: req.distributor ?? null,
      verifiedDistributors: verifiedDistRows,
      assignedDistributor,
      cart,
      notifications: myNotifications,
      favorites: smartData.favorites,
      quickReorderItems: smartData.quickReorderItems,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load profile.' });
  }
});

async function resolveValidatedVerifiedDistributorId(rawId: unknown): Promise<number | null> {
  if (rawId === null || rawId === undefined || rawId === '') {
    return null;
  }
  const parsed = Number(rawId);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error('Invalid verified distributor selected.');
  }
  const [found] = await db
    .select({ id: distributors.id, verificationStatus: distributors.verificationStatus })
    .from(distributors)
    .where(eq(distributors.id, parsed))
    .limit(1);
  if (!found || found.verificationStatus !== 'verified') {
    throw new Error('Selected distributor must be an active verified distributor.');
  }
  return found.id;
}

// Retailer business registration / update
app.post('/api/retailer/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const {
      businessName,
      ownerName,
      gstin = '',
      addressLine = '',
      city = 'Bengaluru',
      zone = 'South Zone',
      pincode = '560001',
      phone = '',
      notificationPrefs,
      assignedDistributorId,
    } = req.body || {};

    if (!businessName || typeof businessName !== 'string' || !ownerName || typeof ownerName !== 'string') {
      return res.status(400).json({ error: 'Business name and owner name are required.' });
    }

    const hasAssignedField = Object.prototype.hasOwnProperty.call(req.body || {}, 'assignedDistributorId');
    let validatedDistributorId: number | null = null;
    if (hasAssignedField) {
      try {
        validatedDistributorId = await resolveValidatedVerifiedDistributorId(assignedDistributorId);
      } catch (err: any) {
        return res.status(400).json({ error: err.message });
      }
    }

    const existing = await db.select().from(retailers).where(eq(retailers.userId, user.id)).limit(1);
    let record;
    if (existing.length === 0) {
      const [inserted] = await db
        .insert(retailers)
        .values({
          userId: user.id,
          businessName: businessName.trim(),
          ownerName: ownerName.trim(),
          gstin: String(gstin).trim().toUpperCase(),
          verificationStatus: 'verified', // Instant pilot kirana onboarding; admin can review/revoke
          addressLine: String(addressLine).trim(),
          city: String(city).trim(),
          zone: String(zone).trim(),
          pincode: String(pincode).trim(),
          phone: String(phone).trim(),
          assignedDistributorId: hasAssignedField ? validatedDistributorId : null,
          notificationPrefs: notificationPrefs || {
            orderUpdates: true,
            promotions: true,
            emailAlerts: true,
          },
        })
        .returning();
      record = inserted;
      await recordAuditLog(user.id, 'RETAILER_REGISTERED', 'retailer', record.id, record.businessName);
    } else {
      const [updated] = await db
        .update(retailers)
        .set({
          businessName: businessName.trim(),
          ownerName: ownerName.trim(),
          gstin: String(gstin).trim().toUpperCase(),
          addressLine: String(addressLine).trim(),
          city: String(city).trim(),
          zone: String(zone).trim(),
          pincode: String(pincode).trim(),
          phone: String(phone).trim(),
          assignedDistributorId: hasAssignedField
            ? validatedDistributorId
            : existing[0].assignedDistributorId,
          notificationPrefs: notificationPrefs ?? existing[0].notificationPrefs,
        })
        .where(eq(retailers.id, existing[0].id))
        .returning();
      record = updated;
    }

    res.json({ retailer: record });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save retailer profile.' });
  }
});

// Quick update of retailer's assigned verified distributor (for automatic order routing)
app.patch('/api/retailer/assigned-distributor', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.retailer) {
      return res.status(400).json({ error: 'Complete retailer business registration before linking a distributor.' });
    }
    let validatedDistributorId: number | null = null;
    try {
      validatedDistributorId = await resolveValidatedVerifiedDistributorId(req.body?.assignedDistributorId);
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }

    const [updated] = await db
      .update(retailers)
      .set({ assignedDistributorId: validatedDistributorId })
      .where(eq(retailers.id, req.retailer.id))
      .returning();

    let assignedDistributor: {
      id: number;
      businessName: string;
      city: string;
      deliveryZones: string;
      deliverySchedule: string;
      phone: string;
    } | null = null;

    if (validatedDistributorId !== null) {
      const [dist] = await db
        .select({
          id: distributors.id,
          businessName: distributors.businessName,
          city: distributors.city,
          deliveryZones: distributors.deliveryZones,
          deliverySchedule: distributors.deliverySchedule,
          phone: distributors.phone,
        })
        .from(distributors)
        .where(eq(distributors.id, validatedDistributorId))
        .limit(1);
      assignedDistributor = dist ?? null;
    }

    await recordAuditLog(
      req.dbUser!.id,
      'RETAILER_ASSIGNED_DISTRIBUTOR',
      'retailer',
      updated.id,
      assignedDistributor ? `Linked to ${assignedDistributor.businessName}` : 'Cleared assigned distributor'
    );

    res.json({ retailer: updated, assignedDistributor });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update assigned verified distributor.' });
  }
});

// Distributor business registration / update
app.post('/api/distributor/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const {
      businessName,
      contactName,
      gstin = '',
      fssaiLicense = '',
      city = 'Bengaluru',
      deliveryZones = 'South Zone, Central Zone',
      deliverySchedule = 'Mon–Sat · Next Business Day',
      minOrderValuePaise = 50000,
      upiId = '',
      phone = '',
    } = req.body || {};

    if (!businessName || typeof businessName !== 'string' || !contactName || typeof contactName !== 'string') {
      return res.status(400).json({ error: 'Distributor business name and contact name are required.' });
    }

    const existing = await db.select().from(distributors).where(eq(distributors.userId, user.id)).limit(1);
    let record;
    if (existing.length === 0) {
      const initialVerification = 'verified';
      const [inserted] = await db
        .insert(distributors)
        .values({
          userId: user.id,
          businessName: businessName.trim(),
          contactName: contactName.trim(),
          gstin: String(gstin).trim().toUpperCase(),
          fssaiLicense: String(fssaiLicense).trim(),
          verificationStatus: initialVerification,
          city: String(city).trim(),
          deliveryZones: String(deliveryZones).trim(),
          deliverySchedule: String(deliverySchedule).trim(),
          minOrderValuePaise: Math.max(0, Number(minOrderValuePaise) || 0),
          upiId: String(upiId).trim(),
          phone: String(phone).trim(),
          isDemo: false,
        })
        .returning();
      record = inserted;

      if (user.role === 'retailer') {
        await db.update(users).set({ role: 'distributor' }).where(eq(users.id, user.id));
      }
      await recordAuditLog(user.id, 'DISTRIBUTOR_APPLIED', 'distributor', record.id, record.businessName);
    } else {
      const [updated] = await db
        .update(distributors)
        .set({
          businessName: businessName.trim(),
          contactName: contactName.trim(),
          gstin: String(gstin).trim().toUpperCase(),
          fssaiLicense: String(fssaiLicense).trim(),
          city: String(city).trim(),
          deliveryZones: String(deliveryZones).trim(),
          deliverySchedule: String(deliverySchedule).trim(),
          minOrderValuePaise: Math.max(0, Number(minOrderValuePaise) || 0),
          upiId: String(upiId).trim(),
          phone: String(phone).trim(),
        })
        .where(eq(distributors.id, existing[0].id))
        .returning();
      record = updated;
    }

    res.json({ distributor: record });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save distributor profile.' });
  }
});

// Cart endpoints
app.get('/api/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await getCartForUser(req.dbUser!.id);
    res.json(cart);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch cart.' });
  }
});

app.post('/api/cart/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const listingId = Number(req.body?.listingId);
    const quantity = Number(req.body?.quantity);
    const buyMode = req.body?.buyMode === 'case' ? 'case' : 'unit';
    if (!Number.isInteger(listingId) || listingId <= 0 || !Number.isInteger(quantity)) {
      return res.status(400).json({ error: 'Valid listingId and integer quantity are required.' });
    }
    const cart = await upsertCartItem(req.dbUser!.id, listingId, quantity, buyMode);
    res.json(cart);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Could not update cart.' });
  }
});

// Multi-supplier checkout
app.post('/api/checkout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    let retailer = req.retailer;
    if (!retailer) {
      return res.status(400).json({ error: 'Please complete your Retailer Business Profile before placing wholesale orders.' });
    }

    const paymentMethod = req.body?.paymentMethod;
    if (!['cod', 'upi', 'bank_transfer'].includes(paymentMethod)) {
      return res.status(400).json({ error: 'Select a valid payment method (COD, UPI, or Bank Transfer).' });
    }

    const deliveryAddress =
      typeof req.body?.deliveryAddress === 'string' && req.body.deliveryAddress.trim().length > 4
        ? req.body.deliveryAddress.trim()
        : `${retailer.addressLine || retailer.businessName}, ${retailer.zone}, ${retailer.city} ${retailer.pincode}`;

    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

    const result = await placeMultiSupplierCheckout({
      userId: user.id,
      retailerId: retailer.id,
      paymentMethod,
      deliveryAddress,
      notes,
    });

    res.status(201).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Checkout failed.' });
  }
});

// Retailer orders & repeat order
app.get('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.retailer) {
      return res.json({ orders: [] });
    }
    const orders = await getOrdersForRetailer(req.retailer.id);
    res.json({ orders });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load orders.' });
  }
});

app.post('/api/orders/:id/repeat', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.retailer) {
      return res.status(403).json({ error: 'Retailer profile required.' });
    }
    const orderId = Number(req.params.id);
    const orders = await getOrdersForRetailer(req.retailer.id);
    const target = orders.find((o) => o.id === orderId);
    if (!target) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    for (const item of target.items) {
      try {
        const mode = item.buyModeSnapshot === 'case' ? 'case' : 'unit';
        await upsertCartItem(req.dbUser!.id, item.listingId, item.quantity, mode);
      } catch {
        // Skip items that are out of stock
      }
    }
    const cart = await getCartForUser(req.dbUser!.id);
    res.json({ cart });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Could not repeat order.' });
  }
});

app.patch('/api/orders/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const status = req.body?.status as OrderStatus;
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    await updateOrderStatus({
      orderId,
      actorUserId: req.dbUser!.id,
      actorRole: req.dbUser!.role,
      actorRetailerId: req.retailer?.id ?? null,
      actorDistributorId: req.distributor?.id ?? null,
      status,
      note: typeof req.body?.note === 'string' ? req.body.note.trim() : undefined,
      rejectionReason: typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : undefined,
      deliveryNotes: typeof req.body?.deliveryNotes === 'string' ? req.body.deliveryNotes.trim() : undefined,
      deliveryContact: typeof req.body?.deliveryContact === 'string' ? req.body.deliveryContact.trim() : undefined,
      deliveryEstimate: typeof req.body?.deliveryEstimate === 'string' ? req.body.deliveryEstimate.trim() : undefined,
    });

    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to update order status.' });
  }
});

app.patch('/api/orders/:id/payment', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const { paymentStatus, paymentReference = '' } = req.body || {};
    if (!['pending', 'verified', 'refunded'].includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }

    const [order] = await db.select().from(supplierOrders).where(eq(supplierOrders.id, orderId)).limit(1);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const isAdmin = req.dbUser!.role === 'admin';
    const isOwnerDist = req.distributor && order.distributorId === req.distributor.id;
    if (!isAdmin && !isOwnerDist) {
      return res.status(403).json({ error: 'Only the fulfilling distributor or admin can verify payment records.' });
    }

    await db
      .update(supplierOrders)
      .set({
        paymentStatus,
        paymentReference: String(paymentReference).trim(),
        updatedAt: new Date(),
      })
      .where(eq(supplierOrders.id, orderId));

    // If delivered + payment verified, mark commission earned
    if (order.status === 'Delivered' && paymentStatus === 'verified') {
      const { commissionRecords } = await import('./src/db/schema.ts');
      await db
        .update(commissionRecords)
        .set({ status: 'earned' })
        .where(eq(commissionRecords.supplierOrderId, orderId));
    }

    await recordAuditLog(req.dbUser!.id, 'PAYMENT_RECORD_UPDATED', 'supplier_order', orderId, `${paymentStatus} (${paymentReference})`);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update payment status.' });
  }
});

// Favorites toggle
app.post('/api/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { targetType, targetId } = req.body || {};
    if (!['product', 'brand', 'distributor'].includes(targetType) || !Number.isInteger(Number(targetId))) {
      return res.status(400).json({ error: 'Valid targetType and targetId required.' });
    }
    const userId = req.dbUser!.id;
    const tid = Number(targetId);

    const existing = await db
      .select()
      .from(favorites)
      .where(
        and(
          eq(favorites.userId, userId),
          eq(favorites.targetType, targetType),
          eq(favorites.targetId, tid)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db.delete(favorites).where(eq(favorites.id, existing[0].id));
    } else {
      await db.insert(favorites).values({ userId, targetType, targetId: tid });
    }

    const allFavs = await db.select().from(favorites).where(eq(favorites.userId, userId));
    res.json({ favorites: allFavs });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update favorites.' });
  }
});

// Complaints & Support
app.get('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.retailer) return res.json({ complaints: [] });
    const rows = await db
      .select({
        complaint: complaints,
        order: supplierOrders,
        distributor: distributors,
      })
      .from(complaints)
      .innerJoin(supplierOrders, eq(complaints.supplierOrderId, supplierOrders.id))
      .innerJoin(distributors, eq(complaints.distributorId, distributors.id))
      .where(eq(complaints.retailerId, req.retailer.id))
      .orderBy(desc(complaints.createdAt));

    res.json({
      complaints: rows.map((r) => ({
        ...r.complaint,
        orderNumber: r.order.orderNumber,
        distributorName: r.distributor.businessName,
      })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch support requests.' });
  }
});

app.post('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.retailer) {
      return res.status(400).json({ error: 'Retailer profile required to file an order complaint.' });
    }
    const { supplierOrderId, issueType, description } = req.body || {};
    const orderId = Number(supplierOrderId);
    if (!Number.isInteger(orderId) || !issueType || !description || typeof description !== 'string') {
      return res.status(400).json({ error: 'Order, issue type, and description are required.' });
    }

    const [order] = await db
      .select()
      .from(supplierOrders)
      .where(and(eq(supplierOrders.id, orderId), eq(supplierOrders.retailerId, req.retailer.id)))
      .limit(1);

    if (!order) {
      return res.status(404).json({ error: 'Order not found for your account.' });
    }

    const [created] = await db
      .insert(complaints)
      .values({
        supplierOrderId: order.id,
        retailerId: req.retailer.id,
        distributorId: order.distributorId,
        issueType: String(issueType),
        description: description.trim(),
        status: 'open',
      })
      .returning();

    const [dist] = await db.select().from(distributors).where(eq(distributors.id, order.distributorId)).limit(1);
    if (dist) {
      await createNotification({
        userId: dist.userId,
        eventType: 'complaint',
        title: `Support Ticket on ${order.orderNumber}`,
        body: `Issue reported: ${issueType}`,
        relatedOrderId: order.id,
      });
    }

    res.status(201).json({ complaint: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit complaint.' });
  }
});

// Notifications mark read
app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to mark notifications read.' });
  }
});

// Secure product image upload for distributors & admins
app.post('/api/uploads/product-image', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor && req.dbUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Only registered distributors or admins can upload product photos.' });
    }
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Image payload is required.' });
    }
    const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      return res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are supported.' });
    }

    const mime = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image size must be between 1 byte and 2 MB.' });
    }

    // Verify magic bytes
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isWebp =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isPng && !isJpeg && !isWebp) {
      return res.status(400).json({ error: 'Invalid image file signature.' });
    }

    const ext = mime.includes('png') && isPng ? '.png' : mime.includes('webp') && isWebp ? '.webp' : '.jpg';
    const filename = `${crypto.randomUUID()}${ext}`;
    const resolvedPath = path.resolve(uploadProductsDir, filename);
    if (!resolvedPath.startsWith(uploadProductsDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid file destination.' });
    }

    await fs.promises.writeFile(resolvedPath, buffer);
    res.status(201).json({ url: `/uploads/products/${filename}` });
  } catch (error: any) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to store uploaded product photo.' });
  }
});

// Distributor portal endpoints
app.get('/api/distributor/central-catalog', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const [allProducts, allBrandRows, allCategories] = await Promise.all([
      db
        .select({ product: products, brand: brands, category: categories })
        .from(products)
        .innerJoin(brands, eq(products.brandId, brands.id))
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(eq(products.isActive, true))
        .orderBy(asc(products.name)),
      db
        .select({
          brand: brands,
          categoryName: categories.name,
          categorySlug: categories.slug,
        })
        .from(brands)
        .leftJoin(categories, eq(brands.categoryId, categories.id))
        .where(eq(brands.isActive, true))
        .orderBy(asc(brands.name)),
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.displayOrder)),
    ]);

    res.json({
      products: allProducts.map((r) => ({
        ...r.product,
        brandName: r.brand.name,
        categoryName: r.category.name,
      })),
      brands: allBrandRows.map((b) => ({
        ...b.brand,
        categoryName: b.categoryName ?? null,
        categorySlug: b.categorySlug ?? null,
      })),
      categories: allCategories,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load central catalog.' });
  }
});

app.get('/api/distributor/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor) {
      return res.status(404).json({ error: 'No distributor profile linked to this account yet.' });
    }
    const data = await getDistributorDashboardData(req.distributor.id);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load distributor dashboard.' });
  }
});

app.post('/api/distributor/listings', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor) {
      return res.status(403).json({ error: 'Register a distributor business profile first.' });
    }
    const {
      mode = 'existing',
      productId,
      wholesalePricePaise,
      moq = 1,
      stockQty = 0,
      deliveryEstimateDays = 2,
      deliveryChargePaise = 0,
      gstPercent = 5,
      caseEnabled = false,
      unitsPerCase = 12,
      casePricePaise = 0,
      caseMoq = 1,
      customImageUrl = '',
      // Fields for creating a new product + listing
      productName,
      brandId,
      newBrandName,
      newBrandLogoUrl = '',
      categoryId,
      sku,
      barcode = '',
      packagingSize,
      unit = 'pack',
      mrpPaise,
      description = '',
      imageUrl = '',
    } = req.body || {};

    const price = Number(wholesalePricePaise);
    const minQty = Math.max(1, Number(moq) || 1);
    const stock = Math.max(0, Number(stockQty) || 0);
    const isCaseEnabled = Boolean(caseEnabled);
    const resolvedUnitsPerCase = isCaseEnabled ? Math.max(2, Math.round(Number(unitsPerCase) || 12)) : 1;
    const resolvedCaseMoq = Math.max(1, Math.round(Number(caseMoq) || 1));
    const resolvedCasePrice = isCaseEnabled
      ? Math.max(1, Math.round(Number(casePricePaise) || price * resolvedUnitsPerCase))
      : 0;

    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'Positive wholesale price is required.' });
    }

    const availStatus = stock === 0 ? 'out_of_stock' : stock <= 25 ? 'low_stock' : 'available';
    const cleanCustomImg = customImageUrl ? sanitizeProductImageUrl(customImageUrl, '') : '';

    let pid = Number(productId);

    if (mode === 'new_product') {
      if (!productName || !sku || !packagingSize || !categoryId || !mrpPaise) {
        return res.status(400).json({
          error: 'Product name, SKU, packaging size, category, and MRP are required for a new product.',
        });
      }

      const finalImageUrl = sanitizeProductImageUrl(imageUrl || customImageUrl);
      const cleanBrandLogo = newBrandLogoUrl ? sanitizeProductImageUrl(newBrandLogoUrl, '') : '';

      pid = await db.transaction(async (tx) => {
        let resolvedBrandId = Number(brandId);
        if (newBrandName && typeof newBrandName === 'string' && newBrandName.trim()) {
          const bName = newBrandName.trim();
          const bSlug = bName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          const existingBrand = await tx.select().from(brands).where(eq(brands.slug, bSlug)).limit(1);
          if (existingBrand.length > 0) {
            resolvedBrandId = existingBrand[0].id;
            if (cleanBrandLogo && !existingBrand[0].logoUrl) {
              await tx.update(brands).set({ logoUrl: cleanBrandLogo }).where(eq(brands.id, resolvedBrandId));
            }
          } else {
            const [createdBrand] = await tx
              .insert(brands)
              .values({
                name: bName,
                slug: bSlug,
                country: 'India',
                categoryId: Number.isInteger(Number(categoryId)) && Number(categoryId) > 0 ? Number(categoryId) : null,
                logoUrl: cleanBrandLogo,
              })
              .returning();
            resolvedBrandId = createdBrand.id;
          }
        }

        if (!Number.isInteger(resolvedBrandId) || resolvedBrandId <= 0) {
          throw new Error('Please select or enter a valid company / brand.');
        }

        const [createdProd] = await tx
          .insert(products)
          .values({
            brandId: resolvedBrandId,
            categoryId: Number(categoryId),
            name: String(productName).trim(),
            sku: String(sku).trim().toUpperCase(),
            barcode: String(barcode).trim(),
            packagingSize: String(packagingSize).trim(),
            unit: String(unit).trim() || 'pack',
            mrpPaise: Math.max(100, Math.round(Number(mrpPaise))),
            imageUrl: finalImageUrl,
            description: String(description).trim(),
            isDemo: false,
          })
          .returning();

        return createdProd.id;
      });
    } else if (!Number.isInteger(pid) || pid <= 0) {
      return res.status(400).json({ error: 'Valid central product is required.' });
    }

    const existing = await db
      .select()
      .from(distributorListings)
      .where(
        and(
          eq(distributorListings.productId, pid),
          eq(distributorListings.distributorId, req.distributor.id)
        )
      )
      .limit(1);

    let listing;
    if (existing.length > 0) {
      const oldPrice = existing[0].wholesalePricePaise;
      const [updated] = await db
        .update(distributorListings)
        .set({
          wholesalePricePaise: Math.round(price),
          moq: minQty,
          stockQty: stock,
          availabilityStatus: availStatus,
          deliveryEstimateDays: Math.max(1, Number(deliveryEstimateDays) || 2),
          deliveryChargePaise: Math.max(0, Number(deliveryChargePaise) || 0),
          gstPercent: Number(gstPercent) || 5,
          caseEnabled: isCaseEnabled,
          unitsPerCase: resolvedUnitsPerCase,
          casePricePaise: resolvedCasePrice,
          caseMoq: resolvedCaseMoq,
          customImageUrl: cleanCustomImg || existing[0].customImageUrl,
          isActive: true,
          updatedAt: new Date(),
        })
        .where(eq(distributorListings.id, existing[0].id))
        .returning();
      listing = updated;
      if (oldPrice !== Math.round(price)) {
        await db.insert(priceHistory).values({
          listingId: listing.id,
          oldPricePaise: oldPrice,
          newPricePaise: Math.round(price),
        });
      }
    } else {
      const [inserted] = await db
        .insert(distributorListings)
        .values({
          productId: pid,
          distributorId: req.distributor.id,
          wholesalePricePaise: Math.round(price),
          moq: minQty,
          stockQty: stock,
          availabilityStatus: availStatus,
          deliveryEstimateDays: Math.max(1, Number(deliveryEstimateDays) || 2),
          deliveryChargePaise: Math.max(0, Number(deliveryChargePaise) || 0),
          gstPercent: Number(gstPercent) || 5,
          caseEnabled: isCaseEnabled,
          unitsPerCase: resolvedUnitsPerCase,
          casePricePaise: resolvedCasePrice,
          caseMoq: resolvedCaseMoq,
          customImageUrl: cleanCustomImg,
          isActive: true,
        })
        .returning();
      listing = inserted;
    }

    await recordAuditLog(
      req.dbUser!.id,
      mode === 'new_product' ? 'DISTRIBUTOR_CREATED_PRODUCT_LISTING' : 'DISTRIBUTOR_SAVED_LISTING',
      'distributor_listing',
      listing.id,
      `Product #${pid}`
    );

    res.status(201).json({ listing });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to save distributor listing.' });
  }
});

app.patch('/api/distributor/listings/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor && req.dbUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Distributor profile required.' });
    }
    const listingId = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(distributorListings)
      .where(
        req.distributor
          ? and(eq(distributorListings.id, listingId), eq(distributorListings.distributorId, req.distributor.id))
          : eq(distributorListings.id, listingId)
      )
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found.' });
    }

    const nextPrice = req.body?.wholesalePricePaise !== undefined ? Math.max(1, Math.round(Number(req.body.wholesalePricePaise))) : existing.wholesalePricePaise;
    const nextStock = req.body?.stockQty !== undefined ? Math.max(0, Number(req.body.stockQty)) : existing.stockQty;
    const nextMoq = req.body?.moq !== undefined ? Math.max(1, Number(req.body.moq)) : existing.moq;
    const nextDeliveryDays = req.body?.deliveryEstimateDays !== undefined ? Math.max(1, Number(req.body.deliveryEstimateDays)) : existing.deliveryEstimateDays;
    const nextDeliveryCharge = req.body?.deliveryChargePaise !== undefined ? Math.max(0, Math.round(Number(req.body.deliveryChargePaise))) : existing.deliveryChargePaise;
    const nextGst = req.body?.gstPercent !== undefined ? Math.max(0, Number(req.body.gstPercent)) : existing.gstPercent;
    const nextCustomImg = req.body?.customImageUrl !== undefined ? sanitizeProductImageUrl(req.body.customImageUrl, '') : existing.customImageUrl;
    const nextActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive;
    const nextAvail = nextStock === 0 ? 'out_of_stock' : nextStock <= 25 ? 'low_stock' : 'available';

    const nextCaseEnabled = req.body?.caseEnabled !== undefined ? Boolean(req.body.caseEnabled) : existing.caseEnabled;
    const nextUnitsPerCase = nextCaseEnabled
      ? Math.max(2, Math.round(Number(req.body?.unitsPerCase ?? existing.unitsPerCase) || 12))
      : existing.unitsPerCase;
    const nextCaseMoq = req.body?.caseMoq !== undefined ? Math.max(1, Math.round(Number(req.body.caseMoq) || 1)) : existing.caseMoq;
    const nextCasePrice = nextCaseEnabled
      ? Math.max(
          1,
          Math.round(
            Number(req.body?.casePricePaise !== undefined ? req.body.casePricePaise : existing.casePricePaise) ||
              nextPrice * nextUnitsPerCase
          )
        )
      : 0;

    const [updated] = await db
      .update(distributorListings)
      .set({
        wholesalePricePaise: nextPrice,
        stockQty: nextStock,
        moq: nextMoq,
        deliveryEstimateDays: nextDeliveryDays,
        deliveryChargePaise: nextDeliveryCharge,
        gstPercent: nextGst,
        caseEnabled: nextCaseEnabled,
        unitsPerCase: nextUnitsPerCase,
        casePricePaise: nextCasePrice,
        caseMoq: nextCaseMoq,
        customImageUrl: nextCustomImg,
        isActive: nextActive,
        availabilityStatus: nextAvail,
        updatedAt: new Date(),
      })
      .where(eq(distributorListings.id, listingId))
      .returning();

    // Update central product fields if admin or sole distributor on this product
    const hasProductEdits =
      req.body?.productName !== undefined ||
      req.body?.packagingSize !== undefined ||
      req.body?.unit !== undefined ||
      req.body?.mrpPaise !== undefined ||
      req.body?.brandId !== undefined ||
      req.body?.categoryId !== undefined ||
      req.body?.description !== undefined;

    if (hasProductEdits) {
      const otherListings = await db
        .select({ id: distributorListings.id })
        .from(distributorListings)
        .where(
          and(
            eq(distributorListings.productId, existing.productId),
            ne(distributorListings.id, listingId)
          )
        )
        .limit(1);

      if (req.dbUser!.role === 'admin' || otherListings.length === 0) {
        const prodUpdate: Partial<typeof products.$inferInsert> = {};
        if (typeof req.body?.productName === 'string' && req.body.productName.trim()) {
          prodUpdate.name = req.body.productName.trim();
        }
        if (typeof req.body?.packagingSize === 'string' && req.body.packagingSize.trim()) {
          prodUpdate.packagingSize = req.body.packagingSize.trim();
        }
        if (typeof req.body?.unit === 'string' && req.body.unit.trim()) {
          prodUpdate.unit = req.body.unit.trim();
        }
        if (req.body?.mrpPaise !== undefined && Number.isFinite(Number(req.body.mrpPaise))) {
          prodUpdate.mrpPaise = Math.max(100, Math.round(Number(req.body.mrpPaise)));
        }
        if (req.body?.brandId !== undefined && Number.isInteger(Number(req.body.brandId))) {
          prodUpdate.brandId = Number(req.body.brandId);
        }
        if (req.body?.categoryId !== undefined && Number.isInteger(Number(req.body.categoryId))) {
          prodUpdate.categoryId = Number(req.body.categoryId);
        }
        if (typeof req.body?.description === 'string') {
          prodUpdate.description = req.body.description.trim();
        }
        if (nextCustomImg) {
          prodUpdate.imageUrl = nextCustomImg;
        }
        if (Object.keys(prodUpdate).length > 0) {
          await db.update(products).set(prodUpdate).where(eq(products.id, existing.productId));
        }
      }
    }

    if (nextPrice !== existing.wholesalePricePaise) {
      await db.insert(priceHistory).values({
        listingId,
        oldPricePaise: existing.wholesalePricePaise,
        newPricePaise: nextPrice,
      });
    }

    res.json({ listing: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update listing.' });
  }
});

// Company (Brand) & Category management with logo upload/editing for distributors & admins
app.post('/api/companies', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor && req.dbUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Only registered distributors or admins can manage companies.' });
    }
    const {
      name,
      country = 'India',
      categoryId,
      newCategoryName = '',
      logoUrl = '',
      description = '',
    } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Company name is required.' });
    }

    let resolvedCategoryId: number | null =
      categoryId !== undefined && categoryId !== null && categoryId !== '' && Number.isInteger(Number(categoryId)) && Number(categoryId) > 0
        ? Number(categoryId)
        : null;

    if (typeof newCategoryName === 'string' && newCategoryName.trim()) {
      const cName = newCategoryName.trim();
      const cSlug = cName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const existingCat = await db.select().from(categories).where(eq(categories.slug, cSlug)).limit(1);
      if (existingCat.length > 0) {
        resolvedCategoryId = existingCat[0].id;
      } else {
        const [createdCat] = await db
          .insert(categories)
          .values({ name: cName, slug: cSlug, description: '', displayOrder: 50 })
          .returning();
        resolvedCategoryId = createdCat.id;
      }
    }

    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const cleanLogo = logoUrl ? sanitizeProductImageUrl(logoUrl, '') : '';
    const [created] = await db
      .insert(brands)
      .values({
        name: name.trim(),
        slug,
        country: String(country).trim() || 'India',
        categoryId: resolvedCategoryId,
        logoUrl: cleanLogo,
        description: String(description).trim(),
      })
      .returning();
    await recordAuditLog(req.dbUser!.id, 'COMPANY_CREATED', 'brand', created.id, created.name);
    res.status(201).json({ company: created });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to create company.' });
  }
});

app.patch('/api/companies/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor && req.dbUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Only registered distributors or admins can edit companies.' });
    }
    const id = Number(req.params.id);
    const [existing] = await db.select().from(brands).where(eq(brands.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Company not found.' });

    const updateSet: Partial<typeof brands.$inferInsert> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      updateSet.name = req.body.name.trim();
      updateSet.slug = req.body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    }
    if (typeof req.body?.country === 'string' && req.body.country.trim()) {
      updateSet.country = req.body.country.trim();
    }
    if (typeof req.body?.newCategoryName === 'string' && req.body.newCategoryName.trim()) {
      const cName = req.body.newCategoryName.trim();
      const cSlug = cName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const existingCat = await db.select().from(categories).where(eq(categories.slug, cSlug)).limit(1);
      if (existingCat.length > 0) {
        updateSet.categoryId = existingCat[0].id;
      } else {
        const [createdCat] = await db
          .insert(categories)
          .values({ name: cName, slug: cSlug, description: '', displayOrder: 50 })
          .returning();
        updateSet.categoryId = createdCat.id;
      }
    } else if (req.body?.categoryId !== undefined) {
      updateSet.categoryId =
        req.body.categoryId === '' || req.body.categoryId === null
          ? null
          : Number.isInteger(Number(req.body.categoryId)) && Number(req.body.categoryId) > 0
          ? Number(req.body.categoryId)
          : existing.categoryId;
    }
    if (req.body?.logoUrl !== undefined) {
      updateSet.logoUrl = req.body.logoUrl ? sanitizeProductImageUrl(req.body.logoUrl, '') : '';
    }
    if (typeof req.body?.description === 'string') {
      updateSet.description = req.body.description.trim();
    }
    if (req.body?.isActive !== undefined) {
      updateSet.isActive = Boolean(req.body.isActive);
    }

    const [updated] = await db.update(brands).set(updateSet).where(eq(brands.id, id)).returning();
    await recordAuditLog(req.dbUser!.id, 'COMPANY_UPDATED', 'brand', id, updated.name);
    res.json({ company: updated });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to update company.' });
  }
});

app.post('/api/categories', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor && req.dbUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Only registered distributors or admins can manage categories.' });
    }
    const { name, description = '', imageUrl = '' } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Category name is required.' });
    }
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const cleanImg = imageUrl ? sanitizeProductImageUrl(imageUrl, '') : '';
    const [created] = await db
      .insert(categories)
      .values({
        name: name.trim(),
        slug,
        description: String(description).trim(),
        imageUrl: cleanImg,
        displayOrder: 50,
      })
      .returning();
    await recordAuditLog(req.dbUser!.id, 'CATEGORY_CREATED', 'category', created.id, created.name);
    res.status(201).json({ category: created });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to create category.' });
  }
});

app.patch('/api/categories/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor && req.dbUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Only registered distributors or admins can edit categories.' });
    }
    const id = Number(req.params.id);
    const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Category not found.' });

    const updateSet: Partial<typeof categories.$inferInsert> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      updateSet.name = req.body.name.trim();
      updateSet.slug = req.body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    }
    if (typeof req.body?.description === 'string') {
      updateSet.description = req.body.description.trim();
    }
    if (req.body?.imageUrl !== undefined) {
      updateSet.imageUrl = req.body.imageUrl ? sanitizeProductImageUrl(req.body.imageUrl, '') : '';
    }
    if (req.body?.isActive !== undefined) {
      updateSet.isActive = Boolean(req.body.isActive);
    }

    const [updated] = await db.update(categories).set(updateSet).where(eq(categories.id, id)).returning();
    await recordAuditLog(req.dbUser!.id, 'CATEGORY_UPDATED', 'category', id, updated.name);
    res.json({ category: updated });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to update category.' });
  }
});

// Support Tickets endpoints
app.get('/api/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        ticket: supportTickets,
        orderNumber: supplierOrders.orderNumber,
      })
      .from(supportTickets)
      .leftJoin(supplierOrders, eq(supportTickets.supplierOrderId, supplierOrders.id))
      .where(eq(supportTickets.userId, req.dbUser!.id))
      .orderBy(desc(supportTickets.createdAt));

    res.json({
      tickets: rows.map((r) => ({
        ...r.ticket,
        orderNumber: r.orderNumber ?? null,
      })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load support tickets.' });
  }
});

app.post('/api/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { subject, category = 'general', message, contactPhone = '', supplierOrderId } = req.body || {};
    if (!subject || typeof subject !== 'string' || !subject.trim() || !message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Subject and message are required.' });
    }

    const allowedCategories = ['order_issue', 'bulk_quote', 'payment_gst', 'account_onboarding', 'product_request', 'general'];
    const safeCat = allowedCategories.includes(category) ? category : 'general';

    let validOrderId: number | null = null;
    if (supplierOrderId !== undefined && supplierOrderId !== null && supplierOrderId !== '') {
      const parsedOrderId = Number(supplierOrderId);
      if (Number.isInteger(parsedOrderId) && parsedOrderId > 0) {
        const [order] = await db.select().from(supplierOrders).where(eq(supplierOrders.id, parsedOrderId)).limit(1);
        if (
          order &&
          (order.retailerId === req.retailer?.id ||
            order.distributorId === req.distributor?.id ||
            req.dbUser!.role === 'admin')
        ) {
          validOrderId = order.id;
        } else {
          return res.status(403).json({ error: 'Selected order does not belong to your account.' });
        }
      }
    }

    const [created] = await db
      .insert(supportTickets)
      .values({
        userId: req.dbUser!.id,
        supplierOrderId: validOrderId,
        category: safeCat,
        subject: subject.trim(),
        message: message.trim(),
        contactPhone: String(contactPhone).trim(),
        status: 'open',
      })
      .returning();

    await recordAuditLog(req.dbUser!.id, 'SUPPORT_TICKET_CREATED', 'support_ticket', created.id, created.subject);
    res.status(201).json({ ticket: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit support ticket.' });
  }
});

app.post('/api/distributor/promotions', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.distributor) {
      return res.status(403).json({ error: 'Distributor profile required.' });
    }
    const { title, description, promoType = 'quantity_offer', minQty = 10, discountPercent = 5, validUntil = '2026-12-31' } = req.body || {};
    if (!title || !description) {
      return res.status(400).json({ error: 'Promotion title and description are required.' });
    }
    const [created] = await db
      .insert(promotions)
      .values({
        distributorId: req.distributor.id,
        title: String(title).trim(),
        description: String(description).trim(),
        promoType: String(promoType),
        minQty: Math.max(1, Number(minQty) || 1),
        discountPercent: Math.min(50, Math.max(0.5, Number(discountPercent) || 5)),
        validUntil: String(validUntil),
        isBanner: false,
        isActive: true,
      })
      .returning();
    res.status(201).json({ promotion: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create promotion.' });
  }
});

// Admin endpoints
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const overview = await getAdminOverview();
    res.json(overview);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch admin overview.' });
  }
});

app.patch('/api/admin/distributors/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { verificationStatus, commissionRate } = req.body || {};
    const updateSet: Partial<typeof distributors.$inferInsert> = {};
    if (verificationStatus && ['pending', 'verified', 'rejected'].includes(verificationStatus)) {
      updateSet.verificationStatus = verificationStatus;
    }
    if (commissionRate !== undefined && Number.isFinite(Number(commissionRate))) {
      updateSet.commissionRate = Math.min(25, Math.max(0, Number(commissionRate)));
    }

    const [updated] = await db.update(distributors).set(updateSet).where(eq(distributors.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'Distributor not found.' });

    await createNotification({
      userId: updated.userId,
      eventType: 'verification',
      title: `Distributor Verification: ${updated.verificationStatus.toUpperCase()}`,
      body: `Your distributor status is now ${updated.verificationStatus} with ${updated.commissionRate}% platform commission rate.`,
    });
    await recordAuditLog(req.dbUser!.id, 'ADMIN_UPDATED_DISTRIBUTOR', 'distributor', id, JSON.stringify(updateSet));
    res.json({ distributor: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update distributor.' });
  }
});

app.patch('/api/admin/retailers/:id/assign-distributor', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const retailerId = Number(req.params.id);
    if (!Number.isInteger(retailerId) || retailerId <= 0) {
      return res.status(400).json({ error: 'Invalid retailer ID.' });
    }

    let validatedDistributorId: number | null = null;
    try {
      validatedDistributorId = await resolveValidatedVerifiedDistributorId(req.body?.assignedDistributorId);
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }

    const [updated] = await db
      .update(retailers)
      .set({ assignedDistributorId: validatedDistributorId })
      .where(eq(retailers.id, retailerId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Retailer not found.' });
    }

    let assignedDistributorName = 'Unassigned (Multi-Supplier)';
    if (validatedDistributorId !== null) {
      const [dist] = await db
        .select({ businessName: distributors.businessName })
        .from(distributors)
        .where(eq(distributors.id, validatedDistributorId))
        .limit(1);
      if (dist) {
        assignedDistributorName = dist.businessName;
      }
    }

    await createNotification({
      userId: updated.userId,
      eventType: 'verification',
      title: validatedDistributorId
        ? `Assigned Verified Distributor: ${assignedDistributorName}`
        : 'Distributor Routing Updated',
      body: validatedDistributorId
        ? `All orders you place across ALL MART companies will now automatically route to ${assignedDistributorName}.`
        : 'Your orders will now route per individual company supplier.',
    });
    await recordAuditLog(
      req.dbUser!.id,
      'ADMIN_ASSIGNED_RETAILER_DISTRIBUTOR',
      'retailer',
      retailerId,
      assignedDistributorName
    );

    res.json({ retailer: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to assign verified distributor.' });
  }
});

app.patch('/api/admin/users/:id/status', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, role } = req.body || {};
    const updateSet: Partial<typeof users.$inferInsert> = {};
    if (status && ['active', 'suspended'].includes(status)) updateSet.status = status;
    if (role && ['retailer', 'distributor', 'admin'].includes(role)) updateSet.role = role;

    const [updated] = await db.update(users).set(updateSet).where(eq(users.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'User not found.' });

    await recordAuditLog(req.dbUser!.id, 'ADMIN_UPDATED_USER', 'user', id, JSON.stringify(updateSet));
    res.json({ user: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update user.' });
  }
});

app.post('/api/admin/categories', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { name, description = '' } = req.body || {};
    if (!name || typeof name !== 'string') return res.status(400).json({ error: 'Category name is required.' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const [created] = await db
      .insert(categories)
      .values({ name: name.trim(), slug, description: String(description).trim(), displayOrder: 99 })
      .returning();
    await recordAuditLog(req.dbUser!.id, 'ADMIN_CREATED_CATEGORY', 'category', created.id, created.name);
    res.status(201).json({ category: created });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to create category.' });
  }
});

app.post('/api/admin/brands', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { name, country = 'India' } = req.body || {};
    if (!name || typeof name !== 'string') return res.status(400).json({ error: 'Brand name is required.' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const [created] = await db
      .insert(brands)
      .values({ name: name.trim(), slug, country: String(country).trim() })
      .returning();
    await recordAuditLog(req.dbUser!.id, 'ADMIN_CREATED_BRAND', 'brand', created.id, created.name);
    res.status(201).json({ brand: created });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to create brand.' });
  }
});

app.post('/api/admin/products', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { brandId, categoryId, name, sku, barcode = '', packagingSize, unit = 'pack', mrpPaise, imageUrl, description = '' } = req.body || {};
    if (!name || !sku || !packagingSize || !brandId || !categoryId || !mrpPaise) {
      return res.status(400).json({ error: 'Product name, SKU, brand, category, packaging, and MRP are required.' });
    }
    const safeImageUrl = sanitizeProductImageUrl(imageUrl);

    const [created] = await db
      .insert(products)
      .values({
        brandId: Number(brandId),
        categoryId: Number(categoryId),
        name: String(name).trim(),
        sku: String(sku).trim().toUpperCase(),
        barcode: String(barcode).trim(),
        packagingSize: String(packagingSize).trim(),
        unit: String(unit).trim(),
        mrpPaise: Math.round(Number(mrpPaise)),
        imageUrl: safeImageUrl,
        description: String(description).trim(),
        isDemo: false,
      })
      .returning();

    await recordAuditLog(req.dbUser!.id, 'ADMIN_CREATED_PRODUCT', 'product', created.id, created.sku);
    res.status(201).json({ product: created });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to create central product.' });
  }
});

app.post('/api/admin/promotions', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { title, description, promoType = 'seasonal', minQty = 1, discountPercent = 5, validUntil = '2026-12-31', isBanner = true } = req.body || {};
    if (!title || !description) return res.status(400).json({ error: 'Title and description required.' });
    const [created] = await db
      .insert(promotions)
      .values({
        title: String(title).trim(),
        description: String(description).trim(),
        promoType: String(promoType),
        minQty: Math.max(1, Number(minQty) || 1),
        discountPercent: Math.min(50, Math.max(0, Number(discountPercent) || 0)),
        validUntil: String(validUntil),
        isBanner: Boolean(isBanner),
        isActive: true,
      })
      .returning();
    await recordAuditLog(req.dbUser!.id, 'ADMIN_CREATED_PROMOTION', 'promotion', created.id, created.title);
    res.status(201).json({ promotion: created });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to create promotion.' });
  }
});

app.patch('/api/admin/products/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Product not found.' });

    const updateSet: Partial<typeof products.$inferInsert> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) updateSet.name = req.body.name.trim();
    if (typeof req.body?.sku === 'string' && req.body.sku.trim()) updateSet.sku = req.body.sku.trim().toUpperCase();
    if (typeof req.body?.packagingSize === 'string' && req.body.packagingSize.trim()) updateSet.packagingSize = req.body.packagingSize.trim();
    if (typeof req.body?.unit === 'string' && req.body.unit.trim()) updateSet.unit = req.body.unit.trim();
    if (req.body?.mrpPaise !== undefined && Number.isFinite(Number(req.body.mrpPaise))) {
      updateSet.mrpPaise = Math.max(100, Math.round(Number(req.body.mrpPaise)));
    }
    if (req.body?.brandId !== undefined && Number.isInteger(Number(req.body.brandId))) {
      updateSet.brandId = Number(req.body.brandId);
    }
    if (req.body?.categoryId !== undefined && Number.isInteger(Number(req.body.categoryId))) {
      updateSet.categoryId = Number(req.body.categoryId);
    }
    if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
      updateSet.imageUrl = sanitizeProductImageUrl(req.body.imageUrl, existing.imageUrl);
    }
    if (typeof req.body?.description === 'string') {
      updateSet.description = req.body.description.trim();
    }

    const [updated] = await db.update(products).set(updateSet).where(eq(products.id, id)).returning();
    await recordAuditLog(req.dbUser!.id, 'ADMIN_UPDATED_PRODUCT', 'product', id, updated.sku);
    res.json({ product: updated });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to update central product.' });
  }
});

app.patch('/api/admin/complaints/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, resolutionNote = '' } = req.body || {};
    if (!['open', 'investigating', 'resolved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid complaint status.' });
    }
    const [updated] = await db
      .update(complaints)
      .set({ status, resolutionNote: String(resolutionNote).trim(), updatedAt: new Date() })
      .where(eq(complaints.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Complaint not found.' });
    await recordAuditLog(req.dbUser!.id, 'ADMIN_UPDATED_COMPLAINT', 'complaint', id, status);
    res.json({ complaint: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update complaint.' });
  }
});

app.patch('/api/admin/support/tickets/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, adminReply = '' } = req.body || {};
    if (!['open', 'in_progress', 'resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid support ticket status.' });
    }
    const [updated] = await db
      .update(supportTickets)
      .set({ status, adminReply: String(adminReply).trim(), updatedAt: new Date() })
      .where(eq(supportTickets.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Support ticket not found.' });

    await createNotification({
      userId: updated.userId,
      eventType: 'support',
      title: `Support Ticket #${updated.id}: ${status.replace('_', ' ')}`,
      body: updated.adminReply || `Your support request "${updated.subject}" has been updated to ${status}.`,
    });
    await recordAuditLog(req.dbUser!.id, 'ADMIN_UPDATED_SUPPORT_TICKET', 'support_ticket', id, status);
    res.json({ ticket: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update support ticket.' });
  }
});

// Vite / Static Asset serving
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist', 'index.html'));
  const httpServer = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ALL MART server running on port ${PORT}`);
  });
}

startServer();
