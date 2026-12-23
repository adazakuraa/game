import { clamp, fbm2, lerp, ridged2, simplex2, smoothstep } from '../utils/noise';
import { hasPatches, patchAt, volumeRevision } from './volumes';
import { areaHeightRevision, blendAreaHeight, hasAreaHeights, hostedGateWeight, hostedZoneAt } from './areaHeight';

// World axes: y up (surface y=0), z increases offshore, x along the shore.
export const WORLD = { minX: -430, maxX: 430, minZ: -660, maxZ: 1080 };

/** Phase 9: the island's beach starts rising out of the water here (z < SHORE_Z is land). Terrain north of -60 is untouched. */
export const SHORE_Z = -70;
/** Phase 9: where the seabed is shallower than this, the diver / creatures cannot go (it is the shore) */
export const SHORE_BLOCK = { diver: -0.8, creature: -0.6 };

export type ZoneId = 'lagoon' | 'reef' | 'rocky' | 'dropoff' | 'offshore' | 'deep' | 'cold' | 'ruins' | 'bluehole' | 'cave' | 'kelp' | 'estuary' | 'river';

export const ZONE_NAMES: Record<ZoneId, string> = {
  lagoon: '浅瀬ラグーン',
  reef: 'サンゴ礁',
  rocky: '岩礁',
  dropoff: 'ドロップオフ',
  offshore: '沖の大海原',
  deep: '深海',
  cold: '流氷の入り江',
  ruins: '海底遺跡',
  bluehole: 'ブルーホール',
  cave: '水中洞窟',
  kelp: '海藻の森',
  estuary: '河口',
  river: '川',
};

export const VENT = { x: 28, z: 965 };
export const WRECK = { x: -55, z: 396 };
/** 岩のアーチ：中心と、輪の半径 r・胴の太さ tube (m)・縦のつぶし sy・足元のすそ野の高さ skirt・アーチの下のえぐれの深さ scour (m)。形は flora.ts の archGeometry */
export const ARCH = { x: 120, z: 250, r: 7.5, tube: 2.2, sy: 0.85, skirt: 1.6, scour: 2.8 };
/**
 * ラグーンの写真スポット「白い砂紋」：アマミホシゾラフグの産卵床（ミステリーサークル）のような、砂の円形の模様。
 * 実物は直径 2m ほどだが、ゲームでは泳いで見渡せるよう r (m) まで大きくしている。中心は平らな皿、
 * そこから放射状の畝と溝、外縁に一周の盛り上がり。調整値は `MYSTERY`。
 */
export const MYSTERY = { x: -14, z: 95, r: 13, ridges: 18, ridgeAmp: 0.65, rimAmp: 0.6, dish: -0.2, groove: 0.2 };

/** ミステリーサークルの溝の濃さ 0〜1（畝のあいだと皿の縁ほど 1）。砂の色を少し暗くして模様をはっきり見せる */
export function mysteryGroove(x: number, z: number): number {
  const dx = x - MYSTERY.x, dz = z - MYSTERY.z;
  const u = Math.hypot(dx, dz) / MYSTERY.r;
  if (u >= 1.0) return 0;
  const ridge = Math.pow(0.5 + 0.5 * Math.cos(MYSTERY.ridges * Math.atan2(dz, dx)), 1.6);
  const band = smoothstep(0.24, 0.34, u) * (1 - smoothstep(0.8, 0.88, u));
  const ring = Math.exp(-(((u - 0.86) / 0.04) ** 2)); // 畝の外側と外縁のあいだの細い溝
  return Math.min(1, band * (1 - ridge) + ring * 0.8) * (1 - smoothstep(0.92, 1.0, u));
}

/** ミステリーサークルの砂の高さの上乗せ (m)。円の外は 0 */
export function mysteryCircle(x: number, z: number): number {
  const dx = x - MYSTERY.x, dz = z - MYSTERY.z;
  const u = Math.hypot(dx, dz) / MYSTERY.r;
  if (u >= 1.12) return 0;
  const th = Math.atan2(dz, dx);
  const env = 1 - smoothstep(0.98, 1.12, u);
  // 放射状の畝（とがった山と広い溝）。中心の皿の外から外縁の手前まで
  const ridge = Math.pow(0.5 + 0.5 * Math.cos(MYSTERY.ridges * th), 1.6);
  const band = smoothstep(0.24, 0.34, u) * (1 - smoothstep(0.8, 0.88, u));
  // 中心の皿（わずかにへこむ）と、外縁の盛り上がり
  const dish = MYSTERY.dish * (1 - smoothstep(0.16, 0.27, u));
  const rim = MYSTERY.rimAmp * Math.exp(-(((u - 0.93) / 0.045) ** 2));
  return env * (ridge * MYSTERY.ridgeAmp * band + dish + rim);
}

/** Rocky-zone weight (east side of the reef flats). */
export function rockyWeight(x: number, z: number): number {
  const edge = 55 + 14 * simplex2(z * 0.012, 3.1);
  return smoothstep(edge - 18, edge + 12, x) * smoothstep(30, 70, z) * (1 - smoothstep(320, 345, z));
}

export function reefEdgeZ(x: number): number {
  return 338 + 12 * simplex2(x * 0.018, 5.5) + 5 * simplex2(x * 0.07, 1.2);
}

/**
 * Cold cove weight: a separate northern bay west of the reef (x < -220), reached by its own dive point.
 * Water about 2 C: a drysuit is needed or the air runs out fast.
 */
export function coldWeight(x: number, z: number): number {
  return (1 - smoothstep(-238, -212, x)) * (1 - smoothstep(330, 390, z));
}

// ----------------------------------------------------------------------------- western sites
// Three special dive sites west of the drop-off (x < -220, z > 400): underwater ruins + ship graveyard,
// a blue hole, and a cenote-style cave. They replace the open-ocean profile there.
export const RUINS = { x: -330, z: 505 };
export const BLUEHOLE = { x: 300, z: 600, r: 27, depth: 55 };
export const CENOTE = { x: -330, z: 850, r: 9, depth: 22 };
/** Cave passage: from the cenote pit through a winding tunnel to a chamber. [x, z, half-width] */
export const CAVE_PATH: [number, number, number][] = [
  [-330, 850, 4], [-318, 866, 3.6], [-304, 884, 3.4], [-296, 904, 3.6], [-300, 926, 3.4], [-314, 944, 3.6],
  [-332, 956, 4.2], [-350, 962, 7.5], [-362, 970, 8],
  // (113 追加指示) 奥の部屋の出口：細い通路でたて穴（CAVE_EXIT）へつながる。ここから後ろは heightAt に出口の通路・たて穴を彫る（範囲はここだけ）
  [-370.3, 975.5, 4.4], [-385, 985, 3.9],
];
/** 通路のもとの点の数（床の深さ t の正規化に使う。出口の延長部分は t を 1 で止めて、もとの洞窟の高さを変えない） */
const CAVE_MAIN_N = 9;
/** (113 追加指示) 洞窟の出口のたて穴：奥の部屋の先で、セノーテと同じ作り（浅い岩棚に開いた穴）。穴の底は通路の床（-28）にそろえる */
export const CAVE_EXIT = { x: -385, z: 985, r: 8, depth: 28 };
export const WRECKS_WEST: { x: number; z: number; rot: number; tilt: number }[] = [
  { x: -390, z: 560, rot: 1.9, tilt: 0.3 },
  { x: -275, z: 585, rot: -0.7, tilt: -0.18 },
  { x: -365, z: 455, rot: 0.4, tilt: 0.12 },
];

/** Giant-kelp forest east of the rocky reef (x > 230). */
export const KELP = { x: 330, z: 215 };
export function kelpWeight(x: number, z: number): number {
  return smoothstep(212, 238, x) * smoothstep(20, 50, z) * (1 - smoothstep(380, 405, z));
}
function kelpHeight(x: number, z: number): number {
  // rocky bottom 9-20 m: boulders, ledges and sand channels between them
  const base = -9 - 11 * smoothstep(40, 380, z) - 3 * smoothstep(240, 420, x);
  const rr = ridged2(x * 0.04 + 11, z * 0.04, 4);
  const big = fbm2(x * 0.012 + 5, z * 0.012, 3);
  const chan = smoothstep(0.15, 0.45, Math.abs(simplex2(x * 0.02, z * 0.02 + 3)));
  return base + (rr * 4.5 + big * 3 - 1.5) * chan + 0.6 * simplex2(x * 0.3, z * 0.3);
}

