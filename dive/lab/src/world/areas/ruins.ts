// 海底遺跡：テオティワカンの「太陽のピラミッド」のような段のある大きな石のピラミッドが水没し、角が崩れ、藻の膜に覆われ、砂に埋もれかけている。
// 周りは「岩礁と砂浜の中間」（岩盤と転石が砂の中に出る）。作りは ref-ruins/NOTES.md の写真の観察に基づく：
//  ・形（太陽のピラミッド・水上の写真）：高さは底辺の約 1/3、帯状の段が数段、縁は狭い、頂上は平ら（底辺の約 2 割）、正面に細い一直線の大階段。
//  ・水没した石（バイア・水中）：垂直面は黒に近い暗褐色・オリーブの粒状の被覆、上面は淡い黄土色の砂泥が載る、石材は角が丸いが辺はほぼ直線、足元は貝殻まじりの砂。
//  ・与那国（水中）：段は高さ約 1 m、縁に細い白線、面は青灰色。右側は斜めに崩れた岩。
//  写真に無いもの（通りの壁・衛星の基壇・頂上の神殿・大型海藻）は作っていない。柱はユーザーの指定なので少数だけ（想像）。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';
import { fbm, rng } from '../noise';
import { BedGrid, coverOf, level } from '../rocky-terrain';
import { Placement, instanceAt, mergeGeoms, rockMaterial, swayMaterial, tuftGeo } from '../rockkit';
import { columnDrum, place, roundedBox } from '../stone';

const SIZE = 160;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- ピラミッドの寸法（m）。底の半幅 23、5 段、高さ 14（半幅:高さ≒1.6:1。写真は 1.5:1）、頂上の半幅 4.4（底の約 2 割）
const CX = 0, CZ = 0;
const A0 = 23, NT = 5, TH = 2.8, TW = 4.0, RUN = 2.6, TOPH = TH * NT;
const STAIR_SLOPE = TH / TW;
const TOP_HALF = A0 - TW * (NT - 1) - RUN;

/** 段の断面。d＝中心からの（四角の）距離。戻り値＝基準面からの高さ */
function tierProfile(d: number): number {
  let h = 0;
  for (let i = 0; i < NT; i++) {
    const s = Math.min(1, (A0 - TW * i - d) / RUN);
    if (s <= 0) continue;
    const ss = s * s * (3 - 2 * s) * 0.25 + s * 0.75;
    h = Math.max(h, TH * i + TH * ss);
  }
  return h;
}

type Layer = { x0: number; z0: number; step: number; n: number; h: Float32Array; sand: Float32Array; tone: Float32Array; ao: Float32Array; on: Uint8Array | null };

