// 川：日本の清流（山の川）の水中。瀬と淵が交互に続き、上流（+z）の端に滝壺がある。水深 0.5〜5 m。
// 実物の特徴（清流の水中写真の見どころ）：
// ・瀬は浅く（0.5〜1.5 m）、川底は丸い石（径 10〜50 cm）の敷き詰め。色は灰・茶・白・緑みの灰が混ざり、石の上面には茶〜オリーブの付着藻。石の間は暗い。
// ・淵は深く（3〜5 m）、底は細かい砂と落ち葉。水は青緑に深まる。岸に大きな岩・倒木。
// ・水面直下の浅い所では、水面のゆらぎが作る明るい網目（集光模様）が川底で踊る。瀬の水面は波立って白い泡の層になる。
// ・バイカモ（梅花藻）が流れに長くなびく。滝壺は泡の柱が立つ。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { OPTICS } from '../../water/optics';
import { fbm, rng } from '../noise';
import { HGrid, GLSL_NOISE, additiveMaterial, groundMesh, stoneField, type Stone } from '../shallow';
import { mergeGeoms, tex } from '../reef';
import type { Area, AreaCtx } from '../area';

const SIZE = 160;
type PP = [number, number, number, number]; // x, z, 半幅, 水深（下流 → 上流）
const PATH: PP[] = [
  [-12, -82, 12, 2.0], [-8, -58, 11, 1.1], [6, -38, 12, 3.8], [14, -14, 10, 1.3],
  [2, 8, 11, 4.6], [-12, 30, 10, 1.2], [-2, 50, 11, 3.2], [2, 63, 10, 5.0],
];
const FALL = { x: 2, z: 66.5, h: 6.5 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
type RD = { d: number; w: number; D: number; tx: number; tz: number; t: number };
const rdTmp: RD = { d: 0, w: 0, D: 0, tx: 0, tz: -1, t: 0 };
function riverDist(x: number, z: number, out: RD = rdTmp): RD {
  let best = 1e9;
  for (let i = 0; i < PATH.length - 1; i++) {
    const [ax, az, aw, aD] = PATH[i], [bx, bz, bw, bD] = PATH[i + 1];
    const dx = bx - ax, dz = bz - az;
    const u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - (ax + dx * u), z - (az + dz * u));
    if (d < best) {
      best = d; out.d = d; out.w = lerp(aw, bw, u); out.D = lerp(aD, bD, u); out.t = (i + u) / (PATH.length - 1);
      const L = Math.hypot(dx, dz); out.tx = -dx / L; out.tz = -dz / L; // 下流向き
    }
  }
  return out;
}
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** 川底の高さ（石を除く） */
function bed(x: number, z: number): number {
  const r = riverDist(x, z);
  let h: number;
  if (r.d < r.w) h = -r.D * Math.pow(1 - (r.d / r.w) ** 2, 0.7);
  else h = lerp(0, 2.4, sm(r.w, r.w + 3, r.d)) + Math.max(0, r.d - r.w - 3) * 0.32;
  // 川底のうねり（瀬は石で細かく、淵はなだらか）
  const riff = 1 - sm(1.4, 3.4, r.D);
  h += fbm(x * 0.25, z * 0.25, 3, 4) * (0.12 + 0.18 * riff) * (r.d < r.w ? 1 : 0.6);
  h += fbm(x * 0.9, z * 0.9, 2, 8) * 0.07 * riff;
  // 滝の崖
  const cliff = FALL.h * clamp((z - 62) / 5, 0, 1);
  if (cliff <= 0) return h;
  return Math.max(h, cliff - 0.2 - fbm(x * 0.4, z * 0.4, 2, 2) * 0.4);
}

