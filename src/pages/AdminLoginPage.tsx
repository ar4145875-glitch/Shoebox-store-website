import React, { useState } from 'react';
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
  logoutUser,
  sendPasswordReset,
  setAuthPersistence,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import {
  checkAdminPasswordResetLimit,
  establishAdminServerSession,
  precheckAdminLogin,
  recordFailedAdminLogin,
} from '../services/adminAuthService';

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
  if (raw.includes('auth/network-request-failed')) {
    return 'Network error while connecting to Firebase Authentication. Check your connection and try again.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid administrator email address.';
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
  const [errorMsg, setErrorMsg] = useState('');
  const [forbiddenReason, setForbiddenReason] = useState<string | null>(null);

  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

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

  if ((user && !isAdmin) || forbiddenReason) {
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
    setGoogleLoading(true);
    try {
      const precheck = await precheckAdminLogin(email.trim());
      if (!precheck.allowed) {
        setErrorMsg(
          precheck.error || 'Too many failed attempts. Please wait before trying again.'
        );
        return;
      }

      await setAuthPersistence(rememberMe);
      const cred = await signInWithGoogle();
      const serverRes = await establishAdminServerSession(cred.user, rememberMe);

      if (!serverRes.authorized) {
        if (serverRes.statusCode === 403) {
          setForbiddenReason(
            serverRes.error || 'Forbidden: This account is not an authorized administrator.'
          );
          return;
        }
        await logoutUser().catch(() => {});
        setErrorMsg(serverRes.error || 'Administrator authorization failed.');
        return;
      }

      showToast('Signed in with Google Admin.', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      const formatted = formatAuthError(err);
      await recordFailedAdminLogin(email.trim(), formatted).catch(() => {});
      setErrorMsg(formatted);
    } finally {
      setGoogleLoading(false);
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
      const limitCheck = await checkAdminPasswordResetLimit(targetEmail);
      if (!limitCheck.allowed) {
        setErrorMsg(limitCheck.error || 'Too many password reset requests. Wait a few minutes.');
        return;
      }
      await sendPasswordReset(targetEmail);
      setResetMessage(
        `If an authorized Email/Password administrator account exists for ${targetEmail}, a password reset link has been sent.`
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
                {forgotMode ? 'Reset Admin Password' : 'Welcome back'}
              </h1>
              <p className="text-xs text-zinc-500 mt-1">
                {forgotMode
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

          {resetMessage && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed"
            >
              {resetMessage}
            </div>
          )}

          {forgotMode ? (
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
