import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from '../server.ts';

function signTestJwt(params: {
  privateKey: crypto.KeyObject;
  kid: string;
  payload: Record<string, unknown>;
}): string {
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', kid: params.kid, typ: 'JWT' }),
    'utf8'
  ).toString('base64url');
  const payload = Buffer.from(JSON.stringify(params.payload), 'utf8').toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const sig = signer.sign(params.privateKey).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

function extractCookieHeader(setCookieHeaders: string[]): string {
  return setCookieHeaders
    .map((line) => line.split(';')[0])
    .filter(Boolean)
    .join('; ');
}

test('HTTP security integration: 401 unauthenticated, 302 redirect, 403 customer forbidden, 404 admin unknown, 429 rate-limit, and logout revocation', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const app = await createServerApp({
    skipVite: true,
    certsProvider: async () => ({ 'test-kid': publicPem }),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const nowSec = Math.floor(Date.now() / 1000);

  const customerJwt = signTestJwt({
    privateKey,
    kid: 'test-kid',
    payload: {
      aud: 'yarling-gadget-mlkcn',
      iss: 'https://securetoken.google.com/yarling-gadget-mlkcn',
      sub: 'uid-cust-99',
      email: 'shopper@example.com',
      email_verified: true,
      iat: nowSec - 30,
      auth_time: nowSec - 30,
      exp: nowSec + 3600,
    },
  });

  const adminJwt = signTestJwt({
    privateKey,
    kid: 'test-kid',
    payload: {
      aud: 'yarling-gadget-mlkcn',
      iss: 'https://securetoken.google.com/yarling-gadget-mlkcn',
      sub: 'uid-admin-01',
      email: 'mirbasit804@gmail.com',
      email_verified: true,
      iat: nowSec - 30,
      auth_time: nowSec - 30,
      exp: nowSec + 3600,
    },
  });

  try {
    // 1. Unauthenticated API calls -> 401
    for (const [method, endpoint] of [
      ['GET', '/api/admin/overview'],
      ['GET', '/api/admin/security-logs'],
      ['GET', '/api/admin/customers/audit-guard'],
      ['POST', '/api/admin/products/validate'],
      ['POST', '/api/admin/orders/validate-transition'],
      ['POST', '/api/admin/inventory/validate-adjustment'],
      ['POST', '/api/admin/payment-settings/validate'],
      ['POST', '/api/payments/verify-receipt'],
      ['POST', '/api/payments/refund'],
      ['GET', '/api/admin/nonexistent'],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, { method });
      assert.equal(r.status, 401, `Expected 401 for unauthenticated ${method} ${endpoint}`);
    }

    // 2. Unauthenticated direct /admin URL -> 302 redirect to /admin/login (HTML) or 401 (JSON)
    const directHtml = await fetch(`${baseUrl}/admin`, {
      headers: { Accept: 'text/html' },
      redirect: 'manual',
    });
    assert.equal(directHtml.status, 302);
    assert.ok((directHtml.headers.get('location') || '').startsWith('/admin/login'));

    const directJson = await fetch(`${baseUrl}/admin`, {
      headers: { Accept: 'application/json' },
    });
    assert.equal(directJson.status, 401);

    // 3. Authenticated CUSTOMER -> 403 Forbidden on ALL admin APIs & /admin URL
    for (const [method, endpoint] of [
      ['GET', '/api/admin/overview'],
      ['GET', '/api/admin/security-logs'],
      ['GET', '/api/admin/customers/audit-guard'],
      ['POST', '/api/admin/products/validate'],
      ['POST', '/api/admin/orders/validate-transition'],
      ['POST', '/api/admin/inventory/validate-adjustment'],
      ['POST', '/api/admin/payment-settings/validate'],
      ['POST', '/api/payments/verify-receipt'],
      ['POST', '/api/payments/refund'],
      ['GET', '/api/admin/nonexistent'],
      ['GET', '/admin'],
      ['GET', '/admin/orders'],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { Authorization: `Bearer ${customerJwt}`, Accept: 'text/html' },
      });
      assert.equal(r.status, 403, `Expected 403 for customer ${method} ${endpoint}`);
    }

    // Customer session cookie on direct /admin browser navigation -> HTTP 403 Forbidden HTML
    const custSessRes = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerJwt}` },
    });
    assert.equal(custSessRes.status, 200);
    const custCookies = extractCookieHeader(custSessRes.headers.getSetCookie());
    const custDirectAdmin = await fetch(`${baseUrl}/admin`, {
      headers: { Cookie: custCookies, Accept: 'text/html' },
    });
    assert.equal(custDirectAdmin.status, 403);
    const html403 = await custDirectAdmin.text();
    assert.ok(html403.includes('403 Forbidden'));

    // 4. Public admin registration blocked -> 403
    const regApi = await fetch(`${baseUrl}/api/admin/register`, { method: 'POST' });
    assert.equal(regApi.status, 403);
    const regPage = await fetch(`${baseUrl}/admin/register`);
    assert.equal(regPage.status, 403);

    // 5. Authorized Admin session creation & protected routes
    const adminSessRes = await fetch(`${baseUrl}/api/admin/session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rememberMe: true }),
    });
    assert.equal(adminSessRes.status, 200);
    const adminSessJson = (await adminSessRes.json()) as {
      authorized: boolean;
      role: string;
      email: string;
    };
    assert.equal(adminSessJson.authorized, true);
    assert.equal(adminSessJson.role, 'ADMIN');
    const adminCookies = extractCookieHeader(adminSessRes.headers.getSetCookie());
    assert.ok(adminCookies.includes('sb_admin_session='));

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: adminCookies },
    });
    assert.equal(overviewRes.status, 200);
    const overviewText = await overviewRes.text();
    assert.equal(overviewText.includes('RAZORPAY_KEY_SECRET'), false);

    // Authorized admin hitting nonexistent admin API endpoint -> 404 Not Found
    const notFoundRes = await fetch(`${baseUrl}/api/admin/does-not-exist`, {
      headers: { Cookie: adminCookies },
    });
    assert.equal(notFoundRes.status, 404);

    // Security audit log contains unauthorized attempts and no credentials
    const logsRes = await fetch(`${baseUrl}/api/admin/security-logs`, {
      headers: { Cookie: adminCookies },
    });
    assert.equal(logsRes.status, 200);
    const logsData = (await logsRes.json()) as {
      logs: Array<{ eventType: string; statusCode: number; actorEmail?: string }>;
    };
    assert.ok(logsData.logs.some((l) => l.statusCode === 403 && l.actorEmail === 'shopper@example.com'));
    assert.ok(logsData.logs.some((l) => l.statusCode === 401));

    // CSRF protection blocks cookie mutation without same-origin / X-Requested-With
    const csrfBlocked = await fetch(`${baseUrl}/api/admin/products/validate`, {
      method: 'POST',
      headers: {
        Cookie: adminCookies,
        Origin: 'https://evil-attacker.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Test', sku: 'S1', sellingPrice: 100, mrp: 200 }),
    });
    assert.equal(csrfBlocked.status, 403);

    // Proper same-origin/AJAX request succeeds
    const validateOk = await fetch(`${baseUrl}/api/admin/products/validate`, {
      method: 'POST',
      headers: {
        Cookie: adminCookies,
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'SHOE BOX Runner', sku: 'SB-1', sellingPrice: 1200, mrp: 1500 }),
    });
    assert.equal(validateOk.status, 200);

    // 6. Logout revokes session so replaying old cookie fails with 401
    const logoutRes = await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Cookie: adminCookies },
    });
    assert.equal(logoutRes.status, 200);

    const replayAfterLogout = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: adminCookies },
    });
    assert.equal(replayAfterLogout.status, 401);

    // 7. Login attempt rate limiting -> 429 Too Many Requests
    for (let i = 0; i < 4; i++) {
      const att = await fetch(`${baseUrl}/api/admin/auth/record-attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bruteforce@example.com', reason: 'Wrong password' }),
      });
      assert.equal(att.status, 200);
    }
    const fifth = await fetch(`${baseUrl}/api/admin/auth/record-attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bruteforce@example.com', reason: 'Wrong password' }),
    });
    assert.equal(fifth.status, 429);
    const precheckBlocked = await fetch(`${baseUrl}/api/admin/auth/precheck`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bruteforce@example.com' }),
    });
    assert.equal(precheckBlocked.status, 429);
    assert.ok(Number(precheckBlocked.headers.get('retry-after') || '0') > 0);
    assert.ok((precheckBlocked.headers.get('content-type') || '').includes('application/json'));
    assert.ok((precheckBlocked.headers.get('x-robots-tag') || '').includes('noindex'));

    // 8. Malformed JSON payload ALWAYS returns valid 400 JSON (never HTML)
    const malformedRes = await fetch(`${baseUrl}/api/admin/auth/precheck`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(malformedRes.status, 400);
    assert.ok((malformedRes.headers.get('content-type') || '').includes('application/json'));
    const malformedData = (await malformedRes.json()) as { code?: string };
    assert.equal(malformedData.code, 'INVALID_JSON_BODY');

    // 9. X-Robots-Tag noindex, nofollow on /admin, /admin/forbidden, /api/admin/*
    assert.ok((directHtml.headers.get('x-robots-tag') || '').includes('noindex'));
    assert.ok((regPage.headers.get('x-robots-tag') || '').includes('noindex'));
    assert.ok((overviewRes.headers.get('x-robots-tag') || '').includes('noindex'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('first-time owner setup gate allows mirbasit804@gmail.com and rejects customer emails with HTTP 403 JSON', async () => {
  const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const app = await createServerApp({
    skipVite: true,
    certsProvider: async () => ({ 'test-kid': publicPem }),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    const ownerSetupInvalid = await fetch(`${baseUrl}/api/admin/auth/owner-setup-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    assert.equal(ownerSetupInvalid.status, 400);
    assert.ok((ownerSetupInvalid.headers.get('content-type') || '').includes('application/json'));
    assert.ok((ownerSetupInvalid.headers.get('x-robots-tag') || '').includes('noindex'));

    const ownerSetupBlocked = await fetch(`${baseUrl}/api/admin/auth/owner-setup-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'customer@example.com' }),
    });
    assert.equal(ownerSetupBlocked.status, 403);
    assert.ok((ownerSetupBlocked.headers.get('content-type') || '').includes('application/json'));
    assert.ok((ownerSetupBlocked.headers.get('x-robots-tag') || '').includes('noindex'));
    const blockedBody = (await ownerSetupBlocked.json()) as { allowed: boolean; code?: string };
    assert.equal(blockedBody.allowed, false);
    assert.equal(blockedBody.code, 'OWNER_SETUP_FORBIDDEN');

    const ownerSetupOk = await fetch(`${baseUrl}/api/admin/auth/owner-setup-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mirbasit804@gmail.com' }),
    });
    assert.equal(ownerSetupOk.status, 200);
    assert.ok((ownerSetupOk.headers.get('content-type') || '').includes('application/json'));
    assert.ok((ownerSetupOk.headers.get('x-robots-tag') || '').includes('noindex'));
    const okBody = (await ownerSetupOk.json()) as { allowed: boolean; email?: string };
    assert.equal(okBody.allowed, true);
    assert.equal(okBody.email, 'mirbasit804@gmail.com');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('password reset endpoint returns valid JSON, enforces rate limiting, and honors CORS allowlist', async () => {
  const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const dispatchedEmails: string[] = [];
  const app = await createServerApp({
    skipVite: true,
    certsProvider: async () => ({ 'test-kid': publicPem }),
    allowedOrigins: ['https://shoeboxstore.in', 'https://www.shoeboxstore.in'],
    passwordResetDispatcher: async (email: string) => {
      dispatchedEmails.push(email);
      if (email === 'missing@example.com') {
        return { ok: false, status: 400, code: 'EMAIL_NOT_FOUND' };
      }
      return { ok: true, status: 200 };
    },
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    // Allowed CORS preflight from shoeboxstore.in
    const corsOk = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://shoeboxstore.in' },
    });
    assert.equal(corsOk.status, 204);
    assert.equal(corsOk.headers.get('access-control-allow-origin'), 'https://shoeboxstore.in');
    assert.equal(corsOk.headers.get('access-control-allow-credentials'), 'true');

    // Untrusted origin rejected on CORS preflight
    const corsBad = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(corsBad.status, 403);
    assert.equal(corsBad.headers.get('access-control-allow-origin'), null);

    // Invalid email -> 400 JSON
    const badEmail = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    assert.equal(badEmail.status, 400);
    assert.ok((badEmail.headers.get('content-type') || '').includes('application/json'));

    // Valid owner reset -> 200 JSON + dispatches reset email
    const validReset = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://shoeboxstore.in',
      },
      body: JSON.stringify({ email: 'mirbasit804@gmail.com' }),
    });
    assert.equal(validReset.status, 200);
    assert.equal(validReset.headers.get('access-control-allow-origin'), 'https://shoeboxstore.in');
    const validBody = (await validReset.json()) as { ok: boolean; message?: string };
    assert.equal(validBody.ok, true);
    assert.ok(dispatchedEmails.includes('mirbasit804@gmail.com'));

    // Non-enumerating response for unknown email
    const missingReset = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing@example.com' }),
    });
    assert.equal(missingReset.status, 200);
    const missingBody = (await missingReset.json()) as { ok: boolean };
    assert.equal(missingBody.ok, true);

    // Rate limit enforced after 3 reset requests from same IP/window
    const thirdReset = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mirbasit804@gmail.com' }),
    });
    assert.equal(thirdReset.status, 200);
    const fourthReset = await fetch(`${baseUrl}/api/admin/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mirbasit804@gmail.com' }),
    });
    assert.equal(fourthReset.status, 429);
    assert.ok((fourthReset.headers.get('content-type') || '').includes('application/json'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Firestore-promoted verified admin can establish server session and access protected admin APIs', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const app = await createServerApp({
    skipVite: true,
    certsProvider: async () => ({ 'test-kid': publicPem }),
    firestoreAdminChecker: async (uid: string) => uid === 'uid-promoted-admin',
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const nowSec = Math.floor(Date.now() / 1000);

  const promotedJwt = signTestJwt({
    privateKey,
    kid: 'test-kid',
    payload: {
      aud: 'yarling-gadget-mlkcn',
      iss: 'https://securetoken.google.com/yarling-gadget-mlkcn',
      sub: 'uid-promoted-admin',
      email: 'promoted@shoebox.store',
      email_verified: true,
      iat: nowSec - 30,
      auth_time: nowSec - 30,
      exp: nowSec + 3600,
    },
  });

  try {
    const sessRes = await fetch(`${baseUrl}/api/admin/session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${promotedJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rememberMe: false }),
    });
    assert.equal(sessRes.status, 200);
    const sessJson = (await sessRes.json()) as { authorized: boolean; role: string };
    assert.equal(sessJson.authorized, true);
    assert.equal(sessJson.role, 'ADMIN');

    const cookies = extractCookieHeader(sessRes.headers.getSetCookie());
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: cookies },
    });
    assert.equal(overviewRes.status, 200);
    const overviewJson = (await overviewRes.json()) as {
      adminEmail: string;
      authorizedAdminEmails: string[];
    };
    assert.equal(overviewJson.adminEmail, 'promoted@shoebox.store');
    assert.ok(Array.isArray(overviewJson.authorizedAdminEmails));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Render health checks (/healthz, /api/health) return HTTP 200 publicly and CORS honors same-host proxy headers', async () => {
  const prevRenderUrl = process.env.RENDER_EXTERNAL_URL;
  process.env.RENDER_EXTERNAL_URL = 'https://shoe-box-custom.onrender.com';
  const app = await createServerApp({
    skipVite: true,
    certsProvider: async () => ({}),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // /healthz and /api/health stay publicly reachable even with untrusted Origin or missing auth
    for (const path of ['/healthz', '/api/health']) {
      const getRes = await fetch(`${baseUrl}${path}`, {
        headers: { Origin: 'https://untrusted-monitor.example' },
      });
      assert.equal(getRes.status, 200, `Expected 200 on GET ${path}`);
      const body = (await getRes.json()) as { ok: boolean; status: string };
      assert.equal(body.ok, true);
      assert.equal(body.status, 'healthy');

      const headRes = await fetch(`${baseUrl}${path}`, { method: 'HEAD' });
      assert.equal(headRes.status, 200, `Expected 200 on HEAD ${path}`);

      const optRes = await fetch(`${baseUrl}${path}`, { method: 'OPTIONS' });
      assert.equal(optRes.status, 204, `Expected 204 on OPTIONS ${path}`);
    }

    // RENDER_EXTERNAL_URL is allowed on CORS preflight
    const renderCors = await fetch(`${baseUrl}/api/admin/auth/precheck`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://shoe-box-custom.onrender.com' },
    });
    assert.equal(renderCors.status, 204);
    assert.equal(
      renderCors.headers.get('access-control-allow-origin'),
      'https://shoe-box-custom.onrender.com'
    );

    // Same-host Origin behind comma-separated x-forwarded-host proxy is allowed
    const sameHostCors = await fetch(`${baseUrl}/api/admin/auth/precheck`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://preview-proxy.onrender.com',
        'X-Forwarded-Host': 'preview-proxy.onrender.com, internal.render',
      },
    });
    assert.equal(sameHostCors.status, 204);

    // Truly untrusted cross-origin preflight stays blocked with HTTP 403
    const evilCors = await fetch(`${baseUrl}/api/admin/auth/precheck`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(evilCors.status, 403);
  } finally {
    if (prevRenderUrl === undefined) {
      delete process.env.RENDER_EXTERNAL_URL;
    } else {
      process.env.RENDER_EXTERNAL_URL = prevRenderUrl;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
