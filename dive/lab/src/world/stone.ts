// 遺跡・洞窟エリア共通の部品：石の材質（3 方向投影＋藻・サンゴモ・フジツボ・堆積）、高さ格子の地形メッシュ、角の丸い石材、柱。
// 既存の reef.ts は書き換えず、tex() と mergeGeoms() を借りる。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../water/optics';
import { tex, mergeGeoms } from './reef';
import { fbm3 } from './noise';

export { mergeGeoms };

export type StoneOpts = {
  key: string;
  /** 石の色の倍率 */
  tint: [number, number, number];
  /** 砂の色の倍率 */
  sandTint?: [number, number, number];
  /** 1＝地形（上を向く面は砂、頂点属性 aRock で石へ）。0＝石材だけ */
  terrain?: boolean;
  algae?: number; // 藻（上面の緑茶色）
  algaeColor?: [number, number, number];
  coral?: number; // サンゴモ・付着生物（側面のピンク・橙）
  barnacle?: number; // フジツボ（白い点）
  dust?: number; // 上面に積もった砂
  /** 石の凹凸の縮尺（大きいほど細かい） */
  scale?: number;
  /** 法線を反転して使う（天井用） */
  roughness?: number;
};

export function stoneMaterial(o: StoneOpts) {
  const mat = new THREE.MeshStandardMaterial({
    map: tex('rock_boulder_cracked', true), normalMap: tex('rock_boulder_cracked_r', false), roughness: o.roughness ?? 0.92,
  });
  const sand = tex('coast_sand_01', true), sandN = tex('coast_sand_01_r', false);
  const v3 = (a: [number, number, number]) => new THREE.Vector3(a[0], a[1], a[2]);
  underwater(mat, {
    uniforms: {
      tSand: { value: sand }, tSandN: { value: sandN },
      uRockTint: { value: v3(o.tint) }, uSandTint: { value: v3(o.sandTint ?? [1.2, 1.15, 1.05]) },
      uTerrain: { value: o.terrain ? 1 : 0 },
      uAlgae: { value: o.algae ?? 0.6 }, uAlgaeCol: { value: v3(o.algaeColor ?? [0.34, 0.42, 0.2]) },
      uCoral: { value: o.coral ?? 0.3 }, uBarn: { value: o.barnacle ?? 0.4 }, uDust: { value: o.dust ?? 0.4 },
      uScale: { value: o.scale ?? 0.45 },
    },
    vertexHead: `attribute float aRock; varying float vRock; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vRock = aRock; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: /* glsl */ `
      uniform sampler2D tSand, tSandN; uniform vec3 uRockTint, uSandTint, uAlgaeCol;
      uniform float uTerrain, uAlgae, uCoral, uBarn, uDust, uScale;
      varying float vRock; varying vec3 vNW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float vn3(vec3 p){ return mix(vn(p.xy + p.z * 7.1), vn(p.xy + (p.z + 1.0) * 7.1), fract(p.z)) ; }
      vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
      }
      float sandW(vec3 n){ return uTerrain * (1.0 - vRock) * smoothstep(0.55, 0.8, n.y); }
    `,
  }, o.key);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec3 rock = mix(tri(map, vWPos, nw, uScale), tri(map, vWPos, nw, uScale * 0.29), 0.4);
        float mott = 0.72 + 0.5 * vn3(vWPos * 0.16);
        float strata = 0.88 + 0.12 * sin(vWPos.y * 2.6 + vn(vWPos.xz * 0.25) * 4.0);
        rock *= mott * strata * uRockTint * (0.8 + 0.4 * vn3(vWPos * 38.0)) * (0.9 + 0.2 * vn3(vWPos * 9.0));
        // 付着物：上を向く面に藻、側面にサンゴモ、点々とフジツボ
        float up = nw.y;
        float n1 = vn3(vWPos * 1.3), n2 = vn3(vWPos * 3.7 + 9.0), n3 = vn3(vWPos * 0.5 + 31.0);
        float algae = smoothstep(0.1, 0.65, up * 0.75 + n1 * 0.7 - 0.25) * uAlgae;
        vec3 ac = uAlgaeCol * (0.7 + 0.7 * n2);
        rock = mix(rock, ac, clamp(algae, 0.0, 0.92));
        float cor = smoothstep(0.6, 0.78, n3 * 0.8 + n2 * 0.3) * (1.0 - smoothstep(0.4, 0.9, up)) * uCoral;
        vec3 cc = mix(vec3(0.62, 0.34, 0.36), vec3(0.72, 0.5, 0.25), vn(vWPos.xz * 2.1 + vWPos.y));
        rock = mix(rock, cc * (0.7 + 0.5 * n2), cor);
        float bd = step(0.8, vn3(vWPos * 16.0)) * smoothstep(0.4, 0.7, vn3(vWPos * 1.9 + 4.0)) * uBarn;
        rock = mix(rock, vec3(0.82, 0.8, 0.72), bd * 0.8);
        // 上面に積もった砂（石の縁がうっすら白くなる）
        rock = mix(rock, vec3(0.7, 0.66, 0.55), smoothstep(0.7, 0.98, up) * uDust * (0.4 + 0.6 * n1));
        vec3 col = rock;
        float sw = sandW(nw);
        if (sw > 0.0) {
          vec3 s1 = texture2D(tSand, vWPos.xz / 2.7).rgb, s2 = texture2D(tSand, vWPos.xz / 7.9 + 0.37).rgb;
          vec3 sd = mix(s1, s2, 0.45) * uSandTint * (0.84 + 0.34 * vn(vWPos.xz * 0.05)) * (0.85 + 0.3 * vn(vWPos.xz * 32.0));
          // 藻の薄い膜
          sd = mix(sd, sd * vec3(0.8, 0.88, 0.7), smoothstep(0.6, 0.85, vn(vWPos.xz * 0.13 + 13.0)) * 0.5);
          col = mix(rock, sd, sw);
        }
        diffuseColor.rgb *= col * 1.3;
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 n0 = normalize(vNW);
          vec3 w = pow(abs(n0), vec3(4.0)); w /= dot(w, vec3(1.0));
          float sc = uScale;
          vec2 tx = texture2D(normalMap, vWPos.zy * sc).xy * 2.0 - 1.0;
          vec2 ty = texture2D(normalMap, vWPos.xz * sc).xy * 2.0 - 1.0;
          vec2 tz = texture2D(normalMap, vWPos.xy * sc).xy * 2.0 - 1.0;
          vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          float sw2 = sandW(n0);
          vec2 sn = texture2D(tSandN, vWPos.xz / 2.7).xy * 2.0 - 1.0;
          pert = mix(pert, vec3(sn.x, 0.0, -sn.y), sw2);
          vec3 nn = normalize(n0 + pert * 0.8);
          #ifdef DOUBLE_SIDED
            nn *= faceDirection;
          #endif
          normal = normalize((viewMatrix * vec4(nn, 0.0)).xyz);
        }
      `);
  };
  return mat;
}

