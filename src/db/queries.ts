import { and, asc, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  brands,
  cartItems,
  carts,
  categories,
  checkoutSessions,
  commissionRecords,
  complaints,
  distributorListings,
  distributors,
  favorites,
  notifications,
  orderItems,
  orderStatusHistory,
  priceHistory,
  products,
  promotions,
  retailers,
  supplierOrders,
  supportTickets,
  users,
} from './schema.ts';
import { ensurePilotCatalogSeeded } from './seed.ts';

export const ORDER_STATUSES = [
  'Order Request Submitted',
  'Pending Distributor Confirmation',
  'Confirmed',
  'Preparing Order',
  'Dispatched',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Disputed',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

function wrapDbError(context: string, error: unknown): never {
  console.error(`${context}:`, error);
  throw new Error(`${context}. Please try again later.`, { cause: error });
}

export function resolveCasePricePaise(listing: {
  wholesalePricePaise: number;
  unitsPerCase: number;
  casePricePaise: number;
}): number {
  if (listing.casePricePaise > 0) return listing.casePricePaise;
  return listing.wholesalePricePaise * Math.max(1, listing.unitsPerCase);
}

export async function recordAuditLog(
  actorUserId: number | null,
  action: string,
  entityType: string,
  entityId: string | number,
  details = ''
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId,
      action,
      entityType,
      entityId: String(entityId),
      details,
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function createNotification(params: {
  userId: number;
  eventType: string;
  title: string;
  body: string;
  relatedOrderId?: number | null;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId,
      eventType: params.eventType,
      title: params.title,
      body: params.body,
      relatedOrderId: params.relatedOrderId ?? null,
    });
  } catch (error) {
    console.error('Notification insert failed:', error);
  }
}

export async function getCatalogData(filters: {
  q?: string;
  categorySlug?: string;
  brandId?: number;
  distributorId?: number;
  availability?: string;
  sort?: string;
}) {
  try {
    await ensurePilotCatalogSeeded();

    const [allCategories, allBrandRows, allDistributors, activePromos] = await Promise.all([
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.displayOrder)),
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
      db
        .select()
        .from(distributors)
        .where(ne(distributors.verificationStatus, 'rejected'))
        .orderBy(asc(distributors.businessName)),
      db.select().from(promotions).where(eq(promotions.isActive, true)).orderBy(desc(promotions.createdAt)),
    ]);

    const allBrands = allBrandRows.map((r) => ({
      ...r.brand,
      categoryName: r.categoryName ?? null,
      categorySlug: r.categorySlug ?? null,
    }));

    const productRows = await db
      .select({
        product: products,
        brand: brands,
        category: categories,
      })
      .from(products)
      .innerJoin(brands, eq(products.brandId, brands.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.isActive, true));

    const listingRows = await db
      .select({
        listing: distributorListings,
        distributor: distributors,
      })
      .from(distributorListings)
      .innerJoin(distributors, eq(distributorListings.distributorId, distributors.id))
      .where(
        and(
          eq(distributorListings.isActive, true),
          ne(distributors.verificationStatus, 'rejected')
        )
      );

    const listingsByProduct = new Map<
      number,
      Array<
        typeof distributorListings.$inferSelect & {
          distributorName: string;
          distributorCity: string;
          deliveryZones: string;
          deliverySchedule: string;
          upiId: string;
          isDemo: boolean;
        }
      >
    >();

    for (const row of listingRows) {
      if (filters.distributorId && row.distributor.id !== filters.distributorId) continue;
      if (filters.availability && row.listing.availabilityStatus !== filters.availability) continue;

      const list = listingsByProduct.get(row.listing.productId) || [];
      list.push({
        ...row.listing,
        distributorName: row.distributor.businessName,
        distributorCity: row.distributor.city,
        deliveryZones: row.distributor.deliveryZones,
        deliverySchedule: row.distributor.deliverySchedule,
        upiId: row.distributor.upiId,
        isDemo: row.distributor.isDemo,
      });
      listingsByProduct.set(row.listing.productId, list);
    }

    const qLower = (filters.q || '').trim().toLowerCase();

    let catalog = productRows
      .map(({ product, brand, category }) => {
        const listings = (listingsByProduct.get(product.id) || []).sort(
          (a, b) => a.wholesalePricePaise - b.wholesalePricePaise
        );
        const bestListing = listings[0] || null;
        return {
          ...product,
          imageUrl: (bestListing && bestListing.customImageUrl) || product.imageUrl,
          brandName: brand.name,
          brandSlug: brand.slug,
          brandLogoUrl: brand.logoUrl,
          categoryName: category.name,
          categorySlug: category.slug,
          listings,
          bestPricePaise: bestListing ? bestListing.wholesalePricePaise : null,
          supplierCount: listings.length,
        };
      })
      .filter((item) => {
        if (item.listings.length === 0) return false;
        if (filters.categorySlug && filters.categorySlug !== 'all' && item.categorySlug !== filters.categorySlug) {
          return false;
        }
        if (filters.brandId && item.brandId !== filters.brandId) return false;
        if (qLower) {
          const matchesProduct =
            item.name.toLowerCase().includes(qLower) ||
            item.sku.toLowerCase().includes(qLower) ||
            item.barcode.toLowerCase().includes(qLower) ||
            item.brandName.toLowerCase().includes(qLower) ||
            item.categoryName.toLowerCase().includes(qLower) ||
            item.packagingSize.toLowerCase().includes(qLower) ||
            item.listings.some((l) => l.distributorName.toLowerCase().includes(qLower));
          if (!matchesProduct) return false;
        }
        return true;
      });

    if (filters.sort === 'price_asc') {
      catalog.sort((a, b) => (a.bestPricePaise ?? 0) - (b.bestPricePaise ?? 0));
    } else if (filters.sort === 'price_desc') {
      catalog.sort((a, b) => (b.bestPricePaise ?? 0) - (a.bestPricePaise ?? 0));
    } else if (filters.sort === 'newest') {
      catalog.sort((a, b) => b.id - a.id);
    } else if (filters.sort === 'availability') {
      catalog.sort((a, b) => {
        const stockA = a.listings.reduce((acc, l) => acc + l.stockQty, 0);
        const stockB = b.listings.reduce((acc, l) => acc + l.stockQty, 0);
        return stockB - stockA;
      });
    } else {
      catalog.sort((a, b) => b.supplierCount - a.supplierCount || a.id - b.id);
    }

    return {
      categories: allCategories,
      brands: allBrands,
      distributors: allDistributors,
      promotions: activePromos,
      products: catalog,
    };
  } catch (error) {
    wrapDbError('Failed to load marketplace catalog', error);
  }
}

