// 河口エリア専用：マングローブの木（幹・枝・分岐する支柱根・牡蠣のこぶ・葉・胎生種子）。
// 手本は scratchpad の ref-estuary/NOTES.md「2 周目」：
//  ・支柱根は直径 7〜12 cm → 先 3〜4 cm、いったん外へ張ってから垂直に降りて泥に刺さる。1 本が 1〜3 回 Y 字に分かれ、
//    分かれた枝は元の 0.8 倍。1 本の木に 40〜60 本（Close_view_of_red_mangrove_roots・inat_68609120）
//  ・根の下 30〜130 cm と水面付近は、牡蠣・フジツボのこぶで根が最大 2 倍に太る（同上・inat_8）
//  ・幹は水面の上 0.5〜1.5 m から。枝先に楕円の葉が輪生ぎみ（Laguna・p_612558254）。枝から細い気根が垂れる（p_164589387）
//  ・胎生種子：枝先から垂れる細長い棒（長さ 20〜30 cm、太さ 1〜1.5 cm。p_45272856）
// 木は 24 m 四方のかたまりごとに、近い版と遠い版（細い根・小さい分岐・牡蠣のこぶを省く）を LOD で切り替える。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { rng } from '../noise';
import { GLSL_NOISE } from '../shallow';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export type MTree = { x: number; z: number; y: number; kind: number };
export type MangroveOpts = {
  trees: MTree[];
  ground: (x: number, z: number) => number;
  creekW: (x: number, z: number) => number;
  mobile: boolean;
  seed?: number;
};

/** 1 本の管（根・枝・幹）。pts と rad は細かい点列で、出力時に間引く */
type Seg = {
  pts: THREE.Vector3[]; rad: number[];
  kind: number;      // 0 支柱根 1 膝根・板根 2 幹・枝・細い気根 3 ケーブル根・落ち枝
  crust: number;     // 牡蠣のこぶの付きやすさ 0..1
  depth: number;     // 分岐の深さ（遠い版は 0〜1 だけ）
  mud: number;
};
type Cluster = { p: THREE.Vector3; s: number; kind: number };  // 葉の塊
type Prop = { p: THREE.Vector3; len: number };                 // 胎生種子

const bez3 = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return a.clone().multiplyScalar(u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
  });

type Acc = { pos: number[]; nor: number[]; aH: number[]; aK: number[]; aC: number[]; idx: number[] };
const newAcc = (): Acc => ({ pos: [], nor: [], aH: [], aK: [], aC: [], idx: [] });

