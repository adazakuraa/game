// ブルーホール。参照：ベリーズのグレート・ブルーホール（空撮）とダハブのブルーホール。
// 写真から読んだこと：
// ・浅い白砂の礁（2〜5 m）の中に、ほぼ円形の穴。縁は砂のなだらかな斜面から、急に切れ落ちて濃い藍色になる。
// ・縁の外側にサンゴと藻の帯（輪状のリーフ）が途切れ途切れに巡る。その外は明るいターコイズの白砂。
// ・穴の壁は垂直に近い石灰岩の崖で、段（ledge）と垂れ下がる鍾乳石、縦の溝がある。深くなるほど暗い藍色。
import * as THREE from 'three';
import type { Area, AreaCtx, AreaView } from '../area';
import { fbm, fbm3, rng } from '../noise';
import { HeightGrid, boulderGeometry, scatterGLB, surfaceMaterial, terrainGeometry, type Placement } from '../blue-common';
import { mergeGeoms } from '../reef';

const SIZE = 160;
const HC = { x: 0, z: 14 }; // 穴の中心
const R = 30; // 穴の縁の半径（m）
const WALL = 3.2; // 壁の水平の厚み（ほぼ垂直）
const BOTTOM = -64; // 穴の底

const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 穴の縁の輪郭の半径（角度ごと）：丸からずれる */
export function rho(a: number) {
  const ca = Math.cos(a), sa = Math.sin(a);
  return R + fbm(ca * 1.2 + 10, sa * 1.2, 3, 5) * 9 + fbm(ca * 4 + 3, sa * 4, 2, 9) * 2.2;
}
/** 縁からの距離（負＝穴の中） */
function holeDist(x: number, z: number) {
  const dx = x - HC.x, dz = z - HC.z;
  return Math.hypot(dx, dz) - rho(Math.atan2(dz, dx));
}

