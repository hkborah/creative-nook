import { logger } from '../lib/logger';
import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useCallback, useEffect, useState } from 'react';
import { X, LogOut, User, Star, Truck, FileText, Award } from 'lucide-react';
import { api } from '../lib/api';
import { formatPaise } from '../../shared/pricing';
import type { Order } from '../lib/types';

interface BuyerDashboardProps {
  getToken: () => Promise<string | null>;
  onClose: () => void;
  onLogout: () => void;
  onViewCertificate: (order: Order) => void;
  onViewInvoice: (order: Order) => void;
  onOpenProfile: () => void;
}

const STEPS = [
  { id: 'ordered', label: 'Order Placed', note: 'Payment authorized & verified via Razorpay' },
  {
    id: 'processing',
    label: 'Studio Processing',
    note: 'Artist packaging artwork & preparing Certificate of Authenticity',
  },
  {
    id: 'shipped',
    label: 'Dispatched & In Transit',
    note: 'Handed over to white-glove art logistics courier',
  },
  { id: 'delivered', label: 'Safely Delivered', note: 'Delivered to buyer destination and signed' },
];

const STATUS_ORDER = ['ordered', 'processing', 'shipped', 'delivered'];

/** Buyer dashboard modal: orders, invoices, certificates and profile shortcut. */
export default function BuyerDashboard({
  getToken,
  onClose,
  onLogout,
  onViewCertificate,
  onViewInvoice,
  onOpenProfile,
}: BuyerDashboardProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'progress' | 'delivered'>('all');
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      const data = await api.get<{ orders: Order[] }>('/api/orders', token);
      setOrders(data.orders);
    } catch (err) {
      logger.error('Failed to load buyer dashboard', err);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  // Refresh periodically while open (statuses advance via webhooks).
  useEffect(() => {
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [load]);

  const filtered = orders.filter((o) => {
    if (filter === 'all') return true;
    if (filter === 'delivered') return o.status === 'delivered';
    return o.status !== 'delivered';
  });

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[170] bg-theme-bg overflow-y-auto animate-fade-in"
    >
      <div className="sticky top-0 z-10 bg-theme-bg/90 backdrop-blur-md border-b border-theme-border">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="font-display text-3xl">My Collection & Orders</h1>
            <span className="bg-theme-accent/10 text-theme-accent px-3 py-1 rounded-full text-xs font-mono">
              {orders.length} Acquisitions
            </span>
            <span className="hidden sm:flex items-center gap-1.5 text-xs text-green-500">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span> Live
              Sync Active
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenProfile}
              className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider hover:border-theme-accent hover:text-theme-accent transition-colors"
            >
              <User size={14} /> Profile & Shipping Pin
            </button>
            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-red-500 hover:text-red-400 transition-colors"
            >
              <LogOut size={14} /> Logout
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-theme-border rounded-full transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="max-w-5xl mx-auto px-6 flex gap-8 overflow-x-auto hide-scrollbar">
          {(
            [
              ['all', `All Orders (${orders.length})`],
              [
                'progress',
                `In Progress (${orders.filter((o) => o.status !== 'delivered').length})`,
              ],
              ['delivered', `Delivered (${orders.filter((o) => o.status === 'delivered').length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`pb-3 text-xs uppercase tracking-widest font-semibold whitespace-nowrap border-b-2 transition-colors ${
                filter === id
                  ? 'border-theme-accent text-theme-text'
                  : 'border-transparent text-theme-text/50 hover:text-theme-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-6">
        {loading ? (
          <div className="text-center py-24 opacity-60 text-sm uppercase tracking-widest animate-pulse">
            Loading your collection…
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24">
            <p className="font-display text-2xl mb-2">Your collection is empty</p>
            <p className="text-sm opacity-70">Explore Drop 01 to acquire your first original.</p>
          </div>
        ) : (
          filtered.map((o) => {
            const stepIndex = STATUS_ORDER.indexOf(o.status);
            return (
              <div key={o.id} className="border border-theme-border bg-theme-card shadow-sm">
                <div className="flex items-center gap-4 p-5">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={o.artworkImage ?? '/creativenooklogo.svg'}
                    alt={o.artworkTitle ?? ''}
                    className="w-16 h-16 object-cover border border-theme-border"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-xl truncate">{o.artworkTitle}</p>
                    <p className="text-xs opacity-70 truncate">
                      Tx: {o.razorpayPaymentId ?? o.orderNo} · {o.createdAt?.slice(0, 10)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-theme-accent">{formatPaise(o.customerTotal)}</p>
                    <span className="text-[11px] uppercase tracking-widest opacity-60">
                      {o.status}
                    </span>
                  </div>
                </div>

                {/* Progress stepper */}
                <div className="px-5 pb-5">
                  <div className="flex items-center">
                    {STEPS.map((s, i) => (
                      <React.Fragment key={s.id}>
                        <div className="flex flex-col items-center flex-1">
                          <div
                            className={`w-3 h-3 rounded-full ${i <= stepIndex ? 'bg-theme-accent' : 'bg-theme-border'}`}
                          ></div>
                          <p
                            className={`text-[10px] uppercase tracking-widest mt-2 text-center ${i <= stepIndex ? 'text-theme-text' : 'opacity-40'}`}
                          >
                            {s.label}
                          </p>
                        </div>
                        {i < STEPS.length - 1 && (
                          <div
                            className={`h-px flex-1 mb-4 ${i < stepIndex ? 'bg-theme-accent' : 'bg-theme-border'}`}
                          ></div>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                <div className="border-t border-theme-border px-5 py-3 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => onViewCertificate(o)}
                    className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
                  >
                    <Award size={14} /> COA
                  </button>
                  <button
                    onClick={() => onViewInvoice(o)}
                    className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
                  >
                    <FileText size={14} /> Invoice
                  </button>
                  <button
                    onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                    className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
                  >
                    <Truck size={14} /> Tracking
                  </button>
                  <span className="ml-auto flex items-center gap-1 text-xs opacity-60">
                    <Star size={12} className="text-yellow-500" /> Review after delivery
                  </span>
                </div>

                {expanded === o.id && (
                  <div className="border-t border-theme-border p-5 bg-theme-bg/40 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                      <div>
                        <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                          Courier Partner
                        </p>
                        <p className="text-sm font-medium">{o.courier ?? 'Shiprocket partner'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                          Tracking Reference
                        </p>
                        <p className="text-sm font-mono">{o.trackingNumber ?? o.awb ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                          Destination
                        </p>
                        <p className="text-sm">
                          {o.shippingAddress
                            ? `${o.shippingCity}, ${o.shippingState} ${o.shippingPincode}`
                            : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="border border-theme-border bg-theme-card p-4 mb-4">
                      <p className="text-xs font-semibold uppercase tracking-widest mb-2">
                        Provenance & Trust
                      </p>
                      <p className="text-xs opacity-70 leading-relaxed">
                        Certificate of Authenticity registered · tamper-evident holographic serial
                        seal · white-glove art logistics.
                      </p>
                    </div>
                    <div className="space-y-3">
                      {STEPS.slice(0, stepIndex + 1).map((s) => (
                        <div key={s.id} className="flex items-start gap-3 text-sm">
                          <div className="w-2 h-2 rounded-full bg-theme-accent mt-1.5 shrink-0"></div>
                          <div>
                            <p className="font-medium text-xs uppercase tracking-widest">
                              {s.label}
                            </p>
                            <p className="text-xs opacity-60">{s.note}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
