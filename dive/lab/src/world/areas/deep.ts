// 深海（水深 650〜850 m の海底）。参照：深海探査機の写真（ガラパゴス海嶺の熱水噴出孔、深海底の海綿・ウミユリ）。
// 写真から読んだこと：
// ・光は全く届かない。探査機のライトが届く所だけが浮かび、その外は青黒い闇。ライトの中のマリンスノーが白い点に見える。
// ・海底は灰褐色の泥（細かい堆積物）で、なだらか。黒い玄武岩の塊が点在し、そこに海綿・ウミユリ・ヒトデがつく。
// ・熱水噴出孔のチムニーは、細い塔が束ねられたような形。赤錆色・橙・ピンク・緑灰が混じる凸凹の壁。根元は黒〜濃茶。
//   頂から煙（黒または白）が立ちのぼる。根元にはハオリムシなどが群がる。
// 水深の吸収は main の式が深さをそのまま掛けて真っ暗になるので、このエリアの材質は水深ぶんの減衰を外し（deepLight）、
// 手元はダイバーのライト（スポット＋小さな点光源）で照らす。空の光（hemi）は暗い藍の微かな明るさだけ。
import * as THREE from 'three';
import type { Area, AreaCtx, AreaView } from '../area';
import { fbm, fbm3, rng } from '../noise';
import { HeightGrid, boulderGeometry, deepLight, diverLight, scatterGLB, surfaceMaterial, terrainGeometry, type Placement } from '../blue-common';
import { mergeGeoms } from '../reef';
import { underwater } from '../../water/optics';
import { brittleStarGeometry, burrowGeometry, clamGeometry, gorgonianGeometry, hagfishGeometry, noduleGeometry, osedaxGeometry, seaPigGeometry, sleekCucumberGeometry, squatLobsterGeometry, tubeGeo, urchinGeometry, whaleSkeleton } from '../deep-fauna';

const SIZE = 160;
const VENT = { x: 8, z: 36 };
const WHALE = { x: 22, z: -34, yaw: 0.35 }; // 鯨骨（体長 12 m）
const OUTCROP = { x: -36, z: 26 }; // 海山の岩（海綿・ヤギ類・ウミユリが付く硬い底）

const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function height(x: number, z: number): number {
  let h = -690 - (z + 75) * 0.35; // 沖へ向かってゆるく下る
  // 深海底は細かい堆積物：ゆるい起伏と、生き物がつくる低い盛り上がり・くぼみだけ（岩のゴツゴツにしない）
  h += fbm(x * 0.02, z * 0.02, 4, 61) * 2.4 + fbm(x * 0.07, z * 0.07, 3, 62) * 0.35 + fbm(x * 0.45, z * 0.45, 2, 63) * 0.05;
  const mound = fbm(x * 0.9 + 40, z * 0.9, 2, 64); h += Math.max(0, mound - 0.1) * 0.12; // 巣穴の盛り土
  const oc = Math.hypot(x - OUTCROP.x, z - OUTCROP.z); h += Math.exp(-Math.pow(oc / 9, 2)) * 1.4;
  // 熱水の丘（玄武岩の台地）
  const d = Math.hypot(x - VENT.x, z - VENT.z);
  h += Math.exp(-Math.pow(d / 20, 2)) * 6.5 * (0.8 + 0.4 * fbm(x * 0.1, z * 0.1, 2, 70));
  return h;
}

