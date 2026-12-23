import { useModalA11y } from '../lib/use-modal-a11y';
import React, { useEffect, useRef, useState } from 'react';
import { X, Truck, CreditCard, ShieldCheck, Check } from 'lucide-react';
import { formatPaise } from '../../shared/pricing';
import type { Artwork } from '../lib/types';
import { api } from '../lib/api';
import { logger } from '../lib/logger';

interface RazorpayPaymentSuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RazorpayFailure {
  error?: { description?: string };
}
interface RazorpayInstance {
  on(event: 'payment.failed', handler: (response: RazorpayFailure) => void): void;
  open(): void;
}
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: Artwork[];
  getToken: () => Promise<string | null>;
  userEmail: string;
  userName: string;
  onSuccess: () => void;
}

function loadScript(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/** Checkout modal: shipping form, Razorpay payment and verification. */
export default function CheckoutModal({
  isOpen,
  onClose,
  cartItems,
  getToken,
  userEmail,
  userName,
  onSuccess,
}: CheckoutModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [formData, setFormData] = useState({
    name: userName || userEmail.split('@')[0] || '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zip: '',
  });
  const [paying, setPaying] = useState(false);
  const [success, setSuccess] = useState(false);
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  useEffect(() => {
    if (isOpen) idempotencyKey.current = crypto.randomUUID();
  }, [isOpen]);

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const subtotal = cartItems.reduce((sum, item) => sum + item.preGstPrice, 0);
  const gstAmount = cartItems.reduce((sum, item) => sum + item.gstAmount, 0);
  const total = subtotal + gstAmount;
  const gstPct =
    cartItems.length > 0
      ? (cartItems[0].gstRateBps / 100).toFixed(cartItems[0].gstRateBps % 100 === 0 ? 0 : 1)
      : '12';

  const continueToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setStep(2);
  };

  const handlePay = async () => {
    setPaying(true);
    try {
      const token = await getToken();
      const rzp = await api.post<{
        razorpayOrderId: string;
        keyId: string;
        amount: number;
        currency: string;
      }>(
        '/api/razorpay/order',
        {
          artworkIds: cartItems.map((i) => i.id),
          deliveryPincode: formData.zip,
          shipping: {
            name: formData.name,
            phone: formData.phone,
            address: formData.address,
            city: formData.city,
            state: formData.state,
            pincode: formData.zip,
          },
        },
        token,
        { 'Idempotency-Key': idempotencyKey.current },
      );

      const scriptLoaded = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!scriptLoaded) {
        alert('Razorpay SDK failed to load. Are you online?');
        return;
      }

      const options = {
        key: rzp.keyId,
        amount: rzp.amount,
        currency: rzp.currency,
        name: 'Creative Nook',
        description: 'Purchase from Creative Nook',
        order_id: rzp.razorpayOrderId,
        handler: async function (response: RazorpayPaymentSuccess) {
          try {
            await api.post(
              '/api/razorpay/verify',
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              token,
            );
            setSuccess(true);
            setTimeout(onSuccess, 1600);
          } catch (err) {
            logger.error('Payment verification failed', err);
            alert('Error verifying payment. Please contact support with your payment reference.');
          }
        },
        prefill: {
          name: userName || 'Collector',
          email: userEmail || '',
        },
        theme: {
          color: '#1a1a1a',
        },
      };

      const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!RazorpayCtor) {
        alert('Razorpay SDK failed to load. Are you online?');
        return;
      }
      const rzpInstance = new RazorpayCtor(options);
      rzpInstance.on('payment.failed', (response) => {
        alert(`Payment failed: ${response.error?.description ?? 'Unknown error'}`);
      });
      rzpInstance.open();
    } catch (err) {
      logger.error('Checkout error', err);
      alert(`Checkout Error: ${err instanceof Error ? err.message : 'Something went wrong'}`);
    } finally {
      setPaying(false);
    }
  };

  if (success) {
    return (
      <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="bg-theme-card border border-theme-border w-full max-w-md relative p-8 shadow-2xl rounded-sm text-center animate-fade-in">
          <div className="w-16 h-16 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check size={32} />
          </div>
          <h2 className="font-display text-3xl mb-4">Payment Successful</h2>
          <p className="text-sm opacity-80 mb-6 leading-relaxed">
            Your artwork is being prepared for dispatch. A GST invoice and Certificate of
            Authenticity have been generated in My Collection.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-4xl relative shadow-2xl animate-fade-in rounded-sm flex flex-col md:flex-row overflow-hidden my-auto max-h-[90vh]">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 text-theme-text/70 hover:text-theme-text transition-colors bg-theme-bg/50 p-1 rounded-full backdrop-blur-md"
        >
          <X size={20} />
        </button>

        {/* Left Side: Form */}
        <div className="flex-1 p-8 md:p-12 overflow-y-auto">
          <h2 className="font-display text-3xl mb-2">Secure Checkout</h2>

          {/* Progress Indicator */}
          <div className="flex items-center gap-2 mb-8 text-xs font-semibold uppercase tracking-widest opacity-70">
            <span className={step >= 1 ? 'text-theme-accent' : ''}>1. Shipping</span>
            <span className="opacity-50">---</span>
            <span className={step >= 2 ? 'text-theme-accent' : ''}>2. Payment</span>
          </div>

          {step === 1 ? (
            <form onSubmit={continueToPayment} className="space-y-4 animate-fade-in">
              <h3 className="font-sans font-semibold text-sm uppercase tracking-widest mb-4">
                Shipping Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs uppercase tracking-wider mb-1 opacity-70">
                    Full Name *
                  </label>
                  <input
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs uppercase tracking-wider mb-1 opacity-70">
                    Phone Number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                    placeholder="For delivery updates"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs uppercase tracking-wider mb-1 opacity-70">
                    Street Address *
                  </label>
                  <input
                    required
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider mb-1 opacity-70">
                    City *
                  </label>
                  <input
                    required
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider mb-1 opacity-70">
                    State *
                  </label>
                  <input
                    required
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs uppercase tracking-wider mb-1 opacity-70">
                    ZIP / Postal Code *
                  </label>
                  <input
                    required
                    value={formData.zip}
                    onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                    className="w-full bg-transparent border border-theme-border p-3 text-sm focus:border-theme-accent focus:outline-none transition-colors"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full mt-6 bg-theme-text text-theme-bg py-4 text-sm uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
              >
                Continue to Payment
              </button>
            </form>
          ) : (
            <div className="animate-fade-in space-y-6">
              <div className="border border-theme-border p-4 bg-theme-bg">
                <div className="flex justify-between items-center mb-2">
                  <h3 className="font-sans font-semibold text-sm uppercase tracking-widest">
                    Shipping To
                  </h3>
                  <button
                    onClick={() => setStep(1)}
                    className="text-xs text-theme-accent hover:underline uppercase tracking-widest"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm opacity-80">{formData.name}</p>
                <p className="text-sm opacity-80">{formData.address}</p>
                <p className="text-sm opacity-80">
                  {formData.city}, {formData.state} {formData.zip}
                </p>
                <p className="text-sm opacity-80 mt-1">{formData.phone}</p>
              </div>

              <div className="flex items-start gap-3 bg-theme-accent/10 p-4 border border-theme-accent/20">
                <Truck className="text-theme-accent shrink-0" size={20} />
                <div>
                  <h4 className="text-sm font-semibold text-theme-accent uppercase tracking-widest mb-1">
                    Complimentary Shipping via Shiprocket
                  </h4>
                  <p className="text-xs opacity-80">
                    Dispatch is picked up from the artist's studio and delivered to your address —
                    covered by Creative Nook.
                  </p>
                </div>
              </div>

              <button
                onClick={handlePay}
                disabled={paying}
                className="w-full bg-theme-accent text-white py-4 flex items-center justify-center gap-2 text-sm uppercase tracking-widest font-semibold hover:bg-theme-text hover:text-theme-bg transition-colors shadow-lg disabled:opacity-50"
              >
                <CreditCard size={18} />{' '}
                {paying ? 'Processing...' : `Pay ${formatPaise(total)} via Razorpay`}
              </button>

              <div className="flex items-center justify-center gap-2 text-xs opacity-60">
                <ShieldCheck size={14} /> 100% Secure Encrypted Payment
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Order Summary */}
        <div className="w-full md:w-80 bg-theme-bg p-8 border-t md:border-t-0 md:border-l border-theme-border flex flex-col">
          <h3 className="font-sans font-semibold text-sm uppercase tracking-widest mb-6">
            Order Summary
          </h3>
          <div className="flex-1 overflow-y-auto space-y-4 pr-2 mb-6">
            {cartItems.map((item) => (
              <div key={item.id} className="flex gap-3">
                <div className="w-16 h-16 shrink-0 bg-theme-card border border-theme-border overflow-hidden">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={item.imageUrl ?? '/creativenooklogo.svg'}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium line-clamp-1">{item.title}</p>
                  <p className="text-xs opacity-70">1 of 1 original</p>
                </div>
                <span className="text-sm">{formatPaise(item.preGstPrice)}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-theme-border pt-4 space-y-3">
            <div className="flex justify-between text-sm opacity-80">
              <span>Price</span>
              <span>{formatPaise(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm opacity-80">
              <span>GST ({gstPct}%)</span>
              <span>{formatPaise(gstAmount)}</span>
            </div>
            <div className="flex justify-between text-sm opacity-80">
              <span>Shipping</span>
              <span className="text-theme-accent">Complimentary</span>
            </div>
            <div className="flex justify-between text-lg font-semibold pt-2 border-t border-theme-border">
              <span>Final Total</span>
              <span>{formatPaise(total)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
