// サンゴ礁と浅瀬ラグーンの共通の部品（このファイルは ar-reef の担当。既存の world/reef.ts は書き換えず、考え方と式だけ借りた）。
// 実物の礁の写真に寄せる要点：
// ・底は白〜クリーム色の石灰質の砂が遠くまで広がり、明るい（浅いので光が届く）。砂紋と、サンゴのかけらの帯。
// ・砂の上に、塊状サンゴ（ハマサンゴの根）が島のように点在し、その上と周りにテーブル・枝・脳・カリフラワー状のサンゴがびっしり。
// ・サンゴの群落（パッチ）の間は何もない白砂。群落の中は被度が高い。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../../water/optics';
import { fbm3, rng, vnoise } from '../noise';
import { CURRENT, mergeGeoms, tex } from '../reef';

/** 高さの格子（0.5 m）。地面と根（サンゴの塊）を含む。魚とカメラの床 */
export class Field {
  readonly N: number;
  private hm: Float32Array;
  constructor(readonly size: number, private ground: (x: number, z: number) => number, step = 0.5) {
    this.N = Math.round(size / step) + 1;
    this.hm = new Float32Array(this.N * this.N);
    for (let j = 0; j < this.N; j++) for (let i = 0; i < this.N; i++) {
      this.hm[j * this.N + i] = ground((i / (this.N - 1) - 0.5) * size, (j / (this.N - 1) - 0.5) * size);
    }
  }
  groundAt(x: number, z: number) { return this.ground(x, z); }
  floor(x: number, z: number): number {
    const N = this.N, S = this.size;
    const fi = (x / S + 0.5) * (N - 1), fj = (z / S + 0.5) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const a = this.hm[j * N + i], b = this.hm[j * N + i + 1], c = this.hm[(j + 1) * N + i], d = this.hm[(j + 1) * N + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
  stamp(wx: number, wz: number, wy: number) {
    const N = this.N, S = this.size;
    const gi = Math.round((wx / S + 0.5) * (N - 1)), gj = Math.round((wz / S + 0.5) * (N - 1));
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = gi + di, jj = gj + dj;
      if (ii >= 0 && jj >= 0 && ii < N && jj < N) this.hm[jj * N + ii] = Math.max(this.hm[jj * N + ii], wy);
    }
  }
}

// ---------------------------------------------------------------- 砂の地面
export type SandOpts = {
  /** 砂の明るさ（1＝既定の白っぽさ）*/
  bright?: number;
  /** サンゴのかけら（瓦礫）の量 0..1 */
  rubble?: number;
  /** 砂紋の強さ 0..1 */
  ripple?: number;
  /** 草地の下の暗い砂（藻の膜）の量 */
  film?: number;
};

export function buildSand(field: Field, bodies: Body[], o: SandOpts = {}, massAt?: (x: number, z: number) => number): THREE.Mesh {
  const size = field.size;
  const seg = massAt ? 390 : 256;
  const g = new THREE.PlaneGeometry(size, size, seg, seg);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const ao = new Float32Array(p.count);
  const mass = new Float32Array(p.count);
  const near = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, field.groundAt(x, z));
    if (massAt) {
      mass[i] = massAt(x, z);
      // 近くの塊の多さ（砂が岩に近い色になる度合い）。半径 3.5 m の 8 点の平均
      let nm = 0;
      for (let k = 0; k < 8; k++) nm += massAt(x + Math.cos(k * 0.785) * 3.5, z + Math.sin(k * 0.785) * 3.5);
      near[i] = Math.min(1, nm / 8 * 2.2);
    }
    let occ = 1;
    for (const r of bodies) {
      const d = Math.hypot(x - r.x, z - r.z);
      if (d > r.r * 3.2) continue;
      const t = Math.max(0, d - r.r * 0.85) / (r.r * 1.3);
      occ *= 1 - 0.6 * Math.exp(-t * 1.8) * Math.min(1, r.h / 1.2);
    }
    ao[i] = occ;
  }
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  g.setAttribute('aMass', new THREE.BufferAttribute(mass, 1));
  g.setAttribute('aNear', new THREE.BufferAttribute(near, 1));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: tex('coast_sand_01', true), normalMap: tex('coast_sand_01_r', false), roughness: 0.95 });
  const rub = tex('coral_gravel', true), rubN = tex('coral_gravel_r', false);
  underwater(mat, {
    uniforms: {
      tRubble: { value: rub }, tRubbleN: { value: rubN }, uCur: { value: CURRENT },
      uSand: { value: new THREE.Vector4(o.bright ?? 1, o.rubble ?? 0.6, o.ripple ?? 0.7, o.film ?? 0.3) },
    },
    vertexHead: `attribute float aAO; attribute float aMass; attribute float aNear; varying float vMass; varying float vNear; varying float vAO; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vMass = aMass; vNear = aNear; vAO = aAO; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: /* glsl */ `
      uniform sampler2D tRubble, tRubbleN; uniform vec2 uCur; uniform vec4 uSand; varying float vNear; varying float vMass; varying float vAO; varying vec3 vNW;
      float h31(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
      float coralH(vec3 p, float kind) {
        if (kind < 0.5) { float m = n3(p * 7.0) * 0.65 + n3(p * 15.0) * 0.35; return smoothstep(0.0, 0.1, abs(m - 0.5)); }
        return n3(p * 19.0) * 0.55 + n3(p * 6.0) * 0.45;
      }
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125; }
      // 砂紋：流れに直交する波。少し曲がり、途切れる。高さの勾配を返す
      vec2 ripples(vec2 p, float pix) {
        vec2 dir = uCur; vec2 perp = vec2(-dir.y, dir.x);
        float warp = fb(p * 0.35) * 2.5;
        float ph = dot(p, dir) * 6.2831 / 0.55 + warp * 3.0;
        float amp = smoothstep(0.3, 0.65, fb(p * 0.08 + 3.0)) * 0.7 + 0.3;
        float lod = 1.0 - smoothstep(0.08, 0.22, pix);
        float g1 = cos(ph) * amp * lod;
        float ph2 = dot(p, normalize(dir + perp * 0.4)) * 6.2831 / 0.13 + warp * 6.0;
        float lod2 = 1.0 - smoothstep(0.02, 0.06, pix);
        float g2 = cos(ph2) * 0.35 * lod2 * fb(p * 0.9);
        return (dir * g1 * 0.5 + normalize(dir + perp * 0.4) * g2 * 0.25) * uSand.z;
      }
    `,
  }, 'sand');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 wp = vWPos.xz;
        vec3 s1 = texture2D(map, wp / 2.7).rgb;
        vec3 s2 = texture2D(map, wp / 7.9 + 0.37).rgb;
        vec3 sand0 = mix(s1, s2, 0.45);
        float macro = fb(wp * 0.045);
        float macro2 = fb(wp * 0.21 + 7.0);
        // 元の砂は黄土色なので、明るさ（輝度）だけを取り出して、白〜クリーム色（サンゴ砂）に塗り直す。粒の濃淡は残す
        float lum = dot(sand0, vec3(0.33, 0.45, 0.22));
        float grain = clamp(lum * 1.6, 0.0, 1.2);
        vec3 cream = vec3(0.96, 0.92, 0.82), white = vec3(0.99, 0.98, 0.94);
        vec3 sand = mix(cream, white, smoothstep(0.35, 0.75, macro)) * (0.62 + 0.45 * grain);
        sand *= 0.9 + 0.2 * macro2;
        // サンゴのかけら（瓦礫）：岩の近くと、まだらの所。白〜灰ベージュ
        vec3 rb = texture2D(tRubble, wp / 2.1).rgb;
        rb = vec3(dot(rb, vec3(0.33, 0.45, 0.22))) * vec3(1.35, 1.25, 1.1);
        float rw = (smoothstep(0.55, 0.85, macro2) * 0.8 + (1.0 - vAO) * 1.2) * uSand.y;
        float hS = texture2D(normalMap, wp / 2.7).b, hR = texture2D(tRubbleN, wp / 2.1).b;
        float rubble = clamp((rw - 0.5 + (hR - hS) * 0.6) * 5.0 + 0.5, 0.0, 1.0) * step(0.02, rw);
        // 砂の色：浅い所・岩が多い所ほど、茶〜灰褐色で暗い（岩・サンゴの死骸が混ざる）。深く岩から遠い所は白
        float shallow = smoothstep(-6.5, -3.0, vWPos.y);
        float brn = 0.4 * shallow + 1.1 * vNear + 0.8 * smoothstep(0.3, 0.55, fb(wp * 0.045 + 21.0));
        brn = clamp(brn, 0.0, 0.95);
        sand = mix(sand, vec3(0.42, 0.31, 0.2) * (0.55 + 0.7 * grain), brn);
        vec3 base = mix(sand, rb * 0.95, rubble);
        // 藻の膜：緑がかった茶色のむら（岩の近く・くぼみ。量は uSand.w）
        float alg = smoothstep(0.55, 0.85, fb(wp * 0.11 + 13.0)) * uSand.w;
        base = mix(base, base * vec3(0.66, 0.74, 0.52), alg);
        // 礁の塊：砂と同じ面。塊の度合い（vMass）で、砂⇄瓦礫の裾野⇄群体の被覆へ
        float cov = smoothstep(0.03, 0.22, vMass);
        if (vMass > 0.01) {
          // 群体の種類は大きなまだら（滑らかに混ぜる：境目の円形を出さない）
          float rk = fb(wp * 0.17 + 3.0);
          float t1 = smoothstep(-0.75, -0.62, rk), t2 = smoothstep(0.44, 0.52, rk), t3 = smoothstep(0.58, 0.66, rk);
          float ch = mix(coralH(vWPos, 0.0), coralH(vWPos, 2.0), t1);
          float cc2 = coralH(vWPos * 0.37 + 11.0, 2.0);
          float lm = 0.55 + 0.9 * (0.5 * cc2 + 0.5 * ch);
          vec3 cBr = mix(vec3(0.24, 0.3, 0.24), mix(vec3(0.4, 0.5, 0.32), vec3(0.52, 0.54, 0.3), cc2) * lm, 0.25 + 0.75 * ch);
          vec3 cMa = mix(vec3(0.6, 0.46, 0.26), vec3(0.5, 0.45, 0.28), cc2) * lm; cMa = mix(cMa * 0.55, cMa, 0.4 + 0.6 * ch);
          vec3 cEn = mix(vec3(0.5, 0.4, 0.42), vec3(0.58, 0.5, 0.42), cc2) * lm; cEn = mix(cEn * 0.6, cEn, 0.4 + 0.6 * ch);
          vec3 cDe = mix(vec3(0.58, 0.55, 0.46), vec3(0.36, 0.44, 0.28), smoothstep(0.35, 0.7, cc2)) * lm; cDe = mix(cDe * 0.6, cDe, 0.4 + 0.6 * ch);
          vec3 cl = mix(mix(mix(cBr, cMa, t1), cEn, t2), cDe, t3);
          // 塊の裾は死んだ群体と藻（暗く緑がかる）、縁のすぐ外は砕けたサンゴの瓦礫
          cl = mix(cl, cl * vec3(0.7, 0.8, 0.55), (1.0 - smoothstep(0.12, 0.5, vMass)) * 0.6);
          cl = mix(vec3(dot(cl, vec3(0.33, 0.45, 0.22))), cl, 0.82);
          cl = mix(vec3(dot(cl, vec3(0.33, 0.45, 0.22))), cl, 0.7) * vec3(1.25, 1.0, 0.78) * 0.52;
          float apron = smoothstep(0.0, 0.1, vMass) * (1.0 - cov);
          base = mix(base, rb * 0.85 + 0.05, apron * 0.9);
          base = mix(base, cl * 0.8, cov);
        }
        diffuseColor.rgb *= base * uSand.x * 1.5;
        diffuseColor.rgb *= vAO;
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          float pix = length(fwidth(vWPos.xz));
          vec2 tn = texture2D(normalMap, wp / 2.7).xy * 2.0 - 1.0;
          vec2 tr = texture2D(tRubbleN, wp / 2.1).xy * 2.0 - 1.0;
          tn = mix(tn, tr * 1.4, rubble);
          vec2 rg = ripples(wp, pix);
          vec3 nW = normalize(vNW + vec3(tn.x, 0.0, -tn.y) * 0.5 + vec3(-rg.x, 0.0, -rg.y) * 0.5 * (1.0 - cov));
          if (cov > 0.01) {
            float kd = fb(wp * 0.17 + 3.0) < 0.22 ? 0.0 : 2.0;
            vec3 P = vWPos; float e = 0.012; float h0 = coralH(P, kd);
            vec3 gr = vec3(coralH(P + vec3(e, 0.0, 0.0), kd) - h0, coralH(P + vec3(0.0, e, 0.0), kd) - h0, coralH(P + vec3(0.0, 0.0, e), kd) - h0) / e;
            float fadeD = 1.0 - smoothstep(6.0, 22.0, length(vWPos - cameraPosition));
            nW = normalize(nW - (gr - dot(gr, nW) * nW) * 0.1 * fadeD * cov);
          }
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }
      `);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- 塊状サンゴの根（ハマサンゴなど）
export type Body = {
  x: number; z: number; r: number; h: number; seed: number;
  /** 底の高さ（この点の砂の高さ。かさ上げ込み） */
  y: number;
  /** 色の基調（0..1 の RGB。ハマサンゴの黄褐色・白化した白・紫がかった灰など） */
  tint: [number, number, number];
};

export type Spot = { p: THREE.Vector3; n: THREE.Vector3; s: number };

/** 根のこぶ形の生成。戻り：描く塊、サンゴを置ける面の点 */
export function buildBodies(field: Field, bodies: Body[], detail = 4): { mesh: THREE.Mesh; spots: Spot[] } {
  const parts: THREE.BufferGeometry[] = [];
  const spots: Spot[] = [];
  for (const rk of bodies) {
    const det = rk.r > 3 ? detail : Math.max(2, detail - 1);
    const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
    const p = g.attributes.position as THREE.BufferAttribute;
    const cover = new Float32Array(p.count * 3);
    const tint = new Float32Array(p.count * 3);
    const u = ((Math.imul(rk.seed + 11, 2654435761) >>> 0) % 1000) / 1000;
    // 0 脳サンゴ（1 割以下）1 淡い群体 2 塊状（黄土〜オリーブ）3 被覆状（灰紫〜茶）4 死んだ群体の岩（灰に藻）
    const kind = u < 0.07 ? 0 : u < 0.11 ? 1 : u < 0.5 ? 2 : u < 0.78 ? 3 : 4;
    const kinds = new Float32Array(p.count).fill(kind);
    const v = new THREE.Vector3();
    const sd = rk.seed;
    const rr = rng(sd * 97 + 3);
    const lobes: { d: THREE.Vector3; a: number; w: number }[] = [];
    const nl = 6 + Math.floor(rr() * 6);
    for (let k = 0; k < nl; k++) {
      const th = rr() * Math.PI * 2, ph = 0.15 + rr() * 0.9;
      lobes.push({ d: new THREE.Vector3(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)), a: 0.15 + rr() * 0.3, w: 7 + rr() * 9 });
    }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const big = fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, 3, sd);
      const ridge = 1 - Math.abs(fbm3(v.x * 3.1, v.y * 3.1, v.z * 3.1, 3, sd + 5));
      const fine = fbm3(v.x * 9, v.y * 9, v.z * 9, 2, sd + 9);
      let lob = 0;
      for (const l of lobes) lob += l.a * Math.exp(-l.w * (1 - v.dot(l.d)));
      const cf = Math.max(2.5, rk.r * 2.6);
      const knob = 1 - Math.abs(fbm3(v.x * cf, v.y * cf, v.z * cf, 2, sd + 21));
      let r = 0.85 + lob + big * 0.3 + (ridge - 0.6) * 0.14 + fine * 0.05 + (knob - 0.55) * Math.min(0.3, 1.1 / rk.r);
      if (v.y < 0.15) r *= 0.82 + 0.18 * Math.max(0, (v.y + 1) / 1.15);
      const x = v.x * r * rk.r, z = v.z * r * rk.r;
      let y = v.y * r * rk.h;
      y = Math.max(y, -rk.h * 0.35);
      const wx = x + rk.x, wz = z + rk.z, wy = y + rk.y + rk.h * 0.15;
      p.setXYZ(i, wx, wy, wz);
      const up = v.y;
      const cav = Math.max(0, -(ridge - 0.6) * 1.8 - fine * 0.6) + Math.max(0, 0.5 - knob) * 0.9;
      cover[i * 3] = Math.max(0, up) * (0.6 + 0.4 * vnoise(wx * 0.7, wz * 0.7, sd));
      cover[i * 3 + 1] = Math.max(0, 1 - Math.abs(up) * 1.4) * (0.5 + 0.5 * vnoise(wx * 1.3 + 5, wy * 1.3, sd));
      cover[i * 3 + 2] = Math.min(1, cav + Math.max(0, -up) * 0.6);
      // 色の基調：根ごとの色に、まだらの揺らぎ
      const vv = 0.85 + 0.3 * vnoise(wx * 0.9, wz * 0.9 + wy * 0.5, sd + 3);
      tint[i * 3] = rk.tint[0] * vv; tint[i * 3 + 1] = rk.tint[1] * vv; tint[i * 3 + 2] = rk.tint[2] * vv;
      field.stamp(wx, wz, wy);
      if (up > 0.4) spots.push({ p: new THREE.Vector3(wx, wy, wz), n: new THREE.Vector3(v.x, v.y, v.z), s: rk.r });
    }
    g.setAttribute('aCover', new THREE.BufferAttribute(cover, 3));
    g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
    g.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    g.computeVertexNormals();
    // 面から無作為に取った置き場（群体を面で覆うため、頂点より多く取る）
    {
      const ix = g.index!, nn = g.attributes.normal as THREE.BufferAttribute;
      const nf = ix.count / 3, N = Math.max(25, Math.floor(70 * rk.r * rk.r));
      for (let t = 0; t < N; t++) {
        const f = Math.floor(rr() * nf) * 3;
        let u1 = rr(), u2 = rr(); if (u1 + u2 > 1) { u1 = 1 - u1; u2 = 1 - u2; }
        const a = ix.getX(f), b = ix.getX(f + 1), c2 = ix.getX(f + 2), w0 = 1 - u1 - u2;
        const pt = new THREE.Vector3(
          p.getX(a) * w0 + p.getX(b) * u1 + p.getX(c2) * u2, p.getY(a) * w0 + p.getY(b) * u1 + p.getY(c2) * u2, p.getZ(a) * w0 + p.getZ(b) * u1 + p.getZ(c2) * u2);
        const nv = new THREE.Vector3(
          nn.getX(a) * w0 + nn.getX(b) * u1 + nn.getX(c2) * u2, nn.getY(a) * w0 + nn.getY(b) * u1 + nn.getY(c2) * u2, nn.getZ(a) * w0 + nn.getZ(b) * u1 + nn.getZ(c2) * u2).normalize();
        if (nv.y > 0.15) spots.push({ p: pt, n: nv, s: rk.r });
      }
    }
    parts.push(g);
  }
  const merged = mergeGeoms(parts);
  const mat = new THREE.MeshStandardMaterial({ map: tex('coral_ground_02', true), normalMap: tex('rock_boulder_cracked_r', false), roughness: 0.9 });
  underwater(mat, {
    vertexHead: `attribute vec3 aCover; attribute vec3 aTint; attribute float aKind; varying float vKind; varying vec3 vCover; varying vec3 vTint; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vCover = aCover; vTint = aTint; vKind = aKind; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: /* glsl */ `
      varying float vKind; varying vec3 vCover; varying vec3 vTint; varying vec3 vNW;
      float h31(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
      // 群体の表面の高さ（0..1）：脳サンゴは迷路の溝、ハナヤサイは丸い粒、塊状は細かい穴
      float coralH(vec3 p, float kind) {
        if (kind < 0.5) { float m = n3(p * 7.0) * 0.65 + n3(p * 15.0) * 0.35; return smoothstep(0.0, 0.1, abs(m - 0.5)); }
        if (kind < 1.5) { float a = n3(p * 11.0); return pow(a, 1.4) * 0.75 + n3(p * 27.0) * 0.25; }
        return n3(p * 19.0) * 0.55 + n3(p * 6.0) * 0.45;
      }
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
      }
    `,
  }, 'rock');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec3 t1 = mix(tri(map, vWPos, nw, 0.9), tri(map, vWPos, nw, 0.27), 0.45);
        float lum = dot(t1, vec3(0.33, 0.45, 0.22));
        // 群体の種類ごとの色と模様。写真：脳サンゴは青緑〜黄緑の迷路、ハナヤサイは赤ピンクの粒、塊状は黄金褐色
        float ch = coralH(vWPos, vKind);
        float cc = coralH(vWPos * 0.37 + 11.0, vKind);
        vec3 c;
        if (vKind < 0.5) {
          c = mix(vec3(0.36, 0.46, 0.3), vec3(0.5, 0.52, 0.28), cc) * (0.5 + 0.9 * lum);
          c = mix(vec3(0.06, 0.12, 0.09), c, 0.25 + 0.75 * ch);
        } else if (vKind < 1.5) {
          c = mix(vec3(0.62, 0.5, 0.52), vec3(0.72, 0.62, 0.6), cc) * (0.55 + 0.8 * lum);
          c = mix(c * 0.5, c * 1.1, ch);
        } else if (vKind < 2.5) {
          c = mix(vec3(0.52, 0.42, 0.24), vec3(0.42, 0.4, 0.26), cc) * (0.5 + 1.0 * lum);
          c = mix(c * 0.55, c, 0.4 + 0.6 * ch);
        } else if (vKind < 3.5) {
          c = mix(vec3(0.4, 0.34, 0.38), vec3(0.5, 0.45, 0.4), cc) * (0.5 + 1.0 * lum);
          c = mix(c * 0.6, c, 0.4 + 0.6 * ch);
        } else {
          c = mix(vec3(0.5, 0.5, 0.44), vec3(0.32, 0.4, 0.27), smoothstep(0.35, 0.7, cc)) * (0.5 + 1.0 * lum);
          c = mix(c * 0.6, c, 0.4 + 0.6 * ch);
        }
        c *= 0.8 + 0.4 * vTint.r;
        c = mix(c, c * vec3(0.7, 0.8, 0.55), smoothstep(0.55, 0.9, vCover.z) * 0.6);
        c *= 1.0 - vCover.z * 0.5;
        c = mix(vec3(dot(c, vec3(0.33, 0.45, 0.22))), c, 0.8);
        diffuseColor.rgb *= c * 1.35;
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nw2 = normalize(vNW);
          vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
          vec2 tx = texture2D(normalMap, vWPos.zy * 0.9).xy * 2.0 - 1.0;
          vec2 ty = texture2D(normalMap, vWPos.xz * 0.9).xy * 2.0 - 1.0;
          vec2 tz = texture2D(normalMap, vWPos.xy * 0.9).xy * 2.0 - 1.0;
          vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          nw2 = normalize(nw2 + pert * 0.5);
          // 群体の凹凸（高さの勾配で法線を傾ける。遠くでは弱める）
          vec3 P = vWPos; float e = 0.012;
          float h0 = coralH(P, vKind);
          vec3 gr = vec3(coralH(P + vec3(e, 0.0, 0.0), vKind) - h0, coralH(P + vec3(0.0, e, 0.0), vKind) - h0, coralH(P + vec3(0.0, 0.0, e), vKind) - h0) / e;
          float fadeD = 1.0 - smoothstep(6.0, 22.0, length(vWPos - cameraPosition));
          nw2 = normalize(nw2 - (gr - dot(gr, nw2) * nw2) * 0.09 * fadeD);
          normal = normalize((viewMatrix * vec4(nw2, 0.0)).xyz);
        }
      `);
  };
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, spots };
}

