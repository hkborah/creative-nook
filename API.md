# Creative Nook - API Reference

**Base URL (production):** `https://creativenook-api.hkborah.workers.dev`
**Base URL (local):** `http://127.0.0.1:8787` (Vite proxies `/api` in dev)

## Response envelope

Every JSON response uses the same envelope:

```json
{ "data": { "...": "payload" }, "meta": null, "error": null }
```

Errors:

```json
{ "data": null, "meta": null, "error": { "code": "VALIDATION_ERROR", "message": "title: Required" } }
```

- `meta` is used for pagination (`{ "page": 1, "limit": 20, "total": 150 }`); otherwise `null`.
- Auth: `Authorization: Bearer <Clerk session token>` on protected routes.
- Admin routes require an email configured in `CN_ADMIN_EMAIL` / `CN_ADMIN_EMAILS`.
- Publishing routes (`POST/PUT/DELETE /api/artworks`, `POST /api/uploads`) require an **approved
  seller** (`sellers.kyc_status = 'approved'`); admins bypass the check.

### Error codes

`VALIDATION_ERROR` (400), `INVALID_JSON` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `ARTWORK_UNAVAILABLE` (404), `ARTWORKS_UNAVAILABLE` (404/409),
`CANNOT_BUY_OWN_ARTWORK` (400), `SELLER_ONBOARDING_REQUIRED` (403), `KYC_APPROVAL_REQUIRED` (403),
`GSTIN_REQUIRED` (400), `UNSUPPORTED_MEDIA_TYPE` (400), `EMPTY_UPLOAD` (400),
`UPLOAD_TOO_LARGE` (400), `INVALID_UPLOAD_TYPE` (400), `INVALID_SIGNATURE` (400),
`INVALID_WEBHOOK_SIGNATURE` (403), `CONFLICT` (409), `RAZORPAY_ORDER_FAILED` (502),
`COA_NOT_FOUND` (404), `COA_REQUIRES_SALE` (409), `SELLER_PROFILE_MISSING` (409), `INTERNAL_ERROR` (500).

## Public endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | `{ ok: true, service: "creativenook-api" }` |
| GET | `/api/settings/public` | Public pricing settings (`commissionBps`, `gstRateBps`, `roundTo100Enabled`) |
| GET | `/api/artworks` | Live catalog. Query: `page` (default 1), `limit` (default 20, max 100), `q`, `medium`, `format`, `valuation`, `scale`, `availability` (`drop_01`/`collector_resale`/`b2b_staged`), `sort` (`newest`/`price_asc`/`price_desc`). `meta` = `{page, limit, total}`; `data` = `{ artworks }` |
| GET | `/api/artworks/:id` | Artwork detail + approved reviews (`data: { artwork, reviews }`) |
| GET | `/media/*` | R2 media stream (hardened headers; image types only, else attachment) |
| POST | `/api/pricing/preview` | Body `{ expectedEarnings, roundTo100? }` → `{ settings, pricing, payout }` |

## Authenticated endpoints

