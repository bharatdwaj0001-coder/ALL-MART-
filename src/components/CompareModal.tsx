import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpDown, CheckCircle2, Layers, Store, X } from 'lucide-react';
import { CatalogProduct, DistributorListing } from '../types';
import { availabilityLabel, formatInr } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { ProductImage } from './ProductImage';

interface CompareModalProps {
  product: CatalogProduct | null;
  onClose: () => void;
  onAddedToCart: () => void;
}

type SortKey = 'price' | 'moq' | 'availability' | 'delivery' | 'landed';

export const CompareModal: React.FC<CompareModalProps> = ({ product, onClose, onAddedToCart }) => {
  const { dbUser, signInWithGoogle, updateCartItem } = useAuth();
  const [sortBy, setSortBy] = useState<SortKey>('landed');
  const [buyMode, setBuyMode] = useState<'unit' | 'case'>('unit');
  const [compareQty, setCompareQty] = useState<number>(20);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const anyCaseEnabled = Boolean(product?.listings.some((l) => l.caseEnabled && l.unitsPerCase >= 2));

  const getEffectiveCasePrice = (l: DistributorListing) =>
    l.casePricePaise > 0 ? l.casePricePaise : l.wholesalePricePaise * Math.max(1, l.unitsPerCase);

  const sortedListings = useMemo(() => {
    if (!product) return [];
    const list = [...product.listings];
    const calcLanded = (l: DistributorListing) => {
      const useCase = buyMode === 'case' && l.caseEnabled && l.unitsPerCase >= 2;
      const effectiveQty = Math.max(compareQty, useCase ? l.caseMoq : l.moq);
      const price = useCase ? getEffectiveCasePrice(l) : l.wholesalePricePaise;
      const sub = price * effectiveQty;
      const gst = Math.round((sub * l.gstPercent) / 100);
      return sub + gst + l.deliveryChargePaise;
    };

    list.sort((a, b) => {
      if (sortBy === 'price') {
        const pA = buyMode === 'case' && a.caseEnabled ? getEffectiveCasePrice(a) : a.wholesalePricePaise;
        const pB = buyMode === 'case' && b.caseEnabled ? getEffectiveCasePrice(b) : b.wholesalePricePaise;
        return pA - pB;
      }
      if (sortBy === 'moq') {
        const mA = buyMode === 'case' && a.caseEnabled ? a.caseMoq : a.moq;
        const mB = buyMode === 'case' && b.caseEnabled ? b.caseMoq : b.moq;
        return mA - mB;
      }
      if (sortBy === 'availability') return b.stockQty - a.stockQty;
      if (sortBy === 'delivery') return a.deliveryEstimateDays - b.deliveryEstimateDays;
      return calcLanded(a) - calcLanded(b);
    });
    return list;
  }, [product, sortBy, compareQty, buyMode]);

  const handleAdd = async (listing: DistributorListing) => {
    if (!product) return;
    setErrorMsg(null);
    if (!dbUser) {
      await signInWithGoogle();
      return;
    }
    const useCase = buyMode === 'case' && listing.caseEnabled && listing.unitsPerCase >= 2;
    const orderQty = Math.max(compareQty, useCase ? listing.caseMoq : listing.moq);
    const physicalUnits = useCase ? orderQty * listing.unitsPerCase : orderQty;
    if (physicalUnits > listing.stockQty) {
      setErrorMsg(`Only ${listing.stockQty} ${product.unit}s available from ${listing.distributorName}.`);
      return;
    }
    setAddingId(listing.id);
    try {
      await updateCartItem(listing.id, orderQty, useCase ? 'case' : 'unit');
      onAddedToCart();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not add listing to cart.');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white rounded-xl border border-neutral-200 max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-neutral-500">
                  {product.brandName} · {product.categoryName} · SKU {product.sku}
                </p>
                <h2 className="text-lg font-bold text-[#18181B]">
                  Compare Distributors — {product.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close comparison"
                className="p-2 text-neutral-500 hover:text-[#18181B] rounded-lg hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-4 bg-[#F8F9FA] border-b border-neutral-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <ProductImage
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-20 h-16 object-cover rounded-lg border border-neutral-200 shrink-0"
                />
                <div className="text-sm">
                  <p className="font-semibold text-[#18181B]">
                    Packaging: {product.packagingSize} ({product.unit})
                  </p>
                  <p className="text-neutral-600 tabular-nums">
                    MRP: {formatInr(product.mrpPaise)} per {product.unit} · {product.listings.length}{' '}
                    distributor(s)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {anyCaseEnabled && (
                  <div className="flex items-center p-1 bg-neutral-200/80 rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setBuyMode('unit');
                        setCompareQty(20);
                      }}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        buyMode === 'unit' ? 'bg-white text-[#18181B] shadow-xs' : 'text-neutral-600'
                      }`}
                    >
                      Unit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBuyMode('case');
                        setCompareQty(2);
                      }}
                      className={`px-3 py-1 rounded-md transition-colors flex items-center gap-1 ${
                        buyMode === 'case' ? 'bg-[#18181B] text-white shadow-xs' : 'text-neutral-600'
                      }`}
                    >
                      <Layers className="w-3 h-3" />
                      <span>Case</span>
                    </button>
                  </div>
                )}

                <label className="text-xs font-medium text-neutral-700 flex items-center gap-2">
                  <span>{buyMode === 'case' ? 'Cases:' : 'Compare at Qty:'}</span>
                  <input
                    type="number"
                    min={1}
                    value={compareQty}
                    onChange={(e) => setCompareQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 px-2.5 py-1.5 border border-neutral-300 rounded-lg bg-white text-sm font-mono-nums text-[#18181B]"
                  />
                </label>

                <label className="text-xs font-medium text-neutral-700 flex items-center gap-2">
                  <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="px-3 py-1.5 border border-neutral-300 rounded-lg bg-white text-sm text-[#18181B]"
                  >
                    <option value="landed">Lowest Landed Total</option>
                    <option value="price">Lowest Price</option>
                    <option value="moq">Lowest MOQ</option>
                    <option value="availability">Highest Stock</option>
                    <option value="delivery">Fastest Delivery</option>
                  </select>
                </label>
              </div>
            </div>

            {errorMsg && (
              <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-[#DC2626]">
                {errorMsg}
              </div>
            )}

            <div className="flex-1 overflow-auto p-6">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                    <th className="pb-3 pr-4">Distributor</th>
                    <th className="pb-3 px-3 text-right">Wholesale Price</th>
                    <th className="pb-3 px-3 text-right">MOQ</th>
                    <th className="pb-3 px-3">Availability</th>
                    <th className="pb-3 px-3">Delivery & Charge</th>
                    <th className="pb-3 px-3 text-right">Est. Landed Total</th>
                    <th className="pb-3 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 text-sm">
                  {sortedListings.map((listing, idx) => {
                    const useCase = buyMode === 'case' && listing.caseEnabled && listing.unitsPerCase >= 2;
                    const effectiveQty = Math.max(compareQty, useCase ? listing.caseMoq : listing.moq);
                    const unitOrCasePrice = useCase
                      ? getEffectiveCasePrice(listing)
                      : listing.wholesalePricePaise;
                    const subtotal = unitOrCasePrice * effectiveQty;
                    const gst = Math.round((subtotal * listing.gstPercent) / 100);
                    const landedTotal = subtotal + gst + listing.deliveryChargePaise;
                    const isLowest = idx === 0 && sortBy === 'landed';
                    const availCases = Math.floor(listing.stockQty / Math.max(1, listing.unitsPerCase));

                    return (
                      <tr key={listing.id} className="hover:bg-neutral-50 transition-colors">
                        <td className="py-4 pr-4">
                          <div className="flex items-center gap-1.5 font-semibold text-[#18181B]">
                            <Store className="w-4 h-4 text-neutral-500 shrink-0" />
                            <span>{listing.distributorName}</span>
                          </div>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            {listing.distributorCity} · {listing.deliveryZones}
                          </p>
                          {isLowest && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] mt-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Lowest landed cost for {effectiveQty}{' '}
                              {useCase ? 'case(s)' : `${product.unit}s`}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-3 text-right font-mono-nums">
                          <div className="font-bold text-[#18181B]">
                            {formatInr(unitOrCasePrice)}
                          </div>
                          <div className="text-xs text-neutral-500">
                            {useCase
                              ? `per case (${listing.unitsPerCase} ${product.unit}s)`
                              : `per ${product.unit}`}
                          </div>
                          {buyMode === 'case' && !useCase && (
                            <div className="text-[11px] text-amber-600">Unit only</div>
                          )}
                        </td>
                        <td className="py-4 px-3 text-right font-mono-nums font-medium text-[#18181B]">
                          {useCase
                            ? `${listing.caseMoq} case(s)`
                            : `${listing.moq} ${product.unit}s`}
                        </td>
                        <td className="py-4 px-3">
                          <div
                            className={`text-xs font-semibold ${
                              listing.availabilityStatus === 'available'
                                ? 'text-[#16A34A]'
                                : listing.availabilityStatus === 'low_stock'
                                ? 'text-[#D97706]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {availabilityLabel(listing.availabilityStatus)}
                          </div>
                          <div className="text-xs text-neutral-500 font-mono-nums">
                            {useCase
                              ? `${availCases} cases (${listing.stockQty} units)`
                              : `${listing.stockQty} in stock`}
                          </div>
                        </td>
                        <td className="py-4 px-3 text-xs text-neutral-700">
                          <div className="font-medium">
                            Est. {listing.deliveryEstimateDays} business day(s)
                          </div>
                          <div className="text-neutral-500 font-mono-nums">
                            Delivery:{' '}
                            {listing.deliveryChargePaise === 0
                              ? 'Free'
                              : formatInr(listing.deliveryChargePaise)}
                          </div>
                        </td>
                        <td className="py-4 px-3 text-right font-mono-nums">
                          <div className="font-bold text-[#18181B]">{formatInr(landedTotal)}</div>
                          <div className="text-[11px] text-neutral-500">
                            {effectiveQty} {useCase ? 'case(s)' : 'qty'} · incl. {listing.gstPercent}% GST & delivery
                          </div>
                        </td>
                        <td className="py-4 pl-3 text-right">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={
                              addingId === listing.id ||
                              listing.stockQty === 0 ||
                              (useCase && availCases === 0)
                            }
                            onClick={() => handleAdd(listing)}
                            className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg transition-colors whitespace-nowrap"
                          >
                            {addingId === listing.id
                              ? 'Adding...'
                              : listing.stockQty === 0
                              ? 'Out of Stock'
                              : useCase
                              ? `Add ${effectiveQty} Case(s)`
                              : `Add ${effectiveQty}`}
                          </motion.button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <p className="mt-4 text-xs text-neutral-500">
                Transparent pricing: Landed Total includes distributor wholesale unit price × quantity,
                applicable GST, and distributor-declared delivery charges. Quantity promotions are
                applied automatically in your supplier cart.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
