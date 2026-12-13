import { useEffect, useRef } from 'react';
import { drawBeachBall, drawChain } from '../game/drawBall';
import { tierOf } from '../game/tiers';

interface BallCanvasProps {
  tier: number;
  size: number;
  angle?: number;
  className?: string;
}

/** Один мяч в интерфейсе — рисуется той же функцией, что и в игре. */
export function BallCanvas({ tier, size, angle = -0.4, className }: BallCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawBeachBall(ctx, size / 2, size / 2, size * 0.38, angle, tierOf(tier));
  }, [tier, size, angle]);

  return (
    <canvas
      ref={ref}
      className={className}
      style={{ width: size, height: size, flexShrink: 0 }}
      aria-hidden="true"
    />
  );
}

interface TierChainProps {
  maxTier: number;
  height: number;
  className?: string;
}

/** Цепочка эволюции: все уровни от маленького к большому. */
export function TierChain({ maxTier, height, className }: TierChainProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const render = () => {
      const w = Math.max(120, Math.round(c.clientWidth || 300));
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      c.width = Math.round(w * dpr);
      c.height = Math.round(height * dpr);
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, height);
      drawChain(ctx, w, height, maxTier);
    };
    render();
    window.addEventListener('resize', render);
    return () => window.removeEventListener('resize', render);
  }, [maxTier, height]);

  return (
    <canvas
      ref={ref}
      className={className}
      style={{ width: '100%', height, display: 'block' }}
      aria-hidden="true"
    />
  );
}
