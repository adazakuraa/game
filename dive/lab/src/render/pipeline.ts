// 描画の流れ：
//  1. 場面（不透明なもの）を浮動小数の画面に描く。アルファにはカメラからの距離（÷1000）。
//  2. その色をコピーし、水面を描く（水面は下の景色をコピーから読んで屈折させる）。
//  3. 水中の霧（色ごとの吸収と、向きで変わる水の色）と、光の筋（視線に沿って光の柱を積分）。
//  4. レンズのボケ（被写界深度。ピントの距離と絞り）、色の仕上げ（トーンマップ・周辺減光・粒子）。
import * as THREE from 'three';
import { GLASS_LAYER } from '../creatures/common';
import { OPTICS, WATER } from '../water/optics';
import { OFF } from '../flags';
import { FINPASS, FIN_CLEAR, FIN_LAYER, WATER_LIGHT } from '../fish/finpass';
const GLARE = !OFF.has('glare'); // 見上げた時の眩しさを抑える（ユーザー確認：光が眩しすぎる）

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FOG_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D uCaustic;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uSigma, uScatter, uSunRefr;
uniform float uTurb, uGlow;
uniform vec2 uFog;
uniform float uTime, uRays, uRaysOn, uCausticScale, uFogOn;
uniform vec2 uRes;

