import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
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
  Snowflake,
  Sparkles,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useSnow } from '../context/SnowContext';
import { ProductCard } from '../components/ProductCard';
import { SnowfallEffect } from '../components/SnowfallEffect';
import { Mascot3DCard } from '../components/Mascot3DCard';
import { ScrollReveal } from '../components/ScrollReveal';
import { BLUE_3D_ASSETS } from '../utils/blueAssets';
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
  'kids-shoes': BLUE_3D_ASSETS.mascotRunner,
  'sports-shoes': BLUE_3D_ASSETS.promoFootwear,
  boots: BLUE_3D_ASSETS.mascotBoot,
  sneakers: BLUE_3D_ASSETS.mascotSneaker,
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
  const { intensity, cycleIntensity } = useSnow();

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
    }, 9500);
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

  // Hero always shows exact flagship headline on slide 0, preserving admin slides 1+
  const heroHeadline =
    safeSlideIndex === 0
      ? 'EVERY STEP. YOUR STYLE.'
      : currentBanner?.headline || 'EVERY STEP. YOUR STYLE.';
  const heroSubheading =
    safeSlideIndex === 0
      ? 'Discover premium footwear designed for every occasion.'
      : currentBanner?.subheading || 'Discover premium footwear designed for every occasion.';
  const snowToggleText =
    intensity === 'full' ? 'Snow: On' : intensity === 'gentle' ? 'Snow: Gentle' : 'Snow: Off';

  return (
    <main className="relative bg-white overflow-x-clip">
      {/* Magical Falling Snow Overlay — pointer-events-none */}
      <SnowfallEffect scope="fixed" />

      {/* Futuristic Midnight-Navy & Royal-Blue 3D Hero Stage */}
      <section
        aria-label="Featured campaign"
        className="relative blue-hero-gradient text-white overflow-hidden"
      >
        {/* Cinematic Studio Backdrop */}
        <img
          src={BLUE_3D_ASSETS.heroStage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55 mix-blend-screen pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#060C1E]/92 via-[#0B1530]/65 to-[#0B1530]/35 pointer-events-none"
        />
        {/* Soft Bottom Mist Blend */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#070E22] to-transparent pointer-events-none"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 space-y-5 sm:space-y-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={safeSlideIndex}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4 sm:space-y-5"
                >
                  <p className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-bold tracking-[0.2em] uppercase text-[#BAE6FD]">
                    <span className="w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_10px_#38BDF8]" />
                    <span>{currentBanner?.eyebrow || 'SHOE BOX · OFFICIAL COLLECTION'}</span>
                  </p>

                  <h1
                    className="font-display font-extrabold tracking-tight leading-[1.02] uppercase text-white drop-shadow-[0_6px_28px_rgba(37,99,235,0.4)]"
                    style={{ fontSize: 'clamp(2.35rem, 5.2vw, 4.15rem)', textWrap: 'balance' }}
                  >
                    {heroHeadline}
                  </h1>

                  <p className="text-sm sm:text-base lg:text-lg text-sky-100/90 leading-relaxed max-w-lg">
                    {heroSubheading}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="pt-2 flex flex-wrap items-center gap-3.5">
                <Link
                  to={currentBanner?.primaryCtaLink || '/shop'}
                  className="btn-shine px-6 sm:px-7 py-3.5 blue-cta-gradient text-white text-xs sm:text-sm font-bold tracking-wider uppercase rounded-xl inline-flex items-center gap-2 whitespace-nowrap shadow-[0_14px_34px_-10px_rgba(37,99,235,0.85)] border border-sky-300/30 active:scale-[0.98] transition-transform"
                >
                  <span>{safeSlideIndex === 0 ? 'SHOP COLLECTION' : currentBanner?.primaryCtaLabel || 'SHOP COLLECTION'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to={currentBanner?.secondaryCtaLink || '/shop?tag=new'}
                  className="px-5 sm:px-6 py-3.5 glass-navy hover:bg-white/15 text-white text-xs sm:text-sm font-bold tracking-wider uppercase rounded-xl transition-colors whitespace-nowrap"
                >
                  {safeSlideIndex === 0
                    ? 'EXPLORE NEW ARRIVALS'
                    : currentBanner?.secondaryCtaLabel || 'EXPLORE NEW ARRIVALS'}
                </Link>
              </div>
            </div>

            {/* Right Interactive 3D Mascot Stage */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex items-center justify-center"
            >
              <Mascot3DCard
                src={
                  safeSlideIndex === 1
                    ? BLUE_3D_ASSETS.mascotRunner
                    : safeSlideIndex === 2
                    ? BLUE_3D_ASSETS.mascotBoot
                    : BLUE_3D_ASSETS.mascotSneaker
                }
                alt="SHOE BOX friendly 3D cartoon sneaker mascot in royal blue and ice blue"
                theme={safeSlideIndex === 0 ? 'dark' : 'light'}
                size="hero"
              />
            </motion.div>
          </div>
        </div>

        {/* Carousel Arrows & Dots + Discreet Snow Control */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)
              }
              aria-label="Previous hero banner"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full glass-navy hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
              aria-label="Next hero banner"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full glass-navy hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <div className="relative z-20 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {slides.length > 1 &&
              slides.map((slide, idx) => (
                <button
                  key={slide.id || idx}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`View banner slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === safeSlideIndex
                      ? 'w-8 bg-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.8)]'
                      : 'w-2 bg-white/40 hover:bg-white/75'
                  }`}
                />
              ))}
          </div>

          <button
            type="button"
            onClick={cycleIntensity}
            className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-navy text-[11px] font-semibold text-sky-100 hover:text-white hover:border-sky-300/60 transition-colors cursor-pointer"
          >
            <Snowflake className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{snowToggleText}</span>
          </button>
        </div>
      </section>

      {/* Sleek Royal-Blue Statement Band */}
      <section className="bg-gradient-to-r from-[#0B1530] via-[#1D4ED8] to-[#0B1530] text-white py-3.5 sm:py-4 px-4 border-y border-sky-300/25">
        <p className="font-display text-center text-xs sm:text-sm lg:text-base font-extrabold tracking-[0.18em] uppercase text-sky-50">
          {homepageConfig.brandStatement}
        </p>
      </section>

      {/* Photographic Category Tiles */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-7">
        <ScrollReveal>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
                Curated Departments
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1530] mt-1">
                Shop by Category
              </h2>
            </div>
            <Link
              to="/shop"
              className="text-xs sm:text-sm font-semibold text-[#1D4ED8] hover:text-[#1E3A8A] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>All Categories</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {categoryTiles.map((cat, idx) => {
            const tileImage =
              cat.imageUrl ||
              CATEGORY_FALLBACK_IMAGES[cat.slug] ||
              CATEGORY_FALLBACK_IMAGES[cat.id] ||
              CAMPAIGN_ASSETS.hero;
            return (
              <ScrollReveal key={cat.id} delay={idx * 0.05}>
                <Link
                  to={`/shop?category=${encodeURIComponent(cat.slug || cat.id)}`}
                  className="group relative block aspect-[4/3] sm:aspect-[16/11] rounded-2xl overflow-hidden border border-[#DCE7F5] bg-[#0B1530] shadow-sm hover:shadow-[0_18px_40px_-16px_rgba(29,78,216,0.38)] transition-all duration-300"
                >
                  <img
                    src={tileImage}
                    alt={cat.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-108"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1530]/92 via-[#0B1530]/35 to-transparent p-4 sm:p-6 flex flex-col justify-end text-white">
                    <h3 className="font-display text-base sm:text-xl font-bold leading-snug">
                      {cat.name}
                    </h3>
                    <span className="text-[11px] sm:text-xs font-semibold text-sky-200 group-hover:text-white mt-0.5 inline-flex items-center gap-1">
                      <span className="border-b border-[#38BDF8] pb-0.5">Shop Now</span>
                      <ArrowRight className="w-3 h-3 text-[#38BDF8] transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* Trending Collections with Ice-Blue Glow */}
      <section className="relative border-t border-[#DCE7F5] blue-section-glow py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
          <ScrollReveal>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
                  Live Store Catalogue
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1530] mt-1">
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
                    className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === tab.id
                        ? 'blue-cta-gradient text-white border-[#1D4ED8] shadow-[0_6px_18px_-6px_rgba(29,78,216,0.5)]'
                        : 'bg-white text-[#0B1530] border-[#DCE7F5] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </ScrollReveal>

          {productsLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-72 rounded-2xl border border-[#DCE7F5] bg-white animate-pulse"
                />
              ))}
            </div>
          ) : displayedProducts.length === 0 ? (
            <ScrollReveal>
              <div className="border border-[#DCE7F5] bg-white rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] border border-[#BAE6FD] mx-auto flex items-center justify-center text-[#1D4ED8]">
                  <Store className="w-6 h-6" />
                </div>
                <div className="max-w-md mx-auto">
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#0B1530]">
                    {products.length === 0
                      ? 'Store inventory awaiting owner uploads'
                      : 'No pairs in this collection tab yet'}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1">
                    {products.length === 0
                      ? 'SHOE BOX displays only real, store-verified footwear. Once products are uploaded from the Admin Dashboard, they appear here live.'
                      : 'Check All Footwear or switch collection tabs to browse published pairs.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Link
                    to="/shop"
                    className="btn-shine px-5 py-2.5 blue-cta-gradient text-white text-xs font-semibold rounded-xl shadow-sm"
                  >
                    Browse Full Catalogue
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      className="px-5 py-2.5 bg-[#0B1530] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-xl transition-colors"
                    >
                      Upload Products in Admin
                    </Link>
                  )}
                </div>
              </div>
            </ScrollReveal>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-6">
              {displayedProducts.map((product, idx) => (
                <ScrollReveal key={product.id} delay={idx * 0.04}>
                  <ProductCard product={product} />
                </ScrollReveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Futuristic Floating Footwear Banner + Animated 3D Mascot Duo & Assurance */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        <ScrollReveal>
          <div className="relative rounded-3xl overflow-hidden border border-[#DCE7F5] bg-[#0B1530] shadow-[0_24px_60px_-20px_rgba(11,21,48,0.4)]">
            <img
              src={BLUE_3D_ASSETS.promoFootwear}
              alt={homepageConfig.promoTitle || 'SHOE BOX futuristic blue footwear studio'}
              referrerPolicy="no-referrer"
              className="w-full h-72 sm:h-96 object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#060C1E]/95 via-[#0B1530]/65 to-transparent p-6 sm:p-12 flex flex-col justify-center">
              <div className="max-w-lg text-white space-y-4">
                <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#BAE6FD] inline-flex items-center gap-2 self-start">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />
                  <span>Official Storefront</span>
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight">
                  {homepageConfig.promoTitle || 'Official SHOE BOX Footwear Studio'}
                </h2>
                <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
                  {homepageConfig.promoDescription ||
                    'Browse store-verified footwear with transparent UK sizing, 7-day size exchanges, and India-wide delivery on verified online orders.'}
                </p>
                <div>
                  <Link
                    to={homepageConfig.promoCtaLink || '/shop'}
                    className="btn-shine inline-flex items-center gap-2 px-6 py-3 blue-cta-gradient text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-[0_12px_28px_-10px_rgba(37,99,235,0.7)]"
                  >
                    <span>{homepageConfig.promoCtaLabel || 'SHOP COLLECTION'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Cute 3D Cartoon Shoe Characters Spotlight + Store Assurance */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center bg-gradient-to-br from-[#F4F8FF] via-white to-[#E0F2FE]/65 border border-[#DCE7F5] rounded-3xl p-6 sm:p-8 lg:p-10">
          <div className="lg:col-span-4 flex items-center justify-center gap-4 sm:gap-5">
            <Mascot3DCard
              src={BLUE_3D_ASSETS.mascotRunner}
              alt="Cheerful 3D cartoon running shoe character"
              theme="light"
              size="sm"
            />
            <Mascot3DCard
              src={BLUE_3D_ASSETS.mascotBoot}
              alt="Friendly 3D cartoon winter boot character"
              theme="light"
              size="sm"
            />
          </div>

          <div className="lg:col-span-8 space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
                Why Shop With Us
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1530] mt-1">
                Built for Comfort, Verified for Trust
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Link
                to="/shipping"
                className="flex items-start gap-3 p-4 border border-[#DCE7F5] rounded-2xl bg-white hover:border-[#1D4ED8] hover:shadow-md transition-all"
              >
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0">
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0B1530]">India-Wide Shipping</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {settings.freeDeliveryThreshold > 0
                      ? `Free above ${formatCurrency(settings.freeDeliveryThreshold)}`
                      : `All serviceable PIN codes · ${formatCurrency(settings.deliveryCharge)}`}
                  </p>
                </div>
              </Link>
              <div className="flex items-start gap-3 p-4 border border-[#DCE7F5] rounded-2xl bg-white">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0B1530]">Verified Online Payments</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    UPI QR, Cards &amp; NetBanking only
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 border border-[#DCE7F5] rounded-2xl bg-white">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0B1530]">7-Day Exchanges</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Hassle-free size swaps
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 border border-[#DCE7F5] rounded-2xl bg-white">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center text-[#1D4ED8] shrink-0">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0B1530]">Authentic Pairs</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Quality-checked before dispatch
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Official Instagram Section */}
      <section
        aria-label="Official SHOE BOX Instagram gallery"
        className="border-t border-[#DCE7F5] bg-white py-12 sm:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <ScrollReveal>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
                  <Instagram className="w-3.5 h-3.5" />
                  <span>{instagramHandle}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1530] uppercase tracking-tight">
                  {homepageConfig.socialSectionHeadline || 'STEP INTO OUR WORLD'}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {homepageConfig.socialSectionSubheading ||
                    'Discover our latest footwear collections, styles and exclusive updates.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-shine inline-flex items-center gap-2 px-5 py-3 blue-cta-gradient text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-[0_10px_24px_-10px_rgba(29,78,216,0.5)] whitespace-nowrap"
                >
                  <Instagram className="w-4 h-4" />
                  <span>{homepageConfig.socialSectionCtaLabel || 'FOLLOW OUR JOURNEY'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-3 border border-[#DCE7F5] hover:border-[#1D4ED8] text-[#0B1530] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
                >
                  <Facebook className="w-4 h-4 text-[#1D4ED8]" />
                  <span>{facebookName}</span>
                </a>
                {whatsappDigits && (
                  <a
                    href={`https://wa.me/91${whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-3 bg-[#0B1530] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-400" />
                    <span>WhatsApp {settings.whatsappNumber || settings.phone}</span>
                  </a>
                )}
              </div>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {socialGallery.slice(0, 10).map((post, idx) => (
              <ScrollReveal key={post.id} delay={idx * 0.04}>
                <a
                  href={post.postUrl || instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View Instagram post: ${post.caption}`}
                  className="group relative block aspect-[4/5] rounded-2xl overflow-hidden border border-[#DCE7F5] bg-[#F4F8FF] hover:shadow-[0_18px_36px_-16px_rgba(29,78,216,0.35)] transition-all"
                >
                  {post.mediaType === 'video' ? (
                    <video
                      src={post.mediaUrl}
                      poster={post.thumbnailUrl || BLUE_3D_ASSETS.promoFootwear}
                      muted
                      playsInline
                      loop
                      autoPlay
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-108"
                    />
                  ) : (
                    <img
                      src={post.mediaUrl || BLUE_3D_ASSETS.promoFootwear}
                      alt={post.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-108"
                    />
                  )}
                  <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#0B1530]/70 backdrop-blur-xs text-white flex items-center justify-center">
                    {post.mediaType === 'video' ? (
                      <Play className="w-3.5 h-3.5" />
                    ) : (
                      <Instagram className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1530]/92 via-[#0B1530]/45 to-transparent p-3 text-white">
                    <p className="text-[11px] leading-snug line-clamp-2">{post.caption}</p>
                  </div>
                </a>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Verified Customer Reviews & Newsletter */}
      <section className="border-t border-[#DCE7F5] bg-gradient-to-b from-[#F4F8FF] to-white py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="space-y-4">
            <ScrollReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Verified Customer Reviews</span>
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1530] mt-1">
                    Real Feedback From SHOE BOX Buyers
                  </h2>
                </div>
                <Link
                  to="/shop"
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
                >
                  <span>Shop &amp; Rate Your Pair</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </ScrollReveal>

            {verifiedReviews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {verifiedReviews.slice(0, 3).map((rev, idx) => (
                  <ScrollReveal key={rev.id} delay={idx * 0.05}>
                    <article className="bg-white border border-[#DCE7F5] rounded-2xl p-5 space-y-2.5 h-full shadow-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0B1530]">{rev.userName}</span>
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${
                                i < rev.rating ? 'fill-[#1D4ED8] text-[#1D4ED8]' : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed line-clamp-3">
                        {rev.comment}
                      </p>
                      {rev.productName && (
                        <Link
                          to={`/product/${rev.productId}`}
                          className="inline-block text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {rev.productName}
                        </Link>
                      )}
                    </article>
                  </ScrollReveal>
                ))}
              </div>
            ) : (
              <ScrollReveal>
                <div className="bg-white border border-[#DCE7F5] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                  <div className="space-y-1 max-w-xl">
                    <h3 className="font-display text-lg font-bold text-[#0B1530]">
                      Honest ratings published only by real customers
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Every review displayed on SHOE BOX is submitted directly by signed-in shoppers on individual product pages—never fabricated or pre-filled.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <Link
                      to="/shop"
                      className="btn-shine px-4 py-2.5 blue-cta-gradient text-white text-xs font-semibold rounded-xl"
                    >
                      Browse Footwear
                    </Link>
                    <Link
                      to="/contact"
                      className="px-4 py-2.5 border border-[#DCE7F5] hover:border-[#1D4ED8] text-[#0B1530] text-xs font-semibold rounded-xl transition-colors"
                    >
                      Ask Fit Specialist
                    </Link>
                  </div>
                </div>
              </ScrollReveal>
            )}
          </div>

          <ScrollReveal>
            <div className="glass-ice rounded-3xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-[0_18px_46px_-22px_rgba(29,78,216,0.28)]">
              <div className="max-w-lg space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
                  Drop Alerts
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1530]">
                  Get notified on new footwear arrivals
                </h2>
                <p className="text-sm text-slate-600">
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
                  className="flex-1 px-4 py-3 bg-white border border-[#DCE7F5] rounded-xl text-sm text-[#0B1530] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
                <button
                  type="submit"
                  disabled={submittingNews}
                  className="btn-shine px-6 py-3 blue-cta-gradient disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-[0_10px_24px_-10px_rgba(29,78,216,0.55)] whitespace-nowrap cursor-pointer"
                >
                  {submittingNews ? 'Subscribing...' : 'Subscribe'}
                </button>
              </form>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
