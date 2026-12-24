import type { Env } from '../../db/client';
import { ConflictError, InternalError, NotFoundError, ValidationError } from '../../core/errors';
import { initPanelDb, initSecondaryDb } from '../db/client';
import * as adminRepo from '../data/repositories/admin-secondary-repository';
import * as bidsRepo from '../data/repositories/bids-repository';
import * as ledgerRepo from '../data/repositories/ledger-repository';
import * as panelRepo from '../data/repositories/panel-repository';
import * as submissionsRepo from '../data/repositories/submissions-repository';
import { inr } from './money';
import {
  copySubmissionImagesToLot,
  parseSubmissionImageKeys,
  signSubmissionMediaUrl,
} from './media';
import type { SecondaryUserCtx } from './submissions';

const LOT_STATUSES = ['approved', 'live', 'closed', 'unsold', 'withdrawn'];

export async function listAdminLots(env: Env) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  return { lots: await adminRepo.listAllLots(db) };
}

/** Change a lot's lifecycle status; closing records the winner, unsold records the pass-in. */
export async function setLotStatus(
  env: Env,
  adminCtx: SecondaryUserCtx,
  lotId: number,
  status: string,
) {
  if (!LOT_STATUSES.includes(status)) {
    throw new ValidationError('Invalid lot status', 'INVALID_LOT_STATUS');
  }
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  const lot = await adminRepo.updateLotStatus(db, lotId, status);
  if (!lot) throw new InternalError('Could not update the lot', 'LOT_UPDATE_FAILED');
  if (status === 'closed') {
    const winning = await bidsRepo.findHighestActiveBid(db, lotId);
    if (winning) {
      await bidsRepo.markLowerBidsOutbid(db, lotId, {
        id: winning.id,
        amountPaise: winning.amountPaise,
      });
      await bidsRepo.markBidStatus(db, winning.id, 'winning');
    }
    await ledgerRepo.appendLedgerEvent(db, {
      artworkId: context.artwork.id,
      lotId,
      eventType: 'auction_closed',
      title: 'Auction closed',
      description: winning ? `Highest bid ${inr(winning.amountPaise)}` : 'No bids received',
      actorType: 'admin',
      actorId: adminCtx.clerkId,
      actorName: adminCtx.name || null,
      referenceType: 'lot',
      referenceId: String(lotId),
      isPublic: 1,
    });
  } else if (status === 'unsold') {
    await ledgerRepo.appendLedgerEvent(db, {
      artworkId: context.artwork.id,
      lotId,
      eventType: 'passed_in',
      title: 'Lot passed in',
      description: 'No sale at this auction',
      actorType: 'admin',
      actorId: adminCtx.clerkId,
      actorName: adminCtx.name || null,
      referenceType: 'lot',
      referenceId: String(lotId),
      isPublic: 1,
    });
  }
  return { lot };
}

/** Patch a lot: lifecycle status and/or the close schedule (fixed date or rolling days). */
export async function updateLot(
  env: Env,
  adminCtx: SecondaryUserCtx,
  lotId: number,
  patch: {
    status?: string;
    closesAt?: string | null;
    closeMode?: 'fixed' | 'rolling';
    closeAfterDays?: number | null;
  },
) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  let lot = context.lot;
  if (patch.status !== undefined) {
    lot = (await setLotStatus(env, adminCtx, lotId, patch.status)).lot;
  }
  if (
    patch.closesAt !== undefined ||
    patch.closeMode !== undefined ||
    patch.closeAfterDays !== undefined
  ) {
    const mode = patch.closeMode ?? (context.lot.closeMode as 'fixed' | 'rolling');
    const days =
      patch.closeAfterDays !== undefined ? patch.closeAfterDays : context.lot.closeAfterDays;
    if (mode === 'rolling' && (!days || days < 1)) {
      throw new ValidationError(
        'closeAfterDays (1-90) is required when closeMode is rolling',
        'INVALID_CLOSE_SCHEDULE',
      );
    }
    let closesAt = patch.closesAt !== undefined ? patch.closesAt : context.lot.closesAt;
    if (
      mode === 'rolling' &&
      (patch.closeMode !== undefined || patch.closeAfterDays !== undefined)
    ) {
      closesAt = new Date(Date.now() + (days ?? 1) * 86_400_000).toISOString();
    }
    const updated = await adminRepo.updateLotSchedule(db, lotId, {
      closeMode: mode,
      closeAfterDays: mode === 'rolling' ? (days ?? null) : null,
      closesAt,
    });
    if (!updated) throw new InternalError('Could not update the lot schedule', 'LOT_UPDATE_FAILED');
    lot = updated;
  }
  return { lot };
}

export async function listAdminSubmissions(env: Env) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const rows = await submissionsRepo.listAllSubmissions(db);
  const submissions = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      images: await Promise.all(
        parseSubmissionImageKeys(row.submission.imagesJson).map(async (key) => ({
          key,
          url: await signSubmissionMediaUrl(env, key),
        })),
      ),
    })),
  );
  return { submissions };
}

