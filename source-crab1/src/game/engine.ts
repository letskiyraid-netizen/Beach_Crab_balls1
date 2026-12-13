import Matter from 'matter-js';
import { GameAudio } from './audio';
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

/** * Сама игра: физика, правила, ввод и отрисовка. * React только читает снимки состояния и вызывает start / pause / resume. */
export class BeachGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private layout: Layout;
  private readonly engine: Matter.Engine;
  private walls: Matter.Body[] = [];
  private readonly balls = new Map<number, BallInfo>();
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
      spinY: (Math.random() - 0.5) * 0.012,
      spinX: (Math.random() - 0.5) * 0.008,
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
        if (rel > 1.2) {
          // Столкновение добавляет небольшой объёмный занос, а не только вращение диска.
          const kick = Math.min(0.03, rel * 0.0025);
          ia.spinY = clamp(ia.spinY + (Math.random() - 0.5) * kick, -0.04, 0.04);
          ib.spinY = clamp(ib.spinY + (Math.random() - 0.5) * kick, -0.04, 0.04);
          ia.spinX = clamp(ia.spinX + (Math.random() - 0.5) * kick, -0.03, 0.03);
          ib.spinX = clamp(ib.spinX + (Math.random() - 0.5) * kick, -0.03, 0.03);
        }
        if (ia.tier === ib.tier && !ia.merging && !ib.merging) {
          ia.merging = true;
          ib.merging = true;
          this.pending.push([a, b]);
        }
      } else if (ia || ib) {
        const ball = ia ? a : b;
        const v = Math.hypot(ball.velocity.x, ball.velocity.y);
        if (v > 5) this.audio.playBounce(v);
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
