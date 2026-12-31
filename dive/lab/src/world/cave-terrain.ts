// 水中洞窟の地形。通路・広間・竪穴・くぐりの網を一つの符号付き距離場にして、マーチングキューブでメッシュにする。
//  ・通路は節の列（水平位置・床の高さ・半幅・半高）を結んだ楕円断面の管。広間は断面が大きい節。管ごとに床の面で切る（床は砂・シルトの平らな面）
//  ・壁は 3 次元の雑音（広がり・狭まり）と、水平の棚（層理）と割れ目。床には崩れ落ちた角張った岩
//  ・入口は水深 36 m のブルーホールの横穴と同じ断面（半幅 3.8 m・半高 2.0 m）。奥は行き止まり（貫通しない）
// 座標：y 上、水面 y=0。 x, z は ±HALF。洞窟は水面の下 36〜60 m。
import { fbm, fbm3, hash2, rng, vnoise } from './noise';
import { smax, smin, smooth } from './sdfmath';
import { MOUTH, TUNNEL_Y } from './bluehole-terrain';

export const HALF = 75;
/** 節：床の高さ fy、半幅 rw、半高 h。空間の中心の高さは fy + 0.7h */
/** rp：天井の形の指数（2＝楕円のドーム、4〜6＝平らな天井で角がある、写真 Eerie・Brian Paul）。rj：天井のゴツゴツ（鋭い凹凸の振幅 m） */
type N = { x: number; z: number; fy: number; rw: number; h: number; rp: number; rj: number };
const n = (x: number, z: number, fy: number, rw: number, h: number, rp = 2, rj = 0): N => ({ x, z, fy, rw, h, rp, rj });
const FY0 = TUNNEL_Y - MOUTH.h * 0.7 + 0.0; // 入口の床の高さ（中心 = TUNNEL_Y）
const W0 = MOUTH.w, H0 = MOUTH.h;

