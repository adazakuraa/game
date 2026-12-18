// 流氷の入り江の氷（cold.ts 専用）。写真（ref-cold/NOTES.md）に基づく。
// ・氷は「氷の下面の深さ D(x,z)」の高さ場で持つ。D＝水面から氷の下面までの深さ（≒厚さの 0.9）。D=0 は開水面（リード）。
// ・氷盤の割れ方はボロノイ区画を歪ませた線。割れ目は閉じた継ぎ目・細いリード・押し合って盛り上がる圧力隆起（下に垂れる）の 3 種。
// ・厚さは区画ごとに 0.2〜2.8 m とばらつく。縁は欠けてでこぼこ、丸く融けて薄くなる（なめらかな多角形にしない）。
// ・下面は多スケールのうねり（大きな襞・えくぼ）とつらら状の突起で凸凹。
// ・見た目：厚い氷は光を通さず暗い緑灰、薄い氷は青緑に光る（透過率 exp(-k·厚さ)）。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { fbm, hash2, vnoise } from '../noise';

export const ICE_HALF = 80;

function sstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 氷の下面の深さ（符号付き）。(x, z) → D（m。正＝氷、負＝氷の外。縁でなめらかに 0） */
export function iceDraft(x: number, z: number): number {
  // 領域のゆがめ（大きな曲がりと、細かいギザ）
  const wx = x + 4.6 * fbm(x * 0.045, z * 0.045, 3, 11) + 1.3 * fbm(x * 0.2, z * 0.2, 3, 12) + 0.35 * fbm(x * 0.9, z * 0.9, 2, 15);
  const wz = z + 4.6 * fbm(x * 0.045 + 9, z * 0.045 - 4, 3, 13) + 1.3 * fbm(x * 0.2 + 5, z * 0.2, 3, 14) + 0.35 * fbm(x * 0.9 + 3, z * 0.9, 2, 16);
  // ボロノイ（区画の大きさ約 13 m。区画ごとに大きさが違うよう点を大きくずらす）
  const C = 13;
  const gx = Math.floor(wx / C), gz = Math.floor(wz / C);
  let d1 = 1e9, d2 = 1e9, i1x = 0, i1z = 0, i2x = 0, i2z = 0, p1x = 0, p1z = 0, p2x = 0, p2z = 0;
  for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
    const cx = gx + ox, cz = gz + oz;
    const px = (cx + 0.5 + (hash2(cx, cz, 1) - 0.5) * 0.95) * C, pz = (cz + 0.5 + (hash2(cx, cz, 2) - 0.5) * 0.95) * C;
    const d = (wx - px) * (wx - px) + (wz - pz) * (wz - pz);
    if (d < d1) { d2 = d1; i2x = i1x; i2z = i1z; p2x = p1x; p2z = p1z; d1 = d; i1x = cx; i1z = cz; p1x = px; p1z = pz; }
    else if (d < d2) { d2 = d; i2x = cx; i2z = cz; p2x = px; p2z = pz; }
  }
  // 最も近い境界までの距離
  const e = (d2 - d1) / (2 * Math.hypot(p2x - p1x, p2z - p1z) + 1e-6);
  const present1 = hash2(i1x, i1z, 3) > 0.16;
  const present2 = hash2(i2x, i2z, 3) > 0.16;
  // 開水面のうねり（大きなリード）。(0,0) 付近は必ず開ける
  const lead = fbm(x * 0.02 + 3, z * 0.02, 3, 21);
  let open = sstep(0.2, 0.42, lead) * 7;
  open += 9 * Math.exp(-((x * x + (z + 4) * (z + 4)) / 170));
  // 縁のでこぼこ（欠け・ギザ）
  const chip = 0.4 * fbm(x * 1.2, z * 1.2, 3, 31) + 0.16 * fbm(x * 4.3, z * 4.3, 2, 32) + 1.4 * Math.max(0, fbm(x * 0.22 + 5, z * 0.22, 3, 35) - 0.02) + 0.5 * Math.max(0, vnoise(x * 0.35, z * 0.35, 33)) * vnoise(x * 2.1, z * 2.1, 34);
  if (!present1) return -1;

  // 区画の厚さ：薄い若い氷から厚い氷まで
  const hT = hash2(i1x, i1z, 4);
  let th = 0.2 + 2.7 * Math.pow(hT, 1.55);
  th *= 0.78 + 0.34 * (0.5 + 0.5 * fbm(x * 0.05, z * 0.05, 2, 41)); // 区画の中でも厚さがゆるく変わる
  // 境界の種類
  let de: number, edgeKind: number;
  if (present2) {
    const k = hash2(Math.min(i1x, i2x) * 7 + Math.max(i1x, i2x), Math.min(i1z, i2z) * 13 + Math.max(i1z, i2z), 5);
    edgeKind = k < 0.4 ? 0 : k < 0.75 ? 1 : 2; // 0 継ぎ目 / 1 細いリード / 2 圧力隆起
    const along = 0.5 + 0.5 * vnoise(x * 0.18, z * 0.18, 51);
    const crackW = edgeKind === 1 ? 0.15 + 2.6 * along * along : edgeKind === 0 ? 0.0 + 0.12 * along : 0.0;
    de = e - crackW;
  } else {
    edgeKind = 3;
    de = e - (0.4 + 1.6 * hash2(i1x, i1z, 6));
  }
  de -= open;
  const rw = 0.9 + 1.5 * (0.5 + 0.5 * vnoise(x * 0.5, z * 0.5, 61)); // 縁の斜めの幅：丸く融けて薄くなる（切り立つ所〜ゆるやかな所）
  const edgeU = de + chip - 0.15;
  if (edgeU <= 0) return edgeU * 0.5 - 1e-4; // 氷の外（負の値＝縁までの目安の距離。縁でなめらかに 0 になる）
  const ramp = Math.pow(sstep(0, rw, edgeU), 0.7); // 縁は丸み（頂点でゆるやかに厚くなる）
  let D = th * ramp;
  // 圧力隆起：割れ目に沿って押し合い、下へ垂れ下がる（氷が重なる）
  if (edgeKind === 2) {
    const ridgeAmp = 0.7 + 2.0 * hash2(i1x, i1z, 7);
    const lump = 0.55 + 0.7 * (0.5 + 0.5 * vnoise(x * 0.4, z * 0.4, 71));
    D += ridgeAmp * lump * Math.exp(-Math.pow(e / 1.7, 2)) * ramp;
  }
  // 継ぎ目の溝（閉じた割れ目）
  if (edgeKind === 0) D -= Math.min(D * 0.5, 0.3) * Math.exp(-Math.pow(e / 0.16, 2));
  // 下面の凸凹：大きな襞（約 3 m）、中のうねり（約 0.7 m）、えくぼ（約 0.25 m）。厚いほど深い
  const amp = 0.06 + 0.2 * Math.min(1.5, th);
  const billow = 1 - Math.abs(fbm(x * 0.33 + 7, z * 0.33, 3, 81)) * 2; // 襞（山折り）
  const bump = fbm(x * 1.3, z * 1.3, 3, 82);
  const dimple = fbm(x * 3.8, z * 3.8, 2, 83);
  D += amp * (1.1 * billow + 0.7 * bump + 0.25 * dimple) * Math.min(1, ramp * 3);
  // つらら状の突起（まばら）
  const sp = Math.max(0, vnoise(x * 0.9, z * 0.9, 91) - 0.45);
  D += sp * sp * 4.5 * Math.min(1, th) * ramp;
  return Math.max(1e-4, D);
}

