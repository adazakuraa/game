// サンゴ礁。実物の礁（浅い礁池〜礁の縁〜沖の斜面）に寄せた作り：
// ・底は白〜クリーム色の石灰質の砂が遠くまで広がる。浅く（礁池 2.5〜4 m）、光が底まで届いて明るい。
// ・砂の上に塊状サンゴの根（パッチ）が群れで点在し、その上と周りにテーブル・枝・脳・カリフラワー状のサンゴがびっしり。群れの間は何もない白砂。
// ・礁の縁から沖へは、尾根（サンゴが育つ）と溝（白砂）が交互に並ぶ斜面。
import * as THREE from 'three';
import { fbm, rng } from '../noise';
import type { Area, AreaCtx } from '../area';
import { CoralKind, Field, Spot, buildCoralStock, buildMeadow, buildSand, buildUrchins } from './reef-common';

const SIZE = 160;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 砂の高さ（礁の塊を含まない） */
function baseGround(x: number, z: number): number {
  // 礁池（-z）は浅い砂地。礁の縁（z≈20）から沖へ下る
  let h = -4.9 - 1.3 * Math.exp(-(((x - 26) ** 2 + (z + 30) ** 2) / 700)) - 0.9 * sm(-70, -10, z) - 0.5 * sm(-10, 20, z) - 14 * sm(22, 66, z) - 3 * sm(60, 80, z);
  // 尾根と溝：沖の斜面で、沖へ向かって走る
  const warp = fbm(x * 0.02, z * 0.02, 2, 5) * 6;
  const sg = Math.sin((x + warp) * 0.42) * 0.5 + Math.sin((x + warp * 1.3) * 0.17 + 1) * 0.5;
  h += sg * 1.7 * sm(16, 34, z) * (1 - sm(60, 76, z));
  h += fbm(x * 0.03, z * 0.03, 4, 3) * 0.45 + fbm(x * 0.12, z * 0.12, 3, 9) * 0.12;
  return h;
}

type Blob = { x: number; z: number; rx: number; rz: number; cs: number; sn: number; h: number; seed: number };

