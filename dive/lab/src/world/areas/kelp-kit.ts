// 海藻の部品（流氷の入り江の昆布・海藻の森のジャイアントケルプ）。
// 茎（柄）は根から先まで伸びる細い帯。葉は茎の途中から出るリボン。揺れは頂点シェーダで、茎の曲がりを葉の付け根にも同じ式で掛けて離れないようにする。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { rng } from '../noise';

export type KelpPlant = { x: number; y: number; z: number; H: number; stipes: number; spread: number };
export type KelpSpec = {
  /** 茎の幅 */
  stipeW: number;
  /** 葉の間隔（茎に沿って） */
  leafGap: number;
  /** 葉の長さ・幅 */
  leafLen: [number, number];
  leafW: [number, number];
  /** 葉の出る高さの下限（根元から）・葉を付ける高さの割合の下限 */
  leafFrom: number;
  /** 葉の立ち上がり（0＝横へ、1＝真上へ） */
  leafUp: [number, number];
  /** 先端の「天蓋」の葉：長さ m・間隔 m（0 で無し） */
  canopy: number;
  canopyGap: number;
  /** 色（根元側・先側）と茎の色 */
  leafLo: [number, number, number];
  leafHi: [number, number, number];
  stipeCol: [number, number, number];
  /** 光を透かす強さ */
  glow: number;
  /** 揺れ（流れ方向の振れ幅・倒れ込み） */
  sway: number;
  lean: number;
  /** 水面で止める（ジャイアントケルプ） */
  clampSurface: boolean;
  /** 葉の分割数 */
  seg: number;
  /** 葉の付け根の浮き袋（気胞）の長さ m（省略＝付けない。ジャイアントケルプ用） */
  bulb?: number;
  /** 帯状の葉（幅がほぼ一定で縁が大きく波打つ）の度合い 0..1（省略＝従来の紡錘形）。写真：ケルプ・カジメの葉は帯状で縁が波打つ */
  strap?: number;
};

