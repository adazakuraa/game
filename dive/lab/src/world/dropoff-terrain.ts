// ドロップオフの地形。浅い棚（岩の高さ場）と、そこから落ちる壁・崖下の崩れた岩の堆積を、一つの符号付き距離場にして
// マーチングキューブでメッシュにする（高さ場では作れない張り出し・庇・えぐれ・穴を含む）。
//  ・棚：岩礁と同じ作り（ボロノイの岩塊・節理・割れ目・砂の溜まり）。縁の手前には縁に向かって切れ込むひび
//  ・縁：2 次元にゆがめた線（入り江・岬・hook）。真上から見て直線にならない
//  ・壁：縁からの水平距離 S(x, 深さ, z) をマルチスケールの雑音で動かす。傾き（外傾・内傾）、棚（ledge）、庇の下のえぐれ（notch）、縦の溝・稜
//  ・崖下：崩れた岩（多面体の岩塊）と砂の斜面
// 座標：y 上、水面 y=0、z が沖。 x, z は ±HALF。
import * as THREE from 'three';
import { edgeTable as edgeTableT, triTable as triTableT } from 'three/examples/jsm/objects/MarchingCubes.js';
import { fbm, fbm3, hash2, rng, vnoise } from './noise';

const edgeTable = edgeTableT as unknown as Int32Array;
const triTable = triTableT as unknown as Int32Array;

export const HALF = 75;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

// ---------------------------------------------------------------- ボロノイ（棚の岩塊）
type VorOut = { d1: number; edge: number; cx: number; cz: number; r0: number; r1: number; r2: number; r3: number; r4: number; r5: number };
const V1: VorOut = { d1: 0, edge: 0, cx: 0, cz: 0, r0: 0, r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };
const V2: VorOut = { d1: 0, edge: 0, cx: 0, cz: 0, r0: 0, r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };
function vor(x: number, z: number, S: number, seed: number, o: VorOut) {
  const gx = Math.floor(x / S), gz = Math.floor(z / S);
  let d1 = 1e9, d2 = 1e9, p1x = 0, p1z = 0, p2x = 0, p2z = 0, i1 = 0, j1 = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const ci = gx + i, cj = gz + j;
    const px = (ci + 0.15 + 0.7 * hash2(ci, cj, seed)) * S, pz = (cj + 0.15 + 0.7 * hash2(ci, cj, seed + 1)) * S;
    const d = (px - x) * (px - x) + (pz - z) * (pz - z);
    if (d < d1) { d2 = d1; p2x = p1x; p2z = p1z; d1 = d; p1x = px; p1z = pz; i1 = ci; j1 = cj; }
    else if (d < d2) { d2 = d; p2x = px; p2z = pz; }
  }
  const dd = Math.hypot(p2x - p1x, p2z - p1z) + 1e-6;
  o.d1 = Math.sqrt(d1);
  o.edge = (d2 - d1) / (2 * dd);
  o.cx = p1x; o.cz = p1z;
  o.r0 = hash2(i1, j1, seed + 2); o.r1 = hash2(i1, j1, seed + 3); o.r2 = hash2(i1, j1, seed + 4);
  o.r3 = hash2(i1, j1, seed + 5); o.r4 = hash2(i1, j1, seed + 6); o.r5 = hash2(i1, j1, seed + 7);
}

// ---------------------------------------------------------------- 縁の位置（z）
/** 縁の基準線 zb(x)：大きなうねり＋入り江・岬 */
const BAYS: { x: number; a: number; w: number }[] = (() => {
  const R = rng(4242), out: { x: number; a: number; w: number }[] = [];
  for (let k = 0; k < 13; k++) out.push({ x: -74 + k * 12.2 + (R() - 0.5) * 6, a: (R() < 0.5 ? -1 : 1) * (2.5 + R() * 6.5), w: 3.2 + R() * 6 });
  return out;
})();
const ZB_STEP = 0.1, ZB_N = Math.round((HALF * 2 + 8) / ZB_STEP) + 1;
const ZB = new Float32Array(ZB_N);
for (let i = 0; i < ZB_N; i++) {
  const x = i * ZB_STEP - HALF - 4;
  let z = 17 + 13 * fbm(x * 0.017, 1.7, 3, 31) + 4.0 * fbm(x * 0.09, 5.1, 2, 35);
  for (const b of BAYS) { const t = (x - b.x) / b.w; if (Math.abs(t) < 3.2) z += b.a * Math.exp(-t * t); }
  ZB[i] = z;
}
export function zbAt(x: number): number {
  const f = Math.min(ZB_N - 1.001, Math.max(0, (x + HALF + 4) / ZB_STEP));
  const i = Math.floor(f), u = f - i;
  return ZB[i] * (1 - u) + ZB[i + 1] * u;
}

