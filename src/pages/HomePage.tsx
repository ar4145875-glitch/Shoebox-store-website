import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Facebook,
  Instagram,
  Lock,
  MessageCircle,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import {
  fetchRecentVerifiedReviews,
  subscribeNewsletter,
} from '../services/storeService';
import type { ProductReview } from '../types';
import {
  calculateDiscountPercentage,
  CAMPAIGN_ASSETS,
  DEFAULT_SOCIAL_GALLERY,
  formatCurrency,
  OFFICIAL_FACEBOOK_NAME,
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_INSTAGRAM_HANDLE,
  OFFICIAL_INSTAGRAM_URL,
} from '../utils/commerce';

type CollectionTab = 'trending' | 'new' | 'bestsellers' | 'offers' | 'recommended';

const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  'mens-shoes': CAMPAIGN_ASSETS.mensAthletic,
  'womens-shoes': CAMPAIGN_ASSETS.womensEditorial,
  'kids-shoes': CAMPAIGN_ASSETS.hero,
  'sports-shoes': CAMPAIGN_ASSETS.mensAthletic,
  boots: CAMPAIGN_ASSETS.craftsmanship,
  sneakers: CAMPAIGN_ASSETS.hero,
  'casual-shoes': CAMPAIGN_ASSETS.seasonalDrop,
  'formal-shoes': CAMPAIGN_ASSETS.craftsmanship,
  'sandals-slippers': CAMPAIGN_ASSETS.womensEditorial,
  sandals: CAMPAIGN_ASSETS.womensEditorial,
  slippers: CAMPAIGN_ASSETS.seasonalDrop,
};

