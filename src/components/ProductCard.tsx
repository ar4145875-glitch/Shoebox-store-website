import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart, ShoppingBag, Package } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import {
  calculateDiscountPercentage,
  formatCurrency,
  getAvailableStockForSize,
} from '../utils/commerce';
import { QuickViewModal } from './QuickViewModal';

export function ProductCard({ product }: { product: Product }) {
  const { addToCart, wishlistIds, toggleWishlist } = useStore();
  const [imgFailed, setImgFailed] = useState(false);
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  const isWishlisted = wishlistIds.includes(product.id);
  const discount = calculateDiscountPercentage(product.mrp, product.sellingPrice);
  const firstInStockSize =
    product.availableSizes.find((s) => getAvailableStockForSize(product, s) > 0) ||
    product.availableSizes[0] ||
    '';

  const stockLabel =
    product.stockQuantity <= 0
      ? 'Out of Stock'
      : product.stockQuantity <= 5
        ? `Only ${product.stockQuantity} left`
        : 'In Stock';

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!firstInStockSize || product.stockQuantity <= 0) return;
    addToCart(product, firstInStockSize, product.colors[0] || 'Default', 1);
  };

  return (
    <>
      <article className="group flex flex-col bg-white border border-[#DCE7F5] rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:border-[#93C5FD] hover:shadow-[0_20px_44px_-18px_rgba(29,78,216,0.32)]">
        <div className="relative aspect-[4/3] bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/55 overflow-hidden">
          <Link to={`/product/${product.id}`} className="block w-full h-full">
            {!imgFailed && product.images[0] ? (
              <img
                src={product.images[0]}
                alt={product.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-108"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4">
                <Package className="w-8 h-8 mb-2 stroke-[1.5] text-[#60A5FA]" />
                <span className="text-xs font-medium text-slate-500 text-center">
                  {product.name}
                </span>
              </div>
            )}
          </Link>

          {discount > 0 && (
            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#1D4ED8] text-white text-[10px] font-bold tracking-wide shadow-sm">
              {discount}% OFF
            </span>
          )}

          <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 border border-[#DCE7F5] flex items-center justify-center text-[#0B1530] hover:text-[#1D4ED8] hover:border-[#93C5FD] transition-colors shadow-sm cursor-pointer"
            >
              <Heart
                className={`w-4 h-4 ${isWishlisted ? 'fill-[#1D4ED8] text-[#1D4ED8]' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setQuickViewOpen(true)}
              aria-label={`Quick view ${product.name}`}
              title="Quick View"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 border border-[#DCE7F5] flex items-center justify-center text-[#0B1530] hover:text-[#1D4ED8] hover:border-[#93C5FD] transition-all shadow-sm cursor-pointer sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0"
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2.5 sm:gap-3">
          <div>
            <p className="text-[11px] sm:text-xs text-[#1D4ED8] font-medium truncate mb-0.5">
              {product.brand} · {product.categoryName}
            </p>
            <Link
              to={`/product/${product.id}`}
              className="font-display text-sm sm:text-base font-bold text-[#0B1530] hover:text-[#1D4ED8] transition-colors line-clamp-1"
            >
              {product.name}
            </Link>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-1 truncate">
              Sizes: {product.availableSizes.join(', ')}
            </p>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#DCE7F5]">
            <div className="flex flex-wrap items-baseline justify-between gap-1.5">
              <div className="flex items-baseline gap-1.5 sm:gap-2 tabular-nums">
                <span className="text-sm sm:text-base font-extrabold text-[#0B1530]">
                  {formatCurrency(product.sellingPrice)}
                </span>
                {product.mrp > product.sellingPrice && (
                  <span className="text-[11px] sm:text-xs text-slate-400 line-through">
                    {formatCurrency(product.mrp)}
                  </span>
                )}
              </div>
              <span
                className={`text-[11px] font-medium ${
                  product.stockQuantity <= 0
                    ? 'text-slate-400'
                    : product.stockQuantity <= 5
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {stockLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={product.stockQuantity <= 0}
              className="btn-shine w-full py-2 sm:py-2.5 px-3 sm:px-4 blue-cta-gradient disabled:bg-slate-200 disabled:bg-none disabled:text-slate-500 text-white text-[11px] sm:text-xs font-semibold rounded-xl transition-transform active:scale-[0.98] inline-flex items-center justify-center gap-1.5 sm:gap-2 shadow-[0_8px_18px_-8px_rgba(29,78,216,0.45)] cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {product.stockQuantity <= 0
                  ? 'Out of Stock'
                  : `Add UK ${firstInStockSize}`}
              </span>
            </button>
          </div>
        </div>
      </article>

      <QuickViewModal
        product={quickViewOpen ? product : null}
        onClose={() => setQuickViewOpen(false)}
      />
    </>
  );
}