export function buildKelp(plants: KelpPlant[], spec: KelpSpec, seed: number, push: THREE.Vector4[]) {
  const R = rng(seed);
  const pos: number[] = [], nor: number[] = [], root: number[] = [], pA: number[] = [], pB: number[] = [], col: number[] = [], idx: number[] = [];
  const stipeSeg = (H: number) => Math.max(4, Math.min(18, Math.ceil(H / 0.9)));
  const push4 = (a: number[], b: number[]) => { pA.push(...a); pB.push(...b); };
  const addLeaf = (rx: number, ry: number, rz: number, s: number, H: number, ph: number, kind: number,
    th: number, up: number, L: number, W: number, shade: number, segO = 0) => {
    const base = pos.length / 3;
    const nseg = segO || spec.seg;
    const dx = Math.cos(th), dz = Math.sin(th);
    const ce = Math.sqrt(Math.max(0, 1 - up * up));
    const sd = R() * 10;
    for (let k = 0; k <= nseg; k++) {
      const t = k / nseg;
      // 中心線：初めは出る向き、だんだん上へ起きる（浮き袋で上へ）
      const lift = t * t * 0.6 * (1 - up) + 0;
      const px = dx * ce * L * t, pz = dz * ce * L * t;
      const py = (up * t + lift * ce) * L;
      const stp = spec.strap ?? 0;
      const wd0 = W * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.6) * 1.08)));
      const wd = stp ? wd0 * (1 - stp) + stp * W * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12))) * (t > 0.92 ? 1 - (t - 0.92) * 9 : 1) : wd0;
      const ruf = Math.sin(t * (stp ? 7 : 11) + sd) * (stp ? 0.45 : 0.35) * W * (kind === 3 ? 0.3 : 1);
      const mea = Math.sin(t * 4.5 + sd * 1.7) * 0.1 * L * t;
      // 幅の向き：出る向きに直交する水平方向
      const sx = -dz, sz = dx;
      for (const side of [-1, 1]) {
        pos.push(px + sx * (wd * side + mea), py + ruf * side, pz + sz * (wd * side + mea));
        nor.push(0, 1, 0);
        root.push(rx, ry, rz);
        push4([s, H, ph, kind], [t, L, sd, 0]);
        const c = shade;
        col.push(c, c, c);
      }
    }
    for (let k = 0; k < nseg; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  };
  const addStipe = (rx: number, ry: number, rz: number, H: number, ph: number, ox: number, oz: number) => {
    const n = stipeSeg(H);
    const base = pos.length / 3;
    const w = spec.stipeW;
    for (let k = 0; k <= n; k++) {
      const s = (k / n) * H;
      for (const [a, b] of [[w, 0], [0, w]]) for (const side of [-1, 1]) {
        pos.push(ox + a * side, 0, oz + b * side);
        nor.push(0, 1, 0);
        root.push(rx, ry, rz);
        push4([s, H, ph, 0], [k / n, 0, 0, 0]);
        col.push(1, 1, 1);
      }
    }
    for (let k = 0; k < n; k++) for (let q = 0; q < 2; q++) {
      const a = base + k * 4 + q * 2, b = a + 4;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  };
  for (const pl of plants) {
    for (let i = 0; i < pl.stipes; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * pl.spread;
      const ox = Math.cos(a) * d, oz = Math.sin(a) * d;
      const rx = pl.x + ox, rz = pl.z + oz;
      const H = pl.H * (0.8 + R() * 0.35);
      const ph = R();
      const ry = pl.y;
      addStipe(rx, ry, rz, H, ph, 0, 0);
      // 葉：茎に沿って、らせん状に
      let s = spec.leafFrom + R() * spec.leafGap;
      let th = R() * Math.PI * 2;
      const topS = spec.canopy > 0 ? H - 0.2 : H;
      while (s < topS) {
        const L = spec.leafLen[0] + R() * (spec.leafLen[1] - spec.leafLen[0]);
        const W = spec.leafW[0] + R() * (spec.leafW[1] - spec.leafW[0]);
        const up = spec.leafUp[0] + R() * (spec.leafUp[1] - spec.leafUp[0]);
        const u = s / H;
        addLeaf(rx, ry, rz, s, H, ph, 1, th, up, L, W, 0.75 + 0.5 * R() + u * 0.1);
        if (spec.bulb) addLeaf(rx, ry, rz, s, H, ph, 1, th + 0.15, 0.93, spec.bulb * (0.8 + R() * 0.5), spec.bulb * 0.3, 0.95 + 0.2 * R(), 3);
        th += 2.4 + R() * 0.8;
        s += spec.leafGap * (0.6 + R() * 0.8);
      }
      if (spec.canopy > 0) {
        // 水面の天蓋：先端付近に、横へ長い葉を密に
        for (let s2 = H - 1.4; s2 <= H; s2 += spec.canopyGap * (0.6 + R() * 0.8)) {
          const L = spec.canopy * (0.6 + R() * 0.8);
          addLeaf(rx, ry, rz, s2, H, ph, 3, R() * Math.PI * 2, 0.05 + R() * 0.15, L, 0.1 + R() * 0.07, 0.8 + 0.4 * R());
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(pA, 4));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(pB, 4));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(pos.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -10, 0), 200);
  const flow = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  underwater(mat, {
    uniforms: {
      uFlow: flow, uPush: { value: push },
      uSw: { value: new THREE.Vector3(spec.sway, spec.lean, spec.clampSurface ? 1 : 0) },
      uLo: { value: new THREE.Vector3(...spec.leafLo) }, uHi: { value: new THREE.Vector3(...spec.leafHi) },
      uSt: { value: new THREE.Vector3(...spec.stipeCol) }, uGlow: { value: spec.glow },
    },
    vertexHead: /* glsl */ `
      attribute vec3 aRoot; attribute vec4 aA; attribute vec4 aB;
      uniform float uFlow; uniform vec4 uPush[8]; uniform vec3 uSw;
      varying vec4 vInfo;
      vec3 stipeOff(float s, float H, float ph) {
        float u = clamp(s / H, 0.0, 1.0);
        float u2 = u * u;
        vec2 dir = vec2(cos(ph * 6.2831), sin(ph * 6.2831));
        vec2 o = dir * uSw.y * u2 * H;
        float f = uFlow * 0.55 + ph * 17.0 + dot(aRoot.xz, vec2(0.11, 0.07));
        o += (vec2(0.8, 0.6) * (0.55 + 0.45 * sin(f)) + vec2(sin(f * 1.7 + 2.0), cos(f * 1.3)) * 0.35) * uSw.x * u2 * H;
        vec3 p = vec3(o.x, 0.0, o.y);
        for (int i = 0; i < 8; i++) {
          vec4 q = uPush[i];
          vec3 d = (aRoot + vec3(0.0, s, 0.0)) - q.xyz;
          float k = q.w > 0.0 ? smoothstep(q.w * 1.8, 0.0, length(d)) : 0.0;
          p.xz += normalize(d.xz + 1e-4) * k * min(1.0, u * 2.0) * 0.9;
        }
        p.y = s * (1.0 - 0.5 * dot(o, o) / (H * H)) ; // 倒れた分だけ縮む
        return p;
      }
    `,
    vertexBegin: /* glsl */ `
      vec3 so = stipeOff(aA.x, aA.y, aA.z);
      vec3 transformed = position + aRoot + so;
      if (aA.w > 0.5) {
        // 葉：先ほど大きくなびく
        float t = aB.x, L = aB.y;
        float f = uFlow * 1.1 + aB.z * 3.0 + aA.z * 9.0;
        vec2 fl = vec2(0.8, 0.6) * sin(f + t * 3.0) * 0.12 + vec2(cos(f * 0.8 + t * 2.0), sin(f * 0.9)) * 0.06;
        transformed.xz += fl * L * t * t;
        transformed.y += sin(f * 1.3 + t * 4.0) * 0.05 * L * t;
      }
      if (uSw.z > 0.5) transformed.y = min(transformed.y, -0.14 - 0.06 * sin(uFlow * 0.7 + transformed.x * 0.4 + transformed.z * 0.3));
      vInfo = vec4(aA.w, aA.x / aA.y, aA.z, aB.x);
    `,
    fragmentHead: `uniform vec3 uLo, uHi, uSt; uniform float uGlow; varying vec4 vInfo;`,
  }, 'kelpkit' + (spec.clampSurface ? 'S' : 'B'));
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      {
        vec3 c;
        if (vInfo.x < 0.5) c = uSt * (0.8 + 0.4 * vInfo.y);
        else {
          c = mix(uLo, uHi, clamp(vInfo.y * 0.8 + vInfo.w * 0.4, 0.0, 1.0)) * diffuseColor.rgb;
          // 葉の縁と先は明るく黄みを帯びる（薄くて光を透かす）
          c *= 0.85 + 0.3 * smoothstep(0.0, 1.0, vInfo.w);
        }
        diffuseColor.rgb = c;
        float dep = max(0.0, -vWPos.y);
        totalEmissiveRadiance += c * uGlow * exp(-dep * 0.09) * (vInfo.x > 0.5 ? (vInfo.x > 2.5 ? 1.5 : 1.0) : 0.15);
      }
    `);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = spec.clampSurface;
  mesh.receiveShadow = true;
  return { mesh, flow };
}