function shelfHeight(x: number, z: number): number {
  const dd = Math.max(0, holeDist(x, z));
  const far = Math.min(1, Math.max(0, (dd - 4) / 70));
  let h = -3.6 - far * 3.2 + fbm(x * 0.03, z * 0.03, 4, 3) * 0.9 + fbm(x * 0.12, z * 0.12, 3, 9) * 0.18;
  // 輪状のリーフ：縁の外 4〜14 m に、途切れ途切れの高まり
  const ring = Math.exp(-Math.pow((dd - 9) / 5, 2)) * sstep(-0.1, 0.35, fbm(x * 0.06, z * 0.06, 3, 14));
  h += ring * 1.5;
  // 縁の手前：砂が穴へ向かってなだらかに下がる（写真の青緑から藍への移り変わり）
  h -= sstep(5, 0, dd) * 1.8;
  return h;
}
function bottomHeight(x: number, z: number) {
  return BOTTOM + fbm(x * 0.08, z * 0.08, 3, 41) * 2.2 + fbm(x * 0.4, z * 0.4, 2, 45) * 0.3;
}
/** 床の高さ（魚とカメラ）：穴の中は底 */
function height(x: number, z: number): number {
  return holeDist(x, z) < 0 ? bottomHeight(x, z) : shelfHeight(x, z);
}
const LIP_IN = 0.5;
/** 壁の半径：角度 a・高さ y。縦の溝・段（張り出しと凹み）・深いほど少しすぼまる */
function wallR(a: number, y: number, yTop: number): number {
  const ca = Math.cos(a), sa = Math.sin(a);
  const s = Math.min(1, (yTop - y) / (yTop - BOTTOM));
  let r = rho(a) - LIP_IN - s * 3;
  r += fbm3(ca * 5, sa * 5, y * 0.22, 3, 7) * 2.2 + fbm3(ca * 16, sa * 16, y * 0.8, 2, 19) * 0.5;
  // 段：周期 8〜9 m。棚のすぐ上で張り出し（凹んだ影をつくる）、棚で引っ込む
  const ph = -y / 8.5 + fbm3(ca * 2, sa * 2, 3.3, 2, 50) * 1.2;
  const f = ph - Math.floor(ph);
  r += (1.7 * sstep(0, 0.8, f) * (1 - sstep(0.8, 1.0, f)) - 0.8) * sstep(0, 0.2, s);
  return r;
}
/** 縁まわりの砂の斜面（極座標）：直交格子では縁が階段になるので、縁から 21 m までをこちらで描く */
const SHELF_OUT = 21;
function buildShelfRing(): THREE.BufferGeometry {
  const A = 480, K = 60;
  const pos = new Float32Array((A + 1) * (K + 1) * 3), ao = new Float32Array((A + 1) * (K + 1)).fill(1);
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2, rh = rho(a);
    for (let k = 0; k <= K; k++) {
      const r = rh - LIP_IN + (k / K) * (SHELF_OUT + LIP_IN);
      const x = HC.x + Math.cos(a) * r, z = HC.z + Math.sin(a) * r;
      const q = (i * (K + 1) + k) * 3;
      pos[q] = x; pos[q + 1] = shelfHeight(x, z) + 0.05; pos[q + 2] = z;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < A; i++) for (let k = 0; k < K; k++) {
    const a0 = i * (K + 1) + k, b = (i + 1) * (K + 1) + k;
    idx.push(a0, b, a0 + 1, b, b + 1, a0 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (g.attributes.normal.getY(Math.floor(g.attributes.normal.count / 2)) < 0) {
    for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; }
    g.setIndex(idx); g.computeVertexNormals();
  }
  return g;
}

/** 穴の壁と底のメッシュ（極座標：角度 × 高さ）。張り出しや鍾乳石の突起が表せる */
function buildWall(): { wall: THREE.BufferGeometry; cap: THREE.BufferGeometry; stal: { x: number; y: number; z: number; a: number }[] } {
  const A = 480, J = 220;
  const pos = new Float32Array((A + 1) * (J + 1) * 3), ao = new Float32Array((A + 1) * (J + 1));
  const stal: { x: number; y: number; z: number; a: number }[] = [];
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2;
    const r0 = rho(a) - LIP_IN;
    const yTop = shelfHeight(HC.x + Math.cos(a) * r0, HC.z + Math.sin(a) * r0) + 0.05;
    for (let j = 0; j <= J; j++) {
      const y = yTop + (BOTTOM - yTop) * (j / J);
      const r = wallR(a, y, yTop);
      const k = (i * (J + 1) + j) * 3;
      pos[k] = HC.x + Math.cos(a) * r; pos[k + 1] = y; pos[k + 2] = HC.z + Math.sin(a) * r;
      const rn = wallR(a, y - 0.5, yTop), rp = wallR(a, y + 0.5, yTop);
      ao[i * (J + 1) + j] = Math.min(1, Math.max(0.5, 0.82 + (r - (rn + rp) / 2) * 0.5));
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < A; i++) for (let j = 0; j < J; j++) {
    const a0 = i * (J + 1) + j, b = (i + 1) * (J + 1) + j;
    idx.push(a0, a0 + 1, b, b, a0 + 1, b + 1);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  wall.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  wall.setIndex(idx);
  wall.computeVertexNormals();
  // 向き（法線が穴の中心へ向くか）を確かめて、逆なら面を裏返す
  {
    const nrm = wall.attributes.normal, k = ((A / 4) * (J + 1) + J / 2);
    const dx = HC.x - pos[k * 3], dz = HC.z - pos[k * 3 + 2];
    if (nrm.getX(k) * dx + nrm.getZ(k) * dz < 0) {
      for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; }
      wall.setIndex(idx);
      wall.computeVertexNormals();
    }
  }
  // 底：輪の端から中心へ
  const K = 14, cp: number[] = [], cao: number[] = [], ci: number[] = [];
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2;
    const r0 = rho(a) - LIP_IN;
    const yTop = shelfHeight(HC.x + Math.cos(a) * r0, HC.z + Math.sin(a) * r0) + 0.05;
    const rb = wallR(a, BOTTOM, yTop);
    for (let k = 0; k <= K; k++) {
      const r = rb * (1 - k / K);
      const x = HC.x + Math.cos(a) * r, z = HC.z + Math.sin(a) * r;
      cp.push(x, bottomHeight(x, z), z); cao.push(0.7 + 0.3 * (k / K));
    }
  }
  for (let i = 0; i < A; i++) for (let k = 0; k < K; k++) {
    const a0 = i * (K + 1) + k, b = (i + 1) * (K + 1) + k;
    ci.push(a0, b, a0 + 1, b, b + 1, a0 + 1);
  }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  cap.setAttribute('aAO', new THREE.Float32BufferAttribute(cao, 1));
  cap.setIndex(ci);
  cap.computeVertexNormals();
  if (cap.attributes.normal.getY(Math.floor(cap.attributes.normal.count / 2)) < 0) {
    for (let t = 0; t < ci.length; t += 3) { const q = ci[t + 1]; ci[t + 1] = ci[t + 2]; ci[t + 2] = q; }
    cap.setIndex(ci); cap.computeVertexNormals();
  }
  // 鍾乳石の根：棚（張り出し）の下
  for (let n = 0; n < 400; n++) {
    const a = Math.random() * Math.PI * 2, r0 = rho(a) - LIP_IN;
    const yTop = shelfHeight(HC.x + Math.cos(a) * r0, HC.z + Math.sin(a) * r0);
    const y = yTop - 6 - Math.random() * 40;
    const r = wallR(a, y, yTop);
    stal.push({ x: HC.x + Math.cos(a) * r, y, z: HC.z + Math.sin(a) * r, a });
  }
  return { wall, cap, stal };
}

