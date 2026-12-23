import { ArrowLeft } from 'lucide-react';
import type { PageView } from '../App';

const PAGES: Record<string, { title: string; eyebrow: string; copy: string }> = {
  secondary_exchange: {
    title: 'Secondary Exchange',
    eyebrow: 'Verified Collector Liquidity',
    copy: 'The Secondary Exchange is where Creative Nook collectors will re-list certified works with full provenance transfer. This wing is being prepared — COA verification and ownership registry will go live here.',
  },
  optical_protocol: {
    title: 'Optical Protocol',
    eyebrow: 'Authenticity, Scanned at the Speed of Light',
    copy: "The Optical Protocol is Creative Nook's capture standard for Genesis Minting — high-resolution imaging of every surface, verso seal and archival seal. Protocol documentation will be published here.",
  },
  b2b_staging: {
    title: 'B2B Staging',
    eyebrow: 'For Developers, Lobbies & Interiors',
    copy: 'B2B Staging curates works for luxury penthouses, corporate lobbies and hospitality projects. A dedicated staging desk for developers, architects and interior practices is coming online.',
  },
  private_vault: {
    title: 'Private Vault',
    eyebrow: 'By Appointment',
    copy: 'The Private Vault offers off-market acquisitions and commissioned works for established collectors. Access is by invitation and appointment.',
  },
};

/** Placeholder view for not-yet-launched collections (secondary exchange, etc.). */
export default function PlaceholderPage({
  page,
  onBackToGallery,
}: {
  page: PageView;
  onBackToGallery: () => void;
}) {
  const p = PAGES[page];
  if (!p) return null;
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-6 py-24">
      <div className="max-w-2xl w-full text-center animate-fade-in">
        <p className="text-xs uppercase tracking-widest text-theme-accent font-semibold mb-4">
          {p.eyebrow}
        </p>
        <h1 className="font-display text-4xl md:text-5xl mb-8">{p.title}</h1>
        <div className="w-16 h-px bg-theme-border mx-auto mb-8"></div>
        <p className="text-base opacity-70 leading-relaxed mb-12 max-w-lg mx-auto">{p.copy}</p>
        <button
          onClick={onBackToGallery}
          className="inline-flex items-center gap-2 bg-theme-text text-theme-bg px-8 py-4 text-xs uppercase tracking-widest font-bold hover:opacity-80 transition-opacity"
        >
          <ArrowLeft size={14} />
          Back to Explore Artwork
        </button>
      </div>
    </div>
  );
}
