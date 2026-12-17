// ドロップオフ／沖：浅い礁の棚（サンゴの頭と白い砂、縁に近いほど溝と尾根）から、青い深みへ切れ落ちる壁。
// 参照した実物の特徴（サンゴ礁のウォール・ダイビング）：
//  ・棚は水深 8〜13 m、縁でほぼ垂直に落ちる。壁は階段状の棚（レッジ）と張り出し（オーバーハング）、縦の溝と尾根が走る
//  ・壁面はサンゴモ・海綿（橙・黄・赤）・ホヤ・ウチワサンゴ・ヤギ・樽海綿が付く。下へ行くほど暗く青い
//  ・遠くは果てしない青。見通しは 40 m 以上
import * as THREE from 'three';
import { fbm, rng, vnoise } from '../noise';
import {
  Boulder, Placement, boulderGeo, fanMaterial, instanceAt, loadFloraMesh, mergeGeoms, rockMaterial, spongeGeo,
} from '../rockkit';
import { underwater } from '../../water/optics';
import type { Area, AreaCtx } from '../area';

const HALF = 75;

/** 壁の縁の位置 z（x ごとに波打つ。尾根と溝） */
function edgeZ(x: number): number {
  return 14 + (fbm(x * 0.045, 3.3, 3, 31) - 0.5) * 14 + Math.sin(x * 0.19 + fbm(x * 0.08, 1, 2, 5) * 5) * 2.2;
}
const BOMMIES: { x: number; z: number; r: number; h: number }[] = (() => {
  const R = rng(55), out: { x: number; z: number; r: number; h: number }[] = [];
  for (let i = 0; i < 55; i++) {
    const x = (R() - 0.5) * 140, z = -70 + R() * 76;
    if (z > edgeZ(x) - 3) continue;
    out.push({ x, z, r: 1.4 + R() * 3.6, h: 0.6 + R() * 2.2 });
  }
  return out;
})();
/** 棚の砂の溜まり（1＝砂） */
function sandMask(x: number, z: number): number {
  return Math.min(1, Math.max(0, (0.5 - fbm(x * 0.03 + 9, z * 0.03 + 4, 4, 21)) * 7 + 0.5));
}
function shelfBase(x: number, z: number): number {
  return -8.2 - Math.min(1, Math.max(0, (z + 75) / 95)) * 4.8 + (fbm(x * 0.05, z * 0.05, 3, 6) - 0.5) * 1.6;
}
/** 床の高さ（解析式。メッシュも床も同じ式） */
function ground(x: number, z: number): number {
  const e = edgeZ(x), u = z - e;
  const zz = Math.min(z, e);
  let sh = shelfBase(x, zz);
  // 縁に近い棚：溝と尾根（縁に直交する筋）
  const wEdge = Math.exp(-Math.max(0, e - zz) / 14);
  sh -= wEdge * Math.pow(0.5 + 0.5 * Math.sin(x * 0.42 + fbm(x * 0.1, zz * 0.1, 2, 3) * 5), 2) * 1.4;
  for (const b of BOMMIES) {
    const d2 = ((x - b.x) * (x - b.x) + (zz - b.z) * (zz - b.z)) / (b.r * b.r);
    if (d2 < 6) sh += b.h * Math.exp(-d2 * 1.3) * (0.85 + 0.3 * vnoise(x * 1.3, zz * 1.3, 4));
  }
  sh += (fbm(x * 0.7, zz * 0.7, 2, 8) - 0.5) * 0.25 + (fbm(x * 2.5, zz * 2.5, 2, 9) - 0.5) * 0.07;
  if (u <= 0) return sh;
  // 壁：ほぼ垂直に落ちる。階段状のレッジをつけ、深いところで緩やかな斜面へ
  let h = sh - 64 * (1 - Math.exp(-u / 8)) - 0.22 * Math.max(0, u - 22) + (fbm(x * 0.35, u * 0.35, 3, 12) - 0.5) * 3.2 * Math.min(1, u / 4);
  const warp = (fbm(x * 0.16, u * 0.2, 2, 14) - 0.5) * 3.0;
  const s = (h + warp) / 3.4, f = Math.floor(s), fr = s - f;
  const t = Math.min(1, Math.max(0, (fr - 0.45) / 0.45));
  const hq = (f + t * t * (3 - 2 * t)) * 3.4 - warp;
  const w = Math.min(1, Math.max(0, (u - 0.8) / 2.5)) * Math.exp(-Math.max(0, u - 26) / 12);
  h = h + (hq - h) * w;
  return h;
}