/** 高さ格子の地形メッシュ。aRock は 0..1 の石の度合い（任意）。flip＝天井（下向きの面） */
export function heightMesh(size: number, seg: number, h: (x: number, z: number) => number, rock?: (x: number, z: number) => number, flip = false) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const ar = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, h(x, z));
    ar[i] = rock ? rock(x, z) : 0;
  }
  g.setAttribute('aRock', new THREE.BufferAttribute(ar, 1));
  g.deleteAttribute('uv');
  if (flip) {
    const idx = g.index!;
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); }
  }
  g.computeVertexNormals();
  return g;
}

/** 魚・カメラ用の床の高さ格子（0.5 m）。stamp で石材の上面を重ねる */
export class HeightGrid {
  readonly N: number;
  readonly a: Float32Array;
  constructor(readonly size: number, readonly cell: number, base: (x: number, z: number) => number) {
    this.N = Math.round(size / cell) + 1;
    this.a = new Float32Array(this.N * this.N);
    for (let j = 0; j < this.N; j++) for (let i = 0; i < this.N; i++) this.a[j * this.N + i] = base(i * cell - size / 2, j * cell - size / 2);
  }
  get(x: number, z: number) {
    const N = this.N;
    const fi = (x + this.size / 2) / this.cell, fj = (z + this.size / 2) / this.cell;
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const a = this.a;
    return a[j * N + i] * (1 - u) * (1 - v) + a[j * N + i + 1] * u * (1 - v) + a[(j + 1) * N + i] * (1 - u) * v + a[(j + 1) * N + i + 1] * u * v;
  }
  /** 回転した長方形（中心 cx,cz、半幅 hx,hz、向き yaw）の上面を top にそろえて持ち上げる */
  stampRect(cx: number, cz: number, hx: number, hz: number, yaw: number, top: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw), R = Math.hypot(hx, hz);
    this.each(cx, cz, R, (x, z) => {
      const dx = x - cx, dz = z - cz;
      return Math.abs(dx * c + dz * s) <= hx && Math.abs(-dx * s + dz * c) <= hz;
    }, top);
  }
  stampDisc(cx: number, cz: number, r: number, top: number) {
    this.each(cx, cz, r, (x, z) => Math.hypot(x - cx, z - cz) <= r, top);
  }
  private each(cx: number, cz: number, R: number, inside: (x: number, z: number) => boolean, top: number) {
    const N = this.N, c = this.cell, o = this.size / 2;
    const i0 = Math.max(0, Math.floor((cx - R + o) / c) - 1), i1 = Math.min(N - 1, Math.ceil((cx + R + o) / c) + 1);
    const j0 = Math.max(0, Math.floor((cz - R + o) / c) - 1), j1 = Math.min(N - 1, Math.ceil((cz + R + o) / c) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (inside(i * c - o, j * c - o)) this.a[j * N + i] = Math.max(this.a[j * N + i], top);
    }
  }
}

