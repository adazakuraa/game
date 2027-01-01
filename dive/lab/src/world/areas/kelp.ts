// 海藻の森：弱めの岩礁（暗い藻に覆われた丸い岩の高まりと砂の溜まり）に、背の高いケルプが茂る。
// 地形は world/kelp-terrain.ts（岩礁の作りを弱めたもの）。藻は 4 層：
//  ・林冠：ジャイアントケルプ Macrocystis（深い側 x<20。茎の束が水面まで。葉の付け根に浮き袋）
//  ・中層：カジメ・アラメ型（細い茎の先に帯状の葉が垂れる房。高さ約 1 m）
//  ・浅い側 x>12：Ecklonia radiata 型の金褐色の茂み（高さ 0.4〜0.8 m）
//  海底の岩は暗い藻の膜に覆われ、側面はサンゴモのピンク（既存の岩シェーダ）。ウニ・紅藻・ホンダワラ・短い褐藻の房は、写真で確認できなかったので置いていない
// 写真の根拠は ref-kelp/NOTES.md（Commons の写真）。藻の向き（流れ）は一方向。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';
import { fbm, rng } from '../noise';
import { SpotList, rockMaterial } from '../rockkit';
import { coverOf } from '../rocky-terrain';
import { KelpGrid } from '../kelp-terrain';
import { KelpForest } from '../kelp-forest';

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

  // ---- 藻は KelpForest（world/kelp-forest.ts）でインスタンス描画。写真の根拠は ref-kelp/NOTES.md の #16〜#25
  const M = ctx.mobile ? 0.45 : 1;
  const forest = new KelpForest(push, ctx.mobile ? [5, 12, 28] : [6, 16, 36], ctx.mobile ? 60 : 85);
  const TAU = Math.PI * 2;
  const rr = (a: number, b: number) => a + R() * (b - a);
  const giantP: { x: number; z: number }[] = [];
  const bushP: { x: number; z: number }[] = [];
  const wakaP: { x: number; z: number }[] = [];

  // ジャイアントケルプ：1 つの根から茎が 6〜10 本まとまって太い柱になり、柱と柱の間は泳げる通り道になる（モントレーの水中写真と比べて）。
  // 葉は茎から垂れ、付け根に黄金色の浮き袋。水面に林冠のマット
  for (let i = 0, g = 0, nG = Math.round(420 * M); i < nG && g++ < 40000;) {
    const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146;
    const d = dep(x, z);
    if (d < 8.0) continue;
    const dens = fbm(x * 0.05 + 9, z * 0.05 + 2, 3, 21) + 0.25 * fbm(x * 0.2, z * 0.2, 2, 23);
    if (dens < -0.08) continue; // 広い切れ間（光の柱が降りる）
    if (grid.sandAt(x, z) > 0.55) continue;
    if (giantP.some((o) => Math.hypot(o.x - x, o.z - z) < 2.6)) continue;
    giantP.push({ x, z }); i++;
    const y0 = grid.at(x, z) - 0.05, Hb = d * 1.06 + 0.9, nst = 6 + Math.floor(R() * 5);
    const lean = R() * TAU;
    for (let k = 0; k < nst; k++) {
      const a = R() * TAU, sp = Math.sqrt(R()) * 0.5;
      const px = x + Math.cos(a) * sp, pz = z + Math.sin(a) * sp, H = Hb * rr(0.8, 1.12), ph = (lean + rr(-0.4, 0.4) + TAU) / TAU % 1;
      forest.stipe({ x: px, y: y0, z: pz, H, ph, w: 0.008 + R() * 0.006, pal: 0 });
      let th = R() * TAU;
      for (let s = rr(0.5, 1.4); s < H - 0.3; s += rr(0.22, 0.36)) {
        const up = rr(0.0, 0.5);
        forest.leaf({ x: px, y: y0, z: pz, H, ph, s, th, up, droop: rr(0.9, 1.5), L: rr(0.6, 1.1), W: rr(0.045, 0.08),
          shade: rr(0.7, 1.1), seed: R() * 10, ruffle: rr(0.5, 0.95), freq: rr(6, 11), taper: 0, pal: 0 });
        forest.leaf({ x: px, y: y0, z: pz, H, ph, s, th, up, droop: 0.9, L: rr(0.09, 0.14), W: rr(0.024, 0.032),
          shade: 1, seed: R() * 10, ruffle: 0, freq: 1, taper: 1, pal: 5 });
        th += 2.4 + R() * 0.8;
      }
      for (let s = H - 1.5; s <= H; s += rr(0.07, 0.12)) {
        forest.leaf({ x: px, y: y0, z: pz, H, ph, s, th: R() * TAU, up: rr(0, 0.12), droop: 0, L: rr(1.0, 2.4), W: rr(0.05, 0.09),
          shade: rr(0.7, 1.1), seed: R() * 10, ruffle: rr(0.6, 1.0), freq: rr(5, 9), taper: 0, pal: 1 });
      }
    }
  }

  // 林床：アラメ・カジメ型（#23 #24：茎 1 m の先に帯状の葉が 8〜11 枚、1 m² に 2〜4 株の所も）と Ecklonia 型の茂み（#9 #16 #19：岩を覆う金褐色の塊）
  const tries = Math.round(70000 * (ctx.mobile ? 0.6 : 1));
  for (let t = 0; t < tries; t++) {
    const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146;
    const d = dep(x, z);
    if (d < 3.2 || d > 15 || grid.sandAt(x, z) > 0.45) continue;
    const dens = 0.55 + 0.6 * fbm(x * 0.07 + 5, z * 0.07 - 3, 3, 31);
    const lightK = Math.min(1, Math.max(0.65, (15.5 - d) / 8));
    if (R() > dens * lightK) continue;
    const y0 = grid.at(x, z) - 0.04, kind = R();
    if (giantP.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6)) continue;
    if (kind < 0.36) {
      // 掌状／ヤシ型
      const H = rr(0.7, 1.35), ph = R(), n = 7 + Math.floor(R() * 5), th0 = R() * TAU;
      forest.stipe({ x, y: y0, z, H, ph, w: rr(0.014, 0.02), pal: 2 });
      for (let k = 0; k < n; k++) forest.leaf({ x, y: y0, z, H, ph, s: H - rr(0, 0.12), th: th0 + (k / n) * TAU + rr(-0.3, 0.3), up: rr(0.5, 0.95), droop: rr(0.7, 1.3),
        L: rr(0.6, 1.1), W: rr(0.03, 0.055), shade: rr(0.75, 1.1), seed: R() * 10, ruffle: rr(0.3, 0.6), freq: rr(9, 15), taper: 0, pal: 2 });
      bushP.push({ x, z });
    } else if (kind < 0.93 || x < 12) {
      // 茂み
      const H = rr(0.15, 0.6), ph = R(), n = 9 + Math.floor(R() * 6), th0 = R() * TAU;
      forest.stipe({ x, y: y0, z, H, ph, w: rr(0.016, 0.024), pal: 3 });
      for (let k = 0; k < n; k++) forest.leaf({ x, y: y0, z, H, ph, s: H * rr(0.5, 1), th: th0 + k * 2.4 + rr(-0.3, 0.3), up: rr(0.3, 0.85), droop: rr(0.5, 1.0),
        L: rr(0.4, 0.85), W: rr(0.03, 0.06), shade: rr(0.72, 1.12), seed: R() * 10, ruffle: rr(0.6, 1.0), freq: rr(7, 13), taper: 0, pal: 3 });
      bushP.push({ x, z });
    } else if (d < 9) {
      // ワカメ（#25）：根元に黄金色のめかぶ（襞）、その上に幅広の波打つ葉。配置の密度は想像（控えめ）
      const H = 0.1, ph = R(), n = 5 + Math.floor(R() * 3), th0 = R() * TAU;
      forest.stipe({ x, y: y0, z, H, ph, w: 0.02, pal: 4 });
      for (let k = 0; k < n; k++) forest.leaf({ x, y: y0, z, H, ph, s: H, th: th0 + (k / n) * TAU, up: rr(0.3, 0.7), droop: rr(0.4, 0.9),
        L: rr(0.35, 0.55), W: rr(0.09, 0.15), shade: rr(0.85, 1.15), seed: R() * 10, ruffle: rr(0.8, 1.2), freq: rr(6, 10), taper: 1, pal: 4 });
      for (let k = 0; k < 4; k++) forest.leaf({ x, y: y0, z, H, ph, s: H * 0.6, th: th0 + k * 1.6, up: rr(0.3, 0.6), droop: 0.3,
        L: 0.13, W: 0.05, shade: 1, seed: R() * 10, ruffle: 1.6, freq: 24, taper: 2, pal: 5 });
      wakaP.push({ x, z });
    }
  }
  forest.build();
  const grass = forest.group;
  group.add(grass);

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
    for (const p of bushP) if (Math.hypot(p.x - x, p.z - z) < 5) n++;
    if (n > bc.n) bc = { x, z, n };
  }
  // 岩と砂の境：岩の足元（ウニのいる所）
  const cr = spots.filter((s) => s.cav > 0.3 && s.p.x < 10).sort((a, b) => Math.hypot(a.p.x - fc.x, a.p.z - fc.z) - Math.hypot(b.p.x - fc.x, b.p.z - fc.z))[0];
  const cp = cr ? cr.p : new THREE.Vector3(fc.x + 3, grid.at(fc.x + 3, fc.z), fc.z);
  const views = [
    { name: '茎の間を泳ぐ', ...look(fc.x + 3, fy(fc.x + 3, fc.z - 4, 3.0), fc.z - 4, fc.x, fy(fc.x, fc.z, 4.5), fc.z) },
    { name: '林冠を見上げる', ...look(fc.x - 2, -5.5, fc.z - 3, fc.x - 0.5, -0.1, fc.z - 1.5) },
    { name: '光の柱の隙間', ...look(gap.x - 5, -5.5, gap.z - 5, gap.x, -8, gap.z) },
    { name: '岩と藻の足元', ...look(cp.x - 2.2, cp.y + 0.8, cp.z - 2.0, cp.x, cp.y + 0.2, cp.z) },
    { name: 'カジメ・アラメ型の藻場', ...look(bc.x - 4, fy(bc.x - 4, bc.z - 3, 1.7), bc.z - 3, bc.x, fy(bc.x, bc.z, 0.8), bc.z) },
    { name: '切れ間から林冠を見上げる', ...look(gap.x, -7.5, gap.z, gap.x + 2, -0.2, gap.z + 2) },
    { name: '葉のアップ', ...look(fc.x + 1.5, fy(fc.x + 1.5, fc.z - 1.5, 5.5), fc.z - 1.5, fc.x, fy(fc.x, fc.z, 5.8), fc.z) },
    { name: '林を外から見る', ...look(fc.x + 22, -6, fc.z - 14, fc.x, -7, fc.z) },
  ];
  const sv = views[0];
  console.log(`[kelp] ready ${(performance.now() - t0) | 0} ms, giant ${giantP.length}, bush ${bushP.length}, wakame ${wakaP.length}, leaves ${forest.nLeaves}, stipes ${forest.nStipes}`);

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
    update: (t, _dt, cam) => { forest.update(t, cam); (window as unknown as { __kelpTris: number }).__kelpTris = forest.tris; },
  };
}
