import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, ShoppingBag, Trash2, X, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { calculateOrderTotals, formatCurrency } from '../utils/commerce';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQuantity,
    removeFromCart,
    settings,
  } = useStore();

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        items: cart,
        deliveryCharge: settings.deliveryCharge,
        freeDeliveryThreshold: settings.freeDeliveryThreshold,
      }),
    [cart, settings.deliveryCharge, settings.freeDeliveryThreshold]
  );

  return (
    <AnimatePresence>
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#0B1530]/55 backdrop-blur-xs"
            onClick={() => setCartOpen(false)}
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#DCE7F5]"
          >
            <div className="px-6 py-4 border-b border-[#DCE7F5] flex items-center justify-between bg-gradient-to-r from-[#F4F8FF] to-white">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#1D4ED8]" />
                <h2 className="font-display text-lg font-bold text-[#0B1530]">
                  Shopping Bag ({cart.reduce((s, i) => s + i.quantity, 0)})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close shopping bag"
                className="p-2 text-slate-500 hover:text-[#0B1530] hover:bg-[#EFF6FF] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#EFF6FF] border border-[#BAE6FD] flex items-center justify-center text-[#1D4ED8]">
                    <ShoppingBag className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="font-display font-bold text-[#0B1530]">
                      Your bag is empty
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      Browse our footwear catalogue to add your size.
                    </p>
                  </div>
                  <Link
                    to="/shop"
                    onClick={() => setCartOpen(false)}
                    className="btn-shine px-5 py-2.5 blue-cta-gradient text-white text-sm font-semibold rounded-xl shadow-md"
                  >
                    Explore Footwear
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[#DCE7F5]">
                  {cart.map((item) => (
                    <li
                      key={`${item.productId}-${item.size}-${item.color}`}
                      className="py-4 flex gap-4"
                    >
                      <div className="w-20 h-20 rounded-xl bg-[#F4F8FF] overflow-hidden shrink-0 border border-[#DCE7F5]">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/product/${item.productId}`}
                            onClick={() => setCartOpen(false)}
                            className="font-semibold text-sm text-[#0B1530] hover:text-[#1D4ED8] truncate"
                          >
                            {item.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              removeFromCart(item.productId, item.size, item.color)
                            }
                            aria-label={`Remove ${item.name}`}
                            className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Size UK {item.size} · {item.color}
                        </p>
                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center border border-[#DCE7F5] bg-[#F4F8FF] rounded-lg">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(
                                  item.productId,
                                  item.size,
                                  item.color,
                                  item.quantity - 1
                                )
                              }
                              aria-label="Decrease quantity"
                              className="p-1.5 text-slate-600 hover:text-[#1D4ED8] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold tabular-nums text-[#0B1530]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(
                                  item.productId,
                                  item.size,
                                  item.color,
                                  item.quantity + 1
                                )
                              }
                              aria-label="Increase quantity"
                              className="p-1.5 text-slate-600 hover:text-[#1D4ED8] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-bold text-[#0B1530]">
                              {formatCurrency(item.sellingPrice * item.quantity)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-[#DCE7F5] p-6 bg-[#F4F8FF] space-y-4">
                {settings.freeDeliveryThreshold > 0 && totals.amountToFreeDelivery > 0 && (
                  <p className="text-xs text-slate-600 bg-white border border-[#DCE7F5] rounded-lg px-3 py-2">
                    Add{' '}
                    <strong className="text-[#1D4ED8]">
                      {formatCurrency(totals.amountToFreeDelivery)}
                    </strong>{' '}
                    more for free India-wide delivery.
                  </p>
                )}

                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrency(totals.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery (India-Wide)</span>
                    <span className="tabular-nums font-medium">
                      {totals.deliveryFee === 0 ? 'Free' : formatCurrency(totals.deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-[#0B1530] pt-2 border-t border-[#DCE7F5]">
                    <span>Total</span>
                    <span className="tabular-nums text-[#1D4ED8]">{formatCurrency(totals.totalAmount)}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                  <span>Verified online payment only (UPI, Cards, NetBanking).</span>
                </p>

                <Link
                  to="/checkout"
                  onClick={() => setCartOpen(false)}
                  className="btn-shine block w-full py-3.5 px-4 blue-cta-gradient text-white text-center text-sm font-semibold rounded-xl shadow-[0_12px_28px_-10px_rgba(29,78,216,0.55)] active:scale-[0.98] transition-transform"
                >
                  Proceed to Checkout
                </Link>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
