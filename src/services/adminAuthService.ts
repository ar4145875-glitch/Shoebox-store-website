import type { User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { apiUrl } from '../utils/apiUrl';
import { safeParseJsonResponse } from '../utils/safeFetchJson';

export interface ServerAdminSessionInfo {
  authorized: boolean;
  role: 'ADMIN' | 'CUSTOMER' | 'GUEST';
  statusCode: number;
  uid?: string;
  email?: string;
  expiresAt?: number;
  idleExpiresAt?: number;
  error?: string;
  code?: string;
}

export interface SecurityAuditEventClient {
  id: string;
  timestamp: string;
  eventType: string;
  statusCode: number;
  path: string;
  method: string;
  ip: string;
  actorEmail?: string;
  actorUid?: string;
  userAgent?: string;
  detail: string;
}

export async function adminFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const currentUser = auth.currentUser;
  if (currentUser && !headers.has('Authorization')) {
    try {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Fall back to HttpOnly session cookie
    }
  }
  const resolvedInput = /^https?:\/\//i.test(input) ? input : apiUrl(input);
  return fetch(resolvedInput, {
    ...init,
    headers,
    credentials: 'include',
  });
}

async function fetchWithColdStartRetry(
  url: string,
  init: RequestInit
): Promise<Response> {
  try {
    const res = await fetch(url, init);
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      await new Promise((r) => setTimeout(r, 900));
      return fetch(url, init);
    }
    return res;
  } catch {
    await new Promise((r) => setTimeout(r, 900));
    return fetch(url, init);
  }
}

export async function syncAuthRoleSession(user: User): Promise<{
  role: 'ADMIN' | 'CUSTOMER';
} | null> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetchWithColdStartRetry(apiUrl('/api/auth/session'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
    });
    const parsed = await safeParseJsonResponse<{ role?: 'ADMIN' | 'CUSTOMER' }>(res);
    if (!parsed.ok || !parsed.data) return null;
    return { role: parsed.data.role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER' };
  } catch {
    return null;
  }
}

export async function establishAdminServerSession(
  user: User,
  rememberMe: boolean
): Promise<ServerAdminSessionInfo> {
  try {
    const idToken = await user.getIdToken(true);
    const res = await fetchWithColdStartRetry(apiUrl('/api/admin/session'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify({ rememberMe }),
    });
    const parsed = await safeParseJsonResponse<{
      authorized?: boolean;
      role?: 'ADMIN';
      uid?: string;
      email?: string;
      expiresAt?: number;
      idleExpiresAt?: number;
      error?: string;
      code?: string;
    }>(res);
    const data = parsed.data || {};
    return {
      authorized: Boolean(parsed.ok && data.authorized),
      role:
        parsed.ok && data.authorized
          ? 'ADMIN'
          : res.status === 403
            ? 'CUSTOMER'
            : 'GUEST',
      statusCode: res.status,
      uid: data.uid,
      email: data.email,
      expiresAt: data.expiresAt,
      idleExpiresAt: data.idleExpiresAt,
      error: data.error || parsed.error,
      code: data.code,
    };
  } catch {
    return {
      authorized: false,
      role: 'GUEST',
      statusCode: 503,
      error: 'Unable to reach authentication server to verify administrator session.',
    };
  }
}

export async function verifyAdminServerSession(): Promise<ServerAdminSessionInfo> {
  try {
    const res = await adminFetch('/api/admin/session', { method: 'GET' });
    const parsed = await safeParseJsonResponse<{
      authorized?: boolean;
      role?: 'ADMIN';
      uid?: string;
      email?: string;
      expiresAt?: number;
      idleExpiresAt?: number;
      error?: string;
      code?: string;
    }>(res);
    const data = parsed.data || {};
    if (parsed.ok && data.authorized) {
      return {
        authorized: true,
        role: 'ADMIN',
        statusCode: 200,
        uid: data.uid,
        email: data.email,
        expiresAt: data.expiresAt,
        idleExpiresAt: data.idleExpiresAt,
      };
    }
    return {
      authorized: false,
      role: res.status === 403 ? 'CUSTOMER' : 'GUEST',
      statusCode: res.status,
      error: data.error || parsed.error,
      code: data.code,
    };
  } catch {
    return {
      authorized: false,
      role: 'GUEST',
      statusCode: 503,
      error: 'Unable to verify administrator session.',
    };
  }
}

