# Creative Nook - Rebuild

Art-only marketplace rebuilt on Cloudflare. Same look & feel as the original
site, with a single server-side pricing engine (40% commission), Clerk auth,
Razorpay payments, Shiprocket dispatch, and the new institutional taxonomy.

## Stack

| Layer     | Tech |
|-----------|------|
| Frontend  | Vite + React 19 + Tailwind CSS 4 (state-driven SPA, no router) |
| Auth      | Clerk - email+password and Google (roles: `buyer` / `seller` / `admin`) |
| API       | Cloudflare Worker (Hono) at `/api/*` - the only place pricing math runs |
| Database  | Cloudflare D1 (SQLite) via Drizzle ORM - primary `DB`, plus isolated Secondary Exchange (`SECONDARY_DB`) and Panel registry (`SECONDARY_PANEL_DB`) databases |
| Images    | Cloudflare R2 (artwork photos, verso scans) |
| Payments  | Razorpay - orders created server-side, webhook is the source of truth |
| Dispatch  | Shiprocket - pickup from artist's address, CN absorbs the cost |
| Hosting   | Cloudflare Pages (SPA) + Worker, same domain |

## Pricing rules (single source of truth - `shared/pricing.ts`)

- Seller enters **expected earnings E**.
- CN adds **40% commission** → pre-GST price `P = ceil(E × 1.40 / 100) × 100`
  (₹100 round-up is a listing toggle, default ON; exact value when OFF).
- **CN pays Razorpay fees and Shiprocket shipping out of its 40%.** The customer
  pays neither.
- Customer sees only: **Price (pre-GST) · GST · Total**. GST per Govt. of India
  norms - 12% for original artworks (HSN 9701), configurable in admin settings.
- Seller payout is **held until delivery**, then released (Razorpay Route when
  configured, otherwise manual settlement from the admin payout ledger).
  **TDS u/s 194O** is withheld from the gross sale; **TCS u/s 206C(1H)** is
  recorded as a platform ledger entry. Both rates are configurable.
- Every order gets a **GST invoice** (invoice number, HSN 9701 line, taxable
  value / IGST / total that exactly match the charged amount) and a COA number.

## Local development

```bash
npm install

# 1. Worker (API + D1 + R2 local simulators)
npx wrangler d1 migrations apply creativenook-db --local
npx wrangler dev --port 8787

# 2. Optional: seed demo artworks (dev only)
npx wrangler d1 execute creativenook-db --local --file=scripts/seed-demo.sql

# 2b. Secondary Exchange databases (own D1s) + two sample lots
npx wrangler d1 migrations apply creativenook-secondary-db --local
npx wrangler d1 migrations apply creativenook-secondary-panel-db --local
npx wrangler d1 execute creativenook-secondary-db --local --file=scripts/seed-secondary.sql

# 3. Frontend (proxies /api → :8787)
npm run dev            # http://localhost:5173
```

Without `VITE_CLERK_PUBLISHABLE_KEY` the site renders in a view-only mode
(auth shows a "not configured" notice) - useful for visual/parity work.

Tests and checks:

