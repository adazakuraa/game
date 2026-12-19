// ドロップオフ／沖：浅い礁の棚から青い深みへ落ちる壁。実在の壁（Commons の写真。ref-dropoff/NOTES.md）に基づく。
// 地形は world/dropoff-terrain.ts：棚（岩の高さ場）と壁・崖下を一つの距離場にして、マーチングキューブでメッシュにする。
//  ・縁は 2 次元にゆがめた線（入り江・岬）、縁の手前に切れ込むひびと崩れた岩
//  ・壁は傾き（外傾・内傾）・棚・庇とその下のえぐれ・縦の溝・突き出た岩塊。窓（縦穴から壁の洞へ抜ける）が 2 か所
//  ・崖下は崩れた岩の堆積と砂の斜面
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, hash2, rng } from '../noise';
import { underwater } from '../../water/optics';
import { tex } from '../reef';
import {
  Placement, fanMaterial, instanceAt, loadFloraMesh, rockMaterial, spongeGeo,
} from '../rockkit';
import { HALF, ShelfGrid, blocks, buildTile, initTerrain, paintTile, scanColumn, sdf, shafts, zbAt } from '../dropoff-terrain';
import type { Area, AreaCtx } from '../area';

const TILE = 25;
type Spot = { p: THREE.Vector3; n: THREE.Vector3; cav: number; sand: number };