/** 管を出力。lod 0＝近い版（牡蠣のこぶ付近は細かく刻む）、1＝遠い版 */
function emit(acc: Acc, s: Seg, lod: number, salt: number) {
  const N = s.pts.length;
  // 輪を置く位置を選ぶ（弧長に沿って。牡蠣のこぶの所は 7 cm、他は 28 cm。遠い版は 60 cm）
  const sel: number[] = [0];
  let last = 0, acc2 = 0;
  for (let i = 1; i < N; i++) {
    acc2 += s.pts[i].distanceTo(s.pts[i - 1]);
    const h = s.pts[i].y - s.mud;
    const inCrust = s.crust > 0.15 && lod === 0 && (h < 0.9 || (s.pts[i].y > -0.8 && s.pts[i].y < 0.3));
    const sp = lod === 1 ? 0.6 : inCrust ? 0.09 : 0.42;
    if (acc2 >= sp || i === N - 1) { sel.push(i); acc2 = 0; last = i; }
  }
  void last;
  if (sel.length < 3) return;
  const thin = s.rad[0] < 0.02;
  const radial = lod === 1 ? (thin ? 4 : s.rad[0] > 0.06 ? 6 : 5) : s.rad[0] < 0.026 ? 4 : s.rad[0] > 0.1 ? 10 : 7;
  const base = acc.pos.length / 3;
  const t = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), d = new THREE.Vector3();
  const t0 = s.pts[Math.min(N - 1, 1)].clone().sub(s.pts[0]).normalize();
  n1.crossVectors(t0, Math.abs(t0.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
  for (let r = 0; r < sel.length; r++) {
    const i = sel[r];
    const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(N - 1, i + 1)];
    t.subVectors(b, a).normalize();
    n1.addScaledVector(t, -n1.dot(t)).normalize();  // 平行移動（ねじれない）
    n2.crossVectors(t, n1).normalize();
    const p = s.pts[i];
    const hh = p.y - s.mud;
    let cr = 0;
    if (s.kind <= 1 && lod === 0) {
      const belt = sm(-0.4, 0.05, hh) * (1 - sm(0.8, 1.6, hh)) * 1.0 + sm(-1.0, -0.5, p.y) * (1 - sm(0.0, 0.35, p.y)) * 0.8;
      cr = clamp(belt, 0, 1) * s.crust * sm(0.0, 0.08, hh + 0.2);
    }
    for (let k = 0; k < radial; k++) {
      const th = (k / radial) * Math.PI * 2;
      d.copy(n1).multiplyScalar(Math.cos(th)).addScaledVector(n2, Math.sin(th));
      const lump = cr > 0 ? 1 + cr * (0.6 + 2.3 * hash(r * 3.7 + salt, k * 1.9 + salt * 0.37)) : 1 + 0.06 * (hash(r + salt, k) - 0.5);
      const rr = s.rad[i] * lump;
      acc.pos.push(p.x + d.x * rr, p.y + d.y * rr, p.z + d.z * rr);
      acc.nor.push(d.x, d.y, d.z);
      acc.aH.push(p.y + d.y * rr - s.mud);
      acc.aK.push(s.kind);
      acc.aC.push(cr);
    }
  }
  for (let r = 0; r < sel.length - 1; r++) for (let k = 0; k < radial; k++) {
    const a = base + r * radial + k, b = base + r * radial + (k + 1) % radial, c = a + radial, e = b + radial;
    acc.idx.push(a, b, c, b, e, c);
  }
}

function toGeometry(acc: Acc): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nor, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(acc.aH, 1));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(acc.aK, 1));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(acc.aC, 1));
  g.setIndex(acc.idx);
  g.computeBoundingSphere();
  return g;
}

// ---------------- 木の構造
type Build = { segs: Seg[]; leaves: Cluster[]; props: Prop[] };

function stilt(B: Build, R: () => number, ground: MangroveOpts['ground'], o: THREE.Vector3, a: number, d0: number, r0: number, depth: number, mud: number, crust: number) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const gyBase = ground(o.x + ca * d0, o.z + sa * d0) - 0.3;
  const drop0 = o.y - gyBase;
  // 水平の届き：写真の支柱根は水平から 45〜65 度で降りる＝届きは落差の 0.5〜1.2 倍（根が互いに交差して壁のようになる）
  const d = depth === 0 ? clamp(drop0 * (0.45 + R() * 0.8), 0.9, 3.4) : d0;
  const gx = o.x + ca * d, gz = o.z + sa * d;
  const gy = ground(gx, gz) - 0.42;
  const drop = o.y - gy;
  const arch = 0.15 + R() * 0.5;
  const wob = (R() - 0.5) * 0.7;
  const c1 = V(o.x + ca * d * 0.62 - sa * wob, o.y + arch, o.z + sa * d * 0.62 + ca * wob);
  const c2 = V(gx + ca * d * 0.1 + sa * wob * 0.5, gy + drop * 0.3, gz + sa * d * 0.1 - ca * wob * 0.5);
  const NS = 36;
  const pts = bez3(o, c1, c2, V(gx, gy, gz), NS);
  // うねり（有機的な曲がり）
  const p1 = R() * 6, p2 = R() * 6, p3 = R() * 6;
  for (let i = 1; i < NS; i++) {
    const w = Math.sin((i / NS) * Math.PI) * (0.045 + 0.02 * r0 * 10);
    pts[i].x += Math.sin(i * 0.3 + p1) * w; pts[i].y += Math.sin(i * 0.4 + p2) * w * 0.4; pts[i].z += Math.sin(i * 0.26 + p3) * w;
  }
  const ph = R() * 6;
  const rad = pts.map((_, i) => { const t = i / NS; return r0 * (1 - 0.58 * t) * (1 + 0.1 * Math.sin(t * 11 + ph)) * (1 + 1.1 * sm(0.9, 0.985, t)); });
  B.segs.push({ pts, rad, kind: 0, crust: R() < 0.72 ? crust * (0.85 + 0.15 * R()) : 0.1, depth, mud });
  if (depth >= 2) return;
  const nf = depth === 0 ? 2 + (R() < 0.5 ? 1 : 0) : 1 + (R() < 0.6 ? 1 : 0);
  for (let k = 0; k < nf; k++) {
    const t = 0.18 + R() * 0.25 + k * 0.22;
    const idx = Math.floor(t * NS);
    const s = pts[idx];
    const a2 = a + (R() < 0.5 ? -1 : 1) * (0.4 + R() * 0.9);
    const d2 = 0.4 + R() * 1.1;
    stilt(B, R, ground, s, a2, d2, rad[idx] * 0.8, depth + 1, mud, crust);
  }
}

