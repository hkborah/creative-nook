import type { Env } from '../db/client';
import { ValidationError } from '../core/errors';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

/** Detect a real image type from magic bytes (blocks HTML/SVG disguised uploads). */
function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return null;
}

export interface ArtworkImageInput {
  contentType: string;
  filename: string;
  data: ArrayBuffer;
}

/** Shared validation: type allowlist, size cap and magic-byte sniffing. */
function validateImageInput(input: ArtworkImageInput): { contentType: string; safe: string } {
  const contentType = input.contentType.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new ValidationError(
      'Only JPEG, PNG, WebP, GIF or AVIF images are allowed',
      'UNSUPPORTED_MEDIA_TYPE',
    );
  }
  if (input.data.byteLength === 0) {
    throw new ValidationError('Empty upload', 'EMPTY_UPLOAD');
  }
  if (input.data.byteLength > MAX_UPLOAD_BYTES) {
    throw new ValidationError('Image too large (maximum 10 MB)', 'UPLOAD_TOO_LARGE');
  }
  const sniffed = sniffImageType(new Uint8Array(input.data));
  if (!sniffed || sniffed !== contentType) {
    throw new ValidationError(
      'File content does not match its content type',
      'INVALID_UPLOAD_TYPE',
    );
  }
  const safe = input.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'upload.jpg';
  return { contentType: sniffed, safe };
}

/**
 * Validate and store an artwork image in R2. Enforces a type allowlist, real
 * content sniffing (not just the declared header) and a 10 MB size cap.
 */
export async function storeArtworkImage(
  env: Env,
  sellerId: string,
  input: ArtworkImageInput,
): Promise<{ key: string }> {
  const { contentType, safe } = validateImageInput(input);
  const key = `artworks/${sellerId}/${Date.now()}-${safe}`;
  await env.MEDIA.put(key, input.data, { httpMetadata: { contentType } });
  return { key };
}

/**
 * Validate and store a Secondary Exchange submission image in R2. Same hardening
 * as artwork uploads, but available to any signed-in user (no seller gate).
 */
export async function storeSecondarySubmissionImage(
  env: Env,
  clerkUserId: string,
  input: ArtworkImageInput,
): Promise<{ key: string }> {
  const { contentType, safe } = validateImageInput(input);
  const key = `secondary-submissions/${clerkUserId}/${Date.now()}-${safe}`;
  await env.MEDIA.put(key, input.data, { httpMetadata: { contentType } });
  return { key };
}
