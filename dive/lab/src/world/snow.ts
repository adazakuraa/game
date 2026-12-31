// 水中の浮遊物（マリンスノー・プランクトン・細かい砂）。
// 実際の海では、カメラのすぐ前を流れる小さな粒が「水がある」「自分が動いている」「どれくらいの大きさか」の一番の手がかりになる。
// カメラの周りの箱の中だけに置き、箱からはみ出した粒は反対側へ回す（数は一定で、どこへ泳いでも周りにある）。
// 後処理はアルファを「距離」として読むので、粒は色だけを足し、アルファは書き換えない。
import * as THREE from 'three';
import { CURRENT } from './reef';
import { OPTICS } from '../water/optics';

export const SNOW = {
  box: 16, // m：カメラの周りの箱の一辺
  count: 4200,
  countMobile: 2200,
  size: 0.018, // m：粒の大きさ（見かけを保つため画面上の最小の大きさは別に決める）
};

export function buildSnow(mobile: boolean) {
  const n = mobile ? SNOW.countMobile : SNOW.count;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = Math.random() * SNOW.box;
    pos[i * 3 + 1] = Math.random() * SNOW.box;
    pos[i * 3 + 2] = Math.random() * SNOW.box;
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: SNOW.box },
      uSize: { value: SNOW.size },
      uPix: { value: 720 },
      uCur: { value: new THREE.Vector2(CURRENT.x, CURRENT.y) },
      uSigma: OPTICS.uSigma,
      uTurb: OPTICS.uTurb,
      uFog: OPTICS.uFog,
      tDist: { value: null as THREE.Texture | null }, // 景色の距離（アルファ）。粒が物の後ろなら描かない
      uRes: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime, uBox, uSize, uPix;
      uniform vec3 uCam;
      uniform vec2 uCur;
      varying float vA;
      varying float vDepth;
      varying float vDist;
      void main() {
        // 流れに乗ってゆっくり流れ、少しずつ沈み、ふらふら揺れる
        vec3 drift = vec3(uCur.x, -0.08 - aSeed * 0.05, uCur.y) * uTime * (0.08 + aSeed * 0.07);
        drift += vec3(sin(uTime * 0.7 + aSeed * 40.0), sin(uTime * 0.5 + aSeed * 17.0) * 0.6, cos(uTime * 0.6 + aSeed * 23.0)) * 0.08;
        vec3 p = position + drift;
        // カメラを中心にした箱へ回し込む
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
        // 大きさ：遠いほど小さい。小さすぎる粒は 1.2 画素に保ち、その分を薄くする（チラつかない）
        float px = uSize * (0.5 + aSeed) * projectionMatrix[1][1] * uPix * 0.5 / max(d, 0.05);
        gl_PointSize = clamp(px, 1.2, 14.0);
        vA = clamp(px / 1.2, 0.0, 1.0);
        // 近すぎる粒（レンズに付いたように見える）と、箱の縁（回し込みで急に現れる）は消す
        vA *= smoothstep(0.15, 0.6, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.48, d));
        vA *= 0.25 + 0.5 * fract(aSeed * 7.31);
        vDepth = max(0.0, -p.y);
        if (p.y > -0.2) vA = 0.0;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSigma;
      uniform float uTurb;
      uniform vec2 uFog;
      uniform sampler2D tDist;
      uniform vec2 uRes;
      varying float vA;
      varying float vDepth;
      varying float vDist;
      void main() {
        // 手で奥行きを比べる（この描画は霧の後なので、景色の深さのバッファは無い）
        float sceneD = texture2D(tDist, gl_FragCoord.xy / uRes).a * 1000.0;
        if (vDist > sceneD) discard;
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q);
        float a = smoothstep(0.5, 0.15, r) * vA;
        if (a < 0.003) discard;
        // 上から差す光を受けて白く光る。深いほど暗く青い
        vec3 c = vec3(0.75, 0.9, 1.0) * exp(-uSigma * vDepth * 0.8) * exp(-uTurb * vDepth) * 0.28; // 白い粒が目立つ（ユーザー指摘）ので前の 0.55 から半分に
        // 粒までの水で薄れる（霧の後に足すので自分で）
        c *= exp(-(uSigma * uFog.x + uTurb * uFog.y) * vDist);
        gl_FragColor = vec4(c * a, 0.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    // 色は足すだけ、アルファ（距離）はそのまま
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 10;
  return {
    points: pts,
    update(t: number, cam: THREE.Camera, pixH: number, dist: THREE.Texture, w: number, h: number) {
      mat.uniforms.tDist.value = dist;
      mat.uniforms.uRes.value.set(w, h);
      mat.uniforms.uTime.value = t;
      mat.uniforms.uCam.value.copy(cam.position);
      mat.uniforms.uPix.value = pixH;
    },
  };
}
