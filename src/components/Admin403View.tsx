import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { logoutUser } from '../lib/firebase';
import { logoutServerSession } from '../services/adminAuthService';

export function Admin403View({
  email,
  reason,
}: {
  email?: string | null;
  reason?: string;
}) {
  const navigate = useNavigate();

  const handleSwitchAccount = async () => {
    await logoutServerSession();
    await logoutUser();
    navigate('/admin/login');
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/60 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#DCE7F5] rounded-3xl p-8 text-center space-y-5 shadow-[0_24px_60px_-24px_rgba(11,21,48,0.22)]">
        <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] border border-[#BAE6FD] text-[#1D4ED8] mx-auto flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BAE6FD] text-[#1D4ED8] text-[11px] font-bold uppercase tracking-wider">
            HTTP 403 Forbidden
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#0B1530]">
            Access Forbidden
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {email ? (
              <>
                Signed in as <strong className="text-[#0B1530]">{email}</strong>.{' '}
              </>
            ) : null}
            {reason ||
              'Customer and non-administrator accounts are forbidden from accessing SHOE BOX Store Administration.'}
          </p>
        </div>
        <div className="flex flex-col gap-2.5 pt-2">
          {email ? (
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0B1530] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out &amp; Switch Account</span>
            </button>
          ) : (
            <Link
              to="/admin/login"
              className="btn-shine w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 blue-cta-gradient text-white text-xs font-semibold rounded-xl transition-colors"
            >
              <span>Administrator Sign In</span>
            </Link>
          )}
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 border border-[#DCE7F5] hover:bg-[#F4F8FF] text-xs font-semibold text-[#0B1530] rounded-xl transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Storefront</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
