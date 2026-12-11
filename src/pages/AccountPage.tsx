import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LogOut,
  MapPin,
  Package,
  Heart,
  User as UserIcon,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  logoutUser,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import {
  addUserAddress,
  cancelPendingCustomerOrder,
  deleteUserAddress,
  getUserProfile,
  subscribeUserAddresses,
  subscribeUserOrders,
  updateUserProfile,
} from '../services/storeService';
import type { Order, SavedAddress } from '../types';
import { formatCurrency, formatPaymentMethodLabel, isValidIndianPinCode } from '../utils/commerce';
import { ProductCard } from '../components/ProductCard';

export function AccountPage() {
  const { authReady, user, isAdmin, products, wishlistIds, showToast } = useStore();
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [tab, setTab] = useState<'orders' | 'wishlist' | 'addresses' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrFullName, setAddrFullName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPin, setAddrPin] = useState('');

  useEffect(() => {
    if (!authReady || !user) return;
    setProfileName(user.displayName || '');
    getUserProfile(user.uid)
      .then((prof) => {
        if (prof) {
          setProfileName(prof.name);
          setProfilePhone(prof.phone || '');
        }
      })
      .catch(() => {});

    const unsubOrders = subscribeUserOrders(user.uid, (rows) => {
      setOrders([...rows].sort((a, b) => b.orderNumber.localeCompare(a.orderNumber)));
    });
    const unsubAddrs = subscribeUserAddresses(user.uid, setAddresses);
    return () => {
      unsubOrders();
      unsubAddrs();
    };
  }, [authReady, user]);

  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      showToast('Signed in successfully.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (authMode === 'login') {
        await signInWithEmail(emailInput, passwordInput);
        showToast('Signed in successfully.', 'success');
      } else {
        if (nameInput.trim().length < 2) {
          setAuthError('Enter your full name.');
          setAuthSubmitting(false);
          return;
        }
        await registerWithEmail(nameInput, emailInput, passwordInput);
        showToast('Account created. Check your inbox to verify your email.', 'success');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password sign-in is not enabled in Firebase Authentication Console yet. Use Continue with Google below, or enable Email/Password under Authentication > Sign-in method.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      await updateUserProfile(user.uid, { name: profileName, phone: profilePhone });
      showToast('Profile updated.', 'success');
    } catch {
      showToast('Could not update profile. Verify your email first.', 'error');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!isValidIndianPinCode(addrPin)) {
      showToast('Enter a valid 6-digit Indian PIN code (starting with 1–9).', 'error');
      return;
    }
    try {
      await addUserAddress(user.uid, {
        label: addrLabel,
        fullName: addrFullName,
        phone: addrPhone,
        addressLine: addrLine,
        city: addrCity.trim() || undefined,
        district: addrDistrict,
        state: addrState.trim() || undefined,
        pinCode: addrPin,
        isDefault: addresses.length === 0,
      });
      setAddrFullName('');
      setAddrPhone('');
      setAddrLine('');
      setAddrCity('');
      setAddrDistrict('');
      setAddrState('');
      setAddrPin('');
      showToast('Address saved.', 'success');
    } catch {
      showToast('Failed to save address. Ensure all fields are valid.', 'error');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      await cancelPendingCustomerOrder(orderId);
      showToast('Order cancelled.', 'info');
    } catch {
      showToast('Unable to cancel this order.', 'error');
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-zinc-500">
        Checking account session...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-4 py-14 space-y-6">
        <div className="text-center space-y-2">
          <h1 className="font-display text-3xl font-bold text-[#151515]">
            Customer Account
          </h1>
          <p className="text-sm text-zinc-600">
            Sign in or register to view orders, track deliveries, and manage your wishlist.
          </p>
        </div>

        <div className="border border-[#E8E8E8] rounded-2xl p-6 sm:p-8 bg-white space-y-6">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full py-3 px-4 bg-[#B5122A] hover:bg-[#790F24] text-white text-sm font-semibold rounded-lg transition-colors"
          >
            Continue with Google
          </button>

          <div className="relative flex items-center justify-center text-xs text-zinc-400">
            <span className="border-t border-[#E8E8E8] flex-1" />
            <span className="px-3">or use email</span>
            <span className="border-t border-[#E8E8E8] flex-1" />
          </div>

          <div className="flex p-1 bg-[#F7F7F7] rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`flex-1 py-2 rounded-md transition-colors ${
                authMode === 'login' ? 'bg-white text-[#151515] shadow-sm' : 'text-zinc-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`flex-1 py-2 rounded-md transition-colors ${
                authMode === 'register' ? 'bg-white text-[#151515] shadow-sm' : 'text-zinc-600'
              }`}
            >
              Register
            </button>
          </div>

          {authError && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900">
              {authError}
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="space-y-3">
            {authMode === 'register' && (
              <div>
                <label htmlFor="acc-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Full Name
                </label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#E8E8E8] rounded-lg text-sm"
                />
              </div>
            )}
            <div>
              <label htmlFor="acc-email" className="block text-xs font-semibold text-zinc-700 mb-1">
                Email Address
              </label>
              <input
                id="acc-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#E8E8E8] rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="acc-pass" className="block text-xs font-semibold text-zinc-700 mb-1">
                Password
              </label>
              <input
                id="acc-pass"
                type="password"
                required
                minLength={6}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#E8E8E8] rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 px-4 bg-[#151515] hover:bg-zinc-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {authSubmitting
                ? 'Please wait...'
                : authMode === 'login'
                  ? 'Sign In with Email'
                  : 'Create Account'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8E8E8]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#151515]">
            Welcome, {profileName || user.displayName || user.email}
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Open Admin Dashboard</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => logoutUser()}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#E8E8E8] hover:bg-[#F7F7F7] text-[#151515] text-xs font-semibold rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex flex-wrap gap-2">
        {[
          { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
          { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: Heart },
          { id: 'addresses', label: `Addresses (${addresses.length})`, icon: MapPin },
          { id: 'profile', label: 'Profile', icon: UserIcon },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                tab === item.id
                  ? 'bg-[#151515] text-white border-[#151515]'
                  : 'bg-white text-zinc-700 border-[#E8E8E8] hover:border-[#151515]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'orders' && (
        <section className="space-y-4">
          {orders.length === 0 ? (
            <div className="border border-[#E8E8E8] rounded-2xl p-10 text-center space-y-3 bg-[#F7F7F7]">
              <p className="font-display text-lg font-semibold text-[#151515]">
                No orders yet
              </p>
              <p className="text-sm text-zinc-600">
                Your placed footwear orders and live delivery tracking will appear here.
              </p>
              <Link
                to="/shop"
                className="inline-block px-5 py-2.5 bg-[#B5122A] text-white text-xs font-semibold rounded-lg"
              >
                Start Shopping
              </Link>
            </div>
          ) : (
            orders.map((order) => (
              <article
                key={order.id}
                className="border border-[#E8E8E8] rounded-2xl p-6 bg-white space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E8E8E8]">
                  <div>
                    <p className="font-mono text-xs text-zinc-500">
                      Order #{order.orderNumber}
                    </p>
                    <p className="text-sm font-semibold text-[#151515] mt-0.5">
                      Status: <span className="text-[#B5122A]">{order.status}</span> ·{' '}
                      {formatPaymentMethodLabel(order.paymentMethod)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold tabular-nums text-[#151515]">
                      {formatCurrency(order.totalAmount)}
                    </p>
                    {order.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order.id)}
                        className="text-xs font-semibold text-red-600 hover:underline mt-1"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Steps */}
                {order.status !== 'Cancelled' && (
                  <div className="grid grid-cols-5 gap-2 text-[11px] font-medium text-center">
                    {['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'].map(
                      (step, idx) => {
                        const orderIndex = [
                          'Pending',
                          'Confirmed',
                          'Processing',
                          'Shipped',
                          'Delivered',
                        ].indexOf(order.status);
                        const reached = idx <= orderIndex;
                        return (
                          <div key={step} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                reached ? 'bg-[#B5122A]' : 'bg-zinc-200'
                              }`}
                            />
                            <span className={reached ? 'text-[#151515]' : 'text-zinc-400'}>
                              {step}
                            </span>
                          </div>
                        );
                      }
                    )}
                  </div>
                )}

                {order.trackingNote && (
                  <p className="text-xs bg-[#F7F7F7] border border-[#E8E8E8] rounded-lg px-3 py-2 text-zinc-700">
                    Store Update: {order.trackingNote}
                  </p>
                )}

                <div className="space-y-2 text-xs text-zinc-600">
                  {order.items.map((item, i) => (
                    <div key={i} className="flex justify-between">
                      <span>
                        {item.name} (Size {item.size}, {item.color}) × {item.quantity}
                      </span>
                      <span className="tabular-nums font-medium text-[#151515]">
                        {formatCurrency(item.sellingPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {tab === 'wishlist' && (
        <section>
          {wishlistProducts.length === 0 ? (
            <div className="border border-[#E8E8E8] rounded-2xl p-10 text-center space-y-3 bg-[#F7F7F7]">
              <p className="font-display text-lg font-semibold text-[#151515]">
                Your wishlist is empty
              </p>
              <Link
                to="/shop"
                className="inline-block px-5 py-2.5 bg-[#B5122A] text-white text-xs font-semibold rounded-lg"
              >
                Explore Footwear
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'addresses' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#151515]">
              Saved Delivery Addresses
            </h2>
            {addresses.length === 0 ? (
              <p className="text-sm text-zinc-500">No saved addresses yet.</p>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="border border-[#E8E8E8] rounded-xl p-4 bg-white flex items-start justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#151515]">
                      {addr.label} · {addr.fullName}
                    </p>
                    <p className="text-zinc-600 text-xs mt-1">{addr.addressLine}</p>
                    <p className="text-zinc-600 text-xs">
                      {[addr.city, addr.district, addr.state].filter(Boolean).join(', ')} · PIN {addr.pinCode} · {addr.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteUserAddress(user.uid, addr.id)}
                    aria-label={`Delete address ${addr.label}`}
                    className="text-zinc-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="lg:col-span-6 border border-[#E8E8E8] rounded-2xl p-6 bg-[#F7F7F7] space-y-3"
          >
            <h3 className="font-display text-base font-bold text-[#151515]">
              Add New Address
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Label (Home, Work)"
                className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
              />
              <input
                type="text"
                required
                value={addrFullName}
                onChange={(e) => setAddrFullName(e.target.value)}
                placeholder="Recipient Name"
                className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
              />
            </div>
            <input
              type="tel"
              required
              value={addrPhone}
              onChange={(e) => setAddrPhone(e.target.value)}
              placeholder="Mobile Number"
              className="w-full px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
            />
            <input
              type="text"
              required
              value={addrLine}
              onChange={(e) => setAddrLine(e.target.value)}
              placeholder="Complete Street Address"
              className="w-full px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="City / Town"
                className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
              />
              <input
                type="text"
                required
                value={addrDistrict}
                onChange={(e) => setAddrDistrict(e.target.value)}
                placeholder="District"
                className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
              />
              <input
                type="text"
                required
                value={addrState}
                onChange={(e) => setAddrState(e.target.value)}
                placeholder="State"
                className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white"
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={addrPin}
                onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit Indian PIN Code"
                className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-sm bg-white tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#151515] text-white text-xs font-semibold rounded-lg hover:bg-[#B5122A] transition-colors"
            >
              Save Address
            </button>
          </form>
        </section>
      )}

      {tab === 'profile' && (
        <section className="max-w-lg border border-[#E8E8E8] rounded-2xl p-6 bg-white">
          <h2 className="font-display text-lg font-bold text-[#151515] mb-4">
            Profile Settings
          </h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#E8E8E8] rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-zinc-700 mb-1">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#E8E8E8] rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-semibold rounded-lg transition-colors"
            >
              Save Profile
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
