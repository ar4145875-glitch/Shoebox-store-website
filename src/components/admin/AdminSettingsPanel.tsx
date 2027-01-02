import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Copy,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { validatePaymentSettingsOnServer } from '../../services/adminAuthService';
import {
  resolveCloudinaryConfig,
  uploadImageToCloudinary,
} from '../../services/cloudinaryService';
import {
  saveCloudinarySettings,
  saveStoreSettings,
} from '../../services/storeService';
import type { StoreSettings } from '../../types';
import { apiUrl } from '../../utils/apiUrl';
import {
  DEFAULT_CLOUDINARY_CLOUD_NAME,
  DEFAULT_CLOUDINARY_UPLOAD_PRESET,
  isValidCloudinaryIdentifier,
} from '../../utils/commerce';
import { safeParseJsonResponse } from '../../utils/safeFetchJson';

export function AdminSettingsPanel() {
  const { settings, showToast } = useStore();
  const [form, setForm] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savingCloudinary, setSavingCloudinary] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [testingUpload, setTestingUpload] = useState(false);
  const [testUploadProgress, setTestUploadProgress] = useState(0);
  const [testUploadResult, setTestUploadResult] = useState<{
    url?: string;
    error?: string;
  } | null>(null);
  const [serverGatewayConfigured, setServerGatewayConfigured] = useState<boolean | null>(null);
  const cloudinaryStatus = useMemo(() => resolveCloudinaryConfig(form), [form]);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/payments/config'))
      .then((res) => safeParseJsonResponse<{ gatewayConfigured?: boolean }>(res))
      .then((parsed) => {
        if (active) setServerGatewayConfigured(Boolean(parsed.ok && parsed.data?.gatewayConfigured));
      })
      .catch(() => {
        if (active) setServerGatewayConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogoUpload = async (file?: File) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadImageToCloudinary(file, 'brand', { settings: form });
      setForm((prev) => ({ ...prev, logoUrl: url }));
      showToast('Logo uploaded to Cloudinary.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveCloudinary = async () => {
    const cloudName = (form.cloudinaryCloudName || '').trim();
    const uploadPreset = (form.cloudinaryUploadPreset || '').trim();

    if (!isValidCloudinaryIdentifier(cloudName)) {
      showToast(
        'Enter a valid Cloudinary Cloud Name (letters, numbers, hyphens, or underscores).',
        'error'
      );
      return;
    }
    if (!isValidCloudinaryIdentifier(uploadPreset)) {
      showToast(
        'Enter a valid Unsigned Upload Preset (letters, numbers, hyphens, or underscores).',
        'error'
      );
      return;
    }

    setSavingCloudinary(true);
    try {
      await saveCloudinarySettings({
        cloudinaryCloudName: cloudName,
        cloudinaryUploadPreset: uploadPreset,
      });
      setForm((prev) => ({
        ...prev,
        cloudinaryCloudName: cloudName,
        cloudinaryUploadPreset: uploadPreset,
      }));
      showToast('Cloudinary settings saved without modifying other store settings.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to save Cloudinary settings.',
        'error'
      );
    } finally {
      setSavingCloudinary(false);
    }
  };

  const handleTestImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setTestingUpload(true);
    setTestUploadProgress(0);
    setTestUploadResult(null);

    try {
      const url = await uploadImageToCloudinary(file, 'products', {
        settings: form,
        onProgress: setTestUploadProgress,
      });
      setTestUploadResult({ url });
      showToast('Test image uploaded to Cloudinary successfully.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Test image upload failed.';
      setTestUploadResult({ error: message });
      showToast(message, 'error');
    } finally {
      setTestingUpload(false);
      setTestUploadProgress(0);
    }
  };

  const handleCopyTestUrl = async () => {
    if (!testUploadResult?.url) return;
    try {
      await navigator.clipboard.writeText(testUploadResult.url);
      showToast('HTTPS image URL copied to clipboard.', 'success');
    } catch {
      showToast('Could not copy automatically. Select and copy the URL below.', 'info');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cloudName = (form.cloudinaryCloudName || '').trim();
    const uploadPreset = (form.cloudinaryUploadPreset || '').trim();
    if (cloudName && !isValidCloudinaryIdentifier(cloudName)) {
      showToast('Cloudinary Cloud Name may only contain letters, numbers, hyphens, and underscores.', 'error');
      return;
    }
    if (uploadPreset && !isValidCloudinaryIdentifier(uploadPreset)) {
      showToast('Cloudinary Upload Preset may only contain letters, numbers, hyphens, and underscores.', 'error');
      return;
    }

    setSaving(true);
    try {
      await validatePaymentSettingsOnServer({
        onlinePaymentEnabled: Boolean(form.onlinePaymentEnabled),
      });
      await saveStoreSettings({
        ...form,
        cloudinaryCloudName: cloudName,
        cloudinaryUploadPreset: uploadPreset,
        deliveryCharge: Number(form.deliveryCharge) || 0,
        freeDeliveryThreshold: Number(form.freeDeliveryThreshold) || 0,
        paymentGatewayConfigured: Boolean(serverGatewayConfigured),
      });
      showToast('Business settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-8 max-w-4xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#0B1530]">
          Business &amp; Store Settings
        </h2>
        <p className="text-xs text-zinc-500">
          Manage storefront identity, contact details, India-wide shipping rates, online payment gateway preferences, and store policies.
        </p>
      </div>

      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-5">
        <h3 className="font-display text-base font-bold text-[#0B1530]">
          Store Identity &amp; Contact
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Store Name</label>
            <input
              type="text"
              required
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Phone Number</label>
            <input
              type="text"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Official Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              WhatsApp Contact Number
            </label>
            <input
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Store Logo URL</label>
            <input
              type="text"
              value={form.logoUrl}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#DCE7F5] bg-[#F4F8FF] hover:bg-[#DCE7F5] text-xs font-semibold rounded-lg cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploadingLogo ? 'Uploading...' : 'Upload New Logo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                handleLogoUpload(file);
              }}
              className="sr-only"
            />
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">Business Address</label>
          <input
            type="text"
            value={form.businessAddress}
            onChange={(e) => setForm({ ...form, businessAddress: e.target.value })}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">
            Announcement Bar Text
          </label>
          <input
            type="text"
            value={form.announcementText}
            onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Instagram URL</label>
            <input
              type="url"
              value={form.instagramUrl}
              onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
              placeholder="https://www.instagram.com/shoe_box_kupwara/"
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Facebook URL</label>
            <input
              type="url"
              value={form.facebookUrl}
              onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
              placeholder="https://www.facebook.com/Shoeboxkupwara"
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#0B1530] flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#1D4ED8]" />
            <span>Cloudinary Image Storage (Unsigned Upload)</span>
          </h3>
          {cloudinaryStatus.configured ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Ready ({cloudinaryStatus.source === 'settings' ? 'Saved Settings' : 'Env Config'})
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
              <ShieldAlert className="w-4 h-4" />
              <span>Setup Required</span>
            </span>
          )}
        </div>

        <p className="text-xs text-zinc-600 leading-relaxed">
          All product, category, banner, and logo uploads go directly to <strong>Cloudinary</strong> using an <strong>unsigned upload preset</strong>. No API key or API secret is ever required or exposed in browser code.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cloudinary-cloud-name" className="block text-xs font-semibold text-zinc-700 mb-1">
              Cloudinary Cloud Name
            </label>
            <input
              id="cloudinary-cloud-name"
              type="text"
              value={form.cloudinaryCloudName || ''}
              onChange={(e) => setForm({ ...form, cloudinaryCloudName: e.target.value.trim() })}
              placeholder={DEFAULT_CLOUDINARY_CLOUD_NAME}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="cloudinary-upload-preset" className="block text-xs font-semibold text-zinc-700 mb-1">
              Unsigned Upload Preset
            </label>
            <input
              id="cloudinary-upload-preset"
              type="text"
              value={form.cloudinaryUploadPreset || ''}
              onChange={(e) => setForm({ ...form, cloudinaryUploadPreset: e.target.value.trim() })}
              placeholder={DEFAULT_CLOUDINARY_UPLOAD_PRESET}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={savingCloudinary}
            onClick={handleSaveCloudinary}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            {savingCloudinary ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{savingCloudinary ? 'Saving...' : 'Save Settings'}</span>
          </button>

          <label
            className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 border border-[#DCE7F5] bg-[#F4F8FF] hover:bg-[#DCE7F5] text-[#0B1530] text-xs font-semibold rounded-lg transition-colors ${
              testingUpload ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            {testingUpload ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8]" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#1D4ED8]" />
            )}
            <span>
              {testingUpload
                ? `Uploading ${testUploadProgress}%...`
                : 'Test Image Upload'}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={testingUpload}
              onChange={handleTestImageUpload}
              className="sr-only"
            />
          </label>
        </div>

        {testUploadResult?.error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Cloudinary test upload failed</p>
              <p>{testUploadResult.error}</p>
            </div>
          </div>
        )}

        {testUploadResult?.url && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center gap-3.5">
            <img
              src={testUploadResult.url}
              alt="Cloudinary test upload preview"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-lg object-cover border border-emerald-200 bg-white shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
              <p className="font-semibold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Test upload succeeded — permanent HTTPS URL returned</span>
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={testUploadResult.url}
                  aria-label="Uploaded Cloudinary URL"
                  className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-emerald-200 rounded-md font-mono text-[11px] text-zinc-800"
                />
                <button
                  type="button"
                  onClick={handleCopyTestUrl}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-md text-[11px] font-semibold text-emerald-800 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-[#F4F8FF] border border-[#DCE7F5] text-[11px] text-zinc-700 space-y-1">
          <p className="font-semibold text-[#0B1530]">Quick Cloudinary setup:</p>
          <p>1. Open Cloudinary Dashboard → copy your <strong>Cloud Name</strong> (default: <code>{DEFAULT_CLOUDINARY_CLOUD_NAME}</code>).</p>
          <p>2. Go to Settings → Upload → Upload Presets → ensure <code>{DEFAULT_CLOUDINARY_UPLOAD_PRESET}</code> has Signing Mode = <strong>Unsigned</strong>, Allowed formats = <code>jpg,png,webp</code>, and Max file size = <strong>5 MB</strong>.</p>
          <p>3. Click <strong>Save Settings</strong>, then use <strong>Test Image Upload</strong> above to confirm live uploads return an <code>https://res.cloudinary.com/...</code> URL.</p>
        </div>
      </div>

      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-5">
        <h3 className="font-display text-base font-bold text-[#0B1530]">
          India-Wide Delivery &amp; Online Payments
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              India Shipping Charge (₹)
            </label>
            <input
              type="number"
              min={0}
              value={form.deliveryCharge}
              onChange={(e) => setForm({ ...form, deliveryCharge: Number(e.target.value) })}
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Free Shipping Threshold (₹, 0 = disabled)
            </label>
            <input
              type="number"
              min={0}
              value={form.freeDeliveryThreshold}
              onChange={(e) =>
                setForm({ ...form, freeDeliveryThreshold: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">
            Dispatch Note (Optional, displayed on Shipping page)
          </label>
          <input
            type="text"
            value={form.estimatedDispatchNote || ''}
            onChange={(e) => setForm({ ...form, estimatedDispatchNote: e.target.value })}
            placeholder="e.g. Orders verified before 2 PM dispatch same business day."
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>

        {/* Strict Online Payment Policy Status */}
        <div className="p-4 rounded-xl bg-[#F4F8FF] border border-[#DCE7F5] space-y-2.5 text-xs">
          <p className="font-semibold text-[#0B1530] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1D4ED8]" />
            <span>Prepaid Online Payments Only (Cash on Delivery permanently disabled)</span>
          </p>

          {serverGatewayConfigured === true ? (
            <p className="text-emerald-800 flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Server Razorpay credentials detected and ready for verified online checkout.
              </span>
            </p>
          ) : serverGatewayConfigured === false ? (
            <p className="text-amber-900 flex items-start gap-1.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Server environment secrets <code>RAZORPAY_KEY_ID</code> and{' '}
                <code>RAZORPAY_KEY_SECRET</code> are not set yet. Configure them in server secrets to enable live checkout.
              </span>
            </p>
          ) : (
            <p className="text-zinc-500">Checking server payment gateway configuration...</p>
          )}
        </div>

        <div className="space-y-3 pt-1 text-xs">
          <label className="flex items-center gap-2.5 font-semibold text-[#0B1530] cursor-pointer">
            <input
              type="checkbox"
              checked={form.onlinePaymentEnabled}
              onChange={(e) => setForm({ ...form, onlinePaymentEnabled: e.target.checked })}
              className="accent-[#1D4ED8]"
            />
            <span>Allow Verified Online &amp; UPI Checkout</span>
          </label>
          <div>
            <label className="block font-semibold text-zinc-700 mb-1">
              Merchant UPI Reference Label (Display Only, Optional)
            </label>
            <input
              type="text"
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              placeholder="e.g. shoebox@upi"
              className="w-full max-w-md px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-4">
        <h3 className="font-display text-base font-bold text-[#0B1530]">Store Policies</h3>
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">
            Return &amp; Refund Policy
          </label>
          <textarea
            rows={3}
            value={form.returnPolicy}
            onChange={(e) => setForm({ ...form, returnPolicy: e.target.value })}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-1">Shipping Policy</label>
          <textarea
            rows={3}
            value={form.shippingPolicy}
            onChange={(e) => setForm({ ...form, shippingPolicy: e.target.value })}
            className="w-full px-3.5 py-2 border border-[#DCE7F5] rounded-lg text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-3 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
      >
        {saving ? 'Saving Settings...' : 'Save Business Settings'}
      </button>
    </form>
  );
}
