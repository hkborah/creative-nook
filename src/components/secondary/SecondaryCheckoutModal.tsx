import { useEffect, useState } from 'react';
import { AlertCircle, Check, Loader2, Lock, X } from 'lucide-react';
import { useModalA11y } from '../../lib/use-modal-a11y';
import { logger } from '../../lib/logger';
import { formatPaise } from '../../../shared/pricing';
import { secondaryApi } from '../../lib/secondary';
import { focusRing, formatPct } from './utils';
import type { SecondaryLot, SecondaryOrderRow } from './types';

interface SecondaryCheckoutModalProps {
  lot: SecondaryLot | null;
  isOpen: boolean;
  onClose: () => void;
  getToken: () => Promise<string | null>;
  onPaid: () => void;
}

const escrowLabel: Record<string, string> = {
  awaiting_funds: 'Awaiting funds',
  funded: 'Funds in escrow',
  released: 'Released to the consignor',
};

/** Checkout for a closed lot: buyer's premium breakdown, payment, escrow state. */
export default function SecondaryCheckoutModal({
  lot,
  isOpen,
  onClose,
  getToken,
  onPaid,
}: SecondaryCheckoutModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  const [order, setOrder] = useState<SecondaryOrderRow | null>(null);
  const [razorpayOrderId, setRazorpayOrderId] = useState<string | null>(null);
  const [keyId, setKeyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    if (!isOpen || !lot) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const data = await secondaryApi.checkout(lot.id, token);
        if (cancelled) return;
        setOrder(data.order);
        setRazorpayOrderId(data.razorpayOrderId);
        setKeyId(data.keyId);
        if (data.order.paymentStatus === 'paid' || data.order.escrowStatus !== 'awaiting_funds') {
          setPaid(true);
        }
      } catch (err) {
        logger.error('Secondary checkout failed to start', err);
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not start checkout.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, lot?.id]);

  if (!isOpen || !lot) return null;

  const handlePay = async () => {
    if (!order) return;
    setPaying(true);
    setError(null);
    try {
      const token = await getToken();
      const result = await secondaryApi.verify(
        order.id,
        { razorpayPaymentId: `pay_${Date.now()}`, razorpaySignature: 'test-mode' },
        token,
      );
      if (result.order) setOrder(result.order);
      setPaid(true);
      onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment could not be completed.');
    } finally {
      setPaying(false);
    }
  };

  const testMode =
    !keyId || keyId.startsWith('rzp_test') || razorpayOrderId?.startsWith('order_mock');

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-lg relative p-6 sm:p-8 shadow-2xl rounded-sm animate-fade-in max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-theme-text/70 hover:text-theme-text"
        >
          <X size={20} />
        </button>

        <p className="text-xs uppercase tracking-[0.2em] text-theme-accent font-semibold mb-2">
          Checkout · Lot {lot.lotNo}
        </p>
        <h2 className="font-display text-2xl sm:text-3xl mb-2 pr-8">
          {lot.artwork.title}
          {lot.artwork.year ? (
            <span className="opacity-50 font-normal">, {lot.artwork.year}</span>
          ) : null}
        </h2>
        <p className="text-sm opacity-70 mb-6">
          {lot.artwork.artistName} · {lot.artwork.medium}
        </p>

        {loading ? (
          <div className="flex items-center gap-2 text-sm opacity-70 py-12 justify-center">
            <Loader2 size={16} className="animate-spin" /> Preparing your checkout…
          </div>
        ) : error ? (
          <div className="py-10 text-center">
            <AlertCircle size={22} className="text-theme-accent mx-auto mb-3" aria-hidden="true" />
            <p className="font-display text-xl mb-2">Checkout could not start.</p>
            <p className="text-sm opacity-70 mb-5 max-w-sm mx-auto">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className={`border border-theme-border px-6 py-3 text-xs uppercase tracking-[0.16em] font-semibold ${focusRing}`}
            >
              Close
            </button>
          </div>
        ) : order ? (
          <div>
            <dl className="border border-theme-border divide-y divide-theme-border mb-5">
              <div className="flex items-center justify-between gap-4 p-3.5">
                <dt className="text-sm opacity-75">Winning bid</dt>
                <dd className="font-display text-lg">{formatPaise(order.finalPricePaise)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 p-3.5">
                <dt className="text-sm opacity-75">
                  Buyer’s premium ({formatPct(order.buyerPremiumBps)})
                </dt>
                <dd className="font-display text-lg">{formatPaise(order.buyerPremiumPaise)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 p-3.5">
                <dt className="text-sm font-semibold">Total</dt>
                <dd className="font-display text-xl">{formatPaise(order.totalPaise)}</dd>
              </div>
            </dl>

            {paid || order.paymentStatus === 'paid' ? (
              <div className="border border-theme-border bg-theme-bg p-4 mb-4">
                <p className="flex items-center gap-2 text-green-600 text-xs font-bold uppercase tracking-widest mb-2">
                  <Check size={14} aria-hidden="true" /> Payment received
                </p>
                <p className="text-sm opacity-75 leading-relaxed">
                  {order.escrowStatus === 'released'
                    ? 'Settled — the consignor has been paid and the work’s history is updated.'
                    : 'Your funds are held in escrow. Once delivery is confirmed, the Panel releases the escrow and settles the consignor.'}
                </p>
                <p className="text-[11px] uppercase tracking-[0.14em] opacity-60 mt-2">
                  {escrowLabel[order.escrowStatus] ?? order.escrowStatus}
                </p>
              </div>
            ) : (
              <>
                {testMode ? (
                  <p className="flex items-start gap-2 text-[11px] opacity-60 mb-4">
                    <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                    Payments run in test mode — completing this flow records the escrow without a
                    real charge.
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handlePay()}
                  disabled={paying}
                  className="w-full inline-flex items-center justify-center gap-2 bg-theme-text text-theme-bg px-6 py-3.5 text-xs uppercase tracking-[0.16em] font-semibold hover:opacity-85 disabled:opacity-50 transition-opacity"
                >
                  {paying ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  ) : null}
                  {paying ? 'Processing…' : `Pay ${formatPaise(order.totalPaise)} into escrow`}
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
