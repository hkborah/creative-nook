import { FileCheck2, History, Scale } from 'lucide-react';
import SectionHeading from './SectionHeading';

/** The independent Panel: valuer, conservator, registrar. */
export default function SecondaryPanel() {
  return (
    <>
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
            copy="Three independent roles examine every work before it reaches the room. Panel members are appointed for their expertise and recorded in their own register - they do not buy, sell or own the lots they assess."
          />
          <div className="grid md:grid-cols-3 gap-px bg-theme-border border border-theme-border">
            {[
              {
                role: 'The Valuer',
                copy: 'Works with the seller and sets the opening minimum from the artist’s market, the period and comparable results.',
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
    </>
  );
}
