// 海藻の森：弱めの岩礁（暗い藻に覆われた丸い岩の高まりと砂の溜まり）に、背の高いケルプが茂る。
// 地形は world/kelp-terrain.ts（岩礁の作りを弱めたもの）。藻は 4 層：
//  ・林冠：ジャイアントケルプ Macrocystis（深い側 x<20。茎の束が水面まで。葉の付け根に浮き袋）
//  ・中層：カジメ・アラメ型（太い茎の先に帯状の葉が房になる。高さ 1〜1.6 m。林の下と浅い側）
//  ・浅い側 x>15：ワカメ型（短い茎に幅広の波打つ葉）とホンダワラ型（細い枝に小さな葉と気泡）
//  ・下層：岩の上の短い褐藻の房、ところどころに紅藻。海底の岩は暗い藻の膜に覆われ、側面はサンゴモのピンク
// 写真の根拠は ref-kelp/NOTES.md（Commons の写真）。藻の向き（流れ）は一方向。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';
import { fbm, rng } from '../noise';
import { underwater } from '../../water/optics';
import { SpotList, instanceAt, rockMaterial, swayMaterial, tuftGeo, urchinGeo } from '../rockkit';
import { coverOf } from '../rocky-terrain';
import { KelpGrid } from '../kelp-terrain';
import { buildKelp } from './kelp-kit';
import type { KelpPlant } from './kelp-kit';

const SIZE = 160;

