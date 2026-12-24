import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useEffect, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { formatPaise } from '../../shared/pricing';
import { labelFor, MOVEMENT_TAGS, mediumTierFor } from '../data/taxonomy';
import type { Artwork, Order } from '../lib/types';

interface CertificateModalProps {
  order: Order;
  onClose: () => void;
}

/** Certificate of Authenticity modal for a purchased artwork. */
export default function CertificateModal({ order, onClose }: CertificateModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [tab, setTab] = useState<'coa' | 'sale'>('coa');

  useEffect(() => {
    api
      .get<{ artwork: Artwork }>(`/api/artworks/${order.artworkId}`)
      .then((d) => setArtwork(d.artwork))
      .catch(() => undefined);
  }, [order.artworkId]);

  const sellerName = (order as Order & { sellerName?: string }).sellerName ?? 'Artist';
  const txn = order.razorpayPaymentId ?? order.orderNo;
  const creationYear = artwork?.creationYear ?? String(new Date().getFullYear());
  const coaNumber = `CN-COA-${txn.slice(-6)}-${creationYear}`;
  const tier = artwork ? mediumTierFor(artwork.mediumTier) : undefined;
  const mediumLabel = tier?.label ?? order.artworkMediumTier ?? 'Mixed Media';
  const editionDetails = artwork?.editionDetails ?? 'Original (1/1)';
  const signatureLocation = artwork?.signatureLocation ?? 'Signed on the front right and reverse';
  const storageAdvice =
    artwork?.storageAdvice ??
    'Keep away from direct sunlight and moisture. Dust gently with a soft dry cloth. Avoid hanging near heat sources or air-conditioning vents.';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-3xl relative shadow-2xl rounded-sm animate-fade-in max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 text-theme-text/70 hover:text-theme-text p-1 bg-theme-bg/50 rounded-full backdrop-blur-md"
        >
          <X size={20} />
        </button>

        <div className="p-6 md:p-10">
          {/* Tabs */}
          <div className="flex border-b border-theme-border mb-8">
            <button
              onClick={() => setTab('coa')}
              className={`flex-1 pb-3 text-xs uppercase tracking-widest font-bold border-b-2 transition-colors ${tab === 'coa' ? 'border-theme-accent text-theme-text' : 'border-transparent text-theme-text/40'}`}
            >
              Certificate of Authenticity
            </button>
            <button
              onClick={() => setTab('sale')}
              className={`flex-1 pb-3 text-xs uppercase tracking-widest font-bold border-b-2 transition-colors ${tab === 'sale' ? 'border-theme-accent text-theme-text' : 'border-transparent text-theme-text/40'}`}
            >
              Sale Certificate
            </button>
          </div>

          {tab === 'coa' ? (
            <div className="border-[3px] border-double border-theme-border p-6 md:p-10">
              <div className="text-center mb-8">
                <ShieldCheck className="mx-auto text-theme-accent mb-3" size={32} />
                <h1 className="font-serif text-3xl md:text-4xl uppercase tracking-widest">
                  Certificate of Authenticity
                </h1>
                <p className="text-[10px] uppercase tracking-widest opacity-60 mt-2">
                  Creative Nook Verified Original · Registry No. {coaNumber}
                </p>
              </div>

              <div className="flex gap-6 mb-8">
                <div className="w-1/3 shrink-0">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={artwork?.imageUrl ?? order.artworkImage ?? ''}
                    alt={order.artworkTitle ?? ''}
                    className="w-full aspect-square object-cover border border-theme-border"
                  />
                </div>
                <div className="flex-1 grid grid-cols-1 gap-4 text-sm">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest opacity-50">
                      Artwork Title
                    </p>
                    <p className="font-display text-xl">{order.artworkTitle}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest opacity-50">
                      Artist Identification
                    </p>
                    <p className="font-medium">{sellerName}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest opacity-50">
                      Technique & Materials
                    </p>
                    <p>
                      {mediumLabel}
                      {artwork?.mediumSubvariant ? ` - ${artwork.mediumSubvariant}` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest opacity-50">Dimensions</p>
                    <p>{order.artworkDimensions}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest opacity-50">
                        Date of Creation
                      </p>
                      <p>{creationYear}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-widest opacity-50">Edition</p>
                      <p>{editionDetails}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest opacity-50">
                      Artist's Signature Location
                    </p>
                    <p>{signatureLocation}</p>
                  </div>
                </div>
              </div>

              <div className="mb-8">
                <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                  Movement / Style
                </p>
                <p className="text-sm">
                  {artwork ? labelFor(artwork.movementTag, MOVEMENT_TAGS) : '-'}
                </p>
              </div>

              <div className="mb-8">
                <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                  Display & Storage Advice
                </p>
                <p className="text-sm opacity-80 leading-relaxed">{storageAdvice}</p>
              </div>

              <div className="border-t border-theme-border pt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 text-sm">
                <div>
                  <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                    Issuer Information
                  </p>
                  <p className="opacity-80">
                    Creative Nook Marketplace
                    <br />
                    124 Art District, Sector 4<br />
                    Bengaluru, Karnataka 560001
                    <br />
                    support@creativenook.com
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                    Date of Issue
                  </p>
                  <p className="opacity-80">
                    {order.deliveredAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)}
                  </p>
                </div>
              </div>

              <div className="flex items-end justify-between mt-10 pt-6 border-t border-theme-border">
                <div className="text-center">
                  <p className="font-serif italic text-2xl text-theme-accent mb-1">{sellerName}</p>
                  <div className="w-40 border-t border-theme-text/60 pt-1 text-[10px] uppercase tracking-widest opacity-60">
                    Artist's Signature
                  </div>
                </div>
                <div className="w-20 h-20 rounded-full border-2 border-dashed border-theme-border flex items-center justify-center text-center">
                  <span className="text-[9px] uppercase tracking-widest opacity-40 leading-tight">
                    Official
                    <br />
                    Registry
                    <br />
                    Stamp
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="border-[3px] border-double border-theme-border p-6 md:p-10">
              <div className="text-center mb-8">
                <h1 className="font-serif text-3xl md:text-4xl uppercase tracking-widest">
                  Bill of Sale
                </h1>
                <p className="text-[10px] uppercase tracking-widest opacity-60 mt-2">
                  Creative Nook Marketplace · Sale Certificate
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 text-sm mb-8">
                <div>
                  <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">
                    Seller (Artist)
                  </p>
                  <p className="font-display text-lg">{sellerName}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">Buyer</p>
                  <p className="font-display text-lg">
                    {order.shippingName ?? 'Creative Nook Collector'}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-sm border-y border-theme-border py-6 mb-8">
                <div className="flex justify-between">
                  <span className="opacity-60">Artwork Title</span>
                  <span className="font-medium">{order.artworkTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">COA Number</span>
                  <span className="font-mono text-xs">{coaNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">Transaction ID</span>
                  <span className="font-mono text-xs">{txn}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">Date of Sale</span>
                  <span>{order.createdAt?.slice(0, 10)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">Payment Method</span>
                  <span>Razorpay Payment Gateway (Verified)</span>
                </div>
                <div className="flex justify-between pt-3 border-t border-theme-border">
                  <span className="font-semibold uppercase tracking-widest text-xs">
                    Total Purchase Price
                  </span>
                  <span className="font-display text-xl text-theme-accent">
                    {formatPaise(order.customerTotal)}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-end">
                <div className="text-center">
                  <div className="w-44 border-t border-theme-text/60 pt-1 text-[10px] uppercase tracking-widest opacity-60">
                    Seller Signature
                  </div>
                </div>
                <div className="text-center">
                  <div className="w-44 border-t border-theme-text/60 pt-1 text-[10px] uppercase tracking-widest opacity-60">
                    Buyer Signature
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
