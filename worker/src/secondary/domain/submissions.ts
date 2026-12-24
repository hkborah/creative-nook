import type { Env } from '../../db/client';
import { InternalError, ValidationError } from '../../core/errors';
import { initSecondaryDb } from '../db/client';
import { isOwnSubmissionKey, parseSubmissionImageKeys, signSubmissionMediaUrl } from './media';
import * as consignorsRepo from '../data/repositories/consignors-repository';
import * as submissionsRepo from '../data/repositories/submissions-repository';

export interface SecondaryUserCtx {
  clerkId: string;
  email: string;
  name: string;
}

export interface SubmissionInput {
  artistName: string;
  title: string;
  year?: string;
  medium?: string;
  dimensionsText?: string;
  description?: string;
  provenanceSummary?: string;
  /** R2 image URLs uploaded beforehand through /api/secondary/uploads. */
  images?: string[];
}

/** Record a consignment enquiry; creates/updates the consignor record from Clerk. */
export async function createSubmission(env: Env, ctx: SecondaryUserCtx, input: SubmissionInput) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const displayName = ctx.name || ctx.email.split('@')[0] || 'Collector';
  const consignorId = await consignorsRepo.upsertConsignorByClerkId(db, {
    clerkUserId: ctx.clerkId,
    name: displayName,
    email: ctx.email,
  });
  const images = (input.images ?? []).slice(0, 12);
  if (images.some((key) => !isOwnSubmissionKey(ctx.clerkId, key))) {
    throw new ValidationError(
      'Each image must be uploaded through /api/secondary/uploads first',
      'INVALID_IMAGE_REFERENCE',
    );
  }
  const row = await submissionsRepo.insertSubmission(db, {
    consignorId,
    artistName: input.artistName,
    title: input.title,
    year: input.year ?? null,
    medium: input.medium ?? null,
    dimensionsText: input.dimensionsText ?? null,
    description: input.description ?? null,
    provenanceSummary: input.provenanceSummary ?? null,
    imagesJson: JSON.stringify(images),
    status: 'submitted',
  });
  if (!row) {
    throw new InternalError('Could not record the submission', 'SUBMISSION_FAILED');
  }
  return { submission: row };
}

export async function listMySubmissions(env: Env, ctx: SecondaryUserCtx) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const consignor = await consignorsRepo.findConsignorByClerkId(db, ctx.clerkId);
  if (!consignor) return { submissions: [] };
  const rows = await submissionsRepo.listSubmissionsByConsignor(db, consignor.id);
  const submissions = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      images: await Promise.all(
        parseSubmissionImageKeys(row.imagesJson).map(async (key) => ({
          key,
          url: await signSubmissionMediaUrl(env, key),
        })),
      ),
    })),
  );
  return { submissions };
}
