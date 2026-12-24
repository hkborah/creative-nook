import { useEffect, useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { logger } from '../../lib/logger';
import { formatPaise } from '../../../shared/pricing';
import { secondaryApi } from '../../lib/secondary';
import { focusRing, formatEventDate } from './utils';
import type { SecondaryMyBid, SecondaryOrderRow, SecondarySubmission } from './types';

interface SecondaryMyActivityProps {
  isLoggedIn: boolean;
  getToken: () => Promise<string | null>;
  refreshKey: number;
  onOpenLot: (lotId: number) => void;
  onSendIn: () => void;
  onCheckoutLot: (lotId: number) => void;
}

const bidStatusLabel: Record<string, string> = {
  active: 'Standing',
  outbid: 'Outbid',
  winning: 'Winning',
  withdrawn: 'Withdrawn',
};

const submissionStatusLabel: Record<string, string> = {
  submitted: 'With the Panel',
  under_review: 'Under review',
  converted: 'Now a lot',
  rejected: 'Not accepted',
};

const escrowLabel: Record<string, string> = {
  awaiting_funds: 'Awaiting funds',
  funded: 'In escrow',
  released: 'Settled',
};

/** The signed-in user's bids, submissions and escrow orders on the Secondary Exchange. */
export default function SecondaryMyActivity({
  isLoggedIn,
  getToken,
  refreshKey,
  onOpenLot,
  onSendIn,
  onCheckoutLot,
}: SecondaryMyActivityProps) {
  const [bids, setBids] = useState<SecondaryMyBid[]>([]);
  const [submissions, setSubmissions] = useState<SecondarySubmission[]>([]);
  const [orders, setOrders] = useState<SecondaryOrderRow[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);

  const retryActivity = () => {
    setState('loading');
    setReload((k) => k + 1);
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const [bidsData, submissionsData, ordersData] = await Promise.all([
          secondaryApi.myBids(token),
          secondaryApi.mySubmissions(token),
          secondaryApi.myOrders(token),
        ]);
        if (cancelled) return;
        setBids(bidsData.bids ?? []);
        setSubmissions(submissionsData.submissions ?? []);
        setOrders(ordersData.orders ?? []);
        setState('ready');
      } catch (err) {
        logger.error('Failed to load secondary activity', err);
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, refreshKey, reload]);

  if (!isLoggedIn) return null;

  const empty = bids.length === 0 && submissions.length === 0 && orders.length === 0;

  return (
    <section id="your-activity" className="scroll-mt-20 border-b border-theme-border">
      <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
        <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-4">
          Your activity
        </p>
        <h2 className="font-display text-3xl sm:text-4xl md:text-5xl leading-tight mb-10">
          Bids, consignments <i className="italic text-theme-accent">and escrow.</i>
        </h2>

        {state === 'loading' ? (
          <div className="flex items-center gap-2 text-sm opacity-70 py-8" aria-busy="true">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Loading your activity…
          </div>
        ) : state === 'error' ? (
          <div className="border border-theme-border bg-theme-card p-8 text-center">
            <p className="font-display text-xl mb-2">Your activity could not be loaded.</p>
            <button
              type="button"
              onClick={retryActivity}
              className={`border border-theme-text px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:bg-theme-text hover:text-theme-bg transition-colors ${focusRing}`}
            >
              Try again
            </button>
          </div>
        ) : empty ? (
          <div className="border border-theme-border bg-theme-card p-8">
            <p className="font-display text-xl mb-2">Nothing here yet.</p>
            <p className="text-sm opacity-70 mb-5">
              Send in a work for the Panel, or place your first bid on a live lot.
            </p>
            <button
              type="button"
              onClick={onSendIn}
              className={`inline-flex items-center gap-2 bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-85 transition-opacity ${focusRing}`}
            >
              Send in a work
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {orders.length > 0 ? (
              <div>
                <h3 className="text-xs uppercase tracking-[0.2em] opacity-60 mb-4">
                  Checkout &amp; escrow
                </h3>
                <ul className="border border-theme-border divide-y divide-theme-border bg-theme-card">
                  {orders.map((order) => (
                    <li
                      key={order.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0">
                        <p className="font-display text-lg truncate">
                          {order.artworkTitle ?? `Lot order ${order.id}`}
                          {order.artistName ? (
                            <span className="text-sm opacity-60 font-sans">
                              {' '}
                              · {order.artistName}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs opacity-60">
                          {order.lotNo ? `Lot ${order.lotNo}` : `Order ${order.id}`} ·{' '}
                          {formatPaise(order.totalPaise)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-[10px] uppercase tracking-[0.14em] border px-2 py-1 ${
                            order.escrowStatus === 'released'
                              ? 'border-green-600 text-green-600'
                              : 'border-theme-border opacity-70'
                          }`}
                        >
                          {escrowLabel[order.escrowStatus] ?? order.escrowStatus}
                        </span>
                        {order.paymentStatus === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => onCheckoutLot(order.lotId)}
                            className={`inline-flex items-center gap-2 bg-theme-text text-theme-bg px-4 py-2 text-[11px] uppercase tracking-[0.14em] font-semibold hover:opacity-85 transition-opacity ${focusRing}`}
                          >
                            Pay now
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {bids.length > 0 ? (
              <div>
                <h3 className="text-xs uppercase tracking-[0.2em] opacity-60 mb-4">Your bids</h3>
                <ul className="border border-theme-border divide-y divide-theme-border bg-theme-card">
                  {bids.map((bid) => (
                    <li
                      key={bid.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0">
                        <p className="font-display text-lg truncate">
                          {bid.artworkTitle}
                          <span className="text-sm opacity-60 font-sans"> · {bid.artistName}</span>
                        </p>
                        <p className="text-xs opacity-60">
                          Lot {bid.lotNo} · {formatPaise(bid.amountPaise)} ·{' '}
                          {formatEventDate(bid.placedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-[10px] uppercase tracking-[0.14em] border px-2 py-1 ${
                            bid.status === 'winning'
                              ? 'border-green-600 text-green-600'
                              : 'border-theme-border opacity-70'
                          }`}
                        >
                          {bidStatusLabel[bid.status] ?? bid.status}
                        </span>
                        {bid.lotStatus === 'closed' && bid.status === 'winning' ? (
                          <button
                            type="button"
                            onClick={() => onCheckoutLot(bid.lotId)}
                            className={`inline-flex items-center gap-2 bg-theme-text text-theme-bg px-4 py-2 text-[11px] uppercase tracking-[0.14em] font-semibold hover:opacity-85 transition-opacity ${focusRing}`}
                          >
                            Checkout
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenLot(bid.lotId)}
                            className={`border border-theme-border px-4 py-2 text-[11px] uppercase tracking-[0.14em] font-semibold hover:border-theme-text transition-colors ${focusRing}`}
                          >
                            View lot
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {submissions.length > 0 ? (
              <div>
                <h3 className="text-xs uppercase tracking-[0.2em] opacity-60 mb-4">
                  Your consignments
                </h3>
                <ul className="border border-theme-border divide-y divide-theme-border bg-theme-card">
                  {submissions.map((submission) => (
                    <li key={submission.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="font-display text-lg truncate">
                          {submission.title}
                          <span className="text-sm opacity-60 font-sans">
                            {' '}
                            · {submission.artistName}
                          </span>
                        </p>
                        <p className="text-xs opacity-60">
                          Sent {formatEventDate(submission.createdAt)}
                        </p>
                      </div>
                      <span className="text-[10px] uppercase tracking-[0.14em] border border-theme-border px-2 py-1 opacity-70 shrink-0">
                        {submissionStatusLabel[submission.status] ?? submission.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