export function buildRiverArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(5326);
  const grid = new HGrid(SIZE, 481, bed);

  // ---- 石（丸い大きな岩・玉石）。位置は川の筋から決め、床の格子へ天辺を書き込む
  const stones: Stone[] = [];
  const rocks: Area['rocks'] = [];
  const tintFor = (): [number, number, number] => {
    const k = R();
    const b = 0.5 + R() * 0.4;
    if (k < 0.4) return [b, b, b * 0.97]; // 灰
    if (k < 0.65) return [b * 1.1, b * 0.92, b * 0.75]; // 茶
    if (k < 0.8) return [b * 0.85, b * 0.95, b * 0.8]; // 緑みの灰
    if (k < 0.92) return [b * 1.15, b * 1.12, b * 1.05]; // 白い石英
    return [b * 0.65, b * 0.58, b * 0.55]; // 暗い玄武岩
  };
  const put = (x: number, z: number, rad: number, flat: number, big: boolean) => {
    const g = grid.at(x, z);
    if (g > 1.5) return;
    const sy = rad * flat;
    const s: Stone = { x, y: g + sy * 0.28, z, sx: rad * (0.9 + R() * 0.3), sy, sz: rad * (0.9 + R() * 0.3), rot: R() * 6.28, tint: tintFor(), seed: Math.floor(R() * 1e4) };
    stones.push(s);
    grid.dome(s.x, s.y, s.z, s.sx * 0.95, s.sy * 1.02, s.sz * 0.95);
    if (big && rad > 1.0) rocks.push({ x, z, r: rad * 1.6 });
  };
  // 大きな岩：岸に沿って多く、瀬の頭と淵の縁にも
  for (let i = 0, n = 0; i < 4000 && n < 105; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    const r = riverDist(x, z);
    const edge = Math.abs(r.d - r.w);
    const near = Math.exp(-(edge * edge) / 40);
    const riff = 1 - sm(1.4, 3.4, r.D);
    if (R() > near * (0.35 + 0.65 * riff) + 0.02) continue;
    if (r.d < r.w * 0.45 && R() < 0.8) continue; // 流心は少なく
    const rad = 0.6 + Math.pow(R(), 2.2) * 1.9;
    put(x, z, rad, 0.62 + R() * 0.25, true);
    n++;
  }
  // 滝壺の崖の下の岩
  for (let i = 0; i < 22; i++) put(FALL.x + (R() - 0.5) * 20, 59 + R() * 4, 0.9 + R() * 1.6, 0.8, true);
  // 玉石（瀬を中心に）
  for (let i = 0, n = 0; i < 12000 && n < (ctx.mobile ? 700 : 1500); i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    const r = riverDist(x, z);
    if (r.d > r.w + 5) continue;
    const riff = 1 - sm(1.4, 3.6, r.D);
    if (R() > riff * 0.9 + 0.03) continue;
    put(x, z, 0.16 + Math.pow(R(), 2) * 0.35, 0.55 + R() * 0.2, false);
    n++;
  }

  // ---- 川底の地形
  const riffOf = (x: number, z: number) => { const r = riverDist(x, z); return 1 - sm(1.3, 3.4, r.D); };
  const ground = groundMesh({
    size: SIZE, seg: 480,
    height: (x, z) => bed(x, z),
    attr: (x, z, y) => [riffOf(x, z), 0, sm(-0.7, 0.5, y), clamp(riverDist(x, z).d / 40, 0, 1)],
    key: 'river-ground',
    uniforms: { uT: { value: 0 } },
    head: /* glsl */ `
      vec3 stoneCol(vec2 id, float k) {
        float h = h21(id + 3.1);
        vec3 c = mix(vec3(0.42, 0.42, 0.40), vec3(0.58, 0.42, 0.28), smoothstep(0.2, 0.45, h));
        c = mix(c, vec3(0.36, 0.40, 0.33), smoothstep(0.5, 0.65, h));
        c = mix(c, vec3(0.68, 0.67, 0.62), smoothstep(0.74, 0.8, h));
        c = mix(c, vec3(0.20, 0.19, 0.19), smoothstep(0.9, 0.94, h));
        return c * (0.45 + 0.9 * h21(id + 9.9)) * k;
      }
    `,
    color: /* glsl */ `
      vec2 wp = vWPos.xz;
      float riff = vW.x, bnk = vW.z;
      float pix = length(fwidth(wp));
      vec2 bump = vec2(0.0);
      // 玉石（セル 0.5 m）と砂利（セル 0.15 m）
      vec2 wq = wp + (vec2(fb(wp * 2.3), fb(wp * 2.3 + 7.0)) - 0.5) * 0.16; // 石の輪郭を崩す
      Stn A = stones(wq / 0.3);
      Stn B = stones(wq / 0.09 + 20.0);
      float lodA = 1.0 - smoothstep(0.03, 0.1, pix);
      float lodB = 1.0 - smoothstep(0.01, 0.03, pix);
      float HA = sqrt(max(0.0, 1.0 - A.f1 * A.f1 * 0.7));
      float HB = sqrt(max(0.0, 1.0 - B.f1 * B.f1 * 0.7));
      // 付着藻：石の色に茶〜オリーブをまだらに
      float film = smoothstep(0.35, 0.75, fb(wp * 0.7 + 3.0));
      vec3 cA = stoneCol(A.id, 1.0);
      cA = mix(cA, cA * vec3(0.82, 0.8, 0.55), film * 0.45);
      cA *= (0.4 + 0.6 * mix(0.6, 1.0, HA)) * mix(0.15, 1.0, smoothstep(0.0, 0.35, A.edge)); // 石の間は暗い
      cA *= 0.85 + 0.3 * fb(wp * 9.0);
      vec3 cB = stoneCol(B.id, 1.0);
      cB = mix(cB, cB * vec3(0.8, 0.84, 0.55), film * 0.5);
      cB *= (0.5 + 0.5 * HB) * mix(0.4, 1.0, smoothstep(0.0, 0.4, B.edge));
      // 砂（淵）：灰褐色の細かい砂。流れの向きに筋
      vec3 sandC = vec3(0.50, 0.46, 0.37) * (0.8 + 0.4 * fb(wp * 1.3)) * (0.94 + 0.06 * sin(wp.x * 23.0 + fb(wp * 0.8) * 9.0));
      float silt = smoothstep(2.8, 5.0, -vWPos.y); // 淵の底は泥が積もって暗い緑褐色
      sandC = mix(sandC, vec3(0.22, 0.20, 0.13), silt * 0.7);
      // 砂利は淵にもまばらに
      float gravelW = smoothstep(0.5, 0.75, fb(wp * 0.35 + 11.0)) * (1.0 - riff) * 0.8 + riff * 0.55;
      vec3 base = mix(sandC, cB * lodB + vec3(0.33) * (1.0 - lodB) * cB, gravelW * smoothstep(0.1, 0.35, B.edge + 0.15));
      float cobW = riff * smoothstep(0.1, 0.4, riff + (fb(wp * 0.5 + 40.0) - 0.4));
      base = mix(base, cA * lodA + (1.0 - lodA) * cA * 0.8, cobW * step(0.02, A.edge + 0.0 * lodA) * 0.97 + 0.0);
      // 岸：湿った土と苔
      vec3 soil = vec3(0.17, 0.13, 0.08) * (0.7 + 0.6 * fb(wp * 3.0));
      vec3 moss = vec3(0.11, 0.2, 0.06) * (0.6 + 0.8 * fb(wp * 6.0));
      soil = mix(soil, moss, smoothstep(-0.2, 0.7, vWPos.y));
      base = mix(base, soil, smoothstep(0.2, 0.9, bnk) * 0.9);
      diffuseColor.rgb *= base * vec3(1.05, 0.98, 0.9);
      // 凹凸の傾き：玉石の丸み・砂利の丸み・砂紋
      vec2 gA = -A.d / (max(HA, 0.35) * A.rr * A.rr) * 0.30 / 0.3;
      vec2 gB = -B.d / (max(HB, 0.35) * B.rr * B.rr) * 0.30 / 0.09;
      bump = gA * cobW * lodA * 0.5 + gB * gravelW * lodB * 0.09;
    `,
  });
  group.add(ground);

  // ---- 石の群れ
  const stoneGrp = stoneField(stones, { det: 3, key: 'river-stone', algae: 0.8, rough: tex('rock_boulder_cracked', true), normal: tex('rock_boulder_cracked_r', false), scale: 0.35 });
  group.add(stoneGrp);

  // ---- 水草：バイカモ（長くなびく緑）と付着藻のふさ
  const grass = buildWeed(grid, R, ctx.mobile);
  group.add(grass);

  // ---- 落ち葉（淵の底）
  group.add(buildLeaves(grid, R));

  // ---- 倒木
  const log = buildLog(grid);
  group.add(log.mesh);
  rocks.push(...log.rocks);

  // ---- 瀬の白波（水面の下の泡の層）・滝壺の泡
  const foam = buildFoam();
  group.add(foam.mesh);
  const plunge = buildPlunge();
  group.add(plunge.obj);

  // 魚の住みかを追加：淵の岸
  rocks.push({ x: 6, z: -38, r: 4 }, { x: 2, z: 8, r: 5 });

  const start = { x: 12, z: -26, yaw: 0.05 };
  return {
    id: 'river', name: '川', sub: '瀬と淵。流れに逆らって上流の滝へ', group, half: 75,
    floor: (x, z) => grid.at(x, z),
    rocks,
    start,
    views: [
      { name: '瀬の川底（浅い・玉石）', x: 14, y: -0.65, z: -26, yaw: 0.05, pitch: -0.28 },
      { name: '淵（深い青緑）', x: 8, y: -2.4, z: -12, yaw: -0.4, pitch: -0.12 },
      { name: '倒木と岸の岩', x: 2, y: -2.0, z: -52, yaw: 0.55, pitch: -0.15 },
      { name: 'バイカモの流れ', x: -10, y: -0.7, z: 22, yaw: 0.1, pitch: -0.12 },
      { name: '滝壺', x: 2, y: -2.5, z: 48, yaw: 0.0, pitch: 0.12 },
    ],
    env: {
      // 清流：赤は水そのものが吸収、緑〜青はよく通り、わずかに茶（腐植）。見通しは 15〜20 m
      sigma: [0.22, 0.07, 0.12],
      scatter: [0.03, 0.2, 0.13],
      turb: 0.02,
      sun: 1.7,
      hemi: 1.0,
      hemiColors: [0xd4e8e0, 0x5a5440],
      particles: 1.3,
    },
    grass,
    push: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)),
    update: (t) => {
      foam.u.uT.value = t; plunge.u.uT.value = t; weedU.uT.value = t;
    },
  };
}

