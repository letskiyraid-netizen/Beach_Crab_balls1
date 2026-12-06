import { useEffect, useRef } from 'react';
import { drawBeachBall } from '../game/drawBall';
import { drawCrab, drawGull } from '../game/drawCritters';
import { TIERS } from '../game/tiers';

export type SceneKind = 'dream' | 'wind' | 'gull' | 'rainbow';

const TAU = Math.PI * 2;
const W = 440;
const H = 196;

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = '#fffbe0') {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.28;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function softCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, tint = 'rgba(255,255,255,0.92)') {
  const parts: Array<[number, number, number]> = [
    [0, 0, 15],
    [18, -8, 20],
    [42, -2, 16],
    [22, 5, 16],
  ];
  ctx.fillStyle = tint;
  ctx.beginPath();
  for (const [dx, dy, r] of parts) {
    ctx.moveTo(x + (dx + r) * s, y + dy * s);
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU);
  }
  ctx.fill();
}

function sandAndFoam(ctx: CanvasRenderingContext2D, sy: number, warm = false) {
  const g = ctx.createLinearGradient(0, sy, 0, H);
  g.addColorStop(0, warm ? '#f7d5a8' : '#f8e6ba');
  g.addColorStop(1, warm ? '#e5b782' : '#eccf96');
  ctx.fillStyle = g;
  ctx.fillRect(0, sy, W, H - sy);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.beginPath();
  for (let x = 0; x <= W; x += 10) {
    const yy = sy + 2 + Math.sin(x * 0.05) * 2.2;
    if (x === 0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.lineTo(W, sy - 5);
  ctx.lineTo(0, sy - 5);
  ctx.closePath();
  ctx.fill();
}

function miniStarfish(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.48;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.45;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Сцена 1: золотой закат после шторма, огромный Радужный мяч у прибоя и восхищённый крабик. */
function drawDreamScene(ctx: CanvasRenderingContext2D) {
  const hz = 108;
  const sy = 152;

  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#ff8d76');
  sky.addColorStop(0.55, '#ffc288');
  sky.addColorStop(1, '#fff0c4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, hz);

  // закатное солнце
  const sunGlow = ctx.createRadialGradient(92, hz, 8, 92, hz, 88);
  sunGlow.addColorStop(0, 'rgba(255,248,200,0.85)');
  sunGlow.addColorStop(1, 'rgba(255,248,200,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 200, hz + 10);
  ctx.beginPath();
  ctx.arc(92, hz + 4, 30, Math.PI, TAU);
  ctx.fillStyle = '#fff5c0';
  ctx.fill();

  softCloud(ctx, 36, 36, 0.85, 'rgba(255,235,220,0.85)');
  softCloud(ctx, 300, 30, 0.95, 'rgba(255,235,220,0.8)');

  // море с тёплой дорожкой света
  const sea = ctx.createLinearGradient(0, hz, 0, sy);
  sea.addColorStop(0, '#2a8ab8');
  sea.addColorStop(1, '#6ad0d8');
  ctx.fillStyle = sea;
  ctx.fillRect(0, hz, W, sy - hz);

  ctx.fillStyle = 'rgba(255,236,180,0.45)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(92, hz + 8 + i * 8, 26 - i * 3, 2.4, 0, 0, TAU);
    ctx.fill();
  }

  sandAndFoam(ctx, sy, true);
  miniStarfish(ctx, 56, 176, 7, '#ff7d5e');

  // сияние вокруг Радужного мяча
  const bx = 286;
  const by = 112;
  const aura = ctx.createRadialGradient(bx, by, 30, bx, by, 92);
  aura.addColorStop(0, 'rgba(255,245,180,0.75)');
  aura.addColorStop(1, 'rgba(255,245,180,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(bx - 95, by - 95, 190, 190);

  drawBeachBall(ctx, bx, by, 56, -0.25, TIERS[10], 1, 1, 0.42, -0.18);

  sparkle(ctx, bx - 68, by - 36, 8);
  sparkle(ctx, bx + 68, by - 26, 7);
  sparkle(ctx, bx + 54, by + 38, 6);

  // крабик смотрит на великана, подняв клешни от восторга
  ctx.save();
  ctx.translate(142, 170);
  ctx.scale(1.22, 1.22);
  drawCrab(ctx, 0, 0, 200, 1);
  ctx.restore();

  // маленькое сердечко-восторг над крабиком
  ctx.save();
  ctx.translate(142, 126);
  ctx.fillStyle = '#ff5c77';
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-9, -3, -10, -11, -4, -11);
  ctx.bezierCurveTo(-1, -11, 0, -8, 0, -7);
  ctx.bezierCurveTo(0, -8, 1, -11, 4, -11);
  ctx.bezierCurveTo(10, -11, 9, -3, 0, 5);
  ctx.fill();
  ctx.restore();
}

/** Сцена 2: утренний бриз уносит мяч за горизонт к паруснику, крабик провожает его с берега. */
function drawWindScene(ctx: CanvasRenderingContext2D) {
  const hz = 104;
  const sy = 152;

  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#49aee8');
  sky.addColorStop(1, '#dff4fc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, hz);

  softCloud(ctx, 250, 28, 0.9);
  softCloud(ctx, 54, 42, 0.7);

  // завитки морского бриза
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  const gusts: Array<[number, number, number]> = [
    [60, 68, 130],
    [110, 84, 150],
    [160, 54, 120],
  ];
  for (const [gx, gy, len] of gusts) {
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.bezierCurveTo(gx + len * 0.4, gy - 10, gx + len * 0.7, gy + 8, gx + len, gy - 4);
    ctx.arc(gx + len, gy - 11, 7, Math.PI / 2, -Math.PI * 0.8, true);
    ctx.stroke();
  }
  ctx.restore();

  // море
  const sea = ctx.createLinearGradient(0, hz, 0, sy);
  sea.addColorStop(0, '#1b9ac2');
  sea.addColorStop(1, '#68d5e0');
  ctx.fillStyle = sea;
  ctx.fillRect(0, hz, W, sy - hz);

  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) {
    const y = hz + 12 + i * 12;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 10) {
      const yy = y + Math.sin(x * 0.04 + i * 1.6) * 2;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // парусник у горизонта
  const bx = 312;
  const by = hz + 4;
  ctx.strokeStyle = '#8a6a4a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx, by - 22);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(bx + 1, by - 21);
  ctx.lineTo(bx + 15, by - 3);
  ctx.lineTo(bx + 1, by - 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff6b57';
  ctx.beginPath();
  ctx.moveTo(bx - 14, by);
  ctx.lineTo(bx + 14, by);
  ctx.lineTo(bx + 9, by + 5);
  ctx.lineTo(bx - 9, by + 5);
  ctx.closePath();
  ctx.fill();

  // уплывающий вдаль Радужный мяч
  drawBeachBall(ctx, 366, hz + 16, 16, 0.7, TIERS[10], 0.95, 1, 0.8, -0.2);

  // пунктирный след по воде
  ctx.save();
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(190, sy - 6);
  ctx.quadraticCurveTo(270, hz + 34, 346, hz + 20);
  ctx.stroke();
  ctx.restore();

  sandAndFoam(ctx, sy);
  miniStarfish(ctx, 372, 176, 7, '#ff9a76');

  ctx.save();
  ctx.translate(124, 171);
  ctx.scale(1.18, 1.18);
  drawCrab(ctx, 0, 0, 0, 0.25);
  ctx.restore();
}

/** Сцена 3: чайка Марта бросает мячи в надувной бассейн, два мяча сливаются с искрами. */
function drawGullScene(ctx: CanvasRenderingContext2D) {
  const hz = 108;
  const sy = 156;

  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#3fa6e3');
  sky.addColorStop(1, '#d8f2fc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, hz);

  softCloud(ctx, 34, 34, 0.8);
  softCloud(ctx, 332, 40, 0.75);

  const sea = ctx.createLinearGradient(0, hz, 0, sy);
  sea.addColorStop(0, '#199cc4');
  sea.addColorStop(1, '#62d2de');
  ctx.fillStyle = sea;
  ctx.fillRect(0, hz, W, sy - hz);

  sandAndFoam(ctx, sy);

  // мини-бассейн по центру
  const px0 = 132;
  const px1 = 328;
  const py0 = 86;
  const py1 = 166;
  const tube = 16;

  const water = ctx.createLinearGradient(0, py0, 0, py1);
  water.addColorStop(0, '#e9fafa');
  water.addColorStop(1, '#a4dbe9');
  ctx.fillStyle = water;
  ctx.fillRect(px0, py0, px1 - px0, py1 - py0);

  // борт бассейна с белыми полосками
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(px0 - tube / 2, py0);
  ctx.lineTo(px0 - tube / 2, py1);
  ctx.lineTo(px1 + tube / 2, py1);
  ctx.lineTo(px1 + tube / 2, py0);
  ctx.strokeStyle = 'rgba(18,58,105,0.4)';
  ctx.lineWidth = tube + 3;
  ctx.stroke();
  ctx.strokeStyle = '#2b8fe0';
  ctx.lineWidth = tube;
  ctx.stroke();
  ctx.restore();

  // вспышка слияния в бассейне
  const mx = 228;
  const my = 136;
  const flash = ctx.createRadialGradient(mx, my, 4, mx, my, 42);
  flash.addColorStop(0, 'rgba(255,244,170,0.95)');
  flash.addColorStop(1, 'rgba(255,244,170,0)');
  ctx.fillStyle = flash;
  ctx.fillRect(mx - 45, my - 45, 90, 90);

  drawBeachBall(ctx, mx - 22, my + 6, 18, 0.3, TIERS[0], 1, 1, 0.3, -0.1);
  drawBeachBall(ctx, mx + 22, my + 6, 18, -0.35, TIERS[0], 1, 1, -0.25, -0.1);
  drawBeachBall(ctx, mx, my - 18, 24, -0.15, TIERS[1], 1, 1, 0.4, -0.15);
  sparkle(ctx, mx - 32, my - 22, 6, '#ffe26a');
  sparkle(ctx, mx + 34, my - 18, 7, '#ffe26a');

  // чайка Марта сверху с мячиком в лапках
  drawBeachBall(ctx, 188, 60, 15, 0.1, TIERS[2], 1, 1, 0.35, -0.1);
  drawGull(ctx, 188, 26, 120, 0, true);

  // довольный крабик слева у бассейна
  ctx.save();
  ctx.translate(76, 174);
  ctx.scale(1.12, 1.12);
  drawCrab(ctx, 0, 0, 160, 0.9);
  ctx.restore();
}

/** Сцена 4: большая радуга над пляжем, заветный Радужный мяч и счастливый крабик рядом с друзьями-мячами. */
function drawRainbowScene(ctx: CanvasRenderingContext2D) {
  const hz = 114;
  const sy = 152;

  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#3da5e6');
  sky.addColorStop(1, '#e6f7fd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, hz);

  // большая мягкая радуга дугой
  const rainbowColors = ['#ff5a5a', '#ffa63a', '#ffe23f', '#5fd35a', '#3fa9f5', '#9b5de5'];
  ctx.save();
  ctx.globalAlpha = 0.48;
  ctx.lineWidth = 7;
  rainbowColors.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(W / 2, hz + 28, 168 - i * 7, Math.PI, TAU);
    ctx.strokeStyle = c;
    ctx.stroke();
  });
  ctx.restore();

  softCloud(ctx, 30, 88, 0.78);
  softCloud(ctx, 344, 86, 0.82);

  const sea = ctx.createLinearGradient(0, hz, 0, sy);
  sea.addColorStop(0, '#1d9ec6');
  sea.addColorStop(1, '#6dd7e2');
  ctx.fillStyle = sea;
  ctx.fillRect(0, hz, W, sy - hz);

  sandAndFoam(ctx, sy);

  // компания разноцветных мячей вокруг великана
  drawBeachBall(ctx, 84, 146, 22, -0.4, TIERS[4], 1, 1, 0.5, -0.1);
  drawBeachBall(ctx, 356, 144, 25, 0.35, TIERS[7], 1, 1, -0.4, -0.12);
  drawBeachBall(ctx, 130, 156, 16, 0.2, TIERS[2], 1, 1, 0.2, -0.1);
  drawBeachBall(ctx, 314, 158, 15, -0.2, TIERS[0], 1, 1, 0.3, -0.1);

  // главный герой — огромный Радужный мяч
  const glow = ctx.createRadialGradient(224, 108, 24, 224, 108, 86);
  glow.addColorStop(0, 'rgba(255,244,175,0.8)');
  glow.addColorStop(1, 'rgba(255,244,175,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(134, 18, 180, 180);

  drawBeachBall(ctx, 224, 110, 54, -0.2, TIERS[10], 1, 1, 0.32, -0.16);
  sparkle(ctx, 156, 66, 7);
  sparkle(ctx, 292, 62, 8);
  sparkle(ctx, 274, 34, 5);

  // счастливый крабик на первом плане
  ctx.save();
  ctx.translate(224, 177);
  ctx.scale(1.22, 1.22);
  drawCrab(ctx, 0, 0, 90, 1);
  ctx.restore();
}

export default function StoryScene({ kind }: { kind: SceneKind }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (kind === 'dream') drawDreamScene(ctx);
    else if (kind === 'wind') drawWindScene(ctx);
    else if (kind === 'gull') drawGullScene(ctx);
    else drawRainbowScene(ctx);
  }, [kind]);

  return (
    <canvas
      ref={ref}
      className="w-full rounded-2xl border border-[#f0dfc0] shadow-[0_6px_18px_rgba(25,65,95,0.12)]"
      style={{ aspectRatio: `${W} / ${H}` }}
      aria-hidden="true"
    />
  );
}
