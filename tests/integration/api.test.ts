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
      d1Databases: ['DB'],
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
  const db = await mf.getD1Database('DB');
  const migrationsDir = path.join(ROOT, 'worker/migrations');
  for (const file of fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    for (const stmt of sql
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean)) {
      await db.prepare(stmt).run();
    }
  }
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
