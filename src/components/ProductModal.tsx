import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useEffect, useState } from 'react';
import {
  X,
  Star,
  MessageCircle,
  Heart,
  ShieldCheck,
  Ruler,
  Palette,
  Truck,
  Maximize2,
  Shield,
  FileText,
  Layers,
} from 'lucide-react';
import Lightbox from './Lightbox';
import { api } from '../lib/api';
import { formatPaise } from '../../shared/pricing';
import {
  labelFor,
  FRAMING_STATES,
  MOVEMENT_TAGS,
  PANEL_FORMATS,
  SUBSTRATES,
  mediumTierFor,
  SCALE_BANDS,
} from '../data/taxonomy';
import type { Artwork, Review } from '../lib/types';

interface ProductModalProps {
  product: Artwork;
  reviews: Review[];
  isWishlisted: boolean;
  onClose: () => void;
  onSubmitReview: () => void;
  onAddToCart: (product: Artwork) => void;
  onToggleWishlist: (productId: number) => void;
  getToken: () => Promise<string | null>;
}

const ShippingEstimator = () => {
  const [zip, setZip] = useState('');
  const [loading, setLoading] = useState(false);
  const [estimate, setEstimate] = useState<string | null>(null);

  const handleEstimate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zip) return;
    setLoading(true);
    setEstimate(null);
    setTimeout(() => {
      // Mock logic based on zip
      const days = Math.floor(Math.random() * 4) + 3; // 3 to 6 days
      const date = new Date();
      date.setDate(date.getDate() + days);
      setEstimate(
        `Estimated delivery by ${date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`,
      );
      setLoading(false);
    }, 800);
  };

  return (
    <div className="border border-theme-border p-5 bg-theme-card mb-8 shadow-sm">
      <div className="flex items-center gap-2 mb-2">
        <Truck className="text-theme-accent" size={18} />
        <h4 className="font-sans font-semibold text-sm uppercase tracking-widest">
          Shipping Estimator
        </h4>
      </div>
      <p className="text-xs opacity-70 mb-4 leading-relaxed">
        Enter your Zip / Postal code to calculate transit time via Shiprocket. Shipping is
        complimentary — covered by Creative Nook.
      </p>
      <form onSubmit={handleEstimate} className="flex gap-2">
        <input
          type="text"
          value={zip}
          onChange={(e) => setZip(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8))}
          placeholder="e.g. 110001"
          className="flex-1 bg-transparent border border-theme-border px-3 py-2 text-sm focus:outline-none focus:border-theme-accent transition-colors"
        />
        <button
          type="submit"
          disabled={loading || !zip}
          className="bg-theme-text text-theme-bg px-4 py-2 text-xs uppercase tracking-widest disabled:opacity-50 transition-opacity whitespace-nowrap font-medium"
        >
          {loading ? 'Wait...' : 'Estimate'}
        </button>
      </form>
      {estimate && (
        <div className="mt-4 p-3 bg-theme-accent/10 border border-theme-accent/20 text-theme-accent text-sm font-medium animate-fade-in flex items-center justify-between">
          <span>{estimate}</span>
        </div>
      )}
    </div>
  );
};

