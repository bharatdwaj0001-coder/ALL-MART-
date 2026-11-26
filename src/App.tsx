import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ActiveTab, Navbar } from './components/Navbar';
import { MarketplaceView } from './components/MarketplaceView';
import { CompareDirectoryView } from './components/CompareDirectoryView';
import { OrdersView } from './components/OrdersView';
import { DistributorPortalView } from './components/DistributorPortalView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AccountView } from './components/AccountView';
import { SupportView } from './components/SupportView';
import { CompareModal } from './components/CompareModal';
import { CartDrawer } from './components/CartDrawer';
import { OfflineIndicator } from './components/PWAInstallButton';
import { Brand, CatalogProduct, Category, Promotion } from './types';

function MarketplaceAppShell() {
  const { authError } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('marketplace');
  const [cartOpen, setCartOpen] = useState(false);
  const [compareProduct, setCompareProduct] = useState<CatalogProduct | null>(null);

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [distributors, setDistributors] = useState<
    Array<{ id: number; businessName: string; city: string; isDemo: boolean }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedDistributorId, setSelectedDistributorId] = useState('');
  const [sortBy, setSortBy] = useState('popular');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const categoriesSectionRef = useRef<HTMLDivElement | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setCatalogError(null);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (selectedCategory !== 'all') params.set('category', selectedCategory);
      if (selectedBrandId) params.set('brandId', selectedBrandId);
      if (selectedDistributorId) params.set('distributorId', selectedDistributorId);
      if (sortBy) params.set('sort', sortBy);

      const res = await fetch(`/api/catalog?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load marketplace catalog');
      }
      setProducts(data.products || []);
      setCategories(data.categories || []);
      setBrands(data.brands || []);
      setPromotions(data.promotions || []);
      setDistributors(data.distributors || []);
    } catch (err: any) {
      setCatalogError(err.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedCategory, selectedBrandId, selectedDistributorId, sortBy]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCatalog();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  const handleFocusSearch = () => {
    setActiveTab('marketplace');
    setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleJumpCategories = () => {
    setActiveTab('marketplace');
    setTimeout(() => {
      categoriesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-[#18181B]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenCart={() => setCartOpen(true)}
        onFocusSearch={handleFocusSearch}
        onJumpCategories={handleJumpCategories}
      />

      {authError && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
            {authError}
          </div>
        </div>
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'marketplace' && (
              <MarketplaceView
                products={products}
                categories={categories}
                brands={brands}
                promotions={promotions}
                distributors={distributors}
                loading={loading}
                error={catalogError}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedBrandId={selectedBrandId}
                onSelectBrandId={setSelectedBrandId}
                selectedDistributorId={selectedDistributorId}
                onSelectDistributorId={setSelectedDistributorId}
                sortBy={sortBy}
                onSortChange={setSortBy}
                onCompareProduct={(p) => setCompareProduct(p)}
                onAddedToCart={() => setCartOpen(true)}
                onRefreshCatalog={loadCatalog}
                searchInputRef={searchInputRef}
                categoriesSectionRef={categoriesSectionRef}
              />
            )}

            {activeTab === 'compare' && (
              <CompareDirectoryView
                products={products}
                onAddedToCart={() => setCartOpen(true)}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersView onOpenCart={() => setCartOpen(true)} />
            )}

            {activeTab === 'distributor' && (
              <DistributorPortalView
                catalogProducts={products}
                onRefreshCatalog={loadCatalog}
              />
            )}

            {activeTab === 'admin' && (
              <AdminDashboardView onRefreshCatalog={loadCatalog} />
            )}

            {activeTab === 'account' && (
              <AccountView
                catalogProducts={products}
                onCompareProduct={(p) => setCompareProduct(p)}
              />
            )}

            {activeTab === 'support' && <SupportView />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="bg-white border-t border-neutral-200 py-8 mb-14 lg:mb-0">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex items-center gap-4">
            <img
              src="/assets/aistudio/All_Mart_Premium_Retail_Logo_97a86669.png"
              alt="ALL MART Logo"
              className="h-10 w-auto object-contain shrink-0"
            />
            <div>
              <p className="font-bold text-[#18181B]">ALL MART — Every Brand. One Marketplace.</p>
              <p className="mt-0.5">
                Smarter Wholesale Purchasing for Every Retailer · Asset-light B2B FMCG procurement
                (Bengaluru Pilot Zone). Pilot distributors marked “(Demo)” represent initial seed
                listings.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('compare')}
              className="hover:text-[#18181B]"
            >
              Price Comparison
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('distributor')}
              className="hover:text-[#18181B]"
            >
              Sell on ALL MART
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className="hover:text-[#18181B]"
            >
              Help & Support
            </button>
          </div>
        </div>
      </footer>

      <CompareModal
        product={compareProduct}
        onClose={() => setCompareProduct(null)}
        onAddedToCart={() => {
          setCompareProduct(null);
          setCartOpen(true);
        }}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onOrderSuccess={() => {
          setCartOpen(false);
          setActiveTab('orders');
          loadCatalog();
        }}
      />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <MarketplaceAppShell />
      </AuthProvider>
    </MotionConfig>
  );
}