/** チムニー：細い塔が数本束ねられた形。頂は欠けて凸凹。色は頂点色（根元＝黒〜濃茶、中＝赤錆・橙、上＝ピンク、ところどころ緑灰） */
function chimneyGeometry(cx: number, cy: number, cz: number, H: number, seed: number, grid: HeightGrid): THREE.BufferGeometry {
  const R = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = 3 + Math.floor(R() * 4);
  for (let s = 0; s < n; s++) {
    const a = R() * 6.283, off = s === 0 ? 0 : (0.4 + R() * 0.9) * (H * 0.09);
    const h = H * (s === 0 ? 1 : 0.35 + R() * 0.55);
    const rb = H * (0.045 + R() * 0.03), rt = rb * (0.35 + R() * 0.25);
    const g = new THREE.CylinderGeometry(rt, rb, h, 14, Math.max(10, Math.round(h * 5)), true);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const lean = (R() - 0.5) * 0.25, ph = R() * 6.28;
    const bx = cx + Math.cos(a) * off, bz = cz + Math.sin(a) * off;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
      const t = (ly + h / 2) / h; // 0 根元〜1 頂
      const ang = Math.atan2(lz, lx);
      let r = Math.hypot(lx, lz);
      const flare = 1 + 1.4 * Math.pow(1 - sstep(0, 0.22, t), 2);
      const nz = fbm3(Math.cos(ang) * 2.2 + s * 5, Math.sin(ang) * 2.2, ly * 1.3, 3, seed + s);
      const nz2 = fbm3(Math.cos(ang) * 7, Math.sin(ang) * 7, ly * 3.5, 2, seed + s + 9);
      const flange = 0.3 * Math.pow(Math.max(0, Math.sin(ly * 3.3 + nz * 6)), 3) * sstep(0.1, 0.4, t);
      const chan = 1 - 0.25 * Math.pow(Math.abs(Math.sin(ang * 5 + nz * 4)), 0.6);
      r *= flare * (1 + nz * 0.6 + nz2 * 0.35 + flange) * chan;
      // 頂は欠ける（上ほど凸凹）
      const broken = t > 0.9 ? (fbm3(lx * 6, ly * 2, lz * 6, 2, seed) * 0.5) * h * 0.08 * (t - 0.9) * 10 : 0;
      const sway = Math.sin(t * 3 + ph) * H * 0.012 + lean * t * t * h;
      const wx = bx + Math.cos(ang) * r + sway * Math.cos(ph), wz = bz + Math.sin(ang) * r + sway * Math.sin(ph);
      const wy = cy + t * h - 0.4 + broken;
      p.setXYZ(i, wx, wy, wz);
      // 色
      const patch = fbm3(wx * 0.9, wy * 0.9, wz * 0.9, 3, seed + 3);
      let cr = 0.16, cg = 0.12, cb = 0.1;
      const mid = sstep(0.1, 0.45, t), top = sstep(0.5, 0.95, t);
      cr += mid * 0.36 + top * 0.1; cg += mid * 0.2 + top * 0.12; cb += mid * 0.13 + top * 0.12;
      const gr = sstep(-0.05, 0.4, patch) * 0.85; // 緑灰の苔むし
      cr = cr * (1 - gr) + 0.26 * gr; cg = cg * (1 - gr) + 0.32 * gr; cb = cb * (1 - gr) + 0.27 * gr;
      const dk = 0.75 + 0.5 * nz2;
      col[i * 3] = cr * dk; col[i * 3 + 1] = cg * dk; col[i * 3 + 2] = cb * dk;
      if (t < 0.4 && wy - cy < 2.5) grid.stamp(wx, wy, wz);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(p.count).fill(1), 1));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeoms(parts);
}

// ---- 生き物の形（低ポリ。頂点色）
function tube(path: THREE.Curve<THREE.Vector3>, radius: number, seg: number, color: THREE.Color): THREE.BufferGeometry {
  const g = new THREE.TubeGeometry(path, seg, radius, 4, false);
  g.deleteAttribute('uv');
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function crinoidGeometry(): THREE.BufferGeometry {
  // 写真（NOAA_stalked_crinoid.jpg）：クリーム〜淡い黄褐色。太い節のある柄、先で約 10 本の腕が放射状に開き、各腕に細かい羽枝が並ぶ
  const parts: THREE.BufferGeometry[] = [];
  const cream = new THREE.Color(0.92, 0.8, 0.62);
  const stalk = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, 0.35, 0.03), new THREE.Vector3(0.05, 0.75, 0));
  parts.push(tube(stalk, 0.02, 8, cream));
  const top = new THREE.Vector3(0.05, 0.75, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const arm = new THREE.CubicBezierCurve3(top.clone(), top.clone().add(new THREE.Vector3(c * 0.1, 0.08, s * 0.1)), top.clone().add(new THREE.Vector3(c * 0.25, 0.14, s * 0.25)), top.clone().add(new THREE.Vector3(c * 0.34, 0.12, s * 0.34)));
    parts.push(tube(arm, 0.008, 7, cream));
    // 羽枝の帯（腕に沿う細長い板）
    const blade = new THREE.ConeGeometry(0.045, 0.3, 3, 1);
    blade.scale(1, 1, 0.25); blade.rotateZ(-Math.PI / 2); blade.translate(0.17, 0.0, 0);
    blade.rotateY(-a); blade.translate(top.x + c * 0.17, top.y + 0.12, top.z + s * 0.17);
    blade.deleteAttribute('uv');
    const bc = new Float32Array(blade.attributes.position.count * 3);
    for (let k = 0; k < bc.length; k += 3) { bc[k] = 0.95; bc[k + 1] = 0.85; bc[k + 2] = 0.68; }
    blade.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    blade.deleteAttribute('normal'); blade.computeVertexNormals();
    parts.push(blade.index ? blade.toNonIndexed() : blade);
  }
  return mergeGeoms(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
function spongeVaseGeometry(): THREE.BufferGeometry {
  // 深海のガラス海綿：細い柄から広がる杯（上が大きく開く）。内側が見える
  const prof: [number, number][] = [[0.02, 0], [0.035, 0.2], [0.08, 0.45], [0.15, 0.72], [0.19, 0.95], [0.2, 1.0], [0.17, 0.99], [0.13, 0.78], [0.07, 0.5], [0.03, 0.3], [0.012, 0.1]];
  const pts = prof.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 16);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const n = fbm3(p.getX(i) * 14, p.getY(i) * 7, p.getZ(i) * 14, 2, 5);
    const ang = Math.atan2(p.getZ(i), p.getX(i));
    const lip = 1 + 0.12 * Math.sin(ang * 5 + p.getY(i) * 3);
    p.setXYZ(i, p.getX(i) * (1 + n * 0.3) * lip, p.getY(i), p.getZ(i) * (1 + n * 0.3) * lip);
  }
  g.deleteAttribute('uv');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.7 + p.getY(i) * 0.3; c[i * 3] = 0.95 * k; c[i * 3 + 1] = 0.92 * k; c[i * 3 + 2] = 0.8 * k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
function lumpGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const n = fbm3(v.x * 4, v.y * 4, v.z * 4, 3, 8);
    v.multiplyScalar(1 + n * 0.5);
    v.y = Math.max(v.y, -0.15) * 0.8;
    p.setXYZ(i, v.x, v.y + 0.12, v.z);
  }
  g.deleteAttribute('uv');
  const c = new Float32Array(p.count * 3).fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
function starGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const disc = new THREE.SphereGeometry(0.045, 8, 4); disc.scale(1, 0.35, 1);
  parts.push(disc);
  for (let i = 0; i < 5; i++) {
    const arm = new THREE.ConeGeometry(0.035, 0.2, 6, 1); // 先が尖る
    arm.scale(1, 1, 0.4);
    arm.translate(0, 0.1, 0);
    arm.rotateZ(-Math.PI / 2);
    arm.rotateY((i / 5) * Math.PI * 2);
    parts.push(arm);
  }
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeoms(parts.map((p) => { const q = p.index ? p : p; return q; }));
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 3) { c[i] = 0.95; c[i + 1] = 0.45; c[i + 2] = 0.3; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
function cucumberGeometry(): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(0.035, 0.2, 4, 8);
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const n = fbm3(p.getX(i) * 30, p.getY(i) * 30, p.getZ(i) * 30, 2, 3);
    p.setXYZ(i, p.getX(i), p.getY(i) * (1 + n * 0.3) + 0.03, p.getZ(i) * (1 + n * 0.3));
  }
  g.deleteAttribute('uv');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { c[i * 3] = 0.85; c[i * 3 + 1] = 0.6; c[i * 3 + 2] = 0.6; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
function faunaMat(key: string, double = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: double ? THREE.DoubleSide : THREE.FrontSide });
  underwater(m, {}, key);
  return deepLight(m, key);
}

