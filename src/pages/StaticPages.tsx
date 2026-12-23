import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Facebook,
  Instagram,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { submitContactInquiry } from '../services/storeService';
import { apiUrl } from '../utils/apiUrl';
import { safeParseJsonResponse } from '../utils/safeFetchJson';
import {
  CAMPAIGN_ASSETS,
  formatCurrency,
  getIndianPostalZone,
  isValidIndianPinCode,
  OFFICIAL_FACEBOOK_NAME,
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_INSTAGRAM_HANDLE,
  OFFICIAL_INSTAGRAM_URL,
} from '../utils/commerce';

export function AboutPage() {
  const { settings } = useStore();
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
            About {settings.storeName}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1530]">
            Crafted for everyday movement and lasting comfort.
          </h1>
          <p className="text-base text-zinc-600 leading-relaxed">
            {settings.storeName} is an independent Indian footwear destination based in Kupwara, focused on quality materials, accurate UK sizing, and honest store-direct service. Every pair listed in our store is inspected and stocked directly by our team before India-wide dispatch.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              to="/shop"
              className="px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Browse Footwear
            </Link>
            <Link
              to="/shipping"
              className="px-5 py-2.5 border border-[#DCE7F5] hover:border-[#0B1530] text-[#0B1530] text-sm font-semibold rounded-lg transition-colors"
            >
              India-Wide Shipping
            </Link>
          </div>
        </div>
        <div className="rounded-2xl overflow-hidden border border-[#DCE7F5] aspect-[4/3] bg-[#F4F8FF]">
          <img
            src={CAMPAIGN_ASSETS.craftsmanship}
            alt="SHOE BOX footwear craftsmanship"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-[#DCE7F5]">
        <div className="p-6 bg-[#F4F8FF] rounded-xl border border-[#DCE7F5] space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0B1530]">Verified Inventory</h2>
          <p className="text-sm text-zinc-600">
            Real-time stock counts per shoe size ensure you only order pairs ready to ship.
          </p>
        </div>
        <div className="p-6 bg-[#F4F8FF] rounded-xl border border-[#DCE7F5] space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0B1530]">Direct Support</h2>
          <p className="text-sm text-zinc-600">
            Reach our store team directly on {settings.phone} or {settings.email} for sizing help.
          </p>
        </div>
        <div className="p-6 bg-[#F4F8FF] rounded-xl border border-[#DCE7F5] space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0B1530]">Fair Returns</h2>
          <p className="text-sm text-zinc-600">
            Straightforward 7-day size exchange and return policy with original box packaging.
          </p>
        </div>
      </div>
    </main>
  );
}

