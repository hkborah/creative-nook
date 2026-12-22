import { Hono } from 'hono';
import { and, desc, eq, or } from 'drizzle-orm';
import { getSettings, initDb, type DB, type Env } from '../db/client';
import { artworks, invoices, orders, payouts, sellers } from '../db/schema';
import { computePayout, computePricing } from '../../../shared/pricing';
import { requireAuth } from '../auth';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyRazorpayWebhook,
} from '../services/razorpay';
import { createShiprocketOrder, estimateShipping, requestPickup } from '../services/shiprocket';

const app = new Hono<{ Bindings: Env }>();

const GATEWAY_FEE_BPS = 200; // 2% Razorpay collection fee, absorbed by CN

/** Live pricing preview for the seller's earnings calculator. */
app.post('/api/pricing/preview', async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const body = (await c.req.json()) as { expectedEarnings?: number; roundTo100?: boolean };
  const E = Math.round(Number(body.expectedEarnings) || 0);
  if (E <= 0) return c.json({ error: 'Enter the amount you want to earn' }, 400);
  const pricing = computePricing(E, settings, body.roundTo100 ?? true);
  const payout = computePayout(pricing.expectedEarnings, pricing.preGstPrice, settings);
  return c.json({ settings, pricing, payout });
});

/** Server-recomputed quote for an artwork + Shiprocket estimate. */
app.post('/api/checkout/quote', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const body = (await c.req.json()) as { artworkId?: number; deliveryPincode?: string; quantity?: number };
  const id = Number(body.artworkId);
  const [art] = await db.select().from(artworks).where(eq(artworks.id, id)).limit(1);
  if (!art || art.status !== 'live') return c.json({ error: 'Artwork unavailable' }, 404);
  const qty = Math.max(1, Math.min(Number(body.quantity) || 1, 1)); // 1-of-1 originals
  const pricing = computePricing(art.priceExpected, settings, art.roundEnabled);
  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, art.sellerId)).limit(1);
  const pickup = seller?.pickupPincode || '110001';
  const estimate = await estimateShipping(c.env, pickup, body.deliveryPincode || '110001', art.weightKg);
  return c.json({
    artwork: { id: art.id, title: art.title, imageUrl: art.imageUrl, sku: art.sku },
    pricing,
    shipping: { rate: estimate.rate, estimatedDate: estimate.estimatedDate, courier: estimate.courier, paidBy: 'cn' },
  });
});

/** Create pending orders + ONE Razorpay order for the whole cart. Server-computed. */
app.post('/api/razorpay/order', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const settings = await getSettings(db, c.env);
  const body = (await c.req.json()) as {
    artworkIds?: number[];
    deliveryPincode?: string;
    shipping: { name: string; phone: string; address: string; city: string; state: string; pincode: string };
  };
  const ids = [...new Set((body.artworkIds ?? []).map(Number).filter((n) => Number.isFinite(n)))];
  if (!ids.length) return c.json({ error: 'No artworks selected' }, 400);

  const rows = await db.select().from(artworks).all();
  const picked = rows.filter((a) => ids.includes(a.id));
  if (picked.length !== ids.length) return c.json({ error: 'One or more artworks are unavailable' }, 404);
  if (picked.some((a) => a.status !== 'live')) return c.json({ error: 'One or more artworks are no longer live' }, 409);
  if (picked.some((a) => a.sellerId === c.get('clerkId'))) return c.json({ error: 'You cannot buy your own artwork' }, 400);

  const totalPaise = picked.reduce((s, a) => s + a.customerTotal, 0);
  const rzp = await createRazorpayOrder(c.env, totalPaise, `rcpt_${Date.now()}`);
  const orderNo = `CN-ORD-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 36 * 36).toString(36).toUpperCase()}`;

  const created: number[] = [];
  for (const art of picked) {
    const [order] = await db
      .insert(orders)
      .values({
        orderNo,
        artworkId: art.id,
        buyerId: c.get('clerkId'),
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
        shippingCost: 0, // CN absorbs; filled from Shiprocket rate at dispatch
        paymentStatus: 'pending',
        razorpayOrderId: rzp.id,
        shippingName: body.shipping.name,
        shippingPhone: body.shipping.phone,
        shippingAddress: body.shipping.address,
        shippingCity: body.shipping.city,
        shippingState: body.shipping.state,
        shippingPincode: body.shipping.pincode,
        status: 'ordered',
      })
      .returning();
    created.push(order.id);
  }

  return c.json({
    orderNos: [orderNo],
    orderIds: created,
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
  });
});

