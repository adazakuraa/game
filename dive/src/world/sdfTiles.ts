// 【lab から移植（PR-2）】dive/lab/src/world/sdf-tiles.ts と同じ式。符号付き距離場（SDF）をマーチングキューブで区画のメッシュにする。
// 符号付き距離場（SDF）をマーチングキューブでメッシュにする共通部。ブルーホールと水中洞窟の地形が使う。
// dropoff-terrain.ts の同名の処理を、距離場を引数に取る形に直したもの（ドロップオフ側は触らない）。
import * as THREE from 'three';
import { edgeTable as edgeTableT, triTable as triTableT } from 'three/examples/jsm/objects/MarchingCubes.js';

const edgeTable = edgeTableT as unknown as Int32Array;
const triTable = triTableT as unknown as Int32Array;
export type Sdf = (x: number, y: number, z: number) => number;

// ---------------------------------------------------------------- マーチングキューブ（疎）
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const EDGE = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];


/** 1 区画（size m 四方）を voxel で作る。y の範囲 [yLo, yHi] */
export function buildTile(sdf: Sdf, x0: number, z0: number, size: number, vs: number, yLo: number, yHi: number): THREE.BufferGeometry | null {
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

/** ある (x,z) の列の、固体の上面（床）と下面（天井になる庇の下）を上から探す */
export function scanColumn(sdf: Sdf, x: number, z: number, yTop = -2, yBot = -72, step = 0.5): { floors: number[]; roofs: number[] } {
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
