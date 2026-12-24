import { BadgeCheck, FileText, History, Scale, ShieldCheck } from 'lucide-react';
import SectionHeading from './SectionHeading';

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

/** For buyers — the lot file and the paper trail. */
export default function SecondaryBuyers() {
  return (
    <>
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
    </>
  );
}
