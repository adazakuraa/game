// ブルーホール：浅い礁の棚に開いた、不整形の深い穴。実在の写真（ref-bluehole/NOTES.md）に基づく。
// 地形は world/bluehole-terrain.ts：棚（岩礁の高さ場）・穴の壁・底・横穴を一つの距離場にして、マーチングキューブでメッシュにする。
//  ・縁は楕円ぎみで蛇行し、一か所は崩れて緩い斜面（Dean's：入り江状の不整形、片側が崖で水平のえぐれ、反対側は浅い砂の棚）
//  ・壁は垂直を基準に、水平の庇（スラブ）・棚・えぐれ・縦の溝・突き出た岩塊（Palau・Dahab）。浅い壁はサンゴ、深い壁は付着の無い暗い岩
//  ・水深 36 m の壁に横穴（水中洞窟エリアにつながる）、底は崩落した岩と暗いシルト（Palau）
//  ・庇の縁と横穴の天井には細い鍾乳石の房（Palau の庇の縁の房状の突起）
import * as THREE from 'three';
import { fbm3, rng } from '../noise';
import { Placement, instanceAt, loadFloraMesh } from '../rockkit';
import { HALF, HC, ShelfGrid, TUNNEL_Y, blocks, initTerrain, paintTile, rho, sdf, tunnelPath, wallRadiusAt } from '../bluehole-terrain';
import { buildTile, scanColumn } from '../sdf-tiles';
import { limeMaterial } from '../limestone';
import type { Area, AreaCtx } from '../area';

const TILE = 25;
type Spot = { p: THREE.Vector3; n: THREE.Vector3; cav: number; sand: number };

