import { simplex2 } from '../utils/noise';
// エリアの高さ場の置き換え（PR-3）。lab の `floor(lx, lz)` を世界の高さ場へ、重み（areaPlace.ts）で混ぜて差し込む。
// 登録が無ければ何もしない（既定）。layout.ts の heightAt / surfaceTopAt から呼ばれる（循環を避けるため layout は読み込まない）。
import { type AreaPlace, areaWeight, worldToLocal } from './areaPlace';

type Override = { place: AreaPlace; floor: (lx: number, lz: number) => number };
const overrides: Override[] = [];
export let areaHeightRevision = 0;

/** lab の床の高さ関数 floor(lx, lz)（エリアのローカル座標）を、そのエリアの箱と接続帯に差し込む */
export function registerAreaHeight(place: AreaPlace, floor: (lx: number, lz: number) => number): void {
  overrides.push({ place, floor });
  areaHeightRevision++;
}
/** 置いたエリアを外す（エリアを入れ替えるとき） */
export function unregisterAreaHeight(place: AreaPlace): void {
  const i = overrides.findIndex((o) => o.place === place);
  if (i >= 0) { overrides.splice(i, 1); areaHeightRevision++; }
}
export function clearAreaHeights(): void {
  overrides.length = 0;
  areaHeightRevision++;
}
export const hasAreaHeights = (): boolean => overrides.length > 0;

/** 今の地形 base を、登録されたエリアの床へ重みで混ぜた高さ */
export function blendAreaHeight(x: number, z: number, base: number): number {
  let h = base;
  for (let i = 0; i < overrides.length; i++) {
    const o = overrides[i];
    const w = areaWeight(o.place, x, z);
    if (w <= 0) continue;
    const d = o.floor(...worldToLocal(o.place, x, z)) - h;
    h += d * w;
    // 接続帯の段差が一直線の崖に見えないように、段差の大きい所ほど沢と岩棚を入れる（帯の両端では 0 なのでつながりは保つ）
    if (w < 1) {
      const a = Math.min(5, Math.abs(d) * 0.5) * 4 * w * (1 - w);
      if (a > 0.05) h += a * (simplex2(x * 0.09, z * 0.09) * 0.75 + simplex2(x * 0.27 + 5, z * 0.27) * 0.35);
    }
  }
  return h;
}

// ---- lab のエリアが自前の地面・景色を持つ箱（箱の中だけ。接続帯は今の地形が描く）
// Terrain の描画は箱の中を捨て（シェーダの uAreaBox）、景色の置き物（ScatterSet）は箱の中の分を作らない。
import * as THREE from 'three';
export const MAX_BOXES = 16;
/** (minX, minZ, maxX, maxZ)。使わない枠は 0 の箱＝何も捨てない */
export const areaBoxUniform = { value: Array.from({ length: MAX_BOXES }, () => new THREE.Vector4()) };
/** 縁の地面の色（rgb）と、寄せる強さ（a。0 なら寄せない。負は立体のエリア：地面の高さが合わない所があるので、まだらに混ぜない）。並びは areaBoxUniform と同じ */
export const areaEdgeUniform = { value: Array.from({ length: MAX_BOXES }, () => new THREE.Vector4()) };
const syncEdge = (): void => { for (let k = 0; k < MAX_BOXES; k++) { const p = boxPlace[k], e = p?.edge ?? [0, 0, 0]; if (p) areaEdgeUniform.value[k].set(e[0], e[1], e[2], (p.edge ? 1 : 0.001) * (p.kind === 'volume' ? -1 : 1)); else areaEdgeUniform.value[k].set(0, 0, 0, 0); } };
const boxes: THREE.Vector4[] = [];
const boxZone: string[] = [];
const boxPlace: AreaPlace[] = [];
/** 箱の中のゾーン（zoneAt が使う）。箱の外は null */
export function hostedZoneAt(x: number, z: number): string | null {
  for (let i = 0; i < boxes.length; i++) { const b = boxes[i]; if (x > b.x && x < b.z && z > b.y && z < b.w) return boxZone[i]; }
  return null;
}
export function addReplacedBox(place: AreaPlace): void {
  const b = new THREE.Vector4(place.cx - place.half, place.cz - place.half, place.cx + place.half, place.cz + place.half);
  boxes.push(b);
  boxZone.push(place.id);
  boxPlace.push(place);
  areaBoxUniform.value[boxes.length - 1].copy(b);
  syncEdge();
}
export function removeReplacedBox(place: AreaPlace): void {
  const i = boxPlace.indexOf(place);
  if (i < 0) return;
  boxes.splice(i, 1); boxZone.splice(i, 1); boxPlace.splice(i, 1);
  for (let k = 0; k < MAX_BOXES; k++) { if (boxes[k]) areaBoxUniform.value[k].copy(boxes[k]); else areaBoxUniform.value[k].set(0, 0, 0, 0); }
  syncEdge();
  areaHeightRevision++;
}
export function inReplacedBox(x: number, z: number): boolean {
  for (let i = 0; i < boxes.length; i++) { const b = boxes[i]; if (x > b.x && x < b.z && z > b.y && z < b.w) return true; }
  return false;
}
export const hasReplacedBoxes = (): boolean => boxes.length > 0;

/** 組み込み済みのエリアの「中にいる度合い」（ゲート用）。組み込んでいなければ null。洞窟はブルーホールの底の横穴から入るので、ブルーホールの中も「洞窟に入ってよい」に数える */
export function hostedGateWeight(area: string, x: number, z: number): number | null {
  let found = false, w = 0;
  for (const p of boxPlace) {
    if (p.id === area || (area === 'cave' && p.id === 'bluehole')) { found = true; w = Math.max(w, areaWeight(p, x, z)); }
  }
  return found ? w : null;
}
