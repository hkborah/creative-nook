import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from './schema';

export type DB = DrizzleD1Database<typeof schema>;

/** Create a Drizzle client bound to the D1 database. */
export function initDb(d1: D1Database): DB {
  return drizzle(d1, { schema });
}

export interface Env {
  DB: D1Database;
  /** Secondary Exchange database (artworks, lots, bids, orders, ledger). */
  SECONDARY_DB: D1Database;
  /** Secondary Exchange panel members / insurers directory database. */
  SECONDARY_PANEL_DB: D1Database;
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
  /** Optional PEM public key for local Clerk JWT verification (avoids Backend API JWKS fetch). */
  CLERK_JWT_KEY?: string;
  CLERK_PUBLISHABLE_KEY: string;
  /** Secondary Exchange payments: explicit demo test-mode opt-in ("true"). Fail-closed otherwise. */
  SECONDARY_PAYMENTS_TEST_MODE?: string;
  FRONTEND_ORIGIN: string;
}
