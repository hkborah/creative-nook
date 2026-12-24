import { ArrowRight, BadgeCheck } from 'lucide-react';
import { focusRing, formatPct } from './utils';

interface SecondaryHeroProps {
  premiumBps: number;
  commissionBps: number;
  lotsCount: string | number;
}

/** Secondary Exchange hero with the sample-artwork mosaic. */
export default function SecondaryHero({
  premiumBps,
  commissionBps,
  lotsCount,
}: SecondaryHeroProps) {
  return (
    <>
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
                <dd className="font-display text-2xl">{lotsCount}</dd>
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
    </>
  );
}
