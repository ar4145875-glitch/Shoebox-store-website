import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Package } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import {
  calculateDiscountPercentage,
  formatCurrency,
  getAvailableStockForSize,
} from '../utils/commerce';

export function ProductCard({ product }: { product: Product }) {
  const { addToCart, wishlistIds, toggleWishlist } = useStore();
  const [imgFailed, setImgFailed] = useState(false);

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
    <article className="group flex flex-col bg-white border border-[#E8E8E8] rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] bg-[#F7F7F7] overflow-hidden">
        <Link to={`/product/${product.id}`} className="block w-full h-full">
          {!imgFailed && product.images[0] ? (
            <img
              src={product.images[0]}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 p-4">
              <Package className="w-8 h-8 mb-2 stroke-[1.5]" />
              <span className="text-xs font-medium text-zinc-500 text-center">
                {product.name}
              </span>
            </div>
          )}
        </Link>

        {discount > 0 && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#B5122A] text-white text-[10px] font-bold tracking-wide">
            {discount}% OFF
          </span>
        )}

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute top-2.5 right-2.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 border border-[#E8E8E8] flex items-center justify-center text-[#151515] hover:text-[#B5122A] transition-colors shadow-sm"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? 'fill-[#B5122A] text-[#B5122A]' : ''}`}
          />
        </button>
      </div>

      <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2.5 sm:gap-3">
        <div>
          <p className="text-[11px] sm:text-xs text-zinc-500 truncate mb-0.5">
            {product.brand} · {product.categoryName}
          </p>
          <Link
            to={`/product/${product.id}`}
            className="font-display text-sm sm:text-base font-semibold text-[#151515] hover:text-[#B5122A] transition-colors line-clamp-1"
          >
            {product.name}
          </Link>
          <p className="text-[11px] sm:text-xs text-zinc-500 mt-1 truncate">
            Sizes: {product.availableSizes.join(', ')}
          </p>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-[#E8E8E8]">
          <div className="flex flex-wrap items-baseline justify-between gap-1.5">
            <div className="flex items-baseline gap-1.5 sm:gap-2 tabular-nums">
              <span className="text-sm sm:text-base font-bold text-[#151515]">
                {formatCurrency(product.sellingPrice)}
              </span>
              {product.mrp > product.sellingPrice && (
                <span className="text-[11px] sm:text-xs text-zinc-400 line-through">
                  {formatCurrency(product.mrp)}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] font-medium ${
                product.stockQuantity <= 0
                  ? 'text-zinc-400'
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
            className="w-full py-2 sm:py-2.5 px-3 sm:px-4 bg-[#151515] hover:bg-[#B5122A] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-[11px] sm:text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 sm:gap-2"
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
  );
}
