/**
 * Compare browser-supplied Origin/Referer with the configured application origin.
 * Missing headers are left to the signed double-submit CSRF token check; malformed
 * or cross-origin values are rejected.
 */
export function matchesConfiguredOrigin(
  originHeader: string | undefined,
  refererHeader: string | undefined,
  configuredAppUrl: string,
  requestOrigin?: string,
): boolean {
  const candidate = originHeader || refererHeader;
  if (!candidate) return true;

  try {
    const candidateOrigin = new URL(candidate).origin;
    return candidateOrigin === new URL(configuredAppUrl).origin ||
      (requestOrigin !== undefined && candidateOrigin === new URL(requestOrigin).origin);
  } catch {
    return false;
  }
}
