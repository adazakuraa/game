/**
 * エリア選択の「大きな一枚」の絵：海底の形・遠くの影・天井・光の筋・シルエットの並べ方を、エリアごとに変える。
 * 形は clip-path の polygon（座標は % ）。spots は大きい順の生き物から 4 つの置き場所（x・y は左上、w は幅）。
 */
export interface AreaHero {
  /** 手前の海底（高さ %・濃さ・形） */ floor: { h: number; a: number; poly: string };
  /** 遠くの影（形。なければ出さない） */ far?: { h: number; a: number; poly: string };
  /** 天井・水面の下（氷・鍾乳石・マングローブの根） */ ceil?: { h: number; a: number; poly: string };
  /** 光の筋（CSS の背景） */ rays: string;
  /** 生き物のシルエットの置き場所 */ spots: { x: number; y: number; w: number }[];
}

/** 点の並び（% 座標）を polygon にする */
const poly = (pts: [number, number][]): string => `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
/** 左から右への「稜線」を、形のかたまりのいちばん高いところでつないで polygon にする（下は 100%）。dome＝丸い塊、finger＝先の丸い指、branch＝3 本に分かれた枝 */
type Feat = { k: 'dome' | 'finger' | 'branch'; c: number; w: number; h: number };
const skyline = (feats: Feat[]): string => {
  const top = (x: number): number => {
    let y = 100;
    for (const f of feats) {
      const d = (x - f.c) / f.w;
      if (f.k === 'dome') { if (Math.abs(d) < 1) y = Math.min(y, 100 - f.h * Math.sqrt(1 - d * d)); }
      else if (f.k === 'finger') { if (Math.abs(d) < 1) y = Math.min(y, 100 - f.h + 7 * d * d); }
      else for (const [dx, hh] of [[-1, 0.78], [0, 1], [1, 0.68]] as [number, number][]) {
        const e = (x - f.c - dx * f.w * 1.6) / (f.w * 0.5);
        if (Math.abs(e) < 1) y = Math.min(y, 100 - f.h * hh + 6 * e * e);
        if (Math.abs(d) < 0.9) y = Math.min(y, 100 - f.h * 0.45);   // 枝のつけ根
      }
    }
    return y;
  };
  const pts: [number, number][] = [[0, 100]];
  for (let x = 0; x <= 100; x += 1) pts.push([x, Math.round(top(x) * 10) / 10]);
  pts.push([100, 100]);
  return poly(pts);
};
/** 細い海藻の列：x は根もとの位置、h は高さ（% 。大きいほど高く伸びる） */
const strands = (xs: [number, number][]): string => {
  const pts: [number, number][] = [[0, 100]];
  for (const [x, h] of xs) pts.push([x - 2.4, 100], [x - 0.6, 100 - h * 0.6], [x + 0.4, 100 - h], [x + 0.9, 100 - h * 0.55], [x + 2.4, 100]);
  pts.push([100, 100]);
  return poly(pts);
};

const rays = (deg: number, stops: [number, number][], a: number): string =>
  `linear-gradient(${deg}deg, transparent 0%, ${stops.map(([p, w]) => `transparent ${p - w}%, rgba(255,255,255,${a}) ${p}%, transparent ${p + w}%`).join(', ')}, transparent 100%)`;
const R_DEFAULT = 'linear-gradient(100deg, transparent 8%, rgba(255,255,255,.16) 12%, transparent 22%, transparent 44%, rgba(255,255,255,.12) 48%, transparent 56%, transparent 74%, rgba(255,255,255,.14) 80%, transparent 90%)';

export const AREA_HERO: Record<string, AreaHero> = {
  // 浅い・明るい・なだらかな砂地。光の筋は太く 3 本
  lagoon: { floor: { h: 26, a: .38, poly: 'polygon(0 55%,25% 48%,55% 58%,80% 45%,100% 52%,100% 100%,0 100%)' }, rays: rays(100, [[16, 7], [46, 8], [78, 7]], .22),
    spots: [{ x: 14, y: 30, w: 24 }, { x: 52, y: 42, w: 20 }, { x: 74, y: 26, w: 16 }, { x: 34, y: 56, w: 14 }] },
  // サンゴの塊がぼこぼこ並ぶ。生き物は中央に集まる
  reef: { floor: { h: 40, a: .5, poly: skyline([{ k: 'dome', c: 9, w: 9, h: 34 }, { k: 'branch', c: 25, w: 4.4, h: 78 }, { k: 'dome', c: 39, w: 11, h: 30 }, { k: 'finger', c: 52, w: 2, h: 56 }, { k: 'finger', c: 56, w: 2, h: 44 }, { k: 'branch', c: 69, w: 4, h: 70 }, { k: 'dome', c: 83, w: 10, h: 38 }, { k: 'finger', c: 96, w: 2.4, h: 52 }]) },
    far: { h: 34, a: .16, poly: skyline([{ k: 'dome', c: 20, w: 14, h: 36 }, { k: 'branch', c: 40, w: 4, h: 70 }, { k: 'dome', c: 62, w: 12, h: 34 }, { k: 'branch', c: 84, w: 4.4, h: 74 }]) }, rays: R_DEFAULT,
    spots: [{ x: 36, y: 20, w: 30 }, { x: 10, y: 42, w: 16 }, { x: 66, y: 36, w: 20 }, { x: 52, y: 12, w: 12 }] },
  rocky: { floor: { h: 42, a: .5, poly: 'polygon(0 60%,15% 60%,18% 25%,34% 25%,38% 55%,55% 55%,58% 15%,72% 15%,76% 50%,100% 50%,100% 100%,0 100%)' },
    far: { h: 32, a: .16, poly: 'polygon(0 50%,20% 50%,24% 20%,44% 20%,48% 60%,100% 60%,100% 100%,0 100%)' }, rays: rays(96, [[30, 6], [66, 6]], .12),
    spots: [{ x: 6, y: 20, w: 26 }, { x: 62, y: 14, w: 22 }, { x: 40, y: 40, w: 15 }, { x: 76, y: 38, w: 14 }] },
  // 左が浅い棚で、途中から断崖になって深い青が右に開ける。大きな生き物が沖に
  // 左から 1/4 のところに断崖。そこまでは浅い棚で、崖の向こうは深い青が右に開ける。大きな生き物が沖に
  dropoff: { floor: { h: 62, a: .5, poly: 'polygon(0 22%,19% 22%,24% 30%,26% 72%,30% 100%,0 100%)' }, rays: rays(104, [[34, 6], [66, 5]], .1),
    spots: [{ x: 50, y: 22, w: 40 }, { x: 34, y: 12, w: 12 }, { x: 82, y: 54, w: 12 }, { x: 68, y: 8, w: 10 }] },
  deep: { floor: { h: 30, a: .7, poly: 'polygon(0 70%,30% 62%,45% 40%,52% 62%,100% 70%,100% 100%,0 100%)' }, rays: rays(90, [[50, 4]], .05),
    spots: [{ x: 44, y: 16, w: 36 }, { x: 10, y: 46, w: 10 }, { x: 84, y: 30, w: 9 }, { x: 70, y: 8, w: 8 }] },
  // 上に氷の天井（ぎざぎざ）。生き物は氷の下に
  cold: { floor: { h: 18, a: .35, poly: 'polygon(0 40%,30% 30%,60% 45%,100% 30%,100% 100%,0 100%)' }, ceil: { h: 22, a: .55, poly: 'polygon(0 0,100% 0,100% 62%,88% 34%,72% 83%,58% 28%,40% 94%,25% 39%,10% 78%,0 34%)' }, rays: rays(88, [[26, 5], [58, 5], [82, 4]], .2),
    spots: [{ x: 30, y: 44, w: 34 }, { x: 8, y: 56, w: 14 }, { x: 66, y: 50, w: 18 }, { x: 80, y: 36, w: 10 }] },
  // 階段が右へ上っていく石の遺構
  // 段ピラミッド：左から右へ段を上がっていき、頂上は右の端で見切れる
  ruins: { floor: { h: 74, a: .5, poly: poly([[0, 100], [0, 90], [14, 90], [14, 79], [26, 79], [26, 68], [38, 68], [38, 57], [50, 57], [50, 46], [62, 46], [62, 35], [74, 35], [74, 24], [86, 24], [86, 13], [100, 13], [100, 100]]) },
    far: { h: 50, a: .14, poly: poly([[0, 100], [0, 80], [20, 80], [20, 62], [40, 62], [40, 44], [60, 44], [60, 62], [100, 62], [100, 100]]) }, rays: rays(98, [[30, 6], [58, 5]], .14),
    spots: [{ x: 44, y: 10, w: 28 }, { x: 6, y: 26, w: 18 }, { x: 28, y: 8, w: 14 }, { x: 22, y: 44, w: 12 }] },
  // 真ん中に大きな穴（直径は絵の幅の半分以上）。両側は浅い縁。光は穴の真上から
  bluehole: { floor: { h: 55, a: .5, poly: 'polygon(0 30%,13% 34%,20% 100%,80% 100%,87% 34%,100% 30%,100% 100%,0 100%)' }, rays: rays(90, [[50, 18]], .24),
    spots: [{ x: 38, y: 14, w: 24 }, { x: 4, y: 24, w: 14 }, { x: 80, y: 22, w: 14 }, { x: 44, y: 46, w: 10 }] },
  cave: { floor: { h: 30, a: .6, poly: 'polygon(0 70%,8% 40%,14% 80%,24% 50%,32% 88%,44% 36%,52% 80%,64% 48%,72% 90%,84% 42%,92% 78%,100% 56%,100% 100%,0 100%)' },
    ceil: { h: 36, a: .6, poly: 'polygon(0 0,100% 0,100% 30%,92% 14%,86% 38%,76% 12%,66% 34%,52% 10%,40% 40%,28% 14%,16% 36%,6% 12%,0 28%)' }, rays: rays(86, [[30, 3]], .08),
    spots: [{ x: 30, y: 36, w: 22 }, { x: 62, y: 48, w: 14 }, { x: 8, y: 44, w: 10 }, { x: 78, y: 30, w: 10 }] },
  // 水面まで伸びる細い海藻が何本も立つ。生き物は縦にずれて
  // 細い海藻が 5 本、間をあけて立つ。生き物のシルエットは、その間にだけ置く（重ならない）
  kelp: { floor: { h: 92, a: .34, poly: strands([[3, 70], [25, 100], [50, 78], [76, 96], [96, 66]]) }, rays: rays(94, [[16, 5], [38, 5], [64, 5], [86, 5]], .18),
    spots: [{ x: 28, y: 12, w: 19 }, { x: 54, y: 40, w: 18 }, { x: 7, y: 44, w: 14 }, { x: 80, y: 18, w: 11 }] },
  estuary: { floor: { h: 34, a: .42, poly: 'polygon(0 70%,10% 60%,14% 100%,18% 62%,28% 66%,34% 100%,40% 64%,52% 60%,58% 100%,64% 62%,78% 66%,84% 100%,90% 60%,100% 66%,100% 100%,0 100%)' },
    rays: rays(92, [[14, 4], [34, 3], [58, 4], [84, 3]], .13),
    spots: [{ x: 10, y: 40, w: 22 }, { x: 48, y: 24, w: 18 }, { x: 74, y: 46, w: 20 }, { x: 30, y: 56, w: 12 }] },
  // 左上から右下へ下っていく流れ。段差（滝）と、斜めの強い光の筋
  river: { floor: { h: 40, a: .4, poly: 'polygon(0 30%,30% 34%,36% 60%,60% 64%,66% 86%,100% 90%,100% 100%,0 100%)' }, rays: rays(70, [[18, 3], [36, 3], [54, 3], [72, 3]], .2),
    spots: [{ x: 8, y: 14, w: 20 }, { x: 34, y: 30, w: 18 }, { x: 58, y: 46, w: 20 }, { x: 78, y: 20, w: 12 }] },
};

const part = (hero: HTMLElement, cls: string): HTMLElement => {
  let el = hero.querySelector<HTMLElement>('.' + cls);
  if (!el) { el = document.createElement('div'); el.className = cls; hero.querySelector('.hh-rays')?.after(el); }
  return el;
};

/** 選んだエリアの海底・遠景・天井・光の筋を当てる */
export function applyAreaHero(hero: HTMLElement, id: string): void {
  const h = AREA_HERO[id] ?? AREA_HERO.reef;
  const rays = hero.querySelector<HTMLElement>('.hh-rays');
  if (rays) rays.style.background = h.rays;
  const floor = hero.querySelector<HTMLElement>('.hh-floor');
  if (floor) { floor.style.height = `${h.floor.h}%`; floor.style.background = `rgba(0,0,0,${h.floor.a})`; floor.style.clipPath = h.floor.poly; }
  const far = part(hero, 'hh-far'), ceil = part(hero, 'hh-ceil');
  far.style.display = h.far ? '' : 'none';
  if (h.far) { far.style.height = `${h.far.h}%`; far.style.background = `rgba(0,0,0,${h.far.a})`; far.style.clipPath = h.far.poly; }
  ceil.style.display = h.ceil ? '' : 'none';
  if (h.ceil) { ceil.style.height = `${h.ceil.h}%`; ceil.style.background = id === 'cold' ? `rgba(215,238,246,${h.ceil.a})` : `rgba(0,0,0,${h.ceil.a})`; ceil.style.clipPath = h.ceil.poly; }
}
