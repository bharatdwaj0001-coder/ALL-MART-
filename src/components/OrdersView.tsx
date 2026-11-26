import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  IndianRupee,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  Truck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { SupplierOrder } from '../types';
import {
  formatInr,
  formatShortDate,
  getStatusColorClass,
  ORDER_TIMELINE_STEPS,
} from '../lib/format';

interface OrdersViewProps {
  onOpenCart: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({ onOpenCart }) => {
  const { dbUser, apiFetch, signInWithGoogle, refreshMe } = useAuth();
  const [orders, setOrders] = useState<SupplierOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [complaintOrder, setComplaintOrder] = useState<SupplierOrder | null>(null);
  const [issueType, setIssueType] = useState('delivery_delay');
  const [issueDescription, setIssueDescription] = useState('');
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [analyticsGranularity, setAnalyticsGranularity] = useState<'day' | 'month'>('day');

  const analytics = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
    const deliveredOrders = orders.filter((o) => o.status === 'Delivered');
    const totalSpendPaise = activeOrders.reduce((sum, o) => sum + o.totalPaise, 0);
    const totalSavingsPaise = activeOrders.reduce((sum, o) => sum + (o.discountPaise || 0), 0);
    const avgOrderValuePaise = activeOrders.length
      ? Math.round(totalSpendPaise / activeOrders.length)
      : 0;

    let totalUnits = 0;
    const bucketMap = new Map<
      string,
      {
        sortKey: number;
        label: string;
        spendPaise: number;
        spendInr: number;
        ordersCount: number;
        unitsCount: number;
      }
    >();

    for (const order of orders) {
      const dt = new Date(order.createdAt);
      const validTime = Number.isNaN(dt.getTime()) ? Date.now() : dt.getTime();
      const d = new Date(validTime);

      const key =
        analyticsGranularity === 'month'
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
          : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
              d.getDate()
            ).padStart(2, '0')}`;

      const label =
        analyticsGranularity === 'month'
          ? d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
          : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

      const orderUnits = order.items.reduce((acc, item) => {
        const mult =
          item.buyModeSnapshot === 'case' ? Math.max(1, item.unitsPerCaseSnapshot) : 1;
        return acc + item.quantity * mult;
      }, 0);

      const isActive = order.status !== 'Cancelled';
      if (isActive) {
        totalUnits += orderUnits;
      }

      const existing = bucketMap.get(key) || {
        sortKey:
          analyticsGranularity === 'month'
            ? new Date(d.getFullYear(), d.getMonth(), 1).getTime()
            : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(),
        label,
        spendPaise: 0,
        spendInr: 0,
        ordersCount: 0,
        unitsCount: 0,
      };

      existing.ordersCount += 1;
      if (isActive) {
        existing.spendPaise += order.totalPaise;
        existing.spendInr = Number((existing.spendPaise / 100).toFixed(2));
        existing.unitsCount += orderUnits;
      }

      bucketMap.set(key, existing);
    }

    const series = Array.from(bucketMap.values()).sort((a, b) => a.sortKey - b.sortKey);

    return {
      totalOrders: orders.length,
      activeOrdersCount: activeOrders.length,
      deliveredCount: deliveredOrders.length,
      totalSpendPaise,
      avgOrderValuePaise,
      totalSavingsPaise,
      totalUnits,
      series,
    };
  }, [orders, analyticsGranularity]);

  const fetchOrders = useCallback(async () => {
    if (!dbUser) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ orders: SupplierOrder[] }>('/api/orders');
      setOrders(data.orders || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, [dbUser, apiFetch]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleRepeatOrder = async (orderId: number) => {
    try {
      await apiFetch(`/api/orders/${orderId}/repeat`, { method: 'POST' });
      await refreshMe();
      onOpenCart();
    } catch (err: any) {
      setError(err.message || 'Could not repeat order.');
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Cancelled',
          note: 'Cancelled by retailer prior to distributor confirmation.',
        }),
      });
      await fetchOrders();
    } catch (err: any) {
      setError(err.message || 'Unable to cancel order.');
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintOrder) return;
    setSubmittingIssue(true);
    try {
      await apiFetch('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          supplierOrderId: complaintOrder.id,
          issueType,
          description: issueDescription,
        }),
      });
      if (issueType === 'return_request') {
        await apiFetch(`/api/orders/${complaintOrder.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'Return Requested',
            note: issueDescription,
          }),
        });
      }
      setComplaintOrder(null);
      setIssueDescription('');
      setFeedbackMsg('Support ticket submitted and routed to distributor & admin team.');
      await fetchOrders();
    } catch (err: any) {
      setError(err.message || 'Failed to submit support ticket.');
    } finally {
      setSubmittingIssue(false);
    }
  };

  if (!dbUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-neutral-200 rounded-xl p-8 space-y-3">
          <h1 className="text-2xl font-bold text-[#18181B]">Retailer Orders & Tracking</h1>
          <p className="text-sm text-neutral-600">
            Sign in with your Google account to view supplier-separated orders, track deliveries,
            and repeat past purchases.
          </p>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="mt-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
          >
            Sign In to View Orders
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-24 lg:pb-12">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#18181B]">Purchase History & Order Tracking</h1>
          <p className="text-sm text-neutral-600">
            Each supplier fulfils and delivers their order independently.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchOrders}
          className="px-3.5 py-2 text-xs font-semibold text-[#18181B] bg-white border border-neutral-200 hover:bg-neutral-100 rounded-lg flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-[#16A34A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="bg-white border border-neutral-200 rounded-xl h-48 animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-[#18181B]">No wholesale orders placed yet</p>
          <p className="text-sm text-neutral-500 mt-1">
            Add products from distributors to your cart to submit your first order.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Recharts Order Analytics Section */}
          <section
            aria-label="Order Analytics"
            className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#DC2626]" />
                  <h2 className="text-base font-bold text-[#18181B]">Order Analytics</h2>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Wholesale procurement volume and spending trends across all orders
                </p>
              </div>
              <div className="inline-flex p-0.5 bg-[#F4F5F7] border border-neutral-200 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAnalyticsGranularity('day')}
                  className={`px-3 py-1.5 rounded-md transition-colors ${
                    analyticsGranularity === 'day'
                      ? 'bg-white text-[#18181B] shadow-2xs'
                      : 'text-neutral-500 hover:text-[#18181B]'
                  }`}
                >
                  Daily Trend
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsGranularity('month')}
                  className={`px-3 py-1.5 rounded-md transition-colors ${
                    analyticsGranularity === 'month'
                      ? 'bg-white text-[#18181B] shadow-2xs'
                      : 'text-neutral-500 hover:text-[#18181B]'
                  }`}
                >
                  Monthly Trend
                </button>
              </div>
            </div>

            {/* KPI Summary Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-[#F8F9FA] border border-neutral-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Total Wholesale Spend</span>
                  <IndianRupee className="w-3.5 h-3.5 text-[#DC2626]" />
                </div>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {formatInr(analytics.totalSpendPaise)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5 font-mono-nums">
                  {analytics.activeOrdersCount} active order(s)
                </p>
              </div>

              <div className="bg-[#F8F9FA] border border-neutral-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Order Volume</span>
                  <Truck className="w-3.5 h-3.5 text-[#18181B]" />
                </div>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {analytics.totalOrders}
                </p>
                <p className="text-[11px] text-[#16A34A] font-medium mt-0.5 font-mono-nums">
                  {analytics.deliveredCount} delivered
                </p>
              </div>

              <div className="bg-[#F8F9FA] border border-neutral-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Average Order Value</span>
                  <TrendingUp className="w-3.5 h-3.5 text-[#16A34A]" />
                </div>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {formatInr(analytics.avgOrderValuePaise)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5 font-mono-nums">
                  Per non-cancelled order
                </p>
              </div>

              <div className="bg-[#F8F9FA] border border-neutral-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Units Procured</span>
                  <Package className="w-3.5 h-3.5 text-[#18181B]" />
                </div>
                <p className="text-xl font-extrabold font-mono-nums text-[#18181B] mt-1">
                  {analytics.totalUnits.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-[#16A34A] font-medium mt-0.5 font-mono-nums">
                  {analytics.totalSavingsPaise > 0
                    ? `${formatInr(analytics.totalSavingsPaise)} deal savings`
                    : 'Across all companies'}
                </p>
              </div>
            </div>

            {/* Dual Recharts Visualizations */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Spending Trend AreaChart */}
              <div className="lg:col-span-7 border border-neutral-200 rounded-xl p-4 bg-white">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#18181B]">Spending Trend (₹)</h3>
                    <p className="text-[11px] text-neutral-500">
                      Net wholesale procurement spend over time
                    </p>
                  </div>
                </div>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={analytics.series}
                      margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="allMartSpendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#DC2626" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#DC2626" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#71717A' }}
                        axisLine={{ stroke: '#E5E7EB' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#71717A' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val: number) =>
                          val >= 1000 ? `₹${(val / 1000).toFixed(1)}k` : `₹${val}`
                        }
                        width={56}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload;
                          return (
                            <div className="bg-[#18181B] text-white px-3 py-2 rounded-lg text-xs shadow-lg space-y-0.5">
                              <p className="font-semibold text-neutral-300">{row.label}</p>
                              <p className="font-mono-nums font-bold text-white">
                                Spend: {formatInr(row.spendPaise)}
                              </p>
                              <p className="font-mono-nums text-neutral-300">
                                {row.ordersCount} order(s) · {row.unitsCount} unit(s)
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="spendInr"
                        name="Spend (₹)"
                        stroke="#DC2626"
                        strokeWidth={2.25}
                        fill="url(#allMartSpendGrad)"
                        activeDot={{ r: 5, fill: '#DC2626', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Order Volume & Units BarChart */}
              <div className="lg:col-span-5 border border-neutral-200 rounded-xl p-4 bg-white">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#18181B]">Order Volume</h3>
                    <p className="text-[11px] text-neutral-500">
                      Orders placed and physical units per period
                    </p>
                  </div>
                </div>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.series}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#71717A' }}
                        axisLine={{ stroke: '#E5E7EB' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#71717A' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload;
                          return (
                            <div className="bg-[#18181B] text-white px-3 py-2 rounded-lg text-xs shadow-lg space-y-0.5">
                              <p className="font-semibold text-neutral-300">{row.label}</p>
                              <p className="font-mono-nums font-bold text-white">
                                {row.ordersCount} order(s)
                              </p>
                              <p className="font-mono-nums text-emerald-400">
                                {row.unitsCount} physical unit(s)
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="ordersCount"
                        name="Orders"
                        fill="#18181B"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={40}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

          {orders.map((order, idx) => {
            const currentStepIdx = ORDER_TIMELINE_STEPS.indexOf(
              order.status as (typeof ORDER_TIMELINE_STEPS)[number]
            );
            const canCancel = [
              'Order Request Submitted',
              'Pending Distributor Confirmation',
            ].includes(order.status);

            return (
              <motion.article
                key={order.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.24) }}
                className="bg-white border border-neutral-200 rounded-xl overflow-hidden"
              >
                {/* Order Header */}
                <div className="px-6 py-4 bg-[#F8F9FA] border-b border-neutral-200 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      <span className="font-mono-nums font-bold text-[#18181B]">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Placed {formatShortDate(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Seller: {order.distributorName}</span>
                    </div>
                    <p className={`text-sm font-bold mt-1 ${getStatusColorClass(order.status)}`}>
                      Status: {order.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRepeatOrder(order.id)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Repeat Order</span>
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-[#DC2626] bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setComplaintOrder(order)}
                      className="px-3.5 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-lg flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Support / Return</span>
                    </button>
                  </div>
                </div>

                {/* Progress Timeline */}
                {currentStepIdx >= 0 && (
                  <div className="px-6 py-4 border-b border-neutral-100 overflow-x-auto">
                    <div className="flex items-center justify-between min-w-[640px] gap-2">
                      {ORDER_TIMELINE_STEPS.map((step, stepIdx) => {
                        const reached = stepIdx <= currentStepIdx;
                        return (
                          <div key={step} className="flex-1 flex flex-col items-start gap-1.5">
                            <div
                              className={`h-1.5 w-full rounded-full ${
                                reached ? 'bg-[#16A34A]' : 'bg-neutral-200'
                              }`}
                            />
                            <span
                              className={`text-[11px] leading-tight ${
                                reached ? 'font-semibold text-[#18181B]' : 'text-neutral-400'
                              }`}
                            >
                              {step}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {order.rejectionReason && (
                  <div className="px-6 py-3 bg-red-50 border-b border-red-100 text-xs text-[#DC2626]">
                    Distributor note: {order.rejectionReason}
                  </div>
                )}

                {/* Items & Financials */}
                <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-2.5">
                    <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                      Order Items
                    </p>
                    <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-lg">
                      {order.items.map((item) => {
                        const isCase = item.buyModeSnapshot === 'case';
                        const totalUnits = isCase
                          ? item.quantity * Math.max(1, item.unitsPerCaseSnapshot)
                          : item.quantity;
                        return (
                          <div
                            key={item.id}
                            className="px-4 py-3 flex items-center justify-between gap-4 text-sm"
                          >
                            <div>
                              <p className="font-semibold text-[#18181B]">
                                {item.productNameSnapshot}
                              </p>
                              <p className="text-xs text-neutral-500 font-mono-nums">
                                {item.skuSnapshot} · {item.packagingSnapshot} ·{' '}
                                {isCase
                                  ? `${formatInr(item.unitPricePaiseSnapshot)}/case × ${item.quantity} case(s) (${totalUnits} units)`
                                  : `${formatInr(item.unitPricePaiseSnapshot)} × ${item.quantity}`}
                              </p>
                            </div>
                            <span className="font-bold font-mono-nums text-[#18181B]">
                              {formatInr(item.lineTotalPaise)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3 text-xs border border-neutral-200 rounded-lg p-4 bg-[#F8F9FA]">
                    <p className="font-semibold text-neutral-500 uppercase tracking-wider">
                      Fulfilment & Payment
                    </p>
                    <div className="space-y-1.5 text-neutral-700">
                      <div className="flex items-start gap-2">
                        <Truck className="w-3.5 h-3.5 text-neutral-500 mt-0.5 shrink-0" />
                        <span>{order.deliveryEstimate || 'Schedule pending'}</span>
                      </div>
                      {order.deliveryContact && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          <span className="font-mono-nums">{order.deliveryContact}</span>
                        </div>
                      )}
                      {order.deliveryNotes && (
                        <p className="text-neutral-600">Notes: {order.deliveryNotes}</p>
                      )}
                      <p className="pt-1">
                        Payment:{' '}
                        <span className="font-semibold uppercase">{order.paymentMethod}</span> ·{' '}
                        <span className={getStatusColorClass(order.paymentStatus)}>
                          {order.paymentStatus === 'verified' ? 'Payment Verified' : 'Payment Pending'}
                        </span>
                      </p>
                      {order.paymentMethod === 'upi' && order.distributorUpi && (
                        <p className="font-mono-nums text-neutral-600">
                          Distributor UPI: {order.distributorUpi}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-neutral-200 space-y-1 font-mono-nums">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{formatInr(order.subtotalPaise)}</span>
                      </div>
                      {order.discountPaise > 0 && (
                        <div className="flex justify-between text-[#16A34A]">
                          <span>Offer Discount</span>
                          <span>-{formatInr(order.discountPaise)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Delivery</span>
                        <span>{formatInr(order.deliveryChargePaise)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>GST</span>
                        <span>{formatInr(order.taxPaise)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-bold text-[#18181B] pt-1 border-t border-neutral-200">
                        <span>Order Total</span>
                        <span>{formatInr(order.totalPaise)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Support / Return Complaint Modal */}
      {complaintOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitComplaint}
            className="bg-white rounded-xl border border-neutral-200 max-w-md w-full p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#18181B]">
              Order Grievance & Return — {complaintOrder.orderNumber}
            </h2>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Issue Type</label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
              >
                <option value="missing_product">Missing Product</option>
                <option value="damaged_product">Damaged Product</option>
                <option value="delivery_delay">Delivery Delay</option>
                <option value="wrong_product">Wrong Product Delivered</option>
                <option value="return_request">Return Request</option>
                <option value="other">Other Support Request</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Details for Distributor & Admin Review
              </label>
              <textarea
                required
                rows={4}
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                placeholder="Describe affected SKUs, quantities, or delivery concerns..."
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComplaintOrder(null)}
                className="px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingIssue}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
              >
                {submittingIssue ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
