import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  Clock,
  FileCheck2,
  FileText,
  Gavel,
  History,
  Landmark,
  PackageCheck,
  Scale,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { logger } from '../lib/logger';
import { formatPaise } from '../../shared/pricing';

/* ------------------------------------------------------------------ */
/* API types (public lots)                                             */
/* ------------------------------------------------------------------ */

interface SecondaryLotImage {
  url: string;
  kind: string;
  caption: string | null;
}

interface SecondaryLotArtwork {
  id: number;
  artistName: string;
  title: string;
  year: string | null;
  medium: string;
  heightIn: number | null;
  widthIn: number | null;
  depthIn: number | null;
  dimensionsText: string | null;
  category: string | null;
  editionUniqueness: string | null;
  description: string | null;
  provenanceSummary: string | null;
}

interface SecondaryLot {
  id: number;
  lotNo: string;
  status: string;
  basePricePaise: number;
  estimateLowPaise: number | null;
  estimateHighPaise: number | null;
  bidIncrementPaise: number;
  buyerPremiumBps: number;
  sellerCommissionBps: number;
  opensAt: string | null;
  closesAt: string | null;
  bidCount: number;
  highestBidPaise: number | null;
  artwork: SecondaryLotArtwork;
  images: SecondaryLotImage[];
}

/* ------------------------------------------------------------------ */
/* Static page copy                                                    */
/* ------------------------------------------------------------------ */

const PILLARS = [
  {
    icon: BadgeCheck,
    title: 'Verified',
    copy: 'Authenticity and condition checked by independent specialists before a work is ever listed.',
  },
  {
    icon: FileText,
    title: 'Documented',
    copy: 'Dimensions, medium, provenance, valuation and condition recorded in one panel-approved file.',
  },
  {
    icon: ShieldCheck,
    title: 'Insured',
    copy: 'Works in our custody are covered from collection, through the auction, to the buyer’s door.',
  },
  {
    icon: History,
    title: 'Recorded',
    copy: 'Every step, every bid and every transfer is written to the work’s public ledger.',
  },
];

const STEPS = [
  {
    icon: Send,
    title: 'Send it in',
    copy: 'Tell us about the work — photographs, dimensions, paperwork and what you know of its history. We reply within two working days.',
  },
  {
    icon: Scale,
    title: 'Panel review and valuation',
    copy: 'Our valuers study the work, the artist and recent comparable sales, then set the minimum price the auction will open at.',
  },
  {
    icon: FileCheck2,
    title: 'Condition and provenance',
    copy: 'Conservators examine the work and verify its dimensions. Registrars trace the ownership chain and flag any gaps honestly.',
  },
  {
    icon: PackageCheck,
    title: 'Photography and insurance',
    copy: 'The work is photographed, catalogued and brought under transit and custody insurance for the sale period.',
  },
  {
    icon: Gavel,
    title: 'The auction',
    copy: 'The lot goes live at the Panel’s minimum price. Bidders compete in clear increments — the highest bid when the lot closes wins.',
  },
  {
    icon: Landmark,
    title: 'Settlement and handover',
    copy: 'The buyer pays into escrow. Once cleared, the work travels insured to its new home, the consignor is settled, and the ledger is updated.',
  },
];

const LEDGER_STEPS = [
  {
    when: 'Day 01',
    title: 'Lot received',
    copy: 'Identity and dimensions checked against the submission.',
  },
  {
    when: 'Day 03',
    title: 'Condition report filed',
    copy: 'An independent conservator’s notes are attached to the file.',
  },
  {
    when: 'Day 05',
    title: 'Provenance verified',
    copy: 'Ownership chain checked; any gap is recorded, not smoothed over.',
  },
  {
    when: 'Day 07',
    title: 'Auction opened',
    copy: 'The Panel’s minimum price and estimate range are published.',
  },
  {
    when: 'Live',
    title: 'Every bid written',
    copy: 'Bidder, time and amount stored — not just the winning offer.',
  },
  {
    when: 'Close',
    title: 'Sale recorded',
    copy: 'Winner, buyer’s premium and settlement terms entered in the record.',
  },
  {
    when: 'After',
    title: 'Certificate transferred',
    copy: 'The new owner is added to the work’s continuing history.',
  },
];

