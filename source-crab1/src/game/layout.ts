/**
 * Игровые координаты не зависят от размера экрана:
 * ширина бассейна всегда 400 единиц, а масштаб подбирается так,
 * чтобы бассейн и зона броска поместились и на телефоне, и на десктопе.
 */
export const BOX_W = 400;
export const BOX_H = 492;
/** Толщина надувного борта. */
export const TUBE = 32;
/** Ширина всей игровой колонки (бассейн + два борта). */
export const COLUMN_W = BOX_W + TUBE * 2;
/** Минимальная логическая высота: HUD + зона броска + бассейн + песок. */
export const MIN_H = 910;
/** Песок под бассейном: с запасом, чтобы облачко речи краба не закрывало нижние мячи. */
export const BOTTOM_PAD = 124;
/** Запасы картинки бассейна (для теней и круглых торцов борта). */
export const POOL_PAD = 6;
export const POOL_TOP = 24;

export interface Layout {
  /** Сколько CSS-пикселей в одной игровой единице. */
  scale: number;
  dpr: number;
  W: number;
  H: number;
  boxLeft: number;
  boxRight: number;
  boxTop: number;
  boxBottom: number;
  /** Высота, на которой висит мяч перед броском. */
  dropY: number;
  /** Красная линия: мяч выше неё — путь к проигрышу. */
  lineY: number;
}

export function computeLayout(cssW: number, cssH: number, dpr: number): Layout {
  const scale = Math.max(0.1, Math.min(cssW / COLUMN_W, cssH / MIN_H));
  const W = cssW / scale;
  const H = cssH / scale;
  const boxLeft = (W - BOX_W) / 2;
  const boxRight = boxLeft + BOX_W;
  const boxBottom = H - BOTTOM_PAD;
  const boxTop = boxBottom - BOX_H;
  return {
    scale,
    dpr,
    W,
    H,
    boxLeft,
    boxRight,
    boxTop,
    boxBottom,
    dropY: boxTop - 54,
    /** Линия чуть выше борта: мяч должен выступить над ним, чтобы начался отсчёт. */
    lineY: boxTop - 8,
  };
}
