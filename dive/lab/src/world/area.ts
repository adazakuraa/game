// エリアの共通の型。1 つのエリア＝一辺 160 m ほどの箱庭（x, z とも ±half まで歩ける）。
// main.ts は Area の中身を知らずに、床の高さ・岩（魚の住みか）・水の色・見どころだけを使う。
// 新しいエリアは world/areas/<id>.ts に build 関数を書き、world/areas/index.ts の表に載せる。
import * as THREE from 'three';

/** 水の見え方（エリアごと）。書かない欄は既定（サンゴ礁の澄んだ水） */
export type AreaEnv = {
  /** 色ごとの消散係数 (1/m)。大きいほど遠くが見えない。赤が大きいほど深さで青くなる */
  sigma?: [number, number, number];
  /** 水そのものの色（散乱光 0..1） */
  scatter?: [number, number, number];
  /** 色によらない減衰（濁り） */
  turb?: number;
  /** 太陽光の強さの倍率（曇り・氷の下など） */
  sun?: number;
  /** 空の光の倍率 */
  hemi?: number;
  /** 空の光の色（上, 下）。16 進 */
  hemiColors?: [number, number];
  /** 水面を描かない（洞窟・遺跡の奥など、頭上が岩の所） */
  noSurface?: boolean;
  /** 浮遊物（マリンスノー）の量の倍率 */
  particles?: number;
};

export type AreaView = { name: string; x: number; y: number; z: number; yaw: number; pitch: number };

export type Area = {
  id: string;
  name: string;
  sub: string;
  group: THREE.Group;
  /** 歩ける範囲の半幅（m）。中心は (0, 0) */
  half: number;
  /** 岩を含む床の高さ */
  floor(x: number, z: number): number;
  /** 魚の住みか（岩・根・遺跡の塊）。空でもよい（その時は床の上に置く） */
  rocks: { x: number; z: number; r: number }[];
  start: { x: number; z: number; yaw: number };
  /** 見どころ（ボタンで順に飛べる）。景色を確かめる時のカメラの位置 */
  views: AreaView[];
  env?: AreaEnv;
  /** 設定の「海草」で入切する物（任意） */
  grass?: THREE.Object3D;
  /** 水面の高さ（既定 0）。ダイバーはこれより上に出ない。洞窟は頭上の天井の高さを返してもよい */
  ceiling?(x: number, z: number): number;
  /** 岩との距離（符号付き。負が岩の中）。あれば、ダイバーは床・天井ではなくこれで当てる（洞窟の狭所・庇の下をくぐれる）。world/diver-move.ts */
  solid?(x: number, y: number, z: number): number;
  /** 海草などを押す物（ダイバー・魚）。使う時だけ */
  push?: THREE.Vector4[];
  /** 毎フレーム。t＝経過秒 */
  update?(t: number, dt: number, cam: THREE.PerspectiveCamera): void;
  /** 非同期に増える物（GLB のサンゴなど）が付いたら呼ばれる */
  ready?: Promise<void>;
  dispose?(): void;
};

export type AreaCtx = { mobile: boolean; floraBase: string };
export type AreaDef = { id: string; name: string; sub: string; build(ctx: AreaCtx): Area };
