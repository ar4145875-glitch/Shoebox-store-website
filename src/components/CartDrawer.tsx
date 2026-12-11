import { useMemo } from 'react';
import { Link } from 'react-router-dom';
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

  if (!cartOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={() => setCartOpen(false)}
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-[#E8E8E8] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#B5122A]" />
            <h2 className="font-display text-lg font-bold text-[#151515]">
              Shopping Bag ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close shopping bag"
            className="p-2 text-zinc-500 hover:text-[#151515] rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#F7F7F7] flex items-center justify-center text-zinc-400">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-semibold text-[#151515]">
                  Your bag is empty
                </p>
                <p className="text-sm text-zinc-500 mt-1">
                  Browse our footwear catalogue to add your size.
                </p>
              </div>
              <Link
                to="/shop"
                onClick={() => setCartOpen(false)}
                className="px-5 py-2.5 bg-[#B5122A] hover:bg-[#790F24] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Explore Footwear
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[#E8E8E8]">
              {cart.map((item) => (
                <li
                  key={`${item.productId}-${item.size}-${item.color}`}
                  className="py-4 flex gap-4"
                >
                  <div className="w-20 h-20 rounded-lg bg-[#F7F7F7] overflow-hidden shrink-0 border border-[#E8E8E8]">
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
                        className="font-semibold text-sm text-[#151515] hover:text-[#B5122A] truncate"
                      >
                        {item.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          removeFromCart(item.productId, item.size, item.color)
                        }
                        aria-label={`Remove ${item.name}`}
                        className="text-zinc-400 hover:text-[#B5122A] p-0.5"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Size UK {item.size} · {item.color}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E8E8E8] rounded-lg">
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
                          className="p-1.5 text-zinc-600 hover:text-[#151515]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold tabular-nums">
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
                          className="p-1.5 text-zinc-600 hover:text-[#151515]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-sm font-bold text-[#151515]">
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
          <div className="border-t border-[#E8E8E8] p-6 bg-[#F7F7F7] space-y-4">
            {settings.freeDeliveryThreshold > 0 && totals.amountToFreeDelivery > 0 && (
              <p className="text-xs text-zinc-600 bg-white border border-[#E8E8E8] rounded-lg px-3 py-2">
                Add{' '}
                <strong className="text-[#151515]">
                  {formatCurrency(totals.amountToFreeDelivery)}
                </strong>{' '}
                more for free India-wide delivery.
              </p>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium">
                  {formatCurrency(totals.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Delivery (India-Wide)</span>
                <span className="tabular-nums font-medium">
                  {totals.deliveryFee === 0 ? 'Free' : formatCurrency(totals.deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#151515] pt-2 border-t border-[#E8E8E8]">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(totals.totalAmount)}</span>
              </div>
            </div>

            <p className="text-[11px] text-zinc-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#B5122A] shrink-0" />
              <span>Verified online payment only (UPI, Cards, NetBanking).</span>
            </p>

            <Link
              to="/checkout"
              onClick={() => setCartOpen(false)}
              className="block w-full py-3 px-4 bg-[#B5122A] hover:bg-[#790F24] text-white text-center text-sm font-semibold rounded-lg transition-colors"
            >
              Proceed to Checkout
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
