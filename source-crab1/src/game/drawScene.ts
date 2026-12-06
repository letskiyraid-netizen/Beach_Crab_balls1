import { drawBeachBall } from './drawBall';
import { BOX_H, BOX_W, POOL_PAD, POOL_TOP, TUBE, type Layout } from './layout';
import { TIERS } from './tiers';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Прямоугольник, в который вписана картинка бассейна (в игровых координатах). */
export function poolRect(L: Layout): Rect {
  const x = L.boxLeft - TUBE - POOL_PAD;
  const y = L.boxTop - POOL_TOP;
  return { x, y, w: BOX_W + TUBE * 2 + POOL_PAD * 2, h: L.boxBottom + TUBE + POOL_PAD - y };
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Путь борта в форме буквы «П»: левая стенка, дно, правая стенка. Верх открыт. */
function tubePath(ctx: Ctx, L: Layout): void {
  const half = TUBE / 2;
  const rc = TUBE;
  const x0 = L.boxLeft - half;
  const x1 = L.boxRight + half;
  const y0 = L.boxTop;
  const y1 = L.boxBottom + half;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0, y1 - rc);
  ctx.quadraticCurveTo(x0, y1, x0 + rc, y1);
  ctx.lineTo(x1 - rc, y1);
  ctx.quadraticCurveTo(x1, y1, x1, y1 - rc);
  ctx.lineTo(x1, y0);
}

/**
 * Бассейн статичен, поэтому рисуется один раз во внеэкранный холст
 * и дальше просто копируется на экран одним вызовом.
 */
