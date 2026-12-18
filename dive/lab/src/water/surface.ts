// 水面（下から見上げた時と、上から見下ろした時）と空。
// 下から：スネルの窓（約 48.6° の円）の中は、波の傾きで屈折させた空と太陽。窓の外は全反射で、水の中の色を映す。
//   窓の縁はぼかし、波で揺れる（WildTank：窓の境目を真っ直ぐな線にしない）。
// 上から：空の反射（フレネル：浅い角度ほど強い）と、下の景色の屈折（波でゆがめ、水の中の道のりで色を吸収）。
//   太陽の照り返しは、画面上で細かすぎる波では広げて弱め、チラつきを防ぐ。
import * as THREE from 'three';
import { OPTICS, WATER } from './optics';
import { wavesGLSL } from './waves';
import { OFF } from '../flags';

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir;
// 空の色。kDisc／kHalo：太陽の円盤と周りの光の輪の強さ（水中から見上げる時は弱める）
vec3 skyColorK(vec3 d, float kDisc, float kHalo) {
  float h = max(0.0, d.y);
  vec3 zenith = vec3(0.16, 0.36, 0.78), horizon = vec3(0.62, 0.78, 0.92);
  vec3 c = mix(horizon, zenith, pow(h, 0.45));
  float s = max(0.0, dot(d, uSunDir));
  c += vec3(1.0, 0.92, 0.75) * (pow(s, 900.0) * 40.0 * kDisc + pow(s, 12.0) * 0.35 * kHalo);
  if (d.y < 0.0) c = mix(horizon, vec3(0.08, 0.2, 0.3), min(1.0, -d.y * 3.0));
  return c * 1.25;
}
vec3 skyColor(vec3 d) { return skyColorK(d, 1.0, 1.0); }

