import type { DB, Env } from '../db/client';
import * as artworksRepo from '../data/repositories/artworks-repository';
import * as sellersRepo from '../data/repositories/sellers-repository';
import * as ordersRepo from '../data/repositories/orders-repository';
import * as settingsRepo from '../data/repositories/settings-repository';
import * as idempotencyRepo from '../data/repositories/idempotency-repository';
import { computePayout, computePricing } from '../../../shared/pricing';
import { createRazorpayOrder, verifyRazorpaySignature } from '../services/razorpay';
import { createShiprocketOrder, estimateShipping, requestPickup } from '../services/shiprocket';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../core/errors';
import { logger } from '../core/logger';

const GATEWAY_FEE_BPS = 200; // 2% Razorpay collection fee, absorbed by CN
const IDEMPOTENCY_SCOPE = 'razorpay:order';

export interface PricingPreviewInput {
  expectedEarnings: number;
  roundTo100?: boolean;
}

export interface QuoteInput {
  artworkId: number;
  deliveryPincode?: string;
  quantity?: number;
}

export interface ShippingAddressInput {
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export interface RazorpayOrderInput {
  artworkIds: number[];
  deliveryPincode?: string;
  shipping: ShippingAddressInput;
}

export interface RazorpayOrderResponse {
  orderNos: string[];
  orderIds: number[];
  razorpayOrderId: string;
  keyId: string;
  amount: number;
  currency: string;
  pricing: Array<{
    artworkId: number;
    title: string;
    preGstPrice: number;
    gstAmount: number;
    customerTotal: number;
  }>;
}

export interface VerifyPaymentInput {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayEvent {
  event?: string;
  payload?: {
    payment?: { entity?: { order_id?: string; id?: string } };
    order?: { entity?: { id?: string; status?: string } };
  };
}

export interface ShippingWebhookInput {
  awb: string;
  current_status?: number;
  courier_name?: string;
}

/** Live pricing preview for the seller's earnings calculator. */
export async function pricingPreview(db: DB, env: Env, input: PricingPreviewInput) {
  const settings = await settingsRepo.readSettings(db, env);
  const E = Math.round(input.expectedEarnings);
  const pricing = computePricing(E, settings, input.roundTo100 ?? true);
  const payout = computePayout(pricing.expectedEarnings, pricing.preGstPrice, settings);
  return { settings, pricing, payout };
}

/** Server-recomputed quote for one artwork + Shiprocket estimate. */
export async function getQuote(db: DB, env: Env, input: QuoteInput) {
  const settings = await settingsRepo.readSettings(db, env);
  const art = await artworksRepo.findArtworkById(db, input.artworkId);
  if (!art || art.status !== 'live') {
    throw new NotFoundError('Artwork unavailable', 'ARTWORK_UNAVAILABLE');
  }
  const pricing = computePricing(art.priceExpected, settings, art.roundEnabled);
  const seller = await sellersRepo.findSellerByUserId(db, art.sellerId);
  const pickup = seller?.pickupPincode || '110001';
  const estimate = await estimateShipping(
    env,
    pickup,
    input.deliveryPincode || '110001',
    art.weightKg,
  );
  return {
    artwork: { id: art.id, title: art.title, imageUrl: art.imageUrl, sku: art.sku },
    pricing,
    shipping: {
      rate: estimate.rate,
      estimatedDate: estimate.estimatedDate,
      courier: estimate.courier,
      paidBy: 'cn',
    },
  };
}

/**
 * Create pending orders + ONE Razorpay order for the whole cart. Supports an
 * optional `Idempotency-Key`: replaying the same key for the same user returns
 * the stored result instead of creating duplicate orders.
 */
export async function createOrder(
  db: DB,
  env: Env,
  buyerId: string,
  input: RazorpayOrderInput,
  idempotencyKey?: string,
): Promise<RazorpayOrderResponse> {
  if (idempotencyKey) {
    const cached = await idempotencyRepo.findIdempotentResponse(
      db,
      idempotencyKey,
      buyerId,
      IDEMPOTENCY_SCOPE,
    );
    if (cached) return JSON.parse(cached) as RazorpayOrderResponse;
  }

  const ids = [...new Set(input.artworkIds)];
  if (!ids.length) throw new ValidationError('No artworks selected', 'NO_ARTWORKS_SELECTED');

  const picked = await artworksRepo.findArtworksByIds(db, ids);
  if (picked.length !== ids.length) {
    throw new NotFoundError('One or more artworks are unavailable', 'ARTWORKS_UNAVAILABLE');
  }
  if (picked.some((a) => a.status !== 'live')) {
    throw new ConflictError('One or more artworks are no longer live', 'ARTWORKS_UNAVAILABLE');
  }
  if (picked.some((a) => a.sellerId === buyerId)) {
    throw new ValidationError('You cannot buy your own artwork', 'CANNOT_BUY_OWN_ARTWORK');
  }

  const totalPaise = picked.reduce((sum, a) => sum + a.customerTotal, 0);
  const rzp = await createRazorpayOrder(env, totalPaise, `rcpt_${Date.now()}`);
  const orderNo = `CN-ORD-${Date.now().toString(36).toUpperCase()}${Math.floor(
    Math.random() * 36 * 36,
  )
    .toString(36)
    .toUpperCase()}`;

  // One SQL statement inserts every pending order (atomic).
  const created = await ordersRepo.insertOrdersBatch(
    db,
    picked.map((art) => ({
      orderNo,
      artworkId: art.id,
      buyerId,
      sellerId: art.sellerId,
      quantity: 1,
      artworkTitle: art.title,
      artworkImage: art.imageUrl,
      artworkMediumTier: art.mediumTier,
      artworkDimensions: `${art.widthIn}"×${art.heightIn}"`,
      priceExpected: art.priceExpected,
      preGstPrice: art.preGstPrice,
      gstRateBps: art.gstRateBps,
      gstAmount: art.gstAmount,
      customerTotal: art.customerTotal,
      gatewayFee: Math.round((art.customerTotal * GATEWAY_FEE_BPS) / 10000),
      shippingCost: 0,
      paymentStatus: 'pending',
      razorpayOrderId: rzp.id,
      shippingName: input.shipping.name,
      shippingPhone: input.shipping.phone,
      shippingAddress: input.shipping.address,
      shippingCity: input.shipping.city,
      shippingState: input.shipping.state,
      shippingPincode: input.shipping.pincode,
      status: 'ordered',
    })),
  );

  const response: RazorpayOrderResponse = {
    orderNos: [orderNo],
    orderIds: created.map((o) => o.id),
    razorpayOrderId: rzp.id,
    keyId: rzp.key_id,
    amount: totalPaise,
    currency: 'INR',
    pricing: picked.map((a) => ({
      artworkId: a.id,
      title: a.title,
      preGstPrice: a.preGstPrice,
      gstAmount: a.gstAmount,
      customerTotal: a.customerTotal,
    })),
  };

  if (idempotencyKey) {
    await idempotencyRepo.saveIdempotentResponse(
      db,
      idempotencyKey,
      buyerId,
      IDEMPOTENCY_SCOPE,
      JSON.stringify(response),
    );
  }
  return response;
}

/**
 * Finalize an order once payment is confirmed: mark paid, flip artwork to sold,
 * insert GST invoice + held payout in one atomic D1 batch, then dispatch via
 * Shiprocket. Idempotent.
 */
export async function finalizeOrder(
  db: DB,
  env: Env,
  order: ordersRepo.OrderRow,
  paymentId: string,
): Promise<void> {
  if (order.paymentStatus === 'paid') return;

  const settings = await settingsRepo.readSettings(db, env);
  const payout = computePayout(order.priceExpected, order.preGstPrice, settings);
  const seller = await sellersRepo.findSellerByUserId(db, order.sellerId);
  const art = await artworksRepo.findArtworkById(db, order.artworkId);

  // CN absorbs the Shiprocket rate - record the actual cost on the order.
  let shippingCost = order.shippingCost;
  try {
    const estimate = await estimateShipping(
      env,
      seller?.pickupPincode || '110001',
      order.shippingPincode || '110001',
      art?.weightKg ?? 5,
    );
    shippingCost = Math.round(estimate.rate * 100);
  } catch (err) {
    logger.warn('Shipping estimate failed; keeping order shipping cost', {
      orderId: order.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // GST invoice number (atomic per-financial-year sequence - race safe).
  const fy = new Date().getFullYear();
  const seq = await ordersRepo.nextInvoiceSequence(db, fy);
  const invoiceNo = `CN-INV-${fy}-${String(seq).padStart(5, '0')}`;
  const lineItems = [
    {
      description: `${order.artworkTitle} (${order.artworkDimensions})`,
      hsn: '9701',
      qty: 1,
      unitRatePaise: order.preGstPrice,
      gstRateBps: order.gstRateBps,
      taxablePaise: order.preGstPrice,
      gstPaise: order.gstAmount,
      totalPaise: order.customerTotal,
    },
  ];

  await ordersRepo.applyOrderPaidBatch(db, {
    orderId: order.id,
    artworkId: order.artworkId,
    paymentId,
    shippingCost,
    updatedAt: new Date().toISOString(),
    invoice: {
      invoiceNo,
      orderId: order.id,
      sellerId: order.sellerId,
      sellerOfRecord: seller?.hasGst ? 'seller' : 'cn',
      sellerGstin: seller?.hasGst ? seller.gstNumber : null,
      buyerName: order.shippingName,
      placeOfSupply: order.shippingState ?? 'Karnataka (29)',
      lineItems: JSON.stringify(lineItems),
      taxableValue: order.preGstPrice,
      gstAmount: order.gstAmount,
      total: order.customerTotal,
    },
    payout: {
      orderId: order.id,
      sellerId: order.sellerId,
      grossSale: payout.grossSale,
      cnCommission: payout.cnCommission,
      gatewayFee: order.gatewayFee,
      shippingCost,
      tdsAmount: payout.tdsAmount,
      tcsAmount: payout.tcsAmount,
      netPayout: payout.netPayout,
      status: 'held',
    },
  });

  // Dispatch via Shiprocket (pickup from the artist's registered location).
  try {
    const sr = await createShiprocketOrder(env, {
      order_id: order.orderNo,
      order_date: new Date().toISOString().slice(0, 10),
      billing_customer_name: order.shippingName,
      billing_address: order.shippingAddress,
      billing_city: order.shippingCity,
      billing_pincode: order.shippingPincode,
      billing_state: order.shippingState,
      billing_country: 'India',
      billing_email: '',
      billing_phone: order.shippingPhone,
      shipping_is_billing: true,
      order_items: [
        {
          name: order.artworkTitle,
          sku: order.orderNo,
          units: 1,
          selling_price: order.preGstPrice / 100,
        },
      ],
      payment_method: 'Prepaid',
      sub_total: order.customerTotal / 100,
      length: 30,
      breadth: 30,
      height: 10,
      weight: 5,
    });
    await ordersRepo.updateOrder(db, order.id, {
      shiprocketOrderId: sr.orderId,
      shiprocketShipmentId: sr.shipmentId,
      awb: sr.awb,
      courier: 'Shiprocket partner',
      trackingNumber: sr.awb ?? `SR-${sr.shipmentId}`,
    });
    await requestPickup(env, [sr.shipmentId]);
  } catch (err) {
    // Test mode / no Shiprocket credentials - order stays in "processing" for manual dispatch.
    logger.warn('Shiprocket dispatch failed; order left for manual dispatch', {
      orderId: order.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/** Client-side payment verification (UX confirmation; webhook is the authority). */
export async function verifyPayment(db: DB, env: Env, buyerId: string, input: VerifyPaymentInput) {
  const rows = await ordersRepo.findOrdersByRazorpayOrderId(db, input.razorpay_order_id);
  if (!rows.length) throw new NotFoundError('Order not found');
  if (rows.some((o) => o.buyerId !== buyerId)) {
    throw new ForbiddenError('Forbidden');
  }

  const verified = await verifyRazorpaySignature(
    env,
    input.razorpay_order_id,
    input.razorpay_payment_id,
    input.razorpay_signature,
  );
  if (!verified) throw new ValidationError('Signature verification failed', 'INVALID_SIGNATURE');

  for (const order of rows) {
    await finalizeOrder(db, env, order, input.razorpay_payment_id);
  }
  const updated = await ordersRepo.findOrdersByRazorpayOrderId(db, input.razorpay_order_id);
  return { success: true, orders: updated };
}

/** Apply a signature-verified Razorpay webhook event. */
export async function applyRazorpayEvent(db: DB, env: Env, event: RazorpayEvent) {
  if (event.event === 'payment.captured') {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) {
      const rows = await ordersRepo.findOrdersByRazorpayOrderId(db, rzpOrderId);
      for (const order of rows) {
        await finalizeOrder(db, env, order, event.payload?.payment?.entity?.id ?? '');
      }
    }
  } else if (event.event === 'payment.failed') {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) await ordersRepo.markPendingOrdersFailed(db, rzpOrderId);
  } else if (event.event === 'refund.processed') {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) {
      await ordersRepo.updateOrdersByRazorpayOrderId(db, rzpOrderId, { paymentStatus: 'refunded' });
    }
  }
  return { received: true };
}

/** Shiprocket tracking webhook - delivery releases the held payout. */
export async function handleShippingWebhook(
  db: DB,
  env: Env,
  token: string,
  input: ShippingWebhookInput,
) {
  if (!env.SHIPROCKET_WEBHOOK_TOKEN || token !== env.SHIPROCKET_WEBHOOK_TOKEN) {
    throw new ForbiddenError('Unauthorized', 'UNAUTHORIZED');
  }
  const order = await ordersRepo.findOrderByAwb(db, input.awb);
  if (!order) return { received: true };

  const patch: Partial<ordersRepo.OrderInsert> = {};
  if (input.current_status === 7) {
    patch.status = 'delivered';
    patch.deliveredAt = new Date().toISOString();
  } else if (input.current_status === 8) {
    patch.status = 'returned';
  } else if (input.current_status && input.current_status >= 4) {
    patch.status = 'shipped';
  } else if (input.current_status) {
    patch.status = 'processing';
  }
  if (input.courier_name) patch.courier = input.courier_name;
  await ordersRepo.updateOrder(db, order.id, patch);

  if (patch.status === 'delivered') {
    await ordersRepo.releaseHeldPayout(db, order.id, new Date().toISOString());
  }
  return { received: true };
}

/** Orders for the logged-in user (as buyer or seller) with invoice + payout detail. */
export async function listOrdersForUser(db: DB, userId: string) {
  const rows = await ordersRepo.listOrdersForUser(db, userId);
  const sellerNames = await sellersRepo.getSellerNames(db);
  const orders = await Promise.all(
    rows.map(async (o) => {
      const invoice = await ordersRepo.findInvoiceByOrderId(db, o.id);
      const payout = await ordersRepo.findPayoutByOrderId(db, o.id);
      return {
        ...o,
        sellerName: sellerNames.get(o.sellerId) ?? 'Artist',
        invoice: invoice ?? null,
        payout: payout ?? null,
      };
    }),
  );
  return { orders };
}

/** GST invoice detail (buyer, seller, or admin of the order). */
export async function getInvoiceDetail(
  db: DB,
  actor: { clerkId: string; isAdmin: boolean },
  orderId: number,
) {
  const order = await ordersRepo.findOrderById(db, orderId);
  if (!order) throw new NotFoundError('Order not found');
  if (order.buyerId !== actor.clerkId && order.sellerId !== actor.clerkId && !actor.isAdmin) {
    throw new ForbiddenError('Forbidden');
  }
  const invoice = await ordersRepo.findInvoiceByOrderId(db, orderId);
  return { order, invoice: invoice ?? null };
}
