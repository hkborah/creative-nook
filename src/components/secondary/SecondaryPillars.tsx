import { BadgeCheck, FileText, History, ShieldCheck } from 'lucide-react';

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

/** The four promises: verified, documented, insured, recorded. */
export default function SecondaryPillars() {
  return (
    <>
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
    </>
  );
}
