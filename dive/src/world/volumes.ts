// 立体の地形（庇・横穴・アーチ・洞窟のように、高さ場で表せない形）の登録所。エリア移植 PR-2。
// 通常版の地形の正本は高さ場 `heightAt` のまま。ここに登録した「立体区画（VolumePatch）」の範囲だけは、
//  ・heightAt / surfaceTopAt が区画の `top`（上から見た床）を返す（魚・景色・スポット・海図以外の既存の処理はそのまま動く）
//  ・Terrain は範囲の高さ場の区画を作らず、代わりに VolumeTerrain が距離場（SDF）のメッシュを置く
//  ・ダイバーは区画の中では距離場で当てる（庇の下・横穴をくぐれる。volumeMove.ts）
// このファイルは他の world ファイルを読み込まない（layout.ts から呼ばれるため、循環を避ける）。
import type * as THREE from 'three';

/** 符号付き距離（負が岩の中）。y は水面が 0・下が負 */
export type Sdf = (x: number, y: number, z: number) => number;

export type VolumePatch = {
  id: string;
  /** 範囲（x・z）。Terrain の区画（40 m）に揃えること：揃っていないと高さ場の区画が部分的に重なる */
  x0: number; x1: number; z0: number; z1: number;
  /** 距離場を調べる縦の範囲 */
  yLo: number; yHi: number;
  /** 距離場。範囲の縁では高さ場（y − 自然な海底）と一致させる（継ぎ目を出さない） */
  sdf: Sdf;
  /** 上から見た床の高さ。heightAt の代わりになる（庇の上面を含む最も上の面） */
  top(x: number, z: number): number;
  /** メッシュの材質。なければ共通の岩 */
  material?: THREE.Material;
  /** true＝当たり判定と高さだけ（メッシュは別の物が描く。lab のエリアを置くとき） */
  hidden?: boolean;
  /** 範囲が重なる区画の優先（大きいほど先）。既定 0 */
  prio?: number;
};

const patches: VolumePatch[] = [];
/** 区画が増減した回数。キャッシュ（heightFast の格子など）を捨てる合図 */
export let volumeRevision = 0;

export function registerPatch(p: VolumePatch): void {
  patches.push(p);
  patches.sort((a, b) => (b.prio ?? 0) - (a.prio ?? 0)); // 同じ優先は登録順のまま
  volumeRevision++;
}
export function clearPatches(): void {
  patches.length = 0;
  volumeRevision++;
}
export function allPatches(): readonly VolumePatch[] { return patches; }
export function hasPatches(): boolean { return patches.length > 0; }

export function patchAt(x: number, z: number): VolumePatch | null {
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i];
    if (x >= p.x0 && x < p.x1 && z >= p.z0 && z < p.z1) return p;
  }
  return null;
}

/** 1 つの高さ場の区画（x0,z0 から size m 四方）が、区画の範囲に少しでも重なるか */
export function patchOverlaps(x0: number, z0: number, size: number): boolean {
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i];
    if (p.hidden) continue;
    if (x0 < p.x1 && x0 + size > p.x0 && z0 < p.z1 && z0 + size > p.z0) return true;
  }
  return false;
}

export function patchPrioSort(): void { patches.sort((a, b) => (b.prio ?? 0) - (a.prio ?? 0)); volumeRevision++; }

/** 区画を外す（エリアを入れ替えるとき） */
export function removePatchesById(id: string): void {
  for (let i = patches.length - 1; i >= 0; i--) if (patches[i].id === id) patches.splice(i, 1);
  volumeRevision++;
}