export function westWeight(x: number, z: number): number {
  const xw = 1 - smoothstep(-238, -212, x);
  const ruinsBand = smoothstep(388, 412, z) * (1 - smoothstep(640, 665, z));
  const caveBand = smoothstep(765, 790, z);
  return xw * Math.max(ruinsBand, caveBand);
}

/** Blue-hole plateau weight (Phase 5: the hole moved east onto a seamount). */
export function blueWeight(x: number, z: number): number {
  const dist = Math.hypot(x - BLUEHOLE.x, z - BLUEHOLE.z);
  const wob = 8 * simplex2(Math.atan2(z - BLUEHOLE.z, x - BLUEHOLE.x) * 2.5, 3.3);
  return 1 - smoothstep(70, 105, dist + wob);
}

function blueHeight(x: number, z: number): number {
  // shallow white-sand plateau with a sheer circular hole
  let hb = -7 + 0.8 * fbm2(x * 0.05, z * 0.05, 3);
  const rr = Math.hypot(x - BLUEHOLE.x, z - BLUEHOLE.z) + 1.5 * simplex2(Math.atan2(z - BLUEHOLE.z, x - BLUEHOLE.x) * 3, 1);
  const wall = smoothstep(BLUEHOLE.r + 2, BLUEHOLE.r - 2, rr);
  const bowl = (1 - clamp(rr / BLUEHOLE.r, 0, 1)) ** 2 * 4;
  hb = lerp(hb, -BLUEHOLE.depth - bowl + 1.5 * fbm2(x * 0.1, z * 0.1, 2), wall);
  // rim ledge where the stalactites hang
  hb -= smoothstep(BLUEHOLE.r + 6, BLUEHOLE.r + 2, rr) * (1 - wall) * 3;
  return hb;
}

/** Plateau height above the cave roof (the sand divers and sand fish stand on), or null where there is no roof. */
export function caveTopAt(x: number, z: number): number | null {
  if (caveRoofAt(x, z) === null) return null;
  return -2.6 + 0.6 * ridged2(x * 0.06, z * 0.06, 3);
}

/**
 * 2026-12-09：洞窟の通路の中心線。CAVE_PATH の点を通るなめらかな曲線（エルミート）に、ゆるい横ぶれと、広い所・狭い所を足した。
 * 0.8m 間隔の点の列。入口・出口の近く（端から 10〜22m）と奥の部屋（幅 5m 以上）は、ぶれも幅の変化も入れない（口・部屋の形を保つ）。
 * 各点：位置・横向きの法線・半幅 w・天井までの高さ H・床の深さの割合 t（もとの通路の 0..1）・もとの区間の番号 seg・入口からの道のり s
 */
