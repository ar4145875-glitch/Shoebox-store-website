import { useState } from 'react';
import { OFFICIAL_LOGO_URL } from '../utils/commerce';

interface BrandLogoProps {
  logoUrl?: string;
  storeName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({
  logoUrl = OFFICIAL_LOGO_URL,
  storeName = 'SHOE BOX',
  size = 'md',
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
        className={`${dims} rounded-full overflow-hidden border border-zinc-200 bg-black flex items-center justify-center shrink-0`}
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
          <span className="text-[10px] font-bold text-[#B5122A] tracking-tight">
            SB
          </span>
        )}
      </span>
      <span className="font-display text-lg font-bold tracking-tight text-[#151515] whitespace-nowrap">
        {storeName}
      </span>
    </span>
  );
}
