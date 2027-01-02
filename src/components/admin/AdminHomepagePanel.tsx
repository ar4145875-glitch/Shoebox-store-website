import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
import { saveHomepageConfig } from '../../services/storeService';
import type { HeroBanner, HomepageConfig } from '../../types';
import { DEFAULT_HOMEPAGE_CONFIG } from '../../utils/commerce';

export function AdminHomepagePanel() {
  const { homepageConfig, settings, showToast } = useStore();
  const [form, setForm] = useState<HomepageConfig>(homepageConfig);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    setForm(homepageConfig);
  }, [homepageConfig]);

  const updateSlide = (idx: number, patch: Partial<HeroBanner>) => {
    setForm((prev) => ({
      ...prev,
      heroBanners: prev.heroBanners.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  };

  const handleAddSlide = () => {
    const nextSlide: HeroBanner = {
      id: `hero-${Date.now().toString(36)}`,
      eyebrow: 'NEW COLLECTION',
      headline: 'EVERY STEP. YOUR STYLE.',
      subheading: 'Discover premium footwear designed for every occasion.',
      imageUrl: DEFAULT_HOMEPAGE_CONFIG.heroBanners[0].imageUrl,
      primaryCtaLabel: 'SHOP COLLECTION',
      primaryCtaLink: '/shop',
      secondaryCtaLabel: 'EXPLORE NEW ARRIVALS',
      secondaryCtaLink: '/shop?tag=new',
    };
    setForm((prev) => ({
      ...prev,
      heroBanners: [...prev.heroBanners, nextSlide].slice(0, 6),
    }));
  };

  const handleDeleteSlide = (idx: number) => {
    if (form.heroBanners.length <= 1) {
      showToast('Keep at least one hero banner slide on the homepage.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      heroBanners: prev.heroBanners.filter((_, i) => i !== idx),
    }));
  };

  const moveSlide = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= form.heroBanners.length) return;
    setForm((prev) => {
      const next = [...prev.heroBanners];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, heroBanners: next };
    });
  };

  const handleBannerUpload = async (
    file: File | undefined,
    target: { type: 'hero'; idx: number } | { type: 'promo' }
  ) => {
    if (!file) return;
    const key = target.type === 'hero' ? `hero-${target.idx}` : 'promo';
    setUploadingKey(key);
    try {
      const url = await uploadImageToCloudinary(file, 'banners', { settings });
      if (target.type === 'hero') {
        updateSlide(target.idx, { imageUrl: url });
      } else {
        setForm((prev) => ({ ...prev, promoImageUrl: url }));
      }
      showToast('Banner image uploaded to Cloudinary.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Banner upload failed.', 'error');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveHomepageConfig(form);
      showToast('Homepage banners and editorial sections saved.', 'success');
    } catch {
      showToast('Failed to save homepage configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setForm(DEFAULT_HOMEPAGE_CONFIG);
    showToast('Default editorial banners restored in draft. Click Save to publish.', 'info');
  };

  return (
    <form onSubmit={handleSave} className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1530]">
            Homepage Banners &amp; Editorial Layout
          </h2>
          <p className="text-xs text-zinc-500">
            Customize hero carousel slides, headlines, CTA buttons, brand statement bar, and seasonal promo banner.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] text-xs font-semibold rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleAddSlide}
            disabled={form.heroBanners.length >= 6}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1530] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Hero Slide</span>
          </button>
        </div>
      </div>

      {/* Hero Carousel Slides */}
      <div className="space-y-4">
        {form.heroBanners.map((slide, idx) => (
          <div
            key={slide.id}
            className="border border-[#DCE7F5] rounded-2xl p-5 bg-white space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#DCE7F5] pb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                Hero Slide #{idx + 1}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => moveSlide(idx, -1)}
                  disabled={idx === 0}
                  aria-label="Move slide up"
                  className="p-1.5 border border-[#DCE7F5] rounded-lg text-zinc-600 hover:text-[#0B1530] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSlide(idx, 1)}
                  disabled={idx === form.heroBanners.length - 1}
                  aria-label="Move slide down"
                  className="p-1.5 border border-[#DCE7F5] rounded-lg text-zinc-600 hover:text-[#0B1530] disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSlide(idx)}
                  aria-label={`Remove slide ${idx + 1}`}
                  className="p-1.5 border border-[#DCE7F5] rounded-lg text-zinc-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-4 space-y-2">
                <div className="aspect-[16/10] rounded-xl overflow-hidden bg-[#F4F8FF] border border-[#DCE7F5]">
                  {slide.imageUrl ? (
                    <img
                      src={slide.imageUrl}
                      alt={slide.headline}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#F4F8FF] hover:bg-[#DCE7F5] text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadingKey === `hero-${idx}` ? 'Uploading...' : 'Upload Banner Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleBannerUpload(file, { type: 'hero', idx });
                    }}
                    className="sr-only"
                  />
                </label>
                <input
                  type="text"
                  value={slide.imageUrl}
                  onChange={(e) => updateSlide(idx, { imageUrl: e.target.value })}
                  placeholder="/assets/... or https://..."
                  className="w-full px-3 py-1.5 border border-[#DCE7F5] rounded-lg text-xs"
                />
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Eyebrow Label
                  </label>
                  <input
                    type="text"
                    value={slide.eyebrow || ''}
                    onChange={(e) => updateSlide(idx, { eyebrow: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Headline
                  </label>
                  <input
                    type="text"
                    required
                    value={slide.headline}
                    onChange={(e) => updateSlide(idx, { headline: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-sm font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Subheading
                  </label>
                  <input
                    type="text"
                    required
                    value={slide.subheading}
                    onChange={(e) => updateSlide(idx, { subheading: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Primary Button Label
                  </label>
                  <input
                    type="text"
                    required
                    value={slide.primaryCtaLabel}
                    onChange={(e) => updateSlide(idx, { primaryCtaLabel: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Primary Button Route
                  </label>
                  <input
                    type="text"
                    required
                    value={slide.primaryCtaLink}
                    onChange={(e) => updateSlide(idx, { primaryCtaLink: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Secondary Button Label
                  </label>
                  <input
                    type="text"
                    value={slide.secondaryCtaLabel || ''}
                    onChange={(e) => updateSlide(idx, { secondaryCtaLabel: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Secondary Button Route
                  </label>
                  <input
                    type="text"
                    value={slide.secondaryCtaLink || ''}
                    onChange={(e) => updateSlide(idx, { secondaryCtaLink: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Statement Strip & Promotional Banner */}
      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-5">
        <h3 className="font-display text-base font-bold text-[#0B1530]">
          Brand Statement Strip &amp; Promotional Banner
        </h3>

        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">
            Dark Statement Banner Text
          </label>
          <input
            type="text"
            required
            value={form.brandStatement}
            onChange={(e) => setForm({ ...form, brandStatement: e.target.value })}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Promo Banner Headline
            </label>
            <input
              type="text"
              value={form.promoTitle || ''}
              onChange={(e) => setForm({ ...form, promoTitle: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Promo Button Label &amp; Link
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={form.promoCtaLabel || ''}
                onChange={(e) => setForm({ ...form, promoCtaLabel: e.target.value })}
                placeholder="EXPLORE OFFERS"
                className="px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
              />
              <input
                type="text"
                value={form.promoCtaLink || ''}
                onChange={(e) => setForm({ ...form, promoCtaLink: e.target.value })}
                placeholder="/shop?tag=offers"
                className="px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs font-mono"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">
            Promo Description
          </label>
          <textarea
            rows={2}
            value={form.promoDescription || ''}
            onChange={(e) => setForm({ ...form, promoDescription: e.target.value })}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={form.promoImageUrl || ''}
            onChange={(e) => setForm({ ...form, promoImageUrl: e.target.value })}
            placeholder="Promo banner image URL"
            className="flex-1 min-w-[220px] px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-xs"
          />
          <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#F4F8FF] hover:bg-[#DCE7F5] text-xs font-semibold rounded-lg cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploadingKey === 'promo' ? 'Uploading...' : 'Upload Promo Image'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                handleBannerUpload(file, { type: 'promo' });
              }}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-3 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
      >
        {saving ? 'Saving Homepage...' : 'Publish Homepage Changes'}
      </button>
    </form>
  );
}
