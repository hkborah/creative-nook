import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'node_modules/.cache/p2-test-worker');

let mf: Miniflare;

function api(pathname: string, init?: Record<string, unknown>) {
  return mf.dispatchFetch(`http://localhost${pathname}`, init as never);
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
      estimateLowPaise: 120_000_000,
      estimateHighPaise: 180_000_000,
      bidIncrementPaise: 5_000_000,
      buyerPremiumBps: 1250,
      sellerCommissionBps: 1000,
      bidCount: 0,
      highestBidPaise: null,
    });
    expect(first.artwork.artistName).toBe('Prabhakar Barwe');
    expect(first.artwork.title).toBe('The Cloud Series');
    expect(first.artwork.year).toBe('1994');
    expect(first.images[0]?.url).toBe('/secondary/lots/barwe.svg');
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
