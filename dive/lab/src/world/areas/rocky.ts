// 岩礁：玄武岩・花崗岩の大きな転石と岩棚、岩の隙間と洞（斜めに載った板岩の下）、砂の溜まり。
// 岩にはフジツボ・サンゴモ・褐藻・紅藻、岩の間にウニ・ヒトデ・イソギンチャク。水は少し緑がかって濁る。
// 参照した実物の特徴（水深 8〜18 m の温帯〜亜熱帯の岩礁）：
//  ・転石は角ばった塊と丸い塊が混ざり、積み重なって隙間・洞をつくる。岩の色は暗い青灰色〜褐色で、上面は藻の膜で緑褐色
//  ・岩の間は粒の粗い黄白色の砂がたまり、段差（棚）で区切られる
//  ・側面はピンクのサンゴモ、隙間の奥は暗い。ウニが群れて隙間にはまる
import * as THREE from 'three';
import { fbm, rng } from '../noise';
import { underwater } from '../../water/optics';
import {
  Boulder, HeightGrid, SpotList, boulderGeo, instanceAt, loadFloraMesh, mergeGeoms, rockMaterial,
  starGeo, swayMaterial, tuftGeo, urchinGeo,
} from '../rockkit';
import type { Area, AreaCtx } from '../area';

const SIZE = 160;

/** 岩のない地面の高さ：階段状の棚と砂の溜まり */
function sandMask(x: number, z: number): number {
  const n = fbm(x * 0.035 + 20, z * 0.035 - 7, 4, 17);
  return Math.min(1, Math.max(0, (0.43 - n) * 6 + 0.5));
}
function baseGround(x: number, z: number): number {
  const slope = -9.5 - (z + 75) * 0.045;
  const t = fbm(x * 0.028, z * 0.028, 3, 4) * 5.5;
  const f = Math.floor(t), fr = t - f;
  const terr = (f + fr * fr * (3 - 2 * fr) * 0.9 + (fr > 0.9 ? (fr - 0.9) * 10 * 0.1 : 0)) * 0.55; // 棚：なだらかな面＋段差
  const rough = fbm(x * 0.2, z * 0.2, 3, 2) * 0.5 + fbm(x * 0.9, z * 0.9, 2, 8) * 0.12;
  let h = slope + terr + rough;
  const s = sandMask(x, z);
  const sandH = slope - 1.2 + fbm(x * 0.07, z * 0.07, 2, 6) * 0.5 + Math.sin(x * 0.9 + fbm(x * 0.1, z * 0.1, 2, 1) * 6) * 0.04;
  h = h * (1 - s * 0.85) + sandH * s * 0.85;
  return h;
}

