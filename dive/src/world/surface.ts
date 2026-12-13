import * as THREE from 'three';
import { heightAt } from './layout';

/**
 * True "what is under me" height: terrain plus the actual triangles of solid scatter (rocks, coral heads,
 * bommies), found by a downward ray against the placed geometry. Used to set benthic animals onto rocks/coral
 * instead of floating at an estimated height.
 */
type Item = { geo: THREE.BufferGeometry; m: THREE.Matrix4; x: number; z: number; r: number; top: number };
const CELL = 6;
const grid = new Map<string, Item[]>();
const key = (ix: number, iz: number) => ix + ',' + iz;

export function addSurfaceItem(geo: THREE.BufferGeometry, m: THREE.Matrix4, x: number, z: number, r: number, top: number): void {
  const it: Item = { geo, m, x, z, r, top };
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
