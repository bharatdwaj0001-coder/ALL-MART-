import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Building2,
  Camera,
  CheckCircle2,
  Edit3,
  FolderKanban,
  ImagePlus,
  Package,
  Plus,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Brand, CatalogProduct, Category, DistributorProfile, Promotion, SupplierOrder } from '../types';
import { formatInr, formatShortDate, getStatusColorClass } from '../lib/format';
import { ProductImage } from './ProductImage';

interface DistributorPortalViewProps {
  catalogProducts: CatalogProduct[];
  onRefreshCatalog: () => Promise<void>;
}

interface CentralCatalogPayload {
  products: Array<{
    id: number;
    name: string;
    sku: string;
    packagingSize: string;
    unit: string;
    mrpPaise: number;
    imageUrl: string;
    brandName: string;
    categoryName: string;
  }>;
  brands: Brand[];
  categories: Category[];
}

interface ListingItem {
  id: number;
  productId: number;
  brandId?: number;
  categoryId?: number;
  productName: string;
  sku: string;
  packagingSize: string;
  unit: string;
  mrpPaise: number;
  description?: string;
  imageUrl: string;
  customImageUrl?: string;
  wholesalePricePaise: number;
  moq: number;
  stockQty: number;
  availabilityStatus: string;
  deliveryEstimateDays: number;
  deliveryChargePaise: number;
  gstPercent: number;
  caseEnabled: boolean;
  unitsPerCase: number;
  casePricePaise: number;
  caseMoq: number;
  isActive: boolean;
  brandName: string;
  categoryName: string;
}

interface DashboardPayload {
  distributor: DistributorProfile;
  listings: ListingItem[];
  orders: SupplierOrder[];
  promotions: Promotion[];
  analytics: {
    totalOrders: number;
    pendingOrders: number;
    confirmedOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    cancellationRate: number;
    salesVolumePaise: number;
    avgOrderValuePaise: number;
    earnedCommissionPaise: number;
    pendingCommissionPaise: number;
    activeListings: number;
    uniqueRetailers: number;
    repeatCustomers: number;
  };
}

const STUDIO_PRESET_IMAGES = [
  { label: 'Biscuits & Snacks', url: '/src/assets/images/product_biscuits_snacks_1795641211220.jpg' },
  { label: 'Beverages Multipack', url: '/src/assets/images/product_beverages_pack_1795641210875.jpg' },
  { label: 'Grocery & Staples', url: '/src/assets/images/product_grocery_staples_1795641211179.jpg' },
  { label: 'Personal & Home Care', url: '/src/assets/images/product_personal_homecare_1795641211411.jpg' },
];

