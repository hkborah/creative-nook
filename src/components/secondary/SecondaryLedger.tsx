import { FileText } from 'lucide-react';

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

/** The Ledger — provenance you can read. */
export default function SecondaryLedger() {
  return (
    <>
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
    </>
  );
}
