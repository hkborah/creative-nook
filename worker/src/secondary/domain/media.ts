import type { Env } from '../../db/client';

const encoder = new TextEncoder();

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when the R2 key belongs to this Clerk user's private submission uploads. */
export function isOwnSubmissionKey(clerkId: string, key: string): boolean {
  const prefix = `secondary-submissions/${clerkId}/`;
  if (!key.startsWith(prefix)) return false;
  const rest = key.slice(prefix.length);
  return rest.length > 0 && !rest.includes('/') && !rest.includes('..');
}

/**
 * Parse stored submission images. New rows store R2 keys; legacy rows stored
 * public /media URLs, which are normalised back to keys.
 */
export function parseSubmissionImageKeys(imagesJson: string | null): string[] {
  if (!imagesJson) return [];
  try {
    const parsed = JSON.parse(imagesJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((value) => {
      if (typeof value !== 'string') return [];
      if (value.startsWith('secondary-submissions/')) return [value];
      if (value.startsWith('/media/secondary-submissions/')) {
        return [value.slice('/media/'.length)];
      }
      return [];
    });
  } catch {
    return [];
  }
}

/** Time-limited signed URL for private submission media (served by /api/secondary/media/*). */
export async function signSubmissionMediaUrl(
  env: Env,
  key: string,
  ttlSeconds = 3600,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await hmacSha256Hex(env.CLERK_SECRET_KEY, `${key}|${exp}`);
  return `/api/secondary/media/${key}?exp=${exp}&sig=${sig}`;
}

export async function verifySubmissionMediaSignature(
  env: Env,
  key: string,
  exp: string,
  sig: string,
): Promise<boolean> {
  const expNumber = Number(exp);
  if (!Number.isInteger(expNumber) || expNumber < Math.floor(Date.now() / 1000)) return false;
  const expected = await hmacSha256Hex(env.CLERK_SECRET_KEY, `${key}|${expNumber}`);
  return safeEqual(expected, sig);
}

/**
 * Copy private submission images into the public lot media prefix at
 * conversion time; returns the public R2 keys (served by /media/*).
 */
export async function copySubmissionImagesToLot(
  env: Env,
  keys: string[],
  artworkId: number,
): Promise<string[]> {
  const out: string[] = [];
  for (const [index, key] of keys.entries()) {
    const obj = await env.MEDIA.get(key);
    if (!obj) continue;
    const base = key.split('/').pop() ?? 'image.jpg';
    const clean = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'image.jpg';
    const publicKey = `secondary-lots/${artworkId}/${Date.now()}-${index}-${clean}`;
    await env.MEDIA.put(publicKey, obj.body, { httpMetadata: obj.httpMetadata });
    out.push(publicKey);
  }
  return out;
}
