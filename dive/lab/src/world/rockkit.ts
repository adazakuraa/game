// 岩礁とドロップオフが共有する部品：角のある転石・岩の材質（藻・サンゴモ・海綿・砂）・ウニ・藻の房・ウチワサンゴ・樽海綿・GLB の配置。
// 既存の reef.ts / plants.ts は書き換えず、同じ考え方（焼き込んだ「場所の性質」＋世界座標の模様）で作る。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater, OPTICS } from '../water/optics';
import { tex, mergeGeoms } from './reef';
import { fbm3, rng, vnoise } from './noise';

export { mergeGeoms };

// ---------------------------------------------------------------- 高さの格子（岩を含む床）
export class HeightGrid {
  readonly data: Float32Array;
  constructor(readonly size: number, readonly n: number, base: (x: number, z: number) => number) {
    this.data = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      this.data[j * n + i] = base((i / (n - 1) - 0.5) * size, (j / (n - 1) - 0.5) * size);
    }
  }
  /** 岩の表面の点を書き込む（周りの 1 マスも埋める） */
  raise(x: number, y: number, z: number) {
    const N = this.n;
    const gi = Math.round((x / this.size + 0.5) * (N - 1)), gj = Math.round((z / this.size + 0.5) * (N - 1));
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = gi + di, jj = gj + dj;
      if (ii >= 0 && jj >= 0 && ii < N && jj < N) this.data[jj * N + ii] = Math.max(this.data[jj * N + ii], y);
    }
  }
  at(x: number, z: number): number {
    const N = this.n;
    const fi = (x / this.size + 0.5) * (N - 1), fj = (z / this.size + 0.5) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const a = this.data[j * N + i], b = this.data[j * N + i + 1], c = this.data[(j + 1) * N + i], d = this.data[(j + 1) * N + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
}

// ---------------------------------------------------------------- 転石
export type Boulder = {
  x: number; y: number; z: number; // 中心
  rx: number; ry: number; rz: number; // 半径
  yaw: number; seed: number;
  angular: number; // 0=丸い花崗岩, 1=角ばった玄武岩の塊
  tone: number; // 0=暗い玄武岩, 1=明るい花崗岩
  det?: number;
  tilt?: number; // 傾き（ラジアン）
};

export type SpotList = { p: THREE.Vector3; n: THREE.Vector3; cav: number }[];

/** 角のある転石 1 個。平面で切った多面体と球を混ぜ、割れ目と凹凸を足す。表面の点を `grid` と `spots` へ渡す */
export function boulderGeo(b: Boulder, grid: HeightGrid | null, spots: SpotList | null): THREE.BufferGeometry {
  const det = b.det ?? (Math.max(b.rx, b.rz) > 2 ? 11 : 6);
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position as THREE.BufferAttribute;
  const R = rng(b.seed * 7 + 1);
  // 切り口の平面：上面（平ら）と横・斜めの面
  const planes: { n: THREE.Vector3; d: number }[] = [{ n: new THREE.Vector3(0, 1, 0), d: 0.72 + R() * 0.2 }];
  const k = 8 + Math.floor(R() * 4);
  for (let i = 0; i < k; i++) {
    const th = R() * Math.PI * 2, el = (R() - 0.35) * 1.3;
    planes.push({ n: new THREE.Vector3(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el)), d: 0.6 + R() * 0.28 });
  }
  const cover = new Float32Array(p.count * 4);
  const v = new THREE.Vector3();
  const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
  const tilt = b.tilt ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt);
  const sd = b.seed;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let rp = 3;
    for (const pl of planes) {
      const c = v.dot(pl.n);
      if (c > 0.04) rp = Math.min(rp, pl.d / c);
    }
    rp = Math.min(rp, 1.35);
    const round = 1 + 0.12 * (fbm3(v.x * 1.4, v.y * 1.4, v.z * 1.4, 2, sd) - 0.5);
    let r = round + (rp - round) * b.angular;
    const ridge = 1 - Math.abs(fbm3(v.x * 3.3, v.y * 3.3, v.z * 3.3, 3, sd + 5)); // 割れ目の筋
    const fine = fbm3(v.x * 11, v.y * 11, v.z * 11, 2, sd + 9);
    r *= 1 + (ridge - 0.65) * 0.22 + (fine - 0.5) * 0.09 + (fbm3(v.x * 2.2 + 5, v.y * 2.2, v.z * 2.2, 3, sd + 13) - 0.5) * 0.35 * (0.4 + 0.6 * (1 - b.angular * 0.5));
    if (v.y < -0.1) r *= 0.9; // 底は少し引っ込む（暗い隙間）
    // ローカル → 世界（傾き x・向き yaw）
    let lx = v.x * r * b.rx, ly = v.y * r * b.ry, lz = v.z * r * b.rz;
    const ty = ly * ct - lz * st, tz = ly * st + lz * ct;
    ly = ty; lz = tz;
    const wx = b.x + lx * cy - lz * sy, wz = b.z + lx * sy + lz * cy, wy = b.y + ly;
    p.setXYZ(i, wx, wy, wz);
    const up = v.y;
    const cav = Math.max(0, -(ridge - 0.62) * 1.7 - (fine - 0.5) * 0.8) + Math.max(0, -up) * 0.7;
    cover[i * 4] = Math.max(0, up + 0.15) * (0.55 + 0.45 * vnoise(wx * 0.8, wz * 0.8, sd)); // 上面の藻
    cover[i * 4 + 1] = Math.max(0, 1 - Math.abs(up) * 1.3) * (0.4 + 0.6 * vnoise(wx * 1.3 + 5, wy * 1.3, sd)); // 側面のサンゴモ
    cover[i * 4 + 2] = Math.min(1, cav);
    cover[i * 4 + 3] = b.tone;
    if (grid) grid.raise(wx, wy, wz);
    if (spots && up > 0.25 && i % 4 === 0) spots.push({ p: new THREE.Vector3(wx, wy, wz), n: new THREE.Vector3(v.x, up, v.z).normalize(), cav: Math.min(1, cav) });
  }
  g.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  g.setAttribute('aSand', new THREE.BufferAttribute(new Float32Array(p.count), 1));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- 岩・砂の材質
