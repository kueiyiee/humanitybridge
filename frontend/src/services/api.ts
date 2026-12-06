import type { ApiResponse } from '../../../packages/shared/types/index';

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function canRetryRequestBody(body: BodyInit | null | undefined): boolean {
  return body == null || typeof body === 'string' ||
    (typeof FormData !== 'undefined' && body instanceof FormData);
}

async function fetchWithCsrfRefresh(
  path: string,
  method: string,
  options: RequestInit,
  headers: Headers,
): Promise<Response> {
  const request = () => fetch(`/api/v1${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });
  const response = await request();

  if (response.status !== 403 || !canRetryRequestBody(options.body)) return response;
  const payload = (await response.clone().json().catch(() => null)) as { message?: string } | null;
  if (payload?.message !== 'Invalid CSRF signature') return response;

  const refreshedCsrf = readCookie('hb_csrf');
  if (!refreshedCsrf) return response;
  headers.set('X-CSRF-Token', refreshedCsrf);
  return request();
}

export async function apiRequest<T, M = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResponse<T, M>> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readCookie('hb_csrf');
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const res = await fetchWithCsrfRefresh(path, method, options, headers);

  const payload = (await res.json().catch(() => ({
    success: false,
    message: 'Invalid server response',
    data: null,
  }))) as ApiResponse<T, M>;

  if (!res.ok || !payload.success) {
    throw new ApiClientError(res.status, payload.message || 'Request failed', payload.data);
  }

  return payload;
}

export async function apiBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readCookie('hb_csrf');
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }

  const response = await fetchWithCsrfRefresh(path, method, options, headers);
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string; data?: unknown } | null;
    throw new ApiClientError(response.status, payload?.message || 'The requested file could not be retrieved.', payload?.data);
  }
  return response.blob();
}
