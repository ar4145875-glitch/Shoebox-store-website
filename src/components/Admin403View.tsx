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
    <main className="min-h-screen bg-[#F7F7F7] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E8E8E8] rounded-2xl p-8 text-center space-y-5 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-red-50 text-[#B5122A] mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-red-50 text-[#B5122A] text-[11px] font-bold uppercase tracking-wider">
            HTTP 403 Forbidden
          </span>
          <h1 className="font-display text-2xl font-bold text-[#151515]">
            Access Forbidden
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {email ? (
              <>
                Signed in as <strong className="text-[#151515]">{email}</strong>.{' '}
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
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#151515] hover:bg-[#B5122A] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out &amp; Switch Account</span>
            </button>
          ) : (
            <Link
              to="/admin/login"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <span>Administrator Sign In</span>
            </Link>
          )}
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 border border-[#E8E8E8] hover:bg-[#F7F7F7] text-xs font-semibold text-[#151515] rounded-lg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Storefront</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
