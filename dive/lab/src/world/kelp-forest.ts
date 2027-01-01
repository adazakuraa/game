// 海藻の森専用の藻の部品（areas/kelp-kit.ts は cold と共有なので触らず、こちらを使う）。
// ・葉は「長い帯」：縁が大きく波打ち、ねじれ、先が垂れる。表面は横じわ（法線の凹凸）。逆光で縁が光る（写真 #19 #21 #22）
// ・葉も茎もインスタンス描画（葉 1 枚＝ 1 インスタンス）。16 m 四方のチャンクに分け、チャンクごとに距離で 3 段階の細かさ（LOD）を切り替える
// ・揺れは頂点シェーダ（茎の曲がりを葉の付け根にも同じ式で掛ける）
import * as THREE from 'three';
import { underwater } from '../water/optics';

export type LeafInst = {
  /** 根元（茎の足）の位置 */
  x: number; y: number; z: number;
  /** 茎の長さ・茎の位相 */
  H: number; ph: number;
  /** 葉の付く高さ（茎の根元から） */
  s: number;
  /** 水平の向き（rad）・立ち上がり（0 横 … 1 真上）・垂れ（0 まっすぐ … 1 強く垂れる） */
  th: number; up: number; droop: number;
  /** 長さ・半幅 m */
  L: number; W: number;
  /** 明るさ・乱数・波打ち（縁の波の振幅/半幅）・波の数・形（0 披針形の帯／1 幅広／2 襞） */
  shade: number; seed: number; ruffle: number; freq: number; taper: number;
  /** 色の番号（PAL） */
  pal: number;
};
export type StipeInst = { x: number; y: number; z: number; H: number; ph: number; w: number; pal: number };

/** 色（根元側・先側）と茎の色。値は水に吸われる前の色（水中で赤が落ちて緑〜黄に見える） */
export const PAL: { lo: [number, number, number]; hi: [number, number, number]; st: [number, number, number]; glow: number }[] = [
  { lo: [0.22, 0.15, 0.03], hi: [0.58, 0.36, 0.05], st: [0.27, 0.19, 0.045], glow: 0.22 },   // 0 ジャイアントケルプの葉（#16 #19 #21：金橙〜黄褐色）
  { lo: [0.25, 0.14, 0.025], hi: [0.58, 0.31, 0.04], st: [0.36, 0.25, 0.05], glow: 0.3 },     // 1 水面の林冠（#21）
  { lo: [0.28, 0.15, 0.025], hi: [0.68, 0.32, 0.04], st: [0.2, 0.12, 0.04], glow: 0.3 },     // 2 アラメ・カジメ型（#23 暗い褐色の茎、黄緑〜オリーブの葉）
  { lo: [0.36, 0.16, 0.025], hi: [0.82, 0.31, 0.035], st: [0.28, 0.19, 0.05], glow: 0.35 },   // 3 Ecklonia 型の茂み（#9 #16 金褐色）
  { lo: [0.5, 0.42, 0.05], hi: [0.95, 0.78, 0.08], st: [0.4, 0.3, 0.06], glow: 0.4 },      // 4 ワカメの葉（#25 黄緑〜金）
  { lo: [0.9, 0.5, 0.04], hi: [1.25, 0.72, 0.06], st: [0.6, 0.38, 0.05], glow: 0.45 },     // 5 めかぶの襞（#25 黄金色）
];

const CS = 10; // チャンクの大きさ m

/** 葉の板（t＝根元 0 → 先 1、v＝-1…1）。頂点の位置はシェーダで決める */
function leafGeo(nT: number, nV: number, inst: number): THREE.InstancedBufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nV; j++) for (let i = 0; i <= nT; i++) pos.push(i / nT, -1 + (2 * j) / nV, 0);
  for (let j = 0; j < nV; j++) for (let i = 0; i < nT; i++) {
    const a = j * (nT + 1) + i, b = a + 1, c = a + nT + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.instanceCount = inst;
  return g;
}
/** 茎の筒（4 角）。position＝(0〜1 の高さ, 横 x, 横 z) */
function stipeGeo(n: number, inst: number): THREE.InstancedBufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const ring = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let k = 0; k <= n; k++) for (const [a, b] of ring) pos.push(k / n, a, b);
  for (let k = 0; k < n; k++) for (let q = 0; q < 4; q++) {
    const a = k * 4 + q, b = k * 4 + ((q + 1) & 3), c = a + 4, d = b + 4;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.instanceCount = inst;
  return g;
}

