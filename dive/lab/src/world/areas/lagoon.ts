// 浅瀬ラグーン。非常に浅く（2〜4 m）透明で、白砂に砂紋（波長 1.5〜2.5 m・高さ 数 cm の起伏を地形に、細かい砂紋を法線に）、
// 短い帯状の葉の海草（パッチ状）、砂にめり込んだ小さな岩とサンゴ片、ナマコ、藻（岩に少量）。
// 参考写真は scratchpad の ref-lagoon（リュウキュウスガモ・ウミヒルモ・クロナマコ・ニセクロナマコ・トラフナマコ・ハネジナマコ）。
import * as THREE from 'three';
import { fbm, rng } from '../noise';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../../water/optics';
import type { Area, AreaCtx } from '../area';
import { CoralKind, Field, Spot, buildCoralStock, buildSand } from './reef-common';
import { buildSeagrass } from './seagrass';

const SIZE = 160;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 砂の基本の高さ：浅い砂地、ゆるい起伏、水路 */
function baseGround(x: number, z: number): number {
  const chan = Math.exp(-Math.pow((x - 18 * Math.sin(z * 0.03) - 5) / 7, 2)) * 1.0;
  return -3.0 - 0.8 * (0.5 + 0.5 * Math.sin(z * 0.012 + 1)) - chan
    + fbm(x * 0.025, z * 0.025, 4, 3) * 0.9 + fbm(x * 0.1, z * 0.1, 3, 9) * 0.25;
}

/** 砂紋：場所で向きと間隔と強さが変わる（波長 1〜1.4 m、高さ 0〜4 cm）。非対称。大きな緩い起伏は baseGround 側 */
function ripple(x: number, z: number): number {
  // 向きの違う 2 組の波を、場所ごとの強さで混ぜる。強い所・消える所・枝分かれする所ができ、端から端まで同じ縞にはならない
  const w1 = fbm(x * 0.05, z * 0.05, 3, 7) * 9 + fbm(x * 0.16 + 4, z * 0.16, 3, 27) * 6.5, w2 = fbm(x * 0.06 + 9, z * 0.06, 3, 37) * 9 + fbm(x * 0.19, z * 0.19 + 8, 3, 47) * 6;
  const p1 = ((x * 0.83 + z * 0.56) / 1.35) * 6.2832 + w1, p2 = ((x * 0.42 + z * 0.91) / 0.95) * 6.2832 + w2;
  const m = sm(-0.18, 0.18, fbm(x * 0.045 - 6, z * 0.045 + 2, 3, 57));
  const amp = 0.022 * sm(-0.12, 0.35, fbm(x * 0.035, z * 0.035, 3, 2) + 0.35 * fbm(x * 0.2, z * 0.2, 2, 67));
  const wave = (ph: number) => Math.sin(ph) + 0.25 * Math.sin(2 * ph + 1);
  return amp * (wave(p1) * (1 - m) + wave(p2) * m * 0.8);
}

type Blob = { x: number; z: number; rx: number; rz: number; cs: number; sn: number; h: number; seed: number };

