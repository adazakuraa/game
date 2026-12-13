import * as THREE from 'three';
import { heightAt } from './layout';

/**
 * True "what is under me" height: terrain plus the actual triangles of solid scatter (rocks, coral heads,
 * bommies), found by a downward ray against the placed geometry. Used to set benthic animals onto rocks/coral
 * instead of floating at an estimated height.
 */
type Item = { geo: THREE.BufferGeometry; m: THREE.Matrix4; x: number; z: number; r: number; top: number; /** 埋まり判定（insideSolid）に使う、表示中の形（足元の判定 surfaceAt は軽い形 geo のまま） */ hi?: THREE.BufferGeometry };
const CELL = 6;
const grid = new Map<string, Item[]>();
const key = (ix: number, iz: number) => ix + ',' + iz;

export function addSurfaceItem(geo: THREE.BufferGeometry, m: THREE.Matrix4, x: number, z: number, r: number, top: number, hi?: THREE.BufferGeometry): void {
  const it: Item = { geo, m, x, z, r, top, hi };
  for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++)
    for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
      const k = key(ix, iz);
      let l = grid.get(k);
      if (!l) grid.set(k, (l = []));
      l.push(it);
    }
}

/** geo で登録した置き物の面を全部外す（景色を GLB に差し替えたとき、手続き生成の形の面を外して GLB の形で登録し直す） */
export function removeSurfaceItemsByGeo(geo: THREE.BufferGeometry): number {
  let n = 0;
  for (const [k, l] of grid) {
    const keep = l.filter((it) => it.geo !== geo);
    n += l.length - keep.length;
    if (keep.length) grid.set(k, keep); else grid.delete(k);
  }
  return n;
}

const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const probe = new THREE.Mesh(new THREE.BufferGeometry(), mat);
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
const origin = new THREE.Vector3();
const hits: THREE.Intersection[] = [];

/** Highest surface at (x, z): terrain or the top of any rock / coral head there. */
export function surfaceAt(x: number, z: number): number {
  let y = heightAt(x, z);
  const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!list) return y;
  for (const it of list) {
    if (it.top <= y || Math.hypot(x - it.x, z - it.z) > it.r) continue;
    probe.geometry = it.geo;
    probe.matrixWorld.copy(it.m);
    origin.set(x, it.top + 0.5, z);
    ray.set(origin, down);
    ray.far = it.top + 0.5 - y;
    hits.length = 0;
    probe.raycast(ray, hits);
    for (const h of hits) if (h.point.y > y) y = h.point.y;
  }
  return y;
}

/** 修正バッチ2 F2 (11): 小さな底生生物（ウニなど）の足元。中心と四隅（半径 r の 0.7 倍）の surfaceAt の最小値 */
export function surfaceFootAt(x: number, z: number, r = 0.25): number {
  const d = r * 0.7;
  return Math.min(surfaceAt(x, z), surfaceAt(x + d, z + d), surfaceAt(x - d, z + d), surfaceAt(x + d, z - d), surfaceAt(x - d, z - d));
}

/**
 * 修正バッチ4 F4-105 (105): 小さな底生生物（ウニ・ナマコ・ヒトデなど）が表面に沈まない足元の高さ。
 * 体の下の点（中心＋半径 r の輪、細長い体は向き yaw に沿って ±half の線）の surfaceAt の**最大値**。
 * （以前の surfaceFootAt は最小値で、斜面・岩の縁では中心と高い側が岩や地面にめり込んだ。高い側に合わせると
 *  低い側が少し浮くが、体の大きさ分（数 cm）で、めり込みよりずっと目立たない）
 */
export function surfaceRestAt(x: number, z: number, r = 0.25, yaw?: number, half = 0): number {
  let y = surfaceAt(x, z);
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI * 2;
    y = Math.max(y, surfaceAt(x + Math.cos(t) * r, z + Math.sin(t) * r));
  }
  if (yaw !== undefined) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const t of [-1, -0.5, 0.5, 1]) y = Math.max(y, surfaceAt(x + fx * half * t, z + fz * half * t));
  }
  return y;
}

/** 登録した置き物（岩・サンゴ）の中に点 (x,y,z) が入っているか。+Y と +X の 2 本の光線で、置き物の三角形との交差数がどちらも奇数なら「中」（開いた形では誤判定がありうる）。埋まった生き物を空いた足元へ寄せ直すのに使う */
const _inv = new THREE.Matrix4(), _lp = new THREE.Vector3();
const bbCache = new WeakMap<THREE.BufferGeometry, THREE.Box3>();
export function insideSolid(x: number, y: number, z: number): boolean {
  const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!list) return false;
  for (const it of list) {
    if (y > it.top || Math.hypot(x - it.x, z - it.z) > it.r) continue;
    const geo = it.hi ?? it.geo, idx = geo.index?.array, pos = geo.attributes.position?.array as ArrayLike<number> | undefined;
    if (!idx || !pos) continue;
    let bb = bbCache.get(geo);
    if (!bb) { geo.computeBoundingBox(); bb = geo.boundingBox!; bbCache.set(geo, bb); }
    _lp.set(x, y, z).applyMatrix4(_inv.copy(it.m).invert());
    if (_lp.x < bb.min.x || _lp.x > bb.max.x || _lp.y < bb.min.y || _lp.y > bb.max.y || _lp.z < bb.min.z || _lp.z > bb.max.z) continue;
    const px = _lp.x, py = _lp.y, pz = _lp.z;
    let nY = 0, nX = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      // +Y：XZ に射影した三角形に (px,pz) が入り、その高さが py より上
      let d = (pos[b + 2] - pos[c + 2]) * (pos[a] - pos[c]) + (pos[c] - pos[b]) * (pos[a + 2] - pos[c + 2]);
      if (Math.abs(d) > 1e-12) {
        const u = ((pos[b + 2] - pos[c + 2]) * (px - pos[c]) + (pos[c] - pos[b]) * (pz - pos[c + 2])) / d;
        const v = ((pos[c + 2] - pos[a + 2]) * (px - pos[c]) + (pos[a] - pos[c]) * (pz - pos[c + 2])) / d;
        const w = 1 - u - v;
        if (u >= 0 && v >= 0 && w >= 0 && u * pos[a + 1] + v * pos[b + 1] + w * pos[c + 1] > py) nY++;
      }
      // +X：YZ に射影
      d = (pos[b + 2] - pos[c + 2]) * (pos[a + 1] - pos[c + 1]) + (pos[c + 1] - pos[b + 1]) * (pos[a + 2] - pos[c + 2]);
      if (Math.abs(d) > 1e-12) {
        const u = ((pos[b + 2] - pos[c + 2]) * (py - pos[c + 1]) + (pos[c + 1] - pos[b + 1]) * (pz - pos[c + 2])) / d;
        const v = ((pos[c + 2] - pos[a + 2]) * (py - pos[c + 1]) + (pos[a + 1] - pos[c + 1]) * (pz - pos[c + 2])) / d;
        const w = 1 - u - v;
        if (u >= 0 && v >= 0 && w >= 0 && u * pos[a] + v * pos[b] + w * pos[c] > px) nX++;
      }
    }
    if (nY % 2 === 1 && nX % 2 === 1) return true;
  }
  return false;
}
