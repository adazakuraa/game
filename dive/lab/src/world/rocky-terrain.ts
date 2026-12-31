// 岩礁の地形。「岩が置いてある」ではなく「地面が岩」になるように、2 段で作る。
//  1) 岩盤の高さ場：ボロノイの区画（大きな岩塊）が段差・傾き・丸みをもち、境目は割れ目（狭く深い溝）になる。
//     岩塊の上には転石が溶け込み、大きなうねり・溝・棚が重なる。砂は低い所に溜まり、岩の肩を埋める。
//  2) 高さ場に収まらない部分（アーチ・穴の空いた岩・岩の下の空洞・割れ目の谷）は、符号付き距離場からマーチングキューブでメッシュを作る。
//     地面（高さ場）も同じ場に入れて一つの面にし、岩の根元には砂の盛り上がり（フィレット）を足して継ぎ目を消す。
import * as THREE from 'three';
import { edgeTable as edgeTableT, triTable as triTableT } from 'three/examples/jsm/objects/MarchingCubes.js';
import { fbm, fbm3, hash2 } from './noise';
import type { SpotList } from './rockkit';

// 型定義は配列の配列だが、実体は平らな Int32Array
const edgeTable = edgeTableT as unknown as Int32Array;
const triTable = triTableT as unknown as Int32Array;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- ボロノイ
type VorOut = { d1: number; edge: number; cx: number; cz: number; r0: number; r1: number; r2: number; r3: number; r4: number; r5: number };
const V1: VorOut = { d1: 0, edge: 0, cx: 0, cz: 0, r0: 0, r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };
const V2: VorOut = { d1: 0, edge: 0, cx: 0, cz: 0, r0: 0, r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };

/** 格子 S のジッター付きボロノイ。最も近い点との距離・境界までの距離・その区画の乱数を返す */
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

// ---------------------------------------------------------------- 特徴（高さ場に収まらない岩）の置き場所
export type FeatureKind = 'arch' | 'shaft' | 'dolmen' | 'gorge';
export type FeatureDef = { kind: FeatureKind; x: number; z: number; yaw: number; hx: number; hz: number };
export const FEATURES: FeatureDef[] = [
  { kind: 'arch', x: -30, z: -24, yaw: 0.5, hx: 13, hz: 13 },
  { kind: 'shaft', x: 22, z: -30, yaw: -0.4, hx: 15, hz: 14 },
  { kind: 'dolmen', x: -8, z: 26, yaw: 0.9, hx: 11, hz: 11 },
  { kind: 'gorge', x: 38, z: 22, yaw: 0.25, hx: 16, hz: 14 },
  { kind: 'arch', x: -46, z: 38, yaw: 2.2, hx: 13, hz: 13 },
  { kind: 'dolmen', x: 6, z: -4, yaw: -1.2, hx: 11, hz: 11 },
];

// ---------------------------------------------------------------- 岩盤の高さ場
export type BedSample = { h: number; sand: number; edge: number; tone: number; blk: number };
/** なだらかな基準面（岩の段差のない部分）。沖（+z）へ下がる */
export function level(x: number, z: number): number {
  return -9.2 - (z + 70) * 0.034 + fbm(x * 0.018, z * 0.018, 3, 5) * 2.2;
}
const featLevel = FEATURES.map((f) => level(f.x, f.z) - 0.2);

