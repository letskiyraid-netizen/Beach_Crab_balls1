import {
  BookOpen,
  ChevronLeft,
  LayoutGrid,
  Music,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { Snapshot } from '../game/engine';
import type { AmbientMode } from '../game/audio';
import { tierOf } from '../game/tiers';
import { cn } from '../utils/cn';
import { BallCanvas, TierChain } from './BallCanvas';

const fmt = (n: number) => n.toLocaleString('ru-RU');

const isTouch =
  typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

function Shell({ children, late }: { children: ReactNode; late?: boolean }) {
  return (
    <div className={cn('absolute inset-0 z-20 overflow-y-auto', late ? 'overlay-late' : 'overlay')}>
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className={cn('panel w-full max-w-[400px] text-center', late ? 'animate-pop-late' : 'animate-pop')}
          role="dialog"
          aria-modal="true"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function PrimaryBtn({ onClick, icon, children }: { onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-3d btn-primary flex h-14 w-full items-center justify-center gap-2 rounded-full text-[18px] font-extrabold tracking-wide"
    >
      {icon}
      {children}
    </button>
  );
}

function SecondaryBtn({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-3d btn-secondary flex h-12 w-full items-center justify-center gap-2 rounded-full px-3 text-[15px] font-extrabold"
    >
      {icon}
      <span className="truncate">{children}</span>
    </button>
  );
}

function ToggleChip({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex h-11 items-center justify-center gap-2 rounded-2xl border text-[14px] font-extrabold transition duration-150 active:scale-[0.97]',
        active
          ? 'border-[#ffd9a8] bg-[#fff3dc] text-ink'
          : 'border-[#e3dccb] bg-[#f6f1e6] text-[#7d8a99]',
      )}
    >
      {icon}
      {label}: {active ? 'вкл' : 'выкл'}
    </button>
  );
}

/* ------------------------- Стартовый экран ------------------------- */

export function StartOverlay({
  snap,
  onStart,
  onResume,
  onStory,
  onCollection,
}: {
  snap: Snapshot;
  onStart: () => void;
  onResume: () => void;
  onStory: () => void;
  onCollection: () => void;
}) {
  return (
    <Shell>
      <div className="flex items-end justify-center gap-2">
        <BallCanvas tier={6} size={76} angle={-0.3} />
        <BallCanvas tier={3} size={54} angle={0.5} className="mb-1" />
        <BallCanvas tier={1} size={38} angle={0} className="mb-2" />
      </div>

      <h1 className="mt-3 text-[34px] font-extrabold leading-tight text-ink">Пляжные мячи</h1>
      <p className="mx-auto mt-2 max-w-[320px] text-[15px] leading-relaxed text-ink-soft">
        Бросай мячи в надувной бассейн. Два одинаковых при касании сливаются в следующий, более
        крупный. Не дай бассейну переполниться!
      </p>

      <TierChain maxTier={snap.unlocked} height={44} className="my-4" />

      {snap.hasSavedGame ? (
        <>
          <div className="mb-3 rounded-2xl border border-[#f3e3c4] bg-[#fff6e4] px-4 py-3 text-left">
            <div className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">
              Незаконченная партия
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <span className="text-[22px] font-extrabold tabular-nums text-ink">
                {fmt(snap.savedScore)} очков
              </span>
              <span className="truncate text-[13px] font-bold text-ink-soft">
                Лучший: {tierOf(snap.savedMaxTier).name}
              </span>
            </div>
          </div>
          <PrimaryBtn onClick={onResume} icon={<Play size={22} className="fill-current" />}>
            Продолжить
          </PrimaryBtn>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <SecondaryBtn onClick={onStart} icon={<RotateCcw size={18} />}>
              Заново
            </SecondaryBtn>
            <SecondaryBtn onClick={onStory} icon={<BookOpen size={18} />}>
              История
            </SecondaryBtn>
          </div>
        </>
      ) : (
        <>
          <PrimaryBtn onClick={onStart} icon={<Play size={22} className="fill-current" />}>
            Играть
          </PrimaryBtn>
          <div className="mt-3">
            <SecondaryBtn onClick={onStory} icon={<BookOpen size={18} />}>
              История и об игре
            </SecondaryBtn>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={onCollection}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#f3e3c4] bg-white/70 px-3 text-[14px] font-extrabold text-ink transition duration-150 hover:bg-[#fff3dc] active:scale-[0.98]"
      >
        <LayoutGrid size={17} />
        Коллекция мячей
        <span className="rounded-full bg-[#ffe3dc] px-2 py-0.5 text-[12px] text-coral">
          {snap.unlocked}/11
        </span>
      </button>

      <p className="mt-4 text-[13px] leading-relaxed text-ink-soft">
        {isTouch
          ? 'Веди пальцем, чтобы выбрать место, и отпусти — мяч упадёт.'
          : 'Мышь: двигай, чтобы прицелиться, клик — бросок. На клавиатуре: ← → и пробел.'}
      </p>
      {snap.best > 0 && (
        <p className="mt-2 flex items-center justify-center gap-1 text-[14px] font-extrabold text-[#a06d12]">
          <Trophy size={15} />
          Твой рекорд: {fmt(snap.best)}
        </p>
      )}
    </Shell>
  );
}

/* ------------------------- Возврат к сохранённой партии ------------------------- */

export function ResumeOverlay({
  snap,
  onResume,
  onRestart,
  onCollection,
}: {
  snap: Snapshot;
  onResume: () => void;
  onRestart: () => void;
  onCollection: () => void;
}) {
  const top = tierOf(snap.savedMaxTier);
  return (
    <Shell>
      <div className="badge mx-auto">Игра сохранена</div>
      <h2 className="mt-3 text-[30px] font-extrabold leading-tight text-ink">Продолжить?</h2>
      <p className="mx-auto mt-2 max-w-[300px] text-[15px] leading-relaxed text-ink-soft">
        Прошлая партия не закончилась. Можно вернуться к тому же бассейну или начать с чистого листа.
      </p>

      <div className="mt-4 text-[50px] font-extrabold leading-none tabular-nums text-coral">
        {fmt(snap.savedScore)}
      </div>
      <div className="mt-1 text-[13px] font-extrabold uppercase tracking-wider text-ink-soft">
        сохранённых очков
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 text-left">
        <div className="stat-card">
          <div className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">Слияний</div>
          <div className="mt-1 text-[22px] font-extrabold leading-none tabular-nums text-ink">
            {snap.merges}
          </div>
        </div>
        <div className="stat-card">
          <div className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">Лучший мяч</div>
          <div className="mt-1 truncate text-[16px] font-extrabold leading-none text-ink">{top.name}</div>
        </div>
      </div>

      <div className="mt-5">
        <PrimaryBtn onClick={onResume} icon={<Play size={22} className="fill-current" />}>
          Продолжить
        </PrimaryBtn>
      </div>
      <div className="mt-3">
        <SecondaryBtn onClick={onRestart} icon={<RotateCcw size={18} />}>
          Начать заново
        </SecondaryBtn>
      </div>
      <button
        type="button"
        onClick={onCollection}
        className="mt-3 inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-extrabold text-ink-soft transition duration-150 hover:bg-[#fff3dc] hover:text-ink active:scale-95"
      >
        <LayoutGrid size={16} />
        Коллекция: {snap.unlocked}/11
      </button>
      <p className="mt-3 text-[12px] leading-relaxed text-ink-soft">
        Партия хранится только на этом устройстве и исчезнет после проигрыша или новой игры.
      </p>
    </Shell>
  );
}

function AmbientChoice({
  value,
  selected,
  onClick,
}: {
  value: AmbientMode;
  selected: boolean;
  onClick: () => void;
}) {
  const labels: Record<AmbientMode, string> = {
    'surf-gulls': 'Прибой + чайки',
    waves: 'Только волны',
    breeze: 'Морской бриз',
    off: 'Только эффекты',
  };
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'min-h-10 rounded-xl border px-2 py-2 text-[12px] font-extrabold transition active:scale-[0.97]',
        selected
          ? 'border-[#e9b96a] bg-[#fff0cf] text-ink shadow-inner'
          : 'border-[#e3dccb] bg-[#f6f1e6] text-[#718092]',
      )}
    >
      {labels[value]}
    </button>
  );
}

