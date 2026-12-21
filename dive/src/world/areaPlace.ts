// エリアの配置表（エリア移植 PR-3）。lab の 12 エリアを「どこに置くか」と「周りとどうつなぐか」の決まり。
//
// 方針：世界を作り直さない。lab のエリアは一辺 150 m の箱（歩ける半幅 `half`）で、通常版の世界の既存の場所へ 1 つずつ置く。
// 箱の外側 `band` m は接続帯で、箱の中＝lab の地形、帯＝lab と今の地形のなめらかな混ぜ、帯の外＝今の地形。
// 今の地形が箱と箱のあいだを埋める（接続の役）ので、エリアを 1 つ置き換えるたびに「全エリアがつながっている」まま進められる。
// 箱どうしのあいだが広すぎる所・世界の端などは、全エリアを置き終えてから本人と相談して詰める。
//
// lab のローカル座標 (lx, lz)（中心 (0,0)、±half まで）と世界座標の変換は平行移動だけ（回転・拡大はしない＝lab の見た目を保つ）。
import type { ZoneId } from './layout';

export type AreaPlace = {
  id: ZoneId;
  /** 箱の中心（世界座標） */
  cx: number; cz: number;
  /** lab の歩ける半幅（m）。lab の `Area.half` と同じ値 */
  half: number;
  /** 立体区画（SDF）で作るか、高さ場で作るか（lab の作りのまま） */
  kind: 'heightfield' | 'volume';
  /** 置き場所の根拠（今の世界のどのランドマークに合わせたか） */
  note: string;
};

/** 箱の外側の接続帯の幅（m）。箱どうしのあいだは帯 2 本分（この 2 倍）以上あける */
export const AREA_BAND = 18;

export const AREA_PLACE: AreaPlace[] = [
  { id: 'lagoon', cx: 0, cz: 20, half: 75, kind: 'heightfield', note: '浅瀬ラグーン（DIVE_POINT (-10,40)・白い砂紋 MYSTERY (-14,95)）' },
  { id: 'reef', cx: -60, cz: 235, half: 75, kind: 'heightfield', note: 'サンゴ礁（DIVE_POINT (-30,215)・光景 spawning (-100,240)）' },
  { id: 'rocky', cx: 130, cz: 205, half: 70, kind: 'volume', note: '岩礁（DIVE_POINT (112,200)・アーチ ARCH (120,250)）' },
  { id: 'kelp', cx: 330, cz: 190, half: 72, kind: 'heightfield', note: '海藻の森（KELP (330,215)・DIVE_POINT (330,120)）' },
  { id: 'cold', cx: -330, cz: 90, half: 72, kind: 'heightfield', note: '流氷の入り江（DIVE_POINT (-300,130)・宝箱 (-390,60)）' },
  { id: 'dropoff', cx: 0, cz: 445, half: 72, kind: 'volume', note: 'ドロップオフ（DIVE_POINT (0,470)）' },
  { id: 'ruins', cx: -330, cz: 505, half: 75, kind: 'heightfield', note: '海底遺跡（RUINS (-330,505)。沈船 WRECKS_WEST は箱の外）' },
  { id: 'offshore', cx: 0, cz: 640, half: 72, kind: 'heightfield', note: '沖（lab に無い＝新規。光景 whalesleep (14,590)）' },
  { id: 'bluehole', cx: 300, cz: 600, half: 72, kind: 'volume', note: 'ブルーホール（BLUEHOLE (300,600)）' },
  { id: 'deep', cx: 0, cz: 930, half: 72, kind: 'heightfield', note: '深海（VENT (28,965)・鯨骨 (-32,988)）' },
  { id: 'estuary', cx: 300, cz: -150, half: 75, kind: 'heightfield', note: '河口（ESTUARY 中心 x=300、z −300〜−60）' },
  { id: 'river', cx: 260, cz: -410, half: 75, kind: 'heightfield', note: '川（RIVER_PATH。大淵 OBUCHI (408,-478)・滝 (215,-635) は箱の外＝矛盾点 y1rgn8-4）' },
  // 水中洞窟は、ブルーホールの底の横穴につながる位置が lab の座標から決まる（矛盾点 y1rgn8-3 の回答待ち）ので、ここでは置かない
];

export const AREA_PLACE_BY_ID = new Map(AREA_PLACE.map((a) => [a.id, a] as const));

export const toLocal = (a: AreaPlace, x: number, z: number): [number, number] => [x - a.cx, z - a.cz];
export const toWorld = (a: AreaPlace, lx: number, lz: number): [number, number] => [lx + a.cx, lz + a.cz];

/** 箱の外への距離（箱の中は 0）。角は丸く測る */
export function distOutside(a: AreaPlace, x: number, z: number): number {
  const dx = Math.max(Math.abs(x - a.cx) - a.half, 0), dz = Math.max(Math.abs(z - a.cz) - a.half, 0);
  return Math.hypot(dx, dz);
}

/** 混ぜの重み：箱の中 1、帯の外 0、帯の中はなめらかに 1→0 */
export function areaWeight(a: AreaPlace, x: number, z: number): number {
  const t = 1 - Math.min(1, distOutside(a, x, z) / AREA_BAND);
  return t * t * (3 - 2 * t);
}

/** いちばん重みの大きいエリア（重み 0 なら null） */
export function areaAt(x: number, z: number): { place: AreaPlace; w: number } | null {
  let best: { place: AreaPlace; w: number } | null = null;
  for (const a of AREA_PLACE) {
    const w = areaWeight(a, x, z);
    if (w > 0 && (!best || w > best.w)) best = { place: a, w };
  }
  return best;
}
