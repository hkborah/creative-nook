import { useEffect, useState } from 'react';
import { AlertCircle, Check, Clock, Gavel, Loader2, X } from 'lucide-react';
import { useModalA11y } from '../../lib/use-modal-a11y';
import { logger } from '../../lib/logger';
import { formatPaise } from '../../../shared/pricing';
import { secondaryApi } from '../../lib/secondary';
import {
  focusRing,
  formatEventDate,
  formatPct,
  lotTimePassed,
  mediumLine,
  useCountdown,
} from './utils';
import type { SecondaryBidHistoryItem, SecondaryLedgerEvent, SecondaryLot } from './types';

interface SecondaryLotModalProps {
  lot: SecondaryLot | null;
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  getToken: () => Promise<string | null>;
  onRequestLogin?: () => void;
  onBidPlaced: () => void;
  onCheckout: (lot: SecondaryLot) => void;
}

const statusLabel: Record<string, string> = {
  active: 'Standing bid',
  outbid: 'Outbid',
  winning: 'Winning bid',
  withdrawn: 'Withdrawn',
};

/** Lot detail modal with online bidding, public bid history and the ledger timeline. */
export default function SecondaryLotModal({
  lot,
  isOpen,
  onClose,
  isLoggedIn,
  getToken,
  onRequestLogin,
  onBidPlaced,
  onCheckout,
}: SecondaryLotModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  const [detail, setDetail] = useState<SecondaryLot | null>(lot);
  const [bids, setBids] = useState<SecondaryBidHistoryItem[]>([]);
  const [ledger, setLedger] = useState<SecondaryLedgerEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [bidRupees, setBidRupees] = useState('');
  const [placing, setPlacing] = useState(false);
  const [bidError, setBidError] = useState<string | null>(null);
  const [bidSuccess, setBidSuccess] = useState<string | null>(null);

  const countdown = useCountdown(detail?.closesAt ?? null);
  const timePassed = lotTimePassed(detail?.closesAt ?? null);
  const isLive = detail?.status === 'live' && !timePassed;
  const isClosed = detail?.status === 'closed';
  const isSold = detail?.status === 'sold';

  const refresh = async () => {
    if (!lot) return;
    const [detailData, historyData, ledgerData] = await Promise.all([
      secondaryApi.lot(lot.id),
      secondaryApi.bidHistory(lot.id),
      secondaryApi.ledger(lot.id),
    ]);
    setDetail(detailData.lot);
    setBids(historyData.bids ?? []);
    setLedger(ledgerData.events ?? []);
  };

  useEffect(() => {
    if (!isOpen || !lot) return;
    let cancelled = false;
    (async () => {
      try {
        const [detailData, historyData, ledgerData] = await Promise.all([
          secondaryApi.lot(lot.id),
          secondaryApi.bidHistory(lot.id),
          secondaryApi.ledger(lot.id),
        ]);
        if (cancelled) return;
        setDetail(detailData.lot);
        setBids(historyData.bids ?? []);
        setLedger(ledgerData.events ?? []);
      } catch (err) {
        logger.error('Failed to load lot detail', err);
        if (!cancelled)
          setLoadError(err instanceof Error ? err.message : 'Could not load the lot.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, lot?.id]);

  if (!isOpen || !lot) return null;

  const currentBid = detail?.highestBidPaise ?? detail?.basePricePaise ?? 0;
  const minimumPaise = detail
    ? detail.highestBidPaise != null
      ? detail.highestBidPaise + detail.bidIncrementPaise
      : detail.basePricePaise
    : 0;

  const quickBid = (steps: number) => {
    if (!detail) return;
    const paise = minimumPaise + steps * detail.bidIncrementPaise;
    setBidRupees(String(paise / 100));
  };

  const handlePlaceBid = async () => {
    if (!detail) return;
    const rupees = Number(bidRupees.replace(/,/g, '').trim());
    if (!Number.isFinite(rupees) || rupees <= 0) {
      setBidError('Enter a bid amount in rupees.');
      return;
    }
    const amountPaise = Math.round(rupees * 100);
    setPlacing(true);
    setBidError(null);
    setBidSuccess(null);
    try {
      const token = await getToken();
      const result = await secondaryApi.placeBid(detail.id, amountPaise, token);
      setBidRupees('');
      setBidSuccess(
        `Bid placed - you hold the standing bid at ${formatPaise(result.highestBidPaise)}.`,
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              highestBidPaise: result.highestBidPaise,
              bidCount: result.bidCount,
              closesAt: result.closesAt ?? prev.closesAt,
            }
          : prev,
      );
      await refresh();
      onBidPlaced();
    } catch (err) {
      setBidError(err instanceof Error ? err.message : 'Could not place your bid.');
    } finally {
      setPlacing(false);
    }
  };

  const images = detail?.images ?? lot.images;
  const heroImage = images[0];
  const statusPill = isSold
    ? 'Sold'
    : isClosed
      ? 'Closed'
      : detail?.status === 'live' && timePassed
        ? 'Awaiting close'
        : (detail?.status ?? lot.status);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-3xl relative p-6 sm:p-8 shadow-2xl rounded-sm animate-fade-in max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 z-10 text-theme-text/70 hover:text-theme-text bg-theme-card/80 rounded-full p-1"
        >
          <X size={20} />
        </button>

        {loading ? (
          <div className="flex items-center gap-2 text-sm opacity-70 py-16 justify-center">
            <Loader2 size={16} className="animate-spin" /> Loading the lot file…
          </div>
        ) : loadError ? (
          <div className="py-16 text-center">
            <AlertCircle size={22} className="text-theme-accent mx-auto mb-3" aria-hidden="true" />
            <p className="font-display text-xl mb-2">The lot could not be loaded.</p>
            <p className="text-sm opacity-70 mb-5">{loadError}</p>
            <button
              type="button"
              onClick={onClose}
              className={`border border-theme-border px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold ${focusRing}`}
            >
              Close
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] gap-8">
            {/* Left: artwork and its file */}
            <div>
              <div className="flex items-center justify-between gap-3 mb-4 pr-6">
                <p className="text-xs uppercase tracking-[0.18em] text-theme-accent font-semibold">
                  Lot {detail?.lotNo}
                </p>
                <span
                  className={`inline-flex items-center gap-1.5 border border-theme-border px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] font-semibold ${
                    isLive ? 'bg-theme-accent text-white border-transparent' : 'opacity-70'
                  }`}
                >
                  {isLive ? (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-white animate-pulse"
                      aria-hidden="true"
                    />
                  ) : null}
                  {statusPill}
                </span>
              </div>

              {heroImage ? (
                <div className="aspect-[4/3] overflow-hidden bg-theme-border border border-theme-border mb-4">
                  <img
                    src={heroImage.url}
                    alt={
                      heroImage.caption ?? `${detail?.artwork.artistName}, ${detail?.artwork.title}`
                    }
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : null}
              {images.length > 1 ? (
                <div className="flex gap-2 flex-wrap mb-5">
                  {images.map((img, index) => (
                    <img
                      key={`${img.url}-${index}`}
                      src={img.url}
                      alt={img.caption ?? `View ${index + 1}`}
                      className="h-16 w-16 object-cover border border-theme-border"
                    />
                  ))}
                </div>
              ) : null}

              <h2 className="font-display text-2xl sm:text-3xl leading-snug mb-1 pr-8">
                {detail?.artwork.title}
                {detail?.artwork.year ? (
                  <span className="opacity-50 font-normal">, {detail.artwork.year}</span>
                ) : null}
              </h2>
              <p className="text-sm uppercase tracking-[0.14em] text-theme-accent font-semibold mb-1">
                {detail?.artwork.artistName}
              </p>
              <p className="text-sm opacity-70 mb-4">
                {mediumLine(detail?.artwork ?? lot.artwork)}
              </p>
              {detail?.artwork.description ? (
                <p className="text-sm opacity-75 leading-relaxed mb-4">
                  {detail.artwork.description}
                </p>
              ) : null}
              {detail?.artwork.provenanceSummary ? (
                <div className="border border-theme-border bg-theme-bg p-4 mb-5">
                  <p className="text-[10px] uppercase tracking-[0.18em] opacity-60 mb-1">
                    Provenance
                  </p>
                  <p className="text-sm opacity-75 leading-relaxed">
                    {detail.artwork.provenanceSummary}
                  </p>
                </div>
              ) : null}

              {/* Ledger timeline */}
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] opacity-60 mb-3">
                  The ledger
                </p>
                {ledger.length === 0 ? (
                  <p className="text-xs opacity-60">No public entries yet.</p>
                ) : (
                  <ol className="space-y-3">
                    {ledger.map((event) => (
                      <li key={event.id} className="flex gap-3">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 rounded-full bg-theme-accent shrink-0"
                          aria-hidden="true"
                        />
                        <div className="text-xs leading-relaxed">
                          <p className="font-medium">{event.title}</p>
                          {event.description ? (
                            <p className="opacity-60">{event.description}</p>
                          ) : null}
                          <p className="opacity-50 mt-0.5">{formatEventDate(event.eventAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

            {/* Right: bidding panel + history */}
            <div className="border border-theme-border bg-theme-bg p-5 self-start">
              <dl className="grid grid-cols-2 gap-px bg-theme-border border border-theme-border mb-4">
                <div className="bg-theme-card p-3">
                  <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">
                    Opening bid
                  </dt>
                  <dd className="font-display text-xl">
                    {formatPaise(detail?.basePricePaise ?? lot.basePricePaise)}
                  </dd>
                </div>
                <div className="bg-theme-card p-3">
                  <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">
                    Current bid
                  </dt>
                  <dd className="font-display text-xl">{formatPaise(currentBid)}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-70 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} aria-hidden="true" />
                  {countdown}
                </span>
                <span>Premium {formatPct(detail?.buyerPremiumBps ?? 1250)}</span>
              </div>
              {detail?.closeMode === 'rolling' && detail.closeAfterDays ? (
                <p className="text-[11px] opacity-60 mb-4">
                  Rolling close: {detail.closeAfterDays} days from the latest bid
                </p>
              ) : (
                <div className="mb-2" />
              )}

              {isLive ? (
                <div className="mb-4">
                  <p className="text-xs opacity-70 mb-2">
                    Minimum next bid:{' '}
                    <span className="font-semibold">{formatPaise(minimumPaise)}</span> · increment{' '}
                    {formatPaise(detail?.bidIncrementPaise ?? 0)}
                  </p>
                  {isLoggedIn ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handlePlaceBid();
                      }}
                    >
                      <div className="flex gap-2 mb-2">
                        <span className="inline-flex items-center px-3 border border-theme-border bg-theme-card text-sm opacity-70">
                          ₹
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label="Bid amount in rupees"
                          placeholder={`${minimumPaise / 100}`}
                          value={bidRupees}
                          onChange={(e) => setBidRupees(e.target.value)}
                          className="w-full bg-theme-card border border-theme-border px-3 py-2.5 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <button
                          type="button"
                          onClick={() => quickBid(0)}
                          className="border border-theme-border px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] hover:border-theme-text transition-colors"
                        >
                          Minimum
                        </button>
                        <button
                          type="button"
                          onClick={() => quickBid(1)}
                          className="border border-theme-border px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] hover:border-theme-text transition-colors"
                        >
                          +1 increment
                        </button>
                        <button
                          type="button"
                          onClick={() => quickBid(2)}
                          className="border border-theme-border px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] hover:border-theme-text transition-colors"
                        >
                          +2 increments
                        </button>
                      </div>
                      {bidError ? (
                        <p className="flex items-start gap-1.5 text-xs text-red-600 mb-3">
                          <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                          {bidError}
                        </p>
                      ) : null}
                      {bidSuccess ? (
                        <p className="flex items-start gap-1.5 text-xs text-green-600 mb-3">
                          <Check size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                          {bidSuccess}
                        </p>
                      ) : null}
                      <button
                        type="submit"
                        disabled={placing}
                        className={`w-full inline-flex items-center justify-center gap-2 bg-theme-accent text-white px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity ${focusRing}`}
                      >
                        {placing ? (
                          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Gavel size={14} aria-hidden="true" />
                        )}
                        {placing ? 'Placing bid…' : 'Place bid'}
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={onRequestLogin}
                      className={`w-full border border-theme-text px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:bg-theme-text hover:text-theme-bg transition-colors ${focusRing}`}
                    >
                      Login to bid
                    </button>
                  )}
                </div>
              ) : (
                <div className="mb-4">
                  {isClosed && isLoggedIn ? (
                    <>
                      <p className="text-xs opacity-70 mb-3">
                        This lot has closed. If you hold the winning bid, check out to move the
                        funds into escrow.
                      </p>
                      <button
                        type="button"
                        onClick={() => onCheckout(detail ?? lot)}
                        className={`w-full inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-85 transition-opacity ${focusRing}`}
                      >
                        Start checkout
                      </button>
                    </>
                  ) : (
                    <p className="text-xs opacity-70 border border-theme-border bg-theme-card p-3 leading-relaxed">
                      {isSold
                        ? 'This lot has sold. Its ledger below records the sale and settlement.'
                        : 'Bidding has ended for this lot.'}
                    </p>
                  )}
                </div>
              )}

              {/* Bid history */}
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] opacity-60 mb-2">
                  Bid history
                </p>
                {bids.length === 0 ? (
                  <p className="text-xs opacity-60 mb-4">No bids yet - be the first.</p>
                ) : (
                  <ul className="divide-y divide-theme-border border-y border-theme-border mb-2 max-h-56 overflow-y-auto">
                    {bids.map((bid) => (
                      <li key={bid.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{bid.bidder}</p>
                          <p className="text-[11px] opacity-60">{formatEventDate(bid.placedAt)}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-display text-base ${bid.status === 'withdrawn' ? 'line-through opacity-50' : ''}`}
                          >
                            {formatPaise(bid.amountPaise)}
                          </p>
                          <p className="text-[10px] uppercase tracking-[0.12em] opacity-60">
                            {statusLabel[bid.status] ?? bid.status}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