/** 高さ（砂・特徴の均しを含む）。out に砂の割合・割れ目の近さ・岩の色調・区画の乱数を返す */
export function bed(x: number, z: number, out: BedSample): number {
  const lv = level(x, z);
  // 領域のゆがみ（境目をまっすぐにしない。大きなゆがみと小さなゆがみ）
  const wx = x + 9 * fbm(x * 0.022, z * 0.022, 2, 31) + 1.6 * fbm(x * 0.22, z * 0.22, 2, 33), wz = z + 9 * fbm(x * 0.022 + 9, z * 0.022, 2, 32) + 1.6 * fbm(x * 0.22 + 4, z * 0.22, 2, 34);
  // 割れ目の多さ：場所によって、板状の一枚岩（割れ目が少ない）から割れ目だらけの瓦礫状まで
  const cm = smooth(-0.3, 0.3, fbm(x * 0.03 + 90, z * 0.03, 2, 71));
  const cm2 = smooth(-0.2, 0.4, fbm(x * 0.045 + 30, z * 0.045 - 8, 2, 73));
  // 大きな岩塊
  vor(wx, wz, 7.2, 101, V1);
  const dx = wx - V1.cx, dz = wz - V1.cz;
  let h = (V1.r0 - 0.5) * 1.6 * (0.45 + 0.55 * cm) + (V1.r1 - 0.5) * 0.16 * dx + (V1.r2 - 0.5) * 0.16 * dz;
  const q = V1.d1 / 4.0;
  h -= (0.3 + V1.r3 * 0.9) * q * q * q * q; // 頂は平らで肩が丸い岩塊（実写の温帯の岩礁。q² だと山形に尖る）
  const e = V1.edge;
  h -= (0.04 + V1.r4 * V1.r4 * 1.9) * (0.5 + 0.5 * cm) * (1 - smooth(0, 0.14 + 0.3 * V1.r5, e)); // 割れ目（ほとんどは浅く、まれに深い）
  h -= 0.5 * (0.5 + 0.5 * cm) * Math.pow(1 - smooth(0, 1.1, e), 2); // 角の面取り（丸い岩の肩）
  // 転石（岩塊の上に載る丸い岩。高さ場に溶け込む）
  vor(wx + 17, wz + 5, 2.7, 202, V2);
  // 岩塊の中の細かい節理：小さな区画ごとの段差・傾き・割れ目（写真：岩面は一枚岩ではなく、板状に割れている）
  {
    const e2 = V2.edge;
    h += ((V2.r3 - 0.5) * 0.3 + (V2.r4 - 0.5) * 0.18 * (wx - V2.cx) * 0.3) * (0.5 + 0.5 * cm2);
    h -= (0.07 + V2.r1 * V2.r1 * 0.45) * (0.4 + 0.6 * cm2) * (1 - smooth(0, 0.07 + 0.1 * V2.r5, e2));
    h -= 0.16 * (0.4 + 0.6 * cm2) * Math.pow(1 - smooth(0, 0.5, e2), 2);
  }
  if (V2.r0 > 0.42) {
    const rad = 0.7 + V2.r1 * 1.0, qq = V2.d1 / rad;
    if (qq < 1) h += (0.25 + V2.r2 * 0.65) * (1 - qq * qq * qq * qq) * (0.85 + 0.3 * smooth(0, 0.2, V2.edge));
  }
  // 棚（長い段差）・うねり・溝
  const t = fbm(x * 0.02 + 7, z * 0.02, 2, 3) * 3.2;
  const f = Math.floor(t), fr = t - f;
  h += (f + smooth(0.55, 0.72, fr)) * 0.8;
  const gully = 1 - Math.abs(fbm(x * 0.024 + 3, z * 0.024, 2, 9));
  h -= 1.6 * smooth(0.9, 1.0, gully);
  h += fbm(x * 0.75, z * 0.75, 2, 21) * 0.18 + fbm(x * 1.7, z * 1.7, 3, 7) * 0.16 + fbm(x * 6, z * 6, 2, 11) * 0.045;
  // ごく浅い稜の起伏（割れた岩の肌。強くすると岩の頂がとげ状に尖る）
  h += (1 - Math.abs(fbm(x * 1.1 + 3, z * 1.1, 2, 51))) * 0.06 - 0.03 + (1 - Math.abs(fbm(x * 3.1, z * 3.1 + 7, 2, 53))) * 0.035;
  let hr = lv + h;
  // 特徴の足元は平らな砂の床にする
  let fw = 0;
  for (let k = 0; k < FEATURES.length; k++) {
    const F = FEATURES[k];
    const d = Math.hypot(x - F.x, z - F.z) + fbm(x * 0.1 + k, z * 0.1, 2, 41) * 5;
    const w = 1 - smooth(F.hx * 0.3, F.hx * 0.78, d);
    if (w > fw) { fw = w; if (w > 0) hr = hr + (featLevel[k] + fbm(x * 0.4, z * 0.4, 2, 3) * 0.18 - hr) * w; }
  }
  // 砂：低い所に溜まり、岩の肩を埋める。岩塊の頂は砂から出る
  const pocket = smooth(0.0, 0.42, fbm(x * 0.042 + 50, z * 0.042 - 20, 3, 61) + 0.32 * smooth(0.82, 1.0, gully));
  const M = Math.max(pocket, fw);
  const ripple = Math.sin((x * 0.8 + z * 0.35) * 2.2 + fbm(x * 0.2, z * 0.2, 2, 5) * 5) * 0.03;
  const sandSurf = lv - 0.45 + fbm(x * 0.07, z * 0.07, 2, 6) * 0.35 + ripple - 2.8 * (1 - M);
  const flatSand = fw > 0.01 ? featLevel[0] * 0 : 0; // （予約）
  void flatSand;
  const sandTop = fw > 0.5 ? Math.max(sandSurf, hr - 0.0) : sandSurf;
  const hf = Math.max(hr, sandTop);
  out.h = hf;
  out.sand = Math.min(1, Math.max(0, 0.5 + (sandTop - hr) * 5));
  out.edge = e;
  out.blk = V1.r3;
  out.tone = Math.min(1, Math.max(0, smooth(-0.15, 0.2, fbm(x * 0.02 + 70, z * 0.02, 2, 17)) * 0.7 + V1.r0 * 0.5 - 0.1));
  return hf;
}