export async function getAssignedVerifiedDistributorForUser(userId: number) {
  const [ret] = await db.select().from(retailers).where(eq(retailers.userId, userId)).limit(1);
  if (!ret || !ret.assignedDistributorId) return null;
  const [dist] = await db
    .select()
    .from(distributors)
    .where(
      and(
        eq(distributors.id, ret.assignedDistributorId),
        eq(distributors.verificationStatus, 'verified')
      )
    )
    .limit(1);
  return dist ?? null;
}

export async function getCartForUser(userId: number) {
  try {
    const assignedDist = await getAssignedVerifiedDistributorForUser(userId);

    const existingCart = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (existingCart.length === 0) {
      return {
        groups: [],
        itemCount: 0,
        grandTotalPaise: 0,
        routedViaVerifiedDistributor: Boolean(assignedDist),
        assignedDistributor: assignedDist
          ? {
              id: assignedDist.id,
              businessName: assignedDist.businessName,
              city: assignedDist.city,
              deliveryZones: assignedDist.deliveryZones,
              deliverySchedule: assignedDist.deliverySchedule,
              phone: assignedDist.phone,
            }
          : null,
      };
    }

    const items = await db
      .select({
        cartItem: cartItems,
        listing: distributorListings,
        product: products,
        brand: brands,
        distributor: distributors,
      })
      .from(cartItems)
      .innerJoin(distributorListings, eq(cartItems.listingId, distributorListings.id))
      .innerJoin(products, eq(distributorListings.productId, products.id))
      .innerJoin(brands, eq(products.brandId, brands.id))
      .innerJoin(distributors, eq(distributorListings.distributorId, distributors.id))
      .where(eq(cartItems.cartId, existingCart[0].id))
      .orderBy(asc(distributors.businessName), asc(cartItems.id));

    // If retailer has an assigned verified distributor, look up any direct listings they hold for items in the cart
    const assignedListingsByProduct = new Map<number, typeof distributorListings.$inferSelect>();
    if (assignedDist && items.length > 0) {
      const productIds = Array.from(new Set(items.map((i) => i.product.id)));
      const assignedListings = await db
        .select()
        .from(distributorListings)
        .where(
          and(
            eq(distributorListings.distributorId, assignedDist.id),
            inArray(distributorListings.productId, productIds),
            eq(distributorListings.isActive, true)
          )
        );
      for (const l of assignedListings) {
        assignedListingsByProduct.set(l.productId, l);
      }
    }

    const activePromos = await db.select().from(promotions).where(eq(promotions.isActive, true));

    const groupMap = new Map<
      number,
      {
        distributorId: number;
        distributorName: string;
        deliverySchedule: string;
        deliveryZones: string;
        minOrderValuePaise: number;
        upiId: string;
        isVerifiedAssigned: boolean;
        items: Array<{
          id: number;
          listingId: number;
          productId: number;
          productName: string;
          brandName: string;
          sku: string;
          packagingSize: string;
          unit: string;
          imageUrl: string;
          mrpPaise: number;
          wholesalePricePaise: number;
          moq: number;
          stockQty: number;
          gstPercent: number;
          caseEnabled: boolean;
          unitsPerCase: number;
          casePricePaise: number;
          caseMoq: number;
          buyMode: 'unit' | 'case';
          effectiveUnitPricePaise: number;
          totalPhysicalUnits: number;
          quantity: number;
          lineSubtotalPaise: number;
          lineTaxPaise: number;
          moqSatisfied: boolean;
          stockSatisfied: boolean;
        }>;
        subtotalPaise: number;
        discountPaise: number;
        appliedPromoTitle: string | null;
        deliveryChargePaise: number;
        taxPaise: number;
        totalPaise: number;
        totalUnits: number;
        hasValidationError: boolean;
      }
    >();

    for (const row of items) {
      const targetDist = assignedDist ?? row.distributor;
      const effectiveListing =
        (assignedDist && assignedListingsByProduct.get(row.product.id)) || row.listing;
      const distId = targetDist.id;

      if (!groupMap.has(distId)) {
        groupMap.set(distId, {
          distributorId: distId,
          distributorName: targetDist.businessName,
          deliverySchedule: targetDist.deliverySchedule,
          deliveryZones: targetDist.deliveryZones,
          minOrderValuePaise: targetDist.minOrderValuePaise,
          upiId: targetDist.upiId,
          isVerifiedAssigned: Boolean(assignedDist && distId === assignedDist.id),
          items: [],
          subtotalPaise: 0,
          discountPaise: 0,
          appliedPromoTitle: null,
          deliveryChargePaise: effectiveListing.deliveryChargePaise,
          taxPaise: 0,
          totalPaise: 0,
          totalUnits: 0,
          hasValidationError: false,
        });
      }

      const group = groupMap.get(distId)!;
      const canBuyCase = effectiveListing.caseEnabled && effectiveListing.unitsPerCase >= 2;
      const buyMode: 'unit' | 'case' =
        row.cartItem.buyMode === 'case' && canBuyCase ? 'case' : 'unit';
      const resolvedCasePrice = resolveCasePricePaise(effectiveListing);
      const effectivePrice =
        buyMode === 'case' ? resolvedCasePrice : effectiveListing.wholesalePricePaise;
      const totalPhysicalUnits =
        buyMode === 'case'
          ? row.cartItem.quantity * effectiveListing.unitsPerCase
          : row.cartItem.quantity;

      const lineSubtotal = effectivePrice * row.cartItem.quantity;
      const lineTax = Math.round((lineSubtotal * effectiveListing.gstPercent) / 100);
      const moqSatisfied =
        buyMode === 'case'
          ? row.cartItem.quantity >= effectiveListing.caseMoq
          : row.cartItem.quantity >= effectiveListing.moq;
      const stockSatisfied = totalPhysicalUnits <= effectiveListing.stockQty;

      if (!moqSatisfied || !stockSatisfied) {
        group.hasValidationError = true;
      }

      group.deliveryChargePaise = Math.max(
        group.deliveryChargePaise,
        effectiveListing.deliveryChargePaise
      );
      group.subtotalPaise += lineSubtotal;
      group.taxPaise += lineTax;
      group.totalUnits += totalPhysicalUnits;

      group.items.push({
        id: row.cartItem.id,
        listingId: row.listing.id,
        productId: row.product.id,
        productName: row.product.name,
        brandName: row.brand.name,
        sku: row.product.sku,
        packagingSize: row.product.packagingSize,
        unit: row.product.unit,
        imageUrl: effectiveListing.customImageUrl || row.product.imageUrl,
        mrpPaise: row.product.mrpPaise,
        wholesalePricePaise: effectiveListing.wholesalePricePaise,
        moq: effectiveListing.moq,
        stockQty: effectiveListing.stockQty,
        gstPercent: effectiveListing.gstPercent,
        caseEnabled: canBuyCase,
        unitsPerCase: effectiveListing.unitsPerCase,
        casePricePaise: resolvedCasePrice,
        caseMoq: effectiveListing.caseMoq,
        buyMode,
        effectiveUnitPricePaise: effectivePrice,
        totalPhysicalUnits,
        quantity: row.cartItem.quantity,
        lineSubtotalPaise: lineSubtotal,
        lineTaxPaise: lineTax,
        moqSatisfied,
        stockSatisfied,
      });
    }

    const groups = Array.from(groupMap.values()).map((g) => {
      const matchingPromos = activePromos.filter(
        (p) =>
          (p.distributorId === null || p.distributorId === g.distributorId) &&
          g.totalUnits >= p.minQty &&
          p.discountPercent > 0
      );
      if (matchingPromos.length > 0) {
        matchingPromos.sort((a, b) => b.discountPercent - a.discountPercent);
        const best = matchingPromos[0];
        g.discountPaise = Math.round((g.subtotalPaise * best.discountPercent) / 100);
        g.appliedPromoTitle = `${best.title} (-${best.discountPercent}%)`;
      }

      g.totalPaise =
        Math.max(0, g.subtotalPaise - g.discountPaise) + g.deliveryChargePaise + g.taxPaise;
      return g;
    });

    const grandTotalPaise = groups.reduce((acc, g) => acc + g.totalPaise, 0);
    const itemCount = items.reduce((acc, row) => acc + row.cartItem.quantity, 0);

    return {
      groups,
      itemCount,
      grandTotalPaise,
      routedViaVerifiedDistributor: Boolean(assignedDist),
      assignedDistributor: assignedDist
        ? {
            id: assignedDist.id,
            businessName: assignedDist.businessName,
            city: assignedDist.city,
            deliveryZones: assignedDist.deliveryZones,
            deliverySchedule: assignedDist.deliverySchedule,
            phone: assignedDist.phone,
          }
        : null,
    };
  } catch (error) {
    wrapDbError('Failed to fetch cart', error);
  }
}

