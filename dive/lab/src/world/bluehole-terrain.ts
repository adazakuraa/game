// ブルーホールの地形。浅い礁の棚（高さ場）に開いた不整形の穴と、その壁・底・横穴を一つの符号付き距離場にしてマーチングキューブで作る。
//  ・縁：楕円ぎみで蛇行し、一か所だけ崩れて緩い斜面になる。縁の手前に穴へ向かって切れ込むひびと、縁に崩れ落ちた岩
//  ・壁：垂直を基準に、庇（張り出し）・棚（ledge）・えぐれ・縦の溝・外傾と内傾・岩塊の突き出しを重ねる（ドロップオフの壁と同じ作り）
//  ・底：崩落した岩が積もる丘と砂泥
//  ・横穴：深さ 36 m の壁に開く口（幅 7.6 m・高さ 4 m ほどの横長のくぐり）から奥へ曲がりながら細くなる。奥は水中洞窟エリアにつながる
// 座標：y 上、水面 y=0、z が沖。 x, z は ±HALF。
import { fbm, fbm3, hash2, rng, vnoise } from './noise';
import { smax, smin, smooth } from './sdfmath';

export const HALF = 75;
export const HC = { x: 2, z: 6 };
export const RIM_Y = -4.8;
const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const SLOPE_A = 3.9, BELLY_A = 1.9, TUN_A = 0.75;

/** 穴の縁の半径（角度ごと） */
export function rho(a: number): number {
  const ca = Math.cos(a), sa = Math.sin(a);
  let r = 21.5 * (1 + 0.2 * Math.cos(2 * (a - 0.6)));
  r += 3.8 * fbm(ca * 1.4 + 10, sa * 1.4, 3, 5) + 1.3 * fbm(ca * 5 + 3, sa * 5, 2, 9) + 0.45 * fbm(ca * 17, sa * 17, 2, 13);
  return r;
}

// ---------------------------------------------------------------- 棚（高さ場）
export type ShelfSample = { h: number; sand: number; tone: number };
function holeU(x: number, z: number): number { return Math.hypot(x - HC.x, z - HC.z) - rho(Math.atan2(z - HC.z, x - HC.x)); }
export function shelf(x: number, z: number, out: ShelfSample): number {
  const u = holeU(x, z); // 縁からの距離（外が正）
  // 棚の外側は、区画の端に向かって深くする（周りの海底は深いので、平らな台地のまま切れると急に浅くなって見える）
  const drop = smooth(20, 54, u + 9 * fbm(x * 0.045, z * 0.045 + 3, 3, 7)) * 15 * (1 + 0.5 * fbm(x * 0.09 + 5, z * 0.09, 2, 9));
  const lv = -4.1 - smooth(0, 60, u) * 1.7 - drop + fbm(x * 0.02, z * 0.02, 3, 5) * 0.9;
  // 岩の塊と節理（岩礁と同じ考え：丸い塊＋割れ目）
  const blk = fbm(x * 0.34, z * 0.34, 3, 21) * 0.55 + (1 - Math.abs(fbm(x * 0.9 + 3, z * 0.9, 2, 23))) * 0.25 - 0.12;
  const joint = 1 - Math.abs(fbm(x * 0.55 + 8, z * 0.55 - 4, 2, 25) * 2.4);
  let h = blk - smooth(0.72, 0.95, joint) * 0.5 + fbm(x * 1.7, z * 1.7, 2, 27) * 0.12 + fbm(x * 5, z * 5, 2, 29) * 0.04;
  // 岩の高まり（パッチ礁）
  const patch = smooth(-0.05, 0.35, fbm(x * 0.05 + 20, z * 0.05, 3, 31));
  h += patch * (0.55 + 0.7 * smooth(0, 0.6, fbm(x * 0.12, z * 0.12, 2, 33)));
  // 縁の手前：穴へ向かって切れ込むひび（角度方向に並ぶ溝）と、縁の高まり
  if (u < 16) {
    const a = Math.atan2(z - HC.z, x - HC.x);
    const wu = Math.exp(-Math.max(0, u) / 6);
    const rx = a * 9 + 1.3 * fbm(x * 0.08, z * 0.08, 2, 61);
    const rid = 1 - Math.abs(vnoise(rx, 3.7, 65));
    const len = smooth(0.1, 0.7, vnoise(a * 5 + 4, 9, 67) * 0.5 + 0.5 + (1 - Math.max(0, u) / 16) * 0.4);
    h -= smooth(0.76, 0.97, rid) * (0.4 + 1.5 * len) * wu;
    h += Math.exp(-Math.pow((u - 3.5) / 2.6, 2)) * 0.5 * smooth(-0.1, 0.4, fbm(x * 0.11, z * 0.11, 2, 71));
  }
  h -= smooth(2.5, 0, u) * 0.4;
  // 砂：低い所と縁の近くに溜まる白い石灰砂
  const pocket = smooth(0.0, 0.5, fbm(x * 0.05 + 50, z * 0.05 - 20, 3, 61) + 0.1);
  const ripple = Math.sin((x * 0.8 + z * 0.35) * 2.2 + fbm(x * 0.2, z * 0.2, 2, 5) * 5) * 0.025;
  const sandSurf = lv - 0.55 + fbm(x * 0.07, z * 0.07, 2, 6) * 0.3 + ripple - 1.8 * (1 - pocket);
  const hr = lv + h;
  const hf = Math.max(hr, sandSurf);
  out.h = hf;
  out.sand = Math.min(1, Math.max(0, 0.5 + (sandSurf - hr) * 5));
  out.tone = Math.min(1, Math.max(0, 0.5 + 0.6 * fbm(x * 0.03 + 70, z * 0.03, 2, 17) + 0.3 * (hash2(Math.floor(x / 5), Math.floor(z / 5), 3) - 0.5)));
  return hf;
}

