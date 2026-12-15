import Matter from 'matter-js';
import { GameAudio, type AmbientMode } from './audio';
import { drawBeachBall } from './drawBall';
import { drawCrab, drawGull, drawSpeech } from './drawCritters';
import { DANGER, FLOOD, GREETING, IDLE, RAINBOW, RECORD, UNLOCK, WELCOME_BACK, pick } from './phrases';
import { drawBackground, drawDangerLine, poolRect, renderPool } from './drawScene';
import { BOX_W, computeLayout, type Layout } from './layout';
import { STEP, clampVelocities, createEngine, makeBall, makeWall } from './physics';
import { clearSession, loadSave, loadSession, saveSession, writeSave } from './save';
import { MAX_TIER, randomTier, tierOf, type Tier } from './tiers';

export type Status = 'menu' | 'resume' | 'playing' | 'paused' | 'over';

/** Снимок состояния для React: меняется только по событиям, не каждый кадр. */
export interface Snapshot {
  status: Status;
  score: number;
  best: number;
  newBest: boolean;
  next: number;
  maxTier: number;
  merges: number;
  drops: number;
  muted: boolean;
  music: boolean;
  ambient: AmbientMode;
  sfxVolume: number;
  backgroundVolume: number;
  crashed: boolean;
  hasSavedGame: boolean;
  savedScore: number;
  savedMaxTier: number;
  unlocked: number;
}

interface BallInfo {
  body: Matter.Body;
  tier: number;
  r: number;
  born: number;
  /** Сколько мяч уже выступает над красной линией, мс. */
  over: number;
  /** Отсрочка проверки линии только что брошенному мячу. */
  grace: number;
  merging: boolean;
  /** Объёмный поворот вокруг вертикали и горизонтальной оси. */
  yaw: number;
  pitch: number;
  /** Дополнительное вращение, которое постепенно затухает. */
  spinY: number;
  spinX: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  max: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
  life: number;
  color: string;
  big: boolean;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  t: number;
  color: string;
}

/** Реплика краба. priority решает, кто перебивает кого. */
interface Speech {
  text: string;
  t: number;
  life: number;
  priority: number;
}

const SPEECH_IDLE = 1;
const SPEECH_EVENT = 2;
const SPEECH_BIG = 3;
const SPEECH_UNLOCK = 4;
const SPEECH_FLOOD = 5;

const TAU = Math.PI * 2;
/** Сколько мяч может выступать над линией, прежде чем игра закончится. */
const OVER_LIMIT = 1300;
/** Пауза между бросками, мс. */
const DROP_COOLDOWN = 520;
/** Отсрочка только что брошенному мячу, мс. */
const DROP_GRACE = 800;
const RAINBOW_BONUS = 200;
const PARTICLE_CAP = 360;
const POPUP_LIFE = 1000;
const FONT = 'Nunito, "Segoe UI", system-ui, sans-serif';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Адаптивная детализация объёмных мячей.
 * Пока бассейн свободен, сохраняем исходное качество; при плотной партии
 * уменьшаем только число полигонов, не меняя размеры, цвета и физику.
 */
function ballDetailSegments(ballCount: number, radius: number): number {
  if (ballCount <= 18) return 14;
  if (ballCount <= 32) return radius <= 28 ? 8 : radius <= 58 ? 10 : 12;
  if (ballCount <= 48) return radius <= 28 ? 5 : radius <= 58 ? 6 : 8;
  return radius <= 28 ? 4 : radius <= 58 ? 5 : 6;
}

/**
 * Сама игра: физика, правила, ввод и отрисовка.
 * React только читает снимки состояния и вызывает start / pause / resume.
 */