export async function upsertCartItem(
  userId: number,
  listingId: number,
  quantity: number,
  buyMode: 'unit' | 'case' = 'unit'
) {
  try {
    const listingRows = await db
      .select()
      .from(distributorListings)
      .where(and(eq(distributorListings.id, listingId), eq(distributorListings.isActive, true)))
      .limit(1);

    if (listingRows.length === 0) {
      throw new Error('Selected distributor listing is no longer available.');
    }

    let targetListing = listingRows[0];

    // If user is removing an existing cart item (quantity <= 0), match by original listingId directly
    if (quantity > 0) {
      const assignedDist = await getAssignedVerifiedDistributorForUser(userId);
      if (assignedDist && targetListing.distributorId !== assignedDist.id) {
        const [preferred] = await db
          .select()
          .from(distributorListings)
          .where(
            and(
              eq(distributorListings.productId, targetListing.productId),
              eq(distributorListings.distributorId, assignedDist.id),
              eq(distributorListings.isActive, true)
            )
          )
          .limit(1);
        if (preferred) {
          targetListing = preferred;
        }
      }
    }

    const effectiveMode: 'unit' | 'case' =
      buyMode === 'case' && targetListing.caseEnabled && targetListing.unitsPerCase >= 2
        ? 'case'
        : buyMode === 'case' && quantity > 0 && (!targetListing.caseEnabled || targetListing.unitsPerCase < 2)
        ? (() => {
            throw new Error('Case buying is not enabled for this distributor listing.');
          })()
        : 'unit';

    const physicalUnits =
      effectiveMode === 'case' ? quantity * targetListing.unitsPerCase : quantity;
    if (quantity > 0 && physicalUnits > targetListing.stockQty) {
      throw new Error(
        effectiveMode === 'case'
          ? `Requested ${quantity} case(s) (${physicalUnits} units) exceeds available stock (${targetListing.stockQty} units).`
          : `Requested quantity exceeds available stock (${targetListing.stockQty}).`
      );
    }

    let [cart] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (!cart) {
      const inserted = await db.insert(carts).values({ userId }).returning();
      cart = inserted[0];
    }

    if (quantity <= 0) {
      await db
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.cartId, cart.id),
            or(eq(cartItems.listingId, listingId), eq(cartItems.listingId, targetListing.id))
          )
        );
    } else {
      if (targetListing.id !== listingId) {
        await db
          .delete(cartItems)
          .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.listingId, listingId)));
      }
      await db
        .insert(cartItems)
        .values({ cartId: cart.id, listingId: targetListing.id, quantity, buyMode: effectiveMode })
        .onConflictDoUpdate({
          target: [cartItems.cartId, cartItems.listingId],
          set: { quantity, buyMode: effectiveMode },
        });
    }

    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cart.id));
    return await getCartForUser(userId);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('stock') ||
        error.message.includes('listing') ||
        error.message.includes('Case buying'))
    ) {
      throw error;
    }
    wrapDbError('Failed to update cart item', error);
  }
}

