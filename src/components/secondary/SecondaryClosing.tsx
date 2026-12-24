import { ArrowRight } from 'lucide-react';
import { focusRing } from './utils';

interface SecondaryClosingProps {
  contactHref: string;
  onExploreArtwork?: () => void;
}

/** Closing call to action - give your artwork its second act. */
export default function SecondaryClosing({ contactHref, onExploreArtwork }: SecondaryClosingProps) {
  return (
    <>
      {/* Closing CTA */}
      <section className="max-w-7xl mx-auto px-6 py-20 md:py-28">
        <div className="relative overflow-hidden border border-theme-border bg-theme-card px-6 py-14 sm:px-12 md:px-20 md:py-20 text-center">
          <div
            className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-theme-accent/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative">
            <p className="text-xs uppercase tracking-[0.25em] text-theme-accent font-semibold mb-5">
              The Secondary Exchange
            </p>
            <h2 className="font-display text-3xl sm:text-4xl md:text-6xl leading-tight mb-6">
              Give your artwork its <i className="italic text-theme-accent">second act.</i>
            </h2>
            <p className="text-base opacity-70 leading-relaxed max-w-xl mx-auto mb-9">
              Tell the Panel about the work you are ready to pass on - or the one you have been
              waiting to find. We will take it from there, carefully.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={contactHref}
                className={`inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-7 py-4 text-xs uppercase tracking-[0.16em] font-semibold transition-opacity hover:opacity-85 ${focusRing}`}
              >
                Write to the Panel
                <ArrowRight size={14} aria-hidden="true" />
              </a>
              {onExploreArtwork ? (
                <button
                  type="button"
                  onClick={onExploreArtwork}
                  className={`inline-flex items-center justify-center gap-2 border border-theme-border px-7 py-4 text-xs uppercase tracking-[0.16em] font-semibold transition-colors hover:border-theme-text ${focusRing}`}
                >
                  Explore Artwork
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
