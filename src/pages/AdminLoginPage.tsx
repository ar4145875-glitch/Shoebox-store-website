import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Admin403View } from '../components/Admin403View';
import { BrandLogo } from '../components/BrandLogo';
import { useStore } from '../context/StoreContext';
import {
  auth,
  logoutUser,
  resendVerificationEmail,
  sendPasswordReset,
  setAuthPersistence,
  signInWithEmail,
} from '../lib/firebase';
import {
  establishAdminServerSession,
  precheckAdminLogin,
  recordFailedAdminLogin,
  requestAdminPasswordReset,
} from '../services/adminAuthService';
import { ensurePrimaryAdminRecord } from '../services/storeService';
import { isAdminEmail } from '../utils/commerce';

function formatLoginError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'Incorrect email address or password. Please check your credentials and try again.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many failed sign-in attempts. Please wait a few minutes and try again.';
  }
  if (raw.includes('auth/user-disabled')) {
    return 'This account has been disabled. Contact the store owner for assistance.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email and password sign-in is not enabled in Firebase Authentication.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network error while connecting to the sign-in service. Check your internet connection and retry.';
  }
  if (
    raw.includes('Unexpected end of JSON input') ||
    raw.includes('not valid JSON') ||
    raw.includes('webpage instead of JSON')
  ) {
    return 'Unable to reach the authentication server cleanly. Wait a few seconds and try again.';
  }
  return raw || 'Sign-in failed. Please try again.';
}

