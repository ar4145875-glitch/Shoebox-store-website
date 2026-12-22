import React, { createContext, useContext, useEffect, useState } from 'react';

export type SnowIntensity = 'full' | 'gentle' | 'off';

interface SnowContextValue {
  intensity: SnowIntensity;
  setIntensity: (next: SnowIntensity) => void;
  cycleIntensity: () => void;
}

const STORAGE_KEY = 'shoebox_snow_mode';

const SnowContext = createContext<SnowContextValue | null>(null);

function getInitialSnowMode(): SnowIntensity {
  if (typeof window === 'undefined') return 'gentle';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'full' || saved === 'gentle' || saved === 'off') return saved;
  } catch {
    // ignore storage errors
  }
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return prefersReduced ? 'off' : 'full';
}

export function SnowProvider({ children }: { children: React.ReactNode }) {
  const [intensity, setIntensityState] = useState<SnowIntensity>(getInitialSnowMode);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, intensity);
    } catch {
      // ignore storage errors
    }
  }, [intensity]);

  const setIntensity = (next: SnowIntensity) => setIntensityState(next);

  const cycleIntensity = () => {
    setIntensityState((prev) => {
      if (prev === 'full') return 'gentle';
      if (prev === 'gentle') return 'off';
      return 'full';
    });
  };

  return (
    <SnowContext.Provider value={{ intensity, setIntensity, cycleIntensity }}>
      {children}
    </SnowContext.Provider>
  );
}

export function useSnow() {
  const ctx = useContext(SnowContext);
  if (!ctx) {
    throw new Error('useSnow must be used inside SnowProvider');
  }
  return ctx;
}
