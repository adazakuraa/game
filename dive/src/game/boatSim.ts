/** S-5：ボートの物理（数値だけ。描画なし）。船首は (sin yaw, cos yaw) 向き。 */
export const BOAT = {
  /** 最高速 m/s（約 27 ノット） */
  top: 26,
  /** 停止からの加速 m/s² */
  accel: 8.0,
  /** スロットルなしの減速 m/s²（＋速度の 2 乗の抵抗） */
  drag: 0.6,
  dragSq: 0.004,
  /** 後進の最高速 */
  reverse: 6,
  /** 低速での旋回 rad/s（速いほど turnFast まで下がる） */
  turn: 1.8,
  turnFast: 1.15,
  /** 横滑りが消える速さ 1/s */
  slip: 4,
  /** 座礁する水深 m（SHORE_BLOCK.diver と同じ） */
  draft: 0.8,
  /** 船首・船尾までの距離（座礁・ゲートの判定の点） */
  bow: 5.5,
  stern: 5,
  /** 世界の端から押し戻す幅 m */
  edge: 30,
};

export type BoatState = { x: number; z: number; yaw: number; /** 前後の速さ m/s（前が正） */ v: number; /** 横滑り m/s（右が正） */ lat: number };
export type BoatInput = { throttle: number; steer: number };
export type BoatBlock = 'depth' | 'gate' | 'edge' | 'falls' | null;

export function newBoat(x: number, z: number, yaw: number): BoatState {
  return { x, z, yaw, v: 0, lat: 0 };
}

/**
 * 1 コマ進める。blocked(x, z) は「そこへは行けない」理由（浅い・ゲート・世界の端・滝）か null。
 * 船体の 3 点（船首・中心・船尾）がすべて通れる位置だけに動く。通れないときは速度の向きを消して止まる（滑って進める軸は進む）。
 * 戻り値：ぶつかった理由（なければ null）
 */
export function stepBoat(b: BoatState, inp: BoatInput, dt: number, blocked: (x: number, z: number) => BoatBlock, topScale = 1): BoatBlock {
  const top = BOAT.top * topScale;
  const accel = BOAT.accel * topScale; // 速さの設定（デバッグ）を上げると加速も上がる
  const th = Math.max(-1, Math.min(1, inp.throttle));
  // 推力：前へは加速、後ろは遅く。スロットルなしは惰性＋抵抗
  if (th > 0.05) b.v += accel * th * Math.max(0, 1 - Math.max(0, b.v) / top) * dt;
  else if (th < -0.05) b.v -= accel * 1.2 * -th * dt;
  const sgn = Math.sign(b.v);
  const dragA = (BOAT.drag * (Math.abs(th) > 0.05 ? 0.15 : 1) + BOAT.dragSq * b.v * b.v) * dt;
  b.v = Math.abs(b.v) <= dragA ? 0 : b.v - sgn * dragA;
  b.v = Math.max(-BOAT.reverse * topScale, Math.min(top * 1.6, b.v)); // 自動航行は top より速くてよい
  // 舵：速いほど効かない。止まっていると回れない
  const k = Math.min(1, Math.abs(b.v) / 1.2); // 低速でもすぐ向きが変わる
  const rate = (BOAT.turn + (BOAT.turnFast - BOAT.turn) * Math.min(1, Math.abs(b.v) / top)) * k;
  const dy = Math.max(-1, Math.min(1, inp.steer)) * rate * Math.sign(b.v || 1) * dt;
  b.yaw -= dy; // 右へ切ると yaw が減る（右手は (-cos, sin)）
  // 曲がるとき外側へ少し流れる → 横滑りは自然に消える
  b.lat += -Math.sign(b.v) * inp.steer * Math.min(1, Math.abs(b.v) / top) * 3.75 * dt;
  b.lat *= Math.exp(-BOAT.slip * dt);
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  const rx = -Math.cos(b.yaw), rz = Math.sin(b.yaw);
  const vx = fx * b.v + rx * b.lat, vz = fz * b.v + rz * b.lat;
  const ok = (x: number, z: number): BoatBlock => {
    // 進む向きの先頭の点と中心、反対側の端
    return blocked(x + fx * BOAT.bow, z + fz * BOAT.bow) ?? blocked(x, z) ?? blocked(x - fx * BOAT.stern, z - fz * BOAT.stern);
  };
  const nx = b.x + vx * dt, nz = b.z + vz * dt;
  let hit = ok(nx, nz);
  if (!hit) { b.x = nx; b.z = nz; return null; }
  // 滑る：片方の軸だけなら進める
  const tryX = !ok(nx, b.z), tryZ = !ok(b.x, nz);
  if (tryX) b.x = nx;
  else if (tryZ) b.z = nz;
  const into = Math.abs(b.v);
  b.v *= tryX || tryZ ? 0.5 : 0.1;
  if (into < 0.3) b.v = 0;
  b.lat *= 0.3;
  return hit;
}
