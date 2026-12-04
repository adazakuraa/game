/**
 * M-2（依頼 109）：エイ・カレイ／ヒラメの固有の体 `buildBatoid(shape, spec, detail, size)`（旧 `models.ts` の `buildRay` を置き換え）。
 *  - 型 5 つ：トビエイ（突き出た丸い頭・とがって後ろへ反った翼・長い鞭の尾と棘）／マンタ（頭鰭 2 枚・前に広い口・とがった翼）／
 *    アカエイ型（丸い円盤・尾の棘と下の襞・背の小突起）／ガンギエイ（菱形・とがった吻・尾の小さな背びれ 2 つ）／カレイ・ヒラメ（縁を一周する背びれ・しりびれの膜・片側に寄った 2 つの目・尾びれ）。
 *  - 円盤は「輪郭（幅）× 高さの縦断面 × 断面の冪」の 1 つの格子（上面・下面）。尾・ひれ・頭鰭・棘・目は小さな部品。全部を 1 つのジオメトリにまとめる＝1 種 1 InstancedMesh。
 *  - 種の指定は `BATOID_SPEC`（id → `BatoidSpec`、`TURTLE_SPEC` と同じ形）。大きさ・翼幅・尾の長さは今までどおり `def.ray`（`RayShape`）。
 *  - UV は旧 `buildRay` と同じ割り当て（u＝z、v＝x の半幅×0.25＋0.25、上面は＋0.5）で、種ごとの塗り（`def.paint`）をそのまま使う。
 *  - 羽ばたき `aFlap`・尾の振り `aBend` も旧と同じ属性。新しい泳ぎの型・シェーダは足さない。
 * 三角形：体長 0.4m 未満 1,500／1.5m 未満 2,500／以上 4,500。L1 は 400 以下。
 */
import * as THREE from 'three';
import { finalize, setAttr, type RayShape } from './models';
import { pchip, clamp01 } from './bodykit';
import { buildEye, eyeNormal, swatchUV, EYE, LEGACY_A } from './eyes';
import type { Pts } from './bodykit';

export type BatoidType = 'eagle' | 'manta' | 'sting' | 'skate' | 'flat';
export type BatoidSpec = {
  type: BatoidType;
  /** 円盤の丸さ（アカエイ型。1＝既定、大きいほど円い） */
  round?: number;
  /** 頭が 2 つに分かれる（ウシバナトビエイ） */
  split?: boolean;
  /** カレイ・ヒラメの目の側（+1＝左向き、−1＝右向き） */
  eyeSide?: 1 | -1;
  /** 背の小突起の数（アカエイ型・ガンギエイ） */
  spines?: number;
  /** 尾の棘（アカエイ型・トビエイ） */
  barb?: boolean;
};

export const BATOID_SPEC: Record<string, BatoidSpec> = {
  stingray: { type: 'sting', spines: 3, barb: true },
  madaraei: { type: 'sting', round: 0.9, spines: 5, barb: true },
  yakkoei: { type: 'sting', round: 1.4, spines: 0, barb: true },
  manta: { type: 'manta' },
  madaratobiei: { type: 'eagle', barb: true },
  ushibanatobiei: { type: 'eagle', split: true, barb: true },
  batray: { type: 'eagle', barb: true },
  gangiei: { type: 'skate', spines: 3 },
  flounder: { type: 'flat', eyeSide: 1 },
  magarei: { type: 'flat', eyeSide: -1 },
};

/** 種の指定がなければ旧い形の旗から決める */
export function batoidSpecOf(id: string, s: RayShape): BatoidSpec {
  return BATOID_SPEC[id] ?? { type: s.flounder ? 'flat' : s.manta ? 'manta' : 'sting', eyeSide: 1, barb: !s.flounder && !s.manta };
}