export async function refreshAdminServerSession(): Promise<{
  ok: boolean;
  statusCode: number;
  expiresAt?: number;
  idleExpiresAt?: number;
}> {
  try {
    const res = await adminFetch('/api/admin/session/refresh', { method: 'POST' });
    const parsed = await safeParseJsonResponse<{
      expiresAt?: number;
      idleExpiresAt?: number;
    }>(res);
    if (!parsed.ok || !parsed.data) {
      return { ok: false, statusCode: res.status };
    }
    return {
      ok: true,
      statusCode: 200,
      expiresAt: parsed.data.expiresAt,
      idleExpiresAt: parsed.data.idleExpiresAt,
    };
  } catch {
    return { ok: false, statusCode: 503 };
  }
}

export async function logoutServerSession(): Promise<void> {
  try {
    await fetch(apiUrl('/api/admin/logout'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function logoutAuthCookies(): Promise<void> {
  try {
    await fetch(apiUrl('/api/auth/logout'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function precheckAdminLogin(email: string): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
  remainingAttempts?: number;
  error?: string;
  serverError?: boolean;
}> {
  try {
    const res = await fetchWithColdStartRetry(apiUrl('/api/admin/auth/precheck'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    const parsed = await safeParseJsonResponse<{
      allowed?: boolean;
      retryAfterSec?: number;
      remainingAttempts?: number;
      error?: string;
    }>(res);
    if (!parsed.isJson || !parsed.data) {
      return {
        allowed: false,
        serverError: true,
        error:
          parsed.error ||
          'Authentication server did not return a valid JSON response.',
      };
    }
    return {
      allowed: Boolean(parsed.data.allowed),
      retryAfterSec: parsed.data.retryAfterSec,
      remainingAttempts: parsed.data.remainingAttempts,
      error: parsed.data.error,
    };
  } catch {
    return {
      allowed: false,
      serverError: true,
      error:
        'Unable to reach the authentication server. Verify the backend server is running and try again.',
    };
  }
}

export async function recordFailedAdminLogin(
  email: string,
  reason: string
): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
  remainingAttempts?: number;
  error?: string;
  serverError?: boolean;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/record-attempt'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email, reason }),
    });
    const parsed = await safeParseJsonResponse<{
      allowed?: boolean;
      retryAfterSec?: number;
      remainingAttempts?: number;
      error?: string;
    }>(res);
    if (!parsed.isJson || !parsed.data) {
      return {
        allowed: true,
        serverError: true,
      };
    }
    return {
      allowed: Boolean(parsed.data.allowed),
      retryAfterSec: parsed.data.retryAfterSec,
      remainingAttempts: parsed.data.remainingAttempts,
      error: parsed.data.error,
    };
  } catch {
    return { allowed: true, serverError: true };
  }
}

export async function checkAdminPasswordResetLimit(email: string): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
  error?: string;
  serverError?: boolean;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/reset-check'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    const parsed = await safeParseJsonResponse<{
      allowed?: boolean;
      retryAfterSec?: number;
      error?: string;
    }>(res);
    if (!parsed.isJson || !parsed.data) {
      return {
        allowed: false,
        serverError: true,
        error:
          parsed.error ||
          'Authentication server did not return a valid JSON response.',
      };
    }
    return {
      allowed: Boolean(parsed.data.allowed),
      retryAfterSec: parsed.data.retryAfterSec,
      error: parsed.data.error,
    };
  } catch {
    return {
      allowed: false,
      serverError: true,
      error: 'Unable to reach authentication server. Please try again.',
    };
  }
}

export async function requestAdminPasswordReset(email: string): Promise<{
  ok: boolean;
  statusCode: number;
  message?: string;
  error?: string;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/password-reset'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      message?: string;
      error?: string;
    }>(res);
    if (!parsed.isJson || !parsed.data || res.status === 404) {
      return {
        ok: false,
        statusCode: res.status,
        backendUnavailable: true,
        error: parsed.error,
      };
    }
    return {
      ok: Boolean(parsed.ok && parsed.data.ok),
      statusCode: res.status,
      message: parsed.data.message,
      error: parsed.data.error || parsed.error,
    };
  } catch {
    return {
      ok: false,
      statusCode: 503,
      backendUnavailable: true,
      error: 'Unable to reach password reset API.',
    };
  }
}

