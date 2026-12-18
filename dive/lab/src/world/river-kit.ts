// 川（areas/river.ts）専用の部品：角のある石の形・石の群れ（距離で形を切り替える）・水草の群落（帯状の葉）。
// 共有部品（shallow.ts など）は変えず、川の見た目だけをここで決める。
// 写真の根拠は /tmp/.../ref-river/NOTES.md（Tara River・iNaturalist のアユ/マス/セキショウモ/バイカモ/エビモ）。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../water/optics';
import { fbm3, rng } from './noise';
import { GLSL_NOISE } from './shallow';

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** 区間の重み（z だけで決まる。下流＝-z、上流＝+z）。シェーダと同じ式 */
export const lowerW = (z: number) => 1 - sm(-50, -28, z);
export const upperW = (z: number) => sm(8, 30, z);

/** 水の濁りの色づけ（区間ごと：下流ほど緑茶に濁る）。albedo を距離で濁色へ寄せる。見た目だけ。OPTICS は変えない */
export const MURK_GLSL = /* glsl */ `
vec3 riverMurk(vec3 c) {
  float z = vWPos.z;
  float lw = 1.0 - smoothstep(-50.0, -28.0, z);
  float uw = smoothstep(8.0, 30.0, z);
  float k = 0.055 * lw + 0.016 * (1.0 - lw) * (1.0 - uw) + 0.004 * uw;
  float a = 1.0 - exp(-distance(vWPos, cameraPosition) * k);
  vec3 murk = mix(vec3(0.20, 0.21, 0.12), vec3(0.12, 0.2, 0.17), uw);
  return mix(c, murk * (0.6 + 0.4 * length(c)), a * 0.6);
}
`;

