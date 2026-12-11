import type { User } from 'firebase/auth';
import { auth } from '../lib/firebase';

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
  return fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });
}

export async function syncAuthRoleSession(user: User): Promise<{
  role: 'ADMIN' | 'CUSTOMER';
} | null> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { role?: 'ADMIN' | 'CUSTOMER' };
    return { role: data.role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER' };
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
    const res = await fetch('/api/admin/session', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify({ rememberMe }),
    });
    const data = (await res.json()) as {
      authorized?: boolean;
      role?: 'ADMIN';
      uid?: string;
      email?: string;
      expiresAt?: number;
      idleExpiresAt?: number;
      error?: string;
      code?: string;
    };
    return {
      authorized: Boolean(res.ok && data.authorized),
      role: res.ok && data.authorized ? 'ADMIN' : res.status === 403 ? 'CUSTOMER' : 'GUEST',
      statusCode: res.status,
      uid: data.uid,
      email: data.email,
      expiresAt: data.expiresAt,
      idleExpiresAt: data.idleExpiresAt,
      error: data.error,
      code: data.code,
    };
  } catch {
    return {
      authorized: false,
      role: 'GUEST',
      statusCode: 503,
      error: 'Unable to verify administrator session with server.',
    };
  }
}

export async function verifyAdminServerSession(): Promise<ServerAdminSessionInfo> {
  try {
    const res = await adminFetch('/api/admin/session', { method: 'GET' });
    const data = (await res.json().catch(() => ({}))) as {
      authorized?: boolean;
      role?: 'ADMIN';
      uid?: string;
      email?: string;
      expiresAt?: number;
      idleExpiresAt?: number;
      error?: string;
      code?: string;
    };
    if (res.ok && data.authorized) {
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
      error: data.error,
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
    if (!res.ok) {
      return { ok: false, statusCode: res.status };
    }
    const data = (await res.json()) as { expiresAt?: number; idleExpiresAt?: number };
    return {
      ok: true,
      statusCode: 200,
      expiresAt: data.expiresAt,
      idleExpiresAt: data.idleExpiresAt,
    };
  } catch {
    return { ok: false, statusCode: 503 };
  }
}

export async function logoutServerSession(): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'include',
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function logoutAuthCookies(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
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
}> {
  const res = await fetch('/api/admin/auth/precheck', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return (await res.json()) as {
    allowed: boolean;
    retryAfterSec?: number;
    remainingAttempts?: number;
    error?: string;
  };
}

export async function recordFailedAdminLogin(
  email: string,
  reason: string
): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
  remainingAttempts?: number;
  error?: string;
}> {
  const res = await fetch('/api/admin/auth/record-attempt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, reason }),
  });
  return (await res.json()) as {
    allowed: boolean;
    retryAfterSec?: number;
    remainingAttempts?: number;
    error?: string;
  };
}

export async function checkAdminPasswordResetLimit(email: string): Promise<{
  allowed: boolean;
  retryAfterSec?: number;
  error?: string;
}> {
  const res = await fetch('/api/admin/auth/reset-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return (await res.json()) as {
    allowed: boolean;
    retryAfterSec?: number;
    error?: string;
  };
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
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Server rejected product operation (${res.status}).`);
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
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Server rejected order status update (${res.status}).`);
  }
}

export async function validateInventoryAdjustmentOnServer(newTotal: number): Promise<void> {
  const res = await adminFetch('/api/admin/inventory/validate-adjustment', {
    method: 'POST',
    body: JSON.stringify({ newTotal }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Server rejected inventory update (${res.status}).`);
  }
}

export async function validatePaymentSettingsOnServer(payload: {
  onlinePaymentEnabled: boolean;
}): Promise<void> {
  const res = await adminFetch('/api/admin/payment-settings/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Server rejected payment settings (${res.status}).`);
  }
}

export async function verifyCustomerAuditGuardOnServer(): Promise<void> {
  const res = await adminFetch('/api/admin/customers/audit-guard', {
    method: 'GET',
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Unauthorized customer access (${res.status}).`);
  }
}