export async function placeMultiSupplierCheckout(params: {
  userId: number;
  retailerId: number;
  paymentMethod: 'cod' | 'upi' | 'bank_transfer';
  deliveryAddress: string;
  notes: string;
}) {
  try {
    const result = await db.transaction(async (tx) => {
      const [retailerRow] = await tx
        .select()
        .from(retailers)
        .where(eq(retailers.id, params.retailerId))
        .limit(1);

      let assignedVerifiedDist: typeof distributors.$inferSelect | null = null;
      if (retailerRow?.assignedDistributorId) {
        const [dist] = await tx
          .select()
          .from(distributors)
          .where(
            and(
              eq(distributors.id, retailerRow.assignedDistributorId),
              eq(distributors.verificationStatus, 'verified')
            )
          )
          .limit(1);
        assignedVerifiedDist = dist ?? null;
      }

      const [cart] = await tx.select().from(carts).where(eq(carts.userId, params.userId)).limit(1);
      if (!cart) {
        throw new Error('Your cart is empty.');
      }

      const items = await tx
        .select({
          cartItem: cartItems,
          listing: distributorListings,
          product: products,
          distributor: distributors,
        })
        .from(cartItems)
        .innerJoin(distributorListings, eq(cartItems.listingId, distributorListings.id))
        .innerJoin(products, eq(distributorListings.productId, products.id))
        .innerJoin(distributors, eq(distributorListings.distributorId, distributors.id))
        .where(eq(cartItems.cartId, cart.id));

      if (items.length === 0) {
        throw new Error('Your cart is empty.');
      }

      const activePromos = await tx.select().from(promotions).where(eq(promotions.isActive, true));

      // Resolve target distributor & listing per cart item.
      // When retailer has an assigned verified distributor, ALL company products route to that distributor.
      type ResolvedCheckoutItem = {
        cartItem: typeof cartItems.$inferSelect;
        sourceListing: typeof distributorListings.$inferSelect;
        targetListing: typeof distributorListings.$inferSelect;
        product: typeof products.$inferSelect;
        targetDistributor: typeof distributors.$inferSelect;
        routedViaAssigned: boolean;
      };

      const byDistributor = new Map<number, ResolvedCheckoutItem[]>();

      for (const row of items) {
        const targetDist = assignedVerifiedDist ?? row.distributor;
        let targetListing = row.listing;
        let routedViaAssigned = false;

        if (assignedVerifiedDist) {
          routedViaAssigned = true;
          if (row.listing.distributorId !== assignedVerifiedDist.id) {
            const [existingDistListing] = await tx
              .select()
              .from(distributorListings)
              .where(
                and(
                  eq(distributorListings.productId, row.product.id),
                  eq(distributorListings.distributorId, assignedVerifiedDist.id)
                )
              )
              .limit(1);

            if (existingDistListing) {
              if (!existingDistListing.isActive) {
                const [reactivated] = await tx
                  .update(distributorListings)
                  .set({ isActive: true, updatedAt: new Date() })
                  .where(eq(distributorListings.id, existingDistListing.id))
                  .returning();
                targetListing = reactivated;
              } else {
                targetListing = existingDistListing;
              }
            } else {
              // Provision verified distributor listing for this company SKU so order history & reorder stay linked cleanly
              const [mirrored] = await tx
                .insert(distributorListings)
                .values({
                  productId: row.product.id,
                  distributorId: assignedVerifiedDist.id,
                  wholesalePricePaise: row.listing.wholesalePricePaise,
                  moq: row.listing.moq,
                  stockQty: row.listing.stockQty,
                  availabilityStatus: row.listing.availabilityStatus,
                  deliveryEstimateDays: row.listing.deliveryEstimateDays,
                  deliveryChargePaise: row.listing.deliveryChargePaise,
                  gstPercent: row.listing.gstPercent,
                  caseEnabled: row.listing.caseEnabled,
                  unitsPerCase: row.listing.unitsPerCase,
                  casePricePaise: row.listing.casePricePaise,
                  caseMoq: row.listing.caseMoq,
                  customImageUrl: row.listing.customImageUrl,
                  isActive: true,
                })
                .returning();
              targetListing = mirrored;
            }
          }
        }

        if (!targetListing.isActive || targetDist.verificationStatus === 'rejected') {
          throw new Error(`Listing for ${row.product.name} is no longer active.`);
        }

        const isCase = row.cartItem.buyMode === 'case';
        if (isCase && (!targetListing.caseEnabled || targetListing.unitsPerCase < 2)) {
          throw new Error(`Case buying is no longer enabled for ${row.product.name}.`);
        }
        const physicalUnits = isCase
          ? row.cartItem.quantity * targetListing.unitsPerCase
          : row.cartItem.quantity;

        if (isCase && row.cartItem.quantity < targetListing.caseMoq) {
          throw new Error(
            `${row.product.name} requires a minimum order of ${targetListing.caseMoq} case(s) from ${targetDist.businessName}.`
          );
        }
        if (!isCase && row.cartItem.quantity < targetListing.moq) {
          throw new Error(
            `${row.product.name} requires a minimum order quantity of ${targetListing.moq} ${row.product.unit}s from ${targetDist.businessName}.`
          );
        }
        if (physicalUnits > targetListing.stockQty) {
          throw new Error(
            `Insufficient stock for ${row.product.name} at ${targetDist.businessName} (${targetListing.stockQty} units available).`
          );
        }

        const arr = byDistributor.get(targetDist.id) || [];
        arr.push({
          cartItem: row.cartItem,
          sourceListing: row.listing,
          targetListing,
          product: row.product,
          targetDistributor: targetDist,
          routedViaAssigned,
        });
        byDistributor.set(targetDist.id, arr);
      }

      const [session] = await tx
        .insert(checkoutSessions)
        .values({
          retailerId: params.retailerId,
          totalPaise: 0,
          paymentMethod: params.paymentMethod,
          deliveryAddress: params.deliveryAddress,
          notes: params.notes,
        })
        .returning();

      let sessionGrandTotal = 0;
      const createdOrders: Array<{
        orderId: number;
        orderNumber: string;
        distributorName: string;
        distributorUserId: number;
        totalPaise: number;
        routedViaAssigned: boolean;
      }> = [];

      let seq = 1;
      for (const [distributorId, distItems] of byDistributor.entries()) {
        const distributor = distItems[0].targetDistributor;
        const anyRoutedViaAssigned = distItems.some((d) => d.routedViaAssigned);
        let subtotal = 0;
        let tax = 0;
        let deliveryCharge = 0;
        let totalUnits = 0;

        for (const row of distItems) {
          const isCase = row.cartItem.buyMode === 'case';
          const effectivePrice = isCase
            ? resolveCasePricePaise(row.targetListing)
            : row.targetListing.wholesalePricePaise;
          const physicalUnits = isCase
            ? row.cartItem.quantity * row.targetListing.unitsPerCase
            : row.cartItem.quantity;
          const lineSub = effectivePrice * row.cartItem.quantity;
          subtotal += lineSub;
          tax += Math.round((lineSub * row.targetListing.gstPercent) / 100);
          deliveryCharge = Math.max(deliveryCharge, row.targetListing.deliveryChargePaise);
          totalUnits += physicalUnits;
        }

        let discount = 0;
        const matchingPromos = activePromos.filter(
          (p) =>
            (p.distributorId === null || p.distributorId === distributorId) &&
            totalUnits >= p.minQty &&
            p.discountPercent > 0
        );
        if (matchingPromos.length > 0) {
          matchingPromos.sort((a, b) => b.discountPercent - a.discountPercent);
          discount = Math.round((subtotal * matchingPromos[0].discountPercent) / 100);
        }

        const total = Math.max(0, subtotal - discount) + deliveryCharge + tax;
        sessionGrandTotal += total;

        const maxDays = Math.max(...distItems.map((r) => r.targetListing.deliveryEstimateDays));
        const orderNumber = `AM-${Date.now().toString().slice(-6)}-${seq++}`;

        const [order] = await tx
          .insert(supplierOrders)
          .values({
            orderNumber,
            sessionId: session.id,
            retailerId: params.retailerId,
            distributorId,
            status: 'Order Request Submitted',
            subtotalPaise: subtotal,
            discountPaise: discount,
            deliveryChargePaise: deliveryCharge,
            taxPaise: tax,
            totalPaise: total,
            paymentMethod: params.paymentMethod,
            paymentStatus: 'pending',
            deliveryEstimate: `${maxDays} business day(s) · ${distributor.deliverySchedule}`,
            deliveryContact: distributor.phone,
            deliveryNotes: params.notes,
          })
          .returning();

        for (const row of distItems) {
          const isCase = row.cartItem.buyMode === 'case';
          const effectivePrice = isCase
            ? resolveCasePricePaise(row.targetListing)
            : row.targetListing.wholesalePricePaise;
          const unitsPerCase = isCase ? row.targetListing.unitsPerCase : 1;
          const physicalUnits = isCase
            ? row.cartItem.quantity * row.targetListing.unitsPerCase
            : row.cartItem.quantity;

          await tx.insert(orderItems).values({
            supplierOrderId: order.id,
            productId: row.product.id,
            listingId: row.targetListing.id,
            productNameSnapshot: row.product.name,
            skuSnapshot: row.product.sku,
            packagingSnapshot: isCase
              ? `Case of ${unitsPerCase} × ${row.product.packagingSize} ${row.product.unit}`
              : `${row.product.packagingSize} / ${row.product.unit}`,
            mrpPaiseSnapshot: row.product.mrpPaise,
            unitPricePaiseSnapshot: effectivePrice,
            buyModeSnapshot: isCase ? 'case' : 'unit',
            unitsPerCaseSnapshot: unitsPerCase,
            quantity: row.cartItem.quantity,
            fulfilledQuantity: row.cartItem.quantity,
            lineTotalPaise: effectivePrice * row.cartItem.quantity,
          });

          const nextStock = Math.max(0, row.targetListing.stockQty - physicalUnits);
          const nextAvail =
            nextStock === 0 ? 'out_of_stock' : nextStock <= 25 ? 'low_stock' : 'available';
          await tx
            .update(distributorListings)
            .set({ stockQty: nextStock, availabilityStatus: nextAvail, updatedAt: new Date() })
            .where(eq(distributorListings.id, row.targetListing.id));

          if (row.sourceListing.id !== row.targetListing.id) {
            const srcStock = Math.max(0, row.sourceListing.stockQty - physicalUnits);
            const srcAvail =
              srcStock === 0 ? 'out_of_stock' : srcStock <= 25 ? 'low_stock' : 'available';
            await tx
              .update(distributorListings)
              .set({ stockQty: srcStock, availabilityStatus: srcAvail, updatedAt: new Date() })
              .where(eq(distributorListings.id, row.sourceListing.id));
          }
        }

        await tx.insert(orderStatusHistory).values({
          supplierOrderId: order.id,
          status: 'Order Request Submitted',
          note: anyRoutedViaAssigned
            ? `Order consolidated across company SKUs and routed directly to assigned verified distributor (${distributor.businessName}).`
            : 'Order placed by retailer and routed to distributor.',
          actorUserId: params.userId,
        });

        const eligibleAmount = Math.max(0, subtotal - discount);
        const commissionAmt = Math.round((eligibleAmount * distributor.commissionRate) / 100);
        await tx.insert(commissionRecords).values({
          supplierOrderId: order.id,
          distributorId,
          eligibleAmountPaise: eligibleAmount,
          commissionRate: distributor.commissionRate,
          commissionAmountPaise: commissionAmt,
          status: 'pending',
        });

        createdOrders.push({
          orderId: order.id,
          orderNumber,
          distributorName: distributor.businessName,
          distributorUserId: distributor.userId,
          totalPaise: total,
          routedViaAssigned: anyRoutedViaAssigned,
        });
      }

      await tx
        .update(checkoutSessions)
        .set({ totalPaise: sessionGrandTotal })
        .where(eq(checkoutSessions.id, session.id));

      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));

      return { sessionId: session.id, sessionGrandTotal, createdOrders };
    });

    // Dispatch notifications outside transaction
    for (const o of result.createdOrders) {
      await createNotification({
        userId: o.distributorUserId,
        eventType: 'new_order',
        title: `New Order Request ${o.orderNumber}`,
        body: o.routedViaAssigned
          ? `A linked retailer placed an all-company wholesale order worth ₹${(
              o.totalPaise / 100
            ).toFixed(2)} routed directly to you.`
          : `A retailer placed a wholesale order worth ₹${(o.totalPaise / 100).toFixed(2)}.`,
        relatedOrderId: o.orderId,
      });
      await createNotification({
        userId: params.userId,
        eventType: 'new_order',
        title: `Order Submitted: ${o.orderNumber}`,
        body: o.routedViaAssigned
          ? `Routed directly to your verified distributor (${o.distributorName}).`
          : `Sent to ${o.distributorName} for confirmation.`,
        relatedOrderId: o.orderId,
      });
    }

    await recordAuditLog(
      params.userId,
      'CHECKOUT_CREATED',
      'checkout_session',
      result.sessionId,
      `${result.createdOrders.length} supplier orders`
    );
    return result;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('empty') ||
        error.message.includes('minimum') ||
        error.message.includes('stock') ||
        error.message.includes('active'))
    ) {
      throw error;
    }
    wrapDbError('Checkout transaction failed', error);
  }
}

