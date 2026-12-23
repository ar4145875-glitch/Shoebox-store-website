export interface SafeJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  isJson: boolean;
  error?: string;
}

/**
 * Safely reads a Fetch Response body and parses JSON without ever throwing
 * "Unexpected end of JSON input" on empty, HTML, or non-JSON responses.
 */
export async function safeParseJsonResponse<T = Record<string, unknown>>(
  res: Response
): Promise<SafeJsonResult<T>> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      isJson: false,
      error: `Unable to read server response (HTTP ${res.status}). Please try again.`,
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: res.status,
      data: null,
      isJson: false,
      error:
        res.status >= 500
          ? `Authentication server returned an empty response (HTTP ${res.status}). Check that the backend server is running.`
          : `Server returned an empty response (HTTP ${res.status}).`,
    };
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html');

  if (looksLikeHtml) {
    return {
      ok: false,
      status: res.status,
      data: null,
      isJson: false,
      error:
        'Authentication API returned a webpage instead of JSON. Deploy and run the SHOE BOX backend server alongside the frontend.',
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    if (parsed === null || typeof parsed !== 'object') {
      return {
        ok: false,
        status: res.status,
        data: null,
        isJson: false,
        error: `Unexpected response format from server (HTTP ${res.status}).`,
      };
    }
    const maybeErr = (parsed as Record<string, unknown>).error;
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      isJson: true,
      error: typeof maybeErr === 'string' ? maybeErr : undefined,
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      isJson: false,
      error: `Server returned an invalid JSON response (HTTP ${res.status}). Ensure the backend server is running properly.`,
    };
  }
}
