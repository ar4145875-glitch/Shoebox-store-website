import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  AdminSessionManager,
  AuthRateLimiter,
  checkFirestoreAdminRecord,
  evaluateAdminAuthorization,
  parseCookies,
  renderHttp403HtmlPage,
  sanitizeAuditDetail,
  SecurityAuditLogger,
  verifyFirebaseIdToken,
} from './adminSecurity.ts';

function generateSignedTestJwt(params: {
  privateKey: crypto.KeyObject;
  kid: string;
  payload: Record<string, unknown>;
  alg?: string;
}): string {
  const header = Buffer.from(
    JSON.stringify({ alg: params.alg || 'RS256', kid: params.kid, typ: 'JWT' }),
    'utf8'
  ).toString('base64url');
  const payload = Buffer.from(JSON.stringify(params.payload), 'utf8').toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const signature = signer.sign(params.privateKey).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

test('verifyFirebaseIdToken verifies valid RS256 token and rejects forged or expired tokens', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const certsProvider = async () => ({ 'test-kid-1': publicPem });
  const nowMs = 1_765_000_000_000;
  const nowSec = Math.floor(nowMs / 1000);

  const validJwt = generateSignedTestJwt({
    privateKey,
    kid: 'test-kid-1',
    payload: {
      aud: 'yarling-gadget-mlkcn',
      iss: 'https://securetoken.google.com/yarling-gadget-mlkcn',
      sub: 'uid-admin-1',
      email: 'mirbasit804@gmail.com',
      email_verified: true,
      iat: nowSec - 60,
      auth_time: nowSec - 60,
      exp: nowSec + 3600,
    },
  });

  const okRes = await verifyFirebaseIdToken({
    idToken: validJwt,
    projectId: 'yarling-gadget-mlkcn',
    nowMs,
    certsProvider,
  });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.user?.uid, 'uid-admin-1');
  assert.equal(okRes.user?.email, 'mirbasit804@gmail.com');
  assert.equal(okRes.user?.emailVerified, true);

  // Tamper payload (role escalation)
  const parts = validJwt.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({
      aud: 'yarling-gadget-mlkcn',
      iss: 'https://securetoken.google.com/yarling-gadget-mlkcn',
      sub: 'uid-attacker',
      email: 'attacker@example.com',
      email_verified: true,
      role: 'admin',
      iat: nowSec - 60,
      exp: nowSec + 3600,
    })
  ).toString('base64url');
  const forgedJwt = `${parts[0]}.${forgedPayload}.${parts[2]}`;
  const forgedRes = await verifyFirebaseIdToken({
    idToken: forgedJwt,
    projectId: 'yarling-gadget-mlkcn',
    nowMs,
    certsProvider,
  });
  assert.equal(forgedRes.valid, false);

  // Expired token
  const expiredJwt = generateSignedTestJwt({
    privateKey,
    kid: 'test-kid-1',
    payload: {
      aud: 'yarling-gadget-mlkcn',
      iss: 'https://securetoken.google.com/yarling-gadget-mlkcn',
      sub: 'uid-admin-1',
      email: 'mirbasit804@gmail.com',
      email_verified: true,
      iat: nowSec - 7200,
      exp: nowSec - 10,
    },
  });
  const expiredRes = await verifyFirebaseIdToken({
    idToken: expiredJwt,
    projectId: 'yarling-gadget-mlkcn',
    nowMs,
    certsProvider,
  });
  assert.equal(expiredRes.valid, false);
});

test('evaluateAdminAuthorization enforces 401 unauthenticated, 403 customer/unverified, and 200 authorized admin', () => {
  // Unauthenticated guest -> 401
  const guestDecision = evaluateAdminAuthorization(null);
  assert.equal(guestDecision.authorized, false);
  assert.equal(guestDecision.statusCode, 401);

  // Authenticated customer -> 403 Forbidden
  const customerDecision = evaluateAdminAuthorization({
    uid: 'cust-1',
    email: 'customer@example.com',
    emailVerified: true,
    authTime: 100,
    exp: 999999,
  });
  assert.equal(customerDecision.authorized, false);
  assert.equal(customerDecision.statusCode, 403);
  assert.equal(customerDecision.role, 'CUSTOMER');

  // Unverified admin email -> 403 Forbidden
  const unverifiedAdminDecision = evaluateAdminAuthorization({
    uid: 'adm-unverified',
    email: 'mirbasit804@gmail.com',
    emailVerified: false,
    authTime: 100,
    exp: 999999,
  });
  assert.equal(unverifiedAdminDecision.authorized, false);
  assert.equal(unverifiedAdminDecision.statusCode, 403);

  // Verified official admin -> 200 ADMIN
  const adminDecision = evaluateAdminAuthorization({
    uid: 'adm-1',
    email: 'mirbasit804@gmail.com',
    emailVerified: true,
    authTime: 100,
    exp: 999999,
  });
  assert.equal(adminDecision.authorized, true);
  assert.equal(adminDecision.statusCode, 200);
  assert.equal(adminDecision.role, 'ADMIN');
});

