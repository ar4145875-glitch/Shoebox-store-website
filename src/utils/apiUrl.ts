/**
 * Resolves relative `/api/...` paths against an optional production API origin.
 *
 * - On same-origin full-stack hosts (AI Studio, Cloud Run, Render, or Netlify with
 *   `/api/*` proxy rules), leave `VITE_API_BASE_URL` empty so requests stay relative.
 * - On split deployments (e.g. static frontend on Netlify + Express backend on
 *   Render/Railway/Cloud Run), set `VITE_API_BASE_URL` to the backend origin
 *   such as `https://api.shoeboxstore.in`.
 */
export function getApiBaseUrl(): string {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL
      : '';
  return raw.trim().replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