// ---------------------------------------------------------------- GLB のサンゴ（インスタンス）
export type CoralKind = {
  /** GLB の名前の候補（形違い。_v2 など。あるものだけ読む） */
  names: string[];
  /** 手続き生成の枝状サンゴ（names は空でよい）。形違いの数 */
  branching?: number;
  /** branching と一緒に：テーブルサンゴ（平らな円盤）にする */
  table?: boolean;
  /** branching と一緒に：小さな丸い群体（塊状・被覆状）の低ポリ */
  dome?: boolean;
  /** branching と一緒に：ハナヤサイ（短い太い枝が半球に密）／ウミウチワ・ヤギ（平面の分岐） */
  cauli?: boolean;
  fan?: boolean;
  /** 葉状（ウスコモン・ハマサンゴ葉状）／軟サンゴ（ウミトサカ）／藻（ホンダワラ・サボテングサ） */
  foli?: boolean;
  soft?: boolean;
  /** 別種の形：コモン（球状の突起）／ショウガ（板が立つ）／キクメイシ（半球で目地）／ハマサンゴ（なめらかな塊・環礁状） */
  shape?: 'knob' | 'ginger' | 'favi' | 'massive';
  algae?: boolean;
  /** 高さの範囲（m） */
  h: [number, number];
  /** 幅の倍率（テーブルは横に広がる） */
  wide?: number;
  /** 個数（遠景の分を含む） */
  count: number;
  /** 岩の上では、近くの点にまとめて置く株数（茂みを面にする） */
  clump?: number;
  /** 根の上に置く割合（残りは地面の密度場から） */
  onRock: number;
  /** 置く場所の好み：スポットごとの 0..1（群落ごとに優占種を決める） */
  zone?: (s: Spot) => number;
  /** 色の基調の倍率（インスタンス色） */
  tint?: [number, number, number];
};