/** 管の列。それぞれ折れ線（隣り合う節を管でつなぐ）。vertical は竪穴（床で切らない） */
export type Route = { name: string; nodes: N[]; vertical?: boolean };
export const ROUTES: Route[] = [
  // 本線：入口（ブルーホールの横穴と同じ断面）→ 前室（平らな天井）→ 大広間（ドーム・崩落の岩）→ くぐり → 鍾乳石の広間（高いドーム）→ 奥の細い通路（鋭い凹凸の低い天井）→ 行き止まり
  { name: 'main1', nodes: [n(-73, 0, FY0, 5.4, 3.0), n(-66, 0, FY0, W0 + 0.6, H0 + 0.3), n(-54, 3, FY0, W0 + 0.6, H0 + 0.8, 3), n(-44, -2, FY0 - 0.6, 5.6, 3.5, 5), n(-32, -9, FY0 - 1.2, 6.5, 4.0, 5.5)] },
  { name: 'roomB', nodes: [n(-32, -9, FY0 - 1.2, 6.5, 4.0, 5.5), n(-22, -12, FY0 - 1.8, 11, 7.2, 2.6, 0.5), n(-10, -14, FY0 - 2.0, 13, 9.5, 2, 0.9), n(0, -10, FY0 - 1.4, 9, 6.0, 2.4, 0.5)] },
  { name: 'squeeze', nodes: [n(0, -10, FY0 - 1.4, 9, 6.0, 2.4, 0.5), n(8, -5, FY0 - 2.6, 2.6, 1.3, 4), n(14, 0, FY0 - 2.8, 2.2, 0.95, 5), n(20, 5, FY0 - 2.6, 3.4, 1.7, 5)] },
  { name: 'main2', nodes: [n(20, 5, FY0 - 2.6, 3.4, 1.7, 5), n(28, 12, FY0 - 2.2, 5.4, 3.0, 6), n(34, 20, FY0 - 2.0, 9, 6.4, 2.4, 0.4), n(40, 28, FY0 - 2.4, 11, 8.6, 2, 0.3)] },
  { name: 'main3', nodes: [n(40, 28, FY0 - 2.4, 11, 8.6, 2, 0.3), n(46, 38, FY0 - 3.0, 4.2, 3.0, 2.6, 1.1), n(52, 46, FY0 - 3.4, 2.8, 2.1, 2.2, 1.5), n(57, 53, FY0 - 3.6, 2.0, 1.5, 2, 1.4)] },
  // 脇道 1：前室から南へ。平らな低い天井（層理面）で、狭まって小さな部屋で行き止まり
  { name: 'sideS', nodes: [n(-44, -2, FY0 - 0.6, 5.6, 3.5, 5), n(-42, -14, FY0 - 0.8, 3.4, 1.7, 6), n(-38, -26, FY0 - 1.6, 2.8, 1.5, 6, 0.3), n(-32, -38, FY0 - 2.4, 5.0, 3.4, 3.5, 0.5), n(-28, -42, FY0 - 2.4, 3.8, 2.8, 3, 0.6)] },
  // 脇道 2：広間から北へ。高く細い割れ目（写真 Apraiz）で竪穴へ。下は細く、行き止まり
  { name: 'sideN', nodes: [n(-10, -14, FY0 - 2.0, 13, 9.5, 2, 0.9), n(-8, -28, FY0 - 2.4, 2.0, 4.6, 2.2, 0.7), n(-5, -36, FY0 - 2.6, 2.2, 4.8, 2.2, 0.7)] },
  { name: 'shaft', vertical: true, nodes: [n(-5, -36, FY0 - 2.6, 2.3, 4.0), n(-5, -36, FY0 - 9.0, 2.3, 4.0), n(-5, -36, FY0 - 15.0, 2.5, 3.0)] },
  { name: 'lower', nodes: [n(-5, -36, FY0 - 15.0, 2.9, 2.0, 2.4, 0.8), n(6, -42, FY0 - 15.6, 2.6, 1.7, 2.4, 1.2), n(16, -50, FY0 - 16.0, 2.2, 1.3, 2.2, 1.3), n(22, -57, FY0 - 16.2, 3.8, 2.4, 2.4, 1.0)] },
  // 脇道 3：鍾乳石の広間から東へ。粘土の床の部屋（ドーム）で行き止まり
  { name: 'sideE', nodes: [n(40, 28, FY0 - 2.4, 11, 8.6, 2, 0.3), n(52, 24, FY0 - 2.6, 3.8, 2.6, 4, 0.5), n(62, 18, FY0 - 2.8, 3.4, 2.2, 4, 0.6), n(67, 12, FY0 - 3.0, 5.6, 4.0, 2, 0.4)] },
  // 脇道 4：くぐりの先から低い横穴（這って入る高さ）→ 平らな天井の広い部屋
  { name: 'crawl', nodes: [n(20, 5, FY0 - 2.6, 3.4, 1.7, 5), n(26, -6, FY0 - 2.4, 3.0, 0.9, 6), n(30, -18, FY0 - 2.2, 3.6, 0.95, 6), n(33, -30, FY0 - 2.0, 6.5, 3.6, 6)] },
];

type Seg = { a: N; b: N; vertical: boolean; minx: number; maxx: number; minz: number; maxz: number; miny: number; maxy: number; rt: number };
const SEGS: Seg[] = [];
for (const [ri, r] of ROUTES.entries()) {
  for (let i = 0; i < r.nodes.length - 1; i++) {
    const a = r.nodes[i], b = r.nodes[i + 1];
    const M = Math.max(a.rw, b.rw) + 9, MH = Math.max(a.h, b.h) + 9;
    SEGS.push({
      a, b, vertical: !!r.vertical, rt: ri,
      minx: Math.min(a.x, b.x) - M, maxx: Math.max(a.x, b.x) + M, minz: Math.min(a.z, b.z) - M, maxz: Math.max(a.z, b.z) + M,
      miny: Math.min(a.fy, b.fy) - MH, maxy: Math.max(a.fy + a.h * 1.7, b.fy + b.h * 1.7) + MH,
    });
  }
}

