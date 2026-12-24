# Creative Nook — Architecture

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
  pricing.ts          pricing engine (40% commission, GST, rounding, payouts) — single source of truth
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
    data/repositories/
      lots-repository.ts  public lot list/detail joins artwork + images + bid stats
    domain/lots.ts        public lot listing/detail use cases
    routes/secondary.ts   GET /api/secondary/lots, GET /api/secondary/lots/:id
  migrations/         primary D1 SQL migrations (0000 initial … 0005 certificates)
  migrations-secondary/  SECONDARY_DB migrations (0000 initial)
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
- **Secondary Exchange isolation (Phase 1).** The secondary marketplace has its own D1 database
  (`SECONDARY_DB`) and its own schema (`worker/src/secondary/db/schema.ts`); the independent Panel
  registry lives in a third D1 (`SECONDARY_PANEL_DB`, `panel-schema.ts`). Customers are shared only
  as Clerk user ids (`consignors.clerk_user_id`, `bids.bidder_clerk_user_id`,
  `orders.buyer_clerk_user_id`), never via cross-database foreign keys or SQL joins. Money is
  integer paise. The auction model stores the valuers' minimum as `lots.base_price_paise`; buyer
  premium (1250 bps) and seller commission (1000 bps) default per lot; every bid is a row in
  `bids`; the highest bid at close wins. Phase 1 exposes public, read-only lot endpoints returning
  artwork + images + bid stats and hides `draft`/`withdrawn` lots. Submissions, bidding,
  checkout and Panel admin are deferred. The frontend `SecondaryExchange` page uses static copy
  (site tokens) with live lots fetched from the API and two seeded sample lots.
- **Accessibility.** Skip-to-content link, `<main>` landmark, `:focus-visible` outline, semantic
  dialog roots (`role="dialog" aria-modal="true"`) with focus trap / Escape / scroll lock / focus
  restore via `useModalA11y`, alt text on images and lazy-loading (`loading="lazy" decoding="async"`)
  on non-hero images.

## Verification

- `npm test` runs Vitest: unit tests (pricing, taxonomy, CoA) and Miniflare-based API integration
  tests (envelope, security headers, validation codes, CORS, webhooks, media 404, rate limiting,
  Secondary Exchange lots list/detail/draft-hiding and isolation from the primary catalog).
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
- Secondary Exchange Phase 1 is public/read-only: the page, schema and public lots API are live,
  while submissions, bid placement, checkout, ledger/panel admin endpoints and panel-member
  management are not yet implemented. The page's marketing copy and fee examples are static;
  the two sample lots and artwork SVGs are demo data in the secondary database.
