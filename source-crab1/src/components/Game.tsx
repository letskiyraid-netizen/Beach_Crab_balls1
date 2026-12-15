import { RotateCcw, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BeachGame, type Snapshot } from '../game/engine';
import CollectionOverlay from './CollectionOverlay';
import Hud from './Hud';
import { GameOverOverlay, PauseOverlay, ResumeOverlay, StartOverlay } from './Overlays';
import StoryModal from './StoryModal';

function CrashPanel() {
  return (
    <div className="overlay absolute inset-0 z-50 flex items-center justify-center p-6">
      <div className="panel w-full max-w-[380px] text-center">
        <h2 className="text-[22px] font-extrabold text-ink">Игра остановилась</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
          Внутри произошла ошибка. Перезапусти страницу — рекорд сохранён.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-3d btn-primary mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[16px] font-extrabold"
        >
          <RotateCcw size={18} />
          Перезапустить
        </button>
      </div>
    </div>
  );
}

function KeyHint() {
  return (
    <div className="keys-hint pointer-events-none absolute bottom-4 left-4 z-10 items-center gap-3">
      <span className="flex items-center gap-1">
        <kbd className="kbd">←</kbd>
        <kbd className="kbd">→</kbd>
        прицел
      </span>
      <span className="flex items-center gap-1">
        <kbd className="kbd">Пробел</kbd>
        бросок
      </span>
    </div>
  );
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<BeachGame | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [story, setStory] = useState(false);
  const [collection, setCollection] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingDuration] = useState(() => 1700 + Math.floor(Math.random() * 2300));
  const [loadingScene] = useState(() => Math.floor(Math.random() * 3));
  const loadingMessages = [
    'Краб готовит пляж к игре…',
    'Мячи собираются на старт…',
    'Чайка проверяет бассейн…',
  ];
  const resumeAfterStory = useRef(false);
  const resumeAfterCollection = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new BeachGame(canvas);
    gameRef.current = game;
    const unsubscribe = game.subscribe(() => setSnap(game.getSnapshot()));
    setSnap(game.getSnapshot());
    const splashTimer = window.setTimeout(() => setLoading(false), loadingDuration);
    return () => {
      window.clearTimeout(splashTimer);
      unsubscribe();
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  // Пока открыта история или коллекция, игра не реагирует на клавиатуру и касания холста.
  useEffect(() => {
    gameRef.current?.setLocked(story || collection);
  }, [story, collection]);

  // Во время чтения игра ставится на паузу, а потом продолжает — если не была на паузе раньше.
  const openStory = () => {
    const g = gameRef.current;
    if (!g) return;
    resumeAfterStory.current = g.getSnapshot().status === 'playing';
    if (resumeAfterStory.current) g.pause();
    setStory(true);
  };

  const closeStory = () => {
    setStory(false);
    const g = gameRef.current;
    if (g && resumeAfterStory.current) g.resume();
    resumeAfterStory.current = false;
  };

  const openCollection = () => {
    const g = gameRef.current;
    if (!g) return;
    resumeAfterCollection.current = g.getSnapshot().status === 'playing';
    if (resumeAfterCollection.current) g.pause();
    setCollection(true);
  };

  const closeCollection = () => {
    setCollection(false);
    const g = gameRef.current;
    if (g && resumeAfterCollection.current) g.resume();
    resumeAfterCollection.current = false;
  };

  const g = gameRef.current;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#3fa6e3]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none select-none"
        aria-label="Игровое поле: надувной бассейн с мячами"
      />

      {loading && (
        <div className={`game-splash splash-scene-${loadingScene}`} role="status" aria-label="Загрузка игры">
          <div className="splash-sun" />
          <div className="splash-cloud splash-cloud-one" />
          <div className="splash-cloud splash-cloud-two" />
          <div className="splash-brand">BEACH CRAB BALLS</div>
          <div className="splash-subtitle">Пляжное приключение начинается!</div>
          <div className="splash-illustration" aria-hidden="true">
            <span className="splash-palm">🌴</span>
            <span className="splash-crab">🦀</span>
            <span className="splash-ball splash-ball-one">⚽</span>
            <span className="splash-ball splash-ball-two">🏖️</span>
            <span className="splash-shell">🐚</span>
          </div>
          <div className="splash-message">{loadingMessages[loadingScene]}</div>
          <div className="splash-progress">
            <div className="splash-progress-fill" style={{ animationDuration: `${loadingDuration}ms` }} />
          </div>
          <div className="splash-dots"><span /><span /><span /></div>
        </div>
      )}

      {snap && g && !loading && (
        <>
          <Hud
            snap={snap}
            onPause={() => g.togglePause()}
            onMute={() => g.toggleMute()}
            onStory={openStory}
            onCollection={openCollection}
          />
          <KeyHint />
          {snap.status === 'resume' && (
            <ResumeOverlay
              snap={snap}
              onResume={() => g.resumeSaved()}
              onRestart={() => g.start()}
              onCollection={openCollection}
            />
          )}
          {snap.status === 'menu' && (
            <StartOverlay
              snap={snap}
              onStart={() => g.start()}
              onResume={() => g.resumeSaved()}
              onStory={openStory}
              onCollection={openCollection}
            />
          )}
          {snap.status === 'paused' && (
            <PauseOverlay
              snap={snap}
              onResume={() => g.resume()}
              onRestart={() => g.start()}
              onMenu={() => g.toMenu()}
              onMute={() => g.toggleMute()}
              onMusic={(on) => g.setMusic(on)}
              onAmbient={(mode) => g.setAmbient(mode)}
              onSfxVolume={(value) => g.setSfxVolume(value)}
              onBackgroundVolume={(value) => g.setBackgroundVolume(value)}
              onStory={openStory}
              onCollection={openCollection}
            />
          )}
          {snap.status === 'over' && (
            <GameOverOverlay
              snap={snap}
              onRestart={() => g.start()}
              onMenu={() => g.toMenu()}
              onStory={openStory}
              onCollection={openCollection}
            />
          )}
          {snap.crashed && <CrashPanel />}
        </>
      )}

      {story && snap && <StoryModal unlocked={snap.unlocked} onClose={closeStory} />}
      {collection && snap && <CollectionOverlay unlocked={snap.unlocked} onClose={closeCollection} />}

      <div className="rotate-hint fixed inset-0 z-50 flex-col items-center justify-center gap-3 bg-[#fffbf2] p-8 text-center">
        <Smartphone size={56} className="rotate-90 text-coral" />
        <p className="text-[20px] font-extrabold text-ink">Поверни телефон вертикально</p>
        <p className="text-[15px] leading-relaxed text-ink-soft">
          Так бассейн поместится целиком и играть будет удобнее.
        </p>
      </div>
    </div>
  );
}
