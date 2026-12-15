import { TIERS, type Tier } from './tiers';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
/** Ширина одной дольки: 60 градусов. */
const SEC = Math.PI / 3;
/** Разбиение поверхности для проекции: 6 долек × 14 широт × 2 меридиана. */
const LAT_SEGMENTS = 14;
const LON_SEGMENTS = 2;
/** Угол шва между дольками. */
const SEAM = 0.013;

type Vec3 = { x: number; y: number; z: number };

interface BaseCell {
  p0: Vec3;
  p1: Vec3;
  p2: Vec3;
  p3: Vec3;
  color: string;
}

// Геометрия долек не меняется от кадра к кадру: кэшируем её отдельно для каждого уровня.
const geometryCache = new WeakMap<Tier, Map<number, BaseCell[]>>();
const MAX_CELLS = 6 * LAT_SEGMENTS * LON_SEGMENTS;
// drawBeachBall вызывается последовательно; общие scratch-буферы исключают
// сотни краткоживущих объектов на каждый мяч и каждый кадр.
const renderXs = new Float64Array(MAX_CELLS * 4);
const renderYs = new Float64Array(MAX_CELLS * 4);
const renderZs = new Float64Array(MAX_CELLS);
const renderOrder: number[] = [];
const renderSource: number[] = [];

function getBaseCells(tier: Tier, segments: number): BaseCell[] {
  let variants = geometryCache.get(tier);
  if (!variants) {
    variants = new Map<number, BaseCell[]>();
    geometryCache.set(tier, variants);
  }
  const cached = variants.get(segments);
  if (cached) return cached;

  const cells: BaseCell[] = [];
  for (let gore = 0; gore < 6; gore++) {
    const lon0 = tier.phase + gore * SEC + SEAM;
    const lon1 = tier.phase + (gore + 1) * SEC - SEAM;
    const color = tier.panels[gore];
    for (let iy = 0; iy < segments; iy++) {
      const lat0 = clampLat(-HALF + (iy / segments) * Math.PI);
      const lat1 = clampLat(-HALF + ((iy + 1) / segments) * Math.PI);
      for (let ix = 0; ix < LON_SEGMENTS; ix++) {
        const a0 = lon0 + ((lon1 - lon0) * ix) / LON_SEGMENTS;
        const a1 = lon0 + ((lon1 - lon0) * (ix + 1)) / LON_SEGMENTS;
        const epsLat = 0.018;
        const epsLon = 0.008;
        cells.push({
          p0: spherePoint(clampLat(lat0 - epsLat), a0 - epsLon),
          p1: spherePoint(clampLat(lat0 - epsLat), a1 + epsLon),
          p2: spherePoint(clampLat(lat1 + epsLat), a1 + epsLon),
          p3: spherePoint(clampLat(lat1 + epsLat), a0 - epsLon),
          color,
        });
      }
    }
  }
  variants.set(segments, cells);
  return cells;
}

const clampLat = (v: number) => Math.max(-HALF, Math.min(HALF, v));

/** Точка на сфере: широта lat, долгота lon. */
function spherePoint(lat: number, lon: number): Vec3 {
  const c = Math.cos(lat);
  return { x: c * Math.sin(lon), y: Math.sin(lat), z: c * Math.cos(lon) };
}

/**
 * Поворот точки: yaw (вертикальная ось) → pitch (горизонтальная ось) → roll (ось экрана).
 * Именно yaw и pitch дают движение «в глубину», которого не было у плоского диска.
 */
function rotatePoint(p: Vec3, cy: number, sy: number, cp: number, sp: number, cr: number, sr: number): Vec3 {
  // yaw вокруг Y
  const x1 = cy * p.x + sy * p.z;
  const y1 = p.y;
  const z1 = -sy * p.x + cy * p.z;
  // pitch вокруг X
  const x2 = x1;
  const y2 = cp * y1 - sp * z1;
  const z2 = sp * y1 + cp * z1;
  // roll вокруг Z
  return {
    x: cr * x2 - sr * y2,
    y: sr * x2 + cr * y2,
    z: z2,
  };
}

