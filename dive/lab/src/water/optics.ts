// 水の光学の共通部分。魚・岩・砂・サンゴ・海草のすべての材質へ同じ式を差し込む。
// ・太陽の直射は、水面から屈折した向きに水中を進み、色ごとに吸収される（赤が先に消える）。
// ・直射には集光模様（caustics.ts。波から作った光の集まり）を掛ける。影とも一致する。
// ・出力のアルファに「カメラからの距離 ÷ 1000」を書く。後の処理（霧・光の筋・レンズのボケ・水面の屈折）が使う。
import * as THREE from 'three';
import { Caustics, CAUSTIC_MEAN } from './caustics';
import { TILE } from './waves';

/** 水の色ごとの消散係数（1/m）。赤が強く吸収され、青緑が遠くまで届く。サンゴ礁の澄んだ水（視界 25〜30 m） */
export const WATER = {
  sigma: new THREE.Vector3(0.3, 0.06, 0.028), // 吸収＋散乱
  scatter: new THREE.Color(0.01, 0.13, 0.34), // 水そのものの色（散乱光）
  sunDir: new THREE.Vector3(0.35, 0.85, 0.25).normalize(), // 空の太陽（上向き）
};

export function refractedSun(): THREE.Vector3 {
  // 水面で屈折した太陽光の向き（下向き）。スネルの法則 n=1.33
  const s = WATER.sunDir;
  const i = new THREE.Vector3(-s.x, -s.y, -s.z);
  const n = new THREE.Vector3(0, 1, 0);
  const eta = 1 / 1.33;
  const cosi = -n.dot(i);
  const k = 1 - eta * eta * (1 - cosi * cosi);
  return i.multiplyScalar(eta).add(n.multiplyScalar(eta * cosi - Math.sqrt(k))).normalize();
}

export const OPTICS = {
  uCaustic: { value: null as THREE.Texture | null },
  uCausticOn: { value: 1 },
  uAmbFloor: { value: 0.3 }, // 深い所でも残る空の光の割合（前の版は 0.08）
  uCausticAmt: { value: 0.5 }, // 床の光の模様の強さ（1＝前の版）
  uCausticScale: { value: 1 / TILE },
  uCausticMean: { value: CAUSTIC_MEAN },
  uSunRefr: { value: refractedSun() },
  uSigma: { value: WATER.sigma.clone() },
  // 粒子による色によらない減衰（1/m）。澄んだサンゴ礁の拡散減衰係数 Kd ≒ 0.04〜0.07（光合成有効放射）。深いほど暗くなる手がかり
  uTurb: { value: 0.022 }, // 水の吸収（uSigma）と合わせて、緑〜青の光の減り方が Kd ≒ 0.05〜0.07 になる量
  // 見通しの霧の濃さ（x＝uSigma の倍率、y＝uTurb の倍率）と、水面を見上げた時の太陽の光の輪の強さ。本編は LabWater が弱める
  uFog: { value: new THREE.Vector2(1, 5) },
  uGlow: { value: 0.55 },
  uTime: { value: 0 },
  uDeep: { value: 0 }, // 1＝深海：太陽は届かず、灯りは手元のライトだけ。水深ぶんの減衰を外す（掛けると、手元の灯りまで消えて魚が真っ黒になる）
};

export function bindCaustics(c: Caustics) {
  OPTICS.uCaustic.value = c.texture;
}

const VERT_HEAD = /* glsl */ `
varying vec3 vWPos;
`;
const VERT_BODY = /* glsl */ `
{
  vec4 lw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    lw = instanceMatrix * lw;
  #endif
  vWPos = (modelMatrix * lw).xyz;
}
`;
export const FRAG_HEAD = /* glsl */ `
varying vec3 vWPos;
uniform sampler2D uCaustic;
uniform float uCausticOn, uCausticScale, uCausticMean, uCausticAmt, uAmbFloor;
uniform vec3 uSunRefr, uSigma;
uniform float uTurb, uDeep;
uniform vec2 uFog;
uniform float uGlow;
`;
// 直射（directDiffuse / directSpecular）に集光模様と水の吸収を掛ける。環境光は深さで減らす。
export const FRAG_LIGHT = /* glsl */ `
{
  float depth = max(0.0, -vWPos.y);
  // 太陽から届くまでの水中の道のり（屈折した向きに沿って）
  float path = depth / max(0.2, -uSunRefr.y);
  vec3 sunT = exp(-uSigma * path) * exp(-uTurb * path);
  float caus = 1.0;
  if (vWPos.y < 0.0 && uCausticOn > 0.5) {
    vec2 sp = vWPos.xz - uSunRefr.xz * (vWPos.y / uSunRefr.y);
    // 深いほど模様はぼける（光の集まりが重なる）。ミップの段で表す
    float blur = clamp(log2(1.0 + depth * 0.35), 0.0, 4.0);
    float c = textureLod(uCaustic, sp * uCausticScale, blur).r / uCausticMean;
    // 深くなると模様のコントラストが下がる
    caus = mix(1.0, c, exp(-depth * 0.045) * 0.7 * uCausticAmt); // 強すぎないように（実機の確認で弱めた）
  }
  if (uDeep > 0.5) { sunT = vec3(1.0); caus = 1.0; }
  reflectedLight.directDiffuse *= sunT * caus;
  reflectedLight.directSpecular *= sunT * caus;
  // 散乱光（空の光）も深さで色づいて減る。真っ暗にはしない
  vec3 ambT = (exp(-uSigma * depth * 0.75) * (1.0 - uAmbFloor) + uAmbFloor) * exp(-uTurb * depth);
  if (uDeep > 0.5) ambT = vec3(1.0);
  reflectedLight.indirectDiffuse *= ambT;
  reflectedLight.indirectSpecular *= ambT;
}
`;
const FRAG_END = /* glsl */ `
gl_FragColor.a = clamp(distance(vWPos, cameraPosition) / 1000.0, 0.0, 1.0);
`;

export type Patch = {
  vertexHead?: string;
  vertexBegin?: string; // begin_vertex の置き換え（transformed を作る）
  vertexNormal?: string; // beginnormal_vertex の置き換え（objectNormal を作る）
  fragmentHead?: string;
  fragmentNormal?: string; // normal_fragment_maps の後
  uniforms?: Record<string, THREE.IUniform>;
};

/** MeshStandardMaterial などに水中の光を差し込む。patch で頂点の変形（泳ぎ・揺れ）も足せる */
export function underwater<T extends THREE.Material>(mat: T, patch: Patch = {}, key = ''): T {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, OPTICS, patch.uniforms ?? {});
    let v = sh.vertexShader;
    v = v.replace('#include <common>', `#include <common>\n${VERT_HEAD}\n${patch.vertexHead ?? ''}`);
    if (patch.vertexNormal) v = v.replace('#include <beginnormal_vertex>', patch.vertexNormal);
    if (patch.vertexBegin) v = v.replace('#include <begin_vertex>', patch.vertexBegin);
    v = v.replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
    sh.vertexShader = v;
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${FRAG_HEAD}\n${patch.fragmentHead ?? ''}`);
    if (patch.fragmentNormal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${patch.fragmentNormal}`);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
    f = f.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${FRAG_END}`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'uw:' + key;
  return mat;
}
