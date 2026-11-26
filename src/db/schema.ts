import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default('retailer'), // 'retailer' | 'distributor' | 'admin'
  status: text('status').notNull().default('active'), // 'active' | 'suspended' | 'pending'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const retailers = pgTable('retailers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  businessName: text('business_name').notNull(),
  ownerName: text('owner_name').notNull(),
  gstin: text('gstin').notNull().default(''),
  verificationStatus: text('verification_status').notNull().default('pending'), // 'pending' | 'verified' | 'rejected'
  addressLine: text('address_line').notNull().default(''),
  city: text('city').notNull().default('Bengaluru'),
  zone: text('zone').notNull().default('South Zone'),
  pincode: text('pincode').notNull().default('560001'),
  phone: text('phone').notNull().default(''),
  assignedDistributorId: integer('assigned_distributor_id').references(() => distributors.id),
  notificationPrefs: jsonb('notification_prefs')
    .$type<{ orderUpdates: boolean; promotions: boolean; emailAlerts: boolean }>()
    .default({ orderUpdates: true, promotions: true, emailAlerts: true })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const distributors = pgTable('distributors', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  businessName: text('business_name').notNull(),
  contactName: text('contact_name').notNull(),
  gstin: text('gstin').notNull().default(''),
  fssaiLicense: text('fssai_license').notNull().default(''),
  verificationStatus: text('verification_status').notNull().default('pending'), // 'pending' | 'verified' | 'rejected'
  city: text('city').notNull().default('Bengaluru'),
  deliveryZones: text('delivery_zones').notNull().default('South Zone, Central Zone'),
  deliverySchedule: text('delivery_schedule').notNull().default('Mon–Sat · Next Business Day'),
  commissionRate: real('commission_rate').notNull().default(2.5),
  minOrderValuePaise: integer('min_order_value_paise').notNull().default(50000),
  upiId: text('upi_id').notNull().default(''),
  phone: text('phone').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  country: text('country').notNull().default('India'),
  categoryId: integer('category_id').references(() => categories.id),
  logoUrl: text('logo_url').notNull().default(''),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    brandId: integer('brand_id')
      .references(() => brands.id)
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    name: text('name').notNull(),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode').notNull().default(''),
    packagingSize: text('packaging_size').notNull(), // e.g., "100 g", "1 L"
    unit: text('unit').notNull().default('pack'), // e.g., "pack", "bottle", "case", "bag"
    mrpPaise: integer('mrp_paise').notNull(), // e.g., 1000 = ₹10.00
    imageUrl: text('image_url').notNull(),
    description: text('description').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_products_brand').on(table.brandId),
    index('idx_products_category').on(table.categoryId),
  ]
);

export const distributorListings = pgTable(
  'distributor_listings',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id)
      .notNull(),
    distributorId: integer('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    wholesalePricePaise: integer('wholesale_price_paise').notNull(),
    moq: integer('moq').notNull().default(1),
    stockQty: integer('stock_qty').notNull().default(0),
    availabilityStatus: text('availability_status').notNull().default('available'), // 'available' | 'low_stock' | 'out_of_stock'
    deliveryEstimateDays: integer('delivery_estimate_days').notNull().default(2),
    deliveryChargePaise: integer('delivery_charge_paise').notNull().default(0),
    gstPercent: real('gst_percent').notNull().default(5),
    caseEnabled: boolean('case_enabled').notNull().default(false),
    unitsPerCase: integer('units_per_case').notNull().default(12),
    casePricePaise: integer('case_price_paise').notNull().default(0),
    caseMoq: integer('case_moq').notNull().default(1),
    customImageUrl: text('custom_image_url').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_listing_product_distributor').on(table.productId, table.distributorId),
    index('idx_listings_distributor').on(table.distributorId),
  ]
);

export const priceHistory = pgTable('price_history', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => distributorListings.id)
    .notNull(),
  oldPricePaise: integer('old_price_paise').notNull(),
  newPricePaise: integer('new_price_paise').notNull(),
  changedAt: timestamp('changed_at').defaultNow().notNull(),
});

export const promotions = pgTable('promotions', {
  id: serial('id').primaryKey(),
  distributorId: integer('distributor_id').references(() => distributors.id),
  categoryId: integer('category_id').references(() => categories.id),
  productId: integer('product_id').references(() => products.id),
  title: text('title').notNull(),
  description: text('description').notNull(),
  promoType: text('promo_type').notNull().default('quantity_offer'), // 'wholesale_discount' | 'quantity_offer' | 'buy_more_save_more' | 'seasonal' | 'new_product'
  minQty: integer('min_qty').notNull().default(1),
  discountPercent: real('discount_percent').notNull().default(0),
  validUntil: text('valid_until').notNull(),
  isBanner: boolean('is_banner').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id)
      .notNull(),
    listingId: integer('listing_id')
      .references(() => distributorListings.id)
      .notNull(),
    quantity: integer('quantity').notNull(),
    buyMode: text('buy_mode').notNull().default('unit'), // 'unit' | 'case'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_cart_listing').on(table.cartId, table.listingId)]
);

