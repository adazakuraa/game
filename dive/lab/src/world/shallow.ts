// 浅い水（河口・川）で使う共通の部品：高さの格子・地形メッシュ・岩の群れ・加算の描画材質。
// 地形は「頂点ごとの 4 つの重み（aW）」を焼き込み、色と細かい凹凸は断片シェーダで世界座標から描く。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../water/optics';
import { fbm3, rng } from './noise';

/** シェーダ共通の雑音（世界座標の xz で使う） */
export const GLSL_NOISE = /* glsl */ `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
vec2 h22(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3)))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125 + vn(p*8.3)*0.0625; }
// 丸い石の敷き詰め：最も近い石の中心までの向きと距離、2 番目との差（石の継ぎ目）、石の識別
struct Stn { vec2 d; float f1; float edge; vec2 id; float rr; };
Stn stones(vec2 q) {
  vec2 i = floor(q); float f1 = 9., f2 = 9.; vec2 bc = vec2(0.), bi = vec2(0.); float br = 0.4;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(x, y); vec2 r = h22(c);
    vec2 pt = c + 0.5 + (r - 0.5) * 0.75;
    float rad = 0.34 + 0.2 * h21(c + 7.7);
    // 大きい石ほど遠くまで効くよう、半径で割った距離で比べる
    float d = length(q - pt) / rad;
    if (d < f1) { f2 = f1; f1 = d; bc = pt; bi = c; br = rad; } else if (d < f2) f2 = d;
  }
  Stn s; s.d = q - bc; s.f1 = f1; s.edge = clamp((f2 - f1) * 2.2, 0., 1.); s.id = bi; s.rr = br; return s;
}
`;

/** 高さの格子（床の高さ。岩の天辺も書き込む） */
export class HGrid {
  readonly a: Float32Array;
  constructor(readonly size: number, readonly N: number, fn: (x: number, z: number) => number) {
    this.a = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      this.a[j * N + i] = fn((i / (N - 1) - 0.5) * size, (j / (N - 1) - 0.5) * size);
    }
  }
  at(x: number, z: number): number {
    const N = this.N, S = this.size;
    const fi = (x / S + 0.5) * (N - 1), fj = (z / S + 0.5) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const a = this.a[j * N + i], b = this.a[j * N + i + 1], c = this.a[(j + 1) * N + i], d = this.a[(j + 1) * N + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
  /** 楕円体（中心 cx,cy,cz。半径 rx,ry,rz）の天辺を書き込む */
  dome(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) {
    const N = this.N, S = this.size, step = S / (N - 1);
    const i0 = Math.floor(((cx - rx) / S + 0.5) * (N - 1)), i1 = Math.ceil(((cx + rx) / S + 0.5) * (N - 1));
    const j0 = Math.floor(((cz - rz) / S + 0.5) * (N - 1)), j1 = Math.ceil(((cz + rz) / S + 0.5) * (N - 1));
    for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
      const x = (i / (N - 1) - 0.5) * S, z = (j / (N - 1) - 0.5) * S;
      const u = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
      if (u >= 1) continue;
      const y = cy + ry * Math.sqrt(1 - u) * 0.92;
      if (y > this.a[j * N + i]) this.a[j * N + i] = y;
    }
    void step;
  }
}

export type GroundOpts = {
  size: number;
  seg: number;
  height: (x: number, z: number) => number;
  /** 頂点ごとの 4 つの重み（0..1）。断片シェーダでは vW */
  attr: (x: number, z: number, y: number) => [number, number, number, number];
  uniforms?: Record<string, THREE.IUniform>;
  /** 断片シェーダの宣言（関数・uniform） */
  head: string;
  /** map_fragment の置き換え。`vec2 wp`・`vec2 bump`（床の凹凸の傾き）を宣言して diffuseColor.rgb を決める */
  color: string;
  key: string;
  roughness?: number;
  normalStrength?: number;
};