/** 空間の符号付き距離（負＝水のある空間）。noise は壁の凹凸 */
export const roofInfo = { up: 0, rj: 0 };
function airD(x: number, y: number, z: number): number {
  let best = 9;
  roofInfo.up = 0; roofInfo.rj = 0;
  for (let i = 0; i < SEGS.length; i++) {
    const s = SEGS[i];
    if (x < s.minx || x > s.maxx || z < s.minz || z > s.maxz || y < s.miny || y > s.maxy) continue;
    const A = s.a, B = s.b;
    const ay = A.fy + A.h * 0.7, by = B.fy + B.h * 0.7;
    const abx = B.x - A.x, aby = by - ay, abz = B.z - A.z;
    const apx = x - A.x, apy = y - ay, apz = z - A.z;
    const l2 = abx * abx + aby * aby + abz * abz;
    const t = l2 < 1e-6 ? 0 : Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / l2));
    const cx = apx - abx * t, cy = apy - aby * t, cz = apz - abz * t;
    const rw = A.rw + (B.rw - A.rw) * t, h = A.h + (B.h - A.h) * t;
    // 楕円断面。半径に節ごとのゆらぎ（広がり・狭まり）
    const wob = 1 + 0.22 * fbm(t * 3 + A.x * 0.13, A.z * 0.11 + s.rt, 2, 801);
    // 天井側（cy>0）は指数 rp の超楕円：大きいほど平らな天井で角ができる。床側は楕円のまま（床は別に平らに切る）
    const rp = A.rp + (B.rp - A.rp) * t, rj = A.rj + (B.rj - A.rj) * t;
    const u = Math.hypot(cx, cz) / (rw * wob), v = cy / (h * wob);
    const e = cy > 0 ? Math.pow(Math.pow(u, rp) + Math.pow(v, rp), 1 / rp) - 1 : Math.hypot(u, v) - 1;
    let d = e * Math.min(rw * wob, h * wob * 1.5);
    if (!s.vertical) {
      // 管ごとの床の面で切る（床は平ら）
      const fy = A.fy + (B.fy - A.fy) * t;
      const fl = fy - y;
      d = Math.max(d, fl);
    }
    if (d < best) { best = d; roofInfo.up = cy / (h * wob); roofInfo.rj = rj; }
  }
  return best;
}

// ---------------------------------------------------------------- 岩塊（床に崩れ落ちた岩）
type Poly = { cx: number; cy: number; cz: number; n: Float32Array; d: Float32Array; R: number };
function poly(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seed: number, cuts = 6, tilt = 0.12): Poly {
  const nn: number[] = [], dd: number[] = [];
  const hsh = (i: number) => hash2(i, seed, 77);
  const push = (nx: number, ny: number, nz: number, d: number) => { const l = Math.hypot(nx, ny, nz); nn.push(nx / l, ny / l, nz / l); dd.push(d); };
  const tl = () => (hsh(nn.length) - 0.5) * 2 * tilt;
  push(1, tl(), tl(), rx * (0.85 + 0.3 * hsh(1))); push(-1, tl(), tl(), rx * (0.85 + 0.3 * hsh(2)));
  push(tl(), 1, tl(), ry * (0.85 + 0.3 * hsh(3))); push(tl(), -1, tl(), ry * (0.85 + 0.3 * hsh(4)));
  push(tl(), tl(), 1, rz * (0.85 + 0.3 * hsh(5))); push(tl(), tl(), -1, rz * (0.85 + 0.3 * hsh(6)));
  for (let i = 0; i < cuts; i++) {
    const th = hsh(10 + i) * 6.283, el = (hsh(30 + i) - 0.4) * 1.5;
    const nx = Math.cos(th) * Math.cos(el), ny = Math.sin(el), nz = Math.sin(th) * Math.cos(el);
    const ext = Math.abs(nx) * rx + Math.abs(ny) * ry + Math.abs(nz) * rz;
    push(nx, ny, nz, ext * (0.76 + 0.14 * hsh(50 + i)));
  }
  return { cx, cy, cz, n: Float32Array.from(nn), d: Float32Array.from(dd), R: Math.max(rx, ry, rz) * 1.5 };
}
function sdPoly(p: Poly, x: number, y: number, z: number): number {
  const qx = x - p.cx, qy = y - p.cy, qz = z - p.cz;
  let m = -1e9;
  const k = 0.5;
  for (let i = 0; i < p.d.length; i++) {
    const v = p.n[i * 3] * qx + p.n[i * 3 + 1] * qy + p.n[i * 3 + 2] * qz - p.d[i];
    const dd = Math.abs(m - v);
    m = dd < k ? Math.max(m, v) + (k - dd) * (k - dd) / (4 * k) : Math.max(m, v);
  }
  return m;
}
export const blocks: Poly[] = [];
export const floorPoints: { x: number; z: number; y: number; r: number; room: string }[] = []; // 魚の住みか・見どころの候補

