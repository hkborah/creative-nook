import type { DB, Env } from '../db/client';
import * as artworksRepo from '../data/repositories/artworks-repository';
import * as sellersRepo from '../data/repositories/sellers-repository';
import * as ordersRepo from '../data/repositories/orders-repository';
import * as usersRepo from '../data/repositories/users-repository';
import * as certificatesRepo from '../data/repositories/certificates-repository';
import { ConflictError, ForbiddenError, InternalError, NotFoundError } from '../core/errors';
import { logger } from '../core/logger';
import { generateArtistPublicId } from './sellers';
import { buildCoaPdf, formatCoaDate, type CoaImages, type CoaSnapshot } from '../services/coa-pdf';
import { FRAMING_STATES, MEDIUM_TIERS, SUBSTRATES, labelFor } from '../../../shared/taxonomy';

export interface CertificateInput {
  artistRef?: string;
  provenance?: string;
  exhibitionHistory?: string;
  publicationReferences?: string;
}

export interface CertificateMeta {
  artworkId: number;
  certificateRef: string;
  artistRef: string | null;
  issuedAt: string;
  orderId: number | null;
  saleReference: string | null;
  saleDate: string | null;
  downloadPath: string;
}

export interface CertificateActor {
  clerkId: string;
  isAdmin: boolean;
}

const REF_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generate a Creative Nook certificate reference such as CN-COA-2026-AB12CD34. */
function generateCertificateRef(year: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(bytes, (b) => REF_CHARSET[b % REF_CHARSET.length]).join('');
  return `CN-COA-${year}-${code}`;
}

/** Extract the R2 object key from a /media/<key> URL, if present. */
function mediaKeyFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, 'https://local.invalid');
    const marker = '/media/';
    const index = parsed.pathname.indexOf(marker);
    if (index === -1) return null;
    return decodeURIComponent(parsed.pathname.slice(index + marker.length));
  } catch {
    return null;
  }
}

function ownerGuard(art: { sellerId: string }, actor: CertificateActor): void {
  if (art.sellerId !== actor.clerkId && !actor.isAdmin) {
    throw new ForbiddenError(
      'Only the artist who created this artwork can access its Certificate of Authenticity',
    );
  }
}

function metaFromRow(
  row: certificatesRepo.CertificateRow,
  snapshot?: CoaSnapshot | null,
): CertificateMeta {
  let snap = snapshot;
  if (snap === undefined) {
    try {
      snap = JSON.parse(row.snapshotJson) as CoaSnapshot;
    } catch {
      snap = null;
    }
  }
  return {
    artworkId: row.artworkId,
    certificateRef: row.certificateRef,
    artistRef: row.artistRef,
    issuedAt: row.issuedAt,
    orderId: row.orderId,
    saleReference: snap?.saleReference ?? null,
    saleDate: snap?.saleDate ?? null,
    downloadPath: `/api/artworks/${row.artworkId}/certificate/pdf`,
  };
}

function inchesToCm(inches: number): string {
  return String(Math.round(inches * 2.54 * 10) / 10);
}

/**
 * Generate (or return) the single artist-issued Certificate of Authenticity for
 * a sold artwork. All printed fields (artist legal name, public artist id,
 * contact details, sale reference/date and artwork metadata) are read from D1
 * and frozen into an immutable snapshot. Optional provenance/artist-reference
 * text can be supplied once at generation time. PAN, GSTIN, bank and other KYC
 * fields are intentionally excluded.
 */
