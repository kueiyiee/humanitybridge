# HumanityBridge SS — System Architecture

## Architecture decision

HumanityBridge SS is a TypeScript modular monolith with a separated React frontend, Express backend and runtime-safe shared contracts. The frontend uses an MVVM-inspired feature architecture; the backend uses MVC HTTP adapters with application/domain modules and focused persistence repositories.

The application remains one deployable system. This is an intentional architecture for the current product: it provides clear ownership boundaries without introducing unnecessary microservices or paid infrastructure.

## Repository boundaries

```text
humanitybridge/
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── authentication/
│   │   │   ├── administration/
│   │   │   ├── publishing/
│   │   │   ├── community/
│   │   │   ├── finance/
│   │   │   ├── governance/
│   │   │   └── public-content/
│   │   ├── layouts/
│   │   ├── contexts/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── assets/
│   │   └── app/
│   ├── public/
│   ├── index.html
│   └── vite.config.ts
├── backend/
│   └── src/
│       ├── app/
│       ├── bootstrap.ts
│       ├── config/
│       ├── controllers/
│       ├── middleware/
│       ├── modules/
│       ├── repositories/
│       ├── routes/
│       ├── services/
│       ├── database/
│       │   ├── schemas/
│       │   ├── migrations/
│       │   └── seeds/
│       └── utils/
├── packages/shared/
│   ├── types/
│   ├── validation/
│   └── contracts/
├── tests/
├── scripts/
├── docs/
├── docker/
├── server.ts
└── package.json
```

The root server.ts is a deliberately small compatibility entry point for the existing npm, Docker and deployment commands. Runtime server implementation lives in backend/src/bootstrap.ts.

## Frontend architecture

- frontend/src/app/: React entry point, route composition and global providers.
- frontend/src/components/: reusable UI primitives and application-wide components.
- frontend/src/features/: feature-owned pages and workflows.
- frontend/src/layouts/: public and authenticated workspace layouts.
- frontend/src/contexts/: authentication, locale and theme contexts.
- frontend/src/services/: typed browser API clients.
- frontend/src/styles/: global styles and the design system.
- frontend/src/assets/: imported application assets.
- frontend/public/: static files served by Vite.

Feature pages are the View layer. Feature hooks are the preferred ViewModel boundary for interaction orchestration and derived presentation state. TanStack Query owns remote server state; avoid copying API data into unrelated local state.

The browser must never access MySQL or SQLite directly. All server communication passes through the typed API client and authenticated HTTP API.

## Backend architecture

- backend/src/app/: Express middleware and route composition.
- backend/src/controllers/: HTTP request/response adapters.
- backend/src/routes/: URL and middleware registration.
- backend/src/modules/: domain-oriented application and domain logic.
- backend/src/services/: cross-module workflows and integrations with business capabilities.
- backend/src/repositories/: focused database persistence operations.
- backend/src/middleware/: authentication, permission, CSRF and error middleware.
- backend/src/config/: environment, logging and API configuration.
- backend/src/database/: connection lifecycle, MySQL/SQLite schemas, versioned migrations and seeds.
- backend/src/utils/: small server-only utilities.

Keep the modular monolith. Do not create microservices without a demonstrated operational need. Routes should remain thin; controllers translate HTTP input/output; modules and services own use cases and business invariants; repositories own persistence queries.

The content domain has an initial separation between route registration, content model/validation/serialization helpers and the CMS content repository. The health endpoints are handled by dedicated controller functions. Continue extracting the large administrative route module incrementally, preserving permission checks, transactions, safeguarding and audit behaviour.

## Shared contracts

packages/shared contains browser-safe types, validation schemas and contracts used by both runtimes. It must not import React, Express, database drivers, Node-only secrets or environment-specific runtime code.

## Database and migration ownership

The backend owns all persistence. MySQL is the production database; SQLite remains supported for local development and automated verification.

- Schemas: backend/src/database/schemas/mysql and backend/src/database/schemas/sqlite.
- Versioned MySQL migrations and Drizzle metadata: backend/src/database/migrations.
- Seed tooling: backend/src/database/seeds.
- Drizzle CLI configuration remains at the repository root in drizzle.config.ts.

Migration SQL, snapshots and journal ordering are preserved. Never reset production data or edit an already-applied migration to represent a new schema change. Add a new migration for future schema changes and validate SQLite parity where applicable.

## Build and runtime

The root package.json remains the workspace command surface to preserve existing local and deployment workflows.

- npm run dev: starts the backend bootstrap and Vite middleware for development.
- npm run build: builds the frontend into frontend/dist.
- npm start: starts the backend process.
- npm run lint: TypeScript project check.
- npm test: acceptance test entry point.
- npm run db:migrate: applies versioned MySQL migrations.

Vite uses frontend/vite.config.ts and frontend/index.html. The backend serves frontend/dist in production and uses the Vite middleware in development.

## Security and data protection

- Enforce role and resource permissions on the backend for every protected operation.
- Treat frontend route guards as usability controls, not security boundaries.
- Keep private safeguarding evidence outside the public static directory.
- Validate uploaded files by size, declared type, extension and content signature.
- Keep personal and beneficiary data out of logs unless strictly required and approved.
- Keep financial, safeguarding and governance records auditable.
- Public pages expose only approved and consented content.
- Never introduce fake production metrics or sample records to populate dashboards.

## Refactoring policy

Refactor in small, test-backed domain slices. Do not split a large route file mechanically. Preserve API response contracts, permission policy, transaction boundaries and database behaviour. Add controller, module and repository boundaries when a real responsibility can be moved and tested; do not create empty architecture folders solely to match a diagram.

## Validation

Every architectural change must pass TypeScript checking, the production frontend build, SQLite schema tests, SQLite integrity checks, security regression tests and the acceptance suite. Add domain-specific tests when extracting new modules or repositories. Report only checks that were actually executed.