function floorAtAxis(s: Seg, t: number) { return s.a.fy + (s.b.fy - s.a.fy) * t; }
export function initTerrain() {
  const R = rng(5150);
  blocks.length = 0; floorPoints.length = 0;
  for (const s of SEGS) {
    if (s.vertical) continue;
    const len = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    const big = Math.max(s.a.rw, s.b.rw) > 8;
    const cnt = big ? Math.floor(len * 0.9) + 6 : Math.floor(len / 9);
    for (let k = 0; k < cnt; k++) {
      const t = R();
      const px = s.a.x + (s.b.x - s.a.x) * t, pz = s.a.z + (s.b.z - s.a.z) * t;
      const rw = s.a.rw + (s.b.rw - s.a.rw) * t;
      const ang = R() * 6.283, off = Math.sqrt(R()) * rw * 0.75;
      const x = px + Math.cos(ang) * off, z = pz + Math.sin(ang) * off;
      const fy = floorAtAxis(s, t);
      const r = big ? 0.5 + R() * R() * 2.3 : 0.3 + R() * R() * 1.0;
      blocks.push(poly(x, fy + r * 0.2, z, r * (0.9 + R() * 0.8), r * (0.5 + R() * 0.5), r * (0.9 + R() * 0.8), 300 + blocks.length, 7, 0.25));
    }
    const mid = 0.5;
    floorPoints.push({ x: s.a.x + (s.b.x - s.a.x) * mid, z: s.a.z + (s.b.z - s.a.z) * mid, y: floorAtAxis(s, mid), r: Math.max(s.a.rw, s.b.rw) * 0.5, room: ROUTES[s.rt].name });
  }
}