export const DistributorPortalView: React.FC<DistributorPortalViewProps> = ({
  catalogProducts,
  onRefreshCatalog,
}) => {
  const { dbUser, distributor, apiFetch, signInWithGoogle, refreshMe } = useAuth();
  const [subTab, setSubTab] = useState<'listings' | 'orders' | 'companies' | 'promotions'>(
    'listings'
  );
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [centralCatalog, setCentralCatalog] = useState<CentralCatalogPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  // Distributor registration fields
  const [bizName, setBizName] = useState('');
  const [contactName, setContactName] = useState('');
  const [gstin, setGstin] = useState('');
  const [fssai, setFssai] = useState('');
  const [zones, setZones] = useState('South Zone, Central Zone');
  const [schedule, setSchedule] = useState('Mon–Sat · Next Business Day');
  const [upiId, setUpiId] = useState('');
  const [phone, setPhone] = useState('');
  const [registering, setRegistering] = useState(false);

  // Add Product & Listing Modal state
  const [showAddListing, setShowAddListing] = useState(false);
  const [listingMode, setListingMode] = useState<'existing' | 'new_product'>('new_product');
  const [newProductId, setNewProductId] = useState<number>(catalogProducts[0]?.id ?? 0);

  // New Product fields
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodPkg, setProdPkg] = useState('250 g');
  const [prodUnit, setProdUnit] = useState('pack');
  const [prodMrpInr, setProdMrpInr] = useState('45.00');
  const [prodBrandId, setProdBrandId] = useState('');
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandLogoUrl, setNewBrandLogoUrl] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodDesc, setProdDesc] = useState('');

  // Shared Listing Pricing, Case Buying & Photo fields
  const [newPriceInr, setNewPriceInr] = useState('38.00');
  const [newMoq, setNewMoq] = useState('20');
  const [newStock, setNewStock] = useState('500');
  const [newDeliveryDays, setNewDeliveryDays] = useState('2');
  const [newDeliveryChargeInr, setNewDeliveryChargeInr] = useState('0');
  const [newGstPercent, setNewGstPercent] = useState('5');
  const [newCaseEnabled, setNewCaseEnabled] = useState(true);
  const [newUnitsPerCase, setNewUnitsPerCase] = useState('24');
  const [newCasePriceInr, setNewCasePriceInr] = useState('875.00');
  const [newCaseMoq, setNewCaseMoq] = useState('1');
  const [photoUrl, setPhotoUrl] = useState(STUDIO_PRESET_IMAGES[0].url);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingListing, setSavingListing] = useState(false);

  // Edit existing listing + product modal
  const [editingListing, setEditingListing] = useState<ListingItem | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editPackagingSize, setEditPackagingSize] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editMrpInr, setEditMrpInr] = useState('');
  const [editBrandId, setEditBrandId] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPriceInr, setEditPriceInr] = useState('');
  const [editMoq, setEditMoq] = useState('');
  const [editStock, setEditStock] = useState('');
  const [editDeliveryDays, setEditDeliveryDays] = useState('');
  const [editDeliveryChargeInr, setEditDeliveryChargeInr] = useState('');
  const [editGstPercent, setEditGstPercent] = useState('5');
  const [editCaseEnabled, setEditCaseEnabled] = useState(false);
  const [editUnitsPerCase, setEditUnitsPerCase] = useState('12');
  const [editCasePriceInr, setEditCasePriceInr] = useState('');
  const [editCaseMoq, setEditCaseMoq] = useState('1');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');

  // Company (Brand) Create/Edit state
  const [editingCompany, setEditingCompany] = useState<Brand | null>(null);
  const [compName, setCompName] = useState('');
  const [compCategoryId, setCompCategoryId] = useState('');
  const [compNewCatName, setCompNewCatName] = useState('');
  const [compCountry, setCompCountry] = useState('India');
  const [compLogoUrl, setCompLogoUrl] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [savingCompany, setSavingCompany] = useState(false);

  // Category Create/Edit state
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  // Promotion form
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoMinQty, setPromoMinQty] = useState('25');
  const [promoDiscount, setPromoDiscount] = useState('5');

  // Payment verification modal
  const [paymentModalOrder, setPaymentModalOrder] = useState<SupplierOrder | null>(null);
  const [paymentRef, setPaymentRef] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!dbUser || !distributor) return;
    setLoading(true);
    setError(null);
    try {
      const [payload, central] = await Promise.all([
        apiFetch<DashboardPayload>('/api/distributor/dashboard'),
        apiFetch<CentralCatalogPayload>('/api/distributor/central-catalog'),
      ]);
      setData(payload);
      setCentralCatalog(central);
      if (central.products.length && !newProductId) setNewProductId(central.products[0].id);
      if (central.brands.length && !prodBrandId) setProdBrandId(String(central.brands[0].id));
      if (central.categories.length && !prodCatId) setProdCatId(String(central.categories[0].id));
    } catch (err: any) {
      setError(err.message || 'Failed to load distributor dashboard.');
    } finally {
      setLoading(false);
    }
  }, [dbUser, distributor, apiFetch, newProductId, prodBrandId, prodCatId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handlePhotoFileSelect = async (
    file: File | null | undefined,
    onSuccessUrl: (url: string) => void
  ) => {
    if (!file) return;
    setError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be 2 MB or smaller.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch<{ url: string }>('/api/uploads/product-image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      onSuccessUrl(res.url);
    } catch (err: any) {
      setError(err.message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRegisterDistributor = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistering(true);
    setError(null);
    try {
      await apiFetch('/api/distributor/profile', {
        method: 'POST',
        body: JSON.stringify({
          businessName: bizName,
          contactName,
          gstin,
          fssaiLicense: fssai,
          deliveryZones: zones,
          deliverySchedule: schedule,
          upiId,
          phone,
        }),
      });
      await refreshMe();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Failed to register distributor profile.');
    } finally {
      setRegistering(false);
    }
  };

  const handleOrderAction = async (orderId: number, status: string, extra?: Record<string, string>) => {
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...extra }),
      });
      await loadDashboard();
    } catch (err: any) {
      setError(err.message || 'Failed to update order.');
    }
  };

  const handleVerifyPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    try {
      await apiFetch(`/api/orders/${paymentModalOrder.id}/payment`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus: 'verified', paymentReference: paymentRef }),
      });
      setPaymentModalOrder(null);
      setPaymentRef('');
      await loadDashboard();
    } catch (err: any) {
      setError(err.message || 'Failed to verify payment.');
    }
  };

  const handleSaveNewListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSavingListing(true);
    try {
      const pricePaise = Math.round(parseFloat(newPriceInr) * 100);
      const deliveryPaise = Math.round((parseFloat(newDeliveryChargeInr) || 0) * 100);
      const unitsCase = Math.max(2, Number(newUnitsPerCase) || 12);
      const casePricePaise = newCaseEnabled
        ? Math.round((parseFloat(newCasePriceInr) || parseFloat(newPriceInr) * unitsCase) * 100)
        : 0;

      if (listingMode === 'new_product') {
        await apiFetch('/api/distributor/listings', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'new_product',
            productName: prodName,
            sku: prodSku,
            barcode: prodBarcode,
            packagingSize: prodPkg,
            unit: prodUnit,
            mrpPaise: Math.round(parseFloat(prodMrpInr) * 100),
            brandId: prodBrandId ? Number(prodBrandId) : undefined,
            newBrandName: newBrandName.trim() || undefined,
            newBrandLogoUrl: newBrandLogoUrl.trim() || undefined,
            categoryId: Number(prodCatId),
            description: prodDesc,
            imageUrl: photoUrl,
            customImageUrl: photoUrl,
            wholesalePricePaise: pricePaise,
            moq: Number(newMoq),
            stockQty: Number(newStock),
            deliveryEstimateDays: Number(newDeliveryDays),
            deliveryChargePaise: deliveryPaise,
            gstPercent: Number(newGstPercent),
            caseEnabled: newCaseEnabled,
            unitsPerCase: unitsCase,
            casePricePaise,
            caseMoq: Math.max(1, Number(newCaseMoq) || 1),
          }),
        });
        setProdName('');
        setProdSku('');
        setProdBarcode('');
        setNewBrandName('');
        setNewBrandLogoUrl('');
        setProdDesc('');
        setSuccessMsg('New product and distributor listing published.');
      } else {
        await apiFetch('/api/distributor/listings', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'existing',
            productId: newProductId,
            wholesalePricePaise: pricePaise,
            moq: Number(newMoq),
            stockQty: Number(newStock),
            deliveryEstimateDays: Number(newDeliveryDays),
            deliveryChargePaise: deliveryPaise,
            gstPercent: Number(newGstPercent),
            caseEnabled: newCaseEnabled,
            unitsPerCase: unitsCase,
            casePricePaise,
            caseMoq: Math.max(1, Number(newCaseMoq) || 1),
            customImageUrl: photoUrl,
          }),
        });
        setSuccessMsg('Distributor offer and photo saved.');
      }

      setShowAddListing(false);
      await loadDashboard();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Failed to save listing.');
    } finally {
      setSavingListing(false);
    }
  };

  const openEditListing = (l: ListingItem) => {
    setEditingListing(l);
    setEditProductName(l.productName);
    setEditPackagingSize(l.packagingSize);
    setEditUnit(l.unit);
    setEditMrpInr((l.mrpPaise / 100).toFixed(2));
    setEditBrandId(l.brandId ? String(l.brandId) : prodBrandId);
    setEditCategoryId(l.categoryId ? String(l.categoryId) : prodCatId);
    setEditDescription(l.description || '');
    setEditPriceInr((l.wholesalePricePaise / 100).toFixed(2));
    setEditMoq(String(l.moq));
    setEditStock(String(l.stockQty));
    setEditDeliveryDays(String(l.deliveryEstimateDays));
    setEditDeliveryChargeInr((l.deliveryChargePaise / 100).toFixed(0));
    setEditGstPercent(String(l.gstPercent ?? 5));
    setEditCaseEnabled(Boolean(l.caseEnabled));
    setEditUnitsPerCase(String(l.unitsPerCase || 12));
    setEditCasePriceInr(
      ((l.casePricePaise || l.wholesalePricePaise * (l.unitsPerCase || 12)) / 100).toFixed(2)
    );
    setEditCaseMoq(String(l.caseMoq || 1));
    setEditPhotoUrl(l.customImageUrl || l.imageUrl);
  };

  const handleSaveEditedListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    setError(null);
    const unitsCase = Math.max(2, Number(editUnitsPerCase) || 12);
    const casePricePaise = editCaseEnabled
      ? Math.round((parseFloat(editCasePriceInr) || parseFloat(editPriceInr) * unitsCase) * 100)
      : 0;
    try {
      await apiFetch(`/api/distributor/listings/${editingListing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          productName: editProductName,
          packagingSize: editPackagingSize,
          unit: editUnit,
          mrpPaise: Math.round(parseFloat(editMrpInr) * 100),
          brandId: editBrandId ? Number(editBrandId) : undefined,
          categoryId: editCategoryId ? Number(editCategoryId) : undefined,
          description: editDescription,
          wholesalePricePaise: Math.round(parseFloat(editPriceInr) * 100),
          moq: Number(editMoq),
          stockQty: Number(editStock),
          deliveryEstimateDays: Number(editDeliveryDays),
          deliveryChargePaise: Math.round((parseFloat(editDeliveryChargeInr) || 0) * 100),
          gstPercent: Number(editGstPercent),
          caseEnabled: editCaseEnabled,
          unitsPerCase: unitsCase,
          casePricePaise,
          caseMoq: Math.max(1, Number(editCaseMoq) || 1),
          customImageUrl: editPhotoUrl,
        }),
      });
      setEditingListing(null);
      setSuccessMsg('Product details, price, case options & photo updated.');
      await loadDashboard();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Could not update listing.');
    }
  };

  const handleToggleActiveListing = async (listingId: number, isActive: boolean) => {
    try {
      await apiFetch(`/api/distributor/listings/${listingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      });
      await loadDashboard();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Failed to update listing.');
    }
  };

  const startEditCompany = (b: Brand) => {
    setEditingCompany(b);
    setCompName(b.name);
    setCompCategoryId(b.categoryId ? String(b.categoryId) : '');
    setCompNewCatName('');
    setCompCountry(b.country || 'India');
    setCompLogoUrl(b.logoUrl || '');
    setCompDesc(b.description || '');
  };

  const resetCompanyForm = () => {
    setEditingCompany(null);
    setCompName('');
    setCompCategoryId('');
    setCompNewCatName('');
    setCompCountry('India');
    setCompLogoUrl('');
    setCompDesc('');
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSavingCompany(true);
    try {
      const payload = {
        name: compName,
        categoryId: compNewCatName.trim() ? undefined : compCategoryId ? Number(compCategoryId) : null,
        newCategoryName: compNewCatName.trim() || undefined,
        country: compCountry,
        logoUrl: compLogoUrl,
        description: compDesc,
      };
      if (editingCompany) {
        await apiFetch(`/api/companies/${editingCompany.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setSuccessMsg(`Updated company "${compName}", category & logo.`);
      } else {
        await apiFetch('/api/companies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccessMsg(`Created company "${compName}" with category & logo.`);
      }
      resetCompanyForm();
      await loadDashboard();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Could not save company.');
    } finally {
      setSavingCompany(false);
    }
  };

  const startEditCategory = (c: Category) => {
    setEditingCategory(c);
    setCatName(c.name);
    setCatDesc(c.description || '');
    setCatImageUrl(c.imageUrl || '');
  };

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDesc('');
    setCatImageUrl('');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSavingCategory(true);
    try {
      if (editingCategory) {
        await apiFetch(`/api/categories/${editingCategory.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: catName,
            description: catDesc,
            imageUrl: catImageUrl,
          }),
        });
        setSuccessMsg(`Updated category "${catName}".`);
      } else {
        await apiFetch('/api/categories', {
          method: 'POST',
          body: JSON.stringify({
            name: catName,
            description: catDesc,
            imageUrl: catImageUrl,
          }),
        });
        setSuccessMsg(`Created category "${catName}".`);
      }
      resetCategoryForm();
      await loadDashboard();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Could not save category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/distributor/promotions', {
        method: 'POST',
        body: JSON.stringify({
          title: promoTitle,
          description: promoDesc,
          minQty: Number(promoMinQty),
          discountPercent: Number(promoDiscount),
        }),
      });
      setPromoTitle('');
      setPromoDesc('');
      await loadDashboard();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message || 'Failed to create promotion.');
    }
  };

  if (!dbUser) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-neutral-200 rounded-xl p-8 space-y-3">
          <h1 className="text-2xl font-bold text-[#18181B]">Distributor & Supplier Portal</h1>
          <p className="text-sm text-neutral-600">
            Sign in with Google to register your FMCG distribution agency, upload product photos &
            case listings, manage company logos, and fulfil retailer wholesale orders.
          </p>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="mt-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
          >
            Sign In as Distributor
          </button>
        </div>
      </div>
    );
  }

  if (!distributor) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 pb-24">
        <form
          onSubmit={handleRegisterDistributor}
          className="bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div>
            <h1 className="text-2xl font-bold text-[#18181B]">Register Your Distribution Business</h1>
            <p className="text-sm text-neutral-600 mt-1">
              Submit your business & compliance details to join the ALL MART supplier network and
              start adding product photos, case buying options, and wholesale listings immediately.
            </p>
          </div>
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              required
              placeholder="Agency / Distributor Name *"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
            <input
              required
              placeholder="Primary Contact Name *"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
            <input
              required
              placeholder="GSTIN *"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg uppercase font-mono-nums"
            />
            <input
              required
              placeholder="FSSAI License No *"
              value={fssai}
              onChange={(e) => setFssai(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
            />
            <input
              required
              placeholder="Phone Number *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
            <input
              placeholder="Business UPI ID (for direct settlement)"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              value={zones}
              onChange={(e) => setZones(e.target.value)}
              placeholder="Delivery Zones"
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
            <input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="Delivery Schedule"
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={registering}
            className="w-full py-3 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
          >
            {registering ? 'Activating Supplier Account...' : 'Activate Distributor Account'}
          </button>
        </form>
      </div>
    );
  }

  const filteredOrders = (data?.orders || []).filter((o) => {
    const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      (o.retailerName || '').toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const centralProductsList = centralCatalog?.products || catalogProducts;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-24 lg:pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
            <span>
              Supplier Status: <strong className="text-[#16A34A]">Active</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              Platform Commission: {distributor.commissionRate}%
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#18181B] mt-0.5">{distributor.businessName}</h1>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            setError(null);
            setShowAddListing(true);
          }}
          className="px-4 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg flex items-center gap-2 shadow-xs"
        >
          <ImagePlus className="w-4 h-4" />
          <span>Add Product & Photo Listing</span>
        </motion.button>
      </div>

      {successMsg && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-[#16A34A] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </motion.div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Analytics KPI Grid */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            {
              label: 'Total Orders',
              value: String(data.analytics.totalOrders),
              sub: `${data.analytics.pendingOrders} pending`,
              subClass: 'text-[#D97706]',
            },
            {
              label: 'Completed',
              value: String(data.analytics.completedOrders),
              sub: `${data.analytics.cancellationRate}% cancel rate`,
              subClass: 'text-neutral-500',
              valClass: 'text-[#16A34A]',
            },
            {
              label: 'Sales Volume',
              value: formatInr(data.analytics.salesVolumePaise),
              sub: `AOV ${formatInr(data.analytics.avgOrderValuePaise)}`,
              subClass: 'text-neutral-500',
            },
            {
              label: 'Active Listings',
              value: String(data.analytics.activeListings),
              sub: 'Central SKUs',
              subClass: 'text-neutral-500',
            },
            {
              label: 'Retailer Reach',
              value: String(data.analytics.uniqueRetailers),
              sub: `${data.analytics.repeatCustomers} repeat buyers`,
              subClass: 'text-[#16A34A]',
            },
            {
              label: 'Marketplace Commission',
              value: formatInr(data.analytics.earnedCommissionPaise),
              sub: `${formatInr(data.analytics.pendingCommissionPaise)} pending`,
              subClass: 'text-neutral-500',
            },
          ].map((kpi, idx) => (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.03 }}
              className="bg-white border border-neutral-200 rounded-xl p-4"
            >
              <p className="text-xs text-neutral-500">{kpi.label}</p>
              <p className={`text-xl font-bold font-mono-nums mt-1 ${kpi.valClass || 'text-[#18181B]'}`}>
                {kpi.value}
              </p>
              <p className={`text-xs mt-0.5 font-mono-nums ${kpi.subClass}`}>{kpi.sub}</p>
            </motion.div>
          ))}
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="flex items-center gap-2 border-b border-neutral-200 overflow-x-auto">
        {(['listings', 'companies', 'orders', 'promotions'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setSubTab(t)}
            className={`relative px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              subTab === t ? 'text-[#18181B]' : 'text-neutral-500 hover:text-[#18181B]'
            }`}
          >
            <span>
              {t === 'orders'
                ? `Order Management (${data?.orders.length || 0})`
                : t === 'listings'
                ? `Product Listings & Photos (${data?.listings.length || 0})`
                : t === 'companies'
                ? `Companies & Categories (${centralCatalog?.brands.length || 0})`
                : `Promotions (${data?.promotions.length || 0})`}
            </span>
            {subTab === t && (
              <motion.span
                layoutId="dist-subtab-underline"
                className="absolute bottom-0 inset-x-0 h-0.5 bg-[#DC2626]"
              />
            )}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="h-52 bg-white border border-neutral-200 rounded-xl animate-pulse" />
      ) : subTab === 'orders' ? (
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              placeholder="Search order ID or retailer..."
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg w-64"
            />
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="Order Request Submitted">Order Request Submitted</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Preparing Order">Preparing Order</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Out for Delivery">Out for Delivery</option>
              <option value="Delivered">Delivered</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">Retailer</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Items & Qty</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Status & Payment</th>
                  <th className="py-3 px-4 text-right">Fulfilment Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-neutral-500">
                      No matching orders found.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const totalPhysicalUnits = order.items.reduce(
                      (s, i) =>
                        s +
                        (i.buyModeSnapshot === 'case'
                          ? i.quantity * Math.max(1, i.unitsPerCaseSnapshot)
                          : i.quantity),
                      0
                    );
                    return (
                      <tr key={order.id} className="hover:bg-neutral-50">
                        <td className="py-3.5 px-4 font-mono-nums font-bold text-[#18181B]">
                          {order.orderNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#18181B]">{order.retailerName}</div>
                          <div className="text-xs text-neutral-500">{order.retailerCity}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-neutral-600">
                          {formatShortDate(order.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-medium text-[#18181B]">
                            {order.items.length} SKU(s) · {totalPhysicalUnits} units
                          </div>
                          <div className="text-neutral-500 truncate max-w-[200px]">
                            {order.items.map((i) => i.productNameSnapshot).join(', ')}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-nums font-bold text-[#18181B]">
                          {formatInr(order.totalPaise)}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className={`font-semibold ${getStatusColorClass(order.status)}`}>
                            {order.status}
                          </div>
                          <div className="text-neutral-500 uppercase">
                            {order.paymentMethod} · {order.paymentStatus}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {order.status === 'Order Request Submitted' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOrderAction(order.id, 'Confirmed')}
                                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-md"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleOrderAction(order.id, 'Cancelled', {
                                    rejectionReason: 'Rejected by distributor due to route/stock constraints.',
                                  })
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-md"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {order.status === 'Confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(order.id, 'Preparing Order')}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-md"
                            >
                              Mark Preparing
                            </button>
                          )}
                          {order.status === 'Preparing Order' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(order.id, 'Dispatched')}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-md"
                            >
                              Dispatch Order
                            </button>
                          )}
                          {order.status === 'Dispatched' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(order.id, 'Out for Delivery')}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-md"
                            >
                              Out for Delivery
                            </button>
                          )}
                          {order.status === 'Out for Delivery' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(order.id, 'Delivered')}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-md"
                            >
                              Mark Delivered
                            </button>
                          )}
                          {order.paymentStatus !== 'verified' && order.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => setPaymentModalOrder(order)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-[#18181B] border border-neutral-300 rounded-md"
                            >
                              Verify Payment
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'listings' ? (
        <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
            <span className="text-sm font-bold text-[#18181B]">
              Your Active & Draft Product Listings
            </span>
            <button
              type="button"
              onClick={() => setShowAddListing(true)}
              className="text-xs font-semibold text-[#DC2626] hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Photo / Product</span>
            </button>
          </div>
          {(data?.listings || []).length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#18181B]">No product listings yet</p>
              <p className="text-sm text-neutral-500">
                Add your first FMCG product with photo, unit/case wholesale price, and MOQ to start
                receiving retailer orders.
              </p>
              <button
                type="button"
                onClick={() => setShowAddListing(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg"
              >
                Add Product & Photo
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                  <th className="py-3 px-4">Photo & Product</th>
                  <th className="py-3 px-4 text-right">MRP</th>
                  <th className="py-3 px-4 text-right">Unit / Case Price</th>
                  <th className="py-3 px-4 text-right">MOQ</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {(data?.listings || []).map((l) => (
                  <tr key={l.id} className="hover:bg-neutral-50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <ProductImage
                          src={l.imageUrl}
                          alt={l.productName}
                          className="w-12 h-10 object-cover rounded-lg border border-neutral-200 shrink-0"
                        />
                        <div>
                          <div className="font-semibold text-[#18181B]">{l.productName}</div>
                          <div className="text-xs text-neutral-500">
                            {l.brandName} · {l.categoryName} · {l.sku} · {l.packagingSize}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums text-neutral-500">
                      {formatInr(l.mrpPaise)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums">
                      <div className="font-bold text-[#18181B]">
                        {formatInr(l.wholesalePricePaise)}/{l.unit}
                      </div>
                      {l.caseEnabled && (
                        <div className="text-[11px] font-semibold text-[#16A34A]">
                          Case ({l.unitsPerCase}): {formatInr(l.casePricePaise)}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums text-xs">
                      <div>{l.moq} {l.unit}s</div>
                      {l.caseEnabled && (
                        <div className="text-neutral-500">{l.caseMoq} case(s)</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums text-xs">
                      <div className="font-semibold text-[#18181B]">{l.stockQty}</div>
                      {l.caseEnabled && (
                        <div className="text-neutral-500">
                          {Math.floor(l.stockQty / Math.max(1, l.unitsPerCase))} cases
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={getStatusColorClass(l.availabilityStatus)}>
                        {l.availabilityStatus.replace('_', ' ')}
                      </span>
                      {!l.isActive && <span className="ml-1.5 text-neutral-400">(Paused)</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditListing(l)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#18181B] border border-neutral-300 rounded-md hover:bg-neutral-100 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit Price, Photo & Details</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActiveListing(l.id, !l.isActive)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#18181B] bg-neutral-100 rounded-md hover:bg-neutral-200"
                      >
                        {l.isActive ? 'Pause' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : subTab === 'companies' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Companies (Brands) Editor & Directory */}
          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={handleSaveCompany}
              className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#DC2626]" />
                  <h2 className="text-base font-bold text-[#18181B]">
                    {editingCompany ? `Edit Company — ${editingCompany.name}` : 'Add FMCG Company'}
                  </h2>
                </div>
                {editingCompany && (
                  <button
                    type="button"
                    onClick={resetCompanyForm}
                    className="text-xs font-semibold text-neutral-500 hover:text-[#18181B]"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-4 items-start p-3 border border-neutral-200 rounded-xl bg-[#F8F9FA]">
                <div className="w-16 h-16 rounded-xl border border-neutral-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                  {compLogoUrl ? (
                    <ProductImage
                      src={compLogoUrl}
                      alt={compName || 'Company logo'}
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <span className="text-lg font-extrabold text-[#DC2626]">
                      {(compName || 'C').charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex-1 space-y-2 w-full">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload Company Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        handlePhotoFileSelect(e.target.files?.[0], (url) => setCompLogoUrl(url))
                      }
                    />
                  </label>
                  <input
                    type="text"
                    value={compLogoUrl}
                    onChange={(e) => setCompLogoUrl(e.target.value)}
                    placeholder="Or paste HTTPS logo URL..."
                    className="w-full px-3 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-medium text-neutral-700">
                  Company Name *
                  <input
                    required
                    placeholder="e.g., Britannia Industries"
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Company Category
                  <select
                    value={compCategoryId}
                    onChange={(e) => setCompCategoryId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  >
                    <option value="">Select category...</option>
                    {(centralCatalog?.categories || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Or New Category Name
                  <input
                    placeholder="Optional new category"
                    value={compNewCatName}
                    onChange={(e) => setCompNewCatName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Origin Country
                  <input
                    placeholder="India"
                    value={compCountry}
                    onChange={(e) => setCompCountry(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
              </div>
              <input
                placeholder="Short company tagline or portfolio summary (optional)"
                value={compDesc}
                onChange={(e) => setCompDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={savingCompany || uploadingPhoto}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg"
              >
                {savingCompany
                  ? 'Saving Company...'
                  : editingCompany
                  ? 'Update Company & Logo'
                  : 'Create Company'}
              </button>
            </form>

            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#18181B]">
                FMCG Companies Directory ({centralCatalog?.brands.length || 0})
              </div>
              <div className="divide-y divide-neutral-100">
                {(centralCatalog?.brands || []).map((b) => (
                  <div
                    key={b.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg border border-neutral-200 bg-[#F8F9FA] flex items-center justify-center overflow-hidden shrink-0">
                        {b.logoUrl ? (
                          <ProductImage
                            src={b.logoUrl}
                            alt={b.name}
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <span className="text-sm font-bold text-[#DC2626]">
                            {b.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#18181B] truncate">{b.name}</p>
                        <p className="text-xs text-neutral-500 truncate">
                          {b.categoryName ? `${b.categoryName} · ` : ''}
                          {b.country}
                          {b.description ? ` · ${b.description}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditCompany(b)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#18181B] border border-neutral-300 rounded-lg hover:bg-neutral-100 inline-flex items-center gap-1 shrink-0"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit Logo & Info</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Categories Editor & Directory */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleSaveCategory}
              className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-[#18181B]" />
                  <h2 className="text-base font-bold text-[#18181B]">
                    {editingCategory ? `Edit Category — ${editingCategory.name}` : 'Add Category'}
                  </h2>
                </div>
                {editingCategory && (
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="text-xs font-semibold text-neutral-500 hover:text-[#18181B]"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <input
                required
                placeholder="Category Name *"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
              <input
                placeholder="Short category description"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>Upload Icon/Image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handlePhotoFileSelect(e.target.files?.[0], (url) => setCatImageUrl(url))
                    }
                  />
                </label>
                <input
                  placeholder="Optional image URL"
                  value={catImageUrl}
                  onChange={(e) => setCatImageUrl(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs border border-neutral-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingCategory || uploadingPhoto}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg"
              >
                {savingCategory
                  ? 'Saving Category...'
                  : editingCategory
                  ? 'Update Category'
                  : 'Create Category'}
              </button>
            </form>

            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#18181B]">
                Product Categories ({centralCatalog?.categories.length || 0})
              </div>
              <div className="divide-y divide-neutral-100 max-h-[420px] overflow-y-auto">
                {(centralCatalog?.categories || []).map((c) => (
                  <div
                    key={c.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-neutral-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">{c.name}</p>
                      {c.description && (
                        <p className="text-xs text-neutral-500 truncate">{c.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditCategory(c)}
                      className="px-2.5 py-1 text-xs font-semibold text-[#18181B] border border-neutral-300 rounded-lg hover:bg-neutral-100 shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreatePromo}
            className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#DC2626]" />
              <h2 className="text-base font-bold text-[#18181B]">Create Wholesale Promotion</h2>
            </div>
            <input
              required
              placeholder="Offer Title (e.g., Buy 30 Cases, Save 5%)"
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
            <textarea
              required
              rows={3}
              placeholder="Terms & eligible SKUs"
              value={promoDesc}
              onChange={(e) => setPromoDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-neutral-600">
                Min Qty
                <input
                  type="number"
                  min={1}
                  value={promoMinQty}
                  onChange={(e) => setPromoMinQty(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                />
              </label>
              <label className="text-xs text-neutral-600">
                Discount (%)
                <input
                  type="number"
                  min={1}
                  max={50}
                  step="0.5"
                  value={promoDiscount}
                  onChange={(e) => setPromoDiscount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
            >
              Publish Offer
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#18181B]">Active Supplier Promotions</h2>
            {(data?.promotions || []).length === 0 ? (
              <p className="text-xs text-neutral-500">No supplier-funded promotions created yet.</p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {(data?.promotions || []).map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[#18181B]">{p.title}</p>
                      <p className="text-xs text-neutral-600">{p.description}</p>
                    </div>
                    <span className="font-mono-nums text-sm font-bold text-[#16A34A]">
                      -{p.discountPercent}% (Min {p.minQty})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Product & Photo Listing Modal */}
      <AnimatePresence>
        {showAddListing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAddListing(false);
            }}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onSubmit={handleSaveNewListing}
              className="bg-white rounded-2xl border border-neutral-200 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#18181B]">
                    Add Product & Photo Listing
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Publish a new FMCG SKU with photo & case pricing, or submit an offer on an existing SKU.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddListing(false)}
                  aria-label="Close modal"
                  className="p-2 text-neutral-500 hover:text-[#18181B] rounded-lg hover:bg-neutral-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mode Switcher */}
              <div className="px-6 pt-4">
                <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setListingMode('new_product')}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                      listingMode === 'new_product'
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-neutral-600 hover:text-[#18181B]'
                    }`}
                  >
                    Add New Product + Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setListingMode('existing')}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                      listingMode === 'existing'
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-neutral-600 hover:text-[#18181B]'
                    }`}
                  >
                    List Existing Central SKU
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Photo Upload & Preview Section */}
                <div className="border border-neutral-200 rounded-xl p-4 bg-[#F8F9FA] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#18181B] flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-[#DC2626]" />
                      Product Photo (JPEG / PNG / WebP, max 2 MB)
                    </span>
                    {uploadingPhoto && (
                      <span className="text-xs font-medium text-[#DC2626]">Uploading photo...</span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    <ProductImage
                      src={photoUrl}
                      alt="Product preview"
                      className="w-28 h-24 object-cover rounded-lg border border-neutral-300 bg-white shrink-0"
                    />
                    <div className="flex-1 space-y-2.5 w-full">
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo from Device</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            handlePhotoFileSelect(e.target.files?.[0], (url) => setPhotoUrl(url))
                          }
                        />
                      </label>

                      <div className="flex flex-wrap gap-1.5">
                        {STUDIO_PRESET_IMAGES.map((preset) => (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => setPhotoUrl(preset.url)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border ${
                              photoUrl === preset.url
                                ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                                : 'border-neutral-300 bg-white text-neutral-600'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <input
                        type="url"
                        value={photoUrl}
                        onChange={(e) => setPhotoUrl(e.target.value)}
                        placeholder="Or paste HTTPS image URL..."
                        className="w-full px-3 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                </div>

                {listingMode === 'new_product' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs font-medium text-neutral-700">
                        Product Name *
                        <input
                          required
                          placeholder="e.g., Britannia Good Day Cashew"
                          value={prodName}
                          onChange={(e) => setProdName(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        SKU Code *
                        <input
                          required
                          placeholder="e.g., BRT-GD-200G"
                          value={prodSku}
                          onChange={(e) => setProdSku(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums uppercase"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="text-xs font-medium text-neutral-700">
                        Category *
                        <select
                          value={prodCatId}
                          onChange={(e) => setProdCatId(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        >
                          {(centralCatalog?.categories || []).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs font-medium text-neutral-700">
                        Existing Company
                        <select
                          value={prodBrandId}
                          onChange={(e) => setProdBrandId(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        >
                          {(centralCatalog?.brands || []).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs font-medium text-neutral-700">
                        Or New Company Name
                        <input
                          placeholder="Optional new company"
                          value={newBrandName}
                          onChange={(e) => setNewBrandName(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </label>
                    </div>

                    {newBrandName.trim() && (
                      <div className="p-3 bg-[#F8F9FA] border border-neutral-200 rounded-lg flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload New Company Logo</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) =>
                              handlePhotoFileSelect(e.target.files?.[0], (url) =>
                                setNewBrandLogoUrl(url)
                              )
                            }
                          />
                        </label>
                        <input
                          type="text"
                          value={newBrandLogoUrl}
                          onChange={(e) => setNewBrandLogoUrl(e.target.value)}
                          placeholder="Or company logo HTTPS URL"
                          className="flex-1 px-3 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="text-xs font-medium text-neutral-700">
                        Packaging Size *
                        <input
                          required
                          placeholder="200 g"
                          value={prodPkg}
                          onChange={(e) => setProdPkg(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        Unit *
                        <input
                          required
                          placeholder="pack / bottle"
                          value={prodUnit}
                          onChange={(e) => setProdUnit(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        MRP (₹) *
                        <input
                          required
                          type="number"
                          step="0.01"
                          value={prodMrpInr}
                          onChange={(e) => setProdMrpInr(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        Barcode
                        <input
                          placeholder="890..."
                          value={prodBarcode}
                          onChange={(e) => setProdBarcode(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                        />
                      </label>
                    </div>

                    <input
                      placeholder="Short product description (optional)"
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Select Central Catalog SKU *
                    </label>
                    <select
                      value={newProductId}
                      onChange={(e) => setNewProductId(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                    >
                      {centralProductsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.packagingSize}) — MRP {formatInr(p.mrpPaise)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Unit Pricing & Fulfilment Terms */}
                <div className="pt-3 border-t border-neutral-200 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="text-xs font-medium text-neutral-700">
                    Unit Wholesale Price (₹) *
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newPriceInr}
                      onChange={(e) => setNewPriceInr(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Unit MOQ *
                    <input
                      type="number"
                      min={1}
                      required
                      value={newMoq}
                      onChange={(e) => setNewMoq(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Total Stock (Units) *
                    <input
                      type="number"
                      min={0}
                      required
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Delivery Est. (Days)
                    <input
                      type="number"
                      min={1}
                      required
                      value={newDeliveryDays}
                      onChange={(e) => setNewDeliveryDays(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Delivery Charge (₹)
                    <input
                      type="number"
                      min={0}
                      value={newDeliveryChargeInr}
                      onChange={(e) => setNewDeliveryChargeInr(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    GST (%)
                    <input
                      type="number"
                      min={0}
                      max={28}
                      value={newGstPercent}
                      onChange={(e) => setNewGstPercent(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                </div>

                {/* Case / Master Carton Buying Options */}
                <div className="p-4 rounded-xl border border-neutral-200 bg-[#F8F9FA] space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-bold text-[#18181B]">
                      <Package className="w-4 h-4 text-[#DC2626]" />
                      Enable Case / Master Carton Buying
                    </span>
                    <input
                      type="checkbox"
                      checked={newCaseEnabled}
                      onChange={(e) => setNewCaseEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#DC2626]"
                    />
                  </label>

                  {newCaseEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <label className="text-xs font-medium text-neutral-700">
                        Units per Case *
                        <input
                          type="number"
                          min={2}
                          required
                          value={newUnitsPerCase}
                          onChange={(e) => setNewUnitsPerCase(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white font-mono-nums"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        Case Price (₹) *
                        <input
                          type="number"
                          step="0.01"
                          min={1}
                          required
                          value={newCasePriceInr}
                          onChange={(e) => setNewCasePriceInr(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white font-mono-nums"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        Case MOQ *
                        <input
                          type="number"
                          min={1}
                          required
                          value={newCaseMoq}
                          onChange={(e) => setNewCaseMoq(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white font-mono-nums"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-neutral-200 bg-[#F8F9FA] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddListing(false)}
                  className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingListing || uploadingPhoto}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg"
                >
                  {savingListing ? 'Publishing...' : 'Publish Product Listing'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Listing, Product Details, Case Pricing & Photo Modal */}
      <AnimatePresence>
        {editingListing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingListing(null);
            }}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onSubmit={handleSaveEditedListing}
              className="bg-white rounded-2xl border border-neutral-200 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#18181B] truncate pr-4">
                  Edit Price, Photo & Details — {editingListing.productName}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="p-1.5 text-neutral-500 hover:text-[#18181B]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="flex items-center gap-4 p-3 border border-neutral-200 rounded-xl bg-[#F8F9FA]">
                  <ProductImage
                    src={editPhotoUrl}
                    alt={editProductName || editingListing.productName}
                    className="w-20 h-16 object-cover rounded-lg border border-neutral-300 bg-white shrink-0"
                  />
                  <div className="space-y-2 flex-1">
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload New Photo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handlePhotoFileSelect(e.target.files?.[0], (url) => setEditPhotoUrl(url))
                        }
                      />
                    </label>
                    <input
                      type="text"
                      value={editPhotoUrl}
                      onChange={(e) => setEditPhotoUrl(e.target.value)}
                      placeholder="Photo URL"
                      className="w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white"
                    />
                  </div>
                </div>

                {/* Product Metadata Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-neutral-700">
                    Product Name
                    <input
                      required
                      value={editProductName}
                      onChange={(e) => setEditProductName(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Company / Brand
                    <select
                      value={editBrandId}
                      onChange={(e) => setEditBrandId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                    >
                      {(centralCatalog?.brands || []).map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Category
                    <select
                      value={editCategoryId}
                      onChange={(e) => setEditCategoryId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                    >
                      {(centralCatalog?.categories || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    MRP (₹)
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={editMrpInr}
                      onChange={(e) => setEditMrpInr(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Packaging Size
                    <input
                      required
                      value={editPackagingSize}
                      onChange={(e) => setEditPackagingSize(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Unit
                    <input
                      required
                      value={editUnit}
                      onChange={(e) => setEditUnit(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                    />
                  </label>
                </div>

                <label className="block text-xs font-medium text-neutral-700">
                  Product Description
                  <input
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Short product description..."
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>

                {/* Pricing & Stock */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-200">
                  <label className="text-xs font-medium text-neutral-700">
                    Wholesale Price (₹)
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={editPriceInr}
                      onChange={(e) => setEditPriceInr(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Unit MOQ
                    <input
                      type="number"
                      min={1}
                      required
                      value={editMoq}
                      onChange={(e) => setEditMoq(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Stock Qty (Units)
                    <input
                      type="number"
                      min={0}
                      required
                      value={editStock}
                      onChange={(e) => setEditStock(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Delivery Est. (Days)
                    <input
                      type="number"
                      min={1}
                      required
                      value={editDeliveryDays}
                      onChange={(e) => setEditDeliveryDays(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    Delivery Charge (₹)
                    <input
                      type="number"
                      min={0}
                      value={editDeliveryChargeInr}
                      onChange={(e) => setEditDeliveryChargeInr(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700">
                    GST (%)
                    <input
                      type="number"
                      min={0}
                      max={28}
                      value={editGstPercent}
                      onChange={(e) => setEditGstPercent(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </label>
                </div>

                {/* Case Buying Editor */}
                <div className="p-4 rounded-xl border border-neutral-200 bg-[#F8F9FA] space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-bold text-[#18181B]">
                      <Package className="w-4 h-4 text-[#DC2626]" />
                      Enable Case / Master Carton Buying
                    </span>
                    <input
                      type="checkbox"
                      checked={editCaseEnabled}
                      onChange={(e) => setEditCaseEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#DC2626]"
                    />
                  </label>

                  {editCaseEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <label className="text-xs font-medium text-neutral-700">
                        Units per Case
                        <input
                          type="number"
                          min={2}
                          required
                          value={editUnitsPerCase}
                          onChange={(e) => setEditUnitsPerCase(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white font-mono-nums"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        Case Price (₹)
                        <input
                          type="number"
                          step="0.01"
                          min={1}
                          required
                          value={editCasePriceInr}
                          onChange={(e) => setEditCasePriceInr(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white font-mono-nums"
                        />
                      </label>
                      <label className="text-xs font-medium text-neutral-700">
                        Case MOQ
                        <input
                          type="number"
                          min={1}
                          required
                          value={editCaseMoq}
                          onChange={(e) => setEditCaseMoq(e.target.value)}
                          className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white font-mono-nums"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-neutral-200 bg-[#F8F9FA] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingPhoto}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
                >
                  Save Changes
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Verify Payment Modal */}
      {paymentModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleVerifyPayment}
            className="bg-white rounded-xl border border-neutral-200 max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
              <h2 className="text-lg font-bold text-[#18181B]">
                Verify Payment — {paymentModalOrder.orderNumber}
              </h2>
            </div>
            <p className="text-xs text-neutral-600">
              Record the verified UTR, UPI transaction ID, or COD cash receipt reference for{' '}
              <strong className="font-mono-nums">{formatInr(paymentModalOrder.totalPaise)}</strong>.
            </p>
            <input
              required
              placeholder="Transaction / Receipt Reference ID"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#16A34A] rounded-lg"
              >
                Confirm Payment Received
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