export function renderPool(L: Layout): HTMLCanvasElement | null {
  const rect = poolRect(L);
  const s = Math.max(0.5, L.scale * L.dpr);

  const make = () => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(rect.w * s));
    c.height = Math.max(1, Math.ceil(rect.h * s));
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.translate(-rect.x, -rect.y);
    }
    return { c, ctx };
  };

  const base = make();
  const tube = make();
  if (!base.ctx || !tube.ctx) return null;
  const ctx = base.ctx;
  const tc = tube.ctx;
  const { boxLeft: ix0, boxRight: ix1, boxTop: iy0, boxBottom: iy1 } = L;

  /* ---------- слой борта ---------- */
  // круглые торцы: борт выглядит как надувной круг
  tc.lineCap = 'round';
  tc.lineJoin = 'round';
  tubePath(tc, L);
  tc.strokeStyle = 'rgba(18,58,105,0.5)';
  tc.lineWidth = TUBE + 4;
  tc.stroke();
  tubePath(tc, L);
  tc.strokeStyle = '#2b8fe0';
  tc.lineWidth = TUBE;
  tc.stroke();

  // Всё, что ниже, рисуется только поверх уже нарисованного борта.
  tc.globalCompositeOperation = 'source-atop';

  // белые полоски «спасательного круга»
  tc.save();
  tc.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  tc.rotate(Math.PI / 4);
  tc.fillStyle = 'rgba(255,255,255,0.85)';
  const span = rect.w + rect.h;
  for (let x = -span; x < span; x += 48) tc.fillRect(x, -span, 20, span * 2);
  tc.restore();

  // объём: темнее к внешнему краю и к низу
  let sh = tc.createLinearGradient(0, iy1, 0, iy1 + TUBE);
  sh.addColorStop(0, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(10,50,100,0.28)');
  tc.fillStyle = sh;
  tc.fillRect(ix0 - TUBE, iy1, BOX_W + TUBE * 2, TUBE);

  sh = tc.createLinearGradient(ix0 - TUBE, 0, ix0, 0);
  sh.addColorStop(0, 'rgba(255,255,255,0.14)');
  sh.addColorStop(1, 'rgba(10,50,100,0.22)');
  tc.fillStyle = sh;
  tc.fillRect(ix0 - TUBE, iy0, TUBE, BOX_H);

  sh = tc.createLinearGradient(ix1, 0, ix1 + TUBE, 0);
  sh.addColorStop(0, 'rgba(255,255,255,0.14)');
  sh.addColorStop(1, 'rgba(10,50,100,0.22)');
  tc.fillStyle = sh;
  tc.fillRect(ix1, iy0, TUBE, BOX_H);

  // блики
  tc.strokeStyle = 'rgba(255,255,255,0.5)';
  tc.lineWidth = 6;
  tc.lineCap = 'round';
  tc.beginPath();
  tc.moveTo(ix0 - TUBE + 8, iy0 + 18);
  tc.lineTo(ix0 - TUBE + 8, iy1 - 10);
  tc.stroke();
  tc.beginPath();
  tc.moveTo(ix1 + 8, iy0 + 18);
  tc.lineTo(ix1 + 8, iy1 - 10);
  tc.stroke();
  tc.beginPath();
  tc.moveTo(ix0 + 20, iy1 + 9);
  tc.lineTo(ix1 - 20, iy1 + 9);
  tc.stroke();

  // тёмная кромка у воды
  tc.strokeStyle = 'rgba(10,50,100,0.3)';
  tc.lineWidth = 4;
  tc.lineCap = 'butt';
  tc.beginPath();
  tc.moveTo(ix0, iy0);
  tc.lineTo(ix0, iy1);
  tc.lineTo(ix1, iy1);
  tc.lineTo(ix1, iy0);
  tc.stroke();
  tc.globalCompositeOperation = 'source-over';

  /* ---------- слой воды и тени ---------- */
  ctx.save();
  ctx.shadowColor = 'rgba(10,40,70,0.38)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#2b8fe0';
  rrect(ctx, ix0 - TUBE, iy0 + 12, BOX_W + TUBE * 2, BOX_H + TUBE - 12, TUBE);
  ctx.fill();
  ctx.restore();

  const g = ctx.createLinearGradient(0, iy0, 0, iy1);
  g.addColorStop(0, '#e9fafa');
  g.addColorStop(1, '#a4dbe9');
  ctx.fillStyle = g;
  ctx.fillRect(ix0, iy0, BOX_W, BOX_H);

  // светлые «блики на воде»
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  for (let i = 0; i < 8; i++) {
    const cx = ix0 + 40 + ((i * 137) % (BOX_W - 80));
    const cy = iy0 + 50 + ((i * 211) % (BOX_H - 100));
    ctx.beginPath();
    ctx.ellipse(cx, cy, 26 + (i % 3) * 10, 9 + (i % 2) * 6, 0.3 * i, 0, TAU);
    ctx.fill();
  }

  // тень от стенок внутрь бассейна
  let inner = ctx.createLinearGradient(ix0, 0, ix0 + 22, 0);
  inner.addColorStop(0, 'rgba(0,50,80,0.22)');
  inner.addColorStop(1, 'rgba(0,50,80,0)');
  ctx.fillStyle = inner;
  ctx.fillRect(ix0, iy0, 22, BOX_H);

  inner = ctx.createLinearGradient(ix1 - 22, 0, ix1, 0);
  inner.addColorStop(0, 'rgba(0,50,80,0)');
  inner.addColorStop(1, 'rgba(0,50,80,0.22)');
  ctx.fillStyle = inner;
  ctx.fillRect(ix1 - 22, iy0, 22, BOX_H);

  inner = ctx.createLinearGradient(0, iy1 - 26, 0, iy1);
  inner.addColorStop(0, 'rgba(0,50,80,0)');
  inner.addColorStop(1, 'rgba(0,50,80,0.26)');
  ctx.fillStyle = inner;
  ctx.fillRect(ix0, iy1 - 26, BOX_W, 26);

  ctx.drawImage(tube.c, rect.x, rect.y, rect.w, rect.h);
  return base.c;
}

/* ---------- украшения ---------- */

