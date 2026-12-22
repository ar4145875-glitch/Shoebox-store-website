import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Facebook,
  Heart,
  Instagram,
  Menu,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  Snowflake,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useSnow } from '../context/SnowContext';
import {
  formatCurrency,
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_INSTAGRAM_HANDLE,
  OFFICIAL_INSTAGRAM_URL,
} from '../utils/commerce';
import { BrandLogo } from './BrandLogo';

const DESKTOP_NAV_LINKS = [
  { to: '/shop?category=mens-shoes', label: 'Men' },
  { to: '/shop?category=womens-shoes', label: 'Women' },
  { to: '/shop?category=kids-shoes', label: 'Kids' },
  { to: '/shop?category=sports-shoes', label: 'Sports' },
  { to: '/shop?category=boots', label: 'Boots' },
  { to: '/shop?category=sneakers', label: 'Sneakers' },
  { to: '/shop?tag=new', label: 'New Arrivals' },
  { to: '/shop?tag=offers', label: 'Offers' },
];

export function Navbar() {
  const { settings, products, cart, setCartOpen, wishlistIds, user, isAdmin } = useStore();
  const { intensity, cycleIntensity } = useSnow();
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [products, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchFocused(false);
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  const instagramHref = settings.instagramUrl?.trim() || OFFICIAL_INSTAGRAM_URL;
  const facebookHref = settings.facebookUrl?.trim() || OFFICIAL_FACEBOOK_URL;
  const whatsappDigits = (settings.whatsappNumber || settings.phone).replace(/\D/g, '');
  const whatsappHref = whatsappDigits
    ? `https://wa.me/91${whatsappDigits.slice(-10)}?text=${encodeURIComponent(
        'Hello SHOE BOX, I have a question about footwear.'
      )}`
    : undefined;

  const snowLabel =
    intensity === 'full' ? 'Snow: Full' : intensity === 'gentle' ? 'Snow: Gentle' : 'Snow: Off';

  return (
    <div className="sticky top-0 z-40 bg-white/92 backdrop-blur-md border-b border-[#DCE7F5] shadow-[0_6px_24px_-18px_rgba(11,21,48,0.28)] no-print">
      {announcementVisible && settings.announcementText && (
        <div className="bg-gradient-to-r from-[#070E22] via-[#0B1530] to-[#1E3A8A] text-white text-[11px] sm:text-xs px-4 py-1.5 flex items-center justify-center relative">
          <div className="flex items-center gap-2 truncate pr-6">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8] shrink-0" />
            <p className="truncate font-medium tracking-wide text-sky-50">
              {settings.announcementText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAnnouncementVisible(false)}
            aria-label="Dismiss announcement"
            className="absolute right-3 text-sky-200/80 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 lg:gap-5">
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden p-1.5 -ml-1.5 text-[#0B1530] hover:bg-[#EFF6FF] rounded-lg cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <Link
            to="/"
            className="focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded-lg transition-transform hover:scale-[1.02]"
          >
            <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="md" />
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="hidden lg:flex items-center gap-3.5 xl:gap-5 text-[13px] font-semibold text-[#0B1530]"
        >
          {DESKTOP_NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-0 after:bg-[#1D4ED8] after:transition-all hover:after:w-full hover:text-[#1D4ED8] ${
                item.label === 'Offers' ? 'text-[#1D4ED8] font-bold' : ''
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={cycleIntensity}
            title={`Toggle snowfall effect (${snowLabel})`}
            aria-label={`Toggle snowfall effect. Currently ${snowLabel}`}
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              intensity === 'off'
                ? 'bg-white text-slate-500 border-[#DCE7F5] hover:border-[#93C5FD]'
                : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BAE6FD] hover:bg-[#E0F2FE]'
            }`}
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{snowLabel}</span>
          </button>

          <a
            href={instagramHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Follow ${settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE} on Instagram`}
            title={`Follow ${settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}`}
            className="hidden sm:inline-flex items-center gap-1.5 p-2 text-[#0B1530] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-lg transition-colors"
          >
            <Instagram className="w-4 h-4 text-[#1D4ED8]" />
          </a>

          <Link
            to="/account"
            aria-label={user ? 'My account' : 'Sign in'}
            className="p-2 text-[#0B1530] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <User className="w-5 h-5" />
            <span className="hidden xl:inline text-xs font-semibold whitespace-nowrap">
              {user ? user.displayName?.split(' ')[0] || 'Account' : 'Account'}
            </span>
          </Link>

          <Link
            to="/wishlist"
            aria-label={`Wishlist, ${wishlistIds.length} saved items`}
            className="relative p-2 text-[#0B1530] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-lg transition-colors"
          >
            <Heart className="w-5 h-5" />
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1D4ED8] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {wishlistIds.length}
            </span>
          </Link>

          {isAdmin && (
            <Link
              to="/admin"
              aria-label="Admin dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0B1530] bg-[#EFF6FF] border border-[#BAE6FD] hover:bg-[#E0F2FE] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>Admin</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open shopping bag, ${totalItems} items`}
            className="btn-shine relative inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 blue-cta-gradient text-white text-xs font-semibold rounded-lg shadow-[0_6px_18px_-6px_rgba(29,78,216,0.5)] active:scale-95 transition-transform whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">Bag</span>
            <span className="tabular-nums font-mono bg-white/20 px-1.5 py-0.5 rounded text-[11px]">
              {totalItems}
            </span>
          </button>
        </div>
      </header>

      {/* Glassy Ice-Blue Search Bar */}
      <div className="bg-gradient-to-b from-white/80 to-[#F4F8FF]/90 border-t border-[#DCE7F5]/70 px-4 sm:px-6 lg:px-8 py-2">
        <div className="max-w-3xl mx-auto relative">
          <form onSubmit={handleSearchSubmit} className="relative flex items-center">
            <label htmlFor="store-global-search" className="sr-only">
              Search shoes, boots, sneakers, and brands
            </label>
            <input
              id="store-global-search"
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sneakers, boots, running shoes, or brands..."
              className="w-full pl-4 pr-11 py-2 text-sm bg-white border border-[#DCE7F5] rounded-full text-[#0B1530] placeholder:text-slate-500 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-all"
            />
            <button
              type="submit"
              aria-label="Search shoes"
              className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[#0B1530] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <AnimatePresence>
            {searchFocused && searchQuery.trim() && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16 }}
                className="absolute inset-x-0 top-11 bg-white border border-[#DCE7F5] rounded-2xl shadow-[0_20px_50px_-15px_rgba(11,21,48,0.28)] p-3 z-50"
              >
                {suggestions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2 px-2">
                    No matching footwear found for &ldquo;{searchQuery.trim()}&rdquo;.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#DCE7F5]">
                    {suggestions.map((item) => (
                      <li key={item.id}>
                        <Link
                          to={`/product/${item.id}`}
                          onMouseDown={() => setSearchFocused(false)}
                          className="flex items-center gap-3 py-2 px-2 hover:bg-[#EFF6FF] rounded-xl transition-colors"
                        >
                          <div className="w-10 h-10 rounded-lg bg-[#F4F8FF] border border-[#DCE7F5] overflow-hidden shrink-0">
                            {item.images[0] ? (
                              <img
                                src={item.images[0]}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#0B1530] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {item.brand} · {item.categoryName}
                            </p>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-[#1D4ED8]">
                            {formatCurrency(item.sellingPrice)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden border-t border-[#DCE7F5] bg-white px-4 py-4 space-y-1.5 max-h-[75vh] overflow-y-auto"
          >
            <div className="pb-2 mb-2 border-b border-[#DCE7F5] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0B1530] inline-flex items-center gap-1.5">
                <Snowflake className="w-4 h-4 text-[#1D4ED8]" />
                <span>Snowfall Effect</span>
              </span>
              <button
                type="button"
                onClick={cycleIntensity}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BAE6FD]"
              >
                {snowLabel}
              </button>
            </div>

            {[
              ...DESKTOP_NAV_LINKS,
              { to: '/shop', label: 'All Footwear' },
              { to: '/shipping', label: 'India-Wide Shipping' },
              { to: '/about', label: 'About SHOE BOX' },
              { to: '/contact', label: 'Customer Support' },
              { to: '/faq', label: 'FAQ' },
              { to: '/account', label: user ? 'My Account' : 'Sign In / Register' },
              { to: isAdmin ? '/admin' : '/admin/login', label: 'Admin Portal' },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 px-3 text-sm font-medium text-[#0B1530] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] rounded-lg"
              >
                {item.label}
              </Link>
            ))}

            <div className="pt-3 mt-2 border-t border-[#DCE7F5] flex flex-wrap gap-2">
              <a
                href={instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F4F8FF] border border-[#DCE7F5] rounded-lg text-xs font-semibold text-[#0B1530] hover:border-[#1D4ED8]"
              >
                <Instagram className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}</span>
              </a>
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F4F8FF] border border-[#DCE7F5] rounded-lg text-xs font-semibold text-[#0B1530] hover:border-[#1D4ED8]"
              >
                <Facebook className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Facebook</span>
              </a>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F4F8FF] border border-[#DCE7F5] rounded-lg text-xs font-semibold text-[#0B1530] hover:border-[#1D4ED8]"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
