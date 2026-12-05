# HumanityBridge SS — Hybrid Architecture Audit and Refactoring Roadmap

**Audit date:** 6 December 2026  
**Repository:** https://github.com/kueiyiee/humanitybridge  
**Audited ref:** `main` at `852ac286b5ff8022c9f05c2bb9258321ce66d4a2`  
**Proposed architecture:** Modular monolith with layered backend, MVC HTTP adapters, and MVVM-inspired React feature presentation.

## 1. Executive assessment

The repository is already a TypeScript modular-monolith application. It is not an unstructured application that needs a wholesale rewrite. Its current source of truth is primarily under `src/`, with shared contracts in `packages/shared/`, versioned MySQL migrations in `database/migrations/`, tests in `tests/`, and operational documentation in `docs/`.

The existing architecture document explicitly states that top-level `frontend/` and `backend/` directories are documentation/onboarding boundaries rather than duplicate source trees. It also warns against creating a second `frontend/src` or `backend/src` implementation. Preserve this boundary unless a separately planned migration proves safe.

**Assessment:** the project already has several MVC and layered-architecture elements, plus an MVVM-compatible React stack. The main opportunity is to strengthen boundaries and reduce responsibility concentration—not to mechanically rearrange folders.

This audit is based on the publicly readable GitHub `main` tree and selected source files. It does not inspect the owner's uncommitted local working tree, runtime database, deployment environment, or secrets.

## 2. Verified repository structure

The inspected tree contains 202 tracked files and includes:

- React application entry points: `src/main.tsx`, `src/App.tsx`.
- Public, administrator and coordinator page modules under `src/pages/`.
- Shared UI components under `src/components/`.
- Application contexts under `src/contexts/`.
- Browser API client under `src/services/api.ts`.
- Express application composition under `src/server/app.ts`.
- HTTP route modules under `src/server/routes/`.
- Server services under `src/server/services/`.
- Database selection and lifecycle under `src/db/index.ts`.
- Separate MySQL and SQLite schema definitions under `src/db/schema/`.
- Shared contracts and validation under `packages/shared/`.
- MySQL migration history under `database/migrations/`.
- Automated tests under `tests/`.
- Architecture, operations, accessibility and security documents under `docs/`.

The root package manifest identifies a single Vite/React/Express TypeScript application, with Drizzle ORM, MySQL and local SQLite support. It defines build, TypeScript lint, database migration, and multiple test scripts.

## 3. Existing architectural strengths

1. **Modular monolith:** one deployable application with identifiable domain areas. This is a sensible choice for the current product and team size.
2. **Typed full stack:** TypeScript is used across the browser and server.
3. **Database boundary:** browser code communicates through an API client; it does not directly access SQL databases.
4. **Dialect separation:** MySQL and SQLite schemas are represented separately.
5. **Shared contracts:** roles, types and validation are held in `packages/shared/`.
6. **Security middleware:** authentication, permission enforcement, error handling and origin/CSRF utilities are present.
7. **Domain-oriented services:** campaign finance, impact reporting, media storage, safeguarding and audit operations have service modules.
8. **Versioned migrations:** the repository contains an ordered MySQL migration history.
9. **Existing tests:** acceptance, content, finance, community, MFA, security and SQLite tests are present.
10. **Documented operational rules:** the architecture and README describe trust zones, data protection, media storage and workflow rules.

## 4. Architecture gaps and risks to validate

### 4.1 Backend route responsibility concentration

The inspected `src/server/routes/admin.ts` contains route registration, permission mapping, request parsing, SQL/Drizzle queries, workflow decisions, audit operations and domain-specific validation helpers in one large module.

This is the clearest candidate for incremental refactoring.

**Target:** keep routes and controllers as HTTP adapters; move use-case orchestration into application services; move persistence queries into focused repositories; keep business invariants in domain services/policies.

Do not move code solely based on file size. Preserve transaction boundaries, permission checks, error semantics and audit behaviour.

### 4.2 Content route responsibility concentration

The inspected `src/server/routes/content.ts` combines input schemas, rich-text structure validation, URL validation, slug generation, record mapping, visibility rules, reference allocation, persistence and audit concerns.

**Target:** separate content input contracts, content policy/domain rules, publication use cases, repository operations, and HTTP controller concerns. Keep public visibility rules centralised and covered by tests.

### 4.3 Frontend MVVM boundaries

The React application already uses React Query, React Hook Form, Zod and contexts, which are suitable foundations for an MVVM-inspired feature architecture. The inspected tree shows page modules and shared components, but the ViewModel responsibility is not yet consistently explicit.

**Target:** organize by feature. Keep React pages/components focused on presentation; put feature orchestration and derived UI state in focused hooks; keep API calls in typed service modules; keep server state in TanStack Query rather than duplicating it in local state.

Do not add class-based ViewModels by default. Functional hooks are appropriate for this React codebase.

### 4.4 Persistence abstraction

