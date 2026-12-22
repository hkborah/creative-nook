import { verifyToken } from '@clerk/backend';
import type { Context, Next } from 'hono';
import type { Env } from './db/client';

/**
 * Clerk JWT verification middleware. Expects `Authorization: Bearer <session token>`
 * from the frontend. Populates c.var('clerkId') / c.var('email') / c.var('role').
 */

declare module 'hono' {
  interface ContextVariableMap {
    clerkId: string;
    email: string;
    name: string;
    isAdmin: boolean;
  }
}

export async function requireAuth(c: Context<{ Bindings: Env }>, next: Next) {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  try {
    const claims = await verifyToken(token, {
      secretKey: c.env.CLERK_SECRET_KEY,
    });
    const email = (claims.email as string | undefined) ?? '';
    const firstName = (claims.first_name as string | undefined) ?? '';
    const lastName = (claims.last_name as string | undefined) ?? '';
    c.set('clerkId', claims.sub);
    c.set('email', email);
    c.set('name', `${firstName} ${lastName}`.trim());
    c.set('isAdmin', email === c.env.CN_ADMIN_EMAIL);
    await next();
  } catch {
    return c.json({ error: 'Invalid or expired token' }, 401);
  }
}

export async function requireAdmin(c: Context<{ Bindings: Env }>, next: Next) {
  if (!c.get('isAdmin')) {
    return c.json({ error: 'Admin access required' }, 403);
  }
  await next();
}
