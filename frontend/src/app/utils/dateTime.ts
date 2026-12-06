export const ORGANIZATION_TIME_ZONE = 'Africa/Juba';
export const ORGANIZATION_TIME_ZONE_LABEL = 'EAT (UTC+03:00)';

export function formatOrganizationTimestamp(value: string | Date | null | undefined): string {
  if (!value) return 'Not recorded';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: ORGANIZATION_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
  return `${formatted} | ${ORGANIZATION_TIME_ZONE_LABEL}`;
}

export function formatOrganizationDate(value: string | Date | null | undefined): string {
  if (!value) return 'Date unavailable';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ORGANIZATION_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
