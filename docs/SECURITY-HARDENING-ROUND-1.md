# Security hardening — round 1

This change set addresses two concrete issues found during the source review.

## Changes

### Public donation status disclosure

The public donation-reference endpoint now returns only processing status and timestamps. It no longer returns donor names, amounts, currency, anonymity flags, or payment channel details. The response is marked non-cacheable and the lookup route has a per-IP rate limit.

This endpoint remains a public reference lookup. Production deployments should use high-entropy, non-sequential references and monitor lookup abuse. If the product requires stronger confidentiality, move status access behind an authenticated donor account or a one-time verification challenge.

### Authenticated mutation origin checks

Cookie-authenticated mutating requests compare a supplied browser `Origin` (or `Referer` fallback) with the configured `APP_URL` origin and the origin of the current request before accepting the signed double-submit CSRF token. The request-origin check supports legitimate host/port aliases used by local XAMPP and reverse-proxy deployments. Malformed and unrelated cross-origin values are rejected. Requests without either browser header continue to rely on the existing signed CSRF token requirement.

## Verification

Added unit coverage for matching origins, cross-origin rejection, Referer fallback, and malformed origins. Run the complete project verification suite before deployment:

```bash
npm run lint
npm run build
npm run test:sqlite
npm run test:security
npm test
```

## Remaining production work

This round is not a complete security certification or penetration test. Before production use with real beneficiary data, the owner must complete and verify at least:

- Enforce MFA for all privileged accounts, including a safe first-login enrollment flow.
- Replace process-local rate limits with a shared store when running multiple application instances; add account/email-aware throttling and alerting.
- Confirm the exact reverse-proxy topology and configure Express trusted proxies narrowly.
- Verify private evidence storage uses durable private object storage in the production configuration, with encryption, retention and access logging.
- Complete authorization tests for every administrative route and every region-scoped resource.
- Verify password-reset delivery, single-use token concurrency, email enumeration resistance and recovery abuse controls.
- Review health/diagnostic endpoints, audit-log integrity, backup encryption and tested restoration.
- Perform dependency, SAST, DAST, authorization and independent penetration testing.
- Complete privacy impact assessment, safeguarding review, consent-withdrawal tests and applicable legal review.

Do not import real beneficiary records until these controls are implemented and independently verified.