/** 枝：うねりながら外へ。先に小枝と葉の塊 */
function branch(B: Build, R: () => number, o: THREE.Vector3, a: number, len: number, r0: number, up: number, depth: number, mud: number, leafKind: number) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const e = V(o.x + ca * len, o.y + len * up, o.z + sa * len);
  const wob = (R() - 0.5) * len * 0.3;
  const c1 = V(o.x + ca * len * 0.4 - sa * wob, o.y + len * (up * 0.3 + 0.35), o.z + sa * len * 0.4 + ca * wob);
  const c2 = V(o.x + ca * len * 0.75 + sa * wob, o.y + len * up * 0.9, o.z + sa * len * 0.75 - ca * wob);
  const NS = 14;
  const pts = bez3(o, c1, c2, e, NS);
  const rad = pts.map((_, i) => r0 * (1 - 0.7 * (i / NS)));
  B.segs.push({ pts, rad, kind: 2, crust: 0, depth: Math.min(depth, 1), mud });
  if (depth < 2) {
    const nt = 2 + Math.floor(R() * 2);
    for (let k = 0; k < nt; k++) {
      const idx = Math.floor(NS * (0.45 + R() * 0.5));
      branch(B, R, pts[idx], a + (R() - 0.5) * 2.2, len * (0.4 + R() * 0.3), rad[idx] * 0.7, up * 0.6 + 0.15, depth + 1, mud, leafKind);
    }
  }
  // 葉の塊：枝先と枝の後ろ 1/3 に
  const nl = depth >= 1 ? 3 + Math.floor(R() * 3) : 1;
  for (let k = 0; k < nl; k++) {
    const idx = k === 0 ? NS : Math.floor(NS * (0.6 + R() * 0.4));
    const p = pts[idx].clone(); p.x += (R() - 0.5) * 0.25; p.y += (R() - 0.3) * 0.2; p.z += (R() - 0.5) * 0.25;
    B.leaves.push({ p, s: 0.9 + R() * 0.5, kind: leafKind });
  }
  if (depth >= 1 && R() < 0.35) B.props.push({ p: pts[NS].clone(), len: 0.2 + R() * 0.12 });
}

