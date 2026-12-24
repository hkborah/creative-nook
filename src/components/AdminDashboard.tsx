import { logger } from '../lib/logger';
import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useCallback, useEffect, useState } from 'react';
import { X, Crown } from 'lucide-react';
import { api } from '../lib/api';
import { MEDIUM_TIERS, VALUATION_BANDS } from '../../shared/taxonomy';
import { formatPaise } from '../../shared/pricing';
import type { Artwork, Order, Payout, Review, SellerProfile } from '../lib/types';

interface AdminDashboardProps {
  getToken: () => Promise<string | null>;
  onClose: () => void;
}

type Tab =
  | 'overview'
  | 'orders'
  | 'sellers'
  | 'inventory'
  | 'payouts'
  | 'invoices'
  | 'reviews'
  | 'requests'
  | 'settings';

interface AdminSeller extends SellerProfile {
  email: string;
  name: string;
}

interface AdminInvoice {
  id: number;
  invoiceNo: string;
  orderId: number;
  sellerId: string;
  sellerOfRecord: string;
  sellerGstin: string | null;
  buyerName: string | null;
  taxableValue: number;
  gstAmount: number;
  total: number;
  createdAt: string | null;
}

interface CustomRequest {
  id: number;
  requestId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  budget: string;
  description: string;
  submittedAt: string | null;
}

