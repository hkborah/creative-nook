import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Quote, ArrowRight } from 'lucide-react';
import type { Artwork } from '../lib/types';

const CURATED_QUOTES = [
  {
    quote:
      "A masterful study in tension and release. The artist's use of negative space forces the viewer to confront the quiet moments between the chaos.",
    curator: 'Isabella Vance, Head Curator',
  },
  {
    quote:
      'Captured with haunting precision — this work carries the pulse of the contemporary moment with visceral intensity.',
    curator: 'Marcus Thorne, Contemporary Arts',
  },
  {
    quote:
      'An exquisite dance of shadow and form. The delicate linework creates a dreamscape that feels both timeless and fiercely modern.',
    curator: 'Elena Rostova, Guest Curator',
  },
];

interface CuratorsPickProps {
  artworks: Artwork[];
  onProductClick: (product: Artwork) => void;
}

/** Curator's Pick section highlighting selected artworks. */
export default function CuratorsPick({ artworks, onProductClick }: CuratorsPickProps) {
  const picks = useMemo(() => artworks.slice(0, 3), [artworks]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (picks.length === 0) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % picks.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [picks.length]);

  useEffect(() => {
    setCurrentIndex(0);
  }, [picks.length]);

  if (picks.length === 0) return null;

  const handlePrevious = () => {
    setCurrentIndex((prev) => (prev === 0 ? picks.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % picks.length);
  };

  const product = picks[currentIndex];
  const currentPick = CURATED_QUOTES[currentIndex % CURATED_QUOTES.length];

  return (
    <section className="bg-theme-card py-24 border-b border-theme-border overflow-hidden transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex items-center gap-4 mb-12">
          <div className="h-px bg-theme-border flex-1"></div>
          <h2 className="font-serif text-3xl italic text-theme-text/80">Curator's Pick</h2>
          <div className="h-px bg-theme-border flex-1"></div>
        </div>

        <div className="relative group">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 border border-theme-border bg-theme-bg shadow-lg">
            {/* Image Side */}
            <div
              className="relative aspect-square lg:aspect-auto lg:h-[600px] overflow-hidden cursor-pointer"
              onClick={() => onProductClick(product)}
            >
              <img
                loading="lazy"
                decoding="async"
                src={product.imageUrl ?? '/creativenooklogo.svg'}
                alt={`"${product.title}", an original artwork on Creative Nook.`}
                className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors duration-500"></div>
            </div>

            {/* Content Side */}
            <div className="flex flex-col justify-center p-10 lg:p-16 relative">
              <Quote className="text-theme-accent/20 absolute top-10 left-10 w-24 h-24 rotate-180" />

              <div className="relative z-10">
                <p className="font-serif text-xl lg:text-2xl leading-relaxed mb-8 italic text-theme-text/90">
                  "{currentPick.quote}"
                </p>
                <div className="mb-12">
                  <p className="text-xs uppercase tracking-widest text-theme-accent font-semibold mb-1">
                    {currentPick.curator}
                  </p>
                </div>

                <div className="pt-8 border-t border-theme-border">
                  <h3 className="font-display text-3xl mb-2">{product.title}</h3>
                  <p className="text-sm opacity-70 uppercase tracking-widest mb-6">
                    by {product.sellerName ?? 'Artist'}
                  </p>

                  <button
                    onClick={() => onProductClick(product)}
                    className="flex items-center gap-3 text-sm font-semibold uppercase tracking-widest hover:text-theme-accent transition-colors"
                  >
                    View Artwork <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Controls */}
          <button
            onClick={handlePrevious}
            className="absolute left-4 top-1/2 -translate-y-1/2 bg-theme-bg/80 backdrop-blur-md p-3 rounded-full border border-theme-border shadow-sm hover:bg-theme-accent hover:text-white transition-colors lg:-left-6 opacity-0 group-hover:opacity-100"
          >
            <ChevronLeft size={20} />
          </button>

          <button
            onClick={handleNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 bg-theme-bg/80 backdrop-blur-md p-3 rounded-full border border-theme-border shadow-sm hover:bg-theme-accent hover:text-white transition-colors lg:-right-6 opacity-0 group-hover:opacity-100"
          >
            <ChevronRight size={20} />
          </button>

          {/* Indicators */}
          <div className="flex justify-center gap-2 mt-8">
            {picks.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentIndex(idx)}
                className={`h-1.5 transition-all duration-300 rounded-full ${currentIndex === idx ? 'w-8 bg-theme-accent' : 'w-2 bg-theme-border'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
