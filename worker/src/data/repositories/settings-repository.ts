import { eq } from 'drizzle-orm';
import type { DB, Env } from '../../db/client';
import { settings } from '../../db/schema';
import { DEFAULT_SETTINGS, type PricingSettings } from '../../../../shared/pricing';

export type AppSettings = PricingSettings & {
  adminEmail: string;
};

/** Read pricing settings from D1 with env/default fallbacks. */
export async function readSettings(db: DB, env: Env): Promise<AppSettings> {
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings).all();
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
    roundTo100Enabled: map['roundTo100Enabled']
      ? map['roundTo100Enabled'] === 'true'
      : DEFAULT_SETTINGS.roundTo100Enabled,
    adminEmail: env.CN_ADMIN_EMAIL,
  };
}

/** Upsert one setting (numeric values are stored as strings). */
export async function writeSetting(db: DB, key: string, value: string): Promise<void> {
  const existing = await db
    .select({ key: settings.key })
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);
  if (existing.length) {
    await db.update(settings).set({ value }).where(eq(settings.key, key));
  } else {
    await db.insert(settings).values({ key, value });
  }
}
