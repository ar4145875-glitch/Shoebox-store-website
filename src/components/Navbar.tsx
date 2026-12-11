import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Facebook,
  Heart,
  Instagram,
  Menu,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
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

  return (
    <div className="sticky top-0 z-40 bg-white border-b border-[#E8E8E8] no-print">
      {announcementVisible && settings.announcementText && (
        <div className="bg-[#151515] text-white text-[11px] sm:text-xs px-4 py-1.5 flex items-center justify-center relative">
          <div className="flex items-center gap-2 truncate pr-6">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#B5122A] shrink-0" />
            <p className="truncate font-medium tracking-wide">
              {settings.announcementText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAnnouncementVisible(false)}
            aria-label="Dismiss announcement"
            className="absolute right-3 text-white/75 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 lg:gap-6">
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden p-1.5 -ml-1.5 text-[#151515] hover:bg-[#F7F7F7] rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <Link
            to="/"
            className="focus-visible:outline-2 focus-visible:outline-[#B5122A] rounded-lg"
          >
            <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="md" />
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="hidden lg:flex items-center gap-4 xl:gap-5 text-[13px] font-semibold text-[#151515]"
        >
          {DESKTOP_NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className={`hover:text-[#B5122A] transition-colors whitespace-nowrap shrink-0 ${
                item.label === 'Offers' ? 'text-[#B5122A]' : ''
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <a
            href={instagramHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Follow ${settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE} on Instagram`}
            title={`Follow ${settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}`}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[#151515] hover:text-[#B5122A] hover:bg-[#F7F7F7] rounded-lg transition-colors text-xs font-semibold"
          >
            <Instagram className="w-4 h-4 text-[#B5122A]" />
            <span className="hidden xl:inline">Instagram</span>
          </a>

          <Link
            to="/account"
            aria-label={user ? 'My account' : 'Sign in'}
            className="p-2 text-[#151515] hover:text-[#B5122A] hover:bg-[#F7F7F7] rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <User className="w-5 h-5" />
            <span className="hidden xl:inline text-xs font-semibold whitespace-nowrap">
              {user ? user.displayName?.split(' ')[0] || 'Account' : 'Account'}
            </span>
          </Link>

          <Link
            to="/wishlist"
            aria-label={`Wishlist, ${wishlistIds.length} saved items`}
            className="relative p-2 text-[#151515] hover:text-[#B5122A] hover:bg-[#F7F7F7] rounded-lg transition-colors"
          >
            <Heart className="w-5 h-5" />
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#151515] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {wishlistIds.length}
            </span>
          </Link>

          {isAdmin && (
            <Link
              to="/admin"
              aria-label="Admin dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#151515] bg-[#F7F7F7] hover:bg-[#E8E8E8] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#B5122A]" />
              <span>Admin</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open shopping bag, ${totalItems} items`}
            className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#151515] hover:bg-[#B5122A] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">Bag</span>
            <span className="tabular-nums font-mono bg-white/20 px-1.5 py-0.5 rounded text-[11px]">
              {totalItems}
            </span>
          </button>
        </div>
      </header>

      {/* Signature Search Bar */}
      <div className="bg-white border-t border-[#E8E8E8]/80 px-4 sm:px-6 lg:px-8 py-2">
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
              className="w-full pl-4 pr-11 py-2 text-sm bg-[#F7F7F7] border border-[#E8E8E8] rounded-full text-[#151515] placeholder:text-zinc-500 focus:outline-none focus:bg-white focus:border-[#B5122A] transition-colors"
            />
            <button
              type="submit"
              aria-label="Search shoes"
              className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[#151515] hover:text-[#B5122A] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {searchFocused && searchQuery.trim() && (
            <div className="absolute inset-x-0 top-11 bg-white border border-[#E8E8E8] rounded-2xl shadow-xl p-3 z-50">
              {suggestions.length === 0 ? (
                <p className="text-xs text-zinc-500 py-2 px-2">
                  No matching footwear found for &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-[#E8E8E8]">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={`/product/${item.id}`}
                        onMouseDown={() => setSearchFocused(false)}
                        className="flex items-center gap-3 py-2 px-2 hover:bg-[#F7F7F7] rounded-xl transition-colors"
                      >
                        <div className="w-10 h-10 rounded-lg bg-[#F7F7F7] overflow-hidden shrink-0">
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
                          <p className="text-sm font-semibold text-[#151515] truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-zinc-500 truncate">
                            {item.brand} · {item.categoryName}
                          </p>
                        </div>
                        <span className="text-xs font-bold tabular-nums text-[#151515]">
                          {formatCurrency(item.sellingPrice)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#E8E8E8] bg-white px-4 py-4 space-y-1.5 max-h-[75vh] overflow-y-auto"
        >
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
              className="block py-2 px-3 text-sm font-medium text-[#151515] hover:bg-[#F7F7F7] rounded-lg"
            >
              {item.label}
            </Link>
          ))}

          <div className="pt-3 mt-2 border-t border-[#E8E8E8] flex flex-wrap gap-2">
            <a
              href={instagramHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F7F7F7] border border-[#E8E8E8] rounded-lg text-xs font-semibold text-[#151515] hover:border-[#B5122A]"
            >
              <Instagram className="w-3.5 h-3.5 text-[#B5122A]" />
              <span>{settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}</span>
            </a>
            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F7F7F7] border border-[#E8E8E8] rounded-lg text-xs font-semibold text-[#151515] hover:border-[#B5122A]"
            >
              <Facebook className="w-3.5 h-3.5 text-[#151515]" />
              <span>Facebook</span>
            </a>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F7F7F7] border border-[#E8E8E8] rounded-lg text-xs font-semibold text-[#151515] hover:border-[#B5122A]"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
