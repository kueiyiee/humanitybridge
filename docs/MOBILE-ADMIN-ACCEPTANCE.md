# Mobile-first administrator experience

## Changes
- Refined the administrator mobile dock with larger touch targets, clearer active states, safer device-edge spacing and improved legibility.
- Accounted for iOS/Android safe areas and dynamic viewport sizing.
- Improved compact-screen spacing for the command header, KPI snapshot, metric cards, charts, case cards and campaign tables.
- Prevented iOS input zoom by using a 16px minimum input font size.
- Added keyboard Escape dismissal, body scroll locking, focus-on-open and focus restoration for the mobile navigation drawer.
- Preserved the existing navigation destinations, permission filtering, API calls, database schema and business workflows.

## Device acceptance checklist
Test the deployed preview at 320x700, 360x800, 390x844, 430x932, 768x1024, 1024x768 and 1440x900:
- [ ] No page-level horizontal scrolling at 320 CSS px.
- [ ] Mobile drawer opens, scrolls independently, closes by Escape/backdrop/close button and restores focus.
- [ ] Dock buttons remain legible and reachable above the system gesture area.
- [ ] Inputs do not trigger browser zoom on iOS.
- [ ] Charts, KPIs and admin tables remain readable in both themes.
- [ ] All key actions work with keyboard and touch.
- [ ] Verify portrait and landscape orientation on Android and iOS.
- [ ] Verify at 200% zoom and with reduced-motion enabled.

## Validation boundary
Automated CI validates types, production build and the existing test suites. It cannot certify real-device behavior or WCAG conformance; the device checklist must be completed against the deployed preview.
