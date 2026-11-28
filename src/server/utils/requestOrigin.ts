/**
 * Compare browser-supplied Origin/Referer with the configured application origin.
 * Missing headers are left to the signed double-submit CSRF token check; malformed
 * or cross-origin values are rejected.
 */
export function matchesConfiguredOrigin(
  originHeader: string | undefined,
  refererHeader: string | undefined,
  configuredAppUrl: string,
): boolean {
  const candidate = originHeader || refererHeader;
  if (!candidate) return true;

  try {
    return new URL(candidate).origin === new URL(configuredAppUrl).origin;
  } catch {
    return false;
  }
}