export class ShelfGrid {
  readonly n: number; readonly h: Float32Array; readonly sand: Float32Array; readonly tone: Float32Array;
  constructor(readonly step: number) {
    this.n = Math.round((HALF * 2 + 2) / step) + 1;
    this.h = new Float32Array(this.n * this.n); this.sand = new Float32Array(this.n * this.n); this.tone = new Float32Array(this.n * this.n);
    const o: ShelfSample = { h: 0, sand: 0, tone: 0 };
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      shelf(i * step - HALF - 1, j * step - HALF - 1, o);
      const k = j * this.n + i;
      this.h[k] = o.h; this.sand[k] = o.sand; this.tone[k] = o.tone;
    }
  }
  private lerp(a: Float32Array, x: number, z: number): number {
    const fi = Math.min(this.n - 1.001, Math.max(0, (x + HALF + 1) / this.step)), fj = Math.min(this.n - 1.001, Math.max(0, (z + HALF + 1) / this.step));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, N = this.n;
    return a[j * N + i] * (1 - u) * (1 - v) + a[j * N + i + 1] * u * (1 - v) + a[(j + 1) * N + i] * (1 - u) * v + a[(j + 1) * N + i + 1] * u * v;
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
const LEDGE_D = [6.5, 15, 24, 33.5, 43];
/** 壁の岩が穴の中へ突き出す量 P（負なら穴が広がる）。半径 = rho − P */
function wallP(a: number, x: number, y: number, z: number): number {
  const d = Math.max(0, RIM_Y - y);
  const ca = Math.cos(a), sa = Math.sin(a);
  let p = -4.2 * fbm3(ca * 1.6 + 3, sa * 1.6, d * 0.035, 2, 501);
  // 縁が崩れて緩い斜面になっている角度（上の 16 m で穴が広がる）
  p -= 13 * Math.exp(-Math.pow(angDiff(a, SLOPE_A) / 0.5, 2)) * (1 - smooth(0, 20, d));
  // 腹が膨らんで縁が庇になる角度
  p -= 5.0 * Math.exp(-Math.pow(angDiff(a, BELLY_A) / 0.55, 2)) * smooth(2, 12, d) * (1 - smooth(20, 32, d));
  // 全体として深いほど少し広がる（庇）か狭まる（斜面）かを角度で変える
  p -= 3.0 * fbm(ca * 1.1 + 40, sa * 1.1, 2, 505) * Math.min(d, 24) / 24;
  // 岩塊の張り出し・くぼみ（3 次元の雑音。水平方向の長さ 16 m・4 m・1 m・0.3 m）
  p += -(2.4 * fbm3(x * 0.06, y * 0.075, z * 0.06, 2, 511) + 0.9 * fbm3(x * 0.23, y * 0.27, z * 0.23, 2, 513) + 0.36 * fbm3(x * 0.85, y * 0.95, z * 0.85, 2, 517) + 0.08 * fbm3(x * 3, y * 3, z * 3, 2, 519));
  for (let k = 0; k < LEDGE_D.length; k++) {
    const dk = LEDGE_D[k] + 2.6 * fbm(ca * 1.5 + k * 3.1, sa * 1.5 + k, 2, 521);
    if (d < dk - 6 || d > dk + 9) continue;
    // 棚：その深さで岩が穴へ突き出す平らな面。下は引っ込む
    const lm = smooth(-0.1, 0.4, fbm(ca * 2.2 + k * 9, sa * 2.2, 2, 531));
    const w = (1.0 + 3.0 * (0.5 + fbm(ca * 3 + k, sa * 3, 2, 533))) * lm;
    p += w * (smooth(dk - 0.7, dk + 0.7, d) - smooth(dk + 1.4, dk + 6.0, d));
    // 庇の下のえぐれ（高さ 1.5〜3 m の水平の溝）
    const nm = smooth(0.0, 0.45, fbm(ca * 2.6 + k * 5 + 40, sa * 2.6, 2, 541));
    const nd = dk + 6.0 + 2.2 * fbm(ca * 2 + k, sa * 2, 2, 543), nh = 1.3 + 1.4 * (0.5 + fbm(ca * 3 + k, sa * 3 + 5, 2, 545));
    const t = (d - nd) / nh;
    if (t > -1 && t < 1) p -= (1.0 + 3.0 * (0.5 + fbm(ca * 3 + k * 2, sa * 3, 2, 547))) * nm * (1 - t * t);
  }
  // 縦の溝（フルート）と稜：弧長に沿った縞
  const hx = a * 3.6 + 0.9 * fbm(a * 2, d * 0.04, 2, 551);
  const env = smooth(-0.1, 0.4, fbm(a * 1.5 + 11, d * 0.03, 2, 553));
  const rid = 1 - Math.abs(vnoise(hx * 2.0, 3.0, 555));
  p -= (1.0 + 1.3 * (0.5 + vnoise(a * 2, d * 0.05, 557) * 0.5)) * smooth(0.8, 1.0, rid) * env;
  const rid2 = 1 - Math.abs(vnoise(a * 9 + 0.7 * fbm(a * 3, d * 0.05, 2, 559), 8.0, 561));
  p += 0.9 * smooth(0.86, 1.0, rid2) * smooth(-0.1, 0.4, fbm(a * 2 + 70, d * 0.035, 2, 563));
  return p;
}
function wallR(a: number, x: number, y: number, z: number): number { return rho(a) - wallP(a, x, y, z) * smooth(-1.5, 1.5, RIM_Y - y); }

// ---------------------------------------------------------------- 底
export const FLOOR_Y = -51;
function floorH(x: number, z: number): number {
  const r = Math.hypot(x - HC.x, z - HC.z);
  // 崩落の丘：斜面側（SLOPE_A）に偏って積もる
  const sx = HC.x + Math.cos(SLOPE_A) * 11, sz = HC.z + Math.sin(SLOPE_A) * 11;
  const rs = Math.hypot(x - sx, z - sz);
  let t = FLOOR_Y + 1.5 * fbm(x * 0.06, z * 0.06, 3, 581) + 8.5 * Math.exp(-Math.pow(rs / 15, 2)) + 3.0 * Math.exp(-Math.pow(r / 26, 2));
  const rr = 1 - Math.abs(fbm(x * 0.5, z * 0.5, 3, 583) * 2);
  t += 0.35 * fbm(x * 0.7, z * 0.7, 2, 585) + 0.25 * smooth(0.6, 1, rr);
  return t;
}

// ---------------------------------------------------------------- 横穴
export const TUNNEL_Y = -36.5;
/** 口の断面の半幅・半高（水中洞窟エリアの入口と同じ形） */
export const MOUTH = { w: 3.8, h: 2.0 };
type TNode = { x: number; y: number; z: number; rw: number; rh: number };
export const tunnelPath: TNode[] = (() => {
  const dx = Math.cos(TUN_A), dz = Math.sin(TUN_A), px = -dz, pz = dx; // 進行方向と横
  const r0 = rho(TUN_A) - 6;
  const at = (s: number, lat: number, y: number, rw: number, rh: number): TNode => ({ x: HC.x + dx * (r0 + s) + px * lat, y, z: HC.z + dz * (r0 + s) + pz * lat, rw, rh });
  return [at(0, 0, TUNNEL_Y, MOUTH.w, MOUTH.h), at(8, 0.6, TUNNEL_Y, MOUTH.w, MOUTH.h), at(15, 2.5, TUNNEL_Y - 0.4, 3.0, 1.8), at(22, 1.0, TUNNEL_Y - 0.9, 3.4, 1.5), at(29, -2.8, TUNNEL_Y - 1.2, 2.2, 1.3), at(35, -3.5, TUNNEL_Y - 1.0, 1.4, 1.0)];
})();
function tunnelD(x: number, y: number, z: number): number {
  let best = 1e9;
  for (let i = 0; i < tunnelPath.length - 1; i++) {
    const A = tunnelPath[i], B = tunnelPath[i + 1];
    const abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z;
    const apx = x - A.x, apy = y - A.y, apz = z - A.z;
    const t = Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz)));
    const cx = apx - abx * t, cy = apy - aby * t, cz = apz - abz * t;
    const rw = A.rw + (B.rw - A.rw) * t, rh = A.rh + (B.rh - A.rh) * t;
    // 横長の楕円断面：水平は rw、上下は rh
    const d = Math.hypot(Math.hypot(cx, cz) / rw, cy / rh) - 1;
    best = Math.min(best, d * Math.min(rw, rh * 1.6));
  }
  return best;
}