export interface CaveSample { x: number; z: number; nx: number; nz: number; w: number; H: number; t: number; seg: number; s: number }
export const CAVE_CURVE: CaveSample[] = buildCaveCurve();
function buildCaveCurve(): CaveSample[] {
  const P = CAVE_PATH, n = P.length;
  const dir = (a: number, b: number): [number, number] => { const dx = P[b][0] - P[a][0], dz = P[b][1] - P[a][1], L = Math.hypot(dx, dz); return [dx / L, dz / L]; };
  // 点での向き：最初と最後の区間はまっすぐ（口の向きを変えない）。その内側の点は前後の点を結ぶ向き
  const tan = P.map((_, i): [number, number] => (i <= 1 ? dir(0, 1) : i >= n - 2 ? dir(n - 2, n - 1) : dir(i - 1, i + 1)));
  const raw: { x: number; z: number; w: number; seg: number; u: number }[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [ax, az, aw] = P[i], [bx, bz, bw] = P[i + 1];
    const L = Math.hypot(bx - ax, bz - az), k = Math.ceil((L * 1.04) / 0.8);
    const straight = i === 0 || i === n - 2;
    for (let j = 0; j < k; j++) {
      const u = j / k;
      let x = ax + (bx - ax) * u, z = az + (bz - az) * u;
      if (!straight) {
        const u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        x = h00 * ax + h10 * tan[i][0] * L + h01 * bx + h11 * tan[i + 1][0] * L;
        z = h00 * az + h10 * tan[i][1] * L + h01 * bz + h11 * tan[i + 1][1] * L;
      }
      raw.push({ x, z, w: aw + (bw - aw) * u, seg: i, u });
    }
  }
  raw.push({ x: P[n - 1][0], z: P[n - 1][1], w: P[n - 1][2], seg: n - 2, u: 1 });
  const S: number[] = [0];
  for (let i = 1; i < raw.length; i++) S.push(S[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
  const total = S[S.length - 1];
  const nrm = (arr: { x: number; z: number }[], i: number): [number, number] => {
    const a = arr[Math.max(0, i - 1)], b = arr[Math.min(arr.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    return [-dz / L, dx / L];
  };
  const out: CaveSample[] = [];
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i], s = S[i];
    const ends = smoothstep(10, 22, s) * smoothstep(10, 22, total - s);
    const amp = r.seg >= CAVE_MAIN_N - 1 ? 0 : ends * (1 - smoothstep(4.6, 6.5, r.w));
    const off = amp * 1.7 * (0.6 * Math.sin(s * 0.19 + 0.7) + 0.55 * simplex2(s * 0.05, 3.3));
    const wm = Math.max(2.6, r.w * (1 + amp * (0.34 * simplex2(s * 0.06, 8.1) + 0.2 * Math.sin(s * 0.31 + 2.0))));
    const [nx, nz] = nrm(raw, i);
    const Hn = clamp(3.4 + 0.7 * wm, 5.2, 9.5);
    const H = lerp(5.3, Hn, ends); // 口のアーチ（高さ 5.3m）とそろえる
    out.push({ x: r.x + nx * off, z: r.z + nz * off, nx, nz, w: wm, H, t: Math.min(1, (r.seg + r.u) / (CAVE_MAIN_N - 1)), seg: r.seg, s });
  }
  for (let i = 0; i < out.length; i++) { const [nx, nz] = nrm(out, i); out[i].nx = nx; out[i].nz = nz; }
  return out;
}
/** 曲線の区間を 6m の升目で引けるようにする（caveDist を速くする） */
const CAVE_CELL = 6;
const CAVE_GRID = new Map<number, number[]>();
for (let i = 0; i < CAVE_CURVE.length - 1; i++) {
  const a = CAVE_CURVE[i], b = CAVE_CURVE[i + 1];
  for (let gx = Math.floor(Math.min(a.x, b.x) / CAVE_CELL); gx <= Math.floor(Math.max(a.x, b.x) / CAVE_CELL); gx++)
    for (let gz = Math.floor(Math.min(a.z, b.z) / CAVE_CELL); gz <= Math.floor(Math.max(a.z, b.z) / CAVE_CELL); gz++) {
      const key = gx * 10007 + gz;
      const l = CAVE_GRID.get(key);
      if (l) { if (l[l.length - 1] !== i) l.push(i); } else CAVE_GRID.set(key, [i]);
    }
}

/** distance from (x,z) to the cave passage's centre line, and the half-width, roof height H and depth fraction t there (far away: d = 1e9) */
export function caveDist(x: number, z: number): { d: number; w: number; t: number; H: number } {
  let best = 1e9, bw = 3, bt = 0, bh = 5.5;
  const gx0 = Math.floor(x / CAVE_CELL), gz0 = Math.floor(z / CAVE_CELL);
  for (let gx = gx0 - 2; gx <= gx0 + 2; gx++)
    for (let gz = gz0 - 2; gz <= gz0 + 2; gz++) {
      const l = CAVE_GRID.get(gx * 10007 + gz);
      if (!l) continue;
      for (const i of l) {
        const a = CAVE_CURVE[i], b = CAVE_CURVE[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const L2 = dx * dx + dz * dz || 1e-6;
        const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1);
        const d = Math.hypot(x - (a.x + dx * u), z - (a.z + dz * u));
        if (d < best) { best = d; bw = lerp(a.w, b.w, u); bt = lerp(a.t, b.t, u); bh = lerp(a.H, b.H, u); }
      }
    }
  return { d: best, w: bw, t: bt, H: bh };
}

/** 2026-12-09：通路の横断面は丸い（だ円）。s = 中心からの距離 / 半幅。床は真ん中が平らで壁際で上がり、天井はドーム。s ≥ 1 で床と天井が閉じる */
export function caveTubeFloor(floor: number, H: number, s: number): number {
  const yc = floor + 0.4 * H;
  return s >= 1 ? yc : yc - 0.4 * H * Math.pow(1 - s * s, 0.3);
}
export function caveTubeRoof(floor: number, H: number, s: number): number {
  const yc = floor + 0.4 * H;
  return s >= 1 ? yc : yc + 0.6 * H * Math.sqrt(1 - s * s);
}
/** 洞窟の真ん中あたりの宝箱の位置：通路の中ほど（もとの区間 2〜5）でいちばん広い所の、少し脇 */
export const CAVE_MID_CHEST = (() => {
  const mid = CAVE_CURVE.filter((c) => c.seg >= 2 && c.seg <= 5);
  const c = mid.reduce((m, c) => (c.w > m.w ? c : m), mid[0]);
  return { x: c.x - c.nx * c.w * 0.45, z: c.z - c.nz * c.w * 0.45 }; 
})();

/**
 * F3-8: the cave mouth in the cenote wall. The terrain mesh is a heightfield, so it cannot hold an arch:
 * it is drawn without the trench and the cells that lie in the opening are left out (caveMouthCut).
 * u = distance from the cenote centre along the first leg of CAVE_PATH, l = sideways.
 */
export interface CaveMouthSpec {
  /** たて穴の中心（u の原点） */
  x: number; z: number; r: number;
  /** 穴の中心から洞窟の中へ向かう向き */
  dx: number; dz: number;
  uStart: number; uEnd: number; half: number; floor: number; rise: number; roof: number; shadeR: number;
}
function makeMouth(c: { x: number; z: number; r: number }, toward: [number, number, number], floor: number, rise: number, roof: number): CaveMouthSpec {
  const L = Math.hypot(toward[0] - c.x, toward[1] - c.z);
  return {
    x: c.x, z: c.z, r: c.r, dx: (toward[0] - c.x) / L, dz: (toward[1] - c.z) / L,
    uStart: c.r - 2.0,   // 切り抜きは、穴の壁が床から立ち上がり始める所（r-2）から。r-0.7 だと手前に壁の裾の盛り上がりが残り、床が __/\__ になった（2026-12-09）
    uEnd: c.r + 3.5,     // ... and ends where the roof slab and the plateau take over
    half: 4.9,           // half width of the arch (w + 1 m)
    floor, rise, roof,   // passage floor at the mouth / height of the arch at its middle / roof slab
    shadeR: 7,           // shade the wall around the mouth within this distance (plan)
  };
}
export const CAVE_MOUTH = makeMouth(CENOTE, CAVE_PATH[1], -22.3, 5.3, -17);
/** (113 追加指示) 奥の部屋の出口の口。入口（セノーテ側）と同じ作りで、床が -28 の通路に合わせて 5.7m 低い */
export const CAVE_EXIT_MOUTH = makeMouth(CAVE_EXIT, CAVE_PATH[CAVE_PATH.length - 2], -28.3, 5.3, -23);
export const CAVE_MOUTHS: readonly CaveMouthSpec[] = [CAVE_MOUTH, CAVE_EXIT_MOUTH];
/** (u, l) of a point in the mouth frame */
export function caveMouthFrame(x: number, z: number, m: CaveMouthSpec = CAVE_MOUTH): { u: number; l: number } {
  const px = x - m.x, pz = z - m.z;
  return { u: px * m.dx + pz * m.dz, l: -px * m.dz + pz * m.dx };
}
/** world position of the mouth (the middle of the opening on the floor) and the direction into the cave */
export function caveMouthPos(m: CaveMouthSpec = CAVE_MOUTH): { x: number; z: number; dx: number; dz: number } {
  const u = m.uStart + 2.7; // 口の中心（uStart を 1.3m 手前へ動かした分を足して、位置は変えない）
  return { x: m.x + m.dx * u, z: m.z + m.dz * u, dx: m.dx, dz: m.dz };
}
/** height of the arch's underside at sideways offset l (below it is open) */
export function caveMouthArch(l: number, m: CaveMouthSpec = CAVE_MOUTH): number {
  const q = 1 - (l / m.half) ** 2;
  return q <= 0 ? -99 : m.floor + m.rise * Math.sqrt(q);
}
/** the same openings as GLSL: the terrain material discards the pixels inside them (a heightfield cannot hold an arch; the wall is almost vertical, so cutting mesh cells left jagged teeth) */
export function caveMouthGLSL(): string {
  const f = (v: number) => v.toFixed(4);
  const one = (m: CaveMouthSpec, i: number) => `bool uwMouthCut${i}( vec3 P ) {
    vec2 q = P.xz - vec2( ${f(m.x)}, ${f(m.z)} );
    float u = dot( q, vec2( ${f(m.dx)}, ${f(m.dz)} ) );
    float l = dot( q, vec2( ${f(-m.dz)}, ${f(m.dx)} ) );
    if ( u < ${f(m.uStart)} || u > ${f(m.uEnd)} || abs( l ) > ${f(m.half)} ) return false;
    float t = 1.0 - ( l / ${f(m.half)} ) * ( l / ${f(m.half)} );
    float a = max( ${f(m.floor)} + ${f(m.rise)} * sqrt( max( t, 0.0 ) ), ${f(m.floor + 1)} );
    return P.y < a;
  }`;
  // 2026-12-09：口より奥（天井の下）の岩は、日光が当たっても白っぽく光らせない。口の縁から 2.5m かけて暗くする（0..1）
  const dk = (m: CaveMouthSpec, i: number) => `float uwMouthDark${i}( vec3 P ) {
    vec2 q = P.xz - vec2( ${f(m.x)}, ${f(m.z)} );
    float u = dot( q, vec2( ${f(m.dx)}, ${f(m.dz)} ) );
    float l = dot( q, vec2( ${f(-m.dz)}, ${f(m.dx)} ) );
    return smoothstep( ${f(m.uStart + 1.0)}, ${f(m.uStart + 3.5)}, u ) * ( 1.0 - smoothstep( ${f(m.half + 5)}, ${f(m.half + 8)}, abs( l ) ) ) * ( 1.0 - smoothstep( ${f(m.uEnd + 14)}, ${f(m.uEnd + 20)}, u ) ) * ( 1.0 - smoothstep( ${f(m.floor + m.rise + 3)}, ${f(m.floor + m.rise + 7)}, P.y ) );
  }`;
  return CAVE_MOUTHS.map(one).join('\n') + '\n' + CAVE_MOUTHS.map(dk).join('\n') + '\nbool uwMouthCut( vec3 P ) { return uwMouthCut0( P ) || uwMouthCut1( P ); }\nfloat uwMouthDark( vec3 P ) { return max( uwMouthDark0( P ), uwMouthDark1( P ) ); }';
}
/** 0..1: how much the cenote wall around the mouths is darkened (baked into the terrain colours) */
export function caveMouthShade(x: number, z: number): number {
  let best = 0;
  for (const mo of CAVE_MOUTHS) {
    const m = caveMouthPos(mo);
    const d = Math.hypot(x - m.x, z - m.z);
    best = Math.max(best, 1 - smoothstep(mo.shadeR, 1.5, d));
  }
  return best;
}

/** Underside of the cave roof at (x,z), or null where there is no roof (open water / cenote shaft). */
export function caveRoofAt(x: number, z: number): number | null {
  if (x > -240 || x < -425 || z < 820 || z > 1000) return null;
  if (Math.hypot(x - CENOTE.x, z - CENOTE.z) < CENOTE.r + 1.5) return null;
  if (Math.hypot(x - CAVE_EXIT.x, z - CAVE_EXIT.z) < CAVE_EXIT.r + 1.5) return null;
  const c = caveDist(x, z);
  if (c.d > c.w + 3.2) return null;
  const floor = -(CENOTE.depth + c.t * 6);
  const sN = Math.min(1, c.d / c.w), q = Math.sqrt(1 - sN * sN);
  return caveTubeRoof(floor, c.H, sN) + (0.7 * simplex2(x * 0.35, z * 0.35) - 0.8 * Math.max(0, simplex2(x * 1.1 + 4, z * 1.1)) ** 2 * 2) * q;
}

/**
 * 修正バッチ4 F4-5 (99)：ダイバーの「天井の判定」に使う天井の高さ。`caveRoofAt` と同じだが、セノーテの穴の斜面（縁の外 3 m まで）のうち
 * 通路から外れた所では null。そこは地形の高さ（heightAt）がそのまま見た目の岩で、天井の判定帯（天井の下端〜-1.8m）を当てると、
 * 斜面の上の水中にいるダイバーが 1 コマで -1.8m の浅いところへ飛ばされる（または天井の下へ押し込まれて行き来する）。通路の中・口は今までどおり。
 */
export function caveClampRoofAt(x: number, z: number): number | null {
  const r = caveRoofAt(x, z);
  if (r === null) return null;
  if (Math.hypot(x - CENOTE.x, z - CENOTE.z) < CENOTE.r + 3 || Math.hypot(x - CAVE_EXIT.x, z - CAVE_EXIT.z) < CAVE_EXIT.r + 3) {
    const c = caveDist(x, z);
    if (c.d > c.w + CAVE_MOUTH_EDGE) return null;
  }
  return r;
}
/** 通路の幅（w）の外へ、口のアーチ（w + 1）より少し余裕をみた距離 */
const CAVE_MOUTH_EDGE = 1.2;

// Phase 5: the ruins become a square five-tier "pyramid of the sun" (Teotihuacan-like):
// square base, sloping walls (talud) with flat terraces, a straight grand staircase on the
// north face and a flat top platform. H(r) is the height above the -22 m base as a function
// of the square radius r = max(|dx|, |dz|).
const PYR_W = [30, 24, 18.5, 13.5, 9]; // half-width at the foot of each tier's wall
const PYR_H = [4.5, 8.5, 11.5, 14, 16]; // cumulative height at the top of each tier
function pyramidAt(dx: number, dz: number): number {
  const r = Math.max(Math.abs(dx), Math.abs(dz));
  // grand staircase: a straight ramp on the north face, cutting through the tiers
  if (Math.abs(dx) < 3.5 && dz >= 7.5 && dz <= 30) return PYR_H[4] * (30 - dz) / 22.5;
  if (r >= PYR_W[0]) return 0;
  for (let i = 0; i < 5; i++) {
    const wTop = PYR_W[i] - 1.5; // every wall leans in by 1.5 m (design §2.1)
    const hPrev = i === 0 ? 0 : PYR_H[i - 1];
    if (r > PYR_W[i]) return hPrev; // terrace of the tier below (or the base plain)
    if (r >= wTop) {
      const t = (PYR_W[i] - r) / (PYR_W[i] - wTop);
      return hPrev + (PYR_H[i] - hPrev) * smoothstep(0, 1, t); // the sloping wall
    }
    if (i === 4) return PYR_H[4]; // top platform
  }
  return PYR_H[4];
}

function westHeight(x: number, z: number): number {
  // --- ruins + ship graveyard (z 410..665) and cave plateau (z 765..)
  const ruinsW = 1 - smoothstep(640, 665, z);
  const caveW = smoothstep(765, 790, z);
  let h = 0;
  if (ruinsW > 0) {
    let hr = -22 + 1.2 * fbm2(x * 0.04, z * 0.04, 3);
    if (MODE !== 2) {
      // the pyramid, its staircase slope and the road trench are man-made: the chart
      // (MODE 2) must not show them (PHASE5-DESIGN §1.3)
      hr += pyramidAt(x - RUINS.x, z - RUINS.z) + 0.15 * simplex2(x * 0.8, z * 0.8);
      // a straight "road" trench and plaza to the north of the monument
      if (Math.abs(x - RUINS.x) < 4 && z > RUINS.z + 31 && z < RUINS.z + 70) hr -= 1.2;
    }
    h += ruinsW * hr;
  }
  if (caveW > 0) {
    // rock plateau just under the surface; cenote pit and the cave trench (roofed separately)
    let hc = -2.6 + 0.6 * ridged2(x * 0.06, z * 0.06, 3);
    const rc = Math.hypot(x - CENOTE.x, z - CENOTE.z);
    hc = lerp(hc, -CENOTE.depth - 1.5 * fbm2(x * 0.2, z * 0.2, 2), smoothstep(CENOTE.r + 3, CENOTE.r - 1, rc));
    const re = Math.hypot(x - CAVE_EXIT.x, z - CAVE_EXIT.z);
    if (re < CAVE_EXIT.r + 3) hc = lerp(hc, -CAVE_EXIT.depth - 1.5 * fbm2(x * 0.2, z * 0.2, 2), smoothstep(CAVE_EXIT.r + 3, CAVE_EXIT.r - 1, re));
    const c = caveDist(x, z);
    const floor = -(CENOTE.depth + c.t * 6) + 0.6 * fbm2(x * 0.3, z * 0.3, 2);
    // the trench is carved only for the real floor (MODE 0); the visible surface
    // (MODE 1) and the chart (MODE 2) keep the plateau whole, except at the cenote
    // shaft (PHASE5-DESIGN §2.3). F3-8: the mouth is no longer carved into the mesh surface
    // (that left a vertical plug across the passage at rc = r+2); the mesh opens an arch
    // there instead (caveMouthCut)
    if (MODE === 0) {
      const sN = c.d / c.w;
      hc = Math.min(hc, lerp(caveTubeFloor(floor, c.H, Math.min(1, sN)), hc, smoothstep(1, 1 + 2.5 / c.w, sN)));
    }
    h += caveW * hc;
  }
  return h;
}

/** Which "truth" heightCore reports: 0 = the real floor (collision, creatures),
 * 1 = the visible surface (terrain mesh: the cave trench is roofed over),
 * 2 = the chart's natural terrain (no ruins, no trench, no wreck pit). */
let MODE: 0 | 1 | 2 = 0;

/** Bottom height (negative = below surface). */
export function heightAt(x: number, z: number): number {
  // エリア移植 PR-2：立体区画（庇・横穴を持つ地形）の範囲では、区画の「上から見た床」を返す
  if (hasPatches()) { const p = patchAt(x, z); if (p) return p.top(x, z); }
  if (hasAreaHeights()) return blendAreaHeight(x, z, heightCore(x, z)); // PR-3：lab の床を重みで混ぜる
  return heightCore(x, z);
}

/** 立体区画を無視した自然な海底の高さ（区画の距離場が「縁では高さ場と一致する」ために使う） */
export function heightAtBase(x: number, z: number): number {
  return heightCore(x, z);
}

/** The height of the ground as seen from above (terrain mesh). */
export function surfaceTopAt(x: number, z: number): number {
  if (hasPatches()) { const p = patchAt(x, z); if (p) return p.top(x, z); }
  const m = MODE; MODE = 1;
  let h = heightCore(x, z);
  MODE = m;
  if (hasAreaHeights()) h = blendAreaHeight(x, z, h);
  return h;
}

/** Natural terrain only, for the sea chart: man-made shapes are not drawn. */
export function chartHeightAt(x: number, z: number): number {
  const m = MODE; MODE = 2;
  const h = heightCore(x, z);
  MODE = m;
  // lab のエリアを置いたときは、海図もその床に合わせる（箱の中は lab の地形、接続帯はなめらかに）
  if (hasPatches()) { const p = patchAt(x, z); if (p) return p.top(x, z); }
  if (hasAreaHeights()) return blendAreaHeight(x, z, h);
  return h;
}

function heightCore(x: number, z: number): number {
  const edge = reefEdgeZ(x);
  // --- base profile (depth, positive)
  let d: number;
  if (z < 120) {
    d = lerp(1.6, 6.5, smoothstep(-70, 120, z));
  } else if (z < edge) {
    d = lerp(6.5, 13.5, smoothstep(120, edge, z));
  } else if (z < 432) {
    // reef wall then sandy shelf with the wreck
    const wall = smoothstep(edge, edge + 16, z);
    d = lerp(13.5, 34, wall) + (z - edge) * 0.11;
  } else if (z < 720) {
    const s2 = smoothstep(432, 480, z);
    const shelf = 34 + (432 - (reefEdgeZ(x))) * 0.11;
    d = lerp(shelf, 118, s2) + Math.max(0, z - 480) * 0.22;
  } else {
    const base = 118 + (720 - 480) * 0.22;
    d = lerp(base, 425, smoothstep(720, 900, z));
  }

  // --- zone detail
  let h = -d;
  if (z < 130) {
    // lagoon dunes
    h += 0.55 * fbm2(x * 0.03, z * 0.03, 3) + 0.25 * simplex2(x * 0.11, z * 0.09);
    // 写真スポット「白い砂紋」のミステリーサークル（海図には描かない自然地形の外の人工物扱い）
    if (MODE !== 2) h += mysteryCircle(x, z);
  }
  if (z > 100 && z < edge + 4) {
    // coral bommies and sand channels
    const reefW = smoothstep(100, 140, z) * (1 - smoothstep(edge - 4, edge + 4, z));
    const r = ridged2(x * 0.035, z * 0.035, 3);
    const bom = Math.max(0, fbm2(x * 0.065 + 3, z * 0.065 - 2, 3) - 0.06) * 6.5;
    // coral colonies make bommie surfaces lumpy at 1-3 m scale
    const lumps = Math.max(0, simplex2(x * 0.42, z * 0.42)) * 0.7 + Math.max(0, simplex2(x * 0.9 + 5, z * 0.9)) * 0.35;
    h += reefW * (bom + r * 1.2 - 0.6 + Math.min(1, bom) * (lumps + 0.15 * simplex2(x * 1.6, z * 1.6)));
  }
  const rw = rockyWeight(x, z);
  if (rw > 0) {
    const rr = ridged2(x * 0.05, z * 0.05, 4);
    const big = fbm2(x * 0.015, z * 0.015, 3);
    h += rw * (rr * 7.5 + big * 5 - 2.5 + 0.9 * simplex2(x * 0.3, z * 0.3));
    // 岩のアーチの足元：低いすそ野（以前は高さ約 9m の円錐で、アーチの胴が斜面の途中から生えて不自然だった）
    const ax = x - ARCH.x;
    const az = z - ARCH.z;
    const a1 = Math.hypot(ax - ARCH.r, az * 1.2);
    const a2 = Math.hypot(ax + ARCH.r, az * 1.2);
    h += rw * ARCH.skirt * (Math.exp(-((a1 / 4.5) ** 2)) + Math.exp(-((a2 / 4.5) ** 2)));
    // アーチの下は流れでえぐれて低い（くぐれる穴を空ける）
    h -= rw * ARCH.scour * Math.exp(-((ax / 5) ** 2)) * Math.exp(-((az / 4) ** 2));
  }
  if (z >= edge - 4 && z < 470) {
    // wall roughness
    const wallBand = smoothstep(edge - 6, edge + 4, z) * (1 - smoothstep(edge + 12, edge + 26, z));
    h += wallBand * (3.2 * ridged2(x * 0.08, z * 0.12, 3) + 1.3 * ridged2(x * 0.3, z * 0.3 + h * 0.2, 2) + 0.5 * simplex2(x * 0.9, z * 0.9));
    // shelf sand ripples
    h += 0.4 * fbm2(x * 0.05, z * 0.05, 2);
  }
  if (z > 470) {
    h += 9 * fbm2(x * 0.008, z * 0.008, 3) * smoothstep(470, 560, z);
  }
  if (z > 760) {
    // abyss ridges + vent mound
    const t = smoothstep(760, 880, z);
    h += t * (14 * ridged2(x * 0.012, z * 0.02, 3) - 7);
    const vd = Math.hypot(x - VENT.x, z - VENT.z);
    h += Math.max(0, 1 - vd / 45) ** 2 * 18;
  }
  // wreck scour pit (a man-made hollow: the chart does not show it)
  const wd = Math.hypot(x - WRECK.x, z - WRECK.z);
  if (wd < 30 && MODE !== 2) h -= (1 - wd / 30) ** 2 * 1.5;
  const ww = westWeight(x, z);
  if (ww > 0) h = lerp(h, westHeight(x, z), ww);
  const kw = kelpWeight(x, z);
  if (kw > 0) h = lerp(h, kelpHeight(x, z), kw);
  const bw = blueWeight(x, z);
  if (bw > 0) h = lerp(h, blueHeight(x, z), bw);
  const cw = coldWeight(x, z);
  if (cw > 0) {
    // cold cove: boulder field sloping from a cobble shore (west) and the bay mouth (north) to ~26 m
    const shore = smoothstep(-425, -330, x);
    const d0 = lerp(2.5, 24, smoothstep(-10, 320, z)) * (0.35 + 0.65 * shore) + 1.5;
    const rr = ridged2(x * 0.045 + 7, z * 0.045, 4);
    const big = fbm2(x * 0.012 + 2, z * 0.012, 3);
    const hc = -d0 + rr * 6 + big * 4 - 2 + 0.8 * simplex2(x * 0.28, z * 0.28);
    h = lerp(h, hc, cw);
  }
  // Phase 9: south of -60 the island's land takes over (terrain at z >= -60 is bit-for-bit unchanged)
  if (z < -60) return southTerrain(x, z, h);
  return Math.min(h, -0.9);
}

/** Phase 9: height of the island's land (positive = above the water), valid for z < SHORE_Z. Beach rising to a low plateau. */
export function landTopAt(x: number, z: number): number {
  return lerp(-1.6, 1.8, smoothstep(-72, -100, z)) + 0.8 * fbm2(x * 0.02 + 11, z * 0.02 - 4, 2);
}

/** Phase 9 S1: the estuary (PHASE9-DESIGN §1.2・§2.1). Centre line x = c(z), half-width W(z) (funnel: mouth 110 m -> head 35 m). */
export const ESTUARY = { x: 300, mouthZ: -60, headZ: -300, wMouth: 110, wHead: 35 };
/** Phase 9 S1: driftwood piles in the channel (3–5 m pits, 1 m deep; S3 puts the logs on them). x is the offset from the centre line. */
export const DRIFTWOOD: { z: number; dx: number; r: number }[] = [
  [-104, -9, 4], [-128, 12, 3.5], [-150, -14, 5], [-172, 8, 3], [-190, -6, 4.5], [-208, 13, 3.5],
  [-226, -10, 4], [-240, 5, 3], [-254, -8, 5], [-266, 9, 3.5], [-278, -4, 4], [-290, 6, 3],
].map(([z, dx, r]) => ({ z, dx, r }));

const estC = (z: number) => ESTUARY.x + 15 * Math.sin(z * 0.02);
const estW = (z: number) => lerp(ESTUARY.wMouth, ESTUARY.wHead, smoothstep(-60, -300, z));
/** Phase 9 S3: the estuary's centre line x and half-width at z (for placing the scenery) */
export const estuaryCentreX = estC;
export const estuaryHalfWidth = estW;
/** lateral position in the estuary: 0 on the centre line, 1 at the nominal bank */
export function estuaryU(x: number, z: number): number {
  return Math.abs(x - estC(z)) / estW(z);
}
/** 0..1: how much (x, z) is inside the estuary's water footprint (0 at the sea side z >= -52 and beyond the head) */
export function estuaryWeight(x: number, z: number): number {
  if (z > -52 || z < -316) return 0;
  return smoothstep(-52, -66, z) * (1 - smoothstep(-300, -312, z)) * (1 - smoothstep(0.88, 1.0, estuaryU(x, z)));
}
/** Phase 9 S1: seabed depth (positive down) of the estuary at lateral position u (before the mouth bar) */
function estuaryDepth(u: number, z: number): number {
  const Dc = lerp(6.8, 5, smoothstep(-60, -300, z)); // channel (みおすじ) ~7 m at the mouth -> 5 m at the head (6.5 m at the dive point)
  if (u < 0.28) return lerp(Dc, 2.5, smoothstep(0.1, 0.28, u));
  if (u < 0.55) return lerp(2.5, 1.2, smoothstep(0.28, 0.55, u));
  return lerp(1.2, 1.1, smoothstep(0.55, 0.88, u));
}
/** Phase 9 S1: the floor the estuary wants at (x, z) (positive = bank / land). Returns +4 outside its footprint. */
function estuaryCarve(x: number, z: number): number {
  if (z > ESTUARY.mouthZ || z < -316) return 4;
  const c = estC(z), W = estW(z), dx = x - c, u = Math.abs(dx) / W;
  if (u > 1.2) return 4;
  let d = estuaryDepth(u, z);
  // the mouth bar (砂州): ~25 m wide, 2.5 m deep, with a 30 m wide, 4 m deep gap in the middle
  const barW = 1 - smoothstep(-70, -86, z);
  if (barW > 0) d = lerp(d, Math.min(d, lerp(4, 2.5, smoothstep(12, 24, Math.abs(dx)))), barW);
  // mud flats are never quite level
  if (u > 0.28) d += 0.12 * fbm2(x * 0.09 + 3, z * 0.09, 2) * smoothstep(0.28, 0.5, u);
  // driftwood piles scoop the channel (the chart ignores them, like the wreck pit)
  if (u < 0.3 && MODE !== 2) {
    for (const p of DRIFTWOOD) {
      const pd = Math.hypot(x - (estC(p.z) + p.dx), z - p.z);
      if (pd < p.r) d += (1 - pd / p.r) ** 2;
    }
  }
  // bank: rises from the flats to the land (the water line is near u = 0.95)
  let h = lerp(-d, 2.6, smoothstep(0.86, 1.12, u));
  // the head is closed here; the river (Phase 9 S2) will open it
  h = lerp(h, 4, smoothstep(-296, -314, z));
  return h;
}

/** Phase 9: replaces the sea floor with land to the south; the estuary and the river are carved into it */
function southTerrain(x: number, z: number, h: number): number {
  const w = smoothstep(-70, -95, z);
  // w = 0 (-70 < z < -60) keeps the old clamp: without it the cold cove's raw
  // floor (up to +2.4 m) would form a cliff at z = -60 (Sonnet review, PR #34).
  let r = w > 0 ? lerp(h, landTopAt(x, z), w) : Math.min(h, -0.9);
  const e = estuaryCarve(x, z);
  if (e < r) r = lerp(r, e, smoothstep(-60, -74, z));
  if (z < RIVER_ZMAX) {
    // Phase 9 S2: the river is carved into the land (it opens the estuary's closed head); the waterfall's cliff closes its end
    const rc = riverCarve(x, z);
    if (rc < r) r = rc;
    const oc = obuchiCarve(x, z);
    if (oc < r) r = oc;
    const cl = cliffAt(x, z);
    if (cl > r) r = cl;
  }
  return r;
}


// ---- Phase 9 S2: the river (PHASE9-DESIGN §1.2・§3)
/** centre line, downstream -> upstream: [x, z, half-width, depth]. Depth 1.5–2.2 = riffle (瀬), 4–7 = pool (淵). The last point is the plunge pool. */
export const RIVER_PATH: [number, number, number, number][] = [
  [320, -300, 11, 4.5], [300, -340, 10, 5], [272, -380, 9, 3], [256, -420, 8, 1.6], [270, -460, 9, 5.5],
  [300, -500, 7, 1.5], [292, -540, 8, 4], [252, -575, 7, 2.2], [226, -608, 9, 7], [216, -631, 9, 7],
];
/**
 * 海外の川魚の「大淵」（おおぶち）：川の中流の東岸から短い水路でつながる、広くて深い淵（ユーザー決定 2026-12-13。要確認事項 FF-1〜）。
 * 川の本流（RIVER_PATH）・滝・河口には手を入れない。水路は川の (300, -500)（瀬・水深 1.5 m）の東の岸に口を開け、淵は東の陸地を掘ってつくる。
 * 淵は半径 44×36 m・最深 9 m（ピラルクー 2.5 m が回頭できる広さ）、水路は幅 10〜16 m・水深 2.2〜5.5 m。流れはほぼ無し（水路だけ本流へ弱く）。
 * 掘るだけ（高さを下げるだけ）なので、本流の地形・生き物の置き場所は水路の口のまわり以外は変わらない。
 */
export const OBUCHI = {
  /** 水路の中心線（本流の口 → 淵）：[x, z, 半幅, 水深] */
  channel: [[303, -499, 5, 2.2], [330, -497, 6, 3.5], [352, -492, 8, 5.5], [366, -488, 12, 7]] as [number, number, number, number][],
  /** 淵の中心・半径（x, z）・最深 */
  x: 408, z: -478, rx: 44, rz: 36, depth: 9,
};
const obuchiBox = (x: number, z: number) => z < -436 && z > -525 && x > 296 && x < 460;
export type ObuchiInfo = { w: number; D: number; basin: boolean; tx: number; tz: number };
const obuchiTmp: ObuchiInfo = { w: 0, D: 0, basin: false, tx: -1, tz: 0 };
/** 大淵の水の重み w（0..1。岸 0）と、その地点の底の水深 D（m）。水路のときは本流の向き（下流）の接線も。共有オブジェクト */
export function obuchiAt(x: number, z: number, out: ObuchiInfo = obuchiTmp): ObuchiInfo {
  out.w = 0; out.D = 0; out.basin = false; out.tx = -1; out.tz = 0;
  if (!obuchiBox(x, z)) return out;
  // the basin: u = 1 at the nominal bank
  const u = Math.hypot((x - OBUCHI.x) / OBUCHI.rx, (z - OBUCHI.z) / OBUCHI.rz);
  if (u < 1.2) {
    out.w = 1 - smoothstep(0.88, 1.0, u);
    out.D = u < 1 ? OBUCHI.depth * Math.pow(1 - u * u, 0.7) : 0;
    out.basin = true;
  }
  const C = OBUCHI.channel;
  for (let i = 0; i < C.length - 1; i++) {
    const [ax, az, aw, aD] = C[i], [bx, bz, bw, bD] = C[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    const w = lerp(aw, bw, t), D = lerp(aD, bD, t);
    const cw = 1 - smoothstep(0.85, 1.0, d / w);
    if (cw > out.w) { out.w = cw; out.basin = false; const L = Math.hypot(dx, dz); out.tx = -dx / L; out.tz = -dz / L; }
    if (d < w) out.D = Math.max(out.D, D * Math.pow(1 - (d / w) ** 2, 0.7));
  }
  return out;
}
/** the floor the basin / its channel want (positive = bank): the same cross-section as the river (-D (1 - r²)^0.7, then a 3 m bank rising to +2.4 m) */
function obuchiCarve(x: number, z: number): number {
  if (!obuchiBox(x, z)) return 4;
  let best = 4;
  const u = Math.hypot((x - OBUCHI.x) / OBUCHI.rx, (z - OBUCHI.z) / OBUCHI.rz);
  if (u < 1) best = -OBUCHI.depth * Math.pow(1 - u * u, 0.7);
  else { const dm = (u - 1) * Math.min(OBUCHI.rx, OBUCHI.rz); if (dm < 3) best = Math.min(best, lerp(0, 2.4, smoothstep(0, 3, dm))); }
  const C = OBUCHI.channel;
  for (let i = 0; i < C.length - 1; i++) {
    const [ax, az, aw, aD] = C[i], [bx, bz, bw, bD] = C[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    const w = lerp(aw, bw, t), D = lerp(aD, bD, t);
    if (d < w) best = Math.min(best, -D * Math.pow(1 - (d / w) ** 2, 0.7));
    else if (d < w + 3) best = Math.min(best, lerp(0, 2.4, smoothstep(w, w + 3, d)));
  }
  return best;
}
/** the waterfall (落差 h above the water), at the upstream end; the fall's plane lies on the cliff ramp z = -634 .. -638 */
export const WATERFALL = { x: 215, z: -635, h: 6, rampZ0: -634, rampLen: 4 };
/** river terrain exists north of this z only (cheap early-out) */
const RIVER_ZMAX = -285;
/** below this depth (m) the water carries the diver; at the surface nothing pushes (same for the estuary and the river) */
export const FLOW_MIN_DEPTH = 0.5;
export type RiverInfo = { d: number; w: number; D: number; t: number; tx: number; tz: number };
const riverTmp: RiverInfo = { d: 0, w: 0, D: 0, t: 0, tx: 0, tz: -1 };
/** Distance from (x, z) to the river's centre line plus the interpolated half-width, depth, position t (0..1) and the downstream tangent. Shared object: copy what you keep. */
export function riverDist(x: number, z: number, out: RiverInfo = riverTmp): RiverInfo {
  let best = 1e9;
  const n = RIVER_PATH.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az, aw, aD] = RIVER_PATH[i], [bx, bz, bw, bD] = RIVER_PATH[i + 1];
    const dx = bx - ax, dz = bz - az;
    const u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - (ax + dx * u), z - (az + dz * u));
    if (d < best) {
      best = d; out.d = d; out.w = lerp(aw, bw, u); out.D = lerp(aD, bD, u); out.t = (i + u) / n;
      const L = Math.hypot(dx, dz); out.tx = -dx / L; out.tz = -dz / L; // downstream = towards the path's start
    }
  }
  return out;
}
const riverBox = (x: number, z: number) => z < RIVER_ZMAX && z > -660 && x > 180 && x < 350;
/** 0..1: inside the river's water (0 on the bank, 0 north of the head where the estuary takes over) */
export function riverWeight(x: number, z: number): number {
  if (!riverBox(x, z)) return 0;
  const r = riverDist(x, z);
  return (1 - smoothstep(0.85, 1.0, r.d / r.w)) * smoothstep(-292, -300, z);
}
/** The floor the river wants (positive = bank). Pool cross-section -D (1 - (d/w)^2)^0.7, then the bank rises 3 m to +2.4 m. */
function riverCarve(x: number, z: number): number {
  if (!riverBox(x, z)) return 4;
  const r = riverDist(x, z);
  if (r.d >= r.w + 3) return 4;
  if (r.d < r.w) return -r.D * Math.pow(1 - (r.d / r.w) ** 2, 0.7);
  return lerp(0, 2.4, smoothstep(r.w, r.w + 3, r.d));
}
/** the cliff behind the waterfall: a 6.5 m ramp (4 m long) closing the plunge pool, a plateau beyond */
function cliffAt(x: number, z: number): number {
  if (z > WATERFALL.rampZ0 || x < 180 || x > 250) return -99;
  return (WATERFALL.h + 0.5) * clamp((WATERFALL.rampZ0 - z) / WATERFALL.rampLen, 0, 1) * (1 - smoothstep(20, 32, Math.abs(x - WATERFALL.x)));
}

/**
 * Water flow (m/s, horizontal) at (x, z). Estuary channel: 0.15 m/s seaward (+z, S1). River (S2, §3.3): downstream along the
 * centre line, v = 0.35 (3.5 / D) clamped to 0.2–0.8 m/s (riffles fast, pools slow), slower towards the banks, half-speed within
 * 0.5 m of the floor when y is given; within 6 m of the waterfall the plunge pool pushes 0.6 m/s away from it.
 */
export function flowAt(x: number, z: number, out: { x: number; z: number }, y?: number): void {
  out.x = 0; out.z = 0;
  if (hostedZoneAt(x, z)) return; // lab のエリアの箱の中は流れなし（lab に流れの仕組みが無い）
  const ew = estuaryWeight(x, z);
  if (ew > 0) out.z = 0.15 * ew * (1 - smoothstep(0.15, 0.28, estuaryU(x, z)));
  if (obuchiBox(x, z)) {
    // 大淵：水路だけ本流へ弱く流れ（0.12 m/s）、淵の中はほぼ止水
    const ob = obuchiAt(x, z);
    if (!ob.basin && ob.w > 0 && ob.D >= FLOW_MIN_DEPTH) { out.x += ob.tx * 0.12 * ob.w; out.z += ob.tz * 0.12 * ob.w; }
  }
  if (!riverBox(x, z)) return;
  const r = riverDist(x, z);
  if (r.d >= r.w) return;
  const v = clamp(0.35 * (3.5 / r.D), 0.2, 0.8) * (1 - (r.d / r.w) ** 2) * smoothstep(-290, -302, z);
  let fx = r.tx * v, fz = r.tz * v;
  const wd = Math.hypot(x - WATERFALL.x, z - WATERFALL.z);
  if (wd < 6) {
    const k = 0.6 * (1 - wd / 6);
    fx += ((x - WATERFALL.x) / Math.max(wd, 0.1)) * k; fz += ((z - WATERFALL.z) / Math.max(wd, 0.1)) * k;
  }
  if (y !== undefined && y - heightAt(x, z) < 0.5) { fx *= 0.5; fz *= 0.5; }
  out.x += fx; out.z += fz;
}

/** Height of reef "bommies" above the surrounding reef flat (0 outside the reef). */
export function bommieAt(x: number, z: number): number {
  const edge = reefEdgeZ(x);
  if (z < 110 || z > edge + 2) return 0;
  const d0 = lerp(6.5, 13.5, smoothstep(120, edge, z));
  return Math.max(0, heightAt(x, z) + d0);
}

/**
 * 修正バッチ2 F6：海図がないと入れないエリアのゲート（流れが押し返す壁）。地形は変えない。
 * 壁は各エリアの重みが `edge` の線（ゾーン判定の 0.5 より手前）。`soft` から壁に向かう速度を弱める。
 * 遺跡（z 400〜650）はゲートしない：洞窟は westWeight の洞窟の帯（z > 765）だけ。
 */
export const GATE = { edge: 0.2, soft: 0.06, toastEvery: 4, text: '波が強くて、これ以上進めない', areas: ['cold', 'bluehole', 'cave'] as const };
export type GateArea = (typeof GATE.areas)[number];
export function gateWeight(area: GateArea, x: number, z: number): number {
  const hg = hostedGateWeight(area, x, z); // lab のエリアを置いたときは、箱と接続帯の重みで決める
  if (hg !== null) return hg;
  if (area === 'cold') return coldWeight(x, z);
  if (area === 'bluehole') return blueWeight(x, z);
  return (1 - smoothstep(-238, -212, x)) * smoothstep(765, 790, z);
}

export function zoneAt(x: number, z: number): ZoneId {
  const hz = hostedZoneAt(x, z); // lab のエリアを置いた箱の中は、箱のエリアがゾーン
  if (hz) return hz as ZoneId;
  // the estuary's zone starts where its terrain does (z < -60; the lagoon's terrain is untouched north of that), then the river
  if (z < -60) {
    if (estuaryWeight(x, z) > 0.5) return 'estuary';
    if (riverWeight(x, z) > 0.5) return 'river';
    if (obuchiAt(x, z).w > 0.5) return 'river';
  }
  if (coldWeight(x, z) > 0.5) return 'cold';
  if (kelpWeight(x, z) > 0.5) return 'kelp';
  if (blueWeight(x, z) > 0.5) return 'bluehole';
  if (westWeight(x, z) > 0.5) return z < 700 ? 'ruins' : 'cave';
  const edge = reefEdgeZ(x);
  if (z > 720) return 'deep';
  if (z > 480) return 'offshore';
  if (z > edge - 2) return 'dropoff';
  if (rockyWeight(x, z) > 0.5) return 'rocky';
  if (z > 125) return 'reef';
  return 'lagoon';
}

/** Surface color of the bottom (linear-ish RGB 0..1), plus sandiness for ripple shading. */
export function bottomMaterial(x: number, z: number, slope: number, out: number[]): void {
  const h = heightAt(x, z);
  const n = fbm2(x * 0.06, z * 0.06, 3);
  const n2 = simplex2(x * 0.4, z * 0.4);
  // sand
  let r = 0.8 + 0.05 * n;
  let g = 0.74 + 0.05 * n;
  let b = 0.6 + 0.04 * n;
  let sand = 1;
  // 写真スポット「白い砂紋」：溝の砂を少し暗くする（円の外は 0 で変化なし）
  const mg = z > 70 && z < 120 ? mysteryGroove(x, z) * MYSTERY.groove : 0;
  if (mg > 0) { r *= 1 - mg; g *= 1 - mg; b *= 1 - mg * 0.8; }
  let reefHard = 0;
  let rockHard = 0;
  const reefW = smoothstep(110, 150, z) * (1 - smoothstep(reefEdgeZ(x) + 2, reefEdgeZ(x) + 14, z));
  if (reefW > 0) {
    // reef framework: bommies are dead-coral rock with algal turf and coralline crusts
    const bom = bommieAt(x, z);
    const turf = clamp(smoothstep(0.4, 2.2, bom) + 0.35 * smoothstep(0.1, 0.5, fbm2(x * 0.05 + 7, z * 0.05, 3)), 0, 1) * reefW;
    // living coral colonies: patchy palette (brown, olive, purple, pink, cream, blue-grey)
    const pal = [[0.5, 0.4, 0.3], [0.46, 0.42, 0.3], [0.48, 0.34, 0.44], [0.62, 0.42, 0.46], [0.64, 0.58, 0.48], [0.42, 0.44, 0.5]];
    const ci = Math.floor((simplex2(x * 0.33 + 11, z * 0.33) * 0.5 + 0.5) * 5.99);
    const ci2 = Math.floor((simplex2(x * 0.71, z * 0.71 + 4) * 0.5 + 0.5) * 5.99);
    const mixc = smoothstep(-0.1, 0.3, simplex2(x * 0.5, z * 0.5));
    const cc = pal[Math.max(0, Math.min(5, mixc > 0.5 ? ci : ci2))];
    const live = smoothstep(0.6, 1.6, bom);
    r = lerp(r, lerp(0.54, cc[0], live) + 0.06 * n2, turf);
    g = lerp(g, lerp(0.48, cc[1], live) + 0.05 * n2, turf);
    b = lerp(b, lerp(0.42, cc[2], live), turf);
    sand *= 1 - turf;
    reefHard = turf;
  }
  const rw = Math.max(rockyWeight(x, z), coldWeight(x, z) * 0.9, kelpWeight(x, z) * 0.8);
  const rockT = clamp(Math.max(rw * (0.35 + 0.6 * smoothstep(-0.25, 0.25, fbm2(x * 0.04 + 3, z * 0.04, 2))), smoothstep(0.25, 0.6, slope)), 0, 1);
  if (rockT > 0) {
    const alg = smoothstep(-40, -6, h) * smoothstep(0.0, 0.5, n + 0.3);
    r = lerp(r, lerp(0.36, 0.33, alg) + 0.05 * n2, rockT);
    g = lerp(g, lerp(0.34, 0.4, alg) + 0.05 * n2, rockT);
    b = lerp(b, lerp(0.31, 0.24, alg) + 0.04 * n2, rockT);
    sand *= 1 - rockT;
    rockHard = rockT;
    reefHard *= 1 - rockT;
  }
  // 水中洞窟の岩棚は、ほかのエリアの砂と同じ色にする（もとは沖の「深い所」の灰色がかかって白っぽかった）
  const deepT = smoothstep(460, 760, z) * (1 - westWeight(x, z) * smoothstep(740, 780, z));
  if (deepT > 0) {
    r = lerp(r, 0.42 + 0.04 * n, deepT);
    g = lerp(g, 0.4 + 0.04 * n, deepT);
    b = lerp(b, 0.37 + 0.03 * n, deepT);
  }
  const vd = Math.hypot(x - VENT.x, z - VENT.z);
  if (vd < 40) {
    const t = (1 - vd / 40) ** 1.5;
    r = lerp(r, 0.25, t);
    g = lerp(g, 0.21, t);
    b = lerp(b, 0.17, t);
    sand *= 1 - t;
    rockHard = Math.max(rockHard, t);
  }
  // Phase 9 S1: estuary ground (nothing changes at z >= -60: the weights are 0 there)
  const ez = smoothstep(-60, -76, z) * (1 - smoothstep(-296, -314, z));
  if (ez > 0) {
    const eu = estuaryU(x, z);
    const ew = ez * (1 - smoothstep(0.95, 1.3, eu));
    if (ew > 0) {
      // sandy mud in the channel, dark mud on the flats, shell bands on the slope, crab holes, bank earth
      const mud = ew * smoothstep(0.3, 0.62, eu);
      const west = x < estC(z);
      const bank = ew * smoothstep(-0.9, -0.2, h);
      r = lerp(r, 0.52 + 0.05 * n, ew * (1 - smoothstep(0, 0.3, eu)) * 0.55);
      g = lerp(g, 0.47 + 0.05 * n, ew * (1 - smoothstep(0, 0.3, eu)) * 0.55);
      b = lerp(b, 0.36 + 0.04 * n, ew * (1 - smoothstep(0, 0.3, eu)) * 0.55);
      r = lerp(r, 0.3 + 0.04 * n, mud);
      g = lerp(g, 0.24 + 0.04 * n, mud);
      b = lerp(b, 0.17 + 0.03 * n, mud);
      const shell = ew * smoothstep(0.7, 0.95, Math.sin(eu * 70 + 4 * n) * 0.5 + 0.5 + 0.2 * n2) * smoothstep(0.26, 0.34, eu) * (1 - smoothstep(0.5, 0.6, eu));
      r = lerp(r, 0.86, shell * 0.8);
      g = lerp(g, 0.84, shell * 0.8);
      b = lerp(b, 0.76, shell * 0.8);
      const crab = mud * smoothstep(0.74, 0.86, simplex2(x * 0.95 + 2, z * 0.95));
      r = lerp(r, 0.11, crab);
      g = lerp(g, 0.08, crab);
      b = lerp(b, 0.05, crab);
      r = lerp(r, west ? 0.22 : 0.33, bank);
      g = lerp(g, west ? 0.19 : 0.3, bank);
      b = lerp(b, west ? 0.13 : 0.16, bank);
      sand *= 1 - Math.max(mud, bank) * 0.85;
    }
  }
  // Phase 9 S2: river bed — sand and mud downstream, gravel and pebbles in the middle reach, bare rock upstream
  if (riverBox(x, z)) {
    const rv = riverDist(x, z);
    const rw = 1 - smoothstep(1.0, 1.35, rv.d / rv.w);
    if (rw > 0) {
      const lowT = 1 - smoothstep(0.3, 0.4, rv.t), upT = smoothstep(0.7, 0.8, rv.t), midT = Math.max(0, 1 - lowT - upT);
      const edge = smoothstep(0.55, 0.95, rv.d / rv.w);
      const bank = smoothstep(-0.9, -0.2, h);
      const mix = (cr: number, cg: number, cb: number, k: number) => { r = lerp(r, cr, k); g = lerp(g, cg, k); b = lerp(b, cb, k); };
      mix(0.42 + 0.05 * n, 0.36 + 0.05 * n, 0.26 + 0.04 * n, rw * lowT * (1 - edge));
      mix(0.27 + 0.04 * n, 0.21 + 0.04 * n, 0.14 + 0.03 * n, rw * lowT * edge);
      const peb = 0.5 + 0.5 * n2;
      mix(0.44 + 0.1 * peb, 0.41 + 0.09 * peb, 0.36 + 0.08 * peb, rw * midT);
      mix(0.35 + 0.05 * n, 0.34 + 0.05 * n, 0.32 + 0.04 * n, rw * upT);
      mix(0.3, 0.26, 0.15, rw * bank);
      sand *= 1 - rw * (lowT * 0.3 + midT * 0.75 + upT * 0.95);
      rockHard = Math.max(rockHard, rw * (midT * (0.4 + 0.15 * n2) + upT * 0.9));
    }
  }
  out[0] = r;
  out[1] = g;
  out[2] = b;
  out[3] = sand;
  out[4] = reefHard;
  out[5] = rockHard;
}

export type DivePoint = {
  id: string;
  name: string;
  sub: string;
  x: number;
  z: number;
  requires?: 'ads';
  /** facing at the start of the dive (default Math.PI = offshore, +z); the estuary / river face upstream (0 = -z) */
  yaw?: number;
};

export const DIVE_POINTS: DivePoint[] = [
  { id: 'lagoon', name: '浅瀬ラグーン', sub: '砂地と海草', x: -10, z: 40 },
  { id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', x: -30, z: 215 },
  { id: 'rocky', name: '岩礁', sub: '岩の隙間に潜む', x: 112, z: 200 },
  { id: 'dropoff', name: 'ドロップオフ／沖', sub: '大物と出会う', x: 0, z: 470 },
  { id: 'cold', name: '流氷の入り江', sub: '水温2℃・ドライスーツが無いとエアがすぐ尽きる', x: -300, z: 130 },
  { id: 'ruins', name: '海底遺跡', sub: '石の階段と沈船の墓場', x: -330, z: 440 },
  { id: 'bluehole', name: 'ブルーホール', sub: '浅瀬に開いた底なしの青い穴', x: 300, z: 545 },
  { id: 'cave', name: '水中洞窟', sub: 'セノーテから暗い洞窟へ（ライト必須）', x: -330, z: 850 },
  { id: 'kelp', name: '海藻の森', sub: '水面まで伸びるジャイアントケルプの森', x: 330, z: 120 },
  { id: 'estuary', name: '河口', sub: 'マングローブと干潟。川の水と海の水が混ざる', x: 300, z: -110, yaw: 0 },
  { id: 'river', name: '川', sub: '瀬と淵。流れに逆らって上流の滝へ。中流の東岸には大淵への水路', x: 300, z: -340, yaw: 0 },
  { id: 'deep', name: '深海', sub: '大気圧潜水服が必要', x: 20, z: 900, requires: 'ads' },
];

// ---- fast seabed height for the many creatures: a lazily filled 1 m grid, bilinear between samples
const HF_RES = 1;
const HF_X0 = WORLD.minX - 20, HF_Z0 = WORLD.minZ - 20;
const HF_W = Math.ceil((WORLD.maxX - WORLD.minX + 40) / HF_RES) + 2;
const HF_H = Math.ceil((WORLD.maxZ - WORLD.minZ + 40) / HF_RES) + 2;
const hfGrid = new Float32Array(HF_W * HF_H).fill(NaN);
const hfAt = (ix: number, iz: number) => {
  const k = iz * HF_W + ix;
  let v = hfGrid[k];
  if (v !== v) v = hfGrid[k] = heightAt(HF_X0 + ix * HF_RES, HF_Z0 + iz * HF_RES);
  return v;
};
/** heightAt for things that only need the floor within a few centimetres (creatures); much cheaper. */
let hfRev = volumeRevision + areaHeightRevision;
export function heightFast(x: number, z: number): number {
  if (hfRev !== volumeRevision + areaHeightRevision) { hfGrid.fill(NaN); hfRev = volumeRevision + areaHeightRevision; } // 立体区画が増減したら格子を作り直す
  const fx = (x - HF_X0) / HF_RES, fz = (z - HF_Z0) / HF_RES;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix < 0 || iz < 0 || ix >= HF_W - 1 || iz >= HF_H - 1) return heightAt(x, z);
  const tx = fx - ix, tz = fz - iz;
  const a = hfAt(ix, iz), b = hfAt(ix + 1, iz), c = hfAt(ix, iz + 1), d = hfAt(ix + 1, iz + 1);
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}