export function buildDropoffArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(777);
  const Y = new THREE.Vector3(0, 1, 0);
  const t0 = performance.now();
  const grid = new ShelfGrid(ctx.mobile ? 0.7 : 0.5);
  initTerrain(grid);
  console.log(`[dropoff] grid ${(performance.now() - t0) | 0} ms`);

  // ---- 地形：区画ごとに細かい版と粗い版（距離で切り替え）
  const mat = rockMaterial('wall');
  // 写真（紅海の壁）：急な面はほぼ全面が生き物（ソフトコーラル・海綿・サンゴモの桃・白・黄緑・赤・紫のまだら）に覆われ、裸の岩は少ない
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('c = mix(c, vec3(0.6, 0.62, 0.72), pch2 * 0.5);', `c = mix(c, vec3(0.6, 0.62, 0.72), pch2 * 0.5);
        {
          float cell = fb(vWPos.xy * 0.8 + vWPos.zy * 0.8 + 3.0) * 1.15 - 0.08;
          vec3 mz = vec3(0.78, 0.34, 0.5);
          mz = mix(mz, vec3(0.82, 0.78, 0.66), smoothstep(0.34, 0.4, cell));
          mz = mix(mz, vec3(0.55, 0.6, 0.22), smoothstep(0.46, 0.52, cell));
          mz = mix(mz, vec3(0.62, 0.12, 0.12), smoothstep(0.58, 0.64, cell));
          mz = mix(mz, vec3(0.48, 0.3, 0.6), smoothstep(0.7, 0.76, cell));
          mz = mix(mz, vec3(0.72, 0.52, 0.3), smoothstep(0.8, 0.86, cell));
          mz = mix(mz, vec3(0.7, 0.64, 0.2), smoothstep(0.9, 0.95, cell));
          float pat = fb(vWPos.xy * 2.1 + vWPos.zy * 2.1 + 11.0) * 0.65 + vn(vWPos.xz * 5.0 + vWPos.y * 4.0) * 0.35;
          float cov = smoothstep(0.35, 0.55, pat) * steep * (1.0 - cav * 0.5) * (1.0 - turfA);
          c = mix(c, mz * (0.55 + 0.75 * lum), cov * 0.85);
        }`);
    };
    mat.customProgramCacheKey = () => 'dropoff-wall';
  }
  const spots: Spot[] = [];
  const nT = Math.round((HALF * 2) / TILE);
  const fineN = ctx.mobile ? 36 : 50, coarseN = 20;
  let tris = 0;
  for (let tj = 0; tj < nT; tj++) for (let ti = 0; ti < nT; ti++) {
    const x0 = -HALF + ti * TILE, z0 = -HALF + tj * TILE;
    let zbMin = 1e9, zbMax = -1e9, hMax = -1e9, hMin = 1e9;
    for (let a = 0; a <= 10; a++) {
      const x = x0 + (a / 10) * TILE, zb = zbAt(x);
      zbMin = Math.min(zbMin, zb); zbMax = Math.max(zbMax, zb);
      for (let b = 0; b <= 10; b++) { const h = grid.at(x, z0 + (b / 10) * TILE); hMax = Math.max(hMax, h); hMin = Math.min(hMin, h); }
    }
    const beyond = z0 > zbMax + 18;
    const wallZone = z0 + TILE > zbMin - 14;
    const yHi = beyond ? -22 : hMax + 4;
    const yLo = wallZone ? -72 : hMin - 3.5;
    const lod = new THREE.LOD();
    const cx = x0 + TILE / 2, cz = z0 + TILE / 2;
    lod.position.set(cx, (yHi + yLo) / 2, cz);
    const levels: [number, number, boolean][] = [[TILE / fineN, 0, true], [TILE / coarseN, 46, false]];
    for (const [vs, dist, fine] of levels) {
      const geo = buildTile(x0, z0, TILE, vs, yLo, yHi);
      if (!geo) continue;
      paintTile(geo, fine);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true; m.receiveShadow = true;
      m.position.set(-cx, -(yHi + yLo) / 2, -cz);
      lod.addLevel(m, dist);
      if (fine) {
        tris += (geo.index?.count ?? 0) / 3;
        const P = geo.attributes.position as THREE.BufferAttribute, N = geo.attributes.normal as THREE.BufferAttribute, C = geo.attributes.aCover as THREE.BufferAttribute, S = geo.attributes.aSand as THREE.BufferAttribute;
        for (let v = 0; v < P.count; v += 4) spots.push({ p: new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)), n: new THREE.Vector3(N.getX(v), N.getY(v), N.getZ(v)), cav: C.getZ(v), sand: S.getX(v) });
      }
    }
    if (lod.levels.length) group.add(lod);
  }
  console.log(`[dropoff] tiles ${(performance.now() - t0) | 0} ms, tris ${tris | 0}, spots ${spots.length}`);

  // ---- 床・天井：列を上から調べ、ダイバーの高さ（camY）に合わせて床（庇の下ならその下の棚）と天井を選ぶ
  let camY = -5;
  const forced: { x: number; z: number; y: number }[] = [];
  const colCache = new Map<number, { floors: number[]; roofs: number[] }>();
  const col = (x: number, z: number) => {
    const cx = Math.round(Math.max(-HALF, Math.min(HALF, x)) * 2), cz = Math.round(Math.max(-HALF, Math.min(HALF, z)) * 2);
    const key = cx * 4096 + cz;
    let c = colCache.get(key);
    if (!c) { if (colCache.size > 60000) colCache.clear(); c = scanColumn(cx / 2, cz / 2); colCache.set(key, c); }
    return c;
  };
  const checkForced = (x: number, z: number) => { for (const f of forced) if (Math.abs(f.x - x) < 0.02 && Math.abs(f.z - z) < 0.02) camY = f.y; };
  const floor = (x: number, z: number): number => {
    checkForced(x, z);
    const c = col(x, z);
    for (const f of c.floors) if (f <= camY + 0.8) return f;
    return c.floors.length ? c.floors[c.floors.length - 1] : -72;
  };
  const ceiling = (x: number, z: number): number => {
    const c = col(x, z);
    let best = 0;
    for (const r of c.roofs) if (r > camY + 0.2 && (best === 0 || r < best)) best = r;
    return best;
  };

  // ---- 壁の面を探す（見どころの位置決め）
  const wallZ = (x: number, y: number): number => {
    let z = zbAt(x) - 10, prev = sdf(x, y, z);
    for (; z < zbAt(x) + 40; z += 0.4) { const f = sdf(x, y, z); if (prev < 0 && f >= 0) return z - 0.2; prev = f; }
    return zbAt(x) + 5;
  };

  // ---- 岩の瓦礫：砂と岩の境・縁の手前・崖下に平たい小石
  {
    const parts: THREE.BufferGeometry[] = [];
    const rr = rng(9);
    for (let k = 0; k < 5; k++) {
      const g = new THREE.IcosahedronGeometry(0.5, 2).deleteAttribute('uv').deleteAttribute('normal');
      const p = g.attributes.position as THREE.BufferAttribute;
      const sx = 0.9 + rr() * 0.7, sy = 0.4 + rr() * 0.3, sz = 0.7 + rr() * 0.6;
      for (let i = 0; i < p.count; i++) {
        const j = 1 + (hash2(Math.round(p.getX(i) * 40), Math.round(p.getZ(i) * 40) + k, 3 + Math.round(p.getY(i) * 40)) - 0.5) * 0.35;
        p.setXYZ(i, p.getX(i) * sx * j, p.getY(i) * sy * j, p.getZ(i) * sz * j);
      }
      const gi = mergeVertices(g); gi.computeVertexNormals(); parts.push(gi);
    }
    const m = new THREE.MeshStandardMaterial({ map: tex('rock_boulder_cracked', true), roughness: 0.95 });
    underwater(m, {}, 'do-rubble');
    const lists: Placement[][] = parts.map(() => []);
    const pool = spots.filter((s) => s.n.y > 0.6 && s.sand > 0.15 && s.sand < 0.95);
    const C = new THREE.Color();
    for (let i = 0; i < Math.min(2200, pool.length); i++) {
      const s = pool[Math.floor(R() * pool.length)];
      lists[Math.floor(R() * parts.length)].push({ p: s.p.clone(), up: Y.clone().add(new THREE.Vector3((R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5)).normalize(), h: 0.06 + R() * R() * 0.3, yaw: R() * 6.28, col: C.setHSL(0.1 + R() * 0.06, 0.05 + R() * 0.08, 0.3 + R() * 0.25).clone() });
    }
    parts.forEach((g, k) => { if (lists[k].length) group.add(instanceAt(g, m, lists[k], 0.5, 0, 0.05, false)); });
  }

  // ---- 壁の付着生物（少量。写真：ヤギ・ウチワ・海綿が壁面と庇の下に点々と付く）
  const wallSpots = spots.filter((s) => s.n.y < 0.55 && s.p.y < -9.5);
  const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  if (wallSpots.length) {
    const mat2 = fanMaterial();
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1); geo.translate(0, 0.5, 0);
    const N = 70;
    const inst = new THREE.InstancedMesh(geo, mat2, N);
    const M = new THREE.Matrix4(), cols = [0xd02a3a, 0xe0562a, 0xc0407a, 0xe8b030, 0xe8e0d8, 0x8a3aa0, 0xd8402a];
    const C = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const w = pick(wallSpots);
      const out = new THREE.Vector3(w.n.x, 0, w.n.z);
      if (out.lengthSq() < 0.1) out.set(0, 0, 1);
      out.normalize();
      const tang = new THREE.Vector3(out.z, 0, -out.x);
      const yAx = out.clone().multiplyScalar(0.7).add(new THREE.Vector3(0, 0.55, 0)).normalize();
      const xAx = new THREE.Vector3().crossVectors(yAx, tang).normalize();
      const sc = 0.5 + R() * 1.0;
      M.makeBasis(xAx.multiplyScalar(sc * 1.15), yAx.multiplyScalar(sc), tang);
      M.setPosition(w.p.x, w.p.y - 0.05, w.p.z);
      inst.setMatrixAt(i, M);
      inst.setColorAt(i, C.setHex(pick(cols)).multiplyScalar(1.1 + R() * 0.5));
    }
    inst.receiveShadow = true;
    group.add(inst);
  }
  const spgCols = [0x8a4a30, 0x6a3a60, 0xc86a28, 0xa08038, 0x704028];
  const tubeCols = [0xe0c030, 0xb080c8, 0xd04048, 0xe8884a, 0xd8d0b8];
  for (const [kind, cnt, h0, h1, cols] of [['barrel', 26, 0.4, 1.0, spgCols], ['tube', 60, 0.25, 0.7, tubeCols]] as const) {
    if (!wallSpots.length) break;
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0x0a1630 });
    underwater(m, {}, 'spg-' + kind);
    const geo = spongeGeo(kind);
    const list: Placement[] = [];
    for (let i = 0; i < cnt; i++) {
      const w = pick(wallSpots);
      list.push({ p: w.p, up: w.n.clone().lerp(Y, 0.3).normalize(), h: h0 + R() * (h1 - h0), yaw: R() * 6.28, sx: kind === 'barrel' ? 0.9 + R() * 0.5 : 0.35 + R() * 0.2, col: new THREE.Color(pick(cols as unknown as number[])).multiplyScalar(1.8 + R() * 0.6) });
    }
    group.add(instanceAt(geo, m, list, 1, 0, 0.08));
  }

  // 棚の上と縁・壁の GLB（ヤギ・テーブル・枝・塊状・板状）
  const shelfSpots = spots.filter((s) => s.n.y > 0.6 && s.p.y > -16 && s.sand < 0.4);
  const lipSpots = spots.filter((s) => s.n.y > 0.5 && s.p.y > -16 && s.sand < 0.5 && s.p.z > zbAt(s.p.x) - 7);
  const ready = (async () => {
    type K = { name: string; n: number; h: [number, number]; lip: number; wall: number };
    const kinds: K[] = [
      { name: 'yagi', n: 50, h: [0.7, 1.6], lip: 0.4, wall: 0.55 },
      { name: 'yagi_v2', n: 30, h: [0.6, 1.3], lip: 0.4, wall: 0.55 },
      { name: 'table', n: 20, h: [0.6, 1.4], lip: 0.4, wall: 0 },
      { name: 'branch-1', n: 40, h: [0.4, 1.0], lip: 0.4, wall: 0 },
      { name: 'branch-2', n: 34, h: [0.4, 0.9], lip: 0.4, wall: 0 },
      { name: 'brain', n: 32, h: [0.3, 0.9], lip: 0.3, wall: 0 },
      { name: 'bush', n: 34, h: [0.3, 0.8], lip: 0.3, wall: 0 },
      { name: 'carpet-plate', n: 70, h: [0.2, 0.6], lip: 0.4, wall: 0.3 },
      { name: 'anemone', n: 8, h: [0.25, 0.4], lip: 0, wall: 0 },
    ];
    await Promise.all(kinds.map(async (k) => {
      const f = await loadFloraMesh(ctx.floraBase, k.name, ctx.mobile);
      if (!f) return;
      const list: Placement[] = [];
      const cnt = Math.round(k.n * (ctx.mobile ? 1 : 1.6));
      for (let i = 0; i < cnt; i++) {
        let s: Spot | undefined;
        const r = R();
        if (r < k.wall && wallSpots.length) s = pick(wallSpots);
        else if (r < k.wall + k.lip && lipSpots.length) s = pick(lipSpots);
        else if (shelfSpots.length) s = pick(shelfSpots);
        if (!s) continue;
        const up = k.name.startsWith('yagi') && s.n.y < 0.5 ? s.n.clone().lerp(Y, 0.15).normalize() : s.n.clone().lerp(Y, 0.45).normalize();
        list.push({ p: s.p, up, h: k.h[0] + R() * (k.h[1] - k.h[0]), yaw: R() * 6.28, col: new THREE.Color().setHSL(R() * 0.1, 0.1, 0.9 + R() * 0.1) });
      }
      group.add(instanceAt(f.geo, f.mat, list, f.h, f.minY, 0.05));
    }));
  })();

  // ---- 魚の住みか：突き出た岩塊と崩れた岩
  const rocks: Area['rocks'] = [];
  for (const b of blocks) if (b.kind !== 'lip' || R() < 0.3) rocks.push({ x: b.cx, z: b.cz, r: b.R * 0.7 });
  for (const s of shafts) rocks.push({ x: s.x, z: s.cz, r: 4 });

  // ---- 見どころ
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
  // 張り出しが最も大きい所：同じ x で、上の面の z が下の面より沖へ出ている量
  let ov = { x: 0, y: -20, z: 0, a: -1e9 };
  for (let x = -60; x <= 60; x += 3) for (let y = -15; y >= -38; y -= 2) {
    const za = wallZ(x, y), zb2 = wallZ(x, y - 4);
    const a = za - zb2 - Math.abs(x) * 0.01;
    if (a > ov.a) ov = { x, y, z: za, a };
  }
  const topAt = (x: number, z: number) => scanColumn(x, z).floors[0] ?? -12;
  // 縁を越えて降りる位置：壁が外へ傾いていて、降りる先の面が見える所
  let xo = -18, bestLean = -1e9;
  for (let x = -50; x <= 50; x += 2) { const l = wallZ(x, -32) - wallZ(x, -14); if (l > bestLean) { bestLean = l; xo = x; } }
  const xs = 4;
  const zEd = zbAt(xs);
  const vw = wallZ(-14, -22);
  const xt = 30, ztalus = wallZ(xt, -44) + 10;
  const views = [
    { name: '縁を真上から', ...look(xs, -2.2, zEd - 17, xs, -11, zEd) },
    { name: '縁を越えて降りる', ...look(xo, -11.5, wallZ(xo, -12) + 2.4, xo, -32, wallZ(xo, -32)) },
    { name: '壁に沿って', ...look(-14 + 22, -22, wallZ(8, -22) + 6.5, -14, -24, vw + 1) },
    { name: '張り出しの下', ...look(ov.x, ov.y - 3.2, ov.z + 3.2, ov.x, ov.y + 1.2, ov.z - 1.5) },
    { name: '崖の下の堆積', ...look(xt, topAt(xt, ztalus) + 2.5, ztalus, xt, -28, ztalus - 10) },
    { name: '遠景', ...look(4, -16, zbAt(4) + 26, 4, -22, zbAt(4)) },
  ];
  for (const v of views) forced.push({ x: v.x, z: v.z, y: v.y });
  console.log(`[dropoff] ready ${(performance.now() - t0) | 0} ms`);

  return {
    id: 'dropoff', name: 'ドロップオフ／沖', sub: '大物と出会う', group, half: HALF - 3,
    floor, ceiling, rocks, solid: sdf,
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views,
    // 外洋の澄んだ青。深いほど青黒く、見通しは 40 m 以上
    env: { sigma: [0.38, 0.05, 0.02], scatter: [0.0, 0.09, 0.4], turb: 0.012, sun: 1.4, hemi: 1.9, hemiColors: [0x90c4ff, 0x305078] },
    update: (_t, _dt, cam) => { camY = cam.position.y; },
    ready,
  };
}