// ---------------------------------------------------------------- バイカモ
const weedU = { uT: { value: 0 } };
const flowerSpots: [number, number][] = [];
function buildWeed(grid: HGrid, R: () => number, mobile: boolean): THREE.Mesh {
  const SEG = 9;
  const pos: number[] = [], nor: number[] = [], root: number[] = [], info: number[] = [], dir: number[] = [], idx: number[] = [];
  const clumps = mobile ? 220 : 480;
  let n = 0;
  for (let guard = 0; n < clumps && guard < 20000; guard++) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140;
    const r = riverDist(x, z);
    if (r.d > r.w * 0.9) continue;
    const y = grid.at(x, z);
    const depth = -y;
    if (depth < 0.45 || depth > 3.2) continue;
    const riff = 1 - sm(1.4, 3.4, r.D);
    // 群落：瀬のまだら。バイカモは流れのある浅い所
    const patch = sm(0.45, 0.7, fbm(x * 0.09, z * 0.09, 2, 31) * 0.5 + 0.5);
    if (R() > 0.12 + patch * (0.5 + riff)) continue;
    n++;
    const kind = R() < 0.72 ? 0 : 1;
    if (kind === 0 && depth < 2.2) for (let q = 0; q < 6; q++) flowerSpots.push([x + (R() - 0.5) * 1.2, z + (R() - 0.5) * 1.2]); // 0 バイカモ 1 付着藻・カワモズク風
    const ns = kind === 0 ? 30 + Math.floor(R() * 24) : 14 + Math.floor(R() * 10);
    for (let s = 0; s < ns; s++) {
      const a = R() * 6.283, sp = R() * 0.22;
      const rx = x + Math.cos(a) * sp, rz = z + Math.sin(a) * sp;
      const ry = grid.at(rx, rz);
      const L = kind === 0 ? Math.min(Math.max(0.45, depth * (0.5 + R() * 0.55)), 2.6) : 0.25 + R() * 0.35;
      const W = kind === 0 ? 0.005 + R() * 0.006 : 0.006 + R() * 0.005;
      const wa = R() * 3.14, ph = R() * 6.28;
      const base = pos.length / 3;
      for (let k = 0; k <= SEG; k++) {
        const t = k / SEG;
        const w = W * (kind === 0 ? (0.6 + Math.sin(t * 3.14) * 0.6) * (1 - t * 0.5) : 1 - t * 0.7);
        for (const side of [-1, 1]) {
          pos.push(Math.cos(wa) * w * side, 0, Math.sin(wa) * w * side);
          nor.push(-Math.sin(wa), 0.3, Math.cos(wa));
          root.push(rx, ry, rz);
          info.push(t, L, ph, kind);
          dir.push(r.tx, r.tz);
        }
      }
      for (let k = 0; k < SEG; k++) { const a0 = base + k * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -2, 0), 120);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide });
  underwater(mat, {
    uniforms: weedU,
    vertexHead: /* glsl */ `
      attribute vec3 aRoot; attribute vec4 aInfo; attribute vec2 aDir; uniform float uT;
      varying float vT; varying float vK; varying float vPh;
    `,
    vertexBegin: /* glsl */ `
      float t_ = aInfo.x, L_ = aInfo.y, ph_ = aInfo.z;
      float lean = aInfo.w < 0.5 ? 0.85 : 0.55;
      vec2 fl = aDir;
      vec2 pr = vec2(-fl.y, fl.x);
      // 根元は立ち、先ほど下流へなびく。流れで波打つ（進行波）
      float wave = sin(uT * 2.3 - t_ * 5.0 + ph_) * 0.1 * t_ * t_ * L_ + sin(uT * 1.1 + ph_ * 2.0) * 0.05 * t_ * L_;
      float along = lean * pow(t_, 1.4) * L_ + 0.06 * sin(uT * 1.7 + t_ * 3.0 + ph_) * t_ * L_;
      float up = t_ * L_ * (1.0 - 0.55 * lean * t_);
      vec3 transformed = position + aRoot + vec3(fl.x * along + pr.x * wave, up, fl.y * along + pr.y * wave);
      vT = t_; vK = aInfo.w; vPh = ph_;
    `,
    fragmentHead: `varying float vT; varying float vK; varying float vPh;`,
  }, 'river-weed');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      vec3 c = mix(vec3(0.12, 0.27, 0.07), vec3(0.4, 0.68, 0.2), vT);
      c = mix(c, vec3(0.38, 0.52, 0.22), smoothstep(0.7, 1.0, vT) * 0.5);
      vec3 al = mix(vec3(0.13, 0.12, 0.04), vec3(0.22, 0.2, 0.07), vT);
      c = mix(c, al, step(0.5, vK));
      c *= 0.8 + 0.4 * fract(vPh * 3.7);
      diffuseColor.rgb *= c;
      totalEmissiveRadiance += c * 0.06 * vT;
    `);
  };
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  // 水面に咲く白い小花（バイカモの特徴。水面の直下に並べ、下から白い点々に見える）
  const fg = new THREE.CircleGeometry(0.03, 6);
  fg.rotateX(Math.PI / 2);
  const fm = new THREE.MeshBasicMaterial({ color: 0xf4f2e4, side: THREE.DoubleSide });
  const fi = new THREE.InstancedMesh(fg, fm, Math.max(1, flowerSpots.length));
  const m4 = new THREE.Matrix4();
  flowerSpots.forEach(([x, z], i) => { m4.makeTranslation(x, -0.05 - R() * 0.02, z); fi.setMatrixAt(i, m4); });
  fi.frustumCulled = false;
  m.add(fi);
  return m;
}

// ---------------------------------------------------------------- 落ち葉
function buildLeaves(grid: HGrid, R: () => number): THREE.InstancedMesh {
  const N = 700;
  const g = new THREE.CircleGeometry(0.07, 8);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, 0.5);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
  underwater(mat, {}, 'river-leaf');
  const im = new THREE.InstancedMesh(g, mat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let n = 0;
  for (let guard = 0; n < N && guard < 60000; guard++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    const r = riverDist(x, z);
    if (r.d > r.w + 2) continue;
    const y = grid.at(x, z);
    if (y > -0.3) continue;
    const pool = sm(1.8, 3.8, r.D);
    if (R() > 0.15 + pool * 0.85) continue;
    e.set((R() - 0.5) * 0.4, R() * 6.28, (R() - 0.5) * 0.4);
    q.setFromEuler(e);
    const s = 0.7 + R() * 1.1;
    m4.compose(new THREE.Vector3(x, y + 0.025, z), q, new THREE.Vector3(s, 1, s));
    im.setMatrixAt(n, m4);
    const b = 0.35 + R() * 0.3;
    im.setColorAt(n, col.setRGB(b * 0.8, b * 0.55, b * 0.22));
    n++;
  }
  im.count = n;
  im.frustumCulled = false;
  return im;
}

// ---------------------------------------------------------------- 倒木
function buildLog(grid: HGrid): { mesh: THREE.Mesh; rocks: Area['rocks'] } {
  const parts: THREE.BufferGeometry[] = [];
  const cyl = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seed: number) => {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r1, r0, len, 10, Math.max(4, Math.round(len * 3)), false);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const th = Math.atan2(z, x);
      const k = 1 + fbm(th * 1.3 + seed, y * 0.8, 2, seed) * 0.28 + Math.sin(th * 7 + y * 2) * 0.03;
      p.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0));
    // CylinderGeometry は y 軸方向。a→b へ向ける
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    void m;
    g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    parts.push(g);
  };
  const ax = 24, az = -30, bx = 8, bz = -47;
  const A = new THREE.Vector3(ax, grid.at(ax, az) + 0.28, az), B = new THREE.Vector3(bx, grid.at(bx, bz) + 0.2, bz);
  cyl(A, B, 0.46, 0.2, 3);
  const dir = B.clone().sub(A).normalize();
  // 枝
  for (let i = 0; i < 6; i++) {
    const t = 0.25 + i * 0.12;
    const P = A.clone().lerp(B, t);
    const side = i % 2 ? 1 : -1;
    const bd = new THREE.Vector3(-dir.z * side, 0.55, dir.x * side).normalize();
    const Q = P.clone().addScaledVector(bd, 1.6 + (i % 3) * 0.7);
    cyl(P, Q, 0.1, 0.03, 10 + i);
  }
  // 根元の根の張り出し
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4;
    const Q = A.clone().add(new THREE.Vector3(Math.cos(a) * 1.4, -0.1, Math.sin(a) * 1.4));
    Q.y = grid.at(Q.x, Q.z) + 0.12;
    cyl(A.clone().add(new THREE.Vector3(0, 0.1, 0)), Q, 0.2, 0.06, 20 + i);
  }
  const geo = mergeGeoms(parts);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  underwater(mat, {
    vertexHead: `varying vec3 vNW; varying vec2 vUV;`,
    vertexBegin: `#include <begin_vertex>\n vNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz); vUV = uv;`,
    fragmentHead: `varying vec3 vNW; varying vec2 vUV;\n${GLSL_NOISE}`,
  }, 'river-log');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      float groove = 0.5 + 0.5 * sin(vUV.x * 6.283 * 9.0 + fb(vec2(vUV.x * 12.0, vWPos.y * 0.6 + vWPos.x * 0.3)) * 5.0);
      vec3 bark = mix(vec3(0.10, 0.075, 0.05), vec3(0.28, 0.20, 0.13), groove * (0.6 + 0.4 * fb(vWPos.xz * 6.0)));
      float film = smoothstep(0.35, 0.7, fb(vWPos.xz * 1.1 + 5.0) + vNW.y * 0.25);
      bark = mix(bark, vec3(0.2, 0.22, 0.08), film * 0.65);
      diffuseColor.rgb *= bark * 1.2;
    `);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  const mid = A.clone().lerp(B, 0.5);
  void grid;
  return { mesh, rocks: [{ x: mid.x, z: mid.z, r: 5 }] };
}

// ---------------------------------------------------------------- 瀬の白波（水面の直下の泡の層）
function buildFoam(): { mesh: THREE.Mesh; u: { uT: { value: number } } } {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, 160, 160);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const w = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = riverDist(x, z);
    const inside = 1 - sm(r.w * 0.85, r.w * 1.0, r.d);
    const riff = 1 - sm(1.3, 3.0, r.D);
    w[i * 3] = inside * riff; w[i * 3 + 1] = r.tx; w[i * 3 + 2] = r.tz;
    p.setY(i, -0.07);
  }
  g.setAttribute('aF', new THREE.BufferAttribute(w, 3));
  const u = { uT: { value: 0 } };
  const mat = additiveMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 aF; varying vec3 vF; varying vec3 vP; void main(){ vF = aF; vP = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uT; varying vec3 vF; varying vec3 vP;
      ${GLSL_NOISE}
      void main(){
        vec2 fl = vF.yz; vec2 pr = vec2(-fl.y, fl.x);
        vec2 q = vec2(dot(vP.xz, fl) - uT * 0.9, dot(vP.xz, pr));
        float n = fb(vec2(q.x * 0.8, q.y * 2.6)) * fb(vec2(q.x * 2.0 + 9.0, q.y * 5.0 + 3.0) + uT * 0.3);
        float a = smoothstep(0.12, 0.38, n) * vF.x;
        float d = distance(vP, cameraPosition);
        a *= 0.5 * exp(-d * 0.04);
        gl_FragColor = vec4(vec3(0.75, 0.9, 0.9) * a, a);
      }
    `,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, u };
}

