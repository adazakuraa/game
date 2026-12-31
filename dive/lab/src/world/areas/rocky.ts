// 岩礁：地面そのものが岩。大きな岩盤・段差・割れ目・転石が連なり、砂は岩の間の溜まりとして所々にだけ見える。
// 高さ場に収まらない地形（岩のアーチ・上から落ちる穴と下の空洞・這って通る岩の下・割れ目の谷）は、距離場から作ったメッシュで、
// 地面と一つの面につなげてある（根元は砂が盛り上がる）。作りは world/rocky-terrain.ts。
// 参照した実物（Commons の南アフリカ・ケープ半島の岩礁のダイビング写真 ほか。ref-rocky/NOTES.md）：
//  ・花崗岩の丸い大きな転石と岩棚が連なり、岩の隙間・岩の下をくぐれる。上面は褐藻・緑藻、側面と庇の下はピンクの石灰藻と橙・赤の海綿、ウニ
//  ・岩の隙間の奥は暗く、見上げると穴から光が差す
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, hash2, rng } from '../noise';
import { underwater } from '../../water/optics';
import { tex } from '../reef';
import {
  SpotList, fanMaterial, instanceAt, loadFloraMesh, mergeGeoms, rockMaterial, starGeo, swayMaterial, tuftGeo, urchinGeo,
} from '../rockkit';
import { BedGrid, FEATURES, FeatureMesh, buildFeature, coverOf, spotsOf } from '../rocky-terrain';
import type { Area, AreaCtx } from '../area';