export async function updateSubmissionStatus(
  env: Env,
  id: number,
  status: string,
  intakeNotes?: string,
) {
  const allowed = ['submitted', 'under_review', 'converted', 'rejected'];
  if (!allowed.includes(status)) {
    throw new ValidationError('Invalid submission status', 'INVALID_SUBMISSION_STATUS');
  }
  const db = initSecondaryDb(env.SECONDARY_DB);
  const existing = await submissionsRepo.findSubmissionById(db, id);
  if (!existing) throw new NotFoundError('Submission not found', 'SUBMISSION_NOT_FOUND');
  const submission = await submissionsRepo.updateSubmissionStatus(
    db,
    id,
    status,
    intakeNotes ?? null,
  );
  return { submission };
}

export interface LotCreationInput {
  basePricePaise: number;
  estimateLowPaise?: number;
  estimateHighPaise?: number;
  bidIncrementPaise?: number;
  buyerPremiumBps?: number;
  sellerCommissionBps?: number;
  opensAt?: string;
  closesAt?: string;
  /** fixed (default) closes at closesAt; rolling closes closeAfterDays after the latest bid. */
  closeMode?: 'fixed' | 'rolling';
  closeAfterDays?: number;
  /** Exact seller payout agreed before listing (defaults to the opening minimum). */
  sellerContractedPaise?: number;
  status?: 'approved' | 'live';
  reasoning?: string;
  images?: string[];
  panelMemberIds?: number[];
}

/** Convert an approved submission into an artwork + auction lot (Panel's minimum price). */
export async function createLotFromSubmission(
  env: Env,
  adminCtx: SecondaryUserCtx,
  submissionId: number,
  input: LotCreationInput,
) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const submission = await submissionsRepo.findSubmissionById(db, submissionId);
  if (!submission) throw new NotFoundError('Submission not found', 'SUBMISSION_NOT_FOUND');
  if (submission.status === 'converted') {
    throw new ConflictError(
      'This submission has already been converted into a lot',
      'ALREADY_CONVERTED',
    );
  }
  const explicitImages = input.images ?? [];
  const submissionKeys = explicitImages.length
    ? []
    : parseSubmissionImageKeys(submission.imagesJson);
  const artworkId = await adminRepo.insertArtworkReturningId(db, {
    consignorId: submission.consignorId,
    artistName: submission.artistName,
    title: submission.title,
    year: submission.year,
    medium: submission.medium ?? 'Mixed media',
    dimensionsText: submission.dimensionsText,
    description: submission.description,
    provenanceSummary: submission.provenanceSummary,
  });
  const sellerContractedPaise = input.sellerContractedPaise ?? input.basePricePaise;
  if (sellerContractedPaise > input.basePricePaise) {
    throw new ValidationError(
      'The seller contracted amount cannot exceed the opening minimum price',
      'CONTRACTED_ABOVE_BASE',
    );
  }
  const closeMode = input.closeMode ?? 'fixed';
  const closeAfterDays = closeMode === 'rolling' ? (input.closeAfterDays ?? null) : null;
  if (closeMode === 'rolling' && (!closeAfterDays || closeAfterDays < 1)) {
    throw new ValidationError(
      'closeAfterDays is required when closeMode is rolling',
      'INVALID_CLOSE_SCHEDULE',
    );
  }
  const closesAt =
    closeMode === 'rolling' && closeAfterDays
      ? new Date(Date.now() + closeAfterDays * 86_400_000).toISOString()
      : (input.closesAt ?? null);
  const lotNo = await adminRepo.nextLotNumber(db);
  const lotId = await adminRepo.insertLotReturningId(db, {
    lotNo,
    artworkId,
    consignorId: submission.consignorId,
    basePricePaise: input.basePricePaise,
    sellerContractedPaise,
    estimateLowPaise: input.estimateLowPaise ?? null,
    estimateHighPaise: input.estimateHighPaise ?? null,
    bidIncrementPaise: input.bidIncrementPaise ?? 10000,
    buyerPremiumBps: input.buyerPremiumBps ?? 1250,
    sellerCommissionBps: input.sellerCommissionBps ?? 1000,
    opensAt: input.opensAt ?? null,
    closesAt,
    closeMode,
    closeAfterDays,
    status: input.status ?? 'approved',
  });
  const lotImageRows = explicitImages.length
    ? explicitImages.map((url) => ({ url }))
    : (await copySubmissionImagesToLot(env, submissionKeys, artworkId)).map((r2Key) => ({ r2Key }));
  await adminRepo.insertLotImages(db, artworkId, lotImageRows);
  await adminRepo.insertValuationRow(db, {
    artworkId,
    lotId,
    basePricePaise: input.basePricePaise,
    estimateLowPaise: input.estimateLowPaise ?? null,
    estimateHighPaise: input.estimateHighPaise ?? null,
    reasoning: input.reasoning ?? null,
    valuationDate: new Date().toISOString().slice(0, 10),
    status: 'approved',
  });
  if (input.panelMemberIds?.length) {
    const panelDb = initPanelDb(env.SECONDARY_PANEL_DB);
    const valuation = await adminRepo.findValuationForLot(db, lotId);
    if (valuation) {
      await panelRepo.attachValuationPanelists(
        panelDb,
        valuation.id,
        input.panelMemberIds.map((id) => ({ panelMemberId: id })),
      );
    }
  }
  await adminRepo.markSubmissionConverted(db, submissionId);
  await ledgerRepo.appendLedgerEvent(db, {
    artworkId,
    lotId,
    eventType: 'lot_created',
    title: `Lot ${lotNo} created`,
    description: `Panel minimum ${inr(input.basePricePaise)}`,
    actorType: 'admin',
    actorId: adminCtx.clerkId,
    actorName: adminCtx.name || null,
    referenceType: 'lot',
    referenceId: String(lotId),
    isPublic: 1,
  });
  return { lot: { id: lotId, lotNo }, artworkId };
}