export function buildRuinsArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(4242);
  const t0 = performance.now();

  // ---- 1) 周りの地面：岩礁の地形（岩盤・転石・砂溜まり）を、岩を減らして砂寄りにし、少し深く
  const gstep = ctx.mobile ? 0.55 : 0.4;
  const grid = new BedGrid(SIZE, gstep);
  const N = grid.n;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * gstep - SIZE / 2, z = j * gstep - SIZE / 2, k = j * N + i;
    const lv = level(x, z);
    // 起伏の強さと大きなうねりを場所で変える（同じ大きさのこぶが並ぶと規則的に見える）。遺跡の足元は高さを変えない（台の下がえぐれる）
    const far = sm(27, 40, Math.max(Math.abs(x - CX), Math.abs(z - CZ)));
    const amp = 0.03 + 0.4 * sm(0, 0.45, fbm(x * 0.045 + 7, z * 0.045, 3, 101));
    grid.h[k] = -4.6 + lv + (grid.h[k] - lv) * (0.55 + (amp - 0.55) * far) + fbm(x * 0.028, z * 0.028 + 9, 3, 102) * 2.2 * far;
    // 砂は広くかぶせ、ところどころ岩盤が出る
    grid.sand[k] = Math.min(1, grid.sand[k] * 1.25 + 0.15 + 0.7 * (1 - sm(0.1, 0.5, amp)) - 0.5 * sm(0.05, 0.4, fbm(x * 0.09, z * 0.09, 3, 103)));
  }
  const gndAt = (x: number, z: number) => grid.at(x, z);
  let sumG = 0;
  for (let a = 0; a < 40; a++) { const t = a / 40 * 6.283; sumG += gndAt(CX + Math.cos(t) * 27, CZ + Math.sin(t) * 27); }
  const B0 = sumG / 40 - 1.3;

  // ---- 2) 遺跡の高さ（絶対）。ピラミッド＋前庭の台＋大階段。なければ -1e9
  function ruinAbs(x: number, z: number): number {
    const dx = x - CX, dz = z - CZ;
    if (Math.abs(dx) > 40 || Math.abs(dz) > 40) return -1e9;
    const w1 = fbm(x * 0.09 + 3, z * 0.09, 2, 81), w2 = fbm(x * 0.45, z * 0.45 + 2, 2, 82), w3 = fbm(x * 1.4, z * 1.4, 2, 83);
    // 崩落：場所によって段が大きく欠ける（写真：与那国は右側が斜めに崩れる）
    const col = sm(0.05, 0.55, fbm(x * 0.05 + 11, z * 0.05, 2, 84) * 0.8 + 0.5 * (dx * 0.025 - dz * 0.02));
    const p = 8;
    const cheb = Math.pow(Math.pow(Math.abs(dx), p) + Math.pow(Math.abs(dz), p), 1 / p);
    const d = cheb + w1 * 1.2 + w2 * 0.4 + w3 * 0.1 + col * 3.0 * sm(6, 16, cheb);
    let h = tierProfile(d);
    // 前庭の台（写真：ピラミッドの前に低い台）。縁は砂に埋もれ、欠ける
    const dp = cheb + w1 * 3.0 + w2 * 1.4 + col * 2.0;
    h = Math.max(h, 1.6 * (1 - sm(A0 + 3.5, A0 + 7.5, dp)) + w3 * 0.08);
    // 正面（+z）の細い大階段（写真：頂上まで一直線）。両脇に低い斜めの欄干
    if (dz > TOP_HALF + 0.3 && dz < 40) {
      const SW = 2.1 + w2 * 0.25, ax = Math.abs(dx + w2 * 0.3);
      if (ax < SW + 1.5) {
        const line = TH + (A0 - RUN - dz) * STAIR_SLOPE + 0.1;
        const dmg = sm(0.1, 0.6, fbm(x * 0.17, z * 0.17 + 5, 2, 85)) * 0.5 + col * 0.8 + Math.abs(w3) * 0.2;
        let hs: number;
        if (ax < SW) {
          const q = line / 0.5, fl = Math.floor(q);
          hs = 0.5 * (fl + sm(0.7, 1, q - fl)) - dmg * 0.7;
        } else {
          hs = line + 0.5 - dmg * 1.0 - (ax - SW) * 0.1;
        }
        hs -= sm(SW + 0.6, SW + 1.5, ax) * 1.0;
        h = Math.max(h, Math.min(hs, line + 0.6));
      }
    }
    if (h > 0.05) h += fbm(x * 1.7, z * 1.7, 2, 86) * 0.07 + fbm(x * 5, z * 5, 2, 87) * 0.02;
    return h > 0.02 ? B0 + h : -1e9;
  }

  // ---- 3) 魚・カメラ用の床（粗い格子）：地面と遺跡の高い方。石材・柱は後で重ねる
  const FH = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    FH[j * N + i] = Math.max(grid.h[j * N + i], ruinAbs(i * gstep - SIZE / 2, j * gstep - SIZE / 2));
  }
  const floorAt = (x: number, z: number) => {
    const fi = Math.min(N - 1.001, Math.max(0, (x + SIZE / 2) / gstep)), fj = Math.min(N - 1.001, Math.max(0, (z + SIZE / 2) / gstep));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    return FH[j * N + i] * (1 - u) * (1 - v) + FH[j * N + i + 1] * u * (1 - v) + FH[(j + 1) * N + i] * (1 - u) * v + FH[(j + 1) * N + i + 1] * u * v;
  };
  const stampDisc = (cx: number, cz: number, r: number, top: number) => {
    const i0 = Math.max(0, Math.floor((cx - r + SIZE / 2) / gstep)), i1 = Math.min(N - 1, Math.ceil((cx + r + SIZE / 2) / gstep));
    const j0 = Math.max(0, Math.floor((cz - r + SIZE / 2) / gstep)), j1 = Math.min(N - 1, Math.ceil((cz + r + SIZE / 2) / gstep));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (Math.hypot(i * gstep - SIZE / 2 - cx, j * gstep - SIZE / 2 - cz) <= r) FH[j * N + i] = Math.max(FH[j * N + i], top);
    }
  };
  const nrmAt = (x: number, z: number, out: THREE.Vector3) => {
    const e = 0.5;
    return out.set(floorAt(x - e, z) - floorAt(x + e, z), 2 * e, floorAt(x, z - e) - floorAt(x, z + e)).normalize();
  };

  // ---- 4) 材質（岩礁の材質を借りて、遺跡の色と石のつなぎ目に調整）
  const makeMat = (key: string, joints: boolean) => {
    const m = rockMaterial('rocky');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.fragmentShader = sh.fragmentShader
        // 写真（バイア）：被覆は黒に近い暗褐色・オリーブの粒状
        .replace('vec3 brown = vec3(0.4, 0.27, 0.1) * (0.8 + 0.5 * lum);', 'vec3 brown = mix(vec3(0.1, 0.11, 0.05), vec3(0.24, 0.2, 0.09), vn(vWPos.xz * 0.5 + vWPos.y * 0.3)) * (0.7 + 0.9 * lum);')
        .replace('smoothstep(0.46, 0.58, mz) * cov * 1.0', '0.0')
        .replace('c = mix(c, pink, cor * (1.0 - turf) * 0.7);', 'c = mix(c, pink, cor * (1.0 - turf) * 0.3);')
        .replace('pert * 0.8', 'pert * 1.5')
        .replace('(uMode < 0.5 ? 1.35 : 1.9)', '(uMode < 0.5 ? 1.1 : 1.9)')
        .replace('c *= 1.0 - cav * 0.62;', joints ? /* glsl */ `
          {
            vec3 an = abs(nw);
            float row = vWPos.y / 0.85;
            float ri = floor(row);
            float off = h21(vec2(ri, 3.0)) * 5.0;
            float bl = 1.2 + 1.8 * h21(vec2(ri, 9.0));
            float lw = (an.x > an.z ? vWPos.z : vWPos.x);
            float lhh = abs(fract(row) - 0.5) * 2.0;
            float lvv = abs(fract((lw + off) / bl) - 0.5) * 2.0;
            float jw = max(smoothstep(0.9, 0.99, lhh), smoothstep(0.94, 0.995, lvv) * (1.0 - smoothstep(0.55, 0.85, an.y)));
            float hid = smoothstep(0.35, 0.6, fb(vWPos.xz * 0.5 + vWPos.y * 0.8));
            c *= 1.0 - 0.45 * jw * (1.0 - 0.65 * hid) * (1.0 - smoothstep(0.6, 0.9, an.y));
          }
          c *= 1.0 - cav * 0.62;` : 'c *= 1.0 - cav * 0.62;');
    };
    m.customProgramCacheKey = () => key;
    return m;
  };
  const matGround = makeMat('ruins-ground', false);
  const matStone = makeMat('ruins-stone', true);
  matStone.polygonOffset = true; matStone.polygonOffsetFactor = -1; matStone.polygonOffsetUnits = -1;

  // ---- 5) 格子 → メッシュ（チャンクに分け、見えない所は描かない）
  const tmpN = new THREE.Vector3();
  function layerMeshes(L: Layer, mat: THREE.Material, CH: number) {
    const n = L.n;
    for (let cj = 0; cj < n - 1; cj += CH) for (let ci = 0; ci < n - 1; ci += CH) {
      const ni = Math.min(CH, n - 1 - ci), nj = Math.min(CH, n - 1 - cj);
      let any = !L.on;
      if (L.on) for (let j = 0; j < nj && !any; j++) for (let i = 0; i < ni; i++) if (L.on[(cj + j) * (n - 1) + ci + i]) { any = true; break; }
      if (!any) continue;
      const vcount = (ni + 1) * (nj + 1);
      const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), cover = new Float32Array(vcount * 4), sandA = new Float32Array(vcount), uv = new Float32Array(vcount * 2);
      let o = 0;
      for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++, o++) {
        const gi = ci + i, gj = cj + j, k = gj * n + gi;
        const x = L.x0 + gi * L.step, z = L.z0 + gj * L.step, h = L.h[k];
        pos[o * 3] = x; pos[o * 3 + 1] = h; pos[o * 3 + 2] = z;
        const hl = L.h[gj * n + Math.max(0, gi - 1)], hr = L.h[gj * n + Math.min(n - 1, gi + 1)];
        const hd = L.h[Math.max(0, gj - 1) * n + gi], hu = L.h[Math.min(n - 1, gj + 1) * n + gi];
        tmpN.set(hl - hr, 2 * L.step, hd - hu).normalize();
        nor[o * 3] = tmpN.x; nor[o * 3 + 1] = tmpN.y; nor[o * 3 + 2] = tmpN.z;
        const sand = L.sand[k];
        coverOf(tmpN.y, L.ao[k] * (1 - sand), x, h, z, L.tone[k], cover, o * 4);
        cover[o * 4] *= 1 - sand; cover[o * 4 + 1] *= 1 - sand * 0.8;
        sandA[o] = sand;
      }
      const idx: number[] = [];
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
        if (L.on && !L.on[(cj + j) * (n - 1) + ci + i]) continue;
        const a = j * (ni + 1) + i, b = a + 1, c = a + ni + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
      g.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
    }
  }
  layerMeshes({ x0: -SIZE / 2, z0: -SIZE / 2, step: gstep, n: N, h: grid.h, sand: grid.sand, tone: grid.tone, ao: grid.ao, on: null }, matGround, Math.round(16 / gstep));

  function ruinLayer(cx: number, cz: number, half: number, step: number): Layer {
    const n = Math.round(half * 2 / step) + 1;
    const x0 = cx - half, z0 = cz - half;
    const h = new Float32Array(n * n), sand = new Float32Array(n * n), tone = new Float32Array(n * n), ao = new Float32Array(n * n);
    const g = new Float32Array(n * n), rel = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * n + i;
      g[k] = gndAt(x, z); rel[k] = ruinAbs(x, z); h[k] = Math.max(g[k], rel[k]);
    }
    const on = new Uint8Array((n - 1) * (n - 1));
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const k = j * n + i;
      let a = false;
      for (const q of [k, k + 1, k + n, k + n + 1]) if (rel[q] > g[q] + 0.03) a = true;
      on[j * (n - 1) + i] = a ? 1 : 0;
    }
    const rings = [3, 8];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = x0 + i * step, z = z0 + j * step;
      const hl = h[j * n + Math.max(0, i - 1)], hr = h[j * n + Math.min(n - 1, i + 1)], hd = h[Math.max(0, j - 1) * n + i], hu = h[Math.min(n - 1, j + 1) * n + i];
      const ny = 2 * step / Math.hypot(hl - hr, 2 * step, hd - hu);
      // 写真（バイア）：平らな上面は淡い黄土色の砂泥が載り、垂直面は暗い被覆のまま
      const flat = sm(0.8, 0.97, ny);
      const drift = flat * (0.55 + 0.4 * sm(-0.2, 0.4, fbm(x * 0.28 + 4, z * 0.28, 2, 95)));
      const foot = 1 - sm(0.05, 1.0, h[k] - g[k]);
      // 大階段にも砂だまりを載せる（階段だけ砂が無いと不自然）。石が出ている所も残す
      const onStair = Math.abs(x - CX) < 4 && z - CZ > TOP_HALF && z - CZ < 42;
      const heap = onStair ? sm(-0.15, 0.3, fbm(x * 0.5 + 2, z * 0.35, 3, 104)) * sm(0.45, 0.8, ny) : 0;
      sand[k] = Math.min(1, Math.max(drift, foot * 0.92, heap));
      tone[k] = 0.4 + 0.15 * fbm(x * 0.12, z * 0.12, 2, 96);
      let acc = 0;
      for (const r of rings) {
        let s = 0;
        for (let a = 0; a < 8; a++) {
          const ii = Math.min(n - 1, Math.max(0, i + Math.round(Math.cos(a * 0.785) * r))), jj = Math.min(n - 1, Math.max(0, j + Math.round(Math.sin(a * 0.785) * r)));
          s += h[jj * n + ii];
        }
        acc += Math.max(0, s / 8 - h[k]) / (r * step * 0.8);
      }
      ao[k] = Math.min(1, acc * 0.5);
    }
    return { x0, z0, step, n, h, sand, tone, ao, on };
  }
  const fstep = ctx.mobile ? 0.26 : 0.16;
  const LP = ruinLayer(CX, CZ, 31, fstep);
  layerMeshes(LP, matStone, Math.round(8 / fstep));
  console.log(`[ruins] terrain ${(performance.now() - t0) | 0} ms`);

  // ---- 6) 石材・柱（崩れてずれた石材。写真：直方体に近く、角は丸く、辺はほぼ直線）
  const parts: THREE.BufferGeometry[] = [];
  const rocks: Area['rocks'] = [{ x: CX, z: CZ, r: 20 }];
  const Yv = new THREE.Vector3(0, 1, 0), tn = new THREE.Vector3();
  function block(x: number, z: number, hx: number, hy: number, hz: number, seed: number, o: { yaw?: number; tilt?: number; sink?: number; y?: number } = {}) {
    const y0 = o.y ?? floorAt(x, z);
    const g = roundedBox(hx, hy, hz, Math.min(hx, hy, hz) * 0.22, 6, seed, 0.05);
    nrmAt(x, z, tn);
    const q = new THREE.Quaternion().setFromUnitVectors(Yv, tn.clone().lerp(Yv, 0.5).normalize());
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * (o.tilt ?? 0.3), o.yaw ?? R() * 6.28, (R() - 0.5) * (o.tilt ?? 0.3), 'YXZ')));
    parts.push(place(g, new THREE.Vector3(x, y0 + hy * (o.sink ?? 0.35), z), q));
    return y0 + hy * 2 * (1 - (o.sink ?? 0.35) * 0.5);
  }
  function column(x: number, z: number, nDrum: number, seed: number) {
    const y0 = floorAt(x, z);
    let top = block(x, z, 1.1, 0.35, 1.1, seed, { tilt: 0.08, sink: 0.75, y: y0 - 0.2 });
    let cx = x, cz = z, tx = 0, tz = 0;
    for (let k = 0; k < nDrum; k++) {
      const h = 1.0 + R() * 0.55;
      cx += (R() - 0.5) * 0.14 + tx * 0.8; cz += (R() - 0.5) * 0.14 + tz * 0.8;
      tx += (R() - 0.5) * 0.12; tz += (R() - 0.5) * 0.12;
      parts.push(place(columnDrum(0.66, h, seed + k + 1, 0.06, 0.03), new THREE.Vector3(cx, top - 0.05, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(tz, R() * 6.28, -tx, 'YXZ'))));
      top += h - 0.08;
    }
    stampDisc(x, z, 1.1, y0 + 0.5);
    rocks.push({ x, z, r: 2.4 });
    return { x, z };
  }
  function fallenDrum(x: number, z: number, yaw: number, seed: number) {
    const r = 0.64, h = 1.1 + R() * 0.7;
    const g = columnDrum(r, h, seed, 0.06, 0.03);
    g.translate(0, -h / 2, 0);
    parts.push(place(g, new THREE.Vector3(x, floorAt(x, z) + r * 0.45, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, Math.PI / 2 + (R() - 0.5) * 0.25, 'YXZ'))));
  }

  // 崩れ落ちた石材：崩落した段の下・前庭の縁に（写真：直方体の石が互いにずれて重なる）
  for (let t = 0, n = 0; t < 6000 && n < 170; t++) {
    const x = CX + (R() - 0.5) * 62, z = CZ + (R() - 0.5) * 62;
    const dx = x - CX, dz = z - CZ, cheb = Math.max(Math.abs(dx), Math.abs(dz));
    if (cheb < 8 || cheb > 31) continue;
    const onStone = floorAt(x, z) > gndAt(x, z) + 0.2;
    const col = sm(0.05, 0.55, fbm(x * 0.05 + 11, z * 0.05, 2, 84) * 0.8 + 0.5 * (dx * 0.025 - dz * 0.02));
    const near = Math.exp(-Math.max(0, cheb - 22) / 4);
    if (R() > 0.1 + 0.7 * col * near + 0.2 * near) continue;
    if (!onStone && cheb < 23) continue;
    const s = 0.4 + R() * R() * 0.9;
    block(x, z, s * (1.0 + R() * 0.8), s * (0.5 + R() * 0.3), s * (0.8 + R() * 0.6), 1000 + n, { tilt: 0.5 });
    n++;
  }
  // 柱（ユーザーの指定。写真には無いので少数。高さ・傾きはばらばら）
  const colSpots = [
    column(-14.5, 35.5, 4, 2000), column(-9.8, 40.5, 2, 2010), column(17, 34, 3, 2020), column(-26, 20, 1, 2030),
  ];
  fallenDrum(-12, 38.5, 0.7, 2100); fallenDrum(-11.2, 39.8, 0.2, 2101); fallenDrum(14, 35, 1.9, 2102); fallenDrum(-23, 22, 2.5, 2104);
  // 遠くに点在する石材（砂に半分埋まる）
  for (let i = 0; i < 40; i++) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140;
    if (Math.max(Math.abs(x - CX), Math.abs(z - CZ)) < 34) continue;
    if (grid.sandAt(x, z) < 0.35 && R() < 0.5) continue;
    const s = 0.4 + R() * R() * 0.9;
    block(x, z, s * (1 + R() * 0.8), s * 0.6, s * (0.8 + R() * 0.6), 2300 + i, { tilt: 0.7, sink: 0.5 });
  }

  const spotsB: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  if (parts.length) {
    const g = mergeGeoms(parts);
    const pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
    const cnt = pos.count;
    const cover = new Float32Array(cnt * 4), sandA = new Float32Array(cnt), uv = new Float32Array(cnt * 2);
    for (let i = 0; i < cnt; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ny = nor.getY(i);
      const cav = Math.max(0, 0.4 - (y - (floorAt(x, z) - 0.2))) * 0.6;
      coverOf(ny, cav, x, y, z, 0.4, cover, i * 4);
      sandA[i] = ny > 0.85 ? (0.5 + 0.4 * sm(-0.2, 0.4, fbm(x * 0.9, z * 0.9, 2, 98))) : 0;
      cover[i * 4] *= 1 - sandA[i];
    }
    g.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
    g.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, matStone);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    for (let i = 0; i < cnt; i += 3) {
      if (nor.getY(i) > 0.4 && sandA[i] < 0.3) spotsB.push({ p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)), n: new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)) });
    }
  }

  // ---- 7) 藻の房：写真（バイア）では岩の縁から小さな褐色の房が 1〜2 個出る程度。被覆が主（材質）なので、房は小さくまばらに
  {
    const spots: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
    const L = LP;
    for (let t = 0; t < 9000 && spots.length < 3000; t++) {
      const i = 1 + Math.floor(R() * (L.n - 2)), j = 1 + Math.floor(R() * (L.n - 2));
      if (!L.on![j * (L.n - 1) + i]) continue;
      const k = j * L.n + i;
      if (L.sand[k] > 0.6) continue;
      tn.set(L.h[k - 1] - L.h[k + 1], 2 * L.step, L.h[k - L.n] - L.h[k + L.n]).normalize();
      if (tn.y < 0.3) continue;
      spots.push({ p: new THREE.Vector3(L.x0 + i * L.step, L.h[k], L.z0 + j * L.step), n: tn.clone() });
    }
    const gspots: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
    for (let t = 0; t < 40000 && gspots.length < 1500; t++) {
      const x = (R() - 0.5) * 148, z = (R() - 0.5) * 148;
      if (grid.sandAt(x, z) > 0.4 || floorAt(x, z) > gndAt(x, z) + 0.1) continue;
      grid.normalAt(x, z, tn);
      gspots.push({ p: new THREE.Vector3(x, gndAt(x, z), z), n: tn.clone() });
    }
    const brown = tuftGeo(6, 0.07, 11), green = tuftGeo(8, 0.05, 13, 0.2);
    const mat = swayMaterial('ruins-algae', 0.08);
    const brownC = [0x5a4018, 0x6a4a1a, 0x4a3a18], greenC = [0x4a6a1e, 0x3c5a1c];
    const mk = (sp: typeof spots, n: number, h0: number, h1: number, cols: number[], seed: number, th: number): Placement[] => {
      const out: Placement[] = [];
      if (!sp.length) return out;
      for (let i = 0; i < n; i++) {
        const s = sp[Math.floor(R() * sp.length)];
        if (fbm(s.p.x * 0.18 + seed, s.p.z * 0.18, 2, 99) < th) continue;
        out.push({ p: s.p.clone(), up: s.n.clone().lerp(Yv, 0.6).normalize(), h: h0 + R() * (h1 - h0), yaw: R() * 6.28, col: new THREE.Color(cols[Math.floor(R() * cols.length)]).multiplyScalar(0.8 + R() * 0.4) });
      }
      return out;
    };
    const all = [...spots, ...spotsB];
    group.add(instanceAt(brown, mat, mk(all, 700, 0.12, 0.32, brownC, 1, 0.05), 1, 0, 0.03));
    group.add(instanceAt(green, mat, mk(all, 500, 0.08, 0.22, greenC, 9, 0.1), 1, 0, 0.03));
    group.add(instanceAt(brown, mat, mk(gspots, 350, 0.12, 0.3, brownC, 17, 0.05), 1, 0, 0.03));
    group.add(instanceAt(green, mat, mk(gspots, 300, 0.08, 0.2, greenC, 21, 0.1), 1, 0, 0.03));
  }
  console.log(`[ruins] ready ${(performance.now() - t0) | 0} ms, tris ${group.children.reduce((a, c) => a + ((c as THREE.Mesh).geometry?.index?.count ?? 0) / 3, 0) | 0}`);

  // ---- 8) 見どころ
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
  const top = B0 + TOPH;
  const fy = (x: number, z: number, up: number) => floorAt(x, z) + up;
  const c0 = colSpots[0];
  const views = [
    { name: 'ピラミッドの遠景', ...look(16, B0 + 7, 38, 0, B0 + 6.5, 0) },
    { name: '正面の大階段', ...look(1.5, fy(1.5, 36, 2.2), 36, 0, B0 + 8, 13) },
    { name: '頂上から見下ろす', ...look(CX - 1, top + 2.4, CZ + 2.5, CX + 1, B0 + 2, 34) },
    { name: '崩れた柱', ...look(c0.x - 7, fy(c0.x - 7, c0.z + 8, 2.2), c0.z + 8, c0.x, floorAt(c0.x, c0.z) + 2.5, c0.z) },
    { name: '段の縁と砂', ...look(-9, fy(-9, 20, 0.6), 20, -9.5, floorAt(-9.5, 14) + 0.2, 14) },
    { name: '周りの岩と砂', ...look(-40, fy(-40, 30, 2.2), 30, -30, gndAt(-30, 18) + 0.5, 18) },
  ];
  const area: Area = {
    id: 'ruins', name: '海底遺跡', sub: '水没した階段状のピラミッド', group, half: 75,
    floor: floorAt,
    rocks,
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views,
    env: { sigma: [0.17, 0.04, 0.022], scatter: [0.008, 0.12, 0.34], turb: 0.006, sun: 1.15, hemi: 1.55 },
  };
  return area;
}
