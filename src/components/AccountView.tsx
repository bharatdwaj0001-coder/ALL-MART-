import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Bookmark, CheckCircle2, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CatalogProduct, ComplaintRecord } from '../types';
import { formatInr, formatShortDate, getStatusColorClass } from '../lib/format';

interface AccountViewProps {
  catalogProducts: CatalogProduct[];
  onCompareProduct: (product: CatalogProduct) => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  catalogProducts,
  onCompareProduct,
}) => {
  const {
    dbUser,
    retailer,
    verifiedDistributors,
    assignedDistributor,
    favorites,
    notifications,
    signInWithGoogle,
    signOut,
    apiFetch,
    refreshMe,
    markNotificationsRead,
  } = useAuth();

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [gstin, setGstin] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [zone, setZone] = useState('South Zone');
  const [pincode, setPincode] = useState('560001');
  const [phone, setPhone] = useState('');
  const [assignedDistributorId, setAssignedDistributorId] = useState<string>('');
  const [orderUpdates, setOrderUpdates] = useState(true);
  const [promotionsPref, setPromotionsPref] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);

  useEffect(() => {
    if (retailer) {
      setBusinessName(retailer.businessName);
      setOwnerName(retailer.ownerName);
      setGstin(retailer.gstin);
      setAddressLine(retailer.addressLine);
      setCity(retailer.city);
      setZone(retailer.zone);
      setPincode(retailer.pincode);
      setPhone(retailer.phone);
      setAssignedDistributorId(
        retailer.assignedDistributorId ? String(retailer.assignedDistributorId) : ''
      );
      setOrderUpdates(retailer.notificationPrefs?.orderUpdates ?? true);
      setPromotionsPref(retailer.notificationPrefs?.promotions ?? true);
      setEmailAlerts(retailer.notificationPrefs?.emailAlerts ?? true);
    } else if (dbUser) {
      setOwnerName(dbUser.fullName);
    }
  }, [retailer, dbUser]);

  const loadComplaints = useCallback(async () => {
    if (!dbUser || !retailer) return;
    try {
      const data = await apiFetch<{ complaints: ComplaintRecord[] }>('/api/complaints');
      setComplaints(data.complaints || []);
    } catch {
      // Ignore
    }
  }, [dbUser, retailer, apiFetch]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await apiFetch('/api/retailer/profile', {
        method: 'POST',
        body: JSON.stringify({
          businessName,
          ownerName,
          gstin,
          addressLine,
          city,
          zone,
          pincode,
          phone,
          assignedDistributorId: assignedDistributorId ? Number(assignedDistributorId) : null,
          notificationPrefs: { orderUpdates, promotions: promotionsPref, emailAlerts },
        }),
      });
      await refreshMe();
      setSavedMsg('Retailer business account saved.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (!dbUser) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-neutral-200 rounded-xl p-8 space-y-3">
          <h1 className="text-2xl font-bold text-[#18181B]">Retailer Account</h1>
          <p className="text-sm text-neutral-600">
            Sign in with Google to register your kirana store or supermarket, manage GSTIN
            details, and save favourite SKUs.
          </p>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="mt-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  const favProducts = catalogProducts.filter((p) =>
    favorites.some((f) => f.targetType === 'product' && f.targetId === p.id)
  );

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-24 lg:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#18181B]">Retailer Business Account</h1>
          <p className="text-sm text-neutral-600">
            Signed in as {dbUser.email} · Role: <span className="capitalize">{dbUser.role}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut()}
          className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-lg flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Business Profile Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <h2 className="text-base font-bold text-[#18181B]">Business Registration & KYC</h2>
            {retailer && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                <ShieldCheck className="w-4 h-4" />
                {retailer.verificationStatus === 'verified' ? 'Verified Store' : retailer.verificationStatus}
              </span>
            )}
          </div>

          {savedMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-[#16A34A] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{savedMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Business / Store Name *
              </label>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g., Annapurna Kirana Mart"
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Owner / Buyer Name *
              </label>
              <input
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Contact Phone
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                GSTIN (Optional)
              </label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="29AAAAA0000A1Z5"
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg uppercase font-mono-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Store Street Address
            </label>
            <input
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="Shop No, Main Road, Landmark"
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Zone</label>
              <input
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">PIN Code</label>
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
              />
            </div>
          </div>

          <div className="p-4 bg-[#F8F9FA] border border-neutral-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="assigned-distributor-select"
                className="text-xs font-bold text-[#18181B]"
              >
                My Verified Distributor (Automatic Order Routing)
              </label>
              {assignedDistributor && (
                <span className="text-[11px] font-semibold text-[#16A34A]">
                  Linked: {assignedDistributor.businessName}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600">
              When linked, every order you place across all FMCG companies automatically
              consolidates and routes directly to your assigned Verified Distributor.
            </p>
            <select
              id="assigned-distributor-select"
              value={assignedDistributorId}
              onChange={(e) => setAssignedDistributorId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
            >
              <option value="">No fixed distributor (Route per selected company supplier)</option>
              {verifiedDistributors.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.businessName} — {d.city} ({d.deliveryZones})
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-neutral-100 space-y-2">
            <p className="text-xs font-semibold text-neutral-700">Notification Preferences</p>
            <label className="flex items-center gap-2 text-xs text-neutral-700">
              <input
                type="checkbox"
                checked={orderUpdates}
                onChange={(e) => setOrderUpdates(e.target.checked)}
              />
              <span>In-app order confirmation & delivery status updates</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-neutral-700">
              <input
                type="checkbox"
                checked={promotionsPref}
                onChange={(e) => setPromotionsPref(e.target.checked)}
              />
              <span>Distributor quantity offers & seasonal wholesale schemes</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-neutral-700">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
              />
              <span>Email summaries for invoices & grievance resolutions</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
          >
            {saving ? 'Saving...' : 'Save Business Details'}
          </button>
        </form>

        {/* Right Column: Favourites, Support & Notifications */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#DC2626]" />
              <h2 className="text-base font-bold text-[#18181B]">Saved Products ({favProducts.length})</h2>
            </div>
            {favProducts.length === 0 ? (
              <p className="text-xs text-neutral-500">
                Bookmark products in the marketplace to compare prices quickly before restocking.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {favProducts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">{p.name}</p>
                      <p className="text-xs text-neutral-500 font-mono-nums">
                        From {formatInr(p.bestPricePaise)} · {p.supplierCount} suppliers
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCompareProduct(p)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#18181B] border border-neutral-300 rounded-lg hover:bg-neutral-100 shrink-0"
                    >
                      Compare
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#18181B]" />
                <h2 className="text-base font-bold text-[#18181B]">Notifications</h2>
              </div>
              {notifications.some((n) => !n.isRead) && (
                <button
                  type="button"
                  onClick={() => markNotificationsRead()}
                  className="text-xs font-semibold text-[#DC2626]"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100">
              {notifications.length === 0 ? (
                <p className="text-xs text-neutral-500">No recent notifications.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="py-2.5">
                    <p className="text-xs font-semibold text-[#18181B]">{n.title}</p>
                    <p className="text-xs text-neutral-600">{n.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#18181B]">Support & Grievance Tickets</h2>
            {complaints.length === 0 ? (
              <p className="text-xs text-neutral-500">
                No active support tickets. Submit order-specific issues directly from the Orders tab.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100">
                {complaints.map((c) => (
                  <div key={c.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-nums font-semibold text-[#18181B]">
                        {c.orderNumber} · {c.issueType.replace('_', ' ')}
                      </span>
                      <span className={`font-semibold capitalize ${getStatusColorClass(c.status)}`}>
                        {c.status}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600">{c.description}</p>
                    {c.resolutionNote && (
                      <p className="text-xs text-[#16A34A]">Resolution: {c.resolutionNote}</p>
                    )}
                    <p className="text-[11px] text-neutral-400">{formatShortDate(c.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
