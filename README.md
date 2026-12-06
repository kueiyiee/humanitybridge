# HumanityBridge SS

> **Together for a Dignified and Hopeful Tomorrow.**

HumanityBridge SS is a community-centred humanitarian coordination and social-impact platform. It helps document genuine community needs, protect beneficiary privacy, review cases responsibly and connect people in need with well-wishers who are willing to help.

## Our Origin

HumanityBridge SS began as a personal gift from **Kuei Poch Kuei**, a fourth-year Computer Science student at **Dilla University**, to **Paul Ruot Bayoch Gtaluak**.

The initiative was conceived in recognition of Paul's dedication to community service. He has devoted considerable time to listening to people, understanding the difficulties they face, identifying those in need and documenting their circumstances so that potential supporters can understand where help is needed.

On **Monday, 16 November 2026, at 2:55 p.m.**, Kuei communicated the initiative to Paul and presented HumanityBridge SS as a gift intended to help organise, strengthen and facilitate this work.

The platform provides a structured way to register people in need, document their circumstances, organise cases and connect them with well-wishers, individuals and organisations willing to contribute. Its purpose is to support a service-driven vision: **listen to the community, document genuine needs and connect people who need assistance with those willing to provide it.**

*Built through technology. Inspired by service. Connected by humanity.*

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Zod, Recharts and Lucide Icons.
- **Backend**: Node.js 22, Express.js, TypeScript, Argon2id password hashing, HTTP-only cookies, double-submit CSRF protection, Helmet, rate limiting, Multer upload validation and OpenAPI/Swagger.
- **Database**: MySQL 8 with Drizzle ORM and Drizzle Kit. Local development can use the embedded SQLite database.

### Motion and accessibility

The shared motion primitives live in `frontend/src/components/motion/MotionPrimitives.tsx` and use the existing Motion package. Use `PageTransition` for route or workspace changes, `MotionReveal` for meaningful content reveals, and `AnimatedNumber` only for real numeric data. Keep movement limited to opacity and small transforms, and ensure new animation behavior respects `prefers-reduced-motion`; lightweight sidebar, drawer, and chart transitions remain CSS/component-level.

## Access Model

1. **Platform Administrator** (/admin): Full governance, sensitive case access, role provisioning, finance, safeguarding, and audit authority.
2. **Operations Administrator** (/admin): Cross-region operational and account administration without confidential beneficiary or finance access.
3. **Regional Coordinator** (/admin): Case assignment, campaigns, and outreach limited to the assigned region; private beneficiary fields are redacted.
4. **Case Verification Officer** (/admin): Case review and confidential evidence access limited to the assigned region.
5. **Story Moderator** (/admin): Story review limited to the assigned region; publication remains a separate permission.
6. **Campaign Manager** (/admin): Campaign workflows and coordinator assignment limited to campaigns associated with the assigned region.
7. **Outreach Officer** (/admin): News and outreach workflows, with volunteer, partnership, and field-report data limited to the assigned region.
8. **Read-Only Auditor** (/admin): Read-only dashboard and audit-trail access.
9. **Community Coordinator** (/coordinator): Registers community needs, records beneficiary information, submits stories and field reports, and records external bank transfers for administrative review.

Administrative API permissions are enforced server-side. Specialist-role provisioning and role assignment are restricted to Platform Administrators; Operations Administrators may provision Community Coordinator accounts. Changing a role revokes the user's active sessions. Region-scoped accounts require a region on their profile, and missing region assignments do not grant global access. Confidential case details and evidence are limited to Platform Administrators and Case Verification Officers in the case's region.

### Story publishing and media

Story authors can create private drafts, submit content for review, attach gallery images with meaningful alternative text and captions, and edit content with version snapshots. The administration composer groups story information, content, media, location, consent, and editorial review, and generates editable URL slugs from titles. Reviewers can search and filter real story records, inspect audit history, assign editors, and record workflow decisions.

Publication requires active documented narrative consent, securely linked private evidence, independent consent verification, any applicable guardian and media consent, and completed identity-protection review of text, images, and identifying details. Consent evidence is stored under the private media scope and is never exposed through public story or media responses. Withdrawing consent immediately removes the story from public discovery. Content changes invalidate prior consent and identity reviews; revised content must pass those checks again before publication. `RESUBMITTED` is recorded as a review event, not a primary story status.