// 茎の曲がり（葉の付け根にも同じ式を使う）
const STIPE_GLSL = /* glsl */ `
  attribute vec3 aRoot;
  uniform float uFlow; uniform vec4 uPush[8];
  vec3 stipeOff(float s, float H, float ph) {
    float u = clamp(s / H, 0.0, 1.0);
    float u2 = u * u;
    float big = step(3.0, H);
    float lean = mix(0.05, 0.14, big), sway = mix(0.10, 0.085, big);
    vec2 dir = vec2(cos(ph * 6.2831), sin(ph * 6.2831));
    vec2 o = dir * lean * u2 * H;
    float f = uFlow * 0.55 + ph * 17.0 + dot(aRoot.xz, vec2(0.11, 0.07));
    o += (vec2(0.8, 0.6) * (0.55 + 0.45 * sin(f)) + vec2(sin(f * 1.7 + 2.0), cos(f * 1.3)) * 0.35) * sway * u2 * H;
    vec3 p = vec3(o.x, 0.0, o.y);
    for (int i = 0; i < 8; i++) {
      vec4 q = uPush[i];
      vec3 d = (aRoot + vec3(0.0, s, 0.0)) - q.xyz;
      float k = q.w > 0.0 ? smoothstep(q.w * 1.8, 0.0, length(d)) : 0.0;
      p.xz += normalize(d.xz + 1e-4) * k * min(1.0, u * 2.0) * 0.9;
    }
    p.y = s * (1.0 - 0.5 * dot(o, o) / (H * H));
    return p;
  }
`;

const LEAF_VERT_HEAD = /* glsl */ `
  attribute vec4 aS; attribute vec4 aP; attribute vec4 aQ; attribute vec2 aR;
  // aS: s, H, ph, th   aP: L, W, up, droop   aQ: shade, seed, ruffle, pal   aR: freq, taper
  varying vec4 vInfo; varying vec3 vLm;
  vec3 leafP(float t, float v) {
    float L = aP.x, W = aP.y, up = aP.z, dr = aP.w, th = aS.w, sd = aQ.y;
    float ce = sqrt(max(0.0, 1.0 - up * up));
    vec2 dh = vec2(cos(th), sin(th));
    vec2 sdv = vec2(-dh.y, dh.x);
    // 中心線：出る向きから立ち上がり、先ほど重みで垂れる。ゆるい蛇行
    float hz = ce * L * t * (1.0 - 0.35 * dr * t);
    float yy = L * (up * t - dr * t * t * 0.8);
    float mea = sin(t * 4.5 + sd * 1.7) * 0.07 * L * t;
    vec3 c = vec3(dh.x * hz + sdv.x * mea, yy, dh.y * hz + sdv.y * mea);
    float dhz = ce * L * (1.0 - 0.7 * dr * t), dyy = L * (up - 1.6 * dr * t);
    vec3 T = normalize(vec3(dh.x * dhz, dyy, dh.y * dhz));
    vec3 sd3 = vec3(sdv.x, 0.0, sdv.y);
    vec3 N = normalize(cross(T, sd3) + vec3(0.0, 1e-4, 0.0));
    // ねじれ：葉が横を向いたり裏返ったりする
    float tw = (sin(sd * 3.1 + t * 2.6) * 0.9 + sin(sd * 7.7) * 0.5) * (0.35 + 0.65 * t);
    vec3 wv = normalize(sd3 * cos(tw) + N * sin(tw));
    vec3 N2 = normalize(cross(T, wv));
    // 幅の形
    float pw;
    if (aR.y < 0.5) {            // 披針形の帯（根元が細く、中ほどが太く、先は尖る）
      float f = sin(3.14159 * pow(t, 0.62));
      pw = W * (0.28 + 0.72 * pow(max(f, 0.0), 0.8)) * (1.0 - smoothstep(0.78, 1.0, t) * 0.96);
    } else if (aR.y < 1.5) {     // 幅広（ワカメ）
      pw = W * (0.2 + 0.8 * pow(max(sin(3.14159 * pow(t, 0.8)), 0.0), 0.6)) * (1.0 - smoothstep(0.9, 1.0, t) * 0.85);
    } else {                     // 襞（めかぶ）
      pw = W * (0.85 + 0.15 * sin(3.14159 * t));
    }
    pw *= 1.0 + 0.14 * sin(t * aR.x * 1.7 + sd * 2.0);   // 縁のうねり
    // 縁の波打ち（縁ほど大きく、法線方向へ）
    float ruf = aQ.z * 1.5 * W * sin(t * aR.x + sd + v * 0.7) * v * v * 1.1;
    ruf += aQ.z * W * 0.25 * sin(t * aR.x * 2.3 + sd * 3.0) * v * v;
    return c + wv * pw * v + N2 * ruf;
  }
`;

