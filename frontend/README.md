# Frontend

The browser application is implemented under src/ and built by the root workspace using frontend/vite.config.ts.

- src/app/: bootstrap, routing and global providers.
- src/components/: reusable UI components.
- src/features/: administration, publishing, community, finance, governance and public content.
- src/layouts/: public and authenticated layouts.
- src/contexts/: authentication, locale and theme contexts.
- src/services/: browser API clients.
- src/styles/: global styles and design system.
- src/assets/: imported frontend assets.
- public/: static assets served by Vite.

Browser code must communicate through the typed API client and must never connect directly to SQL databases. Preserve accessibility, responsiveness, safeguarding, consent and honest empty states.