function cloud(ctx: Ctx, x: number, y: number, s: number): void {
  const parts: Array<[number, number, number]> = [
    [0, 0, 16],
    [20, -9, 22],
    [46, -2, 17],
    [24, 6, 18],
  ];
  ctx.save();
  ctx.beginPath();
  for (const [dx, dy, r] of parts) {
    ctx.moveTo(x + (dx + r) * s, y + dy * s);
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  // тень снизу, чтобы облако отличалось от белой чайки
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(x + 24 * s, y + 21 * s, 36 * s, 9 * s, 0, 0, TAU);
  ctx.fillStyle = 'rgba(150,193,224,0.6)';
  ctx.fill();
  ctx.restore();
}

function starfish(ctx: Ctx, x: number, y: number, r: number, color: string): void {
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
  ctx.lineWidth = r * 0.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, Math.max(0.8, r * 0.1), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function shell(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI, TAU);
  ctx.closePath();
  ctx.fillStyle = '#fff4e3';
  ctx.fill();
  ctx.strokeStyle = '#dcb486';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 1; i < 5; i++) {
    const a = Math.PI + (i * Math.PI) / 5;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.stroke();
  ctx.restore();
}

function umbrella(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  const cy = y - r * 1.45;
  ctx.strokeStyle = '#b98a5a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, cy);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.arc(x, cy, r, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#ff6b57' : '#fff6e8';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, cy, r, Math.PI, TAU);
  ctx.strokeStyle = '#c94b39';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, cy - r, 3.5, 0, TAU);
  ctx.fillStyle = '#c94b39';
  ctx.fill();
  ctx.restore();
}

function towel(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12);
  rrect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fillStyle = '#3fb3c9';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = -2; i <= 2; i++) ctx.fillRect(-w / 2, i * h * 0.4 - 3, w, 6);
  ctx.restore();
  ctx.restore();
}

function boat(ctx: Ctx, x: number, y: number, t: number): void {
  const yy = y + Math.sin(t * 0.002) * 1.5;
  ctx.strokeStyle = '#8a6a4a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, yy);
  ctx.lineTo(x, yy - 22);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 1, yy - 21);
  ctx.lineTo(x + 15, yy - 3);
  ctx.lineTo(x + 1, yy - 3);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 15, yy);
  ctx.lineTo(x + 15, yy);
  ctx.lineTo(x + 10, yy + 6);
  ctx.lineTo(x - 10, yy + 6);
  ctx.closePath();
  ctx.fillStyle = '#ff6b57';
  ctx.fill();
}