/** z の並び：棚は 1 m、縁の帯は 0.3 m、その先は 1.5 m */
function zRows(): number[] {
  const out: number[] = [];
  for (let z = -HALF; z < 4; z += 1) out.push(z);
  for (let z = 4; z < 52; z += 0.3) out.push(z);
  for (let z = 52; z <= HALF + 0.01; z += 1.5) out.push(z);
  return out;
}

export function buildDropoffArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(777);
  const Y = new THREE.Vector3(0, 1, 0);

  // ---- 地形
  const zs = zRows();
  const NX = 230;
  const pos: number[] = [], idx: number[] = [];
  const NZ = zs.length;
  for (let j = 0; j < NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = (i / NX - 0.5) * 2 * HALF, z = zs[j];
    pos.push(x, ground(x, z), z);
  }
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tg.setIndex(idx);
  tg.computeVertexNormals();
  const nrm = tg.attributes.normal as THREE.BufferAttribute;
  const n = tg.attributes.position.count;
  const cover = new Float32Array(n * 4), sandA = new Float32Array(n);
  const p = tg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = nrm.getY(i);
    const u = z - edgeZ(x);
    const steep = 1 - Math.abs(ny);
    cover[i * 4] = Math.max(0, ny);
    cover[i * 4 + 1] = steep * (0.5 + 0.5 * vnoise(x * 0.8, y * 0.8, 3));
    cover[i * 4 + 2] = Math.min(1, Math.max(0, (fbm(x * 1.2, y * 1.1 + z * 0.3, 3, 7) - 0.55) * 3.5) + steep * 0.15);
    cover[i * 4 + 3] = 0.3;
    // 砂は棚の平らな所だけ（縁・壁・サンゴの頭には付かない）
    sandA[i] = u < -1.5 ? sandMask(x, z) * Math.max(0, ny - 0.6) * 2.5 * Math.min(1, (-u - 1.5) / 3) : 0;
  }
  tg.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  tg.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
  tg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));

  // ---- 壁の張り出し（レッジ・オーバーハング）：壁に斜めに刺さった板岩
  const parts: THREE.BufferGeometry[] = [tg];
  const slabs: Boulder[] = [];
  for (let i = 0; i < 70; i++) {
    const x = (R() - 0.5) * 2 * (HALF - 6);
    const e = edgeZ(x);
    const u = 0.5 + R() * 14, z = e + u;
    const y = ground(x, z);
    // 面の向き（壁の向き）に沿わせ、壁の中へ半分ほど埋める
    const gx = (ground(x + 0.5, z) - ground(x - 0.5, z)), gz = (ground(x, z + 0.5) - ground(x, z - 0.5));
    const rx = 1.8 + R() * 3.5;
    slabs.push({ x: x - gx * 0.3, z: z - 1.4 - R() * 0.8, y: y + 0.1, rx, rz: 1.6 + R() * 1.8, ry: 0.3 + R() * 0.35, yaw: (R() - 0.5) * 0.4, seed: 900 + i, angular: 1, tone: 0.45 + R() * 0.2, tilt: -0.08 - R() * 0.18, det: 9 });
  }
  for (const b of slabs) parts.push(boulderGeo(b, null, null));
  const mat = rockMaterial('wall');
  const merged = mergeGeoms(parts.map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }));
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // ---- 壁面の置き物
  const wallPoint = (uMin: number, uMax: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    for (let k = 0; k < 20; k++) {
      const x = (R() - 0.5) * 2 * (HALF - 4);
      const z = edgeZ(x) + uMin + R() * (uMax - uMin);
      const y = ground(x, z);
      const gx = ground(x + 0.4, z) - ground(x - 0.4, z), gz = ground(x, z + 0.4) - ground(x, z - 0.4);
      const nn = new THREE.Vector3(-gx / 0.8, 1, -gz / 0.8).normalize();
      if (nn.y < 0.8 || k === 19) return { p: new THREE.Vector3(x, y, z), n: nn };
    }
    throw new Error('unreachable');
  };
  // ウチワサンゴ：壁から水平に張り出し、扇の面は流れ（x 方向）に直交
  {
    const mat2 = fanMaterial();
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1); geo.translate(0, 0.5, 0);
    const N = 110;
    const inst = new THREE.InstancedMesh(geo, mat2, N);
    const M = new THREE.Matrix4(), cols = [0xd02a3a, 0xe0562a, 0xc0407a, 0xe8b030, 0xe8e0d8, 0x8a3aa0, 0xd8402a];
    const C = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const w = wallPoint(0.3, 16);
      const out = new THREE.Vector3(w.n.x, 0, w.n.z).normalize(); // 壁から外向き（水平）
      if (out.lengthSq() < 0.5) out.set(0, 0, 1);
      // 扇の面は壁に垂直（面の法線＝壁の水平な接線）、上方向＝外へ傾いた上
      const tang = new THREE.Vector3(out.z, 0, -out.x);
      const yAx = out.clone().multiplyScalar(0.7).add(new THREE.Vector3(0, 0.55, 0)).normalize();
      const zAx = tang.clone();
      const xAx = new THREE.Vector3().crossVectors(yAx, zAx).normalize();
      const sc = 0.9 + R() * 1.4;
      M.makeBasis(xAx.multiplyScalar(sc * 1.15), yAx.multiplyScalar(sc), zAx);
      M.setPosition(w.p.x + out.x * 0.0, w.p.y - 0.05, w.p.z);
      inst.setMatrixAt(i, M);
      inst.setColorAt(i, C.setHex(cols[Math.floor(R() * cols.length)]).multiplyScalar(1.1 + R() * 0.5));
    }
    inst.receiveShadow = true;
    group.add(inst);
  }
  // 樽海綿・管状海綿
  const spgCols = [0x8a4a30, 0x6a3a60, 0xc86a28, 0xa08038, 0x704028];
  const tubeCols = [0xe0c030, 0xb080c8, 0xd04048, 0xe8884a, 0xd8d0b8];
  for (const [kind, cnt, h0, h1, cols] of [['barrel', 45, 0.4, 1.1, spgCols], ['tube', 110, 0.25, 0.8, tubeCols]] as const) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0x0a1630 });
    underwater(m, {}, 'spg-' + kind);
    const geo = spongeGeo(kind);
    const list: Placement[] = [];
    for (let i = 0; i < cnt; i++) {
      const w = wallPoint(0.2, 17);
      const up = w.n.clone().lerp(Y, 0.35).normalize();
      const h = h0 + R() * (h1 - h0);
      list.push({ p: w.p, up, h, yaw: R() * 6.28, sx: kind === 'barrel' ? 0.9 + R() * 0.5 : 0.35 + R() * 0.2, col: new THREE.Color(cols[Math.floor(R() * cols.length)]).multiplyScalar(1.8 + R() * 0.6) });
    }
    group.add(instanceAt(geo, m, list, 1, 0, 0.08));
    if (kind === 'tube') { // 管状海綿は群れる：もう 2 本ずつ寄せる
      const extra: Placement[] = [];
      for (const l of list) for (let k = 0; k < 2; k++) extra.push({ ...l, p: l.p.clone().add(new THREE.Vector3((R() - 0.5) * 0.35, (R() - 0.5) * 0.2, (R() - 0.5) * 0.35)), h: l.h * (0.5 + R() * 0.6) });
      group.add(instanceAt(geo, m, extra, 1, 0, 0.08));
    }
  }

  // 棚の上と縁・壁の GLB（ヤギ・テーブル・枝・塊状・板状・イソギンチャク）
  const ready = (async () => {
    type K = { name: string; n: number; h: [number, number]; shelf: number; wall: number };
    const kinds: K[] = [
      { name: 'yagi', n: 90, h: [0.7, 1.7], shelf: 0.35, wall: 0.65 },
      { name: 'yagi_v2', n: 50, h: [0.6, 1.3], shelf: 0.3, wall: 0.7 },
      { name: 'table', n: 34, h: [0.6, 1.4], shelf: 0.85, wall: 0.15 },
      { name: 'branch-1', n: 70, h: [0.4, 1.0], shelf: 0.9, wall: 0.1 },
      { name: 'branch-2', n: 60, h: [0.4, 0.9], shelf: 0.9, wall: 0.1 },
      { name: 'brain', n: 55, h: [0.3, 0.9], shelf: 0.9, wall: 0.1 },
      { name: 'bush', n: 60, h: [0.3, 0.8], shelf: 0.9, wall: 0.1 },
      { name: 'carpet-plate', n: 120, h: [0.2, 0.6], shelf: 0.5, wall: 0.5 },
      { name: 'anemone', n: 14, h: [0.25, 0.4], shelf: 1, wall: 0 },
    ];
    await Promise.all(kinds.map(async (k) => {
      const f = await loadFloraMesh(ctx.floraBase, k.name, ctx.mobile);
      if (!f) return;
      const list: Placement[] = [];
      const cnt = Math.round(k.n * (ctx.mobile ? 1 : 1.8));
      for (let i = 0; i < cnt; i++) {
        let pt: THREE.Vector3, up: THREE.Vector3;
        if (R() < k.wall) {
          const w = wallPoint(0.2, 16); pt = w.p;
          up = k.name.startsWith('yagi') ? w.n.clone().lerp(Y, 0.15).normalize() : w.n.clone().lerp(Y, 0.4).normalize();
        } else {
          let x = 0, z = 0;
          // 棚：サンゴの頭（バミー）の上と周りに 7 割、残りは縁に近い棚
          if (R() < 0.7) {
            const bm = BOMMIES[Math.floor(R() * BOMMIES.length)], a = R() * 6.28, d = bm.r * Math.sqrt(R()) * 1.1;
            x = bm.x + Math.cos(a) * d; z = bm.z + Math.sin(a) * d;
          } else {
            x = (R() - 0.5) * 2 * (HALF - 4);
            z = Math.min(edgeZ(x) - 0.5 - R() * 22, -R() * 60);
          }
          pt = new THREE.Vector3(x, ground(x, z), z);
          const gx = ground(x + 0.4, z) - ground(x - 0.4, z), gz = ground(x, z + 0.4) - ground(x, z - 0.4);
          up = new THREE.Vector3(-gx / 0.8, 1, -gz / 0.8).normalize().lerp(Y, 0.5).normalize();
        }
        list.push({ p: pt, up, h: k.h[0] + R() * (k.h[1] - k.h[0]), yaw: R() * 6.28, col: new THREE.Color().setHSL(R() * 0.1, 0.1, 0.9 + R() * 0.1) });
      }
      group.add(instanceAt(f.geo, f.mat, list, f.h, f.minY, 0.05));
    }));
  })();

  // ---- 魚の住みか：壁沿いの張り出しと棚のサンゴの頭
  const rocks: Area['rocks'] = [];
  for (const b of BOMMIES) if (b.h > 1.2) rocks.push({ x: b.x, z: b.z, r: b.r });
  for (const s of slabs) rocks.push({ x: s.x, z: s.z, r: Math.max(s.rx, s.rz) });

  // ---- 見どころ
  const wallZ = (x: number, depth: number): number => { // 壁面（深さ depth の所）の z
    let lo = edgeZ(x), hi = edgeZ(x) + 40;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (ground(x, mid) > depth) lo = mid; else hi = mid; }
    return lo;
  };
  const eMid = edgeZ(0), eL = edgeZ(-25);
  const wA = wallZ(-6, -22), wB = wallZ(18, -30);
  return {
    id: 'dropoff', name: 'ドロップオフ／沖', sub: '大物と出会う', group, half: HALF - 3,
    floor: (x, z) => ground(Math.max(-HALF, Math.min(HALF, x)), Math.max(-HALF, Math.min(HALF, z))),
    rocks,
    start: { x: 0, z: eMid - 14, yaw: 0 },
    views: [
      { name: '棚の縁（礁の頂）', x: 0, y: ground(0, eMid - 8) + 3, z: eMid - 8, yaw: 0, pitch: -0.28 },
      { name: '壁に沿って', x: 16, y: -24, z: wallZ(16, -30) + 7, yaw: -1.9, pitch: -0.05 },
      { name: '壁面に寄る', x: -6, y: -22, z: wA + 5, yaw: Math.PI + 0.1, pitch: 0.05 },
      { name: '青い深みへ', x: -25, y: ground(-25, eL - 3) + 2.2, z: eL - 3, yaw: 0.25, pitch: -0.42 },
      { name: '張り出しの下', x: 18, y: -28, z: wB + 7, yaw: Math.PI - 0.3, pitch: 0.25 },
    ],
    // 外洋の澄んだ青。深いほど青黒く、見通しは 40 m 以上
    env: { sigma: [0.38, 0.05, 0.02], scatter: [0.0, 0.09, 0.4], turb: 0.012, sun: 1.4, hemi: 1.9, hemiColors: [0x90c4ff, 0x305078] },
    ready,
  };
}
