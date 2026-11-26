import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Edit3,
  Headphones,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatInr, formatShortDate, getStatusColorClass } from '../lib/format';
import { ProductImage } from './ProductImage';

interface AdminDashboardViewProps {
  onRefreshCatalog: () => Promise<void>;
}

const STUDIO_PRESET_IMAGES = [
  { label: 'Biscuits & Snacks', url: '/src/assets/images/product_biscuits_snacks_1795641211220.jpg' },
  { label: 'Beverages Multipack', url: '/src/assets/images/product_beverages_pack_1795641210875.jpg' },
  { label: 'Grocery & Staples', url: '/src/assets/images/product_grocery_staples_1795641211179.jpg' },
  { label: 'Personal & Home Care', url: '/src/assets/images/product_personal_homecare_1795641211411.jpg' },
];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onRefreshCatalog }) => {
  const { dbUser, apiFetch } = useAuth();
  const [overview, setOverview] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [tab, setTab] = useState<'distributors' | 'catalog' | 'orders' | 'governance'>(
    'distributors'
  );

  // Category & Company (Brand) forms
  const [editingCat, setEditingCat] = useState<any | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [editingBrand, setEditingBrand] = useState<any | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandCatId, setBrandCatId] = useState('');
  const [brandNewCatName, setBrandNewCatName] = useState('');
  const [brandCountry, setBrandCountry] = useState('India');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandDesc, setBrandDesc] = useState('');

  // Add Central Product form
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodPkg, setProdPkg] = useState('100 g');
  const [prodUnit, setProdUnit] = useState('pack');
  const [prodMrpInr, setProdMrpInr] = useState('25');
  const [prodBrandId, setProdBrandId] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodImage, setProdImage] = useState(STUDIO_PRESET_IMAGES[0].url);

  // Edit Central Product Modal
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdSku, setEditProdSku] = useState('');
  const [editProdPkg, setEditProdPkg] = useState('');
  const [editProdUnit, setEditProdUnit] = useState('');
  const [editProdMrpInr, setEditProdMrpInr] = useState('');
  const [editProdBrandId, setEditProdBrandId] = useState('');
  const [editProdCatId, setEditProdCatId] = useState('');
  const [editProdImage, setEditProdImage] = useState('');
  const [editProdDesc, setEditProdDesc] = useState('');

  // Promotion banner form
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoDiscount, setPromoDiscount] = useState('5');
  const [promoMinQty, setPromoMinQty] = useState('10');

  // Support ticket reply inputs keyed by ticket ID
  const [ticketReplies, setTicketReplies] = useState<Record<number, string>>({});

  const loadOverview = useCallback(async () => {
    if (dbUser?.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/admin/overview');
      setOverview(res);
      if (res.brands?.length && !prodBrandId) setProdBrandId(String(res.brands[0].id));
      if (res.categories?.length && !prodCatId) setProdCatId(String(res.categories[0].id));
    } catch (err: any) {
      setError(err.message || 'Failed to fetch admin overview.');
    } finally {
      setLoading(false);
    }
  }, [dbUser, apiFetch, prodBrandId, prodCatId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleUploadImage = async (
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
    setUploadingImage(true);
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
      setError(err.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  if (!dbUser || dbUser.role !== 'admin') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-neutral-200 rounded-xl p-8">
          <h1 className="text-xl font-bold text-[#18181B]">Admin Access Restricted</h1>
          <p className="text-sm text-neutral-600 mt-2">
            Marketplace administration requires an authorized Admin account.
          </p>
        </div>
      </div>
    );
  }

  const handleUpdateDistributor = async (id: number, status: string, commissionRate?: number) => {
    try {
      await apiFetch(`/api/admin/distributors/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus: status, commissionRate }),
      });
      await loadOverview();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAssignRetailerDistributor = async (retailerId: number, rawDistId: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch(`/api/admin/retailers/${retailerId}/assign-distributor`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedDistributorId: rawDistId ? Number(rawDistId) : null,
        }),
      });
      setSuccessMsg('Updated retailer assigned Verified Distributor.');
      await loadOverview();
    } catch (err: any) {
      setError(err.message || 'Could not update assigned distributor.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      if (editingCat) {
        await apiFetch(`/api/categories/${editingCat.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: catName, description: catDesc }),
        });
        setSuccessMsg(`Updated category "${catName}".`);
        setEditingCat(null);
      } else {
        await apiFetch('/api/categories', {
          method: 'POST',
          body: JSON.stringify({ name: catName, description: catDesc }),
        });
        setSuccessMsg(`Created category "${catName}".`);
      }
      setCatName('');
      setCatDesc('');
      await loadOverview();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const payload = {
        name: brandName,
        categoryId: brandNewCatName.trim() ? undefined : brandCatId ? Number(brandCatId) : null,
        newCategoryName: brandNewCatName.trim() || undefined,
        country: brandCountry,
        logoUrl: brandLogoUrl,
        description: brandDesc,
      };
      if (editingBrand) {
        await apiFetch(`/api/companies/${editingBrand.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setSuccessMsg(`Updated company "${brandName}", category & logo.`);
        setEditingBrand(null);
      } else {
        await apiFetch('/api/companies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccessMsg(`Created company "${brandName}".`);
      }
      setBrandName('');
      setBrandCatId('');
      setBrandNewCatName('');
      setBrandCountry('India');
      setBrandLogoUrl('');
      setBrandDesc('');
      await loadOverview();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          sku: prodSku,
          packagingSize: prodPkg,
          unit: prodUnit,
          mrpPaise: Math.round(parseFloat(prodMrpInr) * 100),
          brandId: Number(prodBrandId),
          categoryId: Number(prodCatId),
          imageUrl: prodImage,
        }),
      });
      setProdName('');
      setProdSku('');
      setSuccessMsg('Created central product SKU.');
      await loadOverview();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openEditProductModal = (p: any) => {
    setEditingProduct(p);
    setEditProdName(p.name);
    setEditProdSku(p.sku);
    setEditProdPkg(p.packagingSize);
    setEditProdUnit(p.unit);
    setEditProdMrpInr((p.mrpPaise / 100).toFixed(2));
    setEditProdBrandId(String(p.brandId));
    setEditProdCatId(String(p.categoryId));
    setEditProdImage(p.imageUrl);
    setEditProdDesc(p.description || '');
  };

  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setError(null);
    try {
      await apiFetch(`/api/admin/products/${editingProduct.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editProdName,
          sku: editProdSku,
          packagingSize: editProdPkg,
          unit: editProdUnit,
          mrpPaise: Math.round(parseFloat(editProdMrpInr) * 100),
          brandId: Number(editProdBrandId),
          categoryId: Number(editProdCatId),
          imageUrl: editProdImage,
          description: editProdDesc,
        }),
      });
      setEditingProduct(null);
      setSuccessMsg('Updated central SKU price, photo & details.');
      await loadOverview();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/promotions', {
        method: 'POST',
        body: JSON.stringify({
          title: promoTitle,
          description: promoDesc,
          discountPercent: Number(promoDiscount),
          minQty: Number(promoMinQty),
          isBanner: true,
        }),
      });
      setPromoTitle('');
      setPromoDesc('');
      await loadOverview();
      await onRefreshCatalog();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleResolveComplaint = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/admin/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNote: 'Reviewed by ALL MART marketplace operations.',
        }),
      });
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleUpdateSupportTicket = async (id: number, status: 'open' | 'in_progress' | 'resolved') => {
    try {
      const reply = ticketReplies[id] ?? '';
      await apiFetch(`/api/admin/support/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminReply: reply }),
      });
      setSuccessMsg(`Support ticket #${id} updated to ${status.replace('_', ' ')}.`);
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleUserStatus = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const maxDistGmv = Math.max(
    1,
    ...(overview?.charts?.distributorPerformance || []).map((d: any) => d.gmvPaise)
  );
  const maxCatRev = Math.max(
    1,
    ...(overview?.charts?.categoryPerformance || []).map((c: any) => c.revenuePaise)
  );

  const activeDistCount = (overview?.distributors || []).filter(
    (d: any) => d.verificationStatus !== 'rejected'
  ).length;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-24 lg:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
            <ShieldCheck className="w-4 h-4" />
            <span>ALL MART Operations & Governance</span>
          </div>
          <h1 className="text-2xl font-bold text-[#18181B]">Marketplace Admin Console</h1>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="px-3.5 py-2 text-xs font-semibold bg-white border border-neutral-300 rounded-lg flex items-center gap-1.5 hover:bg-neutral-100"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-[#16A34A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="h-64 bg-white border border-neutral-200 rounded-xl animate-pulse" />
      ) : (
        overview && (
          <>
            {/* Overview KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs text-neutral-500">Marketplace GMV</p>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {formatInr(overview.kpis.gmvPaise)}
                </p>
                <p className="text-xs text-neutral-500 mt-0.5 font-mono-nums">
                  {overview.kpis.totalOrders} orders ({overview.kpis.completedOrders} delivered)
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs text-neutral-500">Commission Revenue</p>
                <p className="text-xl font-extrabold font-mono-nums text-[#16A34A] mt-1">
                  {formatInr(overview.kpis.earnedCommissionPaise)}
                </p>
                <p className="text-xs text-neutral-500 mt-0.5 font-mono-nums">
                  {formatInr(overview.kpis.pendingCommissionPaise)} pending settlement
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs text-neutral-500">Active Distributors</p>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {activeDistCount}
                </p>
                <p className="text-xs text-neutral-500 mt-0.5 font-mono-nums">
                  {overview.distributors.length} total suppliers
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs text-neutral-500">Registered Retailers</p>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {overview.kpis.registeredRetailers}
                </p>
                <p className="text-xs text-neutral-500 mt-0.5 font-mono-nums">
                  {overview.kpis.cancellationRate}% cancellation rate
                </p>
              </div>
              <div className="bg-white border border-neutral-200 rounded-xl p-4">
                <p className="text-xs text-neutral-500">Catalog & Listings</p>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {overview.kpis.activeProducts} SKUs
                </p>
                <p className="text-xs text-neutral-500 mt-0.5 font-mono-nums">
                  {overview.kpis.activeListings} distributor offers
                </p>
              </div>
            </div>

            {/* Real Database Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#DC2626]" />
                  <h2 className="text-base font-bold text-[#18181B]">Distributor GMV Performance</h2>
                </div>
                <div className="space-y-3">
                  {overview.charts.distributorPerformance.map((d: any) => (
                    <div key={d.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#18181B] truncate pr-3">
                          {d.businessName}
                        </span>
                        <span className="font-mono-nums text-neutral-700 shrink-0">
                          {formatInr(d.gmvPaise)} · {d.ordersCount} orders
                        </span>
                      </div>
                      <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#DC2626] rounded-full"
                          style={{
                            width: `${Math.max(4, Math.round((d.gmvPaise / maxDistGmv) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#18181B]" />
                  <h2 className="text-base font-bold text-[#18181B]">Category Order Volume</h2>
                </div>
                {overview.charts.categoryPerformance.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-8 text-center">
                    Category revenue bars populate automatically as real retailer orders are placed.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {overview.charts.categoryPerformance.map((c: any) => (
                      <div key={c.name} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#18181B]">{c.name}</span>
                          <span className="font-mono-nums text-neutral-700">
                            {formatInr(c.revenuePaise)}
                          </span>
                        </div>
                        <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#18181B] rounded-full"
                            style={{
                              width: `${Math.max(6, Math.round((c.revenuePaise / maxCatRev) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Admin Tabs */}
            <div className="flex items-center gap-2 border-b border-neutral-200 overflow-x-auto">
              {(
                [
                  { id: 'distributors', label: 'Distributors & Commission' },
                  { id: 'catalog', label: 'Companies, Categories & SKUs' },
                  { id: 'orders', label: 'Orders, Support & Disputes' },
                  { id: 'governance', label: 'Promotions, Users & Audit' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap ${
                    tab === t.id
                      ? 'border-[#DC2626] text-[#18181B]'
                      : 'border-transparent text-neutral-500 hover:text-[#18181B]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'distributors' && (
              <div className="space-y-6">
                <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                        <th className="py-3 px-4">Distributor</th>
                        <th className="py-3 px-4">GSTIN / FSSAI</th>
                        <th className="py-3 px-4">Zones</th>
                        <th className="py-3 px-4">Account Status</th>
                        <th className="py-3 px-4 text-right">Commission (%)</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {overview.distributors.map((d: any) => (
                        <tr key={d.id}>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#18181B]">{d.businessName}</div>
                            <div className="text-xs text-neutral-500">
                              {d.contactName} · {d.phone}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono-nums">
                            <div>GST: {d.gstin || '—'}</div>
                            <div className="text-neutral-500">FSSAI: {d.fssaiLicense || '—'}</div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-neutral-600">{d.deliveryZones}</td>
                          <td className="py-3.5 px-4 text-xs font-semibold capitalize">
                            <span
                              className={
                                d.verificationStatus === 'rejected'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#16A34A]'
                              }
                            >
                              {d.verificationStatus === 'rejected' ? 'Suspended' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-nums">
                            {d.commissionRate}%
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {d.verificationStatus === 'rejected' ? (
                              <button
                                type="button"
                                onClick={() => handleUpdateDistributor(d.id, 'verified')}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#16A34A] rounded-md"
                              >
                                Restore Active
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleUpdateDistributor(d.id, 'rejected')}
                                className="px-2.5 py-1 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-md"
                              >
                                Suspend
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateDistributor(
                                  d.id,
                                  d.verificationStatus,
                                  d.commissionRate === 2.5 ? 3.0 : 2.5
                                )
                              }
                              className="px-2.5 py-1 text-xs font-medium border border-neutral-300 rounded-md"
                            >
                              Toggle Rate (2.5/3%)
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Retailers & Assigned Verified Distributor Routing */}
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-neutral-200 bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#18181B]">
                        Retailers &amp; Assigned Verified Distributor Routing
                      </h3>
                      <p className="text-xs text-neutral-500">
                        Link any retailer to a Verified Distributor so all company products they
                        order route directly to that distributor.
                      </p>
                    </div>
                    <span className="text-xs font-mono-nums font-semibold text-neutral-600">
                      {(overview.retailers || []).length} retailer(s)
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[760px]">
                      <thead>
                        <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-white">
                          <th className="py-3 px-4">Retailer Store</th>
                          <th className="py-3 px-4">Owner / Contact</th>
                          <th className="py-3 px-4">City / Zone</th>
                          <th className="py-3 px-4">Assigned Verified Distributor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 text-sm">
                        {(overview.retailers || []).length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-xs text-neutral-500">
                              No registered retailers yet.
                            </td>
                          </tr>
                        ) : (
                          overview.retailers.map((r: any) => (
                            <tr key={r.id}>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#18181B]">{r.businessName}</div>
                                <div className="text-xs text-neutral-500 font-mono-nums">
                                  GST: {r.gstin || '—'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-xs">
                                <div className="font-medium text-[#18181B]">{r.ownerName}</div>
                                <div className="text-neutral-500">{r.phone || '—'}</div>
                              </td>
                              <td className="py-3 px-4 text-xs text-neutral-600">
                                {r.zone}, {r.city} {r.pincode}
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  aria-label={`Assign verified distributor for ${r.businessName}`}
                                  value={r.assignedDistributorId ? String(r.assignedDistributorId) : ''}
                                  onChange={(e) =>
                                    handleAssignRetailerDistributor(r.id, e.target.value)
                                  }
                                  className="w-full max-w-xs px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg bg-white text-[#18181B]"
                                >
                                  <option value="">Multi-Supplier (No fixed distributor)</option>
                                  {overview.distributors
                                    .filter((d: any) => d.verificationStatus === 'verified')
                                    .map((d: any) => (
                                      <option key={d.id} value={String(d.id)}>
                                        {d.businessName} ({d.city})
                                      </option>
                                    ))}
                                </select>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {tab === 'catalog' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-6">
                  {/* Company (Brand) Form + List */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#18181B] flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#DC2626]" />
                        {editingBrand
                          ? `Edit Company — ${editingBrand.name}`
                          : 'Add / Edit FMCG Company & Logo'}
                      </h3>
                      {editingBrand && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBrand(null);
                            setBrandName('');
                            setBrandCatId('');
                            setBrandNewCatName('');
                            setBrandCountry('India');
                            setBrandLogoUrl('');
                            setBrandDesc('');
                          }}
                          className="text-xs text-neutral-500 hover:text-[#18181B]"
                        >
                          Cancel
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleSaveBrand} className="space-y-3">
                      <div className="flex items-center gap-3 p-2.5 bg-[#F8F9FA] border border-neutral-200 rounded-lg">
                        <div className="w-12 h-12 rounded-lg border border-neutral-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                          {brandLogoUrl ? (
                            <ProductImage
                              src={brandLogoUrl}
                              alt={brandName || 'Logo'}
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <span className="text-sm font-bold text-[#DC2626]">
                              {(brandName || 'C').charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 space-y-1.5">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-[#18181B] rounded cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>{uploadingImage ? 'Uploading...' : 'Upload Company Logo'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) =>
                                handleUploadImage(e.target.files?.[0], (url) => setBrandLogoUrl(url))
                              }
                            />
                          </label>
                          <input
                            placeholder="Or logo HTTPS URL"
                            value={brandLogoUrl}
                            onChange={(e) => setBrandLogoUrl(e.target.value)}
                            className="w-full px-2.5 py-1 text-xs border border-neutral-300 rounded bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          required
                          placeholder="Company Name *"
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                        <select
                          value={brandCatId}
                          onChange={(e) => setBrandCatId(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        >
                          <option value="">Company Category...</option>
                          {overview.categories.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <input
                          placeholder="Or New Category"
                          value={brandNewCatName}
                          onChange={(e) => setBrandNewCatName(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                        <input
                          placeholder="Country"
                          value={brandCountry}
                          onChange={(e) => setBrandCountry(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </div>
                      <input
                        placeholder="Company description (optional)"
                        value={brandDesc}
                        onChange={(e) => setBrandDesc(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                      />
                      <button
                        type="submit"
                        disabled={uploadingImage}
                        className="w-full py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg"
                      >
                        {editingBrand ? 'Save Company, Category & Logo' : 'Add Company'}
                      </button>
                    </form>

                    <div className="divide-y divide-neutral-100 max-h-52 overflow-y-auto border-t border-neutral-200 pt-2">
                      {overview.brands.map((b: any) => (
                        <div key={b.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded border border-neutral-200 bg-[#F8F9FA] flex items-center justify-center overflow-hidden shrink-0">
                              {b.logoUrl ? (
                                <ProductImage
                                  src={b.logoUrl}
                                  alt={b.name}
                                  className="w-full h-full object-contain p-0.5"
                                />
                              ) : (
                                <span className="font-bold text-[#DC2626]">
                                  {b.name.charAt(0).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="font-semibold text-[#18181B] truncate block">
                                {b.name}
                              </span>
                              {b.categoryName && (
                                <span className="text-[11px] text-neutral-500 truncate block">
                                  {b.categoryName}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBrand(b);
                              setBrandName(b.name);
                              setBrandCatId(b.categoryId ? String(b.categoryId) : '');
                              setBrandNewCatName('');
                              setBrandCountry(b.country || 'India');
                              setBrandLogoUrl(b.logoUrl || '');
                              setBrandDesc(b.description || '');
                            }}
                            className="px-2 py-1 border border-neutral-300 rounded hover:bg-neutral-100 shrink-0"
                          >
                            Edit
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Category Form + List */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#18181B]">
                        {editingCat ? `Edit Category — ${editingCat.name}` : 'Add / Edit Category'}
                      </h3>
                      {editingCat && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(null);
                            setCatName('');
                            setCatDesc('');
                          }}
                          className="text-xs text-neutral-500"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <form onSubmit={handleSaveCategory} className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          required
                          placeholder="Category Name"
                          value={catName}
                          onChange={(e) => setCatName(e.target.value)}
                          className="flex-1 px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg"
                        >
                          {editingCat ? 'Update' : 'Add'}
                        </button>
                      </div>
                      <input
                        placeholder="Category description (optional)"
                        value={catDesc}
                        onChange={(e) => setCatDesc(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs border border-neutral-300 rounded-lg"
                      />
                    </form>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {overview.categories.map((c: any) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setEditingCat(c);
                            setCatName(c.name);
                            setCatDesc(c.description || '');
                          }}
                          className="px-2.5 py-1 text-xs border border-neutral-200 rounded-md hover:border-[#DC2626] bg-[#F8F9FA]"
                        >
                          {c.name} ✎
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Add Central Product SKU */}
                  <form
                    onSubmit={handleAddProduct}
                    className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-[#18181B]">Add Central Product SKU</h3>
                    <input
                      required
                      placeholder="Product Name"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="SKU (e.g. PRL-MN-100)"
                        value={prodSku}
                        onChange={(e) => setProdSku(e.target.value)}
                        className="px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                      />
                      <input
                        required
                        type="number"
                        step="0.5"
                        placeholder="MRP (₹)"
                        value={prodMrpInr}
                        onChange={(e) => setProdMrpInr(e.target.value)}
                        className="px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                      />
                      <input
                        required
                        placeholder="Packaging (100 g)"
                        value={prodPkg}
                        onChange={(e) => setProdPkg(e.target.value)}
                        className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                      />
                      <input
                        required
                        placeholder="Unit (pack)"
                        value={prodUnit}
                        onChange={(e) => setProdUnit(e.target.value)}
                        className="px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                      />
                      <select
                        value={prodBrandId}
                        onChange={(e) => setProdBrandId(e.target.value)}
                        className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                      >
                        {overview.brands.map((b: any) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={prodCatId}
                        onChange={(e) => setProdCatId(e.target.value)}
                        className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                      >
                        {overview.categories.map((c: any) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            handleUploadImage(e.target.files?.[0], (url) => setProdImage(url))
                          }
                        />
                      </label>
                      <input
                        value={prodImage}
                        onChange={(e) => setProdImage(e.target.value)}
                        placeholder="Image URL"
                        className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={uploadingImage}
                      className="w-full py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
                    >
                      Create Central SKU
                    </button>
                  </form>
                </div>

                {/* Central SKUs Table with Edit button */}
                <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                        <th className="py-3 px-4">Product</th>
                        <th className="py-3 px-4">Company / Category</th>
                        <th className="py-3 px-4 text-right">MRP</th>
                        <th className="py-3 px-4 text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {overview.products.map((p: any) => (
                        <tr key={p.id} className="hover:bg-neutral-50">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <ProductImage
                                src={p.imageUrl}
                                alt={p.name}
                                className="w-10 h-9 object-cover rounded border border-neutral-200 shrink-0"
                              />
                              <div>
                                <div className="font-semibold text-[#18181B]">
                                  {p.name} ({p.packagingSize})
                                </div>
                                <div className="text-xs font-mono-nums text-neutral-500">
                                  {p.sku}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-neutral-600">
                            {p.brandName} · {p.categoryName}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-nums font-semibold">
                            {formatInr(p.mrpPaise)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(p)}
                              className="px-2.5 py-1 text-xs font-semibold text-[#18181B] border border-neutral-300 rounded-md hover:bg-neutral-100 inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'orders' && (
              <div className="space-y-6">
                {/* Support Tickets Inbox */}
                <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#18181B] flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-[#DC2626]" />
                    <span>Customer Support Tickets ({(overview.supportTickets || []).length})</span>
                  </div>
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                        <th className="py-2.5 px-4">User</th>
                        <th className="py-2.5 px-4">Topic & Message</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Reply & Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {(overview.supportTickets || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-xs text-neutral-500">
                            No general support tickets submitted yet.
                          </td>
                        </tr>
                      ) : (
                        overview.supportTickets.map((t: any) => (
                          <tr key={t.id}>
                            <td className="py-3 px-4 text-xs">
                              <div className="font-semibold text-[#18181B]">{t.userName || t.userEmail}</div>
                              <div className="text-neutral-500">{t.contactPhone || t.userEmail}</div>
                            </td>
                            <td className="py-3 px-4 text-xs max-w-sm">
                              <div className="font-semibold text-[#18181B]">
                                [{t.category}] {t.subject}
                              </div>
                              <div className="text-neutral-600 mt-0.5">{t.message}</div>
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold capitalize">
                              <span
                                className={
                                  t.status === 'resolved'
                                    ? 'text-[#16A34A]'
                                    : t.status === 'in_progress'
                                    ? 'text-[#D97706]'
                                    : 'text-[#DC2626]'
                                }
                              >
                                {t.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs space-y-1.5">
                              <input
                                type="text"
                                placeholder="Write reply to user..."
                                value={ticketReplies[t.id] ?? t.adminReply ?? ''}
                                onChange={(e) =>
                                  setTicketReplies((prev) => ({ ...prev, [t.id]: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-md"
                              />
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSupportTicket(t.id, 'in_progress')}
                                  className="px-2.5 py-1 border border-neutral-300 rounded-md"
                                >
                                  In Progress
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSupportTicket(t.id, 'resolved')}
                                  className="px-2.5 py-1 font-semibold text-white bg-[#16A34A] rounded-md"
                                >
                                  Mark Resolved
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#18181B]">
                    Marketplace Orders ({overview.orders.length})
                  </div>
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                        <th className="py-2.5 px-4">Order #</th>
                        <th className="py-2.5 px-4">Retailer</th>
                        <th className="py-2.5 px-4">Distributor</th>
                        <th className="py-2.5 px-4 text-right">Total</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {overview.orders.map((o: any) => (
                        <tr key={o.id}>
                          <td className="py-3 px-4 font-mono-nums font-semibold">
                            {o.orderNumber}
                          </td>
                          <td className="py-3 px-4">{o.retailerName}</td>
                          <td className="py-3 px-4">{o.distributorName}</td>
                          <td className="py-3 px-4 text-right font-mono-nums font-bold">
                            {formatInr(o.totalPaise)}
                          </td>
                          <td className={`py-3 px-4 text-xs font-semibold ${getStatusColorClass(o.status)}`}>
                            {o.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#18181B]">
                    Order Grievances & Return Disputes ({overview.complaints.length})
                  </div>
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase bg-[#F8F9FA]">
                        <th className="py-2.5 px-4">Order #</th>
                        <th className="py-2.5 px-4">Parties</th>
                        <th className="py-2.5 px-4">Issue</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Resolution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {overview.complaints.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-xs text-neutral-500">
                            No order complaints filed.
                          </td>
                        </tr>
                      ) : (
                        overview.complaints.map((c: any) => (
                          <tr key={c.id}>
                            <td className="py-3 px-4 font-mono-nums font-semibold">
                              {c.orderNumber}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              {c.retailerName} → {c.distributorName}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <div className="font-semibold">{c.issueType}</div>
                              <div className="text-neutral-600">{c.description}</div>
                            </td>
                            <td className={`py-3 px-4 text-xs font-semibold capitalize ${getStatusColorClass(c.status)}`}>
                              {c.status}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5">
                              <button
                                type="button"
                                onClick={() => handleResolveComplaint(c.id, 'investigating')}
                                className="px-2.5 py-1 text-xs border border-neutral-300 rounded-md"
                              >
                                Investigate
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResolveComplaint(c.id, 'resolved')}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#16A34A] rounded-md"
                              >
                                Resolve
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'governance' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleAddPromo}
                  className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl p-5 space-y-3"
                >
                  <h3 className="text-sm font-bold text-[#18181B]">
                    Publish Homepage Promotional Banner
                  </h3>
                  <input
                    required
                    placeholder="Banner Title"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                  <textarea
                    required
                    rows={2}
                    placeholder="Promotion conditions"
                    value={promoDesc}
                    onChange={(e) => setPromoDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={1}
                      value={promoMinQty}
                      onChange={(e) => setPromoMinQty(e.target.value)}
                      placeholder="Min Qty"
                      className="px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={promoDiscount}
                      onChange={(e) => setPromoDiscount(e.target.value)}
                      placeholder="Discount %"
                      className="px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#DC2626] rounded-lg"
                  >
                    Publish Banner
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-6">
                  <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                    <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm">
                      User Accounts ({overview.users.length})
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-[#F8F9FA] text-neutral-500 uppercase">
                          <th className="py-2.5 px-4">Email</th>
                          <th className="py-2.5 px-4">Role</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {overview.users.map((u: any) => (
                          <tr key={u.id}>
                            <td className="py-2.5 px-4 font-medium">{u.email}</td>
                            <td className="py-2.5 px-4 capitalize">{u.role}</td>
                            <td className="py-2.5 px-4 capitalize">{u.status}</td>
                            <td className="py-2.5 px-4 text-right">
                              {u.email !== dbUser.email && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUserStatus(
                                      u.id,
                                      u.status === 'active' ? 'suspended' : 'active'
                                    )
                                  }
                                  className="px-2.5 py-1 border border-neutral-300 rounded"
                                >
                                  {u.status === 'active' ? 'Suspend' : 'Activate'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl p-4">
                    <h3 className="text-sm font-bold text-[#18181B] mb-2">Recent Audit Logs</h3>
                    <div className="max-h-48 overflow-y-auto divide-y divide-neutral-100 text-xs">
                      {overview.auditLogs.map((log: any) => (
                        <div key={log.id} className="py-2 flex justify-between gap-2">
                          <span className="font-mono-nums text-[#18181B]">
                            {log.action} · {log.entityType} #{log.entityId}
                          </span>
                          <span className="text-neutral-500">{formatShortDate(log.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )
      )}

      {/* Edit Central SKU Modal */}
      <AnimatePresence>
        {editingProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingProduct(null);
            }}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onSubmit={handleSaveEditedProduct}
              className="bg-white rounded-2xl border border-neutral-200 max-w-lg w-full p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#18181B]">
                  Edit Central SKU — {editingProduct.sku}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="p-1.5 text-neutral-500 hover:text-[#18181B]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-3 p-3 bg-[#F8F9FA] border border-neutral-200 rounded-xl">
                <ProductImage
                  src={editProdImage}
                  alt={editProdName}
                  className="w-16 h-14 object-cover rounded-lg border border-neutral-300 bg-white shrink-0"
                />
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>Upload New Product Photo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadImage(e.target.files?.[0], (url) => setEditProdImage(url))
                      }
                    />
                  </label>
                  <input
                    value={editProdImage}
                    onChange={(e) => setEditProdImage(e.target.value)}
                    placeholder="Photo URL"
                    className="w-full px-2.5 py-1 text-xs border border-neutral-300 rounded bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="col-span-2 text-xs font-medium text-neutral-700">
                  Product Name
                  <input
                    required
                    value={editProdName}
                    onChange={(e) => setEditProdName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  SKU
                  <input
                    required
                    value={editProdSku}
                    onChange={(e) => setEditProdSku(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  MRP (₹)
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={editProdMrpInr}
                    onChange={(e) => setEditProdMrpInr(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Packaging Size
                  <input
                    required
                    value={editProdPkg}
                    onChange={(e) => setEditProdPkg(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Unit
                  <input
                    required
                    value={editProdUnit}
                    onChange={(e) => setEditProdUnit(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                  />
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Company
                  <select
                    value={editProdBrandId}
                    onChange={(e) => setEditProdBrandId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  >
                    {overview?.brands.map((b: any) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-neutral-700">
                  Category
                  <select
                    value={editProdCatId}
                    onChange={(e) => setEditProdCatId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  >
                    {overview?.categories.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-xs font-medium text-neutral-700">
                Description
                <input
                  value={editProdDesc}
                  onChange={(e) => setEditProdDesc(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingImage}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
                >
                  Save SKU Changes
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
