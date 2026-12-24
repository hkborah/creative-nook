import type { Env } from '../../db/client';
import { initSecondaryDb } from '../db/client';
import * as lotsRepo from '../data/repositories/lots-repository';
import { NotFoundError } from '../../core/errors';

/** Public Secondary Exchange lots (auction listings). */
export async function listSecondaryLots(env: Env) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  return { lots: await lotsRepo.listPublicLots(db) };
}

/** Public Secondary Exchange lot detail. */
export async function getSecondaryLot(env: Env, id: number) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const lot = await lotsRepo.findPublicLotById(db, id);
  if (!lot) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  return { lot };
}
