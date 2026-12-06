import { BookHeart, Compass, Heart, Sparkles, Sun, Trophy, Waves, X } from 'lucide-react';
import { useRef, useState, type ComponentType } from 'react';
import { cn } from '../utils/cn';
import { BallCanvas, TierChain } from './BallCanvas';
import StoryScene, { type SceneKind } from './StoryScene';

interface Chapter {
  scene: SceneKind;
  badge: string;
  title: string;
  text: string;
  quote?: string;
}

const CHAPTERS: Chapter[] = [
  {
    scene: 'dream',
    badge: 'Глава 1',
    title: 'Чудо после летнего шторма',
    text: 'Однажды тёплым вечером волна вынесла на берег Солнечной бухты невиданное сокровище — огромный Радужный мяч величиной с пляжный зонтик! В его разноцветных боках отражались облака, закат и сам маленький крабик Клеша. Такого великана хватило бы, чтобы укрыть прохладной тенью всех друзей на пляже.',
    quote: '«У меня восемь лапок и одна большая мечта!» — прошептал Клеша.',
  },
  {
    scene: 'wind',
    badge: 'Глава 2',
    title: 'Озорной утренний бриз',
    text: 'Всю ночь крабик стерег свою находку, но на рассвете налетел шальной морской ветер, подхватил лёгкий шар и унёс далеко за горизонт — туда, где ходят белые парусники. Короткие лапки умели быстро бегать только по песку, и догнать беглеца по волнам Клеша никак не мог.',
  },
  {
    scene: 'gull',
    badge: 'Глава 3',
    title: 'Секрет чайки Марты',
    text: 'На помощь прилетела чайка Марта — главная искательница пляжных диковинок. Она притащила на берег полосатый надувной бассейн и раскрыла старую тайну бухты: если столкнуть в нём два одинаковых мячика, морское волшебство соединит их в один — крупнее и ярче прежнего!',
  },
  {
    scene: 'rainbow',
    badge: 'Глава 4',
    title: 'От коралловой крошки до Радуги',
    text: 'С того дня Клеша дежурит у бассейна с утра до заката: подбадривает тебя, волнуется, когда гора мячей подбирается к верхнему краю, и поднимает клешни при каждом новом открытии. Помоги ему пройти все одиннадцать ступеней и снова вырастить легендарный Радужный мяч!',
    quote: 'Секрет бухты: если в бассейне встретятся сразу два Радужных мяча, они устроят праздничный салют и подарят +200 бонусных очков!',
  },
];

interface Feature {
  icon: ComponentType<{ size?: number }>;
  title: string;
  text: string;
}

const FEATURES: Feature[] = [
  {
    icon: Sun,
    title: 'Живая физика летнего пляжа',
    text: 'Надувные мячи упруго сталкиваются, пружинят, расталкивают соседей и реалистично перекатываются во всех направлениях.',
  },
  {
    icon: Trophy,
    title: 'Коллекция из 11 солнечных мячей',
    text: 'От озорного Кораллового малыша до сияющей Радуги — каждый впервые собранный уровень навсегда остаётся в твоей коллекции.',
  },
  {
    icon: Heart,
    title: 'Обаятельные обитатели бухты',
    text: 'Чайка Марта бережно подаёт новые шары сверху, а разговорчивый крабик Клеша комментирует рекорды, опасные моменты и каждое открытие.',
  },
  {
    icon: Waves,
    title: 'Отдых в удобном темпе',
    text: 'Шум ласкового прибоя, ненавязчивая курортная мелодия и автоматическое сохранение незаконченной партии — возвращайся к игре в любую свободную минуту.',
  },
];

const TIPS: string[] = [
  'Старайся собирать самые крупные мячи ближе к одному борту — так цепочка слияний складывается сама собой.',
  'Не запирай крошечные шарики под тяжёлыми великанами: им будет трудно встретиться с парой.',
  'Следи за красной пунктирной линией сверху — если мячи задержатся над ней, бассейн переполнится!',
];

interface StoryModalProps {
  unlocked: number;
  onClose: () => void;
}

