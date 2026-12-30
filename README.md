# AG Stores

Production-oriented foundation for a retail ordering and delivery management
application. It uses Next.js App Router, strict TypeScript, Tailwind CSS,
shadcn/ui conventions, PostgreSQL, Prisma, and Zod.

## Requirements

- Node.js 24 or newer
- npm 11 or newer
- PostgreSQL 16 or newer

## Local development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the local environment file:

   ```bash
   cp .env.example .env
   ```

   Delivery maps are disabled by default. To enable Mapbox visualization, set
   `NEXT_PUBLIC_MAP_PROVIDER="mapbox"` and provide a URL-restricted public
   `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` beginning with `pk.`. Never use a Mapbox
   secret token (`sk.*`) in a `NEXT_PUBLIC_*` variable.

   Product photo uploads additionally require server-only Supabase Storage
   configuration; follow [product photo setup](docs/product-photos.md).

3. Update `DATABASE_URL` in `.env`, then generate the Prisma client:

   ```bash
   npm run db:generate
   ```

4. Apply migrations. The product search migration enables the `pg_trgm`
   extension, so the migrating role needs permission to create extensions
   (available by default on Neon, Supabase and local PostgreSQL). Existing databases must first follow the staged identity check/backfill in [mobile accounts](docs/mobile-accounts.md):

   ```bash
   npm run db:migrate:deploy
   ```

   On Vercel, production deployments run `npm run vercel-build`, which applies
   pending migrations before building. A deploy whose migration fails stops
   before going live, so new code never runs against an older schema. Preview
   deployments skip this step. Set `DIRECT_URL` (the non-pooled connection) in
   the production environment: Prisma uses it for migrations.

5. Load the idempotent development seed:

   ```bash
   ALLOW_DEV_SEED=1 npm run db:seed
   ```

6. Start the development server:

   ```bash
   npm run dev
   ```

Open <http://localhost:3000>. The health endpoint is available at
<http://localhost:3000/api/health>.

## Quality checks

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run format:check
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests and a
production build on every push and pull request, plus the integration tests
against a PostgreSQL service.

Database integration tests require a migrated and seeded PostgreSQL database:

```bash
DATABASE_URL="<test-database-url>" npm run db:migrate:deploy
DATABASE_URL="<test-database-url>" ALLOW_DEV_SEED=1 npm run db:seed
TEST_DATABASE_URL="<test-database-url>" npm run test:db
```

See [Database design decisions](docs/database-design.md) for ownership,
precision, indexing, and deletion-policy details.

See [Authentication design](docs/authentication.md) for password, session,
cookie, and authorization decisions.

See [Security decisions](docs/security.md) for trust boundaries, CSRF and
browser protections, rate limiting, input handling, and deployment follow-ups.

Playwright requires a Chromium installation. Install it once with:

```bash
npx playwright install chromium
```

CI images that provide their own Chrome can set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to that executable instead.

## Architecture

```text
src/
├── app/           # App Router pages and thin HTTP route adapters
├── components/    # Shared presentation components and shadcn/ui primitives
├── db/            # Lazy database client construction
├── features/      # Feature-owned UI and application modules
├── generated/     # Generated Prisma client (not committed)
├── lib/           # Framework-neutral shared utilities
├── repositories/  # Persistence abstractions and Prisma queries
├── services/      # Application orchestration and business logic
├── types/         # Shared TypeScript types
└── validations/   # Zod schemas and input/environment validation
```

React components focus on presentation. Route handlers translate HTTP requests
and responses. Business rules belong in feature/application services, and only
repositories should contain persistence queries.

The initial locale is English (`en`). User-facing copy should be kept ready for
extraction into translation dictionaries when Sinhala (`si`) is introduced.

## Shop checkout settings

Shop owners configure their location, open status, minimum order, delivery fee,
and maximum delivery radius at `/owner/settings`. Monetary settings use
PostgreSQL decimal columns and are never calculated with JavaScript floating
point arithmetic. The final checkout transaction reloads these values, checks
the saved customer address, and calculates approximate straight-line distance
with the Haversine formula. The radius is therefore a geographic eligibility
check, not a road-distance or travel-time estimate. Rejected checkout attempts
roll back their temporary stock reservations.

### Product selling units and identifiers

Stage 1 supports shop-scoped text item codes/barcodes, UNIT/KG quantities, exact line rounding and snapshotted order units. See [product pricing and packing](docs/product-pricing-and-packing.md) for migration instructions, decisions, test setup and manual acceptance steps. Apply migrations without resetting the database before starting this version.

Stage 2 adds up to four quantity-discount tiers with shared exact pricing, authoritative line quotes and historical price snapshots. Stage 3 records actual KG packing, reconciles reserved stock and finalizes the cash-on-delivery amount. See the migrations and acceptance checks in [product pricing and packing](docs/product-pricing-and-packing.md).