// 型ごとの輪郭 [t（0＝尾 → 1＝鼻）, 半幅の割合] と高さ [t, 倍率]
const OUTLINE: Record<BatoidType, Pts> = {
  sting: [[0, 0.04], [0.1, 0.34], [0.28, 0.76], [0.48, 0.99], [0.6, 1], [0.76, 0.86], [0.9, 0.5], [0.97, 0.22], [1, 0.02]],
  eagle: [[0, 0.03], [0.14, 0.1], [0.32, 0.34], [0.48, 0.74], [0.58, 1], [0.64, 0.9], [0.7, 0.5], [0.76, 0.2], [0.83, 0.15], [0.92, 0.17], [0.98, 0.1], [1, 0.02]],
  manta: [[0, 0.03], [0.18, 0.1], [0.34, 0.3], [0.46, 0.64], [0.54, 0.97], [0.58, 1], [0.7, 0.78], [0.82, 0.5], [0.92, 0.36], [0.98, 0.26], [1, 0.1]],
  skate: [[0, 0.04], [0.14, 0.26], [0.34, 0.62], [0.52, 0.94], [0.6, 1], [0.76, 0.66], [0.9, 0.3], [0.97, 0.1], [1, 0.01]],
  flat: [[0, 0.16], [0.08, 0.42], [0.25, 0.86], [0.5, 1], [0.76, 0.86], [0.92, 0.52], [0.98, 0.26], [1, 0.05]],
};
const HEIGHT: Record<BatoidType, Pts> = {
  sting: [[0, 0.1], [0.12, 0.5], [0.4, 1], [0.7, 0.9], [0.92, 0.45], [1, 0]],
  eagle: [[0, 0.1], [0.2, 0.5], [0.5, 1], [0.66, 0.8], [0.8, 1.15], [0.94, 0.9], [1, 0]],
  manta: [[0, 0.1], [0.2, 0.5], [0.46, 1], [0.7, 0.85], [0.92, 0.5], [0.99, 0.18], [1, 0]],
  skate: [[0, 0.1], [0.14, 0.5], [0.42, 1], [0.72, 0.8], [0.94, 0.3], [1, 0]],
  flat: [[0, 0.1], [0.1, 0.6], [0.3, 1], [0.7, 1], [0.9, 0.8], [1, 0.12]],
};
/** 断面の冪（大きいほど中央が盛り上がり翼が薄い） */
const SECTION_P: Record<BatoidType, number> = { sting: 1.05, eagle: 1.7, manta: 1.5, skate: 1.1, flat: 0.6 };

type V3 = [number, number, number];