export async function checkOwnerSetupAllowed(email: string): Promise<{
  allowed: boolean;
  statusCode: number;
  error?: string;
  serverError?: boolean;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/owner-setup-check'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    const parsed = await safeParseJsonResponse<{
      allowed?: boolean;
      error?: string;
    }>(res);
    if (!parsed.isJson || !parsed.data) {
      return {
        allowed: false,
        statusCode: res.status,
        serverError: true,
        error:
          parsed.error ||
          'Authentication server did not return a valid JSON response.',
      };
    }
    return {
      allowed: Boolean(parsed.ok && parsed.data.allowed),
      statusCode: res.status,
      error: parsed.data.error,
    };
  } catch {
    return {
      allowed: false,
      statusCode: 503,
      serverError: true,
      error: 'Unable to reach authentication server. Verify the backend server is running and try again.',
    };
  }
}

export async function validateProductOnServer(payload: {
  name: string;
  sku: string;
  sellingPrice: number;
  mrp: number;
  stockQuantity: number;
}): Promise<void> {
  const res = await adminFetch('/api/admin/products/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const parsed = await safeParseJsonResponse<{ error?: string }>(res);
  if (!parsed.ok) {
    throw new Error(
      parsed.error || `Server rejected product operation (${res.status}).`
    );
  }
}

export async function validateOrderTransitionOnServer(payload: {
  paymentStatus?: string;
  hasGatewayProof: boolean;
}): Promise<void> {
  const res = await adminFetch('/api/admin/orders/validate-transition', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const parsed = await safeParseJsonResponse<{ error?: string }>(res);
  if (!parsed.ok) {
    throw new Error(
      parsed.error || `Server rejected order status update (${res.status}).`
    );
  }
}

export async function validateInventoryAdjustmentOnServer(
  newTotal: number
): Promise<void> {
  const res = await adminFetch('/api/admin/inventory/validate-adjustment', {
    method: 'POST',
    body: JSON.stringify({ newTotal }),
  });
  const parsed = await safeParseJsonResponse<{ error?: string }>(res);
  if (!parsed.ok) {
    throw new Error(
      parsed.error || `Server rejected inventory update (${res.status}).`
    );
  }
}

export async function validatePaymentSettingsOnServer(payload: {
  onlinePaymentEnabled: boolean;
}): Promise<void> {
  const res = await adminFetch('/api/admin/payment-settings/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const parsed = await safeParseJsonResponse<{ error?: string }>(res);
  if (!parsed.ok) {
    throw new Error(
      parsed.error || `Server rejected payment settings (${res.status}).`
    );
  }
}

export async function verifyCustomerAuditGuardOnServer(): Promise<void> {
  const res = await adminFetch('/api/admin/customers/audit-guard', {
    method: 'GET',
  });
  const parsed = await safeParseJsonResponse<{ error?: string }>(res);
  if (!parsed.ok) {
    throw new Error(
      parsed.error || `Unauthorized customer access (${res.status}).`
    );
  }
}
