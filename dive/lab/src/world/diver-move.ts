// ダイバーの移動と当たり判定（main.ts と tools/narrow.mjs の検査が同じ関数を使う）。
//
// 昔の作り：床の高さ (x,z) と天井の高さ (x,z) だけで止めていた。狭い所では
//  1. 床 + 目の高さ（0.7 m）が 天井 - 0.35 m より上になり、床の補正と天井の補正が毎フレーム食い違って（先に床へ、次に天井へ）、
//     岩にめり込んだまま動けなくなる
//  2. 洞窟・ブルーホールでは「壁際（岩の中）は camY + 3 の高い床」を返す細工があり、狭い通路では毎フレームそれが当たって
//     3 m ずつ持ち上がり、天井に押さえつけられる（天井が無い場所では上へ飛び続ける）
// …が起きた。
//
// 今の作り：
//  - 距離場（solid）を持つエリア（洞窟・ブルーホール・ドロップオフ）は、半径 BODY.r の球と岩の距離場で当てる。
//    岩の外向きの法線へ押し出し、押し込む向きの速度を消す（＝壁に沿って滑る）。体が入る隙間（約 2×BODY.r 以上）なら通れ、
//    入らない隙間は手前で滑って止まる。ありえない所へ入りかけたら、その 1 歩を取り消す（めり込んだまま固まらない）。
//  - 高さ場だけのエリアは従来の床・天井で止めるが、床と天井の間が体より狭い所へは水平に入らない（入りかけたら取り消す。軸ごとに試して滑る）。
import * as THREE from 'three';
import type { Area } from './area';

export const BODY = {
  /** 球の半径（m）。直径 0.8 m の隙間まで通れる */
  r: 0.4,
  /** 床の上の目の高さ（高さ場のエリア） */
  eye: 0.7,
  /** 頭の上の余裕（高さ場のエリア） */
  head: 0.35,
  /** 水面の下の限界 */
  surfaceY: -0.35,
  /** 球の中心がここより岩に近づいたら、その歩を取り消す（少しの食い込みは許す＝狭い所を通れる） */
  minClear: 0.3,
};

const N = new THREE.Vector3();
const P0 = new THREE.Vector3();
const P1 = new THREE.Vector3();

function gradient(solid: NonNullable<Area['solid']>, p: THREE.Vector3, out: THREE.Vector3): number {
  const e = 0.07;
  const d = solid(p.x, p.y, p.z);
  const gx = solid(p.x + e, p.y, p.z) - solid(p.x - e, p.y, p.z);
  const gy = solid(p.x, p.y + e, p.z) - solid(p.x, p.y - e, p.z);
  const gz = solid(p.x, p.y, p.z + e) - solid(p.x, p.y, p.z - e);
  out.set(gx, gy, gz);
  const l = out.length();
  if (l < 1e-6) out.set(0, 1, 0); else out.multiplyScalar(1 / l);
  return d;
}

/** 距離場の岩から球を押し出す。戻り値：押し出しのあとの岩との距離 */
function resolveSolid(solid: NonNullable<Area['solid']>, p: THREE.Vector3, vel: THREE.Vector3): number {
  let d = 0;
  for (let it = 0; it < 6; it++) {
    d = gradient(solid, p, N);
    if (d >= BODY.r - 0.004) return d;
    p.addScaledVector(N, Math.min(BODY.r - d, 0.25));
    const vn = vel.dot(N);
    if (vn < 0) vel.addScaledVector(N, -vn);
  }
  return solid(p.x, p.y, p.z);
}

/** いまの位置が岩の中（またはめり込み）なら、外へ出す。出られなければ false */
export function unstick(area: Area, p: THREE.Vector3): boolean {
  const solid = area.solid;
  if (!solid) return true;
  const v = new THREE.Vector3();
  for (let k = 0; k < 40; k++) {
    const d = gradient(solid, p, N);
    if (d >= BODY.r - 0.02) return true;
    p.addScaledVector(N, Math.max(0.05, Math.min(BODY.r - d, 0.4)));
  }
  void v;
  return solid(p.x, p.y, p.z) >= BODY.minClear;
}

