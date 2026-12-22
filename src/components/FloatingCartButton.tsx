import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';

/**
 * Floating shopping cart button with live item count badge.
 * Positioned above MobileBottomNav on mobile so nothing overlaps.
 */
export function FloatingCartButton() {
  const { cart, setCartOpen } = useStore();
  const { pathname } = useLocation();

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  if (pathname.startsWith('/admin') || pathname.startsWith('/checkout')) {
    return null;
  }

  return (
    <motion.button
      type="button"
      onClick={() => setCartOpen(true)}
      aria-label={`Open shopping bag (${cartCount} items)`}
      whileHover={{ scale: 1.06, y: -2 }}
      whileTap={{ scale: 0.94 }}
      className="hidden md:flex fixed bottom-6 right-6 z-30 w-13 h-13 rounded-2xl blue-cta-gradient text-white shadow-[0_14px_34px_-8px_rgba(29,78,216,0.65)] border border-sky-200/35 items-center justify-center cursor-pointer no-print"
    >
      <ShoppingBag className="w-5 h-5" />
      <AnimatePresence mode="popLayout">
        {cartCount > 0 && (
          <motion.span
            key={cartCount}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            className="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 rounded-full bg-[#0B1530] text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums"
          >
            {cartCount}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