/** ナマコの体：断面が楕円の平たい胴（腹は平ら）、ゆるいカーブ、口側が細い。kind 0 クロナマコ（黒に砂）／1 トラフナマコ（淡色に輪の斑）／2 ハネジナマコ（黒に突起の列）。長さ 1、下面 y≈0 */
function buildCukeGeo(kind: number, seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const ns = 30, nr = 18;
  const R0 = [0.2, 0.19, 0.17][kind];
  const bend = (R() - 0.5) * 0.5, ph = R() * 6, asym = 0.85 + R() * 0.3;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const sand = new THREE.Color(0.62, 0.56, 0.43), c = new THREE.Color();
  for (let i = 0; i <= ns; i++) {
    const u = i / ns; // u=0 が口側
    const prof = Math.pow(Math.sin(Math.PI * (0.01 + 0.98 * u)), 0.5) * (0.6 + 0.4 * sm(0, 0.45, u)) * (1 + 0.1 * Math.sin(u * 5 + ph) + 0.05 * Math.sin(u * 13 + ph * 2));
    const cz = bend * Math.sin(u * 3.4 + ph) * 0.6, cx = u - 0.5;
    const lift = Math.pow(1 - u, 3) * 0.3; // 口側は少し上を向く
    for (let j = 0; j < nr; j++) {
      const phi = (j / nr) * Math.PI * 2;
      const a = R0 * 1.3 * prof * (1 + 0.1 * Math.sin(phi * 2 + ph + u * 4)), b = R0 * 0.9 * prof;
      const sy = Math.sin(phi);
      let y = sy * b, z = Math.cos(phi) * a * (j % 2 ? asym : 1);
      if (sy < 0) y *= 0.3;
      const wart = R();
      let bump = 1 + 0.035 * (wart - 0.5) * 2 + 0.03 * fbm(u * 30 + ph, phi * 3, 2, 2);
      if (kind === 2 && wart > 0.8 && sy > -0.1) bump += 0.1; // いぼ（突起）
      pos.push(cx, y * bump + R0 * 0.28 + lift * R0, z * bump + cz);
      const up = Math.max(0, sy);
      const n1 = fbm(u * 14 + ph, phi * 2.5, 2, 3);
      if (kind === 0) c.setRGB(0.1, 0.06, 0.04);                 // 黒茶
      else if (kind === 1) { c.setRGB(0.24, 0.16, 0.08); if (n1 > 0.15 && up > 0.3) c.setRGB(0.15, 0.1, 0.05); } // 暗いオリーブ褐
      else { c.setRGB(0.5, 0.4, 0.28); if (n1 > 0.1 && up > 0.3) c.setRGB(0.22, 0.15, 0.09); } // 砂色に褐斑
      if (kind === 2 && wart > 0.8) c.setRGB(0.12, 0.09, 0.06);
      c.lerp(sand, Math.min(0.9, (1 - up) * 0.75 + 0.2 * Math.max(0, n1 + 0.3) * (1 - up * 0.5)));
      c.multiplyScalar(0.85 + 0.25 * wart);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) {
    const a0 = i * nr + j, a1 = i * nr + (j + 1) % nr, b0 = a0 + nr, b1 = a1 + nr;
    idx.push(a0, b0, a1, a1, b0, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildLagoonArea(ctx: AreaCtx): Area {
  const R = rng(77);
  const group = new THREE.Group();

  // ---- 砂に半ば埋まった岩・サンゴ片（高さ場の一部。境界は砂紋で埋まる）
  const blobs: Blob[] = [];
  const addBlob = (x: number, z: number, rx: number, rz: number, hh: number) => {
    const top = Math.max(0.25, -baseGround(x, z) - 1.6);
    const ang = R() * 3.1416;
    blobs.push({ x, z, rx, rz, cs: Math.cos(ang), sn: Math.sin(ang), h: Math.min(hh, top), seed: R() * 100 });
  };
  for (let i = 0; i < 22; i++) {
    const cx = (R() - 0.5) * 130, cz = (R() - 0.5) * 130;
    addBlob(cx, cz, 1.0 + R() * 2.0, 0.8 + R() * 1.6, 0.35 + R() * 0.6);
    const n = 3 + Math.floor(R() * 7);
    for (let j = 0; j < n; j++) { const a = R() * 6.28, d = 1.2 + R() * 3.5, s = 0.25 + R() * R() * 0.8; addBlob(cx + Math.cos(a) * d, cz + Math.sin(a) * d, s * (1 + R() * 0.5), s, 0.12 + R() * 0.35); }
  }
  for (let i = 0; i < 60; i++) { const s = 0.2 + R() * 0.35; addBlob((R() - 0.5) * 140, (R() - 0.5) * 140, s, s, 0.08 + R() * 0.15); }
  const CELL = 8, GN = Math.ceil(SIZE / CELL) + 1;
  const grid: Blob[][] = Array.from({ length: GN * GN }, () => []);
  for (const b of blobs) {
    const ext = Math.max(b.rx, b.rz) * 1.6 + 0.5;
    for (let gx = Math.floor((b.x - ext + SIZE / 2) / CELL); gx <= Math.floor((b.x + ext + SIZE / 2) / CELL); gx++)
      for (let gz = Math.floor((b.z - ext + SIZE / 2) / CELL); gz <= Math.floor((b.z + ext + SIZE / 2) / CELL); gz++)
        if (gx >= 0 && gz >= 0 && gx < GN && gz < GN) grid[gz * GN + gx].push(b);
  }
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
      h += b.h * 0.2 * Math.max(0, fbm(x * 1.7, z * 1.7 + b.seed, 3, 13)) * (1 - q);
      sum += h * h * h;
    }
    return sum > 0 ? Math.cbrt(sum) : 0;
  };
  const massAt = (x: number, z: number) => Math.min(1, massHeight(x, z) / 0.5);
  // 地面＝砂（砂紋は岩の近くで消える＝砂紋が岩の根元を埋める）＋塊
  const ground = (x: number, z: number): number => {
    const m = massHeight(x, z);
    return baseGround(x, z) + ripple(x, z) * (1 - Math.min(1, m / 0.25)) + m;
  };
  const field = new Field(SIZE, ground, 0.25);


  // サンゴを置ける面（塊の表面）
  const spots: Spot[] = [];
  for (let t = 0; t < 40000; t++) {
    const b = blobs[Math.floor(R() * blobs.length)];
    const x = b.x + (R() - 0.5) * b.rx * 3, z = b.z + (R() - 0.5) * b.rz * 3;
    if (Math.abs(x) > 74 || Math.abs(z) > 74) continue;
    const m = massHeight(x, z);
    if (m < 0.06 || R() > Math.min(1, m / 0.3)) continue;
    const e = 0.2, gy = ground(x, z);
    const n = new THREE.Vector3(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize();
    spots.push({ p: new THREE.Vector3(x, gy, z), n, s: b.rx });
  }

  // ---- 海草：広い群落（写真 ref-lagoon/NOTES.md）。縁は砂 → ウミヒルモ → まばらで短い株 → 密な茂み、と少しずつ変わる。岩の上と水路には生えない
  const bed = (x: number, z: number) => {
    const chan = Math.exp(-Math.pow((x - 18 * Math.sin(z * 0.03) - 5) / 8, 2));
    return fbm(x * 0.022 + 18, z * 0.022 + 90, 3, 31) + 0.16 * fbm(x * 0.11 + 9, z * 0.11 + 4, 3, 19) + 0.07 * fbm(x * 0.5, z * 0.5, 2, 29) - chan * 0.3;
  };
  const meadow = (x: number, z: number) => {
    const b = bed(x, z);
    if (b < -0.06) return 0;
    const hole = 1 - 0.9 * sm(0.16, 0.36, fbm(x * 0.09 + 21, z * 0.09 - 8, 3, 43)); // 中の砂の抜け（縁はなめらか）
    return Math.pow(sm(-0.06, 0.12, b), 1.6) * hole * (1 - sm(0.01, 0.08, massHeight(x, z)));
  };
  group.add(buildSand(field, [], { bright: 0.8, rubble: 0.6, ripple: 1.1, film: 0.1 }, massAt, (x, z) => Math.pow(meadow(x, z), 0.6)));
  const push = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const grass = buildSeagrass({ size: SIZE, mobile: ctx.mobile, seed: 21, density: meadow, ground: (x, z) => field.floor(x, z), push });
  group.add(grass.group);

  // ---- ウミヒルモ（写真 #57・#72〜#75・#87・#89：白砂に楕円の小葉が対で立つ。被度 10〜40%、5〜15 cm 間隔、絨毯にならない）
  {
    const leaf = new THREE.CircleGeometry(0.5, 7); leaf.scale(0.55, 1, 1); leaf.translate(0, 0.5, 0);
    const mk = (tilt: number, yaw: number) => { const g = leaf.clone(); g.rotateX(tilt); g.rotateY(yaw); g.translate(0, 0.004, 0); return g; };
    const pair = mergeGeometries([mk(-0.55, 0.0), mk(-0.5, Math.PI + 0.3)]);
    const hal = (x: number, z: number) => {
      if (massHeight(x, z) > 0.02) return 0;
      // 群落の縁の外側に沿って帯のように生える（砂地全体に点々と散らさない）
      const b = bed(x, z) + 0.12 * fbm(x * 0.3, z * 0.3 + 3, 2, 17);
      return sm(-0.2, -0.05, b) * (1 - sm(0.0, 0.12, b)) * sm(-0.15, 0.2, fbm(x * 0.07 + 11, z * 0.07 - 5, 3, 41));
    };
    const N = 26000, hm = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
    underwater(hm, {}, 'halophila');
    const inst = new THREE.InstancedMesh(pair, hm, N);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    let k = 0, guard = 0;
    while (k < N && guard++ < N * 40) {
      const x = (R() - 0.5) * SIZE * 0.9, z = (R() - 0.5) * SIZE * 0.9;
      if (R() > hal(x, z)) continue;
      const s = 0.04 * (0.7 + R() * 0.9);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28); S.set(s, s, s); P.set(x, field.floor(x, z) - 0.003, z);
      M.compose(P, Q, S); inst.setMatrixAt(k, M);
      const t = R(); C.setRGB(0.2 + 0.2 * t, 0.26 + 0.08 * (1 - t), 0.1 + 0.04 * t); // 黄緑〜赤褐色
      inst.setColorAt(k, C); k++;
    }
    inst.count = k; inst.frustumCulled = false; inst.castShadow = false;
    group.add(inst);
  }

  // ---- ナマコ：小さな群れ。砂に少し埋まり、地面の傾きに沿う。つや消し
  const cukeGeos = [0, 1, 2].flatMap((k) => [buildCukeGeo(k, 100 + k), buildCukeGeo(k, 200 + k)]);
  const cukeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1.0, metalness: 0, side: THREE.DoubleSide });
  underwater(cukeMat, {}, 'cuke');
  const cukeLists: { M: THREE.Matrix4 }[][] = cukeGeos.map(() => []);
  let cukeAt = { x: 0, z: 0 };
  {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    for (let gI = 0; gI < 10; gI++) {
      const gx = (R() - 0.5) * 120, gz = (R() - 0.5) * 120;
      const kind = [0, 1, 0, 2, 1][gI % 5];
      const n = 2 + Math.floor(R() * 3);
      for (let j = 0; j < n; j++) {
        const x = gx + (R() - 0.5) * 4, z = gz + (R() - 0.5) * 4;
        if (massHeight(x, z) > 0.04) continue;
        const s = 0.3 + R() * 0.2, y = field.floor(x, z);
        const e = 0.3, nv = new THREE.Vector3(field.floor(x - e, z) - field.floor(x + e, z), 2 * e, field.floor(x, z - e) - field.floor(x, z + e)).normalize();
        Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nv).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28));
        S.set(s, s * (0.9 + R() * 0.2), s);
        P.set(x, y + 0.03, z);
        M.compose(P, Q, S);
        cukeLists[kind * 2 + Math.floor(R() * 2)].push({ M: M.clone() });
        if (!cukeAt.x) cukeAt = { x, z };
      }
    }
  }
  cukeGeos.forEach((geo, i) => {
    const list = cukeLists[i];
    if (!list.length) return;
    const inst = new THREE.InstancedMesh(geo, cukeMat, list.length);
    list.forEach((q, k) => inst.setMatrixAt(k, q.M));
    inst.castShadow = false; inst.receiveShadow = true; inst.frustumCulled = false;
    group.add(inst);
  });

  // ---- 巻貝（少し）
  {
    const shell = new THREE.ConeGeometry(0.5, 1.3, 9, 1); shell.translate(0, 0.45, 0); shell.rotateZ(Math.PI / 2.4);
    const mat = new THREE.MeshStandardMaterial({ color: 0xcdb98f, roughness: 0.8 });
    underwater(mat, {}, 'critter');
    const n = 35, inst = new THREE.InstancedMesh(shell, mat, n);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    let k = 0;
    for (let i = 0; i < n * 2 && k < n; i++) {
      const x = (R() - 0.5) * 130, z = (R() - 0.5) * 130;
      if (massHeight(x, z) > 0.1) continue;
      const s = 0.07 + R() * 0.07;
      Q.setFromEuler(new THREE.Euler((R() - 0.5) * 0.6, R() * 6.28, 0)); S.set(s, s, s); P.set(x, field.floor(x, z) + s * 0.05, z);
      M.compose(P, Q, S); inst.setMatrixAt(k++, M);
    }
    inst.count = k;
    group.add(inst);
  }

  // ---- 岩の上のサンゴ片と藻（少量）
  const kinds: CoralKind[] = [
    { names: [], branching: 4, algae: true, h: [0.12, 0.28], wide: 1.0, count: 700, onRock: 1, clump: 4 },
    { names: [], branching: 2, algae: true, h: [0.3, 0.5], wide: 0.8, count: 60, onRock: 1, clump: 3 }, // ホンダワラ風の小群
    { names: [], branching: 3, h: [0.15, 0.4], wide: 1.5, count: 140, onRock: 1, clump: 5 },
    { names: [], branching: 5, cauli: true, h: [0.1, 0.22], wide: 1.0, count: 200, onRock: 1, clump: 5 },
    { names: [], branching: 5, table: true, h: [0.06, 0.2], wide: 1.0, count: 50, onRock: 1 },
  ];

  // ---- 見どころ
  const findMeadow = (px: number, pz: number, want: number) => {
    let best = { x: px, z: pz }, bd = 1e9;
    for (let x = -60; x <= 60; x += 3) for (let z = -60; z <= 60; z += 3) {
      const d = meadow(x, z);
      const ok = want > 0 ? d > 0.5 : d < 0.02 && massHeight(x, z) < 0.01;
      if (ok && Math.hypot(x - px, z - pz) < bd) { bd = Math.hypot(x - px, z - pz); best = { x, z }; }
    }
    return best;
  };
  const face = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);
  const g0 = findMeadow(-10, -20, 1), g1 = findMeadow(25, 20, 1);
  const open0 = findMeadow(g0.x, g0.z - 8, 0);
  const rk = blobs[0], rk2 = blobs[Math.floor(blobs.length / 2)];
  const views = [
    { name: '白砂と海草のパッチ', x: open0.x, z: open0.z, yaw: face(open0, g0), pitch: -0.2, dy: 0.7 },
    { name: '海草の中', x: g1.x, z: g1.z - 2, yaw: 0.3, pitch: -0.3, dy: 0.5 },
    { name: '砂紋と岩', x: rk.x - 4, z: rk.z - 4, yaw: Math.atan2(4, 4), pitch: -0.22, dy: 0.9 },
    { name: '砂紋（低い視点）', x: -20, z: -45, yaw: 0.9, pitch: -0.08, dy: 0.35 },
    { name: 'ナマコ', x: cukeAt.x - 0.6, z: cukeAt.z - 0.6, yaw: Math.atan2(0.6, 0.6), pitch: -0.4, dy: 0.45 },
    { name: '岩のまわりの藻', x: rk2.x - 3, z: rk2.z - 3, yaw: Math.atan2(3, 3), pitch: -0.3, dy: 0.7 },
  ].map((v) => ({ name: v.name, x: v.x, y: Math.min(-0.8, field.floor(v.x, v.z) + v.dy), z: v.z, yaw: v.yaw, pitch: v.pitch }));

  const ready = buildCoralStock({
    base: ctx.floraBase, mobile: ctx.mobile, kinds, rockSpots: spots, seed: 5,
    floor: (x, z) => field.floor(x, z), near: views, nearR: 10,
    groundPick: () => {
      const b = blobs[Math.floor(R() * blobs.length)];
      const a = R() * 6.28, d = Math.max(b.rx, b.rz) * (1.1 + R() * 0.7);
      return { x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d };
    },
  }).then((g) => { group.add(g); }).catch((e) => console.error('lagoon coral fail', e));

  return {
    id: 'lagoon', name: '浅瀬ラグーン', sub: '砂地と海草', group, half: 75,
    floor: (x, z) => field.floor(x, z),
    rocks: blobs.filter((b) => b.rx > 1).map((b) => ({ x: b.x, z: b.z, r: Math.max(b.rx, b.rz) })),
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views, grass: grass.group, push,
    env: { sigma: [0.18, 0.04, 0.02], scatter: [0.04, 0.34, 0.45], turb: 0.01, sun: 1.05, hemi: 1.0, hemiColors: [0xc0ecff, 0xe0d6b0] },
    update: (t, _dt, cam) => grass.update(t, cam),
    ready,
  };
}
