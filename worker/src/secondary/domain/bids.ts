import type { Env } from '../../db/client';
import { ConflictError, InternalError, NotFoundError, ValidationError } from '../../core/errors';
import { initSecondaryDb } from '../db/client';
import * as adminRepo from '../data/repositories/admin-secondary-repository';
import * as bidsRepo from '../data/repositories/bids-repository';
import * as ledgerRepo from '../data/repositories/ledger-repository';
import { isLotClosedByTime } from './dates';
import { inr } from './money';
import type { SecondaryUserCtx } from './submissions';

/** Public-safe bidder label: first name initial + last letter of the first name. */
export function maskBidder(name: string | null): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return 'Anonymous bidder';
  const first = trimmed.split(/\s+/)[0] ?? trimmed;
  if (first.length <= 2) return `${first[0]}***`;
  const middle = '*'.repeat(Math.min(Math.max(first.length - 2, 1), 4));
  return `${first[0]}${middle}${first.slice(-1)}`;
}

export async function placeBid(
  env: Env,
  ctx: SecondaryUserCtx,
  lotId: number,
  amountPaise: number,
) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  const { lot, artwork } = context;
  if (lot.status !== 'live') {
    throw new ConflictError('This lot is not accepting bids', 'LOT_NOT_LIVE');
  }
  if (isLotClosedByTime(lot.closesAt)) {
    throw new ConflictError('Bidding has closed for this lot', 'LOT_CLOSED');
  }
  if (context.consignorClerkUserId && context.consignorClerkUserId === ctx.clerkId) {
    throw new ConflictError('You cannot bid on your own consignment', 'CANNOT_BID_OWN_LOT');
  }
  const highest = await bidsRepo.findHighestActiveBid(db, lotId);
  const minimum = highest ? highest.amountPaise + lot.bidIncrementPaise : lot.basePricePaise;
  if (amountPaise < minimum) {
    throw new ValidationError(`Your bid must be at least ${inr(minimum)}`, 'BID_TOO_LOW');
  }
  const inserted = await bidsRepo.insertBidIfEligible(db, {
    lotId,
    bidderClerkUserId: ctx.clerkId,
    bidderName: ctx.name || null,
    amountPaise,
  });
  if (!inserted) {
    // Another bid arrived first (or the lot closed); report the fresh minimum.
    const latest = await bidsRepo.findHighestActiveBid(db, lotId);
    const freshMinimum = latest ? latest.amountPaise + lot.bidIncrementPaise : lot.basePricePaise;
    throw new ValidationError(`Your bid must be at least ${inr(freshMinimum)}`, 'BID_TOO_LOW');
  }
  const bid = await bidsRepo.findLatestBidForAmount(db, lotId, ctx.clerkId, amountPaise);
  if (!bid) throw new InternalError('Could not record your bid', 'BID_FAILED');
  await bidsRepo.markLowerBidsOutbid(db, lotId, { id: bid.id, amountPaise });
  await ledgerRepo.appendLedgerEvent(db, {
    artworkId: artwork.id,
    lotId,
    eventType: 'bid_placed',
    title: 'Bid placed',
    description: `${maskBidder(bid.bidderName)} bid ${inr(amountPaise)}`,
    actorType: 'buyer',
    actorId: ctx.clerkId,
    actorName: ctx.name || null,
    referenceType: 'bid',
    referenceId: String(bid.id),
    isPublic: 1,
  });
  // Rolling close: every new bid resets the close to X days from the latest bid.
  let closesAt = lot.closesAt;
  if (lot.closeMode === 'rolling' && lot.closeAfterDays && lot.closeAfterDays > 0) {
    closesAt = new Date(Date.now() + lot.closeAfterDays * 86_400_000).toISOString();
    await adminRepo.updateLotClosesAt(db, lotId, closesAt);
    await ledgerRepo.appendLedgerEvent(db, {
      artworkId: artwork.id,
      lotId,
      eventType: 'auction_extended',
      title: 'Close extended',
      description: `Closes ${lot.closeAfterDays} ${lot.closeAfterDays === 1 ? 'day' : 'days'} after the latest bid`,
      actorType: 'system',
      actorName: 'Creative Nook',
      referenceType: 'lot',
      referenceId: String(lotId),
      isPublic: 1,
    });
  }
  const rows = await bidsRepo.listBidsForLot(db, lotId);
  const bidCount = rows.filter((b) => b.status !== 'withdrawn').length;
  return {
    bid,
    lot: { id: lot.id, lotNo: lot.lotNo },
    bidCount,
    highestBidPaise: amountPaise,
    minimumNextBidPaise: amountPaise + lot.bidIncrementPaise,
    closesAt,
    closeMode: lot.closeMode,
  };
}

/** Public bid history for a lot (amounts, times, masked bidder labels). */
export async function getPublicBidHistory(env: Env, lotId: number) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  const rows = await bidsRepo.listBidsForLot(db, lotId);
  return {
    bids: rows.map((b) => ({
      id: b.id,
      lotId: b.lotId,
      amountPaise: b.amountPaise,
      placedAt: b.placedAt,
      status: b.status,
      bidder: maskBidder(b.bidderName),
    })),
  };
}

export async function listMyBids(env: Env, ctx: SecondaryUserCtx) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const rows = await bidsRepo.listBidsForBidder(db, ctx.clerkId);
  return {
    bids: rows.map(({ bid, lot, artistName, artworkTitle }) => ({
      id: bid.id,
      lotId: bid.lotId,
      lotNo: lot.lotNo,
      lotStatus: lot.status,
      closesAt: lot.closesAt,
      amountPaise: bid.amountPaise,
      placedAt: bid.placedAt,
      status: bid.status,
      artistName,
      artworkTitle,
    })),
  };
}