export type RockMode = 'rocky' | 'wall';
/**
 * 岩・砂・壁の共通の材質。頂点属性 aCover=(上面の藻, 側面のサンゴモ, くぼみ, 色調 0 暗い玄武岩〜1 明るい花崗岩)、aSand=砂の割合。
 * mode 'rocky'：褐藻・紅藻・サンゴモ・フジツボ。mode 'wall'：海綿・ホヤ・サンゴモの付いた暗い壁。
 */
export function rockMaterial(mode: RockMode): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: tex('rock_boulder_cracked', true), normalMap: tex('rock_boulder_cracked_r', false), roughness: 0.92 });
  const sand = tex('coast_sand_01', true), sandN = tex('coast_sand_01_r', false);
  const grav = tex('coral_gravel', true);
  underwater(mat, {
    uniforms: { tSand: { value: sand }, tSandN: { value: sandN }, tGrav: { value: grav }, uMode: { value: mode === 'wall' ? 1 : 0 } },
    vertexHead: `attribute vec4 aCover; attribute float aSand; varying vec4 vCover; varying float vSand; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vCover = aCover; vSand = aSand; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: /* glsl */ `
      uniform sampler2D tSand, tSandN, tGrav; uniform float uMode; varying vec4 vCover; varying float vSand; varying vec3 vNW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125; }
      float vn3(vec3 p){ return mix(vn(p.xy + p.z*7.3), vn(p.yz*1.3 + p.x*5.1 + 9.0), 0.5); }
      vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
      }
      // 丸い斑点（海綿・フジツボ・ホヤ）：セルごとの円。大きさ s、密度 dens
      float dots(vec3 p, vec3 n, float s, float dens, float seed) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        float acc = 0.0;
        for (int k = 0; k < 3; k++) {
          vec2 q = (k == 0 ? p.zy : (k == 1 ? p.xz : p.xy)) / s + seed;
          vec2 i = floor(q), f = fract(q);
          float hv = h21(i + seed);
          vec2 c = vec2(h21(i + 3.1), h21(i + 7.7));
          float d = length(f - (0.25 + 0.5 * c));
          float rad = 0.12 + 0.25 * h21(i + 1.9);
          float on = step(1.0 - dens, hv);
          acc += w[k] * on * (1.0 - smoothstep(rad * 0.7, rad, d));
        }
        return acc;
      }
    `,
  }, 'rockkit-' + mode);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec3 rk = mix(tri(map, vWPos, nw, 0.42), tri(map, vWPos, nw, 0.12), 0.45);
        float lum = dot(rk, vec3(0.333));
        float tone = vCover.w;
        // 色調：玄武岩は暗い青灰色、花崗岩は明るい灰褐色（斑のある石英・長石）
        vec3 basalt = vec3(0.17, 0.17, 0.19) * (0.6 + lum * 1.3);
        vec3 granite = vec3(0.62, 0.57, 0.51) * (0.5 + lum * 1.0);
        vec3 c = mix(basalt, granite, smoothstep(0.2, 0.8, tone));
        float mott = 0.78 + 0.44 * vn(vWPos.xz * 0.16 + vWPos.y * 0.2);
        float strata = 0.9 + 0.1 * sin(vWPos.y * 2.7 + vn(vWPos.xz * 0.3) * 4.0);
        c *= mott * strata;
        float cav = vCover.z;
        if (uMode < 0.5) {
          // 岩礁：上面は褐藻の膜（オリーブ褐色）、側面はサンゴモ（ピンク）、ところどころ紅藻（赤褐色）とフジツボ（白）
          float turf = smoothstep(0.22, 0.7, vCover.x + (fb(vWPos.xz * 2.1 + vWPos.y) - 0.5) * 0.6);
          vec3 brown = vec3(0.4, 0.27, 0.1) * (0.8 + 0.5 * lum);
          vec3 red = vec3(0.45, 0.12, 0.1) * (0.8 + 0.6 * lum);
          vec3 turfC = mix(brown, red, smoothstep(0.45, 0.7, vn(vWPos.xz * 0.4 + 5.0)));
          float cor = smoothstep(0.3, 0.7, vCover.y + (vn3(vWPos * 1.9) - 0.5) * 0.6);
          vec3 pink = vec3(0.62, 0.34, 0.45) * (0.75 + 0.5 * lum);
          c = mix(c, pink, cor * (1.0 - turf) * 0.7);
          c = mix(c, turfC, turf * 0.85);
          float bar = dots(vWPos, nw, 0.035, 0.4, 3.0) * smoothstep(0.15, 0.5, vCover.y + (1.0 - vCover.x) * 0.3) * step(0.2, vn3(vWPos * 0.7));
          c = mix(c, vec3(0.62, 0.58, 0.5), bar * 0.7);
          // 付着生物のモザイク（写真：橙・白・ピンク・クリームの海綿とサンゴモが岩を覆う）。側面・くぼみほど多い
          float mz = fb(vWPos.xy * 2.6 + vWPos.zy * 1.9 + 3.0) + (vn3(vWPos * 7.0) - 0.5) * 0.35;
          float cov = smoothstep(0.2, 0.6, vCover.y * 0.9 + (1.0 - vCover.x) * 0.45 + cav * 0.3);
          vec3 enc = mix(vec3(0.85, 0.42, 0.12), vec3(0.8, 0.75, 0.62), smoothstep(0.45, 0.6, vn(vWPos.xz * 1.5 + vWPos.y)));
          enc = mix(enc, vec3(0.8, 0.25, 0.45), smoothstep(0.55, 0.7, vn(vWPos.yz * 1.7 + 9.0)));
          c = mix(c, enc * (0.55 + 0.7 * lum), smoothstep(0.46, 0.58, mz) * cov * 1.0);
        } else {
          // 礁の石灰岩：上面は褐色の藻の膜と珊瑚礫、壁（急な面）はサンゴモ・海綿（橙・赤・黄）・ホヤの付着
          float steep = smoothstep(0.12, 0.5, vCover.y);
          vec3 lime = vec3(0.55, 0.47, 0.36) * (0.55 + 0.9 * lum);
          vec3 gr = tri(tGrav, vWPos, nw, 0.5);
          lime = mix(lime, gr * vec3(0.95, 0.82, 0.6), 0.55);
          c = mix(lime, c * 1.2, steep * 0.7);
          float turfA = smoothstep(0.4, 0.8, vCover.x) * (1.0 - steep);
          c = mix(c, vec3(0.34, 0.27, 0.12) * (0.7 + 0.6 * lum), turfA * (0.35 + 0.4 * fb(vWPos.xz * 1.7)));
          float cor = smoothstep(0.25, 0.65, vCover.y + (vn3(vWPos * 1.2) - 0.5) * 0.7);
          c = mix(c, vec3(0.55, 0.3, 0.42) * (0.7 + 0.5 * lum), cor * 0.45 * steep);
          float fr = fb(vWPos.xy * 1.1 + vWPos.zy * 0.8 + 11.0) + (vn3(vWPos * 4.0) - 0.5) * 0.3;
          float pch1 = smoothstep(0.6, 0.7, fr) * steep;
          float fr2 = fb(vWPos.xz * 0.9 + vWPos.zy * 1.2 + 31.0) + (vn3(vWPos * 5.0) - 0.5) * 0.3;
          float pch2 = smoothstep(0.62, 0.72, fr2) * steep;
          vec3 spg = mix(vec3(0.8, 0.3, 0.05), vec3(0.65, 0.5, 0.06), step(0.75, vn(vWPos.xy * 0.3 + 3.0)));
          spg = mix(spg, vec3(0.65, 0.06, 0.1), step(0.55, vn(vWPos.yz * 0.25 + 8.0)));
          c = mix(c, spg * (0.6 + 0.6 * lum), pch1 * 0.8 * (1.0 - cav * 0.6));
          c = mix(c, vec3(0.6, 0.62, 0.72), pch2 * 0.5);
          float asc = dots(vWPos, nw, 0.08, 0.3, 6.0) * steep;
          c = mix(c, vec3(0.62, 0.64, 0.74), asc * 0.6);
          float asc2 = dots(vWPos, nw, 0.12, 0.2, 17.0) * steep;
          c = mix(c, vec3(0.7, 0.22, 0.36), asc2 * 0.6);
        }
        c *= 1.0 - cav * 0.62;
        // 砂：白っぽい石灰質（岩礁は黄褐色）に細かい貝殻と小石
        vec2 wp = vWPos.xz;
        vec3 s1 = texture2D(tSand, wp / 2.7).rgb, s2 = texture2D(tSand, wp / 7.9 + 0.37).rgb;
        vec3 sd = mix(s1, s2, 0.45) * (0.8 + 0.4 * fb(wp * 0.05));
        vec3 gv = texture2D(tGrav, wp / 2.1).rgb;
        sd = mix(sd, gv * 0.9, smoothstep(0.55, 0.85, fb(wp * 0.22 + 7.0)) * 0.55);
        sd *= (uMode < 0.5) ? vec3(1.08, 1.0, 0.86) : vec3(1.0, 0.98, 0.92);
        float sm = smoothstep(0.35, 0.65, vSand + (fb(wp * 0.9) - 0.5) * 0.25);
        diffuseColor.rgb *= mix(c, sd, sm) * (uMode < 0.5 ? 1.35 : 1.9);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nw2 = normalize(vNW);
          vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
          vec2 tx = texture2D(normalMap, vWPos.zy * 0.45).xy * 2.0 - 1.0;
          vec2 ty = texture2D(normalMap, vWPos.xz * 0.45).xy * 2.0 - 1.0;
          vec2 tz = texture2D(normalMap, vWPos.xy * 0.45).xy * 2.0 - 1.0;
          vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          vec2 sn = texture2D(tSandN, vWPos.xz / 2.7).xy * 2.0 - 1.0;
          float smm = smoothstep(0.35, 0.65, vSand);
          pert = mix(pert, vec3(sn.x, 0.0, -sn.y) * 0.6, smm);
          nw2 = normalize(nw2 + pert * 0.8);
          normal = normalize((viewMatrix * vec4(nw2, 0.0)).xyz);
        }
      `);
  };
  return mat;
}