const VIEWS: AreaView[] = [
  { name: '穴の上から縁と壁を見る', x: -10, y: -4.4, z: -6, yaw: Math.PI, pitch: -0.5 },
  { name: '縁のサンゴの帯', x: -46, y: -2.2, z: -4, yaw: 0.9, pitch: -0.22 },
  { name: '穴の壁ぞい（降下）', x: 0, y: -14, z: -8, yaw: Math.PI, pitch: -0.2 },
  { name: '穴の中ほど（向かいの壁）', x: -19, y: -22, z: 14, yaw: -Math.PI / 2, pitch: -0.05 },
  { name: '浅い礁（白砂とサンゴ）', x: 36, y: -3, z: -40, yaw: 2.6, pitch: -0.15 },
];

export function buildBlueholeArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const N = 401;
  const grid = new HeightGrid(SIZE, N, height);
  const keepOut = VIEWS.map((v) => ({ x: v.x, z: v.z }));

  // 地形（砂）。穴の上は抜き、壁と底は極座標のメッシュ（段・張り出し・鍾乳石が作れる）
  const meshGrid = new HeightGrid(SIZE, N, shelfHeight);
  const sandMat = surfaceMaterial({
    key: 'bluehole-terr', sand: [1.95, 1.9, 1.75], rock: [0.95, 0.9, 0.82], top: [0.45, 0.5, 0.3],
    sandSlope: 0.38, topAmt: 0.25, strata: 2.6, ripple: 1.1,
  });
  const terr = new THREE.Mesh(terrainGeometry(meshGrid, 0.5, 2, (x, z) => holeDist(x, z) < SHELF_OUT - 2), sandMat);
  terr.receiveShadow = true;
  group.add(terr);
  const ringMesh = new THREE.Mesh(buildShelfRing(), sandMat);
  ringMesh.receiveShadow = true;
  group.add(ringMesh);
  const { wall, cap, stal } = buildWall();
  const wallMat = surfaceMaterial({ key: 'bluehole-wall', rock: [0.95, 0.9, 0.82], sand: [0.9, 0.88, 0.8], sandSlope: -1, topAmt: 0.15, top: [0.4, 0.42, 0.28], strata: 1.4, ripple: 0 });
  const wm = new THREE.Mesh(wall, wallMat);
  wm.receiveShadow = true;
  group.add(wm);
  const bm = new THREE.Mesh(cap, surfaceMaterial({ key: 'bluehole-floor', sand: [1.1, 1.08, 1.0], rock: [0.9, 0.9, 0.85], sandSlope: 0.5, topAmt: 0, strata: 0, ripple: 0.6 }));
  group.add(bm);

  // 浅礁の岩（サンゴの塊）：リーフの帯と砂地に点在。穴の壁の縁にも
  const Rn = rng(77);
  const rocks: { x: number; z: number; r: number }[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const coralSpots: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  const tryRock = (x: number, z: number, r: number, h: number, seed: number) => {
    const dd = holeDist(x, z);
    if (dd < 1.5 || Math.abs(x) > 70 || Math.abs(z) > 70) return;
    if (keepOut.some((k) => Math.hypot(k.x - x, k.z - z) < r + 7)) return;
    if (rocks.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.95)) return;
    const y = grid.floor(x, z);
    rocks.push({ x, z, r });
    parts.push(boulderGeometry(grid, x, y - h * 0.1, z, r, h, seed));
    // 塊のまわりに小さなこぶ
    const k = r > 2 ? 3 + Math.floor(Rn() * 3) : 0;
    for (let j = 0; j < k; j++) {
      const a = Rn() * 6.283, d = r * (0.4 + Rn() * 0.6), rr = r * (0.25 + Rn() * 0.25);
      const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
      parts.push(boulderGeometry(grid, bx, grid.floor(bx, bz) - 0.1, bz, rr, rr * 0.8, seed * 7 + j));
    }
  };
  // リーフの帯に沿って
  for (let i = 0; i < 220; i++) {
    const a = Rn() * 6.283, dd = 3 + Rn() * 16;
    const rr = rho(a) + dd;
    const x = HC.x + Math.cos(a) * rr, z = HC.z + Math.sin(a) * rr;
    const big = Rn() < 0.3;
    tryRock(x, z, big ? 1.6 + Rn() * 1.8 : 0.6 + Rn() * 1.0, big ? 0.9 + Rn() * 1.0 : 0.4 + Rn() * 0.6, i * 13 + 1);
  }
  // 外の砂地のパッチリーフ
  for (let i = 0; i < 70; i++) {
    const x = (Rn() - 0.5) * 140, z = (Rn() - 0.5) * 140;
    const big = Rn() < 0.25;
    tryRock(x, z, big ? 1.8 + Rn() * 2 : 0.6 + Rn() * 1.0, big ? 1.0 + Rn() * 1.0 : 0.4 + Rn() * 0.6, 900 + i * 11);
  }
  const rockMat = surfaceMaterial({
    key: 'bluehole-rock', rock: [0.92, 0.9, 0.82], top: [0.42, 0.44, 0.26], sandSlope: -1, topAmt: 0.6, strata: 0, ripple: 0,
  });
  if (parts.length) {
    const rm = new THREE.Mesh(mergeGeoms(parts), rockMat);
    rm.castShadow = rm.receiveShadow = true;
    group.add(rm);
    const pos = rm.geometry.attributes.position, nrm = rm.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i += 4) {
      if (nrm.getY(i) > 0.5) coralSpots.push({ p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)), n: new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)) });
    }
  }

  // 鍾乳石：棚（張り出しの下）にだけ、数本ずつ房になって垂れ下がる。根元は壁の中へ埋める
  {
    const cone = new THREE.ConeGeometry(0.45, 1, 9, 8, false);
    cone.rotateX(Math.PI);
    cone.translate(0, -0.5, 0);
    const cp = cone.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const w = fbm3(cp.getX(i) * 4, cp.getY(i) * 3, cp.getZ(i) * 4, 2, 4);
      cp.setXYZ(i, cp.getX(i) * (1 + w * 0.6), cp.getY(i), cp.getZ(i) * (1 + w * 0.6));
    }
    cone.computeVertexNormals();
    cone.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(cp.count).fill(0.9), 1));
    const n = ctx.mobile ? 200 : 420;
    const inst = new THREE.InstancedMesh(cone, wallMat, n);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    let made = 0;
    for (let tries = 0; made < n - 8 && tries < 4000; tries++) {
      const a = Rn() * Math.PI * 2, r0 = rho(a) - LIP_IN;
      const yTop = shelfHeight(HC.x + Math.cos(a) * r0, HC.z + Math.sin(a) * r0);
      // 棚の下端（段の周期の位相 0.8 付近）を探す
      const ca = Math.cos(a), sa = Math.sin(a);
      let ys: number | null = null;
      for (let y = yTop - 8; y > BOTTOM + 6; y -= 0.25) {
        const ph = -y / 8.5 + fbm3(ca * 2, sa * 2, 3.3, 2, 50) * 1.2;
        const f = ph - Math.floor(ph);
        if (f > 0.77 && f < 0.85 && Rn() < 0.1) { ys = y; break; }
      }
      if (ys === null) continue;
      const k = 3 + Math.floor(Rn() * 4);
      for (let j = 0; j < k && made < n; j++) {
        const aa = a + (Rn() - 0.5) * 0.05;
        const r = wallR(aa, ys, yTop);
        const L = 0.6 + Rn() * 3.2;
        P.set(HC.x + Math.cos(aa) * (r + 0.5), ys + L * 0.75, HC.z + Math.sin(aa) * (r + 0.5));
        Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Rn() * 6.28);
        S.set(0.35 + Rn() * 0.6, L, 0.35 + Rn() * 0.6);
        M.compose(P, Q, S);
        inst.setMatrixAt(made++, M);
      }
    }
    inst.count = made;
    group.add(inst);
  }

  // サンゴ（既存の GLB）：リーフの塊の上と周り
  const Rc = rng(31);
  const kinds: { name: string; h: [number, number]; n: number }[] = [
    { name: 'table', h: [0.9, 2.0], n: 40 }, { name: 'branch-1', h: [0.8, 1.7], n: 90 }, { name: 'branch-2', h: [0.7, 1.4], n: 80 },
    { name: 'branch-3', h: [0.5, 1.1], n: 80 }, { name: 'brain', h: [0.5, 1.2], n: 70 }, { name: 'bush', h: [0.5, 1.1], n: 80 },
    { name: 'yagi', h: [0.7, 1.4], n: 22 }, { name: 'carpet-plate', h: [0.15, 0.3], n: 70 },
  ];
  const Y = new THREE.Vector3(0, 1, 0);
  const ready = Promise.all(kinds.map(async (k) => {
    const pl: Placement[] = [];
    const n = Math.round(k.n * (ctx.mobile ? 1 : 2.4));
    for (let i = 0; i < n; i++) {
      let p: THREE.Vector3, up = Y.clone();
      if (Rc() < 0.65 && coralSpots.length) {
        const s = coralSpots[Math.floor(Rc() * coralSpots.length)];
        p = s.p.clone(); up = s.n.clone().lerp(Y, 0.6).normalize();
      } else if (rocks.length) {
        const rk = rocks[Math.floor(Rc() * rocks.length)];
        const a = Rc() * 6.283, d = rk.r * (1 + Rc() * 1.6);
        const x = rk.x + Math.cos(a) * d, z = rk.z + Math.sin(a) * d;
        if (holeDist(x, z) < R + 1) continue;
        p = new THREE.Vector3(x, grid.floor(x, z), z);
      } else continue;
      pl.push({ p, up, h: k.h[0] + Rc() * (k.h[1] - k.h[0]), yaw: Rc() * 6.28 });
    }
    const suf = ctx.mobile ? '_far' : '';
    const m = await scatterGLB(`${ctx.floraBase}${k.name}.glb`, `${ctx.floraBase}${k.name}${suf}.glb`, pl, { key: 'bh-' + k.name });
    if (m) group.add(m);
  })).then(() => undefined);

  return {
    id: 'bluehole', name: 'ブルーホール', sub: '浅瀬に開いた底なしの青い穴', group, half: 72,
    floor: (x, z) => grid.floor(x, z),
    rocks,
    start: { x: 0, z: -24, yaw: 0 },
    views: VIEWS,
    env: { sigma: [0.24, 0.046, 0.022], scatter: [0.006, 0.11, 0.34], turb: 0.012, sun: 1.1 },
    ready,
  };
}
