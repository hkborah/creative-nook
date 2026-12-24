import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as secondarySchema from './schema';
import * as panelSchema from './panel-schema';

export type SecondaryDB = DrizzleD1Database<typeof secondarySchema>;
export type PanelDB = DrizzleD1Database<typeof panelSchema>;

/** Drizzle client bound to the Secondary Exchange database. */
export function initSecondaryDb(d1: D1Database): SecondaryDB {
  return drizzle(d1, { schema: secondarySchema });
}

/** Drizzle client bound to the panel/partners directory database. */
export function initPanelDb(d1: D1Database): PanelDB {
  return drizzle(d1, { schema: panelSchema });
}