// ---------------------------------------------------------------- 岩塊の配置
export type Block = Poly & { kind: 'lip' | 'wall' | 'floor' | 'mouth' };
export const blocks: Block[] = [];
let grid: ShelfGrid;
function initBlocks() {
  const R = rng(9191);
  blocks.length = 0;
  // 縁の崩れ：縁の外に崩れた岩が積み重なる
  for (let c = 0; c < 44; c++) {
    const a = R() * 6.283, r = rho(a) + 0.5 + R() * 5;
    const cx = HC.x + Math.cos(a) * r, cz = HC.z + Math.sin(a) * r;
    const n = 2 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) {
      const x = cx + (R() - 0.5) * 5, z = cz + (R() - 0.5) * 4;
      const rr = 0.7 + R() * 1.6;
      blocks.push({ ...poly(x, grid.at(x, z) + rr * 0.25 + (k > 1 ? rr * 0.7 : 0), z, rr * (0.9 + R() * 0.6), rr * (0.55 + R() * 0.4), rr * (0.9 + R() * 0.6), 100 + blocks.length, 7, 0.22), kind: 'lip' });
    }
  }
  // 壁から突き出た岩塊
  for (let i = 0; i < 26; i++) {
    const a = R() * 6.283, y = -9 - R() * 34;
    const r = wallR(a, HC.x + Math.cos(a) * rho(a), y, HC.z + Math.sin(a) * rho(a)) - 0.6;
    const rr = 1.2 + R() * 2;
    blocks.push({ ...poly(HC.x + Math.cos(a) * r, y, HC.z + Math.sin(a) * r, rr * (1.1 + R()), rr * (0.5 + R() * 0.6), rr * (0.9 + R() * 0.8), 400 + i, 7, 0.2), kind: 'wall' });
  }
  // 底の崩れた岩
  for (let i = 0; i < 80; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * 23;
    const x = HC.x + Math.cos(a) * r, z = HC.z + Math.sin(a) * r;
    const rr = 0.9 + R() * R() * 3.2;
    blocks.push({ ...poly(x, floorH(x, z) + rr * 0.15, z, rr * (0.9 + R() * 0.8), rr * (0.5 + R() * 0.5), rr * (0.9 + R() * 0.8), 700 + i, 7, 0.25), kind: 'floor' });
  }
  // 横穴の口の前の崩れた岩
  const T0 = tunnelPath[0];
  for (let i = 0; i < 7; i++) {
    const a = TUN_A + (R() - 0.5) * 0.5, r = rho(TUN_A) - 4 - R() * 5;
    const x = HC.x + Math.cos(a) * r, z = HC.z + Math.sin(a) * r;
    const rr = 0.5 + R() * 0.9;
    blocks.push({ ...poly(x, T0.y - 1.4 + rr * 0.3, z, rr * 1.2, rr * 0.6, rr, 900 + i, 6, 0.2), kind: 'mouth' });
  }
}