```bash
npm test              # Vitest: unit tests + Miniflare API integration tests
npm run typecheck     # strict frontend + Worker TypeScript
npm run lint          # oxlint
npm run format:check  # Prettier
npm run build
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the branching model, Conventional Commits and PR checklist.

## Environment variables

Frontend (`.env.local`):

```
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
```

Worker (set with `npx wrangler secret put <NAME>` or in `wrangler.toml` vars):

| Variable | Purpose |
|----------|---------|
| `CLERK_SECRET_KEY` | Clerk backend API (JWT verification) |
| `CLERK_JWT_KEY` | Optional Clerk PEM public key for local JWT verification (no Backend API JWKS round trip) |
| `SECONDARY_PAYMENTS_TEST_MODE` | `"true"` enables the secondary demo checkout without live Razorpay keys; otherwise checkout/verify/webhook fail closed until keys + webhook secret are configured |
| `CN_ADMIN_EMAIL` | Platform operator email - the superadmin (default `hkborah@gmail.com`) |
| `CN_ADMIN_EMAILS` | Additional admin emails, comma-separated (e.g. `ashna.mishra@creativenook.in`) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay API keys |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC secret |
| `SHIPROCKET_EMAIL` / `SHIPROCKET_PASSWORD` | Shiprocket API login |
| `SHIPROCKET_WEBHOOK_TOKEN` | Token for the Shiprocket tracking webhook |

Without real keys the Worker runs in **test mode**: Razorpay orders are mocked
and the client-side verify finalizes the order; Shiprocket returns test IDs.

## Cloudflare setup

```bash
wrangler d1 create creativenook-db        # copy the id into wrangler.toml
wrangler d1 create creativenook-secondary-db        # SECONDARY_DB binding
wrangler d1 create creativenook-secondary-panel-db  # SECONDARY_PANEL_DB binding (Panel registry)
wrangler r2 bucket create creativenook-media
wrangler kv namespace create creativenook-kv  # copy the id into wrangler.toml
wrangler d1 migrations apply creativenook-db --remote
wrangler d1 migrations apply creativenook-secondary-db --remote
wrangler d1 migrations apply creativenook-secondary-panel-db --remote
wrangler d1 execute creativenook-secondary-db --remote --file=scripts/seed-secondary.sql
wrangler secret put CLERK_SECRET_KEY
# ... all other secrets
wrangler deploy
npm run build && wrangler pages deploy dist
```

Add the Pages domain (and Worker route `/*` or a Pages Function-free setup
where Pages serves static files and `/api/*` is routed to the Worker) so both
share one origin.

## Webhooks (configure in vendor dashboards)

- **Razorpay** → `https://<domain>/api/razorpay/webhook` - events:
  `payment.captured`, `payment.failed`, `refund.processed` (signature verified).
- **Shiprocket** → `https://<domain>/api/shipping/webhook?token=<SHIPROCKET_WEBHOOK_TOKEN>` -
  tracking events; `current_status: 7` (delivered) releases the held payout.

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the module map, data flow and decision log, and
[`API.md`](API.md) for the endpoint reference.

## Structure

```
shared/            pricing engine + taxonomy (used by both frontend & Worker)
src/               React SPA (ported components, design tokens in index.css)
worker/src/        Hono API: routes/, db/ (Drizzle schema), services/ (Razorpay, Shiprocket)
worker/src/secondary/  Secondary Exchange module (own routes/domain/repositories + Drizzle schemas)
worker/migrations/ D1 SQL migrations (drizzle-kit generate)
worker/migrations-secondary/  Secondary Exchange D1 migrations (own database)
worker/migrations-panel/      Panel registry D1 migrations (separate database)
scripts/           seed + pricing tests (seed-secondary.sql seeds two sample lots)
```

## Business notes

- **Taxonomy**: 5 medium tiers (Oil on Canvas/Linen, Acrylic on Canvas, Mixed
  Media & Textured, Works on Paper, Natural Pigment & Regional Heritage),
  substrate / panel format / framing state metadata, 4 movement tags, derived
  scale (Intimate/Statement/Monumental) and valuation bands (0-99L / 1L - 5L /
  5L plus). Catalog has exactly 5 filter controls: Medium · Format · Valuation
  Band · Scale · Availability (Live in Drop 01 / Collector Resale / B2B Staged).
  The exclusion list from the original brief has been removed.
- **Nav**: Explore Artwork (live catalog) + Secondary Exchange + Order Custom
  Art. Optical Protocol, B2B Staging and Private Vault remain placeholder pages.
  **Order Custom Art** is the unchanged flow from the original site (persisted
  to D1 + localStorage).
- **Secondary Exchange**: "The Second Act." is a public auction marketplace page
  styled with the site's own tokens, split into section components under
  `src/components/secondary/` (lazy-loaded page chunk). Its data lives in its own
  databases - `SECONDARY_DB` (consignors, submissions, artworks, lot_images,
  lots, bids, condition reports, valuations, provenance, insurance, orders,
  shipments, ledger) and `SECONDARY_PANEL_DB` (panel members, applications,
  insurers, valuation panelists) - sharing customers only by Clerk user id, with
  no cross-database foreign keys. Auction model: the Panel's valuers set the
  minimum price (`base_price_paise`), bidders bid above it, the highest bid at
  close wins, and every bid is stored in `bids`. The seller receives the exact
  payout contracted before listing (`seller_contracted_paise`); a lot can close
  on a fixed date or X days after the latest bid (`close_mode`,
  `close_after_days`), with each new bid resetting a rolling close. The shipped flow covers
  consignor submissions with photo uploads, online bidding (lot modal with bid
  form, masked public bid history and per-lot ledger timeline), escrow checkout
  for the winning bidder (buyer's premium breakdown, test-mode payment verify,
  escrow release on admin-confirmed delivery with commission + settlement), a
  signed-in activity section (my bids / consignments / escrow orders), and admin
  endpoints for submissions→lot conversion, lot lifecycle, valuations with panel
  signatories, ledger entries, orders and the panel/insurer registries
  (`/api/admin/secondary/*`). Seed data adds two live sample lots (SE-001 Barwe,
  SE-002 Gaitonde) with static artwork SVGs under `public/secondary/lots/`.
  Secondary payments run in explicit demo test mode (`SECONDARY_PAYMENTS_TEST_MODE=true`)
  and fail closed otherwise; a Razorpay webhook finalizes captured payments. Consignment
  uploads are private (signed, time-limited URLs) and become public lot images only when
  converted. Lot closing is a manual admin action.
- **Certificate of Authenticity (CoA)**: each sold painting can have exactly one artist-issued CoA,
  generated from the seller's studio inventory (Certificate button). It is a printable PDF built from
  the artist/artwork/order record, with a Creative Nook reference and public artist ID. The artist
  prints it, signs it by hand and includes it with the painting at dispatch. No PAN, GSTIN, bank or
  KYC details appear on the certificate; Creative Nook appears only as sales intermediary.
- **1-of-1 originals**: on payment capture the artwork flips to `sold` and
  leaves the catalog. Inventory is managed in My Studio; the admin panel has
  full SKU/status/availability control.
