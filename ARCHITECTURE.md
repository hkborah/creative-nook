# Creative Nook - Architecture

## System overview

| Layer | Technology | Location |
|---|---|---|
| Frontend SPA | Vite + React 19 + TypeScript (strict) + Tailwind CSS 4 | `src/` |
| API | Cloudflare Worker (Hono) | `worker/src/` |
| Database | Cloudflare D1 (SQLite) via Drizzle ORM: primary `DB`, Secondary Exchange `SECONDARY_DB`, Panel registry `SECONDARY_PANEL_DB` | `worker/src/db/`, `worker/src/secondary/db/`, `worker/migrations*/` |
| Media | Cloudflare R2 (served through the Worker at `/media/*`) | `worker/src/routes/misc.ts` |
| Shared domain logic | Pricing engine + institutional taxonomy | `shared/` |
| Auth | Clerk (Core 3, `@clerk/react` v6 / `@clerk/backend` v3) | `src/main.tsx`, `worker/src/auth.ts` |
| Payments | Razorpay (server-side order creation, webhook authority) | `worker/src/services/razorpay.ts` |
| Dispatch | Shiprocket (rate estimate, adhoc order, pickup webhook) | `worker/src/services/shiprocket.ts` |

Hosting: Pages project `creativenook` (`creativenook.pages.dev`) + Worker `creativenook-api`
(`creativenook-api.hkborah.workers.dev`). The SPA calls the Worker via `VITE_API_BASE_URL`.

## Module map

```
shared/
  pricing.ts          pricing engine (40% commission, GST, rounding, payouts) - single source of truth
  taxonomy.ts         mediums, formats, valuation/scale bands, touch-dry windows

src/ (frontend)
  main.tsx            ClerkProvider + /sso-callback route (HandleSSOCallback)
  App.tsx             state-driven SPA shell; skip link, <main>, catalog, cart, modals
  components/         UI (PascalCase component files); all dialogs use useModalA11y
  lib/
    api.ts            HTTP client; unwraps { data, meta, error }; upload helper
    logger.ts         structured frontend logger (no raw console.* in components)
    use-modal-a11y.ts focus trap + Escape + scroll lock + focus restore
    clerk.ts          auth/user hooks with a no-Clerk fallback
    types.ts          shared frontend types
  data/taxonomy.ts    re-export of shared/taxonomy.ts
  index.css           Tailwind 4 + theme tokens + accessibility utilities; self-hosted fonts

worker/src/
  index.ts            Hono app: security headers, CORS allowlist, error/404 envelope, health
  auth.ts             Clerk JWT verification; populates clerkId/email/name/isAdmin/isSuperAdmin
  core/
    errors.ts         AppError taxonomy (Validation/NotFound/Forbidden/Conflict/Unauthorized/External/Internal)
    http.ts           envelope helpers (ok/fail), Zod parse helper, readJson, security headers middleware
    logger.ts         structured JSON logger
  middleware/
    seller.ts         requireApprovedSeller (KYC approval gate, admin bypass)
  domain/             PURE business logic (no HTTP, no SQL strings)
    users.ts          Clerk user sync, role sync, profile updates
    settings.ts       public/admin pricing settings
    uploads.ts        image validation (MIME allowlist, magic bytes, size) + R2 write
    artworks.ts       catalog/detail/create/update/archive/reviews/moderate
    sellers.ts        onboarding, profile, payouts/reviews lists
    custom-requests.ts
    checkout.ts       pricing preview, quote, order creation (idempotent), finalize (batched),
                      verify, Razorpay/Shiprocket webhook event application, orders/invoices
    admin.ts          admin stats + listings + KYC/payout/artwork admin actions
    certificates.ts   artist-issued Certificate of Authenticity (one per artwork, frozen snapshot)
  data/
    columns.ts        explicit column maps (no SELECT *)
    repositories/     Drizzle/D1 data access only
      users-repository.ts, sellers-repository.ts, artworks-repository.ts,
      certificates-repository.ts (one CoA per artwork),
      orders-repository.ts (orders+invoices+payouts), reviews-repository.ts,
      custom-requests-repository.ts, settings-repository.ts, idempotency-repository.ts
  db/
    client.ts         Drizzle D1 client + Env typing (DB, SECONDARY_DB, SECONDARY_PANEL_DB, MEDIA, KV)
    schema.ts         Drizzle schema (users, sellers, artworks, orders, payouts, invoices,
                      custom_requests, reviews, settings, idempotency_keys)
  routes/             HTTP boundary only: Zod validation → domain → ok()/fail()
  services/           external adapters (Razorpay HMAC/orders, Shiprocket token/rates/dispatch)
    coa-pdf.ts        pdf-lib certificate renderer (artist-issued, no marketplace marks)
  secondary/          Secondary Exchange module (own isolated databases)
    db/
      schema.ts       secondary D1: consignors, submissions, artworks, lot_images, lots, bids,
                      condition_reports, valuations, provenance_records, insurance_policies,
                      orders, shipments, ledger_events, secondary_settings
      panel-schema.ts separate Panel DB: panel_members, panel_applications, insurers,
                      valuation_panelists (valuationId references SECONDARY_DB, no cross-DB FK)
      client.ts       initSecondaryDb / initPanelDb Drizzle clients
    data/
      columns.ts      explicit column maps (no SELECT *)
      panel-columns.ts
      repositories/
        lots-repository.ts      public lot list/detail (artwork + images + SQL bid aggregates)
        consignors-repository.ts  upsert consignor from Clerk user
        submissions-repository.ts
        bids-repository.ts      insert/mark-outbid/highest/history/my-bids
        orders-repository.ts    escrow orders + payment-finalized / escrow-release batches
        ledger-repository.ts    ledger event append + public timeline
        panel-repository.ts     panel members, insurers, valuation signatories
        admin-secondary-repository.ts  admin lot listing, lot/artwork creation, valuations
    domain/
      lots.ts        public lot listing/detail use cases
      submissions.ts create/list consignor submissions
      bids.ts        placeBid guards (live, close time, own-lot, minimum+increment), bid history
      orders.ts      checkout (winner-only, idempotent), payment verify, escrow release, listings
      admin-secondary.ts  lot lifecycle (close→winner, unsold→pass-in), submission→lot conversion,
                      valuations, admin ledger events, public ledger
      panel-admin.ts panel member + insurer registry CRUD
      money.ts, dates.ts  INR formatting + SQLite datetime helpers
    routes/
      secondary.ts       public lots/bids/ledger + signed-in submissions/bids/checkout/orders/uploads
      admin-secondary.ts admin submissions/lots/ledger/valuations/orders/panel/insurers
  migrations/         primary D1 SQL migrations (0000 initial … 0005 certificates)
  migrations-secondary/  SECONDARY_DB migrations (0000 initial, 0001 close mode + contracted payout, 0002 unique order per lot)
  migrations-panel/      SECONDARY_PANEL_DB migrations (0000 initial)
```

