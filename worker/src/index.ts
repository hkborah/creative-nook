import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { timeout } from 'hono/timeout';
import { ZodError } from 'zod';
import type { Env } from './db/client';
import { AppError, InternalError, NotFoundError, ValidationError } from './core/errors';
import { fail, ok, securityHeaders } from './core/http';
import { logger } from './core/logger';
import artworksRoutes from './routes/artworks';
import checkoutRoutes from './routes/checkout';
import sellerRoutes from './routes/seller';
import adminRoutes from './routes/admin';
import miscRoutes from './routes/misc';
import certificatesRoutes from './routes/certificates';
import secondaryRoutes from './secondary/routes/secondary';
import secondaryAdminRoutes from './secondary/routes/admin-secondary';

/**
 * Creative Nook API — Cloudflare Worker (Hono).
 * The single source of truth for pricing, payments, dispatch and inventory.
 * Every JSON response uses the { data, meta, error } envelope.
 */
const app = new Hono<{ Bindings: Env }>();

app.use('*', securityHeaders);
app.use('/api/*', timeout(15000));
app.use(
  '*',
  cors({
    origin: (origin, c) => {
      if (!origin) return null;
      const configured = c.env.FRONTEND_ORIGIN?.trim();
      if (configured && origin === configured) return origin;
      if (origin === 'https://creativenook.pages.dev' || origin === 'http://localhost:5173') {
        return origin;
      }
      try {
        const url = new URL(origin);
        // Preview deployments: <hash>.creativenook.pages.dev
        if (url.protocol === 'https:' && url.hostname.endsWith('.creativenook.pages.dev')) {
          return origin;
        }
      } catch {
        return null;
      }
      return null;
    },
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'X-Content-Type',
      'X-Filename',
      'X-Razorpay-Signature',
    ],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.get('/api/health', (c) => ok(c, { ok: true, service: 'creativenook-api' }));

app.route('/', miscRoutes);
app.route('/', certificatesRoutes);
app.route('/', secondaryRoutes);
app.route('/', secondaryAdminRoutes);
app.route('/', artworksRoutes);
app.route('/', checkoutRoutes);
app.route('/', sellerRoutes);
app.route('/', adminRoutes);

app.onError((err, c) => {
  if (err instanceof AppError) {
    return fail(c, err);
  }
  if (err instanceof ZodError) {
    return fail(c, new ValidationError(err.issues[0]?.message ?? 'Invalid input'));
  }
  if (err instanceof HTTPException) {
    const code = err.status === 504 ? 'REQUEST_TIMEOUT' : `HTTP_${err.status}`;
    return fail(c, new AppError(code, err.message || 'Request failed', err.status));
  }
  logger.error('Unhandled API error', {
    message: err instanceof Error ? err.message : String(err),
    path: c.req.path,
    method: c.req.method,
  });
  return fail(c, new InternalError());
});

app.notFound((c) => fail(c, new NotFoundError()));

export default app;
