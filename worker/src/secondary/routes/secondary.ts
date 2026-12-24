import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../../db/client';
import { ok, parseOrThrow } from '../../core/http';
import * as lots from '../domain/lots';

const app = new Hono<{ Bindings: Env }>();

const idSchema = z.coerce.number().int().positive();

/** Public Secondary Exchange lots (auction listings). */
app.get('/api/secondary/lots', async (c) => ok(c, await lots.listSecondaryLots(c.env)));

/** Public Secondary Exchange lot detail. */
app.get('/api/secondary/lots/:id', async (c) => {
  const id = parseOrThrow(idSchema, c.req.param('id'));
  return ok(c, await lots.getSecondaryLot(c.env, id));
});

export default app;