export async function getOrdersForRetailer(retailerId: number) {
  try {
    const orders = await db
      .select({
        order: supplierOrders,
        distributor: distributors,
      })
      .from(supplierOrders)
      .innerJoin(distributors, eq(supplierOrders.distributorId, distributors.id))
      .where(eq(supplierOrders.retailerId, retailerId))
      .orderBy(desc(supplierOrders.createdAt));

    if (orders.length === 0) return [];

    const orderIds = orders.map((o) => o.order.id);
    const [items, history] = await Promise.all([
      db.select().from(orderItems).where(inArray(orderItems.supplierOrderId, orderIds)),
      db
        .select()
        .from(orderStatusHistory)
        .where(inArray(orderStatusHistory.supplierOrderId, orderIds))
        .orderBy(asc(orderStatusHistory.createdAt)),
    ]);

    return orders.map(({ order, distributor }) => ({
      ...order,
      distributorName: distributor.businessName,
      distributorPhone: distributor.phone,
      distributorUpi: distributor.upiId,
      items: items.filter((i) => i.supplierOrderId === order.id),
      history: history.filter((h) => h.supplierOrderId === order.id),
    }));
  } catch (error) {
    wrapDbError('Failed to fetch retailer orders', error);
  }
}

export async function getDistributorDashboardData(distributorId: number) {
  try {
    const [distRows, myListings, orders, commissions, myPromos] = await Promise.all([
      db.select().from(distributors).where(eq(distributors.id, distributorId)).limit(1),
      db
        .select({
          listing: distributorListings,
          product: products,
          brand: brands,
          category: categories,
        })
        .from(distributorListings)
        .innerJoin(products, eq(distributorListings.productId, products.id))
        .innerJoin(brands, eq(products.brandId, brands.id))
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(eq(distributorListings.distributorId, distributorId))
        .orderBy(desc(distributorListings.updatedAt)),
      db
        .select({
          order: supplierOrders,
          retailer: retailers,
        })
        .from(supplierOrders)
        .innerJoin(retailers, eq(supplierOrders.retailerId, retailers.id))
        .where(eq(supplierOrders.distributorId, distributorId))
        .orderBy(desc(supplierOrders.createdAt)),
      db.select().from(commissionRecords).where(eq(commissionRecords.distributorId, distributorId)),
      db.select().from(promotions).where(eq(promotions.distributorId, distributorId)).orderBy(desc(promotions.createdAt)),
    ]);

    const orderIds = orders.map((o) => o.order.id);
    const items = orderIds.length
      ? await db.select().from(orderItems).where(inArray(orderItems.supplierOrderId, orderIds))
      : [];

    const hydratedOrders = orders.map(({ order, retailer }) => ({
      ...order,
      retailerName: retailer.businessName,
      retailerCity: `${retailer.zone}, ${retailer.city}`,
      retailerPhone: retailer.phone,
      items: items.filter((i) => i.supplierOrderId === order.id),
    }));

    const completedOrders = hydratedOrders.filter((o) => o.status === 'Delivered');
    const cancelledOrders = hydratedOrders.filter((o) => o.status === 'Cancelled');
    const pendingOrders = hydratedOrders.filter(
      (o) => o.status === 'Order Request Submitted' || o.status === 'Pending Distributor Confirmation'
    );
    const confirmedOrders = hydratedOrders.filter((o) =>
      ['Confirmed', 'Preparing Order', 'Dispatched', 'Out for Delivery'].includes(o.status)
    );

    const salesVolumePaise = hydratedOrders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.totalPaise, 0);

    const earnedCommissionPaise = commissions
      .filter((c) => c.status === 'earned')
      .reduce((sum, c) => sum + c.commissionAmountPaise, 0);

    const pendingCommissionPaise = commissions
      .filter((c) => c.status === 'pending')
      .reduce((sum, c) => sum + c.commissionAmountPaise, 0);

    const uniqueRetailers = new Set(hydratedOrders.map((o) => o.retailerId)).size;
    const retailerOrderCounts = new Map<number, number>();
    for (const o of hydratedOrders) {
      retailerOrderCounts.set(o.retailerId, (retailerOrderCounts.get(o.retailerId) || 0) + 1);
    }
    const repeatCustomers = Array.from(retailerOrderCounts.values()).filter((c) => c > 1).length;

    return {
      distributor: distRows[0],
      listings: myListings.map((r) => ({
        ...r.listing,
        productName: r.product.name,
        sku: r.product.sku,
        packagingSize: r.product.packagingSize,
        unit: r.product.unit,
        mrpPaise: r.product.mrpPaise,
        description: r.product.description,
        brandId: r.product.brandId,
        categoryId: r.product.categoryId,
        imageUrl: r.listing.customImageUrl || r.product.imageUrl,
        brandName: r.brand.name,
        categoryName: r.category.name,
      })),
      orders: hydratedOrders,
      promotions: myPromos,
      analytics: {
        totalOrders: hydratedOrders.length,
        pendingOrders: pendingOrders.length,
        confirmedOrders: confirmedOrders.length,
        completedOrders: completedOrders.length,
        cancelledOrders: cancelledOrders.length,
        cancellationRate: hydratedOrders.length ? Math.round((cancelledOrders.length / hydratedOrders.length) * 100) : 0,
        salesVolumePaise,
        avgOrderValuePaise: hydratedOrders.length ? Math.round(salesVolumePaise / hydratedOrders.length) : 0,
        earnedCommissionPaise,
        pendingCommissionPaise,
        activeListings: myListings.filter((l) => l.listing.isActive).length,
        uniqueRetailers,
        repeatCustomers,
      },
    };
  } catch (error) {
    wrapDbError('Failed to fetch distributor dashboard', error);
  }
}