// ---------------------------------------------------------------- 全体の距離場
export function sdf(x: number, y: number, z: number): number {
  let f = y - grid.at(x, z);
  const dx = x - HC.x, dz = z - HC.z, rr = Math.hypot(dx, dz);
  if (rr < 80) {
    const a = Math.atan2(dz, dx);
    f = smax(f, -(rr - wallR(a, x, y, z)), 0.8);
    if (y < -22) f = smin(f, y - floorH(x, z), 1.3);
  }
  if (y < -26) {
    const t = tunnelD(x, y, z);
    if (t < 6) {
      // 横穴の壁・天井の凹凸（広がった所・段・割れ目）
      const rough = 0.5 * fbm3(x * 0.3, y * 0.4, z * 0.3, 2, 601) + 0.15 * fbm3(x * 1.1, y * 1.3, z * 1.1, 2, 603);
      f = smax(f, -(t + rough), 0.5);
    }
  }
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const dx2 = x - b.cx, dy = y - b.cy, dz2 = z - b.cz;
    if (dx2 * dx2 + dy * dy + dz2 * dz2 < (b.R + 2) * (b.R + 2)) f = smin(f, sdPoly(b, x, y, z), 0.6);
  }
  const r1 = 1 - Math.abs(fbm3(x * 0.85, y * 0.85, z * 0.85, 2, 405) * 2.2);
  const r2 = 1 - Math.abs(fbm3(x * 2.1, y * 2.1, z * 2.1, 2, 407) * 2.2);
  const bed = 1 - Math.abs(vnoise(y * 0.8 + 1.5 * fbm(x * 0.15, z * 0.15, 2, 409), 5.5, 411));
  return f + 0.3 * fbm3(x * 0.55, y * 0.55, z * 0.55, 2, 401) + 0.07 * fbm3(x * 2.4, y * 2.4, z * 2.4, 2, 403)
    + 0.24 * Math.pow(Math.max(0, r1), 3) + 0.1 * Math.pow(Math.max(0, r2), 3) + 0.09 * Math.pow(bed, 6);
}