function tubeRings(rings: V3[][]): THREE.BufferGeometry {
  const n = rings[0].length;
  const pos: number[] = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  const idx: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + j, d = (i + 1) * n + ((j + 1) % n);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function tri(a: V3, b: V3, c: V3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
  g.setIndex([0, 1, 2]);
  g.computeVertexNormals();
  return g;
}

/** 平らな扇（x−z 面。中心 c から弧の点へ）。カレイの尾びれ */
function fan(c: V3, rim: V3[]): THREE.BufferGeometry {
  const pos: number[] = [...c];
  for (const p of rim) pos.push(...p);
  const idx: number[] = [];
  for (let i = 0; i < rim.length - 1; i++) idx.push(0, i + 1, i + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

type Tagged = THREE.BufferGeometry & { userData: { top?: boolean; eye?: boolean } };

export function buildBatoid(s: RayShape, spec: BatoidSpec, detail: 0 | 1 = 0, size = 1): { geo: THREE.BufferGeometry; xMax: number; zMin: number; zMax: number } {
  const T = spec.type;
  const halfW = s.span / 2;
  const small = size < 0.4, mid = size < 1.5;
  const NX = detail ? 8 : small ? 14 : mid ? 18 : 22;
  const NZ = detail ? 9 : small ? 18 : mid ? 22 : 26;
  const parts: Tagged[] = [];
  const add = (g: THREE.BufferGeometry, top: boolean, eye = false) => { g.userData = { top, eye }; parts.push(g as Tagged); return g; };

  // 輪郭：アカエイ型の「円さ」は輪郭を中央（t≈0.5）へ寄せて作る
  const outline = spec.round && T === 'sting' && spec.round !== 1
    ? pchip(OUTLINE.sting.map(([t, w]) => [t, Math.min(1, Math.pow(w, 1 / spec.round!))] as [number, number]))
    : pchip(OUTLINE[T]);
  const hgt = pchip(HEIGHT[T]);
  const P = SECTION_P[T];
  const flat = T === 'flat';
  const FIN = 0.7; // カレイ：体の幅の割合（それより外が縁のひれの膜）
  const prof = (au: number): number => {
    if (!flat) return Math.pow(Math.max(0, 1 - au * au), P);
    if (au < FIN) return Math.pow(1 - (au / FIN) ** 2, P);
    return 0.05 * (1 - (au - FIN) / (1 - FIN));
  };
  const thick = s.thick * (T === 'manta' ? 1.1 : 1);
  const topY = (t: number, u: number) => thick * hgt(t) * prof(Math.abs(u));
  const botY = (t: number, u: number) => -thick * (flat ? 0.12 : 0.35) * hgt(t) * prof(Math.abs(u));

  // 円盤（上面・下面）
  for (const top of [true, false]) {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= NZ; j++) {
      const t = j / NZ;
      const z = (t - 0.5) * s.len;
      const hw = outline(t) * halfW;
      for (let i = 0; i <= NX; i++) {
        const u = (i / NX) * 2 - 1;
        pos.push(u * hw, top ? topY(t, u) : botY(t, u), z);
      }
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + NX + 1;
      if (top) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, top);
  }

  // 尾（トビエイ・アカエイ・ガンギエイ・マンタ）。カレイは尾びれの扇
  const zTail0 = -s.len / 2;
  let tailL = 0.0001;
  if (!flat) {
    tailL = s.tail ?? (T === 'manta' ? s.len * 0.5 : s.len * 0.3);
    const r0 = s.len * (T === 'eagle' ? 0.022 : T === 'manta' ? 0.018 : T === 'skate' ? 0.03 : 0.03);
    const m = detail ? 4 : 6;
    const nr = detail ? 3 : 9;
    const y0 = thick * 0.15;
    const fx = T === 'sting' || T === 'skate' ? 1.5 : 1;
    const rings: V3[][] = [];
    const tailPos = (sT: number): V3 => [0, y0 - 0.004 * sT * s.len, zTail0 + s.len * 0.04 - sT * (tailL + s.len * 0.04)];
    const rAt = (sT: number) => r0 * Math.pow(1 - sT, T === 'eagle' ? 0.6 : 0.9) + s.len * 0.0025;
    for (let i = 0; i <= nr; i++) {
      const sT = i / nr;
      const [cx, cy, cz] = tailPos(sT);
      const r = rAt(sT);
      const ring: V3[] = [];
      for (let k = 0; k < m; k++) { const a = (k / m) * Math.PI * 2; ring.push([cx + Math.cos(a) * r * fx * (1 - 0.3 * sT), cy + Math.sin(a) * r * 0.75, cz]); }
      rings.push(ring);
    }
    add(tubeRings(rings), true);
    // 尾の棘（根元の少し先、上に乗る）
    if (spec.barb) {
      const sb = T === 'eagle' ? 0.1 : 0.3;
      const [bx, by, bz] = tailPos(sb);
      const bl = s.len * (T === 'eagle' ? 0.14 : 0.16);
      const c = new THREE.ConeGeometry(s.len * 0.009, bl, detail ? 3 : 4);
      c.rotateX(-Math.PI / 2 + 0.18);
      c.translate(bx, by + rAt(sb) * 0.8, bz - bl * 0.45);
      add(c, true);
    }
    // 背びれ・襞
    const finH = s.len * 0.07;
    if (T === 'eagle' || T === 'manta') {
      const a = tailPos(0.02), b = tailPos(0.2);
      add(tri([0, a[1] + rAt(0.02) * 0.6, a[2]], [0, a[1] + finH * (T === 'manta' ? 0.8 : 1), a[2] - (b[2] - a[2]) * -0.15], [0, b[1] + rAt(0.2) * 0.6, b[2]]), true);
    } else if (T === 'skate') {
      for (const [s0, s1] of [[0.5, 0.68], [0.74, 0.92]]) {
        const a = tailPos(s0), b = tailPos(s1);
        add(tri([0, a[1] + rAt(s0) * 0.6, a[2]], [0, a[1] + finH * 0.7, a[2] + (b[2] - a[2]) * 0.3], [0, b[1] + rAt(s1) * 0.6, b[2]]), true);
      }
    } else if (T === 'sting' && !detail) {
      // 尾の下の襞（棘の先から尾の先へ）
      const a = tailPos(0.35), b = tailPos(0.85);
      add(tri([0, a[1] - rAt(0.35) * 0.6, a[2]], [0, a[1] - finH * 0.55, (a[2] + b[2]) / 2], [0, b[1] - rAt(0.85) * 0.6, b[2]]), true);
    }
  } else {
    // 尾びれ：体の後ろの扇
    const L = s.len * 0.18;
    tailL = L;
    const w0 = outline(0) * halfW;
    const rim: V3[] = [];
    const nR = detail ? 4 : 7;
    for (let k = 0; k <= nR; k++) {
      const a = (k / nR - 0.5) * 2; // −1..1
      rim.push([a * halfW * 0.34, 0, zTail0 - L * (1 - 0.45 * a * a)]);
    }
    add(fan([0, 0, zTail0 + 0.02 * s.len], rim), true);
    void w0;
  }

  // 背の小突起
  if (!detail && spec.spines) {
    for (let k = 0; k < spec.spines; k++) {
      const t = 0.38 + (k / Math.max(1, spec.spines - 1 || 1)) * 0.3;
      const c = new THREE.ConeGeometry(s.len * 0.008, s.len * 0.035, 3);
      c.translate(0, topY(t, 0) + s.len * 0.012, (t - 0.5) * s.len);
      add(c, true);
    }
  }

  // 頭鰭（マンタ）：鼻の先から前へ伸びる 2 枚の巻いた板。ウシバナトビエイは鼻の下の 2 つの丸み
  if (T === 'manta') {
    for (const side of [-1, 1]) {
      const L = s.len * 0.26;
      const c = new THREE.ConeGeometry(s.len * 0.035, L, detail ? 3 : 5);
      c.scale(0.5, 1, 1);
      c.rotateX(Math.PI / 2 - 0.25);
      c.translate(side * s.span * 0.07, -thick * 0.1, s.len / 2 + L * 0.35);
      add(c, false);
    }
  }
  if (spec.split && !detail) {
    for (const side of [-1, 1]) {
      const e = new THREE.SphereGeometry(s.len * 0.07, 6, 4);
      e.scale(0.9, 0.6, 1);
      e.translate(side * s.span * 0.045, -thick * 0.15, s.len / 2 - s.len * 0.03);
      add(e, true);
    }
  }

  // 目（MF-E：形は life/eyes.ts）。以前の球と同じ中心・大きさ。角膜は画像の隅の目の見本（ray の塗り）へ、縁は体の色
  if (!detail) {
    const er = halfW * (flat ? 0.1 : 0.035);
    const a = LEGACY_A * er;
    const eye = (x: number, y: number, z: number, sd: number, out: number) => {
      const n = eyeNormal(sd, out);
      const ctr = new THREE.Vector3(x, y, z);
      for (const e of buildEye({ c: ctr.clone().addScaledVector(n, -EYE.bulge * a), n, f: new THREE.Vector3(0, 0, 1) }, { a, detail, small: true, uv: (da, db) => swatchUV(da, db, a) })) {
        add(e, true, !!e.userData.eye);
      }
    };
    if (flat) {
      // 片側に寄った 2 つの目（盛り上がる）。真上を向く
      const sd = spec.eyeSide ?? 1;
      for (const [xf, tt] of [[0.16, 0.88], [0.3, 0.8]] as const) {
        const x = sd * xf * halfW * outline(tt);
        eye(x, topY(tt, xf / 1) + er * 0.6, (tt - 0.5) * s.len, sd, 1);
      }
    } else if (T === 'eagle') {
      for (const sd of [-1, 1]) eye(sd * outline(0.9) * halfW * 0.92, topY(0.9, 0.9) + er * 0.5, (0.9 - 0.5) * s.len, sd, 0.5);
    } else if (T === 'manta') {
      for (const sd of [-1, 1]) eye(sd * outline(0.93) * halfW * 0.85, topY(0.93, 0.85) + er * 0.4, (0.93 - 0.5) * s.len, sd, 0.3);
    } else {
      for (const sd of [-1, 1]) eye(sd * 0.2 * halfW * outline(0.8) + sd * 0.0, topY(0.8, 0.2) + er * 0.5, (0.8 - 0.5) * s.len, sd, 0.8);
    }
  }

  // 範囲（UV と尾の振りの割り当て）
  const box = new THREE.Box3();
  for (const g of parts) { g.computeBoundingBox(); box.union(g.boundingBox!); }
  const xMax = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), halfW * 0.5);
  const zMin = box.min.z, zMax = box.max.z;
  for (const g of parts) {
    setAttr(g, 'aFlap', (x) => Math.pow(Math.min(1, Math.abs(x) / halfW), 1.5));
    setAttr(g, 'aBend', (_x, _y, z) => (z < zTail0 ? Math.min(1, (zTail0 - z) / tailL) : 0));
    if (g.userData.eye) setAttr(g, 'aFin', () => 2);
    const top = g.userData.top;
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = clamp01((p.getZ(i) - zMin) / (zMax - zMin));
      uv[i * 2 + 1] = clamp01((p.getX(i) / xMax) * 0.25 + 0.25 + (top ? 0.5 : 0));
    }
    if (!(g.userData.eye && g.attributes.uv)) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); // 角膜の UV は画像の隅の目の見本
  }
  return { geo: finalize(parts), xMax, zMin, zMax };
}
