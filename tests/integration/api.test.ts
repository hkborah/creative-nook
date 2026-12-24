import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac, generateKeyPairSync, sign } from 'node:crypto';
import {
  signSubmissionMediaUrl,
  verifySubmissionMediaSignature,
} from '../../worker/src/secondary/domain/media';
import { handleSecondaryRazorpayWebhook } from '../../worker/src/secondary/domain/orders';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'node_modules/.cache/p2-test-worker');

let mf: Miniflare;

function api(pathname: string, init?: Record<string, unknown>) {
  return mf.dispatchFetch(`http://localhost${pathname}`, init as never);
}

/* Test-only Clerk-class session JWTs signed RS256; verified locally via CLERK_JWT_KEY. */
const TEST_JWT_KEYS = generateKeyPairSync('rsa', { modulusLength: 2048 });
const TEST_JWT_PUBLIC_KEY = TEST_JWT_KEYS.publicKey
  .export({ type: 'spki', format: 'pem' })
  .toString();

function mintToken(input: { sub: string; email: string; first?: string; last?: string }): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA' }),
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: input.sub,
      email: input.email,
      first_name: input.first ?? 'Test',
      last_name: input.last ?? 'User',
      iat: now,
      nbf: now - 5,
      exp: now + 3600,
    }),
  ).toString('base64url');
  const sig = sign(
    'RSA-SHA256',
    Buffer.from(`${header}.${payload}`),
    TEST_JWT_KEYS.privateKey,
  ).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

beforeAll(async () => {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/wrangler'),
    ['deploy', '--dry-run', '--outdir', OUT_DIR],
    { cwd: ROOT, stdio: 'pipe' },
  );
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: path.join(OUT_DIR, 'index.js'),
      modulesRoot: OUT_DIR,
      compatibilityDate: '2025-06-01',
      d1Databases: ['DB', 'SECONDARY_DB', 'SECONDARY_PANEL_DB'],
      kvNamespaces: ['KV'],
      r2Buckets: ['MEDIA'],
      bindings: {
        CN_ADMIN_EMAIL: 'hkborah@gmail.com',
        CN_ADMIN_EMAILS: 'ashna.mishra@creativenook.in',
        RAZORPAY_KEY_ID: 'rzp_test_fallback',
        RAZORPAY_KEY_SECRET: 'rzp_secret_fallback',
        RAZORPAY_WEBHOOK_SECRET: 'test-webhook-secret',
        SHIPROCKET_EMAIL: '',
        SHIPROCKET_PASSWORD: '',
        SHIPROCKET_WEBHOOK_TOKEN: 'sr-webhook-dev-token',
        CLERK_SECRET_KEY: 'sk_test_dummy',
        CLERK_JWT_KEY: TEST_JWT_PUBLIC_KEY,
        SECONDARY_PAYMENTS_TEST_MODE: 'true',
        FRONTEND_ORIGIN: 'http://localhost:5173',
      },
    }),
  );
  const applyMigrations = async (binding: string, dir: string) => {
    const db = await mf.getD1Database(binding);
    for (const file of fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const stmt of sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean)) {
        await db.prepare(stmt).run();
      }
    }
    return db;
  };

  await applyMigrations('DB', path.join(ROOT, 'worker/migrations'));
  const secondaryDb = await applyMigrations(
    'SECONDARY_DB',
    path.join(ROOT, 'worker/migrations-secondary'),
  );
  await applyMigrations('SECONDARY_PANEL_DB', path.join(ROOT, 'worker/migrations-panel'));

  // Seed the two demo lots into the separate secondary database.
  const seedSql = fs.readFileSync(path.join(ROOT, 'scripts/seed-secondary.sql'), 'utf8');
  for (const stmt of seedSql
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean)) {
    await secondaryDb.prepare(stmt).run();
  }
  // A draft lot must never be exposed publicly.
  await secondaryDb
    .prepare(
      "INSERT INTO artworks (id, artist_name, title, medium) VALUES (3, 'Draft Artist', 'Unseen Work', 'Oil')",
    )
    .run();
  await secondaryDb
    .prepare(
      "INSERT INTO lots (id, lot_no, artwork_id, base_price_paise, status) VALUES (3, 'SE-003', 3, 5000000, 'draft')",
    )
    .run();
});

afterAll(async () => {
  await mf?.dispose();
});

