import React, { useState } from 'react';
import { motion } from 'motion/react';

interface Mascot3DCardProps {
  src: string;
  alt: string;
  theme?: 'dark' | 'light';
  size?: 'hero' | 'md' | 'sm';
  className?: string;
}

/**
 * Interactive 3D perspective mascot frame with gentle floating motion,
 * soft icy-blue ambient halo, and realistic grounded shadow.
 */
export function Mascot3DCard({
  src,
  alt,
  theme = 'dark',
  size = 'md',
  className = '',
}: Mascot3DCardProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 12, ry: px * 14 });
  };

  const handleMouseLeave = () => setTilt({ rx: 0, ry: 0 });

  const sizeClass =
    size === 'hero'
      ? 'w-full max-w-[270px] sm:max-w-[400px] lg:max-w-[470px] aspect-square'
      : size === 'sm'
      ? 'w-28 h-28 sm:w-36 sm:h-36 aspect-square'
      : 'w-56 h-56 sm:w-64 sm:h-64 aspect-square';

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative perspective-stage flex flex-col items-center justify-center select-none ${className}`}
    >
      {/* Ambient Icy Halo */}
      <div
        aria-hidden="true"
        className={`absolute rounded-full blur-3xl pointer-events-none ${
          theme === 'dark'
            ? 'w-[78%] h-[78%] bg-gradient-to-tr from-[#1D4ED8]/55 via-[#38BDF8]/35 to-[#BAE6FD]/25'
            : 'w-[82%] h-[82%] bg-gradient-to-tr from-[#2563EB]/20 via-[#7DD3FC]/30 to-[#E0F2FE]/60'
        }`}
      />

      <motion.div
        animate={{ rotateX: tilt.rx, rotateY: tilt.ry }}
        transition={{ type: 'spring', stiffness: 180, damping: 20, mass: 0.6 }}
        className={`relative ${sizeClass} preserve-3d animate-float-3d`}
      >
        <div
          className={`w-full h-full rounded-[2rem] overflow-hidden ${
            theme === 'dark'
              ? 'bg-[#0B1530] border border-sky-300/25 shadow-[0_28px_70px_-15px_rgba(37,99,235,0.55)]'
              : 'bg-[#EFF6FF] border border-blue-200/80 shadow-[0_22px_50px_-16px_rgba(29,78,216,0.28)]'
          }`}
        >
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </motion.div>

      {/* Realistic Grounded Shadow */}
      <div
        aria-hidden="true"
        className={`mt-4 h-4 rounded-full blur-md animate-shadow-pulse ${
          size === 'hero' ? 'w-[58%]' : size === 'sm' ? 'w-[62%]' : 'w-[56%]'
        } ${theme === 'dark' ? 'bg-sky-400/35' : 'bg-[#1D4ED8]/20'}`}
      />
    </div>
  );
}
