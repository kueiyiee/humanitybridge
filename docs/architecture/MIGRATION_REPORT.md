# Frontend / backend architecture migration

The React/Vite application is moved into frontend/, the Express process and persistence implementation into backend/, and shared runtime-safe contracts into packages/shared/{types,validation,contracts}/. Root npm commands remain available through the compatibility server.ts entry point.

Ordered Drizzle migrations and metadata are moved without changing their SQL or snapshots. No database is reset and no credentials are changed. Public assets are moved intact to frontend/public/assets; imported images remain under frontend/src/assets.

Relative imports are rewritten from the original path map. CI must validate type-checking, production build, SQLite schema checks, security and acceptance tests before merge.
