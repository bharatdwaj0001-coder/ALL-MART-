export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  country: string;
  categoryId?: number | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  logoUrl?: string;
  description?: string;
  isActive: boolean;
}

export interface DistributorListing {
  id: number;
  productId: number;
  distributorId: number;
  wholesalePricePaise: number;
  moq: number;
  stockQty: number;
  availabilityStatus: 'available' | 'low_stock' | 'out_of_stock' | string;
  deliveryEstimateDays: number;
  deliveryChargePaise: number;
  gstPercent: number;
  caseEnabled: boolean;
  unitsPerCase: number;
  casePricePaise: number;
  caseMoq: number;
  customImageUrl?: string;
  isActive: boolean;
  distributorName: string;
  distributorCity: string;
  deliveryZones: string;
  deliverySchedule: string;
  upiId: string;
  isDemo: boolean;
}

export interface CatalogProduct {
  id: number;
  brandId: number;
  categoryId: number;
  name: string;
  sku: string;
  barcode: string;
  packagingSize: string;
  unit: string;
  mrpPaise: number;
  imageUrl: string;
  description: string;
  isActive: boolean;
  isDemo: boolean;
  brandName: string;
  brandSlug: string;
  brandLogoUrl?: string;
  categoryName: string;
  categorySlug: string;
  listings: DistributorListing[];
  bestPricePaise: number | null;
  supplierCount: number;
}

export interface Promotion {
  id: number;
  distributorId: number | null;
  categoryId: number | null;
  productId: number | null;
  title: string;
  description: string;
  promoType: string;
  minQty: number;
  discountPercent: number;
  validUntil: string;
  isBanner: boolean;
  isActive: boolean;
}

export interface CartItem {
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
}

export interface VerifiedDistributorOption {
  id: number;
  businessName: string;
  city: string;
  deliveryZones: string;
  deliverySchedule: string;
  phone: string;
}

export interface CartSupplierGroup {
  distributorId: number;
  distributorName: string;
  deliverySchedule: string;
  deliveryZones: string;
  minOrderValuePaise: number;
  upiId: string;
  isVerifiedAssigned?: boolean;
  items: CartItem[];
  subtotalPaise: number;
  discountPaise: number;
  appliedPromoTitle: string | null;
  deliveryChargePaise: number;
  taxPaise: number;
  totalPaise: number;
  totalUnits: number;
  hasValidationError: boolean;
}

export interface CartState {
  groups: CartSupplierGroup[];
  itemCount: number;
  grandTotalPaise: number;
  routedViaVerifiedDistributor?: boolean;
  assignedDistributor?: VerifiedDistributorOption | null;
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  role: 'retailer' | 'distributor' | 'admin' | string;
  status: string;
}

export interface RetailerProfile {
  id: number;
  userId: number;
  businessName: string;
  ownerName: string;
  gstin: string;
  verificationStatus: string;
  addressLine: string;
  city: string;
  zone: string;
  pincode: string;
  phone: string;
  assignedDistributorId?: number | null;
  notificationPrefs: {
    orderUpdates: boolean;
    promotions: boolean;
    emailAlerts: boolean;
  };
}

export interface DistributorProfile {
  id: number;
  userId: number;
  businessName: string;
  contactName: string;
  gstin: string;
  fssaiLicense: string;
  verificationStatus: string;
  city: string;
  deliveryZones: string;
  deliverySchedule: string;
  commissionRate: number;
  minOrderValuePaise: number;
  upiId: string;
  phone: string;
  isDemo: boolean;
}

export interface OrderItemRecord {
  id: number;
  supplierOrderId: number;
  productId: number;
  listingId: number;
  productNameSnapshot: string;
  skuSnapshot: string;
  packagingSnapshot: string;
  mrpPaiseSnapshot: number;
  unitPricePaiseSnapshot: number;
  buyModeSnapshot: string;
  unitsPerCaseSnapshot: number;
  quantity: number;
  fulfilledQuantity: number;
  lineTotalPaise: number;
}

export interface OrderHistoryRecord {
  id: number;
  status: string;
  note: string;
  createdAt: string;
}

export interface SupplierOrder {
  id: number;
  orderNumber: string;
  sessionId: number;
  retailerId: number;
  distributorId: number;
  status: string;
  subtotalPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  taxPaise: number;
  totalPaise: number;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference: string;
  rejectionReason: string;
  deliveryEstimate: string;
  deliveryNotes: string;
  deliveryContact: string;
  createdAt: string;
  updatedAt: string;
  distributorName?: string;
  distributorPhone?: string;
  distributorUpi?: string;
  retailerName?: string;
  retailerCity?: string;
  retailerPhone?: string;
  items: OrderItemRecord[];
  history?: OrderHistoryRecord[];
}

export interface NotificationItem {
  id: number;
  eventType: string;
  title: string;
  body: string;
  isRead: boolean;
  relatedOrderId: number | null;
  createdAt: string;
}

export interface QuickReorderItem {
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
}

export interface FavoriteRecord {
  id: number;
  targetType: string;
  targetId: number;
}

export interface ComplaintRecord {
  id: number;
  supplierOrderId: number;
  orderNumber?: string;
  retailerName?: string;
  distributorName?: string;
  issueType: string;
  description: string;
  status: string;
  resolutionNote: string;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: number;
  userId: number;
  supplierOrderId: number | null;
  orderNumber?: string | null;
  category: string;
  subject: string;
  message: string;
  contactPhone: string;
  status: string;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}