export async function updateOrderStatus(params: {
  orderId: number;
  actorUserId: number;
  actorRole: string;
  actorRetailerId?: number | null;
  actorDistributorId?: number | null;
  status: OrderStatus;
  note?: string;
  rejectionReason?: string;
  deliveryNotes?: string;
  deliveryContact?: string;
  deliveryEstimate?: string;
}) {
  try {
    const [order] = await db.select().from(supplierOrders).where(eq(supplierOrders.id, params.orderId)).limit(1);
    if (!order) {
      throw new Error('Order not found.');
    }

    const isAdmin = params.actorRole === 'admin';
    const isOwnerDistributor = params.actorDistributorId && order.distributorId === params.actorDistributorId;
    const isOwnerRetailer = params.actorRetailerId && order.retailerId === params.actorRetailerId;

    if (!isAdmin && !isOwnerDistributor && !isOwnerRetailer) {
      throw new Error('You do not have permission to update this order.');
    }

    if (isOwnerRetailer && !isAdmin && !isOwnerDistributor) {
      const allowedRetailerStatuses: OrderStatus[] = ['Cancelled', 'Return Requested', 'Disputed'];
      if (!allowedRetailerStatuses.includes(params.status)) {
        throw new Error('Retailers can only cancel pending orders or submit return/dispute requests.');
      }
      if (
        params.status === 'Cancelled' &&
        !['Order Request Submitted', 'Pending Distributor Confirmation'].includes(order.status)
      ) {
        throw new Error('Confirmed orders cannot be cancelled directly; please raise a return or support request.');
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(supplierOrders)
        .set({
          status: params.status,
          rejectionReason: params.rejectionReason ?? order.rejectionReason,
          deliveryNotes: params.deliveryNotes ?? order.deliveryNotes,
          deliveryContact: params.deliveryContact ?? order.deliveryContact,
          deliveryEstimate: params.deliveryEstimate ?? order.deliveryEstimate,
          updatedAt: new Date(),
        })
        .where(eq(supplierOrders.id, order.id));

      await tx.insert(orderStatusHistory).values({
        supplierOrderId: order.id,
        status: params.status,
        note: params.note || params.rejectionReason || `Status updated to ${params.status}`,
        actorUserId: params.actorUserId,
      });

      if (params.status === 'Cancelled') {
        await tx
          .update(commissionRecords)
          .set({ status: 'reversed' })
          .where(eq(commissionRecords.supplierOrderId, order.id));
      } else if (params.status === 'Delivered' && order.paymentStatus === 'verified') {
        await tx
          .update(commissionRecords)
          .set({ status: 'earned' })
          .where(eq(commissionRecords.supplierOrderId, order.id));
      }
    });

    const [ret] = await db.select().from(retailers).where(eq(retailers.id, order.retailerId)).limit(1);
    const [dist] = await db.select().from(distributors).where(eq(distributors.id, order.distributorId)).limit(1);

    if (ret) {
      await createNotification({
        userId: ret.userId,
        eventType: 'order_status',
        title: `Order ${order.orderNumber}: ${params.status}`,
        body: params.note || params.rejectionReason || `Your order from ${dist?.businessName || 'Distributor'} is now ${params.status}.`,
        relatedOrderId: order.id,
      });
    }

    await recordAuditLog(params.actorUserId, 'ORDER_STATUS_UPDATED', 'supplier_order', order.id, params.status);
    return { success: true };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('permission') || error.message.includes('not found') || error.message.includes('Retailers'))) {
      throw error;
    }
    wrapDbError('Failed to update order status', error);
  }
}