const SIZE = 160;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildRockyArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(321);
  const t0 = performance.now();
  const grid = new BedGrid(SIZE, ctx.mobile ? 0.5 : 0.32);
  const N = grid.n, step = grid.step;

  // ---- 特徴（アーチ・穴・岩の下・割れ目）のメッシュ
  const feats: FeatureMesh[] = FEATURES.map((d, i) => buildFeature(d, i, grid, ctx.mobile ? 0.26 : 0.17));
  console.log(`[rocky] grid ${(performance.now() - t0) | 0} ms（特徴込み）`);

  // 高さ場は特徴の中で少し下げる（特徴のメッシュが面を覆う。境では 0 に戻る）
  const sink = (x: number, z: number): number => {
    let m = 0;
    for (const F of feats) {
      const dx = F.def.hx - Math.abs(x - F.def.x), dz = F.def.hz - Math.abs(z - F.def.z);
      if (dx > 0 && dz > 0) m = Math.max(m, sm(0, 2.0, Math.min(dx, dz)));
    }
    return m * 0.12;
  };

  // ---- 地形（高さ場）：チャンクに分けて描く（遠くは見えなければ描かない）
  const matT = rockMaterial('rocky');
  // 写真：岩の上面は暗いオリーブ色の藻に厚く覆われる。凹凸も強めにする
  const tune = (m: THREE.MeshStandardMaterial) => {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.fragmentShader = sh.fragmentShader
        .replace('vec3 brown = vec3(0.4, 0.27, 0.1) * (0.8 + 0.5 * lum);', 'vec3 brown = mix(vec3(0.15, 0.17, 0.06), vec3(0.32, 0.23, 0.1), vn(vWPos.xz * 0.35 + vWPos.y * 0.2)) * (0.8 + 0.7 * lum);')
        .replace('pert * 0.8', 'pert * 1.6')
        .replace('(uMode < 0.5 ? 1.35 : 1.9)', '(uMode < 0.5 ? 1.12 : 1.9)');
    };
    m.customProgramCacheKey = () => 'rocky-tuned';
  };
  tune(matT);
  const matF = rockMaterial('rocky');
  tune(matF);
  matF.polygonOffset = true; matF.polygonOffsetFactor = -1; matF.polygonOffsetUnits = -1;
  const CH = Math.round(50 * (0.32 / step)); // 1 チャンクの区画数（約 16 m）
  const tmpN = new THREE.Vector3();
  for (let cj = 0; cj < N - 1; cj += CH) for (let ci = 0; ci < N - 1; ci += CH) {
    const ni = Math.min(CH, N - 1 - ci), nj = Math.min(CH, N - 1 - cj);
    const vcount = (ni + 1) * (nj + 1);
    const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), cover = new Float32Array(vcount * 4), sandA = new Float32Array(vcount), uv = new Float32Array(vcount * 2);
    let o = 0;
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++, o++) {
      const gi = ci + i, gj = cj + j, k = gj * N + gi;
      const x = gi * step - SIZE / 2, z = gj * step - SIZE / 2;
      const h = grid.h[k];
      pos[o * 3] = x; pos[o * 3 + 1] = h - sink(x, z); pos[o * 3 + 2] = z;
      const hl = grid.h[gj * N + Math.max(0, gi - 1)], hr = grid.h[gj * N + Math.min(N - 1, gi + 1)];
      const hd = grid.h[Math.max(0, gj - 1) * N + gi], hu = grid.h[Math.min(N - 1, gj + 1) * N + gi];
      tmpN.set(hl - hr, 2 * step, hd - hu).normalize();
      nor[o * 3] = tmpN.x; nor[o * 3 + 1] = tmpN.y; nor[o * 3 + 2] = tmpN.z;
      const sand = grid.sand[k];
      coverOf(tmpN.y, grid.ao[k] * (1 - sand), x, h, z, grid.tone[k], cover, o * 4);
      // 砂の上は藻・サンゴモを載せない
      cover[o * 4] *= 1 - sand; cover[o * 4 + 1] *= 1 - sand * 0.8;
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
    const m = new THREE.Mesh(g, matT);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  for (const F of feats) {
    const m = new THREE.Mesh(F.geo, matF);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  console.log(`[rocky] meshes ${(performance.now() - t0) | 0} ms`);

  // ---- 床・天井（特徴の下をくぐる時は、ダイバーの高さで床と天井を切り替える）
  let camY = 1e9;
  const featAt = (x: number, z: number): { F: FeatureMesh; o: number } | null => {
    for (const F of feats) {
      const c = F.col;
      const i = Math.round((x - c.x0) / c.step), j = Math.round((z - c.z0) / c.step);
      if (i < 0 || j < 0 || i > c.nx || j > c.nz) continue;
      return { F, o: j * (c.nx + 1) + i };
    }
    return null;
  };
  const floor = (x: number, z: number): number => {
    const f = featAt(x, z);
    if (f) {
      const c = f.F.col, rb = c.rb[f.o], gl = c.gl[f.o], rt = c.rt[f.o];
      if (Number.isFinite(rb) && camY < rb + 0.1) return gl;
      if (Number.isFinite(rt) && rt > gl - 5) return Math.max(rt, grid.at(x, z));
    }
    return grid.at(x, z);
  };
  const ceiling = (x: number, z: number): number => {
    const f = featAt(x, z);
    if (f) { const rb = f.F.col.rb[f.o]; if (Number.isFinite(rb) && camY < rb + 0.1) return rb; }
    return 0;
  };

  // ---- 生き物と藻を置く面の点
  const spots: SpotList = [];
  const Y = new THREE.Vector3(0, 1, 0);
  const nrm = new THREE.Vector3();
  for (let t = 0; t < 90000 && spots.length < 14000; t++) {
    const x = (R() - 0.5) * 148, z = (R() - 0.5) * 148;
    const sand = grid.sandAt(x, z);
    if (sand > 0.55) continue;
    grid.normalAt(x, z, nrm);
    const i = Math.round((x + SIZE / 2) / step), j = Math.round((z + SIZE / 2) / step);
    spots.push({ p: new THREE.Vector3(x, grid.at(x, z), z), n: nrm.clone(), cav: grid.ao[j * N + i] });
  }
  const nHF = spots.length;
  for (const F of feats) spotsOf(F.geo, spots, 3);
  const spotsSand: { x: number; z: number }[] = [];
  for (let t = 0; t < 60000 && spotsSand.length < 4000; t++) {
    const x = (R() - 0.5) * 148, z = (R() - 0.5) * 148;
    const s = grid.sandAt(x, z);
    if (s > 0.25 && s < 0.95) spotsSand.push({ x, z });
  }

  const place = (n: number, test: (s: SpotList[number]) => boolean, hMin: number, hMax: number, tilt = 0.5) => {
    const pool = spots.filter(test);
    const out: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number }[] = [];
    if (!pool.length) return out;
    for (let i = 0; i < n; i++) {
      const s = pool[Math.floor(R() * pool.length)];
      out.push({ p: s.p.clone(), up: s.n.clone().lerp(Y, tilt).normalize(), h: hMin + R() * (hMax - hMin), yaw: R() * 6.28 });
    }
    return out;
  };

  // ---- 岩の瓦礫（砂と岩の境・割れ目の底。砂の上に小石が散る）
  {
    const parts: THREE.BufferGeometry[] = [];
    const rr = rng(9);
    for (let k = 0; k < 6; k++) {
      const g = new THREE.IcosahedronGeometry(0.5, 2).deleteAttribute('uv').deleteAttribute('normal');
      const p = g.attributes.position as THREE.BufferAttribute;
      const sx = 0.9 + rr() * 0.7, sy = 0.4 + rr() * 0.3, sz = 0.7 + rr() * 0.6;
      for (let i = 0; i < p.count; i++) {
        const j = 1 + (hash2(Math.round(p.getX(i) * 40), Math.round(p.getZ(i) * 40) + k, 3 + Math.round(p.getY(i) * 40)) - 0.5) * 0.35;
        p.setXYZ(i, p.getX(i) * sx * j, p.getY(i) * sy * j, p.getZ(i) * sz * j);
      }
      const gi = mergeVertices(g); gi.computeVertexNormals();
      parts.push(gi);
    }
    const unit = parts.map((g, k) => { g.translate(k * 0, 0, 0); return g; });
    const m = new THREE.MeshStandardMaterial({ map: tex('rock_boulder_cracked', true), roughness: 0.95 });
    underwater(m, {}, 'rk-rubble');
    const rubble: { geo: THREE.BufferGeometry; list: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number; col: THREE.Color }[] }[] = unit.map((geo) => ({ geo, list: [] }));
    const addRubble = (x: number, z: number, y: number, h: number) => {
      const c = new THREE.Color().setHSL(0.1 + R() * 0.06, 0.05 + R() * 0.08, 0.3 + R() * 0.25);
      rubble[Math.floor(R() * rubble.length)].list.push({ p: new THREE.Vector3(x, y, z), up: Y.clone().add(new THREE.Vector3((R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5)).normalize(), h, yaw: R() * 6.28, col: c });
    };
    for (let i = 0; i < Math.min(2600, spotsSand.length * 0.65); i++) {
      const s = spotsSand[i];
      addRubble(s.x, s.z, grid.at(s.x, s.z), 0.06 + R() * R() * 0.34);
    }
    for (const r of rubble) if (r.list.length) { const mesh = instanceAt(r.geo, m, r.list, 0.5, 0, 0.05, false); group.add(mesh); }
  }

  // ---- 海藻の株：岩の上面と肩を覆う褐藻・紅藻（伊豆の岩礁の水中写真。岩の地肌が見えるのは側面と隙間）
  {
    const m = swayMaterial('rocky-weed', 0.09);
    const kinds = [
      { geo: tuftGeo(7, 0.2, 41, 0.5), col: 0xc89a30, share: 0.45 }, // 褐藻（ホンダワラ類）
      { geo: tuftGeo(10, 0.11, 42, 0.7), col: 0xe0707a, share: 0.3 }, // 紅藻
      { geo: tuftGeo(8, 0.16, 43, 0.4), col: 0x8ea838, share: 0.25 }, // 緑褐色の藻
    ];
    const total = ctx.mobile ? 9000 : 18000;
    for (const k of kinds) {
      // 数株ずつの群落で置く（置き場所の点の使い回しは重なってまばらに見えるので、岩の上の任意の点を取る）
      const pl: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number }[] = [];
      const want = Math.round(total * k.share);
      for (let t = 0; t < want && pl.length < want; t++) {
        const cx = (R() - 0.5) * 146, cz = (R() - 0.5) * 146;
        for (let j = 0; j < 9 && pl.length < want; j++) {
          const x = cx + (R() - 0.5) * 1.8, z = cz + (R() - 0.5) * 1.8;
          if (grid.sandAt(x, z) > 0.4) continue;
          grid.normalAt(x, z, nrm);
          if (nrm.y < 0.4) continue;
          pl.push({ p: new THREE.Vector3(x, grid.at(x, z), z), up: nrm.clone().lerp(Y, 0.6).normalize(), h: 0.25 + R() * 0.4, yaw: R() * 6.28 });
        }
      }
      const list = pl.map((l) => ({ ...l, col: new THREE.Color(k.col).multiplyScalar(0.75 + R() * 0.6) }));
      // 32 m ごとに分けて、視界の外はまとめて描かない
      const cells = new Map<string, typeof list>();
      for (const l of list) { const key = `${Math.floor(l.p.x / 32)},${Math.floor(l.p.z / 32)}`; (cells.get(key) ?? cells.set(key, []).get(key)!).push(l); }
      for (const c of cells.values()) group.add(instanceAt(k.geo, m, c, 1, 0, 0.02, false));
    }
  }

  // ---- ウニ：岩の隙間・庇の下に塊になる（写真：5〜14 個が隙間にはまる）
  {
    const geo = urchinGeo();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    underwater(m, {}, 'urchin');
    const list: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number; col: THREE.Color }[] = [];
    const crev = spots.filter((s) => s.cav > 0.25);
    for (let c = 0; c < 110 && crev.length; c++) {
      const s0 = crev[Math.floor(R() * crev.length)];
      const n = 2 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) {
        const x = s0.p.x + (R() - 0.5) * 1.5, z = s0.p.z + (R() - 0.5) * 1.5;
        const red = R() < 0.1;
        list.push({ p: new THREE.Vector3(x, grid.at(x, z) + 0.0, z), up: Y.clone(), h: 0.07 + R() * 0.07, yaw: R() * 6.28, col: new THREE.Color().setHSL(red ? 0.0 : 0.75, 0.3 + R() * 0.3, red ? 0.25 : 0.05 + R() * 0.05) });
      }
    }
    group.add(instanceAt(geo, m, list, 1, 0, 0.01));
  }
  // ---- ヒトデ
  {
    const geo = starGeo();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    underwater(m, {}, 'star');
    const pl = place(22, (s) => s.n.y > 0.55 && s.cav > 0.1, 0.18, 0.4, 0.6);
    group.add(instanceAt(geo, m, pl.map((l) => ({ ...l, col: new THREE.Color().setHSL(R() < 0.6 ? 0.04 : 0.0 + R() * 0.03, 0.8, 0.45) })), 1, 0, 0.0));
  }
  // ---- ヤギ（ウチワ）の小群：庇の下・壁の面から張り出す（写真：Eunicella・Paramuricea が岩の側面と庇の下に群れる）
  {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1); geo.translate(0, 0.5, 0);
    const mat = fanMaterial();
    const cols = [0xd02a3a, 0xe0562a, 0xc0407a, 0xe8b030, 0xe8e0d8];
    const wall = spots.filter((s) => s.n.y < 0.5 && s.n.y > -0.2);
    const list: THREE.Matrix4[] = [];
    const colList: THREE.Color[] = [];
    const M = new THREE.Matrix4(), C = new THREE.Color();
    for (let g = 0; g < 14 && wall.length; g++) {
      const s0 = wall[Math.floor(R() * wall.length)];
      const cnt = 2 + Math.floor(R() * 5);
      const base = cols[Math.floor(R() * cols.length)];
      for (let k = 0; k < cnt; k++) {
        const s = wall[Math.floor(R() * wall.length)];
        if (s.p.distanceTo(s0.p) > 3 && k > 0) continue;
        const out = new THREE.Vector3(s.n.x, 0.0, s.n.z).normalize();
        if (out.lengthSq() < 0.5) continue;
        const tang = new THREE.Vector3(out.z, 0, -out.x);
        const yAx = out.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, 0.6, 0)).normalize();
        const xAx = new THREE.Vector3().crossVectors(yAx, tang).normalize();
        const sc = 0.25 + R() * 0.4;
        M.makeBasis(xAx.multiplyScalar(sc * 1.1), yAx.multiplyScalar(sc), tang);
        M.setPosition(s.p.x, s.p.y - 0.03, s.p.z);
        list.push(M.clone());
        colList.push(C.setHex(R() < 0.8 ? base : cols[Math.floor(R() * cols.length)]).clone().multiplyScalar(1.1 + R() * 0.4));
      }
    }
    if (list.length) {
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, i) => { inst.setMatrixAt(i, m); inst.setColorAt(i, colList[i]); });
      inst.receiveShadow = true;
      group.add(inst);
    }
  }
  const ready = Promise.resolve();
  void nHF; void fbm;

  // ---- 魚の住みか：特徴と大きな岩塊
  const rocks: Area['rocks'] = [];
  for (const F of feats) rocks.push({ x: F.def.x, z: F.def.z, r: 5 });
  for (let i = 0; i < 40; i++) rocks.push({ x: (R() - 0.5) * 130, z: (R() - 0.5) * 130, r: 2 + R() * 2.5 });

  // ---- 見どころ
  const loc = (F: FeatureMesh, lx: number, lz: number) => {
    const cy = Math.cos(F.def.yaw), sy = Math.sin(F.def.yaw);
    return { x: F.def.x + lx * cy - lz * sy, z: F.def.z + lx * sy + lz * cy };
  };
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
  const arch = feats[0], shaft = feats[1], gorge = feats[3];
  const aC = loc(arch, 0, 0), aV = loc(arch, 0.5, -10);
  const sC = loc(shaft, 1.0, 0.4), sV = loc(shaft, -1.0, -3.4);
  const far = { x: shaft.def.x + 12, z: shaft.def.z + 9 };
  const gC = loc(gorge, 0, 0), gV = loc(gorge, -9, -6);
  // 砂の溜まり：特徴から離れた所で砂の割合が最も大きい点
  let best = { x: 0, z: 0, s: -1 };
  for (let t = 0; t < 600; t++) {
    const x = (R() - 0.5) * 110, z = (R() - 0.5) * 110;
    if (feats.some((F) => Math.hypot(x - F.def.x, z - F.def.z) < 20)) continue;
    let s = 0;
    for (let a = 0; a < 8; a++) s += grid.sandAt(x + Math.cos(a * 0.785) * 5, z + Math.sin(a * 0.785) * 5);
    if (s > best.s) best = { x, z, s };
  }
  const v = (name: string, p: { x: number; y: number; z: number; yaw: number; pitch: number }) => ({ name, ...p });
  const fy = (x: number, z: number, up: number) => grid.at(x, z) + up;
  const views = [
    v('岩盤と転石（岩の迷路）', look(-12, fy(-12, -48, 2.2), -48, -2, grid.at(-2, -40) + 0.5, -34)),
    v('岩のアーチ', look(aV.x, fy(aV.x, aV.z, 1.5), aV.z, aC.x, arch.y0 + 1.2, aC.z)),
    v('穴の上から（下の空洞へつながる）', look(sV.x, shaft.y0 + 8.6, sV.z, sC.x, shaft.y0 + 4.2, sC.z)),
    v('割れ目の谷', look(gV.x, gorge.y0 + 6.5, gV.z, gC.x, gorge.y0 + 0.5, gC.z)),
    v('砂の溜まりと岩', look(best.x + 6, fy(best.x + 6, best.z - 6, 2.0), best.z - 6, best.x, grid.at(best.x, best.z) + 0.2, best.z)),
    v('遠景', look(far.x, grid.at(far.x, far.z) + 5.5, far.z, sC.x, shaft.y0 + 1.5, sC.z)),
  ];
  console.log(`[rocky] ready ${(performance.now() - t0) | 0} ms, tris ${group.children.reduce((a, c) => a + ((c as THREE.Mesh).geometry?.index?.count ?? 0) / 3, 0) | 0}`);

  return {
    id: 'rocky', name: '岩礁', sub: '岩の隙間に潜む', group, half: 70,
    floor, ceiling, rocks,
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views,
    // 少し緑がかって濁った温帯寄りの水（視界 15 m ほど）
    env: { sigma: [0.34, 0.075, 0.05], scatter: [0.02, 0.15, 0.22], turb: 0.03, sun: 1.2, hemi: 1.7, hemiColors: [0xa8e0e0, 0x6a6a50] },
    update: (_t, _dt, cam) => { camY = cam.position.y; },
    ready,
  };
}
void mergeGeoms;
