// ブルーホール・深海で共有する部品：高さの格子（床の高さ）・地形メッシュ・岩・地面の材質・GLB の散布・ダイバーのライト。
// 既存の共通ファイルは書き換えず、この 2 エリアだけが使う。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../water/optics';
import { fbm3, rng } from './noise';
import { tex } from './reef';

/** 高さの格子（岩を含む床の高さ）。魚とカメラは floor() で読む */
export class HeightGrid {
  readonly data: Float32Array;
  constructor(readonly size: number, readonly N: number, fn: (x: number, z: number) => number) {
    this.data = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      this.data[j * N + i] = fn((i / (N - 1) - 0.5) * size, (j / (N - 1) - 0.5) * size);
    }
  }
  floor(x: number, z: number): number {
    const N = this.N, S = this.size;
    const fi = (x / S + 0.5) * (N - 1), fj = (z / S + 0.5) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const d = this.data;
    return d[j * N + i] * (1 - u) * (1 - v) + d[j * N + i + 1] * u * (1 - v) + d[(j + 1) * N + i] * (1 - u) * v + d[(j + 1) * N + i + 1] * u * v;
  }
  /** 岩の表面の点を格子へ書き込む（周囲も含め、高い方を残す） */
  stamp(x: number, y: number, z: number) {
    const N = this.N, S = this.size;
    const gi = Math.round((x / S + 0.5) * (N - 1)), gj = Math.round((z / S + 0.5) * (N - 1));
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = gi + di, jj = gj + dj;
      if (ii >= 0 && jj >= 0 && ii < N && jj < N) this.data[jj * N + ii] = Math.max(this.data[jj * N + ii], y);
    }
  }
}

/** 格子から地形メッシュを作る（頂点＝格子点）。aAO＝くぼみの暗さ（周りの平均より低い所ほど暗い） */
export function terrainGeometry(grid: HeightGrid, aoStrength = 0.35, aoRange = 2, skip?: (x: number, z: number) => boolean): THREE.BufferGeometry {
  const N = grid.N, S = grid.size, d = grid.data;
  const pos = new Float32Array(N * N * 3), ao = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    pos[k * 3] = (i / (N - 1) - 0.5) * S; pos[k * 3 + 1] = d[k]; pos[k * 3 + 2] = (j / (N - 1) - 0.5) * S;
    let sum = 0, n = 0;
    for (const [a, b] of [[aoRange, 0], [-aoRange, 0], [0, aoRange], [0, -aoRange], [aoRange, aoRange], [-aoRange, -aoRange], [aoRange, -aoRange], [-aoRange, aoRange]]) {
      const ii = Math.min(N - 1, Math.max(0, i + a)), jj = Math.min(N - 1, Math.max(0, j + b));
      sum += d[jj * N + ii]; n++;
    }
    ao[k] = Math.min(1, Math.max(0.45, 1 - Math.max(0, sum / n - d[k]) * aoStrength));
  }
  const idx = new Uint32Array((N - 1) * (N - 1) * 6);
  let o = 0;
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = j * N + i, b = a + 1, c = a + N, e = c + 1;
    if (skip && [a, b, c, e].every((q) => skip(pos[q * 3], pos[q * 3 + 2]))) continue;
    idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = e;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  g.setIndex(new THREE.BufferAttribute(idx.subarray(0, o), 1));
  g.computeVertexNormals();
  return g;
}

/** こぶだらけの岩の塊（地形の格子へも書き込む）。r＝半径、h＝高さ、y＝底の高さ */
export function boulderGeometry(grid: HeightGrid | null, x: number, y: number, z: number, r: number, h: number, seed: number, rough = 1): THREE.BufferGeometry {
  const det = r > 2.5 ? 14 : r > 1 ? 10 : 7;
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const rr = rng(seed * 97 + 3);
  const lobes: { d: THREE.Vector3; a: number; w: number }[] = [];
  const nl = 4 + Math.floor(rr() * 5);
  for (let k = 0; k < nl; k++) {
    const th = rr() * Math.PI * 2, ph = 0.1 + rr() * 0.9;
    lobes.push({ d: new THREE.Vector3(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)), a: 0.12 + rr() * 0.25, w: 6 + rr() * 8 });
  }
  const ao = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const big = fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, 3, seed);
    const ridge = 1 - Math.abs(fbm3(v.x * 3.1, v.y * 3.1, v.z * 3.1, 3, seed + 5));
    const fine = fbm3(v.x * 9, v.y * 9, v.z * 9, 2, seed + 9);
    let lob = 0;
    for (const l of lobes) lob += l.a * Math.exp(-l.w * (1 - v.dot(l.d)));
    let rad = 0.85 + lob + big * 0.28 * rough + (ridge - 0.6) * 0.14 * rough + fine * 0.05 * rough;
    if (v.y < 0.15) rad *= 0.8 + 0.2 * Math.max(0, (v.y + 1) / 1.15);
    const wx = v.x * rad * r + x, wz = v.z * rad * r + z;
    const wy = Math.max(v.y * rad * h, -h * 0.35) + y + h * 0.15;
    p.setXYZ(i, wx, wy, wz);
    ao[i] = Math.min(1, Math.max(0.5, 0.78 + v.y * 0.25 + (ridge - 0.6) * 0.3));
    grid?.stamp(wx, wy, wz);
  }
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  g.computeVertexNormals();
  return g;
}

