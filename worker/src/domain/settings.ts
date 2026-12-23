import type { DB, Env } from '../db/client';
import { readSettings, writeSetting } from '../data/repositories/settings-repository';

export interface SettingsInput {
  commissionBps?: number;
  gstRateBps?: number;
  tdsRateBps?: number;
  tcsRateBps?: number;
  roundTo100Enabled?: boolean;
}

/** Public pricing constants (for cart display before any quote). */
export async function getPublicSettings(db: DB, env: Env) {
  const settings = await readSettings(db, env);
  return {
    commissionBps: settings.commissionBps,
    gstRateBps: settings.gstRateBps,
    roundTo100Enabled: settings.roundTo100Enabled,
  };
}

/** Full admin settings (includes operator email). */
export async function getAdminSettings(db: DB, env: Env) {
  return { settings: await readSettings(db, env) };
}

/** Persist pricing settings supplied by an admin. */
export async function updateAdminSettings(db: DB, input: SettingsInput): Promise<{ ok: true }> {
  if (input.commissionBps !== undefined)
    await writeSetting(db, 'commissionBps', String(input.commissionBps));
  if (input.gstRateBps !== undefined)
    await writeSetting(db, 'gstRateBps', String(input.gstRateBps));
  if (input.tdsRateBps !== undefined)
    await writeSetting(db, 'tdsRateBps', String(input.tdsRateBps));
  if (input.tcsRateBps !== undefined)
    await writeSetting(db, 'tcsRateBps', String(input.tcsRateBps));
  if (input.roundTo100Enabled !== undefined) {
    await writeSetting(db, 'roundTo100Enabled', String(input.roundTo100Enabled));
  }
  return { ok: true };
}
