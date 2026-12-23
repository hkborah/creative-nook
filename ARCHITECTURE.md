# Creative Nook — Architecture

## System overview

| Layer | Technology | Location |
|---|---|---|
| Frontend SPA | Vite + React 19 + TypeScript (strict) + Tailwind CSS 4 | `src/` |
| API | Cloudflare Worker (Hono) | `worker/src/` |
| Database | Cloudflare D1 (SQLite) via Drizzle ORM | `worker/src/db/`, `worker/migrations/` |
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
  data/
    columns.ts        explicit column maps (no SELECT *)
    repositories/     Drizzle/D1 data access only
      users-repository.ts, sellers-repository.ts, artworks-repository.ts,
      orders-repository.ts (orders+invoices+payouts), reviews-repository.ts,
      custom-requests-repository.ts, settings-repository.ts, idempotency-repository.ts
  db/
    client.ts         Drizzle D1 client + Env typing
    schema.ts         Drizzle schema (users, sellers, artworks, orders, payouts, invoices,
                      custom_requests, reviews, settings, idempotency_keys)
  routes/             HTTP boundary only: Zod validation → domain → ok()/fail()
  services/           external adapters (Razorpay HMAC/orders, Shiprocket token/rates/dispatch)
  migrations/         D1 SQL migrations (0000 initial, 0001 idempotency_keys)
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
- **Accessibility.** Skip-to-content link, `<main>` landmark, `:focus-visible` outline, semantic
  dialog roots (`role="dialog" aria-modal="true"`) with focus trap / Escape / scroll lock / focus
  restore via `useModalA11y`, alt text on images and lazy-loading (`loading="lazy" decoding="async"`)
  on non-hero images.

## Verification

- `npm run build` runs strict `tsc -b` + Vite build. `npm run lint` uses oxlint.
- `npx tsc -p worker/tsconfig.json --noEmit` typechecks the Worker.
- Live smoke tests were run against the deployed Worker for auth, seller/KYC gating, upload
  rejection, pagination, idempotent order creation, and batched payment finalization.

## Known limitations / next steps

- No HTTP route-level code splitting yet (single ~154 kB gzip JS bundle).
- Soft deletes are represented by `status: 'archived'` (no `deleted_at` column).
- Tests: only `scripts/pricing.test.ts` plus ad-hoc live verification; no committed API integration
  suite or repository unit tests.
- No query timeouts or generic rate limiting on the Worker.
- Clerk session-token custom claims are still unset on the instance; the Backend API fallback in
  `worker/src/auth.ts` covers email/name/admin resolution per request.
- `requestId`/invoice generation is time/sequence based; concurrent finalizations can race on the
  sequential invoice number.