/* ------------------------- Пауза ------------------------- */

export function PauseOverlay({
  snap,
  onResume,
  onRestart,
  onMenu,
  onMute,
  onMusic,
  onAmbient,
  onSfxVolume,
  onBackgroundVolume,
  onStory,
  onCollection,
}: {
  snap: Snapshot;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onMute: () => void;
  onMusic: (on: boolean) => void;
  onAmbient: (mode: AmbientMode) => void;
  onSfxVolume: (value: number) => void;
  onBackgroundVolume: (value: number) => void;
  onStory: () => void;
  onCollection: () => void;
}) {
  return (
    <Shell>
      <h2 className="text-[30px] font-extrabold leading-tight text-ink">Пауза</h2>
      <p className="mt-1 text-[15px] text-ink-soft">
        Очки: <span className="font-extrabold tabular-nums text-ink">{fmt(snap.score)}</span>
      </p>

      <div className="mt-5">
        <PrimaryBtn onClick={onResume} icon={<Play size={22} className="fill-current" />}>
          Продолжить
        </PrimaryBtn>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryBtn onClick={onRestart} icon={<RotateCcw size={18} />}>
          Заново
        </SecondaryBtn>
        <SecondaryBtn onClick={onMenu} icon={<ChevronLeft size={18} />}>
          В меню
        </SecondaryBtn>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <ToggleChip
          active={!snap.muted}
          label="Звук"
          icon={snap.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          onClick={onMute}
        />
        <ToggleChip active={snap.music} label="Музыка" icon={<Music size={16} />} onClick={() => onMusic(!snap.music)} />
      </div>

      <div className="mt-4 space-y-3 text-left">
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[12px] font-extrabold text-ink-soft">
            <span>Игровые эффекты</span><span className="tabular-nums">{snap.sfxVolume}%</span>
          </span>
          <input aria-label="Громкость игровых эффектов" type="range" min="0" max="150" step="5" value={snap.sfxVolume} onChange={(e) => onSfxVolume(Number(e.target.value))} className="w-full accent-[#e5a43b]" />
        </label>
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[12px] font-extrabold text-ink-soft">
            <span>Музыка и сопровождение</span><span className="tabular-nums">{snap.backgroundVolume}%</span>
          </span>
          <input aria-label="Громкость музыки и фонового сопровождения" type="range" min="0" max="150" step="5" value={snap.backgroundVolume} onChange={(e) => onBackgroundVolume(Number(e.target.value))} className="w-full accent-[#e5a43b]" />
        </label>
      </div>

      <div className="mt-4 text-left">
        <div className="mb-2 text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">Фоновое сопровождение</div>
        <div className="grid grid-cols-2 gap-2">
          {(['surf-gulls', 'waves', 'breeze', 'off'] as AmbientMode[]).map((mode) => (
            <AmbientChoice
              key={mode}
              value={mode}
              selected={snap.ambient === mode}
              onClick={() => onAmbient(mode)}
            />
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <SecondaryBtn onClick={onCollection} icon={<LayoutGrid size={17} />}>
          Коллекция {snap.unlocked}/11
        </SecondaryBtn>
        <SecondaryBtn onClick={onStory} icon={<BookOpen size={17} />}>
          История
        </SecondaryBtn>
      </div>
    </Shell>
  );
}

/* ------------------------- Конец игры ------------------------- */

export function GameOverOverlay({
  snap,
  onRestart,
  onMenu,
  onStory,
  onCollection,
}: {
  snap: Snapshot;
  onRestart: () => void;
  onMenu: () => void;
  onStory: () => void;
  onCollection: () => void;
}) {
  const top = tierOf(snap.maxTier);
  return (
    <Shell late>
      <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-[#ffe3dc] text-coral">
        <Waves size={30} />
      </div>

      <h2 className="text-[26px] font-extrabold leading-tight text-ink">Бассейн переполнен!</h2>

      {snap.newBest ? (
        <div className="badge mt-2">
          <Trophy size={16} />
          Новый рекорд!
        </div>
      ) : (
        <p className="mt-2 text-[14px] font-bold text-ink-soft">Рекорд: {fmt(snap.best)}</p>
      )}

      <div className="mt-3 text-[56px] font-extrabold leading-none tabular-nums text-coral">
        {fmt(snap.score)}
      </div>
      <div className="mt-1 text-[13px] font-extrabold uppercase tracking-wider text-ink-soft">очков</div>

      <div className="mt-4 grid grid-cols-[2fr_3fr] gap-2 text-left">
        <div className="stat-card">
          <div className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">Слияний</div>
          <div className="mt-1 text-[20px] font-extrabold leading-none tabular-nums text-ink">
            {snap.merges}
          </div>
        </div>
        <div className="stat-card">
          <div className="whitespace-nowrap text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">
            Лучший мяч
          </div>
          <div className="mt-1 truncate text-[16px] font-extrabold leading-none text-ink">{top.name}</div>
        </div>
      </div>

      <TierChain maxTier={snap.maxTier} height={40} className="mt-4" />

      <button
        type="button"
        onClick={onCollection}
        className="mx-auto mt-2 flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-extrabold text-ink-soft transition duration-150 hover:bg-[#fff3dc] hover:text-ink active:scale-95"
      >
        <LayoutGrid size={16} />
        Коллекция: {snap.unlocked}/11
      </button>

      <div className="mt-3">
        <PrimaryBtn onClick={onRestart} icon={<RotateCcw size={20} />}>
          Ещё раз
        </PrimaryBtn>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <SecondaryBtn onClick={onMenu} icon={<ChevronLeft size={18} />}>
          В меню
        </SecondaryBtn>
        <SecondaryBtn onClick={onStory} icon={<BookOpen size={18} />}>
          История
        </SecondaryBtn>
      </div>
    </Shell>
  );
}
