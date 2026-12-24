# Contributing to Creative Nook

## Branching model

- `main` — always deployable (Cloudflare Pages + Worker deploy from `main`).
- `develop` — integration branch for the next release (optional for small repos).
- `feature/<short-slug>` — new features.
- `fix/<short-slug>` — bug fixes.
- `chore/<short-slug>` — maintenance, docs, tooling.

Open a pull request into `main` (or `develop`), wait for CI and at least one review.
Do not self-merge on `main` and never force-push to `main`.

## Commit messages — Conventional Commits

Format: `<type>(<scope>): <summary>`

| Type | Use for |
|---|---|
| `feat` | new user-visible capability |
| `fix` | bug fix |
| `refactor` | behaviour-preserving restructuring |
| `perf` | performance-only change |
| `test` | tests only |
| `docs` | documentation only |
| `chore` | build/tooling/deps |
| `ci` | CI workflows |

Scopes used in this repo: `api`, `worker`, `ui`, `auth`, `db`, `secondary`, `docs`, `deps`.
Examples:

```
fix(api): reject SVG uploads on /api/uploads
feat(ui): lazy-load the admin dashboard
docs(api): document idempotency keys
```

## Local checks before opening a PR

```bash
npm ci
npm run lint          # oxlint (0 errors required)
npm run typecheck     # strict frontend + worker tsc
npm test              # vitest unit + Miniflare integration (needs wrangler dry-run)
npm run format:check  # prettier
npm run build
```

## Environment & secrets

- Never commit secrets. Frontend local env lives in `.env.local` (gitignored).
- Worker secrets are set with `npx wrangler secret put <NAME>`; do not list the same
  binding in `wrangler.toml` `[vars]` (Cloudflare rejects the name collision).
- Admin access is env-driven: `CN_ADMIN_EMAIL` (superadmin) and `CN_ADMIN_EMAILS`
  (comma-separated additional admins).

## Database changes

The primary marketplace uses `worker/migrations/` (`DB`, schema `worker/src/db/schema.ts`):

1. Edit `worker/src/db/schema.ts`.
2. Add a new SQL migration under `worker/migrations/` (never edit an applied one).
3. Apply locally: `npx wrangler d1 migrations apply creativenook-db --local`.
4. Apply remote before/with deploying the Worker:
   `npx wrangler d1 migrations apply creativenook-db --remote`.

The Secondary Exchange has its own isolated databases and migration directories:

- `SECONDARY_DB` → schema `worker/src/secondary/db/schema.ts`, migrations
  `worker/migrations-secondary/`, apply with
  `npx wrangler d1 migrations apply creativenook-secondary-db --local|--remote`, seed with
  `scripts/seed-secondary.sql`.
- `SECONDARY_PANEL_DB` → schema `worker/src/secondary/db/panel-schema.ts`, migrations
  `worker/migrations-panel/`, apply with
  `npx wrangler d1 migrations apply creativenook-secondary-panel-db --local|--remote`.

Migrations are never edited once applied.

## Releases

- Tag releases on `main` with annotated SemVer tags: `git tag -a v1.2.3 -m "v1.2.3"`.
- Summarise changes in the tag message using the commit subjects.

## PR checklist

- [ ] Conventional Commit title
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass
- [ ] API changes documented in `API.md`; architecture changes in `ARCHITECTURE.md`
- [ ] No secrets, tokens, or `.env.local` content committed
- [ ] New endpoint inputs validated with Zod; responses use the `{ data, meta, error }` envelope
- [ ] New publisher-only endpoints use `requireApprovedSeller`
- [ ] Repository queries select explicit column maps (no `SELECT *` / whole-table selects)
- [ ] `npm run lint` introduces no new warnings (warnings are advisory but tracked)
