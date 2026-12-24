# Creative Nook — API Reference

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
| POST | `/api/razorpay/order` | `{ artworkIds, deliveryPincode?, shipping: { name, phone, address, city, state, pincode } }`. Optional `Idempotency-Key` header — same key+user replays the stored response → `{ orderNos, orderIds, razorpayOrderId, keyId, amount, currency, pricing }` |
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
| GET | `/api/artworks/:id/certificate` | Owner artist/admin — metadata `{ artworkId, certificateRef, artistRef, issuedAt, orderId, saleReference, saleDate, downloadPath }`; `COA_NOT_FOUND` (404) when not yet issued |
| GET | `/api/artworks/:id/certificate/pdf` | Owner artist/admin — `application/pdf` download re-rendered from the frozen snapshot. The document is artist-issued: no marketplace logo, seal, countersignature, QR code or "verified" mark; Creative Nook (Jnaanavis Consultancy Private Limited) appears only in the Section 5 sales-intermediary statement. PAN, GSTIN, bank and other KYC details are never printed. References are generated by Creative Nook (`CN-COA-YYYY-XXXXXXXX`); the public artist identifier is `CN-ART-XXXXXXXXXX` |

## Secondary Exchange (public, own database)

The Secondary Exchange runs on its own D1 databases (`SECONDARY_DB`, `SECONDARY_PANEL_DB`) and
shares customers with the main database only by Clerk user id. These Phase 1 endpoints are public
and read-only; bids, submissions, checkout and Panel admin are not mounted yet.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/secondary/lots` | Live/public auction lots → `{ lots }`. Each lot: `id, lotNo, status, basePricePaise` (minimum set by the Panel's valuers, where bidding opens), `estimateLowPaise, estimateHighPaise, bidIncrementPaise, buyerPremiumBps, sellerCommissionBps, opensAt, closesAt, bidCount, highestBidPaise`, joined `artwork` fields (`artistName, title, year, medium, dimensions, description, provenanceSummary, …`) and `images` (`{ url, kind, caption }` ordered by `sortOrder`). `draft` and `withdrawn` lots are hidden |
| GET | `/api/secondary/lots/:id` | Lot detail with the same shape → `{ lot }`. `404 LOT_NOT_FOUND` for missing, draft or withdrawn lots; `400 VALIDATION_ERROR` for a non-positive/non-numeric id |

## Notes

- Request bodies validated with Zod at the Worker boundary; unknown fields are stripped.
- CORS is restricted to `https://creativenook.pages.dev`, preview `*.creativenook.pages.dev`,
  `http://localhost:5173` and `FRONTEND_ORIGIN`.
- Security headers (HSTS, CSP, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy) are
  added to all Worker and Pages responses.