/** Поворачивает вершину и сразу записывает экранные координаты без создания Vec3. */
function rotateAndStore(
  p: Vec3,
  cy: number, sy: number,
  cp: number, sp: number,
  cr: number, sr: number,
  radius: number,
  offset: number,
): number {
  const x1 = cy * p.x + sy * p.z;
  const y1 = p.y;
  const z1 = -sy * p.x + cy * p.z;
  const y2 = cp * y1 - sp * z1;
  const z2 = sp * y1 + cp * z1;
  const x = cr * x1 - sr * y2;
  const y = sr * x1 + cr * y2;
  renderXs[offset] = x * radius;
  renderYs[offset] = y * radius;
  return z2;
}


/**
 * Рисует пляжный мяч как настоящую сферу.
 *
 * Поверхность разбита на маленькие ячейки. Каждая ячейка проектируется на экран,
 * сортируется по глубине и закрашивается цветом своей дольки. Поэтому при вращении
 * дольки не просто крутятся диском, а приближаются, удаляются и меняют форму.
 * Свет и блик остаются на месте — это окончательно выдаёт объём.
 *
 * angle — физический угол качения из matter-js.
 * yaw/pitch — дополнительный объёмный наклон, который обновляется от скорости мяча.
 */
export function drawBeachBall(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angle: number,
  tier: Tier,
  alpha = 1,
  scale = 1,
  yaw = 0.35,
  pitch = -0.12,
  detailSegments = LAT_SEGMENTS,
): void {
  if (r < 0.5) return;
  const s = Math.max(0.05, scale);
  const cyaw = Math.cos(yaw);
  const syaw = Math.sin(yaw);
  const cpitch = Math.cos(pitch);
  const spitch = Math.sin(pitch);
  const croll = Math.cos(angle);
  const sroll = Math.sin(angle);

  const project = (point: Vec3): Vec3 => {
    const p = rotatePoint(point, cyaw, syaw, cpitch, spitch, croll, sroll);
    // Без зеркалирования по вертикали: ось Y экрана направлена вниз, как в canvas,
    // поэтому положительный угол тела рисуется по часовой — туда же, куда толкает трение.
    return { x: p.x * r, y: p.y * r, z: p.z };
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);

  // мягкая тень под мячом
  ctx.beginPath();
  ctx.arc(1, r * 0.1 + 2, r, 0, TAU);
  ctx.fillStyle = 'rgba(10,40,70,0.16)';
  ctx.fill();

  ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();

  // Тёмная подложка видна в узких швах между дольками.
  ctx.fillStyle = 'rgba(35,45,70,0.55)';
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Переиспользуем буферы между вызовами: каждый мяч больше не создаёт
  // сотни временных объектов и массивов на каждом кадре.
  const segments = Math.max(6, Math.min(LAT_SEGMENTS, Math.round(detailSegments)));
  const baseCells = getBaseCells(tier, segments);
  const cellCount = baseCells.length;
  renderOrder.length = 0;
  renderSource.length = 0;
  let visible = 0;
  for (let i = 0; i < cellCount; i++) {
    const base = baseCells[i];
    const k = visible * 4;
    const z0 = rotateAndStore(base.p0, cyaw, syaw, cpitch, spitch, croll, sroll, r, k);
    const z1 = rotateAndStore(base.p1, cyaw, syaw, cpitch, spitch, croll, sroll, r, k + 1);
    const z2 = rotateAndStore(base.p2, cyaw, syaw, cpitch, spitch, croll, sroll, r, k + 2);
    const z3 = rotateAndStore(base.p3, cyaw, syaw, cpitch, spitch, croll, sroll, r, k + 3);
    // Keep every surface cell that touches the visible hemisphere.
    // Culling by the cell's average depth cuts off partially visible cells
    // near the silhouette, exposing the dark backing inside the circular edge.
    if (Math.max(z0, z1, z2, z3) <= 0) continue;
    const z = (z0 + z1 + z2 + z3) / 4;
    renderZs[visible] = z;
    renderOrder.push(visible);
    renderSource.push(i);
    visible++;
  }

  // Painter's algorithm: дальние ячейки рисуем первыми.
  renderOrder.sort((a, b) => renderZs[a] - renderZs[b]);
  for (const index of renderOrder) {
    const k = index * 4;
    ctx.beginPath();
    ctx.moveTo(renderXs[k], renderYs[k]);
    ctx.lineTo(renderXs[k + 1], renderYs[k + 1]);
    ctx.lineTo(renderXs[k + 2], renderYs[k + 2]);
    ctx.lineTo(renderXs[k + 3], renderYs[k + 3]);
    ctx.closePath();
    ctx.fillStyle = baseCells[renderSource[index]].color;
    ctx.fill();
  }

  // Объёмное освещение: не вращается вместе с мячом.
  const shade = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.06, 0, 0, r * 1.16);
  shade.addColorStop(0, 'rgba(255,255,255,0.42)');
  shade.addColorStop(0.32, 'rgba(255,255,255,0.12)');
  shade.addColorStop(0.62, 'rgba(0,0,0,0)');
  shade.addColorStop(0.86, 'rgba(0,0,0,0.12)');
  shade.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Тёплый отражённый свет снизу — как от песка.
  const bounce = ctx.createLinearGradient(0, r * 0.35, 0, r);
  bounce.addColorStop(0, 'rgba(255,220,150,0)');
  bounce.addColorStop(1, 'rgba(255,220,150,0.2)');
  ctx.fillStyle = bounce;
  ctx.fillRect(-r, r * 0.35, r * 2, r * 0.65);

  // Основной блик.
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.2, r * 0.11, -0.7, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fill();

  // Носик-клапан на полюсе: его видимость и положение зависят от объёмного поворота.
  for (const lat of [-HALF, HALF]) {
    const pole = project(spherePoint(lat, 0));
    if (pole.z > 0.22) {
      const pr = r * 0.075 * Math.sqrt(pole.z);
      ctx.beginPath();
      ctx.arc(pole.x, pole.y, pr, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,55,80,0.35)';
      ctx.lineWidth = Math.max(0.7, r * 0.012);
      ctx.stroke();
    }
  }

  ctx.restore();

  // контур
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(cx, cy, r * s, 0, TAU);
  ctx.strokeStyle = 'rgba(30,45,80,0.38)';
  ctx.lineWidth = Math.max(0.7, r * 0.019);
  ctx.stroke();
  ctx.restore();
}

