import { and, asc, eq, inArray, notInArray } from 'drizzle-orm';
import type { SecondaryDB } from '../../db/client';
import { artworks, bids, lotImages, lots } from '../../db/schema';

export type LotRow = typeof lots.$inferSelect;
export type ArtworkRow = typeof artworks.$inferSelect;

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
  estimateLowPaise: number | null;
  estimateHighPaise: number | null;
  bidIncrementPaise: number;
  buyerPremiumBps: number;
  sellerCommissionBps: number;
  opensAt: string | null;
  closesAt: string | null;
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
    .select({
      artworkId: lotImages.artworkId,
      url: lotImages.url,
      r2Key: lotImages.r2Key,
      kind: lotImages.kind,
      caption: lotImages.caption,
    })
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

  const bidRows = await db
    .select({ lotId: bids.lotId, amountPaise: bids.amountPaise })
    .from(bids)
    .where(inArray(bids.lotId, lotIds))
    .all();
  const bidStats = new Map<number, { count: number; highest: number }>();
  for (const bid of bidRows) {
    const current = bidStats.get(bid.lotId) ?? { count: 0, highest: 0 };
    current.count += 1;
    current.highest = Math.max(current.highest, bid.amountPaise);
    bidStats.set(bid.lotId, current);
  }

  return rows.map(({ lot, artwork }) => {
    const stats = bidStats.get(lot.id);
    return {
      id: lot.id,
      lotNo: lot.lotNo,
      status: lot.status,
      basePricePaise: lot.basePricePaise,
      estimateLowPaise: lot.estimateLowPaise,
      estimateHighPaise: lot.estimateHighPaise,
      bidIncrementPaise: lot.bidIncrementPaise,
      buyerPremiumBps: lot.buyerPremiumBps,
      sellerCommissionBps: lot.sellerCommissionBps,
      opensAt: lot.opensAt,
      closesAt: lot.closesAt,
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
    .select({ lot: lots, artwork: artworks })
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
    .select({ lot: lots, artwork: artworks })
    .from(lots)
    .innerJoin(artworks, eq(lots.artworkId, artworks.id))
    .where(and(eq(lots.id, id), notInArray(lots.status, HIDDEN_STATUSES)))
    .limit(1);
  if (!row) return null;
  const [hydrated] = await hydrate(db, [row]);
  return hydrated ?? null;
}
