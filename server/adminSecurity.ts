import crypto from 'node:crypto';
import type { Request } from 'express';

export const DEFAULT_AUTHORIZED_ADMIN_EMAILS = [
  'ar4145875@gmail.com',
  'mirbasit804@gmail.com',
];

export const FIREBASE_X509_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  customRole?: string;
  isAdminClaim?: boolean;
  authTime: number;
  exp: number;
}

export interface TokenVerifyResult {
  valid: boolean;
  user?: VerifiedFirebaseUser;
  error?: string;
}

export interface AdminAuthDecision {
  authorized: boolean;
  statusCode: 200 | 401 | 403;
  role: 'ADMIN' | 'CUSTOMER' | 'GUEST';
  reason: string;
}

export interface SessionTokenPayload {
  jti: string;
  uid: string;
  email: string;
  role: 'ADMIN' | 'CUSTOMER';
  issuedAt: number;
  expiresAt: number;
  idleExpiresAt: number;
}

export type SecurityEventType =
  | 'unauthenticated_admin_access'
  | 'unauthorized_admin_access'
  | 'admin_login_failed'
  | 'admin_login_rate_limited'
  | 'admin_login_success'
  | 'admin_logout'
  | 'admin_session_expired'
  | 'admin_password_reset_requested'
  | 'invalid_token_rejected'
  | 'csrf_origin_rejected';

export interface SecurityAuditEvent {
  id: string;
  timestamp: string;
  eventType: SecurityEventType;
  statusCode: number;
  path: string;
  method: string;
  ip: string;
  actorEmail?: string;
  actorUid?: string;
  userAgent?: string;
  detail: string;
}

// -----------------------------------------------------------------------------
// Google Firebase Public X.509 Certificate Cache & JWT RS256 Verification
// -----------------------------------------------------------------------------
interface CachedCerts {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedGoogleCerts: CachedCerts | null = null;

function parseMaxAgeFromCacheControl(headerVal: string | null): number {
  if (!headerVal) return 300_000;
  const match = headerVal.match(/max-age=(\d+)/i);
  if (!match) return 300_000;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return 300_000;
  return Math.min(seconds * 1000, 6 * 3600_000);
}

export async function fetchFirebasePublicCerts(nowMs = Date.now()): Promise<Record<string, string>> {
  if (cachedGoogleCerts && nowMs < cachedGoogleCerts.expiresAtMs) {
    return cachedGoogleCerts.certs;
  }
  const res = await fetch(FIREBASE_X509_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const ttlMs = parseMaxAgeFromCacheControl(res.headers.get('cache-control'));
  cachedGoogleCerts = {
    certs,
    expiresAtMs: nowMs + ttlMs,
  };
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const suffix = mod === 0 ? '' : '='.repeat(4 - mod);
  return Buffer.from(padded + suffix, 'base64');
}

export async function verifyFirebaseIdToken(params: {
  idToken: string;
  projectId: string;
  nowMs?: number;
  certsProvider?: () => Promise<Record<string, string>>;
}): Promise<TokenVerifyResult> {
  const token = (params.idToken || '').trim();
  const projectId = (params.projectId || '').trim();
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);

  if (!token || !projectId) {
    return { valid: false, error: 'Missing Firebase ID token or project configuration.' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, error: 'Malformed JWT token structure.' };
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as Record<string, unknown>;
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<string, unknown>;
  } catch {
    return { valid: false, error: 'Unable to parse JWT token claims.' };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { valid: false, error: 'Unsupported or missing JWT signing algorithm/key ID.' };
  }

  let certs: Record<string, string>;
  try {
    certs = params.certsProvider
      ? await params.certsProvider()
      : await fetchFirebasePublicCerts(params.nowMs);
  } catch {
    return { valid: false, error: 'Unable to obtain Firebase token verification certificates.' };
  }

  const certPem = certs[header.kid];
  if (!certPem) {
    // Force cache refresh once on unknown kid when using live Google provider
    if (!params.certsProvider) {
      cachedGoogleCerts = null;
      try {
        certs = await fetchFirebasePublicCerts(params.nowMs);
      } catch {
        return { valid: false, error: 'Signing key not found for Firebase token.' };
      }
    }
  }

  const resolvedCertPem = certs[header.kid];
  if (!resolvedCertPem) {
    return { valid: false, error: 'Firebase token key ID is invalid or rotated.' };
  }

  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureBuf = base64UrlDecode(signatureB64);
    const sigOk = verifier.verify(resolvedCertPem, signatureBuf);
    if (!sigOk) {
      return { valid: false, error: 'Firebase ID token signature verification failed.' };
    }
  } catch {
    return { valid: false, error: 'Cryptographic signature verification error.' };
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.aud !== projectId) {
    return { valid: false, error: 'Token audience does not match SHOE BOX project.' };
  }
  if (payload.iss !== expectedIssuer) {
    return { valid: false, error: 'Token issuer mismatch.' };
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    return { valid: false, error: 'Token subject (UID) is invalid.' };
  }