const PALETTE: [number, number, number][] = [
  [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0.95, 0.92, 1.04], [1.04, 0.96, 0.92], [1.04, 1.04, 0.9], [0.92, 1.0, 0.95],
];

let _grain: THREE.Texture | null = null;
/** ポリプの粒（小さな凹みの点の並び）。マップと凹凸の両方に使う */
function grainTex(): THREE.Texture {
  if (_grain) return _grain;
  const n = 128, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, n, n);
  const R = rng(77);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const x = (i + 0.5 + (R() - 0.5) * 0.7) * (n / 16), y = (j + 0.5 + (R() - 0.5) * 0.7) * (n / 16), r = 1.3 + R() * 1.7;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, '#6a6a6a'); gr.addColorStop(1, '#e8e8e8');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_grain = t);
}

let _hex: THREE.Texture | null = null;
/** 近景のテーブル用（極座標の uv：u＝周方向、v＝半径方向）：放射状の筋（細長い隆起と溝）、同心の成長段、筋の上に不規則に並ぶ小さな突起（位置・大きさにむら）。タイル 512px */
function hexTex(): THREE.Texture {
  if (_hex) return _hex;
  const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  const R = rng(4242);
  const img = g.createImageData(n, n);
  // 周期的な値ノイズ（u 方向は周期 n）
  const per = (x: number, y: number, fu: number, fv: number, sd: number) => {
    const X = (x / n) * fu, Y = (y / n) * fv, xi = Math.floor(X), yi = Math.floor(Y), tx = X - xi, ty = Y - yi;
    const h = (i: number, j: number) => { const v = Math.sin(((((i % fu) + fu) % fu) * 127.1 + (((j % fv) + fv) % fv) * 311.7 + sd) * 12.9898) * 43758.5453; return v - Math.floor(v); };
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (h(xi, yi) * (1 - sx) + h(xi + 1, yi) * sx) * (1 - sy) + (h(xi, yi + 1) * (1 - sx) + h(xi + 1, yi + 1) * sx) * sy;
  };
  const hgt = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = per(x, y, 4, 4, 1) * 0.12;
    const streak = Math.pow(0.5 + 0.5 * Math.sin(((x / n) * 3 + w + per(x, y, 6, 3, 2) * 0.5) * 6.283), 1.6);
    const step = 0.5 + 0.5 * Math.sin(((y / n) * 2 + per(x, y, 4, 4, 3) * 0.4) * 6.283);
    hgt[y * n + x] = 0.55 * streak + 0.2 * step;
  }
  // 小さな突起：位置はジッター、大きさは低周波でむら
  const dots = new Float32Array(n * n);
  for (let i = 0; i < 2600; i++) {
    const cx = R() * n, cy = R() * n, r = (2.2 + R() * 2.2) * (0.6 + 0.9 * per(cx, cy, 4, 4, 9));
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const X = cx + ox * n, Y = cy + oy * n;
      for (let yy = Math.max(0, Math.floor(Y - r - 1)); yy <= Math.min(n - 1, Math.ceil(Y + r + 1)); yy++) for (let xx = Math.max(0, Math.floor(X - r - 1)); xx <= Math.min(n - 1, Math.ceil(X + r + 1)); xx++) {
        const d = Math.hypot(xx - X, yy - Y) / r;
        if (d < 1) { const v = d < 0.25 ? 0.35 : 1 - d * d * 0.5; dots[yy * n + xx] = Math.max(dots[yy * n + xx], v); }
      }
    }
  }
  for (let i = 0; i < n * n; i++) {
    const v = Math.min(1, 0.2 + hgt[i] * 0.7 + dots[i] * 0.45);
    const c = Math.round(255 * (0.58 + 0.42 * v));
    img.data[i * 4] = c; img.data[i * 4 + 1] = c; img.data[i * 4 + 2] = c; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (_hex = t);
}