const BIDDING_STEPS = [
  {
    n: '01',
    title: 'The Panel sets the minimum',
    copy: 'Valuers fix the price at which bidding opens, alongside an estimate range. It is the floor, not a target.',
  },
  {
    n: '02',
    title: 'The auction opens',
    copy: 'The lot goes live at that minimum price. The opening bid equals the Panel’s minimum.',
  },
  {
    n: '03',
    title: 'Bids rise by fixed increments',
    copy: 'Each new bid must beat the standing bid by at least the lot’s increment, so there are no ambiguous ties.',
  },
  {
    n: '04',
    title: 'Highest bid at close wins',
    copy: 'When the clock runs out, the highest bid wins. Every bid placed — winning or not — stays in the ledger.',
  },
];

const BUYER_POINTS = [
  {
    icon: Scale,
    title: 'A floor, set independently',
    copy: 'The opening bid is the Panel’s minimum price, reached after valuation — not a seller’s guess.',
  },
  {
    icon: FileText,
    title: 'The whole file, before you bid',
    copy: 'Condition report, provenance record and valuation are available for every lot. Gaps are disclosed.',
  },
  {
    icon: History,
    title: 'Every bid on the record',
    copy: 'Bids are stored with bidder, time and amount, so the outcome can be audited after the close.',
  },
  {
    icon: ShieldCheck,
    title: 'Escrow and insured delivery',
    copy: 'Payment is held in escrow until the sale is settled. The work travels insured from our custody to yours.',
  },
];

const DISCLAIMERS = [
  {
    title: 'We don’t promise a rise in value.',
    copy: 'Art is not a financial instrument. Past prices, here or anywhere else, are not a forecast.',
  },
  {
    title: 'We don’t pretend to know what isn’t documented.',
    copy: 'If the provenance has a gap, the file says so. The Panel records what it can establish, not more.',
  },
  {
    title: 'We don’t claim to remain the artist’s estate.',
    copy: 'Attribution, edition and authorship are recorded as the Panel finds them, with the evidence behind each finding.',
  },
  {
    title: 'We don’t promise a sale.',
    copy: 'A lot may be passed in. If your work does not sell, there is no seller’s commission to pay.',
  },
];

const FAQS = [
  {
    q: 'Who can sell on the Secondary Exchange?',
    a: 'Owners of original works with a verifiable history — collectors, families, artists and estates. Send us the details through the Panel and we will tell you honestly whether the work is a good fit for the room.',
  },
  {
    q: 'How is the minimum price decided?',
    a: 'The Panel’s valuers set it. They weigh the artist, period, medium, condition, dimensions, provenance and recent comparable sales. That minimum is the price at which bidding opens, and the estimate range is shown alongside it.',
  },
  {
    q: 'How does bidding work?',
    a: 'Every lot opens at the Panel’s minimum. Each bid must exceed the standing bid by the lot’s increment. When the lot closes, the highest bid wins — and every bid placed is stored in the ledger.',
  },
  {
    q: 'What happens if my work doesn’t sell?',
    a: 'A passed-in lot is returned to you or held for a future auction at your choosing. There is no seller’s commission on an unsold work.',
  },
  {
    q: 'What does the buyer pay?',
    a: 'The winning bid, plus a 12.5% buyer’s premium. Applicable taxes and insured delivery are quoted separately and shown before payment.',
  },
  {
    q: 'How do payment and release work?',
    a: 'The buyer pays into escrow. Once funds clear, the work is released with insurance and tracking, the consignor is settled, and the certificate of authenticity moves to the new owner.',
  },
  {
    q: 'What if a work’s provenance is incomplete?',
    a: 'It can still be offered, with the gap written plainly in the file. The Panel will tell you before listing whether the record is strong enough to proceed.',
  },
];

/* ------------------------------------------------------------------ */
/* Small helpers and shared bits                                       */
/* ------------------------------------------------------------------ */