// ---------------------------------------------------------------- 高さの格子
export class BedGrid {
  readonly n: number;
  readonly h: Float32Array;
  readonly sand: Float32Array;
  readonly edge: Float32Array;
  readonly tone: Float32Array;
  readonly blk: Float32Array;
  readonly ao: Float32Array;
  constructor(readonly size: number, readonly step: number) {
    this.n = Math.round(size / step) + 1;
    const N = this.n;
    this.h = new Float32Array(N * N); this.sand = new Float32Array(N * N); this.edge = new Float32Array(N * N);
    this.tone = new Float32Array(N * N); this.blk = new Float32Array(N * N); this.ao = new Float32Array(N * N);
    const o: BedSample = { h: 0, sand: 0, edge: 0, tone: 0, blk: 0 };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      bed(i * step - size / 2, j * step - size / 2, o);
      const k = j * N + i;
      this.h[k] = o.h; this.sand[k] = o.sand; this.edge[k] = o.edge; this.tone[k] = o.tone; this.blk[k] = o.blk;
    }
    // くぼみ（周りより低いほど暗い）：1 m と 3 m の輪の平均との差
    const rings = [Math.max(1, Math.round(1.0 / step)), Math.max(2, Math.round(3.0 / step))];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let acc = 0;
      for (const r of rings) {
        let s = 0;
        for (let a = 0; a < 8; a++) {
          const ii = Math.min(N - 1, Math.max(0, i + Math.round(Math.cos(a * 0.785) * r))), jj = Math.min(N - 1, Math.max(0, j + Math.round(Math.sin(a * 0.785) * r)));
          s += this.h[jj * N + ii];
        }
        acc += Math.max(0, s / 8 - this.h[j * N + i]) / (r * step * 0.8);
      }
      this.ao[j * N + i] = Math.min(1, acc * 0.55);
    }
  }
  private lerp(a: Float32Array, x: number, z: number): number {
    const N = this.n;
    const fi = Math.min(N - 1.001, Math.max(0, (x + this.size / 2) / this.step)), fj = Math.min(N - 1.001, Math.max(0, (z + this.size / 2) / this.step));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const p = a[j * N + i], q = a[j * N + i + 1], r = a[(j + 1) * N + i], s = a[(j + 1) * N + i + 1];
    return p * (1 - u) * (1 - v) + q * u * (1 - v) + r * (1 - u) * v + s * u * v;
  }
  at(x: number, z: number) { return this.lerp(this.h, x, z); }
  sandAt(x: number, z: number) { return this.lerp(this.sand, x, z); }
  toneAt(x: number, z: number) { return this.lerp(this.tone, x, z); }
  normalAt(x: number, z: number, out: THREE.Vector3) {
    const e = this.step;
    return out.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize();
  }
}

