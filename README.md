# FreshTrade

FreshTrade is a Sri Lanka focused direct trade marketplace where sellers, buyers, and transporters publish trade intentions and discover product-relevant opportunities without middlemen.

> **Note:** FreshTrade is live at `https://freshtrade.pages.dev`. Internal Cloudflare Worker (`freesandhai-api`), D1 database, and npm workspace package names retain the legacy `freesandhai` slug until future infrastructure cutover.

The project is designed for a Cloudflare-first serverless stack:

- React + TypeScript frontend
- Cloudflare Workers API
- Cloudflare D1 SQLite database
- Cloudflare Pages hosting
- Sri Lanka DS division map selection

The build documentation lives in [docs](docs). Start with:

- [Agent Build Brief](docs/00-agent-build-brief.md)
- [Product Requirements](docs/01-product-requirements.md)
- [Domain and Matching Specification](docs/02-domain-and-matching.md)
- [D1 Data Model](docs/03-data-model-d1.md)
- [API Contracts](docs/04-api-contracts.md)
- [Map and Location Specification](docs/05-map-and-location.md)
- [UX Specification](docs/06-ux-spec.md)
- [Cloudflare Architecture](docs/07-cloudflare-architecture.md)
- [Implementation Plan](docs/08-implementation-plan.md)
- [Quality Gates and CI/CD](docs/09-quality-gates-and-cicd.md)
- [Test Strategy](docs/10-test-strategy.md)
- [Makefile Commands](docs/11-makefile-commands.md)

Local command entry point:

```sh
make help
make install
make test-ci
```

Machine-readable contracts:

- [OpenAPI Contract](docs/contracts/api.openapi.yaml)
- [D1 Schema Contract](docs/contracts/d1-schema.sql)
- [Matching Report JSON Schema](docs/contracts/matching-report.schema.json)
- [Domain TypeScript Contract](docs/contracts/domain-types.ts)
- [Quality Gates Contract](docs/contracts/quality-gates.yaml)

## License & Security

- Licensed under the [MIT License](LICENSE). See [NOTICE](NOTICE) for third-party asset and map data terms.
- Report security issues privately via [SECURITY.md](SECURITY.md).