| Method | Path | Body / Notes |
|---|---|---|
| GET | `/api/me` | Syncs the Clerk user into D1 → `{ user, role, isSuperAdmin }` |
| POST | `/api/me/profile` | Optional `name`, `shippingName`, `shippingPhone`, `shippingAddress`, `shippingCity`, `shippingState`, `shippingPincode`, `shippingLandmark` → `{ user }` |
| POST | `/api/uploads` | Raw image body. Headers: `x-content-type` (JPEG/PNG/WebP/GIF/AVIF), `x-filename`. Max 10 MB, magic-byte verified. Approved sellers/admins only → `{ key, url }` |
| POST | `/api/custom-requests` | `{ name, email, phone, category?, budget?, description (≥20 chars), image? }` → `{ request }` (201) |
| GET | `/api/seller/artworks` | Seller's own artworks (all statuses) → `{ artworks }` |
| POST | `/api/seller/onboard` | `{ storeName, hasGst?, gstNumber?, bio?, pickup*, billing*, panNumber?, bank fields?, sellerAgreementAccepted? }`. Upserts seller + promotes role atomically; KYC starts `pending` → `{ seller }` |
| GET | `/api/seller/me` | `{ seller }` |
| GET | `/api/seller/payouts` | `{ payouts }` |
| GET | `/api/seller/reviews` | `{ reviews: [{ review, artworkTitle }] }` |
| POST | `/api/artworks` | Approved seller. `{ title, mediumTier, substrate, panelFormat, framingState, movementTag, widthIn, heightIn, scaleBand, priceExpected, roundEnabled?, ...optional metadata/imageUrl }`. Server computes all prices → `{ artwork, pricing }` (201) |
| PUT | `/api/artworks/:id` | Approved seller/owner/admin. Partial artwork fields; prices recomputed → `{ artwork, pricing }` |
| DELETE | `/api/artworks/:id` | Approved seller/owner/admin. Archives artwork → `{ ok: true }` |
| POST | `/api/artworks/:id/reviews` | `{ stars (1-5), comment?, reviewerName? }` → `{ review }` (201, pending) |
| POST | `/api/reviews/:id/moderate` | Owner/admin. `{ status: "approved" \| "rejected" }` → `{ ok: true }`; recomputes rating |
| POST | `/api/checkout/quote` | `{ artworkId, deliveryPincode?, quantity? }` → `{ artwork, pricing, shipping }` |
| POST | `/api/razorpay/order` | `{ artworkIds, deliveryPincode?, shipping: { name, phone, address, city, state, pincode } }`. Optional `Idempotency-Key` header - same key+user replays the stored response → `{ orderNos, orderIds, razorpayOrderId, keyId, amount, currency, pricing }` |
| POST | `/api/razorpay/verify` | `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` → `{ success, orders }` (finalizes paid orders atomically) |
| POST | `/api/razorpay/webhook` | Raw JSON; header `x-razorpay-signature` verified. Handles `payment.captured`, `payment.failed`, `refund.processed` → `{ received: true }` |
| POST | `/api/shipping/webhook?token=...` | `{ awb, current_status?, courier_name? }`. Token must match `SHIPROCKET_WEBHOOK_TOKEN`. Delivery releases the held payout → `{ received: true }` |
| GET | `/api/orders` | Orders as buyer or seller, with `sellerName`, `invoice`, `payout` → `{ orders }` |
| GET | `/api/invoices/:orderId` | Buyer/seller/admin of the order → `{ order, invoice }` |

## Admin endpoints (`/api/admin/*`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/stats` | Counters object |
| GET | `/api/admin/orders` | `{ orders }` |
| GET | `/api/admin/sellers` | `{ sellers }` incl. email/name |
| GET | `/api/admin/artworks` | `{ artworks }` |
| GET | `/api/admin/payouts` | `{ payouts }` |
| GET | `/api/admin/reviews` | `{ reviews: [{ review, artworkTitle }] }` |
| GET | `/api/admin/custom-requests` | `{ requests }` |
| GET | `/api/admin/invoices` | `{ invoices }` |
| PATCH | `/api/admin/sellers/:userId/kyc` | `{ kycStatus: "approved" \| "rejected" }` → `{ ok: true }` |
| PATCH | `/api/admin/payouts/:id/paid` | → `{ ok: true }` |
| PATCH | `/api/admin/artworks/:id` | `{ status?, availability? }` → `{ ok: true }` |
| GET | `/api/admin/settings` | `{ settings }` |
| PUT | `/api/admin/settings` | `{ commissionBps?, gstRateBps?, tdsRateBps?, tcsRateBps?, roundTo100Enabled? }` → `{ ok: true }` |

## Certificate of Authenticity (artist-issued)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/artworks/:id/certificate` | Approved seller (owner artist) or admin. Optional body `{ artistRef, provenance, exhibitionHistory, publicationReferences }`. Generates the single certificate for a paid/sold artwork and returns `{ certificate, created }`; repeated calls return the existing certificate (`created: false`). Errors: `COA_REQUIRES_SALE` (409), `SELLER_PROFILE_MISSING` (409) |
| GET | `/api/artworks/:id/certificate` | Owner artist/admin - metadata `{ artworkId, certificateRef, artistRef, issuedAt, orderId, saleReference, saleDate, downloadPath }`; `COA_NOT_FOUND` (404) when not yet issued |
| GET | `/api/artworks/:id/certificate/pdf` | Owner artist/admin - `application/pdf` download re-rendered from the frozen snapshot. The document is artist-issued: no marketplace logo, seal, countersignature, QR code or "verified" mark; Creative Nook (Jnaanavis Consultancy Private Limited) appears only in the Section 5 sales-intermediary statement. PAN, GSTIN, bank and other KYC details are never printed. References are generated by Creative Nook (`CN-COA-YYYY-XXXXXXXX`); the public artist identifier is `CN-ART-XXXXXXXXXX` |

## Secondary Exchange (own databases)

The Secondary Exchange runs on its own D1 databases (`SECONDARY_DB`, `SECONDARY_PANEL_DB`) and
shares customers with the main database only by Clerk user id. Money is integer paise. All
authenticated routes use the Clerk bearer token; admin routes additionally require an admin email
(`CN_ADMIN_EMAIL` / `CN_ADMIN_EMAILS`).

### Public