// ---- 光の中の粒（マリンスノー）と噴出孔の煙。足した光は、ライトの円錐の中と手元だけ見える。アルファは「距離」の書き込みを壊さない足し算
const ADD_BLEND = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
function lightedPoints(n: number, kind: 'snow' | 'smoke', box: number) {
  const base = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { base[i * 3] = Math.random(); base[i * 3 + 1] = Math.random(); base[i * 3 + 2] = Math.random(); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uTime: { value: 0 }, uBox: { value: box }, uSrc: { value: new THREE.Vector3(VENT.x, 0, VENT.z) }, uGain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform vec3 uCam, uDir, uSrc; uniform float uTime, uBox, uGain;
      varying float vLit; varying float vDist; varying float vSoft;
      void main() {
        ${kind === 'snow' ? `
        vec3 p = position * uBox;
        p.y -= uTime * (0.025 + aSeed * 0.03);
        p.x += sin(uTime * 0.2 + aSeed * 6.28) * 0.4; p.z += cos(uTime * 0.17 + aSeed * 9.0) * 0.4;
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 wp = uCam + p;
        float size = 0.012 + aSeed * 0.018;
        float soft = 0.0;` : `
        float age = fract(uTime * (0.05 + aSeed * 0.03) + aSeed * 7.0);
        float spread = 0.15 + age * 2.4;
        vec3 wp = uSrc + vec3((position.x - 0.5) * spread, age * 22.0, (position.z - 0.5) * spread);
        wp.x += sin(uTime * 0.3 + aSeed * 12.0) * age * 1.2;
        vec3 p = wp - uCam;
        float size = 0.5 + age * 2.2;
        float soft = 1.0;`}
        float d = length(p);
        vDist = d;
        float cone = smoothstep(0.86, 0.985, dot(p / max(d, 0.01), uDir)) * exp(-d * 0.1);
        vLit = ${kind === 'snow' ? '(cone * 0.5 + exp(-d * 1.2) * 0.07) * uGain' : '(0.05 + cone * 1.2 + exp(-d * 0.8) * 0.45) * uGain'};
        ${kind === 'smoke' ? 'vLit = vLit * 0.6 + (1.0 - age) * 0.5 * exp(-d * 0.05);' : ''}
        vSoft = soft;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(size * 760.0 / max(-mv.z, 0.2), ${kind === 'snow' ? '1.2, 2.6' : '2.0, 90.0'});
      }`,
    fragmentShader: /* glsl */ `
      varying float vLit; varying float vDist; varying float vSoft;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q) * 2.0;
        if (r > 1.0) discard;
        float a = mix(1.0 - r * r, (1.0 - r) * (1.0 - r), vSoft);
        vec3 col = ${kind === 'snow' ? 'vec3(0.7, 0.8, 0.9)' : 'vec3(0.75, 0.62, 0.5)'} * vLit * a;
        gl_FragColor = vec4(col, 0.0);
      }`,
    depthWrite: false, depthTest: true, transparent: true, ...ADD_BLEND,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

export function buildDeepArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const N = 321;
  const grid = new HeightGrid(SIZE, N, height);

  // 泥の海底。傾きの急な所だけ黒い岩
  const terr = new THREE.Mesh(terrainGeometry(grid, 0.6, 2), surfaceMaterial({
    key: 'deep-terr', deep: true, sandTex: 'coast_sand_01', sand: [0.36, 0.4, 0.38], rock: [0.3, 0.29, 0.27], top: [0.3, 0.3, 0.25],
    sandSlope: 0.85, topAmt: 0, strata: 0, ripple: 0.04,
  }));
  group.add(terr);

  // 玄武岩の塊。深海底の大半は泥で、硬い岩は丘（噴出孔）と海山の岩（OUTCROP）にだけ集まる
  const R = rng(404);
  const rocks: { x: number; z: number; r: number }[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const spots: { p: THREE.Vector3; n: THREE.Vector3; oc: boolean }[] = [];
  const starts = [{ x: -30, z: -40 }, { x: 0, z: 10 }, { x: -12, z: 18 }, { x: 40, z: -10 }, { x: 24, z: 22 }, { x: WHALE.x - 6, z: WHALE.z - 8 }];
  const addRock = (x: number, z: number, r: number, h: number, seed: number) => {
    if (Math.abs(x) > 72 || Math.abs(z) > 72) return;
    if (starts.some((s) => Math.hypot(s.x - x, s.z - z) < r + 3.5)) return;
    if (Math.hypot(x - WHALE.x, z - WHALE.z) < 11) return;
    if (rocks.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.95)) return;
    rocks.push({ x, z, r });
    parts.push(boulderGeometry(grid, x, grid.floor(x, z) - h * 0.15, z, r, h, seed, 1.3));
  };
  for (let i = 0; i < 60; i++) {
    const near = R() < 0.6;
    const a = R() * 6.283, d = near ? 4 + R() * 26 : R() * 70;
    const x = near ? VENT.x + Math.cos(a) * d : (R() - 0.5) * 140, z = near ? VENT.z + Math.sin(a) * d : (R() - 0.5) * 140;
    const big = R() < 0.2;
    addRock(x, z, big ? 1.4 + R() * 1.8 : 0.35 + R() * 0.7, big ? 0.8 + R() * 1.0 : 0.25 + R() * 0.4, 600 + i * 17);
  }
  for (let i = 0; i < 26; i++) { // 海山の岩（枕状溶岩の丸い塊が重なる）
    const a = R() * 6.283, d = R() * 9;
    addRock(OUTCROP.x + Math.cos(a) * d, OUTCROP.z + Math.sin(a) * d, 1.0 + R() * 2.2, 0.9 + R() * 1.6, 900 + i * 13);
  }
  const rockMat = surfaceMaterial({ key: 'deep-rock', deep: true, rock: [0.3, 0.3, 0.3], top: [0.34, 0.31, 0.26], sandSlope: -1, topAmt: 0.5, strata: 0, ripple: 0 });
  if (parts.length) {
    const rm = new THREE.Mesh(mergeGeoms(parts), rockMat);
    group.add(rm);
    const pos = rm.geometry.attributes.position, nrm = rm.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i += 3) if (nrm.getY(i) > 0.3) spots.push({ p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)), n: new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)), oc: Math.hypot(pos.getX(i) - OUTCROP.x, pos.getZ(i) - OUTCROP.z) < 16 });
  }

  // チムニーの群れ（丘の上）
  const chim: THREE.BufferGeometry[] = [];
  const chimTops: THREE.Vector3[] = [];
  const chimDefs = [
    { dx: 0, dz: 0, H: 9.5 }, { dx: -7, dz: 3, H: 5.5 }, { dx: 6, dz: -4, H: 6.5 }, { dx: 3, dz: 8, H: 4 }, { dx: -4, dz: -7, H: 4.5 },
    { dx: 12, dz: 4, H: 3.2 }, { dx: -13, dz: -2, H: 3 }, { dx: 9, dz: -11, H: 3.6 },
  ];
  chimDefs.forEach((c, i) => {
    const x = VENT.x + c.dx, z = VENT.z + c.dz;
    const y = grid.floor(x, z);
    chim.push(chimneyGeometry(x, y, z, c.H, 20 + i * 7, grid));
    chimTops.push(new THREE.Vector3(x, y + c.H, z));
    rocks.push({ x, z, r: 2 + c.H * 0.2 });
  });
  const chimMat = surfaceMaterial({ key: 'deep-chimney', deep: true, rock: [0.45, 0.55, 0.72], sandSlope: -1, topAmt: 0, strata: 0, ripple: 0 });
  chimMat.vertexColors = true;
  group.add(new THREE.Mesh(mergeGeoms(chim), chimMat));

  // 噴出孔まわりの赤錆色の斑点（濃茶の堆積）は頂点色で済ませ、煙と光を足す
  const snow = lightedPoints(ctx.mobile ? 500 : 1100, 'snow', 14);
  const smoke = lightedPoints(ctx.mobile ? 160 : 320, 'smoke', 1);
  (smoke.material as THREE.ShaderMaterial).uniforms.uSrc.value.copy(chimTops[0]).add(new THREE.Vector3(0, -0.4, 0));
  group.add(snow, smoke);
  const glow = new THREE.PointLight(0xff6a2a, 40, 16, 2);
  glow.position.copy(chimTops[0]).add(new THREE.Vector3(0, 0.5, 0));
  group.add(glow);
  // 2 本目の煙（白っぽい）
  const smoke2 = lightedPoints(ctx.mobile ? 100 : 200, 'smoke', 1);
  (smoke2.material as THREE.ShaderMaterial).uniforms.uSrc.value.copy(chimTops[2]).add(new THREE.Vector3(0, -0.3, 0));
  group.add(smoke2);

  // ---- 海底の生き物（インスタンス）。泥の上＝ナマコの群れ・クモヒトデ・ウミエラ・ウニ・エビ。硬い岩の上＝海綿・ウミユリ・ヤギ類
  const Rf = rng(808);
  const Y = new THREE.Vector3(0, 1, 0);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
  type Pt = { x: number; z: number } | null;
  const gauss = () => (Rf() + Rf() + Rf() - 1.5) * 0.9;
  const inBounds = (x: number, z: number) => Math.abs(x) < 70 && Math.abs(z) < 70;
  const placeAt = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, h: [number, number], pick: () => Pt | { p: THREE.Vector3; n: THREE.Vector3 }, tint: () => [number, number, number], o: { sink?: number; flat?: boolean } = {}) => {
    const tmp: { x: number; y: number; z: number; up: THREE.Vector3 }[] = [];
    for (let i = 0; i < count; i++) {
      const r = pick();
      if (!r) continue;
      if ('p' in r) tmp.push({ x: r.p.x, y: r.p.y, z: r.p.z, up: r.n.clone().lerp(Y, 0.4).normalize() });
      else tmp.push({ x: r.x, y: grid.floor(r.x, r.z), z: r.z, up: Y });
    }
    if (!tmp.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, tmp.length);
    geo.computeBoundingBox();
    const bb = geo.boundingBox!, bs = bb.getSize(new THREE.Vector3());
    const bh = Math.max(bs.x, bs.y, bs.z) || 1;
    tmp.forEach((t, i) => {
      const hh = h[0] + Rf() * (h[1] - h[0]), sc = hh / bh;
      Q.setFromUnitVectors(Y, t.up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Rf() * 6.28));
      S.set(sc * (0.85 + Rf() * 0.3), sc * (o.flat ? 0.8 + Rf() * 0.3 : 1), sc * (0.85 + Rf() * 0.3));
      P.set(t.x, t.y, t.z).addScaledVector(t.up, (o.sink ?? 0.02) - bb.min.y * sc);
      M.compose(P, Q, S);
      im.setMatrixAt(i, M);
      const c = tint(); C.setRGB(c[0], c[1], c[2]); im.setColorAt(i, C);
    });
    group.add(im);
    return im;
  };
  const jit = (b: [number, number, number], v = 0.18) => (): [number, number, number] => { const k = 1 - v + Rf() * v * 2; return [b[0] * k, b[1] * k, b[2] * k]; };
  const plain = (): Pt => { for (let k = 0; k < 6; k++) { const x = (Rf() - 0.5) * 140, z = (Rf() - 0.5) * 140; if (inBounds(x, z) && !rocks.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) return { x, z }; } return null; };
  const herdCenters = Array.from({ length: 22 }, () => ({ x: (Rf() - 0.5) * 130, z: (Rf() - 0.5) * 130, r: 2 + Rf() * 3.5 }));
  const herd = (list = herdCenters) => (): Pt => { const c = list[Math.floor(Rf() * list.length)]; const x = c.x + gauss() * c.r, z = c.z + gauss() * c.r; return inBounds(x, z) && !rocks.some((o) => Math.hypot(o.x - x, o.z - z) < o.r * 0.9) ? { x, z } : null; };
  const rockSpot = (oc: boolean | null, prob = 1) => () => { if (!spots.length || Rf() > prob) return null; for (let k = 0; k < 8; k++) { const s = spots[Math.floor(Rf() * spots.length)]; if (oc === null || s.oc === oc) return s; } return null; };
  const near = (cx: number, cz: number, rx: number, rz: number) => (): Pt => { const a = Rf() * 6.283, d = Math.sqrt(Rf()); return { x: cx + Math.cos(a) * d * rx, z: cz + Math.sin(a) * d * rz }; };
  const mob = ctx.mobile;
  // 泥の上
  placeAt(noduleGeometry(), faunaMat('deep-nod'), mob ? 100 : 250, [0.02, 0.05], plain, jit([1, 1, 1], 0.3), { flat: true });
  placeAt(burrowGeometry(), faunaMat('deep-bur', true), mob ? 100 : 240, [0.12, 0.3], plain, jit([1, 1, 1], 0.15), { flat: true, sink: -0.02 });
  placeAt(seaPigGeometry(), faunaMat('deep-pig'), mob ? 50 : 110, [0.12, 0.2], herd(), jit([1, 1, 1], 0.12));
  placeAt(sleekCucumberGeometry(), faunaMat('deep-cuc'), mob ? 40 : 90, [0.25, 0.5], plain, jit([1, 1, 1], 0.2));
  placeAt(brittleStarGeometry(), faunaMat('deep-bri', true), mob ? 60 : 160, [0.12, 0.28], herd(), jit([1, 0.95, 0.9], 0.2));
  placeAt(urchinGeometry(), faunaMat('deep-urc'), mob ? 30 : 70, [0.06, 0.12], plain, jit([1, 1, 1], 0.2));
  placeAt(squatLobsterGeometry(), faunaMat('deep-lob', true), mob ? 25 : 60, [0.14, 0.26], plain, jit([1, 1, 1], 0.15));
  // 硬い岩の上（岩の上面の点）。海山の岩は特に密
  placeAt(crinoidGeometry(), faunaMat('deep-crinoid', true), mob ? 120 : 300, [0.5, 1.1], rockSpot(true, 1), jit([1, 1, 1], 0.2));
  placeAt(crinoidGeometry(), faunaMat('deep-crinoid2', true), mob ? 40 : 100, [0.5, 1.0], rockSpot(false, 0.5), jit([1, 1, 1], 0.2));
  placeAt(spongeVaseGeometry(), faunaMat('deep-vase', true), mob ? 90 : 220, [0.25, 0.8], rockSpot(true, 1), jit([1, 1, 0.95], 0.1));
  placeAt(spongeVaseGeometry(), faunaMat('deep-vase2', true), mob ? 30 : 70, [0.2, 0.6], rockSpot(false, 0.5), jit([1, 1, 0.95], 0.1));
  const gorCols: [number, number, number][] = [[0.95, 0.5, 0.35], [0.95, 0.85, 0.75], [0.85, 0.4, 0.5]];
  gorCols.forEach((c, i) => placeAt(gorgonianGeometry(30 + i, c), faunaMat('deep-gor' + i, true), mob ? 20 : 45, [0.3, 0.8], rockSpot(null, 1), jit([1, 1, 1], 0.1)));
  const lumpCols: [number, number, number][] = [[1.0, 0.65, 0.45], [0.95, 0.9, 0.8], [0.9, 0.55, 0.65], [1.0, 0.85, 0.4]];
  placeAt(lumpGeometry(), faunaMat('deep-lump'), mob ? 70 : 160, [0.1, 0.35], rockSpot(null, 1), () => lumpCols[Math.floor(Rf() * 4)]);
  placeAt(starGeometry(), faunaMat('deep-star'), mob ? 50 : 120, [0.15, 0.3], rockSpot(null, 1), jit([1, 1, 1], 0.3));

  // 這い跡：ナマコ・ウニなどが泥に残す、浅いすじ（泥より少し暗い低い帯）
  {
    const trl: THREE.BufferGeometry[] = [];
    for (let i = 0; i < (mob ? 40 : 110); i++) {
      const p0 = plain(); if (!p0) continue;
      let a = Rf() * 6.283, x = p0.x, z = p0.z;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 14; k++) { pts.push(new THREE.Vector3(x, grid.floor(x, z) + 0.01, z)); a += (Rf() - 0.5) * 0.5; x += Math.cos(a) * 0.35; z += Math.sin(a) * 0.35; }
      trl.push(tubeGeo(pts, 0.012, 0.012, [0.12, 0.11, 0.09], 13, 4));
    }
    if (trl.length) { const tm = new THREE.Mesh(mergeGeoms(trl), faunaMat('deep-trail')); group.add(tm); }
  }

  // ---- 鯨骨生物群集：骨だけの段階（肉は食べ尽くされ、骨に Osedax と細菌マット）
  const whale = whaleSkeleton(WHALE.x, WHALE.z, (x, z) => grid.floor(x, z), WHALE.yaw);
  group.add(new THREE.Mesh(whale.geo, faunaMat('deep-bone')));
  for (const o of whale.obstacles) rocks.push(o);
  {
    // 硫化物で黒ずんだ堆積物＋白い細菌マットの斑（骨の周りの楕円。縁は泥の色に溶ける）
    const NR = 22, NA = 56, cy = Math.cos(WHALE.yaw), sy = Math.sin(WHALE.yaw);
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    for (let r = 0; r <= NR; r++) for (let a = 0; a < NA; a++) {
      const t = r / NR, th = (a / NA) * 6.283;
      const rim = 1 + fbm3(Math.cos(th) * 1.5, Math.sin(th) * 1.5, 3, 3, 88) * 0.5;
      const lx = Math.cos(th) * 6.5 * t * rim, lz = Math.sin(th) * 3.4 * t * rim;
      const x = WHALE.x + 1 + lx * cy - lz * sy, z = WHALE.z + lx * sy + lz * cy;
      pos.push(x, grid.floor(x, z) + 0.05, z);
      // 写真（Whalefall_hires.jpg）：骨の足元は黄色い細菌マットが泥の上に広がり、縁は急に暗い泥に変わる。マットには黒い穴・斑
      const blot = fbm3(x * 1.4, 1, z * 1.4, 3, 91), hole = fbm3(x * 5, 2, z * 5, 2, 92);
      const mat = sstep(0.3, 0.2, t + blot * 0.25); // 縁で急に切れる
      const dark = sstep(0.2, 0.4, hole) * 0.75;
      const my = [0.78, 0.78, 0.4], mud = [0.09, 0.08, 0.07];
      const cc = [0, 1, 2].map((q) => (mud[q] * (1 - mat) + my[q] * mat) * (1 - dark * mat * 0.8));
      col.push(cc[0], cc[1], cc[2]);
    }
    for (let r = 0; r < NR; r++) for (let a = 0; a < NA; a++) { const a2 = (a + 1) % NA, i0 = r * NA + a, i1 = r * NA + a2, i2 = (r + 1) * NA + a, i3 = (r + 1) * NA + a2; idx.push(i0, i2, i1, i1, i2, i3); }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    pg.setIndex(idx); pg.computeVertexNormals();
    const pm = faunaMat('deep-patch', true); (pm as THREE.MeshStandardMaterial).polygonOffset = true; (pm as THREE.MeshStandardMaterial).polygonOffsetFactor = -2;
    group.add(new THREE.Mesh(pg, pm));
  }
  // ホネクイハナムシ：骨の表面に斑状に密集
  const anch = (): { p: THREE.Vector3; n: THREE.Vector3 } | null => {
    for (let k = 0; k < 10; k++) { const a = whale.anchors[Math.floor(Rf() * whale.anchors.length)]; if (!a) return null; if (fbm3(a.p.x * 1.2, a.p.y * 1.2, a.p.z * 1.2, 2, 96) > -0.05) return a; }
    return null;
  };
  // 写真（Whalefall_hires.jpg）：骨の上に白い房（ホネクイハナムシに見える）がまばらに、赤褐色のトゲの丸い生き物（ウニ・イソギンチャク）、白い小さな貝、赤い小さなエビ・カニが少数。ナマコ・クモヒトデは写っていないので置かない。
  const wz = (): Pt => near(WHALE.x + 1, WHALE.z, 7, 4)();
  placeAt(osedaxGeometry(), faunaMat('deep-osedax', true), mob ? 250 : 650, [0.04, 0.08], anch, jit([1, 1, 1], 0.15), { sink: 0.005 });
  placeAt(clamGeometry(), faunaMat('deep-clam'), mob ? 25 : 60, [0.035, 0.06], () => near(WHALE.x + 1, WHALE.z, 6, 3)(), jit([1, 1, 1], 0.12), { flat: true });
  placeAt(squatLobsterGeometry(), faunaMat('deep-lob2', true), mob ? 6 : 14, [0.1, 0.16], wz, jit([1, 1, 1], 0.15));
  placeAt(urchinGeometry(), faunaMat('deep-urc2'), mob ? 20 : 45, [0.05, 0.09], anch, jit([0.85, 0.35, 0.3], 0.2));
  placeAt(urchinGeometry(), faunaMat('deep-urc3'), mob ? 10 : 20, [0.05, 0.09], wz, jit([0.85, 0.35, 0.3], 0.2));
  // ヌタウナギ（骨に群がる）
  for (let i = 0; i < 12; i++) {
    const a = whale.anchors[Math.floor(Rf() * whale.anchors.length)];
    const g = hagfishGeometry(300 + i); g.scale(0.7 + Rf() * 0.4, 0.8, 0.8); g.rotateY(Rf() * 6.28);
    g.translate(a.p.x, a.p.y + 0.02, a.p.z);
    group.add(new THREE.Mesh(g, faunaMat('deep-hag' + i, true)));
  }

  // ハオリムシ：噴出孔の根元に群れる（既存の GLB）
  const tubePl: Placement[] = [];
  for (let i = 0; i < 160; i++) {
    const c = chimDefs[Math.floor(Rf() * chimDefs.length)];
    const a = Rf() * 6.283, d = 0.9 + Rf() * (1.2 + c.H * 0.14);
    const x = VENT.x + c.dx + Math.cos(a) * d, z = VENT.z + c.dz + Math.sin(a) * d;
    tubePl.push({ p: new THREE.Vector3(x, grid.floor(x, z), z), up: new THREE.Vector3(Rf() * 0.3 - 0.15, 1, Rf() * 0.3 - 0.15).normalize(), h: 0.4 + Rf() * 0.6, yaw: Rf() * 6.28 });
  }
  const ready = scatterGLB(`${ctx.floraBase}tubeworm.glb`, null, tubePl, { deep: true, key: 'deep-tube' }).then((m) => { if (m) group.add(m); });

  // ダイバーのライト
  const lamp = diverLight(group, { spot: 110, point: 8, reach: 30, angle: 0.34, penumbra: 0.9 });
  lamp.point.distance = 9;
  const dirV = new THREE.Vector3();

  const fy = (x: number, z: number, up: number) => grid.floor(x, z) + up;
  const look = (name: string, x: number, z: number, up: number, tx: number, tz: number, pitch: number): AreaView => ({ name, x, y: fy(x, z, up), z, yaw: Math.atan2(tx - x, tz - z), pitch });
  const wc = Math.cos(WHALE.yaw), ws = Math.sin(WHALE.yaw);
  const wl = (lx: number, lz: number) => ({ x: WHALE.x + lx * wc - lz * ws, z: WHALE.z + lx * ws + lz * wc });
  const wFar = wl(0, -6.5), wMid = wl(1.5, 0), wNear = wl(1.5, -3.4);
  const hc = herdCenters[0];
  const views: AreaView[] = [
    { name: '泥の海底（ライトの中）', x: -30, y: fy(-30, -40, 2.2), z: -40, yaw: 0.25, pitch: -0.25 },
    look('鯨骨（遠景）', wFar.x, wFar.z, 3.2, wMid.x, wMid.z, -0.2),
    look('鯨骨（肋骨とホネクイハナムシ）', wNear.x, wNear.z, 1.5, wMid.x, wMid.z, -0.45),
    look('ナマコとクモヒトデの群れ', hc.x - 2.2, hc.z - 2.2, 1.3, hc.x, hc.z, -0.5),
    look('海山の岩（海綿・ウミユリ・ヤギ類）', OUTCROP.x + 7, OUTCROP.z - 7, 2.5, OUTCROP.x, OUTCROP.z, -0.1),
    look('熱水噴出孔のチムニー群', VENT.x - 2, VENT.z - 20, 4, VENT.x, VENT.z, 0.12),
  ];

  return {
    id: 'deep', name: '深海', sub: '大気圧潜水服が必要', group, half: 72,
    floor: (x, z) => grid.floor(x, z),
    rocks,
    start: { x: -30, z: -40, yaw: 0.25 },
    views,
    // 光はほぼ届かない：太陽 0、空の光は暗い藍の微かな明るさだけ。水の吸収は小さく（水深ぶんの減衰は材質側で外してある）
    env: { sigma: [0.012, 0.0045, 0.004], scatter: [0.01, 0.035, 0.1], turb: 0.0008, sun: 0, hemi: 0.3, hemiColors: [0x2a4a78, 0x10161e], noSurface: true, particles: 0.3 },
    ceiling: (x, z) => grid.floor(x, z) + 45,
    update(t, _dt, cam) {
      lamp.update(cam);
      dirV.set(0, 0, -1).applyQuaternion(cam.quaternion);
      for (const o of [snow, smoke, smoke2]) {
        const u = (o.material as THREE.ShaderMaterial).uniforms;
        u.uCam.value.copy(cam.position); u.uDir.value.copy(dirV); u.uTime.value = t;
      }
      glow.intensity = 36 + Math.sin(t * 3.1) * 5 + Math.sin(t * 7.3) * 3;
    },
    ready,
  };
}