Existing stories are retained, but any record missing the new evidence or review requirements remains unavailable publicly until an authorized reviewer clears it.

The development seed command ensures the platform's default story categories exist on a populated database without inserting demo stories or operational records. Story authoring remains disabled with an explicit message if no category data is available.

Local development uses the existing local media adapter. Production requires `MEDIA_STORAGE_PROVIDER=s3` and an S3-compatible bucket configured with `S3_BUCKET` and `S3_REGION`; set `S3_ENDPOINT` and access-key credentials for Cloudflare R2 or another compatible service. AWS deployments may use workload identity instead of static credentials. Public media remains served through the API, which checks current publication and consent before returning each object. External images are accepted only from exact hostnames in `STORY_IMAGE_ALLOWED_HOSTS`; the application does not fetch remote URLs server-side.

Before deploying story moderation or schema changes, back up MySQL and apply the generated migrations with `npm run db:migrate`. Production startup intentionally fails when durable S3-compatible media storage is not configured.

### Campaign management and funding

Campaign drafts are created and edited in the administrator campaign register, then assigned to an independent reviewer and coordinator before submission. The lifecycle is `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `SCHEDULED`, `ACTIVE`, `PAUSED`, `COMPLETED`, `CANCELLED`, and `ARCHIVED`; scheduled campaigns are activated by the server after their publication and start times. Completion requires an accountable programme decision and rationale, not merely reaching the fundraising target.

Campaign funding statistics are queried from donation and refund records, count only timestamped confirmed donations with a verified bank-transfer or webhook-verified successful payment source, and subtract completed refunds. Pending, failed, refunded, reversed, disputed, and excluded unverified records remain distinguishable. Currency totals are reported separately and are never added or converted. The platform does not provide online payment processing; external bank transfers are reviewed through the existing contribution workflow.

Assigned coordinators can submit aggregate beneficiary reach, programme activities, outcomes, and optional supporting evidence for administrative verification. Evidence remains private and access-controlled; reports should not include beneficiary names or identifying details.

### Public content and listing APIs

The public campaign, story, and verified-case listings support database-side search and pagination through `GET /api/v1/campaigns`, `GET /api/v1/stories`, and `GET /api/v1/cases`. Use `page` (starting at 1) and `limit` (default 12, maximum 50); responses preserve the `data` array and include `meta: { page, limit, total, totalPages }`. Search uses `q`; campaigns accept `status=ACTIVE|COMPLETED`, stories accept a category slug, and cases accept category, region, and urgency filters. Invalid pagination, overlong searches, and invalid filters return `400`.

Public campaign totals include only verified successful contributions, net of completed refunds. Case-detail contribution totals are USD-only and follow the same verification and refund rules. Public campaign detail responses expose aggregate totals, not supporter identities, email addresses, or donation references. Scheduled, not-yet-published, expired, deleted, and otherwise non-public campaigns are not listed or addressable.

Administrators with `admin:settings:manage` can read and update homepage, hero, and footer content through `GET` and `PUT /api/v1/admin/site-content`. Hero artwork is selected from managed media uploaded with the `PUBLIC_SITE` scope; the public overview resolves the configured media ID only while it remains eligible, and referenced images cannot be deleted. The website-content editor is available from the administrator dashboard.

### Public Impact Centre reporting

The public report is served at `GET /api/v1/public/impact/summary` (the existing `GET /api/v1/impact` URL remains compatible). Both endpoints query the configured database; successful summaries are cached for at most 15 seconds and the cache is invalidated after case verification, campaign status changes, and verified bank-transfer distributions. Query failures are not cached.

Reporting rules:

- Verified public cases require `VERIFIED` status, public publication, beneficiary consent, reviewer and verification timestamp, a matching public `VERIFIED` review record, and guardian consent for child-related cases. Deleted, withdrawn, rejected, and unverified cases are excluded.
- Reported reach is the sum of `affected_count` for eligible cases. It is explicitly not a unique-beneficiary count: the schema has no stable privacy-safe beneficiary key, so unique beneficiaries are unavailable and case totals must not be interpreted as deduplicated people.
- Geographic rows are country-level only and require at least five distinct verified public cases per country. Community names and precise location details are not exposed.
- Active campaigns count non-deleted `ACTIVE` campaigns whose publication and date windows make them publicly available, matching the public campaign listing. The database has no separate programme or project tables, so programme and completed-project figures are not inferred from campaigns or closed cases.
- Financial totals include confirmed USD donations with confirmation timestamps and USD distributions attached to eligible public cases. Other donation currencies are excluded rather than combined or converted. Trend charts use stored transaction/distribution dates; the selected period filters trends, while headline totals are all-time.
- Public responses contain only aggregates, status, timestamps, and reporting-period metadata. Empty reports return `reportingStatus: EMPTY`; database/query failures return an error and are not represented as a successful empty report.

## External Contributions — No Online Payment Processing

HumanityBridge SS does **not** provide a payment gateway, process card payments or accept online payments through the platform.

Where a contribution is arranged externally, authorised staff may record the completed bank transfer and submit its supporting bank evidence. An administrator reviews the record before an organisational acknowledgement receipt is issued. The HumanityBridge SS receipt is not a bank-issued receipt and does not independently prove settlement.

Community Coordinators submit incoming contributions from the **External Contributions** workspace. A different administrator must compare the private evidence with the organisation's bank statement before the contribution appears as confirmed in the Donations & Ledger panel. This incoming-contribution process is separate from case-linked beneficiary disbursements in **Bank Transfers & Receipts**.

Contributors should independently confirm the organisation's authorised banking details before making any transfer. Do not send funds to an unverified personal account.

## Local Development

Requirements: Node.js 22.13 or newer and npm 10 or newer.

    npm install
    cp .env.example .env

Before starting the server for the first time, generate a persistent CSRF secret with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and
put the output in `.env` as `CSRF_SECRET=...`. Keep the value unchanged across
restarts; the server fails fast if it is missing or shorter than 32 characters.

    npm run dev

SQLite is the default local database. Keep `USE_MYSQL=false`, leave `DATABASE_URL` empty and optionally set `SQLITE_DB_PATH`. The application creates the database and initial schema automatically.

The local backend and frontend share http://localhost:3001. The API documentation is at
http://localhost:3001/api-docs, and readiness can be checked at
http://localhost:3001/api/health/ready.

Set `OWNER_ADMIN_INITIAL_PASSWORD` in your private `.env` file, then run
`npm run owner:configure` to create or verify the owner administrator. The setup utility
preserves an existing password and account history. It does not create synthetic public
stories or case records.

SQLite verification commands:

    npm run db:sqlite:check
    npm run test:sqlite

Run the complete local quality suite:

    npm run lint
    npm run test:sqlite
    npm run test:security
    npm run test:site-content
    npm run test:public-content
    npm test
    npm run build

The Drizzle Kit migration files currently target MySQL 8 only. Do not run
`npm run db:migrate` or `npm run db:generate` against SQLite. Production remains
MySQL-only and requires reviewed migrations, durable S3-compatible media storage,
HTTPS and independently generated secrets. See
[Development and Operations](docs/DEVELOPMENT-AND-OPERATIONS.md) and
[System Architecture](docs/architecture.md).

## Automated Tests

Run the acceptance and security regression suites:

    npm test
    npm run test:security
    npm run test:site-content
    npm run test:public-content
    npm run lint
    npm run build

## Security and Safeguarding Principles

- Passwords are hashed using Argon2id.
- Authenticated sessions use HTTP-only cookies; authentication tokens are not stored in browser local storage.
- Authenticated mutations use server-side CSRF validation.
- Multi-factor authentication is supported for privileged access.
- Public case summaries are separated from private beneficiary contact records and sensitive evidence.
- Case publication requires appropriate consent and administrative review.
- External bank-transfer evidence is private and subject to role-based access and administrative review.
- Audit records support accountability for sensitive administrative actions.

## Project Status

HumanityBridge SS is an evolving software platform. A successful build or automated test run does not, by itself, constitute a security certification or confirmation that the organisation is legally registered. Production deployment should follow staging validation, operational readiness checks and an independent security review.