// ---------------------------------------------------------------- 石の形
/** 川の石。丸い玉石〜平らな面を持つ角の取れた塊まで。blocky=0..1（面の数・強さ）。下は平ら（川底に座る） */
export function riverStoneGeometry(det: number, seed: number, blocky: number): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
  const R = rng(seed * 977 + 13);
  const planes: [THREE.Vector3, number][] = [];
  const np = 5 + Math.floor(blocky * 4);
  for (let i = 0; i < np; i++) {
    const n = new THREE.Vector3(R() - 0.5, (R() - 0.5) * 0.9, R() - 0.5).normalize();
    planes.push([n, 0.8 + R() * 0.12 - blocky * 0.1]);
  }
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // 平面で削る（なめらかな最小）。blocky が小さいほど平面が遠く、丸いまま
    let acc = 0;
    for (const [n, d] of planes) {
      const dn = v.dot(n);
      const lim = dn > 0.05 ? d / dn : 9;
      acc += Math.pow(Math.min(lim, 3), -14);
    }
    const cut = Math.pow(acc, -1 / 14);
    const round = 1 + fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, 2, seed) * 0.22;
    let r = Math.min(round, THREE.MathUtils.lerp(round, cut, 0.35 + blocky * 0.65));
    r *= 1 + fbm3(v.x * 5, v.y * 5, v.z * 5, 2, seed + 4) * 0.08;
    let y = v.y * r;
    if (v.y < -0.15) y *= 0.55 + 0.45 * (1 + v.y) / 0.85;
    p.setXYZ(i, v.x * r, y, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

export type RStone = { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; tx: number; tz: number; tint: [number, number, number]; seed: number; film: number };

/** 石の群れ。32 m の区画ごとに近いと細かい形、遠いと粗い形へ切り替える（update に cam を渡す） */
export function buildRiverStones(list: RStone[], o: { big: boolean; rough: THREE.Texture | null; normal: THREE.Texture | null; key: string; chunk?: number }) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  underwater(mat, {
    uniforms: { tRock: { value: o.rough }, tRockN: { value: o.normal } },
    vertexHead: `varying vec3 vNW; varying vec3 vLP; varying float vFilm;\nattribute float aFilm;`,
    vertexBegin: `#include <begin_vertex>\n vNW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vLP = position; vFilm = aFilm;`,
    fragmentHead: /* glsl */ `
      varying vec3 vNW; varying vec3 vLP; varying float vFilm;
      uniform sampler2D tRock, tRockN;
      ${GLSL_NOISE}
      ${MURK_GLSL}
      vec3 tri(sampler2D t, vec3 p, vec3 n, float sc) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(t, p.zy * sc).rgb * w.x + texture2D(t, p.xz * sc).rgb * w.y + texture2D(t, p.xy * sc).rgb * w.z;
      }
    `,
  }, o.key);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nw = normalize(vNW);
        vec3 rk = mix(tri(tRock, vWPos, nw, 0.9), tri(tRock, vWPos, nw, 0.23), 0.5);
        float lum = dot(rk, vec3(0.333));
        rk = vec3(lum) * 1.5 + (rk - lum) * 0.2;
        // 付着藻の膜：写真のどの石も、上面と側面が黄緑〜オリーブ〜茶の薄い膜に覆われる（まだら）
        float up = clamp(nw.y * 0.6 + 0.55, 0.0, 1.0);
        float film = smoothstep(0.3, 0.8, up * 0.7 + (fb(vWPos.xz * 2.3 + vWPos.y * 1.7) - 0.5) * 1.0) * vFilm;
        vec3 alg = mix(vec3(0.33, 0.33, 0.13), vec3(0.27, 0.22, 0.11), fb(vWPos.xz * 1.1 + 5.0)) * (0.7 + 0.7 * lum);
        vec3 c = rk * 0.95;
        c = mix(c, alg, film * 0.55);
        // 石の根元（川底に接する所）と下向きの面は暗い
        c *= 0.35 + 0.65 * smoothstep(-0.55, 0.05, vLP.y);
        c *= 0.6 + 0.4 * smoothstep(-0.9, 0.3, nw.y);
        diffuseColor.rgb *= riverMurk(c);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nw2 = normalize(vNW);
          vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
          vec2 tx = texture2D(tRockN, vWPos.zy * 0.9).xy * 2.0 - 1.0;
          vec2 ty = texture2D(tRockN, vWPos.xz * 0.9).xy * 2.0 - 1.0;
          vec2 tz = texture2D(tRockN, vWPos.xy * 0.9).xy * 2.0 - 1.0;
          vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
          nw2 = normalize(nw2 + pert * 0.32);
          normal = normalize((viewMatrix * vec4(nw2, 0.0)).xyz);
        }
      `);
  };
  const NV = 6;
  const dets = o.big ? [4, 2] : [2, 1];
  const geos = dets.map((d) => Array.from({ length: NV }, (_, k) => riverStoneGeometry(d, 5 + k * 7, k < 3 ? 0.15 + k * 0.15 : 0.55 + (k - 3) * 0.2)));
  const CH = o.chunk ?? 32;
  const cells = new Map<string, RStone[][]>();
  for (const s of list) {
    const key = `${Math.floor(s.x / CH)},${Math.floor(s.z / CH)}`;
    let c = cells.get(key);
    if (!c) { c = Array.from({ length: NV }, () => []); cells.set(key, c); }
    c[s.seed % NV].push(s);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  type Chunk = { cx: number; cz: number; lods: THREE.Object3D[] };
  const chunks: Chunk[] = [];
  cells.forEach((vars, key) => {
    const [ix, iz] = key.split(',').map(Number);
    const ch: Chunk = { cx: (ix + 0.5) * CH, cz: (iz + 0.5) * CH, lods: [] };
    dets.forEach((_, li) => {
      const lg = new THREE.Group();
      vars.forEach((b, k) => {
        if (!b.length) return;
        const im = new THREE.InstancedMesh(geos[li][k], mat, b.length);
        const film = new Float32Array(b.length);
        b.forEach((s, i) => {
          e.set(s.tx, s.rot, s.tz, 'YXZ');
          q.setFromEuler(e);
          m4.compose(pos.set(s.x, s.y, s.z), q, sc.set(s.sx, s.sy, s.sz));
          im.setMatrixAt(i, m4);
          im.setColorAt(i, col.setRGB(s.tint[0], s.tint[1], s.tint[2]));
          film[i] = s.film;
        });
        im.geometry = im.geometry.clone();
        im.geometry.setAttribute('aFilm', new THREE.InstancedBufferAttribute(film, 1));
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = o.big;
        im.receiveShadow = true;
        lg.add(im);
      });
      lg.visible = li === 0;
      group.add(lg);
      ch.lods.push(lg);
    });
    chunks.push(ch);
  });
  const near = o.big ? 45 : 30, far = o.big ? 140 : 80;
  const update = (cam: THREE.Camera) => {
    for (const c of chunks) {
      const d = Math.hypot(c.cx - cam.position.x, c.cz - cam.position.z);
      c.lods[0].visible = d < near;
      c.lods[1].visible = d >= near && d < far;
    }
  };
  return { group, update };
}

// ---------------------------------------------------------------- 水草
export type Plant = { x: number; y: number; z: number; len: number; width: number; ph: number; kind: number; fx: number; fz: number; lean: number; bend: number };
/** kind：0 バイカモ（糸状の葉が流れに寝る）1 セキショウモ（帯状の葉）2 エビモ（縁の波打つ葉の茎）3 クロモ・フサモ（輪生の細かい葉） */
export function buildPlants(list: Plant[], uT: { value: number }) {
  const SEG = 7;
  const bp: number[] = [], bi: number[] = [];
  for (let k = 0; k <= SEG; k++) for (const s of [-1, 1]) bp.push(s, k / SEG, 0);
  for (let k = 0; k < SEG; k++) { const a = k * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  g.setIndex(bi);
  const n = list.length;
  const aRoot = new Float32Array(n * 3), aA = new Float32Array(n * 4), aF = new Float32Array(n * 4);
  list.forEach((p, i) => {
    aRoot.set([p.x, p.y, p.z], i * 3);
    aA.set([p.len, p.width, p.ph, p.kind], i * 4);
    aF.set([p.fx, p.fz, p.lean, p.bend], i * 4);
  });
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(aRoot, 3));
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 4));
  g.setAttribute('aF', new THREE.InstancedBufferAttribute(aF, 4));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -2, 0), 130);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide, alphaTest: 0.5 });
  underwater(mat, {
    uniforms: { uT },
    vertexHead: /* glsl */ `
      attribute vec3 aRoot; attribute vec4 aA; attribute vec4 aF; uniform float uT;
      varying float vT; varying float vK; varying float vPh; varying float vLat; varying float vLen;
      vec3 plantPos(float t) {
        float L = aA.x, ph = aA.z, lean = aF.z;
        vec2 fl = aF.xy; vec2 pr = vec2(-fl.y, fl.x);
        float sw = sin(uT * 1.9 - t * 4.5 + ph) * 0.2 * t * t * L * (0.4 + lean) + sin(uT * 0.9 + ph * 2.0) * 0.05 * t * L;
        float al = sin(uT * 1.4 + t * 3.0 + ph) * 0.05 * t * L;
        float along = lean * pow(t, 1.35) * L + al + aF.w * t * t * L * 0.5;
        float up = t * L * (1.0 - 0.97 * lean * t);
        return aRoot + vec3(fl.x * along + pr.x * sw, up, fl.y * along + pr.y * sw);
      }
    `,
    vertexNormal: `vec3 objectNormal = vec3(0.0, 1.0, 0.0);`,
    vertexBegin: /* glsl */ `
      float t_ = position.y;
      vec3 P0 = plantPos(t_);
      vec3 tang = normalize(plantPos(min(1.0, t_ + 0.06)) - plantPos(max(0.0, t_ - 0.06)));
      vec3 p1 = normalize(cross(tang, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));
      float kind_ = aA.w;
      float wd = aA.y;
      // 幅：帯状の葉は先が細る。バイカモ・クロモの束は中ほどが太い
      float prof = kind_ < 0.5 ? (0.6 + 0.4 * sin(t_ * 3.14)) : (kind_ < 1.5 ? (1.0 - 0.75 * t_ * t_) : (0.55 + 0.45 * sin(t_ * 3.14)));
      vec3 transformed = P0 + p1 * position.x * wd * 0.5 * prof;
      vT = t_; vK = kind_; vPh = aA.z; vLat = position.x; vLen = aA.x;
    `,
    fragmentHead: /* glsl */ `
      varying float vT; varying float vK; varying float vPh; varying float vLat; varying float vLen;
      ${MURK_GLSL}
    `,
  }, 'river-plants');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;').replace('#include <map_fragment>', /* glsl */ `
      float a_ = 1.0;
      float lt = vLat * 0.5 + 0.5;
      float yy = vT * vLen;
      vec3 c;
      if (vK < 0.5) {
        // バイカモ：細い糸が束になって寝る（糸の本数ぶんの縞。縞の間は抜く）
        c = mix(vec3(0.12, 0.23, 0.06), vec3(0.3, 0.45, 0.12), 0.35 + 0.65 * vT);
      } else if (vK < 1.5) {
        // セキショウモ：帯状の葉。中肋が少し濃い
        float rib = smoothstep(0.12, 0.0, abs(vLat));
        c = mix(vec3(0.3, 0.42, 0.1), vec3(0.58, 0.7, 0.22), vT) * (1.0 - 0.18 * rib);
        c = mix(c, vec3(0.46, 0.42, 0.16), step(0.6, fract(vPh * 5.7)) * 0.5); // 一部は黄褐色（写真 i1-0090, 0420）
      } else if (vK < 2.5) {
        // エビモ：茎に、縁の波打つ細長い葉が互生。葉と葉の間は抜く
        float rep = fract(yy * 9.0 + vPh);
        float wave = 0.1 * sin(yy * 70.0);
        float blade = step(abs(abs(vLat) - 0.2 - 0.6 * sin(rep * 3.14) + wave * 0.2), 0.22) * step(0.12, rep) * step(rep, 0.95);
        a_ = max(blade, step(abs(vLat), 0.1));
        c = mix(vec3(0.2, 0.22, 0.07), vec3(0.38, 0.36, 0.14), vT) * (0.8 + 0.4 * fract(vPh * 3.1));
      } else {
        // クロモ・フサモ：細い葉の輪生。短い横線の並び
        float rep = fract(yy * 22.0);
        float lf = step(abs(abs(vLat) - 0.85 * (1.0 - abs(rep - 0.5) * 1.2)), 0.2);
        a_ = max(lf, step(abs(vLat), 0.08));
        c = mix(vec3(0.3, 0.42, 0.12), vec3(0.58, 0.68, 0.24), vT);
      }
      if (a_ < 0.5) discard;
      c *= 0.82 + 0.35 * fract(vPh * 7.3);
      diffuseColor.rgb *= riverMurk(c);
    `);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
}