export type CoralOpts = {
  base: string; mobile: boolean;
  kinds: CoralKind[];
  rockSpots: Spot[];
  /** 地面の置き場（密度場で選ぶ）。null を返したら見送り */
  groundPick: (R: () => number) => { x: number; z: number } | null;
  floor: (x: number, z: number) => number;
  /** この点の近く（m 以内）は精細な形、遠くは軽い形 */
  near: { x: number; z: number }[];
  nearR: number;
  seed?: number;
};

export async function buildCoralStock(o: CoralOpts): Promise<THREE.Group> {
  const group = new THREE.Group();
  const loader = new GLTFLoader();
  const R = rng(o.seed ?? 91);
  const spots = o.rockSpots.slice();
  const up0 = new THREE.Vector3(0, 1, 0);
  const tables: { x: number; z: number; r: number }[] = [];
  const isNear = (x: number, z: number) => o.near.some((q) => Math.hypot(q.x - x, q.z - z) < o.nearR);
  const loadedKinds = await Promise.all(o.kinds.map(async (k) => {
    // 形違いごとに読む（標準と遠景）
    const shapes: { hi: THREE.BufferGeometry | null; lo: THREE.BufferGeometry; map: THREE.Texture | null }[] = [];
    if (k.branching) {
      for (let v = 0; v < k.branching; v++) shapes.push({ hi: k.table && !o.mobile ? buildTableGeo(300 + v * 53, v % 5, true) : null, lo: k.fan ? buildFanGeo(700 + v * 41) : k.shape ? buildShapeGeo(k.shape, 1000 + v * 13) : k.foli ? buildFoliGeo(800 + v * 23) : k.soft ? buildSoftGeo(850 + v * 19) : k.algae ? buildAlgaeGeo(950 + v * 17, v) : k.cauli ? buildCauliGeo(600 + v * 31) : k.dome ? buildDomeGeo(500 + v * 29) : k.table ? buildTableGeo(300 + v * 53, v % 5) : buildBranchGeo(900 + v * 37 + k.count), map: null });
      return shapes;
    }
    await Promise.all(k.names.map(async (nm, idx) => {
      const load = async (u: string) => { try { return await loader.loadAsync(u); } catch { return null; } };
      const getMesh = (gl: Awaited<ReturnType<typeof load>>) => { let m: THREE.Mesh | null = null; gl?.scene.traverse((q) => { if ((q as THREE.Mesh).isMesh && !m) m = q as THREE.Mesh; }); return m as THREE.Mesh | null; };
      const [fg, sg] = await Promise.all([load(`${o.base}${nm}_far.glb`), load(`${o.base}${nm}.glb`)]);
      const far = getMesh(fg);
      const std = o.mobile ? null : getMesh(sg);
      const m = std ?? far ?? getMesh(sg);
      if (!m) return;
      const lo = (far ?? m).geometry.clone();
      shapes[idx] = { hi: std ? std.geometry.clone() : null, lo, map: (m.material as THREE.MeshStandardMaterial).map ?? null };
    }));
    const ok = shapes.filter(Boolean);
    return ok;
  }));
  for (let ki = 0; ki < o.kinds.length; ki++) {
    const k = o.kinds[ki], ok = loadedKinds[ki];
    if (!ok.length) continue;
    // 形ごとに、近い方・遠い方の置き場を集める
    type Inst = { M: THREE.Matrix4; col: THREE.Color; near: boolean };
    const per: Inst[][] = ok.map(() => []);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    for (let i = 0; i < k.count; i++) {
      const si = Math.floor(R() * ok.length);
      const sh = ok[si];
      sh.lo.computeBoundingBox();
      const bb = sh.lo.boundingBox!;
      const hgt = Math.max(1e-3, bb.max.y - bb.min.y);
      const group1: { p: THREE.Vector3; up: THREE.Vector3 }[] = [];
      if (R() < k.onRock && spots.length) {
        let si2 = Math.floor(R() * spots.length);
        if (k.zone) for (let t = 0; t < 40; t++) { const c = Math.floor(R() * spots.length); si2 = c; if (R() < k.zone(spots[c])) break; }
        const s = spots.splice(si2, 1)[0];
        group1.push({ p: s.p.clone(), up: s.n.clone().lerp(up0, k.table ? 0.93 : 0.55).normalize() });
        if (k.clump) {
          for (let j = spots.length - 1; j >= 0 && group1.length < k.clump; j--) {
            if (spots[j].p.distanceTo(s.p) < 0.8) { const n2 = spots.splice(j, 1)[0]; group1.push({ p: n2.p.clone(), up: n2.n.clone().lerp(up0, k.table ? 0.93 : 0.55).normalize() }); }
          }
        }
      } else {
        const q = o.groundPick(R);
        if (!q) continue;
        const cl = k.clump ?? 1;
        for (let j = 0; j < cl; j++) {
          const x = q.x + (j ? (R() - 0.5) * 1.4 : 0), z = q.z + (j ? (R() - 0.5) * 1.4 : 0);
          group1.push({ p: new THREE.Vector3(x, o.floor(x, z), z), up: up0.clone() });
        }
      }
      i += group1.length - 1;
      for (const { p, up } of group1) {
        const h = k.h[0] + R() * (k.h[1] - k.h[0]);
        const sc = h / hgt;
        Q.setFromUnitVectors(up0, up).multiply(new THREE.Quaternion().setFromAxisAngle(up0, R() * 6.28));
        const w = (k.wide ?? 1) * (0.85 + R() * 0.3);
        if (k.table) {
          // 光合成のため、板どうしを上下に重ねない：円（半径＋余白）が重なる位置には置かない
          const rad = 3.0 * sc * w * 1.08;
          if (tables.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < rad + q.r - 0.04)) continue;
          tables.push({ x: p.x, z: p.z, r: rad });
        }
        S.set(sc * w, sc, sc * w * (0.85 + R() * 0.3));
        P.copy(p).addScaledVector(up, -0.05 - bb.min.y * sc);
        M.compose(P, Q, S);
        const pal = PALETTE[Math.floor(R() * PALETTE.length)];
        const kt = k.tint ?? [1, 1, 1];
        const lum = 0.78 * (k.table ? 0.6 + R() * 0.25 : k.branching ? 0.8 + R() * 0.35 : 0.95 + R() * 0.4);
        per[si].push({ M: M.clone(), col: new THREE.Color(pal[0] * kt[0] * lum, pal[1] * kt[1] * lum, pal[2] * kt[2] * lum), near: !o.mobile && (k.table ? o.near.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 7) : isNear(p.x, p.z)) });
      }
    }
    ok.forEach((sh, si) => {
      for (const near of [true, false]) {
        const list = per[si].filter((q) => q.near === near);
        const geo = near && sh.hi ? sh.hi : sh.lo;
        if (!list.length) continue;
        const hiT = !!k.table;
        const mat = new THREE.MeshStandardMaterial({ map: hiT ? hexTex() : sh.map, bumpMap: hiT ? hexTex() : null, bumpScale: hiT ? 2.4 : 7, vertexColors: !!geo.attributes.color, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.4 });
        if (hiT) mat.color.setScalar(1.15);
        if (mat.map && !hiT) mat.map.colorSpace = THREE.SRGBColorSpace;
        underwater(mat, {}, 'coral');
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((q, i) => { inst.setMatrixAt(i, q.M); inst.setColorAt(i, q.col); });
        inst.castShadow = near;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        group.add(inst);
      }
    });
  }
  return group;
}