const hash2 = (x: number, z: number) => { const v = Math.sin(Math.floor(x * 0.4) * 12.9898 + Math.floor(z * 0.4) * 78.233) * 43758.5453; return v - Math.floor(v); };
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildReefArea(ctx: AreaCtx): Area {
  const R = rng(1203);
  const group = new THREE.Group();

  // ---- 群落の中心（まとまり）と、礁の塊の元になる場（楕円・尾根・小さなこぶ）
  const clusters: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < 200 && clusters.length < 48; i++) {
    const slope = clusters.length >= 24;
    const x = (R() - 0.5) * 124, z = slope ? 8 + R() * 50 : -60 + R() * 66;
    if (clusters.some((c) => Math.hypot(c.x - x, c.z - z) < (c.r + 6) * 1.05)) continue;
    clusters.push({ x, z, r: 5 + R() * 7 });
  }
  const blobs: Blob[] = [];
  const addBlob = (x: number, z: number, rx: number, rz: number, hh: number) => {
    const top = Math.max(0.35, -baseGround(x, z) - 3.2); // 礁池では頂が水面から 3.2 m 以上下
    const ang = R() * 3.1416;
    blobs.push({ x, z, rx, rz, cs: Math.cos(ang), sn: Math.sin(ang), h: Math.min(hh, top), seed: R() * 100 });
  };
  for (const c of clusters) {
    // 大きな塊は少ない。中くらいの塊（列になる）、小さなかけら、単独の群体が多い
    if (R() < 0.6) addBlob(c.x, c.z, 2.5 + R() * 3, 2 + R() * 3, 1.6 + R() * 1.8);
    const med = 2 + Math.floor(R() * 3);
    const dir = R() * 6.28;
    for (let j = 0; j < med; j++) { // 列
      const t = (j - med / 2) * 3.2 + (R() - 0.5) * 2, w = (R() - 0.5) * 2.5;
      addBlob(c.x + Math.cos(dir) * t - Math.sin(dir) * w, c.z + Math.sin(dir) * t + Math.cos(dir) * w, 1.2 + R() * 1.6, 0.8 + R() * 1.4, 0.8 + R() * 1.2);
    }
    const small = 9 + Math.floor(R() * 9);
    for (let j = 0; j < small; j++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * c.r * 1.2;
      const s = 0.35 + R() * R() * 1.1;
      addBlob(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, s * (1 + R() * 0.5), s, 0.35 + R() * 0.8);
    }
  }
  // 敷き詰め（密集地）：礁の中に多数。大小・不整形、起伏（こぶ・段差・くぼみ）と砂の水路で、いくつかの塊に分かれる。優占種はそれぞれ違う
  type Patch = { x: number; z: number; r: number; dom: 'table' | 'branch' | 'massive' };
  const CORE = { x: 26, z: -30, r: 12 };
  const cc0 = clusters.reduce((m, c) => (Math.hypot(c.x + 10, c.z + 45) < Math.hypot(m.x + 10, m.z + 45) ? c : m));
  const cc1 = clusters.filter((c) => c !== cc0).reduce((m, c) => (Math.hypot(c.x, c.z - 5) < Math.hypot(m.x, m.z - 5) ? c : m));
  const patches: Patch[] = [
    { ...CORE, dom: 'table' }, { x: 44, z: -38, r: 7, dom: 'branch' }, { x: 12, z: -22, r: 6, dom: 'massive' }, { x: 38, z: -14, r: 5, dom: 'table' },
    { x: 14, z: -42, r: 6, dom: 'branch' }, { x: -18, z: -26, r: 9, dom: 'branch' }, { x: -40, z: -40, r: 12, dom: 'table' }, { x: -8, z: -54, r: 7, dom: 'massive' },
    { x: 50, z: -54, r: 10, dom: 'branch' }, { x: -30, z: -8, r: 6, dom: 'table' }, { x: 5, z: -8, r: 5, dom: 'branch' }, { x: -54, z: -18, r: 8, dom: 'massive' },
    { x: 62, z: -12, r: 6, dom: 'table' }, { x: 6, z: 22, r: 6, dom: 'table' },
    { x: -22, z: -48, r: 7, dom: 'branch' }, { x: -38, z: -20, r: 7, dom: 'massive' }, { x: -6, z: -32, r: 7, dom: 'table' }, { x: 28, z: -52, r: 8, dom: 'table' },
    { x: -56, z: -42, r: 8, dom: 'branch' }, { x: 56, z: -30, r: 8, dom: 'branch' }, { x: -20, z: 8, r: 6, dom: 'table' }, { x: 30, z: 6, r: 6, dom: 'branch' },
    // 潜り始め（礁池の白砂。おおよそ x=-8, z=-68）の正面と両脇
    { x: -18, z: -57, r: 5.5, dom: 'table' }, { x: 2, z: -58, r: 5, dom: 'branch' }, { x: -8, z: -46, r: 6, dom: 'table' }, { x: -24, z: -68, r: 5, dom: 'branch' }, { x: 8, z: -70, r: 4.5, dom: 'massive' }, { x: cc0.x + 8, z: cc0.z + 6, r: 7, dom: 'table' }, { x: cc1.x - 6, z: cc1.z + 8, r: 6, dom: 'branch' },
  ];
  const patchAt = (x: number, z: number): Patch | null => {
    for (const q of patches) if (Math.hypot(x - q.x, z - q.z) < q.r * 1.15) return q;
    return null;
  };
  // 沖の斜面（z 22〜70）：密集地と、ところどころの大きな岩（ここが白砂ばかりだった）
  for (let i = 0; i < 600 && patches.filter((q) => q.z > 24).length < 40; i++) {
    const x = (R() - 0.5) * 134, z = 27 + R() * 44, r = 4.5 + R() * 3.5;
    if (patches.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r + r) * 0.62)) continue;
    patches.push({ x, z, r, dom: (['table', 'branch', 'massive'] as const)[Math.floor(R() * 3)] });
  }
  for (let i = 0; i < 220; i++) { const s = 0.9 + R() * R() * 2; addBlob((R() - 0.5) * 140, 22 + R() * 54, s * (1 + R() * 0.4), s, 0.8 + R() * 1.6); }
  for (const q of patches) {
    const n = Math.floor((Math.PI * q.r * q.r) / 5);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * q.r * 1.1;
      const x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d;
      // 輪郭は不整形、塊の間に溝（砂の水路）
      if (1 - d / (q.r * 1.1) + fbm(x * 0.14 + 5, z * 0.14, 3, 3) * 0.9 < 0.25) continue;
      if (Math.abs(fbm(x * 0.07 + 11, z * 0.07 - 3, 3, 8)) < 0.045) continue;
      const relief = Math.min(1.7, Math.max(0.35, 0.7 + fbm(x * 0.1 + 2, z * 0.1, 3, 17) * 2.0));
      const s = 1.4 + R() * 1.9;
      addBlob(x, z, s * (1 + R() * 0.6), s, (0.45 + 1.1 * R() * R()) * relief + (R() < 0.08 ? 1.0 : 0));
    }
  }
  for (let i = 0; i < 40; i++) { const s = 0.3 + R() * 0.5; addBlob((R() - 0.5) * 140, -66 + R() * 120, s, s, 0.15 + R() * 0.3); }

  // 空間の格子（8 m）：その場の近くの塊だけを数える
  const CELL = 8, GN = Math.ceil(SIZE / CELL) + 1;
  const grid: Blob[][] = Array.from({ length: GN * GN }, () => []);
  for (const b of blobs) {
    const ext = Math.max(b.rx, b.rz) * 1.6 + 0.5;
    for (let gx = Math.floor((b.x - ext + SIZE / 2) / CELL); gx <= Math.floor((b.x + ext + SIZE / 2) / CELL); gx++)
      for (let gz = Math.floor((b.z - ext + SIZE / 2) / CELL); gz <= Math.floor((b.z + ext + SIZE / 2) / CELL); gz++)
        if (gx >= 0 && gz >= 0 && gx < GN && gz < GN) grid[gz * GN + gx].push(b);
  }
  /** 礁の塊の高さ（砂の上に足される m）。輪郭はノイズで崩し、頂は小さなこぶで凸凹 */
  const massHeight = (x: number, z: number): number => {
    const cell = grid[Math.min(GN - 1, Math.max(0, Math.floor((z + SIZE / 2) / CELL))) * GN + Math.min(GN - 1, Math.max(0, Math.floor((x + SIZE / 2) / CELL)))];
    let sum = 0;
    for (const b of cell) {
      const dx = x - b.x, dz = z - b.z;
      const u = dx * b.cs + dz * b.sn, v = -dx * b.sn + dz * b.cs;
      let q = Math.sqrt((u * u) / (b.rx * b.rx) + (v * v) / (b.rz * b.rz));
      if (q > 1.7) continue;
      q *= 1 + 0.4 * fbm(x * 0.55 + b.seed, z * 0.55, 3, 7);
      if (q >= 1) continue;
      let h = b.h * Math.pow(1 - q * q, 1.1);
      h += b.h * 0.22 * Math.max(0, fbm(x * 1.7, z * 1.7 + b.seed, 3, 13)) * (1 - q);
      sum += h * h * h;
    }
    return sum > 0 ? Math.cbrt(sum) : 0;
  };
  const ground = (x: number, z: number) => baseGround(x, z) + massHeight(x, z);
  const field = new Field(SIZE, ground, 0.5);
  /** 0..1：礁の塊の度合い（シェーダが砂⇄サンゴ被覆を混ぜる） */
  const massAt = (x: number, z: number) => Math.min(1, massHeight(x, z) / 0.9);

  const sand = buildSand(field, [], { bright: 1.0, rubble: 1.1, ripple: 0.8, film: 0.12 }, massAt);
  group.add(sand);

  // 群体を置ける面の点：塊の表面（側面も）。被覆は 7〜9 割になるよう、高さの度合いで間引く
  const spots: Spot[] = [];
  for (let t = 0; t < 200000; t++) {
    const b = blobs[Math.floor(R() * blobs.length)];
    const x = b.x + (R() - 0.5) * b.rx * 3, z = b.z + (R() - 0.5) * b.rz * 3;
    if (Math.abs(x) > 74 || Math.abs(z) > 74) continue;
    const m = massHeight(x, z);
    if (m < 0.12 || R() > Math.min(1, m / 0.5) * 0.9) continue;
    // 群落のまとまり：被覆の濃い所と、ほぼ何もない所（死んだ岩・藻）にメリハリ
    if (R() > 0.93 + 0.07 * smooth(-0.15, 0.05, fbm(x * 0.06 + 40, z * 0.06, 3, 31))) continue;
    const e = 0.25, gy = ground(x, z);
    const n = new THREE.Vector3(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize();
    spots.push({ p: new THREE.Vector3(x, gy, z), n, s: b.rx });
  }

  // 優占種：場所ごとに 4 つの種の「強さ」を比べ、勝った種がその群落を占める（枝・テーブル・ハナヤサイ・塊状）
  const dom = (x: number, z: number): number => {
    const pa = patchAt(x, z);
    if (pa) return pa.dom === 'table' ? 1 : pa.dom === 'branch' ? 0 : (hash2(x, z) < 0.5 ? 2 : 3);
    const m = massHeight(x, z);
    const f = (sd: number) => fbm(x * 0.07 + sd, z * 0.07 - sd, 3, sd);
    const v = [f(5) + 0.1 * Math.min(1, m / 0.6), f(17) + 0.18 * Math.max(0, m - 0.8), f(29) + 0.12 * (1 - Math.min(1, m / 0.6)), f(41) - 0.05];
    let bi = 0; for (let i = 1; i < 4; i++) if (v[i] > v[bi]) bi = i;
    return bi;
  };
  const zone = (idx: number) => (s: Spot) => (dom(s.p.x, s.p.z) === idx ? 1 : 0.3);
  const density = (x: number, z: number) => {
    let d = 0;
    for (const c of clusters) d += Math.exp(-Math.pow(Math.hypot(x - c.x, z - c.z) / (c.r * 1.15), 2));
    return Math.min(1, d);
  };

  // 見どころ：群落を向く（yaw は +z が 0。atan2(dx, dz)）
  const toward = (cx: number, cz: number, back: number, side = 0) => {
    const vx = cx + side, vz = cz - back;
    return { x: vx, z: vz, yaw: Math.atan2(cx - vx, cz - vz) };
  };
  const c0 = clusters.reduce((m, c) => (Math.hypot(c.x + 10, c.z + 45) < Math.hypot(m.x + 10, m.z + 45) ? c : m));
  const c1 = clusters.filter((c) => c !== c0).reduce((m, c) => (Math.hypot(c.x, c.z - 5) < Math.hypot(m.x, m.z - 5) ? c : m));
  const mk = (name: string, p: { x: number; z: number; yaw: number }, dy: number, pitch: number) => ({ name, x: p.x, y: Math.max(-14, field.floor(p.x, p.z) + dy), z: p.z, yaw: p.yaw, pitch });
  const views = [
    mk('礁池の白砂とサンゴの塊', toward(c0.x, c0.z, 12), 1.4, -0.1),
    mk('サンゴの群落', toward(c1.x, c1.z, 7, 3), 1.2, -0.12),
    mk('礁の縁', { x: 4, z: 14, yaw: 0.1 }, 2.4, -0.22),
    mk('リーフフラット（岩とサンゴが一面）', toward(CORE.x, CORE.z, 9, 2), 1.6, -0.2),
    mk('沖の斜面（尾根と溝）', { x: 12, z: 42, yaw: 0 }, 3.5, -0.3),
  ];
  const start = { x: views[0].x, z: views[0].z, yaw: views[0].yaw };

  const push = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const flow = { value: 0 };
  const grass = buildMeadow({
    size: SIZE, mobile: ctx.mobile, seed: 11, blades: 3500,
    density: (x, z) => (z < -8 && density(x, z) < 0.15 && massHeight(x, z) < 0.01 ? Math.max(0, fbm(x * 0.14 + 3, z * 0.14, 3, 21) - 0.2) * 5 : 0),
    ground: (x, z) => field.groundAt(x, z), length: [0.07, 0.16], halfWidth: [0.014, 0.022],
    uniforms: { uPush: { value: push }, uFlow: flow },
  });
  group.add(grass);

  // ウニ：塊の足元と隙間
  const urchins: { x: number; y: number; z: number; s: number }[] = [];
  for (let i = 0; i < 260; i++) {
    const b = blobs[Math.floor(R() * blobs.length)];
    const a = R() * 6.283, d = Math.max(b.rx, b.rz) * (0.6 + R() * 0.7);
    const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
    urchins.push({ x, y: field.floor(x, z), z, s: 0.08 + R() * 0.08 });
  }
  group.add(buildUrchins(urchins));

  const inCore = (s: Spot) => (patchAt(s.p.x, s.p.z) ? 1 : 0);
  // 見どころ（リーフフラット以外）の周り：テーブルの重なり＋枝状の隙間＋ハナヤサイで被覆を濃く
  const vT = views.filter((v) => !v.name.startsWith('リーフ')).map((v) => ({ x: v.x + Math.sin(v.yaw) * 11, z: v.z + Math.cos(v.yaw) * 11 }));
  const nearView = (s: Spot) => (vT.some((t) => Math.hypot(s.p.x - t.x, s.p.z - t.z) < 15) ? 1 : 0);
  const kinds: CoralKind[] = [
    { names: [], branching: 3, shape: 'ginger', h: [0.3, 0.6], wide: 1.0, count: 1000, onRock: 1, clump: 2, zone: (s) => (dom(s.p.x, s.p.z) === 1 ? 0.8 : 0.15) },
    { names: [], branching: 4, shape: 'favi', h: [0.2, 0.5], wide: 1.2, count: 880, onRock: 1, zone: (s) => (dom(s.p.x, s.p.z) === 0 ? 0.7 : 0.2) },
    { names: [], branching: 4, shape: 'massive', h: [0.12, 0.35], wide: 1.2, count: 210, onRock: 1, zone: (s) => (dom(s.p.x, s.p.z) === 2 ? 0.8 : 0.2) },
    // 形のバリエーション：葉状・軟サンゴ・藻（礁の岩の上。稲状の草のかわり）
    { names: [], branching: 4, foli: true, h: [0.25, 0.5], wide: 1.1, count: 1260, onRock: 1, clump: 3, zone: (s) => (dom(s.p.x, s.p.z) === 3 ? 1 : 0.25) },
    { names: [], branching: 4, soft: true, h: [0.15, 0.35], wide: 1.0, count: 1260, onRock: 1, clump: 4, zone: (s) => (dom(s.p.x, s.p.z) === 2 ? 1 : 0.2) },
    { names: [], branching: 3, algae: true, h: [0.14, 0.3], wide: 1.0, count: 2260, onRock: 1, clump: 5 },
    // リーフフラットの中心：テーブルが重なり、その隙間から枝状が出る。被覆が岩肌より多い
    { names: [], branching: 5, table: true, h: [0.06, 0.3], wide: 1.0, count: 4030, onRock: 1, zone: inCore, clump: 2 },
    { names: [], branching: 4, h: [0.3, 0.7], wide: 1.7, count: 2780, onRock: 1, clump: 8, zone: inCore },
    { names: [], branching: 5, cauli: true, h: [0.12, 0.26], wide: 1.0, count: 2520, onRock: 1, clump: 7, zone: inCore },
    { names: [], branching: 5, cauli: true, h: [0.12, 0.26], wide: 1.0, count: 3270, onRock: 1, clump: 7, zone: zone(2) },
    { names: [], branching: 3, fan: true, h: [0.5, 1.1], wide: 1.0, count: 120, onRock: 0.3 },
    { names: [], branching: 5, table: true, h: [0.06, 0.3], wide: 1.0, count: 5380, onRock: 1, zone: zone(1), clump: 2 },
    { names: [], branching: 4, h: [0.35, 0.8], wide: 1.8, count: 2780, onRock: 1, clump: 8, zone: (s) => { const d = dom(s.p.x, s.p.z); return d === 0 ? 1 : d === 1 ? 0.6 : 0.07; } },
    { names: [], branching: 3, h: [0.3, 0.6], wide: 1.6, count: 1000, onRock: 0.85, clump: 8, zone: zone(0), tint: [0.97, 0.95, 1.03] },
    { names: ['bush', 'bush_v2', 'bush_v3', 'carpet-bush'], h: [0.3, 0.8], count: 22, onRock: 0.85, zone: zone(3) },
    { names: ['carpet-plate', 'carpet-bush_v2'], h: [0.12, 0.3], wide: 1.4, count: 80, onRock: 0.95, zone: zone(3) },
    { names: ['anemone', 'anemone_v2'], h: [0.2, 0.4], count: 24, onRock: 0.85 },
  ];
  const ready = buildCoralStock({
    base: ctx.floraBase, mobile: ctx.mobile, kinds, rockSpots: spots,
    floor: (x, z) => field.floor(x, z), near: [...views, start], nearR: 10,
    groundPick: (r) => {
      for (let t = 0; t < 40; t++) {
        const x = (r() - 0.5) * SIZE * 0.92, z = (r() - 0.5) * SIZE * 0.92;
        if (r() < Math.min(1, density(x, z) * 1.6)) return { x, z };
      }
      return null;
    },
  }).then((g) => { group.add(g); }).catch((e) => console.error("coral fail", e));

  return {
    id: 'reef', name: 'サンゴ礁', sub: '色とりどりの魚', group, half: SIZE / 2 - 5,
    floor: (x, z) => field.floor(x, z),
    rocks: blobs.filter((b) => b.rx > 1.2).map((b) => ({ x: b.x, z: b.z, r: Math.max(b.rx, b.rz) })),
    start, views,
    grass: grass, push,
    env: { sigma: [0.2, 0.05, 0.024], scatter: [0.03, 0.3, 0.42], turb: 0.012, sun: 1.25, hemi: 1.25, hemiColors: [0xb8e8ff, 0xd8cfa8] },
    update: (t) => { flow.value = t; },
    ready,
  };
}