export class BeachGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private layout: Layout;
  private readonly engine: Matter.Engine;
  private walls: Matter.Body[] = [];
  private readonly balls = new Map<number, BallInfo>();
  private readonly bodyScratch: Matter.Body[] = [];
  private readonly orderedScratch: BallInfo[] = [];
  private pending: Array<[Matter.Body, Matter.Body]> = [];

  private status: Status = 'menu';
  private score = 0;
  private best = 0;
  private unlocked = 1;
  private newBest = false;
  private merges = 0;
  private drops = 0;
  private maxTier = 1;
  private current = randomTier();
  private next = randomTier();
  private cooldown = 0;
  private previewBorn = 0;
  private saveClock = 0;
  private hasSavedGame = false;
  private savedScore = 0;
  private savedMaxTier = 1;

  private aimX: number;
  private aiming = false;
  private locked = false;
  private readonly keys = { left: false, right: false };
  private readonly touch: boolean;

  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private rings: Ring[] = [];
  private shake = 0;
  private gullLift = 0;
  private crabExcite = 0;
  private danger = 0;
  private crabX: number;
  private crabDir = 1;
  private speech: Speech | null = null;
  /** Через сколько мс краб заговорит снова, если ничего не произошло. */
  private chatterIn = 6000;
  private dangerCooldown = 0;

  private pool: HTMLCanvasElement | null = null;
  /** Фон и статичный бассейн кэшируются отдельно; фон обновляется с частотой 30 Гц. */
  private backgroundCanvas: HTMLCanvasElement | null = null;
  private backgroundDirty = true;
  private backgroundFrame = 0;
  private raf = 0;
  private lastTs = 0;
  private acc = 0;
  /** Отрисовка ограничена 60 кадрами/с; физика продолжает идти своим фиксированным шагом. */
  private renderAcc = 0;
  private time = 0;
  private crashed = false;
  private readonly listeners = new Set<() => void>();
  readonly audio = new GameAudio();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D недоступен в этом браузере');
    this.ctx = ctx;

    const save = loadSave();
    this.best = save.best;
    this.unlocked = save.unlocked;
    this.audio.muted = save.muted;
    this.audio.musicOn = save.music;
    this.audio.ambientMode = save.ambient;
    this.audio.sfxVolume = save.sfxVolume;
    this.audio.backgroundVolume = save.backgroundVolume;
    this.touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this.layout = computeLayout(390, 844, 1);
    this.aimX = this.layout.W / 2;
    this.crabX = this.layout.W / 2;

    this.engine = createEngine();
    Matter.Events.on(this.engine, 'collisionStart', this.onCollision);
    Matter.Events.on(this.engine, 'collisionActive', this.onCollision);

    this.resize();
    // Снимок загружаем сразу, но не запускаем физику: сначала игрок выберет «Продолжить» или «Заново».
    this.restoreFromStorage();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('contextmenu', this.prevent);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('beforeunload', this.onPageHide);

    this.raf = requestAnimationFrame(this.loop);
  }

  /* ====================== Публичный API для React ====================== */

  getSnapshot(): Snapshot {
    return {
      status: this.status,
      score: this.score,
      best: Math.max(this.best, this.score),
      newBest: this.newBest,
      next: this.next,
      maxTier: this.maxTier,
      merges: this.merges,
      drops: this.drops,
      muted: this.audio.muted,
      music: this.audio.musicOn,
      ambient: this.audio.ambientMode,
      sfxVolume: this.audio.sfxVolume,
      backgroundVolume: this.audio.backgroundVolume,
      crashed: this.crashed,
      hasSavedGame: this.hasSavedGame,
      savedScore: this.savedScore,
      savedMaxTier: this.savedMaxTier,
      unlocked: this.unlocked,
    };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Пока открыта справка, игра не реагирует на клавиатуру и касания холста. */
  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) {
      this.aiming = false;
      this.keys.left = false;
      this.keys.right = false;
    }
  }

  start(): void {
    this.audio.unlock();
    this.clearBalls();
    clearSession();
    this.hasSavedGame = false;
    this.savedScore = 0;
    this.savedMaxTier = 1;
    this.saveClock = 0;
    this.score = 0;
    this.merges = 0;
    this.drops = 0;
    this.maxTier = 1;
    this.newBest = false;
    this.current = randomTier();
    this.next = randomTier();
    this.cooldown = 0;
    this.previewBorn = this.time;
    this.danger = 0;
    this.shake = 0;
    this.popups = [];
    this.particles = [];
    this.rings = [];
    this.acc = 0;
    this.lastTs = 0;
    this.status = 'playing';
    // каждая партия начинается с чайкой по центру бассейна
    this.aimX = this.layout.W / 2;
    this.clampAim();
    this.speech = null;
    this.chatterIn = 12000;
    this.say(GREETING, 2400, SPEECH_EVENT);
    this.audio.startMusic();
    this.audio.playClick();
    this.emit();
  }

  /** Продолжить партию, сохранённую при прошлом закрытии. */
  resumeSaved(): void {
    this.audio.unlock();
    if (this.status === 'menu' && this.hasSavedGame) this.restoreFromStorage();
    if (this.status !== 'resume' && this.status !== 'paused') return;
    this.status = 'playing';
    this.lastTs = 0;
    this.acc = 0;
    this.say(WELCOME_BACK, 2400, SPEECH_EVENT);
    this.audio.startMusic();
    this.audio.playClick();
    this.emit();
  }

  pause(): void {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.aiming = false;
    this.keys.left = false;
    this.keys.right = false;
    this.persistSession();
    this.emit();
  }

  resume(): void {
    if (this.status !== 'paused') return;
    this.status = 'playing';
    this.lastTs = 0;
    this.emit();
  }

  togglePause(): void {
    if (this.status === 'playing') this.pause();
    else if (this.status === 'paused') this.resume();
  }

  toMenu(): void {
    // Уходя в меню, оставляем возможность вернуться к незаконченной партии.
    this.persistSession();
    this.speech = null;
    this.clearBalls();
    this.status = 'menu';
    this.danger = 0;
    this.cooldown = 0;
    this.score = 0;
    this.merges = 0;
    this.maxTier = 1;
    this.newBest = false;
    this.popups = [];
    this.particles = [];
    this.rings = [];
    this.audio.startMusic();
    this.audio.playClick();
    this.emit();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    writeSave({ muted: this.audio.muted });
    if (!this.audio.muted) this.audio.playClick();
    this.emit();
  }

  setMusic(on: boolean): void {
    this.audio.unlock();
    this.audio.musicOn = on;
    if (on) this.audio.startMusic();
    else this.audio.stopMusic();
    writeSave({ music: on });
    this.emit();
  }

  setSfxVolume(value: number): void {
    this.audio.unlock();
    this.audio.setSfxVolume(value);
    writeSave({ sfxVolume: this.audio.sfxVolume });
    this.emit();
  }

  setBackgroundVolume(value: number): void {
    this.audio.unlock();
    this.audio.setBackgroundVolume(value);
    writeSave({ backgroundVolume: this.audio.backgroundVolume });
    this.emit();
  }

  setAmbient(mode: AmbientMode): void {
    this.audio.unlock();
    this.audio.setAmbientMode(mode);
    if (mode === 'off' && this.audio.musicOn) {
      this.audio.musicOn = false;
      this.audio.stopMusic();
    }
    writeSave({ ambient: mode, music: this.audio.musicOn });
    this.emit();
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.persistSession();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onPointerDown);
    c.removeEventListener('pointermove', this.onPointerMove);
    c.removeEventListener('pointerup', this.onPointerUp);
    c.removeEventListener('pointercancel', this.onPointerCancel);
    c.removeEventListener('contextmenu', this.prevent);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('orientationchange', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('beforeunload', this.onPageHide);
    Matter.Events.off(this.engine, 'collisionStart', this.onCollision);
    Matter.Events.off(this.engine, 'collisionActive', this.onCollision);
    this.audio.dispose();
    this.listeners.clear();
    this.balls.clear();
    this.pending = [];
    Matter.Engine.clear(this.engine);
  }

  /* ====================== Ввод ====================== */

  private prevent = (e: Event) => e.preventDefault();

  private updateAim(clientX: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    this.aimX = (clientX - rect.left) / (rect.width / this.layout.W);
    this.clampAim();
  }

  private clampAim(): void {
    const r = tierOf(this.current).r;
    const L = this.layout;
    this.aimX = clamp(this.aimX, L.boxLeft + r + 1, L.boxRight - r - 1);
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.status !== 'playing' || this.locked) return;
    e.preventDefault();
    this.aiming = true;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* не все браузеры отдают захват указателя */
    }
    this.updateAim(e.clientX);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.status !== 'playing' || this.locked) return;
    // мышь прицеливается при простом движении, палец — только при касании
    if (e.pointerType === 'mouse' || this.aiming) this.updateAim(e.clientX);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.aiming) return;
    this.aiming = false;
    if (this.status !== 'playing' || this.locked) return;
    this.updateAim(e.clientX);
    this.drop();
  };

  private onPointerCancel = () => {
    this.aiming = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.locked) return;
    const playing = this.status === 'playing';
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        if (playing) {
          this.keys.left = true;
          e.preventDefault();
        }
        break;
      case 'ArrowRight':
      case 'KeyD':
        if (playing) {
          this.keys.right = true;
          e.preventDefault();
        }
        break;
      case 'Space':
      case 'ArrowDown':
      case 'Enter':
        // вне игры не перехватываем: пробел и Enter должны нажимать кнопки в меню
        if (playing) {
          e.preventDefault();
          if (!e.repeat) this.drop();
        }
        break;
      case 'KeyP':
      case 'Escape':
        if (!e.repeat) this.togglePause();
        break;
      case 'KeyM':
        if (!e.repeat) this.toggleMute();
        break;
      default:
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
  };

  private onVisibility = () => {
    if (document.hidden) this.pause();
  };

  /** Мобильный браузер может не вызвать visibilitychange — pagehide страхует. */
  private onPageHide = () => {
    this.persistSession();
  };

  /* ====================== Экран ====================== */

  private resize = () => {
    const canvas = this.canvas;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW < 10 || cssH < 10) return;
    // На телефонах ограничиваем плотность игрового canvas: 1.5x вместо 2x
    // уменьшает число обрабатываемых пикселей примерно на 44%, сохраняя чёткость.
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;

    const prev = this.layout;
    const L = computeLayout(cssW, cssH, dpr);
    this.layout = L;

    // бассейн сдвинулся — переносим мячи вместе с ним
    const dx = L.boxLeft - prev.boxLeft;
    const dy = L.boxBottom - prev.boxBottom;
    if ((dx !== 0 || dy !== 0) && this.balls.size > 0) {
      for (const info of this.balls.values()) {
        const p = info.body.position;
        Matter.Body.setPosition(info.body, { x: p.x + dx, y: p.y + dy });
      }
    }

    this.rebuildWalls();
    this.pool = renderPool(L);
    this.backgroundDirty = true;
    this.crabX = clamp(this.crabX, L.boxLeft + 56, L.boxRight - 56);
    if (this.status === 'menu') this.aimX = L.W / 2;
    else this.aimX += dx; // сохраняем положение прицела относительно бассейна при повороте
    this.clampAim();
    this.lastTs = 0;
  };

  private rebuildWalls(): void {
    const world = this.engine.world;
    if (this.walls.length > 0) Matter.Composite.remove(world, this.walls);
    const L = this.layout;
    // стенки вытянуты выше борта: подброшенный мяч не вылетит за экран
    const top = L.boxTop - 320;
    const bottom = L.boxBottom + 100;
    this.walls = [
      makeWall(L.boxLeft - 50, (top + bottom) / 2, 100, bottom - top),
      makeWall(L.boxRight + 50, (top + bottom) / 2, 100, bottom - top),
      makeWall(L.W / 2, L.boxBottom + 50, BOX_W + 200, 100),
    ];
    Matter.Composite.add(world, this.walls);
  }

  /* ====================== Правила ====================== */

  private clearBalls(): void {
    for (const info of this.balls.values()) Matter.Composite.remove(this.engine.world, info.body);
    this.balls.clear();
    this.pending = [];
  }

  private drop(): void {
    if (this.status !== 'playing' || this.cooldown > 0) return;
    const L = this.layout;
    const tier = this.current;
    const r = tierOf(tier).r;
    const body = makeBall(clamp(this.aimX, L.boxLeft + r + 1, L.boxRight - r - 1), L.dropY, r);
    Matter.Composite.add(this.engine.world, body);
    this.balls.set(body.id, {
      body,
      tier,
      r,
      born: this.time,
      over: 0,
      grace: DROP_GRACE,
      merging: false,
      yaw: Math.random() * TAU,
      pitch: (Math.random() - 0.5) * 0.3,
      // Новый мяч начинает без искусственного вращения.
      spinY: 0,
      spinX: 0,
    });
    this.current = this.next;
    this.next = randomTier();
    this.cooldown = DROP_COOLDOWN;
    this.drops++;
    this.gullLift = 1;
    this.audio.playDrop();
    this.clampAim();
    this.persistSession();
    this.emit();
  }

  /**
   * Передаёт объёмному вращению касательную скорость в реальной точке контакта.
   * Нормальная составляющая отвечает за отскок и не должна раскручивать шар.
   */
  private applyCollisionSpin(
    info: BallInfo,
    body: Matter.Body,
    other: Matter.Body,
    point: Matter.Vector,
    normal: Matter.Vector,
  ): void {
    const rx = point.x - body.position.x;
    const ry = point.y - body.position.y;
    const ox = point.x - other.position.x;
    const oy = point.y - other.position.y;

    // Скорость точки контакта с учётом уже имеющегося вращения тел в плоскости.
    const vx = body.velocity.x - body.angularVelocity * ry
      - (other.velocity.x - other.angularVelocity * oy);
    const vy = body.velocity.y + body.angularVelocity * rx
      - (other.velocity.y + other.angularVelocity * ox);

    const normalSpeed = vx * normal.x + vy * normal.y;
    const tangentX = vx - normalSpeed * normal.x;
    const tangentY = vy - normalSpeed * normal.y;
    const scale = 0.055 / Math.max(1, info.r);

    // Движение по горизонтали вращает шар вокруг вертикали (yaw),
    // движение по вертикали — вокруг горизонтальной оси (pitch).
    info.spinY = clamp(info.spinY + tangentX * scale, -0.09, 0.09);
    info.spinX = clamp(info.spinX - tangentY * scale, -0.09, 0.09);
  }

  /** matter-js сообщает о новых касаниях — здесь решаем, что сливать. */
  private onCollision = (e: Matter.IEventCollision<Matter.Engine>) => {
    for (const pair of e.pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const ia = this.balls.get(a.id);
      const ib = this.balls.get(b.id);
      if (ia && ib) {
        const rel = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
        if (rel > 4) this.audio.playBounce(rel);
        if (e.name === 'collisionStart') {
          const supports = pair.collision.supports;
          const point = supports.length > 0
            ? supports[0]
            : { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 };
          this.applyCollisionSpin(ia, a, b, point, pair.collision.normal);
          this.applyCollisionSpin(ib, b, a, point, pair.collision.normal);
        }
        if (ia.tier === ib.tier && !ia.merging && !ib.merging) {
          ia.merging = true;
          ib.merging = true;
          this.pending.push([a, b]);
        }
      } else if (ia || ib) {
        const ball = ia ? a : b;
        const info = ia || ib;
        const other = ia ? b : a;
        const v = Math.hypot(ball.velocity.x, ball.velocity.y);
        if (v > 5) this.audio.playBounce(v);
        if (e.name === 'collisionStart' && info) {
          const supports = pair.collision.supports;
          const point = supports.length > 0
            ? supports[0]
            : { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 };
          this.applyCollisionSpin(info, ball, other, point, pair.collision.normal);
        }
      }
    }
  };

  private processMerges(): void {
    if (this.pending.length === 0) return;
    const world = this.engine.world;
    const L = this.layout;

    for (const [a, b] of this.pending) {
      const ia = this.balls.get(a.id);
      const ib = this.balls.get(b.id);
      if (!ia || !ib) continue;
      const tier = ia.tier;
      Matter.Composite.remove(world, [a, b]);
      this.balls.delete(a.id);
      this.balls.delete(b.id);

      const x = (a.position.x + b.position.x) / 2;
      const y = Math.max(a.position.y, b.position.y);

      if (tier >= MAX_TIER) {
        // два радужных мяча исчезают с большим бонусом
        this.score += RAINBOW_BONUS;
        this.popups.push({
          x,
          y: y - 40,
          text: `Радуга! +${RAINBOW_BONUS}`,
          t: 0,
          life: POPUP_LIFE,
          color: '#ffe23f',
          big: true,
        });
        this.burst(x, y, tierOf(tier), 64);
        this.shake = 10;
        this.crabExcite = 1;
        this.say(pick(RAINBOW), 2400, SPEECH_BIG);
        this.audio.playRainbow();
        this.vibrate([30, 40, 30, 40, 60]);
        continue;
      }

      const nt = tier + 1;
      const info = tierOf(nt);
      const r = info.r;
      const body = makeBall(
        clamp(x, L.boxLeft + r, L.boxRight - r),
        Math.min(y, L.boxBottom - r),
        r,
      );
      Matter.Composite.add(world, body);
      Matter.Body.setVelocity(body, { x: 0, y: -1 });
      this.balls.set(body.id, {
        body,
        tier: nt,
        r,
        born: this.time,
        over: 0,
        grace: 0,
        merging: false,
        yaw: (ia.yaw + ib.yaw) / 2 + (Math.random() - 0.5) * 0.8,
        pitch: (ia.pitch + ib.pitch) / 2 + (Math.random() - 0.5) * 0.5,
        // При слиянии сохраняем часть вращения обоих исходных мячей.
        spinY: clamp((ia.spinY + ib.spinY) * 0.5, -0.09, 0.09),
        spinX: clamp((ia.spinX + ib.spinX) * 0.5, -0.09, 0.09),
      });

      this.score += info.score;
      this.merges++;
      if (nt > this.maxTier) this.maxTier = nt;
      if (nt > this.unlocked) {
        this.unlocked = nt;
        writeSave({ unlocked: nt });
        // Новый уровень — главный повод для краба порадоваться.
        this.say(pick(UNLOCK).replace('{name}', info.name), 2800, SPEECH_UNLOCK);
        this.crabExcite = 1;
        this.popups.push({
          x,
          y: y - r - 30,
          text: `Открыт: ${info.name}`,
          t: 0,
          life: 1800,
          color: '#ffd75a',
          big: false,
        });
        this.audio.playRecord();
      }
      this.popups.push({
        x,
        y: y - r * 0.5,
        text: `+${info.score}`,
        t: 0,
        life: POPUP_LIFE,
        color: info.glow,
        big: nt >= 8,
      });
      this.burst(x, y, info, 12 + nt * 2);
      this.rings.push({ x, y, r0: r * 0.5, r1: r * 1.5, t: 0, color: info.glow });
      this.crabExcite = 1;
      if (nt >= 8) this.shake = Math.max(this.shake, 3 + nt * 0.3);
      this.audio.playMerge(nt);
      this.vibrate(12);
    }

    this.pending = [];
    this.announceRecord();
    this.persistSession();
    this.emit();
  }

  /** Впервые обогнали свой рекорд — сообщаем об этом прямо во время игры. */
  private announceRecord(): void {
    if (this.newBest || this.best <= 0 || this.score <= this.best) return;
    this.newBest = true;
    this.say(pick(RECORD), 2500, SPEECH_BIG);
    this.crabExcite = 1;
    this.popups.push({
      x: this.layout.W / 2,
      y: this.layout.boxTop + 120,
      text: 'Новый рекорд!',
      t: 0,
      life: 2200,
      color: '#ffd75a',
      big: true,
    });
    this.audio.playRecord();
  }

  private checkDanger(): void {
    const lineY = this.layout.lineY;
    let worst = 0;
    for (const info of this.balls.values()) {
      // только что брошенный мяч получает короткую отсрочку
      if (info.grace > 0) continue;
      // мяч «торчит» над линией верхним краем — запускаем отсчёт
      info.over = info.body.position.y - info.r < lineY ? info.over + STEP : 0;
      if (info.over > worst) worst = info.over;
    }
    this.danger = Math.min(1, worst / OVER_LIMIT);
    if (this.danger > 0.3 && this.dangerCooldown <= 0) {
      this.say(pick(DANGER), 2100, SPEECH_EVENT);
      this.dangerCooldown = 8000;
      this.crabExcite = Math.max(this.crabExcite, 0.55);
    }
    if (worst > 0) this.audio.playWarn();
    if (worst >= OVER_LIMIT) this.gameOver();
  }

  private gameOver(): void {
    if (this.status !== 'playing') return;
    this.status = 'over';
    this.aiming = false;
    this.keys.left = false;
    this.keys.right = false;
    this.say(FLOOD, 2600, SPEECH_FLOOD);
    this.danger = 1;
    // рекорд засчитываем, только если побит прежний (а не в самой первой партии)
    this.newBest = this.newBest || (this.best > 0 && this.score > this.best);
    if (this.score > this.best) this.best = this.score;
    writeSave({ best: this.best });
    clearSession();
    this.hasSavedGame = false;
    this.savedScore = 0;
    this.savedMaxTier = 1;
    this.audio.stopMusic();
    this.audio.playGameOver();
    this.vibrate([60, 80, 60]);
    this.emit();
  }

  /* ====================== Сохранение незаконченной партии ====================== */

  private persistSession(): void {
    if ((this.status !== 'playing' && this.status !== 'paused') || this.drops <= 0) return;
    const L = this.layout;
    const balls = Array.from(this.balls.values(), (info) => ({
      tier: info.tier,
      x: info.body.position.x - L.boxLeft,
      y: info.body.position.y - L.boxBottom,
      angle: info.body.angle,
      vx: info.body.velocity.x,
      vy: info.body.velocity.y,
      yaw: info.yaw,
      pitch: info.pitch,
      spinY: info.spinY,
      spinX: info.spinX,
      over: info.over,
      grace: info.grace,
    }));

    const ok = saveSession({
      version: 1,
      savedAt: Date.now(),
      score: this.score,
      merges: this.merges,
      drops: this.drops,
      maxTier: this.maxTier,
      current: this.current,
      next: this.next,
      cooldown: this.cooldown,
      aimRatio: clamp((this.aimX - L.boxLeft) / BOX_W, 0, 1),
      newBest: this.newBest || (this.best > 0 && this.score > this.best),
      balls,
    });

    if (ok) {
      this.hasSavedGame = true;
      this.savedScore = this.score;
      this.savedMaxTier = this.maxTier;
    }
  }

  private restoreFromStorage(): void {
    const saved = loadSession();
    if (!saved) {
      this.hasSavedGame = false;
      return;
    }

    this.clearBalls();
    const L = this.layout;
    this.score = saved.score;
    this.merges = saved.merges;
    this.drops = saved.drops;
    this.maxTier = saved.maxTier;
    if (saved.maxTier > this.unlocked) {
      this.unlocked = saved.maxTier;
      writeSave({ unlocked: this.unlocked });
    }
    this.current = saved.current;
    this.next = saved.next;
    this.cooldown = saved.cooldown;
    this.newBest = saved.newBest;
    this.aimX = L.boxLeft + saved.aimRatio * BOX_W;
    this.previewBorn = this.time;
    this.danger = 0;
    this.shake = 0;
    this.popups = [];
    this.particles = [];
    this.rings = [];
    this.acc = 0;
    this.lastTs = 0;

    for (const b of saved.balls) {
      const r = tierOf(b.tier).r;
      const body = makeBall(L.boxLeft + b.x, L.boxBottom + b.y, r);
      Matter.Body.setAngle(body, b.angle);
      Matter.Body.setVelocity(body, { x: b.vx, y: b.vy });
      Matter.Composite.add(this.engine.world, body);
      this.balls.set(body.id, {
        body,
        tier: b.tier,
        r,
        born: this.time - 1000,
        over: b.over,
        grace: b.grace,
        merging: false,
        yaw: b.yaw,
        pitch: b.pitch,
        spinY: b.spinY,
        spinX: b.spinX,
      });
      this.danger = Math.max(this.danger, b.over / OVER_LIMIT);
    }

    this.hasSavedGame = true;
    this.savedScore = saved.score;
    this.savedMaxTier = saved.maxTier;
    this.status = 'resume';
    this.clampAim();
  }

  private say(text: string, life: number, priority: number): void {
    // Более важное событие перебивает текущую фразу, равное или слабое — нет.
    if (this.speech && this.speech.priority > priority) return;
    this.speech = { text, t: 0, life, priority };
  }

  private burst(x: number, y: number, tier: Tier, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = 2 + Math.random() * 5;
      const life = 420 + Math.random() * 360;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 2,
        r: 2 + Math.random() * 3.5,
        color: tier.panels[i % 6],
        life,
        max: life,
      });
    }
    if (this.particles.length > PARTICLE_CAP) {
      this.particles.splice(0, this.particles.length - PARTICLE_CAP);
    }
  }

  private vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      /* без вибрации */
    }
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /* ====================== Игровой цикл ====================== */

  private loop = (ts: number) => {
    this.raf = requestAnimationFrame(this.loop);
    try {
      this.frame(ts);
    } catch (err) {
      console.error(err);
      this.crashed = true;
      cancelAnimationFrame(this.raf);
      this.emit();
    }
  };

  private frame(ts: number): void {
    const dt = this.lastTs ? Math.min(50, Math.max(0, ts - this.lastTs)) : 16;
    this.lastTs = ts;
    this.time += dt;

    // В меню и на экране «Продолжить?» поле заморожено.
    if (this.status === 'playing') {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 4) {
        this.tick();
        this.acc -= STEP;
        steps++;
      }
      if (steps === 4) this.acc = 0;
    }

    this.updateFx(dt);

    // На экранах 90/120/144 Гц не перерисовываем тяжёлую сцену на каждом
    // системном кадре. Физика и игровое время выше продолжают обновляться.
    this.renderAcc += dt;
    const renderStep = 1000 / 60;
    if (this.renderAcc >= renderStep) {
      this.renderAcc %= renderStep;
      this.draw();
    }
  }

  private tick(): void {
    const bodies = this.bodyScratch;
    bodies.length = 0;
    for (const info of this.balls.values()) bodies.push(info.body);
    clampVelocities(bodies);
    Matter.Engine.update(this.engine, STEP);

    // Визуальное вращение в глубине. Физика остаётся двумерной, но мяч выглядит объёмным.
    for (const info of this.balls.values()) {
      if (info.grace > 0) info.grace = Math.max(0, info.grace - STEP);
      const vx = info.body.velocity.x;
      const vy = info.body.velocity.y;
      const speed = Math.hypot(vx, vy);

      // Когда физическое движение практически прекратилось, останавливаем
      // и визуальное вращение: остаточный spin не должен крутить лежащий мяч.
      if (speed < 0.12) {
        info.spinY = 0;
        info.spinX = 0;
        continue;
      }

      // Скорость даёт качение, а затухающая угловая скорость — инерцию после удара.
      const roll = 0.075 / Math.max(1, info.r);
      info.yaw = wrapAngle(info.yaw + info.spinY + vx * roll);
      info.pitch = wrapAngle(info.pitch + info.spinX + vy * roll);
      info.spinY *= 0.999;
      info.spinX *= 0.999;
    }

    this.processMerges();
    if (this.status === 'playing') {
      if (this.cooldown > 0) {
        this.cooldown -= STEP;
        if (this.cooldown <= 0) {
          this.cooldown = 0;
          this.previewBorn = this.time;
        }
      }
      this.checkDanger();

      // Подстраховка для мобильных браузеров, которые не дают корректно закрыть страницу.
      this.saveClock += STEP;
      if (this.saveClock >= 2000) {
        this.saveClock = 0;
        this.persistSession();
      }
    }
  }

  private updateFx(dt: number): void {
    const k = dt / STEP;
    const L = this.layout;

    for (const p of this.particles) {
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.vy += 0.32 * k;
      p.life -= dt;
    }
    if (this.particles.length > 0) this.particles = this.particles.filter((p) => p.life > 0);

    for (const p of this.popups) p.t += dt;
    if (this.popups.length > 0) this.popups = this.popups.filter((p) => p.t < p.life);

    for (const r of this.rings) r.t += dt;
    if (this.rings.length > 0) this.rings = this.rings.filter((r) => r.t < 480);

    if (this.speech) {
      this.speech.t += dt;
      if (this.speech.t >= this.speech.life) this.speech = null;
    }

    this.shake = this.shake > 0.2 ? this.shake * Math.pow(0.82, k) : 0;
    this.gullLift = Math.max(0, this.gullLift - dt / 260);
    this.crabExcite = Math.max(0, this.crabExcite - dt / 900);

    // Во время важной фразы краб держит клешни поднятыми.
    if (this.speech && this.speech.priority >= SPEECH_BIG) {
      this.crabExcite = Math.max(this.crabExcite, 0.6);
    }

    if (this.status === 'playing') {
      if (this.dangerCooldown > 0) this.dangerCooldown -= dt;
      this.chatterIn -= dt;
      if (this.chatterIn <= 0) {
        this.chatterIn = 13000 + Math.random() * 9000;
        this.say(pick(IDLE), 3600, SPEECH_IDLE);
      }
    }

    const pace = this.crabExcite > 0 ? 1.6 : 0.6;
    this.crabX += this.crabDir * pace * k;
    if (this.crabX > L.boxRight - 56) {
      this.crabX = L.boxRight - 56;
      this.crabDir = -1;
    } else if (this.crabX < L.boxLeft + 56) {
      this.crabX = L.boxLeft + 56;
      this.crabDir = 1;
    }

    if (this.status === 'playing' && (this.keys.left || this.keys.right)) {
      const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      this.aimX += dir * 7 * k;
      this.clampAim();
    }
  }

  /* ====================== Отрисовка ====================== */

  private draw(): void {
    const { ctx, layout: L } = this;
    const s = L.scale * L.dpr;

    // Фон (градиенты, облака, море, песок и статичный бассейн) рисуется
    // во внеэкранный холст через кадр. Игровое поле и мячи остаются 60 Гц.
    let background = this.backgroundCanvas;
    if (!background) {
      background = document.createElement('canvas');
      this.backgroundCanvas = background;
      this.backgroundDirty = true;
    }
    if (background.width !== this.canvas.width || background.height !== this.canvas.height) {
      background.width = this.canvas.width;
      background.height = this.canvas.height;
      this.backgroundDirty = true;
    }
    if (this.backgroundDirty || this.backgroundFrame % 2 === 0) {
      const bg = background.getContext('2d');
      if (bg) {
        bg.setTransform(1, 0, 0, 1, 0, 0);
        bg.clearRect(0, 0, background.width, background.height);
        bg.setTransform(s, 0, 0, s, 0, 0);
        drawBackground(bg, L, this.time);
        if (this.pool) {
          const r = poolRect(L);
          bg.drawImage(this.pool, r.x, r.y, r.w, r.h);
        }
        this.backgroundDirty = false;
      }
    }
    this.backgroundFrame++;

    const shakeX = this.shake > 0.2 ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0.2 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (background) ctx.drawImage(background, shakeX * s, shakeY * s);
    ctx.setTransform(s, 0, 0, s, shakeX * s, shakeY * s);
    ctx.save();

    drawDangerLine(ctx, L, this.danger, this.time);
    drawCrab(ctx, this.crabX, L.H - 20, this.time, this.crabExcite);

    // Нижние мячи рисуем последними: при наложении получается правильная глубина сцены.
    const ordered = this.orderedScratch;
    ordered.length = 0;
    for (const info of this.balls.values()) ordered.push(info);
    ordered.sort((a, b) => a.body.position.y - b.body.position.y);
    for (const info of ordered) {
      const age = this.time - info.born;
      const pop = age < 200 ? easeOutBack(Math.max(0, age) / 200) : 1;
      const p = info.body.position;
      drawBeachBall(
        ctx,
        p.x,
        p.y,
        info.r,
        info.body.angle,
        tierOf(info.tier),
        1,
        Math.max(0.05, pop),
        info.yaw,
        info.pitch,
        ballDetailSegments(ordered.length, info.r),
      );
      if (info.over > 0) {
        // кольцо-отсчёт: заполняется, пока мяч торчит над линией
        const k = Math.min(1, info.over / OVER_LIMIT);
        ctx.lineCap = 'round';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, info.r + 4, 0, TAU);
        ctx.strokeStyle = 'rgba(255,60,50,0.25)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, info.r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        ctx.strokeStyle = '#ff3b30';
        ctx.stroke();
      }
    }

    if ((this.status === 'playing' || this.status === 'menu' || this.status === 'resume') && this.cooldown <= 0) {
      this.drawDropper(ctx);
    }

    if (this.speech) {
      drawSpeech(
        ctx,
        this.crabX,
        L.H - 45,
        this.speech.text,
        this.speech.t,
        this.speech.life,
        Math.max(8, L.boxLeft - 24),
        Math.min(L.W - 8, L.boxRight + 24),
      );
    }

    this.drawFx(ctx);
    ctx.restore();
  }

  /** Чайка с мячом, пунктир и «призрак» — куда мяч упадёт. */
  private drawDropper(ctx: CanvasRenderingContext2D): void {
    const L = this.layout;
    const tier = tierOf(this.current);
    const r = tier.r;
    const x = this.aimX;
    const y = L.dropY;

    if (this.status === 'playing') {
      let landY = L.boxBottom - r;
      for (const info of this.balls.values()) {
        const dx = Math.abs(info.body.position.x - x);
        const rr = info.r + r;
        if (dx < rr) {
          const yy = info.body.position.y - Math.sqrt(rr * rr - dx * dx);
          if (yy < landY) landY = yy;
        }
      }
      landY = Math.max(landY, y + r * 1.5);

      ctx.save();
      ctx.setLineDash([6, 9]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.moveTo(x, y + r + 5);
      ctx.lineTo(x, landY - r - 3);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, landY, r, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = tier.glow;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // подсказка рядом с чайкой — до первого броска
      if (this.drops === 0) {
        const text = this.touch ? 'Веди пальцем и отпусти' : 'Кликни, чтобы бросить';
        const tx = clamp(x, 120, Math.max(120, L.W - 120));
        // ниже красной линии: в начале партии это место в бассейне пустое
        const ty = L.boxTop + 56;
        ctx.save();
        ctx.globalAlpha = 0.82 + 0.18 * Math.sin(this.time * 0.005);
        ctx.font = `800 17px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(30,45,80,0.55)';
        ctx.strokeText(text, tx, ty);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, tx, ty);
        ctx.restore();
      }
    }

    const appear = Math.min(1, Math.max(0, this.time - this.previewBorn) / 220);
    const pop = appear < 1 ? Math.max(0.05, easeOutBack(appear)) : 1;
    // Мяч в лапах слегка покачивается в глубине, даже когда игра ждёт броска.
    const yaw = 0.35 + Math.sin(this.time * 0.0013) * 0.2;
    const pitch = -0.12 + Math.cos(this.time * 0.001) * 0.08;
    drawBeachBall(ctx, x, y, r, 0, tier, 1, pop, yaw, pitch, ballDetailSegments(this.balls.size, r));
    drawGull(ctx, x, y - r - 24, this.time, this.gullLift, true);
  }

  private drawFx(ctx: CanvasRenderingContext2D): void {
    const L = this.layout;

    for (const ring of this.rings) {
      const k = Math.min(1, ring.t / 480);
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r0 + (ring.r1 - ring.r0) * easeOutCubic(k), 0, TAU);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3 + (1 - k) * 3;
      ctx.stroke();
    }

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / (p.max * 0.7)));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fillStyle = p.color;
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const p of this.popups) {
      const k = p.t / p.life;
      const half = p.text.length * (p.big ? 8.5 : 6.5) + 8;
      const x = clamp(p.x, half, Math.max(half, L.W - half));
      const y = p.y - 16 - easeOutCubic(k) * 46;
      ctx.globalAlpha = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
      ctx.font = `800 ${p.big ? 28 : 22}px ${FONT}`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(30,45,80,0.65)';
      ctx.strokeText(p.text, x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }
}
