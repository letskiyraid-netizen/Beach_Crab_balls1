/**
 * Таблица уровней мячей.
 * r     — радиус в игровых единицах (ширина бассейна = 400).
 * score — очки за то, что этот мяч появился в результате слияния.
 * panels — цвета шести «долек» мяча, phase — сдвиг долек (в радианах).
 */

export type Panels = [string, string, string, string, string, string];

export interface Tier {
  id: number;
  name: string;
  r: number;
  score: number;
  panels: Panels;
  phase: number;
  glow: string;
}

/**
 * Дольки идут по кругу тройками «светлая, белая, основная».
 * Спереди видны три: белая и светлая по бокам, основная — в центре.
 * Так уровень узнаётся по цвету середины мяча.
 */
const STRIPE = (base: string, light: string): Panels => [
  light,
  '#ffffff',
  base,
  light,
  '#ffffff',
  base,
];

const THREE_VISIBLE = Math.PI / 6;

export const TIERS: Tier[] = [
  { id: 1, name: 'Коралловый', r: 16, score: 1, panels: STRIPE('#ff6b57', '#ffa08f'), phase: THREE_VISIBLE, glow: '#ff6b57' },
  { id: 2, name: 'Апельсиновый', r: 22, score: 3, panels: STRIPE('#ff9326', '#ffbd6b'), phase: THREE_VISIBLE, glow: '#ff9326' },
  { id: 3, name: 'Солнечный', r: 28, score: 6, panels: STRIPE('#ffc636', '#ffe28f'), phase: THREE_VISIBLE, glow: '#ffc636' },
  { id: 4, name: 'Лаймовый', r: 35, score: 10, panels: STRIPE('#8fd12e', '#bcea6e'), phase: THREE_VISIBLE, glow: '#8fd12e' },
  { id: 5, name: 'Мятный', r: 42, score: 15, panels: STRIPE('#22c7a1', '#72e4c8'), phase: THREE_VISIBLE, glow: '#22c7a1' },
  { id: 6, name: 'Небесный', r: 50, score: 21, panels: STRIPE('#2fa6ff', '#88caff'), phase: THREE_VISIBLE, glow: '#2fa6ff' },
  { id: 7, name: 'Океанский', r: 58, score: 28, panels: STRIPE('#2a63d9', '#6d98ea'), phase: THREE_VISIBLE, glow: '#2a63d9' },
  { id: 8, name: 'Лавандовый', r: 67, score: 36, panels: STRIPE('#8c5cf0', '#bb9af6'), phase: THREE_VISIBLE, glow: '#8c5cf0' },
  { id: 9, name: 'Розовый', r: 77, score: 45, panels: STRIPE('#f04e9c', '#ff90c4'), phase: THREE_VISIBLE, glow: '#f04e9c' },
  { id: 10, name: 'Алый', r: 88, score: 55, panels: STRIPE('#e23a3a', '#ff7a7a'), phase: THREE_VISIBLE, glow: '#e23a3a' },
  {
    id: 11,
    name: 'Радуга',
    r: 100,
    score: 66,
    panels: ['#ff5a5a', '#ffa63a', '#ffe23f', '#5fd35a', '#3fa9f5', '#9b5de5'],
    phase: 0,
    glow: '#ffe23f',
  },
];

export const MAX_TIER = TIERS.length;

/** Какие уровни могут выпасть следующими (как в оригинальной Suika Game). */
export const RANDOM_POOL = 5;

export function randomTier(): number {
  return 1 + Math.floor(Math.random() * RANDOM_POOL);
}

export function tierOf(id: number): Tier {
  return TIERS[Math.min(MAX_TIER, Math.max(1, Math.round(id))) - 1];
}
