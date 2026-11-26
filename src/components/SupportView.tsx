import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Headphones,
  Mail,
  MessageSquarePlus,
  Phone,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SupplierOrder, SupportTicketRecord } from '../types';
import { formatShortDate, getStatusColorClass } from '../lib/format';

const SUPPORT_FAQS = [
  {
    q: 'How does Case Buying work on ALL MART?',
    a: 'Distributors can enable full master-carton / case buying alongside loose unit orders. Toggle between Unit and Case directly on any product card or inside the price comparison table to view per-case pricing, units per case, and bulk savings.',
  },
  {
    q: 'Why is my checkout split into multiple supplier orders?',
    a: 'ALL MART is an asset-light wholesale marketplace connecting you directly with distributors. If your cart contains items from 2 or more distributors, each supplier receives their own dedicated order with independent fulfilment and delivery tracking.',
  },
  {
    q: 'How do quantity offers and GST invoices work?',
    a: 'Supplier quantity discounts automatically apply inside your cart once your combined physical unit count meets the offer minimum. Applicable GST rates and delivery charges are shown transparently before you submit.',
  },
  {
    q: 'How do I report damaged, short-shipped, or delayed stock?',
    a: 'Submit a support ticket below and optionally link your supplier order number, or click "Support / Return" on any order inside the Orders tab for priority distributor and operations escalation.',
  },
];

export const SupportView: React.FC = () => {
  const { dbUser, retailer, apiFetch, signInWithGoogle } = useAuth();
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [orders, setOrders] = useState<SupplierOrder[]>([]);
  const [loading, setLoading] = useState(false);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [supplierOrderId, setSupplierOrderId] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    if (retailer?.phone && !contactPhone) {
      setContactPhone(retailer.phone);
    }
  }, [retailer, contactPhone]);

  const loadSupportData = useCallback(async () => {
    if (!dbUser) return;
    setLoading(true);
    try {
      const [ticketsRes, ordersRes] = await Promise.all([
        apiFetch<{ tickets: SupportTicketRecord[] }>('/api/support/tickets'),
        apiFetch<{ orders: SupplierOrder[] }>('/api/orders').catch(() => ({ orders: [] })),
      ]);
      setTickets(ticketsRes.tickets || []);
      setOrders(ordersRes.orders || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not load support history.');
    } finally {
      setLoading(false);
    }
  }, [dbUser, apiFetch]);

  useEffect(() => {
    loadSupportData();
  }, [loadSupportData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!dbUser) {
      await signInWithGoogle();
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          category,
          supplierOrderId: supplierOrderId || null,
          contactPhone,
          message,
        }),
      });
      setSubject('');
      setMessage('');
      setSupplierOrderId('');
      setSuccessMsg('Support request submitted. Our B2B marketplace team has logged your ticket.');
      await loadSupportData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not submit support request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-24 lg:pb-12">
      {/* Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#DC2626]">
            <Headphones className="w-4 h-4" />
            <span>ALL MART Retailer & Distributor Help Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#18181B]">
            Marketplace Support Center
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Get quick help with wholesale orders, case buying quotes, GST invoicing, company
            catalog listings, or delivery escalations.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#18181B]">
              <Phone className="w-3.5 h-3.5 text-[#DC2626]" />
              <span>B2B Desk</span>
            </div>
            <p className="font-mono-nums text-neutral-600">+91 80 4120 8900</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#18181B]">
              <Mail className="w-3.5 h-3.5 text-[#DC2626]" />
              <span>Email Support</span>
            </div>
            <p className="text-neutral-600">support@allmart.trade</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-neutral-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#18181B]">
              <Clock className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Response SLA</span>
            </div>
            <p className="text-neutral-600">Mon–Sat · Under 2 hrs</p>
          </div>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Raise Support Ticket Form */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.05 }}
          className="lg:col-span-6 bg-white border border-neutral-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <MessageSquarePlus className="w-4 h-4 text-[#DC2626]" />
            <h2 className="text-lg font-bold text-[#18181B]">Submit a Support Request</h2>
          </div>

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-[#16A34A] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          {!dbUser ? (
            <div className="py-8 text-center border border-dashed border-neutral-300 rounded-xl p-6 space-y-3">
              <p className="text-sm font-semibold text-[#18181B]">
                Sign in to create and track support tickets
              </p>
              <p className="text-xs text-neutral-500">
                Your tickets stay linked to your store profile and wholesale order numbers.
              </p>
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg"
              >
                Sign In with Google
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-medium text-neutral-700">
                  Topic Category
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  >
                    <option value="general">General Marketplace Help</option>
                    <option value="order_issue">Order Delivery / Missing Stock</option>
                    <option value="bulk_quote">Bulk / Case Buying Quote</option>
                    <option value="payment_gst">Payment & GST Invoice</option>
                    <option value="account_onboarding">Distributor / Store Onboarding</option>
                    <option value="product_request">New Company / Product Request</option>
                  </select>
                </label>

                <label className="text-xs font-medium text-neutral-700">
                  Callback Phone
                  <input
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg font-mono-nums"
                  />
                </label>
              </div>

              {orders.length > 0 && (
                <label className="block text-xs font-medium text-neutral-700">
                  Related Order (Optional)
                  <select
                    value={supplierOrderId}
                    onChange={(e) => setSupplierOrderId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  >
                    <option value="">Not linked to a specific order</option>
                    {orders.map((o) => (
                      <option key={o.id} value={String(o.id)}>
                        {o.orderNumber} — {o.distributorName} ({o.status})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block text-xs font-medium text-neutral-700">
                Subject *
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question or issue"
                  className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                />
              </label>

              <label className="block text-xs font-medium text-neutral-700">
                Details *
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share SKU names, case quantities, or delivery details so our team can assist quickly..."
                  className="mt-1 w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg"
                />
              </label>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-neutral-300 rounded-lg flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting Ticket...' : 'Submit Support Request'}</span>
              </motion.button>
            </form>
          )}
        </motion.div>

        {/* Right Column: Ticket History & FAQ Accordion */}
        <div className="lg:col-span-6 space-y-6">
          {dbUser && (
            <div className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h2 className="text-base font-bold text-[#18181B]">
                  My Support Tickets ({tickets.length})
                </h2>
                <button
                  type="button"
                  onClick={loadSupportData}
                  className="text-xs font-semibold text-[#DC2626] hover:underline"
                >
                  Refresh
                </button>
              </div>
              {loading ? (
                <div className="h-24 bg-neutral-100 rounded-xl animate-pulse" />
              ) : tickets.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  You have no support tickets yet. Use the form on the left to reach us anytime.
                </p>
              ) : (
                <div className="divide-y divide-neutral-100 max-h-80 overflow-y-auto">
                  {tickets.map((t) => (
                    <div key={t.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#18181B]">
                          #{t.id} · {t.subject}
                        </p>
                        <span
                          className={`text-xs font-semibold capitalize shrink-0 ${getStatusColorClass(
                            t.status
                          )}`}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600">{t.message}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
                        <span className="capitalize">{t.category.replace('_', ' ')}</span>
                        {t.orderNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-nums text-neutral-600">
                              Order {t.orderNumber}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(t.createdAt)}</span>
                      </div>
                      {t.adminReply && (
                        <div className="mt-1.5 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#16A34A]">
                          Support reply: {t.adminReply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Frequently Asked Questions */}
          <div className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#18181B]">Frequently Asked Questions</h2>
            <div className="divide-y divide-neutral-100">
              {SUPPORT_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-3 text-left text-sm font-semibold text-[#18181B]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <p className="pt-2 text-xs text-neutral-600 leading-relaxed">{item.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
