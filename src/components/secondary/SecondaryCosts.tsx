import { formatPaise } from '../../../shared/pricing';
import { formatPct } from './utils';
import SectionHeading from './SectionHeading';

interface SecondaryCostsProps {
  premiumBps: number;
}

/** Illustrative worked example (private seller terms are never exposed through the public API). */
const EXAMPLE_BID_PAISE = 120_000_000;
const EXAMPLE_SELLER_PAISE = 108_000_000;

/** What it costs, both sides, with a worked example. */
export default function SecondaryCosts({ premiumBps }: SecondaryCostsProps) {
  const exampleBase = EXAMPLE_BID_PAISE;
  const examplePremium = Math.round((exampleBase * premiumBps) / 10_000);
  const exampleSellerReceives = EXAMPLE_SELLER_PAISE;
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
            copy="No listing fee and no upfront charge for consignors. The Panel agrees fair value and your minimum payout before the work is listed, and buyers see the premium before they bid."
          />
          <div className="grid md:grid-cols-2 gap-8 mb-8">
            <div className="border border-theme-border bg-theme-bg p-8">
              <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-3">
                For sellers
              </p>
              <p className="font-display text-2xl sm:text-3xl leading-snug mb-2">
                We work with you to determine a fair value for the art before listing.
              </p>
              <p className="text-sm opacity-75 leading-relaxed mb-5">
                You will know the minimum that you get paid before it goes up for auction.
              </p>
              <ul className="space-y-3 text-sm opacity-75">
                {[
                  'The amount is contracted with you before the work is listed, and paid exactly.',
                  'No listing fee and no upfront charge.',
                  'If the lot is passed in, nothing is owed.',
                  'Sellers may want to maximize returns, and we agree: negotiate your contracted payout or an upside share with the Panel before listing.',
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
                <span className="text-base font-sans opacity-60 font-normal">buyer's premium</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm opacity-75">
                {[
                  'Added to the winning bid at checkout.',
                  'Shown on every lot before you bid.',
                  'Insured delivery and courier charges are covered by Creative Nook.',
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
                  {formatPaise(exampleSellerReceives)}
                </dd>
                <dd className="text-[11px] opacity-60 mt-1">
                  Exact amount contracted prior to listing
                </dd>
              </div>
            </dl>
            <p className="mt-6 text-[11px] opacity-60 leading-relaxed">
              Seller receives the exact amount as contracted prior to listing. Sellers may want to
              maximize returns, and we agree: the contracted payout or an upside share can be
              negotiated with the Panel before the work is listed. Example figures exclude
              applicable taxes. Creative Nook covers insured delivery and courier charges.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