/** Admin modal: stats, orders, sellers/KYC audit, payouts, invoices, reviews and settings. */
export default function AdminDashboard({ getToken, onClose }: AdminDashboardProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellers, setSellers] = useState<AdminSeller[]>([]);
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [invoices, setInvoices] = useState<AdminInvoice[]>([]);
  const [reviews, setReviews] = useState<(Review & { artworkTitle?: string })[]>([]);
  const [requests, setRequests] = useState<CustomRequest[]>([]);
  const [settings, setSettings] = useState({
    commissionBps: 4000,
    gstRateBps: 1200,
    tdsRateBps: 100,
    tcsRateBps: 10,
    roundTo100Enabled: true,
  });
  const [settingsSaved, setSettingsSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const token = await getToken();
      const [st, ords, sels, arts, pays, invs, revs, reqs, setts] = await Promise.all([
        api.get<Record<string, number>>('/api/admin/stats', token),
        api.get<{ orders: Order[] }>('/api/admin/orders', token),
        api.get<{ sellers: AdminSeller[] }>('/api/admin/sellers', token),
        api.get<{ artworks: Artwork[] }>('/api/admin/artworks', token),
        api.get<{ payouts: Payout[] }>('/api/admin/payouts', token),
        api.get<{ invoices: AdminInvoice[] }>('/api/admin/invoices', token),
        api.get<{ reviews: (Review & { artworkTitle?: string })[] }>('/api/admin/reviews', token),
        api.get<{ requests: CustomRequest[] }>('/api/admin/custom-requests', token),
        api.get<{ settings: typeof settings }>('/api/admin/settings', token),
      ]);
      setStats(st);
      setOrders(ords.orders);
      setSellers(sels.sellers);
      setArtworks(arts.artworks);
      setPayouts(pays.payouts);
      setInvoices(invs.invoices);
      setReviews(revs.reviews);
      setRequests(reqs.requests);
      setSettings(setts.settings);
    } catch (err) {
      logger.error('Admin data load failed', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const token = async () => (await getToken()) ?? '';

  const setKyc = async (userId: string, kycStatus: 'approved' | 'rejected') => {
    await api.patch(`/api/admin/sellers/${userId}/kyc`, { kycStatus }, await token());
    void load();
  };

  const markPaid = async (id: number) => {
    await api.patch(`/api/admin/payouts/${id}/paid`, {}, await token());
    void load();
  };

  const setArtwork = async (id: number, patch: { status?: string; availability?: string }) => {
    await api.patch(`/api/admin/artworks/${id}`, patch, await token());
    void load();
  };

  const moderate = async (id: number, status: 'approved' | 'rejected') => {
    await api.post(`/api/reviews/${id}/moderate`, { status }, await token());
    void load();
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put('/api/admin/settings', settings, await token());
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 3000);
    void load();
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'orders', label: `Orders (${orders.length})` },
    { id: 'sellers', label: `Sellers & KYC (${sellers.length})` },
    { id: 'inventory', label: `Inventory & SKUs (${artworks.length})` },
    { id: 'payouts', label: `Payouts (${payouts.length})` },
    { id: 'invoices', label: `Invoices (${invoices.length})` },
    {
      id: 'reviews',
      label: `Moderation (${reviews.filter((r) => r.status === 'pending').length})`,
    },
    { id: 'requests', label: `Custom Requests (${requests.length})` },
    { id: 'settings', label: 'Settings' },
  ];

  const th = 'py-2 pr-4 text-left text-[10px] uppercase tracking-widest opacity-60';
  const td = 'py-3 pr-4 text-sm';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[190] bg-theme-bg overflow-y-auto animate-fade-in"
    >
      <div className="sticky top-0 z-10 bg-theme-bg/90 backdrop-blur-md border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl">Admin Command</h1>
            <span className="bg-red-500/10 text-red-500 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest flex items-center gap-1">
              <Crown size={12} /> Admin
            </span>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-2 bg-theme-text text-theme-bg px-4 py-2 text-xs uppercase tracking-widest hover:opacity-80 transition-opacity"
          >
            <X size={14} /> Close
          </button>
        </div>
        <div className="max-w-7xl mx-auto px-6 flex gap-6 overflow-x-auto hide-scrollbar">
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
        {tab === 'overview' && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[
              ['Live Artworks', stats.liveArtworks ?? 0],
              ['Sold Artworks', stats.soldArtworks ?? 0],
              ['Paid Orders', stats.paidOrders ?? 0],
              ['Sellers', stats.sellers ?? 0],
              ['Pending KYC', stats.sellersPendingKyc ?? 0],
              ['Payouts Held', stats.payoutsHeld ?? 0],
              ['Payouts Released', stats.payoutsReleased ?? 0],
              ['Pending Reviews', stats.reviewsPending ?? 0],
            ].map(([label, value]) => (
              <div key={label} className="bg-theme-card border border-theme-border p-6 shadow-sm">
                <p className="text-xs uppercase tracking-widest opacity-60 mb-2">{label}</p>
                <p className="font-display text-3xl">{value}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'orders' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-theme-border">
                  <th className={th}>Order</th>
                  <th className={th}>Artwork</th>
                  <th className={th}>Buyer/Seller</th>
                  <th className={th}>Total</th>
                  <th className={th}>Payment</th>
                  <th className={th}>Status</th>
                  <th className={th}>Created</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-theme-border/50">
                    <td className={`${td} font-mono text-xs`}>{o.orderNo}</td>
                    <td className={td}>{o.artworkTitle}</td>
                    <td className={td}>
                      {o.buyerId.slice(0, 8)} → {o.sellerId.slice(0, 8)}
                    </td>
                    <td className={td}>{formatPaise(o.customerTotal)}</td>
                    <td className={`${td} uppercase text-xs`}>{o.paymentStatus}</td>
                    <td className={`${td} uppercase text-xs`}>{o.status}</td>
                    <td className={`${td} text-xs`}>{o.createdAt?.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'sellers' && (
          <div className="space-y-4">
            {sellers.map((s) => (
              <div key={s.userId} className="border border-theme-border bg-theme-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-xl">{s.storeName}</p>
                    <p className="text-xs opacity-70">
                      {s.name} · {s.email}
                    </p>
                    <p className="text-xs opacity-70 mt-1">
                      GST: {s.hasGst ? (s.gstNumber ?? '-') : 'Exempt'} · PAN: {s.panNumber ?? '-'}{' '}
                      · IFSC: {s.ifsc ?? '-'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-[11px] uppercase tracking-widest px-2 py-1 rounded-full ${s.kycStatus === 'approved' ? 'bg-green-500/10 text-green-500' : s.kycStatus === 'rejected' ? 'bg-red-500/10 text-red-500' : 'bg-theme-border text-theme-text/70'}`}
                    >
                      KYC {s.kycStatus}
                    </span>
                    <button
                      onClick={() => setKyc(s.userId, 'approved')}
                      className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-green-500 hover:text-green-500 transition-colors"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => setKyc(s.userId, 'rejected')}
                      className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-red-500 hover:text-red-500 transition-colors"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'inventory' && (
          <div className="space-y-4">
            {artworks.map((a) => (
              <div
                key={a.id}
                className="border border-theme-border bg-theme-card p-5 flex items-center gap-4"
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={a.imageUrl ?? '/creativenooklogo.svg'}
                  alt={a.title}
                  className="w-14 h-14 object-cover border border-theme-border"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-display truncate">{a.title}</p>
                  <p className="text-xs opacity-70 truncate">
                    {a.sku} · {a.mediumTier} · {formatPaise(a.preGstPrice)} + GST
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={a.availability}
                    onChange={(e) => setArtwork(a.id, { availability: e.target.value })}
                    className="bg-transparent border border-theme-border p-2 text-xs"
                  >
                    <option value="drop_01">Live in Explore Artwork</option>
                    <option value="collector_resale">Collector Resale</option>
                    <option value="b2b_staged">B2B Staged</option>
                  </select>
                  <select
                    value={a.status}
                    onChange={(e) => setArtwork(a.id, { status: e.target.value })}
                    className="bg-transparent border border-theme-border p-2 text-xs"
                  >
                    <option value="draft">Draft</option>
                    <option value="live">Live</option>
                    <option value="sold">Sold</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'payouts' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-theme-border">
                  <th className={th}>Order</th>
                  <th className={th}>Seller</th>
                  <th className={th}>Gross</th>
                  <th className={th}>Commission</th>
                  <th className={th}>Gateway</th>
                  <th className={th}>Shipping</th>
                  <th className={th}>TDS</th>
                  <th className={th}>TCS</th>
                  <th className={th}>Net</th>
                  <th className={th}>Status</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={p.id} className="border-b border-theme-border/50">
                    <td className={`${td} font-mono text-xs`}>#{p.orderId}</td>
                    <td className={`${td} font-mono text-xs`}>{p.sellerId.slice(0, 8)}</td>
                    <td className={td}>{formatPaise(p.grossSale)}</td>
                    <td className={td}>− {formatPaise(p.cnCommission)}</td>
                    <td className={td}>{formatPaise(p.gatewayFee)}</td>
                    <td className={td}>{formatPaise(p.shippingCost)}</td>
                    <td className={td}>− {formatPaise(p.tdsAmount)}</td>
                    <td className={td}>{formatPaise(p.tcsAmount)}</td>
                    <td className={`${td} font-medium`}>{formatPaise(p.netPayout)}</td>
                    <td className={`${td} uppercase text-xs`}>{p.status}</td>
                    <td className={td}>
                      {p.status === 'released' && (
                        <button
                          onClick={() => markPaid(p.id)}
                          className="border border-theme-border px-3 py-1 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
                        >
                          Mark Paid
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'invoices' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-theme-border">
                  <th className={th}>Invoice No</th>
                  <th className={th}>Order</th>
                  <th className={th}>Seller of Record</th>
                  <th className={th}>GSTIN</th>
                  <th className={th}>Taxable</th>
                  <th className={th}>GST</th>
                  <th className={th}>Total</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-theme-border/50">
                    <td className={`${td} font-mono text-xs`}>{inv.invoiceNo}</td>
                    <td className={`${td} font-mono text-xs`}>#{inv.orderId}</td>
                    <td className={`${td} uppercase text-xs`}>{inv.sellerOfRecord}</td>
                    <td className={`${td} font-mono text-xs`}>{inv.sellerGstin ?? '-'}</td>
                    <td className={td}>{formatPaise(inv.taxableValue)}</td>
                    <td className={td}>{formatPaise(inv.gstAmount)}</td>
                    <td className={`${td} font-medium`}>{formatPaise(inv.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="space-y-4">
            {reviews.map((r) => (
              <div key={r.id} className="border border-theme-border bg-theme-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-medium text-sm">
                    {r.reviewerName} · {r.stars}★ · {r.artworkTitle ?? ''}
                  </p>
                  <span className="text-[11px] uppercase tracking-widest opacity-60">
                    {r.status}
                  </span>
                </div>
                <p className="text-sm opacity-90 mb-4">{r.comment}</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => moderate(r.id, 'approved')}
                    className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-green-500 hover:text-green-500 transition-colors"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => moderate(r.id, 'rejected')}
                    className="border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-red-500 hover:text-red-500 transition-colors"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'requests' && (
          <div className="space-y-4">
            {requests.length === 0 && (
              <p className="text-sm opacity-60">No custom art requests yet.</p>
            )}
            {requests.map((r) => (
              <div key={r.id} className="border border-theme-border bg-theme-card p-5">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-mono text-xs text-theme-accent">{r.requestId}</p>
                  <p className="text-xs opacity-60">{r.submittedAt?.slice(0, 10)}</p>
                </div>
                <p className="font-medium text-sm">
                  {r.name} · {r.email} · {r.phone}
                </p>
                <p className="text-xs opacity-70 mb-2">
                  {MEDIUM_TIERS.find((t) => t.id === r.category)?.label ?? r.category} · Budget:{' '}
                  {VALUATION_BANDS.find((b) => b.id === r.budget)?.label ??
                    (r.budget === 'flexible' ? 'Flexible' : r.budget)}
                </p>
                <p className="text-sm opacity-90">{r.description}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={saveSettings}
            className="max-w-lg space-y-6 bg-theme-card border border-theme-border p-8"
          >
            <h3 className="font-display text-2xl mb-4">Platform Settings</h3>
            {(
              [
                ['commissionBps', 'Commission rate (bps - 4000 = 40%)'],
                ['gstRateBps', 'GST rate (bps - 1200 = 12%, GoI norm HSN 9701)'],
                ['tdsRateBps', 'TDS u/s 194O (bps - 100 = 1%)'],
                ['tcsRateBps', 'TCS u/s 206C(1H) (bps - 10 = 0.1%)'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                  {label}
                </label>
                <input
                  type="number"
                  value={settings[key]}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                  }
                  className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent"
                />
              </div>
            ))}
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={settings.roundTo100Enabled}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, roundTo100Enabled: e.target.checked }))
                }
                className="accent-theme-accent"
              />
              Enable ₹100 round-up on prices
            </label>
            <button
              type="submit"
              className="w-full bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity"
            >
              Save Settings
            </button>
            {settingsSaved && <p className="text-center text-xs text-green-500">Settings saved</p>}
          </form>
        )}
      </div>
    </div>
  );
}