// ---------------------------------------------------------------- 棚の高さ場
export type ShelfSample = { h: number; sand: number; tone: number };
const SH_Z0 = -HALF - 1, SH_Z1 = 62;
function level(x: number, z: number): number {
  return -8.1 - smooth(-75, 15, z) * 3.4 + fbm(x * 0.02, z * 0.02, 3, 5) * 1.5;
}
export function shelf(x: number, z: number, out: ShelfSample): number {
  const lv = level(x, z);
  const wx = x + 8 * fbm(x * 0.022, z * 0.022, 2, 31) + 1.5 * fbm(x * 0.22, z * 0.22, 2, 33), wz = z + 8 * fbm(x * 0.022 + 9, z * 0.022, 2, 32) + 1.5 * fbm(x * 0.22 + 4, z * 0.22, 2, 34);
  const cm = smooth(-0.3, 0.3, fbm(x * 0.03 + 90, z * 0.03, 2, 71));
  const cm2 = smooth(-0.2, 0.4, fbm(x * 0.045 + 30, z * 0.045 - 8, 2, 73));
  vor(wx, wz, 6.6, 101, V1);
  const dx = wx - V1.cx, dz = wz - V1.cz;
  let h = ((V1.r0 - 0.5) * 1.3 * (0.45 + 0.55 * cm) + (V1.r1 - 0.5) * 0.3 * dx + (V1.r2 - 0.5) * 0.3 * dz) * 0.85;
  const q = V1.d1 / 4.0;
  h -= (0.2 + V1.r3 * 0.8) * q * q;
  const e = V1.edge;
  h -= (0.04 + V1.r4 * V1.r4 * 1.5) * (0.5 + 0.5 * cm) * (1 - smooth(0, 0.14 + 0.3 * V1.r5, e));
  h -= 0.4 * (0.5 + 0.5 * cm) * Math.pow(1 - smooth(0, 1.0, e), 2);
  vor(wx + 17, wz + 5, 2.6, 202, V2);
  {
    const e2 = V2.edge;
    h += ((V2.r3 - 0.5) * 0.26 + (V2.r4 - 0.5) * 0.16 * (wx - V2.cx) * 0.3) * (0.5 + 0.5 * cm2);
    h -= (0.06 + V2.r1 * V2.r1 * 0.4) * (0.4 + 0.6 * cm2) * (1 - smooth(0, 0.07 + 0.1 * V2.r5, e2));
    h -= 0.14 * (0.4 + 0.6 * cm2) * Math.pow(1 - smooth(0, 0.5, e2), 2);
  }
  if (V2.r0 > 0.45) {
    const rad = 0.7 + V2.r1 * 0.9, qq = V2.d1 / rad;
    if (qq < 1) h += (0.2 + V2.r2 * 0.6) * (1 - qq * qq) * (0.85 + 0.3 * smooth(0, 0.2, V2.edge));
  }
  const t = fbm(x * 0.02 + 7, z * 0.02, 2, 3) * 3.2;
  const f = Math.floor(t), fr = t - f;
  h += (f + smooth(0.55, 0.72, fr)) * 0.55;
  const gully = 1 - Math.abs(fbm(x * 0.024 + 3, z * 0.024, 2, 9));
  h -= 1.3 * smooth(0.9, 1.0, gully);
  h += fbm(x * 0.75, z * 0.75, 2, 21) * 0.28 + fbm(x * 1.7, z * 1.7, 3, 7) * 0.14 + fbm(x * 6, z * 6, 2, 11) * 0.04;
  h += (1 - Math.abs(fbm(x * 1.1 + 3, z * 1.1, 2, 51))) * 0.18 - 0.09 + (1 - Math.abs(fbm(x * 3.1, z * 3.1 + 7, 2, 53))) * 0.06;
  // 縁の手前：縁に向かって切れ込むひび（スパー・アンド・グルーブ）。縁に近いほど深く、縁の線はこれで切れ込む
  const u = zbAt(x) - z; // 縁までの距離（手前が正）
  if (u > -6 && u < 26) {
    const wu = Math.exp(-Math.max(0, u) / 9);
    const rx = x * 0.2 + 1.4 * fbm(x * 0.07, z * 0.05, 2, 61) + 0.25 * vnoise(z * 0.08, x * 0.03, 63);
    const rid = 1 - Math.abs(vnoise(rx, 3.7, 65));
    const len = smooth(0.1, 0.7, vnoise(x * 0.17 + 4, 9, 67) * 0.5 + 0.5 + (1 - u / 26) * 0.4);
    h -= smooth(0.78, 0.98, rid) * (0.5 + 1.8 * len) * wu * (0.6 + 0.4 * vnoise(z * 0.3, x * 0.2, 69));
    // 縁の肩の崩れ：縁の際の岩が割れて落ち込む
    h -= smooth(0.55, 0.95, 1 - Math.abs(vnoise(x * 0.33 + 20, z * 0.1, 75))) * 0.6 * Math.exp(-Math.abs(u) / 3);
  }
  const hr = lv + h;
  // 砂：低い所に溜まる
  const pocket = smooth(0.0, 0.42, fbm(x * 0.042 + 50, z * 0.042 - 20, 3, 61) + 0.32 * smooth(0.82, 1.0, gully) - 0.08);
  const ripple = Math.sin((x * 0.8 + z * 0.35) * 2.2 + fbm(x * 0.2, z * 0.2, 2, 5) * 5) * 0.03;
  const sandSurf = lv - 0.45 + fbm(x * 0.07, z * 0.07, 2, 6) * 0.35 + ripple - 2.6 * (1 - pocket);
  const hf = Math.max(hr, sandSurf);
  out.h = hf;
  out.sand = Math.min(1, Math.max(0, 0.5 + (sandSurf - hr) * 5)) * smooth(-3, 4, u);
  out.tone = Math.min(1, Math.max(0, 0.25 + 0.5 * V1.r0 + 0.3 * smooth(-0.15, 0.2, fbm(x * 0.02 + 70, z * 0.02, 2, 17)) - 0.1));
  return hf;
}

