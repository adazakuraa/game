// 水中洞窟：ブルーホールの底の横穴から入る、閉じた洞窟。実在の写真（ref-cave/NOTES.md）に基づく。
// 地形は world/cave-terrain.ts：通路・広間・竪穴・くぐりの網を一つの距離場にして、マーチングキューブでメッシュにする。
//  ・光は入口の開口部（青く光る）とダイバーのライトだけ。天井に光源は無い。洞窟の中は真っ暗で、ライトの円錐の中だけが見える
//  ・貫通しない。入口は一つで、奥は行き止まり（脇道 4 本、竪穴から下の通路、細いくぐり、低い這い穴）
//  ・床は白〜クリームの平らな砂・シルトと崩れ落ちた角張った岩。壁は暗い灰褐色で水平の棚と割れ目。鍾乳石・石筍・石柱は鍾乳石の広間と大広間の天井だけ
import * as THREE from 'three';
import { fbm3, rng } from '../noise';
import { OPTICS, refractedSun } from '../../water/optics';
import { HALF, ROUTES, Y_BOT, Y_TOP, blocks, floorPoints, initTerrain, paintTile, sdf } from '../cave-terrain';
import { buildTile, scanColumn } from '../sdf-tiles';
import { limeMaterial } from '../limestone';
import type { Area, AreaCtx } from '../area';

const TILE = 25;
type Spot = { p: THREE.Vector3; n: THREE.Vector3; ao: number };