export default function StoryModal({ unlocked, onClose }: StoryModalProps) {
  const [tab, setTab] = useState<'story' | 'about'>('story');
  const scrollRef = useRef<HTMLDivElement>(null);

  const switchTab = (next: 'story' | 'about') => {
    setTab(next);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  return (
    <div
      className="overlay absolute inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="История и об игре"
    >
      <div className="panel animate-pop flex max-h-[92dvh] w-full max-w-[540px] flex-col rounded-b-none sm:rounded-[28px]">
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ffe9a8] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7a5a00]">
              <Sparkles size={12} />
              Солнечная бухта
            </div>
            <h2 className="mt-1.5 text-[23px] font-extrabold leading-tight text-ink">
              Пляжные мячи
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff3dc] text-ink transition duration-150 hover:bg-[#ffe6b8] active:scale-90"
          >
            <X size={20} />
          </button>
        </header>

        {/* Переключатель разделов */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#f5ebd6] p-1">
          <button
            type="button"
            onClick={() => switchTab('story')}
            className={cn(
              'flex h-10 items-center justify-center gap-1.5 rounded-xl text-[14px] font-extrabold transition duration-150',
              tab === 'story'
                ? 'bg-white text-ink shadow-[0_2px_8px_rgba(30,58,95,0.12)]'
                : 'text-ink-soft hover:text-ink',
            )}
          >
            <BookHeart size={16} className={tab === 'story' ? 'text-coral' : ''} />
            Мечта крабика
          </button>
          <button
            type="button"
            onClick={() => switchTab('about')}
            className={cn(
              'flex h-10 items-center justify-center gap-1.5 rounded-xl text-[14px] font-extrabold transition duration-150',
              tab === 'about'
                ? 'bg-white text-ink shadow-[0_2px_8px_rgba(30,58,95,0.12)]'
                : 'text-ink-soft hover:text-ink',
            )}
          >
            <Compass size={16} className={tab === 'about' ? 'text-coral' : ''} />
            Об игре
          </button>
        </div>

        <div ref={scrollRef} className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === 'story' ? (
            <div className="space-y-6">
              {CHAPTERS.map((ch) => (
                <article
                  key={ch.title}
                  className="rounded-2xl border border-[#f2e2c4] bg-[#fffaf0] p-3.5 text-left"
                >
                  <StoryScene kind={ch.scene} />
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-[#ffe3dc] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-coral">
                      {ch.badge}
                    </span>
                    <h3 className="min-w-0 text-[17px] font-extrabold leading-snug text-ink">
                      {ch.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{ch.text}</p>
                  {ch.quote && (
                    <p className="mt-2.5 rounded-xl bg-[#fff2d6] px-3 py-2 text-[13px] font-bold leading-snug text-[#7a5210]">
                      {ch.quote}
                    </p>
                  )}
                </article>
              ))}

              <button
                type="button"
                onClick={() => switchTab('about')}
                className="btn-3d btn-secondary flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] font-extrabold"
              >
                <Compass size={16} />
                Узнать об игре и советы Клеши
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-left">
              {/* Пресс-релизный лид */}
              <section className="rounded-2xl border border-[#f2e2c4] bg-gradient-to-br from-[#fff8e8] to-[#ffefe4] p-4">
                <div className="flex items-center gap-3">
                  <BallCanvas tier={11} size={58} angle={-0.25} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-coral">
                      Официальный релиз · Головоломка для всей семьи
                    </div>
                    <h3 className="mt-0.5 text-[18px] font-extrabold leading-snug text-ink">
                      Лето, которое всегда под рукой
                    </h3>
                  </div>
                </div>
                <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                  <strong className="font-extrabold text-ink">«Пляжные мячи»</strong> — солнечная
                  аркадная головоломка о тёплом море, упругих разноцветных шарах и маленьком крабике с
                  большой мечтой. Направляй чайку Марту, отпускай мячи в надувной бассейн и соединяй
                  одинаковые пары, наблюдая, как крошечные шарики превращаются в настоящих пляжных
                  великанов.
                </p>
                <div className="mt-3 rounded-xl bg-white/75 px-3 py-2">
                  <TierChain maxTier={unlocked} height={32} />
                </div>
              </section>

              {/* Ключевые особенности */}
              <section className="space-y-2.5">
                <h3 className="text-[16px] font-extrabold text-ink">Почему в бухте хочется остаться</h3>
                {FEATURES.map((f) => (
                  <div
                    key={f.title}
                    className="flex gap-3 rounded-2xl border border-[#f3e3c4] bg-[#fffaf0] p-3"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ffe3dc] text-coral">
                      <f.icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-extrabold leading-snug text-ink">{f.title}</div>
                      <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-soft">{f.text}</p>
                    </div>
                  </div>
                ))}
              </section>

              {/* Советы от крабика */}
              <section className="rounded-2xl border border-[#f3e3c4] bg-[#fff6e4] p-3.5">
                <h3 className="text-[15px] font-extrabold text-ink">Три подсказки от крабика Клеши</h3>
                <ul className="mt-2 space-y-2">
                  {TIPS.map((tip, idx) => (
                    <li key={tip} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-soft">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-coral text-[11px] font-extrabold text-white">
                        {idx + 1}
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>

        <footer className="pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-3d btn-primary h-12 w-full rounded-full text-[16px] font-extrabold"
          >
            В игру!
          </button>
        </footer>
      </div>
    </div>
  );
}
