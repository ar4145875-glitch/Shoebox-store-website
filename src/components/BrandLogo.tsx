import { useState } from 'react';
import { OFFICIAL_LOGO_URL } from '../utils/commerce';

interface BrandLogoProps {
  logoUrl?: string;
  storeName?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
}

export function BrandLogo({
  logoUrl = OFFICIAL_LOGO_URL,
  storeName = 'SHOE BOX',
  size = 'md',
  tone = 'dark',
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
        ? 'w-12 h-12'
        : 'w-10 h-10';

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <span
        className={`${dims} rounded-full overflow-hidden border border-[#BAE6FD] bg-black flex items-center justify-center shrink-0 shadow-[0_2px_10px_-2px_rgba(29,78,216,0.28)]`}
      >
        {!imgFailed && logoUrl ? (
          <img
            src={logoUrl}
            alt={`${storeName} official logo`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center scale-[1.15]"
          />
        ) : (
          <span className="text-[10px] font-bold text-[#38BDF8] tracking-tight">
            SB
          </span>
        )}
      </span>
      <span
        className={`font-display text-lg font-extrabold tracking-tight whitespace-nowrap ${
          tone === 'light' ? 'text-white' : 'text-[#0B1530]'
        }`}
      >
        {storeName}
      </span>
    </span>
  );
}
