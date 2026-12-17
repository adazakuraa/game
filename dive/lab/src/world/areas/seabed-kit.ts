// 海底の部品（流氷の入り江・海藻の森が使う）：砂礫の地形と岩（転石・根）。reef.ts と同じ作り方で、色・起伏・岩の付き方を引数で変える。
// 地形は高さの関数 height(x,z) から作り、岩（Boulder）を重ねた高さを floor() で返す（カメラと魚の床）。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../../water/optics';
import { fbm3, vnoise, rng } from '../noise';
import { mergeGeoms, tex } from '../reef';

export const SEA_SIZE = 160;

export type Boulder = { x: number; z: number; r: number; h: number; seed: number; y: number };

export type SeabedOpts = {
  /** 岩を除く地面の高さ */
  height(x: number, z: number): number;
  boulders: Boulder[];
  /** 砂・礫の色の掛け率 */
  sandTint: [number, number, number];
  /** 岩の色の掛け率 */
  rockTint: [number, number, number];
  /** 岩の上面に載る藻（膜）の色 */
  algaeUp: [number, number, number];
  /** 岩の側面・陰の色（サンゴモ・付着物） */
  algaeSide: [number, number, number];
  /** 岩の上面の藻の量 0..1 */
  algaeAmount: number;
  /** 地面の「礫・岩盤」の割合の底上げ 0..1（岩の多い海底ほど大きい） */
  cobble: number;
  /** 砂紋の強さ 0..1 */
  ripple: number;
  /** 岩の表面の凹凸の細かさ（既定 1） */
  knobScale?: number;
};

