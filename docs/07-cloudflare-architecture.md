# Cloudflare Architecture

## Chosen Direction

Use a Cloudflare-first serverless deployment:

- Cloudflare Pages for frontend hosting.
- Cloudflare Workers for API.
- Cloudflare D1 for relational data.
- Cloudflare R2 or static assets for GeoJSON if needed.
- Cloudflare Cron Triggers for scheduled maintenance if needed.

This keeps idle cost low and avoids running a server when there is no traffic.

## High-Level Architecture

```mermaid
flowchart LR
  Browser["User Browser"] --> Pages["Cloudflare Pages: React App"]
  Browser --> Worker["Cloudflare Worker API"]
  Worker --> D1["Cloudflare D1"]
  Worker --> R2["R2 or Static GeoJSON"]
  Worker --> Email["Email Provider Optional"]
```

## Frontend

Recommended:

- Vite
- React
- TypeScript
- TanStack Query
- React Hook Form
- Zod
- Leaflet or MapLibre GL

Frontend responsibilities:

- role-specific dashboards,
- forms,
- DS division map selector,
- match result cards,
- authenticated API calls,
- client-side convenience validation.

Frontend must not own business rules. Server must validate and compute matching.

## Worker API

Recommended:

- Hono for routing.
- Zod for request validation.
- Drizzle ORM for D1 if it remains smooth with Workers.
- Direct SQL is acceptable for matching queries if clearer.

Worker responsibilities:

- auth/session validation,
- CRUD endpoints,
- publish validation,
- matching computation,
- contact reveal authorization,
- serving geography metadata if not static.

## Database

Use D1 for:

- users,
- contacts,
- products,
- DS division metadata,
- seller offers,
- buyer requests,
- transport services,
- join tables.

Do not store large GeoJSON in business tables.

## GeoJSON Hosting

Preferred MVP:

- Serve simplified GeoJSON as a static frontend asset from Cloudflare Pages.

Alternative:

- Store versioned GeoJSON in R2 and expose through Worker.

Use versioned filenames:

```text
ds-divisions.v1.simplified.geojson
```

## Authentication Architecture

The product needs public user sign-in, not internal employee SSO.

Implementation may choose one of these paths:

1. Session cookie auth implemented in Worker with D1-backed sessions.
2. Auth.js/Better Auth style integration if it works cleanly on Cloudflare Workers.
3. External hosted auth provider if the human owner accepts dependency/cost.

Contract requirement:

- Business endpoints receive current user from trusted session context.
- Protected endpoints must not accept `user_id` from request body.
- Production must disable dev auth shortcuts.

For first MVP implementation, a practical route is:

- local/staging dev login for speed,
- D1-backed sessions,
- production-ready auth finalized before public launch.

## Environment Variables and Bindings

Expected bindings:

```text
DB                 Cloudflare D1 binding
GEO_BUCKET         optional R2 binding
APP_ENV            local | staging | production
GOOGLE_CLIENT_ID   Google OAuth client id
GOOGLE_CLIENT_SECRET Google OAuth client secret
GOOGLE_REDIRECT_URI  optional explicit OAuth callback URL
EMAIL_API_KEY      optional transactional email provider
```

Never commit production secrets.

## Scheduled Jobs

The Worker is a Cloudflare module worker that default-exports
`{ fetch, scheduled }`. A named `app` Hono instance is also exported so
`app.request` integration tests keep working without spinning up a real
Worker.

An hourly Cron Trigger runs the `scheduled` handler:

```toml
[triggers]
crons = ["0 * * * *"]
```

The handler runs the listing expiry sweep: it atomically and idempotently
marks `published` and `paused` seller offers, buyer requests, and transport
services whose inclusive end date is before the Asia/Colombo calendar today as
`expired` and bumps `updated_at`. "Today" is computed from the Worker runtime
with `Intl.DateTimeFormat` (`timeZone: 'Asia/Colombo'`); production and local
always use the real date, and an optional `TEST_CURRENT_DATE` binding is
honoured only when `APP_ENV === "test"`.

Defense in depth is mandatory: marketplace search, matching candidate loaders,
contact reveal, and owner-source match endpoints treat stale rows as
unavailable even before the sweep runs, so a stale item is never discoverable
between cron runs.

Other cron jobs may be added later:

- clean old sessions,
- generate match snapshots later,
- collect lightweight metrics later.

MVP can compute matches on demand.

## Matching Strategy

MVP:

- Query opposite listings by product and status.
- Compute compatibility report on demand.
- Query transporter suggestions only when location needs transport.
- Paginate results.

Later:

- store match snapshots,
- precompute common matches,
- notify users of new opportunities.

## Observability

Minimum:

- structured logs for API errors,
- request IDs,
- error codes in responses.

Useful later:

- Cloudflare Analytics,
- contact reveal tracking,
- match result view tracking,
- slow query logging.

## Security

Required:

- validate all request bodies,
- authorize ownership on edit/delete/publish,
- avoid leaking private contacts,
- use CSRF protection if cookie auth is used,
- rate-limit auth/contact endpoints,
- sanitize user-visible text,
- enforce CORS policy.

## Local-First Development Contract

Local development and testing are hard requirements.
Even though the platform targets Cloudflare Workers, every developer must be able to run and test the entire system locally without production Cloudflare access.

Local stack requirements:

- Worker API runs on a local dev server (Wrangler dev or Miniflare).
- Frontend runs on a local Vite dev server.
- D1 database is created and migrated locally.
- Deterministic seed data is loaded locally for development and tests.
- Unit, integration, UI, and E2E tests execute entirely on the local machine.
- E2E tests are responsible for starting the local API and local web server.

No component may require production Cloudflare access for local development or test execution.

## Deployment Environments

### Local

- local D1 database,
- dev auth allowed,
- sample seed data.

### Staging

- Cloudflare preview/staging Worker,
- staging D1 database,
- test auth,
- test domain.

### Production

- production Worker,
- production D1 database,
- real domain,
- no dev auth,
- backups/export process documented.

## GitHub Actions Deployment Contract

Deployment must be automated through GitHub Actions.

Pull requests targeting `main` must run the full quality gate:

- lint,
- format check,
- typecheck,
- build,
- contract validation,
- unit tests,
- integration tests,
- UI tests,
- E2E tests.

Merges to `main` must automatically deploy production:

- install dependencies,
- run the production build,
- apply D1 migrations to production,
- deploy the Cloudflare Worker,
- deploy the Cloudflare Pages frontend,
- run post-deploy smoke checks.

The production deploy workflow must use GitHub Environments for production secrets and approvals if approvals are later enabled.

Required secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_D1_DATABASE_ID`
- `CLOUDFLARE_PAGES_PROJECT_NAME`
- `CLOUDFLARE_WORKER_NAME`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `PRODUCTION_BASE_URL`

PR quality gate workflows must not use production secrets.

## Cost Notes

Cloudflare Workers and D1 are suitable for a low-traffic MVP because they are serverless and usage-based. The app should avoid always-on infrastructure.

Implementation agents should check current Cloudflare pricing and limits before production launch:

- <https://developers.cloudflare.com/workers/platform/pricing/>
- <https://developers.cloudflare.com/d1/platform/pricing/>
- <https://developers.cloudflare.com/d1/platform/limits/>

## Future Migration Path

If the product grows beyond D1 needs:

- Keep API contracts stable.
- Move data layer to Postgres/PostGIS.
- Preserve `product_id`, DS division IDs, and matching report schema.
- Add true geospatial queries only when road/area complexity requires it.