export function buildRockyArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(321);
  const grid = new HeightGrid(SIZE, 320, baseGround);
  const spots: SpotList = [];

  // ---- 地形メッシュ
  const seg = 260;
  const tg = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
  tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position as THREE.BufferAttribute;

  // ---- 転石の配置：群れ（クラスター）ごとに大小を積む。板岩を 2 つの塊に載せて洞をつくる
  const boulders: Boulder[] = [];
  const rocks: Area['rocks'] = [];
  const gh = (x: number, z: number) => baseGround(x, z);
  const clusters: { x: number; z: number; n: number; big: number }[] = [];
  for (let i = 0; i < 30; i++) {
    const x = (R() - 0.5) * 130, z = (R() - 0.5) * 130;
    if (sandMask(x, z) > 0.55 && R() < 0.8) { i--; continue; }
    clusters.push({ x, z, n: 7 + Math.floor(R() * 7), big: 1.0 + R() * 0.8 });
  }
  let sid = 11;
  for (const c of clusters) {
    const tone = R() < 0.55 ? 0.05 + R() * 0.25 : 0.65 + R() * 0.3; // 玄武岩と花崗岩のクラスター
    const angular = tone < 0.5 ? 0.9 + R() * 0.1 : 0.4 + R() * 0.3;
    const placed: Boulder[] = [];
    for (let i = 0; i < c.n; i++) {
      const a = R() * Math.PI * 2, d = Math.pow(R(), 0.8) * 9;
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      const big = i < 3 ? 1 : (R() < 0.3 ? 0.7 : 0.35 * R() + 0.2);
      const rx = (1.4 + R() * 2.8) * c.big * big + 0.35, rz = rx * (0.7 + R() * 0.5);
      const ry = rx * (0.75 + R() * 0.5);
      if (placed.some((o) => Math.hypot(o.x - x, o.z - z) < (Math.max(o.rx, o.rz) + Math.max(rx, rz)) * 0.55)) continue;
      const y = gh(x, z) + ry * (0.0 + R() * 0.3); // 半分ほど砂・岩盤に埋まる
      const b: Boulder = { x, y, z, rx, ry, rz, yaw: R() * 6.28, seed: sid++, angular: Math.min(1, angular + (R() - 0.5) * 0.3), tone: Math.min(1, Math.max(0, tone + (R() - 0.5) * 0.25)), tilt: (R() - 0.5) * 0.25 };
      placed.push(b);
    }
    // 洞：2 つの大きな塊の上に板岩を渡す
    if (placed.length >= 3 && R() < 0.8) {
      const A = placed[0], B = placed[1];
      const dx = B.x - A.x, dz = B.z - A.z, dd = Math.hypot(dx, dz);
      if (dd > 2 && dd < 14) {
        const top = Math.min(A.y + A.ry * 0.8, B.y + B.ry * 0.8);
        placed.push({
          x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, y: top + 0.1, rx: dd * 0.55 + 1.2, rz: 1.6 + R() * 1.4, ry: 0.5 + R() * 0.3,
          yaw: -Math.atan2(dz, dx), seed: sid++, angular: 0.9, tone: A.tone, tilt: (R() - 0.5) * 0.1, det: 11,
        });
      }
    }
    boulders.push(...placed);
  }
  // 小さな転石（砂の上に散らばる）
  for (let i = 0; i < 160; i++) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140;
    const r = 0.25 + R() * 0.6;
    boulders.push({ x, z, y: gh(x, z) + r * 0.1, rx: r * (1 + R() * 0.4), rz: r, ry: r * 0.55, yaw: R() * 6.28, seed: sid++, angular: R(), tone: R(), det: 5 });
  }
  for (const b of boulders) if (b.rx > 1.5) rocks.push({ x: b.x, z: b.z, r: Math.max(b.rx, b.rz) });

  // ---- 転石の幾何を作り、高さの格子へ書き込む
  const parts: THREE.BufferGeometry[] = [];
  for (const b of boulders) parts.push(boulderGeo(b, grid, spots));

  // ---- 地形：転石の根元は暗い（接地の影）、砂の割合は頂点へ焼く
  const ao = new Float32Array(tp.count);
  const cover = new Float32Array(tp.count * 4);
  const sandA = new Float32Array(tp.count);
  const big = boulders.filter((b) => b.rx > 0.9);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i);
    tp.setY(i, baseGround(x, z));
    let occ = 0;
    for (const b of big) {
      const d = Math.hypot(x - b.x, z - b.z);
      const r = Math.max(b.rx, b.rz);
      if (d > r * 1.9) continue;
      occ = Math.max(occ, Math.exp(-Math.max(0, d - r * 0.8) / (r * 0.45)));
    }
    ao[i] = occ;
    const s = sandMask(x, z);
    // 岩盤の側は岩の性質（砂が薄く岩が顔を出す）。岩の根元は砂が少し溜まる
    sandA[i] = Math.min(1, s * 1.1 * (1 - occ * 0.4));
    cover[i * 4] = 0.55 + 0.4 * fbm(x * 0.3, z * 0.3, 2, 3); // 藻
    cover[i * 4 + 1] = 0.3;
    cover[i * 4 + 2] = occ * 0.9 + (fbm(x * 0.6, z * 0.6, 2, 5) < 0.35 ? 0.3 : 0);
    cover[i * 4 + 3] = 0.25 + 0.4 * fbm(x * 0.02, z * 0.02, 2, 11);
  }
  tg.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  tg.setAttribute('aSand', new THREE.BufferAttribute(sandA, 1));
  tg.computeVertexNormals();
  parts.push(tg);

  const mat = rockMaterial('rocky');
  const mesh = new THREE.Mesh(mergeGeoms(parts.map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; })), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // ---- 生き物と藻（地面・転石の表面に置く）
  const Y = new THREE.Vector3(0, 1, 0);
  const place = (n: number, test: (s: SpotList[number]) => boolean, hMin: number, hMax: number, groundBias = 0): { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number }[] => {
    const out: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number }[] = [];
    const pool = spots.filter(test);
    for (let i = 0; i < n; i++) {
      if (R() < groundBias || !pool.length) {
        // 転石の根元の地面
        const b = boulders[Math.floor(R() * boulders.length)];
        const a = R() * 6.28, d = Math.max(b.rx, b.rz) * (0.9 + R() * 0.8);
        const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
        out.push({ p: new THREE.Vector3(x, grid.at(x, z), z), up: Y.clone(), h: hMin + R() * (hMax - hMin), yaw: R() * 6.28 });
      } else {
        const s = pool[Math.floor(R() * pool.length)];
        out.push({ p: s.p.clone(), up: s.n.clone().lerp(Y, 0.5).normalize(), h: hMin + R() * (hMax - hMin), yaw: R() * 6.28 });
      }
    }
    return out;
  };

  // ウニ：黒に近い紫で長い棘。写真のとおり 5〜14 個の塊になり、岩の根元・隙間・岩の上に並ぶ
  {
    const geo = urchinGeo();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    underwater(m, {}, 'urchin');
    const list: { p: THREE.Vector3; up: THREE.Vector3; h: number; yaw: number; col: THREE.Color }[] = [];
    for (let c = 0; c < 60; c++) {
      const bb = big[Math.floor(R() * big.length)];
      const a0 = R() * 6.28, d0 = Math.max(bb.rx, bb.rz) * (0.7 + R() * 0.7);
      const cx = bb.x + Math.cos(a0) * d0, cz = bb.z + Math.sin(a0) * d0;
      const n = 5 + Math.floor(R() * 10);
      for (let k = 0; k < n; k++) {
        const x = cx + (R() - 0.5) * 1.6, z = cz + (R() - 0.5) * 1.6;
        const red = R() < 0.12;
        list.push({ p: new THREE.Vector3(x, grid.at(x, z), z), up: Y.clone(), h: 0.07 + R() * 0.07, yaw: R() * 6.28, col: new THREE.Color().setHSL(red ? 0.0 : 0.75, 0.3 + R() * 0.3, red ? 0.25 : 0.05 + R() * 0.05) });
      }
    }
    group.add(instanceAt(geo, m, list, 1, 0, 0.01));
  }
  // ヒトデ
  {
    const geo = starGeo();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    underwater(m, {}, 'star');
    const pl = place(70, (s) => s.n.y > 0.55, 0.18, 0.4, 0.5);
    const inst = instanceAt(geo, m, pl.map((l) => ({ ...l, col: new THREE.Color().setHSL(R() < 0.6 ? 0.04 : 0.0 + R() * 0.03, 0.8, 0.45) })), 1, 0, 0.0);
    group.add(inst);
  }
  // 藻：褐藻の幅広い葉（コンブ・アラメ）、鮮やかなピンクの石灰藻の房、赤い紅藻
  {
    const defs: [THREE.BufferGeometry, number, THREE.Color[], number, number, number, number][] = [
      [tuftGeo(5, 0.42, 1, 0.6), 170, [new THREE.Color(0.5, 0.4, 0.12), new THREE.Color(0.42, 0.34, 0.1), new THREE.Color(0.38, 0.38, 0.12)], 0.8, 1.7, 0.14, 0.2],
      [tuftGeo(24, 0.045, 2, 0.3), 330, [new THREE.Color(0.95, 0.28, 0.55), new THREE.Color(0.85, 0.2, 0.4), new THREE.Color(0.9, 0.5, 0.6)], 0.14, 0.34, 0.05, 0.1],
      [tuftGeo(16, 0.09, 3, 0.3), 220, [new THREE.Color(0.6, 0.1, 0.14), new THREE.Color(0.5, 0.12, 0.12), new THREE.Color(0.7, 0.2, 0.2)], 0.3, 0.7, 0.08, 0.15],
    ];
    defs.forEach(([geo, n, cols, h0, h1, amp], k) => {
      const m = swayMaterial('rk-alg2-' + k, amp * 2);
      const pl = place(n, (s) => s.n.y > 0.3 && s.cav < 0.8, h0, h1, 0.15);
      group.add(instanceAt(geo, m, pl.map((l) => ({ ...l, col: cols[Math.floor(R() * cols.length)].clone().multiplyScalar(2.2 + R() * 0.6), sx: 0.8 + R() * 0.5 })), 1, 0, 0.03, false));
    });
  }
  // イソギンチャク・サンゴ（既存の GLB）
  const ready = (async () => {
    const kinds: [string, number, number, number, number][] = [
      ['anemone', 38, 0.22, 0.4, 0.4],
      ['carpet-plate', 40, 0.12, 0.3, 0.3],
    ];
    await Promise.all(kinds.map(async ([name, n, h0, h1, gb]) => {
      const f = await loadFloraMesh(ctx.floraBase, name, ctx.mobile);
      if (!f) return;
      const pl = place(n, (s) => s.n.y > 0.45, h0, h1, gb).map((l) => ({ ...l, col: new THREE.Color().setHSL(R() * 0.1, 0.1, 0.9 + R() * 0.1) }));
      group.add(instanceAt(f.geo, f.mat, pl, f.h, f.minY, 0.05));
    }));
  })();

  // 床は転石を含む格子
  const floor = (x: number, z: number) => grid.at(x, z);
  // 開始位置と見どころ：床の高さから決める
  // 見どころ：群れの中心から dist 離れて中心を向く
  const v = (name: string, c: { x: number; z: number }, dist: number, ang: number, up: number, pitch: number) => {
    const x = c.x + Math.cos(ang) * dist, z = c.z + Math.sin(ang) * dist;
    return { name, x, y: Math.max(floor(x, z) + up, floor(x, z) + 0.8), z, yaw: Math.atan2(c.x - x, c.z - z), pitch };
  };
  const c0 = clusters[0], c1 = clusters[3], c2 = clusters[7], c3 = clusters[11];
  return {
    id: 'rocky', name: '岩礁', sub: '岩の隙間に潜む', group, half: 70,
    floor, rocks,
    start: { x: c0.x + 9, z: c0.z, yaw: Math.atan2(-9, 0) },
    views: [
      v('転石の群れ', c0, 9, 0.6, 2.4, -0.15),
      v('岩の隙間と洞', c1, 6, 2.2, 1.2, -0.05),
      v('砂の溜まりと岩棚', c2, 11, 4.0, 3.0, -0.25),
      v('ウニと藻の岩肌', c3, 4, 5.2, 1.0, -0.3),
    ],
    // 少し緑がかって濁った温帯寄りの水（視界 15 m ほど）
    env: { sigma: [0.34, 0.075, 0.05], scatter: [0.02, 0.15, 0.22], turb: 0.03, sun: 1.2, hemi: 1.7, hemiColors: [0xa8e0e0, 0x6a6a50] },
    ready,
  };
}