/**
 * Finalize an order once payment is confirmed: inventory flip, GST invoice,
 * payout in hold, Shiprocket dispatch. Idempotent.
 */
async function finalizeOrder(db: DB, env: Env, order: typeof orders.$inferSelect, paymentId: string) {
  if (order.paymentStatus === 'paid') return;
  await db
    .update(orders)
    .set({ paymentStatus: 'paid', razorpayPaymentId: paymentId, status: 'processing' })
    .where(eq(orders.id, order.id));

  // 1-of-1 original: once bought it leaves the registry.
  await db.update(artworks).set({ status: 'sold', updatedAt: new Date().toISOString() }).where(eq(artworks.id, order.artworkId));

  const settings = await getSettings(db, env);
  const payout = computePayout(order.priceExpected, order.preGstPrice, settings);
  const [seller] = await db.select().from(sellers).where(eq(sellers.userId, order.sellerId)).limit(1);

  // CN absorbs the Shiprocket rate — record the actual cost on the order.
  const [art] = await db.select().from(artworks).where(eq(artworks.id, order.artworkId)).limit(1);
  let shippingCost = order.shippingCost;
  try {
    const estimate = await estimateShipping(
      env,
      seller?.pickupPincode || '110001',
      order.shippingPincode || '110001',
      art?.weightKg ?? 5,
    );
    shippingCost = Math.round(estimate.rate * 100);
    await db.update(orders).set({ shippingCost }).where(eq(orders.id, order.id));
  } catch { /* keep 0 */ }

  // GST invoice
  const seqRows = await db
    .select({ v: invoices.invoiceNo })
    .from(invoices)
    .orderBy(desc(invoices.id))
    .limit(1);
  const lastSeq = seqRows[0]?.v ? Number(seqRows[0].v.split('-').pop()) : 0;
  const fy = new Date().getFullYear();
  const invoiceNo = `CN-INV-${fy}-${String(lastSeq + 1).padStart(5, '0')}`;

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
  await db.insert(invoices).values({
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
  });

  await db.insert(payouts).values({
    orderId: order.id,
    sellerId: order.sellerId,
    grossSale: payout.grossSale,
    cnCommission: payout.cnCommission,
    gatewayFee: order.gatewayFee,
    shippingCost: order.shippingCost,
    tdsAmount: payout.tdsAmount,
    tcsAmount: payout.tcsAmount,
    netPayout: payout.netPayout,
    status: 'held',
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
    await db
      .update(orders)
      .set({
        shiprocketOrderId: sr.orderId,
        shiprocketShipmentId: sr.shipmentId,
        awb: sr.awb,
        courier: 'Shiprocket partner',
        trackingNumber: sr.awb ?? `SR-${sr.shipmentId}`,
      })
      .where(eq(orders.id, order.id));
    await requestPickup(env, [sr.shipmentId]);
  } catch {
    // Test mode / no Shiprocket credentials — order stays in "processing" for manual dispatch.
  }
}

/** Client-side payment verification (UX confirmation; webhook is the authority). */
app.post('/api/razorpay/verify', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const body = (await c.req.json()) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.razorpayOrderId, body.razorpay_order_id ?? ''))
    .all();
  if (!rows.length) return c.json({ error: 'Order not found' }, 404);
  if (rows.some((o) => o.buyerId !== c.get('clerkId'))) return c.json({ error: 'Forbidden' }, 403);

  const ok = await verifyRazorpaySignature(
    c.env,
    body.razorpay_order_id ?? '',
    body.razorpay_payment_id ?? '',
    body.razorpay_signature ?? '',
  );
  if (!ok) return c.json({ error: 'Signature verification failed' }, 400);

  const paymentId = body.razorpay_payment_id ?? `manual_${Date.now()}`;
  for (const order of rows) {
    await finalizeOrder(db, c.env, order, paymentId);
  }
  const updated = await db
    .select()
    .from(orders)
    .where(eq(orders.razorpayOrderId, body.razorpay_order_id ?? ''))
    .all();
  return c.json({ success: true, orders: updated });
});