`;

const VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vW;
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime, uAmp, uGlare;
uniform vec3 uSigma, uScatter;
${SKY_GLSL}
${wavesGLSL()}
// 細かいさざなみ（集光模様のタイルより短い波。見た目だけ）
vec2 ripple(vec2 p, float t) {
  vec2 g = vec2(0.0);
  g += vec2(1.3, 0.4) * cos(dot(p, vec2(5.1, 1.7)) - t * 4.1) * 0.025;
  g += vec2(-0.5, 1.2) * cos(dot(p, vec2(-2.2, 6.3)) - t * 4.6) * 0.022;
  g += vec2(0.9, -1.1) * cos(dot(p, vec2(7.7, -5.9)) - t * 5.9) * 0.012;
  g += vec2(-1.0, -0.6) * cos(dot(p, vec2(-11.3, -6.6)) - t * 7.1) * 0.007;
  return g;
}
vec3 waterLight(vec3 dir, float depth) {
  vec3 base = uScatter * exp(-uSigma * depth * 0.55);
  return base * mix(0.35, 1.8, smoothstep(-0.6, 1.0, dir.y));
}
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float dist = length(cameraPosition - vW);
  // 遠いほど波を平らに（細かすぎる波の模様はチラつく）
  float fade = 1.0 / (1.0 + dist * 0.025);
  vec2 g = waveGrad(vW.xz, uTime, uAmp) + ripple(vW.xz, uTime) * fade;
  g *= mix(0.35, 1.0, fade);
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 col;
  if (cameraPosition.y < 0.0) {
    // 下から見上げる
    vec3 I = -V; // カメラから水面へ（上向き）
    vec3 Nd = -N; // カメラ側を向いた法線
    vec3 T = refract(I, Nd, 1.33);
    float cosi = dot(-I, Nd);
    // 窓の縁（臨界角）をなめらかに
    float k = 1.0 - 1.33 * 1.33 * (1.0 - cosi * cosi);
    float win = smoothstep(-0.02, 0.12, k);
    float F = 0.02 + 0.98 * pow(1.0 - clamp(cosi, 0.0, 1.0), 5.0);
    // 水中から見上げた空（スネルの窓）。明るすぎて画面が白く飛んでいた（ユーザー確認：光が眩しすぎる）。
    // 窓の明るさを 0.9→0.6、太陽の円盤を 4 割、周りの光の輪を 3 割に（?off=glare で前の版）
    bool g0 = uGlare > 0.5;
    vec3 sky = g0 ? skyColorK(normalize(T + vec3(0.0, 1e-3, 0.0)), 0.4, 0.3) : skyColor(normalize(T + vec3(0.0, 1e-3, 0.0)));
    vec3 inside = sky * (1.0 - F) * (g0 ? 0.6 : 0.9);
    // 深く潜るほど水面は遠く暗く見える（見た目だけ。海の中の明るさには影響しない）：明るさを落とし、青く沈め、窓の縁をぼかす
    float dv = max(0.0, -cameraPosition.y);
    float dk = 1.0 - exp(-dv / 7.0);
    inside *= mix(1.0, 0.22, dk) * mix(vec3(1.0), vec3(0.62, 0.86, 1.0), dk);
    win *= mix(1.0, 0.8, dk);
    // 全反射：水の中（下向き）を映す
    vec3 R = reflect(I, Nd);
    vec3 outside = waterLight(R, 8.0) * 0.8;
    col = mix(outside, inside, win);
    // 波の頂のきらめき
    float glint = pow(max(0.0, dot(T, uSunDir)), 60.0) * win;
    col += vec3(1.0, 0.95, 0.8) * glint * (g0 ? 0.8 : 2.0) * mix(1.0, 0.15, dk);
  } else {
    // 上から見下ろす
    float cosv = clamp(dot(V, N), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    vec3 refl = skyColor(R);
    // 太陽の照り返し：画素の中で法線がばらつくほど広く弱く
    vec3 dRx = dFdx(R), dRy = dFdy(R);
    float spread = min(0.05, dot(dRx, dRx) + dot(dRy, dRy));
    float focus = 1.0 / (1.0 + 300.0 * spread);
    float spec = pow(max(0.0, dot(R, uSunDir)), 1200.0 * focus) * focus * 30.0;
    // 屈折：下の景色を波でずらして読む。手前の物（水面より近い）を読んだら、ずらさない
    vec2 suv = gl_FragCoord.xy / uRes;
    vec2 off = g * 0.18 * fade;
    vec4 below = texture2D(tScene, suv + off);
    float dB = below.a * 1000.0;
    if (dB < dist) { below = texture2D(tScene, suv); dB = below.a * 1000.0; }
    float path = max(0.0, dB - dist) * 1.0;
    vec3 Tr = exp(-uSigma * path);
    vec3 under = below.rgb * Tr + waterLight(-V, 3.0) * (1.0 - Tr);
    col = mix(under, refl, F) + vec3(1.0, 0.95, 0.85) * spec;
  }
  gl_FragColor = vec4(col, clamp(dist / 1000.0, 0.0, 1.0));
}
`;

export class Surface {
  readonly mesh: THREE.Mesh;
  readonly sky: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;

  constructor(tScene: THREE.Texture, res: THREE.Vector2) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        tScene: { value: tScene },
        uRes: { value: res },
        uTime: OPTICS.uTime,
        uAmp: { value: 1 },
        uSigma: OPTICS.uSigma,
        uScatter: { value: new THREE.Vector3(WATER.scatter.r, WATER.scatter.g, WATER.scatter.b) },
        uSunDir: { value: WATER.sunDir },
        uGlare: { value: OFF.has('glare') ? 0 : 1 },
      },
    });
    const g = new THREE.PlaneGeometry(1400, 1400, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSunDir: { value: WATER.sunDir } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `precision highp float; varying vec3 vD; ${SKY_GLSL} void main(){ gl_FragColor = vec4(skyColor(normalize(vD)), 1.0); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
  }

  follow(cam: THREE.Camera) {
    this.mesh.position.set(cam.position.x, 0, cam.position.z);
    this.sky.position.copy(cam.position);
  }
}
