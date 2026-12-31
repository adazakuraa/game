// 【lab から移植（PR-1）】dive/lab/src/render/pipeline.ts。通常版では ?labwater=1 のときだけ使う（既定は従来の見た目）。
// 描画の流れ：
//  1. 場面（不透明なもの）を浮動小数の画面に描く。アルファにはカメラからの距離（÷1000）。
//  2. その色をコピーし、水面を描く（水面は下の景色をコピーから読んで屈折させる）。
//  3. 水中の霧（色ごとの吸収と、向きで変わる水の色）と、光の筋（視線に沿って光の柱を積分）。
//  4. レンズのボケ（被写界深度。ピントの距離と絞り）、色の仕上げ（トーンマップ・周辺減光・粒子）。
import * as THREE from 'three';
import { OPTICS, WATER } from './optics';
import { FINPASS, FIN_LAYER } from '../../../lab/src/fish/finpass';
const GLARE = true; // 見上げた時の眩しさを抑える（lab の既定。?off=glare は移植しない）

const COPY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
void main() { gl_FragColor = texture2D(tSrc, vUv); }
`;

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

// 水の中の明るさ（散乱光）：見上げると明るく、見下ろすと暗い。深いほど暗く青い
vec3 waterLight(vec3 dir, float depth) {
  float up = dir.y;
  vec3 base = uScatter * exp(-uSigma * depth * 0.55) * exp(-uTurb * depth);
  float lift = smoothstep(-0.6, 1.0, up);
  vec3 c = base * mix(0.3, 1.45, lift);
  // 太陽の方向（屈折した向きの逆）に寄せて少し明るく
  float sunA = max(0.0, dot(dir, -uSunRefr));
  c += base * pow(sunA, 6.0) * ${GLARE ? 'uGlow' : '1.2'}; // 見上げた時の太陽の周りの光の輪（強すぎて眩しかった。?off=glare で前の版）
  return c;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec4 s = texture2D(tScene, vUv);
  if (!(dot(s.rgb, vec3(1.0)) >= 0.0 && dot(s.rgb, vec3(1.0)) < 1e4)) s.rgb = vec3(0.0); // 計算の破れた画素（ボケで黒い点に広がる）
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
      float sd = max(0.0, dot(dir, -uSunRefr));
      float phase = 0.5 + ${GLARE ? '0.5' : '1.4'} * sd * sd * sd; // 太陽の方を見るほど強い（前方への散乱）
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + j) * dt;
        vec3 p = uCamPos + dir * t;
        if (p.y > 0.0) break;
        vec2 sp = p.xz - uSunRefr.xz * (p.y / uSunRefr.y);
        // 細い筋（集光模様）× 大きな束（同じ模様を数倍に広げ、ゆっくり流す）。筋が一面に並ばず、束になって差し込む
        float c = textureLod(uCaustic, sp * uCausticScale, 3.0).r * 3.98;
        float big = textureLod(uCaustic, mat2(0.8, 0.6, -0.6, 0.8) * sp * uCausticScale * 0.21 + vec2(uTime * 0.006, -uTime * 0.004), 3.0).r * 3.98;
        float shaft = smoothstep(0.8, 1.7, c * (0.35 + 0.65 * big)) * smoothstep(0.75, 1.35, big);
        float down = -p.y / max(0.2, -uSunRefr.y);
        // 水面の近くで濃く、下へ行くほど薄れて溶ける。目のすぐ前には出さない
        acc += shaft * exp(-0.06 * t - 0.075 * down) * smoothstep(0.5, 4.0, t) * smoothstep(0.0, 2.5, -p.y) * dt;
      }
      col += mix(vec3(0.55, 0.85, 0.95), uScatter * 2.2, 0.6) * acc * uRays * phase * exp(-camDepth * 0.03);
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
uniform float uFocus, uAperture, uDofOn, uExposure, uTime, uGrain, uUnder, uFar;
uniform vec3 uWB;
// 錯乱円（画素）。薄いレンズ：c ∝ |1/焦点距離 − 1/距離|
// 泳ぐ時（uFar=1）：手前はくっきり、遠いほど水の濁りでにじむ（空気遠近のような見え方。18 m からにじみ始め 50 m で最大）
float coc(float d) {
  if (uFar > 0.5) return smoothstep(18.0, 50.0, d) * 1.5 * uRes.y / 720.0;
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
  col *= 1.0 - dot(q, q) * (uUnder > 0.5 ? 0.45 : 0.4);
  col = toSRGB(col);
  col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Pipeline {
  rtScene: THREE.WebGLRenderTarget;
  rtFog: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private fsScene = new THREE.Scene();
  private fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  fogMat: THREE.ShaderMaterial;
  /** ひれを描く時の「向こう側」：霧の後の画面の写し（ひれがある時だけ大きさを持つ） */
  private rtCopy: THREE.WebGLRenderTarget;
  private copyMat: THREE.ShaderMaterial;
  finalMat: THREE.ShaderMaterial;
  scale = 1;
  focus = 3;
  dofOn = true;
  /** 泳ぐ時の遠くだけのにじみ */
  farBlur = false;

  constructor(private renderer: THREE.WebGLRenderer) {
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const depth = new THREE.DepthTexture(1, 1);
    this.rtScene = new THREE.WebGLRenderTarget(1, 1, opt);
    this.rtScene.depthTexture = depth;
    this.rtFog = new THREE.WebGLRenderTarget(1, 1, opt); // 半透明物の深度判定のため、不透明物の深度を共有する
    this.rtFog.depthTexture = depth;
    this.rtCopy = new THREE.WebGLRenderTarget(1, 1, { ...opt, depthBuffer: false });
    this.copyMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: COPY_FRAG, uniforms: { tSrc: { value: null as THREE.Texture | null } }, depthTest: false, depthWrite: false });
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
        uDofOn: { value: 1 },
        uExposure: { value: 1.14 },
        uTime: OPTICS.uTime,
        uGrain: { value: 0.012 },
        uUnder: { value: 1 },
        uWB: { value: new THREE.Vector3(1, 1, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fogMat);
    this.quad.frustumCulled = false;
    this.fsScene.add(this.quad);
  }

  setSize(w: number, h: number) {
    const W = Math.max(1, Math.floor(w * this.scale)), H = Math.max(1, Math.floor(h * this.scale));
    this.rtScene.setSize(W, H);
    this.rtFog.setSize(W, H);
    this.fogMat.uniforms.uRes.value.set(W, H);
    this.finalMat.uniforms.uRes.value.set(W, H);
  }

  private pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.fsCam);
  }

  /** 霧の後に足す物（水中の浮遊物）。自分で霧と奥行きの判定をする */
  overlay: THREE.Scene | null = null;

  private finCount = 0;
  /** lab の魚の透けるひれ（lab/src/fish/finpass.ts）：霧の後の画面を写し、それを向こう側としてひれを混ぜる（lab の Pipeline.fins と同じ） */
  private fins(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.renderer;
    this.rtCopy.setSize(this.rtFog.width, this.rtFog.height);
    this.copyMat.uniforms.tSrc.value = this.rtFog.texture;
    this.pass(this.copyMat, this.rtCopy);
    FINPASS.uBg.value = this.rtCopy.texture;
    FINPASS.uBgRes.value.set(this.rtFog.width, this.rtFog.height);
    FINPASS.uBgOn.value = 1;
    FINPASS.uBgFog.value = 1;
    FINPASS.uScatter.value.copy(this.fogMat.uniforms.uScatter.value);
    const sh = r.shadowMap.autoUpdate, bg = scene.background, mask = cam.layers.mask;
    r.shadowMap.autoUpdate = false; scene.background = null;
    cam.layers.set(FIN_LAYER);
    r.setRenderTarget(this.rtFog);
    r.render(scene, cam);
    cam.layers.mask = mask;
    r.shadowMap.autoUpdate = sh; scene.background = bg;
    FINPASS.uBgOn.value = 0;
  }

  private opaqueList: THREE.Object3D[] = [];
  private transList: THREE.Object3D[] = [];

  /** 見えている描画物を、不透明（距離をアルファに書く）と半透明（霧の後に重ねる）に分ける */
  private split(scene: THREE.Scene) {
    const o = this.opaqueList, t = this.transList;
    o.length = 0; t.length = 0;
    this.finCount = 0;
    scene.traverseVisible((ob) => {
      if ((ob as THREE.Light).isLight) ob.layers.enable(FIN_LAYER); // 光も層で選ばれるので、ひれの層にも入れる
      else if (ob.layers.mask === 1 << FIN_LAYER) this.finCount++;
      const m = (ob as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m || !((ob as THREE.Mesh).isMesh || (ob as THREE.Points).isPoints || (ob as THREE.Line).isLine || (ob as THREE.Sprite).isSprite)) return;
      const tr = Array.isArray(m) ? m.some((x) => x.transparent) : m.transparent;
      (tr ? t : o).push(ob);
    });
  }

  /**
   * 通常版の描画。scene 全体を 1 回描く代わりに、(1) 不透明物を浮動小数の画面へ（アルファ＝距離）、
   * (2) 霧と光の筋、(3) 半透明物（水面・光芒・泡・浮遊物）を霧の後に同じ深度で重ね、(4) ボケと色の仕上げ。
   * lab のように水面の屈折は読まない（通常版の水面は自前のシェーダ）。
   */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.renderer;
    this.split(scene);
    const prevBg = scene.background;
    // 1. 不透明物
    for (const ob of this.transList) ob.visible = false;
    r.setRenderTarget(this.rtScene);
    r.setClearColor(0x000000, 1); // アルファ 1 ＝ 1000 m（何もない）
    r.clear();
    r.render(scene, cam);
    for (const ob of this.transList) ob.visible = true;
    // 2. 霧
    const u = this.fogMat.uniforms;
    u.uInvProj.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uCamPos.value.copy(cam.position);
    const ac = r.autoClear;
    r.autoClear = false; // 全面を塗るので消さない（消すと rtScene と共有した深度を失う）
    this.pass(this.fogMat, this.rtFog);
    if (this.finCount) this.fins(scene, cam);
    // 3. 半透明物（深度は不透明物の画面と共有）
    for (const ob of this.opaqueList) ob.visible = false;
    scene.background = null; // 背景は不透明物の画面にだけ描く
    r.setRenderTarget(this.rtFog);
    r.render(scene, cam);
    for (const ob of this.opaqueList) ob.visible = true;
    if (this.overlay && cam.position.y < 0) r.render(this.overlay, cam);
    r.autoClear = ac;
    scene.background = prevBg;
    // 4. 仕上げ
    const f = this.finalMat.uniforms;
    f.uFocus.value = this.focus;
    f.uDofOn.value = this.dofOn || this.farBlur ? 1 : 0;
    f.uFar.value = this.dofOn ? 0 : this.farBlur ? 1 : 0;
    f.uUnder.value = cam.position.y < 0 ? 1 : 0;
    this.pass(this.finalMat, null);
  }
}
