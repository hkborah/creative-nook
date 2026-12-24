import { verifyToken } from '@clerk/backend';
import type { Context, Next } from 'hono';
import type { Env } from './db/client';
import { ForbiddenError, UnauthorizedError } from './core/errors';

/**
 * Clerk JWT verification middleware. Expects `Authorization: Bearer <session token>`
 * from the frontend. Populates c.var('clerkId') / c.var('email') / c.var('name') /
 * c.var('isAdmin') / c.var('isSuperAdmin').
 */

declare module 'hono' {
  interface ContextVariableMap {
    clerkId: string;
    email: string;
    name: string;
    isAdmin: boolean;
    isSuperAdmin: boolean;
  }
}

/** Verify the Clerk session token and populate clerkId/email/name/isAdmin/isSuperAdmin. */
export async function requireAuth(c: Context<{ Bindings: Env }>, next: Next) {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    throw new UnauthorizedError('Authentication required');
  }

  let claims;
  try {
    claims = c.env.CLERK_JWT_KEY
      ? await verifyToken(token, { jwtKey: c.env.CLERK_JWT_KEY })
      : await verifyToken(token, { secretKey: c.env.CLERK_SECRET_KEY });
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }

  let email = (claims.email as string | undefined) ?? '';
  let firstName = (claims.first_name as string | undefined) ?? '';
  let lastName = (claims.last_name as string | undefined) ?? '';
  // Clerk session tokens only carry the email/name claims if the instance's
  // "Customize session token" is configured. Fall back to the Backend API so
  // admin detection and user sync work with the default token as well.
  if (!email && claims.sub) {
    const res = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(claims.sub)}`, {
      headers: { Authorization: `Bearer ${c.env.CLERK_SECRET_KEY}` },
    });
    if (res.ok) {
      const u = (await res.json()) as {
        email_addresses?: { id: string; email_address: string }[];
        primary_email_address_id?: string | null;
        first_name?: string | null;
        last_name?: string | null;
      };
      const primary =
        u.email_addresses?.find((e) => e.id === u.primary_email_address_id) ??
        u.email_addresses?.[0];
      email = primary?.email_address ?? '';
      firstName = u.first_name ?? firstName;
      lastName = u.last_name ?? lastName;
    }
  }

  const normalizedEmail = email.trim().toLowerCase();
  const superAdminEmail = (c.env.CN_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const additionalAdmins = (c.env.CN_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isSuperAdmin = normalizedEmail !== '' && normalizedEmail === superAdminEmail;
  const isAdmin = isSuperAdmin || additionalAdmins.includes(normalizedEmail);

  c.set('clerkId', claims.sub);
  c.set('email', email);
  c.set('name', `${firstName} ${lastName}`.trim());
  c.set('isAdmin', isAdmin);
  c.set('isSuperAdmin', isSuperAdmin);
  await next();
}

/** Allow only admin callers (throws ForbiddenError otherwise). */
export async function requireAdmin(c: Context<{ Bindings: Env }>, next: Next) {
  if (!c.get('isAdmin')) {
    throw new ForbiddenError('Admin access required');
  }
  await next();
}
