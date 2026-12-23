import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldAlert, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { validatePaymentSettingsOnServer } from '../../services/adminAuthService';
import { saveStoreSettings, uploadImageToStorage } from '../../services/storeService';
import type { StoreSettings } from '../../types';
import { apiUrl } from '../../utils/apiUrl';
import { safeParseJsonResponse } from '../../utils/safeFetchJson';

export function AdminSettingsPanel() {
  const { settings, showToast } = useStore();
  const [form, setForm] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [serverGatewayConfigured, setServerGatewayConfigured] = useState<boolean | null>(null);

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
      const url = await uploadImageToStorage(file, 'brand');
      setForm((prev) => ({ ...prev, logoUrl: url }));
      showToast('Logo uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await validatePaymentSettingsOnServer({
        onlinePaymentEnabled: Boolean(form.onlinePaymentEnabled),
      });
      await saveStoreSettings({
        ...form,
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
              accept="image/*"
              onChange={(e) => handleLogoUpload(e.target.files?.[0])}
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
