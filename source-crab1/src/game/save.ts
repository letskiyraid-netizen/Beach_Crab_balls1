const SETTINGS_KEY = 'beach-balls-save-v1';
const SESSION_KEY = 'beach-balls-session-v1';
const SESSION_VERSION = 1;

export type AmbientMode = 'surf-gulls' | 'waves' | 'breeze' | 'off';

export interface SaveData {
  best: number;
  muted: boolean;
  music: boolean;
  ambient: AmbientMode;
  sfxVolume: number;
  backgroundVolume: number;
  /** Самый большой мяч, который игрок открыл за все партии. */
  unlocked: number;
}

/** Один мяч в снимке. x/y — относительно левого/нижнего края бассейна. */
export interface SavedBall {
  tier: number;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  yaw: number;
  pitch: number;
  spinY: number;
  spinX: number;
  over: number;
  grace: number;
}

export interface SessionData {
  version: number;
  savedAt: number;
  score: number;
  merges: number;
  drops: number;
  maxTier: number;
  current: number;
  next: number;
  cooldown: number;
  aimRatio: number;
  newBest: boolean;
  balls: SavedBall[];
}

const DEFAULTS: SaveData = { best: 0, muted: false, music: true, ambient: 'surf-gulls', sfxVolume: 115, backgroundVolume: 130, unlocked: 1 };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULTS };
    const d = JSON.parse(raw) as Partial<SaveData> | null;
    return {
      best: finite(d?.best) && d.best >= 0 ? Math.floor(d.best) : 0,
      muted: !!d?.muted,
      music: d?.music !== false,
      ambient: d?.ambient === 'waves' || d?.ambient === 'breeze' || d?.ambient === 'off' ? d.ambient : 'surf-gulls',
      sfxVolume: finite(d?.sfxVolume) ? Math.max(0, Math.min(150, Math.round(d.sfxVolume))) : 115,
      backgroundVolume: finite(d?.backgroundVolume) ? Math.max(0, Math.min(150, Math.round(d.backgroundVolume))) : 130,
      unlocked: intIn(d?.unlocked, 1, 11) ? d.unlocked : 1,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeSave(patch: Partial<SaveData>): void {
  try {
    const next = { ...loadSave(), ...patch };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    /* приватный режим или переполненное хранилище — игра продолжается без сохранения */
  }
}

/** Ничего не пишем, если партия ещё не началась или уже закончилась. */
export function saveSession(data: SessionData): boolean {
  try {
    if (data.drops <= 0 || data.balls.length > 300) return false;
    localStorage.setItem(SESSION_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadSession(): SessionData | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<SessionData> | null;
    if (!d || d.version !== SESSION_VERSION) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    if (
      !finite(d.savedAt) ||
      !finite(d.score) || d.score < 0 ||
      !intIn(d.merges, 0, 1_000_000) ||
      !intIn(d.drops, 1, 1_000_000) ||
      !intIn(d.maxTier, 1, 11) ||
      !intIn(d.current, 1, 5) ||
      !intIn(d.next, 1, 5) ||
      !finite(d.cooldown) || d.cooldown < 0 || d.cooldown > 5000 ||
      !finite(d.aimRatio) || d.aimRatio < 0 || d.aimRatio > 1 ||
      !Array.isArray(d.balls) || d.balls.length > 300
    ) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }

    const balls: SavedBall[] = [];
    for (const b of d.balls) {
      if (
        !b ||
        !intIn(b.tier, 1, 11) ||
        !finite(b.x) || Math.abs(b.x) > 700 ||
        !finite(b.y) || Math.abs(b.y) > 1400 ||
        !finite(b.angle) ||
        !finite(b.vx) || Math.abs(b.vx) > 40 ||
        !finite(b.vy) || Math.abs(b.vy) > 40 ||
        !finite(b.yaw) || !finite(b.pitch) ||
        !finite(b.spinY) || Math.abs(b.spinY) > 0.1 ||
        !finite(b.spinX) || Math.abs(b.spinX) > 0.1 ||
        !finite(b.over) || b.over < 0 || b.over > 5000 ||
        !finite(b.grace) || b.grace < 0 || b.grace > 5000
      ) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      balls.push({
        tier: b.tier,
        x: b.x,
        y: b.y,
        angle: b.angle,
        vx: b.vx,
        vy: b.vy,
        yaw: b.yaw,
        pitch: b.pitch,
        spinY: b.spinY,
        spinX: b.spinX,
        over: b.over,
        grace: b.grace,
      });
    }

    return {
      version: SESSION_VERSION,
      savedAt: d.savedAt,
      score: Math.floor(d.score),
      merges: d.merges,
      drops: d.drops,
      maxTier: d.maxTier,
      current: d.current,
      next: d.next,
      cooldown: d.cooldown,
      aimRatio: d.aimRatio,
      newBest: !!d.newBest,
      balls,
    };
  } catch {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