/** 棚の格子（SDF の評価で補間して使う） */
export class ShelfGrid {
  readonly nx: number; readonly nz: number;
  readonly h: Float32Array; readonly sand: Float32Array; readonly tone: Float32Array;
  constructor(readonly step: number) {
    this.nx = Math.round((HALF * 2 + 2) / step) + 1;
    this.nz = Math.round((SH_Z1 - SH_Z0) / step) + 1;
    this.h = new Float32Array(this.nx * this.nz); this.sand = new Float32Array(this.nx * this.nz); this.tone = new Float32Array(this.nx * this.nz);
    const o: ShelfSample = { h: 0, sand: 0, tone: 0 };
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      shelf(i * step - HALF - 1, SH_Z0 + j * step, o);
      const k = j * this.nx + i;
      this.h[k] = o.h; this.sand[k] = o.sand; this.tone[k] = o.tone;
    }
  }
  private lerp(a: Float32Array, x: number, z: number): number {
    const fi = Math.min(this.nx - 1.001, Math.max(0, (x + HALF + 1) / this.step)), fj = Math.min(this.nz - 1.001, Math.max(0, (z - SH_Z0) / this.step));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, N = this.nx;
    const p = a[j * N + i], q = a[j * N + i + 1], r = a[(j + 1) * N + i], s = a[(j + 1) * N + i + 1];
    return p * (1 - u) * (1 - v) + q * u * (1 - v) + r * (1 - u) * v + s * u * v;
  }
  at(x: number, z: number) { return this.lerp(this.h, x, z); }
  sandAt(x: number, z: number) { return this.lerp(this.sand, x, z); }
  toneAt(x: number, z: number) { return this.lerp(this.tone, x, z); }
}

// ---------------------------------------------------------------- 岩塊（多面体）
type Poly = { cx: number; cy: number; cz: number; n: Float32Array; d: Float32Array; R: number };
function poly(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seed: number, cuts = 6, tilt = 0.12): Poly {
  const n: number[] = [], d: number[] = [];
  const hsh = (i: number) => hash2(i, seed, 77);
  const push = (nx: number, ny: number, nz: number, dd: number) => { const l = Math.hypot(nx, ny, nz); n.push(nx / l, ny / l, nz / l); d.push(dd); };
  const tl = () => (hsh(n.length) - 0.5) * 2 * tilt;
  push(1, tl(), tl(), rx * (0.85 + 0.3 * hsh(1))); push(-1, tl(), tl(), rx * (0.85 + 0.3 * hsh(2)));
  push(tl(), 1, tl(), ry * (0.85 + 0.3 * hsh(3))); push(tl(), -1, tl(), ry * (0.85 + 0.3 * hsh(4)));
  push(tl(), tl(), 1, rz * (0.85 + 0.3 * hsh(5))); push(tl(), tl(), -1, rz * (0.85 + 0.3 * hsh(6)));
  for (let i = 0; i < cuts; i++) {
    const th = hsh(10 + i) * 6.283, el = (hsh(30 + i) - 0.4) * 1.5;
    const nx = Math.cos(th) * Math.cos(el), ny = Math.sin(el), nz = Math.sin(th) * Math.cos(el);
    const ext = Math.abs(nx) * rx + Math.abs(ny) * ry + Math.abs(nz) * rz;
    push(nx, ny, nz, ext * (0.76 + 0.14 * hsh(50 + i)));
  }
  return { cx, cy, cz, n: Float32Array.from(n), d: Float32Array.from(d), R: Math.max(rx, ry, rz) * 1.5 };
}
function sdPoly(p: Poly, x: number, y: number, z: number): number {
  const qx = x - p.cx, qy = y - p.cy, qz = z - p.cz;
  let m = -1e9;
  const k = 0.7;
  for (let i = 0; i < p.d.length; i++) {
    const v = p.n[i * 3] * qx + p.n[i * 3 + 1] * qy + p.n[i * 3 + 2] * qz - p.d[i];
    const dd = Math.abs(m - v);
    m = dd < k ? Math.max(m, v) + (k - dd) * (k - dd) / (4 * k) : Math.max(m, v);
  }
  return m;
}