/**
 * Один горизонтальный ряд всех уровней.
 * Открытые мячи яркие и обведены рамкой, последний открытый — коралловой,
 * закрытые — приглушённые и с маленьким замком.
 */
export function drawChain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  maxTier: number,
): void {
  const n = TIERS.length;
  const gap = Math.max(2, Math.min(5, w * 0.012));
  // Все мячи одного размера и строго в одну линию — ряд никогда не переносится.
  const r = Math.max(3, Math.min(h * 0.38, (w - 8 - gap * (n - 1)) / (n * 2)));
  const total = n * r * 2 + gap * (n - 1);
  let x = (w - total) / 2;
  const cy = h / 2;

  TIERS.forEach((tier) => {
    const cx = x + r;
    const reached = tier.id <= maxTier;
    const latest = reached && tier.id === maxTier;

    if (reached) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2.2, 0, TAU);
      ctx.strokeStyle = latest ? '#ff6b57' : 'rgba(52, 150, 105, 0.62)';
      ctx.lineWidth = latest ? 2.2 : 1.4;
      ctx.stroke();
      ctx.restore();
    }

    drawBeachBall(ctx, cx, cy, r, -0.45, tier, reached ? 1 : 0.22, 1, 0.35, -0.12);

    if (!reached) {
      // Замок поверх закрытого мяча.
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.strokeStyle = '#62758a';
      ctx.fillStyle = '#62758a';
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.12, r * 0.2, Math.PI, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(cx - r * 0.3, cy - r * 0.08, r * 0.6, r * 0.48, r * 0.1);
      ctx.fill();
      ctx.restore();
    }

    x += r * 2 + gap;
  });
}
