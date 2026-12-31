// ひれの膜を本当に透かすための描画（2026-12-24。ユーザー指摘「本当はヒレが透明っぽいのに lab では透明でない」）。
// 体は今までどおり不透明に描き、ひれ・胸びれは霧の後に別の層（FIN_LAYER）で描く：
//  ・霧の後の画面の写し（uBg）を読み、ひれの色と「向こうの景色・体」を不透明度で混ぜる。だから重ね合わせの順に左右されず、
//    左右 2 枚の膜も二重に濃くならない（いちばん手前の膜だけが残る。奥行きは場面のものを引き継ぐ）
//  ・アルファには今までどおりカメラからの距離を書く（レンズのボケが使う）
// 不透明度は板のアルファ（tools/finalpha.py。140〜255 → 0〜1）。?off=finclear で前の版（全部不透明）
import * as THREE from 'three';
import { OFF } from '../flags';

export const FIN_LAYER = 1;
export const FIN_CLEAR = !OFF.has('finclear');
/** uBgOn：0＝不透明に描く（水の上から見る時）、1＝背景と混ぜる、2＝アルファに不透明度を出す（点検表 tools/review.ts） */
export const FINPASS = {
  uBg: { value: null as THREE.Texture | null },
  uBgRes: { value: new THREE.Vector2(1, 1) },
  uBgOn: { value: 0 },
  uBgFog: { value: 1 },
  uScatter: { value: new THREE.Vector3() },
};

/** 水の中の明るさ（散乱光）：見上げると明るく、見下ろすと暗い。深いほど暗く青い（霧とひれで同じ式） */
export const WATER_LIGHT = /* glsl */ `
vec3 waterLight(vec3 dir, float depth) {
  float up = dir.y;
  vec3 base = uScatter * exp(-uSigma * depth * 0.55) * exp(-uTurb * depth);
  float lift = smoothstep(-0.6, 1.0, up);
  vec3 c = base * mix(0.3, 1.45, lift);
  // 太陽の方向（屈折した向きの逆）に寄せて少し明るく
  float sunA = max(0.0, dot(dir, -uSunRefr));
  c += base * pow(sunA, 6.0) * ${!OFF.has('glare') ? 'uGlow' : '1.2'}; // 見上げた時の太陽の周りの光の輪（強すぎて眩しかった。?off=glare で前の版）
  return c;
}
`;
export const FIN_HEAD = /* glsl */ `
uniform sampler2D uBg; uniform vec2 uBgRes; uniform float uBgOn, uBgFog; uniform vec3 uScatter;
${WATER_LIGHT}
`;
export const FIN_END = /* glsl */ `
{
  float dist = distance(vWPos, cameraPosition);
  if (uBgOn > 1.5) gl_FragColor.a = finOp;
  else {
    vec3 col = gl_FragColor.rgb; float dOut = clamp(dist / 1000.0, 0.0, 1.0);
    if (uBgOn > 0.5) {
      if (uBgFog > 0.5) {
        vec3 dir = (vWPos - cameraPosition) / max(dist, 1e-4);
        vec3 T = exp(-(uSigma * uFog.x + uTurb * uFog.y) * dist);
        col = col * T + waterLight(dir, max(0.0, -(cameraPosition.y + dir.y * min(dist, 30.0) * 0.5))) * (1.0 - T);
      }
      vec4 bg = texture2D(uBg, gl_FragCoord.xy / uBgRes);
      col = mix(bg.rgb, col, finOp);
      if (finOp < 0.12) dOut = bg.a;
    }
    gl_FragColor = vec4(col, dOut);
  }
}
`;