// ---------------------------------------------------------------- 被覆（シェーダの aCover）
/** 面の向き・くぼみ・場所から (上面の藻, 側面のサンゴモ, くぼみ, 色調) を決める */
export function coverOf(ny: number, cav: number, x: number, y: number, z: number, tone: number, o: Float32Array, k: number) {
  const up = Math.max(0, ny);
  const nz = fbm(x * 0.5 + y * 0.3, z * 0.5, 2, 3) * 0.5 + 0.5;
  o[k] = smooth(0.25, 0.8, up) * (0.32 + 0.45 * nz) * (1 - cav * 0.35);
  o[k + 1] = Math.max(0, 1 - Math.abs(ny) * 1.15) * (0.45 + 0.55 * (fbm(x * 0.8 + 5, z * 0.8 + y * 0.6, 2, 9) * 0.5 + 0.5)) + cav * 0.25;
  o[k + 2] = cav;
  o[k + 3] = tone;
}

// ---------------------------------------------------------------- 符号付き距離場（特徴）
type Poly = { cx: number; cy: number; cz: number; n: Float32Array; d: Float32Array; k: number; seed: number };
/** 平面で切った多面体。radii は各軸の半径、tilt は面の傾き、cuts は角を落とす斜めの面の数 */
function poly(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seed: number, cuts = 6, tilt = 0.1): Poly {
  const n: number[] = [], d: number[] = [];
  const hsh = (i: number) => hash2(i, seed, 77);
  const push = (nx: number, ny: number, nz: number, dd: number) => { const l = Math.hypot(nx, ny, nz); n.push(nx / l, ny / l, nz / l); d.push(dd); };
  const tl = () => (hsh(n.length) - 0.5) * 2 * tilt;
  push(1, tl(), tl(), rx * (0.9 + 0.2 * hsh(1))); push(-1, tl(), tl(), rx * (0.9 + 0.2 * hsh(2)));
  push(tl(), 1, tl(), ry * (0.9 + 0.2 * hsh(3))); push(tl(), -1, tl(), ry * (0.9 + 0.2 * hsh(4)));
  push(tl(), tl(), 1, rz * (0.9 + 0.2 * hsh(5))); push(tl(), tl(), -1, rz * (0.9 + 0.2 * hsh(6)));
  const m = Math.max(rx, ry, rz);
  for (let i = 0; i < cuts; i++) {
    const th = hsh(10 + i) * 6.283, el = (hsh(30 + i) - 0.4) * 1.5;
    const nx = Math.cos(th) * Math.cos(el), ny = Math.sin(el), nz = Math.sin(th) * Math.cos(el);
    const ext = Math.abs(nx) * rx + Math.abs(ny) * ry + Math.abs(nz) * rz;
    push(nx, ny, nz, ext * (0.78 + 0.14 * hsh(50 + i)) - 0.0 * m);
  }
  return { cx, cy, cz, n: Float32Array.from(n), d: Float32Array.from(d), k: 0.9, seed };
}
function sdPoly(p: Poly, x: number, y: number, z: number): number {
  const qx = x - p.cx, qy = y - p.cy, qz = z - p.cz;
  let m = -1e9;
  const k = p.k;
  for (let i = 0; i < p.d.length; i++) {
    const v = p.n[i * 3] * qx + p.n[i * 3 + 1] * qy + p.n[i * 3 + 2] * qz - p.d[i];
    // 面の交わりを丸める（写真：花崗岩は角がなく、ぼってりした塊）
    const d = Math.abs(m - v);
    m = d < k ? Math.max(m, v) + (k - d) * (k - d) / (4 * k) : Math.max(m, v);
  }
  return m;
}
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** 横向きに伸びる楕円柱（トンネル）：中心線 (ax,ay,az)-(bx,by,bz)、断面の半径 ry・rz */
function sdTube(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ry: number, rz: number): number {
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  const l2 = vx * vx + vy * vy + vz * vz;
  let t = ((x - ax) * vx + (y - ay) * vy + (z - az) * vz) / l2; t = Math.min(1, Math.max(0, t));
  const px = x - (ax + vx * t), py = (y - (ay + vy * t)) / ry, pz = (z - (az + vz * t)) / rz;
  return (Math.sqrt(py * py + pz * pz) - 1) * Math.min(ry, rz);
}

type Sdf = {
  bound: [number, number, number]; // ローカルの |x| |z| の範囲と y の上限（y0 から）
  f(lx: number, ly: number, lz: number): number; // ly は y0 からの高さ
};