${WATER_LIGHT}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec4 s = texture2D(tScene, vUv);
  float dist = s.a * 1000.0;
  vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 vp = uInvProj * ndc; vp /= vp.w;
  vec3 dir = normalize((uCamWorld * vec4(vp.xyz, 0.0)).xyz);
  vec3 col = s.rgb;
  if (uCamPos.y < 0.0 && uFogOn > 0.5) {
    float camDepth = -uCamPos.y;
    // 見通し：色の吸収＋粒子の散乱（見通し 25〜30 m 程度）
    vec3 T = exp(-(uSigma * uFog.x + uTurb * uFog.y) * dist); // 見通しは前方への散乱も含むので、光の減り方より大きい
    // 道のりの途中の深さで水の色を決める（下を見ると深い水の色）
    float midDepth = max(0.0, -(uCamPos.y + dir.y * min(dist, 30.0) * 0.5));
    vec3 inscat = waterLight(dir, midDepth);
    col = col * T + inscat * (1.0 - T);
    // 光の筋：視線に沿って進み、各点に水面から屈折して届く光（集光模様のぼかし）を足す
    if (uRaysOn > 0.5) {
      float tMax = min(dist, 34.0);
      const int STEPS = 14;
      float dt = tMax / float(STEPS);
      float j = ign(gl_FragCoord.xy + fract(uTime) * 61.0);
      float acc = 0.0;
      float phase = 0.35 + ${GLARE ? '0.6' : '1.4'} * pow(max(0.0, dot(dir, -uSunRefr)), 5.0);
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + j) * dt;
        vec3 p = uCamPos + dir * t;
        if (p.y > 0.0) break;
        vec2 sp = p.xz - uSunRefr.xz * (p.y / uSunRefr.y);
        float c = textureLod(uCaustic, sp * uCausticScale, 4.0).r * 3.2;
        float shaft = smoothstep(0.62, 1.6, c);
        float down = -p.y / max(0.2, -uSunRefr.y);
        acc += shaft * exp(-0.075 * (t + down)) * dt;
      }
      col += vec3(0.55, 0.85, 0.95) * acc * uRays * phase * exp(-camDepth * 0.03);
    }
  }
  gl_FragColor = vec4(col, s.a);
}
`;

const FINAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uRes;
uniform float uFocus, uAperture, uDofOn, uExposure, uTime, uGrain, uUnder, uFar, uKeep;
uniform vec3 uWB;
// 錯乱円（画素）。薄いレンズ：c ∝ |1/焦点距離 − 1/距離|
// 泳ぐ時（uFar=1）：手前はくっきり、遠いほど水の濁りでにじむ（空気遠近のような見え方。8 m からにじみ始め 30 m で最大）
float coc(float d) {
  if (uFar > 0.5) return smoothstep(8.0, 30.0, d) * 3.5 * uRes.y / 720.0;
  d = uFocus + sign(d - uFocus) * max(0.0, abs(d - uFocus) - uKeep); // 見ている魚の体の範囲はくっきり（近くで見ると、手前の顔や左右の片側だけがぼやけた）
  return clamp(uAperture * abs(1.0 / uFocus - 1.0 / max(d, 0.05)) * uRes.y * 0.02, 0.0, 14.0);
}
vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 c0 = texture2D(tColor, vUv);
  vec3 col = c0.rgb;
  if (uDofOn > 0.5) {
    float d0 = c0.a * 1000.0;
    float r0 = coc(d0);
    vec3 acc = col; float wsum = 1.0;
    const int N = 28;
    float ga = 2.39996323;
    float rMax = uFar > 0.5 ? max(r0, 1.0) : max(r0, 6.0);
    for (int i = 1; i < N; i++) {
      float fi = float(i);
      float rr = sqrt(fi / float(N)) * rMax;
      vec2 o = vec2(cos(fi * ga), sin(fi * ga)) * rr;
      vec4 sc = texture2D(tColor, vUv + o / uRes);
      float ds = sc.a * 1000.0;
      float rs = coc(ds);
      // 奥にある物は、手前のピントの合った物の上ににじまない。手前のボケた物は、奥にかぶる
      float r = ds > d0 ? min(rs, r0) : rs;
      float w = smoothstep(rr - 1.0, rr + 0.5, r);
      acc += sc.rgb * w; wsum += w;
    }
    col = acc / wsum;
  }
  col *= uExposure * (uUnder > 0.5 ? uWB : vec3(1.0));
  col = aces(col);
  // 周辺減光
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q, q) * (uUnder > 0.5 ? 0.9 : 0.4);
  col = toSRGB(col);
  col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;

const COPY_FRAG = /* glsl */ `
varying vec2 vUv; uniform sampler2D tSrc;
void main() { gl_FragColor = texture2D(tSrc, vUv); }
`;

export class Pipeline {
  rtScene: THREE.WebGLRenderTarget;
  rtCopy: THREE.WebGLRenderTarget;
  rtFog: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private fsScene = new THREE.Scene();
  private fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  fogMat: THREE.ShaderMaterial;
  finalMat: THREE.ShaderMaterial;
  copyMat: THREE.ShaderMaterial;
  scale = 1;
  focus = 3;
  keep = 0; // 焦点の前後で、ぼかさない幅（m）
  dofOn = true;
  /** 泳ぐ時の遠くだけのにじみ */
  farBlur = false;

  constructor(private renderer: THREE.WebGLRenderer) {
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtScene = new THREE.WebGLRenderTarget(1, 1, opt);
    this.rtCopy = new THREE.WebGLRenderTarget(1, 1, { ...opt, depthBuffer: false });
    this.rtFog = new THREE.WebGLRenderTarget(1, 1, { ...opt, depthBuffer: FIN_CLEAR });
    if (FIN_CLEAR) this.rtScene.depthTexture = this.rtFog.depthTexture = new THREE.DepthTexture(1, 1); // 霧の後に描くひれが、場面の奥行きを引き継ぐ
    this.fogMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: FOG_FRAG,
      uniforms: {
        tScene: { value: this.rtScene.texture },
        uCaustic: OPTICS.uCaustic,
        uCausticScale: OPTICS.uCausticScale,
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uSigma: OPTICS.uSigma,
        uTurb: OPTICS.uTurb,
        uFog: OPTICS.uFog,
        uGlow: OPTICS.uGlow,
        uScatter: { value: new THREE.Vector3(WATER.scatter.r, WATER.scatter.g, WATER.scatter.b) },
        uSunRefr: OPTICS.uSunRefr,
        uTime: OPTICS.uTime,
        uRays: { value: 0.2 },
        uRaysOn: { value: 1 },
        uFogOn: { value: 1 },
        uRes: { value: new THREE.Vector2() },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: FINAL_FRAG,
      uniforms: {
        tColor: { value: this.rtFog.texture },
        uRes: { value: new THREE.Vector2() },
        uFocus: { value: 3 },
        uAperture: { value: 0.35 },
        uFar: { value: 0 },
        uKeep: { value: 0 },
        uDofOn: { value: 1 },
        uExposure: { value: 1.25 },
        uTime: OPTICS.uTime,
        uGrain: { value: 0.012 },
        uUnder: { value: 1 },
        uWB: { value: new THREE.Vector3(1, 1, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.copyMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: COPY_FRAG, uniforms: { tSrc: { value: this.rtScene.texture } }, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fogMat);
    this.quad.frustumCulled = false;
    this.fsScene.add(this.quad);
  }

  setSize(w: number, h: number) {
    const W = Math.max(1, Math.floor(w * this.scale)), H = Math.max(1, Math.floor(h * this.scale));
    this.rtScene.setSize(W, H);
    this.rtCopy.setSize(W, H);
    this.rtFog.setSize(W, H);
    this.fogMat.uniforms.uRes.value.set(W, H);
    this.finalMat.uniforms.uRes.value.set(W, H);
  }

  private pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.fsCam);
  }

  /** ひれの膜：霧の後の画面を写し、それを向こう側としてひれを混ぜる */
  private fins(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.renderer;
    let any = false;
    scene.traverse((o) => { // 光も層で選ばれるので、ひれの層にも入れる
      if ((o as THREE.Light).isLight) o.layers.enable(FIN_LAYER);
      else if (o.visible && o.layers.mask === 1 << FIN_LAYER) any = true;
    });
    if (!any) return;
    this.copyMat.uniforms.tSrc.value = this.rtFog.texture;
    this.pass(this.copyMat, this.rtCopy);
    this.copyMat.uniforms.tSrc.value = this.rtScene.texture;
    FINPASS.uBg.value = this.rtCopy.texture;
    FINPASS.uBgRes.value.set(this.rtFog.width, this.rtFog.height);
    FINPASS.uBgOn.value = 1;
    FINPASS.uBgFog.value = this.fogMat.uniforms.uFogOn.value;
    FINPASS.uScatter.value.copy(this.fogMat.uniforms.uScatter.value);
    const ac = r.autoClear, sh = r.shadowMap.autoUpdate, bg = scene.background, mask = cam.layers.mask;
    r.autoClear = false; r.shadowMap.autoUpdate = false; scene.background = null;
    cam.layers.set(FIN_LAYER);
    r.setRenderTarget(this.rtFog);
    r.render(scene, cam);
    cam.layers.mask = mask;
    r.autoClear = ac; r.shadowMap.autoUpdate = sh; scene.background = bg;
    FINPASS.uBgOn.value = 0;
  }

  /** 透ける体（クラゲ・イカのひれ。src/creatures）：霧の後の画面へ、奥行きを読んで順に重ねる。アルファ（距離）は書き換えない */
  private glass(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    let any = false;
    scene.traverse((o) => { if (!(o as THREE.Light).isLight && o.layers.mask === 1 << GLASS_LAYER) any = true; });
    if (!any) return;
    const r = this.renderer, ac = r.autoClear, sh = r.shadowMap.autoUpdate, bg = scene.background, mask = cam.layers.mask;
    FINPASS.uScatter.value.copy(this.fogMat.uniforms.uScatter.value);
    r.autoClear = false; r.shadowMap.autoUpdate = false; scene.background = null;
    cam.layers.set(GLASS_LAYER);
    r.setRenderTarget(this.rtFog);
    r.render(scene, cam);
    cam.layers.mask = mask;
    r.autoClear = ac; r.shadowMap.autoUpdate = sh; scene.background = bg;
  }

  /** 霧の後に足す物（水中の浮遊物）。自分で霧と奥行きの判定をする */
  overlay: THREE.Scene | null = null;

  render(scene: THREE.Scene, surface: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.renderer;
    r.setRenderTarget(this.rtScene);
    r.setClearColor(0x000000, 1); // アルファ 1 ＝ 1000 m（何もない）
    r.clear();
    const under = cam.position.y < 0;
    // 水の中では、ひれは霧の後に背景と混ぜて描く（fish/finpass.ts）。水の上から見る時は場面と一緒に不透明で描く
    FINPASS.uBgOn.value = 0;
    if (!under) cam.layers.enable(FIN_LAYER);
    r.render(scene, cam);
    cam.layers.disable(FIN_LAYER);
    // 水面は下の景色を読むので、コピーしてから描く（同じ画面に重ねる。深さは残す）
    this.pass(this.copyMat, this.rtCopy);
    const ac = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.rtScene);
    r.render(surface, cam);
    r.autoClear = ac;
    const u = this.fogMat.uniforms;
    u.uInvProj.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uCamPos.value.copy(cam.position);
    r.autoClear = false; // 奥行きを消さない（rtScene と同じもの）
    this.pass(this.fogMat, this.rtFog);
    r.autoClear = ac;
    if (FIN_CLEAR && under) this.fins(scene, cam);
    if (under) this.glass(scene, cam);
    if (this.overlay && cam.position.y < 0) {
      const ac2 = r.autoClear;
      r.autoClear = false;
      r.setRenderTarget(this.rtFog);
      r.render(this.overlay, cam);
      r.autoClear = ac2;
    }
    const f = this.finalMat.uniforms;
    f.uFocus.value = this.focus;
    f.uKeep.value = this.keep;
    f.uDofOn.value = this.dofOn || this.farBlur ? 1 : 0;
    f.uFar.value = this.dofOn ? 0 : this.farBlur ? 1 : 0;
    f.uUnder.value = cam.position.y < 0 ? 1 : 0;
    this.pass(this.finalMat, null);
  }
}
