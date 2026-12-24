import { useState } from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import { formatPaise } from '../../../shared/pricing';
import { focusRing, formatPct, mediumLine, useCountdown } from './utils';
import SectionHeading from './SectionHeading';
import type { SecondaryLot } from './types';

function LotCard({ lot, onOpen }: { lot: SecondaryLot; onOpen: (lot: SecondaryLot) => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const countdown = useCountdown(lot.closesAt);
  const heroImage = lot.images[0];
  const currentBid = lot.highestBidPaise ?? lot.basePricePaise;
  const isLive = lot.status === 'live';

  return (
    <article className="group flex flex-col border border-theme-border bg-theme-card overflow-hidden transition-shadow duration-300 hover:shadow-xl">
      <div className="relative aspect-[4/3] overflow-hidden bg-theme-border">
        {heroImage && !imageFailed ? (
          <img
            src={heroImage.url}
            alt={heroImage.caption ?? `${lot.artwork.artistName}, ${lot.artwork.title}`}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-theme-bg">
            <span className="font-display text-4xl italic opacity-30">{lot.lotNo}</span>
          </div>
        )}
        <div className="absolute left-4 top-4 flex items-center gap-2">
          <span className="bg-theme-bg/95 text-theme-text border border-theme-border px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] font-semibold">
            Lot {lot.lotNo}
          </span>
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 bg-theme-accent text-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] font-semibold">
              <span
                className="h-1.5 w-1.5 rounded-full bg-white animate-pulse"
                aria-hidden="true"
              />
              Live
            </span>
          ) : (
            <span className="bg-theme-bg/95 text-theme-text border border-theme-border px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] font-semibold">
              {lot.status}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6 sm:p-8">
        <p className="text-[11px] uppercase tracking-[0.2em] text-theme-accent font-semibold mb-2">
          {lot.artwork.artistName}
        </p>
        <h3 className="font-display text-2xl sm:text-3xl leading-snug mb-1">
          {lot.artwork.title}
          {lot.artwork.year ? (
            <span className="opacity-50 font-normal">, {lot.artwork.year}</span>
          ) : null}
        </h3>
        <p className="text-sm opacity-70 mb-4">{mediumLine(lot.artwork)}</p>
        {lot.artwork.description ? (
          <p className="text-sm opacity-70 leading-relaxed mb-6 line-clamp-3">
            {lot.artwork.description}
          </p>
        ) : null}

        <dl className="grid grid-cols-2 gap-px bg-theme-border border border-theme-border mb-4">
          <div className="bg-theme-bg p-4">
            <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">Opening bid</dt>
            <dd className="font-display text-xl sm:text-2xl">{formatPaise(lot.basePricePaise)}</dd>
            <dd className="text-[11px] opacity-60 mt-1">Panel minimum</dd>
          </div>
          <div className="bg-theme-bg p-4">
            <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">Current bid</dt>
            <dd className="font-display text-xl sm:text-2xl leading-tight">
              {formatPaise(currentBid)}
            </dd>
            <dd className="text-[11px] opacity-60 mt-1">
              {lot.bidCount > 0
                ? `${lot.bidCount} ${lot.bidCount === 1 ? 'bid' : 'bids'} recorded`
                : 'No bids yet'}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs opacity-70 mb-2">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} aria-hidden="true" />
            {countdown}
          </span>
          <span>Buyer’s premium {formatPct(lot.buyerPremiumBps)}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] opacity-60 mb-6">
          <span>Bid increment {formatPaise(lot.bidIncrementPaise)}</span>
          {lot.closeMode === 'rolling' && lot.closeAfterDays ? (
            <span>Closes {lot.closeAfterDays} days after the latest bid</span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onOpen(lot)}
          className={`mt-auto inline-flex items-center justify-center gap-2 border border-theme-text px-5 py-3 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:bg-theme-text hover:text-theme-bg ${focusRing}`}
        >
          View lot &amp; bid
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function LotSkeleton() {
  return (
    <div
      className="border border-theme-border bg-theme-card overflow-hidden animate-pulse"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] bg-theme-border/60" />
      <div className="p-8 space-y-4">
        <div className="h-3 w-24 bg-theme-border" />
        <div className="h-7 w-3/4 bg-theme-border" />
        <div className="h-3 w-1/2 bg-theme-border" />
        <div className="h-20 w-full bg-theme-border/60" />
        <div className="h-11 w-full bg-theme-border/70" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface SecondaryLotsProps {
  lots: SecondaryLot[];
  lotsState: 'loading' | 'ready' | 'error';
  contactHref: string;
  onRetry: () => void;
  onOpenLot: (lot: SecondaryLot) => void;
}

/** Live auction lots loaded from the Secondary Exchange API. */
export default function SecondaryLots({
  lots,
  lotsState,
  contactHref,
  onRetry,
  onOpenLot,
}: SecondaryLotsProps) {
  return (
    <>
      {/* Live lots */}
      <section id="live-lots" className="scroll-mt-20 border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
            <SectionHeading
              eyebrow="In the room"
              title={
                <>
                  Live <i className="italic text-theme-accent">lots.</i>
                </>
              }
              copy="Each work here is in the Panel’s custody with its file complete - valuation, condition, provenance and insurance. Sign in to bid; every bid is written to the lot’s ledger."
            />
            <p className="text-xs uppercase tracking-[0.16em] opacity-60 whitespace-nowrap">
              {lotsState === 'ready'
                ? `${lots.length} ${lots.length === 1 ? 'lot' : 'lots'} live`
                : 'Loading lots'}
            </p>
          </div>

          {lotsState === 'loading' ? (
            <div
              className="grid md:grid-cols-2 gap-8"
              aria-busy="true"
              aria-label="Loading live lots"
            >
              <LotSkeleton />
              <LotSkeleton />
            </div>
          ) : lotsState === 'error' ? (
            <div className="border border-theme-border bg-theme-card p-10 text-center">
              <p className="font-display text-2xl mb-2">The lots could not be loaded.</p>
              <p className="text-sm opacity-70 mb-6">
                Check your connection and try again, or write to the Panel and we will send the
                current list.
              </p>
              <button
                type="button"
                onClick={onRetry}
                className={`inline-flex items-center gap-2 bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-85 transition-opacity ${focusRing}`}
              >
                Try again
              </button>
            </div>
          ) : lots.length === 0 ? (
            <div className="border border-theme-border bg-theme-card p-10 text-center">
              <p className="font-display text-2xl mb-2">No lots are live at this moment.</p>
              <p className="text-sm opacity-70 mb-6">
                The room is between auctions. Write to the Panel to be told when the next works go
                live.
              </p>
              <a
                href={contactHref}
                className={`inline-flex items-center gap-2 border border-theme-text px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:bg-theme-text hover:text-theme-bg ${focusRing}`}
              >
                Ask the Panel
                <ArrowRight size={14} aria-hidden="true" />
              </a>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-8">
              {lots.map((lot) => (
                <LotCard key={lot.id} lot={lot} onOpen={onOpenLot} />
              ))}
            </div>
          )}

          {lotsState === 'ready' && lots.length > 0 ? (
            <p className="mt-6 text-xs opacity-60 leading-relaxed">
              Sign in to place a bid. The highest bid when a lot closes wins, and every bid - with
              its amount and time - stays on the lot’s public ledger.
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}