/** 地形の 1 枚メッシュ（四角い格子）。法線は bump から作る */
export function groundMesh(o: GroundOpts): THREE.Mesh {
  const g = new THREE.PlaneGeometry(o.size, o.size, o.seg, o.seg);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const w = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = o.height(x, z);
    p.setY(i, y);
    const a = o.attr(x, z, y);
    w[i * 4] = a[0]; w[i * 4 + 1] = a[1]; w[i * 4 + 2] = a[2]; w[i * 4 + 3] = a[3];
  }
  g.setAttribute('aW', new THREE.BufferAttribute(w, 4));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.roughness ?? 0.85 });
  underwater(mat, {
    uniforms: o.uniforms,
    vertexHead: `attribute vec4 aW; varying vec4 vW; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vW = aW; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: `varying vec4 vW; varying vec3 vNW;\n${GLSL_NOISE}\n${o.head}`,
  }, o.key);
  const prev = mat.onBeforeCompile;
  const ns = (o.normalStrength ?? 1).toFixed(3);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', o.color)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nW = normalize(vNW + vec3(-bump.x, 0.0, -bump.y) * ${ns});
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }
      `);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export type Stone = { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; tint: [number, number, number]; seed: number };

/** ゆがんだ丸い石の形（正二十面体をなめらかに崩す） */
export function stoneGeometry(det: number, seed: number, flat = 0.6): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const big = fbm3(v.x * 1.4, v.y * 1.4, v.z * 1.4, 3, seed);
    const fine = fbm3(v.x * 5, v.y * 5, v.z * 5, 2, seed + 4);
    const r = 1 + big * 0.32 + fine * 0.06;
    let y = v.y * r;
    if (v.y < -0.1) y *= flat + 0.4 * (1 + v.y) / 0.9; // 下は平ら（川底に座る）
    p.setXYZ(i, v.x * r, y, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

export type StoneOpts = { det: number; key: string; algae?: number; rough?: THREE.Texture | null; normal?: THREE.Texture | null; scale?: number; extra?: string };

/** 石の群れ（InstancedMesh）。色は instanceColor、上面に付く藻・下の暗さは断片シェーダで描く */
export function stoneField(list: Stone[], o: StoneOpts): THREE.Group {
  const group = new THREE.Group();
  const NV = 3;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const algae = o.algae ?? 0.6;
  underwater(mat, {
    uniforms: { tRock: { value: o.rough ?? null }, tRockN: { value: o.normal ?? null } },
    vertexHead: `varying vec3 vNW; varying vec3 vLP;`,
    vertexBegin: `#include <begin_vertex>\n vNW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vLP = position;`,
    fragmentHead: /* glsl */ `
      varying vec3 vNW; varying vec3 vLP;
      uniform sampler2D tRock, tRockN;
      ${GLSL_NOISE}
      vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
      }
      ${o.extra ?? ''}
    `,
  }, o.key);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec3 rk = mix(tri(tRock, vWPos, nw, 0.5), tri(tRock, vWPos, nw, 0.17), 0.5);
        float lum = dot(rk, vec3(0.333));
        rk = vec3(lum) * 1.25 + (rk - lum) * 0.25; // 石の色は instanceColor に任せ、模様の明暗だけ使う
        // 上面の藻（茶〜オリーブ）と、水の下半分の汚れ。まだらに
        float up = clamp(nw.y, 0.0, 1.0);
        float film = smoothstep(0.25, 0.7, up * 0.9 + (fb(vWPos.xz * 1.9 + vWPos.y * 1.3) - 0.5) * 0.7) * ${algae.toFixed(2)};
        vec3 alg = vec3(0.30, 0.31, 0.12) * (0.7 + 0.6 * fb(vWPos.xz * 7.0));
        vec3 c = rk * 0.95;
        c = mix(c, alg * (0.55 + 0.8 * lum), film);
        c *= 0.55 + 0.45 * smoothstep(-0.9, 0.2, nw.y); // 下向きの面は暗い
        diffuseColor.rgb *= c;
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nw2 = normalize(vNW);
          vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
          vec2 tx = texture2D(tRockN, vWPos.zy * 0.5).xy * 2.0 - 1.0;
          vec2 ty = texture2D(tRockN, vWPos.xz * 0.5).xy * 2.0 - 1.0;
          vec2 tz = texture2D(tRockN, vWPos.xy * 0.5).xy * 2.0 - 1.0;
          vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          nw2 = normalize(nw2 + pert * ${(o.scale ?? 0.45).toFixed(2)});
          normal = normalize((viewMatrix * vec4(nw2, 0.0)).xyz);
        }
      `);
  };
  const geos = Array.from({ length: NV }, (_, k) => stoneGeometry(o.det, 11 + k * 7));
  const buckets: Stone[][] = Array.from({ length: NV }, () => []);
  for (const s of list) buckets[s.seed % NV].push(s);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  buckets.forEach((b, k) => {
    if (!b.length) return;
    const im = new THREE.InstancedMesh(geos[k], mat, b.length);
    b.forEach((s, i) => {
      e.set((s.seed % 7 - 3) * 0.04, s.rot, (s.seed % 5 - 2) * 0.05);
      q.setFromEuler(e);
      m4.compose(pos.set(s.x, s.y, s.z), q, sc.set(s.sx, s.sy, s.sz));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.setRGB(s.tint[0], s.tint[1], s.tint[2]));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
  });
  return group;
}

/** 加算で重ねる半透明（泡・白波）。奥行き（alpha）を壊さないよう、alpha は書き換えない */
export function additiveMaterial(params: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial(params);
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

export { rng };