export const checkoutSessions = pgTable('checkout_sessions', {
  id: serial('id').primaryKey(),
  retailerId: integer('retailer_id')
    .references(() => retailers.id)
    .notNull(),
  totalPaise: integer('total_paise').notNull(),
  paymentMethod: text('payment_method').notNull().default('cod'), // 'cod' | 'upi' | 'bank_transfer'
  deliveryAddress: text('delivery_address').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supplierOrders = pgTable(
  'supplier_orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    sessionId: integer('session_id')
      .references(() => checkoutSessions.id)
      .notNull(),
    retailerId: integer('retailer_id')
      .references(() => retailers.id)
      .notNull(),
    distributorId: integer('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    status: text('status').notNull().default('Order Request Submitted'),
    subtotalPaise: integer('subtotal_paise').notNull(),
    discountPaise: integer('discount_paise').notNull().default(0),
    deliveryChargePaise: integer('delivery_charge_paise').notNull().default(0),
    taxPaise: integer('tax_paise').notNull().default(0),
    totalPaise: integer('total_paise').notNull(),
    paymentMethod: text('payment_method').notNull().default('cod'),
    paymentStatus: text('payment_status').notNull().default('pending'), // 'pending' | 'verified' | 'refunded'
    paymentReference: text('payment_reference').notNull().default(''),
    rejectionReason: text('rejection_reason').notNull().default(''),
    deliveryEstimate: text('delivery_estimate').notNull().default(''),
    deliveryNotes: text('delivery_notes').notNull().default(''),
    deliveryContact: text('delivery_contact').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_orders_retailer').on(table.retailerId),
    index('idx_orders_distributor').on(table.distributorId),
    index('idx_orders_session').on(table.sessionId),
  ]
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  supplierOrderId: integer('supplier_order_id')
    .references(() => supplierOrders.id)
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  listingId: integer('listing_id')
    .references(() => distributorListings.id)
    .notNull(),
  productNameSnapshot: text('product_name_snapshot').notNull(),
  skuSnapshot: text('sku_snapshot').notNull(),
  packagingSnapshot: text('packaging_snapshot').notNull(),
  mrpPaiseSnapshot: integer('mrp_paise_snapshot').notNull(),
  unitPricePaiseSnapshot: integer('unit_price_paise_snapshot').notNull(),
  buyModeSnapshot: text('buy_mode_snapshot').notNull().default('unit'),
  unitsPerCaseSnapshot: integer('units_per_case_snapshot').notNull().default(1),
  quantity: integer('quantity').notNull(),
  fulfilledQuantity: integer('fulfilled_quantity').notNull(),
  lineTotalPaise: integer('line_total_paise').notNull(),
});

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  supplierOrderId: integer('supplier_order_id')
    .references(() => supplierOrders.id)
    .notNull(),
  status: text('status').notNull(),
  note: text('note').notNull().default(''),
  actorUserId: integer('actor_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const commissionRecords = pgTable('commission_records', {
  id: serial('id').primaryKey(),
  supplierOrderId: integer('supplier_order_id')
    .references(() => supplierOrders.id)
    .notNull()
    .unique(),
  distributorId: integer('distributor_id')
    .references(() => distributors.id)
    .notNull(),
  eligibleAmountPaise: integer('eligible_amount_paise').notNull(),
  commissionRate: real('commission_rate').notNull(),
  commissionAmountPaise: integer('commission_amount_paise').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'earned' | 'reversed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    targetType: text('target_type').notNull(), // 'product' | 'brand' | 'distributor'
    targetId: integer('target_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_favorites_user_target').on(table.userId, table.targetType, table.targetId)]
);

export const complaints = pgTable('complaints', {
  id: serial('id').primaryKey(),
  supplierOrderId: integer('supplier_order_id')
    .references(() => supplierOrders.id)
    .notNull(),
  retailerId: integer('retailer_id')
    .references(() => retailers.id)
    .notNull(),
  distributorId: integer('distributor_id')
    .references(() => distributors.id)
    .notNull(),
  issueType: text('issue_type').notNull(), // 'missing_product' | 'damaged_product' | 'delivery_delay' | 'wrong_product' | 'return_request' | 'cancellation' | 'other'
  description: text('description').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'investigating' | 'resolved' | 'rejected'
  resolutionNote: text('resolution_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  eventType: text('event_type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  relatedOrderId: integer('related_order_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  supplierOrderId: integer('supplier_order_id').references(() => supplierOrders.id),
  category: text('category').notNull().default('general'), // 'order_issue' | 'bulk_quote' | 'payment_gst' | 'account_onboarding' | 'product_request' | 'general'
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  contactPhone: text('contact_phone').notNull().default(''),
  status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'resolved'
  adminReply: text('admin_reply').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const productsRelations = relations(products, ({ one, many }) => ({
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  listings: many(distributorListings),
}));

export const distributorListingsRelations = relations(distributorListings, ({ one }) => ({
  product: one(products, { fields: [distributorListings.productId], references: [products.id] }),
  distributor: one(distributors, {
    fields: [distributorListings.distributorId],
    references: [distributors.id],
  }),
}));

export const supplierOrdersRelations = relations(supplierOrders, ({ one, many }) => ({
  retailer: one(retailers, { fields: [supplierOrders.retailerId], references: [retailers.id] }),
  distributor: one(distributors, {
    fields: [supplierOrders.distributorId],
    references: [distributors.id],
  }),
  items: many(orderItems),
  history: many(orderStatusHistory),
  commission: one(commissionRecords, {
    fields: [supplierOrders.id],
    references: [commissionRecords.supplierOrderId],
  }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(supplierOrders, {
    fields: [orderItems.supplierOrderId],
    references: [supplierOrders.id],
  }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(supplierOrders, {
    fields: [orderStatusHistory.supplierOrderId],
    references: [supplierOrders.id],
  }),
}));
