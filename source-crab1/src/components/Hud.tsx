import { BookOpen, ChevronRight, Pause, Trophy, Volume2, VolumeX } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Snapshot } from '../game/engine';
import { TIERS } from '../game/tiers';
import { BallCanvas, TierChain } from './BallCanvas';

interface HudProps {
  snap: Snapshot;
  onPause: () => void;
  onMute: () => void;
  onStory: () => void;
  onCollection: () => void;
}

const fmt = (n: number) => n.toLocaleString('ru-RU');

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        // снимаем фокус, чтобы пробел дальше бросал мяч, а не нажимал кнопку
        e.currentTarget.blur();
        onClick();
      }}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-[0_2px_0_rgba(30,58,95,0.14)] transition duration-150 hover:bg-[#fff3dc] active:scale-90"
    >
      {children}
    </button>
  );
}

export default function Hud({ snap, onPause, onMute, onStory, onCollection }: HudProps) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center px-3"
      style={{ paddingTop: 'max(10px, env(safe-area-inset-top))' }}
    >
      <div className="hud-panel pointer-events-auto w-full max-w-[480px] px-3 py-2">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">Очки</div>
            <div className="text-[28px] font-extrabold leading-none tabular-nums text-ink">{fmt(snap.score)}</div>
            <div className="mt-1 flex items-center gap-1 truncate text-[12px] font-bold text-ink-soft">
              <Trophy size={12} className="shrink-0 text-[#e0a23a]" />
              <span className="truncate">рекорд {fmt(snap.best)}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center">
            <div className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">Дальше</div>
            <BallCanvas tier={snap.next} size={46} />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <IconButton label={snap.muted ? 'Включить звук' : 'Выключить звук'} onClick={onMute}>
              {snap.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </IconButton>
            <IconButton label="История и об игре" onClick={onStory}>
              <BookOpen size={18} />
            </IconButton>
            <IconButton label="Пауза" onClick={onPause}>
              <Pause size={18} />
            </IconButton>
          </div>
        </div>

        <button
          type="button"
          aria-label={`Коллекция мячей: открыто ${snap.unlocked} из ${TIERS.length}`}
          onClick={(e) => {
            e.currentTarget.blur();
            onCollection();
          }}
          className="mt-1 flex w-full items-center gap-1 rounded-xl bg-[#fff3dc] px-2 py-1 text-left transition duration-150 hover:bg-[#ffe9bd] active:scale-[0.99]"
        >
          <div className="hud-chain min-w-0 flex-1">
            <TierChain maxTier={snap.unlocked} height={30} />
          </div>
          <ChevronRight size={15} className="shrink-0 text-ink-soft" />
        </button>
      </div>
    </div>
  );
}
