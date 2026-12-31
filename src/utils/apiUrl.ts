export const PRODUCTION_RENDER_API_URL = 'https://shoe-box-api.onrender.com';

const SPLIT_STATIC_HOSTNAMES = new Set([
  'shoeboxstore.in',
  'www.shoeboxstore.in',
]);

function normalizeBaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
}

/**
 * Pure resolver used by runtime calls and unit tests.
 *
 * Priority:
 * 1. Explicit `VITE_API_BASE_URL` environment variable (trimmed, trailing `/api` stripped).
 * 2. When hosted on Netlify / custom static storefront domains (`shoeboxstore.in`,
 *    `www.shoeboxstore.in`, `*.netlify.app`), route directly to the deployed Render
 *    Express backend so API calls always return JSON even if proxy rules are missing.
 * 3. Otherwise (local dev, AI Studio preview, or same-origin Render host), keep
 *    relative `/api/...` paths.
 */
export function resolveApiBaseUrl(params?: {
  envBaseUrl?: string;
  hostname?: string;
}): string {
  const envVal = normalizeBaseUrl(params?.envBaseUrl || '');
  if (envVal) return envVal;

  const host = (params?.hostname || '').trim().toLowerCase();
  if (host && (SPLIT_STATIC_HOSTNAMES.has(host) || host.endsWith('.netlify.app'))) {
    return PRODUCTION_RENDER_API_URL;
  }

  return '';
}

export function getApiBaseUrl(): string {
  const envBaseUrl =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL
      : '';
  const hostname =
    typeof window !== 'undefined' && window.location ? window.location.hostname : '';
  return resolveApiBaseUrl({ envBaseUrl, hostname });
}

export function apiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
