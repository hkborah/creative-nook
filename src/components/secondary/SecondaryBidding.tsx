import { Clock, Gavel } from 'lucide-react';
import { formatPaise } from '../../../shared/pricing';
import SectionHeading from './SectionHeading';

const BIDDING_STEPS = [
  {
    n: '01',
    title: 'The Panel works with the seller',
    copy: 'You state your minimum expectation, and our valuers offer expert help in setting the initial bid - weighing the artist, period, condition and recent comparable sales. It is the floor, not a target.',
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
    copy: 'When the clock runs out, the highest bid wins. Every bid placed - winning or not - stays in the ledger.',
  },
];

/** The auction model: highest bid at close wins. */
export default function SecondaryBidding() {
  return (
    <>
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
              copy="The Secondary Exchange is an auction. The Panel’s valuers work with the seller to set the minimum price each lot opens at; collectors bid above it; when the lot closes, the highest bid takes the work."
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
                    label: 'Opening bid · Agreed minimum',
                    value: 12_000_000,
                    note: 'Where bidding starts',
                  },
                  { label: 'Bid 1', value: 12_050_000, note: '+ ₹5,000 increment' },
                  { label: 'Bid 2', value: 12_100_000, note: '+ ₹5,000 increment' },
                  { label: 'Bid 3', value: 12_150_000, note: '+ ₹5,000 increment' },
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
                  At close, the highest recorded bid wins. Every bid - not only the winner - remains
                  in the lot’s ledger, with bidder, time and amount.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