  const exp = Number(payload.exp);
  const iat = Number(payload.iat);
  const authTime = Number(payload.auth_time || iat);
  if (!Number.isFinite(exp) || exp <= nowSec) {
    return { valid: false, error: 'Firebase ID token has expired.' };
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    return { valid: false, error: 'Firebase ID token issued-at timestamp is invalid.' };
  }
  if (!Number.isFinite(authTime) || authTime > nowSec + 300) {
    return { valid: false, error: 'Firebase auth_time timestamp is invalid.' };
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  const customRole = typeof payload.role === 'string' ? payload.role : undefined;
  const isAdminClaim = payload.admin === true;

  return {
    valid: true,
    user: {
      uid: payload.sub,
      email,
      emailVerified,
      customRole,
      isAdminClaim,
      authTime,
      exp,
    },
  };
}

// -----------------------------------------------------------------------------
// Role-Based Access Control (RBAC)
// -----------------------------------------------------------------------------
export function getAuthorizedAdminEmails(envAdminEmails = process.env.ADMIN_EMAILS): string[] {
  const fromEnv = (envAdminEmails || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));
  return Array.from(new Set([...DEFAULT_AUTHORIZED_ADMIN_EMAILS, ...fromEnv]));
}

export async function checkFirestoreAdminRecord(params: {
  projectId: string;
  databaseId: string;
  uid: string;
  idToken: string;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const { projectId, databaseId, uid, idToken } = params;
  if (!projectId || !databaseId || !uid || !idToken) {
    return false;
  }
  const safeDb = encodeURIComponent(databaseId);
  const safeUid = encodeURIComponent(uid);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${safeDb}/documents/admins/${safeUid}`;
  const runFetch = params.fetchImpl || fetch;
  try {
    const res = await runFetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function evaluateAdminAuthorization(
  user: VerifiedFirebaseUser | null | undefined,
  authorizedEmails: string[] = getAuthorizedAdminEmails(),
  options?: { hasFirestoreAdminRecord?: boolean }
): AdminAuthDecision {
  if (!user || !user.uid) {
    return {
      authorized: false,
      statusCode: 401,
      role: 'GUEST',
      reason: 'Authentication required to access SHOE BOX administration.',
    };
  }

  if (!user.emailVerified) {
    return {
      authorized: false,
      statusCode: 403,
      role: 'CUSTOMER',
      reason: 'Verified email address is required for administrator access.',
    };
  }

  const normalizedEmail = (user.email || '').trim().toLowerCase();
  const emailAllowed = Boolean(normalizedEmail && authorizedEmails.includes(normalizedEmail));
  const claimAllowed =
    user.isAdminClaim === true ||
    (user.customRole || '').toUpperCase() === 'ADMIN';
  const firestorePromoted = options?.hasFirestoreAdminRecord === true;

  if (!emailAllowed && !claimAllowed && !firestorePromoted) {
    return {
      authorized: false,
      statusCode: 403,
      role: 'CUSTOMER',
      reason: 'Forbidden: This account does not have the ADMIN role.',
    };
  }

  return {
    authorized: true,
    statusCode: 200,
    role: 'ADMIN',
    reason: 'Authorized SHOE BOX Administrator.',
  };
}

// -----------------------------------------------------------------------------
// Signed Server Session Manager (Expiration + Idle Timeout + Logout Revocation)
// -----------------------------------------------------------------------------
export class AdminSessionManager {
  private readonly secret: string;
  private readonly activeSessions = new Map<string, SessionTokenPayload>();
  private readonly revokedJtis = new Set<string>();
  public readonly idleTimeoutMs: number;
  public readonly standardMaxAgeMs: number;
  public readonly rememberMaxAgeMs: number;

  constructor(options?: {
    secret?: string;
    idleTimeoutMs?: number;
    standardMaxAgeMs?: number;
    rememberMaxAgeMs?: number;
  }) {
    this.secret = options?.secret || crypto.randomBytes(32).toString('hex');
    this.idleTimeoutMs = options?.idleTimeoutMs ?? 30 * 60 * 1000; // 30 mins idle expiration
    this.standardMaxAgeMs = options?.standardMaxAgeMs ?? 2 * 60 * 60 * 1000; // 2h session
    this.rememberMaxAgeMs = options?.rememberMaxAgeMs ?? 8 * 60 * 60 * 1000; // 8h remembered
  }

  private sign(encodedPayload: string): string {
    return crypto.createHmac('sha256', this.secret).update(encodedPayload).digest('base64url');
  }

  issueSession(params: {
    uid: string;
    email: string;
    role: 'ADMIN' | 'CUSTOMER';
    rememberMe?: boolean;
    nowMs?: number;
  }): { token: string; payload: SessionTokenPayload } {
    const now = params.nowMs ?? Date.now();
    const ttl = params.rememberMe ? this.rememberMaxAgeMs : this.standardMaxAgeMs;
    const payload: SessionTokenPayload = {
      jti: crypto.randomUUID(),
      uid: params.uid,
      email: params.email,
      role: params.role,
      issuedAt: now,
      expiresAt: now + ttl,
      idleExpiresAt: now + Math.min(ttl, this.idleTimeoutMs),
    };
    if (params.role === 'ADMIN') {
      this.activeSessions.set(payload.jti, payload);
    }
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = this.sign(encoded);
    return { token: `${encoded}.${sig}`, payload };
  }

  verifySessionToken(
    token: string | undefined,
    nowMs = Date.now()
  ): {
    valid: boolean;
    expired?: boolean;
    revoked?: boolean;
    payload?: SessionTokenPayload;
  } {
    if (!token || typeof token !== 'string') {
      return { valid: false };
    }
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) {
      return { valid: false };
    }
    const encoded = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const expectedSig = this.sign(encoded);

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    let parsed: SessionTokenPayload;
    try {
      parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    } catch {
      return { valid: false };
    }

    if (!parsed.jti || !parsed.uid || !parsed.role) {
      return { valid: false };
    }

    if (this.revokedJtis.has(parsed.jti)) {
      return { valid: false, revoked: true };
    }

    // For ADMIN sessions, enforce authoritative server session state (supports idle refresh + logout)
    if (parsed.role === 'ADMIN') {
      const serverRec = this.activeSessions.get(parsed.jti);
      if (!serverRec) {
        return { valid: false, expired: true };
      }
      if (nowMs >= serverRec.expiresAt || nowMs >= serverRec.idleExpiresAt) {
        this.activeSessions.delete(parsed.jti);
        return { valid: false, expired: true };
      }
      return { valid: true, payload: serverRec };
    }

    if (nowMs >= parsed.expiresAt) {
      return { valid: false, expired: true };
    }

    return { valid: true, payload: parsed };
  }

  refreshAdminSession(token: string, nowMs = Date.now()): {
    ok: boolean;
    payload?: SessionTokenPayload;
  } {
    const check = this.verifySessionToken(token, nowMs);
    if (!check.valid || !check.payload || check.payload.role !== 'ADMIN') {
      return { ok: false };
    }
    const nextIdle = Math.min(check.payload.expiresAt, nowMs + this.idleTimeoutMs);
    check.payload.idleExpiresAt = nextIdle;
    this.activeSessions.set(check.payload.jti, check.payload);
    return { ok: true, payload: check.payload };
  }

  revokeSessionToken(token: string | undefined): boolean {
    if (!token) return false;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return false;
    try {
      const encoded = token.slice(0, dotIdx);
      const sig = token.slice(dotIdx + 1);
      const expectedSig = this.sign(encoded);
      const a = Buffer.from(sig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return false;
      }
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as SessionTokenPayload;
      if (parsed.jti) {
        this.revokedJtis.add(parsed.jti);
        this.activeSessions.delete(parsed.jti);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  getActiveAdminCount(nowMs = Date.now()): number {
    let count = 0;
    for (const [jti, sess] of this.activeSessions.entries()) {
      if (nowMs >= sess.expiresAt || nowMs >= sess.idleExpiresAt) {
        this.activeSessions.delete(jti);
      } else {
        count++;
      }
    }
    return count;
  }
}

// -----------------------------------------------------------------------------
// Login Attempt & Password Reset Rate Limiter
// -----------------------------------------------------------------------------
interface AttemptBucket {
  timestamps: number[];
  lockedUntilMs: number;
}

export class AuthRateLimiter {
  private readonly loginBuckets = new Map<string, AttemptBucket>();
  private readonly resetBuckets = new Map<string, AttemptBucket>();
  private readonly maxLoginAttempts: number;
  private readonly loginWindowMs: number;
  private readonly lockoutMs: number;
  private readonly maxResetRequests: number;
  private readonly resetWindowMs: number;

  constructor(options?: {
    maxLoginAttempts?: number;
    loginWindowMs?: number;
    lockoutMs?: number;
    maxResetRequests?: number;
    resetWindowMs?: number;
  }) {
    this.maxLoginAttempts = options?.maxLoginAttempts ?? 5;
    this.loginWindowMs = options?.loginWindowMs ?? 15 * 60 * 1000;
    this.lockoutMs = options?.lockoutMs ?? 15 * 60 * 1000;
    this.maxResetRequests = options?.maxResetRequests ?? 3;
    this.resetWindowMs = options?.resetWindowMs ?? 15 * 60 * 1000;
  }

  private getKeys(ip: string, email?: string): string[] {
    const safeIp = (ip || 'unknown').trim();
    const safeEmail = (email || '').trim().toLowerCase();
    return safeEmail ? [`ip:${safeIp}`, `acct:${safeIp}:${safeEmail}`] : [`ip:${safeIp}`];
  }

  checkLoginAllowed(
    ip: string,
    email?: string,
    nowMs = Date.now()
  ): { allowed: boolean; retryAfterSec: number; remainingAttempts: number } {
    let maxRetryMs = 0;
    let minRemaining = this.maxLoginAttempts;

    for (const key of this.getKeys(ip, email)) {
      const bucket = this.loginBuckets.get(key);
      if (!bucket) continue;
      if (bucket.lockedUntilMs > nowMs) {
        maxRetryMs = Math.max(maxRetryMs, bucket.lockedUntilMs - nowMs);
        minRemaining = 0;
        continue;
      }
      bucket.timestamps = bucket.timestamps.filter((t) => nowMs - t < this.loginWindowMs);
      minRemaining = Math.min(
        minRemaining,
        Math.max(0, this.maxLoginAttempts - bucket.timestamps.length)
      );
    }

    if (maxRetryMs > 0) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil(maxRetryMs / 1000),
        remainingAttempts: 0,
      };
    }

    return {
      allowed: true,
      retryAfterSec: 0,
      remainingAttempts: minRemaining,
    };
  }

  recordLoginFailure(
    ip: string,
    email?: string,
    nowMs = Date.now()
  ): { allowed: boolean; retryAfterSec: number; remainingAttempts: number } {
    for (const key of this.getKeys(ip, email)) {
      const bucket = this.loginBuckets.get(key) || { timestamps: [], lockedUntilMs: 0 };
      bucket.timestamps = bucket.timestamps.filter((t) => nowMs - t < this.loginWindowMs);
      bucket.timestamps.push(nowMs);
      if (bucket.timestamps.length >= this.maxLoginAttempts) {
        bucket.lockedUntilMs = nowMs + this.lockoutMs;
      }
      this.loginBuckets.set(key, bucket);
    }
    return this.checkLoginAllowed(ip, email, nowMs);
  }

  resetLoginFailures(ip: string, email?: string): void {
    for (const key of this.getKeys(ip, email)) {
      this.loginBuckets.delete(key);
    }
  }

  consumePasswordResetRequest(
    ip: string,
    email?: string,
    nowMs = Date.now()
  ): { allowed: boolean; retryAfterSec: number } {
    const keys = this.getKeys(ip, email);
    for (const key of keys) {
      const bucket = this.resetBuckets.get(key);
      if (bucket) {
        bucket.timestamps = bucket.timestamps.filter((t) => nowMs - t < this.resetWindowMs);
        if (bucket.timestamps.length >= this.maxResetRequests) {
          const oldest = bucket.timestamps[0] || nowMs;
          return {
            allowed: false,
            retryAfterSec: Math.max(1, Math.ceil((this.resetWindowMs - (nowMs - oldest)) / 1000)),
          };
        }
      }
    }
    for (const key of keys) {
      const bucket = this.resetBuckets.get(key) || { timestamps: [], lockedUntilMs: 0 };
      bucket.timestamps = bucket.timestamps.filter((t) => nowMs - t < this.resetWindowMs);
      bucket.timestamps.push(nowMs);
      this.resetBuckets.set(key, bucket);
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  getActiveLockoutCount(nowMs = Date.now()): number {
    let locked = 0;
    for (const bucket of this.loginBuckets.values()) {
      if (bucket.lockedUntilMs > nowMs) locked++;
    }
    return locked;
  }
}

// -----------------------------------------------------------------------------
// Sanitized Security Audit Logger (Never Stores Passwords or Secrets)
// -----------------------------------------------------------------------------
const SENSITIVE_FIELD_PATTERN = /(password|passcode|token|secret|authorization|cookie|apikey|signature)/i;

export function sanitizeAuditDetail(input: string): string {
  const cleaned = (input || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 260);
  if (SENSITIVE_FIELD_PATTERN.test(cleaned)) {
    return cleaned.replace(/(Bearer\s+)[A-Za-z0-9\-_.]+/gi, '$1[REDACTED]');
  }
  return cleaned;
}

export class SecurityAuditLogger {
  private readonly events: SecurityAuditEvent[] = [];
  private readonly maxEvents: number;

  constructor(maxEvents = 400) {
    this.maxEvents = maxEvents;
  }

  log(entry: Omit<SecurityAuditEvent, 'id' | 'timestamp'>): SecurityAuditEvent {
    const safeEvent: SecurityAuditEvent = {
      id: `sec_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      eventType: entry.eventType,
      statusCode: entry.statusCode,
      path: String(entry.path || '/').slice(0, 160),
      method: String(entry.method || 'GET').slice(0, 12),
      ip: String(entry.ip || 'unknown').slice(0, 64),
      actorEmail: entry.actorEmail ? String(entry.actorEmail).toLowerCase().slice(0, 120) : undefined,
      actorUid: entry.actorUid ? String(entry.actorUid).slice(0, 128) : undefined,
      userAgent: entry.userAgent ? String(entry.userAgent).slice(0, 160) : undefined,
      detail: sanitizeAuditDetail(entry.detail),
    };

    this.events.unshift(safeEvent);
    if (this.events.length > this.maxEvents) {
      this.events.length = this.maxEvents;
    }

    if (
      safeEvent.statusCode === 401 ||
      safeEvent.statusCode === 403 ||
      safeEvent.statusCode === 429 ||
      safeEvent.eventType === 'admin_login_failed'
    ) {
      console.warn(
        '[SHOE_BOX_SECURITY]',
        JSON.stringify({
          eventType: safeEvent.eventType,
          statusCode: safeEvent.statusCode,
          path: safeEvent.path,
          method: safeEvent.method,
          ip: safeEvent.ip,
          actorEmail: safeEvent.actorEmail,
          detail: safeEvent.detail,
        })
      );
    }

    return safeEvent;
  }

  list(limitCount = 100): SecurityAuditEvent[] {
    return this.events.slice(0, Math.min(limitCount, this.maxEvents));
  }
}