// ---------------------------------------------------------------- ウニ・ヒトデ
/** ウニ：扁平な殻＋細い棘。高さ 1 の単位で作る */
export function urchinGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.IcosahedronGeometry(0.5, 2); body.scale(1, 0.7, 1); body.translate(0, 0.35, 0);
  parts.push(body.toNonIndexed());
  const R = rng(5);
  for (let i = 0; i < 90; i++) {
    const th = R() * Math.PI * 2, y = R() * 0.97 + 0.03; // 上半球に多く
    const rr = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(th) * rr, y * 0.8, Math.sin(th) * rr).normalize();
    const len = 0.9 + R() * 0.55;
    const s = new THREE.ConeGeometry(0.02, len, 4, 1); s.translate(0, len / 2, 0);
    s.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
    s.translate(d.x * 0.42, 0.35 + d.y * 0.3, d.z * 0.42);
    parts.push(s.toNonIndexed());
  }
  for (const g of parts) { g.deleteAttribute('uv'); }
  return mergeGeoms(parts.map((g) => g.index ? g : g.setIndex(null)));
}

/** ヒトデ（5 本腕）。幅 1 の平らな星 */
export function starGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 === 0 ? 0.5 : 0.17;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.deleteAttribute('uv');
  return g;
}

// ---------------------------------------------------------------- 藻の房
/** 帯状の葉が根元から広がる房（高さ約 1）。葉は先が尖り、中ほどが広く、縁が波打つ。頂点色＝根元が暗く先が明るい。
 *  width は最大幅、blades は枚数。kelp=true で幅広の褐藻（コンブ・アラメ）、false で細い紅藻の房 */
