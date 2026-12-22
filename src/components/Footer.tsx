import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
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
    <footer className="relative overflow-hidden bg-gradient-to-br from-[#060C1E] via-[#0B1530] to-[#122B68] text-sky-100/85 border-t border-sky-400/20 pb-20 md:pb-0 no-print">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 w-96 h-96 rounded-full bg-sky-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-80 h-80 rounded-full bg-blue-600/15 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-sky-200/15">
          <div className="space-y-4">
            <div className="inline-block bg-white px-3 py-1.5 rounded-xl shadow-lg shadow-blue-950/40">
              <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} size="sm" />
            </div>
            <p className="text-sm text-sky-100/75 leading-relaxed max-w-xs">
              Every Step. Your Style. Curated footwear across Men&apos;s, Women&apos;s, Kids&apos;, Sports, Boots, and Sneakers with verified online checkout across India.
            </p>
            <div className="space-y-2 text-sm">
              <a
                href={`tel:${settings.phone}`}
                className="flex items-center gap-2 text-sky-50 hover:text-[#7DD3FC] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#38BDF8]" />
                <span className="tabular-nums">{settings.phone}</span>
              </a>
              <a
                href={`mailto:${settings.email}`}
                className="flex items-center gap-2 text-sky-50 hover:text-[#7DD3FC] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#38BDF8]" />
                <span>{settings.email}</span>
              </a>
              {settings.businessAddress && (
                <p className="flex items-start gap-2 text-sky-100/70 text-xs">
                  <MapPin className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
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
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg glass-navy text-xs font-medium text-sky-50 hover:border-sky-300/60 transition-colors"
              >
                <Instagram className="w-4 h-4 text-[#38BDF8]" />
                <span>{settings.instagramHandle || OFFICIAL_INSTAGRAM_HANDLE}</span>
              </a>
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`SHOE BOX Facebook ${settings.facebookName || OFFICIAL_FACEBOOK_NAME}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg glass-navy text-xs font-medium text-sky-50 hover:border-sky-300/60 transition-colors"
              >
                <Facebook className="w-4 h-4 text-[#7DD3FC]" />
                <span>{settings.facebookName || OFFICIAL_FACEBOOK_NAME}</span>
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-white mb-4 tracking-wide">
              Shop Footwear
            </h3>
            <ul className="space-y-2.5 text-sm">
              {[
                { to: '/shop', label: 'All Footwear' },
                { to: '/shop?category=mens-shoes', label: 'Shop Men' },
                { to: '/shop?category=womens-shoes', label: 'Shop Women' },
                { to: '/shop?category=kids-shoes', label: 'Shop Kids' },
                { to: '/shop?category=sports-shoes', label: 'Sports Shoes' },
                { to: '/shop?category=boots', label: 'Boots' },
                { to: '/shop?category=sneakers', label: 'Sneakers' },
              ].map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="hover:text-[#7DD3FC] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-white mb-4 tracking-wide">
              Shipping &amp; Support
            </h3>
            <ul className="space-y-2.5 text-sm">
              {[
                { to: '/shipping', label: 'India-Wide Shipping' },
                { to: '/about', label: 'About SHOE BOX' },
                { to: '/contact', label: 'Contact Support' },
                { to: '/faq', label: 'FAQ' },
                { to: '/policies/returns', label: 'Return & Exchange Policy' },
                { to: '/policies/privacy', label: 'Privacy Policy' },
                { to: '/policies/terms', label: 'Terms & Payment Policy' },
              ].map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="hover:text-[#7DD3FC] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="font-display text-sm font-bold text-white tracking-wide">
              Newsletter &amp; Direct Help
            </h3>
            <p className="text-xs text-sky-100/75 leading-relaxed">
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
                className="flex-1 min-w-0 px-3 py-2 bg-[#070E22]/70 border border-sky-200/25 rounded-lg text-sm text-white placeholder:text-sky-200/45 focus:outline-none focus:border-[#38BDF8]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="btn-shine px-4 py-2 blue-cta-gradient disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {submitting ? 'Joining...' : 'Join'}
              </button>
            </form>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 glass-navy hover:border-sky-300/60 rounded-lg text-xs font-medium text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp Support ({settings.whatsappNumber || settings.phone})</span>
              </a>
            )}

            <div className="pt-2 space-y-1.5 text-[11px] text-sky-100/70">
              <p className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Shipping available across India (6-digit PIN)</span>
              </p>
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Verified Online Payments Only · UPI, Cards &amp; NetBanking</span>
              </p>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-sky-200/60">
          <p>
            &copy; {new Date().getFullYear()} {settings.storeName}. All rights reserved.
          </p>
          <div className="flex items-center gap-5">
            <Link to="/shipping" className="hover:text-white transition-colors">
              Shipping Info
            </Link>
            <Link to="/wishlist" className="hover:text-white transition-colors">
              Wishlist
            </Link>
            <Link to="/account" className="hover:text-white transition-colors">
              My Account
            </Link>
            <Link to="/admin/login" className="hover:text-white transition-colors">
              Store Admin
            </Link>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mt-6 pt-5 border-t border-sky-200/12 flex flex-col items-center justify-center text-center gap-1"
        >
          <p className="font-display text-xs sm:text-[13px] tracking-[0.06em] text-sky-200/80">
            Presented by{' '}
            <span className="font-bold bg-gradient-to-r from-white via-[#BAE6FD] to-[#7DD3FC] bg-clip-text text-transparent">
              Adnan
            </span>
          </p>
          <a
            href="tel:8082888354"
            className="text-[11px] sm:text-xs text-sky-100/65 hover:text-[#7DD3FC] tracking-wide tabular-nums transition-colors"
          >
            Contact: 8082888354
          </a>
        </motion.div>
      </div>
    </footer>
  );
}