## Request flow

```
Browser
  → Cloudflare Pages (static SPA + security headers from public/_headers)
  → fetch(VITE_API_BASE_URL + /api/...)
  → Worker index.ts: securityHeaders → CORS allowlist → route
  → route: Zod schema validation (body/query/params) + auth/role middleware
  → domain service (business rules, pricing, permission checks)
  → repository (explicit columns, parameterized Drizzle queries, D1 batches)
  → ok(c, data, status, meta) | AppError → fail(c, err)
  → { data, meta, error } JSON envelope
  → frontend api.ts unwraps data or throws ApiError(message)
```

## Decision log

- **State-driven SPA, no router.** Matches the original site; only `/sso-callback` is a real path
  (served via `public/_redirects` fallback to `index.html`).
- **Pricing only in the Worker.** `shared/pricing.ts` is used by both sides; the client never
  supplies derived prices. Artwork creation/update recomputes all price fields server-side.
- **Clerk Core 3.** The instance is Core 3, so `@clerk/clerk-react` v5 was rejected. Auth uses
  `@clerk/react` v6 and the future signal API (`signIn.password`, `finalize`, `sso`,
  `resetPasswordEmailCode`, `verifications.*`). `worker/src/auth.ts` verifies the session JWT and
  falls back to the Clerk Backend API when the token lacks `email`/name claims.
- **Admins are env-driven.** `CN_ADMIN_EMAIL` is the superadmin (`hkborah@gmail.com`);
  `CN_ADMIN_EMAILS` is a comma-separated list of additional admins (`ashna.mishra@creativenook.in`).
  `/api/me` keeps `users.role` in sync; `isSuperAdmin` is true only for `CN_ADMIN_EMAIL`.
- **RBAC/KYC.** Seller onboarding is open to any authenticated buyer. Publishing/updating/archiving
  artworks and image uploads require an approved seller record (`requireApprovedSeller`); admins bypass.
- **Error & response contract.** Every JSON response uses `{ data, meta, error }`; errors carry a
  stable `code` + `message`. Malformed JSON → `INVALID_JSON`; schema failures → `VALIDATION_ERROR`.