export class Seabed {
  readonly group = new THREE.Group();
  private hmap: Float32Array;
  private readonly HN = 320;
  constructor(private o: SeabedOpts) {
    const N = this.HN;
    this.hmap = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / (N - 1) - 0.5) * SEA_SIZE, z = (j / (N - 1) - 0.5) * SEA_SIZE;
      this.hmap[j * N + i] = this.ground(x, z);
    }
    this.buildTerrain();
    this.buildRocks();
  }

  /** 地面の高さ。岩の根元は少し掘れる */
  ground(x: number, z: number): number {
    let h = this.o.height(x, z);
    for (const r of this.o.boulders) {
      const d = Math.hypot(x - r.x, z - r.z);
      if (d > r.r * 2.4) continue;
      h -= Math.exp(-Math.pow((d - r.r * 1.0) / (r.r * 0.4), 2)) * Math.min(0.35, r.r * 0.07);
    }
    return h;
  }

  floor(x: number, z: number): number {
    const N = this.HN;
    const fi = (x / SEA_SIZE + 0.5) * (N - 1), fj = (z / SEA_SIZE + 0.5) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const a = this.hmap[j * N + i], b = this.hmap[j * N + i + 1], c = this.hmap[(j + 1) * N + i], d = this.hmap[(j + 1) * N + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }

  private buildTerrain() {
    const o = this.o;
    const seg = 256;
    const g = new THREE.PlaneGeometry(SEA_SIZE, SEA_SIZE, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, this.ground(x, z));
      let occ = 1;
      for (const r of o.boulders) {
        const d = Math.hypot(x - r.x, z - r.z);
        if (d > r.r * 2.5) continue;
        const t = Math.max(0, d - r.r * 0.8) / (r.r * 0.9);
        occ *= 1 - 0.6 * Math.exp(-t * 2.0) * Math.min(1, r.h / 1.5);
      }
      ao[i] = occ;
    }
    g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: tex('coast_sand_01', true), normalMap: tex('coast_sand_01_r', false), roughness: 0.95 });
    underwater(mat, {
      uniforms: {
        tRock: { value: tex('rock_boulder_cracked', true) }, tRockN: { value: tex('rock_boulder_cracked_r', false) },
        tGrav: { value: tex('coral_gravel', true) }, tGravN: { value: tex('coral_gravel_r', false) },
        uSandTint: { value: new THREE.Vector3(...o.sandTint) }, uRockTint: { value: new THREE.Vector3(...o.rockTint) },
        uCobble: { value: o.cobble }, uRip: { value: o.ripple },
      },
      vertexHead: `attribute float aAO; varying float vAO; varying vec3 vNW;`,
      vertexBegin: `#include <begin_vertex>\n vAO = aAO; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
      fragmentHead: /* glsl */ `
        uniform sampler2D tRock, tRockN, tGrav, tGravN; uniform vec3 uSandTint, uRockTint; uniform float uCobble, uRip;
        varying float vAO; varying vec3 vNW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125; }
      `,
    }, 'seabed');
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', /* glsl */ `
          vec2 wp = vWPos.xz;
          vec3 s1 = texture2D(map, wp / 2.4).rgb, s2 = texture2D(map, wp / 7.3 + 0.37).rgb;
          vec3 sand = mix(s1, s2, 0.45) * uSandTint;
          float macro = fb(wp * 0.05), macro2 = fb(wp * 0.17 + 7.0);
          sand *= 0.78 + 0.44 * macro;
          // 礫・岩盤：まだらに、岩の近くほど多い。高さで混ぜて境目を粒で切る
          vec3 gv = texture2D(tGrav, wp / 1.7).rgb * uSandTint * 1.1;
          vec3 rk = texture2D(tRock, wp / 3.1).rgb * uRockTint;
          float cw = clamp(uCobble + smoothstep(0.5, 0.75, macro2) * 0.7 + (1.0 - vAO) * 1.3, 0.0, 1.0);
          float hS = texture2D(normalMap, wp / 2.4).b, hG = texture2D(tGravN, wp / 1.7).b;
          float grav = clamp((cw * 0.9 - 0.4 + (hG - hS) * 0.7) * 4.0 + 0.5, 0.0, 1.0) * step(0.03, cw);
          float rkw = smoothstep(0.65, 0.95, cw + (fb(wp * 0.6) - 0.5) * 0.5) * step(0.5, uCobble + 0.35);
          vec3 base = mix(sand, gv, grav);
          base = mix(base, rk * 1.1, rkw * 0.8);
          base = mix(base, base * vec3(0.82, 0.88, 0.7), smoothstep(0.55, 0.85, fb(wp * 0.11 + 13.0)) * 0.3);
          diffuseColor.rgb *= base * 1.25 * vAO;
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec2 tn = texture2D(normalMap, wp / 2.4).xy * 2.0 - 1.0;
            vec2 tg = texture2D(tGravN, wp / 1.7).xy * 2.0 - 1.0;
            vec2 tr = texture2D(tRockN, wp / 3.1).xy * 2.0 - 1.0;
            tn = mix(tn, tg * 1.4, grav); tn = mix(tn, tr * 1.3, rkw * 0.8);
            // 砂紋：細かい波（画面で潰れる細かさになったら消す）
            float pix = length(fwidth(vWPos.xz));
            float lod = 1.0 - smoothstep(0.06, 0.2, pix);
            float ph = dot(wp, vec2(0.8, 0.6)) * 6.2831 / 0.42 + fb(wp * 0.4) * 7.0;
            vec2 rg = vec2(0.8, 0.6) * cos(ph) * lod * uRip * (1.0 - grav) * 0.35;
            vec3 nW = normalize(vNW + vec3(tn.x, 0.0, -tn.y) * 0.6 + vec3(-rg.x, 0.0, -rg.y));
            normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
          }
        `);
    };
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildRocks() {
    const o = this.o;
    const parts: THREE.BufferGeometry[] = [];
    const hm = this.hmap, N = this.HN;
    for (const rk of o.boulders) {
      const det = rk.r > 4 ? 5 : rk.r > 1.4 ? 4 : 3;
      const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
      const p = g.attributes.position as THREE.BufferAttribute;
      const cover = new Float32Array(p.count * 3);
      const v = new THREE.Vector3();
      const sd = rk.seed;
      const rr = rng(sd * 97 + 3);
      // 角ばった転石：大きなゆがみ＋面（平らな割れ面）＋割れ目
      const nf = 9 + Math.floor(rr() * 6);
      const asp = 0.82 + rr() * 0.4, rot = rr() * 6.28; // 横に細長い
      const facets: THREE.Vector3[] = [];
      for (let k = 0; k < nf; k++) facets.push(new THREE.Vector3(rr() - 0.5, (rr() - 0.4) * 0.8, rr() - 0.5).normalize());
      const ks = o.knobScale ?? 1;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const big = fbm3(v.x * 1.2, v.y * 1.2, v.z * 1.2, 3, sd);
        const ridge = 1 - Math.abs(fbm3(v.x * 3.3, v.y * 3.3, v.z * 3.3, 3, sd + 5));
        const fine = fbm3(v.x * 10 * ks, v.y * 10 * ks, v.z * 10 * ks, 2, sd + 9);
        // 面で削る：各面の向きに内積が大きい所を平らに（半径の上限を面の向きごとに決める）
        let cut = 9;
        for (const f of facets) { const dd = v.dot(f); if (dd > 0.15) cut = Math.min(cut, 0.72 / dd); }
        let r = Math.min(1 + big * 0.5 + (ridge - 0.6) * 0.1 + fine * 0.05, cut);
        if (v.y < 0.1) r *= 0.85 + 0.15 * Math.max(0, (v.y + 1) / 1.1);
        const lx = v.x * r * rk.r * asp, lz = v.z * r * rk.r / asp;
        const x = lx * Math.cos(rot) - lz * Math.sin(rot), z = lx * Math.sin(rot) + lz * Math.cos(rot), y = Math.max(v.y * r * rk.h, -rk.h * 0.4);
        const wx = x + rk.x, wz = z + rk.z, wy = y + rk.y + rk.h * 0.1;
        p.setXYZ(i, wx, wy, wz);
        const up = v.y;
        const cav = Math.max(0, -(ridge - 0.6) * 1.7 - fine * 0.6);
        cover[i * 3] = Math.max(0, up) * (0.55 + 0.45 * vnoise(wx * 0.8, wz * 0.8, sd)) * o.algaeAmount;
        cover[i * 3 + 1] = Math.max(0, 1 - Math.abs(up) * 1.3) * (0.5 + 0.5 * vnoise(wx * 1.2 + 5, wy * 1.2, sd));
        cover[i * 3 + 2] = Math.min(1, cav + Math.max(0, -up) * 0.55);
        const gi = Math.round((wx / SEA_SIZE + 0.5) * (N - 1)), gj = Math.round((wz / SEA_SIZE + 0.5) * (N - 1));
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = gi + di, jj = gj + dj;
          if (ii >= 0 && jj >= 0 && ii < N && jj < N) hm[jj * N + ii] = Math.max(hm[jj * N + ii], wy);
        }
      }
      g.setAttribute('aCover', new THREE.BufferAttribute(cover, 3));
      g.computeVertexNormals();
      parts.push(g);
    }
    if (!parts.length) return;
    const merged = mergeGeoms(parts);
    const mat = new THREE.MeshStandardMaterial({ map: tex('rock_boulder_cracked', true), normalMap: tex('rock_boulder_cracked_r', false), roughness: 0.9 });
    underwater(mat, {
      uniforms: {
        tReef: { value: tex('coral_ground_02', true) },
        uRockTint: { value: new THREE.Vector3(...o.rockTint) },
        uAlgaeUp: { value: new THREE.Vector3(...o.algaeUp) }, uAlgaeSide: { value: new THREE.Vector3(...o.algaeSide) },
      },
      vertexHead: `attribute vec3 aCover; varying vec3 vCover; varying vec3 vNW;`,
      vertexBegin: `#include <begin_vertex>\n vCover = aCover; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
      fragmentHead: /* glsl */ `
        uniform sampler2D tReef; uniform vec3 uRockTint, uAlgaeUp, uAlgaeSide; varying vec3 vCover; varying vec3 vNW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
          vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
          return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
        }
      `,
    }, 'seabed-rock');
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', /* glsl */ `
          vec3 nw = normalize(vNW);
          vec3 rock = mix(tri(map, vWPos, nw, 0.5), tri(map, vWPos, nw, 0.15), 0.4) * uRockTint;
          float mott = 0.7 + 0.6 * vn(vWPos.xz * 0.2 + vWPos.y * 0.1);
          rock *= mott * (0.88 + 0.24 * vn(vWPos.xy * 1.7 + vWPos.z));
          vec3 reefC = tri(tReef, vWPos, nw, 0.7);
          float up = smoothstep(0.25, 0.7, vCover.x + (vn(vWPos.xz * 2.4) - 0.5) * 0.5);
          float side = smoothstep(0.35, 0.8, vCover.y + (vn(vWPos.xy * 3.0 + vWPos.z) - 0.5) * 0.7);
          vec3 c = rock;
          c = mix(c, uAlgaeSide * (0.6 + 0.6 * reefC.r), side * 0.55);
          c = mix(c, uAlgaeUp * (0.65 + 0.7 * reefC.g), up * 0.8);
          c *= 1.0 - vCover.z * 0.6;
          diffuseColor.rgb *= c * 1.3;
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec3 nw2 = normalize(vNW);
            vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
            vec2 tx = texture2D(normalMap, vWPos.zy * 0.5).xy * 2.0 - 1.0;
            vec2 ty = texture2D(normalMap, vWPos.xz * 0.5).xy * 2.0 - 1.0;
            vec2 tz = texture2D(normalMap, vWPos.xy * 0.5).xy * 2.0 - 1.0;
            vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
            nw2 = normalize(nw2 + pert * 0.85);
            normal = normalize((viewMatrix * vec4(nw2, 0.0)).xyz);
          }
        `);
    };
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }
}
