import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  AdminSessionManager,
  AuthRateLimiter,
  checkFirestoreAdminRecord,
  evaluateAdminAuthorization,
  extractClientIp,
  extractRequestHost,
  getAllowedOrigins,
  getAuthorizedAdminEmails,
  isHttpsRequest,
  isSameHostOrigin,
  parseCookies,
  renderHttp403HtmlPage,
  SecurityAuditLogger,
  verifyFirebaseIdToken,
  verifySameOriginRequest,
  type VerifiedFirebaseUser,
} from './server/adminSecurity.ts';
import {
  ALLOWED_ONLINE_METHODS,
  createSignedPaymentReceipt,
  evaluateQrPaymentState,
  getIndianPostalZone,
  isValidIndianPinCode,
  validatePaymentMethodPolicy,
  verifyGatewayPaymentMatch,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  verifySignedPaymentReceipt,
  type AllowedOnlineMethod,
  type GatewayPaymentEntity,
  type GatewayQrEntity,
} from './server/paymentSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const parsedEnvPort = Number(process.env.PORT);
const PORT =
  Number.isInteger(parsedEnvPort) && parsedEnvPort > 0 && parsedEnvPort <= 65535
    ? parsedEnvPort
    : 3000;
const PAYMENT_SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ADMIN_SESSION_COOKIE = 'sb_admin_session';
const AUTH_ROLE_COOKIE = 'sb_auth_role';

function loadFirebaseConfig(): { projectId: string; databaseId: string; apiKey: string } {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      projectId?: string;
      firestoreDatabaseId?: string;
      apiKey?: string;
    };
    return {
      projectId: (parsed.projectId || '').trim(),
      databaseId: (parsed.firestoreDatabaseId || '(default)').trim(),
      apiKey: (parsed.apiKey || '').trim(),
    };
  } catch {
    return { projectId: '', databaseId: '(default)', apiKey: '' };
  }
}

const FIREBASE_CONFIG = loadFirebaseConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CONFIG.projectId;
const FIRESTORE_DATABASE_ID = FIREBASE_CONFIG.databaseId;
const FIREBASE_WEB_API_KEY = FIREBASE_CONFIG.apiKey;

interface IntentRecord {
  idempotencyKey: string;
  orderNumber: string;
  amountInr: number;
  amountPaise: number;
  paymentMethod: AllowedOnlineMethod;
  gatewayOrderId: string;
  qrCodeId?: string;
  qrImageUrl?: string;
  closeBy?: number;
  status: 'pending' | 'verified' | 'failed' | 'expired' | 'refunded';
  paymentId?: string;
  refundId?: string;
  receiptSignature?: string;
  createdAt: number;
}

export interface AdminRequestContext {
  uid: string;
  email: string;
  role: 'ADMIN';
  expiresAt: number;
  idleExpiresAt: number;
  sessionToken?: string;
  authSource: 'cookie' | 'bearer';
}

export interface ServerAppOptions {
  certsProvider?: () => Promise<Record<string, string>>;
  firestoreAdminChecker?: (uid: string, idToken: string) => Promise<boolean>;
  passwordResetDispatcher?: (email: string) => Promise<{ ok: boolean; status: number; code?: string }>;
  skipVite?: boolean;
  sessionManager?: AdminSessionManager;
  rateLimiter?: AuthRateLimiter;
  auditLogger?: SecurityAuditLogger;
  authorizedAdminEmails?: string[];
  allowedOrigins?: string[];
}

function getGatewayEnv() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    gatewayConfigured: Boolean(keyId && keySecret),
  };
}

function getRazorpayAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

function buildCookieOptions(req: Request, maxAgeMs: number) {
  const isHttps = isHttpsRequest(req);
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    partitioned: isHttps,
    path: '/',
    maxAge: maxAgeMs,
  };
}

function clearAuthCookies(req: Request, res: Response) {
  const isHttps = isHttpsRequest(req);
  const base = {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    partitioned: isHttps,
    path: '/',
  };
  res.clearCookie(ADMIN_SESSION_COOKIE, base);
  res.clearCookie(AUTH_ROLE_COOKIE, base);
}

