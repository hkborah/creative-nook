import { logger } from '../lib/logger';
import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useCallback, useEffect, useState } from 'react';
import { X, Star, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatPaise } from '../../shared/pricing';
import SellerInventory from './SellerInventory';
import type { Artwork, Order, Payout, Review, SellerProfile } from '../lib/types';

interface MyStudioProps {
  getToken: () => Promise<string | null>;
  sellerProfile: SellerProfile | null;
  onClose: () => void;
  onOpenProfile: () => void;
}

type Tab = 'dashboard' | 'inventory' | 'reviews' | 'finance';

/** Seller studio modal: inventory, sales, payouts and reviews. */
export default function MyStudio({
  getToken,
  sellerProfile,
  onClose,
  onOpenProfile,
}: MyStudioProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [reviews, setReviews] = useState<(Review & { artworkTitle?: string })[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      const [arts, ords, pays, revs] = await Promise.all([
        api.get<{ artworks: Artwork[] }>('/api/seller/artworks', token),
        api.get<{ orders: Order[] }>('/api/orders', token),
        api.get<{ payouts: Payout[] }>('/api/seller/payouts', token),
        api.get<{ reviews: (Review & { artworkTitle?: string })[] }>('/api/seller/reviews', token),
      ]);
      setArtworks(arts.artworks);
      setOrders(ords.orders.filter((o) => o.sellerId !== o.buyerId));
      setPayouts(pays.payouts);
      setReviews(revs.reviews);
    } catch (err) {
      logger.error('Studio data load failed', err);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const moderateReview = async (id: number, status: 'approved' | 'rejected') => {
    try {
      const token = await getToken();
      await api.post(`/api/reviews/${id}/moderate`, { status }, token);
      void loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not moderate review.');
    }
  };

  const soldOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const pendingReviews = reviews.filter((r) => r.status === 'pending');
  const totalEarnings = payouts.reduce((s, p) => s + (p.status !== 'failed' ? p.netPayout : 0), 0);
  const totalSales = soldOrders.reduce((s, o) => s + o.customerTotal, 0);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'inventory', label: 'Inventory' },
    {
      id: 'reviews',
      label: `Ratings & Reviews${pendingReviews.length ? ` (${pendingReviews.length})` : ''}`,
    },
    { id: 'finance', label: 'Financials & SOA' },
  ];

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[180] bg-theme-bg overflow-y-auto animate-fade-in"
    >
      <div className="sticky top-0 z-10 bg-theme-bg/90 backdrop-blur-md border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="font-display text-3xl">My Studio</h1>
            <p className="text-xs opacity-70">
              Welcome back, {sellerProfile?.storeName ?? 'Artist'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenProfile}
              className="border border-theme-border px-4 py-2 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
            >
              Store Profile, GST & Dispatch
            </button>
            <button
              onClick={onClose}
              className="flex items-center gap-2 bg-theme-text text-theme-bg px-4 py-2 text-xs uppercase tracking-widest hover:opacity-80 transition-opacity"
            >
              <X size={14} /> Back to Gallery
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 flex gap-8 overflow-x-auto hide-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`pb-3 text-xs uppercase tracking-widest font-semibold whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-theme-accent text-theme-text'
                  : 'border-transparent text-theme-text/50 hover:text-theme-text'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-10">
        {loading ? (
          <div className="text-center py-24 opacity-60 text-sm uppercase tracking-widest animate-pulse">
            Loading your studio…
          </div>
        ) : (
          <>
            {tab === 'dashboard' && (
              <div className="space-y-10">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">Total Sales</p>
                    <p className="font-display text-3xl">{formatPaise(totalSales)}</p>
                  </div>
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">
                      Net Earnings (after TDS)
                    </p>
                    <p className="font-display text-3xl">{formatPaise(totalEarnings)}</p>
                  </div>
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">
                      Live Artworks
                    </p>
                    <p className="font-display text-3xl">
                      {artworks.filter((a) => a.status === 'live').length}
                    </p>
                  </div>
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">
                      Pending Reviews
                    </p>
                    <p className="font-display text-3xl">{pendingReviews.length}</p>
                  </div>
                </div>

                <div>
                  <h3 className="font-sans font-semibold text-sm uppercase tracking-widest mb-4 border-b border-theme-border pb-2">
                    Recent Orders
                  </h3>
                  {soldOrders.length === 0 ? (
                    <p className="text-sm opacity-60">No orders yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {soldOrders.slice(0, 5).map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center gap-4 border border-theme-border bg-theme-card p-4"
                        >
                          <img
                            loading="lazy"
                            decoding="async"
                            src={o.artworkImage ?? '/creativenooklogo.svg'}
                            alt={o.artworkTitle ?? ''}
                            className="w-14 h-14 object-cover border border-theme-border"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-display truncate">{o.artworkTitle}</p>
                            <p className="text-xs opacity-70">
                              {o.orderNo} · {o.createdAt?.slice(0, 10)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium">{formatPaise(o.customerTotal)}</p>
                            <p className="text-[11px] uppercase tracking-wider opacity-60">
                              {o.status}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'inventory' && (
              <SellerInventory getToken={getToken} artworks={artworks} onChanged={loadAll} />
            )}

            {tab === 'reviews' && (
              <div className="space-y-6">
                <h3 className="font-sans font-semibold text-sm uppercase tracking-widest mb-4 border-b border-theme-border pb-2">
                  Artwork Reviews
                </h3>
                {reviews.length === 0 && <p className="text-sm opacity-60">No reviews yet.</p>}
                {reviews.map((r) => (
                  <div key={r.id} className="border border-theme-border bg-theme-card p-5">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">{r.reviewerName}</span>
                        <span className="flex text-yellow-500">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              size={12}
                              fill={s <= r.stars ? 'currentColor' : 'none'}
                              className={s > r.stars ? 'text-theme-border' : ''}
                            />
                          ))}
                        </span>
                      </div>
                      <span className="text-[11px] uppercase tracking-widest opacity-60">
                        {r.status}
                      </span>
                    </div>
                    <p className="text-xs opacity-70 mb-3">{r.artworkTitle ?? ''}</p>
                    <p className="text-sm opacity-90 mb-4">{r.comment}</p>
                    {r.status === 'pending' && (
                      <div className="flex gap-3">
                        <button
                          onClick={() => moderateReview(r.id, 'approved')}
                          className="flex items-center gap-1.5 bg-theme-text text-theme-bg px-4 py-2 text-xs uppercase tracking-widest hover:opacity-80 transition-opacity"
                        >
                          <CheckCircle2 size={14} /> Approve & Publish
                        </button>
                        <button
                          onClick={() => moderateReview(r.id, 'rejected')}
                          className="flex items-center gap-1.5 border border-theme-border px-4 py-2 text-xs uppercase tracking-widest text-red-500 hover:border-red-500 transition-colors"
                        >
                          <XCircle size={14} /> Reject & Purge
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {tab === 'finance' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">
                      Gross Sales (ex-GST)
                    </p>
                    <p className="font-display text-3xl">
                      {formatPaise(payouts.reduce((s, p) => s + p.grossSale, 0))}
                    </p>
                  </div>
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">
                      TDS Withheld (194O)
                    </p>
                    <p className="font-display text-3xl">
                      {formatPaise(payouts.reduce((s, p) => s + p.tdsAmount, 0))}
                    </p>
                  </div>
                  <div className="bg-theme-card border border-theme-border p-6 shadow-sm">
                    <p className="text-xs uppercase tracking-widest opacity-60 mb-2">Net Payout</p>
                    <p className="font-display text-3xl">{formatPaise(totalEarnings)}</p>
                  </div>
                </div>

                <div>
                  <h3 className="font-sans font-semibold text-sm uppercase tracking-widest mb-4 border-b border-theme-border pb-2">
                    Payout Ledger
                  </h3>
                  {payouts.length === 0 ? (
                    <p className="text-sm opacity-60">
                      No payouts yet. Payouts are released after delivery confirmation.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase tracking-widest opacity-60 border-b border-theme-border">
                            <th className="py-2 pr-4">Order</th>
                            <th className="py-2 pr-4">Gross</th>
                            <th className="py-2 pr-4">CN Commission</th>
                            <th className="py-2 pr-4">TDS</th>
                            <th className="py-2 pr-4">TCS (recorded)</th>
                            <th className="py-2 pr-4">Net</th>
                            <th className="py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {payouts.map((p) => (
                            <tr key={p.id} className="border-b border-theme-border/50">
                              <td className="py-3 pr-4 font-mono text-xs">#{p.orderId}</td>
                              <td className="py-3 pr-4">{formatPaise(p.grossSale)}</td>
                              <td className="py-3 pr-4">− {formatPaise(p.cnCommission)}</td>
                              <td className="py-3 pr-4">− {formatPaise(p.tdsAmount)}</td>
                              <td className="py-3 pr-4">{formatPaise(p.tcsAmount)}</td>
                              <td className="py-3 pr-4 font-medium">{formatPaise(p.netPayout)}</td>
                              <td className="py-3">
                                <span
                                  className={`text-[11px] uppercase tracking-widest px-2 py-1 rounded-full ${
                                    p.status === 'paid'
                                      ? 'bg-green-500/10 text-green-500'
                                      : p.status === 'released'
                                        ? 'bg-theme-accent/10 text-theme-accent'
                                        : p.status === 'failed'
                                          ? 'bg-red-500/10 text-red-500'
                                          : 'bg-theme-border text-theme-text/70'
                                  }`}
                                >
                                  {p.status === 'released' ? 'Released (post-delivery)' : p.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="text-[11px] opacity-50 mt-4">
                    * Payouts are held until delivery is confirmed, then settled via Razorpay Route.
                    TDS (u/s 194O) is withheld from the gross sale and credited against your PAN.
                    TCS (u/s 206C(1H)) is recorded on buyer receipts as a platform ledger entry.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