// ---------------------------------------------------------------- ウニ（黒い棘の球）
export function buildUrchins(pts: { x: number; y: number; z: number; s: number }[], seed = 5): THREE.Object3D {
  const R = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.IcosahedronGeometry(0.5, 1).toNonIndexed();
  parts.push(body);
  const dirs: THREE.Vector3[] = [];
  const ico = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
  const pa = ico.attributes.position;
  const seen = new Set<string>();
  for (let i = 0; i < pa.count; i++) {
    const k = `${pa.getX(i).toFixed(2)},${pa.getY(i).toFixed(2)},${pa.getZ(i).toFixed(2)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    dirs.push(new THREE.Vector3(pa.getX(i), pa.getY(i), pa.getZ(i)).normalize());
  }
  for (const d of dirs) {
    if (d.y < -0.35) continue;
    const c = new THREE.ConeGeometry(0.035, 1.25, 4, 1, true).toNonIndexed();
    c.translate(0, 0.625, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
    parts.push(c);
  }
  const ng = parts.map((g) => { const x = g.clone(); x.deleteAttribute('uv'); return x; });
  const geo = mergeGeoms(ng.map((g) => { if (!g.index) { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); } return g; }));
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1822, roughness: 0.6 });
  underwater(mat, {}, 'urchin');
  const inst = new THREE.InstancedMesh(geo, mat, pts.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color();
  pts.forEach((p, i) => {
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
    S.setScalar(p.s);
    P.set(p.x, p.y + p.s * 0.45, p.z);
    M.compose(P, Q, S);
    inst.setMatrixAt(i, M);
    c.setRGB(1, 1, 1).multiplyScalar(0.8 + R() * 0.5);
    if (R() < 0.2) c.setRGB(1.6, 0.9, 0.9); // 赤みの種
    inst.setColorAt(i, c);
  });
  inst.receiveShadow = true;
  inst.castShadow = true;
  return inst;
}

// ---------------------------------------------------------------- 海草の草地（リボン。密度場で広く置く）
export type MeadowOpts = {
  size: number;
  /** 0..1 の密度（x,z）。0 で置かない */
  density: (x: number, z: number) => number;
  ground: (x: number, z: number) => number;
  /** 葉の長さの基準（m）と幅の基準（m の半幅） */
  length: [number, number];
  halfWidth: [number, number];
  blades: number;
  /** 1 株の葉の枚数の範囲 */
  tuft?: [number, number];
  mobile: boolean;
  uniforms: Record<string, THREE.IUniform>;
  seed?: number;
  /** 葉の傾き（倒れ具合）の範囲。既定 0.08〜0.38 */
  lean?: [number, number];
  /** 傾く向き（0..1 の周回）を共通にする（流れでなびく）。未指定ならばらばら */
  dirFix?: number;
  /** 葉の分割数（既定 非モバイル 4／モバイル 3）。密な群落で三角形を抑える用 */
  seg?: number;
  /** 1 株の葉の根元を散らす半径（m）。既定 0（同じ点から出る） */
  spread?: number;
  /** 葉の色（根元・先）。0..1 */
  colors?: [[number, number, number], [number, number, number]];
};

export function buildMeadow(o: MeadowOpts): THREE.Mesh {
  const R = rng(o.seed ?? 11);
  const SEG = o.seg ?? (o.mobile ? 3 : 4);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], root: number[] = [], info: number[] = [], idx: number[] = [];
  let blades = 0, guard = 0;
  const target = o.mobile ? Math.round(o.blades * 0.4) : o.blades;
  while (blades < target && guard++ < target * 12) {
    const x = (R() - 0.5) * o.size * 0.96, z = (R() - 0.5) * o.size * 0.96;
    if (R() > o.density(x, z)) continue;
    const y = o.ground(x, z);
    const nb = (o.tuft?.[0] ?? 2) + Math.floor(R() * ((o.tuft?.[1] ?? 5) - (o.tuft?.[0] ?? 2)));
    const Hs = o.length[0] + R() * (o.length[1] - o.length[0]);
    const rot0 = R() * Math.PI * 2;
    for (let b = 0; b < nb; b++) {
      const H = Hs * (0.6 + R() * 0.5);
      const W = o.halfWidth[0] + R() * (o.halfWidth[1] - o.halfWidth[0]);
      const rot = rot0 + (R() - 0.5) * 0.6;
      const lean = (o.lean?.[0] ?? 0.08) + R() * ((o.lean?.[1] ?? 0.38) - (o.lean?.[0] ?? 0.08));
      const sd = R();
      const base = pos.length / 3;
      let bx = x, bz = z, by = y;
      if (o.spread) { const a = R() * 6.2832, r = o.spread * Math.sqrt(R()); bx = x + Math.cos(a) * r; bz = z + Math.sin(a) * r; by = o.ground(bx, bz); }
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG;
        const w = W * (1 - Math.pow(t, 5) * 0.8);
        const tw = rot + t * (sd - 0.5) * 0.8;
        const cx = Math.cos(tw) * w, cz = Math.sin(tw) * w;
        for (const side of [-1, 1]) {
          pos.push(cx * side, t * H, cz * side);
          nor.push(-Math.sin(tw), 0.15, Math.cos(tw));
          uv.push(side < 0 ? 0 : 1, t);
          root.push(bx, by, bz);
          info.push(t, H, lean, o.dirFix !== undefined ? (o.dirFix + (sd - 0.5) * 0.14 + 1) % 1 : (sd + b * 0.27) % 1);
        }
      }
      for (let s = 0; s < SEG; s++) { const a0 = base + s * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
      blades++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -5, 0), o.size);
  const mat = new THREE.MeshStandardMaterial({ color: 0x5f8a3a, roughness: 0.7, side: THREE.DoubleSide });
  const cb = o.colors?.[0] ?? [0.14, 0.24, 0.08], ct = o.colors?.[1] ?? [0.42, 0.55, 0.2];
  underwater(mat, {
    uniforms: { ...o.uniforms, uCur: { value: CURRENT }, uGA: { value: new THREE.Vector3(...cb) }, uGB: { value: new THREE.Vector3(...ct) } },
    vertexHead: /* glsl */ `
      attribute vec3 aRoot; attribute vec4 aInfo;
      uniform vec4 uPush[8]; uniform float uFlow; uniform vec2 uCur;
      varying float vT; varying float vVar;
      vec3 bladeOffset(float t, float H) {
        vec3 o = vec3(0.0);
        float wgt = t * t;
        float ph = uFlow * 1.3 + dot(aRoot.xz, vec2(0.37, 0.53));
        vec2 sway = uCur * (0.25 + 0.12 * sin(ph)) + vec2(sin(ph * 1.7 + aInfo.w * 6.0), cos(ph * 1.3)) * 0.06;
        o.xz += sway * wgt * H * 1.4;
        o.xz += vec2(cos(aInfo.w * 6.28), sin(aInfo.w * 6.28)) * aInfo.z * wgt * H;
        for (int i = 0; i < 8; i++) {
          vec4 p = uPush[i];
          vec3 d = (aRoot + vec3(0.0, t * H, 0.0)) - p.xyz;
          float r = p.w;
          float k = r > 0.0 ? smoothstep(r * 1.6, 0.0, length(d)) : 0.0;
          o.xz += normalize(d.xz + 1e-4) * k * wgt * H * 1.2;
          o.y -= k * wgt * H * 0.35;
        }
        float lat = length(o.xz);
        o.y -= lat * lat / max(0.05, H) * 0.5;
        return o;
      }
    `,
    vertexBegin: /* glsl */ `
      vec3 transformed = position + aRoot + bladeOffset(aInfo.x, aInfo.y);
      vT = aInfo.x; vVar = aInfo.w;
    `,
    fragmentHead: `varying float vT; varying float vVar; uniform vec3 uGA, uGB;`,
  }, 'grass');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      vec3 c = mix(uGA, uGB, vT);
      c = mix(c, vec3(0.5, 0.45, 0.25), smoothstep(0.7, 1.0, vT) * step(0.65, vVar));
      c *= 0.8 + 0.4 * vVar;
      diffuseColor.rgb = c;
      totalEmissiveRadiance += c * 0.05 * vT;
    `);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- 枝状サンゴ（ミドリイシの茂み）の形を手続き生成
/** 高さ 1 の茂み。根元から数本の主枝が出て、先で分岐する。根元は暗く先端は明るい（頂点色） */
export function buildBranchGeo(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const green = seed % 2 === 1; // 青緑（先端が白青）か、黄金褐色
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const SIDES = 3;
  const base = green ? new THREE.Color(0.2, 0.34, 0.22) : new THREE.Color(0.42, 0.27, 0.13), tip = green ? new THREE.Color(0.8, 0.95, 0.88) : new THREE.Color(0.95, 0.72, 0.38);
  const tmp = new THREE.Color();
  const seg = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, ta: number, tb: number) => {
    const d = b.clone().sub(a).normalize();
    const u = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0).cross(d).normalize();
    const w = d.clone().cross(u);
    const i0 = pos.length / 3;
    for (const [p, r, t] of [[a, ra, ta], [b, rb, tb]] as [THREE.Vector3, number, number][]) {
      tmp.copy(base).lerp(tip, Math.min(1, t));
      for (let k = 0; k < SIDES; k++) {
        const ang = (k / SIDES) * Math.PI * 2;
        pos.push(p.x + (u.x * Math.cos(ang) + w.x * Math.sin(ang)) * r, p.y + (u.y * Math.cos(ang) + w.y * Math.sin(ang)) * r, p.z + (u.z * Math.cos(ang) + w.z * Math.sin(ang)) * r);
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let k = 0; k < SIDES; k++) { const k2 = (k + 1) % SIDES; idx.push(i0 + k, i0 + SIDES + k, i0 + k2, i0 + k2, i0 + SIDES + k, i0 + SIDES + k2); }
  };
  const grow = (p: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number, t: number) => {
    const end = p.clone().addScaledVector(dir, len);
    const r1 = rad * 0.72;
    seg(p, end, rad, r1, t, t + 0.18);
    if (depth <= 0) return;
    const n = R() < 0.2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const nd = dir.clone().add(new THREE.Vector3((R() - 0.5) * 1.1, 0.25 + R() * 0.2, (R() - 0.5) * 1.1)).normalize();
      grow(end, nd, len * (0.72 + R() * 0.12), r1, depth - 1, t + 0.2);
    }
  };
  const stems = 4 + Math.floor(R() * 2);
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + R();
    const dir = new THREE.Vector3(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45).normalize();
    grow(new THREE.Vector3(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04), dir, 0.34, 0.028, 2, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** テーブルサンゴ（ミドリイシ）：ほぼ円形の皿。中央が盛り上がり、縁は薄く、縁に小さな波。細かい粒は texture（uv は xz）。
 * 色は灰緑〜青緑〜黄緑のむら。裏は暗く、縁に薄い断面。短い柄。style で大きさ・色相・盛り上がりだけ変える */
export function buildTableGeo(seed: number, style = 0, hi = false): THREE.BufferGeometry {
  const R = rng(seed);
  const seg = hi ? 72 : 26, W = seg + 1, RT = hi ? 34 : 3;
  const pos: number[] = [], col: number[] = [], idx: number[] = [], uv: number[] = [];
  const palT: THREE.Color[] = [new THREE.Color(0.4, 0.34, 0.2), new THREE.Color(0.42, 0.5, 0.24), new THREE.Color(0.36, 0.44, 0.36), new THREE.Color(0.46, 0.42, 0.28), new THREE.Color(0.34, 0.42, 0.34)];
  const top = palT[style % palT.length].clone(), top2 = palT[(style + 2) % palT.length], rim = new THREE.Color(0.85, 0.86, 0.76), under = new THREE.Color(0.12, 0.1, 0.07), c = new THREE.Color();
  const st = new THREE.CylinderGeometry(0.28, 0.4, 0.25, 5, 1, true); st.translate(0, 0.125, 0);
  const sp = st.attributes.position;
  for (let i = 0; i < sp.count; i++) { pos.push(sp.getX(i), sp.getY(i), sp.getZ(i)); col.push(0.2, 0.16, 0.1); uv.push(0, 0); }
  for (const x of st.index!.array) idx.push(x);
  const rad = 3.0, y0 = 0.25, ph = R() * 6, ecc = 1 + (R() - 0.5) * 0.14, dome = 0.25 + R() * 0.25, wob = 0.03 + R() * 0.03, f = 5 + Math.floor(R() * 4);
  const uo = R() * 8, vo = R() * 8; // 板ごとにテクスチャをずらす（タイリングを見せない）
  const layer = (dark: boolean) => {
    const rings = dark ? 3 : RT;
    const base = pos.length / 3;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      for (let k = 0; k < W; k++) {
        const a = (k / seg) * Math.PI * 2;
        const rr = rad * t * (1 + wob * Math.sin(a * f + ph));
        let h = y0 + dome * (1 - t * t) - t * t * t * 0.1 - (dark ? 0.05 + 0.25 * (1 - t) : 0);
        let bump = 0.5;
        if (hi && !dark) {
          // 近景：中心から放射状に流れる筋（細長い隆起と溝）と、緩い同心の成長段。縁の 7% は滑らか
          const edgeF = 1 - Math.min(1, Math.max(0, (t - 0.9) / 0.1));
          const warp = fbm3(Math.cos(a) * t * 2 + ph, Math.sin(a) * t * 2, 0.5, 2, 4) * 2.2;
          const streak = 0.5 + 0.5 * Math.sin(a * 18 + warp * 3 + ph);
          const step = 0.5 + 0.5 * Math.sin(t * 38 + warp);
          bump = (streak * 0.7 + step * 0.3) * Math.min(1, t * 8) * edgeF;
          h += bump * 0.03;
        }
        pos.push(Math.cos(a) * rr * ecc, h, Math.sin(a) * rr / ecc);
        uv.push(uo + (k / seg) * 24, vo + t * 3.0 * 1.2);
        if (dark) c.copy(under).multiplyScalar(0.8 + 0.4 * R());
        else c.copy(top).lerp(top2, 0.5 + 0.5 * Math.sin(a * 2 + ph + t * 4) * Math.cos(a * 3 - ph)).lerp(rim, hi ? Math.pow(t, 11) * 0.95 : Math.pow(t, 5) * 0.8).multiplyScalar(hi ? 0.85 + 0.35 * bump + 0.1 * R() : 0.85 + 0.25 * R());
        col.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r < rings; r++) for (let k = 0; k < seg; k++) {
      const a0 = base + r * W + k, a1 = a0 + 1, b0 = a0 + W, b1 = a1 + W;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
    return base;
  };
  const bt = layer(false), bb = layer(true);
  const ot = bt + RT * W, ob = bb + 3 * W, s0 = pos.length / 3;
  for (let k = 0; k < W; k++) for (const o2 of [ot + k, ob + k]) { pos.push(pos[o2 * 3], pos[o2 * 3 + 1], pos[o2 * 3 + 2]); uv.push(0, 0); c.copy(rim); col.push(c.r, c.g, c.b); }
  for (let k = 0; k < seg; k++) { const a0 = s0 + k * 2, a1 = s0 + (k + 1) * 2; idx.push(a0, a1, a0 + 1, a1, a1 + 1, a0 + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 葉状サンゴ（ウスコモン・ハマサンゴの葉状）：波打つ薄い葉が起き上がって重なる。高さ ≒ 0.5 */
export function buildFoliGeo(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const pals = [new THREE.Color(0.42, 0.38, 0.24), new THREE.Color(0.4, 0.36, 0.4), new THREE.Color(0.34, 0.4, 0.26)];
  const cb = pals[Math.floor(R() * pals.length)], c = new THREE.Color();
  const n = 6 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * 6.283 + R() * 0.5, rad = 0.12 + R() * 0.3, w = 0.28 + R() * 0.2, h = 0.3 + R() * 0.25, lean = 0.35 + R() * 0.4;
    const ox = Math.cos(ang) * rad, oz = Math.sin(ang) * rad, dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx, ph = R() * 6;
    const base = pos.length / 3, nu = 7, nv = 4;
    for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) {
      const fu = u / nu - 0.5, fv = v / nv;
      const edge = 1 - Math.pow(Math.abs(fu) * 2, 2) * 0.5 + 0.12 * Math.sin(fu * 9 + ph) * fv;
      const hh = h * fv * edge;
      const x = ox + px * fu * w * (1 + fv * 0.3) + dx * (lean * fv * h + 0.05 * Math.sin(fu * 8 + ph) * fv);
      const z = oz + pz * fu * w * (1 + fv * 0.3) + dz * (lean * fv * h + 0.05 * Math.sin(fu * 8 + ph) * fv);
      pos.push(x, hh, z);
      c.copy(cb).lerp(new THREE.Color(0.85, 0.8, 0.7), Math.pow(fv, 3) * 0.7).multiplyScalar(0.75 + 0.3 * R());
      col.push(c.r, c.g, c.b);
    }
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      const a = base + v * (nu + 1) + u, b = a + 1, d = a + nu + 1, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 軟サンゴ（ウミトサカ・ウミアザミ）：太い幹から丸い指状の枝が分かれる。淡いクリーム〜褐色。高さ ≒ 0.35 */
export function buildSoftGeo(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const T = tubeBuilder();
  const pals: [THREE.Color, THREE.Color][] = [
    [new THREE.Color(0.4, 0.33, 0.26), new THREE.Color(0.6, 0.55, 0.46)],
    [new THREE.Color(0.32, 0.3, 0.24), new THREE.Color(0.5, 0.48, 0.4)],
    [new THREE.Color(0.5, 0.36, 0.38), new THREE.Color(0.8, 0.65, 0.62)],
  ];
  const [cb, ct] = pals[Math.floor(R() * pals.length)];
  const o = new THREE.Vector3(0, 0, 0);
  const top = new THREE.Vector3((R() - 0.5) * 0.06, 0.2, (R() - 0.5) * 0.06);
  T.seg(o, top, 0.09, 0.07, cb, cb);
  const n = 7 + Math.floor(R() * 6);
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, el = 0.4 + R() * 0.9;
    const d = new THREE.Vector3(Math.cos(a) * Math.cos(el) * 0.9, Math.sin(el), Math.sin(a) * Math.cos(el) * 0.9).normalize();
    const e1 = top.clone().addScaledVector(d, 0.1 + R() * 0.07);
    T.seg(top, e1, 0.06, 0.05, cb, cb);
    for (let k = 0; k < 2 + Math.floor(R() * 2); k++) {
      const d2 = d.clone().add(new THREE.Vector3((R() - 0.5) * 0.9, R() * 0.4, (R() - 0.5) * 0.9)).normalize();
      T.seg(e1, e1.clone().addScaledVector(d2, 0.08 + R() * 0.07), 0.045, 0.04, cb, ct);
    }
  }
  return T.done();
}

/** 藻：variant 0 ホンダワラ（褐色の小さな枝と気泡）／1 サボテングサ（白っぽい小節の連なり）／2 イワヅタ・ミル（緑の房）。高さ ≒ 0.3 */
export function buildAlgaeGeo(seed: number, variant = 0): THREE.BufferGeometry {
  const R = rng(seed);
  const T = tubeBuilder();
  const v = variant % 3;
  const cb = v === 0 ? new THREE.Color(0.32, 0.22, 0.1) : v === 1 ? new THREE.Color(0.5, 0.5, 0.42) : new THREE.Color(0.18, 0.3, 0.12);
  const ct = v === 0 ? new THREE.Color(0.5, 0.36, 0.16) : v === 1 ? new THREE.Color(0.78, 0.78, 0.68) : new THREE.Color(0.22, 0.3, 0.14);
  const n = v === 1 ? 7 : 10;
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, tilt = 0.15 + R() * 0.5;
    const d = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    let p = new THREE.Vector3((R() - 0.5) * 0.1, 0, (R() - 0.5) * 0.1);
    const segs = v === 1 ? 5 : 3;
    for (let k = 0; k < segs; k++) {
      const len = v === 1 ? 0.05 : 0.09 + R() * 0.05;
      const q = p.clone().addScaledVector(d, len);
      T.seg(p, q, v === 1 ? 0.035 : 0.015, v === 1 ? 0.03 : 0.012, cb, k === segs - 1 ? ct : cb);
      if (v !== 1 && R() < 0.8) T.seg(q, q.clone().add(new THREE.Vector3((R() - 0.5) * 0.14, 0.05 + R() * 0.07, (R() - 0.5) * 0.14)), 0.012, 0.008, cb, ct);
      d.add(new THREE.Vector3((R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4)).normalize();
      p = q;
    }
  }
  return T.done();
}

/** 小さな丸い群体（塊状サンゴの頭・被覆状の盛り上がり）：低ポリの凸凹ドーム。くすんだ黄土・オリーブ・灰紫のまだら */
export function buildDomeGeo(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const g = mergeVertices(new THREE.IcosahedronGeometry(0.5, 1).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position as THREE.BufferAttribute;
  const cols: number[] = [];
  const pals: [number, number, number][] = [[0.55, 0.43, 0.24], [0.45, 0.42, 0.27], [0.5, 0.4, 0.42], [0.55, 0.5, 0.42], [0.4, 0.46, 0.3]];
  const pal = pals[Math.floor(R() * pals.length)];
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const nz = fbm3(v.x * 6, v.y * 6, v.z * 6, 2, seed);
    const r = 1 + 0.18 * nz + 0.1 * Math.sin(v.x * 30 + seed) * Math.sin(v.z * 30);
    const y = Math.max(v.y, -0.1) * 0.75;
    p.setXYZ(i, v.x * r, y * r + 0.1, v.z * r);
    const m = 0.75 + 0.5 * (nz + 0.5);
    cols.push(pal[0] * m, pal[1] * m, pal[2] * m);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

/** 管を足す共通の道具（3 角の管） */
function tubeBuilder() {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  const seg = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, ca: THREE.Color, cb: THREE.Color) => {
    const d = b.clone().sub(a).normalize();
    const u = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0).cross(d).normalize();
    const w = d.clone().cross(u);
    const i0 = pos.length / 3;
    for (const [p, r, cc] of [[a, ra, ca], [b, rb, cb]] as [THREE.Vector3, number, THREE.Color][]) {
      c.copy(cc);
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2;
        pos.push(p.x + (u.x * Math.cos(ang) + w.x * Math.sin(ang)) * r, p.y + (u.y * Math.cos(ang) + w.y * Math.sin(ang)) * r, p.z + (u.z * Math.cos(ang) + w.z * Math.sin(ang)) * r);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let k = 0; k < 3; k++) { const k2 = (k + 1) % 3; idx.push(i0 + k, i0 + 3 + k, i0 + k2, i0 + k2, i0 + 3 + k, i0 + 3 + k2); }
  };
  const done = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return { seg, done };
}

/** ハナヤサイサンゴ（ミドリイシ類の小さな分岐が半球に密）：太く短い枝が放射状。先端が淡い（縁の白）。高さ ≒ 0.5 */
export function buildCauliGeo(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const T = tubeBuilder();
  const pals: [THREE.Color, THREE.Color][] = [
    [new THREE.Color(0.5, 0.36, 0.3), new THREE.Color(0.85, 0.7, 0.62)], // 淡い褐色ピンク
    [new THREE.Color(0.42, 0.36, 0.22), new THREE.Color(0.78, 0.74, 0.55)], // 黄土
    [new THREE.Color(0.36, 0.33, 0.3), new THREE.Color(0.7, 0.64, 0.58)], // 灰褐色
  ];
  const [cb, ct] = pals[Math.floor(R() * pals.length)];
  const o = new THREE.Vector3(0, 0.04, 0);
  const n = 18;
  for (let i = 0; i < n; i++) {
    const phi = Math.acos(1 - R() * 0.95), th = R() * 6.283;
    const d = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
    const e = o.clone().addScaledVector(d, 0.2 + R() * 0.08);
    T.seg(o, e, 0.05, 0.045, cb, cb);
    for (let k = 0; k < 2; k++) {
      const d2 = d.clone().add(new THREE.Vector3((R() - 0.5) * 0.9, (R() - 0.3) * 0.5, (R() - 0.5) * 0.9)).normalize();
      T.seg(e, e.clone().addScaledVector(d2, 0.1 + R() * 0.05), 0.04, 0.03, cb, ct);
    }
  }
  return T.done();
}

/** ウミウチワ・ヤギ：平面の中で分岐する細い枝の網（扇）。高さ 1、幅 ≒ 1。紫〜橙のくすんだ色 */
export function buildFanGeo(seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  const T = tubeBuilder();
  const pals: [THREE.Color, THREE.Color][] = [
    [new THREE.Color(0.38, 0.22, 0.32), new THREE.Color(0.62, 0.4, 0.5)],
    [new THREE.Color(0.5, 0.28, 0.16), new THREE.Color(0.8, 0.55, 0.3)],
    [new THREE.Color(0.35, 0.3, 0.3), new THREE.Color(0.6, 0.55, 0.5)],
  ];
  const [cb, ct] = pals[Math.floor(R() * pals.length)];
  const grow = (p: THREE.Vector3, ang: number, len: number, rad: number, depth: number) => {
    const e = new THREE.Vector3(p.x + Math.sin(ang) * len, p.y + Math.cos(ang) * len, p.z + (R() - 0.5) * 0.02);
    T.seg(p, e, rad, rad * 0.8, depth > 2 ? cb : ct, depth > 2 ? cb : ct);
    if (depth <= 0) return;
    const n = R() < 0.25 ? 3 : 2;
    for (let i = 0; i < n; i++) grow(e, ang + (i - (n - 1) / 2) * (0.5 + R() * 0.3) + (R() - 0.5) * 0.2, len * 0.78, rad * 0.8, depth - 1);
  };
  const base = new THREE.Vector3(0, 0, 0);
  const stem = new THREE.Vector3(0, 0.12, 0);
  T.seg(base, stem, 0.03, 0.025, cb, cb);
  grow(stem, 0, 0.26, 0.022, 4);
  return T.done();
}

/** 別種の形。knob：コモンサンゴ（小さな球状の突起の塊）／ginger：ショウガサンゴ（立ち上がる板）／favi：キクメイシ（半球で目地状）／massive：ハマサンゴ（なめらかな塊、環礁状）。高さ ≒ 0.5 */
export function buildShapeGeo(kind: 'knob' | 'ginger' | 'favi' | 'massive', seed: number): THREE.BufferGeometry {
  const R = rng(seed);
  if (kind === 'ginger') {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const c = new THREE.Color(), cb = new THREE.Color(0.5, 0.44, 0.28), ct = new THREE.Color(0.75, 0.68, 0.5);
    const n = 7 + Math.floor(R() * 5);
    for (let i = 0; i < n; i++) {
      const ox = (R() - 0.5) * 0.5, oz = (R() - 0.5) * 0.5, a = R() * 3.14, w = 0.12 + R() * 0.16, h = 0.35 + R() * 0.3, ph = R() * 6;
      const dx = Math.cos(a), dz = Math.sin(a), base = pos.length / 3, nu = 4, nv = 4;
      for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) {
        const fu = u / nu - 0.5, fv = v / nv;
        const hh = h * fv * (1 + 0.25 * Math.sin(fu * 10 + ph) * fv);
        pos.push(ox + dx * fu * w * 2 + Math.sin(fv * 3 + ph) * 0.03, hh, oz + dz * fu * w * 2);
        c.copy(cb).lerp(ct, Math.pow(fv, 2)).multiplyScalar(0.8 + 0.3 * R()); col.push(c.r, c.g, c.b);
      }
      for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const q = base + v * (nu + 1) + u; idx.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const detail = 2;
  let g: THREE.BufferGeometry = mergeVertices(new THREE.IcosahedronGeometry(0.5, detail).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position as THREE.BufferAttribute;
  const ph = R() * 50;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < -0.05) y = -0.05; // 下は地面に埋める
    const r0 = Math.hypot(x, z);
    let k = 1;
    if (kind === 'massive') {
      k = 1 + 0.12 * (fbm3(x * 2.5 + ph, y * 2.5, z * 2.5, 2, 3));
      if (y > 0.1) y -= 0.1 * Math.exp(-r0 * r0 * 40); // 頂の凹み＝環礁状
    } else if (kind === 'favi') {
      k = 1 + 0.03 * fbm3(x * 3 + ph, y * 3, z * 3, 2, 5);
    }
    p.setXYZ(i, x * k, y * (kind === 'knob' ? 0.8 : 0.85) * k, z * k);
  }
  // 色：褐〜黄土〜灰緑
  const cols: THREE.Color[] = [new THREE.Color(0.48, 0.4, 0.26), new THREE.Color(0.4, 0.42, 0.3), new THREE.Color(0.5, 0.36, 0.3)];
  const cb = cols[Math.floor(R() * 3)], cc2: number[] = [], c = new THREE.Color();
  if (kind === 'knob') {
    // 小さな球状の突起を表面に散らす
    const parts: THREE.BufferGeometry[] = [g];
    const base = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 38; i++) {
      const a = R() * 6.283, el = Math.acos(1 - R() * 0.95), r = 0.1 + R() * 0.05;
      const q = base.clone().scale(r, r, r).translate(Math.sin(el) * Math.cos(a) * 0.44, Math.cos(el) * 0.38 + 0.02, Math.sin(el) * Math.sin(a) * 0.44);
      parts.push(q.toNonIndexed());
    }
    g = mergeGeoms(parts.map((q) => (q.index ? q.toNonIndexed() : q)));
  }
  const pn = g.attributes.position;
  for (let i = 0; i < pn.count; i++) { c.copy(cb).multiplyScalar(0.8 + 0.3 * (kind === 'knob' ? Math.min(1, Math.max(0, pn.getY(i) * 1.2)) : 0.5) + (kind === 'favi' ? 0.25 * fbm3(pn.getX(i) * 9 + ph, pn.getY(i) * 9, pn.getZ(i) * 9, 2, 6) : 0.12 * fbm3(pn.getX(i) * 3 + ph, pn.getY(i) * 3, pn.getZ(i) * 3, 2, 8))); cc2.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cc2, 3));
  g.computeVertexNormals();
  const uv2: number[] = [];
  for (let i = 0; i < pn.count; i++) uv2.push(pn.getX(i) * 2.4 + pn.getY(i) * 1.3, pn.getZ(i) * 2.4 - pn.getY(i) * 1.3);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2));
  return g;
}