export function ShippingPage() {
  const { settings } = useStore();
  const [pinInput, setPinInput] = useState('');
  const [pinResult, setPinResult] = useState<{
    valid: boolean;
    message: string;
    region?: string | null;
  } | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  const handlePinCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    setCheckingPin(true);
    try {
      const res = await fetch(apiUrl('/api/shipping/validate-pin'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinCode: cleaned }),
      });
      const parsed = await safeParseJsonResponse<{
        valid?: boolean;
        region?: string;
        error?: string;
      }>(res);
      if (!parsed.isJson || !parsed.data) {
        if (isValidIndianPinCode(cleaned)) {
          setPinResult({
            valid: true,
            message: `PIN ${cleaned} is valid for India-wide delivery.`,
            region: getIndianPostalZone(cleaned),
          });
        } else {
          setPinResult({
            valid: false,
            message: 'Enter a valid 6-digit Indian PIN code (first digit 1–9).',
          });
        }
        return;
      }
      const data = parsed.data;
      if (parsed.ok && data.valid) {
        setPinResult({
          valid: true,
          message: `PIN ${cleaned} is serviceable for India-wide delivery.`,
          region: data.region || getIndianPostalZone(cleaned),
        });
      } else {
        setPinResult({
          valid: false,
          message:
            data.error || 'Enter a valid 6-digit Indian PIN code (first digit 1–9).',
        });
      }
    } catch {
      if (isValidIndianPinCode(cleaned)) {
        setPinResult({
          valid: true,
          message: `PIN ${cleaned} is valid for India-wide delivery.`,
          region: getIndianPostalZone(cleaned),
        });
      } else {
        setPinResult({
          valid: false,
          message: 'Enter a valid 6-digit Indian PIN code (first digit 1–9).',
        });
      }
    } finally {
      setCheckingPin(false);
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-2 border-b border-[#DCE7F5] pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
          India-Wide Fulfillment
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1530]">
          India-Wide Shipping Information
        </h1>
        <p className="text-sm text-zinc-600 max-w-2xl">
          SHOE BOX delivers across all serviceable 6-digit Indian PIN codes from our store in Kupwara. All orders require verified online payment before dispatch.
        </p>
      </div>

      {/* Interactive Indian PIN Code Serviceability Check */}
      <section className="border border-[#DCE7F5] rounded-2xl p-6 sm:p-8 bg-[#F4F8FF] space-y-4">
        <div className="flex items-start gap-3">
          <Truck className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B1530]">
              Check Your Indian PIN Code
            </h2>
            <p className="text-xs text-zinc-600 mt-0.5">
              Enter any 6-digit Indian postal PIN code (for example, 193222, 110001, or 400001).
            </p>
          </div>
        </div>

        <form onSubmit={handlePinCheck} className="flex flex-col sm:flex-row gap-3 max-w-md">
          <label htmlFor="shipping-pin-check" className="sr-only">
            6-digit Indian PIN code
          </label>
          <input
            id="shipping-pin-check"
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter 6-digit PIN code"
            className="flex-1 px-4 py-2.5 bg-white border border-[#DCE7F5] rounded-lg text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={checkingPin}
            className="px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors whitespace-nowrap"
          >
            {checkingPin ? 'Checking...' : 'Check PIN'}
          </button>
        </form>

        {pinResult && (
          <div
            role="status"
            className={`p-4 rounded-xl border text-xs flex items-start gap-2.5 ${
              pinResult.valid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{pinResult.message}</p>
              {pinResult.region && (
                <p className="text-emerald-800 mt-0.5">Postal Region: {pinResult.region}</p>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-2.5">
          <h2 className="font-display text-lg font-bold text-[#0B1530]">Shipping Fees</h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Standard India-wide shipping fee is{' '}
            <strong className="text-[#0B1530]">
              {settings.deliveryCharge > 0 ? formatCurrency(settings.deliveryCharge) : 'Free'}
            </strong>
            .
            {settings.freeDeliveryThreshold > 0
              ? ` Orders totaling ${formatCurrency(settings.freeDeliveryThreshold)} or above qualify for complimentary delivery.`
              : ' Active shipping totals are calculated transparently at checkout.'}
          </p>
          {settings.estimatedDispatchNote && (
            <p className="text-xs text-zinc-600 bg-[#F4F8FF] border border-[#DCE7F5] rounded-lg p-3">
              Dispatch note: {settings.estimatedDispatchNote}
            </p>
          )}
        </div>

        <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-white space-y-2.5">
          <h2 className="font-display text-lg font-bold text-[#0B1530] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1D4ED8]" />
            <span>Prepaid Online Orders Only</span>
          </h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            SHOE BOX does not offer Cash on Delivery. Orders are confirmed and dispatched only after successful online payment verification via UPI, cards, or netbanking.
          </p>
          <p className="text-xs text-zinc-500 flex items-center gap-1.5 pt-1">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
            <span>Every box is inspected and securely packed prior to courier handover.</span>
          </p>
        </div>
      </div>

      <div className="border border-[#DCE7F5] rounded-2xl p-6 bg-[#F4F8FF] space-y-2">
        <h2 className="font-display text-base font-bold text-[#0B1530]">Official Store Policy</h2>
        <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
          {settings.shippingPolicy}
        </p>
      </div>
    </main>
  );
}

export function ContactPage() {
  const { settings, showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || message.trim().length < 5) {
      showToast('Please fill out your name, subject, and message.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactInquiry({ name, email, phone, subject, message });
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
      showToast('Your message has been received. We will reply shortly.', 'success');
    } catch {
      showToast('Failed to send message. Please contact us by phone or email.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappDigits = (settings.whatsappNumber || settings.phone).replace(/\D/g, '').slice(-10);

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
              Contact Us
            </p>
            <h1 className="font-display text-3xl font-bold text-[#0B1530] mt-1">
              Get in touch with {settings.storeName}
            </h1>
            <p className="text-sm text-zinc-600 mt-2">
              Questions about UK sizing, India-wide delivery, or online order support? Reach our team directly.
            </p>
          </div>

          <div className="space-y-4 bg-[#F4F8FF] border border-[#DCE7F5] rounded-2xl p-6 text-sm">
            <a
              href={`tel:${settings.phone}`}
              className="flex items-center gap-3 text-[#0B1530] hover:text-[#1D4ED8]"
            >
              <Phone className="w-4 h-4 text-[#1D4ED8]" />
              <span className="font-semibold tabular-nums">{settings.phone}</span>
            </a>
            <a
              href={`mailto:${settings.email}`}
              className="flex items-center gap-3 text-[#0B1530] hover:text-[#1D4ED8]"
            >
              <Mail className="w-4 h-4 text-[#1D4ED8]" />
              <span className="font-semibold">{settings.email}</span>
            </a>
            {settings.businessAddress && (
              <p className="flex items-start gap-3 text-zinc-600">
                <MapPin className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                <span>{settings.businessAddress}</span>
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {whatsappDigits && (
                <a
                  href={`https://wa.me/91${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B1530] text-white text-xs font-semibold rounded-lg hover:bg-zinc-800 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span>Chat on WhatsApp</span>
                </a>
              )}
              <a
                href={settings.instagramUrl || OFFICIAL_INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#DCE7F5] bg-white hover:border-[#1D4ED8] text-[#0B1530] text-xs font-semibold rounded-lg transition-colors"
              >
                <Instagram className="w-4 h-4 text-[#1D4ED8]" />
                <span>{settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}</span>
              </a>
              <a
                href={settings.facebookUrl || OFFICIAL_FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#DCE7F5] bg-white hover:border-[#0B1530] text-[#0B1530] text-xs font-semibold rounded-lg transition-colors"
              >
                <Facebook className="w-4 h-4 text-[#1D4ED8]" />
                <span>{settings.facebookName || OFFICIAL_FACEBOOK_NAME}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="border border-[#DCE7F5] rounded-2xl p-6 sm:p-8 bg-white space-y-4"
          >
            <h2 className="font-display text-xl font-bold text-[#0B1530]">
              Send a Message
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Full Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-phone" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold text-zinc-700 mb-1">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#DCE7F5] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-[#1D4ED8] hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {submitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

export function FaqPage() {
  const { settings } = useStore();
  const faqs = [
    {
      q: 'How do I choose the right shoe size?',
      a: 'Each product page displays live size-by-size availability (UK sizing). Only sizes currently in stock can be selected. If you are between sizes, reach us on WhatsApp or call ' + settings.phone + ' before ordering.',
    },
    {
      q: 'What payment methods are accepted?',
      a: 'SHOE BOX accepts verified online payments only (UPI, credit/debit cards, and netbanking via our payment gateway). Cash on Delivery is not offered.',
    },
    {
      q: 'Where does SHOE BOX deliver and what is the shipping fee?',
      a:
        settings.freeDeliveryThreshold > 0
          ? `We ship across all serviceable 6-digit Indian PIN codes. Standard delivery is ${formatCurrency(settings.deliveryCharge)}, and orders totaling ${formatCurrency(settings.freeDeliveryThreshold)} or more qualify for complimentary delivery.`
          : `We ship across all serviceable 6-digit Indian PIN codes. Standard delivery fee is ${formatCurrency(settings.deliveryCharge)}.`,
    },
    {
      q: 'How can I track my order?',
      a: 'Sign in to your SHOE BOX account and open the Orders tab to view live status updates (Pending, Confirmed, Processing, Shipped, Delivered) and courier tracking notes.',
    },
    {
      q: 'What is your return and size exchange policy?',
      a: settings.returnPolicy,
    },
  ];

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
          Help Center
        </p>
        <h1 className="font-display text-3xl font-bold text-[#0B1530] mt-1">
          Frequently Asked Questions
        </h1>
      </div>

      <div className="divide-y divide-[#DCE7F5] border border-[#DCE7F5] rounded-2xl bg-white">
        {faqs.map((item) => (
          <details key={item.q} className="group p-6">
            <summary className="font-display text-base font-semibold text-[#0B1530] cursor-pointer list-none flex items-center justify-between gap-4">
              <span>{item.q}</span>
              <span className="text-zinc-400 group-open:rotate-45 transition-transform text-xl leading-none">
                +
              </span>
            </summary>
            <p className="text-sm text-zinc-600 leading-relaxed mt-3">{item.a}</p>
          </details>
        ))}
      </div>
    </main>
  );
}

export function PolicyPage() {
  const { type } = useParams<{ type: string }>();
  const { settings } = useStore();

  const policyMap: Record<string, { title: string; body: string }> = {
    returns: {
      title: 'Return & Refund Policy',
      body: settings.returnPolicy,
    },
    shipping: {
      title: 'Shipping & Delivery Policy',
      body: settings.shippingPolicy,
    },
    privacy: {
      title: 'Privacy Policy',
      body: settings.privacyPolicy,
    },
    terms: {
      title: 'Terms & Conditions',
      body: settings.termsPolicy,
    },
  };

  const selected = policyMap[type || 'terms'] || policyMap.terms;

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">
          {settings.storeName} Store Policies
        </p>
        <h1 className="font-display text-3xl font-bold text-[#0B1530] mt-1">
          {selected.title}
        </h1>
      </div>
      <div className="border border-[#DCE7F5] rounded-2xl p-8 bg-[#F4F8FF] text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
        {selected.body}
      </div>
      <div className="text-xs text-zinc-500">
        Questions? Call {settings.phone} or email {settings.email}.
      </div>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <main className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#1D4ED8]">404 · Page Not Found</p>
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1530]">
        This page could not be found
      </h1>
      <p className="text-sm text-zinc-600 max-w-md mx-auto">
        The link you followed may have moved or is no longer available. Explore our live footwear catalogue below.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors"
        >
          Back to Home
        </Link>
        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 border border-[#DCE7F5] hover:border-[#0B1530] text-[#0B1530] text-xs font-semibold rounded-lg transition-colors"
        >
          <span>Shop Collection</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </main>
  );
}