function makeFeatureSdf(kind: FeatureKind, seed: number): Sdf {
  const R = (i: number) => hash2(i, seed, 5);
  if (kind === 'arch') {
    // 二つの岩の柱の上に岩の梁が渡る。柱の間が通れる
    const A = poly(-4.9, 1.2, -0.2, 2.1, 3.9, 2.5, seed + 1, 7, 0.14);
    const B = poly(4.6, 1.0, 0.5, 2.3, 3.6, 2.7, seed + 2, 7, 0.14);
    const C = poly(0, 3.9, 0.1, 5.8, 1.05, 2.8, seed + 3, 6, 0.09);
    const D = poly(-7.0, 0.4, 2.8, 1.6, 1.3, 1.4, seed + 4, 5, 0.2);
    const E = poly(6.6, 0.2, -3.0, 1.5, 1.1, 1.6, seed + 5, 5, 0.2);
    const G = poly(0.6, 5.0, -0.5, 1.9, 0.8, 1.5, seed + 6, 5, 0.2);
    return {
      bound: [8, 7, 6.5],
      f: (x, y, z) => {
        let f = Math.min(sdPoly(A, x, y, z), sdPoly(B, x, y, z));
        f = smin(f, sdPoly(C, x, y, z), 0.35);
        f = smin(f, sdPoly(D, x, y, z), 0.3); f = smin(f, sdPoly(E, x, y, z), 0.3); f = smin(f, sdPoly(G, x, y, z), 0.3);
        return f + disp(x, y, z, seed);
      },
    };
  }
  if (kind === 'shaft') {
    // 厚い岩塊。上から垂直の穴が空き、下の空洞へ抜け、空洞は横の出口で外へつながる
    const P = poly(0, 1.5, 0, 6.2, 3.4, 5.2, seed + 1, 9, 0.1);
    const S2 = poly(-5.5, 0.2, 3.5, 2.2, 1.6, 1.8, seed + 2, 5, 0.2);
    const T1 = poly(-2.8, 4.6, -1.8, 2.4, 1.1, 1.9, seed + 3, 6, 0.2);
    const T2 = poly(3.6, 4.9, 2.0, 1.9, 1.0, 1.6, seed + 4, 6, 0.2);
    const T3 = poly(3.2, 3.9, -3.3, 1.6, 0.9, 1.3, seed + 5, 5, 0.2);
    return {
      bound: [14, 7, 7],
      f: (x, y, z) => {
        let f = smin(sdPoly(P, x, y, z), sdPoly(S2, x, y, z), 0.4);
        f = smin(f, smin(sdPoly(T1, x, y, z), smin(sdPoly(T2, x, y, z), sdPoly(T3, x, y, z), 0.3), 0.3), 0.35);
        const wob = fbm(x * 0.6, z * 0.6, 2, seed) * 0.3;
        const shaft = Math.hypot(x - 1.0, z - 0.4) - (1.15 + wob) + (y < 2.2 ? 0 : Math.max(0, (y - 3.9)) * 0.5); // 上の縁は少し開く
        const chamber = (Math.hypot((x - 0.2) / 3.5, (y - 0.4) / 2.0, (z) / 2.9) - 1) * 1.9;
        const exit = sdTube(x, y, z, 2, 0.5, -1.0, 9.5, 0.3, -1.6, 1.15, 1.35);
        f = smax(f, -shaft, 0.25);
        f = smax(f, -chamber, 0.35);
        f = smax(f, -exit, 0.3);
        return f + disp(x, y, z, seed) * 0.8;
      },
    };
  }
  if (kind === 'dolmen') {
    // 大きな平らな岩が二つの岩に載り、下に這って通れる隙間ができる
    const T = poly(0, 2.9, 0, 3.8, 0.9, 2.7, seed + 1, 6, 0.1);
    const S1 = poly(-2.5, 0.8, 0.6, 1.5, 1.9, 1.3, seed + 2, 6, 0.15);
    const S2 = poly(2.4, 0.7, -0.9, 1.6, 1.8, 1.4, seed + 3, 6, 0.15);
    const BK = poly(0.2, 1.0, 3.3, 2.6, 1.6, 1.0, seed + 4, 5, 0.12);
    const T2 = poly(1.2, 4.3, 0.4, 1.5, 0.6, 1.2, seed + 5, 4, 0.2);
    return {
      bound: [7, 6, 5.5],
      f: (x, y, z) => {
        let f = smin(sdPoly(S1, x, y, z), sdPoly(S2, x, y, z), 0.3);
        f = smin(f, sdPoly(T, x, y, z), 0.25);
        f = smin(f, sdPoly(BK, x, y, z), 0.3);
        f = smin(f, sdPoly(T2, x, y, z), 0.25);
        return f + disp(x, y, z, seed);
      },
    };
  }
  // gorge：長い岩の壁の間を割れ目が貫く。割れ目の上にくさび状の岩が挟まる
  const W = poly(0, 1.6, 0, 9.5, 3.3, 5.5, seed + 1, 10, 0.08);
  const K1 = poly(-3.2, 3.0, 0.1, 1.5, 1.0, 1.9, seed + 2, 5, 0.2);
  const K2 = poly(3.0, 2.5, -0.1, 1.4, 0.9, 1.9, seed + 3, 5, 0.2);
  return {
    bound: [11, 6, 7],
    f: (x, y, z) => {
      const sx = Math.sin(x * 0.28 + R(1) * 6) * 0.45;
      const slot = Math.abs(z - sx) - (1.55 - Math.max(0, (y - 1.5)) * 0.0 + Math.sin(x * 0.9 + 1) * 0.25 + (y > 2.5 ? 0.2 : 0));
      let f = smax(sdPoly(W, x, y, z), -slot, 0.2);
      f = smin(f, smin(sdPoly(K1, x, y, z), sdPoly(K2, x, y, z), 0.3), 0.15);
      return f + disp(x, y, z, seed);
    },
  };
}
/** 面の荒れ（大きな起伏＋ざらつき） */
function disp(x: number, y: number, z: number, seed: number): number {
  return fbm3(x * 0.32, y * 0.32, z * 0.32, 2, seed) * 1.1 + fbm3(x * 1.1, y * 1.1, z * 1.1, 2, seed + 5) * 0.32 + fbm3(x * 3.4, y * 3.4, z * 3.4, 2, seed + 3) * 0.09;
}

