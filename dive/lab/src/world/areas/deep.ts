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

const SIZE = 160;
const VENT = { x: 8, z: 36 };

const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function height(x: number, z: number): number {
  let h = -690 - (z + 75) * 0.35; // 沖へ向かってゆるく下る
  h += fbm(x * 0.02, z * 0.02, 4, 61) * 3.2 + fbm(x * 0.09, z * 0.09, 3, 62) * 0.7 + fbm(x * 0.5, z * 0.5, 2, 63) * 0.08;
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
  const parts: THREE.BufferGeometry[] = [];
  const stalk = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, 0.35, 0.03), new THREE.Vector3(0.05, 0.75, 0));
  parts.push(tube(stalk, 0.012, 8, new THREE.Color(0.8, 0.75, 0.65)));
  const top = new THREE.Vector3(0.05, 0.75, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const arm = new THREE.CubicBezierCurve3(top.clone(), top.clone().add(new THREE.Vector3(c * 0.1, 0.1, s * 0.1)), top.clone().add(new THREE.Vector3(c * 0.22, 0.2, s * 0.22)), top.clone().add(new THREE.Vector3(c * 0.2, 0.34, s * 0.2)));
    parts.push(tube(arm, 0.007, 7, new THREE.Color(0.95, 0.55 + (i % 2) * 0.3, 0.35 + (i % 2) * 0.4)));
  }
  return mergeGeoms(parts);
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
        float size = 0.02 + aSeed * 0.03;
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
        float cone = smoothstep(0.7, 0.96, dot(p / max(d, 0.01), uDir)) * exp(-d * 0.07);
        vLit = (0.05 + cone * 1.2 + exp(-d * 0.8) * 0.45) * uGain;
        ${kind === 'smoke' ? 'vLit = vLit * 0.6 + (1.0 - age) * 0.5 * exp(-d * 0.05);' : ''}
        vSoft = soft;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(size * 760.0 / max(-mv.z, 0.2), ${kind === 'snow' ? '1.5, 4.0' : '2.0, 90.0'});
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
    key: 'deep-terr', deep: true, sandTex: 'coast_sand_01', sand: [0.6, 0.62, 0.68], rock: [0.26, 0.32, 0.42], top: [0.3, 0.3, 0.25],
    sandSlope: 0.3, topAmt: 0, strata: 0, ripple: 0.3,
  }));
  group.add(terr);

  // 玄武岩の塊（丘の周りと泥地に点在）
  const R = rng(404);
  const rocks: { x: number; z: number; r: number }[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const spots: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  const starts = [{ x: -30, z: -40 }, { x: 0, z: 10 }, { x: -12, z: 18 }, { x: 40, z: -10 }, { x: 24, z: 22 }];
  const addRock = (x: number, z: number, r: number, h: number, seed: number) => {
    if (Math.abs(x) > 72 || Math.abs(z) > 72) return;
    if (starts.some((s) => Math.hypot(s.x - x, s.z - z) < r + 3.5)) return;
    if (rocks.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.95)) return;
    rocks.push({ x, z, r });
    parts.push(boulderGeometry(grid, x, grid.floor(x, z) - h * 0.15, z, r, h, seed, 1.3));
  };
  for (let i = 0; i < 140; i++) {
    const near = R() < 0.55;
    const a = R() * 6.283, d = near ? 4 + R() * 28 : R() * 70;
    const x = near ? VENT.x + Math.cos(a) * d : (R() - 0.5) * 140, z = near ? VENT.z + Math.sin(a) * d : (R() - 0.5) * 140;
    const big = R() < 0.25;
    addRock(x, z, big ? 1.6 + R() * 2.2 : 0.4 + R() * 0.9, big ? 1.0 + R() * 1.4 : 0.3 + R() * 0.5, 600 + i * 17);
  }
  const rockMat = surfaceMaterial({ key: 'deep-rock', deep: true, rock: [0.26, 0.31, 0.4], top: [0.3, 0.32, 0.27], sandSlope: -1, topAmt: 0.35, strata: 0, ripple: 0 });
  if (parts.length) {
    const rm = new THREE.Mesh(mergeGeoms(parts), rockMat);
    group.add(rm);
    const pos = rm.geometry.attributes.position, nrm = rm.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i += 3) if (nrm.getY(i) > 0.4) spots.push({ p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)), n: new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)) });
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
  const snow = lightedPoints(ctx.mobile ? 2600 : 5200, 'snow', 18);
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

  // 海底の生き物（インスタンス）
  const Rf = rng(808);
  const Y = new THREE.Vector3(0, 1, 0);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
  const spread = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, h: [number, number], onRock: number, tint: (i: number) => [number, number, number], nearVent = 0.4) => {
    const im = new THREE.InstancedMesh(geo, mat, count);
    geo.computeBoundingBox();
    const bs = geo.boundingBox!.getSize(new THREE.Vector3());
    const bh = Math.max(bs.x, bs.y, bs.z) || 1;
    for (let i = 0; i < count; i++) {
      let up = Y.clone(), x: number, z: number, y: number;
      if (Rf() < onRock && spots.length) {
        const s = spots[Math.floor(Rf() * spots.length)];
        x = s.p.x; y = s.p.y; z = s.p.z; up = s.n.clone().lerp(Y, 0.5).normalize();
      } else {
        const a = Rf() * 6.283, d = Rf() < nearVent ? Rf() * 26 : Rf() * 85;
        x = Rf() < nearVent ? VENT.x + Math.cos(a) * d : (Rf() - 0.5) * 140;
        z = VENT.z + Math.sin(a) * d;
        if (Math.abs(x) > 72 || Math.abs(z) > 72) { x = (Rf() - 0.5) * 120; z = (Rf() - 0.5) * 120; }
        y = grid.floor(x, z);
      }
      const hh = h[0] + Rf() * (h[1] - h[0]), sc = hh / bh;
      Q.setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Rf() * 6.28));
      S.set(sc * (0.85 + Rf() * 0.3), sc, sc * (0.85 + Rf() * 0.3));
      P.set(x, y, z).addScaledVector(up, -0.03 - geo.boundingBox!.min.y * sc);
      M.compose(P, Q, S);
      im.setMatrixAt(i, M);
      const t = tint(i);
      C.setRGB(t[0], t[1], t[2]);
      im.setColorAt(i, C);
    }
    group.add(im);
    return im;
  };
  const jit = (b: [number, number, number], v = 0.18) => (): [number, number, number] => { const k = 1 - v + Rf() * v * 2; return [b[0] * k, b[1] * k, b[2] * k]; };
  const cr = jit([1, 1, 1], 0.2);
  spread(crinoidGeometry(), faunaMat('deep-crinoid', true), ctx.mobile ? 260 : 560, [0.6, 1.3], 0.5, cr);
  spread(spongeVaseGeometry(), faunaMat('deep-vase', true), ctx.mobile ? 170 : 380, [0.25, 0.8], 0.55, jit([1, 1, 0.95], 0.1));
  const lumpCols: [number, number, number][] = [[1.0, 0.65, 0.45], [0.95, 0.9, 0.8], [0.9, 0.55, 0.65], [1.0, 0.85, 0.4]];
  spread(lumpGeometry(), faunaMat('deep-lump'), ctx.mobile ? 160 : 340, [0.12, 0.45], 0.7, () => lumpCols[Math.floor(Rf() * 4)]);
  spread(starGeometry(), faunaMat('deep-star'), ctx.mobile ? 100 : 220, [0.15, 0.3], 0.2, jit([1, 1, 1], 0.3), 0.3);
  spread(cucumberGeometry(), faunaMat('deep-cuc'), ctx.mobile ? 40 : 90, [0.1, 0.22], 0, jit([1, 1, 1], 0.2), 0.2);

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
  const lamp = diverLight(group, { spot: 190, point: 16, reach: 80, angle: 0.85, penumbra: 1 });
  const dirV = new THREE.Vector3();

  const fy = (x: number, z: number, up: number) => grid.floor(x, z) + up;
  const views: AreaView[] = [
    { name: '泥の海底（ライトの中）', x: -30, y: fy(-30, -40, 2.2), z: -40, yaw: 0.25, pitch: -0.2 },
    { name: '熱水噴出孔のチムニー群', x: VENT.x - 2, y: fy(VENT.x - 2, VENT.z - 20, 4), z: VENT.z - 20, yaw: 0.1, pitch: 0.12 },
    { name: '主塔のすぐそば', x: VENT.x + 3, y: fy(VENT.x + 3, VENT.z - 7, 3.5), z: VENT.z - 7, yaw: -0.25, pitch: 0.28 },
    { name: '海綿とウミユリの岩場', x: 0, y: fy(0, 6, 1.6), z: 6, yaw: 0.9, pitch: -0.15 },
    { name: '斜面の暗がり', x: 38, y: fy(38, -14, 3), z: -14, yaw: 2.2, pitch: -0.1 },
  ];

  return {
    id: 'deep', name: '深海', sub: '大気圧潜水服が必要', group, half: 72,
    floor: (x, z) => grid.floor(x, z),
    rocks,
    start: { x: -30, z: -40, yaw: 0.25 },
    views,
    // 光はほぼ届かない：太陽 0、空の光は暗い藍の微かな明るさだけ。水の吸収は小さく（水深ぶんの減衰は材質側で外してある）
    env: { sigma: [0.012, 0.0045, 0.004], scatter: [0.01, 0.035, 0.1], turb: 0.0008, sun: 0, hemi: 0.3, hemiColors: [0x2a4a78, 0x10161e], noSurface: true, particles: 3 },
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