export function initTerrain(g: ShelfGrid) { grid = g; initBlocks(); }
export function groundAt(x: number, z: number) { return grid.at(x, z); }
export function wallRadiusAt(a: number, y: number): number {
  const r0 = rho(a); return wallR(a, HC.x + Math.cos(a) * r0, y, HC.z + Math.sin(a) * r0);
}

/** 頂点の被覆・砂・色調・くぼみ（limestone.ts の aCover / aSand） */
import * as THREE from 'three';
export function paintTile(geo: THREE.BufferGeometry, withAo: boolean) {
  const P = geo.attributes.position as THREE.BufferAttribute, Nn = geo.attributes.normal as THREE.BufferAttribute;
  const n = P.count;
  const cover = new Float32Array(n * 4), sandA = new Float32Array(n), uv = new Float32Array(n * 2);
  for (let v = 0; v < n; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), nx = Nn.getX(v), ny = Nn.getY(v), nz = Nn.getZ(v);
    let ao = 0;
    if (withAo) ao = Math.min(1, Math.max(0, (0.8 - sdf(x + nx * 0.8, y + ny * 0.8, z + nz * 0.8)) / 0.8));
    else ao = Math.max(0, -ny) * 0.25;
    const steep = 1 - Math.max(0, Math.abs(ny));
    const nz2 = fbm(x * 0.5 + y * 0.3, z * 0.5, 2, 3) * 0.5 + 0.5;
    const onShelf = y > -9 && holeU(x, z) > -1;
    cover[v * 4] = Math.max(0, ny) * (0.25 + 0.55 * nz2) * (1 - ao * 0.4);
    cover[v * 4 + 1] = Math.min(1, steep * 1.5 * (0.55 + 0.45 * (fbm(x * 0.8 + 5, z * 0.8 + y * 0.6, 2, 9) * 0.5 + 0.5)) + ao * 0.2);
    cover[v * 4 + 2] = ao;
    const tone = onShelf ? grid.toneAt(x, z) : 0.45 + 0.4 * (fbm(x * 0.03, y * 0.03 + z * 0.02, 2, 17) * 0.5 + 0.5);
    cover[v * 4 + 3] = Math.min(1, Math.max(0, tone));
    // 砂：棚は格子の砂。穴の中は平らな面（棚の上・底）に細かい堆積物が溜まる
    let sand = 0;
    if (onShelf) sand = grid.sandAt(x, z) * Math.max(0, Math.min(1, (ny - 0.5) * 3));
    else sand = Math.max(0, Math.min(1, (ny - 0.72) * 4)) * smooth(0.05, 0.4, fbm(x * 0.08 + 30, z * 0.08 + y * 0.1, 3, 91) + 0.25 + (y < -45 ? 0.5 : 0));
    sandA[v] = sand;
    if (sand > 0.2) { cover[v * 4] *= 1 - sand; cover[v * 4 + 1] *= 1 - sand * 0.8; }
  }
  geo.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  geo.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
