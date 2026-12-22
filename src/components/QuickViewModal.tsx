import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Heart, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import type { Product } from '../types';
import { useStore } from '../context/StoreContext';
import {
  calculateDiscountPercentage,
  formatCurrency,
  getAvailableStockForSize,
} from '../utils/commerce';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const { addToCart, wishlistIds, toggleWishlist } = useStore();
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!product) return;
    const firstInStock =
      product.availableSizes.find((sz) => getAvailableStockForSize(product, sz) > 0) ||
      product.availableSizes[0] ||
      '';
    setSelectedSize(firstInStock);
    setSelectedColor(product.colors[0] || '');
    setActiveImageIdx(0);
    setQuantity(1);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  const sizeStock = product && selectedSize ? getAvailableStockForSize(product, selectedSize) : 0;
  const discount = product ? calculateDiscountPercentage(product.mrp, product.sellingPrice) : 0;
  const wishlisted = product ? wishlistIds.includes(product.id) : false;
  const activeImage = product?.images[activeImageIdx] || product?.images[0] || '';

  const handleAdd = () => {
    if (!product || !selectedSize || sizeStock <= 0) return;
    addToCart(product, selectedSize, selectedColor || product.colors[0] || 'Standard', quantity);
    onClose();
  };

  return (
    <AnimatePresence>
      {product && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view: ${product.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0B1530]/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white rounded-3xl border border-[#DCE7F5] shadow-[0_32px_90px_-20px_rgba(11,21,48,0.45)]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick view"
              className="absolute top-4 right-4 z-20 p-2 rounded-full bg-white/90 hover:bg-[#EFF6FF] text-[#0B1530] border border-[#DCE7F5] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-2">
              {/* Image Side */}
              <div className="bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/55 p-6 flex flex-col gap-3">
                <div className="relative aspect-square rounded-2xl overflow-hidden bg-white border border-[#DCE7F5] group">
                  {activeImage ? (
                    <img
                      src={activeImage}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-108"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      No image
                    </div>
                  )}
                  {discount > 0 && (
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#1D4ED8] text-white text-[11px] font-bold">
                      -{discount}%
                    </span>
                  )}
                </div>

                {product.images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {product.images.slice(0, 5).map((img, i) => (
                      <button
                        key={img + i}
                        type="button"
                        onClick={() => setActiveImageIdx(i)}
                        className={`w-14 h-14 shrink-0 rounded-xl overflow-hidden border-2 transition-colors cursor-pointer ${
                          activeImageIdx === i
                            ? 'border-[#1D4ED8]'
                            : 'border-transparent hover:border-[#93C5FD]'
                        }`}
                      >
                        <img
                          src={img}
                          alt={`${product.name} thumbnail ${i + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Details Side */}
              <div className="p-6 sm:p-7 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1D4ED8]">
                      {product.brand} · {product.categoryName}
                    </p>
                    <h2 className="font-display text-2xl font-bold text-[#0B1530] mt-1 leading-tight pr-8">
                      {product.name}
                    </h2>
                  </div>

                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display text-2xl font-extrabold tabular-nums text-[#0B1530]">
                      {formatCurrency(product.sellingPrice)}
                    </span>
                    {discount > 0 && (
                      <span className="text-sm text-slate-400 line-through tabular-nums">
                        {formatCurrency(product.mrp)}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {product.description}
                  </p>

                  {/* Size Selector */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0B1530]">Select Size</span>
                      <span className={sizeStock > 0 ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'}>
                        {sizeStock > 0 ? `${sizeStock} in stock` : 'Out of stock'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {product.availableSizes.map((sz) => {
                        const avail = getAvailableStockForSize(product, sz);
                        const selected = selectedSize === sz;
                        return (
                          <button
                            key={sz}
                            type="button"
                            disabled={avail <= 0}
                            onClick={() => {
                              setSelectedSize(sz);
                              setQuantity(1);
                            }}
                            className={`min-w-[44px] h-10 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                              avail <= 0
                                ? 'border-slate-200 text-slate-300 line-through cursor-not-allowed'
                                : selected
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-sm'
                                : 'border-[#DCE7F5] text-[#0B1530] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]'
                            }`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Color Selector */}
                  {product.colors.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-[#0B1530]">Colour</span>
                      <div className="flex flex-wrap gap-2">
                        {product.colors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setSelectedColor(c)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              selectedColor === c
                                ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                                : 'border-[#DCE7F5] text-slate-600 hover:border-[#93C5FD]'
                            }`}
                          >
                            {selectedColor === c && <Check className="w-3 h-3" />}
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quantity */}
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-[#0B1530]">Qty</span>
                    <div className="inline-flex items-center rounded-xl border border-[#DCE7F5] bg-[#F4F8FF]">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="p-2 text-[#0B1530] hover:text-[#1D4ED8] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) => Math.min(Math.max(1, sizeStock), q + 1))
                        }
                        aria-label="Increase quantity"
                        className="p-2 text-[#0B1530] hover:text-[#1D4ED8] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2.5 pt-2 border-t border-[#DCE7F5]">
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      disabled={!selectedSize || sizeStock <= 0}
                      onClick={handleAdd}
                      className="flex-1 btn-shine blue-cta-gradient disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider py-3.5 px-5 rounded-xl flex items-center justify-center gap-2 shadow-[0_12px_28px_-10px_rgba(29,78,216,0.55)] active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>{sizeStock <= 0 ? 'Out of Stock' : 'Add to Cart'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(product.id)}
                      aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                      className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        wishlisted
                          ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                          : 'border-[#DCE7F5] text-slate-600 hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${wishlisted ? 'fill-[#1D4ED8]' : ''}`} />
                    </button>
                  </div>
                  <Link
                    to={`/product/${product.id}`}
                    onClick={onClose}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E3A8A] py-1.5 transition-colors"
                  >
                    <span>View full product details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