describe('API integration (Miniflare + D1 + KV + R2)', () => {
  it('returns the envelope and security headers on /api/health', async () => {
    const res = await api('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { ok: true, service: 'creativenook-api' },
      meta: null,
      error: null,
    });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  it('serves public settings and paginated artworks', async () => {
    const settings = await api('/api/settings/public');
    expect(settings.status).toBe(200);
    const settingsBody = (await settings.json()) as {
      data: { settings: { commissionBps: number; gstRateBps: number } };
    };
    expect(settingsBody.data.settings.commissionBps).toBe(4000);
    expect(settingsBody.data.settings.gstRateBps).toBe(1200);

    const list = await api('/api/artworks?page=1&limit=5');
    expect(list.status).toBe(200);
    const body = (await list.json()) as {
      data: { artworks: unknown[] };
      meta: { page: number; limit: number; total: number };
    };
    expect(body.data.artworks).toEqual([]);
    expect(body.meta).toEqual({ page: 1, limit: 5, total: 0 });
  });

  it('validates query params and params with stable error codes', async () => {
    const badSort = await api('/api/artworks?sort=nope');
    expect(badSort.status).toBe(400);
    expect(((await badSort.json()) as { error: { code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );

    const badId = await api('/api/artworks/abc');
    expect(badId.status).toBe(400);

    const missing = await api('/api/artworks/9999');
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as { error: { code: string } }).error.code).toBe('NOT_FOUND');

    const unknownRoute = await api('/api/does-not-exist');
    expect(unknownRoute.status).toBe(404);
  });

  it('returns 401 for protected routes without a token', async () => {
    const res = await api('/api/me');
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('UNAUTHORIZED');
  });

  it('validates JSON bodies and computes pricing previews', async () => {
    const malformed = await api('/api/pricing/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not-json',
    });
    expect(malformed.status).toBe(400);
    expect(((await malformed.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_JSON',
    );

    const empty = await api('/api/pricing/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(empty.status).toBe(400);
    expect(((await empty.json()) as { error: { code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );

    const ok = await api('/api/pricing/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ expectedEarnings: 10_00_000, roundTo100: true }),
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { data: { pricing: { customerTotal: number } } };
    expect(body.data.pricing.customerTotal).toBe(15_68_000);
  });

  it('restricts CORS to allowed origins', async () => {
    const allowed = await api('/api/settings/public', {
      headers: { Origin: 'https://creativenook.pages.dev' },
    });
    expect(allowed.headers.get('access-control-allow-origin')).toBe(
      'https://creativenook.pages.dev',
    );

    const denied = await api('/api/settings/public', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('serves public secondary lots from the separate secondary database', async () => {
    const list = await api('/api/secondary/lots');
    expect(list.status).toBe(200);
    const body = (await list.json()) as {
      data: {
        lots: Array<{
          lotNo: string;
          status: string;
          basePricePaise: number;
          estimateLowPaise: number | null;
          estimateHighPaise: number | null;
          bidIncrementPaise: number;
          buyerPremiumBps: number;
          sellerCommissionBps: number;
          bidCount: number;
          highestBidPaise: number | null;
          closesAt: string | null;
          artwork: { artistName: string; title: string; year: string | null };
          images: Array<{ url: string }>;
        }>;
      };
      error: null;
    };
    expect(body.error).toBeNull();
    expect(body.data.lots).toHaveLength(2);
    const first = body.data.lots[0];
    expect(first).toMatchObject({
      lotNo: 'SE-001',
      status: 'live',
      basePricePaise: 120_000_000,
      closeMode: 'fixed',
      closeAfterDays: null,
      estimateLowPaise: 120_000_000,
      estimateHighPaise: 180_000_000,
      bidIncrementPaise: 500_000,
      buyerPremiumBps: 1250,
      bidCount: 0,
      highestBidPaise: null,
    });
    expect(first.artwork.artistName).toBe('Prabhakar Barwe');
    expect(first.artwork.title).toBe('The Cloud Series');
    expect(first.artwork.year).toBe('1994');
    expect(first.images[0]?.url).toBe('/secondary/lots/barwe.svg');
    // Private seller terms must not leak through the public lot payload.
    expect('sellerContractedPaise' in first).toBe(false);
    expect('sellerCommissionBps' in first).toBe(false);
    expect(first.closesAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(body.data.lots[1].lotNo).toBe('SE-002');
    expect(body.data.lots[1].artwork.artistName).toBe('V. S. Gaitonde');
  });

  it('serves secondary lot detail and hides draft lots', async () => {
    const detail = await api('/api/secondary/lots/1');
    expect(detail.status).toBe(200);
    const detailBody = (await detail.json()) as {
      data: { lot: { lotNo: string; artwork: { title: string } } };
    };
    expect(detailBody.data.lot.lotNo).toBe('SE-001');
    expect(detailBody.data.lot.artwork.title).toBe('The Cloud Series');

    const draft = await api('/api/secondary/lots/3');
    expect(draft.status).toBe(404);
    expect(((await draft.json()) as { error: { code: string } }).error.code).toBe('LOT_NOT_FOUND');

    const bad = await api('/api/secondary/lots/abc');
    expect(bad.status).toBe(400);
    const missing = await api('/api/secondary/lots/9999');
    expect(missing.status).toBe(404);
  });

  it('reports bid count and highest bid while ignoring withdrawn bids', async () => {
    const secondaryDb = await mf.getD1Database('SECONDARY_DB');
    await secondaryDb
      .prepare(
        "INSERT INTO bids (lot_id, bidder_clerk_user_id, amount_paise, status) VALUES (1, 'user_bidder_a', 121000000, 'outbid'), (1, 'user_bidder_b', 122000000, 'active'), (1, 'user_bidder_c', 130000000, 'withdrawn')",
      )
      .run();

    const detail = await api('/api/secondary/lots/1');
    const detailBody = (await detail.json()) as {
      data: { lot: { bidCount: number; highestBidPaise: number | null } };
    };
    expect(detailBody.data.lot.bidCount).toBe(2);
    expect(detailBody.data.lot.highestBidPaise).toBe(122_000_000);

    const list = await api('/api/secondary/lots');
    const listBody = (await list.json()) as {
      data: { lots: Array<{ lotNo: string; bidCount: number; highestBidPaise: number | null }> };
    };
    const lotOne = listBody.data.lots.find((lot) => lot.lotNo === 'SE-001');
    expect(lotOne).toMatchObject({ bidCount: 2, highestBidPaise: 122_000_000 });
  });

  it('keeps secondary lots out of the primary artwork catalog', async () => {
    const res = await api('/api/artworks?page=1&limit=10');
    const body = (await res.json()) as { meta: { total: number }; data: { artworks: unknown[] } };
    expect(body.meta.total).toBe(0);
    expect(body.data.artworks).toEqual([]);
  });

  it('rejects unsigned Razorpay webhooks', async () => {
    const res = await api('/api/razorpay/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_WEBHOOK_SIGNATURE',
    );
  });

  it('returns 404 for missing media', async () => {
    const res = await api('/media/does-not-exist.png');
    expect(res.status).toBe(404);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rate limits the public pricing preview per client IP', async () => {
    const headers = { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' };
    const body = JSON.stringify({ expectedEarnings: 1000 });
    let lastStatus = 0;
    let lastBody: { error?: { code?: string } } = {};
    for (let i = 0; i < 121; i += 1) {
      const res = await api('/api/pricing/preview', { method: 'POST', headers, body });
      lastStatus = res.status;
      lastBody = (await res.json()) as { error?: { code?: string } };
    }
    expect(lastStatus).toBe(429);
    expect(lastBody.error?.code).toBe('RATE_LIMITED');
  });
});

/* ------------------------------------------------------------------ */
/* Secondary Exchange Phase 2 - domain flows against the isolated DBs  */
/* ------------------------------------------------------------------ */

import type { Env } from '../../worker/src/db/client';
import { getPublicBidHistory, listMyBids, placeBid } from '../../worker/src/secondary/domain/bids';
import { createSubmission, listMySubmissions } from '../../worker/src/secondary/domain/submissions';
import {
  createCheckoutOrder,
  releaseEscrow,
  verifyCheckoutOrder,
} from '../../worker/src/secondary/domain/orders';
import {
  createLotFromSubmission,
  getPublicLedger,
  listAdminLots,
  listAdminSubmissions,
  recordValuation,
  setLotStatus,
  updateLot,
} from '../../worker/src/secondary/domain/admin-secondary';
import {
  createPanelMember,
  listInsurers,
  listPanelMembers,
} from '../../worker/src/secondary/domain/panel-admin';

async function secondaryEnv(): Promise<Env> {
  return {
    SECONDARY_DB: await mf.getD1Database('SECONDARY_DB'),
    SECONDARY_PANEL_DB: await mf.getD1Database('SECONDARY_PANEL_DB'),
    MEDIA: await mf.getR2Bucket('MEDIA'),
    KV: await mf.getKVNamespace('KV'),
    RAZORPAY_KEY_ID: 'rzp_test_fallback',
    RAZORPAY_KEY_SECRET: 'rzp_secret_fallback',
    RAZORPAY_WEBHOOK_SECRET: '',
    CLERK_SECRET_KEY: 'sk_test_dummy',
    SECONDARY_PAYMENTS_TEST_MODE: 'true',
  } as unknown as Env;
}

describe('Secondary Exchange Phase 2 (submissions, bids, checkout, panel)', () => {
  const buyer = { clerkId: 'user_buyer_flow', email: 'buyer@test.dev', name: 'Aisha Buyer' };
  const buyer2 = { clerkId: 'user_buyer2_flow', email: 'buyer2@test.dev', name: 'Ravi Bidder' };
  const admin = { clerkId: 'user_admin_flow', email: 'hkborah@gmail.com', name: 'Admin' };

  it('returns 401 for protected secondary endpoints without a token', async () => {
    const cases: Array<[string, string]> = [
      ['POST', '/api/secondary/submissions'],
      ['GET', '/api/secondary/submissions/mine'],
      ['POST', '/api/secondary/lots/1/bids'],
      ['GET', '/api/secondary/me/bids'],
      ['POST', '/api/secondary/lots/1/checkout'],
      ['POST', '/api/secondary/orders/1/verify'],
      ['GET', '/api/secondary/orders'],
      ['GET', '/api/admin/secondary/lots'],
      ['GET', '/api/admin/secondary/submissions'],
      ['GET', '/api/admin/secondary/orders'],
      ['GET', '/api/admin/secondary/panel'],
      ['GET', '/api/admin/secondary/insurers'],
    ];
    for (const [method, path] of cases) {
      const res = await api(path, { method });
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it('validates bid amounts against the base price and the increment', async () => {
    const env = await secondaryEnv();
    await expect(placeBid(env, buyer, 1, 100_000_000)).rejects.toMatchObject({
      code: 'BID_TOO_LOW',
    });
    // Standing bid on lot 1 is 122,000,000 (+ increment 500,000 → minimum 122,500,000).
    const placed = await placeBid(env, buyer, 1, 127_000_000);
    expect(placed.highestBidPaise).toBe(127_000_000);
    expect(placed.minimumNextBidPaise).toBe(127_500_000);
    await expect(placeBid(env, buyer2, 1, 127_000_000)).rejects.toMatchObject({
      code: 'BID_TOO_LOW',
    });
    const history = await getPublicBidHistory(env, 1);
    const top = history.bids.find((b) => b.amountPaise === 127_000_000);
    expect(top?.bidder.startsWith('A')).toBe(true);
    expect(history.bids.every((b) => !b.bidder.includes('Aisha'))).toBe(true);
  });

  it('blocks bids on your own consignment and after the close time', async () => {
    const env = await secondaryEnv();
    const db = env.SECONDARY_DB;
    await db
      .prepare(
        "INSERT INTO consignors (clerk_user_id, name, email) VALUES ('user_owner_flow', 'Owner', 'owner@test.dev')",
      )
      .run();
    await db
      .prepare(
        "INSERT INTO artworks (artist_name, title, medium) VALUES ('Owner Artist', 'Own Work', 'Oil')",
      )
      .run();
    const artwork = await db.prepare('SELECT id FROM artworks ORDER BY id DESC LIMIT 1').first();
    const consignor = await db
      .prepare("SELECT id FROM consignors WHERE clerk_user_id = 'user_owner_flow' LIMIT 1")
      .first();
    await db
      .prepare('UPDATE artworks SET consignor_id = ?1 WHERE id = ?2')
      .bind(consignor?.id, artwork?.id)
      .run();
    await db
      .prepare(
        "INSERT INTO lots (lot_no, artwork_id, consignor_id, base_price_paise, bid_increment_paise, status) VALUES ('SE-900', ?1, ?2, 1000000, 100000, 'live')",
      )
      .bind(artwork?.id, consignor?.id)
      .run();
    const lot = await db.prepare("SELECT id FROM lots WHERE lot_no = 'SE-900' LIMIT 1").first();
    const owner = { clerkId: 'user_owner_flow', email: 'owner@test.dev', name: 'Owner' };
    await expect(placeBid(env, owner, Number(lot?.id), 1_000_000)).rejects.toMatchObject({
      code: 'CANNOT_BID_OWN_LOT',
    });
    await db
      .prepare(
        "UPDATE lots SET closes_at = strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 hour') WHERE id = ?1",
      )
      .bind(Number(lot?.id))
      .run();
    await expect(placeBid(env, buyer, Number(lot?.id), 2_000_000)).rejects.toMatchObject({
      code: 'LOT_CLOSED',
    });
  });

  it('records submissions and lists them for the consignor and admin', async () => {
    const env = await secondaryEnv();
    const res = await createSubmission(env, buyer, {
      artistName: 'Test Artist',
      title: 'Test Painting',
      medium: 'Oil on canvas',
      images: ['secondary-submissions/user_buyer_flow/submission-test.jpg'],
    });
    expect(res.submission.status).toBe('submitted');
    expect(res.submission.imagesJson).toBe(
      '["secondary-submissions/user_buyer_flow/submission-test.jpg"]',
    );
    const mine = await listMySubmissions(env, buyer);
    expect(mine.submissions.some((s) => s.title === 'Test Painting')).toBe(true);
    const all = await listAdminSubmissions(env);
    expect(all.submissions.some((s) => s.submission.title === 'Test Painting')).toBe(true);

    await expect(
      createSubmission(env, buyer, {
        artistName: 'Test Artist',
        title: 'Bad Image',
        images: ['secondary-submissions/someone_else/photo.jpg'],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_IMAGE_REFERENCE' });
  });

  it('closes a lot, lets the winner check out and releases escrow on delivery', async () => {
    const env = await secondaryEnv();
    await setLotStatus(env, admin, 1, 'closed');
    const myBids = await listMyBids(env, buyer);
    const winning = myBids.bids.find((b) => b.lotId === 1);
    expect(winning?.status).toBe('winning');

    const premium = Math.round((127_000_000 * 1250) / 10000);
    const checkout = await createCheckoutOrder(env, buyer, 1);
    expect(checkout.order.finalPricePaise).toBe(127_000_000);
    expect(checkout.order.totalPaise).toBe(127_000_000 + premium);
    expect(checkout.order.escrowStatus).toBe('awaiting_funds');
    expect(checkout.razorpayOrderId).toMatch(/^order_mock_/);

    // Repeated checkout by the winner returns the same order (unique lot_id).
    const repeat = await createCheckoutOrder(env, buyer, 1);
    expect(repeat.created).toBe(false);
    expect(repeat.order.id).toBe(checkout.order.id);

    await expect(createCheckoutOrder(env, buyer2, 1)).rejects.toMatchObject({
      code: 'NOT_WINNING_BIDDER',
    });

    const verified = await verifyCheckoutOrder(env, buyer, checkout.order.id, {
      razorpayPaymentId: 'pay_test',
      razorpaySignature: 'sig',
    });
    expect(verified.order?.paymentStatus).toBe('paid');
    expect(verified.order?.escrowStatus).toBe('funded');

    const released = await releaseEscrow(env, checkout.order.id);
    // The seller receives the exact amount contracted before listing (SE-001: ₹10,80,000).
    expect(released.order?.escrowStatus).toBe('released');
    expect(released.order?.netToConsignorPaise).toBe(108_000_000);
    expect(released.order?.sellerCommissionPaise).toBe(127_000_000 - 108_000_000);

    const ledger = await getPublicLedger(env, 1);
    expect(ledger.events.some((e) => e.eventType === 'sale_recorded')).toBe(true);
    expect(ledger.events.some((e) => e.eventType === 'escrow_released')).toBe(true);
  });

  it('supports rolling close: X days from the latest bid', async () => {
    const env = await secondaryEnv();
    const sub = await createSubmission(env, buyer2, {
      artistName: 'Rolling Artist',
      title: 'Rolling Work',
      medium: 'Ink on paper',
    });
    const created = await createLotFromSubmission(env, admin, sub.submission.id, {
      basePricePaise: 1_000_000,
      status: 'live',
      closeMode: 'rolling',
      closeAfterDays: 3,
    });
    const placed = await placeBid(env, buyer, created.lot.id, 1_000_000);
    expect(placed.closeMode).toBe('rolling');
    expect(placed.closesAt).toBeTruthy();
    const diff = new Date(placed.closesAt as string).getTime() - Date.now();
    expect(diff).toBeGreaterThan(2.9 * 86_400_000);
    expect(diff).toBeLessThan(3.1 * 86_400_000);
    const ledger = await getPublicLedger(env, created.lot.id);
    expect(ledger.events.some((e) => e.eventType === 'auction_extended')).toBe(true);

    const adminLots = await listAdminLots(env);
    const lot = adminLots.lots.find((l) => l.lot.id === created.lot.id);
    expect(lot?.lot.closeMode).toBe('rolling');
    expect(lot?.lot.closeAfterDays).toBe(3);

    // Admin can switch a lot to a fixed close date.
    const fixed = await updateLot(env, admin, created.lot.id, {
      closeMode: 'fixed',
      closesAt: '2030-01-01T00:00:00Z',
    });
    expect(fixed.lot.closeMode).toBe('fixed');
    expect(fixed.lot.closesAt).toBe('2030-01-01T00:00:00Z');
    expect(fixed.lot.closeAfterDays).toBeNull();
  });

  it('manages the panel registry and converts a submission into a live lot', async () => {
    const env = await secondaryEnv();
    const member = await createPanelMember(env, {
      name: 'Dr. Valuer',
      role: 'valuer',
      email: 'valuer@test.dev',
    });
    expect(member.member.status).toBe('active');
    const members = await listPanelMembers(env);
    expect(members.members.length).toBeGreaterThanOrEqual(1);
    const insurers = await listInsurers(env);
    expect(Array.isArray(insurers.insurers)).toBe(true);

    const res = await createSubmission(env, buyer2, {
      artistName: 'Converted Artist',
      title: 'Converted Work',
      medium: 'Acrylic on canvas',
    });
    const converted = await createLotFromSubmission(env, admin, res.submission.id, {
      basePricePaise: 5_000_000,
      estimateLowPaise: 4_500_000,
      estimateHighPaise: 6_000_000,
      status: 'live',
      panelMemberIds: [member.member.id],
    });
    expect(converted.lot.lotNo).toMatch(/^SE-\d{3}$/);

    const valuation = await recordValuation(env, admin, {
      lotId: converted.lot.id,
      basePricePaise: 5_500_000,
      reasoning: 'Comparables reviewed by the Panel',
    });
    expect(valuation.valuation.status).toBe('approved');

    const adminLots = await listAdminLots(env);
    const created = adminLots.lots.find((l) => l.lot.id === converted.lot.id);
    expect(created?.lot.basePricePaise).toBe(5_500_000);

    const publicList = await api('/api/secondary/lots');
    const body = (await publicList.json()) as { data: { lots: Array<{ id: number }> } };
    expect(body.data.lots.some((l) => l.id === converted.lot.id)).toBe(true);
  });

  it('fails closed when payments are not configured and test mode is not enabled', async () => {
    const env = await secondaryEnv();
    const failClosed = { ...env, SECONDARY_PAYMENTS_TEST_MODE: undefined } as unknown as Env;
    await expect(createCheckoutOrder(failClosed, buyer, 1)).rejects.toMatchObject({
      code: 'PAYMENTS_NOT_CONFIGURED',
    });
  });

  it('verifies the secondary Razorpay webhook signature and finalizes idempotently', async () => {
    const env = await secondaryEnv();
    const realKeys = {
      ...env,
      RAZORPAY_KEY_ID: 'rzp_live_test',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec_test',
    } as unknown as Env;
    const order = await env.SECONDARY_DB.prepare(
      'SELECT id, payment_ref FROM orders ORDER BY id DESC LIMIT 1',
    ).first<{ id: number; payment_ref: string }>();
    expect(order?.payment_ref).toBeTruthy();
    const body = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_wh_1', order_id: order?.payment_ref } } },
    });
    const sig = createHmac('sha256', 'whsec_test').update(body).digest('hex');
    const processed = await handleSecondaryRazorpayWebhook(realKeys, body, sig);
    expect(processed.received).toBe(true);
    expect(processed.processed).toBe(true);
    await expect(
      handleSecondaryRazorpayWebhook(realKeys, body, 'bad-signature'),
    ).rejects.toMatchObject({ code: 'INVALID_WEBHOOK_SIGNATURE' });
    const unknownBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { order_id: 'order_unknown' } } },
    });
    const unknownSig = createHmac('sha256', 'whsec_test').update(unknownBody).digest('hex');
    const ignored = await handleSecondaryRazorpayWebhook(realKeys, unknownBody, unknownSig);
    expect(ignored.processed).toBe(false);
    // HTTP webhook route is fail-closed without configured keys/secret.
    const httpRes = await api('/api/secondary/razorpay/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'x' },
      body: '{}',
    });
    expect(httpRes.status).toBeGreaterThanOrEqual(400);
  });

  it('keeps submission media private behind signed URLs and publishes only on conversion', async () => {
    const env = await secondaryEnv();
    const r2 = await mf.getR2Bucket('MEDIA');
    const key = 'secondary-submissions/user_buyer_flow/photo.jpg';
    await r2.put(key, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), {
      httpMetadata: { contentType: 'image/jpeg' },
    });
    expect((await api('/media/' + key)).status).toBe(404);
    const signed = await signSubmissionMediaUrl(env, key);
    const params = new URL('http://x' + signed).searchParams;
    expect(await verifySubmissionMediaSignature(env, key, params.get('exp') ?? '', 'bad')).toBe(
      false,
    );
    const good = await api(signed);
    expect(good.status).toBe(200);
    expect(good.headers.get('content-type')).toContain('image/jpeg');
    const bad = await api(signed.replace(/sig=[a-f0-9]+/, 'sig=deadbeef'));
    expect(bad.status).toBe(403);

    const sub = await createSubmission(env, buyer, {
      artistName: 'Media Artist',
      title: 'Media Work',
      medium: 'Photography',
      images: [key],
    });
    const converted = await createLotFromSubmission(env, admin, sub.submission.id, {
      basePricePaise: 2_000_000,
      status: 'live',
    });
    const detail = await api('/api/secondary/lots/' + converted.lot.id);
    const body = (await detail.json()) as {
      data: { lot: { images: Array<{ url: string }> } };
    };
    expect(body.data.lot.images[0]?.url).toMatch(/^\/media\/secondary-lots\//);
    const publicImg = await api(body.data.lot.images[0]!.url);
    expect(publicImg.status).toBe(200);
    const adminList = await listAdminSubmissions(env);
    const row = adminList.submissions.find((s) => s.submission.title === 'Media Work');
    expect(row?.images[0]?.url).toContain('/api/secondary/media/');
    expect((await api(row?.images[0]?.url ?? '')).status).toBe(200);
  });
});

describe('Secondary Exchange authenticated HTTP flow (signed Clerk JWTs)', () => {
  const buyerToken = mintToken({ sub: 'user_http_buyer', email: 'http.buyer@test.dev' });
  const buyer2Token = mintToken({ sub: 'user_http_buyer2', email: 'http.buyer2@test.dev' });
  const sellerToken = mintToken({ sub: 'user_http_seller', email: 'http.seller@test.dev' });
  const adminToken = mintToken({
    sub: 'user_http_admin',
    email: 'hkborah@gmail.com',
    first: 'Platform',
    last: 'Admin',
  });
  const authHeaders = (token: string) => ({
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
  });

  it('rejects missing and tampered tokens', async () => {
    expect((await api('/api/secondary/submissions/mine')).status).toBe(401);
    const tampered = buyerToken.slice(0, -2) + (buyerToken.endsWith('AA') ? 'BB' : 'AA');
    const res = await api('/api/secondary/submissions/mine', {
      headers: { authorization: `Bearer ${tampered}` },
    });
    expect(res.status).toBe(401);
  });

  it('runs upload, submission, bid, close, checkout, verify and delivery over HTTP', async () => {
    // Upload a real (tiny) JPEG through the authenticated endpoint.
    const upload = await api('/api/secondary/uploads', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${sellerToken}`,
        'content-type': 'image/jpeg',
        'x-content-type': 'image/jpeg',
        'x-filename': 'http.jpg',
      },
      body: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    });
    expect(upload.status).toBe(201);
    const uploadBody = (await upload.json()) as {
      data: { key: string; url: string; expiresInSeconds: number };
    };
    expect(uploadBody.data.key.startsWith('secondary-submissions/user_http_seller/')).toBe(true);
    expect(uploadBody.data.url).toContain('/api/secondary/media/');
    expect((await api(uploadBody.data.url)).status).toBe(200);
    expect((await api('/media/' + uploadBody.data.key)).status).toBe(404);

    // Buyer submits the work with the uploaded key.
    const subRes = await api('/api/secondary/submissions', {
      method: 'POST',
      headers: authHeaders(sellerToken),
      body: JSON.stringify({
        artistName: 'HTTP Artist',
        title: 'HTTP Work',
        medium: 'Oil',
        images: [uploadBody.data.key],
      }),
    });
    expect(subRes.status).toBe(201);
    const subBody = (await subRes.json()) as { data: { submission: { id: number } } };

    // Non-admin cannot convert.
    const forbidden = await api(
      `/api/admin/secondary/submissions/${subBody.data.submission.id}/lot`,
      {
        method: 'POST',
        headers: authHeaders(buyerToken),
        body: JSON.stringify({ basePricePaise: 1_000_000 }),
      },
    );
    expect(forbidden.status).toBe(403);

    // Admin converts to a live lot.
    const closesAt = new Date(Date.now() + 86_400_000).toISOString();
    const convertRes = await api(
      `/api/admin/secondary/submissions/${subBody.data.submission.id}/lot`,
      {
        method: 'POST',
        headers: authHeaders(adminToken),
        body: JSON.stringify({
          basePricePaise: 1_000_000,
          sellerContractedPaise: 900_000,
          status: 'live',
          closeMode: 'fixed',
          closesAt,
        }),
      },
    );
    expect(convertRes.status).toBe(201);
    const convertBody = (await convertRes.json()) as { data: { lot: { id: number } } };
    const lotId = convertBody.data.lot.id;

    // First bid from buyer, higher bid from buyer2.
    const bid1 = await api(`/api/secondary/lots/${lotId}/bids`, {
      method: 'POST',
      headers: authHeaders(buyerToken),
      body: JSON.stringify({ amountPaise: 1_000_000 }),
    });
    expect(bid1.status).toBe(201);
    const bid2 = await api(`/api/secondary/lots/${lotId}/bids`, {
      method: 'POST',
      headers: authHeaders(buyer2Token),
      body: JSON.stringify({ amountPaise: 1_010_000 }),
    });
    expect(bid2.status).toBe(201);
    // Below increment → 400 BID_TOO_LOW.
    const low = await api(`/api/secondary/lots/${lotId}/bids`, {
      method: 'POST',
      headers: authHeaders(buyerToken),
      body: JSON.stringify({ amountPaise: 1_015_000 }),
    });
    expect(low.status).toBe(400);
    expect(((await low.json()) as { error: { code: string } }).error.code).toBe('BID_TOO_LOW');

    // Admin closes the lot.
    const closeRes = await api(`/api/admin/secondary/lots/${lotId}`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({ status: 'closed' }),
    });
    expect(closeRes.status).toBe(200);

    // Non-winner cannot check out.
    const notWinner = await api(`/api/secondary/lots/${lotId}/checkout`, {
      method: 'POST',
      headers: authHeaders(buyerToken),
      body: '{}',
    });
    expect(notWinner.status).toBe(403);

    // Winner checks out in explicit test mode.
    const checkoutRes = await api(`/api/secondary/lots/${lotId}/checkout`, {
      method: 'POST',
      headers: authHeaders(buyer2Token),
      body: '{}',
    });
    expect(checkoutRes.status).toBe(201);
    const checkoutBody = (await checkoutRes.json()) as {
      data: { order: { id: number; totalPaise: number } };
    };
    expect(checkoutBody.data.order.totalPaise).toBe(
      1_010_000 + Math.round((1_010_000 * 1250) / 10000),
    );

    const verifyRes = await api(`/api/secondary/orders/${checkoutBody.data.order.id}/verify`, {
      method: 'POST',
      headers: authHeaders(buyer2Token),
      body: JSON.stringify({ razorpayPaymentId: 'pay_http', razorpaySignature: 'test-mode' }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as {
      data: { order: { paymentStatus: string; escrowStatus: string } };
    };
    expect(verifyBody.data.order.paymentStatus).toBe('paid');
    expect(verifyBody.data.order.escrowStatus).toBe('funded');

    const ordersRes = await api('/api/secondary/orders', {
      headers: { authorization: `Bearer ${buyer2Token}` },
    });
    const ordersBody = (await ordersRes.json()) as {
      data: { orders: Array<{ id: number }> };
    };
    expect(ordersBody.data.orders.some((o) => o.id === checkoutBody.data.order.id)).toBe(true);

    const delivered = await api(
      `/api/admin/secondary/orders/${checkoutBody.data.order.id}/delivered`,
      {
        method: 'PATCH',
        headers: authHeaders(adminToken),
        body: '{}',
      },
    );
    expect(delivered.status).toBe(200);
    const deliveredBody = (await delivered.json()) as {
      data: { order: { escrowStatus: string; netToConsignorPaise: number } };
    };
    expect(deliveredBody.data.order.escrowStatus).toBe('released');
    expect(deliveredBody.data.order.netToConsignorPaise).toBe(900_000);

    const ledgerRes = await api(`/api/secondary/lots/${lotId}/ledger`);
    const ledgerBody = (await ledgerRes.json()) as {
      data: { events: Array<{ eventType: string }> };
    };
    const types = ledgerBody.data.events.map((e) => e.eventType);
    expect(types).toContain('auction_closed');
    expect(types).toContain('sale_recorded');
    expect(types).toContain('escrow_released');
  });
});