// ---------------------------------------------------------------- 全体の距離場（負が岩）
export function sdf(x: number, y: number, z: number): number {
  const a = airD(x, y, z);
  // 壁の凹凸：広がり・狭まりの大きなうねり、水平の棚（層理）、割れ目、細かい荒れ
  let rough = 0;
  if (a > -4.5 && a < 6) {
    rough = 0.85 * fbm3(x * 0.09, y * 0.13, z * 0.09, 2, 811) + 0.32 * fbm3(x * 0.32, y * 0.4, z * 0.32, 2, 813) + 0.09 * fbm3(x * 1.2, y * 1.4, z * 1.2, 2, 815);
    // 層理の棚：高さ方向ののこぎり波（周期 1.6〜3 m）。壁の面（水平方向の勾配が大きい所）に出る
    const per = 2.1 + 0.9 * fbm(x * 0.05, z * 0.05, 2, 821);
    const ph = (y + 0.6 * fbm(x * 0.12, z * 0.12, 2, 823)) / per;
    const saw = ph - Math.floor(ph);
    rough += 0.42 * (smooth(0.0, 0.18, saw) - smooth(0.18, 1.0, saw) * 0.6 - 0.2) * smooth(0.1, 0.8, fbm(x * 0.06 + 5, z * 0.06, 2, 825) + 0.5);
    // 縦の割れ目と稜
    const r1 = 1 - Math.abs(fbm3(x * 0.7, y * 0.35, z * 0.7, 2, 817) * 2.3);
    rough += 0.3 * Math.pow(Math.max(0, r1), 3);
  }
  // 天井のゴツゴツ：場所ごとに振幅が違う。鋭い稜（尖った凹凸）と、岩塊の段差（写真：赤褐色の荒い天井、割れ目の岩）
  if (roofInfo.rj > 0.01 && roofInfo.up > 0.15 && a > -3.5) {
    const k = smooth(0.15, 0.7, roofInfo.up);
    const rg = 1 - Math.abs(fbm3(x * 0.55, y * 0.5, z * 0.55, 2, 841) * 2.2);
    const rg2 = 1 - Math.abs(fbm3(x * 1.4, y * 1.2, z * 1.4, 2, 843) * 2.2);
    rough += roofInfo.rj * k * (1.6 * Math.pow(Math.max(0, rg), 2.5) + 0.7 * Math.pow(Math.max(0, rg2), 3) + 0.6 * fbm3(x * 0.2, y * 0.2, z * 0.2, 2, 845));
  }
  let f = -(a + rough);
  // 床の細かい凹凸（水の流れの跡・砂紋）
  if (a > -1.2) f += 0.05 * fbm(x * 0.7, z * 0.7, 2, 831) * smooth(0.6, 0, Math.abs(a));
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const dx = x - b.cx, dy = y - b.cy, dz = z - b.cz;
    if (dx * dx + dy * dy + dz * dz < (b.R + 2) * (b.R + 2)) f = smin(f, sdPoly(b, x, y, z), 0.5);
  }
  const r2 = 1 - Math.abs(fbm3(x * 2.1, y * 2.1, z * 2.1, 2, 827) * 2.2);
  return f + 0.06 * fbm3(x * 2.4, y * 2.4, z * 2.4, 2, 829) + 0.08 * Math.pow(Math.max(0, r2), 3);
}
void smax; void vnoise;

export const Y_TOP = -18, Y_BOT = -60;

import * as THREE from 'three';
/** 頂点の被覆・砂・色調・くぼみ（limestone.ts の aCover / aSand）。洞窟は生き物の付着なし */
export function paintTile(geo: THREE.BufferGeometry, withAo: boolean) {
  const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
  const nv = P.count;
  const cover = new Float32Array(nv * 4), sandA = new Float32Array(nv), uv = new Float32Array(nv * 2);
  for (let v = 0; v < nv; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), nx = Nn.getX(v), ny = Nn.getY(v), nz = Nn.getZ(v);
    let ao = 0;
    if (withAo) ao = Math.min(1, Math.max(0, (0.7 - sdf(x + nx * 0.7, y + ny * 0.7, z + nz * 0.7)) / 0.7));
    // 入口（ブルーホールの横穴の先）の近くは、ブルーホールの深い壁の色にする（負の値を印にする）
    cover[v * 4] = -(1 - smooth(7, 24, Math.hypot(x + 75, y + 36.4, z)));
    cover[v * 4 + 1] = 1 - Math.abs(ny);
    cover[v * 4 + 2] = ao * 0.8;
    // 色調：天井に近い所・赤褐色の層と、暗い灰褐色の層
    cover[v * 4 + 3] = Math.min(1, Math.max(0, 0.35 + 0.5 * fbm(x * 0.04 + 7, z * 0.04 + y * 0.05, 2, 17) + (ny < -0.3 ? 0.25 : 0)));
    // 床と棚の上：白〜クリームのシルト・砂（平らな面）。急な面には付かない
    sandA[v] = Math.max(0, Math.min(1, (ny - 0.62) * 4)) * (0.55 + 0.45 * smooth(-0.2, 0.3, fbm(x * 0.15 + 30, z * 0.15, 3, 91) + 0.35));
  }
  geo.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  geo.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