A dedicated `repositories/` directory is not visible in the inspected source tree. Some route modules query Drizzle directly.

**Target:** introduce repositories selectively around high-value domains and complex queries. Avoid a generic repository framework or wrapping every simple Drizzle call without a clear benefit.

### 4.5 Dual database schema parity

The project maintains separate MySQL and SQLite schema definitions and SQLite bootstrap logic. This is a significant compatibility responsibility.

**Target:** add/maintain schema-parity tests for every changed entity, constraints, defaults, indexes and nullability. MySQL migrations must not be run against SQLite. SQLite bootstrap must remain idempotent.

### 4.6 Administrative permissions

The inspected admin router uses a permission resolver and server-side permission middleware. This is a critical security boundary.

**Target:** centralise permission/resource definitions where appropriate, add exhaustive tests for every administrative resource and HTTP method, and ensure navigation visibility never substitutes for server authorization.

### 4.7 Documentation accuracy

The existing `docs/architecture.md` is valuable and explicitly documents source-of-truth boundaries. Update it as code changes land; do not replace it with a generic target diagram that does not match the implementation.

## 5. Recommended target architecture

Keep the modular monolith and apply these layers within each domain.

### Frontend — MVVM-inspired

- **View:** React pages, layouts and reusable components.
- **ViewModel:** feature hooks coordinating user interactions, form state, query state and derived presentation state.
- **Model/contracts:** shared domain types, API request/response types and Zod validation contracts.
- **API/service boundary:** typed browser API functions; TanStack Query owns remote server state.

Suggested feature grouping (logical; adapt to existing paths without duplicating source trees):

- authentication
- executive-overview
- publishing
- community-engagement
- finance-contributions
- people-operations
- governance-security
- system-administration
- public-content

### Backend — MVC plus application/domain/infrastructure layers

- **Routes:** URL and middleware composition only.
- **Controllers:** HTTP input/output mapping.
- **Application services/use cases:** coordinate workflows and transactions.
- **Domain:** business rules, lifecycle transitions and policies.
- **Repositories:** focused persistence interfaces/implementations.
- **Infrastructure:** Drizzle, storage adapters, payment adapters, email/AI integrations, logging and external services.

Keep dependencies pointing inward. Domain rules must not depend on Express, React or a specific database driver.

### Shared package

Keep only genuinely cross-runtime contracts in `packages/shared/`. Do not import server-only code, database schema objects, secrets or Node-only modules into the browser bundle.

## 6. Incremental refactoring sequence

1. Capture baseline: run the existing build, TypeScript check and all available tests; record pre-existing failures.
2. Add architecture boundary tests and dependency rules before moving implementation.
3. Extract content route validation and mapping into focused modules without changing API contracts.
4. Extract content persistence queries into a content repository and workflow operations into application services.
5. Refactor admin routes by bounded domain, starting with the least coupled route group.
6. Introduce focused repositories for complex/high-risk finance, contribution, community and safeguarding queries.
7. Extract frontend feature hooks/ViewModels incrementally, preserving route URLs and visible behaviour.
8. Validate MySQL/SQLite parity for every schema change.
9. Modernise UI through shared design tokens and reusable components, preserving the existing approved brand assets and accessibility.
10. Run regression, permission, security, database and responsive tests after each bounded change.
11. Update architecture and developer documentation to describe only implemented boundaries.

## 7. Non-negotiable safety constraints

- No wholesale rewrite.
- No second frontend or backend source tree.
- No database reset, table truncation or destructive migration.
- No fake operational data or fabricated metrics.
- No weakening of role, region, safeguarding, consent or financial controls.
- No changes to public API contracts without compatibility analysis.
- No secrets or private evidence in source control.
- No force push or rewriting existing Git history.
- No claim that tests passed unless they were executed.
- No claim that the local working tree was inspected from this remote audit.

## 8. Acceptance criteria for implementation

- Existing application entry points and deployment continue to work.
- Backend route modules become thinner and delegate business operations.
- High-risk workflows use explicit application services and transaction boundaries.
- Frontend features have clear presentation and orchestration boundaries.
- Shared contracts remain safe for browser use.
- MySQL and SQLite schemas remain aligned for supported features.
- Every administrative API resource has explicit server-side authorization tests.
- Existing CRUD, public content, finance, safeguarding, audit and media workflows remain functional.
- Existing tests pass, with new tests covering extracted boundaries.
- Architecture documentation matches the code after refactoring.

## 9. Audit conclusion

HumanityBridge SS should remain a **modular monolith** and evolve into a more explicit **Hybrid MVC + MVVM + Layered Architecture**.

The highest-value first engineering task is not a folder migration. It is extracting the responsibilities currently concentrated in the administrative and content route modules, then establishing consistent feature-level ViewModel hooks in React. Do this incrementally with regression tests and database-parity checks.

This approach improves maintainability while respecting the project's existing source-of-truth structure and humanitarian data-protection requirements.