/** Record a Panel valuation; optionally updates the lot's minimum price and signatories. */
export async function recordValuation(
  env: Env,
  adminCtx: SecondaryUserCtx,
  input: {
    artworkId?: number;
    lotId?: number;
    basePricePaise: number;
    estimateLowPaise?: number;
    estimateHighPaise?: number;
    reasoning?: string;
    panelMemberIds?: number[];
  },
) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  if (!input.artworkId && !input.lotId) {
    throw new ValidationError('artworkId or lotId is required', 'VALUATION_TARGET_REQUIRED');
  }
  let artworkId: number | undefined = input.artworkId;
  if (artworkId === undefined && input.lotId) {
    const context = await adminRepo.getLotWithContext(db, input.lotId);
    if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
    artworkId = context.artwork.id;
  }
  if (artworkId === undefined) {
    throw new ValidationError('artworkId or lotId is required', 'VALUATION_TARGET_REQUIRED');
  }
  const valuation = await adminRepo.insertValuationRow(db, {
    artworkId,
    lotId: input.lotId ?? null,
    basePricePaise: input.basePricePaise,
    estimateLowPaise: input.estimateLowPaise ?? null,
    estimateHighPaise: input.estimateHighPaise ?? null,
    reasoning: input.reasoning ?? null,
    valuationDate: new Date().toISOString().slice(0, 10),
    status: 'approved',
  });
  if (!valuation) throw new InternalError('Could not record the valuation', 'VALUATION_FAILED');
  if (input.lotId) {
    await adminRepo.updateLotPrices(db, input.lotId, {
      basePricePaise: input.basePricePaise,
      estimateLowPaise: input.estimateLowPaise ?? null,
      estimateHighPaise: input.estimateHighPaise ?? null,
    });
    const context = await adminRepo.getLotWithContext(db, input.lotId);
    await ledgerRepo.appendLedgerEvent(db, {
      artworkId: context?.artwork.id ?? null,
      lotId: input.lotId,
      eventType: 'valuation_recorded',
      title: 'Panel valuation recorded',
      description: `Minimum price ${inr(input.basePricePaise)}`,
      actorType: 'admin',
      actorId: adminCtx.clerkId,
      actorName: adminCtx.name || null,
      referenceType: 'valuation',
      referenceId: String(valuation.id),
      isPublic: 1,
    });
  }
  if (input.panelMemberIds?.length) {
    const panelDb = initPanelDb(env.SECONDARY_PANEL_DB);
    await panelRepo.attachValuationPanelists(
      panelDb,
      valuation.id,
      input.panelMemberIds.map((id) => ({ panelMemberId: id })),
    );
  }
  return { valuation };
}

/** Append an admin-authored entry to a lot's public ledger. */
export async function appendAdminLedgerEvent(
  env: Env,
  adminCtx: SecondaryUserCtx,
  lotId: number,
  input: { eventType: string; title: string; description?: string; isPublic?: boolean },
) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  const event = await ledgerRepo.appendLedgerEvent(db, {
    artworkId: context.artwork.id,
    lotId,
    eventType: input.eventType,
    title: input.title,
    description: input.description ?? null,
    actorType: 'admin',
    actorId: adminCtx.clerkId,
    actorName: adminCtx.name || null,
    referenceType: 'lot',
    referenceId: String(lotId),
    isPublic: input.isPublic === false ? 0 : 1,
  });
  if (!event) throw new InternalError('Could not append the ledger event', 'LEDGER_FAILED');
  return { event };
}

/** Public ledger timeline for a lot (public rows only). */
export async function getPublicLedger(env: Env, lotId: number) {
  const db = initSecondaryDb(env.SECONDARY_DB);
  const context = await adminRepo.getLotWithContext(db, lotId);
  if (!context) throw new NotFoundError('Lot not found', 'LOT_NOT_FOUND');
  const events = await ledgerRepo.listPublicLedgerForLot(db, lotId);
  return { events: events.filter((e) => e.isPublic === 1) };
}
