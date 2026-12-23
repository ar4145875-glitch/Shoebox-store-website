import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Admin403View } from '../components/Admin403View';
import { BrandLogo } from '../components/BrandLogo';
import { useStore } from '../context/StoreContext';
import {
  auth,
  getGoogleRedirectResult,
  logoutUser,
  registerWithEmail,
  resendVerificationEmail,
  sendPasswordReset,
  setAuthPersistence,
  signInWithEmail,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import {
  checkOwnerSetupAllowed,
  establishAdminServerSession,
  precheckAdminLogin,
  recordFailedAdminLogin,
  requestAdminPasswordReset,
} from '../services/adminAuthService';
import { ensurePrimaryAdminRecord } from '../services/storeService';
import { isAdminEmail, OFFICIAL_EMAIL } from '../utils/commerce';

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Enable it there or continue with your authorized Google account.';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'Invalid email or password. Double-check your credentials or use Forgot Password.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Wait a few minutes or reset your password.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Allow popups for this site or click "Use Google Redirect Sign-In" below.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    const currentHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'this domain';
    return `Domain "${currentHost}" is not authorized in Firebase Authentication. Add ${currentHost}, shoeboxstore.in, and www.shoeboxstore.in under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (raw.includes('auth/account-exists-with-different-credential')) {
    return 'An account already exists with this email using another sign-in method. Sign in with your password or reset your password first.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network error while connecting to Firebase Authentication. Check your connection and try again.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid administrator email address.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'This owner account already exists in Firebase Authentication. Sign in with your password, use Forgot Password, or continue with Google.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Choose a stronger password (at least 8 characters recommended).';
  }
  if (raw.includes('Unexpected end of JSON input') || raw.includes('not valid JSON')) {
    return 'Authentication server returned an invalid response. Please verify the backend server is running and try again.';
  }
  return raw;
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
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [forbiddenReason, setForbiddenReason] = useState<string | null>(null);

  const [forgotMode, setForgotMode] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [setupEmail, setSetupEmail] = useState(OFFICIAL_EMAIL);
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupMessage, setSetupMessage] = useState('');

  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    setAuthPersistence(rememberMe).catch(() => {});
  }, [rememberMe]);

  useEffect(() => {
    let active = true;
    getGoogleRedirectResult()
      .then(async (cred) => {
        if (!active || !cred?.user) return;
        setGoogleLoading(true);
        const serverRes = await establishAdminServerSession(cred.user, rememberMe);
        if (!active) return;
        if (!serverRes.authorized) {
          if (serverRes.statusCode === 403) {
            setForbiddenReason(
              serverRes.error || 'Forbidden: This account is not an authorized administrator.'
            );
          } else {
            setErrorMsg(serverRes.error || 'Unable to verify administrator session with backend.');
          }
          setGoogleLoading(false);
          return;
        }
        if (cred.user.emailVerified && isAdminEmail(cred.user.email)) {
          await ensurePrimaryAdminRecord(cred.user).catch(() => {});
        }
        showToast('Signed in with Google Admin.', 'success');
        navigate('/admin', { replace: true });
      })
      .catch((err) => {
        if (active && err) {
          setErrorMsg(formatAuthError(err));
        }
      });
    return () => {
      active = false;
    };
  }, [navigate, rememberMe, showToast]);

  if (!authReady) {
    return (
      <main className="min-h-screen bg-[#F4F8FF] flex items-center justify-center px-4">
        <div className="flex items-center gap-2.5 text-sm text-zinc-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          <span>Checking administrator session...</span>
        </div>
      </main>
    );
  }

  if (user && isAdmin && !forbiddenReason) {
    return <Navigate to="/admin" replace />;
  }

  const isAuthActionInFlight = loading || googleLoading || setupLoading;
  const isSignedInOwnerAwaitingBackend = Boolean(
    user && !isAdmin && user.emailVerified && isAdminEmail(user.email)
  );

  if (
    ((user && !isAdmin && !pendingVerificationEmail && !setupMessage && !isSignedInOwnerAwaitingBackend) ||
      forbiddenReason) &&
    !isAuthActionInFlight
  ) {
    const isUnverifiedOwner = Boolean(user && !user.emailVerified && isAdminEmail(user.email));
    if (!isUnverifiedOwner) {
      return (
        <Admin403View
          email={user?.email}
          reason={
            forbiddenReason ||
            'Customer accounts do not have permission to access SHOE BOX Store Administration.'
          }
        />
      );
    }
  }

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setForbiddenReason(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Enter both your administrator email and password.');
      return;
    }

    setLoading(true);
    try {
      const precheck = await precheckAdminLogin(trimmedEmail);
      if (!precheck.allowed) {
        setErrorMsg(
          precheck.error || 'Too many failed attempts. Please wait before trying again.'
        );
        return;
      }

      await setAuthPersistence(rememberMe);
      const cred = await signInWithEmail(trimmedEmail, password);
      const serverRes = await establishAdminServerSession(cred.user, rememberMe);

      if (!serverRes.authorized) {
        if (
          serverRes.statusCode === 403 &&
          !cred.user.emailVerified &&
          isAdminEmail(cred.user.email)
        ) {
          setPendingVerificationEmail(cred.user.email || trimmedEmail);
          setErrorMsg('');
          return;
        }
        if (serverRes.statusCode === 403) {
          setForbiddenReason(
            serverRes.error || 'Forbidden: Administrator role is required.'
          );
          return;
        }
        await logoutUser().catch(() => {});
        setErrorMsg(serverRes.error || 'Unable to verify administrator privileges.');
        return;
      }

      if (cred.user.emailVerified && isAdminEmail(cred.user.email)) {
        await ensurePrimaryAdminRecord(cred.user).catch(() => {});
      }

      showToast('Signed in to SHOE BOX Admin.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      const formatted = formatAuthError(err);
      const recorded = await recordFailedAdminLogin(trimmedEmail, formatted).catch(() => null);
      if (recorded && !recorded.serverError && !recorded.allowed && recorded.error) {
        setErrorMsg(recorded.error);
      } else {
        const suffix =
          recorded &&
          !recorded.serverError &&
          typeof recorded.remainingAttempts === 'number' &&
          recorded.remainingAttempts > 0
            ? ` (${recorded.remainingAttempts} attempt${recorded.remainingAttempts === 1 ? '' : 's'} remaining)`
            : '';
        setErrorMsg(`${formatted}${suffix}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setForbiddenReason(null);
    setPopupBlocked(false);
    setGoogleLoading(true);
    try {
      // Invoke signInWithPopup synchronously from the user click so browsers never block the popup.
      const cred = await signInWithGoogle();
      const serverRes = await establishAdminServerSession(cred.user, rememberMe);

      if (!serverRes.authorized) {
        if (serverRes.statusCode === 403) {
          setForbiddenReason(
            serverRes.error || 'Forbidden: This account is not an authorized administrator.'
          );
          return;
        }
        if (serverRes.statusCode >= 500 || serverRes.statusCode === 404) {
          setErrorMsg(
            serverRes.error ||
              'Google sign-in succeeded, but the SHOE BOX backend API could not be reached to verify the admin session.'
          );
          return;
        }
        await logoutUser().catch(() => {});
        setErrorMsg(serverRes.error || 'Administrator authorization failed.');
        return;
      }

      if (cred.user.emailVerified && isAdminEmail(cred.user.email)) {
        await ensurePrimaryAdminRecord(cred.user).catch(() => {});
      }

      showToast('Signed in with Google Admin.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/popup-blocked')) {
        setPopupBlocked(true);
      }
      const formatted = formatAuthError(err);
      await recordFailedAdminLogin(email.trim(), formatted).catch(() => {});
      setErrorMsg(formatted);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setErrorMsg('');
    setPopupBlocked(false);
    setGoogleLoading(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setGoogleLoading(false);
      setErrorMsg(formatAuthError(err));
    }
  };

  const handleRetryOwnerBackendSession = async () => {
    if (!user) return;
    setErrorMsg('');
    setGoogleLoading(true);
    try {
      const serverRes = await establishAdminServerSession(user, rememberMe);
      if (serverRes.authorized) {
        if (user.emailVerified && isAdminEmail(user.email)) {
          await ensurePrimaryAdminRecord(user).catch(() => {});
        }
        showToast('Administrator session verified.', 'success');
        navigate('/admin', { replace: true });
        return;
      }
      if (serverRes.statusCode === 403) {
        setForbiddenReason(
          serverRes.error || 'Forbidden: This account is not an authorized administrator.'
        );
        return;
      }
      setErrorMsg(
        serverRes.error ||
          'Backend API is still unreachable. Ensure the Render server is running and Netlify points to it.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleOwnerSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSetupMessage('');
    const targetEmail = setupEmail.trim().toLowerCase();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setErrorMsg('Enter the authorized store owner email address.');
      return;
    }
    if (setupPassword.length < 8) {
      setErrorMsg('Choose a strong password with at least 8 characters.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSetupLoading(true);
    try {
      const allowedCheck = await checkOwnerSetupAllowed(targetEmail);
      if (!allowedCheck.allowed) {
        setErrorMsg(
          allowedCheck.error ||
            'First-time owner setup is restricted to authorized store owner accounts.'
        );
        return;
      }

      await setAuthPersistence(rememberMe);
      await registerWithEmail('SHOE BOX Owner', targetEmail, setupPassword);
      setSetupPassword('');
      setSetupConfirmPassword('');
      setPendingVerificationEmail(targetEmail);
      setSetupMessage(
        `Owner account created and verification email sent to ${targetEmail}. Open the link in your inbox, then click "I've Verified — Enter Admin".`
      );
      setSetupMode(false);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setSetupLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg('');
    setResendingVerification(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email resent. Check your inbox and spam folder.', 'success');
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setResendingVerification(false);
    }
  };

  const handleRecheckVerification = async () => {
    setErrorMsg('');
    setCheckingVerification(true);
    try {
      const current = auth.currentUser;
      if (!current) {
        setPendingVerificationEmail(null);
        setErrorMsg('Sign in again after verifying your email address.');
        return;
      }
      await current.reload();
      const refreshedUser = auth.currentUser;
      if (!refreshedUser || !refreshedUser.emailVerified) {
        setErrorMsg('Email is not verified yet. Open the verification link sent to your inbox first.');
        return;
      }
      const serverRes = await establishAdminServerSession(refreshedUser, rememberMe);
      if (!serverRes.authorized) {
        setErrorMsg(serverRes.error || 'Unable to verify administrator session.');
        return;
      }
      await ensurePrimaryAdminRecord(refreshedUser).catch(() => {});
      showToast('Email verified! Welcome to SHOE BOX Admin.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setCheckingVerification(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResetMessage('');
    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setErrorMsg('Enter a valid administrator email address to send a reset link.');
      return;
    }
    setResetSending(true);
    try {
      const serverReset = await requestAdminPasswordReset(targetEmail);
      if (serverReset.ok) {
        setResetMessage(
          serverReset.message ||
            `If an authorized Email/Password administrator account exists for ${targetEmail}, a password reset link has been sent.`
        );
        return;
      }
      if (!serverReset.backendUnavailable) {
        setErrorMsg(
          serverReset.error || 'Too many password reset requests. Wait a few minutes.'
        );
        return;
      }
      // Fallback directly to Firebase Auth when hosted without the Express backend proxy
      await sendPasswordReset(targetEmail);
      setResetMessage(
        `If an authorized Email/Password administrator account exists for ${targetEmail}, a password reset link has been sent via Firebase Authentication.`
      );
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setResetSending(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F8FF] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#0B1530] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </Link>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>Authorized Access</span>
          </span>
        </div>

        <div className="bg-white border border-[#DCE7F5] rounded-2xl shadow-sm p-7 sm:p-9 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="lg" />
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1530]">
                {pendingVerificationEmail || (user && !user.emailVerified && isAdminEmail(user.email))
                  ? 'Verify Owner Email'
                  : setupMode
                    ? 'First-Time Owner Setup'
                    : forgotMode
                      ? 'Reset Admin Password'
                      : 'Welcome back'}
              </h1>
              <p className="text-xs text-zinc-500 mt-1">
                {pendingVerificationEmail || (user && !user.emailVerified && isAdminEmail(user.email))
                  ? 'Email verification is required before ADMIN access is granted.'
                  : setupMode
                    ? `Provision ${OFFICIAL_EMAIL} with your own private password.`
                    : forgotMode
                      ? 'Enter your administrator email to receive a reset link.'
                      : 'SHOE BOX Store Administration Portal'}
              </p>
            </div>
          </div>

          {reason === 'session_expired' && !errorMsg && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed"
            >
              Your administrator session expired for security. Please sign in again.
            </div>
          )}

          {reason === 'auth_required' && !errorMsg && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7F5] text-xs text-zinc-700 leading-relaxed"
            >
              Sign in with an authorized administrator account to access SHOE BOX Admin.
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {setupMessage && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed"
            >
              {setupMessage}
            </div>
          )}

          {resetMessage && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed"
            >
              {resetMessage}
            </div>
          )}

          {pendingVerificationEmail || (user && !user.emailVerified && isAdminEmail(user.email)) ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7F5] text-xs text-zinc-700 leading-relaxed">
                Signed in as <strong className="text-[#0B1530]">{pendingVerificationEmail || user?.email}</strong>.
                Click the verification link sent to your inbox, then continue below.
              </div>
              <button
                type="button"
                disabled={checkingVerification}
                onClick={() => void handleRecheckVerification()}
                className="w-full py-3 px-4 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {checkingVerification && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{checkingVerification ? 'Checking...' : "I've Verified — Enter Admin"}</span>
              </button>
              <button
                type="button"
                disabled={resendingVerification}
                onClick={() => void handleResendVerification()}
                className="w-full py-2.5 px-4 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] disabled:opacity-60 text-[#0B1530] text-xs font-semibold rounded-lg transition-colors"
              >
                {resendingVerification ? 'Resending...' : 'Resend Verification Email'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logoutUser().catch(() => {});
                  setPendingVerificationEmail(null);
                  setSetupMessage('');
                }}
                className="w-full py-2 text-xs font-semibold text-zinc-600 hover:text-[#0B1530] transition-colors"
              >
                Sign Out &amp; Return to Login
              </button>
            </div>
          ) : setupMode ? (
            <form onSubmit={handleOwnerSetup} className="space-y-4">
              <div className="p-3 rounded-xl bg-[#F4F8FF] border border-[#DCE7F5] text-[11px] text-zinc-600 leading-relaxed">
                Restricted strictly to the official store owner account (<strong className="text-[#0B1530]">{OFFICIAL_EMAIL}</strong>). Choose your own password — no credentials are stored in code.
              </div>
              <div>
                <label
                  htmlFor="owner-setup-email"
                  className="block text-xs font-semibold text-[#0B1530] mb-1.5"
                >
                  Official Owner Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-setup-email"
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder={OFFICIAL_EMAIL}
                    className="w-full pl-10 pr-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="owner-setup-password"
                  className="block text-xs font-semibold text-[#0B1530] mb-1.5"
                >
                  Create Password (min. 8 characters)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-setup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full pl-10 pr-10 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-[#0B1530] p-0.5"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="owner-setup-confirm"
                  className="block text-xs font-semibold text-[#0B1530] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="owner-setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full pl-10 pr-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={setupLoading}
                className="w-full py-3 px-4 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {setupLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{setupLoading ? 'Provisioning Owner...' : 'Activate Owner Account'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSetupMode(false);
                  setErrorMsg('');
                }}
                className="w-full py-2 text-xs font-semibold text-zinc-600 hover:text-[#0B1530] transition-colors"
              >
                Return to Sign In
              </button>
            </form>
          ) : forgotMode ? (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-reset-email"
                  className="block text-xs font-semibold text-[#0B1530] mb-1.5"
                >
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-reset-email"
                    type="email"
                    required
                    value={resetEmail || email}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="admin@shoebox.store"
                    className="w-full pl-10 pr-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={resetSending}
                className="w-full py-3 px-4 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {resetSending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{resetSending ? 'Sending Reset Link...' : 'Send Password Reset Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setErrorMsg('');
                  setResetMessage('');
                }}
                className="w-full py-2 text-xs font-semibold text-zinc-600 hover:text-[#0B1530] transition-colors"
              >
                Return to Sign In
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleEmailLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-email"
                    className="block text-xs font-semibold text-[#0B1530] mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mirbasit804@gmail.com"
                      className="w-full pl-10 pr-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="admin-password"
                      className="block text-xs font-semibold text-[#0B1530]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setResetEmail(email);
                        setErrorMsg('');
                      }}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-[#0B1530] p-0.5"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-zinc-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-zinc-300 accent-[#1D4ED8]"
                  />
                  <span>Remember me on this device (8h max · 30m idle timeout)</span>
                </label>

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full py-3 px-4 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? 'Verifying Admin...' : 'Secure Login'}</span>
                </button>
              </form>

              <div className="relative flex items-center justify-center">
                <span className="h-px bg-[#DCE7F5] w-full" />
                <span className="bg-white px-3 text-[11px] uppercase tracking-wider text-zinc-400">
                  or
                </span>
                <span className="h-px bg-[#DCE7F5] w-full" />
              </div>

              <button
                type="button"
                disabled={loading || googleLoading}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-4 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] disabled:opacity-60 text-[#0B1530] text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {googleLoading && <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />}
                <span>Continue with Google</span>
              </button>

              {popupBlocked && (
                <button
                  type="button"
                  disabled={loading || googleLoading}
                  onClick={() => void handleGoogleRedirectLogin()}
                  className="w-full py-2.5 px-4 bg-[#EFF6FF] hover:bg-[#DCE7F5] border border-[#BAE6FD] text-[#1D4ED8] text-xs font-semibold rounded-lg transition-colors"
                >
                  Use Google Redirect Sign-In
                </button>
              )}

              {isSignedInOwnerAwaitingBackend && !forbiddenReason && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <p className="text-xs text-amber-950 leading-relaxed">
                    Google account <strong>{user?.email}</strong> is signed in, but backend server verification did not complete yet.
                  </p>
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={() => void handleRetryOwnerBackendSession()}
                    className="w-full py-2 px-3 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    {googleLoading ? 'Verifying...' : 'Retry Backend Verification & Enter Admin'}
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-[#DCE7F5] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode(true);
                    setForgotMode(false);
                    setSetupEmail(email.trim() || OFFICIAL_EMAIL);
                    setErrorMsg('');
                    setSetupMessage('');
                  }}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  First-time owner setup ({OFFICIAL_EMAIL})?
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-zinc-500">
          Need support? Contact store owner at{' '}
          <a href={`mailto:${settings.email}`} className="underline hover:text-[#0B1530]">
            {settings.email}
          </a>
        </p>
      </div>
    </main>
  );
}
