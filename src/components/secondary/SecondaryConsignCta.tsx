import { ArrowRight } from 'lucide-react';
import { focusRing } from './utils';

interface SecondaryConsignCtaProps {
  isLoggedIn: boolean;
  contactHref: string;
  onSendIn: () => void;
  onRequestLogin?: () => void;
}

/** Slim consignment banner between the explainer sections and the live lots. */
export default function SecondaryConsignCta({
  isLoggedIn,
  contactHref,
  onSendIn,
  onRequestLogin,
}: SecondaryConsignCtaProps) {
  const handleSendIn = () => {
    if (!isLoggedIn && onRequestLogin) {
      onRequestLogin();
      return;
    }
    onSendIn();
  };
  return (
    <section id="send-in" className="scroll-mt-20 max-w-7xl mx-auto px-6 py-14">
      <div className="border border-theme-border bg-theme-card px-6 py-8 sm:px-10 sm:py-10 flex flex-col lg:flex-row lg:items-center gap-8 lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-2">
            Send it in
          </p>
          <h2 className="font-display text-2xl sm:text-3xl mb-2">Have a work to pass on?</h2>
          <p className="text-sm opacity-70 leading-relaxed max-w-xl">
            Tell the Panel about the piece — photographs, dimensions and whatever you know of its
            history. If it is a fit, the Panel values it, documents it and brings it to the room.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 shrink-0">
          <button
            type="button"
            onClick={handleSendIn}
            className={`inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-6 py-3.5 text-xs uppercase tracking-[0.16em] font-semibold transition-opacity hover:opacity-85 ${focusRing}`}
          >
            Send in a work
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <a
            href={contactHref}
            className={`inline-flex items-center justify-center gap-2 border border-theme-border px-6 py-3.5 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:border-theme-text ${focusRing}`}
          >
            Talk to the Panel
          </a>
        </div>
      </div>
    </section>
  );
}
