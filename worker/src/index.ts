import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './db/client';
import artworksRoutes from './routes/artworks';
import checkoutRoutes from './routes/checkout';
import sellerRoutes from './routes/seller';
import adminRoutes from './routes/admin';
import miscRoutes from './routes/misc';

/**
 * Creative Nook API — Cloudflare Worker (Hono).
 * The single source of truth for pricing, payments, dispatch and inventory.
 */
const app = new Hono<{ Bindings: Env }>();

app.use(
  '*',
  cors({
    origin: (origin) => origin, // dev: Vite on 5173; prod: same origin via Pages
    allowHeaders: ['Content-Type', 'Authorization', 'X-Content-Type', 'X-Filename', 'X-Razorpay-Signature'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.get('/api/health', (c) => c.json({ ok: true, service: 'creativenook-api' }));

app.route('/', miscRoutes);
app.route('/', artworksRoutes);
app.route('/', checkoutRoutes);
app.route('/', sellerRoutes);
app.route('/', adminRoutes);

app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
});

app.notFound((c) => c.json({ error: 'Not found' }, 404));

export default app;