function buildTree(B: Build, R: () => number, tr: MTree, ground: MangroveOpts['ground'], lodF: number) {
  const mud = tr.y;
  const o = V(tr.x, 0, tr.z);
  if (tr.kind === 0) {
    // ヤエヤマヒルギ：根の籠の上に幹
    const y0 = 0.4 + R() * 1.0;
    const top = 3.2 + R() * 2.0;
    const lean = (R() - 0.5) * 0.5, lean2 = (R() - 0.5) * 0.5;
    const rb = 0.075 + R() * 0.05;
    const NS = 14;
    const pts = Array.from({ length: NS + 1 }, (_, i) => { const t = i / NS; return V(tr.x + lean * t * t * 1.4 + Math.sin(t * 5 + tr.x) * 0.05, y0 + (top - y0) * t, tr.z + lean2 * t * t * 1.4); });
    // 幹は水面より下へも根の合流部として少し伸ばす
    pts.unshift(V(tr.x, y0 - 0.9, tr.z));
    const rad = pts.map((_, i) => rb * (1 - 0.5 * Math.max(0, i - 1) / NS) * (i === 0 ? 1.2 : 1));
    B.segs.push({ pts, rad, kind: 2, crust: 0, depth: 0, mud });
    const nr = Math.floor((20 + R() * 10) * lodF);
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * 6.283 + R() * 0.7;
      const t = R();
      const oy = y0 - 0.7 + t * 1.3;
      const org = V(tr.x + Math.cos(a) * rb * 0.9, oy, tr.z + Math.sin(a) * rb * 0.9);
      const d = 0;
      stilt(B, R, ground, org, a, d, 0.032 + R() * 0.03, 0, mud, 1.0);
    }
    // 枝（水面の上）
    const nb = 3 + Math.floor(R() * 3);
    for (let i = 0; i < nb; i++) {
      const idx = Math.floor(NS * (0.5 + R() * 0.45));
      branch(B, R, pts[idx + 1], R() * 6.283, 1.4 + R() * 1.8, 0.05 + R() * 0.03, 0.35 + R() * 0.3, 0, mud, 0);
    }
    // 水面に垂れる枝：葉が水面すれすれ〜水面下に来る（p_612558254：水中から見上げた枝先の葉。水面の上の葉は水中からは見えない）
    for (let i = 0; i < 4; i++) {
      const idx = Math.floor(NS * (0.1 + R() * 0.3));
      branch(B, R, pts[idx + 1], R() * 6.283, 1.6 + R() * 1.4, 0.04, -0.2 - R() * 0.3, 1, mud, 0);
    }
    // 枝から垂れる細い気根（カーテン状。p_164589387）
    const nA = Math.floor((6 + R() * 6) * lodF);
    for (let i = 0; i < nA; i++) {
      const bseg = B.segs[B.segs.length - 1 - Math.floor(R() * Math.min(6, B.segs.length - 1))];
      const s = bseg.pts[Math.floor(R() * bseg.pts.length)];
      if (s.y < 1.2) continue;
      const reach = R() < 0.45;
      const gy = reach ? ground(s.x, s.z) - 0.2 : -0.2 - R() * 1.6;
      if (!reach && R() < 0.3) continue;
      const p = [s.clone(), V(s.x + (R() - 0.5) * 0.3, (s.y + gy) / 2, s.z + (R() - 0.5) * 0.3), V(s.x + (R() - 0.5) * 0.2, gy + 0.2, s.z + (R() - 0.5) * 0.2), V(s.x + (R() - 0.5) * 0.1, gy, s.z + (R() - 0.5) * 0.1)];
      const pts2 = bez3(p[0], p[1], p[2], p[3], 14);
      B.segs.push({ pts: pts2, rad: pts2.map((_, i) => 0.012 * (1 - 0.45 * i / 14)), kind: 0, crust: 0, depth: 1, mud });
    }
    // 胎生種子（枝先から垂れる棒）
    for (let i = 0; i < 2; i++) B.props.push({ p: V(tr.x + (R() - 0.5) * 3, 1.6 + R() * 2, tr.z + (R() - 0.5) * 3), len: 0.22 + R() * 0.1 });
  } else if (tr.kind === 1) {
    // オヒルギ：太い幹と、膝根・板根
    const y0 = Math.min(mud + 0.2, -0.3);
    const top = 3.4 + R() * 1.6;
    const rb = 0.1 + R() * 0.06;
    const NS = 14;
    const lean = (R() - 0.5) * 0.4, lean2 = (R() - 0.5) * 0.4;
    const pts = Array.from({ length: NS + 1 }, (_, i) => { const t = i / NS; return V(tr.x + lean * t * t, y0 + (top - y0) * t, tr.z + lean2 * t * t); });
    const rad = pts.map((_, i) => rb * (1 - 0.55 * i / NS) * (1 + 0.35 * Math.max(0, 1 - i / 3)));
    B.segs.push({ pts, rad, kind: 2, crust: 0, depth: 0, mud });
    const nb = 3 + Math.floor(R() * 2);
    for (let i = 0; i < nb; i++) branch(B, R, pts[Math.floor(NS * (0.6 + R() * 0.35))], R() * 6.283, 1.4 + R() * 1.6, 0.06, 0.4 + R() * 0.3, 0, mud, 1);
    // 板根（幹の根元から 4 枚）
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + R();
      const g = V(tr.x + Math.cos(a) * (1.0 + R() * 0.8), 0, tr.z + Math.sin(a) * (1.0 + R() * 0.8)); g.y = ground(g.x, g.z) - 0.2;
      const p = bez3(V(tr.x, mud + 1.3, tr.z), V(tr.x + Math.cos(a) * 0.3, mud + 0.7, tr.z + Math.sin(a) * 0.3), V(g.x - Math.cos(a) * 0.4, g.y + 0.25, g.z - Math.sin(a) * 0.4), g, 14);
      B.segs.push({ pts: p, rad: p.map((_, j) => 0.09 * (1 - 0.65 * j / 14)), kind: 1, crust: 0.5, depth: 0, mud });
    }
    // 膝根：曲がって立ち上がる（高さ 20〜45 cm、太さ 6〜10 cm、先は丸い）
    const nk = Math.floor((10 + R() * 8) * lodF);
    for (let i = 0; i < nk; i++) {
      const a = R() * 6.283, d = 0.8 + R() * 2.2;
      const x = tr.x + Math.cos(a) * d, z = tr.z + Math.sin(a) * d, gy = ground(x, z);
      const H = 0.2 + R() * 0.28, lk = (R() - 0.5) * 0.25;
      const p = bez3(V(x, gy - 0.15, z), V(x + lk * 0.1, gy + H * 0.8, z), V(x + lk * 0.9, gy + H * 1.15, z + lk * 0.2), V(x + lk, gy + H * 0.85, z + lk * 0.3), 10);
      B.segs.push({ pts: p, rad: p.map((_, j) => { const t = j / 10; return 0.062 * (1 - 0.45 * t) * (j === 10 ? 0.6 : 1); }), kind: 1, crust: 0.4, depth: 1, mud });
    }
    for (let i = 0; i < 2; i++) B.props.push({ p: V(tr.x + (R() - 0.5) * 3, 1.8 + R() * 2, tr.z + (R() - 0.5) * 3), len: 0.2 + R() * 0.08 });
  } else {
    // ヒルギダマシ：細めの曲がる幹、水平のケーブル根（呼吸根は別途）
    const y0 = Math.min(mud + 0.1, -0.3);
    const top = 3.0 + R() * 1.6;
    const rb = 0.08 + R() * 0.05;
    const NS = 14;
    const lean = (R() - 0.5) * 1.0, lean2 = (R() - 0.5) * 1.0;
    const pts = Array.from({ length: NS + 1 }, (_, i) => { const t = i / NS; return V(tr.x + lean * t * t + Math.sin(t * 4 + tr.z) * 0.1, y0 + (top - y0) * t, tr.z + lean2 * t * t); });
    const rad = pts.map((_, i) => rb * (1 - 0.55 * i / NS));
    B.segs.push({ pts, rad, kind: 2, crust: 0, depth: 0, mud });
    const nb = 4 + Math.floor(R() * 3);
    for (let i = 0; i < nb; i++) branch(B, R, pts[Math.floor(NS * (0.4 + R() * 0.55))], R() * 6.283, 1.3 + R() * 1.6, 0.045, 0.3 + R() * 0.4, 0, mud, 2);
    const nc = Math.floor((3 + R() * 3) * lodF);
    for (let i = 0; i < nc; i++) {
      const a = R() * 6.283, L = 1.5 + R() * 2.5;
      const p: THREE.Vector3[] = [];
      for (let j = 0; j <= 10; j++) { const s = j / 10 * L, w = Math.sin(j * 1.1 + i) * 0.15; const x = tr.x + Math.cos(a) * s - Math.sin(a) * w, z = tr.z + Math.sin(a) * s + Math.cos(a) * w; p.push(V(x, ground(x, z) + 0.01 + 0.03 * Math.sin(j + i), z)); }
      B.segs.push({ pts: p, rad: p.map((_, j) => 0.015 * (1 - 0.5 * j / 10)), kind: 3, crust: 0, depth: 1, mud });
    }
  }
  void o;
}