// ---------------------------------------------------------------- 壁
const LEDGE_D = [4.5, 12.5, 21, 29.5, 38, 46]; // 棚・えぐれの深さ（縁の下 d m）の基準
const WALL_TOP = -8.4;
/** 壁面の水平位置のずれ S（縁の基準線 zb に足す）。外が正 */
function wallS(x: number, y: number, z: number, d: number): number {
  // 大きな傾き・うねり：外傾・内傾が混ざる
  let s = 8.5 * fbm(x * 0.028, d * 0.042, 2, 301);
  // 緩い斜面の区間（写真：壁だけでなく 45〜60° の礁の斜面になる所がある）。上の 16 m だけ外へ傾く
  s += 0.95 * smooth(0.0, 0.3, fbm(x * 0.017 + 4.1, 2.2, 2, 371)) * Math.min(d, 16);
  // 岩塊の張り出し・くぼみ（3 次元の雑音。水平方向の長さ 14 m・4 m・1 m・0.3 m）
  s += 3.4 * fbm3(x * 0.075, y * 0.085, z * 0.075, 2, 311) + 1.1 * fbm3(x * 0.26, y * 0.28, z * 0.26, 2, 313) + 0.4 * fbm3(x * 0.9, y * 0.95, z * 0.9, 2, 317) + 0.1 * fbm3(x * 3.1, y * 3.1, z * 3.1, 2, 319);
  for (let k = 0; k < 6; k++) {
    const dk = LEDGE_D[k] + 3.2 * fbm(x * 0.03 + k * 3.1, k * 1.7, 2, 321);
    if (d < dk - 7 || d > dk + 9) continue;
    // 棚（ledge）：その深さで壁が外へ張り出す平らな面（幅 w）。下は内側へ戻る
    const lm = smooth(-0.05, 0.4, fbm(x * 0.035 + k * 9.0, k * 2.3, 2, 331));
    const w = (1.3 + 3.6 * (0.5 + fbm(x * 0.05 + k, k, 2, 333))) * lm;
    s += w * (smooth(dk - 0.7, dk + 0.7, d) - smooth(dk + 1.4, dk + 6.5, d));
    // 庇の下のえぐれ（notch）：高さ 1.5〜3 m の水平の溝。上に庇が張り出す
    const nm = smooth(0.0, 0.45, fbm(x * 0.04 + k * 5.0 + 40, k * 3.3, 2, 341));
    const nd = dk + 6.5 + 2.5 * fbm(x * 0.05 + k, 5, 2, 343), nh = 1.4 + 1.5 * (0.5 + fbm(x * 0.07 + k, 7, 2, 345));
    const t = (d - nd) / nh;
    if (t > -1 && t < 1) s -= (1.2 + 3.4 * (0.5 + fbm(x * 0.06 + k * 2, 11, 2, 347))) * nm * (1 - t * t);
  }
  // 縦の溝（チムニー）と稜
  const gx = x * 0.2 + 1.2 * fbm(x * 0.05, d * 0.04, 2, 351);
  const env = smooth(-0.1, 0.4, fbm(x * 0.05 + 11, d * 0.03, 2, 353));
  const rid = 1 - Math.abs(vnoise(gx, 3.0, 355));
  s -= (1.2 + 1.3 * (0.5 + vnoise(x * 0.1, d * 0.05, 357) * 0.5)) * smooth(0.8, 1.0, rid) * env;
  const rid2 = 1 - Math.abs(vnoise(x * 0.14 + 0.7 * fbm(x * 0.06, d * 0.05, 2, 359), 8.0, 361));
  s += 1.1 * smooth(0.86, 1.0, rid2) * smooth(-0.1, 0.4, fbm(x * 0.045 + 70, d * 0.035, 2, 363));
  return s;
}
/** 壁の距離場：負が岩（縁の基準線より内側）。z のゆがみを足して、縁の形を 2 次元的にゆがめる */
function wallD(x: number, y: number, z: number): number {
  const d = Math.max(0, WALL_TOP - y);
  const W = 3.4 * fbm(x * 0.1, z * 0.1, 2, 41) + 0.5 * fbm(x * 0.35, z * 0.35, 2, 43) + 0.1 * fbm(x * 1.3, z * 1.3, 2, 45);
  return z + W - zbAt(x) - wallS(x, y, z, d) * smooth(-2.5, 1.5, d);
}