export function HomePage() {
  const {
    categories,
    products,
    productsLoading,
    settings,
    homepageConfig,
    isAdmin,
    recentlyViewedIds,
    showToast,
  } = useStore();

  const [activeSlide, setActiveSlide] = useState(0);
  const [activeTab, setActiveTab] = useState<CollectionTab>('trending');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNews, setSubmittingNews] = useState(false);
  const [verifiedReviews, setVerifiedReviews] = useState<
    (ProductReview & { productName?: string })[]
  >([]);

  const slides = homepageConfig.heroBanners;
  const safeSlideIndex = slides.length > 0 ? activeSlide % slides.length : 0;
  const currentBanner = slides[safeSlideIndex];

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  useEffect(() => {
    if (products.length === 0) {
      setVerifiedReviews([]);
      return;
    }
    let active = true;
    const ids = products.slice(0, 6).map((p) => p.id);
    const nameById = new Map(products.map((p) => [p.id, p.name]));
    fetchRecentVerifiedReviews(ids)
      .then((rows) => {
        if (!active) return;
        setVerifiedReviews(
          rows.map((r) => ({
            ...r,
            productName: nameById.get(r.productId),
          }))
        );
      })
      .catch(() => {
        if (active) setVerifiedReviews([]);
      });
    return () => {
      active = false;
    };
  }, [products]);

  const categoryTiles = useMemo(() => {
    const preferredOrder = [
      'mens-shoes',
      'womens-shoes',
      'kids-shoes',
      'sports-shoes',
      'boots',
      'sneakers',
    ];
    const sorted = [...categories].sort((a, b) => {
      const ia = preferredOrder.indexOf(a.slug || a.id);
      const ib = preferredOrder.indexOf(b.slug || b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.sortOrder - b.sortOrder;
    });
    return sorted.slice(0, 6);
  }, [categories]);

  const displayedProducts = useMemo(() => {
    if (products.length === 0) return [];
    if (activeTab === 'trending') {
      return [...products]
        .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0))
        .slice(0, 6);
    }
    if (activeTab === 'bestsellers') {
      const best = products.filter((p) => p.isBestSeller);
      return (best.length > 0 ? best : products).slice(0, 6);
    }
    if (activeTab === 'new') {
      const arrivals = products.filter((p) => p.isNewArrival);
      return (arrivals.length > 0 ? arrivals : products).slice(0, 6);
    }
    if (activeTab === 'offers') {
      const discounted = products.filter(
        (p) => calculateDiscountPercentage(p.mrp, p.sellingPrice) > 0
      );
      return discounted.slice(0, 6);
    }
    const recentSet = new Set(recentlyViewedIds);
    const recentMatches = products.filter((p) => recentSet.has(p.id));
    const featured = products.filter((p) => p.featured);
    const pool =
      recentMatches.length > 0 ? recentMatches : featured.length > 0 ? featured : products;
    return pool.slice(0, 6);
  }, [products, activeTab, recentlyViewedIds]);

  const socialGallery = useMemo(() => {
    const items = homepageConfig.socialGallery;
    return Array.isArray(items) && items.length > 0 ? items : DEFAULT_SOCIAL_GALLERY;
  }, [homepageConfig.socialGallery]);

  const instagramUrl = settings.instagramUrl || OFFICIAL_INSTAGRAM_URL;
  const instagramHandle = settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE;
  const facebookUrl = settings.facebookUrl || OFFICIAL_FACEBOOK_URL;
  const facebookName = settings.facebookName || OFFICIAL_FACEBOOK_NAME;
  const whatsappDigits = (settings.whatsappNumber || settings.phone).replace(/\D/g, '').slice(-10);

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newsletterEmail.trim())) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    setSubmittingNews(true);
    try {
      await subscribeNewsletter(newsletterEmail);
      setNewsletterEmail('');
      showToast('You are subscribed to SHOE BOX updates.', 'success');
    } catch {
      showToast('Could not complete subscription. Please try again.', 'error');
    } finally {
      setSubmittingNews(false);
    }
  };

  return (
    <main className="bg-white">
      {/* Cinematic Full-Width Hero Carousel */}
      {currentBanner && (
        <section aria-label="Featured campaign" className="relative bg-[#151515] overflow-hidden">
          <div className="relative min-h-[360px] sm:min-h-[450px] lg:min-h-[540px] flex items-center">
            <img
              src={currentBanner.imageUrl || CAMPAIGN_ASSETS.hero}
              alt={currentBanner.headline}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#151515]/90 via-[#151515]/60 to-[#151515]/15" />

            <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 py-10 sm:py-16">
              <div className="max-w-xl space-y-4 sm:space-y-5 text-white">
                {currentBanner.eyebrow && (
                  <p className="text-[11px] sm:text-xs font-bold tracking-[0.2em] uppercase text-[#B5122A] bg-white/95 inline-block px-2.5 py-1 rounded">
                    {currentBanner.eyebrow}
                  </p>
                )}
                <h1
                  className="font-display font-extrabold tracking-tight leading-[1.03] uppercase"
                  style={{ fontSize: 'clamp(2rem, 4.8vw, 3.75rem)', textWrap: 'balance' }}
                >
                  {currentBanner.headline}
                </h1>
                <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-md">
                  {currentBanner.subheading}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    to={currentBanner.primaryCtaLink || '/shop'}
                    className="px-6 py-3 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs sm:text-sm font-bold tracking-wider uppercase rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-lg"
                  >
                    <span>{currentBanner.primaryCtaLabel || 'SHOP COLLECTION'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  {currentBanner.secondaryCtaLabel && (
                    <Link
                      to={currentBanner.secondaryCtaLink || '/shop?tag=new'}
                      className="px-5 py-3 bg-white/95 hover:bg-white text-[#151515] text-xs sm:text-sm font-bold tracking-wider uppercase rounded-lg transition-colors whitespace-nowrap"
                    >
                      {currentBanner.secondaryCtaLabel}
                    </Link>
                  )}
                </div>
              </div>
            </div>

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)
                  }
                  aria-label="Previous hero banner"
                  className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 text-white items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
                  aria-label="Next hero banner"
                  className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 text-white items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                <div className="absolute bottom-4 inset-x-0 z-20 flex items-center justify-center gap-2">
                  {slides.map((slide, idx) => (
                    <button
                      key={slide.id || idx}
                      type="button"
                      onClick={() => setActiveSlide(idx)}
                      aria-label={`View banner slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === safeSlideIndex
                          ? 'w-7 bg-[#B5122A]'
                          : 'w-2 bg-white/60 hover:bg-white'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* Signature Dark Statement Strip */}
      <section className="bg-[#151515] text-white py-3.5 sm:py-4 px-4 border-y border-zinc-800">
        <p className="font-display text-center text-xs sm:text-base lg:text-lg font-extrabold tracking-[0.16em] uppercase">
          {homepageConfig.brandStatement}
        </p>
      </section>

      {/* Photographic Category Tiles (Men, Women, Kids, Sports Shoes, Boots, Sneakers) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B5122A]">
              Curated Departments
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#151515] mt-1">
              Shop by Category
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-xs sm:text-sm font-semibold text-[#B5122A] hover:text-[#790F24] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>All Categories</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {categoryTiles.map((cat) => {
            const tileImage =
              cat.imageUrl ||
              CATEGORY_FALLBACK_IMAGES[cat.slug] ||
              CATEGORY_FALLBACK_IMAGES[cat.id] ||
              CAMPAIGN_ASSETS.hero;
            return (
              <Link
                key={cat.id}
                to={`/shop?category=${encodeURIComponent(cat.slug || cat.id)}`}
                className="group relative aspect-[4/3] sm:aspect-[16/11] rounded-xl overflow-hidden border border-[#E8E8E8] bg-[#151515]"
              >
                <img
                  src={tileImage}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-4 sm:p-6 flex flex-col justify-end text-white">
                  <h3 className="font-display text-base sm:text-xl font-bold leading-snug">
                    {cat.name}
                  </h3>
                  <span className="text-[11px] sm:text-xs font-semibold text-white/90 group-hover:text-white mt-0.5 inline-flex items-center gap-1">
                    <span className="border-b border-[#B5122A] pb-0.5">Shop Now</span>
                    <ArrowRight className="w-3 h-3 text-[#B5122A]" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Collections Tabs */}
      <section className="border-t border-[#E8E8E8] bg-[#F7F7F7] py-12 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B5122A]">
                Live Store Catalogue
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#151515] mt-1">
                Trending Collections
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Featured collections"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
            >
              {[
                { id: 'trending', label: 'Trending' },
                { id: 'new', label: 'New Arrivals' },
                { id: 'bestsellers', label: 'Best Sellers' },
                { id: 'offers', label: 'Exclusive Offers' },
                { id: 'recommended', label: 'Recommended' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id as CollectionTab)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'bg-[#B5122A] text-white border-[#B5122A]'
                      : 'bg-white text-[#151515] border-[#E8E8E8] hover:border-[#151515]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {productsLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-72 rounded-xl border border-[#E8E8E8] bg-white animate-pulse"
                />
              ))}
            </div>
          ) : displayedProducts.length === 0 ? (
            <div className="border border-[#E8E8E8] bg-white rounded-2xl p-8 sm:p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#F7F7F7] border border-[#E8E8E8] mx-auto flex items-center justify-center text-[#151515]">
                <Store className="w-5 h-5" />
              </div>
              <div className="max-w-md mx-auto">
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#151515]">
                  {products.length === 0
                    ? 'Store inventory awaiting owner uploads'
                    : 'No pairs in this collection tab yet'}
                </h3>
                <p className="text-sm text-zinc-600 mt-1">
                  {products.length === 0
                    ? 'SHOE BOX displays only real, store-verified footwear. Once products are uploaded from the Admin Dashboard, they appear here live.'
                    : 'Check All Footwear or switch collection tabs to browse published pairs.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  to="/shop"
                  className="px-5 py-2.5 bg-[#151515] hover:bg-[#B5122A] text-white text-xs font-semibold rounded-lg transition-colors"
                >
                  Browse Full Catalogue
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="px-5 py-2.5 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    Upload Products in Admin
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-6">
              {displayedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Full-Width Promotional Banner + 4-Tile Store Assurance Strip (Zero COD) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 space-y-8">
        <div className="relative rounded-2xl overflow-hidden border border-[#E8E8E8] bg-[#151515]">
          <img
            src={homepageConfig.promoImageUrl || CAMPAIGN_ASSETS.seasonalDrop}
            alt={homepageConfig.promoTitle || 'SHOE BOX seasonal showcase'}
            referrerPolicy="no-referrer"
            className="w-full h-64 sm:h-80 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#151515]/92 via-[#151515]/65 to-transparent p-6 sm:p-12 flex flex-col justify-center max-w-xl text-white space-y-3.5">
            <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-white bg-[#B5122A] inline-block px-2.5 py-1 rounded self-start">
              Official Storefront
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
              {homepageConfig.promoTitle || 'Official SHOE BOX Footwear Studio'}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
              {homepageConfig.promoDescription ||
                'Browse store-verified footwear with transparent UK sizing, 7-day size exchanges, and India-wide delivery on verified online orders.'}
            </p>
            <div>
              <Link
                to={homepageConfig.promoCtaLink || '/shop'}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
              >
                <span>{homepageConfig.promoCtaLabel || 'SHOP COLLECTION'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Store Assurance Strip — 100% Online Payment Only */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Link
            to="/shipping"
            className="flex items-start gap-3 p-4 border border-[#E8E8E8] rounded-xl bg-white hover:border-[#B5122A] transition-colors"
          >
            <Truck className="w-5 h-5 text-[#B5122A] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-[#151515]">India-Wide Shipping</p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5">
                {settings.freeDeliveryThreshold > 0
                  ? `Free above ${formatCurrency(settings.freeDeliveryThreshold)}`
                  : `All serviceable PIN codes · ${formatCurrency(settings.deliveryCharge)}`}
              </p>
            </div>
          </Link>
          <div className="flex items-start gap-3 p-4 border border-[#E8E8E8] rounded-xl bg-white">
            <Lock className="w-5 h-5 text-[#B5122A] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-[#151515]">
                Verified Online Payments
              </p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5">
                UPI, Cards &amp; NetBanking only
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 border border-[#E8E8E8] rounded-xl bg-white">
            <RotateCcw className="w-5 h-5 text-[#B5122A] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-[#151515]">7-Day Exchanges</p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5">
                Hassle-free size swaps
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 border border-[#E8E8E8] rounded-xl bg-white">
            <Shield className="w-5 h-5 text-[#B5122A] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-[#151515]">Authentic Pairs</p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5">
                Quality-checked before dispatch
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Official Instagram Section: STEP INTO OUR WORLD */}
      <section
        aria-label="Official SHOE BOX Instagram gallery"
        className="border-t border-[#E8E8E8] bg-white py-12 sm:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#B5122A]">
                <Instagram className="w-3.5 h-3.5" />
                <span>{instagramHandle}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#151515] uppercase tracking-tight">
                {homepageConfig.socialSectionHeadline || 'STEP INTO OUR WORLD'}
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {homepageConfig.socialSectionSubheading ||
                  'Discover our latest footwear collections, styles and exclusive updates.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#B5122A] hover:bg-[#790F24] text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors whitespace-nowrap"
              >
                <Instagram className="w-4 h-4" />
                <span>{homepageConfig.socialSectionCtaLabel || 'FOLLOW OUR JOURNEY'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-3 border border-[#E8E8E8] hover:border-[#151515] text-[#151515] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Facebook className="w-4 h-4 text-[#B5122A]" />
                <span>{facebookName}</span>
              </a>
              {whatsappDigits && (
                <a
                  href={`https://wa.me/91${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-3 bg-[#151515] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span>WhatsApp {settings.whatsappNumber || settings.phone}</span>
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {socialGallery.slice(0, 10).map((post) => (
              <a
                key={post.id}
                href={post.postUrl || instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View Instagram post: ${post.caption}`}
                className="group relative aspect-[4/5] rounded-xl overflow-hidden border border-[#E8E8E8] bg-[#F7F7F7]"
              >
                {post.mediaType === 'video' ? (
                  <video
                    src={post.mediaUrl}
                    poster={post.thumbnailUrl || CAMPAIGN_ASSETS.hero}
                    muted
                    playsInline
                    loop
                    autoPlay
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <img
                    src={post.mediaUrl || CAMPAIGN_ASSETS.hero}
                    alt={post.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
                <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center">
                  {post.mediaType === 'video' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Instagram className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 text-white">
                  <p className="text-[11px] leading-snug line-clamp-2">{post.caption}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Verified Customer Reviews & Newsletter */}
      <section className="border-t border-[#E8E8E8] bg-[#F7F7F7] py-12 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B5122A] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Verified Customer Reviews</span>
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#151515] mt-1">
                  Real Feedback From SHOE BOX Buyers
                </h2>
              </div>
              <Link
                to="/shop"
                className="text-xs font-semibold text-[#B5122A] hover:underline inline-flex items-center gap-1"
              >
                <span>Shop &amp; Rate Your Pair</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {verifiedReviews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {verifiedReviews.slice(0, 3).map((rev) => (
                  <article
                    key={rev.id}
                    className="bg-white border border-[#E8E8E8] rounded-2xl p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#151515]">{rev.userName}</span>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < rev.rating ? 'fill-[#B5122A] text-[#B5122A]' : 'text-zinc-200'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-zinc-700 leading-relaxed line-clamp-3">
                      {rev.comment}
                    </p>
                    {rev.productName && (
                      <Link
                        to={`/product/${rev.productId}`}
                        className="inline-block text-[11px] font-semibold text-[#B5122A] hover:underline"
                      >
                        {rev.productName}
                      </Link>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="bg-white border border-[#E8E8E8] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 max-w-xl">
                  <h3 className="font-display text-lg font-bold text-[#151515]">
                    Honest ratings published only by real customers
                  </h3>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    Every review displayed on SHOE BOX is submitted directly by signed-in shoppers on individual product pages—never fabricated or pre-filled.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <Link
                    to="/shop"
                    className="px-4 py-2.5 bg-[#151515] hover:bg-[#B5122A] text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    Browse Footwear
                  </Link>
                  <Link
                    to="/contact"
                    className="px-4 py-2.5 border border-[#E8E8E8] hover:border-[#151515] text-[#151515] text-xs font-semibold rounded-lg transition-colors"
                  >
                    Ask Fit Specialist
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E8E8E8] rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-lg space-y-1.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#151515]">
                Get notified on new footwear arrivals
              </h2>
              <p className="text-sm text-zinc-600">
                Receive restock alerts, seasonal drops, and exclusive store coupon codes.
              </p>
            </div>
            <form
              onSubmit={handleNewsletterSubmit}
              className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto lg:min-w-[400px]"
            >
              <label htmlFor="home-newsletter" className="sr-only">
                Email address
              </label>
              <input
                id="home-newsletter"
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email address"
                className="flex-1 px-4 py-3 border border-[#E8E8E8] rounded-lg text-sm focus:outline-none focus:border-[#B5122A]"
              />
              <button
                type="submit"
                disabled={submittingNews}
                className="px-6 py-3 bg-[#B5122A] hover:bg-[#790F24] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                {submittingNews ? 'Subscribing...' : 'Subscribe'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