// ---------------- 葉の塊（輪生ぎみ）と胎生種子
function leafClusterGeo(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const R = rng(81);
  const nL = 8;
  for (let l = 0; l < nL; l++) {
    const a = (l / nL) * 6.283 + R() * 0.5;
    const pitch = -0.35 + R() * 0.9;  // 下向き〜上向き
    const L = 0.085 + R() * 0.03, W = L * 0.5;
    const dir = V(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
    const side = V(-Math.sin(a), 0, Math.cos(a));
    const base = V(Math.cos(a) * 0.015, 0, Math.sin(a) * 0.015);
    const i0 = pos.length / 3;
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      const w = W * Math.sin(Math.PI * Math.pow(t, 0.75)) * 0.5 + 0.002;
      const sag = -0.012 * t * t * L * 10;
      const c = base.clone().addScaledVector(dir, t * L); c.y += sag;
      for (const s of [-1, 1]) {
        pos.push(c.x + side.x * w * s, c.y + w * 0.35 * (1 - Math.abs(s)) , c.z + side.z * w * s);
        nor.push(0, 1, 0);
        uv.push(t, s * 0.5 + 0.5);
      }
    }
    for (let i = 0; i < 3; i++) { const q = i0 + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function propGeo(): THREE.BufferGeometry {
  // 上 1/3 が膨らみ、下がとがる細長い棒。上端が原点、下へ伸びる（長さ 1）
  const pts: [number, number][] = [[0.0, 0.009], [0.1, 0.0125], [0.35, 0.011], [0.7, 0.007], [1.0, 0.0]];
  const g = new THREE.LatheGeometry(pts.map(([t, r]) => new THREE.Vector2(r, -t)), 6);
  return g;
}

function leafMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, side: THREE.DoubleSide });
  underwater(m, { fragmentHead: `` }, 'estuary-leaf-m');
  const p0 = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    p0(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
      diffuseColor.rgb *= vec3(0.62, 0.86, 0.3) * 0.62;`);
  };
  return m;
}

function rootMaterial(): THREE.MeshStandardMaterial {
  const rootMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  underwater(rootMat, {
    vertexHead: `attribute float aH; attribute float aK; attribute float aC; varying float vH; varying float vK; varying float vC;`,
    vertexBegin: `#include <begin_vertex>\n vH = aH; vK = aK; vC = aC;`,
    fragmentHead: `varying float vH; varying float vK; varying float vC;\n${GLSL_NOISE}`,
  }, 'estuary-root3');
  const prev = rootMat.onBeforeCompile;
  rootMat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float stri = fb(vec2((vWPos.x + vWPos.z) * 52.0, vWPos.y * 0.3));
      float mott = fb(vWPos.xz * 3.0 + vWPos.y * 2.0);
      vec3 c;
      if (vK < 0.5) c = mix(vec3(0.17, 0.095, 0.07), vec3(0.40, 0.26, 0.19), stri);        // 支柱根：赤褐〜灰褐（日の当たる所は淡い）
      else if (vK < 1.5) c = mix(vec3(0.14, 0.10, 0.075), vec3(0.27, 0.2, 0.15), stri);    // 膝根・板根
      else if (vK < 2.5) c = mix(vec3(0.13, 0.11, 0.095), vec3(0.33, 0.29, 0.25), stri);   // 幹・枝：灰褐色の縦の裂け目
      else c = mix(vec3(0.12, 0.10, 0.08), vec3(0.26, 0.2, 0.15), stri);
      // 水中の根は暗い緑灰（藻・付着物。NOAA 水面またぎ：根の上面に厚い緑の藻）
      float under = smoothstep(0.15, -0.4, vWPos.y);
      float alg = smoothstep(0.1, 0.8, mott + 0.35);
      c = mix(c, vec3(0.09, 0.15, 0.07) * (0.7 + 0.6 * mott), under * 0.85 * alg);
      // 根元：泥と藻
      float low = 1.0 - smoothstep(0.05, 0.5 + 0.25 * fb(vWPos.xz * 2.0), vH);
      vec3 silt = mix(vec3(0.15, 0.135, 0.1), vec3(0.17, 0.2, 0.08), fb(vWPos.xz * 3.0));
      c = mix(c, silt, low * 0.85);
      // 牡蠣・フジツボのこぶ：灰白で、こぶの凹みは暗い（Close_view・inat_68609120）
      float lumpN = fb(vWPos.xz * 22.0 + vWPos.y * 16.0);
      vec3 shell = mix(vec3(0.2, 0.19, 0.16), vec3(0.78, 0.74, 0.64), smoothstep(0.25, 0.8, lumpN));
      shell = mix(shell, shell * vec3(0.8, 0.95, 0.65), under * 0.5);  // 水中は藻がかぶる
      c = mix(c, shell, smoothstep(0.1, 0.45, vC));
      diffuseColor.rgb *= c * 0.5;
    `);
  };
  return rootMat;
}

export type MangroveResult = { group: THREE.Group; tris: number; rocks: { x: number; z: number; r: number }[]; clearance: (x: number, y: number, z: number) => number };

export function buildMangroves(o: MangroveOpts): MangroveResult {
  const R = rng(o.seed ?? 8821);
  const group = new THREE.Group();
  const lodF = o.mobile ? 0.7 : 1;
  const rootMat = rootMaterial();
  const leafMat = leafMaterial();
  const propMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  underwater(propMat, {}, 'estuary-prop-m');
  const pp = propMat.onBeforeCompile;
  propMat.onBeforeCompile = (sh, r) => { pp(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= vec3(0.27, 0.3, 0.12);`); };
  const lGeo = leafClusterGeo();
  const pGeo = propGeo();
  const CELL = 24;
  type Cell = { nearAcc: Acc; farAcc: Acc; leaves: Cluster[]; props: Prop[]; cx: number; cz: number; n: number };
  const cells = new Map<string, Cell>();
  let salt = 1;
  const samp: number[] = [];
  for (const tr of o.trees) {
    const B: Build = { segs: [], leaves: [], props: [] };
    buildTree(B, R, tr, o.ground, lodF);
    const key = `${Math.floor(tr.x / CELL)},${Math.floor(tr.z / CELL)}`;
    let c = cells.get(key);
    if (!c) { c = { nearAcc: newAcc(), farAcc: newAcc(), leaves: [], props: [], cx: 0, cz: 0, n: 0 }; cells.set(key, c); }
    c.cx += tr.x; c.cz += tr.z; c.n++;
    for (const s of B.segs) {
      if (s.kind <= 2 && s.pts[0].y < 0.6) for (let i = 0; i < s.pts.length; i += 3) samp.push(s.pts[i].x, s.pts[i].y, s.pts[i].z, s.rad[i]);
      emit(c.nearAcc, s, 0, salt++);
      if (s.depth <= 1 && s.rad[0] > 0.016) emit(c.farAcc, s, 1, 0);
    }
    c.leaves.push(...B.leaves);
    c.props.push(...B.props);
  }
  let tris = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), col = new THREE.Color();
  const mkInst = (geo: THREE.BufferGeometry, mat: THREE.Material, items: { p: THREE.Vector3; s: number; down?: boolean; tint: number }[]) => {
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((it, i) => {
      if (it.down) e.set((R() - 0.5) * 0.25, R() * 6.28, (R() - 0.5) * 0.25); else e.set((R() - 0.5) * 0.9, R() * 6.28, (R() - 0.5) * 0.9);
      q.setFromEuler(e);
      m4.compose(it.p, q, V(it.s, it.s, it.s));
      im.setMatrixAt(i, m4);
      const b = 0.85 + R() * 0.3;
      im.setColorAt(i, col.setRGB(b * (0.9 + 0.2 * it.tint), b, b * (1.1 - 0.3 * it.tint)));
    });
    im.frustumCulled = false;
    return im;
  };
  const rocks: MangroveResult['rocks'] = [];
  for (const c of cells.values()) {
    const lod = new THREE.LOD();
    const near = new THREE.Group(), far = new THREE.Group();
    const gN = toGeometry(c.nearAcc), gF = toGeometry(c.farAcc);
    tris += c.nearAcc.idx.length / 3;
    const mN = new THREE.Mesh(gN, rootMat); mN.castShadow = true;
    const mF = new THREE.Mesh(gF, rootMat);
    near.add(mN); far.add(mF);
    // 葉：近い版は全部、遠い版は 1/3 を大きく
    if (c.leaves.length) {
      near.add(mkInst(lGeo, leafMat, c.leaves.map((l) => ({ p: l.p, s: l.s * (l.kind === 2 ? 0.8 : 1), tint: l.kind === 2 ? 1 : 0 }))));
      far.add(mkInst(lGeo, leafMat, c.leaves.filter((_, i) => i % 3 === 0).map((l) => ({ p: l.p, s: l.s * 2.2, tint: l.kind === 2 ? 1 : 0 }))));
      tris += c.leaves.length * 48;
    }
    if (c.props.length) {
      const items = c.props.map((p) => ({ p: p.p, s: p.len, down: true, tint: 0.5 }));
      near.add(mkInst(pGeo, propMat, items));
    }
    lod.addLevel(near, 0);
    lod.addLevel(far, 55);
    lod.addLevel(new THREE.Group(), 110);
    lod.position.set(0, 0, 0);
    group.add(lod);
    // LOD の距離はグループの原点から測るので、かたまりの中心へ置く
    const cx = c.cx / c.n, cz = c.cz / c.n;
    lod.position.set(cx, 0, cz);
    lod.traverse((ob) => { if (ob !== lod && (ob as THREE.Mesh).isMesh) { /* 位置の補正は下で子へ */ } });
    for (const lv of lod.levels) lv.object.position.set(-cx, 0, -cz);
  }
  for (const t of o.trees) rocks.push({ x: t.x, z: t.z, r: 1.8 });
  const clearance = (x: number, y: number, z: number) => {
    let m = 99;
    for (let i = 0; i < samp.length; i += 4) {
      const d = Math.hypot(samp[i] - x, samp[i + 1] - y, samp[i + 2] - z) - samp[i + 3];
      if (d < m) m = d;
    }
    return m;
  };
  return { group, tris, rocks, clearance };
}
