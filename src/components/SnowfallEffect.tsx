import { useEffect, useRef } from 'react';
import { useSnow } from '../context/SnowContext';

interface Particle {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  sway: number;
  alpha: number;
  icy: boolean;
}

interface SnowfallEffectProps {
  scope?: 'fixed' | 'container';
  className?: string;
}

/**
 * Lightweight DPR-capped HTML5 Canvas snowfall with subtle icy-blue glowing motes.
 * Strictly pointer-events-none so it never interferes with buttons, links, or text.
 */
export function SnowfallEffect({ scope = 'fixed', className = '' }: SnowfallEffectProps) {
  const { intensity } = useSnow();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (intensity === 'off') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      if (scope === 'container' && parent) {
        width = parent.clientWidth || window.innerWidth;
        height = parent.clientHeight || window.innerHeight;
      } else {
        width = window.innerWidth;
        height = window.innerHeight;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMobile = width < 768;
      const baseCount = intensity === 'full' ? (isMobile ? 34 : 68) : isMobile ? 16 : 30;
      particles = Array.from({ length: baseCount }, (_, idx) => {
        const icy = idx % 4 === 0;
        const r = icy ? 1.8 + Math.random() * 2.8 : 1.1 + Math.random() * 2.6;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r,
          vy: (intensity === 'full' ? 0.38 : 0.24) + Math.random() * 0.55,
          vx: (Math.random() - 0.5) * 0.18,
          phase: Math.random() * Math.PI * 2,
          sway: 0.22 + Math.random() * 0.42,
          alpha: icy ? 0.42 + Math.random() * 0.42 : 0.35 + Math.random() * 0.48,
          icy,
        };
      });
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let lastTime = performance.now();
    let tick = 0;

    const render = (now: number) => {
      const dt = Math.min(40, now - lastTime) / 16.67;
      lastTime = now;
      tick += 0.012 * dt;

      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(tick + p.phase) * p.sway) * dt;

        if (p.y > height + 10) {
          p.y = -10;
          p.x = Math.random() * width;
        }
        if (p.x > width + 12) p.x = -12;
        if (p.x < -12) p.x = width + 12;

        if (p.icy) {
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.8);
          grad.addColorStop(0, `rgba(186, 230, 253, ${p.alpha})`);
          grad.addColorStop(0.5, `rgba(56, 189, 248, ${p.alpha * 0.38})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [intensity, scope]);

  if (intensity === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${
        scope === 'fixed' ? 'fixed inset-0 z-20' : 'absolute inset-0 z-10'
      } w-full h-full ${className}`}
    />
  );
}
