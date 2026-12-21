import { useEffect, useRef } from 'react';
import type { AccentKey, ThemeMode } from '../types/domino';

interface VictoryBurstProps {
  accentKey: AccentKey;
  theme: ThemeMode;
  isZapato: boolean;
}

const DARK_ACCENTS: Record<AccentKey, string> = {
  sapphire: '#7DB8FF',
  champagne: '#F0C37A',
  jade: '#6EE7B7',
  rose: '#F0A6CA',
};

const LIGHT_ACCENTS: Record<AccentKey, string> = {
  sapphire: '#2563EB',
  champagne: '#B86E08',
  jade: '#059669',
  rose: '#BE185D',
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  length: number;
  width: number;
  color: string;
  alpha: number;
  kind: 'shard' | 'mote';
  shimmerPhase: number;
  shimmerSpeed: number;
  life: number;
  maxLife: number;
}

interface Ripple {
  delay: number;
  duration: number;
  maxRadius: number;
  color: string;
}

const TOTAL_DURATION_MS = 2650;

export function VictoryBurst({
  accentKey,
  theme,
  isZapato,
}: VictoryBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width * 0.5;
    const cy = height * 0.48;

    const accent =
      theme === 'light' ? LIGHT_ACCENTS[accentKey] : DARK_ACCENTS[accentKey];
    const palette =
      theme === 'light'
        ? [accent, accent, '#64748B', '#FFFFFF']
        : [accent, accent, '#F5F7FA', '#CBD5E1'];

    const particleCount = isZapato ? 46 : 34;
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => {
      const baseAngle = (Math.PI * 2 * i) / particleCount;
      const angle = baseAngle + (Math.random() - 0.5) * 0.42;
      const speed = 2.2 + Math.random() * (isZapato ? 5.6 : 4.8);
      const startRadius = 24 + Math.random() * 32;
      const isShard = i % 3 !== 0;

      return {
        x: cx + Math.cos(angle) * startRadius * 1.12,
        y: cy + Math.sin(angle) * startRadius * 0.9,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.65,
        rotation: angle + (Math.random() - 0.5) * 1.2,
        vRot: (Math.random() - 0.5) * 0.085,
        length: isShard ? 5 + Math.random() * 6 : 1.4 + Math.random() * 1.1,
        width: isShard ? 1.5 + Math.random() * 1.2 : 1.4 + Math.random() * 1.1,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: isShard
          ? theme === 'light'
            ? 0.58
            : 0.72
          : theme === 'light'
            ? 0.45
            : 0.65,
        kind: isShard ? 'shard' : 'mote',
        shimmerPhase: Math.random() * Math.PI * 2,
        shimmerSpeed: 0.06 + Math.random() * 0.07,
        life: 0,
        maxLife: 1350 + Math.random() * 1050,
      };
    });

    const maxRipple = Math.min(width, height) * (isZapato ? 0.62 : 0.54);
    const ripples: Ripple[] = isZapato
      ? [
          { delay: 0, duration: 920, maxRadius: maxRipple * 0.78, color: accent },
          {
            delay: 140,
            duration: 1050,
            maxRadius: maxRipple,
            color: theme === 'light' ? '#64748B' : '#F5F7FA',
          },
          { delay: 290, duration: 1120, maxRadius: maxRipple * 1.12, color: accent },
        ]
      : [
          { delay: 0, duration: 940, maxRadius: maxRipple * 0.85, color: accent },
          {
            delay: 160,
            duration: 1060,
            maxRadius: maxRipple,
            color: theme === 'light' ? '#64748B' : '#F5F7FA',
          },
        ];

    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      // 1. Concentric refraction ripples
      for (const ripple of ripples) {
        const local = elapsed - ripple.delay;
        if (local < 0 || local > ripple.duration) continue;
        const t = local / ripple.duration;
        const ease = 1 - Math.pow(1 - t, 3);
        const radius = 36 + ease * ripple.maxRadius;
        const baseAlpha = theme === 'light' ? 0.3 : 0.42;
        const opacity = (1 - t) * baseAlpha;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = ripple.color;
        ctx.globalAlpha = opacity;
        ctx.lineWidth = 1.4 - t * 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Minimal crystal filaments & luminous dust motes
      for (const p of particles) {
        p.life = elapsed;
        if (p.life > p.maxLife) continue;

        p.vx *= 0.952;
        p.vy = p.vy * 0.952 + 0.035;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.shimmerPhase += p.shimmerSpeed;

        const fadeIn = Math.min(1, elapsed / 120);
        const fadeStart = p.maxLife * 0.48;
        const fadeOut =
          elapsed < fadeStart
            ? 1
            : Math.max(0, 1 - (elapsed - fadeStart) / (p.maxLife - fadeStart));
        const shimmer = 0.62 + 0.38 * Math.sin(p.shimmerPhase);
        const opacity = p.alpha * fadeIn * fadeOut * shimmer;
        if (opacity <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.kind === 'shard') {
          const hw = p.length / 2;
          const hh = p.width / 2;
          ctx.beginPath();
          ctx.moveTo(-hw, 0);
          ctx.lineTo(0, -hh);
          ctx.lineTo(hw, 0);
          ctx.lineTo(0, hh);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.width, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (elapsed < TOTAL_DURATION_MS) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [accentKey, theme, isZapato]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
