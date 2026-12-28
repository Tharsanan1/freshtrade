# FreshTrade Makefile Commands

The root `Makefile` is the project command surface for humans and agents. It wraps the existing
`npm` scripts instead of replacing them, so GitHub Actions, local development, and agent workflows
all use the same underlying commands.

Run this first when you are unsure what is available:

```sh
make help
```

## Assumptions

- Node.js 20 or newer is installed.
- Dependencies are installed with `make install` before running tests or dev servers.
- Local D1 state lives under Wrangler's local development storage.
- The API and web development servers are normally run in separate terminals.
- Production smoke checks require `PRODUCTION_BASE_URL` to be set.

## First-Time Setup

```sh
make install
make db-setup
make playwright-install
```

What these commands do:

- `make install`: installs dependencies from `package-lock.json` with `npm ci`.
- `make db-setup`: applies local D1 migrations and seed data.
- `make playwright-install`: installs Chromium and required Playwright system dependencies.

## Local Development

Start the API and web app in separate terminals:

```sh
make dev-api
make dev-web
```

Useful database commands:

```sh
make db-migrate
make db-seed
make db-reset
make db-setup
```

Command meanings:

- `make dev-api`: starts the local Cloudflare Worker API.
- `make dev-web`: starts the Vite web app.
- `make db-migrate`: applies local migrations only.
- `make db-seed`: seeds local data only.
- `make db-reset`: resets the local D1 database.
- `make db-setup`: migrates and seeds local D1.

## Quality Gate

Before opening or merging a pull request, run:

```sh
make test-ci
```

`make test-ci` runs the same local quality gate used by the production deployment workflow:

- Contract checks
- Critical dependency security audit
- Lint
- Format check
- Typecheck
- Build
- Unit tests
- Integration tests
- UI tests
- End-to-end tests

Run individual quality checks when working on a smaller change:

```sh
make contracts
make audit
make lint
make format-check
make typecheck
make build
```

Use `make format` only when you intentionally want Prettier to rewrite files.

## Test Suites

```sh
make test-unit
make test-integration
make test-ui
make test-e2e
make test-coverage
```

Command meanings:

- `make test-unit`: pure business logic and automation contract tests.
- `make test-integration`: API, D1 migration, CRUD, matching, and marketplace integration tests.
- `make test-ui`: React component and interaction tests.
- `make test-e2e`: Playwright browser tests against local API and web servers.
- `make test-coverage`: coverage reports for unit, integration, and UI test layers.

Coverage output is written under:

- `coverage/unit`
- `coverage/integration`
- `coverage/ui`

## Visual Review

Capture design review screenshots with:

```sh
make screenshots
```

This runs the screenshot-focused Playwright specs. These screenshots are for review and future
visual regression expansion; they are separate from the blocking PR quality gate.

## Production Smoke Check

After production deployment secrets and Cloudflare resources are configured, run:

```sh
PRODUCTION_BASE_URL=https://your-production-url.example make smoke-production
```

This checks the deployed site/API from the outside. It should be used after deployment and during
deployment troubleshooting.

## Cleanup

```sh
make clean-artifacts
```

This removes generated local reports and build outputs:

- `coverage`
- `playwright-report`
- `test-results`
- `packages/web/dist`
- `packages/api/dist`
