import { Check, Lock, Sparkles, X } from 'lucide-react';
import { TIERS } from '../game/tiers';
import { cn } from '../utils/cn';
import { BallCanvas } from './BallCanvas';

interface CollectionOverlayProps {
  unlocked: number;
  onClose: () => void;
}

export default function CollectionOverlay({ unlocked, onClose }: CollectionOverlayProps) {
  const complete = unlocked >= TIERS.length;

  return (
    <div
      className="overlay absolute inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Коллекция мячей"
    >
      <div className="panel animate-pop flex max-h-[92dvh] w-full max-w-[560px] flex-col rounded-b-none sm:rounded-[28px]">
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[24px] font-extrabold leading-tight text-ink">Коллекция мячей</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-ink-soft">
              Сливайте одинаковые мячи, чтобы открывать следующие уровни. Коллекция сохраняется между партиями.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть коллекцию"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff3dc] text-ink transition duration-150 hover:bg-[#ffe6b8] active:scale-90"
          >
            <X size={20} />
          </button>
        </header>

        <div className="mt-4 rounded-2xl border border-[#f3e3c4] bg-[#fff6e4] p-3">
          <div className="flex items-center justify-between gap-3 text-[14px] font-extrabold text-ink">
            <span>Открыто {unlocked} из {TIERS.length}</span>
            {complete && (
              <span className="flex items-center gap-1 text-[13px] text-[#a06d12]">
                <Sparkles size={15} />
                Всё собрано!
              </span>
            )}
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#eadcc1]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#ff8a65] via-[#ffc636] to-[#22c7a1] transition-[width] duration-500"
              style={{ width: `${(unlocked / TIERS.length) * 100}%` }}
            />
          </div>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TIERS.map((tier) => {
              const open = tier.id <= unlocked;
              const newest = open && tier.id === unlocked;
              return (
                <div
                  key={tier.id}
                  className={cn(
                    'relative rounded-2xl border p-3 text-center transition duration-200',
                    open
                      ? newest
                        ? 'border-[#ff9b87] bg-[#fff1e8] shadow-[0_4px_14px_rgba(255,107,87,0.14)]'
                        : 'border-[#f3e3c4] bg-[#fffaf0]'
                      : 'border-dashed border-[#ddd5c5] bg-[#f6f1e6]',
                  )}
                >
                  <div className="relative mx-auto flex h-[62px] w-[62px] items-center justify-center">
                    <BallCanvas
                      tier={tier.id}
                      size={62}
                      angle={-0.35 + tier.id * 0.17}
                      className={open ? '' : 'opacity-25 grayscale'}
                    />
                    {!open && (
                      <span className="absolute inset-0 flex items-center justify-center text-[#7d8a99]">
                        <Lock size={20} />
                      </span>
                    )}
                  </div>

                  <div className="mt-1 truncate text-[14px] font-extrabold leading-tight text-ink">
                    {open ? tier.name : 'Не открыт'}
                  </div>
                  <div
                    className={cn(
                      'mt-1 flex items-center justify-center gap-1 text-[11px] font-bold',
                      open ? 'text-[#3f8f68]' : 'text-[#8b97a5]',
                    )}
                  >
                    {open ? <Check size={12} /> : <Lock size={11} />}
                    {open ? `Уровень ${tier.id}` : `Уровень ${tier.id} закрыт`}
                  </div>
                  {newest && (
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                      новый
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <footer className="pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-3d btn-primary h-12 w-full rounded-full text-[16px] font-extrabold"
          >
            Понятно
          </button>
        </footer>
      </div>
    </div>
  );
}