- **Uploads/media hardening.** Raster image allowlist (JPEG/PNG/WebP/GIF/AVIF), magic-byte sniffing,
  10 MB cap, and `/media/*` responses with `nosniff` + sandbox CSP + forced attachment for unknown types.
- **Atomic multi-row writes.** Seller onboarding promotes the user + upserts the seller in one D1 batch.
  Payment finalization marks the order paid, flips the artwork to sold, inserts the GST invoice and the
  held payout in one D1 batch. Multi-order creation inserts all orders in a single statement.
- **Idempotent checkout.** `POST /api/razorpay/order` accepts an optional `Idempotency-Key` header;
  the response is cached per user+scope in `idempotency_keys` and replayed for a retry. The frontend
  generates a fresh key whenever the checkout modal opens.
- **Pagination.** `GET /api/artworks` accepts `page` (default 1) and `limit` (default 20, max 100) and
  returns `meta: { page, limit, total }`. The SPA requests `limit=100`.
- **Security headers.** Worker responses (API + media) and Pages responses (`public/_headers`) set
  HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and CSP.
  The Pages CSP allowlists the dev Clerk FAPI host (`boss-rattler-8311.clerk.accounts.dev`), Clerk
  protect/challenge hosts, Razorpay Checkout and inline styles (Clerk requirement). Update the Clerk
  host when moving to a production Clerk instance.
- **Self-hosted fonts.** `@fontsource/inter` + `@fontsource/playfair-display` (latin subsets) replace
  Google Fonts; font-display is `swap`.
- **Route-level code splitting.** Heavy modals/dashboards (Auth, Product, Cart, Checkout,
  MyStudio, BuyerDashboard, SellerOnboarding, AdminDashboard) are `React.lazy` chunks; the entry
  bundle is ~126 kB gzip.
- **Soft deletes & atomic sequences.** Artworks carry `deleted_at` (hidden from all catalog/listing
  queries when set; archive sets it). Invoice numbers come from an atomic `sequences` upsert
  (`invoice-<year>`), avoiding duplicate-number races under concurrent finalization.
- **Limits & timeouts.** KV fixed-window rate limits (uploads 30/min, order creation 20/min, custom
  requests 10/min, public pricing preview 120/min per IP), a 15s API request timeout and 8s
  AbortSignal timeouts on Razorpay/Shiprocket fetches.
- **Contributor workflow.** `CONTRIBUTING.md` documents branching, Conventional Commits, local
  checks, migrations and release tags; CI (GitHub Actions) runs lint/typecheck/test/format/build.
- **Artist-issued Certificate of Authenticity.** One per artwork (unique `certificates.artwork_id`),
  generated by the approved seller after the artwork has a paid order. Creative Nook generates the
  certificate reference (`CN-COA-YYYY-XXXXXXXX`) and the public artist id
  (`sellers.artist_public_id`, `CN-ART-XXXXXXXXXX`). Printed fields are frozen in
  `certificates.snapshot_json`: artist legal name (PAN-matched account name), contact details
  (address/email/phone), sale reference/date from the paid order, artwork metadata, R2 image keys
  and optional provenance/artist reference. PAN, GSTIN, bank and KYC data are never printed. The
  PDF (pdf-lib) carries no marketplace logo, seal, signature, QR or verified mark; Creative Nook
  (Jnaanavis Consultancy Private Limited) appears only in the Section 5 sales-intermediary
  statement. The artist prints, hand-signs and includes it with the painting at dispatch.
