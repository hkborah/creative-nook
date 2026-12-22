import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import { eq } from 'drizzle-orm';
import * as schema from './schema';
import { DEFAULT_SETTINGS, type PricingSettings } from '../../../shared/pricing';

export type DB = DrizzleD1Database<typeof schema>;

export function initDb(d1: D1Database): DB {
  return drizzle(d1, { schema });
}

/* ---------- settings ---------- */

export type AppSettings = PricingSettings & {
  adminEmail: string;
};

export async function getSettings(db: DB, env: Env): Promise<AppSettings> {
  const rows = await db.select().from(schema.settings);
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;

  const num = (key: string, fallback: number): number => {
    const v = Number(map[key]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };

  return {
    commissionBps: num('commissionBps', DEFAULT_SETTINGS.commissionBps),
    gstRateBps: num('gstRateBps', DEFAULT_SETTINGS.gstRateBps),
    tdsRateBps: num('tdsRateBps', DEFAULT_SETTINGS.tdsRateBps),
    tcsRateBps: num('tcsRateBps', DEFAULT_SETTINGS.tcsRateBps),
    roundTo100Enabled: map['roundTo100Enabled'] ? map['roundTo100Enabled'] === 'true' : DEFAULT_SETTINGS.roundTo100Enabled,
    adminEmail: env.CN_ADMIN_EMAIL,
  };
}

export async function setSetting(db: DB, key: string, value: string): Promise<void> {
  await db
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  KV: KVNamespace;
  CN_ADMIN_EMAIL: string;
  CN_ADMIN_EMAILS?: string;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
  SHIPROCKET_EMAIL: string;
  SHIPROCKET_PASSWORD: string;
  SHIPROCKET_WEBHOOK_TOKEN: string;
  CLERK_SECRET_KEY: string;
  CLERK_PUBLISHABLE_KEY: string;
  FRONTEND_ORIGIN: string;
}