export async function getAdminOverview() {
  try {
    await ensurePilotCatalogSeeded();

    const [
      allUsers,
      allRetailers,
      allDistributors,
      allProducts,
      allListings,
      allOrders,
      allCommissions,
      allComplaints,
      allCategories,
      allBrands,
      allPromos,
      recentAudit,
      allSupportTickets,
    ] = await Promise.all([
      db.select().from(users).orderBy(desc(users.createdAt)),
      db.select().from(retailers).orderBy(desc(retailers.createdAt)),
      db.select().from(distributors).orderBy(desc(distributors.createdAt)),
      db
        .select({ product: products, brand: brands, category: categories })
        .from(products)
        .innerJoin(brands, eq(products.brandId, brands.id))
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .orderBy(desc(products.createdAt)),
      db.select().from(distributorListings),
      db
        .select({
          order: supplierOrders,
          retailer: retailers,
          distributor: distributors,
        })
        .from(supplierOrders)
        .innerJoin(retailers, eq(supplierOrders.retailerId, retailers.id))
        .innerJoin(distributors, eq(supplierOrders.distributorId, distributors.id))
        .orderBy(desc(supplierOrders.createdAt)),
      db.select().from(commissionRecords),
      db
        .select({
          complaint: complaints,
          order: supplierOrders,
          retailer: retailers,
          distributor: distributors,
        })
        .from(complaints)
        .innerJoin(supplierOrders, eq(complaints.supplierOrderId, supplierOrders.id))
        .innerJoin(retailers, eq(complaints.retailerId, retailers.id))
        .innerJoin(distributors, eq(complaints.distributorId, distributors.id))
        .orderBy(desc(complaints.createdAt)),
      db.select().from(categories).orderBy(asc(categories.displayOrder)),
      db
        .select({
          brand: brands,
          categoryName: categories.name,
          categorySlug: categories.slug,
        })
        .from(brands)
        .leftJoin(categories, eq(brands.categoryId, categories.id))
        .orderBy(asc(brands.name)),
      db.select().from(promotions).orderBy(desc(promotions.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(25),
      db
        .select({ ticket: supportTickets, user: users })
        .from(supportTickets)
        .innerJoin(users, eq(supportTickets.userId, users.id))
        .orderBy(desc(supportTickets.createdAt)),
    ]);

    const nonCancelledOrders = allOrders.filter((o) => o.order.status !== 'Cancelled');
    const completedOrders = allOrders.filter((o) => o.order.status === 'Delivered');
    const cancelledOrders = allOrders.filter((o) => o.order.status === 'Cancelled');
    const gmvPaise = nonCancelledOrders.reduce((sum, o) => sum + o.order.totalPaise, 0);
    const earnedCommissionPaise = allCommissions
      .filter((c) => c.status === 'earned')
      .reduce((sum, c) => sum + c.commissionAmountPaise, 0);
    const pendingCommissionPaise = allCommissions
      .filter((c) => c.status === 'pending')
      .reduce((sum, c) => sum + c.commissionAmountPaise, 0);

    // Category performance from real order items
    const itemPerfRows = await db
      .select({
        categoryName: categories.name,
        lineTotalPaise: orderItems.lineTotalPaise,
      })
      .from(orderItems)
      .innerJoin(products, eq(orderItems.productId, products.id))
      .innerJoin(categories, eq(products.categoryId, categories.id));

    const categoryRevenueMap = new Map<string, number>();
    for (const row of itemPerfRows) {
      categoryRevenueMap.set(
        row.categoryName,
        (categoryRevenueMap.get(row.categoryName) || 0) + row.lineTotalPaise
      );
    }

    // Distributor performance metrics
    const distributorPerf = allDistributors.map((d) => {
      const distOrders = allOrders.filter((o) => o.order.distributorId === d.id);
      const distDelivered = distOrders.filter((o) => o.order.status === 'Delivered').length;
      const distGmv = distOrders
        .filter((o) => o.order.status !== 'Cancelled')
        .reduce((s, o) => s + o.order.totalPaise, 0);
      return {
        id: d.id,
        businessName: d.businessName,
        verificationStatus: d.verificationStatus,
        commissionRate: d.commissionRate,
        ordersCount: distOrders.length,
        deliveredCount: distDelivered,
        gmvPaise: distGmv,
        isDemo: d.isDemo,
      };
    });

    return {
      kpis: {
        registeredRetailers: allRetailers.length,
        verifiedDistributors: allDistributors.filter((d) => d.verificationStatus === 'verified').length,
        pendingDistributors: allDistributors.filter((d) => d.verificationStatus === 'pending').length,
        activeProducts: allProducts.filter((p) => p.product.isActive).length,
        activeListings: allListings.filter((l) => l.isActive).length,
        totalOrders: allOrders.length,
        completedOrders: completedOrders.length,
        gmvPaise,
        earnedCommissionPaise,
        pendingCommissionPaise,
        cancellationRate: allOrders.length ? Math.round((cancelledOrders.length / allOrders.length) * 100) : 0,
      },
      charts: {
        categoryPerformance: Array.from(categoryRevenueMap.entries()).map(([name, revenuePaise]) => ({
          name,
          revenuePaise,
        })),
        distributorPerformance: distributorPerf,
      },
      users: allUsers,
      retailers: allRetailers,
      distributors: allDistributors,
      products: allProducts.map((p) => ({
        ...p.product,
        brandName: p.brand.name,
        categoryName: p.category.name,
      })),
      orders: allOrders.map((o) => ({
        ...o.order,
        retailerName: o.retailer.businessName,
        distributorName: o.distributor.businessName,
      })),
      complaints: allComplaints.map((c) => ({
        ...c.complaint,
        orderNumber: c.order.orderNumber,
        retailerName: c.retailer.businessName,
        distributorName: c.distributor.businessName,
      })),
      categories: allCategories,
      brands: allBrands.map((b) => ({
        ...b.brand,
        categoryName: b.categoryName ?? null,
        categorySlug: b.categorySlug ?? null,
      })),
      promotions: allPromos,
      auditLogs: recentAudit,
      supportTickets: allSupportTickets.map((t) => ({
        ...t.ticket,
        userEmail: t.user.email,
        userName: t.user.fullName,
      })),
    };
  } catch (error) {
    wrapDbError('Failed to load admin overview', error);
  }
}

export async function getRetailerRecommendationsAndQuickReorder(userId: number, retailerId: number | null) {
  try {
    const favRows = await db.select().from(favorites).where(eq(favorites.userId, userId));
    let recentItems: Array<{
      productId: number;
      listingId: number;
      productName: string;
      brandName: string;
      packagingSize: string;
      unit: string;
      wholesalePricePaise: number;
      moq: number;
      stockQty: number;
      distributorName: string;
      imageUrl: string;
      orderCount: number;
      lastQuantity: number;
    }> = [];

    if (retailerId) {
      const pastOrders = await db
        .select({
          orderId: supplierOrders.id,
          createdAt: supplierOrders.createdAt,
        })
        .from(supplierOrders)
        .where(eq(supplierOrders.retailerId, retailerId))
        .orderBy(desc(supplierOrders.createdAt))
        .limit(20);

      if (pastOrders.length > 0) {
        const orderIds = pastOrders.map((o) => o.orderId);
        const rows = await db
          .select({
            item: orderItems,
            listing: distributorListings,
            product: products,
            brand: brands,
            distributor: distributors,
          })
          .from(orderItems)
          .innerJoin(distributorListings, eq(orderItems.listingId, distributorListings.id))
          .innerJoin(products, eq(distributorListings.productId, products.id))
          .innerJoin(brands, eq(products.brandId, brands.id))
          .innerJoin(distributors, eq(distributorListings.distributorId, distributors.id))
          .where(inArray(orderItems.supplierOrderId, orderIds));

        const agg = new Map<number, (typeof recentItems)[number]>();
        for (const r of rows) {
          if (!r.listing.isActive) continue;
          const existing = agg.get(r.listing.id);
          if (existing) {
            existing.orderCount += 1;
          } else {
            agg.set(r.listing.id, {
              productId: r.product.id,
              listingId: r.listing.id,
              productName: r.product.name,
              brandName: r.brand.name,
              packagingSize: r.product.packagingSize,
              unit: r.product.unit,
              wholesalePricePaise: r.listing.wholesalePricePaise,
              moq: r.listing.moq,
              stockQty: r.listing.stockQty,
              distributorName: r.distributor.businessName,
              imageUrl: r.product.imageUrl,
              orderCount: 1,
              lastQuantity: r.item.quantity,
            });
          }
        }
        recentItems = Array.from(agg.values()).sort((a, b) => b.orderCount - a.orderCount);
      }
    }

    return {
      favorites: favRows,
      quickReorderItems: recentItems,
    };
  } catch (error) {
    wrapDbError('Failed to load smart purchasing data', error);
  }
}