/** Artwork detail modal: pricing, taxonomy, shipping estimate, reviews and add-to-cart. */
export default function ProductModal({
  product,
  reviews,
  isWishlisted,
  onClose,
  onSubmitReview,
  onAddToCart,
  onToggleWishlist,
  getToken,
}: ProductModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [selectedStar, setSelectedStar] = useState(0);
  const [reviewerName, setReviewerName] = useState('');
  const [comment, setComment] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeViewers, setActiveViewers] = useState(12);
  const [pendingMsg, setPendingMsg] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const sellerName = product.sellerName ?? 'Artist';
  const tier = mediumTierFor(product.mediumTier);
  const gstPct = (product.gstRateBps / 100).toFixed(product.gstRateBps % 100 === 0 ? 0 : 1);

  useEffect(() => {
    // Generate a stable random number of viewers for this specific product mount
    setActiveViewers(Math.floor(Math.random() * 15) + 3);
  }, [product.id]);

  useEffect(() => {
    // Inject SEO metadata dynamically
    const originalTitle = document.title;
    document.title = `${product.title} | ${sellerName} | Creative Nook`;

    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    const originalDesc = metaDesc.getAttribute('content');
    metaDesc.setAttribute(
      'content',
      `Discover "${product.title}" by ${sellerName}. An original ${tier?.label ?? product.mediumTier} artwork, available directly from the studio on Creative Nook.`,
    );

    return () => {
      document.title = originalTitle;
      if (originalDesc) metaDesc?.setAttribute('content', originalDesc);
    };
  }, [product, sellerName, tier]);

  const avgRating = product.ratingCount > 0 ? (product.rating / 10).toFixed(1) : '0.0';
  const ratingPercent = Math.round((Number(avgRating) / 5) * 10) * 10;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStar === 0) return alert('Please select a star rating.');
    if (!reviewerName.trim() || !comment.trim()) return alert('Please fill in all fields.');
    setSubmitting(true);
    try {
      const token = await getToken();
      await api.post(
        `/api/artworks/${product.id}/reviews`,
        {
          stars: selectedStar,
          comment,
          reviewerName,
        },
        token,
      );
      setSelectedStar(0);
      setReviewerName('');
      setComment('');
      setPendingMsg(true);
      setTimeout(() => setPendingMsg(false), 4000);
      onSubmitReview();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayPrice = product.preGstPrice;
  const gstLabel = `${gstPct}%`;

  return (
    <>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
      >
        <div className="bg-theme-card border border-theme-border max-w-6xl w-full shadow-2xl relative my-auto rounded-sm overflow-hidden flex flex-col max-h-[95vh] animate-fade-in">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-10 bg-black/20 hover:bg-black/40 text-white rounded-full p-2 backdrop-blur-md transition-colors"
          >
            <X size={20} />
          </button>

          {/* Top: Large Image with Lightbox Trigger */}
          <div className="relative h-64 sm:h-80 md:h-[50vh] w-full shrink-0 bg-theme-bg group">
            <img
              loading="lazy"
              decoding="async"
              src={product.imageUrl ?? '/creativenooklogo.svg'}
              alt={`"${product.title}", an original ${tier?.label ?? 'artwork'} by ${sellerName}.`}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
              <button
                onClick={() => setLightboxOpen(true)}
                className="opacity-0 group-hover:opacity-100 bg-white/20 backdrop-blur-md text-white rounded-full p-4 hover:bg-white/30 transition-all flex items-center gap-2"
              >
                <Maximize2 size={24} />
                <span className="font-medium tracking-wide">View Full Screen</span>
              </button>
            </div>

            <button
              onClick={() => onToggleWishlist(product.id)}
              className="absolute bottom-4 right-4 z-10 bg-white/20 hover:bg-white/40 text-white rounded-full p-3 backdrop-blur-md transition-colors"
            >
              <Heart
                size={24}
                fill={isWishlisted ? 'currentColor' : 'none'}
                className={isWishlisted ? 'text-red-500' : ''}
              />
            </button>
          </div>

          <div className="flex flex-col lg:flex-row flex-1 overflow-y-auto">
            {/* Middle Left: Product Details & Reviews */}
            <div className="flex-1 p-8 md:p-12 border-b lg:border-b-0 lg:border-r border-theme-border">
              <h2 className="font-display text-3xl md:text-5xl mb-4">{product.title}</h2>

              <div className="flex items-center gap-2 text-red-500 mb-6 bg-red-500/10 w-fit px-3 py-1.5 rounded-full animate-fade-in">
                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {activeViewers} people are viewing this right now
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 mb-2">
                <span className="text-2xl text-theme-accent font-medium">
                  {formatPaise(displayPrice)}
                </span>
                <div className="flex items-center gap-1 text-sm text-theme-text/70 border-l border-theme-border pl-4">
                  <div className="relative inline-block text-theme-border">
                    <div className="flex">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star key={i} size={16} fill="currentColor" />
                      ))}
                    </div>
                    <div
                      className={`rating-fill-${ratingPercent} absolute top-0 left-0 overflow-hidden text-yellow-500 flex`}
                    >
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star key={i} size={16} fill="currentColor" />
                      ))}
                    </div>
                  </div>
                  <span className="ml-1 font-medium">{avgRating}</span>
                  <span className="ml-1 opacity-60">({reviews.length} reviews)</span>
                </div>
              </div>
              <p className="text-xs opacity-60 mb-8">
                + GST ({gstLabel}) {formatPaise(product.gstAmount)} · Total{' '}
                {formatPaise(product.customerTotal)} · Free shipping
              </p>

              {/* High-Fidelity Specs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8 py-6 border-y border-theme-border">
                <div className="flex items-center gap-3">
                  <Palette className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Medium</p>
                    <p className="font-medium text-sm">{tier?.label ?? product.mediumTier}</p>
                    {product.mediumSubvariant && (
                      <p className="text-xs opacity-60">{product.mediumSubvariant}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Ruler className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Dimensions</p>
                    <p className="font-medium text-sm">
                      {product.widthIn}" × {product.heightIn}"
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Layers className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Substrate</p>
                    <p className="font-medium text-sm">{labelFor(product.substrate, SUBSTRATES)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Layers className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Panel Format</p>
                    <p className="font-medium text-sm">
                      {labelFor(product.panelFormat, PANEL_FORMATS)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Shield className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Framing State</p>
                    <p className="font-medium text-sm">
                      {labelFor(product.framingState, FRAMING_STATES)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Star className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Movement</p>
                    <p className="font-medium text-sm">
                      {labelFor(product.movementTag, MOVEMENT_TAGS)}
                    </p>
                  </div>
                </div>
                {product.creationYear && (
                  <div className="flex items-center gap-3">
                    <FileText className="text-theme-accent opacity-70" size={20} />
                    <div>
                      <p className="text-xs uppercase tracking-widest opacity-60">
                        Year of Creation
                      </p>
                      <p className="font-medium text-sm">{product.creationYear}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Ruler className="text-theme-accent opacity-70" size={20} />
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-60">Scale</p>
                    <p className="font-medium text-sm">
                      {labelFor(product.scaleBand, SCALE_BANDS)}
                    </p>
                  </div>
                </div>
              </div>

              {product.description && (
                <p className="text-sm opacity-80 leading-relaxed mb-8">{product.description}</p>
              )}

              <button
                onClick={() => {
                  onAddToCart(product);
                  onClose();
                }}
                className={`w-full py-4 px-8 uppercase tracking-widest text-sm font-medium transition-colors mb-6 shadow-lg ${
                  product.status !== 'live'
                    ? 'bg-gray-400 cursor-not-allowed opacity-70 text-white'
                    : 'bg-theme-accent hover:bg-theme-text text-white'
                }`}
                disabled={product.status !== 'live'}
              >
                {product.status !== 'live'
                  ? 'Sold Out'
                  : `Add to Cart — ${formatPaise(displayPrice)}`}
              </button>

              <div className="flex flex-col sm:flex-row gap-4 mb-12 border border-theme-border p-4 bg-theme-bg/30">
                <div className="flex items-start gap-3 flex-1">
                  <ShieldCheck className="text-theme-accent shrink-0" size={24} />
                  <div>
                    <h4 className="font-sans font-semibold text-xs uppercase tracking-widest mb-1">
                      Authenticity Guaranteed
                    </h4>
                    <p className="text-xs opacity-70 leading-relaxed">
                      Includes a digitally verifiable Certificate of Authenticity signed by the
                      artist.
                    </p>
                  </div>
                </div>
                <div className="hidden sm:block w-px bg-theme-border"></div>
                <div className="flex items-start gap-3 flex-1">
                  <Shield className="text-theme-accent shrink-0" size={24} />
                  <div>
                    <h4 className="font-sans font-semibold text-xs uppercase tracking-widest mb-1">
                      14-Day Free Returns
                    </h4>
                    <p className="text-xs opacity-70 leading-relaxed">
                      Love it or return it within 14 days for a full refund. We pay for return
                      shipping.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mb-12">
                <h3 className="font-sans font-semibold uppercase tracking-widest text-sm mb-6 border-b border-theme-border pb-2">
                  Customer Reviews
                </h3>
                <div className="space-y-6">
                  {reviews.length === 0 && <p className="text-sm opacity-60">No reviews yet.</p>}
                  {reviews.map((r) => (
                    <div key={r.id} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">{r.reviewerName}</span>
                        <span className="text-xs opacity-50">{r.createdAt?.slice(0, 10)}</span>
                      </div>
                      <div className="flex text-yellow-500">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            size={12}
                            fill={star <= r.stars ? 'currentColor' : 'none'}
                            className={star > r.stars ? 'text-theme-border' : ''}
                          />
                        ))}
                      </div>
                      <p className="text-sm opacity-80 mt-2">{r.comment}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-sans font-semibold uppercase tracking-widest text-sm mb-6 border-b border-theme-border pb-2">
                  Write a Review
                </h3>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      Rating
                    </label>
                    <div className="flex gap-1 cursor-pointer">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={24}
                          className={`transition-colors ${(hoveredStar || selectedStar) >= star ? 'text-yellow-500 fill-yellow-500' : 'text-theme-border'}`}
                          onMouseEnter={() => setHoveredStar(star)}
                          onMouseLeave={() => setHoveredStar(0)}
                          onClick={() => setSelectedStar(star)}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      Name
                    </label>
                    <input
                      type="text"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider mb-2 opacity-70">
                      Comment
                    </label>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={3}
                      className="w-full bg-transparent border border-theme-border p-3 text-sm focus:outline-none focus:border-theme-accent transition-colors resize-none"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bg-theme-text text-theme-bg px-6 py-3 text-xs uppercase tracking-widest hover:opacity-80 transition-opacity disabled:opacity-50"
                    >
                      {submitting ? 'Submitting...' : 'Submit Review'}
                    </button>
                    {pendingMsg && (
                      <span className="text-xs text-theme-accent font-medium animate-fade-in">
                        Review submitted! Awaiting artist approval.
                      </span>
                    )}
                  </div>
                </form>
              </div>
            </div>

            {/* Middle Right: Artist Profile & Trust Signals */}
            <div className="w-full lg:w-96 p-8 md:p-12 bg-theme-bg/50">
              <h3 className="font-sans font-semibold uppercase tracking-widest text-sm mb-8 border-b border-theme-border pb-2">
                About the Artist
              </h3>

              <div className="flex flex-col items-center text-center mb-8">
                <div className="w-24 h-24 rounded-full bg-theme-accent text-white flex items-center justify-center text-3xl font-display mb-4 shadow-md border-2 border-theme-border">
                  {sellerName.charAt(0)}
                </div>
                <h4 className="font-display text-2xl mb-1">{sellerName}</h4>
                <div className="flex items-center gap-4 mt-3">
                  <div className="flex items-center gap-1.5 bg-theme-accent/10 text-theme-accent px-3 py-1.5 rounded-full text-sm font-medium">
                    <Star size={14} fill="currentColor" /> {avgRating} Rating
                  </div>
                </div>
              </div>

              <div className="space-y-5 mb-10">
                <p className="text-sm opacity-70 leading-relaxed text-center">
                  {tier?.positioning ?? 'Original works'} ·{' '}
                  {labelFor(product.movementTag, MOVEMENT_TAGS)}
                </p>
              </div>

              <ShippingEstimator />

              <button className="w-full flex items-center justify-center gap-2 border border-theme-border py-3 text-xs uppercase tracking-widest hover:bg-theme-text hover:text-theme-bg transition-colors shadow-sm">
                <MessageCircle size={16} /> Message Artist
              </button>

              <button
                onClick={() => window.print()}
                className="w-full mt-3 flex items-center justify-center gap-2 border border-theme-border py-3 text-xs uppercase tracking-widest hover:bg-theme-text hover:text-theme-bg transition-colors shadow-sm"
              >
                <FileText size={16} /> Download Fact Sheet
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Print-only Fact Sheet */}
      <div className="hidden print:flex print:fixed print:inset-0 print:bg-white print:text-black print:z-[99999] print:p-8 flex-col">
        <div className="border-[6px] border-double border-gray-300 p-10 h-full flex flex-col relative">
          <div className="text-center mb-10">
            <h1 className="font-serif text-4xl uppercase tracking-widest mb-1 text-black">
              Fact Sheet
            </h1>
            <p className="text-xs uppercase tracking-widest text-gray-500">
              Creative Nook Verified Asset
            </p>
          </div>

          <div className="flex gap-10 mb-10">
            <div className="w-1/2 aspect-square">
              <img
                loading="lazy"
                decoding="async"
                src={product.imageUrl ?? ''}
                alt={product.title}
                className="w-full h-full object-cover border border-gray-200 shadow-sm"
              />
            </div>
            <div className="w-1/2 flex flex-col justify-center">
              <h2 className="font-serif text-4xl mb-3 text-black">{product.title}</h2>
              <p className="font-serif text-xl text-gray-600 mb-8 italic">by {sellerName}</p>

              <div className="space-y-6">
                <div>
                  <h3 className="text-[10px] uppercase tracking-widest text-gray-400 mb-1">
                    Medium
                  </h3>
                  <p className="text-lg text-black">{tier?.label ?? product.mediumTier}</p>
                </div>
                <div>
                  <h3 className="text-[10px] uppercase tracking-widest text-gray-400 mb-1">
                    Dimensions
                  </h3>
                  <p className="text-lg text-black">
                    {product.widthIn}" × {product.heightIn}"
                  </p>
                </div>
                <div>
                  <h3 className="text-[10px] uppercase tracking-widest text-gray-400 mb-1">
                    Authenticity Guarantee
                  </h3>
                  <p className="text-sm text-gray-700 leading-relaxed border-l-2 border-gray-300 pl-4 py-1">
                    Every artwork is meticulously vetted and includes a hand-signed Certificate of
                    Authenticity.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-auto border-t border-gray-200 pt-8 flex gap-6 items-center">
            <div className="w-16 h-16 rounded-full bg-gray-800 text-white flex items-center justify-center text-xl font-serif border border-gray-200">
              {sellerName.charAt(0)}
            </div>
            <div>
              <h3 className="text-[10px] uppercase tracking-widest text-gray-400 mb-1">
                About the Artist
              </h3>
              <p className="font-serif text-sm text-gray-700 leading-relaxed max-w-2xl">
                A verified artist on Creative Nook, renowned for exceptional quality, reliable
                shipping, and highly rated packaging.
              </p>
            </div>
          </div>
        </div>
      </div>

      {lightboxOpen && (
        <Lightbox
          image={product.imageUrl ?? '/creativenooklogo.svg'}
          alt={product.title}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}
