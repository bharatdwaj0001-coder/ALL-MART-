import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatInr } from '../lib/format';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onOrderSuccess: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ open, onClose, onOrderSuccess }) => {
  const {
    dbUser,
    retailer,
    verifiedDistributors,
    assignedDistributor,
    cart,
    signInWithGoogle,
    updateCartItem,
    apiFetch,
    refreshMe,
  } = useAuth();

  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi' | 'bank_transfer'>('cod');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [updatingDist, setUpdatingDist] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);

  const [regBusinessName, setRegBusinessName] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regGstin, setRegGstin] = useState('');
  const [regAssignedDistId, setRegAssignedDistId] = useState('');
  const [savingRetailer, setSavingRetailer] = useState(false);

  const activeAssignedDist = cart.assignedDistributor || assignedDistributor;

  useEffect(() => {
    if (retailer && !deliveryAddress) {
      setDeliveryAddress(
        `${retailer.addressLine || retailer.businessName}, ${retailer.zone}, ${retailer.city} ${retailer.pincode}`
      );
    }
    if (dbUser && !regOwnerName) {
      setRegOwnerName(dbUser.fullName || '');
    }
  }, [retailer, dbUser, deliveryAddress, regOwnerName]);

  const hasAnyError = cart.groups.some((g) => g.hasValidationError);

  const handleChangeAssignedDistributor = async (rawVal: string) => {
    setErrorMsg(null);
    setUpdatingDist(true);
    try {
      await apiFetch('/api/retailer/assigned-distributor', {
        method: 'PATCH',
        body: JSON.stringify({
          assignedDistributorId: rawVal ? Number(rawVal) : null,
        }),
      });
      await refreshMe();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not update assigned distributor.');
    } finally {
      setUpdatingDist(false);
    }
  };

  const handleSaveRetailerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavingRetailer(true);
    try {
      await apiFetch('/api/retailer/profile', {
        method: 'POST',
        body: JSON.stringify({
          businessName: regBusinessName,
          ownerName: regOwnerName,
          phone: regPhone,
          addressLine: regAddress,
          gstin: regGstin,
          assignedDistributorId: regAssignedDistId ? Number(regAssignedDistId) : null,
        }),
      });
      await refreshMe();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not register business profile.');
    } finally {
      setSavingRetailer(false);
    }
  };

  const handleCheckout = async () => {
    setErrorMsg(null);
    setSuccessInfo(null);
    if (!dbUser) {
      await signInWithGoogle();
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        createdOrders: Array<{ orderNumber: string; distributorName: string }>;
      }>('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({ paymentMethod, deliveryAddress, notes }),
      });
      await refreshMe();
      setSuccessInfo(
        `Placed ${res.createdOrders.length} supplier order(s): ${res.createdOrders
          .map((o) => o.orderNumber)
          .join(', ')}`
      );
      setTimeout(() => {
        setSuccessInfo(null);
        onOrderSuccess();
      }, 1400);
    } catch (err: any) {
      setErrorMsg(err.message || 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white w-full max-w-xl h-full flex flex-col border-l border-neutral-200 shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#18181B]">Wholesale Procurement Cart</h2>
                <p className="text-xs text-neutral-500">
                  {cart.groups.length} distributor order(s) · {cart.itemCount} total physical unit(s)
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close cart"
                className="p-2 text-neutral-500 hover:text-[#18181B] rounded-lg hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {retailer && dbUser && (
              <div className="mx-6 mt-4 p-3.5 bg-[#F8F9FA] border border-neutral-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#18181B]">
                    <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>Order Routing: Verified Distributor</span>
                  </div>
                  {activeAssignedDist && (
                    <span className="text-[11px] font-semibold text-[#16A34A]">
                      All companies consolidated
                    </span>
                  )}
                </div>
                <select
                  aria-label="Select your assigned verified distributor"
                  disabled={updatingDist}
                  value={
                    retailer.assignedDistributorId
                      ? String(retailer.assignedDistributorId)
                      : ''
                  }
                  onChange={(e) => handleChangeAssignedDistributor(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg bg-white text-[#18181B]"
                >
                  <option value="">
                    Route per individual company supplier (No fixed distributor)
                  </option>
                  {verifiedDistributors.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.businessName} — {d.city} ({d.deliveryZones})
                    </option>
                  ))}
                </select>
                {activeAssignedDist ? (
                  <p className="text-[11px] text-neutral-600">
                    Orders across all FMCG companies will go directly to{' '}
                    <span className="font-semibold text-[#18181B]">
                      {activeAssignedDist.businessName}
                    </span>
                    .
                  </p>
                ) : (
                  <p className="text-[11px] text-neutral-500">
                    Link a Verified Distributor above to send all company products in one unified
                    order.
                  </p>
                )}
              </div>
            )}

            {cart.groups.length > 1 && (
              <div className="mx-6 mt-4 p-3 bg-neutral-100 border border-neutral-200 rounded-lg flex items-start gap-2.5 text-xs text-[#18181B]">
                <Truck className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <span>
                  Your order will be fulfilled by multiple distributors. Delivery times may differ.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-[#DC2626]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successInfo && (
              <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2 text-xs text-[#16A34A] font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successInfo}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {!dbUser ? (
                <div className="text-center py-12 border border-dashed border-neutral-300 rounded-xl p-6">
                  <p className="text-base font-semibold text-[#18181B]">
                    Sign in to manage your wholesale cart
                  </p>
                  <p className="text-sm text-neutral-600 mt-1">
                    Save multi-supplier carts, switch between unit & case buying, and track deliveries.
                  </p>
                  <button
                    type="button"
                    onClick={() => signInWithGoogle()}
                    className="mt-4 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
                  >
                    Sign In with Google
                  </button>
                </div>
              ) : cart.groups.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-base font-semibold text-[#18181B]">Your cart is empty</p>
                  <p className="text-sm text-neutral-500 mt-1">
                    Browse the FMCG catalog or compare distributor prices to add stock by unit or case.
                  </p>
                </div>
              ) : (
                <>
                  {cart.groups.map((group) => (
                    <div
                      key={group.distributorId}
                      className="border border-neutral-200 rounded-xl overflow-hidden bg-white"
                    >
                      <div className="px-4 py-3 bg-[#F8F9FA] border-b border-neutral-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-bold text-[#18181B] truncate">
                              {group.distributorName}
                            </p>
                            {group.isVerifiedAssigned && (
                              <span className="text-[11px] font-semibold text-[#16A34A]">
                                · Your Verified Distributor
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-500">{group.deliverySchedule}</p>
                        </div>
                        <span className="text-xs font-mono-nums font-medium text-neutral-600 shrink-0">
                          {group.totalUnits} unit(s)
                        </span>
                      </div>

                      <div className="divide-y divide-neutral-100">
                        {group.items.map((item) => {
                          const isCase = item.buyMode === 'case';
                          const availableCases = Math.floor(
                            item.stockQty / Math.max(1, item.unitsPerCase)
                          );
                          return (
                            <div key={item.id} className="p-4 flex gap-3">
                              <ProductImage
                                src={item.imageUrl}
                                alt={item.productName}
                                className="w-16 h-14 object-cover rounded-lg border border-neutral-200 shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-semibold text-[#18181B] truncate">
                                    {item.productName}
                                  </p>
                                  <button
                                    type="button"
                                    aria-label="Remove item"
                                    onClick={() => updateCartItem(item.listingId, 0, item.buyMode)}
                                    className="text-neutral-400 hover:text-[#DC2626] p-1"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                                <p className="text-xs text-neutral-500">
                                  {item.brandName} · {item.packagingSize} ·{' '}
                                  <span className="font-mono-nums font-medium text-[#18181B]">
                                    {isCase
                                      ? `${formatInr(item.effectiveUnitPricePaise)}/case (${item.unitsPerCase} ${item.unit}s)`
                                      : `${formatInr(item.effectiveUnitPricePaise)}/${item.unit}`}
                                  </span>
                                </p>

                                {item.caseEnabled && (
                                  <div className="mt-2 flex items-center justify-between gap-2">
                                    <div className="inline-flex p-0.5 bg-neutral-100 border border-neutral-200 rounded-lg text-[11px] font-semibold">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (isCase) {
                                            const nextQty = Math.max(
                                              item.moq,
                                              item.quantity * item.unitsPerCase
                                            );
                                            updateCartItem(item.listingId, nextQty, 'unit').catch(
                                              (err) => setErrorMsg(err.message)
                                            );
                                          }
                                        }}
                                        className={`px-2 py-0.5 rounded-md transition-colors ${
                                          !isCase
                                            ? 'bg-white text-[#18181B] shadow-2xs'
                                            : 'text-neutral-500 hover:text-[#18181B]'
                                        }`}
                                      >
                                        Unit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!isCase) {
                                            const nextQty = Math.max(
                                              item.caseMoq,
                                              Math.ceil(
                                                item.quantity / Math.max(1, item.unitsPerCase)
                                              )
                                            );
                                            updateCartItem(item.listingId, nextQty, 'case').catch(
                                              (err) => setErrorMsg(err.message)
                                            );
                                          }
                                        }}
                                        className={`px-2 py-0.5 rounded-md transition-colors inline-flex items-center gap-1 ${
                                          isCase
                                            ? 'bg-white text-[#DC2626] shadow-2xs'
                                            : 'text-neutral-500 hover:text-[#18181B]'
                                        }`}
                                      >
                                        <Package className="w-3 h-3" />
                                        <span>Case ({item.unitsPerCase})</span>
                                      </button>
                                    </div>
                                    {isCase && (
                                      <span className="text-[11px] font-mono-nums text-[#16A34A] font-medium">
                                        {item.totalPhysicalUnits} total {item.unit}s
                                      </span>
                                    )}
                                  </div>
                                )}

                                <div className="mt-2.5 flex items-center justify-between gap-3">
                                  <div className="flex items-center border border-neutral-300 rounded-lg bg-white">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartItem(
                                          item.listingId,
                                          Math.max(0, item.quantity - 1),
                                          item.buyMode
                                        )
                                      }
                                      className="p-1.5 text-neutral-700 hover:bg-neutral-100"
                                      aria-label="Decrease quantity"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      value={item.quantity}
                                      onChange={(e) => {
                                        const val = Math.max(0, Number(e.target.value) || 0);
                                        updateCartItem(item.listingId, val, item.buyMode).catch(
                                          (err) => setErrorMsg(err.message)
                                        );
                                      }}
                                      className="w-14 text-center text-xs font-mono-nums font-semibold py-1 focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartItem(
                                          item.listingId,
                                          item.quantity + 1,
                                          item.buyMode
                                        )
                                      }
                                      className="p-1.5 text-neutral-700 hover:bg-neutral-100"
                                      aria-label="Increase quantity"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <span className="text-sm font-bold font-mono-nums text-[#18181B]">
                                    {formatInr(item.lineSubtotalPaise)}
                                  </span>
                                </div>

                                {!item.moqSatisfied && (
                                  <p className="mt-1.5 text-xs text-[#DC2626] font-medium">
                                    {isCase
                                      ? `Minimum order quantity is ${item.caseMoq} case(s).`
                                      : `Minimum order quantity is ${item.moq} ${item.unit}(s).`}
                                  </p>
                                )}
                                {!item.stockSatisfied && (
                                  <p className="mt-1.5 text-xs text-[#DC2626] font-medium">
                                    {isCase
                                      ? `Only ${availableCases} case(s) (${item.stockQty} units) available in distributor stock.`
                                      : `Only ${item.stockQty} units available in distributor stock.`}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="px-4 py-3 bg-[#F8F9FA] border-t border-neutral-200 space-y-1 text-xs">
                        <div className="flex justify-between text-neutral-600">
                          <span>Subtotal</span>
                          <span className="font-mono-nums">{formatInr(group.subtotalPaise)}</span>
                        </div>
                        {group.discountPaise > 0 && (
                          <div className="flex justify-between text-[#16A34A] font-medium">
                            <span>{group.appliedPromoTitle}</span>
                            <span className="font-mono-nums">
                              -{formatInr(group.discountPaise)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-neutral-600">
                          <span>Delivery Charge</span>
                          <span className="font-mono-nums">
                            {group.deliveryChargePaise === 0
                              ? 'Free'
                              : formatInr(group.deliveryChargePaise)}
                          </span>
                        </div>
                        <div className="flex justify-between text-neutral-600">
                          <span>Estimated GST</span>
                          <span className="font-mono-nums">{formatInr(group.taxPaise)}</span>
                        </div>
                        <div className="flex justify-between text-sm font-bold text-[#18181B] pt-1.5 border-t border-neutral-200">
                          <span>Supplier Order Total</span>
                          <span className="font-mono-nums">{formatInr(group.totalPaise)}</span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {!retailer ? (
                    <form
                      onSubmit={handleSaveRetailerProfile}
                      className="border border-neutral-200 rounded-xl p-4 bg-[#F8F9FA] space-y-3"
                    >
                      <p className="text-sm font-bold text-[#18181B]">
                        Complete Retailer Business Details to Place Order
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          placeholder="Store / Business Name *"
                          value={regBusinessName}
                          onChange={(e) => setRegBusinessName(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        />
                        <input
                          required
                          placeholder="Owner Name *"
                          value={regOwnerName}
                          onChange={(e) => setRegOwnerName(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        />
                        <input
                          required
                          placeholder="Phone Number *"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        />
                        <input
                          placeholder="GSTIN (Optional)"
                          value={regGstin}
                          onChange={(e) => setRegGstin(e.target.value)}
                          className="px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        />
                      </div>
                      <input
                        required
                        placeholder="Store Delivery Address *"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                      />
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          My Verified Distributor (Optional — consolidates all company orders)
                        </label>
                        <select
                          value={regAssignedDistId}
                          onChange={(e) => setRegAssignedDistId(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        >
                          <option value="">Select later / Route per company supplier</option>
                          {verifiedDistributors.map((d) => (
                            <option key={d.id} value={String(d.id)}>
                              {d.businessName} — {d.city}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={savingRetailer}
                        className="w-full py-2.5 text-sm font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg"
                      >
                        {savingRetailer ? 'Saving Business Profile...' : 'Save Business Profile'}
                      </button>
                    </form>
                  ) : (
                    <div className="border border-neutral-200 rounded-xl p-4 space-y-3 bg-white">
                      <p className="text-sm font-bold text-[#18181B]">Delivery & Payment Terms</p>
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Delivery Address
                        </label>
                        <input
                          type="text"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Payment Arrangement (Direct to Distributor)
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as 'cod' | 'upi' | 'bank_transfer')
                          }
                          className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                        >
                          <option value="cod">Cash on Delivery (COD)</option>
                          <option value="upi">UPI Direct to Distributor</option>
                          <option value="bank_transfer">Bank Transfer (NEFT / IMPS)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Delivery Notes (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="Shop timing or unloading instructions"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {dbUser && cart.groups.length > 0 && (
              <div className="px-6 py-4 border-t border-neutral-200 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-neutral-600">
                    Combined Checkout Total ({cart.groups.length} order
                    {cart.groups.length > 1 ? 's' : ''})
                  </span>
                  <span className="text-lg font-extrabold font-mono-nums text-[#18181B]">
                    {formatInr(cart.grandTotalPaise)}
                  </span>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  disabled={!retailer || hasAnyError || submitting}
                  onClick={handleCheckout}
                  className="w-full py-3 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg transition-colors"
                >
                  {submitting
                    ? 'Submitting Supplier Orders...'
                    : hasAnyError
                    ? 'Resolve MOQ / Stock Limits Above'
                    : !retailer
                    ? 'Complete Business Profile Above'
                    : 'Confirm & Submit Wholesale Orders'}
                </motion.button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
