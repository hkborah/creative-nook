# Creative Nook — Rebuild

Art-only marketplace rebuilt on Cloudflare. Same look & feel as the original
site, with a single server-side pricing engine (40% commission), Clerk auth,
Razorpay payments, Shiprocket dispatch, and the new institutional taxonomy.

## Stack

| Layer     | Tech |
|-----------|------|
| Frontend  | Vite + React 19 + Tailwind CSS 4 (state-driven SPA, no router) |
| Auth      | Clerk — email+password and Google (roles: `buyer` / `seller` / `admin`) |
| API       | Cloudflare Worker (Hono) at `/api/*` — the only place pricing math runs |
| Database  | Cloudflare D1 (SQLite) via Drizzle ORM |
| Images    | Cloudflare R2 (artwork photos, verso scans) |
| Payments  | Razorpay — orders created server-side, webhook is the source of truth |
| Dispatch  | Shiprocket — pickup from artist's address, CN absorbs the cost |
| Hosting   | Cloudflare Pages (SPA) + Worker, same domain |

## Pricing rules (single source of truth — `shared/pricing.ts`)

- Seller enters **expected earnings E**.
- CN adds **40% commission** → pre-GST price `P = ceil(E × 1.40 / 100) × 100`
  (₹100 round-up is a listing toggle, default ON; exact value when OFF).
- **CN pays Razorpay fees and Shiprocket shipping out of its 40%.** The customer
  pays neither.
- Customer sees only: **Price (pre-GST) · GST · Total**. GST per Govt. of India
  norms — 12% for original artworks (HSN 9701), configurable in admin settings.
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

# 3. Frontend (proxies /api → :8787)
npm run dev            # http://localhost:5173
```

Without `VITE_CLERK_PUBLISHABLE_KEY` the site renders in a view-only mode
(auth shows a "not configured" notice) — useful for visual/parity work.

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
| `CN_ADMIN_EMAIL` | Platform operator email — the superadmin (default `hkborah@gmail.com`) |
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
wrangler r2 bucket create creativenook-media
wrangler kv namespace create creativenook-kv  # copy the id into wrangler.toml
wrangler d1 migrations apply creativenook-db --remote
wrangler secret put CLERK_SECRET_KEY
# ... all other secrets
wrangler deploy
npm run build && wrangler pages deploy dist
```

Add the Pages domain (and Worker route `/*` or a Pages Function-free setup
where Pages serves static files and `/api/*` is routed to the Worker) so both
share one origin.

## Webhooks (configure in vendor dashboards)

- **Razorpay** → `https://<domain>/api/razorpay/webhook` — events:
  `payment.captured`, `payment.failed`, `refund.processed` (signature verified).
- **Shiprocket** → `https://<domain>/api/shipping/webhook?token=<SHIPROCKET_WEBHOOK_TOKEN>` —
  tracking events; `current_status: 7` (delivered) releases the held payout.

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the module map, data flow and decision log, and
[`API.md`](API.md) for the endpoint reference.

## Structure

```
shared/            pricing engine + taxonomy (used by both frontend & Worker)
src/               React SPA (ported components, design tokens in index.css)
worker/src/        Hono API: routes/, db/ (Drizzle schema), services/ (Razorpay, Shiprocket)
worker/migrations/ D1 SQL migrations (drizzle-kit generate)
scripts/           seed + pricing tests
```

## Business notes

- **Taxonomy**: 5 medium tiers (Oil on Canvas/Linen, Acrylic on Canvas, Mixed
  Media & Textured, Works on Paper, Natural Pigment & Regional Heritage),
  substrate / panel format / framing state metadata, 4 movement tags, derived
  scale (Intimate/Statement/Monumental) and valuation bands (0-99L / 1L - 5L /
  5L plus). Catalog has exactly 5 filter controls: Medium · Format · Valuation
  Band · Scale · Availability (Live in Drop 01 / Collector Resale / B2B Staged).
  The exclusion list from the original brief has been removed.
- **Nav**: Drop 01 (live catalog) + placeholder pages for Secondary Exchange,
  Optical Protocol, B2B Staging, Private Vault. **Order Custom Art** is the
  unchanged flow from the original site (persisted to D1 + localStorage).
- **Certificate of Authenticity (CoA)**: each sold painting can have exactly one artist-issued CoA,
  generated from the seller's studio inventory (Certificate button). It is a printable PDF built from
  the artist/artwork/order record, with a Creative Nook reference and public artist ID. The artist
  prints it, signs it by hand and includes it with the painting at dispatch. No PAN, GSTIN, bank or
  KYC details appear on the certificate; Creative Nook appears only as sales intermediary.
- **1-of-1 originals**: on payment capture the artwork flips to `sold` and
  leaves the catalog. Inventory is managed in My Studio; the admin panel has
  full SKU/status/availability control.