// ---------------------------------------------------------------- 崖下
const BASE_Y = -45;
function wallBaseZ(x: number): number { return zbAt(x) + 8.5 * fbm(x * 0.028, 0.9, 2, 301) + 2; }
function talusH(x: number, z: number): number {
  const zq = z - wallBaseZ(x);
  let t = BASE_Y - 5 * fbm(x * 0.03, 4.4, 2, 381) - 0.5 * Math.max(0, zq + 1);
  t += fbm(x * 0.09, z * 0.09, 3, 383) * 3.2;
  vor(x, z, 3.8, 387, V1);
  const q = V1.d1 / 2.4;
  t += (V1.r0 * 1.2 - 0.3) * Math.max(0, 1 - q * q) * (0.4 + 0.6 * smooth(-2, 6, zq)) + (V1.r1 - 0.5) * 0.5;
  t += fbm(x * 0.8, z * 0.8, 2, 389) * 0.22;
  return t;
}

// ---------------------------------------------------------------- 岩塊の配置
export type Block = Poly & { kind: 'lip' | 'wall' | 'talus' };
export const blocks: Block[] = [];
// 窓・縦穴（縁の手前から落ちる穴が壁のえぐれに抜ける）
export type Shaft = { x: number; z: number; y0: number; r: number; cz: number; cy: number };
export const shafts: Shaft[] = [];

let grid: ShelfGrid;
function initBlocks() {
  const R = rng(9091);
  blocks.length = 0; shafts.length = 0;
  // 縁の崩れ：縁の際に崩れた岩が積み重なる（棚の上）
  for (let c = 0; c < 22; c++) {
    const cx = -68 + R() * 136, cz0 = zbAt(cx) - 1.5 - R() * 5;
    const n = 2 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) {
      const x = cx + (R() - 0.5) * 5, z = cz0 + (R() - 0.5) * 4;
      const r = 0.8 + R() * 1.7;
      blocks.push({ ...poly(x, grid.at(x, z) + r * 0.25 + (k > 1 ? r * 0.7 : 0), z, r * (0.9 + R() * 0.6), r * (0.55 + R() * 0.4), r * (0.9 + R() * 0.6), 100 + blocks.length, 7, 0.22), kind: 'lip' });
    }
  }
  // 壁から突き出た岩塊・庇を支える岩
  for (let i = 0; i < 18; i++) {
    const x = -66 + R() * 132, y = -12 - R() * 26;
    const d = WALL_TOP - y;
    const z = zbAt(x) + wallS(x, y, zbAt(x), d) - 0.8;
    const r = 1.4 + R() * 2.2;
    blocks.push({ ...poly(x, y, z, r * (1.1 + R()), r * (0.5 + R() * 0.6), r * (0.9 + R() * 0.8), 400 + i, 7, 0.2), kind: 'wall' });
  }
  // 崖下の崩れた岩
  for (let i = 0; i < 48; i++) {
    const x = -70 + R() * 140, z = wallBaseZ(x) + 0.5 + R() * 24;
    const r = 0.9 + R() * R() * 3.2;
    blocks.push({ ...poly(x, talusH(x, z) + r * 0.15, z, r * (0.9 + R() * 0.8), r * (0.5 + R() * 0.5), r * (0.9 + R() * 0.8), 700 + i, 7, 0.25), kind: 'talus' });
  }
  // 縦穴：縁から 3〜7 m 手前の棚から落ち、壁のえぐれ（洞）に抜ける
  for (const sx of [-31, 24]) {
    const zE = zbAt(sx), z = zE - 3.2, y0 = grid.at(sx, z);
    const d = 15 - WALL_TOP;
    const cz = zE + wallS(sx, -15, zE, 6.6) - 0.8;
    shafts.push({ x: sx, z, y0, r: 1.15, cz, cy: -15 });
    void d;
  }
}