// -----------------------------------------------------------------------------
// HTTP Request Helpers (Cookies, Client IP, CSRF Same-Origin, 403 Page)
// -----------------------------------------------------------------------------
export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function extractClientIp(req: Request): string {
  const xff = req.header('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://shoeboxstore.in',
  'https://www.shoeboxstore.in',
];

export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const out = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const raw = env.ALLOWED_ORIGINS || '';
  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '').toLowerCase();
    if (/^https?:\/\/[^/\s]+$/.test(trimmed)) {
      out.add(trimmed);
    }
  }
  for (const candidateUrl of [env.APP_URL, env.RENDER_EXTERNAL_URL]) {
    const trimmedUrl = (candidateUrl || '').trim();
    if (!trimmedUrl) continue;
    try {
      out.add(new URL(trimmedUrl).origin.toLowerCase());
    } catch {
      // Ignore malformed origin URLs
    }
  }
  return Array.from(out);
}

export function extractRequestHost(req: Request): string {
  const forwardedHost = req.header('x-forwarded-host');
  if (forwardedHost) {
    return forwardedHost.split(',')[0].trim().toLowerCase();
  }
  return (req.header('host') || '').trim().toLowerCase();
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = (req.header('x-forwarded-proto') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

export function isSameHostOrigin(origin: string, expectedHost: string): boolean {
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === expectedHost.toLowerCase();
  } catch {
    return false;
  }
}

export function verifySameOriginRequest(
  req: Request,
  allowedOrigins: string[] = []
): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  // If Bearer token or explicit AJAX header is sent, browsers enforce CORS preflight
  if (req.header('authorization')?.startsWith('Bearer ')) {
    return true;
  }
  if (req.header('x-requested-with') === 'XMLHttpRequest') {
    return true;
  }
  const expectedHost = extractRequestHost(req);
  const origin = req.header('origin');
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const originLower = parsedOrigin.origin.toLowerCase();
      if (allowedOrigins.includes(originLower)) {
        return true;
      }
      if (expectedHost) {
        return parsedOrigin.host.toLowerCase() === expectedHost;
      }
    } catch {
      return false;
    }
  }
  const referer = req.header('referer');
  if (referer) {
    try {
      const parsedRef = new URL(referer);
      const refOriginLower = parsedRef.origin.toLowerCase();
      if (allowedOrigins.includes(refOriginLower)) {
        return true;
      }
      if (expectedHost) {
        return parsedRef.host.toLowerCase() === expectedHost;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderHttp403HtmlPage(detail?: string): string {
  const safeDetail = escapeHtml(
    detail ||
      'Your signed-in account does not hold the SHOE BOX ADMIN role required to view this resource.'
  );
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow, noarchive" />
    <title>403 Forbidden — SHOE BOX</title>
    <style>
      body { margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif; background: linear-gradient(135deg, #F4F8FF, #E0F2FE); color: #0B1530; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
      .card { max-width: 460px; width: 100%; background: #FFFFFF; border: 1px solid #DCE7F5; border-radius: 24px; padding: 36px 28px; text-align: center; box-shadow: 0 24px 60px -24px rgba(11,21,48,0.22); }
      .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; border: 1px solid #BAE6FD; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
      h1 { font-size: 26px; font-weight: 800; margin: 16px 0 8px; color: #0B1530; }
      p { font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px; }
      .actions { display: flex; flex-direction: column; gap: 10px; }
      a { display: inline-block; padding: 12px 18px; border-radius: 12px; font-size: 13px; font-weight: 600; text-decoration: none; }
      .primary { background: linear-gradient(135deg, #2563EB, #1D4ED8); color: #FFFFFF; }
      .secondary { border: 1px solid #DCE7F5; color: #0B1530; background: #FFFFFF; }
    </style>
  </head>
  <body>
    <main class="card">
      <span class="badge">HTTP 403 Forbidden</span>
      <h1>Access Denied</h1>
      <p>${safeDetail}</p>
      <div class="actions">
        <a class="primary" href="/">Return to SHOE BOX Storefront</a>
        <a class="secondary" href="/admin/login">Switch Administrator Account</a>
      </div>
    </main>
  </body>
</html>`;
}