function formatPct(bps: number): string {
  const pct = bps / 100;
  return `${pct.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}

function parseDateTime(value: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value);
  const normalized = value.includes(' ') ? value.replace(' ', 'T') : value;
  return new Date(hasZone || normalized.includes('T') ? normalized : `${normalized}T00:00:00Z`);
}

function estimateLabel(lot: SecondaryLot): string {
  const { estimateLowPaise: low, estimateHighPaise: high } = lot;
  if (low != null && high != null) return `${formatPaise(low)} – ${formatPaise(high)}`;
  if (low != null) return `From ${formatPaise(low)}`;
  if (high != null) return `Up to ${formatPaise(high)}`;
  return 'On request';
}

function mediumLine(artwork: SecondaryLotArtwork): string {
  const bits = [artwork.medium];
  const dims = artwork.dimensionsText?.trim();
  if (dims) bits.push(dims);
  return bits.join(' · ');
}

function useCountdown(closesAt: string | null): string {
  const [label, setLabel] = useState(() => countdownLabel(closesAt));
  useEffect(() => {
    const tick = () => setLabel(countdownLabel(closesAt));
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [closesAt]);
  return label;
}

function countdownLabel(closesAt: string | null): string {
  if (!closesAt) return 'Closing date to be announced';
  const end = parseDateTime(closesAt);
  if (Number.isNaN(end.getTime())) return 'Closing date to be announced';
  const diff = end.getTime() - Date.now();
  if (diff <= 0) return 'Auction closed';
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  if (days > 0) return `Closes in ${days}d ${hours}h`;
  if (hours > 0) return `Closes in ${hours}h ${minutes}m`;
  return `Closes in ${minutes}m`;
}

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-accent';

function SectionHeading({
  eyebrow,
  title,
  copy,
  align = 'left',
}: {
  eyebrow: string;
  title: ReactNode;
  copy?: string;
  align?: 'left' | 'center';
}) {
  return (
    <div className={align === 'center' ? 'max-w-2xl mx-auto text-center mb-14' : 'max-w-2xl mb-14'}>
      <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-4">
        {eyebrow}
      </p>
      <h2 className="font-display text-3xl sm:text-4xl md:text-5xl leading-tight mb-5">{title}</h2>
      {copy ? <p className="text-base opacity-70 leading-relaxed">{copy}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Live lot card                                                       */
/* ------------------------------------------------------------------ */

function LotCard({ lot }: { lot: SecondaryLot }) {
  const [imageFailed, setImageFailed] = useState(false);
  const countdown = useCountdown(lot.closesAt);
  const heroImage = lot.images[0];
  const currentBid = lot.highestBidPaise ?? lot.basePricePaise;
  const isLive = lot.status === 'live';
  const enquireHref = `mailto:support@creativenook.com?subject=${encodeURIComponent(
    `Secondary Exchange enquiry — Lot ${lot.lotNo}: ${lot.artwork.artistName}, ${lot.artwork.title}`,
  )}`;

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

        <dl className="grid grid-cols-2 gap-px bg-theme-border border border-theme-border mb-5">
          <div className="bg-theme-bg p-4">
            <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">
              {lot.highestBidPaise != null ? 'Current bid' : 'Opening bid'}
            </dt>
            <dd className="font-display text-xl sm:text-2xl">{formatPaise(currentBid)}</dd>
            <dd className="text-[11px] opacity-60 mt-1">
              {lot.bidCount > 0
                ? `${lot.bidCount} ${lot.bidCount === 1 ? 'bid' : 'bids'} recorded`
                : 'No bids yet'}
            </dd>
          </div>
          <div className="bg-theme-bg p-4">
            <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">Estimate</dt>
            <dd className="font-display text-xl sm:text-2xl leading-tight">{estimateLabel(lot)}</dd>
            <dd className="text-[11px] opacity-60 mt-1">
              Bid increment {formatPaise(lot.bidIncrementPaise)}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs opacity-70 mb-6">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} aria-hidden="true" />
            {countdown}
          </span>
          <span>Buyer’s premium {formatPct(lot.buyerPremiumBps)}</span>
        </div>

        <a
          href={enquireHref}
          className={`mt-auto inline-flex items-center justify-center gap-2 border border-theme-text px-5 py-3 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:bg-theme-text hover:text-theme-bg ${focusRing}`}
        >
          Enquire to bid
          <ArrowRight size={14} aria-hidden="true" />
        </a>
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
/* Page                                                                */
/* ------------------------------------------------------------------ */

interface SecondaryExchangeProps {
  onExploreArtwork?: () => void;
}

/** Public Secondary Exchange page — the auction marketplace for verified resale works. */
export default function SecondaryExchange({ onExploreArtwork }: SecondaryExchangeProps = {}) {
  const [lots, setLots] = useState<SecondaryLot[]>([]);
  const [lotsState, setLotsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ lots: SecondaryLot[] }>('/api/secondary/lots')
      .then((data) => {
        if (cancelled) return;
        setLots(Array.isArray(data?.lots) ? data.lots : []);
        setLotsState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        logger.error('Failed to load secondary lots', err);
        setLotsState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryLots = () => {
    setLotsState('loading');
    setReloadKey((k) => k + 1);
  };

  const premiumBps = lots[0]?.buyerPremiumBps ?? 1250;
  const commissionBps = lots[0]?.sellerCommissionBps ?? 1000;
  const exampleBase = lots[0]?.basePricePaise ?? 120_000_000;
  const examplePremium = Math.round((exampleBase * premiumBps) / 10_000);
  const exampleCommission = Math.round((exampleBase * commissionBps) / 10_000);
  const contactHref =
    'mailto:support@creativenook.com?subject=' + encodeURIComponent('Secondary Exchange enquiry');

  return (
    <div className="animate-fade-in">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-theme-border">
        <div
          className="pointer-events-none absolute -top-24 right-[-10%] h-96 w-96 rounded-full bg-theme-accent/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-20 md:pt-20 md:pb-28 grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-theme-accent font-semibold mb-6">
              Secondary Market
            </p>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl leading-[1.05] mb-6">
              The Second
              <br />
              <i className="italic text-theme-accent">Act.</i>
            </h1>
            <p className="text-base sm:text-lg opacity-75 leading-relaxed max-w-xl mb-8">
              A considered marketplace for art that has already found its first home. Send us a work
              whose chapter has closed — the Panel verifies it, documents it, insures it, and puts
              it in front of collectors who have been waiting.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mb-10">
              <a
                href="#live-lots"
                className={`inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-7 py-4 text-xs uppercase tracking-[0.16em] font-semibold transition-opacity hover:opacity-85 ${focusRing}`}
              >
                View live lots
                <ArrowRight size={14} aria-hidden="true" />
              </a>
              <a
                href="#how-it-works"
                className={`inline-flex items-center justify-center gap-2 border border-theme-border px-7 py-4 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:border-theme-text ${focusRing}`}
              >
                How it works
              </a>
            </div>
            <dl className="grid grid-cols-3 gap-6 max-w-md border-t border-theme-border pt-6">
              <div>
                <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">
                  Buyer’s premium
                </dt>
                <dd className="font-display text-2xl">{formatPct(premiumBps)}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">
                  Seller’s commission
                </dt>
                <dd className="font-display text-2xl">{formatPct(commissionBps)}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-[0.16em] opacity-60 mb-1">
                  Live lots
                </dt>
                <dd className="font-display text-2xl">
                  {lotsState === 'ready' ? lots.length : '—'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Hero artwork mosaic */}
          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="relative border border-theme-border bg-theme-card p-3 shadow-2xl">
              <div className="aspect-[4/5] overflow-hidden bg-theme-border">
                <img
                  src="/secondary/lots/barwe.svg"
                  alt="The Cloud Series, 1994 — abstract composition in ochre, terracotta and cream"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="absolute -bottom-8 -left-3 sm:-left-8 w-2/5 border border-theme-border bg-theme-card p-2 shadow-2xl">
              <div className="aspect-[4/5] overflow-hidden bg-theme-border">
                <img
                  src="/secondary/lots/gaitonde.svg"
                  alt="Untitled, 1968 — abstract ink and wash composition"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="absolute -top-4 right-4 sm:-right-4 border border-theme-border bg-theme-bg px-4 py-3 shadow-lg">
              <p className="text-[10px] uppercase tracking-[0.2em] text-theme-accent font-semibold mb-1">
                In the room now
              </p>
              <p className="font-display text-lg leading-none">Lot SE-001</p>
            </div>
            <div className="absolute bottom-6 right-4 sm:right-6 hidden sm:flex items-center gap-2 border border-theme-border bg-theme-bg/95 px-3 py-2 text-[10px] uppercase tracking-[0.16em] font-semibold shadow-lg">
              <BadgeCheck size={14} className="text-theme-accent" aria-hidden="true" />
              Panel-valued · Insured
            </div>
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-theme-border border border-theme-border">
            {PILLARS.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="bg-theme-bg p-7">
                  <Icon size={22} className="text-theme-accent mb-4" aria-hidden="true" />
                  <h2 className="text-xs uppercase tracking-[0.2em] font-semibold mb-2">
                    {p.title}
                  </h2>
                  <p className="text-sm opacity-70 leading-relaxed">{p.copy}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Six steps */}
      <section id="how-it-works" className="scroll-mt-20">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
          <SectionHeading
            eyebrow="How it works"
            title={
              <>
                You send it. <i className="italic text-theme-accent">We do the rest.</i>
              </>
            }
            copy="From the first photograph to the final handover, the work passes through six careful stages. You are told where it is at every one."
          />
          <ol className="grid sm:grid-cols-2 lg:grid-cols-3 gap-px bg-theme-border border border-theme-border">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="bg-theme-bg p-7 sm:p-8 flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <span className="font-display text-3xl text-theme-accent leading-none">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <Icon size={20} className="opacity-50" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl mb-2">{step.title}</h3>
                  <p className="text-sm opacity-70 leading-relaxed">{step.copy}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* For buyers */}
      <section className="border-y border-theme-border bg-theme-card/40">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24 grid lg:grid-cols-2 gap-14 lg:gap-20 items-center">
          <div className="relative">
            <div className="border border-theme-border bg-theme-bg p-3">
              <div className="aspect-[4/3] overflow-hidden bg-theme-border">
                <img
                  src="/secondary/lots/barwe.svg"
                  alt="Lot file illustration — The Cloud Series, 1994"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="relative z-10 -mt-12 ml-auto mr-0 sm:mr-6 w-[88%] max-w-sm border border-theme-border bg-theme-card p-5 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-theme-accent font-semibold">
                  Lot file · SE-001
                </p>
                <span className="text-[10px] uppercase tracking-[0.14em] border border-theme-border px-2 py-0.5 opacity-70">
                  Panel approved
                </span>
              </div>
              <ul className="space-y-2 text-sm">
                {[
                  'Valuation and minimum price',
                  'Condition report',
                  'Provenance record',
                  'Transit insurance',
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-center justify-between gap-3 border-t border-theme-border pt-2"
                  >
                    <span className="opacity-75">{item}</span>
                    <BadgeCheck
                      size={16}
                      className="text-theme-accent shrink-0"
                      aria-hidden="true"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div>
            <SectionHeading
              eyebrow="For buyers"
              title={
                <>
                  Work with a <i className="italic text-theme-accent">paper trail.</i>
                </>
              }
              copy="A secondary-market purchase should feel as certain as a primary one. Each lot arrives with its evidence assembled and its minimum price set independently."
            />
            <ul className="grid sm:grid-cols-2 gap-7">
              {BUYER_POINTS.map((point) => {
                const Icon = point.icon;
                return (
                  <li key={point.title}>
                    <Icon size={20} className="text-theme-accent mb-3" aria-hidden="true" />
                    <h3 className="font-display text-lg mb-1.5">{point.title}</h3>
                    <p className="text-sm opacity-70 leading-relaxed">{point.copy}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* How bidding works */}
      <section id="bidding" className="scroll-mt-20 border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24 grid lg:grid-cols-2 gap-14 lg:gap-20 items-start">
          <div>
            <SectionHeading
              eyebrow="The auction model"
              title={
                <>
                  The highest bid <i className="italic text-theme-accent">wins.</i>
                </>
              }
              copy="The Secondary Exchange is an auction. The Panel’s valuers set the minimum price each lot opens at; collectors bid above it; when the lot closes, the highest bid takes the work."
            />
            <ol className="space-y-6">
              {BIDDING_STEPS.map((step, index) => (
                <li key={step.n} className="flex gap-5">
                  <span
                    className="font-display text-2xl text-theme-accent leading-none pt-0.5 w-8 shrink-0"
                    aria-hidden="true"
                  >
                    {step.n}
                  </span>
                  <div
                    className={
                      index < BIDDING_STEPS.length - 1
                        ? 'border-b border-theme-border pb-6 flex-1'
                        : 'flex-1'
                    }
                  >
                    <h3 className="font-display text-xl mb-1.5">{step.title}</h3>
                    <p className="text-sm opacity-70 leading-relaxed">{step.copy}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:sticky lg:top-24">
            <div className="border border-theme-border bg-theme-card p-6 sm:p-8 shadow-xl">
              <div className="flex items-center justify-between gap-3 mb-6">
                <p className="text-[10px] uppercase tracking-[0.2em] text-theme-accent font-semibold">
                  Bid ladder · example
                </p>
                <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] opacity-60">
                  <Gavel size={13} aria-hidden="true" />
                  Lot SE-001
                </span>
              </div>
              <ul className="divide-y divide-theme-border border-y border-theme-border">
                {[
                  {
                    label: 'Opening bid · Panel minimum',
                    value: 12_000_000,
                    note: 'Where bidding starts',
                  },
                  { label: 'Bid 1', value: 12_500_000, note: '+ ₹50,000 increment' },
                  { label: 'Bid 2', value: 13_000_000, note: '+ ₹50,000 increment' },
                  { label: 'Bid 3', value: 13_500_000, note: '+ ₹50,000 increment' },
                ].map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <p className="text-sm font-medium">{row.label}</p>
                      <p className="text-[11px] opacity-60">{row.note}</p>
                    </div>
                    <span className="font-display text-xl whitespace-nowrap">
                      {formatPaise(row.value)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex items-start gap-3 bg-theme-bg border border-theme-border p-4">
                <Clock size={16} className="text-theme-accent mt-0.5 shrink-0" aria-hidden="true" />
                <p className="text-xs opacity-70 leading-relaxed">
                  At close, the highest recorded bid wins. Every bid — not only the winner — remains
                  in the lot’s ledger, with bidder, time and amount.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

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
              copy="Each work here is in the Panel’s custody with its file complete — valuation, condition, provenance and insurance. Bidding is by registration with the Panel."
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
                onClick={retryLots}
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
                <LotCard key={lot.id} lot={lot} />
              ))}
            </div>
          )}

          {lotsState === 'ready' && lots.length > 0 ? (
            <p className="mt-6 text-xs opacity-60 leading-relaxed">
              To bid on a lot, write to the Panel quoting its lot number. Bid registration and
              online bidding are being brought online; the Panel will guide you through the current
              process.
            </p>
          ) : null}
        </div>
      </section>

      {/* The Panel */}
      <section id="panel" className="scroll-mt-20 border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
          <SectionHeading
            eyebrow="The Panel"
            title={
              <>
                Experts, not <i className="italic text-theme-accent">salespeople.</i>
              </>
            }
            copy="Three independent roles examine every work before it reaches the room. Panel members are appointed for their expertise and recorded in their own register — they do not buy, sell or own the lots they assess."
          />
          <div className="grid md:grid-cols-3 gap-px bg-theme-border border border-theme-border">
            {[
              {
                role: 'The Valuer',
                copy: 'Sets the minimum price and estimate range from the artist’s market, the period and comparable results.',
                Icon: Scale,
              },
              {
                role: 'The Conservator',
                copy: 'Verifies dimensions, examines condition and records every defect, restoration and observation in the condition report.',
                Icon: FileCheck2,
              },
              {
                role: 'The Registrar',
                copy: 'Traces ownership, checks source documents, records gaps and maintains the public ledger for each work.',
                Icon: History,
              },
            ].map((member) => {
              const Icon = member.Icon;
              return (
                <div key={member.role} className="bg-theme-bg p-8">
                  <div className="flex items-center justify-between mb-6">
                    <Icon size={22} className="text-theme-accent" aria-hidden="true" />
                    <span className="text-[10px] uppercase tracking-[0.2em] opacity-40">Panel</span>
                  </div>
                  <h3 className="font-display text-2xl mb-3">{member.role}</h3>
                  <p className="text-sm opacity-70 leading-relaxed">{member.copy}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-xs opacity-60 leading-relaxed max-w-2xl">
            Panel members are independent specialists. Their appointments, valuations and condition
            findings are recorded separately from the artworks for sale, so a valuation is never a
            sales pitch.
          </p>
        </div>
      </section>

      {/* The Ledger */}
      <section id="ledger" className="scroll-mt-20">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
          <div className="bg-theme-text text-theme-bg px-6 sm:px-10 md:px-16 py-14 md:py-20">
            <div className="grid lg:grid-cols-[1fr_1.1fr] gap-12 lg:gap-20 items-start">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-4">
                  The Ledger
                </p>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl leading-tight mb-6">
                  Provenance you can <i className="italic text-theme-accent">read.</i>
                </h2>
                <p className="text-base opacity-75 leading-relaxed mb-6">
                  Every work carries a public record of what happened to it: when it arrived, who
                  examined it, what the Panel found, how it was insured, every bid it drew, and who
                  took it home.
                </p>
                <p className="text-sm opacity-60 leading-relaxed mb-8">
                  A gap in the history is marked as a gap. That honesty is the point — a ledger is
                  only worth reading if it can be trusted when the news is imperfect.
                </p>
                <div className="inline-flex items-center gap-2 border border-theme-bg/30 px-4 py-2.5 text-[11px] uppercase tracking-[0.18em]">
                  <FileText size={14} aria-hidden="true" />
                  One file per work · kept after sale
                </div>
              </div>
              <ol className="relative">
                {LEDGER_STEPS.map((step, index) => (
                  <li key={step.title} className="relative flex gap-5 pb-6 last:pb-0">
                    <div className="relative flex flex-col items-center">
                      <span
                        className="mt-1.5 h-2 w-2 rounded-full bg-theme-accent"
                        aria-hidden="true"
                      />
                      {index < LEDGER_STEPS.length - 1 ? (
                        <span className="mt-1 w-px flex-1 bg-theme-bg/20" aria-hidden="true" />
                      ) : null}
                    </div>
                    <div className="flex-1 border border-theme-bg/15 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <h3 className="font-display text-lg">{step.title}</h3>
                        <span className="text-[10px] uppercase tracking-[0.16em] opacity-60">
                          {step.when}
                        </span>
                      </div>
                      <p className="text-xs opacity-65 leading-relaxed">{step.copy}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* What it costs */}
      <section id="costs" className="scroll-mt-20 border-y border-theme-border bg-theme-card/40">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
          <SectionHeading
            eyebrow="What it costs"
            title={
              <>
                Clear terms, <i className="italic text-theme-accent">both sides.</i>
              </>
            }
            copy="No listing fee and no upfront charge for consignors. The Panel is paid only when a work sells, and buyers see the premium before they bid."
          />
          <div className="grid md:grid-cols-2 gap-8 mb-8">
            <div className="border border-theme-border bg-theme-bg p-8">
              <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-3">
                For sellers
              </p>
              <p className="font-display text-4xl sm:text-5xl mb-2">
                {formatPct(commissionBps)}{' '}
                <span className="text-base font-sans opacity-60 font-normal">
                  seller’s commission
                </span>
              </p>
              <ul className="mt-6 space-y-3 text-sm opacity-75">
                {[
                  'Charged only when your work sells.',
                  'No listing fee and no upfront charge.',
                  'If the lot is passed in, nothing is owed.',
                  'Settlement after the buyer’s funds clear in escrow.',
                ].map((line) => (
                  <li key={line} className="flex gap-3">
                    <span
                      className="mt-2 h-1 w-1 rounded-full bg-theme-accent shrink-0"
                      aria-hidden="true"
                    />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border border-theme-border bg-theme-bg p-8">
              <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-3">
                For buyers
              </p>
              <p className="font-display text-4xl sm:text-5xl mb-2">
                {formatPct(premiumBps)}{' '}
                <span className="text-base font-sans opacity-60 font-normal">buyer’s premium</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm opacity-75">
                {[
                  'Added to the winning bid at checkout.',
                  'Shown on every lot before you bid.',
                  'Insured delivery quoted separately to your address.',
                  'Funds held in escrow until the sale is settled.',
                ].map((line) => (
                  <li key={line} className="flex gap-3">
                    <span
                      className="mt-2 h-1 w-1 rounded-full bg-theme-accent shrink-0"
                      aria-hidden="true"
                    />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="border border-theme-border bg-theme-bg p-6 sm:p-8">
            <p className="text-[10px] uppercase tracking-[0.2em] opacity-60 mb-5">
              On a winning bid of {formatPaise(exampleBase)}
            </p>
            <dl className="grid sm:grid-cols-3 gap-6">
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] opacity-60 mb-1">Winning bid</dt>
                <dd className="font-display text-2xl sm:text-3xl">{formatPaise(exampleBase)}</dd>
                <dd className="text-[11px] opacity-60 mt-1">Highest bid at close</dd>
              </div>
              <div className="sm:border-l sm:border-theme-border sm:pl-6">
                <dt className="text-xs uppercase tracking-[0.14em] opacity-60 mb-1">Buyer pays</dt>
                <dd className="font-display text-2xl sm:text-3xl">
                  {formatPaise(exampleBase + examplePremium)}
                </dd>
                <dd className="text-[11px] opacity-60 mt-1">
                  Bid + {formatPaise(examplePremium)} premium
                </dd>
              </div>
              <div className="sm:border-l sm:border-theme-border sm:pl-6">
                <dt className="text-xs uppercase tracking-[0.14em] opacity-60 mb-1">
                  Seller receives
                </dt>
                <dd className="font-display text-2xl sm:text-3xl">
                  {formatPaise(exampleBase - exampleCommission)}
                </dd>
                <dd className="text-[11px] opacity-60 mt-1">
                  Bid − {formatPaise(exampleCommission)} commission
                </dd>
              </div>
            </dl>
            <p className="mt-6 text-[11px] opacity-60 leading-relaxed">
              Example figures use the current lot terms and exclude applicable taxes and delivery.
              Your lot’s full breakdown is shown before payment.
            </p>
          </div>
        </div>
      </section>

      {/* What we don't claim */}
      <section className="border-b border-theme-border">
        <div className="max-w-7xl mx-auto px-6 py-20 md:py-24">
          <SectionHeading
            eyebrow="What we don’t claim"
            title={
              <>
                Honest about the <i className="italic text-theme-accent">limits.</i>
              </>
            }
            copy="A marketplace earns trust by being clear about what it cannot promise. These are ours."
          />
          <ul className="grid md:grid-cols-2 gap-px bg-theme-border border border-theme-border">
            {DISCLAIMERS.map((item) => (
              <li key={item.title} className="bg-theme-bg p-7 sm:p-8 flex gap-4">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-theme-border text-theme-accent"
                  aria-hidden="true"
                >
                  <X size={14} />
                </span>
                <div>
                  <h3 className="font-display text-xl mb-2">{item.title}</h3>
                  <p className="text-sm opacity-70 leading-relaxed">{item.copy}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Questions */}
      <section id="questions" className="scroll-mt-20 border-b border-theme-border">
        <div className="max-w-4xl mx-auto px-6 py-20 md:py-24">
          <SectionHeading
            eyebrow="Questions"
            title={
              <>
                What collectors <i className="italic text-theme-accent">ask.</i>
              </>
            }
            align="center"
          />
          <div className="border-t border-theme-border">
            {FAQS.map((faq, index) => {
              const open = openFaq === index;
              const buttonId = `secondary-faq-button-${index}`;
              const panelId = `secondary-faq-panel-${index}`;
              return (
                <div key={faq.q} className="border-b border-theme-border">
                  <h3>
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(open ? null : index)}
                      className={`flex w-full items-center justify-between gap-6 py-5 text-left hover:text-theme-accent transition-colors ${focusRing}`}
                    >
                      <span className="font-display text-lg sm:text-xl">{faq.q}</span>
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    hidden={!open}
                    className="pb-6 pr-10 text-sm opacity-75 leading-relaxed"
                  >
                    {faq.a}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="max-w-7xl mx-auto px-6 py-20 md:py-28">
        <div className="relative overflow-hidden border border-theme-border bg-theme-card px-6 py-14 sm:px-12 md:px-20 md:py-20 text-center">
          <div
            className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-theme-accent/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative">
            <p className="text-xs uppercase tracking-[0.25em] text-theme-accent font-semibold mb-5">
              The Secondary Exchange
            </p>
            <h2 className="font-display text-3xl sm:text-4xl md:text-6xl leading-tight mb-6">
              Give your artwork its <i className="italic text-theme-accent">second act.</i>
            </h2>
            <p className="text-base opacity-70 leading-relaxed max-w-xl mx-auto mb-9">
              Tell the Panel about the work you are ready to pass on — or the one you have been
              waiting to find. We will take it from there, carefully.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={contactHref}
                className={`inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-7 py-4 text-xs uppercase tracking-[0.16em] font-semibold transition-opacity hover:opacity-85 ${focusRing}`}
              >
                Write to the Panel
                <ArrowRight size={14} aria-hidden="true" />
              </a>
              {onExploreArtwork ? (
                <button
                  type="button"
                  onClick={onExploreArtwork}
                  className={`inline-flex items-center justify-center gap-2 border border-theme-border px-7 py-4 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:border-theme-text ${focusRing}`}
                >
                  Explore Artwork
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