export class KelpForest {
  readonly group = new THREE.Group();
  readonly flow = { value: 0 };
  private leaves = new Map<number, { L: LeafInst[]; S: StipeInst[] }>();
  private chunks: { cx: number; cz: number; r: number; cy: number; ms: THREE.Mesh[]; stipe: THREE.Mesh | null; maxD: number; hasGiant: boolean }[] = [];
  nLeaves = 0; nStipes = 0; tris = 0;
  constructor(private push: THREE.Vector4[], private lod: number[] = [6, 16, 36], private maxDist = 110) {}

  private cell(x: number, z: number) {
    const k = (Math.floor(x / CS) + 500) * 1000 + (Math.floor(z / CS) + 500);
    let c = this.leaves.get(k);
    if (!c) { c = { L: [], S: [] }; this.leaves.set(k, c); }
    return c;
  }
  leaf(l: LeafInst) { this.cell(l.x, l.z).L.push(l); this.nLeaves++; }
  stipe(s: StipeInst) { this.cell(s.x, s.z).S.push(s); this.nStipes++; }

  build() {
    const uniformsCommon = { uFlow: this.flow, uPush: { value: this.push } };
    const lo = PAL.map((p) => new THREE.Vector3(...p.lo)), hi = PAL.map((p) => new THREE.Vector3(...p.hi));
    const st = PAL.map((p) => new THREE.Vector3(...p.st)), gl = PAL.map((p) => p.glow);
    // ---- 葉の材質
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide });
    underwater(leafMat, {
      uniforms: { ...uniformsCommon, uLo: { value: lo }, uHi: { value: hi }, uGl: { value: gl } },
      vertexHead: STIPE_GLSL + LEAF_VERT_HEAD,
      vertexNormal: /* glsl */ `
        float t0 = position.x, v0 = position.y;
        vec3 lp = leafP(t0, v0);
        vec3 lpt = leafP(min(1.0, t0 + 0.04), v0) - leafP(max(0.0, t0 - 0.04), v0);
        vec3 lpv = leafP(t0, v0 + 0.4) - leafP(t0, v0 - 0.4);
        vec3 objectNormal = normalize(cross(lpt, lpv) + vec3(0.0, 1e-5, 0.0));
      `,
      vertexBegin: /* glsl */ `
        vec3 so = stipeOff(aS.x, aS.y, aS.z);
        vec3 transformed = lp + aRoot + so;
        {
          float t = t0, L = aP.x;
          float f = uFlow * 1.1 + aQ.y * 3.0 + aS.z * 9.0;
          vec2 fl = vec2(0.8, 0.6) * sin(f + t * 3.0) * 0.12 + vec2(cos(f * 0.8 + t * 2.0), sin(f * 0.9)) * 0.06;
          transformed.xz += fl * L * t * t;
          transformed.y += sin(f * 1.3 + t * 4.0) * 0.05 * L * t;
        }
        transformed.y = min(transformed.y, -0.14 - 0.06 * sin(uFlow * 0.7 + transformed.x * 0.4 + transformed.z * 0.3));
        vInfo = vec4(t0, v0, aQ.x, aQ.w);
        vLm = vec3(aP.x, aQ.y, aP.y);
      `,
      fragmentHead: /* glsl */ `
        uniform vec3 uLo[6], uHi[6]; uniform float uGl[6];
        varying vec4 vInfo; varying vec3 vLm;
        float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
        float leafH(vec2 uv) {
          // 横じわ（ブラット：格子状の細かい凹凸）
          float a = uv.x * vLm.x * 220.0 + vLm.y * 5.0 + sin(uv.y * 4.0 + vLm.y) * 1.5;
          float b = uv.y * vLm.z * 110.0;
          return 0.6 * sin(a) * (0.7 + 0.3 * sin(b)) + 0.4 * vnz(vec2(uv.x * vLm.x * 9.0, uv.y * 3.0 + vLm.y));
        }
      `,
      fragmentNormal: /* glsl */ `
        {
          vec2 uv = vInfo.xy;
          float ph = uv.x * vLm.x * 220.0;
          float amp = 1.0 - smoothstep(0.5, 1.3, fwidth(ph));
          float h = leafH(uv);
          vec2 dH = vec2(dFdx(h), dFdy(h)) * amp * 0.005;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 R1 = cross(q1, normal), R2 = cross(normal, q0);
          float det = dot(q0, R1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2));
        }
      `,
    }, 'kelpforest-leaf');
    const prevL = leafMat.onBeforeCompile;
    leafMat.onBeforeCompile = (sh, r) => {
      prevL(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        vec3 leafC; float leafGl; float leafEdge;
        {
          int pi_ = int(vInfo.w + 0.5);
          float t = vInfo.x, v = vInfo.y;
          float n1 = vnz(vec2(t * vLm.x * 3.0 + vLm.y * 7.0, v * 1.5 + vLm.y));
          float n2 = vnz(vec2(t * vLm.x * 14.0, v * vLm.z * 40.0 + vLm.y * 3.0));
          float k = clamp(t * 0.65 + (vInfo.z - 0.75) * 0.9 + (n1 - 0.5) * 0.5, 0.0, 1.0);
          leafC = mix(uLo[pi_], uHi[pi_], k) * vInfo.z;
          leafEdge = smoothstep(0.55, 1.0, abs(v));
          leafC *= 0.94 + 0.12 * n2;                         // 色むら
          leafC *= 1.0 + 0.4 * leafEdge;                     // 縁は薄くて明るい
          leafC *= 1.0 - 0.3 * exp(-v * v * 60.0) * smoothstep(0.0, 0.3, t); // 中央の筋
          leafGl = uGl[pi_];
          diffuseColor.rgb *= leafC;
        }
      `).replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        {
          float dep = max(0.0, -vWPos.y);
          vec3 vd = normalize(vWPos - cameraPosition);
          float back = pow(clamp(dot(vd, normalize(uSunRefr)), 0.0, 1.0), 2.0);
          totalEmissiveRadiance += leafC * (leafGl * exp(-dep * 0.09) * 0.55 + back * (0.7 + 1.3 * leafEdge) * exp(-dep * 0.07));
        }
      `);
    };
    // ---- 茎の材質
    const stMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    underwater(stMat, {
      uniforms: { ...uniformsCommon, uSt: { value: st } },
      vertexHead: STIPE_GLSL + `attribute vec4 aS; varying vec2 vSt;`,
      vertexNormal: `vec3 objectNormal = normalize(vec3(position.y, 0.0, position.z));`,
      vertexBegin: /* glsl */ `
        float s_ = position.x * aS.x;
        vec3 so = stipeOff(s_, aS.x, aS.y);
        float wd = aS.z * (1.25 - 0.55 * position.x);
        vec3 transformed = vec3(position.y * wd, 0.0, position.z * wd) + aRoot + so;
        transformed.y = min(transformed.y, -0.14);
        vSt = vec2(position.x, aS.w);
      `,
      fragmentHead: `uniform vec3 uSt[6]; varying vec2 vSt;`,
    }, 'kelpforest-stipe');
    const prevS = stMat.onBeforeCompile;
    stMat.onBeforeCompile = (sh, r) => {
      prevS(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb *= uSt[int(vSt.y + 0.5)] * (0.8 + 0.4 * vSt.x);`);
    };

    const mk = [(n: number) => leafGeo(8, 3, n), (n: number) => leafGeo(4, 2, n), (n: number) => leafGeo(2, 1, n), (n: number) => leafGeo(1, 1, n)];
    for (const [, c] of this.leaves) {
      if (!c.L.length && !c.S.length) continue;
      // 範囲
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
      const ext = (x: number, y: number, z: number, h: number) => { x0 = Math.min(x0, x - h); x1 = Math.max(x1, x + h); z0 = Math.min(z0, z - h); z1 = Math.max(z1, z + h); y0 = Math.min(y0, y); y1 = Math.max(y1, y + h); };
      for (const l of c.L) ext(l.x, l.y, l.z, l.H * 0.15 + l.L + 0.5);
      for (const s of c.S) ext(s.x, s.y, s.z, s.H * 0.15 + 0.3);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = Math.min(-0.1, (y0 + Math.min(0, y1 + 16)) / 2);
      const sph = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot((x1 - x0) / 2, (z1 - z0) / 2, Math.max(1, (Math.min(0, y1 + 16) - y0) / 2)) + 1);
      const n = c.L.length;
      let meshes: THREE.Mesh[] = [];
      if (n) {
        const fa = (len: number) => new Float32Array(n * len);
        const aRoot = fa(3), aS = fa(4), aP = fa(4), aQ = fa(4), aR = fa(2);
        c.L.forEach((l, i) => {
          aRoot.set([l.x, l.y, l.z], i * 3);
          aS.set([l.s, l.H, l.ph, l.th], i * 4);
          aP.set([l.L, l.W, l.up, l.droop], i * 4);
          aQ.set([l.shade, l.seed, l.ruffle, l.pal], i * 4);
          aR.set([l.freq, l.taper], i * 2);
        });
        const attrs: [string, THREE.InstancedBufferAttribute][] = [
          ['aRoot', new THREE.InstancedBufferAttribute(aRoot, 3)], ['aS', new THREE.InstancedBufferAttribute(aS, 4)],
          ['aP', new THREE.InstancedBufferAttribute(aP, 4)], ['aQ', new THREE.InstancedBufferAttribute(aQ, 4)], ['aR', new THREE.InstancedBufferAttribute(aR, 2)],
        ];
        meshes = mk.map((f) => f(n)).map((g) => {
          for (const [k, a] of attrs) g.setAttribute(k, a);
          g.boundingSphere = sph;
          const m = new THREE.Mesh(g, leafMat);
          m.frustumCulled = true;
          m.receiveShadow = false;
          this.group.add(m);
          return m;
        });
      }
      let stipe: THREE.Mesh | null = null;
      if (c.S.length) {
        const m = c.S.length;
        const aRoot = new Float32Array(m * 3), aS = new Float32Array(m * 4);
        let tall = 0;
        c.S.forEach((s, i) => { aRoot.set([s.x, s.y, s.z], i * 3); aS.set([s.H, s.ph, s.w, s.pal], i * 4); if (s.H > 3) tall++; });
        const g = stipeGeo(tall > m / 2 ? 10 : 2, m);
        g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(aRoot, 3));
        g.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
        g.boundingSphere = sph;
        stipe = new THREE.Mesh(g, stMat);
        this.group.add(stipe);
      }
      this.chunks.push({ cx, cz, r: sph.radius, cy, ms: meshes, stipe, maxD: this.maxDist, hasGiant: c.S.some((s) => s.H > 3) });
    }
    this.leaves.clear();
    return this;
  }

  update(t: number, cam: THREE.Camera) {
    this.flow.value = t;
    const p = cam.position;
    let tri = 0;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(p.x - c.cx, p.z - c.cz) - CS * 0.72);
      const vis = d < (c.hasGiant ? c.maxD : c.maxD * 0.55);
      if (c.stipe) { c.stipe.visible = vis; if (vis) tri += (c.stipe.geometry.index!.count / 3) * (c.stipe.geometry as THREE.InstancedBufferGeometry).instanceCount; }
      let li = 0;
      while (li < this.lod.length && d >= this.lod[li]) li++;
      c.ms.forEach((m, i) => {
        m.visible = vis && i === li;
        if (m.visible) tri += (m.geometry.index!.count / 3) * (m.geometry as THREE.InstancedBufferGeometry).instanceCount;
      });
    }
    this.tris = tri;
  }
}
