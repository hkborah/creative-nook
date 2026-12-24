import { formatPaise } from '../../../shared/pricing';
import { formatPct } from './utils';
import SectionHeading from './SectionHeading';

interface SecondaryCostsProps {
  premiumBps: number;
  commissionBps: number;
  exampleBase: number;
}

/** What it costs, both sides, with a worked example from the live terms. */
export default function SecondaryCosts({
  premiumBps,
  commissionBps,
  exampleBase,
}: SecondaryCostsProps) {
  const examplePremium = Math.round((exampleBase * premiumBps) / 10_000);
  const exampleCommission = Math.round((exampleBase * commissionBps) / 10_000);
  return (
    <>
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
    </>
  );
}
