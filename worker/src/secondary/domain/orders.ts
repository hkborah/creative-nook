import type { Env } from '../../db/client';
import {
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  ValidationError,
} from '../../core/errors';
import { initSecondaryDb } from '../db/client';
import * as adminRepo from '../data/repositories/admin-secondary-repository';
import * as bidsRepo from '../data/repositories/bids-repository';
import * as ledgerRepo from '../data/repositories/ledger-repository';
import * as ordersRepo from '../data/repositories/orders-repository';
import {
  createRazorpayOrder,
  razorpayEnv,
  verifyRazorpaySignature,
  verifyRazorpayWebhook,
} from '../../services/razorpay';
import { nowIso } from './dates';
import { inr } from './money';
import type { SecondaryUserCtx } from './submissions';

/** True only when Razorpay keys are absent AND the demo test mode is explicitly enabled. */
export function secondaryTestModeEnabled(env: Env): boolean {
  const cfg = razorpayEnv(env);
  return !cfg.configured && env.SECONDARY_PAYMENTS_TEST_MODE === 'true';
}

function assertSecondaryPaymentsAvailable(env: Env): void {
  const cfg = razorpayEnv(env);
  if (!cfg.configured && env.SECONDARY_PAYMENTS_TEST_MODE !== 'true') {
    throw new ExternalServiceError(
      'Secondary Exchange payments are not configured',
      'PAYMENTS_NOT_CONFIGURED',
    );
  }
}

/** Start checkout for a closed lot as its winning bidder (creates the escrow order). */
export async function createCheckoutOrder(env: Env, ctx: SecondaryUserCtx, lotId: number) {
  // Fail closed when live keys are missing and test mode was not explicitly enabled.
  assertSecondaryPaymentsAvailable(env);
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  const { lot, artwork } = context;
  if (lot.status !== 'closed') {
    throw new ConflictError('The lot must be closed before checkout', 'LOT_NOT_CLOSED');
  }
  const winning = await bidsRepo.findHighestActiveBid(db, lotId);
  if (!winning) {
    throw new ConflictError('This lot has no winning bid', 'NO_WINNING_BID');
  }
  if (winning.bidderClerkUserId !== ctx.clerkId) {
    throw new ForbiddenError(
      'Only the winning bidder can check out this lot',
      'NOT_WINNING_BIDDER',
    );
  }
  const existing = await ordersRepo.findOrderByLotId(db, lotId);
  if (existing) {
    if (existing.buyerClerkUserId !== ctx.clerkId) {
      throw new ConflictError('This lot is already in checkout', 'LOT_ALREADY_IN_CHECKOUT');
    }
    return { order: existing, razorpayOrderId: existing.paymentRef, keyId: null, created: false };
  }
  const premium = Math.round((winning.amountPaise * lot.buyerPremiumBps) / 10000);
  const total = winning.amountPaise + premium;
  const rzp = await createRazorpayOrder(env, total, `SEC-${lot.lotNo}-${Date.now()}`);
  let order: ordersRepo.OrderRow | null = null;
  try {
    order = await ordersRepo.insertOrder(db, {
      lotId,
      buyerClerkUserId: ctx.clerkId,
      finalPricePaise: winning.amountPaise,
      buyerPremiumBps: lot.buyerPremiumBps,
      buyerPremiumPaise: premium,
      gstPaise: 0,
      totalPaise: total,
      sellerCommissionBps: lot.sellerCommissionBps,
      escrowStatus: 'awaiting_funds',
      paymentStatus: 'pending',
      paymentRef: rzp.id,
    });
  } catch {
    // A concurrent checkout won the unique lot_id constraint; return that order.
    const raced = await ordersRepo.findOrderByLotId(db, lotId);
    if (raced) {
      if (raced.buyerClerkUserId !== ctx.clerkId) {
        throw new ConflictError('This lot is already in checkout', 'LOT_ALREADY_IN_CHECKOUT');
      }
      return { order: raced, razorpayOrderId: raced.paymentRef, keyId: null, created: false };
    }
    throw new InternalError('Could not create the checkout order', 'ORDER_FAILED');
  }
  if (!order) throw new InternalError('Could not create the checkout order', 'ORDER_FAILED');
  await ledgerRepo.appendLedgerEvent(db, {
    artworkId: artwork.id,
    lotId,
    eventType: 'checkout_started',
    title: 'Checkout started',
    description: `Winning bid ${inr(winning.amountPaise)} + buyer's premium ${inr(premium)} = ${inr(total)}`,
    actorType: 'buyer',
    actorId: ctx.clerkId,
    actorName: ctx.name || null,
    referenceType: 'order',
    referenceId: String(order.id),
    isPublic: 1,
  });
  return { order, razorpayOrderId: rzp.id, keyId: rzp.key_id, created: true };
}

