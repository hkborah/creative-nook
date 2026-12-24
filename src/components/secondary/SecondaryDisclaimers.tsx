import { X } from 'lucide-react';
import SectionHeading from './SectionHeading';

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

/** What we don't claim — honest limits. */
export default function SecondaryDisclaimers() {
  return (
    <>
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
    </>
  );
}