export function tuftGeo(blades: number, width: number, seed: number, curl = 0.35): THREE.BufferGeometry {
  const R = rng(seed);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const segs = 9;
  for (let b = 0; b < blades; b++) {
    const th = R() * Math.PI * 2, lean = 0.15 + R() * 0.7, h = 0.5 + R() * 0.6, w = width * (0.5 + R() * 0.9);
    const ox = Math.cos(th), oz = Math.sin(th);
    const tx = -oz, tz = ox;
    const ph = R() * 6.28, wav = 0.02 + R() * 0.05;
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const out = lean * t * t * h + curl * t * t * t * h * 0.6;
      const cx = ox * out + ox * 0.03 + tx * Math.sin(t * 5 + ph) * wav, cz = oz * out + oz * 0.03 + tz * Math.sin(t * 5 + ph) * wav;
      const cy = t * h * (1 - 0.35 * lean * t);
      const prof = Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.95)), 0.7); // 中ほどが広く先が尖る
      const ww = w * prof * 0.5;
      const twist = Math.sin(t * 4 + ph) * 0.4 * ww;
      pos.push(cx - tx * ww, cy + twist, cz - tz * ww, cx + tx * ww, cy - twist, cz + tz * ww);
      const k = 0.4 + 0.6 * t;
      col.push(k, k, k, k, k, k);
    }
    for (let s = 0; s < segs; s++) {
      const a = base + s * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 揺れる藻の材質（インスタンス色×頂点色）。先端ほど大きく揺れる */
export function swayMaterial(key: string, amp = 0.12): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  underwater(m, {
    vertexBegin: `#include <begin_vertex>
      {
        float k = transformed.y;
        vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        float ph = uTime * 1.3 + ip.x * 0.7 + ip.z * 0.5;
        transformed.x += sin(ph + k * 2.0) * k * k * ${amp.toFixed(3)};
        transformed.z += cos(ph * 0.8 + k * 1.7) * k * k * ${(amp * 0.7).toFixed(3)};
      }`,
    vertexHead: `uniform float uTime;`,
  }, key);
  return m;
}
export { OPTICS };