| Method | Path | Notes |
|---|---|---|
| GET | `/api/secondary/lots` | Auction lots → `{ lots }`. Each lot: `id, lotNo, status, basePricePaise` (minimum set by the Panel's valuers, where bidding opens), `estimateLowPaise, estimateHighPaise, bidIncrementPaise, buyerPremiumBps, opensAt, closesAt, closeMode (fixed\|rolling), closeAfterDays, bidCount, highestBidPaise`, joined `artwork` fields and `images`. Private commercial terms (`sellerContractedPaise`, legacy `sellerCommissionBps`) are not exposed publicly; the admin lot view returns them. `draft` and `withdrawn` lots are hidden |
| GET | `/api/secondary/lots/:id` | Lot detail, same shape → `{ lot }`. `404 LOT_NOT_FOUND` |
| GET | `/api/secondary/lots/:id/bids` | Public bid history → `{ bids }` (`amountPaise, placedAt, status, bidder` - bidder names are masked, e.g. `A***a`; withdrawn bids stay visible, marked) |
| GET | `/api/secondary/lots/:id/ledger` | Public ledger timeline → `{ events }` (valuation, condition, bids, sale, settlement) |

### Signed-in (buyer/consignor)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/secondary/uploads` | Raw image body (headers `x-content-type`, `x-filename`). Same hardening as artwork uploads (10 MB, magic bytes), any signed-in user; R2 prefix `secondary-submissions/<clerkId>/` → `{ key, url, expiresInSeconds }` (201). `url` is a time-limited signed URL (`/api/secondary/media/<key>?exp=..&sig=..`, 1 hour); the key is stored with the submission. Private keys are blocked on public `/media/*`. Rate limit 20/min/user |
| POST | `/api/secondary/submissions` | `{ artistName, title, year?, medium?, dimensionsText?, description?, provenanceSummary?, images? (≤12 keys returned by /api/secondary/uploads for the caller) }` → `{ submission }` (201). Keys not under `secondary-submissions/<clerkId>/` are rejected with `400 INVALID_IMAGE_REFERENCE`. Creates/updates the consignor from Clerk. Rate limit 5/hour/user |
| GET | `/api/secondary/media/*` | Signed, time-limited delivery for private consignment uploads (`?exp&sig`, HMAC-SHA256). Missing/expired/tampered links return `403 INVALID_MEDIA_SIGNATURE`; other keys are `404`. Private `secondary-submissions/*` keys are never served by public `/media/*`. On submission→lot conversion the images are copied to `secondary-lots/<artworkId>/…` and become public lot images |
| GET | `/api/secondary/submissions/mine` | Own submissions → `{ submissions }` |
| POST | `/api/secondary/lots/:id/bids` | `{ amountPaise }` → `{ bid, lot, bidCount, highestBidPaise, minimumNextBidPaise, closesAt, closeMode }` (201). Guards: `LOT_NOT_LIVE` (409), `LOT_CLOSED` (409, close time passed), `CANNOT_BID_OWN_LOT` (409), `BID_TOO_LOW` (400 - must meet the opening bid or beat the standing bid by the increment). Every bid is stored; earlier bids flip to `outbid`; a ledger event records the bid. On a `rolling` lot each bid resets `closesAt` to `closeAfterDays` from the latest bid and writes `auction_extended`. Rate limit 30/min/user |
| GET | `/api/secondary/me/bids` | Own bids with lot/artwork context → `{ bids }` |
| POST | `/api/secondary/lots/:id/checkout` | Winning bidder of a `closed` lot starts escrow checkout → `{ order, razorpayOrderId, keyId, created }` (201). Fail-closed: without live Razorpay keys, checkout requires explicit `SECONDARY_PAYMENTS_TEST_MODE=true`, else `502 PAYMENTS_NOT_CONFIGURED`. Guards: `LOT_NOT_CLOSED` (409), `NO_WINNING_BID` (409), `NOT_WINNING_BIDDER` (403), `LOT_ALREADY_IN_CHECKOUT` (409). Idempotent per lot (repeated calls return the existing order; unique index on `orders.lot_id`) |
| POST | `/api/secondary/orders/:id/verify` | `{ razorpayPaymentId?, razorpaySignature? }` → `{ order, alreadyPaid }`. Test mode is only honoured when `SECONDARY_PAYMENTS_TEST_MODE=true` and no live keys are configured; otherwise the Razorpay HMAC is verified and missing config fails closed (`PAYMENTS_NOT_CONFIGURED`). Finalizes in one batch: order paid, escrow `funded`, lot `sold`, winning bids `winning`, ledger `sale_recorded`. Rate limit 20/5min/user |
| POST | `/api/secondary/razorpay/webhook` | Raw JSON body, header `x-razorpay-signature` (HMAC-SHA256 over the raw body). On `payment.captured` finds the escrow order by Razorpay order id and finalizes it idempotently. Fail-closed: `502 PAYMENTS_NOT_CONFIGURED` when live keys/webhook secret are absent; `403 INVALID_WEBHOOK_SIGNATURE` on bad signatures; unknown orders are acknowledged with `processed: false` |
| GET | `/api/secondary/orders` | Own secondary orders with escrow state → `{ orders }`; each row is flat (`id, lotId, lotNo, artistName, artworkTitle, finalPricePaise, buyerPremiumPaise, totalPaise, escrowStatus, paymentStatus, sellerCommissionPaise, netToConsignorPaise, settledAt, …`) |

### Admin (`/api/admin/secondary/*`, admin only)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/secondary/submissions` | All submissions with consignor name/email; each row also carries `images: [{ key, url }]` with freshly signed media URLs |
| PATCH | `/api/admin/secondary/submissions/:id` | `{ status: submitted\|under_review\|converted\|rejected, intakeNotes? }` |
| POST | `/api/admin/secondary/submissions/:id/lot` | Convert to artwork + lot: `{ basePricePaise, sellerContractedPaise?, estimateLowPaise?, estimateHighPaise?, bidIncrementPaise?, buyerPremiumBps?, opensAt?, closesAt?, closeMode?: fixed\|rolling, closeAfterDays? (1-90), status?: approved\|live, reasoning?, images?, panelMemberIds? }` → `{ lot, artworkId }` (201). Creates the artwork, the lot (`SE-XXX`), lot images, an approved valuation, panel signatories, marks the submission `converted` and writes the ledger. `sellerContractedPaise` defaults to the opening minimum and cannot exceed it (`CONTRACTED_ABOVE_BASE`); a rolling lot requires `closeAfterDays` (`INVALID_CLOSE_SCHEDULE`) and starts its close clock from now. `ALREADY_CONVERTED` (409) on repeat |
| GET | `/api/admin/secondary/lots` | All lots (every status) with consignor info |
| PATCH | `/api/admin/secondary/lots/:id` | Patch any of `{ status: approved\|live\|closed\|unsold\|withdrawn, closesAt, closeMode: fixed\|rolling, closeAfterDays }` (at least one field). `closed` marks the highest active bid `winning` and writes `auction_closed`; `unsold` writes `passed_in`. Setting `closeMode: rolling` requires `closeAfterDays` (1-90) and sets `closesAt` to now + days; switching to `fixed` uses the supplied `closesAt` |
| POST | `/api/admin/secondary/lots/:id/ledger` | `{ eventType, title, description?, isPublic? }` → `{ event }` (201) |
| POST | `/api/admin/secondary/valuations` | `{ artworkId? \| lotId?, basePricePaise, estimateLowPaise?, estimateHighPaise?, reasoning?, panelMemberIds? }` → `{ valuation }` (201). With `lotId`, updates the lot's minimum price/estimates and writes `valuation_recorded` |
| GET | `/api/admin/secondary/orders` | All escrow orders with buyer/consignor info |
| PATCH | `/api/admin/secondary/orders/:id/delivered` | Confirm delivery → escrow `released`, the seller receives the exact contracted payout (`netToConsignorPaise = lots.sellerContractedPaise`, capped at the winning bid) and the remaining spread is recorded in `sellerCommissionPaise`; `settledAt`, ledger `escrow_released`. Guards: `ORDER_NOT_PAID` (409) |
| GET/POST | `/api/admin/secondary/panel` | Panel registry (separate `SECONDARY_PANEL_DB`): list/create members `{ name, role, specialisation?, bio?, email?, phone?, city?, status? }` |
| PATCH | `/api/admin/secondary/panel/:id` | Partial member update (e.g. `status: inactive` to retire a member) |
| GET/POST | `/api/admin/secondary/insurers` | List/create insurer partners |
| PATCH | `/api/admin/secondary/insurers/:id` | Partial insurer update |

## Notes

- Auth: Clerk session JWTs are verified in the Worker. If `CLERK_JWT_KEY` (PEM public key) is set, verification is local (no Backend API round trip); otherwise the Backend API JWKS is used with `CLERK_SECRET_KEY`.
- Secondary Exchange payments run in explicit demo test mode only while `SECONDARY_PAYMENTS_TEST_MODE="true"` and no live Keys are configured; remove the flag and configure Razorpay keys + webhook to go live.
- Request bodies validated with Zod at the Worker boundary; unknown fields are stripped.
- CORS is restricted to `https://creativenook.pages.dev`, preview `*.creativenook.pages.dev`,
  `http://localhost:5173` and `FRONTEND_ORIGIN`.
- Security headers (HSTS, CSP, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy) are
  added to all Worker and Pages responses.