/** Verify the payment and move the order to escrow-funded (lot sold, bid winning). */
export async function verifyCheckoutOrder(
  env: Env,
  ctx: SecondaryUserCtx,
  orderId: number,
  input: { razorpayPaymentId?: string; razorpaySignature?: string },
) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const order = await ordersRepo.findOrderById(db, orderId);
  if (!order) throw new NotFoundError('Order not found', 'ORDER_NOT_FOUND');
  if (order.buyerClerkUserId !== ctx.clerkId) {
    throw new ForbiddenError('This order does not belong to you', 'NOT_ORDER_OWNER');
  }
  if (order.paymentStatus === 'paid') return { order, alreadyPaid: true };
  if (!secondaryTestModeEnabled(env)) {
    assertSecondaryPaymentsAvailable(env);
    const verified = await verifyRazorpaySignature(
      env,
      order.paymentRef ?? '',
      input.razorpayPaymentId ?? '',
      input.razorpaySignature ?? '',
    );
    if (!verified) {
      throw new ForbiddenError('Payment signature mismatch', 'INVALID_PAYMENT_SIGNATURE');
    }
  }
  const updated = await finalizePaidOrder(env, orderId);
  return { order: updated, alreadyPaid: false };
}

/** Finalize a verified payment: paid, escrow funded, lot sold, bid winning, ledger entry. */
async function finalizePaidOrder(env: Env, orderId: number) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const order = await ordersRepo.findOrderById(db, orderId);
  if (!order) throw new NotFoundError('Order not found', 'ORDER_NOT_FOUND');
  if (order.paymentStatus === 'paid') return order;
  const context = await adminRepo.getLotWithContext(db, order.lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  await ordersRepo.applyPaymentFinalizedBatch(db, {
    orderId,
    lotId: order.lotId,
    bidderClerkUserId: order.buyerClerkUserId,
  });
  await ledgerRepo.appendLedgerEvent(db, {
    artworkId: context.artwork.id,
    lotId: order.lotId,
    eventType: 'sale_recorded',
    title: 'Sale recorded',
    description: `Funds held in escrow - ${inr(order.totalPaise)}`,
    actorType: 'system',
    actorName: 'Creative Nook',
    referenceType: 'order',
    referenceId: String(orderId),
    isPublic: 1,
  });
  const updated = await ordersRepo.findOrderById(db, orderId);
  if (!updated) throw new InternalError('Could not finalize the order', 'ORDER_FINALIZE_FAILED');
  return updated;
}

/** Razorpay webhook for Secondary Exchange orders (payment.captured). */
export async function handleSecondaryRazorpayWebhook(env: Env, rawBody: string, signature: string) {
  const cfg = razorpayEnv(env);
  if (!cfg.configured || !cfg.webhookSecret) {
    throw new ExternalServiceError(
      'Secondary Exchange payments are not configured',
      'PAYMENTS_NOT_CONFIGURED',
    );
  }
  const valid = await verifyRazorpayWebhook(env, rawBody, signature);
  if (!valid) throw new ForbiddenError('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  let event: { event?: string; payload?: { payment?: { entity?: { order_id?: string } } } };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    throw new ValidationError('Invalid JSON body', 'INVALID_JSON');
  }
  const payment = event.payload?.payment?.entity;
  if (event.event !== 'payment.captured' || !payment?.order_id) {
    return { received: true, processed: false };
  }
  const db = initSecondaryDb(env.SECONDARY_DB);
  const order = await ordersRepo.findOrderByPaymentRef(db, payment.order_id);
  if (!order) return { received: true, processed: false };
  const finalized = await finalizePaidOrder(env, order.id);
  return { received: true, processed: true, order: finalized };
}

/** Release escrow after confirmed delivery (admin action): settles the consignor. */
export async function releaseEscrow(env: Env, orderId: number) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const order = await ordersRepo.findOrderById(db, orderId);
  if (!order) throw new NotFoundError('Order not found', 'ORDER_NOT_FOUND');
  if (order.paymentStatus !== 'paid') {
    throw new ConflictError('The order has not been paid yet', 'ORDER_NOT_PAID');
  }
  if (order.escrowStatus === 'released') return { order, alreadyReleased: true };
  const context = await adminRepo.getLotWithContext(db, order.lotId);
  // The seller receives the exact amount contracted before listing; the
  // remaining spread above it is the platform's seller-side margin.
  const contracted = context?.lot.sellerContractedPaise ?? 0;
  const net = Math.min(order.finalPricePaise, contracted > 0 ? contracted : order.finalPricePaise);
  const spread = order.finalPricePaise - net;
  const updated = await ordersRepo.applyEscrowRelease(db, orderId, {
    sellerCommissionPaise: spread,
    netToConsignorPaise: net,
    settledAt: nowIso(),
  });
  if (!updated) throw new InternalError('Could not release the escrow', 'ESCROW_RELEASE_FAILED');
  await ledgerRepo.appendLedgerEvent(db, {
    artworkId: context?.artwork.id ?? null,
    lotId: order.lotId,
    eventType: 'escrow_released',
    title: 'Settlement complete',
    description: `Consignor settled ${inr(net)} as contracted before listing`,
    actorType: 'admin',
    actorName: 'Creative Nook',
    referenceType: 'order',
    referenceId: String(orderId),
    isPublic: 1,
  });
  return { order: updated, alreadyReleased: false };
}

export async function listMyOrders(env: Env, ctx: SecondaryUserCtx) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  return { orders: await ordersRepo.listOrdersForBuyer(db, ctx.clerkId) };
}

export async function listAllOrders(env: Env) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  return { orders: await ordersRepo.listAllOrders(db) };
}
