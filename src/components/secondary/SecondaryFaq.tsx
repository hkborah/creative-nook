import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { focusRing } from './utils';
import SectionHeading from './SectionHeading';

const FAQS = [
  {
    q: 'Who can sell on the Secondary Exchange?',
    a: 'Owners of original works with a verifiable history - collectors, families, artists and estates. Send us the details through the Panel and we will tell you honestly whether the work is a good fit for the room.',
  },
  {
    q: 'How is the minimum price decided?',
    a: 'The Panel works with the seller. You state your minimum expectation, and our valuers offer expert help in setting the initial bid - weighing the artist, period, medium, condition, dimensions, provenance and recent comparable sales. That agreed minimum is the price at which bidding opens.',
  },
  {
    q: 'How does bidding work?',
    a: 'Every lot opens at the Panel’s minimum. Each bid must exceed the standing bid by the lot’s increment. When the lot closes, the highest bid wins - and every bid placed is stored in the ledger.',
  },
  {
    q: 'What happens if my work doesn’t sell?',
    a: 'A passed-in lot is returned to you or held for a future auction at your choosing. There is nothing to pay on an unsold work.',
  },
  {
    q: 'What does the buyer pay?',
    a: 'The winning bid, plus a 12.5% buyer’s premium. Insured delivery and courier charges are covered by Creative Nook. Applicable taxes are shown before payment.',
  },
  {
    q: 'How do payment and release work?',
    a: 'The buyer pays into escrow. Once funds clear, the work is released with insurance and tracking, the consignor is settled, and the certificate of authenticity moves to the new owner.',
  },
  {
    q: 'What if a work’s provenance is incomplete?',
    a: 'It can still be offered, with the gap written plainly in the file. The Panel will tell you before listing whether the record is strong enough to proceed.',
  },
];

/** Questions accordion (single open item, aria-expanded/controls). */
export default function SecondaryFaq() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  return (
    <>
      {/* Questions */}
      <section id="questions" className="scroll-mt-20 border-b border-theme-border">
        <div className="max-w-4xl mx-auto px-6 py-20 md:py-24">
          <SectionHeading
            eyebrow="Questions"
            title={
              <>
                What collectors <i className="italic text-theme-accent">ask.</i>
              </>
            }
            align="center"
          />
          <div className="border-t border-theme-border">
            {FAQS.map((faq, index) => {
              const open = openFaq === index;
              const buttonId = `secondary-faq-button-${index}`;
              const panelId = `secondary-faq-panel-${index}`;
              return (
                <div key={faq.q} className="border-b border-theme-border">
                  <h3>
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(open ? null : index)}
                      className={`flex w-full items-center justify-between gap-6 py-5 text-left hover:text-theme-accent transition-colors ${focusRing}`}
                    >
                      <span className="font-display text-lg sm:text-xl">{faq.q}</span>
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    hidden={!open}
                    className="pb-6 pr-10 text-sm opacity-75 leading-relaxed"
                  >
                    {faq.a}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
