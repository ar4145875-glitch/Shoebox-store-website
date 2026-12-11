import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MessageCircle, MapPin, Instagram, Facebook, Truck, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { subscribeNewsletter } from '../services/storeService';
import {
  OFFICIAL_FACEBOOK_NAME,
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_INSTAGRAM_HANDLE,
  OFFICIAL_INSTAGRAM_URL,
} from '../utils/commerce';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const { settings, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await subscribeNewsletter(email);
      setEmail('');
      showToast('Subscribed to SHOE BOX updates.', 'success');
    } catch {
      showToast('Unable to subscribe right now. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const instagramHref = settings.instagramUrl?.trim() || OFFICIAL_INSTAGRAM_URL;
  const facebookHref = settings.facebookUrl?.trim() || OFFICIAL_FACEBOOK_URL;
  const whatsappDigits = (settings.whatsappNumber || settings.phone).replace(/\D/g, '');
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/91${whatsappDigits.slice(-10)}?text=${encodeURIComponent(
        'Hello SHOE BOX, I have a question about footwear.'
      )}`
    : undefined;

  return (
    <footer className="bg-[#151515] text-zinc-300 border-t border-zinc-800 pb-20 md:pb-0 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-zinc-800">
          <div className="space-y-4">
            <div className="inline-block bg-white px-3 py-1.5 rounded-lg">
              <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="sm" />
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-xs">
              Every Step. Your Style. Curated footwear across Men&apos;s, Women&apos;s, Kids&apos;, Sports, Boots, and Sneakers with verified online checkout across India.
            </p>
            <div className="space-y-2 text-sm">
              <a
                href={`tel:${settings.phone}`}
                className="flex items-center gap-2 text-zinc-300 hover:text-white transition-colors"
              >
                <Phone className="w-4 h-4 text-[#B5122A]" />
                <span className="tabular-nums">{settings.phone}</span>
              </a>
              <a
                href={`mailto:${settings.email}`}
                className="flex items-center gap-2 text-zinc-300 hover:text-white transition-colors"
              >
                <Mail className="w-4 h-4 text-[#B5122A]" />
                <span>{settings.email}</span>
              </a>
              {settings.businessAddress && (
                <p className="flex items-start gap-2 text-zinc-400 text-xs">
                  <MapPin className="w-4 h-4 text-[#B5122A] shrink-0 mt-0.5" />
                  <span>{settings.businessAddress}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href={instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`SHOE BOX Instagram ${settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:border-[#B5122A] transition-colors"
              >
                <Instagram className="w-4 h-4 text-[#B5122A]" />
                <span>{settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}</span>
              </a>
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`SHOE BOX Facebook ${settings.facebookName || OFFICIAL_FACEBOOK_NAME}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:border-[#B5122A] transition-colors"
              >
                <Facebook className="w-4 h-4 text-zinc-300" />
                <span>{settings.facebookName || OFFICIAL_FACEBOOK_NAME}</span>
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">
              Shop Footwear
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/shop" className="hover:text-white transition-colors">
                  All Footwear
                </Link>
              </li>
              <li>
                <Link to="/shop?category=mens-shoes" className="hover:text-white transition-colors">
                  Shop Men
                </Link>
              </li>
              <li>
                <Link to="/shop?category=womens-shoes" className="hover:text-white transition-colors">
                  Shop Women
                </Link>
              </li>
              <li>
                <Link to="/shop?category=kids-shoes" className="hover:text-white transition-colors">
                  Shop Kids
                </Link>
              </li>
              <li>
                <Link to="/shop?category=sports-shoes" className="hover:text-white transition-colors">
                  Sports Shoes
                </Link>
              </li>
              <li>
                <Link to="/shop?category=boots" className="hover:text-white transition-colors">
                  Boots
                </Link>
              </li>
              <li>
                <Link to="/shop?category=sneakers" className="hover:text-white transition-colors">
                  Sneakers
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">
              Shipping &amp; Support
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/shipping" className="hover:text-white transition-colors">
                  India-Wide Shipping
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About SHOE BOX
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact Support
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-white transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link to="/policies/returns" className="hover:text-white transition-colors">
                  Return &amp; Exchange Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/terms" className="hover:text-white transition-colors">
                  Terms &amp; Payment Policy
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Newsletter &amp; Direct Help
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Get notified when new SHOE BOX footwear arrivals and seasonal offers go live.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <label htmlFor="footer-newsletter" className="sr-only">
                Email address for newsletter
              </label>
              <input
                id="footer-newsletter"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 min-w-0 px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B5122A]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-[#B5122A] hover:bg-[#790F24] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                {submitting ? 'Joining...' : 'Join'}
              </button>
            </form>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg text-xs font-medium text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp Support ({settings.whatsappNumber || settings.phone})</span>
              </a>
            )}

            <div className="pt-2 space-y-1.5 text-[11px] text-zinc-400">
              <p className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#B5122A]" />
                <span>Shipping available across India (6-digit PIN)</span>
              </p>
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#B5122A]" />
                <span>Verified Online Payments Only · UPI, Cards &amp; NetBanking</span>
              </p>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>
            &copy; {new Date().getFullYear()} {settings.storeName}. All rights reserved.
          </p>
          <div className="flex items-center gap-5">
            <Link to="/shipping" className="hover:text-zinc-300 transition-colors">
              Shipping Info
            </Link>
            <Link to="/wishlist" className="hover:text-zinc-300 transition-colors">
              Wishlist
            </Link>
            <Link to="/account" className="hover:text-zinc-300 transition-colors">
              My Account
            </Link>
            <Link to="/admin/login" className="hover:text-zinc-300 transition-colors">
              Store Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