// ---------------------------------------------------------------- 滝（白い水のカーテン）と滝壺の泡
function buildPlunge(): { obj: THREE.Group; u: { uT: { value: number } } } {
  const obj = new THREE.Group();
  const u = { uT: { value: 0 } };
  // 泡：滝壺の底から立ち上り、水面で散る
  const N = 5000;
  const pos = new Float32Array(N * 3), ph = new Float32Array(N);
  const R = rng(77);
  for (let i = 0; i < N; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * 6.5;
    pos[i * 3] = FALL.x + Math.cos(a) * d; pos[i * 3 + 1] = -R() * 5; pos[i * 3 + 2] = 62.4 - Math.abs(Math.sin(a)) * d * 0.7 + 0.5;
    ph[i] = R();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(FALL.x, -2, 60), 20);
  const mat = additiveMaterial({
    uniforms: { ...u, uPx: { value: 70 } },
    vertexShader: /* glsl */ `
      attribute float aPh; uniform float uT; varying float vA;
      void main(){
        vec3 p = position;
        float rise = fract(aPh + uT * (0.12 + 0.12 * fract(aPh * 7.0)));
        float depth0 = -position.y;
        p.y = -depth0 * (1.0 - rise) * 1.0;
        p.x += sin(uT * 2.0 + aPh * 40.0) * 0.12; p.z += cos(uT * 1.7 + aPh * 33.0) * 0.12;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float size = 0.045 + 0.05 * fract(aPh * 13.0);
        gl_PointSize = clamp(size * 900.0 / max(0.5, -mv.z), 1.0, 14.0);
        vA = (0.35 + 0.5 * fract(aPh * 5.0)) * smoothstep(0.0, 0.1, rise) * (1.0 - smoothstep(0.7, 1.0, rise) * 0.0);
        vA *= smoothstep(0.0, 1.0, 1.0 - length(position.xz - vec2(${FALL.x.toFixed(1)}, 63.0)) / 7.5);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
        gl_FragColor = vec4(vec3(0.7, 0.9, 0.95) * 0.6, vA * (1.0 - d * 1.6) * 0.8); }
    `,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  obj.add(pts);
  // 水面から上の水のカーテン（スネルの窓から白く見える）
  const sheet = new THREE.PlaneGeometry(12, FALL.h + 0.4, 1, 1);
  const sm2 = additiveMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uT; varying vec2 vU;
      ${GLSL_NOISE}
      void main(){ float s = fb(vec2(vU.x * 40.0, vU.y * 3.0 + uT * 2.5)) ; float edge = smoothstep(0.0, 0.2, vU.x) * smoothstep(1.0, 0.8, vU.x);
        float a = (0.35 + 0.65 * s) * edge * 0.9; gl_FragColor = vec4(vec3(0.95, 1.0, 1.0) * a, a); }
    `,
  });
  const sheetM = new THREE.Mesh(sheet, sm2);
  sheetM.position.set(FALL.x, FALL.h / 2 + 0.15, 65.8);
  obj.add(sheetM);
  return { obj, u };
}
void OPTICS;