export type SurfaceOpts = {
  sandTex?: string; rockTex?: string;
  sand?: [number, number, number]; rock?: [number, number, number]; top?: [number, number, number];
  /** 砂になる面の傾き（小さいほど平らな所だけ砂）*/
  sandSlope?: number;
  /** 上向きの面にかぶせる色（藻）の量 */
  topAmt?: number;
  /** 岩の地層の縞（縦の周波数。0 で縞なし） */
  strata?: number;
  /** 砂紋の強さ */
  ripple?: number;
  /** 暗闇用（太陽・空の光の水中減衰を外す。深海のダイバーライト向け） */
  deep?: boolean;
  key: string;
};

/** 深海：水中の光の減衰（水深ぶんの吸収）を外す。太陽は env.sun で 0 近くにし、手元はダイバーのライトだけで照らす */
export function deepLight<T extends THREE.Material>(mat: T, key: string): T {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .split('sunT * caus').join('vec3(1.0)')
      .replace(/vec3 ambT = [^;]*;/, 'vec3 ambT = vec3(1.0);');
  };
  mat.customProgramCacheKey = () => 'uwdeep:' + key;
  return mat;
}

const SHADER_NOISE = /* glsl */ `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125; }
vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
  return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
}
`;

/** 砂と岩の地面の材質。傾きで砂と岩（地層の縞）を混ぜ、上向きの面に藻を乗せる。地形にも岩にも使う */
export function surfaceMaterial(o: SurfaceOpts): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const sandN = tex((o.sandTex ?? 'coast_sand_01') + '_r', false), rockN = tex((o.rockTex ?? 'rock_boulder_cracked') + '_r', false);
  underwater(mat, {
    uniforms: {
      tSand: { value: tex(o.sandTex ?? 'coast_sand_01', true) }, tSandN: { value: sandN },
      tRock: { value: tex(o.rockTex ?? 'rock_boulder_cracked', true) }, tRockN: { value: rockN },
      uSandCol: { value: new THREE.Vector3(...(o.sand ?? [1.3, 1.3, 1.25])) },
      uRockCol: { value: new THREE.Vector3(...(o.rock ?? [0.9, 0.85, 0.78])) },
      uTopCol: { value: new THREE.Vector3(...(o.top ?? [0.5, 0.55, 0.3])) },
      uP: { value: new THREE.Vector4(o.sandSlope ?? 0.3, o.topAmt ?? 0.5, o.strata ?? 3, o.ripple ?? 1) },
    },
    vertexHead: `attribute float aAO; varying float vAO; varying vec3 vNW;`,
    vertexBegin: `#include <begin_vertex>\n vAO = aAO; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
    fragmentHead: /* glsl */ `
      uniform sampler2D tSand, tSandN, tRock, tRockN; uniform vec3 uSandCol, uRockCol, uTopCol; uniform vec4 uP;
      varying float vAO; varying vec3 vNW;
      ${SHADER_NOISE}
    `,
  }, o.key);
  if (o.deep) deepLight(mat, o.key);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec2 wp = vWPos.xz;
        float slope = 1.0 - nw.y;
        vec3 sandC = mix(texture2D(tSand, wp / 2.7).rgb, texture2D(tSand, wp / 7.9 + 0.37).rgb, 0.45) * uSandCol;
        sandC *= 0.84 + 0.32 * fb(wp * 0.045) + 0.1 * (fb(wp * 0.3) - 0.5);
        vec3 rockC = mix(tri(tRock, vWPos, nw, 0.45), tri(tRock, vWPos, nw, 0.13), 0.4) * uRockCol;
        rockC *= 0.8 + 0.4 * fb(vWPos.xz * 0.17 + vWPos.y * 0.09);
        if (uP.z > 0.0) rockC *= 0.8 + 0.2 * sin(vWPos.y * uP.z + vn(vWPos.xz * 0.25) * 4.0);
        float sw = 1.0 - smoothstep(uP.x, uP.x + 0.2, slope + (vn(wp * 0.55) - 0.5) * 0.14);
        vec3 c = mix(rockC, sandC, sw);
        float top = smoothstep(0.45, 0.9, nw.y) * (1.0 - sw) * uP.y * (0.55 + 0.45 * vn(vWPos.xz * 1.9));
        c = mix(c, uTopCol * (0.55 + 0.9 * tri(tRock, vWPos, nw, 0.6).r), top);
        diffuseColor.rgb *= c * vAO;
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 w = pow(abs(nw), vec3(4.0)); w /= dot(w, vec3(1.0));
          vec2 tx = texture2D(tRockN, vWPos.zy * 0.45).xy * 2.0 - 1.0;
          vec2 ty = texture2D(tRockN, vWPos.xz * 0.45).xy * 2.0 - 1.0;
          vec2 tz = texture2D(tRockN, vWPos.xy * 0.45).xy * 2.0 - 1.0;
          vec3 pertR = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          vec2 sn = texture2D(tSandN, wp / 2.7).xy * 2.0 - 1.0;
          // 砂紋：流れに直交する波。画素より細かい波は消す（チラつき防止）
          float pix = length(fwidth(vWPos.xz));
          vec2 dir = normalize(vec2(0.8, 0.6));
          float ph = dot(wp, dir) * 6.2831 / 0.6 + fb(wp * 0.35) * 7.0;
          float lod = 1.0 - smoothstep(0.08, 0.22, pix);
          float amp = (smoothstep(0.35, 0.7, fb(wp * 0.08 + 3.0)) * 0.6 + 0.25) * uP.w * lod;
          vec3 pertS = vec3(sn.x, 0.0, -sn.y) * 0.5 + vec3(dir.x, 0.0, dir.y) * (-cos(ph) * amp * 0.28);
          vec3 nW = normalize(nw + mix(pertR * 0.8, pertS, sw));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }
      `);
  };
  return mat;
}

