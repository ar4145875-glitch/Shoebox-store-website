import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  MessageCircle,
  Minus,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  fetchProductReviews,
  getProductById,
  submitProductReview,
} from '../services/storeService';
import type { Product, ProductReview } from '../types';
import {
  buildWhatsAppOrderUrl,
  calculateDiscountPercentage,
  formatCurrency,
  getAvailableStockForSize,
} from '../utils/commerce';
import { ProductCard } from '../components/ProductCard';

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    products,
    settings,
    addToCart,
    wishlistIds,
    toggleWishlist,
    recordRecentlyViewed,
    recentlyViewedIds,
    user,
    showToast,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setActiveImageIdx(0);
    setSelectedSize('');
    setQuantity(1);

    const fromList = products.find((p) => p.id === id);
    if (fromList) {
      setProduct(fromList);
      setSelectedColor(fromList.colors[0] || '');
      setLoading(false);
      recordRecentlyViewed(id);
    } else {
      getProductById(id)
        .then((fetched) => {
          if (!active) return;
          setProduct(fetched);
          if (fetched) {
            setSelectedColor(fetched.colors[0] || '');
            recordRecentlyViewed(id);
          }
        })
        .catch(() => {
          if (active) setProduct(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    fetchProductReviews(id)
      .then((list) => {
        if (active) setReviews(list);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [id, products, recordRecentlyViewed]);

  const sizeStockAvailable = useMemo(() => {
    if (!product || !selectedSize) return 0;
    return getAvailableStockForSize(product, selectedSize);
  }, [product, selectedSize]);

  const canPurchase = Boolean(
    selectedSize && sizeStockAvailable > 0 && quantity >= 1 && quantity <= sizeStockAvailable
  );

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
      .slice(0, 3);
  }, [products, product]);

  const recentlyViewedProducts = useMemo(() => {
    if (!product) return [];
    return recentlyViewedIds
      .filter((vid) => vid !== product.id)
      .map((vid) => products.find((p) => p.id === vid))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 3);
  }, [recentlyViewedIds, products, product]);

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="aspect-square rounded-2xl bg-[#F4F8FF] animate-pulse" />
          <div className="space-y-4">
            <div className="h-8 w-2/3 bg-[#F4F8FF] rounded animate-pulse" />
            <div className="h-6 w-1/3 bg-[#F4F8FF] rounded animate-pulse" />
            <div className="h-32 w-full bg-[#F4F8FF] rounded animate-pulse" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#0B1530]">
          Product not found
        </h1>
        <p className="text-sm text-zinc-600">
          This footwear listing may have been removed or is currently unpublished.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Shop</span>
        </Link>
      </main>
    );
  }

  const discount = calculateDiscountPercentage(product.mrp, product.sellingPrice);
  const isWishlisted = wishlistIds.includes(product.id);
  const activeImage = product.images[activeImageIdx] || product.images[0] || '';

  const handleAddToCart = () => {
    if (!canPurchase) {
      showToast('Please select a shoe size and valid quantity first.', 'error');
      return;
    }
    addToCart(product, selectedSize, selectedColor || 'Default', quantity);
  };

  const handleBuyNow = () => {
    if (!canPurchase) {
      showToast('Please select a shoe size and valid quantity first.', 'error');
      return;
    }
    const ok = addToCart(product, selectedSize, selectedColor || 'Default', quantity);
    if (ok) navigate('/checkout');
  };

  const productLink =
    typeof window !== 'undefined' && window.location.origin
      ? `${window.location.origin}/product/${product.id}`
      : `https://shoeboxstore.in/product/${product.id}`;

  const whatsappOrderUrl = buildWhatsAppOrderUrl({
    whatsappNumber: settings.whatsappNumber || settings.phone,
    storeName: settings.storeName,
    productName: product.name,
    brand: product.brand,
    sku: product.sku,
    color: selectedColor || undefined,
    size: selectedSize ? `UK ${selectedSize}` : 'Not selected',
    quantity,
    unitPrice: product.sellingPrice,
    productUrl: productLink,
  });

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Sign in to submit a product review.', 'info');
      return;
    }
    if (commentInput.trim().length < 2) {
      showToast('Please write a brief review comment.', 'error');
      return;
    }
    setSubmittingReview(true);
    try {
      await submitProductReview(product.id, {
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Customer',
        rating: ratingInput,
        comment: commentInput,
      });
      setCommentInput('');
      const updated = await fetchProductReviews(product.id);
      setReviews(updated);
      showToast('Review submitted. Thank you!', 'success');
    } catch {
      showToast('Could not submit review. Please ensure your email is verified.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
      <div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#0B1530] mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Shop</span>
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Sticky Image Gallery */}
          <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-28">
            <div className="relative aspect-[4/3] bg-[#F4F8FF] border border-[#DCE7F5] rounded-2xl overflow-hidden group">
              {activeImage ? (
                <>
                  <img
                    src={activeImage}
                    alt={`${product.name} view ${activeImageIdx + 1}`}
                    referrerPolicy="no-referrer"
                    onClick={() => setZoomOpen(true)}
                    className="w-full h-full object-cover cursor-zoom-in transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label="Zoom product image"
                    className="absolute bottom-4 right-4 px-3 py-2 bg-white/95 border border-[#DCE7F5] rounded-lg text-xs font-semibold text-[#0B1530] inline-flex items-center gap-1.5 shadow-sm hover:bg-[#F4F8FF]"
                  >
                    <ZoomIn className="w-4 h-4" />
                    <span>Zoom</span>
                  </button>
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400">
                  <Package className="w-10 h-10 mb-2" />
                  <span className="text-sm">{product.name}</span>
                </div>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                {product.images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                      idx === activeImageIdx
                        ? 'border-[#1D4ED8]'
                        : 'border-[#DCE7F5] hover:border-zinc-400'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Purchase Module */}
          <div className="lg:col-span-5 space-y-6 border border-[#DCE7F5] rounded-2xl p-6 sm:p-8 bg-white lg:sticky lg:top-28">
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-500">
                {product.brand} · {product.categoryName} · SKU {product.sku}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1530]">
                {product.name}
              </h1>
              {avgRating && (
                <div className="flex items-center gap-1.5 text-xs text-zinc-700">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span className="font-semibold tabular-nums">{avgRating}</span>
                  <span className="text-zinc-500">
                    ({reviews.length} review{reviews.length === 1 ? '' : 's'})
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-baseline gap-3 pb-4 border-b border-[#DCE7F5] tabular-nums">
              <span className="font-display text-3xl font-bold text-[#0B1530]">
                {formatCurrency(product.sellingPrice)}
              </span>
              {product.mrp > product.sellingPrice && (
                <>
                  <span className="text-base text-zinc-400 line-through">
                    {formatCurrency(product.mrp)}
                  </span>
                  <span className="text-sm font-bold text-[#1D4ED8]">
                    {discount}% off
                  </span>
                </>
              )}
            </div>

            {/* Color Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0B1530]">
                Colour: <span className="font-normal text-zinc-600">{selectedColor}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      selectedColor === color
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 text-[#1D4ED8]'
                        : 'border-[#DCE7F5] text-zinc-700 hover:border-[#0B1530]'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selector (Requires Explicit Choice) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0B1530]">Select Shoe Size</span>
                {!selectedSize ? (
                  <span className="font-semibold text-[#1D4ED8]">Required before adding</span>
                ) : (
                  <span
                    className={`font-medium ${
                      sizeStockAvailable > 0 ? 'text-emerald-700' : 'text-zinc-500'
                    }`}
                  >
                    {sizeStockAvailable > 0
                      ? `${sizeStockAvailable} pair(s) in stock`
                      : 'Size out of stock'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {product.availableSizes.map((size) => {
                  const stockForSize = getAvailableStockForSize(product, size);
                  const disabled = stockForSize <= 0;
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedSize(size);
                        setQuantity(1);
                      }}
                      className={`py-2.5 text-xs font-semibold rounded-lg border transition-colors tabular-nums ${
                        disabled
                          ? 'border-[#DCE7F5] bg-[#F4F8FF] text-zinc-400 line-through cursor-not-allowed'
                          : active
                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                            : 'border-[#DCE7F5] bg-white text-[#0B1530] hover:border-[#0B1530]'
                      }`}
                    >
                      UK {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity & Action Buttons */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center border border-[#DCE7F5] rounded-lg">
                  <button
                    type="button"
                    disabled={!selectedSize || sizeStockAvailable <= 0}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2.5 text-[#0B1530] hover:bg-[#F4F8FF] disabled:opacity-40 rounded-l-lg"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    disabled={!selectedSize || sizeStockAvailable <= 0}
                    onClick={() =>
                      setQuantity((q) =>
                        Math.min(Math.max(1, sizeStockAvailable), q + 1)
                      )
                    }
                    aria-label="Increase quantity"
                    className="p-2.5 text-[#0B1530] hover:bg-[#F4F8FF] disabled:opacity-40 rounded-r-lg"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                  className="p-3 border border-[#DCE7F5] rounded-lg hover:border-[#1D4ED8] transition-colors"
                >
                  <Heart
                    className={`w-5 h-5 ${
                      isWishlisted ? 'fill-[#1D4ED8] text-[#1D4ED8]' : 'text-[#0B1530]'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!canPurchase}
                  onClick={handleAddToCart}
                  className="py-3 px-5 bg-[#0B1530] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{selectedSize ? 'Add to Cart' : 'Select Size First'}</span>
                </button>
                <button
                  type="button"
                  disabled={!canPurchase}
                  onClick={handleBuyNow}
                  className="py-3 px-5 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  Buy Now
                </button>
              </div>

              {canPurchase ? (
                <a
                  href={whatsappOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] py-3 px-5 bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Order on WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      product.stockQuantity <= 0
                        ? 'This product is currently out of stock.'
                        : 'Please select an available shoe size to order on WhatsApp.',
                      'info'
                    )
                  }
                  className="w-full min-h-[46px] py-3 px-5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Order on WhatsApp</span>
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-[#DCE7F5] space-y-4">
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                  Product Description
                </h2>
                <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>

              <div className="bg-[#F4F8FF] rounded-xl p-4 space-y-3 text-xs text-zinc-700">
                <div className="flex items-start gap-2.5">
                  <Truck className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0B1530]">India-Wide Shipping</p>
                    <p className="mt-0.5 leading-relaxed">
                      {settings.shippingPolicy}
                      {settings.freeDeliveryThreshold > 0
                        ? ` (Free delivery above ${formatCurrency(settings.freeDeliveryThreshold)}.)`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 pt-2 border-t border-[#DCE7F5]">
                  <RotateCcw className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0B1530]">Return &amp; Exchange Policy</p>
                    <p className="mt-0.5 leading-relaxed">{settings.returnPolicy}</p>
                  </div>
                </div>
                <p className="text-xs text-emerald-700 flex items-center gap-1.5 pt-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Includes original SHOE BOX packaging &amp; authentic quality check.</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews */}
      <section className="border-t border-[#DCE7F5] pt-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#0B1530]">
            Customer Reviews
          </h2>
          <p className="text-sm text-zinc-600">
            Share your feedback on fit, comfort, and build quality.
          </p>

          <form
            onSubmit={handleReviewSubmit}
            className="border border-[#DCE7F5] rounded-xl p-5 space-y-4 bg-[#F4F8FF]"
          >
            <div>
              <label className="block text-xs font-semibold text-[#0B1530] mb-1.5">
                Rating
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingInput(star)}
                    aria-label={`Rate ${star} out of 5`}
                    className="p-1"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= ratingInput
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-zinc-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-[#0B1530] mb-1.5">
                Your Review
              </label>
              <textarea
                id="review-comment"
                rows={3}
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder={
                  user
                    ? 'Tell shoppers about the sizing and comfort...'
                    : 'Sign in via Account to post a review.'
                }
                className="w-full px-3 py-2 text-sm border border-[#DCE7F5] rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              disabled={submittingReview}
              className="px-5 py-2.5 bg-[#0B1530] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {submittingReview ? 'Submitting...' : 'Post Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <div className="border border-[#DCE7F5] rounded-xl p-8 text-center text-sm text-zinc-500">
              No reviews yet for {product.name}. Be the first to review after trying your pair.
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="border border-[#DCE7F5] rounded-xl p-5 bg-white space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#0B1530]">
                    {rev.userName}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < rev.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-zinc-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-zinc-700 leading-relaxed">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related & Recently Viewed */}
      {relatedProducts.length > 0 && (
        <section className="border-t border-[#DCE7F5] pt-12 space-y-6">
          <h2 className="font-display text-2xl font-bold text-[#0B1530]">
            Related Footwear
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {recentlyViewedProducts.length > 0 && (
        <section className="border-t border-[#DCE7F5] pt-12 space-y-6">
          <h2 className="font-display text-2xl font-bold text-[#0B1530]">
            Recently Viewed
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {recentlyViewedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Image Zoom Modal */}
      {zoomOpen && activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed product image"
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoomed view"
            className="absolute top-5 right-5 p-2 bg-white text-[#0B1530] rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activeImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </main>
  );
}
