# Administrator UI/UX and accessibility acceptance

Date: 28 November 2026

## Delivered visual refinement

- Executive overview now has a more prominent command-centre hero and a compact operational snapshot using existing dashboard API values.
- Existing KPI cards, permission-aware review queues, campaign comparison and case-status charts retain their existing data sources and navigation actions.
- Chart containers have accessible descriptions; chart values remain sourced only from the existing API response.
- Case review cards have clearer visual hierarchy. Confidential beneficiary details are collapsed by default and remain rendered only for accounts with the existing confidential-case permission.
- Campaign tables are horizontally scrollable on narrow screens and include a screen-reader caption.
- Shared admin styling standardizes panels, case cards, campaign tables, controls, focus rings, responsive spacing, dark mode and reduced motion.
- No API, database, permission, authentication, route, or workflow behavior was intentionally changed.

## Required browser/device acceptance matrix

The repository CI build is not a substitute for a browser-based accessibility audit. Complete this matrix on the Vercel preview before institutional demonstration:

| Viewport | Checks |
| --- | --- |
| 360 × 800 Android | Sidebar drawer, cards, case vault disclosure, campaign horizontal scrolling, no page-level horizontal overflow |
| 390 × 844 Android/iPhone | Touch target spacing, sticky header, bottom navigation, text wrapping |
| 768 × 1024 tablet | Sidebar/content transition, chart sizing, table usability |
| 1024 × 768 laptop | Sidebar and workspace proportions, dashboard grid |
| 1440 × 900 desktop | Executive hierarchy, analytics, audit feed and long content |
| 200% browser zoom | No clipped controls or inaccessible actions |
| Keyboard only | Skip link, sidebar navigation, disclosure summary, filters, action buttons and visible focus |
| Reduced motion | No essential information conveyed only through animation |
| Light and dark themes | Text, status, chart labels, borders, focus rings and muted content remain legible |

## Accessibility review checklist

- [ ] Run axe or an equivalent WCAG 2.2 AA scan on public and administrator pages.
- [ ] Manually verify heading order, landmarks, accessible names and status announcements.
- [ ] Verify text and non-text contrast, including chart ticks, placeholders, muted labels and status chips.
- [ ] Verify all charts have an equivalent text/table interpretation for screen-reader users.
- [ ] Verify focus order, focus visibility, escape behavior for menus/dialogs and keyboard access to every action.
- [ ] Verify touch targets and content reflow at 320 CSS px.
- [ ] Verify private beneficiary details remain permission-gated and are not exposed in public or non-privileged views.
- [ ] Capture screenshots for each viewport in both themes and attach them to the release review.

## Scope and limitations

This change provides source-level accessibility improvements and a test plan. It does not claim WCAG certification, a completed axe scan, or physical-device validation. Those checks require running the deployed preview in browser/device environments and recording the results.