export type IceField = {
  n: number; h: number; D: Float32Array;
  /** (x,z) の氷の下面の深さ（双一次補間） */
  draft(x: number, z: number): number;
};

export function buildIceField(h: number): IceField {
  const n = Math.round((ICE_HALF * 2) / h) + 1;
  const D = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) D[j * n + i] = iceDraft(-ICE_HALF + i * h, -ICE_HALF + j * h);
  const draft = (x: number, z: number) => {
    const fi = (x + ICE_HALF) / h, fj = (z + ICE_HALF) / h;
    const i = Math.max(0, Math.min(n - 2, Math.floor(fi))), j = Math.max(0, Math.min(n - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    return Math.max(0, D[j * n + i] * (1 - u) * (1 - v) + D[j * n + i + 1] * u * (1 - v) + D[(j + 1) * n + i] * (1 - u) * v + D[(j + 1) * n + i + 1] * u * v);
  };
  return { n, h, D, draft };
}

/** 氷の材質（厚さ aD で透過・色を変える） */
export function makeIceMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0x8fa6ae, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  mat.shadowSide = THREE.DoubleSide;
  underwater(mat, {
    uniforms: { uCausticAmt: { value: 0.08 } }, // 氷の側面に集光模様の縞が出ないように（この材質だけ）
    vertexHead: `attribute float aD; varying float vD;`,
    vertexBegin: `#include <begin_vertex>\n vD = aD;`,
    fragmentHead: /* glsl */ `
      varying float vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float ice1(vec2 p){ return vn(p * 1.7) * 0.6 + vn(p * 5.3 + 5.0) * 0.4; }
    `,
  }, 'icethick');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        // 細かいえくぼ：ノイズの勾配で法線をわずかに曲げる（厚い氷ほど荒い）
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        float flat_ = smoothstep(0.35, 0.7, abs(wn.y));
        vec2 q = mix(vec2(vWPos.x + vWPos.z * 0.8, vWPos.y), vWPos.xz, flat_);
        float e = 0.1;
        float a0 = ice1(q), ax = ice1(q + vec2(e, 0.0)), az = ice1(q + vec2(0.0, e));
        vec3 gW = flat_ > 0.5 ? vec3((ax - a0) / e, 0.0, (az - a0) / e) : vec3((ax - a0) / e, (az - a0) / e, 0.0);
        normal = normalize(normal + (viewMatrix * vec4(gW, 0.0)).xyz * 0.1 * flat_);
      }`).replace('#include <emissivemap_fragment>', /* glsl */ `
      #include <emissivemap_fragment>
      {
        // 厚さ（m）。雪・汚れのむらで光学的な厚さを足す
        float th = vD * 1.12;
        vec3 wn2 = inverseTransformDirection(normal, viewMatrix);
        vec2 P = mix(vec2(vWPos.x + vWPos.z * 0.8, vWPos.y), vWPos.xz, smoothstep(0.35, 0.7, abs(wn2.y)));
        float snow = smoothstep(0.35, 0.8, vn(vWPos.xz * 0.06 + 3.0) * 0.6 + vn(vWPos.xz * 0.23) * 0.4);
        float tau = th + snow * 0.5;
        // 上から透けてくる光：赤から先に吸われるが、青は厚くても残る（厚い氷は暗い青灰〜白灰。緑の黒にはしない）
        vec3 trans = vec3(exp(-tau * 1.0), exp(-tau * 0.5), exp(-tau * 0.36)) + vec3(0.03, 0.04, 0.045);
        vec3 skyC = vec3(0.8, 0.97, 1.0);
        float fine = 0.75 + 0.3 * vn(P * 2.3) + 0.2 * vn(P * 7.0);
        // 白いまだら：氷の中の気泡・雪まじりの濁り（写真：下面が白っぽくまだら）
        float milk = smoothstep(0.42, 0.78, vn(P * 0.9 + 4.0) * 0.55 + vn(P * 3.1) * 0.3 + vn(P * 9.0) * 0.15);
        totalEmissiveRadiance += skyC * trans * 0.72 * fine;
        totalEmissiveRadiance += vec3(0.4, 0.5, 0.54) * milk * (0.5 + 0.5 * exp(-th * 0.6)) * 0.5;
        // 縁や薄い所は白く光る（光が回り込む）
        totalEmissiveRadiance += vec3(0.6, 0.75, 0.8) * smoothstep(0.55, 0.0, th) * 0.55;
        // 粒状の汚れ・藻の暗いつぶ（写真：下面に黒い点が散る）
        float fleck = smoothstep(0.9, 0.98, vn(P * 22.0 + vD * 3.0));
        totalEmissiveRadiance *= 1.0 - 0.3 * fleck;
      }
    `);
  };
  return mat;
}

/** 氷の高さ場から、LOD 付きの区画メッシュを作る */
export function buildIceChunks(field: IceField, mat: THREE.Material, mobile: boolean) {
  const group = new THREE.Group();
  const { n, h, D } = field;
  const CELLS = mobile ? 48 : 60; // 1 区画のセル数（LOD0）
  const nc = Math.ceil((n - 1) / CELLS);
  const at = (i: number, j: number) => D[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
  const lods = [1, 2, 4];
  type Ch = { cx: number; cz: number; meshes: (THREE.Mesh | null)[]; cur: number };
  const chunks: Ch[] = [];
  let tris0 = 0;
  for (let cj = 0; cj < nc; cj++) for (let ci = 0; ci < nc; ci++) {
    const i0 = ci * CELLS, j0 = cj * CELLS;
    const ch: Ch = { cx: -ICE_HALF + (i0 + CELLS / 2) * h, cz: -ICE_HALF + (j0 + CELLS / 2) * h, meshes: [], cur: -1 };
    for (let li = 0; li < lods.length; li++) {
      const st = lods[li];
      const ie = Math.min(n - 1, i0 + CELLS), je = Math.min(n - 1, j0 + CELLS);
      const ni = Math.ceil((ie - i0) / st), nj = Math.ceil((je - j0) / st);
      if (ni <= 0 || nj <= 0) { ch.meshes.push(null); continue; }
            // 頂点（格子点。氷の外＝D<=0 の点は使わない。縁をまたぐ三角形は縁で切る）
      const pos: number[] = [], nor: number[] = [], dd: number[] = [], sv: number[] = [], idx: number[] = [];
      const vid = new Int32Array((ni + 1) * (nj + 1)).fill(-1);
      const gi = (a: number) => Math.min(ie, i0 + a * st), gj = (b: number) => Math.min(je, j0 + b * st);
      const addV = (a: number, b: number) => {
        const k = b * (ni + 1) + a;
        if (vid[k] >= 0) return vid[k];
        const I = gi(a), J = gj(b);
        const s0 = at(I, J), d0 = Math.max(0, s0);
        const x = -ICE_HALF + I * h, z = -ICE_HALF + J * h;
        // 法線：高さ場の勾配（区画をまたいでも継ぎ目が出ない）
        const dx = (Math.max(0, at(I + st, J)) - Math.max(0, at(I - st, J))) / (2 * st * h), dz = (Math.max(0, at(I, J + st)) - Math.max(0, at(I, J - st))) / (2 * st * h);
        const l = Math.hypot(dx, 1, dz);
        pos.push(x, -d0, z); nor.push(-dx / l, -1 / l, -dz / l); dd.push(d0); sv.push(s0);
        vid[k] = pos.length / 3 - 1;
        return vid[k];
      };
      const cut = (u: number, w: number) => { // u（氷の中）と w（外）を結ぶ辺が縁と交わる点
        const t = sv[u] / (sv[u] - sv[w]);
        const q = pos.length / 3;
        pos.push(pos[u * 3] + (pos[w * 3] - pos[u * 3]) * t, 0, pos[u * 3 + 2] + (pos[w * 3 + 2] - pos[u * 3 + 2]) * t);
        const nx = nor[u * 3] + (nor[w * 3] - nor[u * 3]) * t, ny = nor[u * 3 + 1] + (nor[w * 3 + 1] - nor[u * 3 + 1]) * t, nz = nor[u * 3 + 2] + (nor[w * 3 + 2] - nor[u * 3 + 2]) * t;
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l); dd.push(0); sv.push(0);
        return q;
      };
      const tri = (p: number, q: number, r: number) => {
        const poly = [p, q, r], out: number[] = [];
        for (let i = 0; i < 3; i++) {
          const c = poly[i], nx = poly[(i + 1) % 3];
          const ci = sv[c] > 0, ni2 = sv[nx] > 0;
          if (ci) out.push(c);
          if (ci !== ni2) out.push(ci ? cut(c, nx) : cut(nx, c));
        }
        for (let i = 1; i + 1 < out.length; i++) idx.push(out[0], out[i], out[i + 1]);
      };
      for (let b = 0; b < nj; b++) for (let a = 0; a < ni; a++) {
        const s00 = at(gi(a), gj(b)), s10 = at(gi(a + 1), gj(b)), s01 = at(gi(a), gj(b + 1)), s11 = at(gi(a + 1), gj(b + 1));
        if (s00 <= 0 && s10 <= 0 && s01 <= 0 && s11 <= 0) continue;
        const v00 = addV(a, b), v10 = addV(a + 1, b), v01 = addV(a, b + 1), v11 = addV(a + 1, b + 1);
        tri(v00, v10, v01); tri(v10, v11, v01);
      }
      if (!idx.length) { ch.meshes.push(null); continue; }
      // 縁のスカート（隣の区画の LOD が違っても隙間が出ない。上へ 0.7 m）
      const skirt = (va: number, vb: number) => {
        if (sv[va] <= 0 || sv[vb] <= 0) return;
        const ya = pos[va * 3 + 1], yb = pos[vb * 3 + 1];
        const na = pos.length / 3;
        pos.push(pos[va * 3], Math.min(0.1, ya + 0.7), pos[va * 3 + 2], pos[vb * 3], Math.min(0.1, yb + 0.7), pos[vb * 3 + 2]);
        nor.push(nor[va * 3], nor[va * 3 + 1], nor[va * 3 + 2], nor[vb * 3], nor[vb * 3 + 1], nor[vb * 3 + 2]);
        dd.push(dd[va], dd[vb]); sv.push(1, 1);
        idx.push(va, vb, na, vb, na + 1, na);
      };
      for (let a = 0; a < ni; a++) {
        const k0 = (bb: number, aa: number) => vid[bb * (ni + 1) + aa];
        if (k0(0, a) >= 0 && k0(0, a + 1) >= 0) skirt(k0(0, a), k0(0, a + 1));
        if (k0(nj, a) >= 0 && k0(nj, a + 1) >= 0) skirt(k0(nj, a), k0(nj, a + 1));
      }
      for (let b = 0; b < nj; b++) {
        const k0 = (bb: number, a: number) => vid[bb * (ni + 1) + a];
        if (k0(b, 0) >= 0 && k0(b + 1, 0) >= 0) skirt(k0(b, 0), k0(b + 1, 0));
        if (k0(b, ni) >= 0 && k0(b + 1, ni) >= 0) skirt(k0(b, ni), k0(b + 1, ni));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('aD', new THREE.Float32BufferAttribute(dd, 1));
      g.setIndex(pos.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.visible = false;
      group.add(mesh);
      ch.meshes.push(mesh);
      if (li === 0) tris0 += idx.length / 3;
    }
    chunks.push(ch);
  }
  const lodAt = [38, 85];
  const update = (cam: THREE.Camera) => {
    for (const ch of chunks) {
      const d = Math.hypot(cam.position.x - ch.cx, cam.position.z - ch.cz);
      let li = d < lodAt[0] ? 0 : d < lodAt[1] ? 1 : 2;
      while (li > 0 && !ch.meshes[li]) li--;
      if (!ch.meshes[li]) { for (let k = 0; k < 3; k++) if (ch.meshes[k]) { li = k; break; } }
      if (li === ch.cur) continue;
      if (ch.cur >= 0 && ch.meshes[ch.cur]) ch.meshes[ch.cur]!.visible = false;
      if (ch.meshes[li]) ch.meshes[li]!.visible = true;
      ch.cur = li;
    }
  };
  return { group, update, tris0 };
}