export function buildCaveArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(31337);
  const t0 = performance.now();
  initTerrain();
  void refractedSun;

  // ---- 地形（区画ごとに細かい版と粗い版）
  const mat = limeMaterial('cave');
  const spots: Spot[] = [];
  const nT = Math.round((HALF * 2) / TILE);
  const fineN = ctx.mobile ? 36 : 56, coarseN = 22;
  let tris = 0;
  const near = (x0: number, z0: number) => ROUTES.some((r) => r.nodes.some((n) => n.x > x0 - 12 && n.x < x0 + TILE + 12 && n.z > z0 - 12 && n.z < z0 + TILE + 12));
  for (let tj = 0; tj < nT; tj++) for (let ti = 0; ti < nT; ti++) {
    const x0 = -HALF + ti * TILE, z0 = -HALF + tj * TILE;
    if (!near(x0, z0)) continue;
    const cx = x0 + TILE / 2, cz = z0 + TILE / 2;
    const lod = new THREE.LOD();
    lod.position.set(cx, (Y_TOP + Y_BOT) / 2, cz);
    const levels: [number, number, boolean][] = [[TILE / fineN, 0, true], [TILE / coarseN, 40, false]];
    for (const [vs, dist, fine] of levels) {
      const geo = buildTile(sdf, x0, z0, TILE, vs, Y_BOT, Y_TOP);
      if (!geo) continue;
      paintTile(geo, fine);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true; m.receiveShadow = true;
      m.position.set(-cx, -(Y_TOP + Y_BOT) / 2, -cz);
      lod.addLevel(m, dist);
      if (fine) {
        tris += (geo.index?.count ?? 0) / 3;
        const P = geo.attributes.position as THREE.BufferAttribute, N = geo.attributes.normal as THREE.BufferAttribute, C = geo.attributes.aCover as THREE.BufferAttribute;
        for (let v = 0; v < P.count; v += 3) spots.push({ p: new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)), n: new THREE.Vector3(N.getX(v), N.getY(v), N.getZ(v)), ao: C.getZ(v) });
      }
    }
    if (lod.levels.length) group.add(lod);
  }
  console.log(`[cave] tiles ${(performance.now() - t0) | 0} ms, tris ${tris | 0}, spots ${spots.length}`);

  // ---- 床・天井（ダイバーの高さで選ぶ。魚・見どころ用）。ダイバーの当たり判定は solid（距離場）で、world/diver-move.ts
  let camY = -37;
  const forced: { x: number; z: number; y: number }[] = [];
  const colCache = new Map<number, { floors: number[]; roofs: number[] }>();
  const col = (x: number, z: number) => {
    const cx = Math.round(Math.max(-HALF, Math.min(HALF, x)) * 2), cz = Math.round(Math.max(-HALF, Math.min(HALF, z)) * 2);
    const key = cx * 4096 + cz;
    let c = colCache.get(key);
    if (!c) { if (colCache.size > 60000) colCache.clear(); c = scanColumn(sdf, cx / 2, cz / 2, Y_TOP, Y_BOT); colCache.set(key, c); }
    return c;
  };
  const floor = (x: number, z: number): number => {
    for (const f of forced) if (Math.abs(f.x - x) < 0.02 && Math.abs(f.z - z) < 0.02) camY = f.y;
    const c = col(x, z);
    for (const f of c.floors) if (f <= camY + 0.8) return f;
    return c.floors.length ? c.floors[c.floors.length - 1] : Y_BOT;
  };
  const ceiling = (x: number, z: number): number => {
    const c = col(x, z);
    let best = 0;
    for (const r of c.roofs) if (r > camY + 0.2 && (best === 0 || r < best)) best = r;
    return best === 0 ? camY + 3 : best; // 当たり判定には使わない（solid を使う）。魚などの参考用
  };
  const floorOf = (x: number, z: number, near_: number) => { const c = scanColumn(sdf, x, z, near_ + 6, Y_BOT); return c.floors[0] ?? near_; };
  const ceilOf = (x: number, z: number, y: number) => scanColumn(sdf, x, z, y + 8, y - 1).roofs.find((r) => r > y) ?? y + 3;

  // ---- 鍾乳石：天井（下を向く面）に房になって垂れる。鍾乳石の広間と大広間にだけ（写真：装飾された広間と、ほとんど無い通路）
  const spele = (() => {
    const cone = new THREE.ConeGeometry(0.5, 1, 9, 10, false);
    const cp = cone.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i);
      const w = fbm3(cp.getX(i) * 5, y * 4, cp.getZ(i) * 5, 2, 4);
      const k = (1 + w * 0.6) * (1 + 0.22 * Math.sin(y * 10));
      cp.setXYZ(i, cp.getX(i) * k, y, cp.getZ(i) * k);
    }
    cone.computeVertexNormals();
    cone.setAttribute('aCover', new THREE.BufferAttribute(new Float32Array(cp.count * 4).map((_, i) => [1, 0.2, 0.1, 0.9][i % 4]), 4));
    cone.setAttribute('aSand', new THREE.BufferAttribute(new Float32Array(cp.count), 1));
    return cone;
  })();
  const placeCones = (geo: THREE.BufferGeometry, list: { p: THREE.Vector3; L: number; r: number; down: boolean }[]) => {
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
    list.forEach((s, i) => {
      // ConeGeometry は先端が +y。鍾乳石は先端が下（x 軸まわりに 180°）、石筍は上
      E.set(s.down ? Math.PI + (R() - 0.5) * 0.15 : (R() - 0.5) * 0.15, R() * 6.28, (R() - 0.5) * 0.15, 'YXZ');
      Q.setFromEuler(E);
      S.set(s.r * 2, s.L, s.r * 2);
      M.compose(new THREE.Vector3(s.p.x, s.p.y + (s.down ? -s.L * 0.5 + 0.15 : s.L * 0.5 - 0.1), s.p.z), Q, S);
      inst.setMatrixAt(i, M);
    });
    inst.castShadow = true; inst.receiveShadow = true;
    return inst;
  };
  const HALL = { x: 36, z: 22 }, ROOM = { x: -14, z: -13 };
  {
    const list: { p: THREE.Vector3; L: number; r: number; down: boolean }[] = [];
    const ceil = spots.filter((s) => s.n.y < -0.5);
    const zoneOf = (s: Spot) => Math.hypot(s.p.x - HALL.x, s.p.z - HALL.z) < 15 ? 1 : (Math.hypot(s.p.x - ROOM.x, s.p.z - ROOM.z) < 13 ? 0.22 : 0.025);
    const nMax = ctx.mobile ? 320 : 700;
    for (let tries = 0; list.length < nMax && tries < 40000 && ceil.length; tries++) {
      const s = ceil[Math.floor(R() * ceil.length)];
      if (R() > zoneOf(s)) continue;
      const k = 1 + Math.floor(R() * 4);
      for (let j = 0; j < k; j++) list.push({ p: new THREE.Vector3(s.p.x + (R() - 0.5) * 0.9, s.p.y + 0.05, s.p.z + (R() - 0.5) * 0.9), L: 0.2 + R() * R() * 3.2, r: 0.06 + R() * 0.22, down: true });
    }
    if (list.length) group.add(placeCones(spele, list));
    // 石筍：床にこぶ状に点々（鍾乳石の広間と、ライトの写真のような床）
    const slist: { p: THREE.Vector3; L: number; r: number; down: boolean }[] = [];
    const flo = spots.filter((s) => s.n.y > 0.8);
    for (let tries = 0; slist.length < (ctx.mobile ? 30 : 60) && tries < 20000 && flo.length; tries++) {
      const s = flo[Math.floor(R() * flo.length)];
      const inHall = Math.hypot(s.p.x - HALL.x, s.p.z - HALL.z) < 14;
      if (R() > (inHall ? 0.5 : 0.01)) continue;
      slist.push({ p: s.p.clone(), L: 0.25 + R() * R() * 1.1, r: 0.14 + R() * 0.28, down: false });
    }
    if (slist.length) group.add(placeCones(spele, slist));
    // 石柱：鍾乳石の広間に数本（天井から床へつながる。写真：幅 1〜2 m のまとまった柱）
    const cols: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) {
      const a = R() * 6.283, d = 2 + R() * 11;
      const x = HALL.x + Math.cos(a) * d, z = HALL.z + Math.sin(a) * d;
      const c = scanColumn(sdf, x, z, Y_TOP, Y_BOT);
      const roof = c.roofs[0], fl = c.floors[0];
      if (roof === undefined || fl === undefined || roof < fl) continue;
      const H = roof - fl;
      if (H < 2.5 || H > 15) continue;
      const g = new THREE.CylinderGeometry(1, 1, 1, 14, 12, true);
      const p = g.attributes.position as THREE.BufferAttribute;
      const r0 = 0.35 + R() * 0.4;
      for (let i = 0; i < p.count; i++) {
        const u = p.getY(i) + 0.5; // 0 床 〜 1 天井
        const ang = Math.atan2(p.getZ(i), p.getX(i));
        const prof = r0 * (0.65 + 0.7 * Math.pow(Math.abs(2 * u - 1), 2.2)) * (1 + 0.25 * fbm3(Math.cos(ang) * 3, u * 6, Math.sin(ang) * 3 + k * 7, 2, 21));
        p.setXYZ(i, Math.cos(ang) * prof, u * (H + 0.5) - 0.25, Math.sin(ang) * prof);
      }
      g.computeVertexNormals();
      g.translate(x, fl, z);
      g.setAttribute('aCover', new THREE.BufferAttribute(new Float32Array(p.count * 4).map((_, i) => [1, 0.2, 0.1, 0.9][i % 4]), 4));
      g.setAttribute('aSand', new THREE.BufferAttribute(new Float32Array(p.count), 1));
      cols.push(g);
    }
    if (cols.length) {
      let total = 0; cols.forEach((g) => { total += g.attributes.position.count; });
      const merged = new THREE.BufferGeometry();
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), cov = new Float32Array(total * 4), snd = new Float32Array(total);
      const idx: number[] = [];
      let off = 0;
      for (const g of cols) {
        pos.set((g.attributes.position as THREE.BufferAttribute).array as Float32Array, off * 3);
        nor.set((g.attributes.normal as THREE.BufferAttribute).array as Float32Array, off * 3);
        cov.set((g.attributes.aCover as THREE.BufferAttribute).array as Float32Array, off * 4);
        const gi = g.index!; for (let i = 0; i < gi.count; i++) idx.push(gi.getX(i) + off);
        off += g.attributes.position.count;
      }
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3)); merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      merged.setAttribute('aCover', new THREE.BufferAttribute(cov, 4)); merged.setAttribute('aSand', new THREE.BufferAttribute(snd, 1));
      merged.setIndex(idx);
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
  }

  // ---- 入口の開口部（ブルーホールの青い水）。外の光は、この青い面と、入口の近くを照らす青い光だけ
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uT;
      void main(){
        // 上は明るいシアン、下は藍。写真（ダハブの開口部・Cala sa Nau の出口）：中は明るい水色の霞
        float k = smoothstep(-42.0, -31.0, vW.y);
        vec3 c = mix(vec3(0.02, 0.18, 0.55), vec3(0.32, 0.92, 1.25), k);
        gl_FragColor = vec4(c * 1.1, 0.004);
      }`,
    side: THREE.DoubleSide,
  });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), glowMat);
  gp.rotation.y = Math.PI / 2;
  gp.position.set(-75.2, -36.2, 0);
  group.add(gp);

  const entry = new THREE.PointLight(0x7fd8ff, 1, 26, 2);
  entry.layers.enableAll(); // ひれ・透ける体の層にも当てる
  entry.position.set(-69, -36.3, 0);
  group.add(entry);

  // ---- ダイバーのライト：カメラの向きの円錐。水の吸収（光学の共通部が直射に掛ける）を打ち消して白く保つ
  const lamp = new THREE.SpotLight(0xffffff, 1, 38, 0.7, 0.95, 2);
  lamp.layers.enableAll(); // ひれ・透ける体の層にも当てる
  lamp.castShadow = !ctx.mobile;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.03;
  lamp.shadow.camera.near = 0.4; lamp.shadow.camera.far = 40;
  group.add(lamp, lamp.target);
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  const sunRefr = refractedSun();
  const comp = (depth: number, out: THREE.Color, k: number) => {
    const path = depth / Math.max(0.2, -sunRefr.y);
    const s = OPTICS.uSigma.value, tb = OPTICS.uTurb.value;
    const r = Math.exp((s.x + tb) * path), g = Math.exp((s.y + tb) * path), b = Math.exp((s.z + tb) * path);
    const m = Math.max(r, g, b);
    out.setRGB((r / m) * k, (g / m) * k, (b / m) * k);
    return m;
  };

  // ---- 魚の住みか
  const rocks: Area['rocks'] = floorPoints.filter((_, i) => i % 2 === 0).map((f) => ({ x: f.x, z: f.z, r: Math.max(1.5, f.r) }));
  void blocks;

  // ---- 見どころ
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => ({ x, y, z, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)) });
  const at = (x: number, z: number, up = 1.1) => ({ x, z, y: floorOf(x, z, -36) + up });
  const v1 = at(-56, 2.5, 1.0), v2 = at(-8, -9, 1.6), v3 = at(4, -7, 0.8), v4 = at(-43, -4, 1.2), v5 = at(32, 16, 1.5), v6 = at(54, 49, 0.7), v7 = at(-5, -36, 1.3), v8 = at(30, -19, 1.0), v9 = at(46, 38, 1.0);
  const views = [
    { name: '入口（外の青い光）', ...look(v1.x, v1.y, v1.z, -73, -36.4, 0) },
    { name: '崩落の大広間', ...look(v2.x, v2.y, v2.z, -22, floorOf(-22, -12, -38) + 1.2, -12) },
    { name: '狭いくぐり', ...look(v3.x, v3.y, v3.z, 14, floorOf(14, 0, -40) + 0.8, 0) },
    { name: '脇道（南の行き止まり）', ...look(v4.x, v4.y, v4.z, -42, floorOf(-42, -14, -38) + 1.0, -14) },
    { name: '鍾乳石の広間（高いドーム）', ...look(v5.x, v5.y, v5.z, 38, floorOf(38, 24, -40) + 9, 24) },
    { name: '奥の行き止まり', ...look(v6.x, v6.y, v6.z, 57, floorOf(57, 53, -40) + 0.8, 53) },
    { name: '平らな低い天井の部屋', ...look(v8.x, v8.y, v8.z, 33, floorOf(33, -30, -40) + 3.2, -30) },
    { name: '鋭い凹凸の天井の通路', ...look(v9.x, v9.y, v9.z, 52, floorOf(52, 46, -40) + 2.2, 46) },
    { name: '竪穴（下の通路へ）', ...look(v7.x, v7.y, v7.z, -5, -48, -36) },
  ];
  for (const v of views) forced.push({ x: v.x, z: v.z, y: v.y });
  camY = views[0].y;
  console.log(`[cave] ready ${(performance.now() - t0) | 0} ms`);
  void ceilOf;

  return {
    id: 'cave', name: '水中洞窟', sub: 'ブルーホールの底から続く暗い洞窟', group, half: HALF - 3,
    floor, ceiling, rocks, solid: sdf,
    start: { x: views[0].x, z: views[0].z, yaw: views[0].yaw },
    views,
    // 洞窟の水は澄んでいる。外の光は入口だけ（太陽・空の光はほぼ 0）。浮遊物は描かない（ライトの無い所で白く光ってしまう）
    env: { sigma: [0.07, 0.035, 0.03], scatter: [0.0, 0.004, 0.009], turb: 0.006, sun: 0, hemi: 0.03, hemiColors: [0x203848, 0x101820], noSurface: true, particles: 0 },
    update: (t, _dt, cam) => {
      camY = cam.position.y;
      glowMat.uniforms.uT.value = t;
      cam.getWorldDirection(fwd);
      tmp.set(0.25, -0.3, 0).applyQuaternion(cam.quaternion);
      lamp.position.copy(cam.position).add(tmp);
      lamp.target.position.copy(cam.position).addScaledVector(fwd, 12);
      const depth = Math.max(0, -cam.position.y);
      const m = comp(depth, lamp.color, 1);
      lamp.intensity = 14 * m;
      const m2 = comp(depth, entry.color, 1);
      entry.color.multiply(new THREE.Color(0.5, 0.85, 1));
      entry.intensity = 140 * m2;
    },
  };
}
