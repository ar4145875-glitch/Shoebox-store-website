import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Instagram,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
import {
  saveHomepageConfig,
  saveStoreSettings,
} from '../../services/storeService';
import type { HomepageConfig, SocialGalleryPost, StoreSettings } from '../../types';
import {
  CAMPAIGN_ASSETS,
  DEFAULT_SOCIAL_GALLERY,
  OFFICIAL_FACEBOOK_NAME,
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_INSTAGRAM_HANDLE,
  OFFICIAL_INSTAGRAM_URL,
} from '../../utils/commerce';

export function AdminSocialPanel() {
  const { settings, homepageConfig, showToast } = useStore();

  const [socialSettings, setSocialSettings] = useState({
    instagramHandle: settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE,
    instagramUrl: settings.instagramUrl || OFFICIAL_INSTAGRAM_URL,
    facebookName: settings.facebookName || OFFICIAL_FACEBOOK_NAME,
    facebookUrl: settings.facebookUrl || OFFICIAL_FACEBOOK_URL,
    whatsappNumber: settings.whatsappNumber || settings.phone,
  });

  const [sectionCopy, setSectionCopy] = useState({
    socialSectionHeadline: homepageConfig.socialSectionHeadline || 'STEP INTO OUR WORLD',
    socialSectionSubheading:
      homepageConfig.socialSectionSubheading ||
      'Discover our latest footwear collections, styles and exclusive updates.',
    socialSectionCtaLabel: homepageConfig.socialSectionCtaLabel || 'FOLLOW OUR JOURNEY',
  });

  const [gallery, setGallery] = useState<SocialGalleryPost[]>(
    homepageConfig.socialGallery && homepageConfig.socialGallery.length > 0
      ? homepageConfig.socialGallery
      : DEFAULT_SOCIAL_GALLERY
  );

  const [saving, setSaving] = useState(false);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);

  useEffect(() => {
    setSocialSettings({
      instagramHandle: settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE,
      instagramUrl: settings.instagramUrl || OFFICIAL_INSTAGRAM_URL,
      facebookName: settings.facebookName || OFFICIAL_FACEBOOK_NAME,
      facebookUrl: settings.facebookUrl || OFFICIAL_FACEBOOK_URL,
      whatsappNumber: settings.whatsappNumber || settings.phone,
    });
  }, [settings]);

  useEffect(() => {
    setSectionCopy({
      socialSectionHeadline: homepageConfig.socialSectionHeadline || 'STEP INTO OUR WORLD',
      socialSectionSubheading:
        homepageConfig.socialSectionSubheading ||
        'Discover our latest footwear collections, styles and exclusive updates.',
      socialSectionCtaLabel: homepageConfig.socialSectionCtaLabel || 'FOLLOW OUR JOURNEY',
    });
    if (homepageConfig.socialGallery && homepageConfig.socialGallery.length > 0) {
      setGallery(homepageConfig.socialGallery);
    }
  }, [homepageConfig]);

  const updatePost = (idx: number, patch: Partial<SocialGalleryPost>) => {
    setGallery((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const handleAddPost = () => {
    if (gallery.length >= 12) {
      showToast('Maximum 12 curated social gallery items allowed.', 'error');
      return;
    }
    setGallery((prev) => [
      ...prev,
      {
        id: `ig-${Date.now().toString(36)}`,
        mediaType: 'image',
        mediaUrl: CAMPAIGN_ASSETS.hero,
        caption: 'New footwear arrival from @shoe_box_kupwara.',
        postUrl: socialSettings.instagramUrl || OFFICIAL_INSTAGRAM_URL,
        featured: true,
      },
    ]);
  };

  const handleRemovePost = (idx: number) => {
    if (gallery.length <= 1) {
      showToast('Keep at least one curated Instagram post.', 'error');
      return;
    }
    setGallery((prev) => prev.filter((_, i) => i !== idx));
  };

  const movePost = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= gallery.length) return;
    setGallery((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleMediaUpload = async (file: File | undefined, idx: number) => {
    if (!file) return;
    setUploadingIdx(idx);
    try {
      const url = await uploadImageToCloudinary(file, 'social', { settings });
      updatePost(idx, { mediaUrl: url, mediaType: 'image' });
      showToast('Social gallery image uploaded to Cloudinary.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleRestoreDefaults = () => {
    setGallery(DEFAULT_SOCIAL_GALLERY);
    setSectionCopy({
      socialSectionHeadline: 'STEP INTO OUR WORLD',
      socialSectionSubheading:
        'Discover our latest footwear collections, styles and exclusive updates.',
      socialSectionCtaLabel: 'FOLLOW OUR JOURNEY',
    });
    showToast('Default Instagram section & gallery restored in draft. Click Save to publish.', 'info');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nextSettings: StoreSettings = {
        ...settings,
        instagramHandle: socialSettings.instagramHandle.trim() || OFFICIAL_INSTAGRAM_HANDLE,
        instagramUrl: socialSettings.instagramUrl.trim() || OFFICIAL_INSTAGRAM_URL,
        facebookName: socialSettings.facebookName.trim() || OFFICIAL_FACEBOOK_NAME,
        facebookUrl: socialSettings.facebookUrl.trim() || OFFICIAL_FACEBOOK_URL,
        whatsappNumber: socialSettings.whatsappNumber.trim() || settings.phone,
      };
      const nextHomepage: HomepageConfig = {
        ...homepageConfig,
        socialSectionHeadline: sectionCopy.socialSectionHeadline.trim() || 'STEP INTO OUR WORLD',
        socialSectionSubheading: sectionCopy.socialSectionSubheading.trim(),
        socialSectionCtaLabel: sectionCopy.socialSectionCtaLabel.trim() || 'FOLLOW OUR JOURNEY',
        socialGallery: gallery.slice(0, 12),
      };

      await Promise.all([saveStoreSettings(nextSettings), saveHomepageConfig(nextHomepage)]);
      showToast('Instagram, Facebook & social gallery settings published.', 'success');
    } catch {
      showToast('Failed to save social media configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1530]">
            Official Social Media &amp; Instagram Gallery
          </h2>
          <p className="text-xs text-zinc-500">
            Manage curated Instagram photos/videos linked to original posts—never fabricated follower numbers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE7F5] bg-white hover:bg-[#F4F8FF] text-xs font-semibold rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleAddPost}
            disabled={gallery.length >= 12}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1530] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Post ({gallery.length}/12)</span>
          </button>
        </div>
      </div>

      {/* Official Handles & Section Copy */}
      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-5">
        <h3 className="font-display text-base font-bold text-[#0B1530] flex items-center gap-2">
          <Instagram className="w-4 h-4 text-[#1D4ED8]" />
          <span>Official Brand Social Profiles</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Instagram Username
            </label>
            <input
              type="text"
              required
              value={socialSettings.instagramHandle}
              onChange={(e) =>
                setSocialSettings({ ...socialSettings, instagramHandle: e.target.value })
              }
              placeholder="@shoe_box_kupwara"
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Instagram Profile URL
            </label>
            <input
              type="url"
              required
              value={socialSettings.instagramUrl}
              onChange={(e) =>
                setSocialSettings({ ...socialSettings, instagramUrl: e.target.value })
              }
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Facebook Page Name
            </label>
            <input
              type="text"
              required
              value={socialSettings.facebookName}
              onChange={(e) =>
                setSocialSettings({ ...socialSettings, facebookName: e.target.value })
              }
              placeholder="Shoeboxkupwara"
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Facebook Page URL
            </label>
            <input
              type="url"
              required
              value={socialSettings.facebookUrl}
              onChange={(e) =>
                setSocialSettings({ ...socialSettings, facebookUrl: e.target.value })
              }
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              WhatsApp Business Number
            </label>
            <input
              type="text"
              required
              value={socialSettings.whatsappNumber}
              onChange={(e) =>
                setSocialSettings({ ...socialSettings, whatsappNumber: e.target.value })
              }
              className="w-full max-w-sm px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#DCE7F5] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Homepage Section Headline
            </label>
            <input
              type="text"
              required
              value={sectionCopy.socialSectionHeadline}
              onChange={(e) =>
                setSectionCopy({ ...sectionCopy, socialSectionHeadline: e.target.value })
              }
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Profile CTA Label
            </label>
            <input
              type="text"
              required
              value={sectionCopy.socialSectionCtaLabel}
              onChange={(e) =>
                setSectionCopy({ ...sectionCopy, socialSectionCtaLabel: e.target.value })
              }
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Homepage Section Subheading
            </label>
            <input
              type="text"
              required
              value={sectionCopy.socialSectionSubheading}
              onChange={(e) =>
                setSectionCopy({ ...sectionCopy, socialSectionSubheading: e.target.value })
              }
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {/* Curated Instagram Posts */}
      <div className="space-y-4">
        {gallery.map((post, idx) => (
          <div
            key={post.id}
            className="border border-[#DCE7F5] rounded-2xl p-5 bg-white space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#DCE7F5] pb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                Instagram Post #{idx + 1}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => movePost(idx, -1)}
                  disabled={idx === 0}
                  aria-label="Move post up"
                  className="p-1.5 border border-[#DCE7F5] rounded-lg text-zinc-600 hover:text-[#0B1530] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => movePost(idx, 1)}
                  disabled={idx === gallery.length - 1}
                  aria-label="Move post down"
                  className="p-1.5 border border-[#DCE7F5] rounded-lg text-zinc-600 hover:text-[#0B1530] disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemovePost(idx)}
                  aria-label={`Remove post ${idx + 1}`}
                  className="p-1.5 border border-[#DCE7F5] rounded-lg text-zinc-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-3 space-y-2">
                <div className="aspect-[4/5] rounded-xl overflow-hidden bg-[#F4F8FF] border border-[#DCE7F5]">
                  {post.mediaType === 'video' ? (
                    <video
                      src={post.mediaUrl}
                      poster={post.thumbnailUrl}
                      muted
                      controls
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={post.mediaUrl}
                      alt={post.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#F4F8FF] hover:bg-[#DCE7F5] text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingIdx === idx ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleMediaUpload(file, idx);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Media Type
                  </label>
                  <select
                    value={post.mediaType}
                    onChange={(e) =>
                      updatePost(idx, {
                        mediaType: e.target.value as 'image' | 'video',
                      })
                    }
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs bg-white"
                  >
                    <option value="image">Image</option>
                    <option value="video">Video (MP4 URL)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Original Instagram Post URL
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      required
                      value={post.postUrl}
                      onChange={(e) => updatePost(idx, { postUrl: e.target.value })}
                      className="flex-1 px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                    />
                    <a
                      href={post.postUrl || OFFICIAL_INSTAGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open Instagram link"
                      className="p-2 border border-[#DCE7F5] rounded-lg text-zinc-600 hover:text-[#1D4ED8]"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Media URL (Image or Video)
                  </label>
                  <input
                    type="text"
                    required
                    value={post.mediaUrl}
                    onChange={(e) => updatePost(idx, { mediaUrl: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Post Caption
                  </label>
                  <input
                    type="text"
                    required
                    value={post.caption}
                    onChange={(e) => updatePost(idx, { caption: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE7F5] rounded-lg text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-3 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
      >
        {saving ? 'Publishing Social Settings...' : 'Save & Publish Social Gallery'}
      </button>
    </form>
  );
}
