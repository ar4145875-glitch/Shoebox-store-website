import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Grid2X2, Heart, Home, Instagram, ShoppingBag, User } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OFFICIAL_INSTAGRAM_URL } from '../utils/commerce';

export function MobileBottomNav() {
  const { pathname, search } = useLocation();
  const { cart, wishlistIds, setCartOpen, settings } = useStore();

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  if (pathname.startsWith('/admin')) {
    return null;
  }

  const isHome = pathname === '/';
  const isCategories = pathname === '/shop' || search.includes('category=');
  const isWishlist = pathname === '/wishlist';
  const isAccount = pathname === '/account';
  const instagramHref = settings.instagramUrl?.trim() || OFFICIAL_INSTAGRAM_URL;

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E8E8E8] px-1.5 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_rgba(0,0,0,0.05)] no-print"
    >
      <Link
        to="/"
        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
          isHome ? 'text-[#B5122A]' : 'text-[#151515]'
        }`}
      >
        <Home className="w-4 h-4" />
        <span>Home</span>
      </Link>

      <Link
        to="/shop"
        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
          isCategories ? 'text-[#B5122A]' : 'text-[#151515]'
        }`}
      >
        <Grid2X2 className="w-4 h-4" />
        <span>Shop</span>
      </Link>

      <a
        href={instagramHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="SHOE BOX Instagram"
        className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-semibold text-[#151515] hover:text-[#B5122A] transition-colors"
      >
        <Instagram className="w-4 h-4 text-[#B5122A]" />
        <span>Instagram</span>
      </a>

      <Link
        to="/wishlist"
        className={`relative flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
          isWishlist ? 'text-[#B5122A]' : 'text-[#151515]'
        }`}
      >
        <Heart className={`w-4 h-4 ${isWishlist ? 'fill-[#B5122A]' : ''}`} />
        <span>Wishlist</span>
        {wishlistIds.length > 0 && (
          <span className="absolute top-0 right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-[#B5122A] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
            {wishlistIds.length}
          </span>
        )}
      </Link>

      <Link
        to="/account"
        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
          isAccount ? 'text-[#B5122A]' : 'text-[#151515]'
        }`}
      >
        <User className="w-4 h-4" />
        <span>Account</span>
      </Link>

      <button
        type="button"
        onClick={() => setCartOpen(true)}
        aria-label={`Cart with ${totalItems} items`}
        className="relative flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-semibold text-[#151515] hover:text-[#B5122A] transition-colors"
      >
        <ShoppingBag className="w-4 h-4" />
        <span>Bag</span>
        {totalItems > 0 && (
          <span className="absolute top-0 right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-[#151515] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
            {totalItems}
          </span>
        )}
      </button>
    </nav>
  );
}