/** 距離場のエリアで 1 歩（dt）進める。pos・vel をその場で更新 */
function moveSolid(area: Area, pos: THREE.Vector3, vel: THREE.Vector3, dt: number) {
  const solid = area.solid!;
  const total = vel.length() * dt;
  const n = Math.max(1, Math.ceil(total / 0.12));
  const h = dt / n;
  const lim = area.half;
  for (let i = 0; i < n; i++) {
    P0.copy(pos);
    pos.addScaledVector(vel, h);
    pos.x = Math.max(-lim, Math.min(lim, pos.x));
    pos.z = Math.max(-lim, Math.min(lim, pos.z));
    if (pos.y > BODY.surfaceY) { pos.y = BODY.surfaceY; if (vel.y > 0) vel.y = 0; }
    const d = resolveSolid(solid, pos, vel);
    if (d < BODY.minClear || !Number.isFinite(d)) {
      // 入れない隙間：この歩を取り消し、押し込む向きの速度を消す
      pos.copy(P0);
      gradient(solid, pos, N);
      const vn = vel.dot(N);
      if (vn < 0) vel.addScaledVector(N, -vn);
      // 取り消した位置から、壁に沿う成分だけで進み直す
      P1.copy(pos).addScaledVector(vel, h);
      if (solid(P1.x, P1.y, P1.z) >= BODY.r * 0.9) pos.copy(P1);
    }
  }
}

/** 高さ場のエリアで 1 歩進める（従来の床・天井。狭い所へは入らない） */
function moveHeight(area: Area, pos: THREE.Vector3, vel: THREE.Vector3, dt: number) {
  const px = pos.x, pz = pos.z;
  const ceilAt = (x: number, z: number) => (area.ceiling ? area.ceiling(x, z) : 0) - BODY.head; // 水面（0）か、氷・アーチ・庇の下面
  const flAt = (x: number, z: number) => area.floor(x, z) + BODY.eye;
  // 床と天井（水面）の間の余裕。負なら体が入らない（浅すぎる所・低いくぐり）
  const gapAt = (x: number, z: number) => ceilAt(x, z) - flAt(x, z);
  const gap0 = gapAt(px, pz);
  pos.addScaledVector(vel, dt);
  const lim = area.half;
  pos.x = Math.max(-lim, Math.min(lim, pos.x));
  pos.z = Math.max(-lim, Math.min(lim, pos.z));
  // 岩は固い：横から当たったら（足元が急に 0.5 m 以上高くなる所）そこで止まり、岩に沿って滑る。
  // 体が入らない所（より狭くなる方向）、頭が庇・氷の縁に当たる所にも入らない（入りかけたら取り消し、軸ごとに試して滑る）
  const blocked = (x: number, z: number) => {
    if (pos.y < flAt(x, z) - 0.5) return true;
    const g = gapAt(x, z);
    if (g < 0 && g < gap0 - 0.001) return true;
    if (area.ceiling && area.ceiling(x, z) < -0.01 && pos.y > ceilAt(x, z) + 0.4) return true;
    return false;
  };
  if (blocked(pos.x, pos.z)) {
    if (!blocked(pos.x, pz)) { pos.z = pz; vel.z = 0; }
    else if (!blocked(px, pos.z)) { pos.x = px; vel.x = 0; }
    else { pos.x = px; pos.z = pz; vel.x = 0; vel.z = 0; }
  }
  // 床へは急にはね上げず、少しずつ寄せる（段差でカメラが瞬間移動しない）。頭の上は、庇・氷の縁へ入る時点で止める（上の blocked）ので、ここでは即座に押さえる
  const f = flAt(pos.x, pos.z), top = ceilAt(pos.x, pos.z);
  const rate = 6 * dt;
  if (pos.y < f) { pos.y = f - pos.y > 0.15 ? Math.min(f, pos.y + Math.max(rate, 0.15)) : f; vel.y = Math.max(0, vel.y); }
  if (pos.y > top) { pos.y = Math.max(top, f); vel.y = Math.min(0, vel.y); }
}

export function moveDiver(area: Area, pos: THREE.Vector3, vel: THREE.Vector3, dt: number) {
  if (area.solid) moveSolid(area, pos, vel, dt);
  else moveHeight(area, pos, vel, dt);
}
