// 浅瀬ラグーン。非常に浅く（2〜4 m）透明で、白砂に砂紋（波長 1.5〜2.5 m・高さ 数 cm の起伏を地形に、細かい砂紋を法線に）、
// 短い帯状の葉の海草（パッチ状）、砂にめり込んだ小さな岩とサンゴ片、ナマコ、藻（岩に少量）。
// 参考写真は scratchpad の ref-lagoon（リュウキュウスガモ・ウミヒルモ・クロナマコ・ニセクロナマコ・トラフナマコ・ハネジナマコ）。
import * as THREE from 'three';
import { fbm, rng } from '../noise';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../../water/optics';
import type { Area, AreaCtx } from '../area';
import { CoralKind, Field, Spot, buildCoralStock, buildMeadow, buildSand } from './reef-common';

const SIZE = 160;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 砂の基本の高さ：浅い砂地、ゆるい起伏、水路 */
function baseGround(x: number, z: number): number {
  const chan = Math.exp(-Math.pow((x - 18 * Math.sin(z * 0.03) - 5) / 7, 2)) * 1.0;
  return -3.0 - 0.8 * (0.5 + 0.5 * Math.sin(z * 0.012 + 1)) - chan
    + fbm(x * 0.025, z * 0.025, 4, 3) * 0.9 + fbm(x * 0.1, z * 0.1, 3, 9) * 0.25;
}

/** 砂紋：場所で向きと間隔が変わる（波長 1.5〜2.5 m、高さ 3〜5 cm）。非対称。大きな緩い起伏は baseGround 側 */
function ripple(x: number, z: number): number {
  const th = 0.5 + fbm(x * 0.008 + 3, z * 0.008, 2, 4) * 2.4;
  const lam = 1.6 + (fbm(x * 0.02, z * 0.02, 2, 5) + 0.6) * 0.9;
  const ph = ((x * Math.cos(th) + z * Math.sin(th)) / lam) * 6.2832 + fbm(x * 0.05, z * 0.05, 3, 7) * 5;
  const amp = 0.045 * Math.min(1, Math.max(0.15, 0.5 + fbm(x * 0.03, z * 0.03, 2, 2) * 2));
  return amp * (Math.sin(ph) + 0.25 * Math.sin(2 * ph + 1));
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

  group.add(buildSand(field, [], { bright: 0.8, rubble: 0.6, ripple: 1.8, film: 0.1 }, massAt));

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

  // ---- 海草（写真 ref-lagoon/NOTES.md 第2回に基づく）：密な絨毯（葉が一面を覆い、境は不規則、中に砂の抜け）。縁だけ疎な房（#104・#105）。岩の上と水路には生えない
  const meadow = (x: number, z: number) => {
    const big = fbm(x * 0.022 + 5, z * 0.022 - 3, 3, 31);
    const hole = fbm(x * 0.11 + 9, z * 0.11 + 4, 3, 19);
    const chan = Math.exp(-Math.pow((x - 18 * Math.sin(z * 0.03) - 5) / 8, 2));
    if (massHeight(x, z) > 0.02) return 0;
    const carpet = sm(0.3, 0.35, big) * (1 - sm(0.12, 0.3, hole)) * (0.8 + 0.3 * sm(-0.3, 0.3, fbm(x * 0.7 + 2, z * 0.7 - 7, 2, 7)));
    const fringe = 0.14 * sm(0.04, 0.16, big) * (1 - sm(0.3, 0.35, big)) * sm(-0.1, 0.2, fbm(x * 0.35, z * 0.35 + 6, 2, 23)); // 絨毯の縁の疎な房
    return Math.min(1, carpet + fringe) * (1 - chan * 0.85);
  };
  const push = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const flow = { value: 0 };
  const grass = buildMeadow({
    size: SIZE, mobile: ctx.mobile, seed: 21, blades: 260000, tuft: [12, 18], seg: 3, spread: 0.3,
    density: meadow, ground: (x, z) => field.groundAt(x, z),
    length: [0.16, 0.34], halfWidth: [0.007, 0.012], lean: [0.3, 1.0], dirFix: 0.32,
    uniforms: { uPush: { value: push }, uFlow: flow },
    colors: [[0.2, 0.3, 0.11], [0.5, 0.46, 0.2]], // 先は枯れて褐色
  });
  group.add(grass);

  // ---- ウミヒルモ（写真 #57・#72〜#75・#87・#89：白砂に楕円の小葉が対で立つ。被度 10〜40%、5〜15 cm 間隔、絨毯にならない）
  {
    const leaf = new THREE.CircleGeometry(0.5, 7); leaf.scale(0.55, 1, 1); leaf.translate(0, 0.5, 0);
    const mk = (tilt: number, yaw: number) => { const g = leaf.clone(); g.rotateX(tilt); g.rotateY(yaw); g.translate(0, 0.004, 0); return g; };
    const pair = mergeGeometries([mk(-0.55, 0.0), mk(-0.5, Math.PI + 0.3)]);
    const hal = (x: number, z: number) => {
      if (massHeight(x, z) > 0.02 || meadow(x, z) > 0.03) return 0;
      return sm(-0.05, 0.25, fbm(x * 0.045 + 11, z * 0.045 - 5, 3, 41)) * (0.35 + 0.65 * sm(-0.2, 0.3, fbm(x * 0.6, z * 0.6 + 3, 2, 17)));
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
    views, grass, push,
    env: { sigma: [0.18, 0.04, 0.02], scatter: [0.04, 0.34, 0.45], turb: 0.01, sun: 1.05, hemi: 1.0, hemiColors: [0xc0ecff, 0xe0d6b0] },
    update: (t) => { flow.value = t; },
    ready,
  };
}