/** GLB（フローラ）を 1 つ読み、置き場所ごとにインスタンスで並べる */
export type Placement = { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number; stretch?: number };
export async function scatterGLB(url: string, farUrl: string | null, placements: Placement[], opts: { deep?: boolean; key: string; tint?: [number, number, number]; alphaTest?: number }): Promise<THREE.InstancedMesh | null> {
  if (!placements.length) return null;
  const loader = new GLTFLoader();
  let gltf;
  try { gltf = await loader.loadAsync(farUrl ?? url); } catch { try { gltf = await loader.loadAsync(url); } catch { return null; } }
  let src: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !src) src = o as THREE.Mesh; });
  if (!src) return null;
  const m = src as THREE.Mesh;
  const geo = m.geometry.clone();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const hgt = Math.max(1e-3, bb.max.y - bb.min.y);
  const old = m.material as THREE.MeshStandardMaterial;
  const mat = new THREE.MeshStandardMaterial({ map: old.map ?? null, vertexColors: !!geo.attributes.color, roughness: 0.85, side: THREE.DoubleSide, alphaTest: opts.alphaTest ?? 0.4 });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  underwater(mat, {}, opts.key);
  if (opts.deep) deepLight(mat, opts.key);
  const inst = new THREE.InstancedMesh(geo, mat, placements.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), col = new THREE.Color();
  const Y = new THREE.Vector3(0, 1, 0), t = opts.tint ?? [1, 1, 1];
  placements.forEach((pl, i) => {
    const sc = pl.h / hgt;
    Q.setFromUnitVectors(Y, pl.up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, pl.yaw));
    S.set(sc * (pl.stretch ?? 1), sc, sc * (pl.stretch ?? 1));
    P.copy(pl.p).addScaledVector(pl.up, -0.04 - bb.min.y * sc);
    M.compose(P, Q, S);
    inst.setMatrixAt(i, M);
    const k = 0.86 + ((i * 7919) % 100) / 100 * 0.14;
    col.setRGB(t[0] * k, t[1] * k, t[2] * k);
    inst.setColorAt(i, col);
  });
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

/** ダイバーのライト（深海）：カメラの向きへ向けたスポットと、手元の小さな点光源 */
export function diverLight(group: THREE.Group, opts: { spot?: number; point?: number; color?: number; reach?: number; angle?: number; penumbra?: number } = {}) {
  const color = opts.color ?? 0xe8f2ff;
  const spot = new THREE.SpotLight(color, opts.spot ?? 260, opts.reach ?? 70, opts.angle ?? 0.62, opts.penumbra ?? 0.65, 2);
  const point = new THREE.PointLight(color, opts.point ?? 18, 14, 2);
  spot.layers.enableAll(); point.layers.enableAll(); // ひれ・透ける体を描く層にも灯りを当てる
  group.add(spot, spot.target, point);
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), base = [spot.intensity, point.intensity];
  return {
    spot, point,
    update(cam: THREE.PerspectiveCamera) {
      fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      // 観察中（cam.userData.close＝見ている物までの距離 m）：近い物に当たるよう灯りを寄せ、近いほど弱くする
      const close = (cam.userData.close as number | undefined) ?? 99, k = Math.min(1, close / 3), v = close < 99 ? 0.35 + 0.45 * k * k : 1;
      spot.intensity = base[0] * k * k * v; point.intensity = base[1] * k * k * v;
      tmp.set(0.25 * k, -0.2 * k, 0).applyQuaternion(cam.quaternion);
      spot.position.copy(cam.position).add(tmp);
      spot.target.position.copy(cam.position).addScaledVector(fwd, Math.min(12, close));
      spot.target.updateMatrixWorld();
      point.position.copy(cam.position).addScaledVector(fwd, 0.6 * k);
    },
  };
}
