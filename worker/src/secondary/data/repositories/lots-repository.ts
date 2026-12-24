import { and, asc, eq, inArray, ne, notInArray, sql } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { artworks, bids, lotImages, lots } from '../../db/schema';
import { artworkColumns, bidColumns, lotColumns, lotImageColumns } from '../columns';

export type LotRow = Pick<typeof lots.$inferSelect, keyof typeof lotColumns>;
export type LotAdminRow = LotRow;
export type ArtworkRow = Pick<typeof artworks.$inferSelect, keyof typeof artworkColumns>;

export interface PublicLotImage {
  url: string;
  kind: string;
  caption: string | null;
}

export interface PublicLot {
  id: number;
  lotNo: string;
  status: string;
  /** Minimum price set by the Panel's valuers; bidding opens here. */
  basePricePaise: number;
  /** Exact amount the seller is contracted to receive before listing. */
  sellerContractedPaise: number;
  estimateLowPaise: number | null;
  estimateHighPaise: number | null;
  bidIncrementPaise: number;
  buyerPremiumBps: number;
  sellerCommissionBps: number;
  opensAt: string | null;
  closesAt: string | null;
  closeMode: string;
  closeAfterDays: number | null;
  bidCount: number;
  highestBidPaise: number | null;
  artwork: {
    id: number;
    artistName: string;
    title: string;
    year: string | null;
    medium: string;
    heightIn: number | null;
    widthIn: number | null;
    depthIn: number | null;
    dimensionsText: string | null;
    category: string | null;
    editionUniqueness: string | null;
    description: string | null;
    provenanceSummary: string | null;
  };
  images: PublicLotImage[];
}

const HIDDEN_STATUSES = ['draft', 'withdrawn'];

async function hydrate(
  db: SecondaryDB,
  rows: Array<{ lot: LotRow; artwork: ArtworkRow }>,
): Promise<PublicLot[]> {
  if (!rows.length) return [];
  const artworkIds = [...new Set(rows.map((r) => r.artwork.id))];
  const lotIds = rows.map((r) => r.lot.id);

  const imageRows = await db
    .select(lotImageColumns)
    .from(lotImages)
    .where(inArray(lotImages.artworkId, artworkIds))
    .orderBy(asc(lotImages.sortOrder), asc(lotImages.id))
    .all();
  const imageMap = new Map<number, PublicLotImage[]>();
  for (const img of imageRows) {
    const url = img.url ?? (img.r2Key ? `/api/secondary/media/${img.r2Key}` : null);
    if (!url) continue;
    const list = imageMap.get(img.artworkId) ?? [];
    list.push({ url, kind: img.kind, caption: img.caption });
    imageMap.set(img.artworkId, list);
  }

  // Aggregate in SQL; withdrawn bids stay stored but never count toward the
  // public total or highest bid.
  const bidRows = await db
    .select({
      lotId: bidColumns.lotId,
      count: sql<number>`count(*)`,
      highest: sql<number | null>`max(${bidColumns.amountPaise})`,
    })
    .from(bids)
    .where(and(inArray(bids.lotId, lotIds), ne(bidColumns.status, 'withdrawn')))
    .groupBy(bidColumns.lotId)
    .all();
  const bidStats = new Map<number, { count: number; highest: number }>();
  for (const bid of bidRows) {
    bidStats.set(bid.lotId, { count: bid.count, highest: bid.highest ?? 0 });
  }

  return rows.map(({ lot, artwork }) => {
    const stats = bidStats.get(lot.id);
    return {
      id: lot.id,
      lotNo: lot.lotNo,
      status: lot.status,
      basePricePaise: lot.basePricePaise,
      sellerContractedPaise: lot.sellerContractedPaise,
      estimateLowPaise: lot.estimateLowPaise,
      estimateHighPaise: lot.estimateHighPaise,
      bidIncrementPaise: lot.bidIncrementPaise,
      buyerPremiumBps: lot.buyerPremiumBps,
      sellerCommissionBps: lot.sellerCommissionBps,
      opensAt: lot.opensAt,
      closesAt: lot.closesAt,
      closeMode: lot.closeMode,
      closeAfterDays: lot.closeAfterDays,
      bidCount: stats?.count ?? 0,
      highestBidPaise: stats ? stats.highest : null,
      artwork: {
        id: artwork.id,
        artistName: artwork.artistName,
        title: artwork.title,
        year: artwork.year,
        medium: artwork.medium,
        heightIn: artwork.heightIn,
        widthIn: artwork.widthIn,
        depthIn: artwork.depthIn,
        dimensionsText: artwork.dimensionsText,
        category: artwork.category,
        editionUniqueness: artwork.editionUniqueness,
        description: artwork.description,
        provenanceSummary: artwork.provenanceSummary,
      },
      images: imageMap.get(artwork.id) ?? [],
    };
  });
}

/** Public auction lots (draft/withdrawn lots are hidden). */
export async function listPublicLots(db: SecondaryDB): Promise<PublicLot[]> {
  const rows = await db
    .select({ lot: lotColumns, artwork: artworkColumns })
    .from(lots)
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .where(notInArray(lots.status, HIDDEN_STATUSES))
    .orderBy(asc(lots.id))
    .all();
  return hydrate(db, rows);
}

/** Public lot detail. */
export async function findPublicLotById(db: SecondaryDB, id: number): Promise<PublicLot | null> {
  const [row] = await db
    .select({ lot: lotColumns, artwork: artworkColumns })
    .from(lots)
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .where(and(eq(lots.id, id), notInArray(lots.status, HIDDEN_STATUSES)))
    .limit(1);
  if (!row) return null;
  const [hydrated] = await hydrate(db, [row]);
  return hydrated ?? null;
}