// ---------------------------------------------------------------- 全体の距離場
let blocksR: Block[] = [];
export function sdf(x: number, y: number, z: number): number {
  const h = grid.at(x, z);
  let f = y - h;
  const dz = z - zbAt(x);
  if (dz > -22) f = smax(f, wallD(x, y, z), 0.7);
  if (y < -20) f = smin(f, y - talusH(x, z), 1.8);
  for (let i = 0; i < blocksR.length; i++) {
    const b = blocksR[i];
    const dx = x - b.cx, dy = y - b.cy, dzz = z - b.cz;
    if (dx * dx + dy * dy + dzz * dzz < (b.R + 2) * (b.R + 2)) f = smin(f, sdPoly(b, x, y, z), 0.6);
  }
  for (let i = 0; i < shafts.length; i++) {
    const s = shafts[i];
    if (Math.abs(x - s.x) < 8 && Math.abs(z - s.z) < 9 && y < s.y0 + 1 && y > s.cy - 8) {
      // 縦穴（上から垂直に）と、壁のえぐれの小部屋（穴の底と壁の面をつなぐ）
      const wob = fbm(x * 0.7, z * 0.7, 2, 391) * 0.35;
      const shaft = Math.hypot(x - s.x, z - s.z) - (s.r + wob) - Math.max(0, y - s.y0 + 2.5) * 0.4;
      const ch = (Math.hypot((x - s.x) / 3.4, (y - s.cy) / 1.8, (z - (s.z + s.cz) * 0.5) / (Math.abs(s.cz - s.z) * 0.5 + 2.4)) - 1) * 1.5;
      f = smax(f, -Math.min(shaft + (y < s.cy + 4 ? 0 : 5), ch), 0.35);
    }
  }
  // 面の荒れ（大きな起伏とざらつき。割れた岩の肌）
  // 稜と割れ目（丸い塊にならないように、折れ線状の溝を重ねる）と、水平の層理
  const r1 = 1 - Math.abs(fbm3(x * 0.85, y * 0.85, z * 0.85, 2, 405) * 2.2);
  const r2 = 1 - Math.abs(fbm3(x * 2.1, y * 2.1, z * 2.1, 2, 407) * 2.2);
  const bed = 1 - Math.abs(vnoise(y * 0.8 + 1.5 * fbm(x * 0.15, z * 0.15, 2, 409), 5.5, 411));
  return f + 0.3 * fbm3(x * 0.55, y * 0.55, z * 0.55, 2, 401) + 0.07 * fbm3(x * 2.4, y * 2.4, z * 2.4, 2, 403)
    + 0.26 * Math.pow(Math.max(0, r1), 3) + 0.1 * Math.pow(Math.max(0, r2), 3) + 0.09 * Math.pow(bed, 6);
}

export function initTerrain(g: ShelfGrid) {
  grid = g;
  initBlocks();
  blocksR = blocks;
}
export function groundAt(x: number, z: number) { return grid.at(x, z); }

// ---------------------------------------------------------------- マーチングキューブ（疎）
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const EDGE = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

export type TileGeo = { geo: THREE.BufferGeometry; ao: Float32Array };

