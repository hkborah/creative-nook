import { FileCheck2, Gavel, Landmark, PackageCheck, Scale, Send } from 'lucide-react';
import SectionHeading from './SectionHeading';

const STEPS = [
  {
    icon: Send,
    title: 'Send it in',
    copy: 'Tell us about the work - photographs, dimensions, paperwork and what you know of its history. We reply within two working days.',
  },
  {
    icon: Scale,
    title: 'Panel review and valuation',
    copy: 'Our valuers work with you to determine a fair value and your minimum payout, then set the initial bid the auction will open at, drawing on the artist, the period, condition and recent comparable sales.',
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
    copy: 'The lot goes live at the Panel’s minimum price. Bidders compete in clear increments - the highest bid when the lot closes wins.',
  },
  {
    icon: Landmark,
    title: 'Settlement and handover',
    copy: 'The buyer pays into escrow. Once cleared, the work travels insured to its new home, the consignor is settled, and the ledger is updated.',
  },
];

/** "You send it. We do the rest." - the six stages. */
export default function SecondaryProcess() {
  return (
    <>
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
    </>
  );
}
