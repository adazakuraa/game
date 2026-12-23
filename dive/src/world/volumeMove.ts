// 立体区画の中でのダイバーの当たり判定（lab の world/diver-move.ts の moveSolid と同じ考え：半径 BODY.r の球と距離場）。
// 区画の外は従来の「高さ場の床」で当てるので、ここでは false を返して何もしない。
import * as THREE from 'three';
import { patchAt } from './volumes';

export const BODY = {
  /** 球の半径（m）。直径 0.8 m の隙間まで通れる（lab と同じ） */
  r: 0.4,
  /** 球の中心がこれより岩に近いままなら、位置を取り消す代わりに上へ逃がす */
  minClear: 0.3,
};

const N = new THREE.Vector3();

function gradient(sdf: (x: number, y: number, z: number) => number, p: THREE.Vector3, out: THREE.Vector3): number {
  const e = 0.07;
  const d = sdf(p.x, p.y, p.z);
  out.set(
    sdf(p.x + e, p.y, p.z) - sdf(p.x - e, p.y, p.z),
    sdf(p.x, p.y + e, p.z) - sdf(p.x, p.y - e, p.z),
    sdf(p.x, p.y, p.z + e) - sdf(p.x, p.y, p.z - e),
  );
  const l = out.length();
  if (l < 1e-6) out.set(0, 1, 0); else out.multiplyScalar(1 / l);
  return d;
}

/**
 * 立体区画の中にいるなら、岩から球を押し出し（押し込む向きの速度を消す＝壁に沿って滑る）true を返す。
 * 区画の外、または縦の範囲の外なら false（呼び出し側が従来の床で当てる）。
 */
export function resolveVolume(p: THREE.Vector3, vel: THREE.Vector3): boolean {
  const patch = patchAt(p.x, p.z);
  if (!patch || p.y > patch.yHi || p.y < patch.yLo) return false;
  const sdf = patch.sdf;
  let d = 0;
  for (let it = 0; it < 6; it++) {
    d = gradient(sdf, p, N);
    if (d >= BODY.r - 0.004) return true;
    p.addScaledVector(N, Math.min(BODY.r - d, 0.25));
    const vn = vel.dot(N);
    if (vn < 0) vel.addScaledVector(N, -vn);
  }
  if (sdf(p.x, p.y, p.z) < BODY.minClear) {
    // 押し出しきれない（岩の中・細すぎる隙間）：床の上へ逃がす
    p.y = Math.max(p.y, patch.top(p.x, p.z) + 0.7);
    if (vel.y < 0) vel.y = 0;
  }
  return true;
}