/** 1 区画（size m 四方）を voxel で作る。y の範囲 [yLo, yHi] */
export function buildTile(x0: number, z0: number, size: number, vs: number, yLo: number, yHi: number): THREE.BufferGeometry | null {
  const nx = Math.round(size / vs), nz = nx, ny = Math.ceil((yHi - yLo) / vs);
  const sx = nx + 1, sz = nz + 1, sy = ny + 1;
  const idx = (i: number, j: number, k: number) => (k * sz + j) * sx + i; // i:x j:z k:y
  // 粗い走査：大きなブロック（約 2.4 m）の中心で |f| が小さい所だけを細かく評価
  const BA = Math.max(2, Math.round(2.4 / vs)); // 大ブロックの辺（voxel 数）
  const BB = Math.max(1, Math.round(1.2 / vs)); // 小ブロック
  const aN = Math.ceil(nx / BA), aK = Math.ceil(ny / BA);
  const field = new Float32Array(sx * sz * sy).fill(9);
  const done = new Uint8Array(sx * sz * sy);
  const active: number[] = []; // 小ブロックの (i0,j0,k0)
  const evalAt = (i: number, j: number, k: number): number => {
    const o = idx(i, j, k);
    if (!done[o]) { done[o] = 1; field[o] = sdf(x0 + i * vs, yLo + k * vs, z0 + j * vs); }
    return field[o];
  };
  for (let ak = 0; ak < aK; ak++) for (let aj = 0; aj < aN; aj++) for (let ai = 0; ai < aN; ai++) {
    // 大ブロック：中心と 8 隅の符号が割れるか、どれかが表面に近ければ細かく見る
    const ci = (ai + 0.5) * BA, cj = (aj + 0.5) * BA, ck = (ak + 0.5) * BA;
    const fa = sdf(x0 + ci * vs, yLo + ck * vs, z0 + cj * vs);
    let pos_ = fa > 0, neg_ = fa <= 0, mn = Math.abs(fa);
    for (let c = 0; c < 8; c++) {
      const i = Math.min(nx, (ai + CORNER[c][0]) * BA), j = Math.min(nz, (aj + CORNER[c][2]) * BA), k = Math.min(ny, (ak + CORNER[c][1]) * BA);
      const v = evalAt(i, j, k);
      if (v > 0) pos_ = true; else neg_ = true;
      mn = Math.min(mn, Math.abs(v));
    }
    if (!(pos_ && neg_) && mn > 3.2) continue;
    for (let bk = 0; bk < BA; bk += BB) for (let bj = 0; bj < BA; bj += BB) for (let bi = 0; bi < BA; bi += BB) {
      const i0 = ai * BA + bi, j0 = aj * BA + bj, k0 = ak * BA + bk;
      if (i0 >= nx || j0 >= nz || k0 >= ny) continue;
      let p2 = false, n2 = false, m2 = 1e9;
      for (let c = 0; c < 8; c++) {
        const v = evalAt(Math.min(nx, i0 + CORNER[c][0] * BB), Math.min(nz, j0 + CORNER[c][2] * BB), Math.min(ny, k0 + CORNER[c][1] * BB));
        if (v > 0) p2 = true; else n2 = true;
        m2 = Math.min(m2, Math.abs(v));
      }
      const fb = sdf(x0 + (i0 + BB / 2) * vs, yLo + (k0 + BB / 2) * vs, z0 + (j0 + BB / 2) * vs);
      if (fb > 0) p2 = true; else n2 = true;
      m2 = Math.min(m2, Math.abs(fb));
      if (!(p2 && n2) && m2 > 0.9) continue;
      active.push(i0, j0, k0);
      for (let k = k0; k <= Math.min(ny, k0 + BB); k++) for (let j = j0; j <= Math.min(nz, j0 + BB); j++) for (let i = i0; i <= Math.min(nx, i0 + BB); i++) evalAt(i, j, k);
    }
  }
  const pos: number[] = [], index: number[] = [];
  const cache = new Map<number, number>();
  const cv = new Float32Array(8);
  const edgeVert = (i: number, j: number, k: number, e: number): number => {
    const a = EDGE[e][0], b = EDGE[e][1];
    const ca = CORNER[a], cb = CORNER[b];
    const ia = i + ca[0], ja = j + ca[2], ka = k + ca[1];
    const ib = i + cb[0], jb = j + cb[2], kb = k + cb[1];
    const lowFirst = ka < kb || (ka === kb && (ja < jb || (ja === jb && ia < ib)));
    const li = lowFirst ? ia : ib, lj = lowFirst ? ja : jb, lk = lowFirst ? ka : kb;
    const axis = ia !== ib ? 0 : (ja !== jb ? 2 : 1);
    const key = idx(li, lj, lk) * 3 + axis;
    const c = cache.get(key);
    if (c !== undefined) return c;
    const fa = cv[a], fb = cv[b];
    const t = fa === fb ? 0.5 : fa / (fa - fb);
    const id = pos.length / 3;
    pos.push(x0 + (ia + (ib - ia) * t) * vs, yLo + (ka + (kb - ka) * t) * vs, z0 + (ja + (jb - ja) * t) * vs);
    cache.set(key, id);
    return id;
  };
  const ev: number[] = new Array(12);
  for (let a = 0; a < active.length; a += 3) {
    const i0 = active[a], j0 = active[a + 1], k0 = active[a + 2];
    for (let k = k0; k < Math.min(ny, k0 + BB); k++) for (let j = j0; j < Math.min(nz, j0 + BB); j++) for (let i = i0; i < Math.min(nx, i0 + BB); i++) {
      let ci = 0;
      for (let c = 0; c < 8; c++) {
        const v = field[idx(i + CORNER[c][0], j + CORNER[c][2], k + CORNER[c][1])];
        cv[c] = v;
        if (v < 0) ci |= 1 << c;
      }
      const em = edgeTable[ci];
      if (em === 0) continue;
      for (let e = 0; e < 12; e++) if (em & (1 << e)) ev[e] = edgeVert(i, j, k, e);
      for (let t = ci * 16; triTable[t] !== -1 && t < ci * 16 + 16; t += 3) index.push(ev[triTable[t]], ev[triTable[t + 1]], ev[triTable[t + 2]]);
    }
  }
  if (index.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // 向き：面の法線が外（f が増える向き）を向く
  {
    const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
    let agree = 0;
    for (let v = 0; v < P.count; v += 29) {
      const x = P.getX(v), y = P.getY(v), z = P.getZ(v), e = 0.12;
      const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      agree += Math.sign(gx * Nn.getX(v) + gy * Nn.getY(v) + gz * Nn.getZ(v));
    }
    if (agree < 0) {
      const ix = geo.index!;
      for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t + 1), b = ix.getX(t + 2); ix.setX(t + 1, b); ix.setX(t + 2, a); }
      geo.computeVertexNormals();
    }
  }
  // 区画の境の頂点は距離場の勾配を法線にする（継ぎ目の明るさの差を消す）
  {
    const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
    const eps = 1e-3, e = vs * 0.35, v3 = new THREE.Vector3();
    for (let v = 0; v < P.count; v++) {
      const x = P.getX(v), y = P.getY(v), z = P.getZ(v);
      if (Math.abs(x - x0) < eps || Math.abs(x - (x0 + size)) < eps || Math.abs(z - z0) < eps || Math.abs(z - (z0 + size)) < eps) {
        v3.set(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)).normalize();
        Nn.setXYZ(v, v3.x, v3.y, v3.z);
      }
    }
  }
  return geo;
}

