const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

const WHITE = '#ffffff';
const WING_FRONT_TIP = '#c7d4de';
const WING_BACK = '#e3ecf2';
const WING_BACK_TIP = '#a9bccb';
const BEAK = '#ffa63a';
const INK = '#1e3a5f';
/** Контур: белая чайка должна читаться на фоне белых облаков. */
const OUTLINE = 'rgba(70,100,130,0.5)';

function shaped(ctx: Ctx, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/**
 * Чайка носит следующий мяч. lift (0…1) — подъём после броска,
 * carrying — держит ли мяч в лапах.
 */
export function drawGull(
  ctx: Ctx,
  x: number,
  y: number,
  t: number,
  lift: number,
  carrying: boolean,
): void {
  const yy = y - lift * 18;
  const flap = Math.sin(t * (0.014 + lift * 0.02));

  const wing = (px: number, py: number, ang: number, color: string, tip: string) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, -13, 6.5, 15, 0, 0, TAU);
    shaped(ctx, color);
    ctx.beginPath();
    ctx.ellipse(0, -24, 4.5, 5.5, 0, 0, TAU);
    shaped(ctx, tip);
    ctx.restore();
  };

  // дальнее крыло
  wing(x - 4, yy - 3, -0.9 + flap * 0.45, WING_BACK, WING_BACK_TIP);

  // хвост
  ctx.beginPath();
  ctx.moveTo(x - 14, yy - 3);
  ctx.lineTo(x - 30, yy - 10);
  ctx.lineTo(x - 26, yy + 4);
  ctx.closePath();
  shaped(ctx, '#f4f8fb');

  // тело
  ctx.beginPath();
  ctx.ellipse(x, yy, 20, 11, 0, 0, TAU);
  shaped(ctx, WHITE);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, yy, 20, 11, 0, 0, TAU);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(x + 1, yy + 10, 18, 7, 0, 0, TAU);
  ctx.fillStyle = 'rgba(176,196,212,0.7)';
  ctx.fill();
  ctx.restore();

  // голова, клюв, глаз
  ctx.beginPath();
  ctx.arc(x + 17, yy - 7, 7.5, 0, TAU);
  shaped(ctx, WHITE);
  ctx.beginPath();
  ctx.moveTo(x + 23, yy - 9);
  ctx.lineTo(x + 35, yy - 5);
  ctx.lineTo(x + 23, yy - 2);
  ctx.closePath();
  shaped(ctx, BEAK);
  ctx.beginPath();
  ctx.arc(x + 19.5, yy - 9, 1.7, 0, TAU);
  ctx.fillStyle = INK;
  ctx.fill();

  // ближнее крыло
  wing(x + 2, yy - 4, -0.35 + flap * 0.6, WHITE, WING_FRONT_TIP);

  // лапки, держащие мяч
  if (carrying) {
    ctx.strokeStyle = BEAK;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 4, yy + 9);
    ctx.lineTo(x - 4, yy + 24);
    ctx.moveTo(x + 4, yy + 9);
    ctx.lineTo(x + 4, yy + 24);
    ctx.stroke();
  }
}

const FONT = 'Nunito, "Segoe UI", system-ui, sans-serif';

const popIn = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const k = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};

function bubblePath(ctx: Ctx, x: number, y: number, w: number, h: number, tailX: number): void {
  const rad = 12;
  const left = x - w / 2;
  const right = x + w / 2;
  const bottom = y + h;
  ctx.beginPath();
  ctx.moveTo(left + rad, y);
  ctx.lineTo(right - rad, y);
  ctx.quadraticCurveTo(right, y, right, y + rad);
  ctx.lineTo(right, bottom - rad);
  ctx.quadraticCurveTo(right, bottom, right - rad, bottom);
  ctx.lineTo(tailX + 7, bottom);
  ctx.lineTo(tailX, bottom + 11);
  ctx.lineTo(tailX - 7, bottom);
  ctx.lineTo(left + rad, bottom);
  ctx.quadraticCurveTo(left, bottom, left, bottom - rad);
  ctx.lineTo(left, y + rad);
  ctx.quadraticCurveTo(left, y, left + rad, y);
  ctx.closePath();
}

function wrapLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Облачко речи над крабом. tailY — точка, куда смотрит хвостик.
 * left и right ограничивают облако шириной бассейна, чтобы текст не уехал за экран.
 */
export function drawSpeech(
  ctx: Ctx,
  x: number,
  tailY: number,
  text: string,
  t: number,
  life: number,
  left: number,
  right: number,
): void {
  const appear = Math.min(1, t / 170);
  const fade = t > life - 240 ? Math.max(0, (life - t) / 240) : 1;
  const k = popIn(appear) * fade;
  if (k <= 0.02) return;

  ctx.save();
  ctx.font = `800 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const limit = Math.max(96, right - left);
  const lines = wrapLines(ctx, text, limit);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const w = Math.min(limit, widest) + 26;
  const lineH = 19;
  const h = lines.length * lineH + 14;

  const cx = Math.max(left + w / 2, Math.min(right - w / 2, x));
  const bottom = tailY - 12;
  const top = bottom - h;
  const tailX = Math.max(cx - w / 2 + 12, Math.min(cx + w / 2 - 12, x));

  ctx.globalAlpha = Math.max(0, Math.min(1, k));
  const midY = (top + bottom) / 2;
  ctx.translate(cx, midY);
  ctx.scale(Math.max(0.02, k), Math.max(0.02, k));
  ctx.translate(-cx, -midY);

  ctx.save();
  ctx.shadowColor = 'rgba(15,45,75,0.3)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  bubblePath(ctx, cx, top, w, h, tailX);
  ctx.fillStyle = '#fffbf2';
  ctx.fill();
  ctx.restore();

  bubblePath(ctx, cx, top, w, h, tailX);
  ctx.strokeStyle = 'rgba(30,58,95,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#1e3a5f';
  lines.forEach((line, i) => {
    ctx.fillText(line, cx, top + 7 + lineH * (i + 0.5));
  });

  ctx.restore();
}

/** Краб-болельщик гуляет по песку. excite (0…1) — радость после слияния: поднимает клешни. */
export function drawCrab(ctx: Ctx, x: number, y: number, t: number, excite: number): void {
  const coral = '#ff6b57';
  const dark = '#d94b39';
  const yy = y + Math.sin(t * 0.004) * 1.2 - excite * 4;
  const clawY = -8 - excite * 9;

  const claw = () => {
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0.45, TAU - 0.45);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = coral;
    ctx.fill();
  };

  ctx.save();
  ctx.translate(x, yy);

  // лапки
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const wig = Math.sin(t * 0.006 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(-10, 2 + i * 2);
    ctx.lineTo(-18 - i * 2, -1 + i * 4 + wig);
    ctx.lineTo(-22 - i * 2, 8 + i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, 2 + i * 2);
    ctx.lineTo(18 + i * 2, -1 + i * 4 - wig);
    ctx.lineTo(22 + i * 2, 8 + i);
    ctx.stroke();
  }

  // руки
  ctx.beginPath();
  ctx.moveTo(-12, -2);
  ctx.lineTo(-19, clawY + 4);
  ctx.moveTo(12, -2);
  ctx.lineTo(19, clawY + 4);
  ctx.stroke();

  // клешни
  ctx.save();
  ctx.translate(22, clawY);
  ctx.rotate(0.5);
  claw();
  ctx.restore();
  ctx.save();
  ctx.translate(-22, clawY);
  ctx.scale(-1, 1);
  ctx.rotate(0.5);
  claw();
  ctx.restore();

  // тело
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 10, 0, 0, TAU);
  ctx.fillStyle = coral;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 3, 11, 5, 0, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fill();

  // глаза на ножках
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-5, -7);
  ctx.lineTo(-6, -16);
  ctx.moveTo(5, -7);
  ctx.lineTo(6, -16);
  ctx.stroke();
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(-6, -18, 4, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(6, -18, 4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-5.5, -18, 1.8, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(6.5, -18, 1.8, 0, TAU);
  ctx.fill();

  // улыбка
  ctx.beginPath();
  ctx.arc(0, -1, 4, 0.25, Math.PI - 0.25);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}