// ---------------------------------------------------------------- ウチワサンゴ（網目の扇）
/** 枝分かれする網目を描いた透過テクスチャ（扇の形）。白＝網、透明＝すき間 */
export function fanTexture(): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d')!;
  c.clearRect(0, 0, S, S);
  const R = rng(77);
  c.lineCap = 'round';
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    if (depth > 7 || len < 3) return;
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.1, w);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    const n = depth < 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * (0.55 - depth * 0.03) + (R() - 0.5) * 0.25;
      branch(x2, y2, a + spread, len * (0.72 + R() * 0.12), w * 0.72, depth + 1);
    }
  };
  branch(S / 2, S - 4, -Math.PI / 2, 40, 6, 0);
  // 横の細い連結（網目）
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1;
  for (let i = 0; i < 70; i++) {
    const x = S * 0.1 + R() * S * 0.8, y = S * 0.08 + R() * S * 0.7;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 22, y + (R() - 0.5) * 10); c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function fanMaterial(): THREE.MeshStandardMaterial {
  const t = fanTexture();
  const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x0a1a38 });
  underwater(m, {}, 'fan');
  return m;
}

/** 樽海綿・管状海綿（旋盤形）。高さ 1、半径 0.5 の単位 */
export function spongeGeo(kind: 'barrel' | 'tube'): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  if (kind === 'barrel') {
    // 外側（底→縁）→ 内側の空洞
    const prof: [number, number][] = [[0.0, 0.0], [0.3, 0.04], [0.5, 0.22], [0.52, 0.55], [0.46, 0.85], [0.44, 1.0], [0.34, 0.99], [0.3, 0.9], [0.0, 0.55]];
    for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  } else {
    const prof: [number, number][] = [[0.0, 0.0], [0.4, 0.03], [0.48, 0.5], [0.42, 1.0], [0.3, 0.98], [0.3, 0.8], [0.0, 0.7]];
    for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  }
  const g = new THREE.LatheGeometry(pts, 14);
  const p = g.attributes.position as THREE.BufferAttribute;
  const R = rng(kind === 'barrel' ? 3 : 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + (fbm3(x * 6, y * 6, z * 6, 2, 3) - 0.5) * 0.28 + (R() - 0.5) * 0.02;
    p.setXYZ(i, x * n, y, z * n);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- GLB の配置
/** GLB（dive/flora）の最初のメッシュを単位の高さに揃えて返す。失敗したら null */
export async function loadFloraMesh(base: string, name: string, mobile: boolean): Promise<{ geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; h: number; minY: number } | null> {
  const loader = new GLTFLoader();
  let gltf;
  try { gltf = await loader.loadAsync(`${base}${name}${mobile ? '_far' : ''}.glb`); } catch {
    try { gltf = await loader.loadAsync(`${base}${name}.glb`); } catch { return null; }
  }
  let src: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !src) src = o as THREE.Mesh; });
  if (!src) return null;
  const m = src as THREE.Mesh;
  const geo = m.geometry.clone();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const old = m.material as THREE.MeshStandardMaterial;
  const mat = new THREE.MeshStandardMaterial({ map: old.map ?? null, vertexColors: !!geo.attributes.color, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.4 });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  underwater(mat, {}, 'flora-' + name);
  return { geo, mat, h: Math.max(1e-3, bb.max.y - bb.min.y), minY: bb.min.y };
}

export type Placement = { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw?: number; col?: THREE.Color; sx?: number };

export function instanceAt(geo: THREE.BufferGeometry, mat: THREE.Material, list: Placement[], unitH: number, minY: number, sink = 0.05, shadow = true): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  list.forEach((l, i) => {
    const sc = l.h / unitH;
    Q.setFromUnitVectors(Y, l.up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, l.yaw ?? 0));
    const sx = sc * (l.sx ?? 1);
    S.set(sx, sc, sx);
    P.copy(l.p).addScaledVector(l.up, -sink - minY * sc);
    M.compose(P, Q, S);
    inst.setMatrixAt(i, M);
    if (l.col) inst.setColorAt(i, l.col);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.castShadow = shadow;
  inst.receiveShadow = true;
  return inst;
}
