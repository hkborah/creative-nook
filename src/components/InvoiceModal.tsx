import { useModalA11y } from '../lib/use-modal-a11y';
import React from 'react';
import { X, Download } from 'lucide-react';
import { formatPaise } from '../../shared/pricing';
import type { Order } from '../lib/types';

interface InvoiceModalProps {
  order: Order;
  onClose: () => void;
}

/** GST tax invoice modal for an order. */
export default function InvoiceModal({ order, onClose }: InvoiceModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  const invoice = order.invoice ?? null;
  const sellerName = (order as Order & { sellerName?: string }).sellerName ?? 'Artist';
  const gstPct = (order.gstRateBps / 100).toFixed(order.gstRateBps % 100 === 0 ? 0 : 1);
  const invoiceNo =
    invoice?.invoiceNo ??
    `CN-INV-${order.createdAt?.slice(0, 4) ?? new Date().getFullYear()}-${String(order.id).padStart(5, '0')}`;
  const sellerOfRecord =
    invoice?.sellerOfRecord === 'cn'
      ? 'Creative Nook Marketplace (on behalf of GST-exempt artist)'
      : `${sellerName}`;
  const gstin = invoice?.sellerGstin ?? '-';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-2xl relative shadow-2xl rounded-sm animate-fade-in max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-theme-border sticky top-0 bg-theme-card z-10">
          <h2 className="font-display text-2xl">Tax Invoice</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 text-xs uppercase tracking-widest hover:border-theme-accent hover:text-theme-accent transition-colors"
            >
              <Download size={14} /> Download PDF
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-theme-border rounded-full transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="p-6 md:p-10">
          <div className="flex justify-between items-start mb-8">
            <div>
              <h3 className="font-display text-2xl mb-1">Creative Nook</h3>
              <p className="text-xs opacity-70">
                124 Art District, Sector 4, Bengaluru, Karnataka 560001, India
              </p>
              <p className="text-xs opacity-70">
                support@creativenook.com · GSTIN: 29GGGGG1314R9Z6
              </p>
            </div>
            <div className="text-right">
              <span className="inline-block border border-theme-accent text-theme-accent px-3 py-1 text-[10px] font-bold uppercase tracking-widest mb-2">
                Tax Invoice
              </span>
              <p className="font-mono text-sm">{invoiceNo}</p>
              <p className="text-xs opacity-60">{order.createdAt?.slice(0, 10)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 mb-8 text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">Sold By</p>
              <p className="font-medium">{sellerOfRecord}</p>
              <p className="text-xs opacity-70">GSTIN: {gstin}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">Billed To</p>
              <p className="font-medium">{order.shippingName ?? 'Creative Nook Collector'}</p>
              <p className="text-xs opacity-70">
                {order.shippingAddress}, {order.shippingCity}, {order.shippingState}{' '}
                {order.shippingPincode}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs mb-8 border border-theme-border p-4">
            <div>
              <p className="uppercase tracking-widest opacity-50 mb-1">Order No</p>
              <p className="font-mono">{order.orderNo}</p>
            </div>
            <div>
              <p className="uppercase tracking-widest opacity-50 mb-1">Payment</p>
              <p>Razorpay (Verified)</p>
            </div>
            <div>
              <p className="uppercase tracking-widest opacity-50 mb-1">Place of Supply</p>
              <p>{order.shippingState ?? 'Karnataka'}</p>
            </div>
            <div>
              <p className="uppercase tracking-widest opacity-50 mb-1">Tracker</p>
              <p className="font-mono">{order.trackingNumber ?? order.awb ?? '-'}</p>
            </div>
          </div>

          {/* Line items */}
          <table className="w-full text-sm mb-6">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-widest opacity-60 border-b border-theme-border">
                <th className="py-2 pr-2">Description</th>
                <th className="py-2 pr-2">HSN</th>
                <th className="py-2 pr-2 text-right">Qty</th>
                <th className="py-2 pr-2 text-right">Rate</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-theme-border/50">
                <td className="py-3 pr-2">
                  {order.artworkTitle} ({order.artworkDimensions})
                </td>
                <td className="py-3 pr-2">9701</td>
                <td className="py-3 pr-2 text-right">1</td>
                <td className="py-3 pr-2 text-right">{formatPaise(order.preGstPrice)}</td>
                <td className="py-3 text-right">{formatPaise(order.preGstPrice)}</td>
              </tr>
            </tbody>
          </table>

          <div className="flex justify-end mb-8">
            <div className="w-full sm:w-80 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="opacity-70">Taxable Value</span>
                <span>{formatPaise(order.preGstPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">IGST ({gstPct}%)</span>
                <span>{formatPaise(order.gstAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-theme-border pt-2 font-semibold">
                <span className="uppercase tracking-widest text-xs">Invoice Total</span>
                <span>{formatPaise(order.customerTotal)}</span>
              </div>
            </div>
          </div>

          <div className="border-t border-theme-border pt-6 flex justify-between items-end">
            <p className="text-[11px] opacity-50 max-w-md leading-relaxed">
              This is a computer-generated tax invoice. Returns accepted within 7 days of delivery
              per Creative Nook's return policy. Place of supply determined by shipping state.
            </p>
            <div className="text-center">
              <div className="w-44 border-t border-theme-text/60 pt-1 text-[10px] uppercase tracking-widest opacity-60">
                Authorized Signatory
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