/** Пляжный фон: небо, солнце, облака, море, песок. Рисуется каждый кадр. */
export function drawBackground(ctx: Ctx, L: Layout, t: number): void {
  const { W, H } = L;
  const hz = L.boxTop + 70;
  const sy = L.boxBottom - 40;

  ctx.fillStyle = '#3fa6e3';
  ctx.fillRect(-30, -30, W + 60, H + 60);

  // небо
  let g = ctx.createLinearGradient(0, 0, 0, hz);
  g.addColorStop(0, '#3fa6e3');
  g.addColorStop(1, '#d6f1fb');
  ctx.fillStyle = g;
  ctx.fillRect(-30, -30, W + 60, hz + 30);

  // солнце
  const sunX = W * 0.16;
  const sunY = 205;
  const sr = 40;
  const glow = ctx.createRadialGradient(sunX, sunY, sr * 0.5, sunX, sunY, sr * 3.6);
  glow.addColorStop(0, 'rgba(255,244,190,0.6)');
  glow.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sr * 3.6, sunY - sr * 3.6, sr * 7.2, sr * 7.2);
  const disc = ctx.createRadialGradient(sunX - 10, sunY - 10, 4, sunX, sunY, sr);
  disc.addColorStop(0, '#fff8d0');
  disc.addColorStop(1, '#ffd75a');
  ctx.beginPath();
  ctx.arc(sunX, sunY, sr, 0, TAU);
  ctx.fillStyle = disc;
  ctx.fill();

  // облака
  const drift = (speed: number, offset: number) => ((t * speed + offset) % (W + 320)) - 160;
  cloud(ctx, drift(0.012, 60), 170, 1);
  cloud(ctx, drift(0.008, W * 0.55), 150, 0.8);
  if (W > 760) cloud(ctx, drift(0.01, W * 0.8), 135, 1.15);
  cloud(ctx, drift(0.016, W * 0.3), 262, 0.62);

  // море
  g = ctx.createLinearGradient(0, hz, 0, sy);
  g.addColorStop(0, '#199cc4');
  g.addColorStop(1, '#62d2de');
  ctx.fillStyle = g;
  ctx.fillRect(-30, hz, W + 60, sy - hz);

  // дымка у горизонта
  const haze = ctx.createLinearGradient(0, hz - 2, 0, hz + 24);
  haze.addColorStop(0, 'rgba(255,255,255,0.4)');
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(-30, hz - 2, W + 60, 26);

  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const y = hz + 16 + i * 22;
    ctx.strokeStyle = `rgba(255,255,255,${0.34 - i * 0.08})`;
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 9) {
      const yy = y + Math.sin(x * 0.03 + t * 0.0018 + i * 1.9) * 2.6;
      if (x === -20) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // короткие «барашки» на воде — оживляют большие пустые участки моря
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineCap = 'round';
  const seaH = Math.max(10, sy - hz - 46);
  for (let i = 0; i < 18; i++) {
    const x = ((i * 173.3) % (W + 60)) - 30;
    const y = hz + 34 + ((i * 97.7) % seaH);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 9, y - 3, x + 18, y);
    ctx.quadraticCurveTo(x + 27, y + 3, x + 36, y);
    ctx.stroke();
  }

  boat(ctx, W / 2 + Math.sin(t * 0.00006) * W * 0.46, hz + 20, t);

  // песок
  g = ctx.createLinearGradient(0, sy, 0, H);
  g.addColorStop(0, '#f8e6ba');
  g.addColorStop(1, '#eccf96');
  ctx.fillStyle = g;
  ctx.fillRect(-30, sy, W + 60, H - sy + 30);
  ctx.fillStyle = 'rgba(196,160,105,0.35)';
  ctx.fillRect(-30, sy, W + 60, 7);

  // пена у кромки
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  for (let x = -20; x <= W + 20; x += 10) {
    const yy = sy + 3 + Math.sin(x * 0.045 + t * 0.0022) * 2.4;
    if (x === -20) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.lineTo(W + 20, sy - 7);
  ctx.lineTo(-20, sy - 7);
  ctx.closePath();
  ctx.fill();

  // песчинки
  ctx.fillStyle = 'rgba(190,150,95,0.3)';
  const depth = Math.max(1, H - sy - 14);
  for (let i = 0; i < 60; i++) {
    const x = (i * 97.3) % (W + 20);
    const y = sy + 12 + ((i * 53.7) % depth);
    ctx.fillRect(x, y, 2.2, 2.2);
  }

  // украшения по бокам — только если там есть место
  const left = L.boxLeft - TUBE;
  const right = W - (L.boxRight + TUBE);
  if (left > 170) {
    const ux = L.boxLeft - TUBE - 130;
    umbrella(ctx, ux, sy + 88, 50);
    drawBeachBall(ctx, ux + 56, sy + 70, 17, 0.5, TIERS[2]);
    starfish(ctx, ux - 62, sy + 80, 9, '#ff8a65');
  }
  if (right > 170) {
    const tx = L.boxRight + TUBE + 120;
    towel(ctx, tx, sy + 50, 84, 54);
    shell(ctx, tx + 66, sy + 84, 8);
    starfish(ctx, tx - 72, sy + 82, 8, '#ffb08a');
  }

  // ракушки и звёзды на широкой полоске песка под бассейном
  const sandMid = L.boxBottom + TUBE + 28;
  starfish(ctx, L.boxLeft + 26, sandMid, 8, '#ff8a65');
  shell(ctx, L.boxRight - 30, sandMid + 4, 7);
  starfish(ctx, L.boxLeft + 64, H - 14, 7, '#ffb08a');
  shell(ctx, L.boxLeft + 132, H - 13, 6.5);
  shell(ctx, L.boxRight - 146, H - 13, 6);
  starfish(ctx, L.boxRight - 66, H - 14, 7.5, '#ff8a65');
}

/** Красная линия над бассейном. danger (0…1) — насколько близок проигрыш. */
export function drawDangerLine(ctx: Ctx, L: Layout, danger: number, t: number): void {
  const hot = danger > 0;
  ctx.save();
  ctx.beginPath();
  ctx.setLineDash(hot ? [] : [10, 8]);
  ctx.lineDashOffset = -t * 0.02;
  ctx.lineWidth = hot ? 3 : 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = hot
    ? `rgba(255,70,55,${0.55 + 0.45 * Math.sin(t * 0.012)})`
    : 'rgba(255,107,87,0.5)';
  ctx.moveTo(L.boxLeft + 6, L.lineY);
  ctx.lineTo(L.boxRight - 6, L.lineY);
  ctx.stroke();
  ctx.restore();
}