export function buildKelpArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(2024);
  const t0 = performance.now();
  const step = ctx.mobile ? 0.5 : 0.4;
  const grid = new KelpGrid(SIZE, step);
  const N = grid.n;

  // ---- 地形（高さ場をチャンクに分けて描く）。岩は暗い藻の膜で厚く覆われる（写真 #2）
  const mat = rockMaterial('rocky');
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.fragmentShader = sh.fragmentShader
        .replace('vec3 brown = vec3(0.4, 0.27, 0.1) * (0.8 + 0.5 * lum);', 'vec3 brown = mix(vec3(0.17, 0.15, 0.05), vec3(0.34, 0.25, 0.09), vn(vWPos.xz * 0.4 + vWPos.y * 0.2)) * (0.8 + 0.7 * lum);')
        .replace('pert * 0.8', 'pert * 1.5')
        .replace('(uMode < 0.5 ? 1.35 : 1.9)', '(uMode < 0.5 ? 0.6 : 1.9)');
    };
    mat.customProgramCacheKey = () => 'kelp-bed-tuned';
  }
  const CH = Math.round(50 * (0.32 / step));
  const tmpN = new THREE.Vector3();
  for (let cj = 0; cj < N - 1; cj += CH) for (let ci = 0; ci < N - 1; ci += CH) {
    const ni = Math.min(CH, N - 1 - ci), nj = Math.min(CH, N - 1 - cj);
    const vc = (ni + 1) * (nj + 1);
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), cover = new Float32Array(vc * 4), sandA = new Float32Array(vc), uv = new Float32Array(vc * 2);
    let o = 0;
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++, o++) {
      const gi = ci + i, gj = cj + j, k = gj * N + gi;
      const x = gi * step - SIZE / 2, z = gj * step - SIZE / 2, h = grid.h[k];
      pos[o * 3] = x; pos[o * 3 + 1] = h; pos[o * 3 + 2] = z;
      const hl = grid.h[gj * N + Math.max(0, gi - 1)], hr = grid.h[gj * N + Math.min(N - 1, gi + 1)];
      const hd = grid.h[Math.max(0, gj - 1) * N + gi], hu = grid.h[Math.min(N - 1, gj + 1) * N + gi];
      tmpN.set(hl - hr, 2 * step, hd - hu).normalize();
      nor[o * 3] = tmpN.x; nor[o * 3 + 1] = tmpN.y; nor[o * 3 + 2] = tmpN.z;
      const sand = grid.sand[k];
      coverOf(tmpN.y, grid.ao[k] * (1 - sand), x, h, z, grid.tone[k], cover, o * 4);
      cover[o * 4] = Math.min(1, cover[o * 4] * 1.3) * (1 - sand); cover[o * 4 + 1] *= 1 - sand * 0.8;
      sandA[o] = sand;
    }
    const idx: number[] = [];
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const a = j * (ni + 1) + i, b = a + 1, c = a + ni + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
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

  // ---- 面の点（藻・生き物を置く）
  const spots: SpotList = [];
  const nrm = new THREE.Vector3();
  for (let t = 0; t < 120000 && spots.length < 20000; t++) {
    const x = (R() - 0.5) * 148, z = (R() - 0.5) * 148;
    if (grid.sandAt(x, z) > 0.5) continue;
    grid.normalAt(x, z, nrm);
    spots.push({ p: new THREE.Vector3(x, grid.at(x, z), z), n: nrm.clone(), cav: grid.aoAt(x, z) });
  }
  const push: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const dep = (x: number, z: number) => -grid.at(x, z);

  // ---- 林冠：ジャイアントケルプ。茎の束（根は岩の上）。林は密な所と切れ間のまだら。浅い側では生えない
  const giantP: KelpPlant[] = [];
  const nGiant = ctx.mobile ? 70 : 150;
  for (let i = 0, g = 0; i < nGiant && g++ < 12000;) {
    const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146;
    const d = dep(x, z);
    if (d < 8.5) continue;
    const dens = fbm(x * 0.05 + 9, z * 0.05 + 2, 3, 21) + 0.25 * fbm(x * 0.2, z * 0.2, 2, 23);
    if (dens < -0.1 && R() < 0.9) continue; // 切れ間（疎）
    if (dens < 0.1 && R() < 0.3) continue;
    if (grid.sandAt(x, z) > 0.55) continue;
    giantP.push({ x, y: grid.at(x, z) - 0.05, z, H: d * 1.08 + 1.0, stipes: ctx.mobile ? 4 : 5, spread: 0.4 + R() * 0.5 });
    i++;
  }
  const giant = buildKelp(giantP, {
    stipeW: 0.02, leafGap: 0.2, leafLen: [0.6, 1.1], leafW: [0.13, 0.26], leafFrom: 1.0, leafUp: [0.2, 0.7],
    canopy: 2.0, canopyGap: 0.16,
    leafLo: [0.36, 0.25, 0.04], leafHi: [0.62, 0.45, 0.07], stipeCol: [0.3, 0.2, 0.05],
    glow: 0.18, sway: 0.08, lean: 0.12, clampSurface: true, seg: ctx.mobile ? 3 : 4, bulb: 0.1,
  }, 5, push);

  // ---- 中層：カジメ・アラメ型（太い茎の先に葉の房）。深さ 3.5〜11 m の岩の上。林の下にも、浅い側には密に
  const kajP: KelpPlant[] = [];
  const nKaj = ctx.mobile ? 500 : 1200;
  for (let i = 0, g = 0; i < nKaj && g++ < 40000;) {
    const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146;
    const d = dep(x, z);
    if (d < 3.5 || d > 11.5) continue;
    if (grid.sandAt(x, z) > 0.4) continue;
    const dens = fbm(x * 0.07 + 5, z * 0.07 - 3, 3, 31);
    const shallow = Math.min(1, Math.max(0, (11 - d) / 6));
    if (R() > 0.2 + 0.7 * shallow + dens * 0.5) continue;
    kajP.push({ x, y: grid.at(x, z) - 0.04, z, H: 1.0 + R() * 0.7, stipes: 2 + Math.floor(R() * 3), spread: 0.35 });
    i++;
  }
  const kaj = buildKelp(kajP, {
    stipeW: 0.018, leafGap: 0.1, leafLen: [0.4, 0.8], leafW: [0.05, 0.1], leafFrom: 0.62, leafUp: [0.4, 0.85],
    canopy: 0, canopyGap: 0, leafLo: [0.16, 0.1, 0.025], leafHi: [0.42, 0.26, 0.05], stipeCol: [0.22, 0.15, 0.04],
    glow: 0.2, sway: 0.1, lean: 0.07, clampSurface: false, seg: 4,
  }, 9, push);

  // ---- ワカメ型：短い茎に幅広で波打つ葉。浅い側（x>12）の岩の上
  const wakP: KelpPlant[] = [];
  const nWak = ctx.mobile ? 160 : 420;
  for (let i = 0, g = 0; i < nWak && g++ < 30000;) {
    const x = 12 + R() * 58, z = (R() - 0.5) * 146;
    const d = dep(x, z);
    if (d < 3 || d > 9) continue;
    if (grid.sandAt(x, z) > 0.4) continue;
    if (fbm(x * 0.09 + 40, z * 0.09, 2, 41) < -0.05) continue;
    wakP.push({ x, y: grid.at(x, z) - 0.04, z, H: 0.5 + R() * 0.6, stipes: 1 + Math.floor(R() * 2), spread: 0.15 });
    i++;
  }
  const wak = buildKelp(wakP, {
    stipeW: 0.012, leafGap: 0.22, leafLen: [0.45, 0.8], leafW: [0.1, 0.17], leafFrom: 0.1, leafUp: [0.5, 0.9],
    canopy: 0, canopyGap: 0, leafLo: [0.2, 0.14, 0.035], leafHi: [0.46, 0.32, 0.07], stipeCol: [0.24, 0.17, 0.05],
    glow: 0.22, sway: 0.1, lean: 0.05, clampSurface: false, seg: 5,
  }, 11, push);

  // ---- ホンダワラ型：細い枝に小さな葉と気泡が付いた茂み
  const sarP: KelpPlant[] = [];
  const nSar = ctx.mobile ? 100 : 260;
  for (let i = 0, g = 0; i < nSar && g++ < 30000;) {
    const x = 5 + R() * 65, z = (R() - 0.5) * 146;
    const d = dep(x, z);
    if (d < 2.5 || d > 8) continue;
    if (grid.sandAt(x, z) > 0.4) continue;
    if (fbm(x * 0.08 - 20, z * 0.08 + 6, 2, 43) < 0.0) continue;
    sarP.push({ x, y: grid.at(x, z) - 0.04, z, H: 0.7 + R() * 0.9, stipes: 4, spread: 0.18 });
    i++;
  }
  const sar = buildKelp(sarP, {
    stipeW: 0.006, leafGap: 0.06, leafLen: [0.1, 0.22], leafW: [0.012, 0.03], leafFrom: 0.1, leafUp: [0.3, 0.8],
    canopy: 0, canopyGap: 0, leafLo: [0.2, 0.14, 0.035], leafHi: [0.5, 0.34, 0.07], stipeCol: [0.24, 0.17, 0.05],
    glow: 0.22, sway: 0.08, lean: 0.06, clampSurface: false, seg: 3, bulb: 0.025,
  }, 13, push);

  // ---- 紅藻（岩の隙間に少し）
  const redP: KelpPlant[] = [];
  for (const s of spots) {
    if (s.cav < 0.2 || R() > 0.1) continue;
    redP.push({ x: s.p.x, y: s.p.y - 0.03, z: s.p.z, H: 0.2, stipes: 3, spread: 0.1 });
    if (redP.length > (ctx.mobile ? 150 : 400)) break;
  }
  const redK = buildKelp(redP, {
    stipeW: 0.005, leafGap: 0.06, leafLen: [0.12, 0.3], leafW: [0.012, 0.03], leafFrom: 0.02, leafUp: [0.3, 0.85],
    canopy: 0, canopyGap: 0, leafLo: [0.4, 0.06, 0.1], leafHi: [0.75, 0.18, 0.24], stipeCol: [0.4, 0.08, 0.1],
    glow: 0.2, sway: 0.05, lean: 0.04, clampSurface: false, seg: 3,
  }, 17, push);

  const grass = new THREE.Group();
  grass.add(giant.mesh, kaj.mesh, wak.mesh, sar.mesh, redK.mesh);

  // ---- 下層：岩の上の短い褐藻の房（面の傾きに沿って立つ）。暗いオリーブ褐色
  {
    const geo = tuftGeo(7, 0.07, 77, 0.3);
    const m = swayMaterial('kelp-tuft', 0.1);
    const list: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number; col: THREE.Color }[] = [];
    const nT = ctx.mobile ? 800 : 2000;
    const Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < nT && spots.length; i++) {
      const s = spots[Math.floor(R() * spots.length)];
      if (s.n.y < 0.5) continue;
      list.push({ p: s.p.clone(), up: s.n.clone().lerp(Y, 0.6).normalize(), h: 0.2 + R() * 0.35, yaw: R() * 6.28, col: new THREE.Color().setHSL(0.09 + R() * 0.04, 0.45, 0.22 + R() * 0.12) });
    }
    grass.add(instanceAt(geo, m, list, 1, 0, 0.03, false));
  }
  group.add(grass);

  // ---- ウニ：岩の隙間にまばらに（紫が多く、赤が少し）
  {
    const geo = urchinGeo();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    underwater(m, {}, 'urchin');
    const list: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number; col: THREE.Color }[] = [];
    const crev = spots.filter((s) => s.cav > 0.2);
    for (let c = 0; c < 90 && crev.length; c++) {
      const s0 = crev[Math.floor(R() * crev.length)];
      const n = 1 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) {
        const x = s0.p.x + (R() - 0.5) * 1.4, z = s0.p.z + (R() - 0.5) * 1.4;
        const red = R() < 0.12;
        list.push({ p: new THREE.Vector3(x, grid.at(x, z), z), up: new THREE.Vector3(0, 1, 0), h: 0.07 + R() * 0.06, yaw: R() * 6.28, col: new THREE.Color().setHSL(red ? 0.0 : 0.76, 0.35 + R() * 0.3, red ? 0.25 : 0.08 + R() * 0.07) });
      }
    }
    group.add(instanceAt(geo, m, list, 1, 0, 0.01));
  }

  // ---- 魚の住みか：岩の高まり（高い所）
  const rocks: Area['rocks'] = [];
  for (let t = 0; t < 400 && rocks.length < 45; t++) {
    const x = (R() - 0.5) * 130, z = (R() - 0.5) * 130;
    if (grid.sandAt(x, z) < 0.3) rocks.push({ x, z, r: 2 + R() * 2.5 });
  }

  // ---- 見どころ
  const fy = (x: number, z: number, up: number) => grid.at(x, z) + up;
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
  // 林の中心：ジャイアントの束が最も多い所
  let fc = { x: -30, z: 0, n: -1 };
  for (let t = 0; t < 300; t++) {
    const x = -55 + R() * 55, z = (R() - 0.5) * 100;
    let n = 0;
    for (const p of giantP) if (Math.hypot(p.x - x, p.z - z) < 7) n++;
    if (n > fc.n) fc = { x, z, n };
  }
  // 切れ間（光の柱が降りる所）：林の近くでジャイアントが最も少ない点
  let gap = { x: fc.x + 14, z: fc.z + 8, n: 1e9 };
  for (let t = 0; t < 300; t++) {
    const x = fc.x + (R() - 0.5) * 40, z = fc.z + (R() - 0.5) * 40;
    if (dep(x, z) < 9) continue;
    let n = 0;
    for (const p of giantP) if (Math.hypot(p.x - x, p.z - z) < 5) n++;
    if (n < gap.n) gap = { x, z, n };
  }
  // 浅い藻場の中心
  let bc = { x: 38, z: 0, n: -1 };
  for (let t = 0; t < 300; t++) {
    const x = 22 + R() * 40, z = (R() - 0.5) * 100;
    let n = 0;
    for (const p of kajP) if (Math.hypot(p.x - x, p.z - z) < 5) n++;
    for (const p of wakP) if (Math.hypot(p.x - x, p.z - z) < 5) n++;
    if (n > bc.n) bc = { x, z, n };
  }
  // 岩と砂の境：岩の足元（ウニのいる所）
  const cr = spots.filter((s) => s.cav > 0.3 && s.p.x < 10).sort((a, b) => Math.hypot(a.p.x - fc.x, a.p.z - fc.z) - Math.hypot(b.p.x - fc.x, b.p.z - fc.z))[0];
  const cp = cr ? cr.p : new THREE.Vector3(fc.x + 3, grid.at(fc.x + 3, fc.z), fc.z);
  const views = [
    { name: '茎の間を泳ぐ', ...look(fc.x + 3, fy(fc.x + 3, fc.z - 4, 3.0), fc.z - 4, fc.x, fy(fc.x, fc.z, 4.5), fc.z) },
    { name: '林冠を見上げる', ...look(fc.x - 2, -7.5, fc.z - 3, fc.x + 2, -1, fc.z + 2) },
    { name: '光の柱の隙間', ...look(gap.x - 5, -5.5, gap.z - 5, gap.x, -8, gap.z) },
    { name: '岩と藻の足元', ...look(cp.x - 2.2, cp.y + 0.8, cp.z - 2.0, cp.x, cp.y + 0.2, cp.z) },
    { name: 'カジメ・ワカメの藻場', ...look(bc.x - 4, fy(bc.x - 4, bc.z - 3, 1.7), bc.z - 3, bc.x, fy(bc.x, bc.z, 0.8), bc.z) },
    { name: '林を外から見る', ...look(fc.x + 22, -6, fc.z - 14, fc.x, -7, fc.z) },
  ];
  const sv = views[0];
  console.log(`[kelp] ready ${(performance.now() - t0) | 0} ms, giant ${giantP.length}, kaj ${kajP.length}, wak ${wakP.length}, sar ${sarP.length}`);

  return {
    id: 'kelp', name: '海藻の森', sub: '水面まで伸びるケルプの林と、岩を覆う藻場', group, half: 72,
    floor: (x, z) => grid.at(x, z),
    rocks,
    start: { x: sv.x, z: sv.z, yaw: sv.yaw },
    views,
    env: {
      sigma: [0.3, 0.05, 0.055], scatter: [0.02, 0.16, 0.24], turb: 0.014,
      sun: 1.2, hemi: 1.45, hemiColors: [0xc8e4ea, 0x4a4a38], particles: 1.0,
    },
    grass,
    push,
    update: (t) => { giant.flow.value = t; kaj.flow.value = t; wak.flow.value = t; sar.flow.value = t; redK.flow.value = t; },
  };
}