/** Razorpay webhook — the authoritative payment event. */
app.post('/api/razorpay/webhook', async (c) => {
  const raw = await c.req.text();
  const signature = c.req.header('x-razorpay-signature') ?? '';
  if (!(await verifyRazorpayWebhook(c.env, raw, signature))) {
    return c.json({ error: 'Invalid webhook signature' }, 403);
  }
  const db = initDb(c.env.DB);
  const event = JSON.parse(raw) as {
    event?: string;
    payload?: {
      payment?: { entity?: { order_id?: string; id?: string } };
      order?: { entity?: { id?: string; status?: string } };
    };
  };
  if (event.event === 'payment.captured') {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) {
      const rows = await db.select().from(orders).where(eq(orders.razorpayOrderId, rzpOrderId)).all();
      for (const order of rows) {
        await finalizeOrder(db, c.env, order, event.payload?.payment?.entity?.id ?? '');
      }
    }
  } else if (event.event === 'payment.failed') {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) {
      await db
        .update(orders)
        .set({ paymentStatus: 'failed' })
        .where(and(eq(orders.razorpayOrderId, rzpOrderId), eq(orders.paymentStatus, 'pending')));
    }
  } else if (event.event === 'refund.processed') {
    const rzpOrderId = event.payload?.payment?.entity?.order_id;
    if (rzpOrderId) {
      await db.update(orders).set({ paymentStatus: 'refunded' }).where(eq(orders.razorpayOrderId, rzpOrderId));
    }
  }
  return c.json({ received: true });
});

/** Shiprocket tracking webhook — delivery releases the held payout. */
app.post('/api/shipping/webhook', async (c) => {
  const token = c.req.query('token') ?? '';
  if (!c.env.SHIPROCKET_WEBHOOK_TOKEN || token !== c.env.SHIPROCKET_WEBHOOK_TOKEN) {
    return c.json({ error: 'Unauthorized' }, 403);
  }
  const db = initDb(c.env.DB);
  const body = (await c.req.json()) as { awb?: string; current_status?: number; courier_name?: string };
  if (!body.awb) return c.json({ error: 'Missing awb' }, 400);
  const [order] = await db.select().from(orders).where(eq(orders.awb, body.awb)).limit(1);
  if (!order) return c.json({ received: true });

  const patch: Record<string, unknown> = {};
  if (body.current_status === 7) {
    patch.status = 'delivered';
    patch.deliveredAt = new Date().toISOString();
  } else if (body.current_status === 8) {
    patch.status = 'returned';
  } else if (body.current_status && body.current_status >= 4) {
    patch.status = 'shipped';
  } else if (body.current_status) {
    patch.status = 'processing';
  }
  if (body.courier_name) patch.courier = body.courier_name;
  await db.update(orders).set(patch).where(eq(orders.id, order.id));

  // Delivery → release the seller's payout (Razorpay Route or manual settlement).
  if (patch.status === 'delivered') {
    await db
      .update(payouts)
      .set({ status: 'released', releasedAt: new Date().toISOString() })
      .where(and(eq(payouts.orderId, order.id), eq(payouts.status, 'held')));
  }
  return c.json({ received: true });
});

/** Orders for the logged-in user (as buyer or seller). */
app.get('/api/orders', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const me = c.get('clerkId');
  const rows = await db
    .select()
    .from(orders)
    .where(or(eq(orders.buyerId, me), eq(orders.sellerId, me)))
    .orderBy(desc(orders.createdAt))
    .all();
  const sellerRows = await db.select({ userId: sellers.userId, storeName: sellers.storeName }).from(sellers).all();
  const sellerMap = new Map(sellerRows.map((s) => [s.userId, s.storeName]));
  const detail = await Promise.all(
    rows.map(async (o) => {
      const [inv] = await db.select().from(invoices).where(eq(invoices.orderId, o.id)).limit(1);
      const [pay] = await db.select().from(payouts).where(eq(payouts.orderId, o.id)).limit(1);
      return { ...o, sellerName: sellerMap.get(o.sellerId) ?? 'Artist', invoice: inv ?? null, payout: pay ?? null };
    }),
  );
  return c.json({ orders: detail });
});

/** GST invoice detail (buyer, seller, or admin of the order). */
app.get('/api/invoices/:orderId', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const orderId = Number(c.req.param('orderId'));
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return c.json({ error: 'Not found' }, 404);
  const me = c.get('clerkId');
  if (order.buyerId !== me && order.sellerId !== me && !c.get('isAdmin')) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  const [inv] = await db.select().from(invoices).where(eq(invoices.orderId, orderId)).limit(1);
  return c.json({ order, invoice: inv ?? null });
});

export { finalizeOrder };
export default app;
