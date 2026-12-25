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
  /** 同じゾーンに箱が 2 つ以上あるときの区別（既定は id）。例：river の日本の川と amazon */
  key?: string;
  /** true＝箱を 180° 回して置く（lab の川は上流が +z、世界の沖は +z なので川は向きを逆にする）。ローカル(lx,lz)→世界 = 中心 − (lx,lz) */
  rot?: boolean;
  /** 水の見え方をゾーンの値から差し替える（川のアマゾン側など） */
  env?: import('./areaEnv').AreaEnv;
  /** 縁の地面の色（0..1）。箱の外の今の地形を、縁に近いほどこの色へ寄せて、エリアの地面と色でもつなぐ。なければ寄せない */
  edge?: [number, number, number];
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
/** lab の地面のメッシュは箱の外へ 5 m はみ出している。そこまでは lab の床の高さのまま（地面が二重にずれて見えないように） */
export const AREA_LIP = 5;

export const AREA_PLACE: AreaPlace[] = [
  { id: 'lagoon', edge: [0.64, 0.59, 0.47], cx: 0, cz: 20, half: 75, kind: 'heightfield', note: '浅瀬ラグーン（DIVE_POINT (-10,40)・白い砂紋 MYSTERY (-14,95)）' },
  { id: 'reef', edge: [0.92, 0.87, 0.76], cx: -60, cz: 235, half: 75, kind: 'heightfield', note: 'サンゴ礁（DIVE_POINT (-30,215)・光景 spawning (-100,240)）' },
  { id: 'rocky', edge: [0.24, 0.24, 0.19], cx: 130, cz: 205, half: 70, kind: 'volume', note: '岩礁（DIVE_POINT (112,200)・アーチ ARCH (120,250)）' },
  { id: 'kelp', edge: [0.085, 0.085, 0.055], cx: 330, cz: 190, half: 72, kind: 'heightfield', note: '海藻の森（KELP (330,215)・DIVE_POINT (330,120)）' },
  { id: 'cold', edge: [0.12, 0.14, 0.085], cx: -330, cz: 90, half: 72, kind: 'heightfield', note: '流氷の入り江（DIVE_POINT (-300,130)・宝箱 (-390,60)）' },
  { id: 'dropoff', edge: [0.45, 0.47, 0.38], cx: 0, cz: 445, half: 72, kind: 'volume', note: 'ドロップオフ（DIVE_POINT (0,470)）' },
  { id: 'ruins', cx: -330, cz: 505, half: 75, kind: 'heightfield', note: '海底遺跡（RUINS (-330,505)。沈船 WRECKS_WEST は箱の外）' },
  { id: 'offshore', cx: 0, cz: 640, half: 72, kind: 'heightfield', note: '沖（lab に無い＝新規。光景 whalesleep (14,590)）' },
  { id: 'bluehole', edge: [0.62, 0.62, 0.55], cx: 217, cz: 600, half: 72, kind: 'volume', note: 'ブルーホール（lab の入口の横穴の先に洞窟の箱を置くため、x=300→217 へ寄せた）' },
  // アマゾンの川（本人の追加要望）：lab の川の作りをそのまま使い、水を茶色く濁らせる。日本の川の西隣り（河口から西へ分かれる枝）
  { id: 'river', key: 'amazon', rot: true, cx: 70, cz: -410, half: 75, kind: 'heightfield', env: { sigma: [0.3, 0.2, 0.42], scatter: [0.26, 0.17, 0.06], turb: 0.08, sun: 1.0, hemi: 0.9, hemiColors: [0xcdbd90, 0x4a3c24], particles: 1.4 }, note: 'アマゾンの川（日本の川と同じ river ゾーンの別の枝）' },
  // 洞窟：lab の入口は箱の西端 (-75, -36.4, 0)。ブルーホールの横穴の終点（箱の中心から (44.68, 40.98)）に合わせる（矛盾点 y1rgn8-3 の回答）
  { id: 'cave', cx: 336.68, cz: 640.98, half: 75, kind: 'volume', note: '水中洞窟（行き止まり。ブルーホールの底の横穴から入る）' },
  { id: 'deep', cx: 0, cz: 930, half: 72, kind: 'heightfield', note: '深海（VENT (28,965)・鯨骨 (-32,988)）' },
  { id: 'estuary', edge: [0.11, 0.115, 0.065], cx: 300, cz: -150, half: 75, kind: 'heightfield', note: '河口（ESTUARY 中心 x=300、z −300〜−60）' },
  { id: 'river', rot: true, cx: 260, cz: -410, half: 75, kind: 'heightfield', note: '川（RIVER_PATH。大淵 OBUCHI (408,-478)・滝 (215,-635) は箱の外＝矛盾点 y1rgn8-4）' },
];

export const placeKey = (a: AreaPlace): string => a.key ?? a.id;
export const AREA_PLACE_BY_ID = new Map(AREA_PLACE.map((a) => [placeKey(a), a] as const));
/** 世界座標 → 箱のローカル座標（回転を含む） */
export const worldToLocal = (a: AreaPlace, x: number, z: number): [number, number] => (a.rot ? [a.cx - x, a.cz - z] : [x - a.cx, z - a.cz]);
export const localToWorld = (a: AreaPlace, lx: number, lz: number): [number, number] => (a.rot ? [a.cx - lx, a.cz - lz] : [a.cx + lx, a.cz + lz]);

export const toLocal = (a: AreaPlace, x: number, z: number): [number, number] => [x - a.cx, z - a.cz];
export const toWorld = (a: AreaPlace, lx: number, lz: number): [number, number] => [lx + a.cx, lz + a.cz];

/** 箱の外への距離（箱の中は 0）。角は丸く測る */
export function distOutside(a: AreaPlace, x: number, z: number): number {
  const dx = Math.max(Math.abs(x - a.cx) - a.half, 0), dz = Math.max(Math.abs(z - a.cz) - a.half, 0);
  return Math.hypot(dx, dz);
}

/** 混ぜの重み：箱の中（と縁の AREA_LIP）1、帯の外 0、帯の中はなめらかに 1→0 */
export function areaWeight(a: AreaPlace, x: number, z: number): number {
  const t = 1 - Math.min(1, Math.max(0, distOutside(a, x, z) - AREA_LIP) / (AREA_BAND - AREA_LIP));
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