export function AdminLoginPage() {
  const { authReady, user, isAdmin, settings, showToast } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reason = searchParams.get('reason');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [forbiddenReason, setForbiddenReason] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);

  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);

  useEffect(() => {
    setAuthPersistence(rememberMe).catch(() => {});
  }, [rememberMe]);

  if (!authReady) {
    return (
      <main className="min-h-screen bg-white flex items-center justify-center px-6">
        <div className="flex items-center gap-2.5 text-sm text-[#475569]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          <span>Checking session...</span>
        </div>
      </main>
    );
  }

  if (user && isAdmin && !forbiddenReason) {
    return <Navigate to="/admin" replace />;
  }

  const isUnverifiedOwner = Boolean(user && !user.emailVerified && isAdminEmail(user.email));
  const isVerifiedOwnerAwaitingBackend = Boolean(
    user && !isAdmin && user.emailVerified && isAdminEmail(user.email)
  );

  if (
    ((user && !isAdmin && !needsVerification && !isUnverifiedOwner && !isVerifiedOwnerAwaitingBackend) ||
      forbiddenReason) &&
    !submitting
  ) {
    return (
      <Admin403View
        email={user?.email}
        reason={
          forbiddenReason ||
          'Customer accounts do not have permission to access SHOE BOX Admin.'
        }
      />
    );
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setForbiddenReason(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const precheck = await precheckAdminLogin(trimmedEmail);
      if (!precheck.allowed) {
        setErrorMsg(
          precheck.error ||
            'Unable to connect to the authentication server right now. Please try again shortly.'
        );
        return;
      }

      await setAuthPersistence(rememberMe);
      const cred = await signInWithEmail(trimmedEmail, password);
      const serverSession = await establishAdminServerSession(cred.user, rememberMe);

      if (!serverSession.authorized) {
        if (
          serverSession.statusCode === 403 &&
          !cred.user.emailVerified &&
          isAdminEmail(cred.user.email)
        ) {
          setNeedsVerification(true);
          return;
        }
        if (serverSession.statusCode === 403) {
          setForbiddenReason(
            serverSession.error || 'This account does not have administrator access.'
          );
          return;
        }
        await logoutUser().catch(() => {});
        setErrorMsg(
          serverSession.error ||
            'Signed in, but server verification failed. Please retry in a few seconds.'
        );
        return;
      }

      if (cred.user.emailVerified && isAdminEmail(cred.user.email)) {
        await ensurePrimaryAdminRecord(cred.user).catch(() => {});
      }

      showToast('Signed in to SHOE BOX Admin.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      const message = formatLoginError(err);
      const recorded = await recordFailedAdminLogin(trimmedEmail, message).catch(() => null);
      if (recorded && !recorded.serverError && !recorded.allowed && recorded.error) {
        setErrorMsg(recorded.error);
      } else {
        setErrorMsg(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setErrorMsg('Enter a valid email address to receive a password reset link.');
      return;
    }

    setResetSending(true);
    try {
      const serverReset = await requestAdminPasswordReset(targetEmail);
      if (serverReset.ok) {
        setStatusMsg(
          serverReset.message ||
            `If an authorized account exists for ${targetEmail}, a password reset link has been sent.`
        );
        return;
      }
      if (!serverReset.backendUnavailable) {
        setErrorMsg(serverReset.error || 'Unable to send reset email right now.');
        return;
      }
      await sendPasswordReset(targetEmail);
      setStatusMsg(
        `If an authorized account exists for ${targetEmail}, a password reset link has been sent.`
      );
    } catch (err) {
      setErrorMsg(formatLoginError(err));
    } finally {
      setResetSending(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg('');
    setResending(true);
    try {
      await resendVerificationEmail();
      setStatusMsg('Verification email sent. Check your inbox and spam folder.');
    } catch (err) {
      setErrorMsg(formatLoginError(err));
    } finally {
      setResending(false);
    }
  };

  const handleConfirmVerification = async () => {
    setErrorMsg('');
    setCheckingVerify(true);
    try {
      const current = auth.currentUser;
      if (!current) {
        setNeedsVerification(false);
        setErrorMsg('Please sign in again after verifying your email.');
        return;
      }
      await current.reload();
      if (!auth.currentUser?.emailVerified) {
        setErrorMsg('Your email is not verified yet. Open the link in your inbox first.');
        return;
      }
      const serverSession = await establishAdminServerSession(auth.currentUser, rememberMe);
      if (!serverSession.authorized) {
        setErrorMsg(serverSession.error || 'Unable to verify administrator access.');
        return;
      }
      await ensurePrimaryAdminRecord(auth.currentUser).catch(() => {});
      showToast('Email verified. Redirecting to dashboard.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      setErrorMsg(formatLoginError(err));
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleRetryBackend = async () => {
    if (!user) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const serverSession = await establishAdminServerSession(user, rememberMe);
      if (serverSession.authorized) {
        await ensurePrimaryAdminRecord(user).catch(() => {});
        showToast('Signed in to SHOE BOX Admin.', 'success');
        navigate('/admin', { replace: true });
        return;
      }
      if (serverSession.statusCode === 403) {
        setForbiddenReason(
          serverSession.error || 'This account does not have administrator access.'
        );
        return;
      }
      setErrorMsg(
        serverSession.error || 'Server is still waking up. Please try again in a few seconds.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showingVerification = needsVerification || isUnverifiedOwner;

  return (
    <main className="min-h-screen bg-white text-[#0B1530] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 sm:px-10 h-20 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-md"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to store</span>
        </Link>
        <span className="text-xs font-medium text-[#64748B]">Admin Portal</span>
      </header>

      <div className="flex-1 w-full max-w-6xl mx-auto px-6 sm:px-10 py-8 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Editorial Brand Column (Desktop) */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#F4F8FF] rounded-2xl p-12 min-h-[500px] border border-[#DCE7F5]"
          >
            <div className="space-y-6">
              <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="lg" />
              <div className="space-y-4 max-w-md pt-4">
                <h2 className="font-display text-4xl font-bold tracking-tight text-[#0B1530] leading-[1.12] text-balance">
                  Manage SHOE BOX from one place.
                </h2>
                <p className="text-[15px] leading-relaxed text-[#475569]">
                  Sign in with your authorized store administrator email to manage footwear
                  catalogs, inventory, orders, and store settings securely.
                </p>
              </div>
            </div>

            <div className="pt-8 border-t border-[#DCE7F5] flex items-center gap-3 text-xs text-[#64748B]">
              <span>Protected server sessions</span>
              <span aria-hidden="true">·</span>
              <span>Role-verified access</span>
            </div>
          </motion.section>

          {/* Clean Login Form Column */}
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md mx-auto lg:mx-0 lg:max-w-none lg:col-span-6 lg:pl-6"
          >
            <div className="max-w-sm mx-auto lg:mx-0 space-y-7">
              <div className="space-y-3">
                <div className="lg:hidden mb-5">
                  <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="lg" />
                </div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-[#0B1530] text-balance">
                  {showingVerification
                    ? 'Verify your email'
                    : forgotOpen
                      ? 'Reset password'
                      : 'Admin login'}
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  {showingVerification
                    ? 'Confirm your email address before entering the admin dashboard.'
                    : forgotOpen
                      ? 'Enter your authorized email to receive a password reset link.'
                      : 'Enter your administrator email and password to continue.'}
                </p>
              </div>

              {reason === 'session_expired' && !errorMsg && (
                <div
                  role="status"
                  className="px-4 py-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E]"
                >
                  Your session expired. Please log in again.
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] leading-relaxed"
                >
                  {errorMsg}
                </div>
              )}

              {statusMsg && (
                <div
                  role="status"
                  className="px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#1E3A8A] leading-relaxed"
                >
                  {statusMsg}
                </div>
              )}

              {showingVerification ? (
                <div className="space-y-4">
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Verification link sent to{' '}
                    <strong className="font-semibold text-[#0B1530]">{user?.email}</strong>.
                  </p>
                  <button
                    type="button"
                    disabled={checkingVerify}
                    onClick={() => void handleConfirmVerification()}
                    className="w-full h-12 px-6 bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8]"
                  >
                    {checkingVerify && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{checkingVerify ? 'Checking...' : 'Continue to Dashboard'}</span>
                  </button>
                  <div className="flex items-center justify-between text-sm">
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResendVerification()}
                      className="font-medium text-[#1D4ED8] hover:underline disabled:opacity-60"
                    >
                      {resending ? 'Sending...' : 'Resend email'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await logoutUser().catch(() => {});
                        setNeedsVerification(false);
                        setErrorMsg('');
                        setStatusMsg('');
                      }}
                      className="font-medium text-[#64748B] hover:text-[#0B1530]"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              ) : forgotOpen ? (
                <form onSubmit={handlePasswordReset} className="space-y-5" noValidate>
                  <div>
                    <label
                      htmlFor="admin-reset-email"
                      className="block text-sm font-medium text-[#0B1530] mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="admin-reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full h-12 px-4 rounded-lg border border-[#CBD5E1] bg-white text-[15px] text-[#0B1530] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetSending}
                    className="w-full h-12 px-6 bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8]"
                  >
                    {resetSending && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{resetSending ? 'Sending link...' : 'Send reset link'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(false);
                      setErrorMsg('');
                      setStatusMsg('');
                    }}
                    className="w-full py-2 text-sm font-medium text-[#475569] hover:text-[#0B1530] transition-colors"
                  >
                    Back to login
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-5" noValidate>
                  <div>
                    <label
                      htmlFor="admin-email"
                      className="block text-sm font-medium text-[#0B1530] mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@shoeboxstore.in"
                      className="w-full h-12 px-4 rounded-lg border border-[#CBD5E1] bg-white text-[15px] text-[#0B1530] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-sm font-medium text-[#0B1530] mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-12 pl-4 pr-12 rounded-lg border border-[#CBD5E1] bg-white text-[15px] text-[#0B1530] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0B1530] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                      >
                        {showPassword ? (
                          <EyeOff className="w-[18px] h-[18px]" />
                        ) : (
                          <Eye className="w-[18px] h-[18px]" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-0.5">
                    <label className="inline-flex items-center gap-2.5 text-sm text-[#475569] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-[#CBD5E1] accent-[#1D4ED8] focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                      />
                      <span>Remember me</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setForgotOpen(true);
                        setErrorMsg('');
                        setStatusMsg('');
                      }}
                      className="text-sm font-medium text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-12 px-6 bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-2 shadow-sm shadow-[#1D4ED8]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8]"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{submitting ? 'Signing in...' : 'Login'}</span>
                  </button>

                  {isVerifiedOwnerAwaitingBackend && !forbiddenReason && (
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
                      <p className="text-xs text-[#64748B] leading-relaxed">
                        Signed in as <strong className="text-[#0B1530]">{user?.email}</strong>.
                        Waiting for server session verification.
                      </p>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleRetryBackend()}
                        className="text-sm font-medium text-[#1D4ED8] hover:underline disabled:opacity-60"
                      >
                        Retry server verification
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>
          </motion.section>
        </div>
      </div>

      <footer className="w-full max-w-6xl mx-auto px-6 sm:px-10 py-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
        <span>© {new Date().getFullYear()} SHOE BOX</span>
        <span>
          Support:{' '}
          <a href={`mailto:${settings.email}`} className="hover:text-[#0B1530] underline">
            {settings.email}
          </a>
        </span>
      </footer>
    </main>
  );
}
