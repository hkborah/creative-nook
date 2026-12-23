import { useModalA11y } from '../lib/use-modal-a11y';
import React from 'react';
import { X, ShoppingBag, CreditCard } from 'lucide-react';
import { formatPaise } from '../../shared/pricing';
import type { Artwork } from '../lib/types';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: Artwork[];
  removeItem: (id: number) => void;
  onCheckout: () => void;
}

/** Slide-over cart drawer listing selected artworks with totals. */
export default function CartDrawer({
  isOpen,
  onClose,
  items,
  removeItem,
  onCheckout,
}: CartDrawerProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.preGstPrice, 0);

  return (
    <>
      <div className="fixed inset-0 z-[150] bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="fixed inset-y-0 right-0 z-[160] w-full max-w-md bg-theme-bg border-l border-theme-border flex flex-col shadow-2xl animate-slide-in-right"
      >
        <div className="flex items-center justify-between p-6 border-b border-theme-border">
          <h2 className="font-display text-2xl flex items-center gap-2">
            <ShoppingBag size={24} /> Cart
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-theme-border rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center opacity-50 space-y-4">
              <ShoppingBag size={48} strokeWidth={1} />
              <p>Your cart is empty.</p>
              <button
                onClick={onClose}
                className="text-theme-accent border-b border-theme-accent pb-1 hover:text-theme-text transition-colors uppercase tracking-widest text-xs mt-4"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex gap-4 pb-6 border-b border-theme-border last:border-0"
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={item.imageUrl ?? '/creativenooklogo.svg'}
                  alt={item.title}
                  className="w-24 h-24 object-cover border border-theme-border"
                />
                <div className="flex-1 flex flex-col">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-display text-lg leading-tight">{item.title}</h3>
                      <p className="text-xs opacity-70 mt-1">
                        {item.mediumSubvariant ?? item.mediumTier}
                      </p>
                      <p className="text-xs text-theme-accent mt-1">Free shipping</p>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-xs opacity-50 hover:opacity-100 transition-opacity"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="mt-auto flex items-center justify-between">
                    <span className="text-xs uppercase tracking-widest opacity-60">
                      1 of 1 original
                    </span>
                    <span className="font-medium">{formatPaise(item.preGstPrice)}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 border-t border-theme-border bg-theme-card">
            <div className="flex justify-between items-center mb-6">
              <span className="uppercase tracking-widest text-sm opacity-70">Subtotal</span>
              <span className="font-display text-2xl font-semibold">{formatPaise(subtotal)}</span>
            </div>
            <p className="text-xs opacity-60 text-center mb-4">
              GST calculated at checkout. Shipping is complimentary.
            </p>
            <button
              onClick={onCheckout}
              className="w-full bg-theme-text text-theme-bg py-4 flex items-center justify-center gap-2 text-sm uppercase tracking-widest hover:opacity-90 transition-opacity"
            >
              <CreditCard size={18} /> Complete Secure Checkout
            </button>
          </div>
        )}
      </div>
    </>
  );
}