export async function generateCertificate(
  db: DB,
  actor: CertificateActor,
  artworkId: number,
  input: CertificateInput,
): Promise<{ certificate: CertificateMeta; created: boolean }> {
  const art = await artworksRepo.findArtworkById(db, artworkId);
  if (!art) throw new NotFoundError('Artwork not found');
  ownerGuard(art, actor);

  // Only one certificate per painting: return the existing one unchanged.
  const existing = await certificatesRepo.findCertificateByArtworkId(db, artworkId);
  if (existing) {
    return { certificate: metaFromRow(existing), created: false };
  }

  let seller = await sellersRepo.findSellerByUserId(db, art.sellerId);
  if (!seller) {
    throw new ConflictError('Seller profile not found for this artwork', 'SELLER_PROFILE_MISSING');
  }
  if (!seller.artistPublicId) {
    await sellersRepo.setSellerArtistPublicIdIfMissing(db, seller.userId, generateArtistPublicId());
    seller = await sellersRepo.findSellerByUserId(db, art.sellerId);
  }
  if (!seller) {
    throw new ConflictError('Seller profile not found for this artwork', 'SELLER_PROFILE_MISSING');
  }

  const order = await ordersRepo.findPaidOrderByArtworkId(db, artworkId);
  if (!order) {
    throw new ConflictError(
      'The Certificate of Authenticity can be generated once the artwork has been sold and paid for',
      'COA_REQUIRES_SALE',
    );
  }

  const user = await usersRepo.findUserByClerkId(db, art.sellerId);
  const artistName =
    seller.accountName?.trim() ||
    seller.legalBusinessName?.trim() ||
    user?.name?.trim() ||
    'Artist';

  const addressParts = [
    seller.pickupAddress,
    seller.pickupCity,
    seller.pickupState,
    seller.pickupPincode,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  const artistAddress = addressParts.length ? addressParts.join(', ') : 'Not recorded';
  const artistEmail = user?.email?.trim() || 'Not recorded';
  const artistPhone = seller.pickupContactPhone?.trim() || 'Not recorded';
  const placeRegion = seller.pickupCity?.trim() || seller.pickupState?.trim();
  const artistPlace = placeRegion ? `${placeRegion}, India` : 'India';

  const framingLabel = labelFor(art.framingState, FRAMING_STATES);
  const framed = /unframed/i.test(framingLabel) ? 'Not applicable' : 'Not recorded';
  const creationDate =
    art.creationYear?.trim() ||
    (art.completionDate ? formatCoaDate(art.completionDate) : 'Not recorded');
  const mediumSupport = `${labelFor(art.mediumTier, MEDIUM_TIERS)}; support: ${labelFor(art.substrate, SUBSTRATES)}`;
  const dimensions = `Unframed: ${art.heightIn} x ${art.widthIn} in (${inchesToCm(art.heightIn)} x ${inchesToCm(art.widthIn)} cm); Framed: ${framed}`;
  const signatureInscriptions = art.signatureLocation?.trim() || 'Not recorded';
  const edition = `Unique original painting - not a print, reproduction, or multiple.${art.editionDetails?.trim() ? ` ${art.editionDetails.trim()}` : ''}`;

  const snapshotBase: Omit<CoaSnapshot, 'certificateRef'> = {
    artistReference: input.artistRef?.trim() || null,
    issuedAt: new Date().toISOString(),
    artistName,
    artistPublicId: seller.artistPublicId ?? generateArtistPublicId(),
    artistAddress,
    artistEmail,
    artistPhone,
    artistPlace,
    saleReference: order.orderNo,
    saleDate: order.createdAt,
    artworkTitle: art.title,
    creationDate,
    mediumSupport,
    dimensions,
    signatureInscriptions,
    edition,
    primaryImageKey: mediaKeyFromUrl(art.imageUrl),
    versoImageKey: mediaKeyFromUrl(art.versoScanUrl),
    provenance: input.provenance?.trim() || 'Not recorded',
    exhibitionHistory: input.exhibitionHistory?.trim() || 'Not recorded',
    publicationReferences: input.publicationReferences?.trim() || 'Not recorded',
  };

  // Allocate a unique reference; retry on the (very unlikely) collision.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const certificateRef = generateCertificateRef(new Date().getFullYear());
    const snapshot: CoaSnapshot = { ...snapshotBase, certificateRef };
    const row = await certificatesRepo.insertCertificateIfAbsent(db, {
      artworkId,
      certificateRef,
      artistRef: snapshot.artistReference,
      orderId: order.id,
      issuedAt: snapshot.issuedAt,
      snapshotJson: JSON.stringify(snapshot),
      createdBy: actor.clerkId,
    });
    if (row) {
      return { certificate: metaFromRow(row, snapshot), created: true };
    }
    const again = await certificatesRepo.findCertificateByArtworkId(db, artworkId);
    if (again) {
      return { certificate: metaFromRow(again), created: false };
    }
    logger.warn('Certificate reference collision; retrying', { artworkId, attempt });
  }
  throw new InternalError('Could not allocate a unique certificate reference');
}

/** Certificate metadata for the artist (or admin). */
export async function getCertificate(
  db: DB,
  actor: CertificateActor,
  artworkId: number,
): Promise<{ certificate: CertificateMeta }> {
  const art = await artworksRepo.findArtworkById(db, artworkId);
  if (!art) throw new NotFoundError('Artwork not found');
  ownerGuard(art, actor);
  const cert = await certificatesRepo.findCertificateByArtworkId(db, artworkId);
  if (!cert) {
    throw new NotFoundError(
      'No Certificate of Authenticity has been issued for this artwork',
      'COA_NOT_FOUND',
    );
  }
  return { certificate: metaFromRow(cert) };
}

/** Render (or re-render) the stored certificate as a PDF the artist can print. */
export async function getCertificatePdf(
  db: DB,
  env: Env,
  actor: CertificateActor,
  artworkId: number,
): Promise<{ pdf: Uint8Array; filename: string; certificateRef: string }> {
  const art = await artworksRepo.findArtworkById(db, artworkId);
  if (!art) throw new NotFoundError('Artwork not found');
  ownerGuard(art, actor);
  const cert = await certificatesRepo.findCertificateByArtworkId(db, artworkId);
  if (!cert) {
    throw new NotFoundError(
      'No Certificate of Authenticity has been issued for this artwork',
      'COA_NOT_FOUND',
    );
  }
  let snapshot: CoaSnapshot;
  try {
    snapshot = JSON.parse(cert.snapshotJson) as CoaSnapshot;
  } catch {
    throw new InternalError('Stored certificate snapshot is invalid');
  }
  const images: CoaImages = {};
  if (snapshot.primaryImageKey) {
    const obj = await env.MEDIA.get(snapshot.primaryImageKey);
    if (obj) images.primary = new Uint8Array(await obj.arrayBuffer());
  }
  if (snapshot.versoImageKey) {
    const obj = await env.MEDIA.get(snapshot.versoImageKey);
    if (obj) images.verso = new Uint8Array(await obj.arrayBuffer());
  }
  const pdf = await buildCoaPdf(snapshot, images);
  return {
    pdf,
    filename: `Certificate-of-Authenticity-${cert.certificateRef}.pdf`,
    certificateRef: cert.certificateRef,
  };
}
