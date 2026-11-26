import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Layers, Search, Store } from 'lucide-react';
import { CatalogProduct, DistributorListing } from '../types';
import { availabilityLabel, formatInr } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { ProductImage } from './ProductImage';

interface CompareDirectoryViewProps {
  products: CatalogProduct[];
  onAddedToCart: () => void;
}

export const CompareDirectoryView: React.FC<CompareDirectoryViewProps> = ({
  products,
  onAddedToCart,
}) => {
  const { dbUser, signInWithGoogle, updateCartItem } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(
    products[0]?.id ?? null
  );
  const [buyMode, setBuyMode] = useState<'unit' | 'case'>('unit');
  const [qty, setQty] = useState<number>(20);
  const [sortBy, setSortBy] = useState<'landed' | 'price' | 'moq' | 'stock' | 'delivery'>('landed');
  const [addingId, setAddingId] = useState<number | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }, [products, query]);

  const activeProduct = useMemo(() => {
    return (
      products.find((p) => p.id === selectedProductId) ||
      filteredList[0] ||
      products[0] ||
      null
    );
  }, [products, filteredList, selectedProductId]);

  const anyCaseEnabled = Boolean(activeProduct?.listings.some((l) => l.caseEnabled && l.unitsPerCase >= 2));

  const getEffectiveCasePrice = (l: DistributorListing) =>
    l.casePricePaise > 0 ? l.casePricePaise : l.wholesalePricePaise * Math.max(1, l.unitsPerCase);

  const sortedListings = useMemo(() => {
    if (!activeProduct) return [];
    const list = [...activeProduct.listings];
    const calcLanded = (l: DistributorListing) => {
      const useCase = buyMode === 'case' && l.caseEnabled && l.unitsPerCase >= 2;
      const q = Math.max(qty, useCase ? l.caseMoq : l.moq);
      const price = useCase ? getEffectiveCasePrice(l) : l.wholesalePricePaise;
      const sub = price * q;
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
      if (sortBy === 'stock') return b.stockQty - a.stockQty;
      if (sortBy === 'delivery') return a.deliveryEstimateDays - b.deliveryEstimateDays;
      return calcLanded(a) - calcLanded(b);
    });
    return list;
  }, [activeProduct, qty, sortBy, buyMode]);

  const handleAdd = async (listing: DistributorListing) => {
    setErrMsg(null);
    if (!dbUser) {
      await signInWithGoogle();
      return;
    }
    const useCase = buyMode === 'case' && listing.caseEnabled && listing.unitsPerCase >= 2;
    const orderQty = Math.max(qty, useCase ? listing.caseMoq : listing.moq);
    const physicalUnits = useCase ? orderQty * listing.unitsPerCase : orderQty;
    if (physicalUnits > listing.stockQty) {
      setErrMsg(`Requested ${physicalUnits} units exceeds available stock (${listing.stockQty}).`);
      return;
    }
    setAddingId(listing.id);
    try {
      await updateCartItem(listing.id, orderQty, useCase ? 'case' : 'unit');
      onAddedToCart();
    } catch (err: any) {
      setErrMsg(err.message || 'Could not add to cart.');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-24 lg:pb-12">
      <div>
        <h1 className="text-2xl font-bold text-[#18181B]">Smart Wholesale Price Comparison</h1>
        <p className="text-sm text-neutral-600">
          Compare transparent unit and case prices, minimum order quantities, delivery charges, and
          GST across distributors for identical central SKUs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left SKU Selector */}
        <div className="lg:col-span-4 bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-neutral-200">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter SKUs by name or brand..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-neutral-300 rounded-lg bg-[#F8F9FA]"
              />
            </div>
          </div>
          <div className="max-h-[540px] overflow-y-auto divide-y divide-neutral-100">
            {filteredList.map((p) => {
              const selected = activeProduct?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProductId(p.id)}
                  className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    selected ? 'bg-red-50/70' : 'hover:bg-neutral-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        selected ? 'text-[#DC2626]' : 'text-[#18181B]'
                      }`}
                    >
                      {p.name}
                    </p>
                    <p className="text-xs text-neutral-500 truncate">
                      {p.brandName} · {p.packagingSize} · {p.supplierCount} supplier(s)
                    </p>
                  </div>
                  <span className="font-mono-nums text-xs font-bold text-[#18181B] shrink-0">
                    {formatInr(p.bestPricePaise)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Comparison Matrix */}
        <div className="lg:col-span-8 bg-white border border-neutral-200 rounded-xl overflow-hidden">
          {!activeProduct ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              Select a product to compare distributor listings.
            </div>
          ) : (
            <>
              <div className="p-6 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-4 bg-[#F8F9FA]">
                <div className="flex items-center gap-4">
                  <ProductImage
                    src={activeProduct.imageUrl}
                    alt={activeProduct.name}
                    className="w-20 h-16 object-cover rounded-lg border border-neutral-200 shrink-0"
                  />
                  <div>
                    <p className="text-xs text-neutral-500">
                      {activeProduct.brandName} · {activeProduct.categoryName} · SKU{' '}
                      {activeProduct.sku}
                    </p>
                    <h2 className="text-lg font-bold text-[#18181B]">{activeProduct.name}</h2>
                    <p className="text-xs text-neutral-600 font-mono-nums">
                      Packaging: {activeProduct.packagingSize} · MRP{' '}
                      {formatInr(activeProduct.mrpPaise)}/{activeProduct.unit}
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
                          setQty(20);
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
                          setQty(2);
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
                    <span>{buyMode === 'case' ? 'Target Cases:' : 'Target Qty:'}</span>
                    <input
                      type="number"
                      min={1}
                      value={qty}
                      onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-20 px-2.5 py-1.5 border border-neutral-300 rounded-lg bg-white font-mono-nums text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-neutral-700 flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="px-3 py-1.5 border border-neutral-300 rounded-lg bg-white text-sm"
                    >
                      <option value="landed">Sort: Landed Total</option>
                      <option value="price">Sort: Price</option>
                      <option value="moq">Sort: Lowest MOQ</option>
                      <option value="stock">Sort: Availability</option>
                      <option value="delivery">Sort: Fastest Delivery</option>
                    </select>
                  </label>
                </div>
              </div>

              {errMsg && (
                <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                  {errMsg}
                </div>
              )}

              <div className="overflow-x-auto p-6">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                      <th className="pb-3 pr-4">Distributor</th>
                      <th className="pb-3 px-3 text-right">Price</th>
                      <th className="pb-3 px-3 text-right">Min Qty</th>
                      <th className="pb-3 px-3">Availability</th>
                      <th className="pb-3 px-3">Delivery</th>
                      <th className="pb-3 px-3 text-right">Landed Total</th>
                      <th className="pb-3 pl-3 text-right">Order</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm">
                    {sortedListings.map((l) => {
                      const useCase = buyMode === 'case' && l.caseEnabled && l.unitsPerCase >= 2;
                      const effQty = Math.max(qty, useCase ? l.caseMoq : l.moq);
                      const price = useCase ? getEffectiveCasePrice(l) : l.wholesalePricePaise;
                      const sub = price * effQty;
                      const gst = Math.round((sub * l.gstPercent) / 100);
                      const landed = sub + gst + l.deliveryChargePaise;
                      const availCases = Math.floor(l.stockQty / Math.max(1, l.unitsPerCase));

                      return (
                        <tr key={l.id} className="hover:bg-neutral-50">
                          <td className="py-4 pr-4">
                            <div className="flex items-center gap-1.5 font-semibold text-[#18181B]">
                              <Store className="w-4 h-4 text-neutral-500 shrink-0" />
                              <span>{l.distributorName}</span>
                            </div>
                            <p className="text-xs text-neutral-500 mt-0.5">{l.deliveryZones}</p>
                          </td>
                          <td className="py-4 px-3 text-right font-mono-nums">
                            <div className="font-bold text-[#18181B]">{formatInr(price)}</div>
                            <div className="text-[11px] text-neutral-500">
                              {useCase ? `per case (${l.unitsPerCase})` : `per ${activeProduct.unit}`}
                            </div>
                          </td>
                          <td className="py-4 px-3 text-right font-mono-nums text-[#18181B]">
                            {useCase ? `${l.caseMoq} case(s)` : l.moq}
                          </td>
                          <td className="py-4 px-3">
                            <span
                              className={`text-xs font-semibold ${
                                l.availabilityStatus === 'available'
                                  ? 'text-[#16A34A]'
                                  : l.availabilityStatus === 'low_stock'
                                  ? 'text-[#D97706]'
                                  : 'text-[#DC2626]'
                              }`}
                            >
                              {availabilityLabel(l.availabilityStatus)}
                            </span>
                            <div className="text-xs text-neutral-500 font-mono-nums">
                              {useCase ? `${availCases} cases` : `${l.stockQty} units`}
                            </div>
                          </td>
                          <td className="py-4 px-3 text-xs text-neutral-700">
                            <div>Est. {l.deliveryEstimateDays}d</div>
                            <div className="text-neutral-500 font-mono-nums">
                              {l.deliveryChargePaise === 0
                                ? 'Free delivery'
                                : `+${formatInr(l.deliveryChargePaise)}`}
                            </div>
                          </td>
                          <td className="py-4 px-3 text-right font-mono-nums">
                            <div className="font-bold text-[#18181B]">{formatInr(landed)}</div>
                            <div className="text-[11px] text-neutral-500">
                              for {effQty} {useCase ? 'case(s)' : 'qty'} incl. {l.gstPercent}% GST
                            </div>
                          </td>
                          <td className="py-4 pl-3 text-right">
                            <button
                              type="button"
                              disabled={
                                addingId === l.id ||
                                l.stockQty === 0 ||
                                (useCase && availCases === 0)
                              }
                              onClick={() => handleAdd(l)}
                              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg whitespace-nowrap"
                            >
                              {addingId === l.id
                                ? 'Adding...'
                                : useCase
                                ? `Add ${effQty} Case(s)`
                                : `Add ${effQty}`}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
