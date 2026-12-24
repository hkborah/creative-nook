/**
 * Explicit column maps for Secondary Exchange tables. Repositories select
 * through these projections so no query emits `SELECT *`, and internal columns
 * (consignor identity, timestamps) never leave the data layer.
 */
import { artworks, bids, lotImages, lots } from '../db/schema';

export const lotColumns = {
  id: lots.id,
  lotNo: lots.lotNo,
  status: lots.status,
  basePricePaise: lots.basePricePaise,
  estimateLowPaise: lots.estimateLowPaise,
  estimateHighPaise: lots.estimateHighPaise,
  bidIncrementPaise: lots.bidIncrementPaise,
  buyerPremiumBps: lots.buyerPremiumBps,
  sellerCommissionBps: lots.sellerCommissionBps,
  opensAt: lots.opensAt,
  closesAt: lots.closesAt,
};

export const artworkColumns = {
  id: artworks.id,
  artistName: artworks.artistName,
  title: artworks.title,
  year: artworks.year,
  medium: artworks.medium,
  heightIn: artworks.heightIn,
  widthIn: artworks.widthIn,
  depthIn: artworks.depthIn,
  dimensionsText: artworks.dimensionsText,
  category: artworks.category,
  editionUniqueness: artworks.editionUniqueness,
  description: artworks.description,
  provenanceSummary: artworks.provenanceSummary,
};

export const lotImageColumns = {
  artworkId: lotImages.artworkId,
  url: lotImages.url,
  r2Key: lotImages.r2Key,
  kind: lotImages.kind,
  caption: lotImages.caption,
  sortOrder: lotImages.sortOrder,
  id: lotImages.id,
};

export const bidColumns = {
  lotId: bids.lotId,
  amountPaise: bids.amountPaise,
  status: bids.status,
};