// ---------------------------------------------------------------- マーチングキューブ
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const EDGE = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

export type FeatureMesh = {
  def: FeatureDef;
  geo: THREE.BufferGeometry;
  /** 列ごとの情報（0.3 m 格子）：最下の固体の上面・隙間の天井の下面（なければ NaN）・最上の固体の上面 */
  col: { x0: number; z0: number; step: number; nx: number; nz: number; gl: Float32Array; rb: Float32Array; rt: Float32Array };
  y0: number;
};

/** 特徴 1 つ分のメッシュ。地面は grid の補間と同じ面を使う（継ぎ目が出ない） */
export function buildFeature(def: FeatureDef, idx: number, grid: BedGrid, vs: number): FeatureMesh {
  const sdf = makeFeatureSdf(def.kind, 900 + idx * 13);
  const y0 = featLevel[FEATURES.indexOf(def)] ?? level(def.x, def.z);
  const cy = Math.cos(def.yaw), sy = Math.sin(def.yaw);
  const toLocal = (x: number, z: number): [number, number] => { const dx = x - def.x, dz = z - def.z; return [dx * cy + dz * sy, -dx * sy + dz * cy]; };
  const [bx, byTop, bz] = sdf.bound;
  const rock = (x: number, y: number, z: number): number => {
    const [lx, lz] = toLocal(x, z);
    const ly = y - y0;
    if (Math.abs(lx) > bx || Math.abs(lz) > bz || ly > byTop || ly < -4) return 9;
    return sdf.f(lx, ly, lz);
  };
  const x0 = def.x - def.hx, z0 = def.z - def.hz;
  const nx = Math.round((def.hx * 2) / vs), nz = Math.round((def.hz * 2) / vs);
  const yMin = y0 - 2.6, yMax = y0 + byTop + 1.0;
  const ny = Math.ceil((yMax - yMin) / vs);
  const sx = nx + 1, sz = nz + 1, sy_ = ny + 1;
  const field = new Float32Array(sx * sz * sy_);
  const gY = new Float32Array(sx * sz);
  const idxOf = (i: number, j: number, k: number) => (k * sz + j) * sx + i; // i:x j:z k:y
  for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) {
    const x = x0 + i * vs, z = z0 + j * vs;
    let yg = grid.at(x, z);
    // 岩の根元に砂が盛り上がる
    const dr = rock(x, yg + 0.1, z);
    if (dr < 1.1 && dr > -0.2) yg += 0.34 * Math.pow(1 - Math.max(0, dr) / 1.1, 2);
    gY[j * sx + i] = yg;
    for (let k = 0; k < sy_; k++) {
      const y = yMin + k * vs;
      let f = y - yg;
      if (f > -2.5 && y < yMax) { const r = rock(x, y, z); if (r < f) f = r; }
      field[idxOf(i, j, k)] = f;
    }
  }
  // 面を作る
  const pos: number[] = [], index: number[] = [];
  const cache = new Int32Array(sx * sz * sy_ * 3).fill(-1);
  const cv = new Float32Array(8);
  const edgeVert = (i: number, j: number, k: number, e: number): number => {
    const a = EDGE[e][0], b = EDGE[e][1];
    const ca = CORNER[a], cb = CORNER[b];
    const ia = i + ca[0], ja = j + ca[1] * 0 + ca[2], ka = k + ca[1]; // 角の (x, y→k, z→j)
    const ib = i + cb[0], jb = j + cb[2], kb = k + cb[1];
    // 小さい方の格子点を鍵にする
    const lowFirst = ia + ja * 100003 + ka * 7 < ib + jb * 100003 + kb * 7;
    const li = lowFirst ? ia : ib, lj = lowFirst ? ja : jb, lk = lowFirst ? ka : kb;
    const axis = ia !== ib ? 0 : (ja !== jb ? 2 : 1);
    const key = idxOf(li, lj, lk) * 3 + axis;
    if (cache[key] >= 0) return cache[key];
    const fa = cv[a], fb = cv[b];
    const t = fa === fb ? 0.5 : fa / (fa - fb);
    const px = x0 + (ia + (ib - ia) * t) * vs, pz = z0 + (ja + (jb - ja) * t) * vs, py = yMin + (ka + (kb - ka) * t) * vs;
    const id = pos.length / 3;
    pos.push(px, py, pz);
    cache[key] = id;
    return id;
  };
  for (let k = 0; k < ny; k++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let ci = 0;
    for (let c = 0; c < 8; c++) {
      const v = field[idxOf(i + CORNER[c][0], j + CORNER[c][2], k + CORNER[c][1])];
      cv[c] = v;
      if (v < 0) ci |= 1 << c;
    }
    const em = edgeTable[ci];
    if (em === 0) continue;
    const ev: number[] = new Array(12);
    for (let e = 0; e < 12; e++) if (em & (1 << e)) ev[e] = edgeVert(i, j, k, e);
    for (let t = ci * 16; triTable[t] !== -1 && t < ci * 16 + 16; t += 3) {
      index.push(ev[triTable[t]], ev[triTable[t + 1]], ev[triTable[t + 2]]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // 向きの確認：面の法線が外（f の増える向き）を向くように
  {
    const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
    let agree = 0, total = 0;
    for (let v = 0; v < P.count; v += 37) {
      const x = P.getX(v), y = P.getY(v), z = P.getZ(v);
      const e = 0.12;
      const f = (xx: number, yy: number, zz: number) => Math.min(yy - grid.at(xx, zz), rock(xx, yy, zz));
      const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
      agree += Math.sign(gx * Nn.getX(v) + gy * Nn.getY(v) + gz * Nn.getZ(v)); total++;
    }
    if (agree < 0) {
      const ix = geo.index!;
      for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t + 1), b = ix.getX(t + 2); ix.setX(t + 1, b); ix.setX(t + 2, a); }
      geo.computeVertexNormals();
    }
    void total;
  }
  // 被覆
  const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
  const cover = new Float32Array(P.count * 4), sandA = new Float32Array(P.count), uv = new Float32Array(P.count * 2);
  const fAll = (x: number, y: number, z: number) => Math.min(y - grid.at(x, z), rock(x, y, z));
  for (let v = 0; v < P.count; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), nxv = Nn.getX(v), nyv = Nn.getY(v), nzv = Nn.getZ(v);
    const ao = Math.min(1, Math.max(0, (0.7 - fAll(x + nxv * 0.7, y + nyv * 0.7, z + nzv * 0.7)) / 0.7));
    const gy = grid.at(x, z);
    const hh = y - gy;
    const tone = Math.min(1, Math.max(0, 0.15 + hash2(idx, 3, 9) * 0.3 + 0.25 * grid.toneAt(x, z)));
    coverOf(nyv, ao, x, y, z, tone, cover, v * 4);
    // 地面の部分は格子と同じ砂の割合。岩の根元は砂をまとう
    const onGround = hh < 0.45 + 0.34;
    const film = smooth(0.55, 0.0, hh) * (0.35 + 0.65 * Math.max(0, nyv));
    sandA[v] = onGround ? Math.max(grid.sandAt(x, z) * smooth(0.9, 0.2, hh), film) : 0;
  }
  geo.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  geo.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // 列の情報（床・天井）
  const cstep = 0.3;
  const cnx = Math.round((def.hx * 2) / cstep), cnz = Math.round((def.hz * 2) / cstep);
  const gl = new Float32Array((cnx + 1) * (cnz + 1)).fill(NaN), rb = new Float32Array((cnx + 1) * (cnz + 1)).fill(NaN), rt = new Float32Array((cnx + 1) * (cnz + 1)).fill(NaN);
  for (let j = 0; j <= cnz; j++) for (let i = 0; i <= cnx; i++) {
    const x = x0 + i * cstep, z = z0 + j * cstep;
    const fi = Math.min(nx - 0.001, Math.max(0, (x - x0) / vs)), fj = Math.min(nz - 0.001, Math.max(0, (z - z0) / vs));
    const ii = Math.floor(fi), jj = Math.floor(fj);
    // 列を上から下へ。固体（f<0）の上面と、固体の下の空洞を探す
    let topSolid = NaN, lowSolidTop = NaN, roofBottom = NaN;
    let prevSolid = false, lastAirTop = NaN;
    const solidAt = (k: number) => field[idxOf(ii, jj, k)] < 0;
    // 下から：地面 → 空洞 → 天井
    let state = 0; // 0: 最下の固体の中, 1: 空洞, 2: 天井の固体の中
    let groundTop = NaN, gapTop = NaN, roofTop = NaN;
    const ky0 = 0;
    prevSolid = solidAt(ky0);
    if (!prevSolid) { gl[j * (cnx + 1) + i] = yMin; rt[j * (cnx + 1) + i] = yMin; continue; }
    state = 0;
    for (let k = 1; k < sy_; k++) {
      const s = solidAt(k);
      const y = yMin + k * vs;
      if (state === 0 && !s) { groundTop = y - vs * 0.5; state = 1; }
      else if (state === 1 && s) { gapTop = y - vs * 0.5; state = 2; }
      else if (state === 2 && !s) { roofTop = y - vs * 0.5; state = 3; }
    }
    void topSolid; void lowSolidTop; void roofBottom; void lastAirTop;
    const o = j * (cnx + 1) + i;
    if (state === 0) { groundTop = yMax; }
    gl[o] = groundTop;
    if (state >= 2) {
      // 空洞の上に天井があるか、背の低い隙間（0.4 m 未満）は無視
      rb[o] = gapTop; rt[o] = state === 3 ? roofTop : yMax;
    } else { rt[o] = groundTop; }
  }
  return { def, geo, col: { x0, z0, step: cstep, nx: cnx, nz: cnz, gl, rb, rt }, y0 };
}

/** 面の点（生き物・藻を置く場所） */
export function spotsOf(geo: THREE.BufferGeometry, spots: SpotList, every = 5) {
  const P = geo.attributes.position as THREE.BufferAttribute, N = geo.attributes.normal as THREE.BufferAttribute, C = geo.attributes.aCover as THREE.BufferAttribute;
  for (let v = 0; v < P.count; v += every) {
    spots.push({ p: new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)), n: new THREE.Vector3(N.getX(v), N.getY(v), N.getZ(v)), cav: C.getZ(v) });
  }
}
