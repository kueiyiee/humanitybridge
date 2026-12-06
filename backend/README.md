# Backend

The backend is a TypeScript modular monolith. Process bootstrap: src/bootstrap.ts. Express composition: src/app/app.ts. HTTP routes, middleware, configuration, services, utilities and persistence live under src/. Database schemas, ordered migrations and seeds live under src/database/.

The root server.ts is a compatibility entry point for existing npm and deployment commands. It delegates to the backend bootstrap. Extract large route responsibilities incrementally with regression tests; preserve authorisation, safeguarding, audit and transaction semantics.