export async function createServerApp(options: ServerAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);

  // Public health checks registered FIRST before all CORS, auth, CSRF, or body-parsing middleware
  // so Render and uptime monitors always receive HTTP 200 regardless of headers or origin.
  const healthPayload = {
    ok: true,
    status: 'healthy',
    service: 'SHOE BOX Backend API',
    store: 'SHOE BOX',
    codAvailable: false,
    shippingScope: 'IN',
  };
  app.options(['/healthz', '/api/health'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(204).end();
  });
  app.get(['/healthz', '/api/health'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json(healthPayload);
  });

  // Privacy safeguard: prevent search engines from indexing admin or auth routes
  app.use(['/admin', '/api/admin', '/api/auth'], (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  });

  // Always mark /api responses as JSON-oriented and never cacheable for auth endpoints
  app.use(['/api/admin', '/api/auth'], (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    next();
  });

  const intentByKey = new Map<string, IntentRecord>();
  const intentByQrId = new Map<string, IntentRecord>();
  const usedPaymentIds = new Map<string, string>();
  const webhookEventsProcessed = new Set<string>();

  const sessionManager =
    options.sessionManager ||
    new AdminSessionManager({ secret: ADMIN_SESSION_SECRET });
  const rateLimiter = options.rateLimiter || new AuthRateLimiter();
  const auditLogger = options.auditLogger || new SecurityAuditLogger(500);
  const authorizedEmails =
    options.authorizedAdminEmails || getAuthorizedAdminEmails();
  const allowedOrigins = (options.allowedOrigins || getAllowedOrigins()).map((o) =>
    o.trim().replace(/\/+$/, '').toLowerCase()
  );

  // Strict allowlist CORS support for split deployments (e.g. shoeboxstore.in -> Render API)
  // Also permits same-host Origin behind reverse proxies such as Render / Cloudflare.
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const rawOrigin = (req.header('origin') || '').trim().replace(/\/+$/, '');
    const normalizedOrigin = rawOrigin.toLowerCase();
    const requestHost = extractRequestHost(req);
    const originAllowed = Boolean(
      normalizedOrigin &&
        (allowedOrigins.includes(normalizedOrigin) ||
          isSameHostOrigin(normalizedOrigin, requestHost))
    );
    if (originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,Authorization,X-Requested-With,Accept'
      );
    }
    if (req.method === 'OPTIONS') {
      return res.status(originAllowed ? 204 : 403).end();
    }
    return next();
  });

  const dispatchPasswordResetEmail =
    options.passwordResetDispatcher ||
    (async (email: string) => {
      if (!FIREBASE_WEB_API_KEY) {
        return { ok: false, status: 503, code: 'FIREBASE_CONFIG_MISSING' };
      }
      const upstream = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestType: 'PASSWORD_RESET',
            email,
          }),
        }
      );
      if (upstream.ok) {
        return { ok: true, status: 200 };
      }
      let code = 'UPSTREAM_ERROR';
      try {
        const errBody = (await upstream.json()) as { error?: { message?: string } };
        if (errBody?.error?.message) {
          code = String(errBody.error.message).split(' ')[0];
        }
      } catch {
        // Ignore non-JSON upstream body
      }
      return { ok: false, status: upstream.status, code };
    });

  const firestoreAdminChecker =
    options.firestoreAdminChecker ||
    ((uid: string, idToken: string) =>
      checkFirestoreAdminRecord({
        projectId: FIREBASE_PROJECT_ID,
        databaseId: FIRESTORE_DATABASE_ID,
        uid,
        idToken,
      }));

  async function evaluateAdminWithFirestore(
    user: VerifiedFirebaseUser,
    idToken: string
  ) {
    const baseDecision = evaluateAdminAuthorization(user, authorizedEmails);
    if (baseDecision.authorized || !user.emailVerified) {
      return baseDecision;
    }
    const promoted = await firestoreAdminChecker(user.uid, idToken);
    return evaluateAdminAuthorization(user, authorizedEmails, {
      hasFirestoreAdminRecord: promoted,
    });
  }

  async function resolveCallerAuth(req: Request): Promise<{
    authenticated: boolean;
    role: 'ADMIN' | 'CUSTOMER' | 'GUEST';
    uid?: string;
    email?: string;
    expired?: boolean;
    invalidToken?: boolean;
    adminContext?: AdminRequestContext;
    reason?: string;
  }> {
    const authHeader = req.header('authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (bearer) {
      const tokenCheck = await verifyFirebaseIdToken({
        idToken: bearer,
        projectId: FIREBASE_PROJECT_ID,
        certsProvider: options.certsProvider,
      });
      if (!tokenCheck.valid || !tokenCheck.user) {
        return {
          authenticated: false,
          role: 'GUEST',
          invalidToken: true,
          reason: tokenCheck.error || 'Invalid or expired authentication token.',
        };
      }
      const decision = await evaluateAdminWithFirestore(tokenCheck.user, bearer);
      if (!decision.authorized) {
        return {
          authenticated: true,
          role: 'CUSTOMER',
          uid: tokenCheck.user.uid,
          email: tokenCheck.user.email,
          reason: decision.reason,
        };
      }
      const now = Date.now();
      return {
        authenticated: true,
        role: 'ADMIN',
        uid: tokenCheck.user.uid,
        email: tokenCheck.user.email,
        adminContext: {
          uid: tokenCheck.user.uid,
          email: tokenCheck.user.email,
          role: 'ADMIN',
          expiresAt: Math.min(tokenCheck.user.exp * 1000, now + sessionManager.standardMaxAgeMs),
          idleExpiresAt: now + sessionManager.idleTimeoutMs,
          authSource: 'bearer',
        },
      };
    }

    const cookies = parseCookies(req.header('cookie'));
    const adminCookie = cookies[ADMIN_SESSION_COOKIE];
    if (adminCookie) {
      const check = sessionManager.verifySessionToken(adminCookie);
      if (check.valid && check.payload && check.payload.role === 'ADMIN') {
        return {
          authenticated: true,
          role: 'ADMIN',
          uid: check.payload.uid,
          email: check.payload.email,
          adminContext: {
            uid: check.payload.uid,
            email: check.payload.email,
            role: 'ADMIN',
            expiresAt: check.payload.expiresAt,
            idleExpiresAt: check.payload.idleExpiresAt,
            sessionToken: adminCookie,
            authSource: 'cookie',
          },
        };
      }
      if (check.expired || check.revoked) {
        return {
          authenticated: false,
          role: 'GUEST',
          expired: true,
          reason: check.revoked
            ? 'Administrator session has been signed out.'
            : 'Administrator session expired due to timeout.',
        };
      }
    }

    const roleCookie = cookies[AUTH_ROLE_COOKIE];
    if (roleCookie) {
      const roleCheck = sessionManager.verifySessionToken(roleCookie);
      if (roleCheck.valid && roleCheck.payload && roleCheck.payload.role === 'CUSTOMER') {
        return {
          authenticated: true,
          role: 'CUSTOMER',
          uid: roleCheck.payload.uid,
          email: roleCheck.payload.email,
          reason: 'Authenticated customer accounts cannot access SHOE BOX administration.',
        };
      }
    }

    return {
      authenticated: false,
      role: 'GUEST',
      reason: 'Authentication required to access SHOE BOX administration.',
    };
  }

  async function requireAdminApi(req: Request, res: Response, next: NextFunction) {
    try {
      const ip = extractClientIp(req);
      const ua = req.header('user-agent') || '';
      const resolved = await resolveCallerAuth(req);

    if (!resolved.authenticated || !resolved.adminContext) {
      if (resolved.authenticated && resolved.role === 'CUSTOMER') {
        auditLogger.log({
          eventType: 'unauthorized_admin_access',
          statusCode: 403,
          path: req.originalUrl,
          method: req.method,
          ip,
          actorEmail: resolved.email,
          actorUid: resolved.uid,
          userAgent: ua,
          detail: resolved.reason || 'Authenticated non-admin blocked from admin API.',
        });
        return res.status(403).json({
          error: 'Forbidden: Administrator privileges are required.',
          code: 'ADMIN_FORBIDDEN',
        });
      }

      if (resolved.expired) {
        clearAuthCookies(req, res);
      }

      auditLogger.log({
        eventType: resolved.expired
          ? 'admin_session_expired'
          : resolved.invalidToken
            ? 'invalid_token_rejected'
            : 'unauthenticated_admin_access',
        statusCode: 401,
        path: req.originalUrl,
        method: req.method,
        ip,
        userAgent: ua,
        detail: resolved.reason || 'Unauthenticated request blocked from admin API.',
      });
      return res.status(401).json({
        error: resolved.reason || 'Authentication required.',
        code: resolved.expired ? 'SESSION_EXPIRED' : 'UNAUTHENTICATED',
      });
    }

    if (
      resolved.adminContext.authSource === 'cookie' &&
      !verifySameOriginRequest(req, allowedOrigins)
    ) {
      auditLogger.log({
        eventType: 'csrf_origin_rejected',
        statusCode: 403,
        path: req.originalUrl,
        method: req.method,
        ip,
        actorEmail: resolved.email,
        actorUid: resolved.uid,
        userAgent: ua,
        detail: 'Cross-origin mutating request rejected on cookie-authenticated admin API.',
      });
      return res.status(403).json({
        error: 'Forbidden: Cross-origin request check failed.',
        code: 'CSRF_ORIGIN_MISMATCH',
      });
    }

    res.locals.adminAuth = resolved.adminContext;
    return next();
    } catch (err) {
      return next(err);
    }
  }

  // Webhook endpoint MUST read exact raw body bytes before JSON body parser runs
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      const { webhookSecret } = getGatewayEnv();
      const signature = req.header('x-razorpay-signature') || '';
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''));

      if (!webhookSecret) {
        return res.status(503).json({
          received: false,
          error: 'Payment webhook secret is not configured on the server.',
        });
      }

      if (!verifyRazorpayWebhookSignature({ rawBody, signature, webhookSecret })) {
        return res.status(401).json({
          received: false,
          error: 'Invalid webhook signature.',
        });
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        return res.status(400).json({ received: false, error: 'Malformed webhook JSON.' });
      }

      const eventId =
        req.header('x-razorpay-event-id') ||
        `${String(payload.event || '')}:${signature.slice(0, 16)}`;
      if (webhookEventsProcessed.has(eventId)) {
        return res.status(200).json({ received: true, deduplicated: true });
      }
      webhookEventsProcessed.add(eventId);

      const eventType = String(payload.event || '');
      const eventPayload = payload.payload as
        | {
            payment?: { entity?: GatewayPaymentEntity };
            qr_code?: { entity?: GatewayQrEntity };
            refund?: { entity?: { id?: string; payment_id?: string; status?: string } };
          }
        | undefined;

      const paymentEntity = eventPayload?.payment?.entity;
      const qrEntity = eventPayload?.qr_code?.entity;
      const refundEntity = eventPayload?.refund?.entity;

      if (eventType === 'qr_code.credited' && qrEntity?.id && paymentEntity?.id) {
        const rec = intentByQrId.get(qrEntity.id);
        if (rec) {
          const match = verifyGatewayPaymentMatch({
            gatewayPayment: paymentEntity,
            expectedAmountPaise: rec.amountPaise,
          });
          const existingOwner = usedPaymentIds.get(paymentEntity.id);
          if (match.valid && (!existingOwner || existingOwner === rec.idempotencyKey)) {
            rec.status = 'verified';
            rec.paymentId = paymentEntity.id;
            rec.receiptSignature = createSignedPaymentReceipt({
              idempotencyKey: rec.idempotencyKey,
              orderNumber: rec.orderNumber,
              gatewayOrderId: rec.gatewayOrderId,
              paymentId: paymentEntity.id,
              amountInr: rec.amountInr,
              signingSecret: PAYMENT_SIGNING_SECRET,
            });
            usedPaymentIds.set(paymentEntity.id, rec.idempotencyKey);
          }
        }
      } else if (eventType === 'qr_code.closed' && qrEntity?.id) {
        const rec = intentByQrId.get(qrEntity.id);
        if (rec && rec.status === 'pending' && Number(qrEntity.payments_count_received || 0) === 0) {
          rec.status = 'expired';
        }
      } else if (paymentEntity && typeof paymentEntity === 'object') {
        const gatewayOrderId = String(paymentEntity.order_id || '');
        const paymentId = String(paymentEntity.id || '');
        for (const rec of intentByKey.values()) {
          if (rec.gatewayOrderId === gatewayOrderId) {
            if (eventType === 'payment.captured') {
              const match = verifyGatewayPaymentMatch({
                gatewayPayment: paymentEntity,
                expectedAmountPaise: rec.amountPaise,
                expectedGatewayOrderId: gatewayOrderId,
              });
              const existingOwner = paymentId ? usedPaymentIds.get(paymentId) : undefined;
              if (match.valid && paymentId && (!existingOwner || existingOwner === rec.idempotencyKey)) {
                rec.status = 'verified';
                rec.paymentId = paymentId;
                rec.receiptSignature = createSignedPaymentReceipt({
                  idempotencyKey: rec.idempotencyKey,
                  orderNumber: rec.orderNumber,
                  gatewayOrderId,
                  paymentId,
                  amountInr: rec.amountInr,
                  signingSecret: PAYMENT_SIGNING_SECRET,
                });
                usedPaymentIds.set(paymentId, rec.idempotencyKey);
              }
            } else if (eventType === 'payment.failed' && rec.status !== 'verified') {
              rec.status = 'failed';
            }
          }
        }
      } else if (eventType === 'refund.processed' && refundEntity?.payment_id) {
        for (const rec of intentByKey.values()) {
          if (rec.paymentId === refundEntity.payment_id) {
            rec.status = 'refunded';
            rec.refundId = refundEntity.id;
          }
        }
      }

      return res.status(200).json({ received: true });
    }
  );

  app.use(express.json({ limit: '512kb' }));

  // ---------------------------------------------------------------------------
  // Server-Side Auth Session, Admin RBAC Verification, Rate Limit & Logout
  // ---------------------------------------------------------------------------
  app.post('/api/auth/session', async (req: Request, res: Response) => {
    try {
      const authHeader = req.header('authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!bearer) {
        return res.status(401).json({ error: 'Authentication token required.' });
      }
      const tokenCheck = await verifyFirebaseIdToken({
        idToken: bearer,
        projectId: FIREBASE_PROJECT_ID,
        certsProvider: options.certsProvider,
      });
      if (!tokenCheck.valid || !tokenCheck.user) {
        return res.status(401).json({ error: tokenCheck.error || 'Invalid token.' });
      }
      const decision = await evaluateAdminWithFirestore(tokenCheck.user, bearer);
      const issuedRole = sessionManager.issueSession({
        uid: tokenCheck.user.uid,
        email: tokenCheck.user.email,
        role: decision.authorized ? 'ADMIN' : 'CUSTOMER',
        rememberMe: true,
      });
      res.cookie(
        AUTH_ROLE_COOKIE,
        issuedRole.token,
        buildCookieOptions(req, sessionManager.rememberMaxAgeMs)
      );
      if (!decision.authorized) {
        const cookies = parseCookies(req.header('cookie'));
        if (cookies[ADMIN_SESSION_COOKIE]) {
          sessionManager.revokeSessionToken(cookies[ADMIN_SESSION_COOKIE]);
          const isHttps = isHttpsRequest(req);
          res.clearCookie(ADMIN_SESSION_COOKIE, {
            httpOnly: true,
            secure: isHttps,
            sameSite: isHttps ? 'none' : 'lax',
            partitioned: isHttps,
            path: '/',
          });
        }
      }
      return res.json({
        authenticated: true,
        role: decision.authorized ? 'ADMIN' : 'CUSTOMER',
        email: tokenCheck.user.email,
      });
    } catch {
      return res.status(500).json({
        authenticated: false,
        error: 'Unable to synchronize authentication session.',
      });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const cookies = parseCookies(req.header('cookie'));
    if (cookies[ADMIN_SESSION_COOKIE]) {
      sessionManager.revokeSessionToken(cookies[ADMIN_SESSION_COOKIE]);
    }
    clearAuthCookies(req, res);
    return res.json({ loggedOut: true });
  });

  app.post('/api/admin/auth/precheck', (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const check = rateLimiter.checkLoginAllowed(ip, email);
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSec));
      auditLogger.log({
        eventType: 'admin_login_rate_limited',
        statusCode: 429,
        path: req.originalUrl,
        method: req.method,
        ip,
        actorEmail: email || undefined,
        userAgent: req.header('user-agent') || '',
        detail: `Rate limit blocked login attempt (${check.retryAfterSec}s remaining).`,
      });
      return res.status(429).json({
        allowed: false,
        retryAfterSec: check.retryAfterSec,
        error: `Too many failed login attempts. Try again in ${Math.ceil(check.retryAfterSec / 60)} minute(s).`,
      });
    }
    return res.json({
      allowed: true,
      remainingAttempts: check.remainingAttempts,
    });
  });

  app.post('/api/admin/auth/record-attempt', (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const reason =
      typeof req.body?.reason === 'string'
        ? req.body.reason.slice(0, 140)
        : 'Failed admin authentication attempt';
    const nextState = rateLimiter.recordLoginFailure(ip, email);

    auditLogger.log({
      eventType: nextState.allowed ? 'admin_login_failed' : 'admin_login_rate_limited',
      statusCode: nextState.allowed ? 401 : 429,
      path: req.originalUrl,
      method: req.method,
      ip,
      actorEmail: email || undefined,
      userAgent: req.header('user-agent') || '',
      detail: reason,
    });

    if (!nextState.allowed) {
      res.setHeader('Retry-After', String(nextState.retryAfterSec));
      return res.status(429).json({
        allowed: false,
        retryAfterSec: nextState.retryAfterSec,
        remainingAttempts: 0,
        error: `Too many failed login attempts. Account sign-in temporarily locked for ${Math.ceil(nextState.retryAfterSec / 60)} minute(s).`,
      });
    }

    return res.json({
      allowed: true,
      remainingAttempts: nextState.remainingAttempts,
    });
  });

  app.post('/api/admin/auth/reset-check', (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ allowed: false, error: 'Enter a valid email address.' });
    }
    const check = rateLimiter.consumePasswordResetRequest(ip, email);
    auditLogger.log({
      eventType: 'admin_password_reset_requested',
      statusCode: check.allowed ? 200 : 429,
      path: req.originalUrl,
      method: req.method,
      ip,
      actorEmail: email,
      userAgent: req.header('user-agent') || '',
      detail: check.allowed
        ? 'Admin password reset requested.'
        : `Password reset rate limited (${check.retryAfterSec}s).`,
    });
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSec));
      return res.status(429).json({
        allowed: false,
        retryAfterSec: check.retryAfterSec,
        error: `Too many password reset requests. Wait ${Math.ceil(check.retryAfterSec / 60)} minute(s) before trying again.`,
      });
    }
    return res.json({ allowed: true });
  });

  app.post('/api/admin/auth/password-reset', async (req: Request, res: Response) => {
    try {
      const ip = extractClientIp(req);
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_EMAIL',
          error: 'Enter a valid email address.',
        });
      }

      const limitCheck = rateLimiter.consumePasswordResetRequest(ip, email);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        auditLogger.log({
          eventType: 'admin_password_reset_requested',
          statusCode: 429,
          path: req.originalUrl,
          method: req.method,
          ip,
          actorEmail: email,
          userAgent: req.header('user-agent') || '',
          detail: `Password reset rate limited (${limitCheck.retryAfterSec}s).`,
        });
        return res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          retryAfterSec: limitCheck.retryAfterSec,
          error: `Too many password reset requests. Wait ${Math.ceil(limitCheck.retryAfterSec / 60)} minute(s) before trying again.`,
        });
      }

      const dispatch = await dispatchPasswordResetEmail(email);
      // Do not reveal whether a given email exists in Firebase Authentication
      if (dispatch.ok || dispatch.code === 'EMAIL_NOT_FOUND') {
        auditLogger.log({
          eventType: 'admin_password_reset_requested',
          statusCode: 200,
          path: req.originalUrl,
          method: req.method,
          ip,
          actorEmail: email,
          userAgent: req.header('user-agent') || '',
          detail: dispatch.ok
            ? 'Password reset email dispatched via Firebase Authentication.'
            : 'Password reset requested (non-enumerating response returned).',
        });
        return res.json({
          ok: true,
          message: `If an authorized Email/Password administrator account exists for ${email}, a password reset link has been sent.`,
        });
      }

      if (dispatch.code === 'OPERATION_NOT_ALLOWED') {
        return res.status(503).json({
          ok: false,
          code: 'EMAIL_AUTH_DISABLED',
          error:
            'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication → Sign-in method or sign in with Google.',
        });
      }

      if (dispatch.code === 'TOO_MANY_ATTEMPTS_TRY_LATER') {
        return res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Too many reset attempts. Wait a few minutes before requesting another link.',
        });
      }

      return res.status(502).json({
        ok: false,
        code: dispatch.code || 'RESET_DISPATCH_FAILED',
        error: 'Unable to dispatch password reset email right now. Please try again shortly.',
      });
    } catch {
      return res.status(500).json({
        ok: false,
        code: 'INTERNAL_SERVER_ERROR',
        error: 'Unable to process password reset request right now.',
      });
    }
  });

  // Restrict first-time owner account setup strictly to authorized owner emails (never stores/accepts passwords)
  app.post('/api/admin/auth/owner-setup-check', (req: Request, res: Response) => {
    const ip = extractClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        allowed: false,
        error: 'Enter a valid email address.',
        code: 'INVALID_EMAIL',
      });
    }
    const rateCheck = rateLimiter.checkLoginAllowed(ip, email);
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
      return res.status(429).json({
        allowed: false,
        retryAfterSec: rateCheck.retryAfterSec,
        error: `Too many attempts. Try again in ${Math.ceil(rateCheck.retryAfterSec / 60)} minute(s).`,
        code: 'RATE_LIMITED',
      });
    }
    if (!authorizedEmails.includes(email)) {
      rateLimiter.recordLoginFailure(ip, email);
      auditLogger.log({
        eventType: 'unauthorized_admin_access',
        statusCode: 403,
        path: req.originalUrl,
        method: req.method,
        ip,
        actorEmail: email,
        userAgent: req.header('user-agent') || '',
        detail: 'Blocked non-owner email from first-time administrator setup.',
      });
      return res.status(403).json({
        allowed: false,
        error:
          'First-time admin setup is restricted to the official SHOE BOX store owner account. Customer accounts remain normal users.',
        code: 'OWNER_SETUP_FORBIDDEN',
      });
    }
    auditLogger.log({
      eventType: 'admin_password_reset_requested',
      statusCode: 200,
      path: req.originalUrl,
      method: req.method,
      ip,
      actorEmail: email,
      userAgent: req.header('user-agent') || '',
      detail: 'Authorized owner initiated first-time account provisioning check.',
    });
    return res.json({
      allowed: true,
      email,
    });
  });

  // Block any public admin registration route explicitly
  app.all('/api/admin/register', (req: Request, res: Response) => {
    auditLogger.log({
      eventType: 'unauthorized_admin_access',
      statusCode: 403,
      path: req.originalUrl,
      method: req.method,
      ip: extractClientIp(req),
      userAgent: req.header('user-agent') || '',
      detail: 'Blocked attempt to access non-existent public admin registration.',
    });
    return res.status(403).json({
      error: 'Public administrator registration is disabled.',
      code: 'ADMIN_REGISTRATION_DISABLED',
    });
  });

  app.post('/api/admin/session', async (req: Request, res: Response) => {
    try {
      const ip = extractClientIp(req);
      const ua = req.header('user-agent') || '';
      const authHeader = req.header('authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

      if (!bearer) {
        auditLogger.log({
          eventType: 'unauthenticated_admin_access',
          statusCode: 401,
          path: req.originalUrl,
          method: req.method,
          ip,
          userAgent: ua,
          detail: 'Missing Firebase ID token during admin session creation.',
        });
        return res.status(401).json({
          authorized: false,
          error: 'Authentication required. Sign in first.',
          code: 'UNAUTHENTICATED',
        });
      }

      const tokenCheck = await verifyFirebaseIdToken({
        idToken: bearer,
        projectId: FIREBASE_PROJECT_ID,
        certsProvider: options.certsProvider,
      });

      if (!tokenCheck.valid || !tokenCheck.user) {
        auditLogger.log({
          eventType: 'invalid_token_rejected',
          statusCode: 401,
          path: req.originalUrl,
          method: req.method,
          ip,
          userAgent: ua,
          detail: tokenCheck.error || 'Rejected invalid Firebase ID token.',
        });
        return res.status(401).json({
          authorized: false,
          error: tokenCheck.error || 'Invalid or expired Firebase session.',
          code: 'INVALID_TOKEN',
        });
      }

      const rateCheck = rateLimiter.checkLoginAllowed(ip, tokenCheck.user.email);
      if (!rateCheck.allowed) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
        return res.status(429).json({
          authorized: false,
          error: `Too many failed attempts. Try again in ${Math.ceil(rateCheck.retryAfterSec / 60)} minute(s).`,
          retryAfterSec: rateCheck.retryAfterSec,
        });
      }

      const decision = await evaluateAdminWithFirestore(tokenCheck.user, bearer);
      if (!decision.authorized) {
        // Mark browser session explicitly as CUSTOMER so direct /admin GET receives HTTP 403
        const custRole = sessionManager.issueSession({
          uid: tokenCheck.user.uid,
          email: tokenCheck.user.email,
          role: 'CUSTOMER',
          rememberMe: true,
        });
        res.cookie(
          AUTH_ROLE_COOKIE,
          custRole.token,
          buildCookieOptions(req, sessionManager.rememberMaxAgeMs)
        );

        auditLogger.log({
          eventType: 'unauthorized_admin_access',
          statusCode: 403,
          path: req.originalUrl,
          method: req.method,
          ip,
          actorEmail: tokenCheck.user.email,
          actorUid: tokenCheck.user.uid,
          userAgent: ua,
          detail: decision.reason,
        });

        return res.status(403).json({
          authorized: false,
          error: decision.reason,
          code: 'ADMIN_FORBIDDEN',
        });
      }

      const rememberMe = req.body?.rememberMe !== false;
      rateLimiter.resetLoginFailures(ip, tokenCheck.user.email);

      const adminSess = sessionManager.issueSession({
        uid: tokenCheck.user.uid,
        email: tokenCheck.user.email,
        role: 'ADMIN',
        rememberMe,
      });
      const adminRole = sessionManager.issueSession({
        uid: tokenCheck.user.uid,
        email: tokenCheck.user.email,
        role: 'ADMIN',
        rememberMe,
      });

      const maxAgeMs = rememberMe
        ? sessionManager.rememberMaxAgeMs
        : sessionManager.standardMaxAgeMs;

      res.cookie(ADMIN_SESSION_COOKIE, adminSess.token, buildCookieOptions(req, maxAgeMs));
      res.cookie(AUTH_ROLE_COOKIE, adminRole.token, buildCookieOptions(req, maxAgeMs));

      auditLogger.log({
        eventType: 'admin_login_success',
        statusCode: 200,
        path: req.originalUrl,
        method: req.method,
        ip,
        actorEmail: tokenCheck.user.email,
        actorUid: tokenCheck.user.uid,
        userAgent: ua,
        detail: 'Verified administrator session created.',
      });

      return res.json({
        authorized: true,
        role: 'ADMIN',
        uid: tokenCheck.user.uid,
        email: tokenCheck.user.email,
        expiresAt: adminSess.payload.expiresAt,
        idleExpiresAt: adminSess.payload.idleExpiresAt,
      });
    } catch {
      return res.status(500).json({
        authorized: false,
        error: 'Internal authentication error while establishing admin session.',
        code: 'SERVER_AUTH_ERROR',
      });
    }
  });

  app.post('/api/admin/logout', async (req: Request, res: Response) => {
    const cookies = parseCookies(req.header('cookie'));
    const adminCookie = cookies[ADMIN_SESSION_COOKIE];
    let actorEmail: string | undefined;
    let actorUid: string | undefined;
    if (adminCookie) {
      const check = sessionManager.verifySessionToken(adminCookie);
      actorEmail = check.payload?.email;
      actorUid = check.payload?.uid;
      sessionManager.revokeSessionToken(adminCookie);
    }
    clearAuthCookies(req, res);
    auditLogger.log({
      eventType: 'admin_logout',
      statusCode: 200,
      path: req.originalUrl,
      method: req.method,
      ip: extractClientIp(req),
      actorEmail,
      actorUid,
      userAgent: req.header('user-agent') || '',
      detail: 'Administrator logged out and server session revoked.',
    });
    return res.json({ loggedOut: true });
  });

  // ---------------------------------------------------------------------------
  // Protected Admin Endpoints (401 Unauthenticated, 403 Unauthorized, 404 Catch-All)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/session', requireAdminApi, (_req: Request, res: Response) => {
    const adminAuth = res.locals.adminAuth as AdminRequestContext;
    return res.json({
      authorized: true,
      role: 'ADMIN',
      uid: adminAuth.uid,
      email: adminAuth.email,
      expiresAt: adminAuth.expiresAt,
      idleExpiresAt: adminAuth.idleExpiresAt,
    });
  });

  app.post('/api/admin/session/refresh', requireAdminApi, (req: Request, res: Response) => {
    const adminAuth = res.locals.adminAuth as AdminRequestContext;
    if (adminAuth.sessionToken) {
      const refreshed = sessionManager.refreshAdminSession(adminAuth.sessionToken);
      if (!refreshed.ok || !refreshed.payload) {
        clearAuthCookies(req, res);
        return res.status(401).json({
          error: 'Session expired. Please sign in again.',
          code: 'SESSION_EXPIRED',
        });
      }
      return res.json({
        authorized: true,
        role: 'ADMIN',
        expiresAt: refreshed.payload.expiresAt,
        idleExpiresAt: refreshed.payload.idleExpiresAt,
      });
    }
    return res.json({
      authorized: true,
      role: 'ADMIN',
      expiresAt: adminAuth.expiresAt,
      idleExpiresAt: Date.now() + sessionManager.idleTimeoutMs,
    });
  });

  app.get('/api/admin/overview', requireAdminApi, (_req: Request, res: Response) => {
    const adminAuth = res.locals.adminAuth as AdminRequestContext;
    const { gatewayConfigured, webhookSecret } = getGatewayEnv();
    const recentLogs = auditLogger.list(100);
    const blockedOrUnauthorizedCount = recentLogs.filter(
      (ev) => ev.statusCode === 401 || ev.statusCode === 403 || ev.statusCode === 429
    ).length;

    return res.json({
      adminEmail: adminAuth.email,
      role: 'ADMIN',
      authorizedAdminEmails: authorizedEmails,
      sessionExpiresAt: adminAuth.expiresAt,
      idleExpiresAt: adminAuth.idleExpiresAt,
      activeAdminSessions: sessionManager.getActiveAdminCount(),
      activeLockouts: rateLimiter.getActiveLockoutCount(),
      blockedAttemptsCount: blockedOrUnauthorizedCount,
      gatewayConfigured,
      webhookConfigured: Boolean(webhookSecret),
      intentCount: intentByKey.size,
      codAvailable: false,
    });
  });

  app.get('/api/admin/security-logs', requireAdminApi, (_req: Request, res: Response) => {
    return res.json({
      logs: auditLogger.list(150),
      activeAdminSessions: sessionManager.getActiveAdminCount(),
      activeLockouts: rateLimiter.getActiveLockoutCount(),
    });
  });

  app.get('/api/admin/payments/intents', requireAdminApi, (_req: Request, res: Response) => {
    const intents = Array.from(intentByKey.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 100)
      .map((rec) => ({
        idempotencyKey: rec.idempotencyKey,
        orderNumber: rec.orderNumber,
        amountInr: rec.amountInr,
        paymentMethod: rec.paymentMethod,
        gatewayOrderId: rec.gatewayOrderId,
        qrCodeId: rec.qrCodeId,
        status: rec.status,
        paymentId: rec.paymentId,
        refundId: rec.refundId,
        createdAt: rec.createdAt,
      }));
    return res.json({ intents });
  });

  // Protected Server-Side Validation Guards for Admin Operations (Products, Orders, Inventory, Payment Settings, Customers)
  app.post('/api/admin/products/validate', requireAdminApi, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const sellingPrice = Number(body.sellingPrice);
    const mrp = Number(body.mrp);
    const stockQuantity = Number(body.stockQuantity ?? 0);

    if (!name || name.length > 140) {
      return res.status(400).json({ valid: false, error: 'Product name must be 1–140 characters.' });
    }
    if (!sku || sku.length > 64) {
      return res.status(400).json({ valid: false, error: 'Valid SKU is required.' });
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice <= 0 || !Number.isFinite(mrp) || mrp < sellingPrice) {
      return res.status(400).json({
        valid: false,
        error: 'Selling price must be positive and cannot exceed MRP.',
      });
    }
    if (!Number.isFinite(stockQuantity) || stockQuantity < 0) {
      return res.status(400).json({ valid: false, error: 'Stock quantity cannot be negative.' });
    }
    return res.json({ valid: true, authorized: true });
  });

  app.post('/api/admin/orders/validate-transition', requireAdminApi, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const requestedPaymentStatus = typeof body.paymentStatus === 'string' ? body.paymentStatus : '';
    const hasGatewayProof = Boolean(body.hasGatewayProof);
    if (requestedPaymentStatus === 'Paid' && !hasGatewayProof) {
      return res.status(403).json({
        valid: false,
        error: 'Unverified transactions cannot be manually marked as Paid.',
      });
    }
    return res.json({ valid: true, authorized: true });
  });

  app.post('/api/admin/inventory/validate-adjustment', requireAdminApi, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const newTotal = Number(body.newTotal);
    if (!Number.isFinite(newTotal) || newTotal < 0 || newTotal > 100000) {
      return res.status(400).json({ valid: false, error: 'Adjusted stock must be between 0 and 100,000.' });
    }
    return res.json({ valid: true, authorized: true });
  });

  app.post('/api/admin/payment-settings/validate', requireAdminApi, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.codEnabled === true) {
      return res.status(400).json({
        valid: false,
        error: 'Cash on Delivery cannot be enabled on SHOE BOX.',
      });
    }
    const { gatewayConfigured } = getGatewayEnv();
    return res.json({
      valid: true,
      authorized: true,
      gatewayConfigured,
      codAvailable: false,
    });
  });

  app.get('/api/admin/customers/audit-guard', requireAdminApi, (req: Request, res: Response) => {
    const adminAuth = res.locals.adminAuth as AdminRequestContext;
    return res.json({
      authorized: true,
      adminEmail: adminAuth.email,
      checkedAt: new Date().toISOString(),
    });
  });

  // Any unmatched /api/admin/* path returns 401/403 first via requireAdminApi, then 404 Not Found
  app.use('/api/admin', requireAdminApi, (_req: Request, res: Response) => {
    return res.status(404).json({
      error: 'Admin API resource not found.',
      code: 'ADMIN_RESOURCE_NOT_FOUND',
    });
  });

  // ---------------------------------------------------------------------------
  // Public Checkout & Shipping Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const { gatewayConfigured, keyId } = getGatewayEnv();
    res.json({
      gatewayConfigured,
      qrSupported: gatewayConfigured,
      provider: 'razorpay',
      keyId: gatewayConfigured ? keyId : '',
      currency: 'INR',
      supportedMethods: gatewayConfigured
        ? ['UPI_QR', 'UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'UPI_OTHER', 'ONLINE_GATEWAY']
        : [],
      allMethodsCatalog: ALLOWED_ONLINE_METHODS,
      codAvailable: false,
    });
  });

  app.post('/api/shipping/validate-pin', (req: Request, res: Response) => {
    const pinCode = typeof req.body?.pinCode === 'string' ? req.body.pinCode.trim() : '';
    if (!isValidIndianPinCode(pinCode)) {
      return res.status(400).json({
        valid: false,
        error: 'Enter a valid 6-digit Indian PIN code (first digit 1-9).',
      });
    }
    return res.json({
      valid: true,
      pinCode,
      region: getIndianPostalZone(pinCode),
      country: 'India',
    });
  });

  app.post('/api/payments/create-intent', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const methodCheck = validatePaymentMethodPolicy(body.paymentMethod);
    if (!methodCheck.valid || !methodCheck.normalized) {
      return res.status(400).json({ error: methodCheck.error });
    }

    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const pinCode = typeof body.pinCode === 'string' ? body.pinCode.trim() : '';
    const amountInr = Number(body.amountInr);

    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
      return res.status(400).json({ error: 'Invalid payment idempotency key.' });
    }
    if (!orderNumber || orderNumber.length < 4 || orderNumber.length > 40) {
      return res.status(400).json({ error: 'Invalid order reference number.' });
    }
    if (!isValidIndianPinCode(pinCode)) {
      return res.status(400).json({
        error: 'India-wide delivery requires a valid 6-digit PIN code.',
      });
    }
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 5000000) {
      return res.status(400).json({ error: 'Order total must be greater than zero.' });
    }

    const { gatewayConfigured, keyId, keySecret } = getGatewayEnv();
    if (!gatewayConfigured) {
      return res.status(503).json({
        gatewayConfigured: false,
        error:
          'Online payment gateway is not configured on the server yet. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets.',
      });
    }

    const existing = intentByKey.get(idempotencyKey);
    if (existing) {
      if (existing.status === 'verified') {
        return res.status(409).json({
          duplicate: true,
          error: 'Payment for this checkout session has already been verified.',
        });
      }
      if (
        existing.status === 'pending' &&
        Math.round(existing.amountInr) === Math.round(amountInr)
      ) {
        return res.json({
          gatewayConfigured: true,
          keyId,
          gatewayOrderId: existing.gatewayOrderId,
          amountPaise: existing.amountPaise,
          currency: 'INR',
          idempotencyKey,
          reused: true,
        });
      }
    }

    const amountPaise = Math.round(amountInr * 100);
    try {
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: getRazorpayAuthHeader(keyId, keySecret),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: orderNumber,
          notes: {
            idempotencyKey,
            orderNumber,
            paymentMethod: methodCheck.normalized,
            pinCode,
          },
        }),
      });

      const rzpData = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
      if (!rzpRes.ok || !rzpData.id) {
        return res.status(502).json({
          error:
            rzpData.error?.description ||
            'Unable to initialize payment gateway order. Please try again.',
        });
      }

      const record: IntentRecord = {
        idempotencyKey,
        orderNumber,
        amountInr,
        amountPaise,
        paymentMethod: methodCheck.normalized,
        gatewayOrderId: rzpData.id,
        status: 'pending',
        createdAt: Date.now(),
      };
      intentByKey.set(idempotencyKey, record);

      return res.json({
        gatewayConfigured: true,
        keyId,
        gatewayOrderId: rzpData.id,
        amountPaise,
        currency: 'INR',
        idempotencyKey,
      });
    } catch {
      return res.status(502).json({
        error: 'Unable to reach online payment gateway. Please retry shortly.',
      });
    }
  });

  app.post('/api/payments/create-qr', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const methodCheck = validatePaymentMethodPolicy(body.paymentMethod || 'UPI_QR');
    if (!methodCheck.valid || !methodCheck.normalized) {
      return res.status(400).json({ error: methodCheck.error });
    }

    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const pinCode = typeof body.pinCode === 'string' ? body.pinCode.trim() : '';
    const amountInr = Number(body.amountInr);

    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
      return res.status(400).json({ error: 'Invalid payment idempotency key.' });
    }
    if (!orderNumber || orderNumber.length < 4 || orderNumber.length > 40) {
      return res.status(400).json({ error: 'Invalid order reference number.' });
    }
    if (!isValidIndianPinCode(pinCode)) {
      return res.status(400).json({
        error: 'India-wide delivery requires a valid 6-digit PIN code.',
      });
    }
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 5000000) {
      return res.status(400).json({ error: 'Order total must be greater than zero.' });
    }

    const { gatewayConfigured, keyId, keySecret } = getGatewayEnv();
    if (!gatewayConfigured) {
      return res.status(503).json({
        gatewayConfigured: false,
        error:
          'Dynamic UPI QR payments require server Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET).',
      });
    }

    const existing = intentByKey.get(idempotencyKey);
    const nowSec = Math.floor(Date.now() / 1000);
    if (existing) {
      if (existing.status === 'verified') {
        return res.status(409).json({
          duplicate: true,
          error: 'Payment for this checkout session has already been verified.',
        });
      }
      if (
        existing.status === 'pending' &&
        existing.qrCodeId &&
        existing.qrImageUrl &&
        existing.closeBy &&
        existing.closeBy > nowSec + 30 &&
        Math.round(existing.amountInr) === Math.round(amountInr)
      ) {
        return res.json({
          gatewayConfigured: true,
          keyId,
          idempotencyKey,
          orderNumber: existing.orderNumber,
          gatewayOrderId: existing.gatewayOrderId,
          qrCodeId: existing.qrCodeId,
          qrImageUrl: existing.qrImageUrl,
          qrProxyUrl: `/api/payments/qr-image/${encodeURIComponent(existing.qrCodeId)}`,
          amountInr: existing.amountInr,
          amountPaise: existing.amountPaise,
          currency: 'INR',
          closeBy: existing.closeBy,
          expiresAtMs: existing.closeBy * 1000,
          reused: true,
        });
      }
    }

    const amountPaise = Math.round(amountInr * 100);
    const closeBy = nowSec + 15 * 60;

    try {
      const authHeader = getRazorpayAuthHeader(keyId, keySecret);

      const ordRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: orderNumber,
          notes: {
            idempotencyKey,
            orderNumber,
            paymentMethod: 'UPI_QR',
            pinCode,
          },
        }),
      });
      const ordData = (await ordRes.json()) as { id?: string; error?: { description?: string } };
      if (!ordRes.ok || !ordData.id) {
        return res.status(502).json({
          error:
            ordData.error?.description ||
            'Unable to initialize Razorpay order reference for UPI QR.',
        });
      }

      const qrRes = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'upi_qr',
          name: `SHOE BOX ${orderNumber}`,
          usage: 'single_use',
          fixed_amount: true,
          payment_amount: amountPaise,
          description: `SHOE BOX Order ${orderNumber}`,
          close_by: closeBy,
          notes: {
            idempotencyKey,
            orderNumber,
            gatewayOrderId: ordData.id,
            pinCode,
          },
        }),
      });

      const qrData = (await qrRes.json()) as GatewayQrEntity & {
        error?: { description?: string };
      };

      if (!qrRes.ok || !qrData.id || !qrData.image_url) {
        return res.status(502).json({
          error:
            qrData.error?.description ||
            'Unable to generate dynamic UPI QR code from Razorpay. Ensure UPI QR Codes API is enabled on your Razorpay account.',
        });
      }

      const record: IntentRecord = {
        idempotencyKey,
        orderNumber,
        amountInr,
        amountPaise,
        paymentMethod: methodCheck.normalized,
        gatewayOrderId: ordData.id,
        qrCodeId: qrData.id,
        qrImageUrl: qrData.image_url,
        closeBy: qrData.close_by || closeBy,
        status: 'pending',
        createdAt: Date.now(),
      };

      intentByKey.set(idempotencyKey, record);
      intentByQrId.set(qrData.id, record);

      return res.json({
        gatewayConfigured: true,
        keyId,
        idempotencyKey,
        orderNumber,
        gatewayOrderId: ordData.id,
        qrCodeId: qrData.id,
        qrImageUrl: qrData.image_url,
        qrProxyUrl: `/api/payments/qr-image/${encodeURIComponent(qrData.id)}`,
        amountInr,
        amountPaise,
        currency: 'INR',
        closeBy: record.closeBy,
        expiresAtMs: (record.closeBy || closeBy) * 1000,
      });
    } catch {
      return res.status(502).json({
        error: 'Unable to reach Razorpay QR service. Please try again shortly.',
      });
    }
  });

  app.get('/api/payments/qr-image/:qrCodeId', async (req: Request, res: Response) => {
    const qrCodeId = String(req.params.qrCodeId || '').trim();
    const rec = intentByQrId.get(qrCodeId);
    if (!rec || !rec.qrImageUrl) {
      return res.status(404).json({ error: 'Dynamic QR code not found.' });
    }

    try {
      const upstream = await fetch(rec.qrImageUrl, { redirect: 'follow' });
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Unable to load Razorpay QR image.' });
      }
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      res.setHeader('Cache-Control', 'no-store, max-age=0');

      if (contentType.startsWith('image/')) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Type', contentType);
        return res.send(buf);
      }

      const html = await upstream.text();
      const dataUriMatch = html.match(/src=["'](data:image\/[^"']+)["']/i);
      if (dataUriMatch) {
        const [, dataUri] = dataUriMatch;
        const commaIdx = dataUri.indexOf(',');
        if (commaIdx > 0) {
          const meta = dataUri.slice(5, commaIdx);
          const mime = meta.split(';')[0] || 'image/png';
          const payload = dataUri.slice(commaIdx + 1);
          res.setHeader('Content-Type', mime);
          if (meta.includes('base64')) {
            return res.send(Buffer.from(payload, 'base64'));
          }
          return res.send(decodeURIComponent(payload));
        }
      }

      const svgMatch = html.match(/<svg[\s\S]*?<\/svg>/i);
      if (svgMatch) {
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        return res.send(svgMatch[0]);
      }

      return res.status(502).json({ error: 'Razorpay QR URL did not contain a renderable image.' });
    } catch {
      return res.status(502).json({ error: 'Failed to retrieve Razorpay QR graphic.' });
    }
  });

  app.get('/api/payments/qr-status/:qrCodeId', async (req: Request, res: Response) => {
    const qrCodeId = String(req.params.qrCodeId || '').trim();
    const rec = intentByQrId.get(qrCodeId);
    if (!rec) {
      return res.status(404).json({
        status: 'Failed',
        verified: false,
        error: 'QR payment session not found or expired on server.',
      });
    }

    if (rec.status === 'verified' && rec.paymentId && rec.receiptSignature) {
      return res.json({
        status: 'Successful',
        verified: true,
        qrCodeId: rec.qrCodeId,
        gatewayOrderId: rec.gatewayOrderId,
        paymentId: rec.paymentId,
        receiptSignature: rec.receiptSignature,
        idempotencyKey: rec.idempotencyKey,
        orderNumber: rec.orderNumber,
      });
    }

    const { gatewayConfigured, keyId, keySecret } = getGatewayEnv();
    if (!gatewayConfigured) {
      return res.status(503).json({
        status: 'Failed',
        verified: false,
        error: 'Payment gateway is not configured on the server.',
      });
    }

    try {
      const authHeader = getRazorpayAuthHeader(keyId, keySecret);
      const [qrRes, paymentsRes] = await Promise.all([
        fetch(`https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrCodeId)}`, {
          headers: { Authorization: authHeader },
        }),
        fetch(
          `https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrCodeId)}/payments`,
          {
            headers: { Authorization: authHeader },
          }
        ),
      ]);

      const qrData = (await qrRes.json()) as GatewayQrEntity & {
        error?: { description?: string };
      };
      const paymentsData = (await paymentsRes.json()) as {
        items?: GatewayPaymentEntity[];
      };

      if (!qrRes.ok) {
        return res.status(502).json({
          status: 'Pending',
          verified: false,
          error: qrData.error?.description || 'Unable to check QR status with Razorpay.',
        });
      }

      const evaluation = evaluateQrPaymentState({
        qrRecord: qrData,
        payments: Array.isArray(paymentsData.items) ? paymentsData.items : [],
        expectedQrCodeId: qrCodeId,
        expectedAmountPaise: rec.amountPaise,
      });

      if (evaluation.status === 'Successful' && evaluation.verified && evaluation.paymentId) {
        const existingOwner = usedPaymentIds.get(evaluation.paymentId);
        if (existingOwner && existingOwner !== rec.idempotencyKey) {
          return res.status(409).json({
            status: 'Failed',
            verified: false,
            error: 'Duplicate payment ID detected across sessions.',
          });
        }

        const receiptSignature = createSignedPaymentReceipt({
          idempotencyKey: rec.idempotencyKey,
          orderNumber: rec.orderNumber,
          gatewayOrderId: rec.gatewayOrderId,
          paymentId: evaluation.paymentId,
          amountInr: rec.amountInr,
          signingSecret: PAYMENT_SIGNING_SECRET,
        });

        usedPaymentIds.set(evaluation.paymentId, rec.idempotencyKey);
        rec.status = 'verified';
        rec.paymentId = evaluation.paymentId;
        rec.receiptSignature = receiptSignature;

        return res.json({
          status: 'Successful',
          verified: true,
          qrCodeId: rec.qrCodeId,
          gatewayOrderId: rec.gatewayOrderId,
          paymentId: evaluation.paymentId,
          receiptSignature,
          idempotencyKey: rec.idempotencyKey,
          orderNumber: rec.orderNumber,
        });
      }

      if (evaluation.status === 'Expired') {
        rec.status = 'expired';
        return res.json({
          status: 'Expired',
          verified: false,
          error: evaluation.error,
        });
      }

      if (evaluation.status === 'Failed') {
        rec.status = 'failed';
        return res.json({
          status: 'Failed',
          verified: false,
          paymentId: evaluation.paymentId,
          error: evaluation.error,
        });
      }

      return res.json({
        status: 'Pending',
        verified: false,
        closeBy: rec.closeBy,
      });
    } catch {
      return res.status(502).json({
        status: 'Pending',
        verified: false,
        error: 'Network interruption while checking payment status. Retrying automatically...',
      });
    }
  });

  app.post('/api/payments/qr-close', async (req: Request, res: Response) => {
    const qrCodeId = typeof req.body?.qrCodeId === 'string' ? req.body.qrCodeId.trim() : '';
    const rec = intentByQrId.get(qrCodeId);
    if (!rec) {
      return res.json({ closed: false });
    }
    if (rec.status === 'verified') {
      return res.status(409).json({
        closed: false,
        error: 'Payment has already completed for this QR code.',
      });
    }

    rec.status = 'expired';
    const { gatewayConfigured, keyId, keySecret } = getGatewayEnv();
    if (!gatewayConfigured) {
      return res.json({ closed: true });
    }

    try {
      await fetch(
        `https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrCodeId)}/close`,
        {
          method: 'POST',
          headers: { Authorization: getRazorpayAuthHeader(keyId, keySecret) },
        }
      );
    } catch {
      // Ignore upstream close errors when user abandons checkout
    }
    return res.json({ closed: true });
  });

  app.post('/api/payments/verify', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const razorpayOrderId =
      typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const razorpayPaymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const razorpaySignature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const orderNumber =
      typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const amountInr = Number(body.amountInr);

    const methodCheck = validatePaymentMethodPolicy(body.paymentMethod || 'ONLINE_GATEWAY');
    if (!methodCheck.valid || !methodCheck.normalized) {
      return res.status(400).json({ verified: false, error: methodCheck.error });
    }

    const { gatewayConfigured, keyId, keySecret } = getGatewayEnv();
    if (!gatewayConfigured) {
      return res.status(503).json({
        verified: false,
        error: 'Payment gateway is not configured on the server.',
      });
    }

    if (
      !razorpayOrderId ||
      !razorpayPaymentId ||
      !razorpaySignature ||
      !idempotencyKey ||
      !orderNumber ||
      !Number.isFinite(amountInr) ||
      amountInr <= 0
    ) {
      return res.status(400).json({
        verified: false,
        error: 'Missing required payment verification fields.',
      });
    }

    const existingOwner = usedPaymentIds.get(razorpayPaymentId);
    if (existingOwner && existingOwner !== idempotencyKey) {
      return res.status(409).json({
        verified: false,
        error: 'Duplicate payment ID detected.',
      });
    }

    const isValidSig = verifyRazorpayPaymentSignature({
      gatewayOrderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
      keySecret,
    });

    if (!isValidSig) {
      const existing = intentByKey.get(idempotencyKey);
      if (existing && existing.status !== 'verified') {
        existing.status = 'failed';
      }
      return res.status(400).json({
        verified: false,
        error: 'Payment signature verification failed. Please retry or contact support.',
      });
    }

    const expectedPaise = Math.round(amountInr * 100);
    try {
      const pRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
        {
          headers: { Authorization: getRazorpayAuthHeader(keyId, keySecret) },
        }
      );
      if (!pRes.ok) {
        return res.status(502).json({
          verified: false,
          error: 'Could not confirm payment status with Razorpay server.',
        });
      }
      const pEntity = (await pRes.json()) as GatewayPaymentEntity;
      const match = verifyGatewayPaymentMatch({
        gatewayPayment: pEntity,
        expectedAmountPaise: expectedPaise,
        expectedGatewayOrderId: razorpayOrderId,
      });
      if (!match.valid) {
        const existing = intentByKey.get(idempotencyKey);
        if (existing && existing.status !== 'verified') {
          existing.status = 'failed';
        }
        return res.status(400).json({
          verified: false,
          error: match.error || 'Gateway payment amount or status mismatch.',
        });
      }
    } catch {
      return res.status(502).json({
        verified: false,
        error: 'Network error while verifying payment directly with Razorpay.',
      });
    }

    const receiptSignature = createSignedPaymentReceipt({
      idempotencyKey,
      orderNumber,
      gatewayOrderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      amountInr,
      signingSecret: PAYMENT_SIGNING_SECRET,
    });

    usedPaymentIds.set(razorpayPaymentId, idempotencyKey);
    intentByKey.set(idempotencyKey, {
      idempotencyKey,
      orderNumber,
      amountInr,
      amountPaise: expectedPaise,
      paymentMethod: methodCheck.normalized,
      gatewayOrderId: razorpayOrderId,
      status: 'verified',
      paymentId: razorpayPaymentId,
      receiptSignature,
      createdAt: Date.now(),
    });

    return res.json({
      verified: true,
      gatewayOrderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      idempotencyKey,
      receiptSignature,
    });
  });

  // Protected Admin Payment Endpoints (requireAdminApi: 401/403 enforced!)
  app.post('/api/payments/verify-receipt', requireAdminApi, (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const valid = verifySignedPaymentReceipt({
      idempotencyKey: String(body.idempotencyKey || ''),
      orderNumber: String(body.orderNumber || ''),
      gatewayOrderId: String(body.gatewayOrderId || ''),
      paymentId: String(body.paymentId || ''),
      amountInr: Number(body.amountInr),
      receiptSignature: String(body.receiptSignature || ''),
      signingSecret: PAYMENT_SIGNING_SECRET,
    });
    return res.json({ valid });
  });

  app.post('/api/payments/refund', requireAdminApi, async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const orderNumber =
      typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const gatewayOrderId =
      typeof body.gatewayOrderId === 'string' ? body.gatewayOrderId.trim() : '';
    const receiptSignature =
      typeof body.receiptSignature === 'string' ? body.receiptSignature.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';
    const amountInr = Number(body.amountInr);

    const { gatewayConfigured, keyId, keySecret } = getGatewayEnv();
    if (!gatewayConfigured) {
      return res.status(503).json({
        refunded: false,
        error: 'Razorpay gateway is not configured on the server.',
      });
    }

    if (!paymentId || !idempotencyKey || !orderNumber || !gatewayOrderId || !receiptSignature) {
      return res.status(400).json({
        refunded: false,
        error: 'Only cryptographically verified transactions with a receipt signature can be refunded.',
      });
    }

    const receiptValid = verifySignedPaymentReceipt({
      idempotencyKey,
      orderNumber,
      gatewayOrderId,
      paymentId,
      amountInr,
      receiptSignature,
      signingSecret: PAYMENT_SIGNING_SECRET,
    });
    if (!receiptValid) {
      return res.status(403).json({
        refunded: false,
        error: 'Invalid or unverified payment receipt signature. Refund rejected.',
      });
    }

    const amountPaise = Math.round(amountInr * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      return res.status(400).json({ refunded: false, error: 'Invalid refund amount.' });
    }

    try {
      const refundRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: getRazorpayAuthHeader(keyId, keySecret),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            speed: 'normal',
            notes: {
              orderNumber,
              reason: reason || 'Admin initiated refund via SHOE BOX',
            },
          }),
        }
      );

      const refundData = (await refundRes.json()) as {
        id?: string;
        status?: string;
        error?: { description?: string };
      };
      if (!refundRes.ok || !refundData.id) {
        return res.status(502).json({
          refunded: false,
          error: refundData.error?.description || 'Razorpay refund request failed.',
        });
      }

      const rec = intentByKey.get(idempotencyKey);
      if (rec) {
        rec.status = 'refunded';
        rec.refundId = refundData.id;
      }

      return res.json({
        refunded: true,
        refundId: refundData.id,
        status: refundData.status || 'processed',
      });
    } catch {
      return res.status(502).json({
        refunded: false,
        error: 'Network error while initiating Razorpay refund.',
      });
    }
  });

  // Unmatched /api/* endpoints return explicit 404 JSON
  app.use('/api', (_req: Request, res: Response) => {
    return res.status(404).json({ error: 'API resource not found.' });
  });

  // Ensure JSON parse errors and unexpected errors on /api/* ALWAYS return valid JSON
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      return;
    }
    const statusErr = err as { status?: number; type?: string; message?: string };
    if (statusErr?.type === 'entity.parse.failed' || statusErr?.status === 400) {
      return res.status(400).json({
        error: 'Malformed JSON request body.',
        code: 'INVALID_JSON_BODY',
      });
    }
    if (statusErr?.type === 'entity.too.large' || statusErr?.status === 413) {
      return res.status(413).json({
        error: 'Request payload is too large.',
        code: 'PAYLOAD_TOO_LARGE',
      });
    }
    console.error('[SHOE_BOX_API_ERROR]', statusErr?.message || 'Unexpected error');
    return res.status(500).json({
      error: 'Internal server error. Please try again.',
      code: 'INTERNAL_SERVER_ERROR',
    });
  });

  // ---------------------------------------------------------------------------
  // Server-Side Direct URL Guard for /admin and /admin/*
  // ---------------------------------------------------------------------------
  app.use('/admin', async (req: Request, res: Response, next: NextFunction) => {
    const cleanPath = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');

    // Public admin login page is always accessible
    if (cleanPath === '/login') {
      return next();
    }

    // Explicitly block any public admin registration attempt
    if (cleanPath === '/register' || cleanPath === '/signup') {
      auditLogger.log({
        eventType: 'unauthorized_admin_access',
        statusCode: 403,
        path: req.originalUrl,
        method: req.method,
        ip: extractClientIp(req),
        userAgent: req.header('user-agent') || '',
        detail: 'Blocked direct attempt to open public admin registration URL.',
      });
      return res
        .status(403)
        .type('html')
        .send(
          renderHttp403HtmlPage(
            'Public administrator registration is strictly disabled for SHOE BOX.'
          )
        );
    }

    if (cleanPath === '/forbidden') {
      return res
        .status(403)
        .type('html')
        .send(
          renderHttp403HtmlPage(
            'Access Forbidden: Only verified administrators can access SHOE BOX Admin Console.'
          )
        );
    }

    const ip = extractClientIp(req);
    const ua = req.header('user-agent') || '';
    const resolved = await resolveCallerAuth(req);

    if (resolved.authenticated && resolved.role === 'ADMIN') {
      return next();
    }

    const wantsJson =
      req.accepts(['html', 'json']) === 'json' || Boolean(req.header('authorization'));

    if (resolved.authenticated && resolved.role === 'CUSTOMER') {
      auditLogger.log({
        eventType: 'unauthorized_admin_access',
        statusCode: 403,
        path: req.originalUrl,
        method: req.method,
        ip,
        actorEmail: resolved.email,
        actorUid: resolved.uid,
        userAgent: ua,
        detail: 'Authenticated customer blocked from direct /admin URL access (HTTP 403).',
      });
      if (wantsJson) {
        return res.status(403).json({
          error: 'Forbidden: Administrator role required.',
          code: 'ADMIN_FORBIDDEN',
        });
      }
      return res
        .status(403)
        .type('html')
        .send(
          renderHttp403HtmlPage(
            `Signed in as ${resolved.email || 'customer'}. Customer accounts are forbidden from accessing SHOE BOX Store Administration.`
          )
        );
    }

    if (resolved.expired) {
      clearAuthCookies(req, res);
    }

    auditLogger.log({
      eventType: resolved.expired
        ? 'admin_session_expired'
        : 'unauthenticated_admin_access',
      statusCode: wantsJson ? 401 : 302,
      path: req.originalUrl,
      method: req.method,
      ip,
      userAgent: ua,
      detail: 'Unauthenticated direct access to /admin redirected or rejected.',
    });

    if (wantsJson) {
      return res.status(401).json({
        error: resolved.reason || 'Authentication required.',
        code: resolved.expired ? 'SESSION_EXPIRED' : 'UNAUTHENTICATED',
      });
    }

    const reasonParam = resolved.expired ? 'session_expired' : 'auth_required';
    return res.redirect(302, `/admin/login?reason=${reasonParam}`);
  });

  if (!options.skipVite) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        app.use(express.static(distDir));
        app.get('*', (_req: Request, res: Response) => {
          res.sendFile(indexFile);
        });
      } else {
        app.get('/', (_req: Request, res: Response) => {
          res.json({
            ok: true,
            service: 'SHOE BOX Backend API',
            health: '/api/health',
          });
        });
        app.use((_req: Request, res: Response) => {
          res.status(404).json({
            error: 'API route not found.',
            code: 'NOT_FOUND',
          });
        });
      }
    }
  }

  return app;
}

let isDirectEntry = false;
try {
  isDirectEntry =
    Boolean(process.argv[1]) &&
    fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
} catch {
  isDirectEntry = false;
}

if (isDirectEntry) {
  createServerApp()
    .then((app) => {
      const server = app.listen(PORT, '0.0.0.0', () => {
        const { gatewayConfigured } = getGatewayEnv();
        console.log(
          `SHOE BOX server listening on http://0.0.0.0:${PORT} (env=${process.env.NODE_ENV || 'development'}, node=${process.version}, payments=${gatewayConfigured ? 'configured' : 'optional-disabled'})`
        );
      });
      // Render's load balancer requires keepAliveTimeout > 60s to prevent 502 Bad Gateway races.
      server.keepAliveTimeout = 120_000;
      server.headersTimeout = 125_000;

      const shutdown = (signal: string) => {
        console.log(`Received ${signal}, shutting down gracefully...`);
        server.close(() => {
          process.exit(0);
        });
        setTimeout(() => process.exit(0), 10_000).unref();
      };
      process.once('SIGTERM', () => shutdown('SIGTERM'));
      process.once('SIGINT', () => shutdown('SIGINT'));
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