/** 頂点の被覆・砂・色調・くぼみ（シェーダの aCover / aSand） */
export function paintTile(geo: THREE.BufferGeometry, withAo: boolean) {
  const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
  const n = P.count;
  const cover = new Float32Array(n * 4), sandA = new Float32Array(n), uv = new Float32Array(n * 2);
  for (let v = 0; v < n; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), nx = Nn.getX(v), ny = Nn.getY(v), nz = Nn.getZ(v);
    const zE = zbAt(x);
    let ao = 0;
    if (withAo) ao = Math.min(1, Math.max(0, (0.8 - sdf(x + nx * 0.8, y + ny * 0.8, z + nz * 0.8)) / 0.8));
    else ao = Math.max(0, -ny) * 0.25;
    const steep = 1 - Math.max(0, Math.abs(ny));
    const nz2 = fbm(x * 0.5 + y * 0.3, z * 0.5, 2, 3) * 0.5 + 0.5;
    const onShelf = z < zE + 2 && y > -17;
    cover[v * 4] = Math.max(0, ny) * (0.25 + 0.5 * nz2) * (1 - ao * 0.4);
    cover[v * 4 + 1] = Math.min(1, steep * 1.5 * (0.55 + 0.45 * (fbm(x * 0.8 + 5, z * 0.8 + y * 0.6, 2, 9) * 0.5 + 0.5)) + ao * 0.2);
    cover[v * 4 + 2] = ao;
    const tone = onShelf ? grid.toneAt(x, z) : 0.3 + 0.3 * (fbm(x * 0.03, y * 0.03 + z * 0.02, 2, 17) * 0.5 + 0.5);
    cover[v * 4 + 3] = Math.min(1, Math.max(0, tone));
    // 砂：棚は格子の砂、崖下は平らな所に溜まる。壁・急な面には付かない
    let sand = 0;
    if (onShelf) sand = grid.sandAt(x, z) * Math.max(0, Math.min(1, (ny - 0.5) * 3));
    else if (y < -22) sand = Math.max(0, Math.min(1, (ny - 0.55) * 3)) * smooth(0.0, 0.35, fbm(x * 0.06 + 30, z * 0.06, 3, 91) + 0.12) * smooth(-2, 3, z - wallBaseZ(x));
    sandA[v] = sand;
    if (sand > 0.2) { cover[v * 4] *= 1 - sand; cover[v * 4 + 1] *= 1 - sand * 0.8; }
  }
  geo.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  geo.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** ある (x,z) の列の、固体の上面（床）と下面（天井になる庇の下）を上から探す */
export function scanColumn(x: number, z: number, yTop = -2, yBot = -72, step = 0.5): { floors: number[]; roofs: number[] } {
  const floors: number[] = [], roofs: number[] = [];
  let prev = sdf(x, yTop, z), py = yTop;
  for (let y = yTop - step; y >= yBot; y -= step) {
    const f = sdf(x, y, z);
    if (prev > 0 && f <= 0) { // 空気→岩：床
      let lo = y, hi = py;
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (sdf(x, m, z) > 0) hi = m; else lo = m; }
      floors.push((lo + hi) / 2);
    } else if (prev <= 0 && f > 0) { // 岩→空気：庇の下面
      let lo = y, hi = py;
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (sdf(x, m, z) > 0) lo = m; else hi = m; }
      roofs.push((lo + hi) / 2);
    }
    prev = f; py = y;
  }
  if (floors.length === 0 && prev <= 0) floors.push(yBot);
  return { floors, roofs };
}
