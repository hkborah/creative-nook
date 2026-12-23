import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../db/client';
import { initDb } from '../db/client';
import { requireAuth } from '../auth';
import { requireApprovedSeller } from '../middleware/seller';
import { rateLimit } from '../middleware/rate-limit';
import { ok, parseOrThrow, readJson } from '../core/http';
import * as certificates from '../domain/certificates';

const app = new Hono<{ Bindings: Env }>();

const idSchema = z.coerce.number().int().positive();

const certificateInputSchema = z.object({
  artistRef: z.string().trim().max(100).optional(),
  provenance: z.string().trim().max(2000).optional(),
  exhibitionHistory: z.string().trim().max(2000).optional(),
  publicationReferences: z.string().trim().max(2000).optional(),
});

/** Generate (or return the existing) artist-issued Certificate of Authenticity. */
app.post(
  '/api/artworks/:id/certificate',
  requireAuth,
  requireApprovedSeller,
  rateLimit({ scope: 'coa-generate', limit: 10, windowSeconds: 60, key: (c) => c.get('clerkId') }),
  async (c) => {
    const db = initDb(c.env.DB);
    const id = parseOrThrow(idSchema, c.req.param('id'));
    const body = parseOrThrow(certificateInputSchema, await readJson(c));
    const result = await certificates.generateCertificate(
      db,
      { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') },
      id,
      body,
    );
    return ok(c, result);
  },
);

/** Certificate metadata (artist or admin). */
app.get('/api/artworks/:id/certificate', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(
    c,
    await certificates.getCertificate(
      db,
      { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') },
      id,
    ),
  );
});

/** Download the printable PDF of the (single) certificate for the artwork. */
app.get('/api/artworks/:id/certificate/pdf', requireAuth, async (c) => {
  const db = initDb(c.env.DB);
  const id = parseOrThrow(idSchema, c.req.param('id'));
  const result = await certificates.getCertificatePdf(
    db,
    c.env,
    { clerkId: c.get('clerkId'), isAdmin: c.get('isAdmin') },
    id,
  );
  const body = result.pdf.buffer.slice(
    result.pdf.byteOffset,
    result.pdf.byteOffset + result.pdf.byteLength,
  ) as ArrayBuffer;
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${result.filename}"`,
      'Cache-Control': 'no-store',
      'X-Certificate-Ref': result.certificateRef,
    },
  });
});

export default app;