export function buildBlueholeArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(4711);
  const Y = new THREE.Vector3(0, 1, 0);
  const t0 = performance.now();
  const grid = new ShelfGrid(ctx.mobile ? 0.7 : 0.5);
  initTerrain(grid);

  // ---- 地形：区画ごとに細かい版と粗い版（距離で切り替え）
  const mat = limeMaterial('hole');
  const spots: Spot[] = [];
  const nT = Math.round((HALF * 2) / TILE);
  const fineN = ctx.mobile ? 36 : 50, coarseN = 20;
  let tris = 0;
  for (let tj = 0; tj < nT; tj++) for (let ti = 0; ti < nT; ti++) {
    const x0 = -HALF + ti * TILE, z0 = -HALF + tj * TILE;
    const cx = x0 + TILE / 2, cz = z0 + TILE / 2;
    let hMax = -1e9, hMin = 1e9;
    for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) { const h = grid.at(x0 + (a / 10) * TILE, z0 + (b / 10) * TILE); hMax = Math.max(hMax, h); hMin = Math.min(hMin, h); }
    const dHole = Math.hypot(cx - HC.x, cz - HC.z) - TILE * 0.71;
    const nearTun = tunnelPath.some((n) => Math.hypot(n.x - cx, n.z - cz) < TILE * 0.71 + 5);
    const deep = dHole < 36 || nearTun;
    const yHi = hMax + 4;
    const yLo = deep ? -58 : hMin - 3.5;
    const lod = new THREE.LOD();
    lod.position.set(cx, (yHi + yLo) / 2, cz);
    const levels: [number, number, boolean][] = [[TILE / fineN, 0, true], [TILE / coarseN, 50, false]];
    for (const [vs, dist, fine] of levels) {
      const geo = buildTile(sdf, x0, z0, TILE, vs, yLo, yHi);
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
  console.log(`[bluehole] tiles ${(performance.now() - t0) | 0} ms, tris ${tris | 0}, spots ${spots.length}`);

  // ---- 床・天井：列を上から調べ、ダイバーの高さに合わせて床と天井（庇・横穴の天井）を選ぶ。壁際（岩の中）は高い床として返して止める
  let camY = -4;
  const forced: { x: number; z: number; y: number }[] = [];
  const colCache = new Map<number, { floors: number[]; roofs: number[] }>();
  const col = (x: number, z: number) => {
    const cx = Math.round(Math.max(-HALF, Math.min(HALF, x)) * 2), cz = Math.round(Math.max(-HALF, Math.min(HALF, z)) * 2);
    const key = cx * 4096 + cz;
    let c = colCache.get(key);
    if (!c) { if (colCache.size > 60000) colCache.clear(); c = scanColumn(sdf, cx / 2, cz / 2, -2, -62); colCache.set(key, c); }
    return c;
  };
  const floor = (x: number, z: number): number => {
    for (const f of forced) if (Math.abs(f.x - x) < 0.02 && Math.abs(f.z - z) < 0.02) camY = f.y;
    const c = col(x, z);
    if (camY < -6 && sdf(x, camY, z) < 0.45) return camY + 3; // 穴の壁・庇・横穴の壁にぶつかる
    for (const f of c.floors) if (f <= camY + 0.8) return f;
    return c.floors.length ? c.floors[c.floors.length - 1] : -62;
  };
  const ceiling = (x: number, z: number): number => {
    const c = col(x, z);
    let best = 0;
    for (const r of c.roofs) if (r > camY + 0.2 && (best === 0 || r < best)) best = r;
    return best;
  };

  const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  const shelfSpots = spots.filter((s) => s.n.y > 0.6 && s.p.y > -10 && s.sand < 0.4);
  const lipSpots = shelfSpots.filter((s) => Math.hypot(s.p.x - HC.x, s.p.z - HC.z) < rho(Math.atan2(s.p.z - HC.z, s.p.x - HC.x)) + 8);

  // ---- 鍾乳石：下を向く面（庇の縁・庇の下・横穴の天井）に、数本ずつ房になって垂れる（Palau：庇の縁に細い房状の突起）。根元は岩の中へ埋める
  {
    const cone = new THREE.ConeGeometry(0.5, 1, 9, 10, false);
    cone.rotateX(Math.PI);
    cone.translate(0, -0.5, 0);
    const cp = cone.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i);
      const w = fbm3(cp.getX(i) * 5, y * 4, cp.getZ(i) * 5, 2, 4);
      const k = (1 + w * 0.6) * (1 + 0.22 * Math.sin(y * 9));
      cp.setXYZ(i, cp.getX(i) * k, y, cp.getZ(i) * k);
    }
    cone.computeVertexNormals();
    cone.setAttribute('aCover', new THREE.BufferAttribute(new Float32Array(cp.count * 4).map((_, i) => [0, 0.2, 0.2, 0.8][i % 4]), 4));
    cone.setAttribute('aSand', new THREE.BufferAttribute(new Float32Array(cp.count), 1));
    const ceil = spots.filter((s) => s.n.y < -0.6 && s.p.y < -12);
    const n = ctx.mobile ? 240 : 520;
    const inst = new THREE.InstancedMesh(cone, mat, n);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
    let made = 0;
    for (let tries = 0; made < n - 5 && tries < 6000 && ceil.length; tries++) {
      const s = pick(ceil);
      const k = 1 + Math.floor(R() * 4);
      for (let j = 0; j < k && made < n; j++) {
        const L = 0.12 + R() * R() * 0.6;
        const r = 0.02 + R() * 0.07;
        P.set(s.p.x + (R() - 0.5) * 0.9, s.p.y + 0.1, s.p.z + (R() - 0.5) * 0.9);
        E.set((R() - 0.5) * 0.15, R() * 6.28, (R() - 0.5) * 0.15);
        Q.setFromEuler(E);
        S.set(r * 2, L, r * 2);
        M.compose(P, Q, S);
        inst.setMatrixAt(made++, M);
      }
    }
    inst.count = made;
    inst.castShadow = true; inst.receiveShadow = true;
    group.add(inst);
  }

  // ---- 棚の上のサンゴ（既存の GLB）。写真の根拠が弱い（4：棚は砂に暗い斑、3：縁の下のサンゴ）ので控えめ
  const ready = (async () => {
    type K = { name: string; n: number; h: [number, number]; lip: number };
    const kinds: K[] = [
      { name: 'table', n: 6, h: [0.6, 1.2], lip: 0.5 }, { name: 'branch-1', n: 16, h: [0.4, 0.9], lip: 0.5 }, { name: 'branch-2', n: 14, h: [0.4, 0.8], lip: 0.5 },
      { name: 'brain', n: 14, h: [0.3, 0.8], lip: 0.4 }, { name: 'bush', n: 14, h: [0.3, 0.7], lip: 0.4 }, { name: 'carpet-plate', n: 24, h: [0.2, 0.5], lip: 0.5 },
    ];
    await Promise.all(kinds.map(async (k) => {
      const f = await loadFloraMesh(ctx.floraBase, k.name, ctx.mobile);
      if (!f) return;
      const list: Placement[] = [];
      const cnt = Math.round(k.n * (ctx.mobile ? 1 : 1.5));
      for (let i = 0; i < cnt; i++) {
        const s = R() < k.lip && lipSpots.length ? pick(lipSpots) : (shelfSpots.length ? pick(shelfSpots) : undefined);
        if (!s) continue;
        list.push({ p: s.p, up: s.n.clone().lerp(Y, 0.5).normalize(), h: k.h[0] + R() * (k.h[1] - k.h[0]), yaw: R() * 6.28, col: new THREE.Color().setHSL(R() * 0.1, 0.1, 0.9 + R() * 0.1) });
      }
      group.add(instanceAt(f.geo, f.mat, list, f.h, f.minY, 0.05));
    }));
  })();

  // ---- 魚の住みか：縁の崩れた岩・壁の岩・底の岩
  const rocks: Area['rocks'] = [];
  for (const b of blocks) if (b.kind !== 'lip' || R() < 0.3) rocks.push({ x: b.cx, z: b.cz, r: b.R * 0.7 });

  // ---- 見どころ
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
  const inHole = (a: number, y: number, back: number) => { const r = wallRadiusAt(a, y) - back; return { x: HC.x + Math.cos(a) * r, z: HC.z + Math.sin(a) * r }; };
  const ground = (x: number, z: number) => scanColumn(sdf, x, z, -2, -62).floors[0] ?? -5;
  const TA = Math.atan2(tunnelPath[0].z - HC.z, tunnelPath[0].x - HC.x);
  const e0 = { x: HC.x + Math.cos(-1.9) * (rho(-1.9) + 17), z: HC.z + Math.sin(-1.9) * (rho(-1.9) + 17) };
  const a1 = 2.4, p1 = inHole(a1, -13, 3.2), t1 = inHole(a1 + 0.35, -26, 0.5);
  const a2 = -0.6, p2 = inHole(a2, -13, 1.8), t2 = inHole(a2 + Math.PI, -16, 0.5);
  // 庇の下の暗がりから、開口部の明るい青を見上げる（Palau・Dahab の写真の構図）
  const a3 = 1.9, p3 = inHole(a3, -17, 1.2), t3 = inHole(a3 + Math.PI + 0.4, -4.8, 0);
  const p4 = inHole(TA + Math.PI + 0.35, TUNNEL_Y + 0.8, 9);
  const a5 = 0.9, p5 = { x: HC.x + Math.cos(a5) * (rho(a5) + 36), z: HC.z + Math.sin(a5) * (rho(a5) + 36) };
  const views = [
    { name: '縁を上から', ...look(e0.x, ground(e0.x, e0.z) + 0.8, e0.z, HC.x, -9, HC.z) },
    { name: '壁に沿って降りる', ...look(p1.x, -13, p1.z, t1.x, -26, t1.z) },
    { name: '対岸を見る', ...look(p2.x, -13, p2.z, t2.x, -17, t2.z) },
    { name: '庇の下から開口部を見上げる', ...look(p3.x, -17, p3.z, t3.x, -4.8, t3.z) },
    { name: '底の横穴', ...look(p4.x, TUNNEL_Y + 0.8, p4.z, tunnelPath[0].x, TUNNEL_Y + 0.5, tunnelPath[0].z) },
    { name: '遠景', ...look(p5.x, ground(p5.x, p5.z) + 0.8, p5.z, HC.x, -14, HC.z) },
  ];
  for (const v of views) forced.push({ x: v.x, z: v.z, y: v.y });
  console.log(`[bluehole] ready ${(performance.now() - t0) | 0} ms`);

  return {
    id: 'bluehole', name: 'ブルーホール', sub: '浅瀬に開いた底なしの青い穴', group, half: HALF - 3,
    floor, ceiling, rocks,
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views,
    env: { sigma: [0.26, 0.046, 0.02], scatter: [0.003, 0.07, 0.25], turb: 0.008, sun: 1.1, hemi: 1.6 },
    update: (_t, _dt, cam) => { camY = cam.position.y; },
    ready,
  };
}