- **Secondary Exchange isolation (Phase 1 + Phase 2).** The secondary marketplace has its own D1 database
  (`SECONDARY_DB`) and its own schema (`worker/src/secondary/db/schema.ts`); the independent Panel
  registry lives in a third D1 (`SECONDARY_PANEL_DB`, `panel-schema.ts`). Customers are shared only
  as Clerk user ids (`consignors.clerk_user_id`, `bids.bidder_clerk_user_id`,
  `orders.buyer_clerk_user_id`), never via cross-database foreign keys or SQL joins. Money is
  integer paise. The auction model stores the valuers' minimum as `lots.base_price_paise`; the buyer
  pays a 1250 bps premium; the seller receives the exact `lots.seller_contracted_paise`
  agreed before listing (defaults to the opening minimum; the legacy `seller_commission_bps`
  column is retained but settlement uses the contracted amount); every bid is a row in
  `bids`; the highest bid at close wins. Lot close is either `fixed` (`closes_at`) or
  `rolling` (`close_after_days` after the latest bid - each new bid extends `closes_at` and
  writes `auction_extended`). Phase 2 adds the full flow: consignor submissions with
  photo uploads (any signed-in user, `secondary-submissions/` R2 prefix), online bid placement with
  guards (live lot, close time, own-consignment block, opening bid + increment minimum, masked
  public history, every bid written to the ledger), escrow checkout (winner-only, idempotent
  orders, Razorpay test-mode verify reusing the main service, one D1 batch for paid→lot sold→bid
  winning, admin `delivered` action releasing escrow with commission + net-to-consignor recorded),
  a public per-lot ledger timeline, and admin endpoints for submissions→lot conversion, lot
  lifecycle, valuations (with panel signatories), ledger entries, orders and the panel/insurer
  registries. Hardening: bid eligibility runs inside a single conditional `INSERT ... SELECT` so
  concurrent bids cannot bypass the increment; lower bids are marked outbid by
  amount (delayed updates never downgrade a higher bid); `orders.lot_id` is
  unique (migration `0002`) so concurrent checkouts converge on one escrow order;
  submission image URLs must belong to the caller's own upload prefix; the
  public lot payload excludes private seller terms (`sellerContractedPaise`,
  legacy `sellerCommissionBps`); the checkout verify route is rate-limited.
  The frontend `SecondaryExchange` page is split into section components
  (`src/components/secondary/`) with a lot-detail modal (online bidding UI, bid history, ledger),
  a submission modal, a checkout/escrow modal and a signed-in activity section; the page itself is
  a lazy-loaded chunk.
- **Accessibility.** Skip-to-content link, `<main>` landmark, `:focus-visible` outline, semantic
  dialog roots (`role="dialog" aria-modal="true"`) with focus trap / Escape / scroll lock / focus
  restore via `useModalA11y`, alt text on images and lazy-loading (`loading="lazy" decoding="async"`)
  on non-hero images.

## Verification

- `npm test` runs Vitest: unit tests (pricing, taxonomy, CoA) and Miniflare-based API integration
  tests (envelope, security headers, validation codes, CORS, webhooks, media 404, rate limiting,
  Secondary Exchange lots list/detail/draft-hiding, isolation from the primary catalog, and the
  Phase 2 domain flows: bid guards and minimums, own-consignment and close-time blocks,
  submissions, close→winning bid, checkout totals, test-mode payment verify, escrow release with
  contracted-payout settlement, rolling close extension, ledger events, panel registry and
  submission→lot conversion; payments fail-closed, webhook signature + finalize, signed private
  submission media, and an authenticated end-to-end HTTP flow (upload → submission → bid → close →
  checkout → verify → delivery) using signed test JWTs).
- `npm run typecheck` runs strict frontend `tsc -b` + worker `tsc --noEmit`.
- `npm run lint` (oxlint, 0 errors), `npm run format:check` (Prettier), `npm run build`.
- Live smoke tests were run against the deployed Worker for auth, seller/KYC gating, upload
  rejection, pagination, idempotent order creation, batched payment finalization, soft delete and
  atomic invoice numbering.
- CI workflow: `.github/workflows/ci.yml` runs lint, typecheck, test, format check and build.

## Known limitations / next steps

- Clerk session-token custom claims are unset on the instance; the Backend API fallback in
  `worker/src/auth.ts` resolves email/name/admin per request (latency + rate-limit tradeoff).
- Query timeouts rely on the 15s API request timeout and 8s external fetch timeouts; D1 exposes no
  per-query timeout. Rate limiting is KV-based and eventually consistent (deterrent, not hard quota).
- No end-to-end browser tests (auth/checkout UI flows verified manually and via live API smoke tests).
- Prettier enforces 100 columns for code; ~331 TS/TSX lines remain longer, ~304 of which are
  Tailwind className strings that cannot be wrapped automatically.
- Some React Compiler advisories remain as oxlint warnings (purity / set-state-in-effect in
  pre-existing components); there are no lint errors.
- Secondary Exchange payments run in explicit demo test mode (`SECONDARY_PAYMENTS_TEST_MODE=true`
  in `wrangler.toml`, no live keys). Going live means removing that flag and configuring real
  Razorpay keys + webhook secret (verify + webhook both fail closed without them). GST on the
  secondary flow is recorded as 0 (`orders.gst_paise`) pending a tax treatment decision.
- Secondary lot closing is a manual admin action (`PATCH /api/admin/secondary/lots/:id` →
  `closed`); there is no scheduled auto-close, outbid/close email notifications, or Shiprocket
  delivery tracking for secondary orders (delivery confirmation is the admin `delivered` action).
- Secondary admin operations are API-only for now; no admin UI tab has been built yet.
- Orphaned submission uploads in R2 have no lifecycle cleanup yet, and the privacy policy should
  be extended to cover consignment submissions and photos.
