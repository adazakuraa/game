// サンゴ礁（1 エリア）：砂地の地形・岩（根）・砂の掘れとうね・接地の影・岩に付く藻・海草・サンゴ。
// WildTank の考え方（式は自前）：
// ・藻やサンゴモの付き方は「場所の性質」。向き（上を向く面は芝状の藻、陰の面はピンクのサンゴモ）、深さ、くぼみから一度だけ焼き込む。
// ・タイルの繰り返しは、世界座標の大きなまだらと地層の縞で消す（描画の回数は増やさない）。
// ・岩の周りの砂は流れで掘れ、下流側に砂が溜まる。物が底に接する所は暗い（接地の影を焼き込む）。
// ・砂紋は世界座標で描き、画面で潰れる細かさになったら平均の明るさへなじませる（チラつき防止）。
import * as THREE from 'three';
import { underwater } from '../water/optics';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, fbm3, rng, vnoise } from './noise';

export const SIZE = 160; // m（一辺）
export const CURRENT = new THREE.Vector2(0.8, 0.6).normalize(); // 流れの向き（砂紋・掘れ・海草のなびき）

type Rock = { x: number; z: number; r: number; h: number; seed: number; y: number };

const tl = new THREE.TextureLoader();
/** 質感の読み先。lab 単体は play.html と同じ階層の tex/。通常版に組み込む時は setTexBase('lab/tex/') で変える */
let TEX_BASE = 'tex/';
export function setTexBase(b: string): void { TEX_BASE = b; }
// Poly Haven CC0（lab/tex/CREDITS.md）。play.html と同じ階層の tex/ から読む。
// <名前>.webp＝色、<名前>_r.webp＝起伏（R,G＝法線の xy、B＝高さ）
export function tex(name: string, srgb: boolean) {
  const t = tl.load(`${TEX_BASE}${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** 砂地の高さ（岩を除く） */
export function sandHeight(x: number, z: number): number {
  // 礁池側（-z）は浅い砂地、沖側（+z）へ下る斜面
  const slope = -10 - Math.max(0, z - 10) * 0.22 - Math.max(0, z - 50) * 0.25;
  const dunes = fbm(x * 0.03, z * 0.03, 4, 3) * 1.6 + fbm(x * 0.11, z * 0.11, 3, 9) * 0.35;
  return slope + dunes;
}

export class Reef {
  readonly group = new THREE.Group();
  readonly rocks: Rock[] = [];
  private hmap: Float32Array; // 岩を含む高さ（0.5 m 格子）
  private readonly HN = 320;
  readonly push: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  readonly uniforms = { uPush: { value: this.push }, uFlow: { value: 0 } };
  coralSpots: { p: THREE.Vector3; n: THREE.Vector3; s: number }[] = [];

  constructor(seed = 7) {
    const R = rng(seed);
    // 岩（根）：礁池から斜面の上にかけて点在。大きいものと小さいもの
    for (let i = 0; i < 80; i++) {
      const x = (R() - 0.5) * SIZE * 0.7, z = (R() - 0.5) * SIZE * 0.6 - 4;
      const big = R() < 0.35;
      const r = big ? 3 + R() * 4.5 : 0.8 + R() * 2.2;
      // 根は平たい台ではなく、こんもりした丸い塊（実物の写真に合わせる）。頂は水面から 2.5 m 以上下に
      const h = Math.min(r * (0.7 + R() * 0.55), Math.max(0.6, -sandHeight(x, z) - 2.5));
      if (this.rocks.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.9)) continue;
      this.rocks.push({ x, z, r, h, seed: i * 31 + 5, y: sandHeight(x, z) });
    }
    // 大きな根は 1 つの塊ではなく、群体がいくつも積み重なった形（実物の根の写真に合わせる）。
    // 周りと上に小さなこぶを重ねて、遠くから見た輪郭をでこぼこにする
    const base = this.rocks.slice();
    for (const b of base) {
      if (b.r < 2.2) continue;
      const k = 3 + Math.floor(R() * 4);
      for (let j = 0; j < k; j++) {
        const a = R() * Math.PI * 2, d = b.r * (0.35 + R() * 0.6);
        const r = b.r * (0.28 + R() * 0.3);
        const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
        const lift = b.h * (0.25 + R() * 0.55) * (1 - d / (b.r * 1.1));
        this.rocks.push({ x, z, r, h: r * (0.6 + R() * 0.5), seed: Math.floor(R() * 1e6), y: sandHeight(x, z) + Math.max(0, lift) });
      }
    }
    this.hmap = new Float32Array(this.HN * this.HN);
    for (let j = 0; j < this.HN; j++) for (let i = 0; i < this.HN; i++) {
      const x = (i / (this.HN - 1) - 0.5) * SIZE, z = (j / (this.HN - 1) - 0.5) * SIZE;
      this.hmap[j * this.HN + i] = this.ground(x, z);
    }
    this.buildTerrain();
    this.buildRocks();
  }

  /** 砂の高さ（掘れとうねを含む。岩は含まない） */
  ground(x: number, z: number): number {
    let h = sandHeight(x, z);
    for (const r of this.rocks) {
      const dx = x - r.x, dz = z - r.z;
      const d = Math.hypot(dx, dz);
      if (d > r.r * 3) continue;
      // 上流側と横は掘れ、下流側に砂が溜まる（流れの向き CURRENT）
      const along = (dx * CURRENT.x + dz * CURRENT.y) / Math.max(d, 1e-3);
      const ring = Math.exp(-Math.pow((d - r.r * 1.05) / (r.r * 0.45), 2));
      h -= ring * r.r * 0.09 * (1 - 0.6 * Math.max(0, along));
      h += Math.exp(-Math.pow((d - r.r * 1.6) / (r.r * 0.6), 2)) * Math.max(0, along) * r.r * 0.1;
    }
    return h;
  }

  /** 岩を含む床の高さ（魚とカメラが使う） */
  floor(x: number, z: number): number {
    const N = this.HN;
    const fi = (x / SIZE + 0.5) * (N - 1), fj = (z / SIZE + 0.5) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const a = this.hmap[j * N + i], b = this.hmap[j * N + i + 1], c = this.hmap[(j + 1) * N + i], d = this.hmap[(j + 1) * N + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }

  private buildTerrain() {
    const seg = 256;
    const g = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, this.ground(x, z));
      // 接地の影：岩の根元に近いほど暗い（空が岩に隠れる割合の目安）
      let occ = 1;
      for (const r of this.rocks) {
        const d = Math.hypot(x - r.x, z - r.z);
        if (d > r.r * 2.5) continue;
        const t = Math.max(0, d - r.r * 0.85) / (r.r * 0.9);
        occ *= 1 - 0.55 * Math.exp(-t * 2.2) * Math.min(1, r.h / 2);
      }
      ao[i] = occ;
    }
    g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: tex('coast_sand_01', true), normalMap: tex('coast_sand_01_r', false), roughness: 0.95 });
    const rub = tex('coral_gravel', true), rubN = tex('coral_gravel_r', false);
    underwater(mat, {
      uniforms: { tRubble: { value: rub }, tRubbleN: { value: rubN }, uCur: { value: CURRENT } },
      vertexHead: `attribute float aAO; varying float vAO; varying vec3 vNW;`,
      vertexBegin: `#include <begin_vertex>\n vAO = aAO; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
      fragmentHead: /* glsl */ `
        uniform sampler2D tRubble, tRubbleN; uniform vec2 uCur; varying float vAO; varying vec3 vNW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.03)*0.25 + vn(p*4.1)*0.125; }
        // 砂紋：流れに直交する波。少し曲がり、途切れる。高さの勾配を返す
        vec2 ripples(vec2 p, float pix) {
          vec2 dir = uCur; vec2 perp = vec2(-dir.y, dir.x);
          float warp = fb(p * 0.35) * 2.5;
          float ph = dot(p, dir) * 6.2831 / 0.55 + warp * 3.0;
          float amp = smoothstep(0.35, 0.7, fb(p * 0.08 + 3.0)) * 0.6 + 0.25;
          // 画素より細かい波は消す（チラつき防止）
          float lod = 1.0 - smoothstep(0.08, 0.22, pix);
          float g1 = cos(ph) * amp * lod;
          float ph2 = dot(p, normalize(dir + perp * 0.4)) * 6.2831 / 0.13 + warp * 6.0;
          float lod2 = 1.0 - smoothstep(0.02, 0.06, pix);
          float g2 = cos(ph2) * 0.35 * lod2 * fb(p * 0.9);
          return dir * g1 * 0.5 + normalize(dir + perp * 0.4) * g2 * 0.25;
        }
      `,
    }, 'sand');
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', /* glsl */ `
          vec2 wp = vWPos.xz;
          // 2 つの縮尺で読んで混ぜ、さらに世界座標の大きなまだらで繰り返しを消す
          vec3 s1 = texture2D(map, wp / 2.7).rgb;
          vec3 s2 = texture2D(map, wp / 7.9 + 0.37).rgb;
          vec3 sand = mix(s1, s2, 0.45);
          float macro = fb(wp * 0.045);
          float macro2 = fb(wp * 0.21 + 7.0);
          sand *= 0.82 + 0.36 * macro;
          // サンゴのかけら（瓦礫）の帯：岩の近くと、まだらの所
          vec3 rb = texture2D(tRubble, wp / 2.1).rgb;
          float rw = smoothstep(0.45, 0.8, macro2) * 0.8 + (1.0 - vAO) * 1.1;
          // 高さで混ぜる：かけらの山の頂が先に砂から顔を出す（境目が溶けずに粒で切れる）
          float hS = texture2D(normalMap, wp / 2.7).b, hR = texture2D(tRubbleN, wp / 2.1).b;
          float rubble = clamp((rw - 0.5 + (hR - hS) * 0.6) * 5.0 + 0.5, 0.0, 1.0) * step(0.02, rw);
          vec3 base = mix(sand, rb * 1.05, rubble);
          // 薄い藻の膜（緑がかった茶色のむら）
          base = mix(base, base * vec3(0.78, 0.86, 0.66), smoothstep(0.6, 0.85, fb(wp * 0.13 + 13.0)) * 0.5);
          diffuseColor.rgb *= base * vec3(1.18, 1.12, 1.02); // サンゴ礁の砂は白っぽい（石灰質）
          diffuseColor.rgb *= vAO;
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            float pix = length(fwidth(vWPos.xz));
            vec2 tn = texture2D(normalMap, wp / 2.7).xy * 2.0 - 1.0;
            vec2 tr = texture2D(tRubbleN, wp / 2.1).xy * 2.0 - 1.0;
            tn = mix(tn, tr * 1.4, rubble);
            vec2 rg = ripples(wp, pix);
            vec3 nW = normalize(vNW + vec3(tn.x, 0.0, -tn.y) * 0.6 + vec3(-rg.x, 0.0, -rg.y) * 0.35);
            normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
          }
        `);
    };
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildRocks() {
    const parts: THREE.BufferGeometry[] = [];
    const hm = this.hmap, N = this.HN;
    for (const rk of this.rocks) {
      const det = rk.r > 3 ? 5 : 4;
      // 正二十面体は頂点が面ごとに別なので、まとめてから動かす（なめらかな法線のため）
      const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('normal').deleteAttribute('uv'));
      const p = g.attributes.position as THREE.BufferAttribute;
      const cover = new Float32Array(p.count * 3);
      const v = new THREE.Vector3();
      const sd = rk.seed;
      // 根は 1 つの丸ではなく、いくつかのこぶ（サンゴが育ち重なった塊）。こぶの向きと大きさを先に決める
      const rr = rng(sd * 97 + 3);
      const lobes: { d: THREE.Vector3; a: number; w: number }[] = [];
      const nl = 6 + Math.floor(rr() * 6);
      for (let k = 0; k < nl; k++) {
        const th = rr() * Math.PI * 2, ph = 0.15 + rr() * 0.9;
        lobes.push({ d: new THREE.Vector3(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)), a: 0.15 + rr() * 0.3, w: 7 + rr() * 9 });
      }
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        // 塊のゆがみ＋割れ目＋細かい凹凸
        const big = fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, 3, sd);
        const ridge = 1 - Math.abs(fbm3(v.x * 3.1, v.y * 3.1, v.z * 3.1, 3, sd + 5));
        const fine = fbm3(v.x * 9, v.y * 9, v.z * 9, 2, sd + 9);
        let lob = 0;
        for (const l of lobes) lob += l.a * Math.exp(-l.w * (1 - v.dot(l.d)));
        // 群体のこぶ：大きさは岩の大きさによらず 0.3〜0.6 m（実際の塊状サンゴの径）。岩が大きいほど細かく見える
        const cf = Math.max(1.5, rk.r * 1.6);
        const knob = 1 - Math.abs(fbm3(v.x * cf, v.y * cf, v.z * cf, 2, sd + 21));
        let r = 0.85 + lob + big * 0.3 + (ridge - 0.6) * 0.14 + fine * 0.05 + (knob - 0.55) * Math.min(0.16, 0.45 / rk.r);
        // 下の方はえぐれる（根元が細く、上が張り出す）
        if (v.y < 0.15) r *= 0.82 + 0.18 * Math.max(0, (v.y + 1) / 1.15);
        let x = v.x * r * rk.r, y = v.y * r * rk.h, z = v.z * r * rk.r;
        // 上は少し平ら（サンゴが育つ台）、下は砂へ埋まる
                y = Math.max(y, -rk.h * 0.35);
        const wx = x + rk.x, wz = z + rk.z;
        const wy = y + rk.y + rk.h * 0.15;
        p.setXYZ(i, wx, wy, wz);
        // 焼き込み：上を向く度合い・くぼみ（細かい凹凸の谷）・高さ
        const up = v.y;
        const cav = Math.max(0, -(ridge - 0.6) * 1.8 - fine * 0.6) + Math.max(0, 0.5 - knob) * 0.9; // こぶの間の谷も暗い
        cover[i * 3] = Math.max(0, up) * (0.6 + 0.4 * vnoise(wx * 0.7, wz * 0.7, sd)); // 芝状の藻
        cover[i * 3 + 1] = Math.max(0, 1 - Math.abs(up) * 1.4) * (0.5 + 0.5 * vnoise(wx * 1.3 + 5, wy * 1.3, sd)); // サンゴモ（側面）
        cover[i * 3 + 2] = Math.min(1, cav + Math.max(0, -up) * 0.6); // くぼみ・下面の暗さ
        // 高さの格子へ（魚とカメラの床）
        const gi = Math.round((wx / SIZE + 0.5) * (N - 1)), gj = Math.round((wz / SIZE + 0.5) * (N - 1));
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = gi + di, jj = gj + dj;
          if (ii >= 0 && jj >= 0 && ii < N && jj < N) hm[jj * N + ii] = Math.max(hm[jj * N + ii], wy);
        }
        if (up > 0.55 && i % 3 === 0) this.coralSpots.push({ p: new THREE.Vector3(wx, wy, wz), n: new THREE.Vector3(v.x, v.y, v.z), s: rk.r });
      }
      g.setAttribute('aCover', new THREE.BufferAttribute(cover, 3));
      g.computeVertexNormals();
      parts.push(g);
    }
    const merged = mergeGeoms(parts);
    const mat = new THREE.MeshStandardMaterial({ map: tex('rock_boulder_cracked', true), normalMap: tex('rock_boulder_cracked_r', false), roughness: 0.92 });
    const reef = tex('coral_ground_02', true);
    underwater(mat, {
      uniforms: { tReef: { value: reef } },
      vertexHead: `attribute vec3 aCover; varying vec3 vCover; varying vec3 vNW;`,
      vertexBegin: `#include <begin_vertex>\n vCover = aCover; vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`,
      fragmentHead: /* glsl */ `
        uniform sampler2D tReef; varying vec3 vCover; varying vec3 vNW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        // 3 方向から投影して混ぜる（岩に UV の継ぎ目を出さない）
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
          vec3 rock = mix(tri(map, vWPos, nw, 0.45), tri(map, vWPos, nw, 0.13), 0.4);
          // 地層の縞と大きなまだら（繰り返し消し）
          float strata = 0.85 + 0.15 * sin(vWPos.y * 3.1 + vn(vWPos.xz * 0.3) * 4.0);
          float mott = 0.75 + 0.5 * vn(vWPos.xz * 0.18 + vWPos.y * 0.1);
          rock *= strata * mott * vec3(0.92, 0.9, 0.86);
          vec3 reefC = tri(tReef, vWPos, nw, 0.6);
          // 芝状の藻（上面）：緑茶色。サンゴモ（側面）：ピンク紫
          float turf = smoothstep(0.25, 0.7, vCover.x + (vn(vWPos.xz * 2.3) - 0.5) * 0.5);
          float coral = smoothstep(0.3, 0.75, vCover.y + (vn(vWPos.xy * 3.1 + vWPos.z) - 0.5) * 0.6);
          vec3 c = rock;
          c = mix(c, reefC * vec3(0.75, 0.85, 0.55), turf * 0.85);
          c = mix(c, vec3(0.62, 0.38, 0.5) * (0.7 + 0.5 * reefC.r), coral * 0.6);
          c *= 1.0 - vCover.z * 0.65;
          diffuseColor.rgb *= c * 1.35;
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          {
            vec3 nw2 = normalize(vNW);
            vec3 w = pow(abs(nw2), vec3(4.0)); w /= dot(w, vec3(1.0));
            vec2 tx = texture2D(normalMap, vWPos.zy * 0.45).xy * 2.0 - 1.0;
            vec2 ty = texture2D(normalMap, vWPos.xz * 0.45).xy * 2.0 - 1.0;
            vec2 tz = texture2D(normalMap, vWPos.xy * 0.45).xy * 2.0 - 1.0;
            vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
            nw2 = normalize(nw2 + pert * 0.8);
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

export function mergeGeoms(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = Object.keys(parts[0].attributes);
  const out = new THREE.BufferGeometry();
  let total = 0, itotal = 0;
  for (const g of parts) { total += g.attributes.position.count; itotal += g.index ? g.index.count : g.attributes.position.count; }
  for (const n of names) {
    const sz = parts[0].attributes[n].itemSize;
    const arr = new Float32Array(total * sz);
    let o = 0;
    for (const g of parts) { arr.set(g.attributes[n].array as Float32Array, o); o += g.attributes[n].count * sz; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, sz));
  }
  const idx = new Uint32Array(itotal);
  let io = 0, vo = 0;
  for (const g of parts) {
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io++] = (g.index.array as ArrayLike<number>)[i] + vo; }
    else for (let i = 0; i < g.attributes.position.count; i++) idx[io++] = i + vo;
    vo += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