test('AdminSessionManager enforces session expiration, idle timeout, and logout revocation', () => {
  const manager = new AdminSessionManager({
    secret: 'test-session-secret-0123456789abcdef',
    idleTimeoutMs: 60_000,
    standardMaxAgeMs: 180_000,
  });
  const t0 = 1_765_000_000_000;
  const issued = manager.issueSession({
    uid: 'adm-1',
    email: 'mirbasit804@gmail.com',
    role: 'ADMIN',
    nowMs: t0,
  });

  // Valid right away
  assert.equal(manager.verifySessionToken(issued.token, t0 + 10_000).valid, true);

  // Refresh idle window at t0 + 50s
  assert.equal(manager.refreshAdminSession(issued.token, t0 + 50_000).ok, true);
  assert.equal(manager.verifySessionToken(issued.token, t0 + 80_000).valid, true);

  // Idle timeout triggers after 60s inactivity from refresh (t0 + 50s + 61s = t0 + 111s)
  const idleExpired = manager.verifySessionToken(issued.token, t0 + 111_000);
  assert.equal(idleExpired.valid, false);
  assert.equal(idleExpired.expired, true);

  // Logout immediately revokes an active session
  const second = manager.issueSession({
    uid: 'adm-1',
    email: 'mirbasit804@gmail.com',
    role: 'ADMIN',
    nowMs: t0,
  });
  assert.equal(manager.revokeSessionToken(second.token), true);
  const afterLogout = manager.verifySessionToken(second.token, t0 + 1000);
  assert.equal(afterLogout.valid, false);
  assert.equal(afterLogout.revoked, true);
});

test('AuthRateLimiter locks repeated failed login attempts and limits password reset requests', () => {
  const limiter = new AuthRateLimiter({
    maxLoginAttempts: 3,
    loginWindowMs: 60_000,
    lockoutMs: 120_000,
    maxResetRequests: 2,
    resetWindowMs: 60_000,
  });
  const t0 = 1_765_000_000_000;

  assert.equal(limiter.checkLoginAllowed('1.2.3.4', 'test@shoebox.in', t0).allowed, true);
  limiter.recordLoginFailure('1.2.3.4', 'test@shoebox.in', t0 + 1000);
  limiter.recordLoginFailure('1.2.3.4', 'test@shoebox.in', t0 + 2000);
  const locked = limiter.recordLoginFailure('1.2.3.4', 'test@shoebox.in', t0 + 3000);
  assert.equal(locked.allowed, false);
  assert.ok(locked.retryAfterSec > 0);

  limiter.resetLoginFailures('1.2.3.4', 'test@shoebox.in');
  assert.equal(limiter.checkLoginAllowed('1.2.3.4', 'test@shoebox.in', t0 + 4000).allowed, true);

  assert.equal(limiter.consumePasswordResetRequest('1.2.3.4', 'a@b.com', t0).allowed, true);
  assert.equal(limiter.consumePasswordResetRequest('1.2.3.4', 'a@b.com', t0 + 1000).allowed, true);
  assert.equal(limiter.consumePasswordResetRequest('1.2.3.4', 'a@b.com', t0 + 2000).allowed, false);
});

test('SecurityAuditLogger logs events and scrubs credentials while parseCookies extracts cookies', () => {
  const logger = new SecurityAuditLogger(10);
  const ev = logger.log({
    eventType: 'unauthorized_admin_access',
    statusCode: 403,
    path: '/api/admin/overview',
    method: 'GET',
    ip: '10.0.0.1',
    actorEmail: 'Customer@Example.com',
    detail: sanitizeAuditDetail('Authorization Bearer eyJhbGciOiJSUzI1NiJ9.secret.sig'),
  });
  assert.equal(ev.actorEmail, 'customer@example.com');
  assert.equal(ev.detail.includes('secret'), false);
  assert.equal(logger.list(5).length, 1);

  const cookies = parseCookies('sb_admin_session=abc.123; sb_auth_role=def.456');
  assert.equal(cookies.sb_admin_session, 'abc.123');
  assert.equal(cookies.sb_auth_role, 'def.456');
});

test('Firestore promoted admin check enforces emailVerified and renderHttp403HtmlPage includes noindex/nofollow', async () => {
  const promotedOk = evaluateAdminAuthorization(
    {
      uid: 'uid-promoted-1',
      email: 'manager@shoebox.store',
      emailVerified: true,
      authTime: 100,
      exp: 999999,
    },
    ['mirbasit804@gmail.com'],
    { hasFirestoreAdminRecord: true }
  );
  assert.equal(promotedOk.authorized, true);
  assert.equal(promotedOk.role, 'ADMIN');

  const promotedUnverified = evaluateAdminAuthorization(
    {
      uid: 'uid-promoted-2',
      email: 'manager@shoebox.store',
      emailVerified: false,
      authTime: 100,
      exp: 999999,
    },
    ['mirbasit804@gmail.com'],
    { hasFirestoreAdminRecord: true }
  );
  assert.equal(promotedUnverified.authorized, false);
  assert.equal(promotedUnverified.statusCode, 403);

  let calledUrl = '';
  let calledAuth = '';
  const existsTrue = await checkFirestoreAdminRecord({
    projectId: 'proj-1',
    databaseId: 'db-1',
    uid: 'uid-abc',
    idToken: 'tok-xyz',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      calledUrl = String(url);
      calledAuth = String((init?.headers as Record<string, string>)?.Authorization || '');
      return new Response('{}', { status: 200 });
    }) as typeof fetch,
  });
  assert.equal(existsTrue, true);
  assert.ok(calledUrl.includes('/projects/proj-1/databases/db-1/documents/admins/uid-abc'));
  assert.equal(calledAuth, 'Bearer tok-xyz');

  const existsFalse = await checkFirestoreAdminRecord({
    projectId: 'proj-1',
    databaseId: 'db-1',
    uid: 'uid-missing',
    idToken: 'tok-xyz',
    fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch,
  });
  assert.equal(existsFalse, false);

  const html403 = renderHttp403HtmlPage('Denied');
  assert.ok(html403.includes('noindex, nofollow'));
});