/** 位置と法線だけの形に整える（merge 用）。uv・法線を捨てて頂点をまとめ、法線を取り直す */
function clean(g: THREE.BufferGeometry) {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

/** 角の丸い石材（1 辺の半分 = hx,hy,hz）。原点が中心。風化で面がゆがむ */
export function roundedBox(hx: number, hy: number, hz: number, r: number, seg = 7, seed = 0, wear = 0.05): THREE.BufferGeometry {
  const g = clean(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2, seg, seg, seg));
  const p = g.attributes.position as THREE.BufferAttribute;
  const ix = Math.max(0.001, hx - r), iy = Math.max(0.001, hy - r), iz = Math.max(0.001, hz - r);
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    q.set(Math.max(-ix, Math.min(ix, v.x)), Math.max(-iy, Math.min(iy, v.y)), Math.max(-iz, Math.min(iz, v.z)));
    const d = v.clone().sub(q);
    const len = d.length();
    if (len > 1e-6) v.copy(q).addScaledVector(d, r / len);
    const w = fbm3(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7, 3, seed + 3) * wear * 2 + fbm3(v.x * 6, v.y * 6, v.z * 6 + seed, 2, seed + 7) * wear * 0.5;
    const nrm = d.lengthSq() > 1e-9 ? d.normalize() : new THREE.Vector3(0, 1, 0);
    v.addScaledVector(nrm, w);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** 柱の胴（円柱。原点は底の中心）。縦溝と風化つき */
export function columnDrum(r: number, h: number, seed = 0, wear = 0.04, flute = 0.025): THREE.BufferGeometry {
  const g = clean(new THREE.CylinderGeometry(r, r * 1.02, h, 22, 4, false));
  g.translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const th = Math.atan2(z, x), rr = Math.hypot(x, z);
    if (rr < 1e-4) continue;
    const k = 1 + (flute * Math.cos(th * 16)) + fbm3(x * 2.3 + seed, y * 2.3, z * 2.3, 3, seed) * wear * 2.5;
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** 位置・法線だけの geometry を行列で移し、ノイズで歪めて法線を取り直す */
export function place(g: THREE.BufferGeometry, pos: THREE.Vector3, rot: THREE.Euler | THREE.Quaternion, scale = 1): THREE.BufferGeometry {
  const q = rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(rot);
  const m = new THREE.Matrix4().compose(pos, q, new THREE.Vector3(scale, scale, scale));
  const c = g.clone();
  c.applyMatrix4(m);
  return c;
}

export function mergeAll(parts: THREE.BufferGeometry[]) {
  return mergeGeoms(parts.map((g) => { const c = g.clone(); if (!c.index) throw new Error('index'); return c; }));
}

/** 浮かせた「空の円盤」と光の柱など、アルファに距離を書く簡易シェーダ用 */
export const skyDiscMaterial = (color: [number, number, number]) => new THREE.ShaderMaterial({
  uniforms: { uCol: { value: new THREE.Vector3(...color) } },
  vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec2 vP; uniform vec3 uCol; void main(){ float r = length(vP); gl_FragColor = vec4(uCol * max(0.0, 1.0 - 0.04 * r), 0.004); }`,
  side: THREE.DoubleSide,
});
