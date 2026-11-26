import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Bookmark,
  Building2,
  Candy,
  Cookie,
  CupSoda,
  Edit3,
  Layers,
  MapPin,
  Milk,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SprayCan,
  Store,
  Upload,
  Wheat,
  X,
} from 'lucide-react';
import {
  Brand,
  CatalogProduct,
  Category,
  DistributorListing,
  Promotion,
} from '../types';
import { availabilityLabel, formatInr } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { ProductImage } from './ProductImage';

interface MarketplaceViewProps {
  products: CatalogProduct[];
  categories: Category[];
  brands: Brand[];
  promotions: Promotion[];
  distributors: Array<{ id: number; businessName: string; city: string; isDemo: boolean }>;
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onSelectCategory: (slug: string) => void;
  selectedBrandId: string;
  onSelectBrandId: (id: string) => void;
  selectedDistributorId: string;
  onSelectDistributorId: (id: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  onCompareProduct: (product: CatalogProduct) => void;
  onAddedToCart: () => void;
  onRefreshCatalog: () => Promise<void>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  categoriesSectionRef: React.RefObject<HTMLDivElement | null>;
}

function getCategoryImage(slug: string): string {
  switch (slug) {
    case 'all':
      return '/src/assets/images/promo_kirana_restock_1795644586692.jpg';
    case 'biscuits-snacks':
      return '/src/assets/images/product_biscuits_snacks_1795641211220.jpg';
    case 'beverages':
      return '/src/assets/images/product_beverages_pack_1795641210875.jpg';
    case 'grocery-staples':
      return '/src/assets/images/product_grocery_staples_1795641211179.jpg';
    case 'dairy-packaged-food':
      return '/src/assets/images/category_dairy_food_1795644587322.jpg';
    case 'personal-care':
    case 'home-care':
    case 'cleaning-products':
      return '/src/assets/images/product_personal_homecare_1795641211411.jpg';
    case 'confectionery':
      return '/src/assets/images/category_confectionery_1795644586576.jpg';
    default:
      return '/src/assets/images/hero_wholesale_banner_1795641210580.jpg';
  }
}

function getPromoImage(index: number): string {
  const gallery = [
    '/src/assets/images/promo_kirana_restock_1795644586692.jpg',
    '/src/assets/images/product_biscuits_snacks_1795641211220.jpg',
    '/src/assets/images/product_beverages_pack_1795641210875.jpg',
    '/src/assets/images/product_grocery_staples_1795641211179.jpg',
  ];
  return gallery[index % gallery.length];
}

function getCategoryIcon(slug: string) {
  switch (slug) {
    case 'biscuits-snacks':
      return Cookie;
    case 'beverages':
      return CupSoda;
    case 'grocery-staples':
      return Wheat;
    case 'dairy-packaged-food':
      return Milk;
    case 'personal-care':
      return Sparkles;
    case 'home-care':
    case 'cleaning-products':
      return SprayCan;
    case 'confectionery':
      return Candy;
    default:
      return Package;
  }
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  products,
  categories,
  brands,
  promotions,
  distributors,
  loading,
  error,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  selectedBrandId,
  onSelectBrandId,
  selectedDistributorId,
  onSelectDistributorId,
  sortBy,
  onSortChange,
  onCompareProduct,
  onAddedToCart,
  onRefreshCatalog,
  searchInputRef,
  categoriesSectionRef,
}) => {
  const {
    dbUser,
    retailer,
    distributor,
    verifiedDistributors,
    assignedDistributor,
    favorites,
    quickReorderItems,
    signInWithGoogle,
    updateCartItem,
    toggleFavorite,
    apiFetch,
    refreshMe,
  } = useAuth();

  const [qtyByProduct, setQtyByProduct] = useState<Record<number, number>>({});
  const [buyModeByProduct, setBuyModeByProduct] = useState<Record<number, 'unit' | 'case'>>({});
  const [addingListingId, setAddingListingId] = useState<number | null>(null);
  const [updatingRoutingDist, setUpdatingRoutingDist] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('all');

  const handleQuickAssignDistributor = async (rawVal: string) => {
    setActionMsg(null);
    setUpdatingRoutingDist(true);
    try {
      await apiFetch('/api/retailer/assigned-distributor', {
        method: 'PATCH',
        body: JSON.stringify({
          assignedDistributorId: rawVal ? Number(rawVal) : null,
        }),
      });
      await refreshMe();
    } catch (err: any) {
      setActionMsg(err.message || 'Could not update your Verified Distributor.');
    } finally {
      setUpdatingRoutingDist(false);
    }
  };

  // Direct Add/Edit Company + Category + Logo modal state
  const canManageCompanies = dbUser?.role === 'admin' || Boolean(distributor);
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Brand | null>(null);
  const [compName, setCompName] = useState('');
  const [compCategoryId, setCompCategoryId] = useState('');
  const [compNewCategoryName, setCompNewCategoryName] = useState('');
  const [compCountry, setCompCountry] = useState('India');
  const [compLogoUrl, setCompLogoUrl] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [uploadingCompLogo, setUploadingCompLogo] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [compModalError, setCompModalError] = useState<string | null>(null);

  const visibleCompanies = useMemo(() => {
    if (selectedCategory === 'all') return brands;
    const matched = brands.filter(
      (b) =>
        b.categorySlug === selectedCategory ||
        products.some((p) => p.brandId === b.id && p.categorySlug === selectedCategory)
    );
    return matched.length > 0 ? matched : brands;
  }, [brands, selectedCategory, products]);

  const openAddCompanyModal = () => {
    setEditingCompany(null);
    setCompName('');
    const activeCat = categories.find((c) => c.slug === selectedCategory);
    setCompCategoryId(activeCat ? String(activeCat.id) : categories[0] ? String(categories[0].id) : '');
    setCompNewCategoryName('');
    setCompCountry('India');
    setCompLogoUrl('');
    setCompDesc('');
    setCompModalError(null);
    setCompanyModalOpen(true);
  };

  const openEditCompanyModal = (company: Brand) => {
    setEditingCompany(company);
    setCompName(company.name);
    setCompCategoryId(company.categoryId ? String(company.categoryId) : '');
    setCompNewCategoryName('');
    setCompCountry(company.country || 'India');
    setCompLogoUrl(company.logoUrl || '');
    setCompDesc(company.description || '');
    setCompModalError(null);
    setCompanyModalOpen(true);
  };

  const handleUploadCompanyLogo = async (file: File | null | undefined) => {
    if (!file) return;
    setCompModalError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCompModalError('Please select a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setCompModalError('Logo image must be 2 MB or smaller.');
      return;
    }
    setUploadingCompLogo(true);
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
      setCompLogoUrl(res.url);
    } catch (err: any) {
      setCompModalError(err.message || 'Logo upload failed.');
    } finally {
      setUploadingCompLogo(false);
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCompModalError(null);
    setSavingCompany(true);
    try {
      const payload = {
        name: compName,
        categoryId: compNewCategoryName.trim() ? undefined : compCategoryId ? Number(compCategoryId) : null,
        newCategoryName: compNewCategoryName.trim() || undefined,
        country: compCountry,
        logoUrl: compLogoUrl,
        description: compDesc,
      };
      if (editingCompany) {
        await apiFetch(`/api/companies/${editingCompany.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/companies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setCompanyModalOpen(false);
      await onRefreshCatalog();
    } catch (err: any) {
      setCompModalError(err.message || 'Could not save company.');
    } finally {
      setSavingCompany(false);
    }
  };

  const bannerPromos = useMemo(() => promotions.filter((p) => p.isBanner), [promotions]);

  const filteredProducts = useMemo(() => {
    if (availabilityFilter === 'all') return products;
    return products.filter((p) =>
      p.listings.some((l) => l.availabilityStatus === availabilityFilter)
    );
  }, [products, availabilityFilter]);

  const favProductIds = useMemo(
    () => new Set(favorites.filter((f) => f.targetType === 'product').map((f) => f.targetId)),
    [favorites]
  );

  const getBuyMode = (productId: number, best: DistributorListing): 'unit' | 'case' => {
    const chosen = buyModeByProduct[productId];
    if (chosen === 'case' && best.caseEnabled && best.unitsPerCase >= 2) return 'case';
    return 'unit';
  };

  const getInitialQty = (product: CatalogProduct, best: DistributorListing) => {
    const mode = getBuyMode(product.id, best);
    if (qtyByProduct[product.id] !== undefined) return qtyByProduct[product.id];
    return mode === 'case' ? best.caseMoq : best.moq;
  };

  const handleToggleBuyMode = (product: CatalogProduct, best: DistributorListing, mode: 'unit' | 'case') => {
    setBuyModeByProduct((prev) => ({ ...prev, [product.id]: mode }));
    setQtyByProduct((prev) => ({
      ...prev,
      [product.id]: mode === 'case' ? best.caseMoq : best.moq,
    }));
  };

  const handleQuickAdd = async (
    product: CatalogProduct,
    listing: DistributorListing,
    qty: number,
    buyMode: 'unit' | 'case'
  ) => {
    setActionMsg(null);
    if (!dbUser) {
      await signInWithGoogle();
      return;
    }
    const requiredMoq = buyMode === 'case' ? listing.caseMoq : listing.moq;
    if (qty < requiredMoq) {
      setActionMsg(
        buyMode === 'case'
          ? `Minimum case order for ${product.name} from ${listing.distributorName} is ${requiredMoq} case(s).`
          : `Minimum order for ${product.name} from ${listing.distributorName} is ${requiredMoq} ${product.unit}s.`
      );
      return;
    }
    setAddingListingId(listing.id);
    try {
      await updateCartItem(listing.id, qty, buyMode);
      onAddedToCart();
    } catch (err: any) {
      setActionMsg(err.message || 'Could not add item to cart.');
    } finally {
      setAddingListingId(null);
    }
  };

  const quickSearchTerms = ['Biscuits', 'Beverages', 'Tea', 'Oil', 'Soap'];

  const scrollToCategories = () => {
    categoriesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-9 pb-24 lg:pb-14">
      {/* Split Storefront Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border border-neutral-200/90 rounded-2xl overflow-hidden shadow-sm"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Editorial & Procurement Omnibox */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-7 relative bg-[radial-gradient(circle_at_top_left,rgba(220,38,38,0.045),transparent_55%)]">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-neutral-500">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B]">
                  <MapPin className="w-3.5 h-3.5 text-[#DC2626]" />
                  Bengaluru Pilot Zone
                </span>
                <span aria-hidden="true">·</span>
                <span>B2B Wholesale Procurement</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#16A34A] font-semibold">Live Multi-Supplier Rates</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight text-[#18181B] leading-[1.08] [text-wrap:balance]">
                Every Brand. <span className="text-[#DC2626]">One Marketplace.</span>
              </h1>

              <p className="text-sm sm:text-base text-neutral-600 max-w-xl leading-relaxed">
                Smarter Wholesale Purchasing for Every Retailer. Compare transparent distributor
                rates, switch seamlessly between single units and master cases, and check out across
                multiple FMCG suppliers in one place.
              </p>
            </div>

            {/* Search Omnibox + Shortcut Triggers */}
            <div className="space-y-3">
              <div className="relative group">
                <Search className="w-5 h-5 text-neutral-400 group-focus-within:text-[#DC2626] transition-colors absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search products, brands, SKUs or distributors..."
                  className="w-full pl-12 pr-24 py-4 text-sm sm:text-base border border-neutral-300 rounded-xl bg-[#F8F9FA] focus:bg-white focus:outline-none focus:border-[#18181B] focus:ring-4 focus:ring-neutral-900/5 transition-all"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-red-50 rounded-md transition-colors"
                  >
                    Clear
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={scrollToCategories}
                    className="hidden sm:inline-flex items-center gap-1 absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg transition-colors"
                  >
                    <span>Browse</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-xs font-medium text-neutral-400 mr-0.5">Popular:</span>
                {quickSearchTerms.map((term) => {
                  const isActive = searchQuery.toLowerCase() === term.toLowerCase();
                  return (
                    <button
                      key={term}
                      type="button"
                      onClick={() => onSearchChange(isActive ? '' : term)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                        isActive
                          ? 'bg-[#DC2626] text-white border-[#DC2626]'
                          : 'bg-[#F8F9FA] text-neutral-600 border-neutral-200 hover:border-neutral-400 hover:text-[#18181B]'
                      }`}
                    >
                      {term}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Catalog Proof Metrics */}
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-neutral-100">
              <div>
                <p className="text-xl sm:text-2xl font-extrabold font-mono-nums text-[#18181B]">
                  {distributors.length}
                </p>
                <p className="text-xs text-neutral-500 font-medium">Active Distributors</p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold font-mono-nums text-[#18181B]">
                  {brands.length}
                </p>
                <p className="text-xs text-neutral-500 font-medium">FMCG Companies</p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold font-mono-nums text-[#DC2626]">
                  {products.length}
                </p>
                <p className="text-xs text-neutral-500 font-medium">Wholesale SKUs</p>
              </div>
            </div>
          </div>

          {/* Right Full-Bleed Wholesale Photography */}
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-[#18181B] overflow-hidden group">
            <ProductImage
              src="/src/assets/images/hero_wholesale_banner_1795641210580.jpg"
              alt="ALL MART FMCG wholesale fulfillment aisle"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#18181B]/95 via-[#18181B]/40 to-transparent flex flex-col justify-end p-6 sm:p-8">
              <div className="space-y-2.5 text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                  Direct Distributor Fulfilment
                </p>
                <p className="text-lg sm:text-xl font-bold leading-snug [text-wrap:balance]">
                  Transparent GST billing, MOQ clarity, and master-case margins on every order.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={scrollToCategories}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#18181B] bg-white hover:bg-neutral-100 rounded-lg transition-colors"
                  >
                    <span>Explore {categories.length} Categories</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#DC2626]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Crisp Value Bar Footer */}
        <div className="bg-[#18181B] text-neutral-300 px-6 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs font-medium">
          <span>Compare Multiple Distributors Per SKU</span>
          <span className="hidden sm:inline text-neutral-600" aria-hidden="true">
            /
          </span>
          <span>Switch Seamlessly Between Unit &amp; Master Case</span>
          <span className="hidden sm:inline text-neutral-600" aria-hidden="true">
            /
          </span>
          <span>Single Cart Multi-Supplier Checkout</span>
          <span className="hidden sm:inline text-neutral-600" aria-hidden="true">
            /
          </span>
          <span className="text-white font-semibold">GST-Ready B2B Procurement</span>
        </div>
      </motion.section>

      {/* Admin-Managed Promotions Strip */}
      {bannerPromos.length > 0 && (
        <section aria-label="Wholesale Promotions" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bannerPromos.map((promo, i) => (
            <motion.div
              key={promo.id}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.25, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -2 }}
              className="group bg-white border border-neutral-200 hover:border-neutral-300 hover:shadow-md rounded-2xl overflow-hidden flex items-stretch transition-all"
            >
              <div className="w-28 sm:w-40 shrink-0 relative bg-[#F4F5F7] overflow-hidden">
                <ProductImage
                  src={getPromoImage(i)}
                  alt={promo.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent to-black/15" />
              </div>

              <div className="flex-1 p-4 sm:p-5 flex items-center justify-between gap-4 min-w-0">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold text-[#DC2626] font-mono-nums truncate">
                    Wholesale Offer · Min {promo.minQty} units · Until {promo.validUntil}
                  </p>
                  <h2 className="text-base font-bold text-[#18181B] truncate">{promo.title}</h2>
                  <p className="text-xs text-neutral-600 line-clamp-2">{promo.description}</p>
                </div>
                <div className="shrink-0 text-right space-y-1.5">
                  <p className="font-mono-nums text-2xl font-extrabold text-[#16A34A] leading-none">
                    -{promo.discountPercent}%
                  </p>
                  <button
                    type="button"
                    onClick={scrollToCategories}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#18181B] group-hover:text-[#DC2626] transition-colors"
                  >
                    <span>Shop Deal</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </section>
      )}

      {/* Quick Reorder Bar */}
      {quickReorderItems.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#DC2626]" />
              <h2 className="text-base font-bold text-[#18181B]">
                Quick Reorder — Frequently Purchased
              </h2>
            </div>
            <span className="text-xs text-neutral-500">One-click restock from order history</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:gap-3">
            {quickReorderItems.slice(0, 4).map((item) => (
              <div
                key={item.listingId}
                className="rounded-xl p-3.5 flex items-center justify-between gap-3 bg-[#F8F9FA] hover:bg-neutral-100/90 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#18181B] truncate">{item.productName}</p>
                  <p className="text-xs text-neutral-500 truncate font-mono-nums">
                    {item.distributorName} · {formatInr(item.wholesalePricePaise)}/{item.unit}
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() =>
                    updateCartItem(item.listingId, Math.max(item.lastQuantity, item.moq)).then(
                      onAddedToCart
                    )
                  }
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] hover:bg-[#DC2626] rounded-lg shrink-0 whitespace-nowrap transition-colors"
                >
                  +{Math.max(item.lastQuantity, item.moq)}
                </motion.button>
              </div>
            ))}
          </div>
        </motion.section>
      )}

      {/* Shop by Company (Brand) Category Showcase */}
      {(brands.length > 0 || canManageCompanies) && (
        <section aria-label="Shop by Company" className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#DC2626]" />
                <h2 className="text-xl font-bold text-[#18181B]">Shop by Company</h2>
              </div>
              <p className="text-xs text-neutral-500">
                Select a manufacturer to filter wholesale SKUs across distributors
              </p>
            </div>
            <div className="flex items-center gap-3">
              {selectedBrandId && (
                <button
                  type="button"
                  onClick={() => onSelectBrandId('')}
                  className="text-xs font-semibold text-[#DC2626] hover:underline"
                >
                  Show All Companies
                </button>
              )}
              {canManageCompanies && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={openAddCompanyModal}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Company, Category &amp; Logo</span>
                </motion.button>
              )}
            </div>
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
            {visibleCompanies.map((company) => {
              const active = selectedBrandId === String(company.id);
              const initials = company.name
                .split(/\s+/)
                .map((w) => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <motion.div
                  key={company.id}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16 }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all shrink-0 min-w-[205px] ${
                    active
                      ? 'bg-[#18181B] text-white border-[#18181B] shadow-sm'
                      : 'bg-white text-[#18181B] border-neutral-200 hover:border-neutral-400 hover:shadow-xs'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectBrandId(active ? '' : String(company.id))}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    {company.logoUrl ? (
                      <ProductImage
                        src={company.logoUrl}
                        alt={company.name}
                        className="w-11 h-11 rounded-lg object-contain p-1 border border-neutral-200 bg-white shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-11 h-11 rounded-lg flex items-center justify-center text-sm font-extrabold shrink-0 ${
                          active
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#F8F9FA] text-[#18181B] border border-neutral-200'
                        }`}
                      >
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{company.name}</p>
                      <p
                        className={`text-xs truncate ${
                          active ? 'text-neutral-300' : 'text-neutral-500'
                        }`}
                      >
                        {company.categoryName || company.country || 'FMCG Brand'}
                      </p>
                    </div>
                  </button>
                  {canManageCompanies && (
                    <button
                      type="button"
                      aria-label={`Edit ${company.name} logo and category`}
                      onClick={() => openEditCompanyModal(company)}
                      className={`p-1.5 rounded-md transition-colors shrink-0 ${
                        active
                          ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
                          : 'text-neutral-400 hover:text-[#18181B] hover:bg-neutral-100'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* Categories & Filter Bar */}
      <section ref={categoriesSectionRef} className="space-y-4 scroll-mt-20">
        <div className="flex items-end justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#18181B]">Browse Wholesale Catalog</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Compare lowest live distributor price, minimum order quantities, and case savings
            </p>
          </div>
          <span className="text-xs font-semibold text-neutral-600 font-mono-nums">
            {filteredProducts.length} SKU{filteredProducts.length === 1 ? '' : 's'} available
          </span>
        </div>

        {/* Visual Category Showcase Cards */}
        <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectCategory('all')}
            className={`group w-[148px] sm:w-[158px] rounded-xl border overflow-hidden text-left transition-all shrink-0 flex flex-col ${
              selectedCategory === 'all'
                ? 'bg-[#18181B] text-white border-[#18181B] shadow-sm'
                : 'bg-white text-[#18181B] border-neutral-200 hover:border-neutral-400 hover:shadow-xs'
            }`}
          >
            <div className="aspect-[16/10] w-full bg-[#F4F5F7] overflow-hidden">
              <ProductImage
                src={getCategoryImage('all')}
                alt="All Wholesale Categories"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="px-3 py-2.5 flex items-center gap-1.5">
              <Package
                className={`w-3.5 h-3.5 shrink-0 ${
                  selectedCategory === 'all' ? 'text-[#DC2626]' : 'text-neutral-500'
                }`}
              />
              <span className="text-xs font-bold truncate">All Categories</span>
            </div>
          </motion.button>

          {categories.map((cat) => {
            const Icon = getCategoryIcon(cat.slug);
            const active = selectedCategory === cat.slug;
            return (
              <motion.button
                key={cat.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onSelectCategory(cat.slug)}
                className={`group w-[148px] sm:w-[158px] rounded-xl border overflow-hidden text-left transition-all shrink-0 flex flex-col ${
                  active
                    ? 'bg-[#DC2626] text-white border-[#DC2626] shadow-sm'
                    : 'bg-white text-[#18181B] border-neutral-200 hover:border-neutral-400 hover:shadow-xs'
                }`}
              >
                <div className="aspect-[16/10] w-full bg-[#F4F5F7] overflow-hidden">
                  <ProductImage
                    src={getCategoryImage(cat.slug)}
                    alt={cat.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="px-3 py-2.5 flex items-center gap-1.5">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-white' : 'text-[#DC2626]'
                    }`}
                  />
                  <span className="text-xs font-bold truncate">{cat.name}</span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Secondary Filters & Sort */}
        <div className="bg-white border border-neutral-200 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#DC2626]" />
              <span>Filter:</span>
            </div>

            <select
              aria-label="Filter by Company"
              value={selectedBrandId}
              onChange={(e) => onSelectBrandId(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg bg-[#F8F9FA] text-[#18181B] focus:bg-white focus:outline-none focus:border-[#18181B]"
            >
              <option value="">All Companies</option>
              {brands.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Stock Availability"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg bg-[#F8F9FA] text-[#18181B] focus:bg-white focus:outline-none focus:border-[#18181B]"
            >
              <option value="all">All Stock Statuses</option>
              <option value="available">Available Only</option>
              <option value="low_stock">Low Stock</option>
            </select>

            {(searchQuery || selectedCategory !== 'all' || selectedBrandId || availabilityFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onSelectCategory('all');
                  onSelectBrandId('');
                  onSelectDistributorId('');
                  setAvailabilityFilter('all');
                }}
                className="text-xs font-semibold text-[#DC2626] hover:underline"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-neutral-500">Sort by:</span>
            <select
              aria-label="Sort Products"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg bg-[#F8F9FA] text-[#18181B] focus:bg-white focus:outline-none focus:border-[#18181B]"
            >
              <option value="popular">Most Suppliers First</option>
              <option value="price_asc">Lowest Wholesale Price</option>
              <option value="price_desc">Highest Wholesale Price</option>
              <option value="availability">Highest Stock</option>
              <option value="newest">Recently Added</option>
            </select>
          </div>
        </div>

        {/* Verified Distributor Order Routing Strip */}
        {dbUser && retailer && (
          <div className="bg-white border border-neutral-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
              <div className="text-xs min-w-0">
                <span className="font-bold text-[#18181B]">
                  {assignedDistributor
                    ? `All Company Orders Routed to ${assignedDistributor.businessName}`
                    : 'Verified Distributor Order Routing'}
                </span>
                <p className="text-neutral-500 truncate">
                  {assignedDistributor
                    ? `Every SKU you order from any company goes straight to your Verified Distributor (${assignedDistributor.city}).`
                    : 'Link your Verified Distributor to send all company product orders to one trusted supplier.'}
                </p>
              </div>
            </div>
            <select
              aria-label="My Verified Distributor"
              disabled={updatingRoutingDist}
              value={retailer.assignedDistributorId ? String(retailer.assignedDistributorId) : ''}
              onChange={(e) => handleQuickAssignDistributor(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg bg-[#F8F9FA] text-[#18181B] focus:bg-white focus:outline-none focus:border-[#18181B]"
            >
              <option value="">Multi-Supplier (Per Company)</option>
              {verifiedDistributors.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  Verified: {d.businessName} ({d.city})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {actionMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-[#DC2626]">
          {actionMsg}
        </div>
      )}

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="bg-white border border-neutral-200 rounded-2xl p-5 h-[430px]"
            >
              <div className="bg-neutral-100 h-48 rounded-xl mb-4" />
              <div className="bg-neutral-100 h-4 w-1/2 rounded mb-2" />
              <div className="bg-neutral-100 h-5 w-3/4 rounded mb-4" />
              <div className="bg-neutral-100 h-10 w-full rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
          <p className="text-base font-semibold text-[#DC2626]">{error}</p>
          <p className="text-sm text-neutral-600 mt-1">
            Please verify connectivity and refresh the marketplace.
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-2xl p-12 text-center">
          <p className="text-base font-semibold text-[#18181B]">
            No matching wholesale products found
          </p>
          <p className="text-sm text-neutral-500 mt-1">
            Try clearing your brand or search filters to view all active FMCG listings.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onSelectCategory('all');
              onSelectBrandId('');
              onSelectDistributorId('');
              setAvailabilityFilter('all');
            }}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product, index) => {
            const bestListing =
              (assignedDistributor &&
                product.listings.find((l) => l.distributorId === assignedDistributor.id)) ||
              product.listings[0];
            const buyMode = getBuyMode(product.id, bestListing);
            const hasCaseOption = bestListing.caseEnabled && bestListing.unitsPerCase >= 2;
            const resolvedCasePrice =
              bestListing.casePricePaise > 0
                ? bestListing.casePricePaise
                : bestListing.wholesalePricePaise * bestListing.unitsPerCase;
            const casePerUnitPaise = Math.round(
              resolvedCasePrice / Math.max(1, bestListing.unitsPerCase)
            );
            const regularCaseTotal = bestListing.wholesalePricePaise * bestListing.unitsPerCase;
            const caseSavingsPct =
              hasCaseOption && regularCaseTotal > resolvedCasePrice
                ? Math.round(((regularCaseTotal - resolvedCasePrice) / regularCaseTotal) * 100)
                : 0;

            const currentQty = getInitialQty(product, bestListing);
            const isFav = favProductIds.has(product.id);
            const displayPricePaise =
              buyMode === 'case' ? resolvedCasePrice : bestListing.wholesalePricePaise;
            const displayUnitLabel = buyMode === 'case' ? 'case' : product.unit;
            const effectiveUnitCompare =
              buyMode === 'case' ? casePerUnitPaise : bestListing.wholesalePricePaise;
            const marginPct =
              product.mrpPaise > 0
                ? Math.round(
                    ((product.mrpPaise - effectiveUnitCompare) / product.mrpPaise) * 100
                  )
                : 0;
            const minQtyRequired = buyMode === 'case' ? bestListing.caseMoq : bestListing.moq;
            const availCases = Math.floor(
              bestListing.stockQty / Math.max(1, bestListing.unitsPerCase)
            );

            return (
              <motion.article
                key={product.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{
                  duration: 0.24,
                  delay: Math.min(index * 0.03, 0.18),
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileHover={{ y: -3 }}
                className="group bg-white border border-neutral-200 hover:border-neutral-300 hover:shadow-md rounded-2xl overflow-hidden flex flex-col transition-all duration-200"
              >
                <div className="relative aspect-[4/3] bg-[#F4F5F7] border-b border-neutral-100 overflow-hidden">
                  <ProductImage
                    src={product.imageUrl}
                    alt={`${product.name} ${product.packagingSize}`}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                  />
                  {dbUser && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => toggleFavorite('product', product.id)}
                      aria-label={isFav ? 'Remove from favourites' : 'Save to favourites'}
                      className={`absolute top-3 right-3 p-2 rounded-lg border transition-colors ${
                        isFav
                          ? 'bg-[#DC2626] text-white border-[#DC2626]'
                          : 'bg-white/95 text-neutral-700 border-neutral-200 hover:text-[#DC2626]'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </motion.button>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                      {product.brandLogoUrl && (
                        <ProductImage
                          src={product.brandLogoUrl}
                          alt={product.brandName}
                          className="w-4 h-4 rounded-xs object-contain border border-neutral-200 bg-white shrink-0"
                        />
                      )}
                      <span className="font-semibold text-[#18181B] uppercase tracking-wide text-[11px]">
                        {product.brandName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{product.categoryName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {product.packagingSize} / {product.unit}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[#18181B] leading-snug">
                      {product.name}
                    </h3>

                    <p className="text-xs text-neutral-500 font-mono-nums">
                      SKU {product.sku} · MRP {formatInr(product.mrpPaise)}/{product.unit}
                    </p>

                    {/* Unit vs Case Buying Toggle */}
                    {hasCaseOption && (
                      <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F5F7] rounded-lg">
                        <button
                          type="button"
                          onClick={() => handleToggleBuyMode(product, bestListing, 'unit')}
                          className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                            buyMode === 'unit'
                              ? 'bg-white text-[#18181B] shadow-xs'
                              : 'text-neutral-600 hover:text-[#18181B]'
                          }`}
                        >
                          Buy Per {product.unit}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBuyMode(product, bestListing, 'case')}
                          className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1 ${
                            buyMode === 'case'
                              ? 'bg-[#18181B] text-white shadow-xs'
                              : 'text-neutral-600 hover:text-[#18181B]'
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          <span>Case ({bestListing.unitsPerCase})</span>
                        </button>
                      </div>
                    )}

                    <div className="pt-2.5 border-t border-neutral-100 flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-xl font-extrabold font-mono-nums text-[#18181B]">
                          {formatInr(displayPricePaise)}
                        </span>
                        <span className="text-xs text-neutral-500 ml-1">/ {displayUnitLabel}</span>
                      </div>
                      {marginPct > 0 && (
                        <span className="text-xs font-semibold text-[#16A34A] tabular-nums">
                          {marginPct}% below MRP
                        </span>
                      )}
                    </div>

                    {buyMode === 'case' && (
                      <p className="text-xs font-medium text-[#16A34A] font-mono-nums">
                        {formatInr(casePerUnitPaise)}/{product.unit} inside case
                        {caseSavingsPct > 0 ? ` · Extra ${caseSavingsPct}% case savings` : ''}
                      </p>
                    )}

                    <div className="text-xs space-y-1 text-neutral-600">
                      <div className="flex items-center gap-1.5 text-[#18181B] font-medium">
                        <Store className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                        <span className="truncate">
                          {assignedDistributor
                            ? `Routes to ${assignedDistributor.businessName}`
                            : bestListing.distributorName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono-nums">
                        <span>
                          {buyMode === 'case'
                            ? `Min: ${minQtyRequired} case(s)`
                            : `Min order: ${minQtyRequired} ${product.unit}s`}
                        </span>
                        <span
                          className={
                            bestListing.availabilityStatus === 'available'
                              ? 'text-[#16A34A] font-semibold'
                              : bestListing.availabilityStatus === 'low_stock'
                              ? 'text-[#D97706] font-semibold'
                              : 'text-[#DC2626] font-semibold'
                          }
                        >
                          {availabilityLabel(bestListing.availabilityStatus)} (
                          {buyMode === 'case' ? `${availCases} cases` : bestListing.stockQty})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2.5 border-t border-neutral-100">
                    <div className="flex items-center gap-2">
                      <label className="sr-only" htmlFor={`qty-${product.id}`}>
                        Quantity
                      </label>
                      <input
                        id={`qty-${product.id}`}
                        type="number"
                        min={minQtyRequired}
                        max={buyMode === 'case' ? Math.max(1, availCases) : bestListing.stockQty}
                        value={currentQty}
                        onChange={(e) =>
                          setQtyByProduct((prev) => ({
                            ...prev,
                            [product.id]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-20 px-2.5 py-2 text-sm font-mono-nums border border-neutral-300 rounded-lg text-center bg-[#F8F9FA] focus:bg-white focus:outline-none focus:border-[#18181B]"
                      />
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        disabled={
                          addingListingId === bestListing.id ||
                          bestListing.stockQty === 0 ||
                          (buyMode === 'case' && availCases === 0)
                        }
                        onClick={() => handleQuickAdd(product, bestListing, currentQty, buyMode)}
                        className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        <span>
                          {addingListingId === bestListing.id
                            ? 'Adding...'
                            : buyMode === 'case'
                            ? 'Add Case(s)'
                            : 'Add to Cart'}
                        </span>
                      </motion.button>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => onCompareProduct(product)}
                      className="w-full py-2 px-3 text-xs font-semibold text-[#18181B] bg-[#F8F9FA] hover:bg-neutral-200/80 border border-neutral-200 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                    >
                      <span>
                        Compare {product.supplierCount} Distributor
                        {product.supplierCount > 1 ? 's' : ''}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </motion.button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}
      {/* Add / Edit Company, Category & Logo Modal */}
      <AnimatePresence>
        {companyModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCompanyModalOpen(false);
            }}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onSubmit={handleSaveCompany}
              className="bg-white rounded-2xl border border-neutral-200 max-w-lg w-full p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#18181B]">
                  {editingCompany
                    ? `Edit Company — ${editingCompany.name}`
                    : 'Add Company, Category & Logo'}
                </h2>
                <button
                  type="button"
                  onClick={() => setCompanyModalOpen(false)}
                  className="p-1.5 text-neutral-500 hover:text-[#18181B]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {compModalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                  {compModalError}
                </div>
              )}

              <div className="flex items-center gap-4 p-3 bg-[#F8F9FA] border border-neutral-200 rounded-xl">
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
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingCompLogo ? 'Uploading...' : 'Upload Company Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadCompanyLogo(e.target.files?.[0])}
                    />
                  </label>
                  <input
                    type="text"
                    value={compLogoUrl}
                    onChange={(e) => setCompLogoUrl(e.target.value)}
                    placeholder="Or paste HTTPS logo URL..."
                    className="w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-medium text-neutral-700">
                  Company Name *
                  <input
                    required
                    placeholder="e.g., Amul Dairy"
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
                    {categories.map((c) => (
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
                    value={compNewCategoryName}
                    onChange={(e) => setCompNewCategoryName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Country
                  <input
                    placeholder="India"
                    value={compCountry}
                    onChange={(e) => setCompCountry(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
              </div>

              <input
                placeholder="Short company description (optional)"
                value={compDesc}
                onChange={(e) => setCompDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompanyModalOpen(false)}
                  className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCompany || uploadingCompLogo}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg"
                >
                  {savingCompany
                    ? 'Saving...'
                    : editingCompany
                    ? 'Save Company Changes'
                    : 'Add Company'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
