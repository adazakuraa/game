// 水中洞窟：セノーテ（天井の穴から差す光の柱、淡水と海水の境＝ハロクラインの揺らぎ、白い砂と崩落の岩）と、そこから続く暗い洞窟。
// 作り：通路の中心線からの距離で、床の高さ F と天井の高さ R を決める（通路の外は F＝R の岩）。天井は下向きの面として別に描く。
// 光：天井の岩が太陽の影を作るので、穴の下だけ直射が床に落ちる。光の柱は屈折した太陽の向きに傾けた半透明の筒で足す。
// 写真の観察（セノーテ）：穴の下は強い青緑の光、柱は端がぼけて筋が入る。奥は暗く、白い砂と石灰岩の肌色がほのかに見える。
import * as THREE from 'three';
import type { Area, AreaCtx } from '../area';
import { fbm, fbm3, rng } from '../noise';
import { heightMesh, mergeGeoms, stoneMaterial, skyDiscMaterial } from '../stone';
import { refractedSun } from '../../water/optics';

const SIZE = 160, SEG = 320, CELL = SIZE / SEG;
// 通路の節：x, z, 半幅 w, 床 Fc, 空間の高さ H
const NODES: [number, number, number, number, number][] = [
  [0, -45, 16, -24, 21], [14, -30, 8, -23.5, 8], [28, -10, 6.5, -24, 6.5], [33, 12, 7, -24.5, 5.5],
  [22, 32, 5, -25, 4.5], [4, 45, 5.5, -26, 5], [-18, 55, 6, -26, 4], [-40, 60, 15, -27, 10], [-60, 50, 3.5, -27, 3.5],
];
const HOLES = [{ x: 0, z: -45, r: 9.5 }, { x: -44, z: 63, r: 2.6 }];
const HALO = -16.8; // 淡水と海水の境の深さ

type Sample = { x: number; z: number; w: number; fc: number; h: number; node: number };
function buildPath(): Sample[] {
  const pts = NODES.map((n) => new THREE.Vector3(n[0], 0, n[1]));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const out: Sample[] = [];
  const total = 360;
  for (let i = 0; i <= total; i++) {
    const t = i / total, p = curve.getPoint(t);
    const f = t * (NODES.length - 1), k = Math.min(NODES.length - 2, Math.floor(f)), u = THREE.MathUtils.smoothstep(f - k, 0, 1);
    const a = NODES[k], b = NODES[k + 1];
    out.push({ x: p.x, z: p.z, w: a[2] + (b[2] - a[2]) * u, fc: a[3] + (b[3] - a[3]) * u, h: a[4] + (b[4] - a[4]) * u, node: f });
  }
  return out;
}

export function buildCaveArea(_ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const R = rng(777);
  const path = buildPath();
  const N = SEG + 1;
  const F = new Float32Array(N * N), RF = new Float32Array(N * N), E = new Float32Array(N * N), P = new Float32Array(N * N);
  const holeMask = (x: number, z: number) => {
    let m = 0;
    for (const h of HOLES) m = Math.max(m, 1 - THREE.MathUtils.smoothstep(Math.hypot(x - h.x, z - h.z), h.r - 0.5, h.r + 2));
    return m;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2;
    let best = 1e9, bi = 0;
    for (let k = 0; k < path.length; k++) {
      const d = Math.hypot(path[k].x - x, path[k].z - z);
      if (d < best) { best = d; bi = k; }
    }
    const s = path[bi];
    // 壁のでこぼこ（石灰岩の溶食）
    const d = best + fbm(x * 0.11, z * 0.11, 3, 2) * 2.6 + fbm(x * 0.5, z * 0.5, 2, 6) * 0.5;
    const e = d / s.w;
    const mid = s.fc + s.h * 0.45;
    // 崩落の岩の山（セノーテの真下）：穴の下に積もる
    let pile = 0;
    for (const h of HOLES) {
      const dd = Math.hypot(x - h.x, z - h.z);
      if (dd < 18) pile = Math.max(pile, (h.r > 5 ? 11 : 4) * Math.exp(-Math.pow(dd / (h.r * 0.95), 2)) * (0.55 + 0.9 * (1 - Math.abs(fbm(x * 0.28, z * 0.28, 3, 9)) * 2)));
    }
    let f: number, r: number;
    if (e >= 1) { f = mid; r = mid; }
    else {
      const sq = Math.sqrt(1 - e * e);
      f = mid - s.h * 0.45 * Math.pow(sq, 0.35) + fbm(x * 0.4, z * 0.4, 2, 4) * 0.35 * (1 - sq * 0.5);
      r = mid + s.h * 0.55 * Math.pow(sq, 0.5) + fbm(x * 0.7, z * 0.7, 3, 8) * 0.9 * sq;
    }
    f = Math.min(f + pile * (e < 1 ? 1 : 0), r);
    const hm = holeMask(x, z);
    if (e < 1.2) r = Math.max(r, THREE.MathUtils.lerp(r, 5.0, hm));
    F[j * N + i] = f; RF[j * N + i] = r; E[j * N + i] = e; P[j * N + i] = pile;
  }
  const bil = (A: Float32Array, x: number, z: number) => {
    const fi = (x + SIZE / 2) / CELL, fj = (z + SIZE / 2) / CELL;
    const i = Math.max(0, Math.min(N - 2, Math.floor(fi))), j = Math.max(0, Math.min(N - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    return A[j * N + i] * (1 - u) * (1 - v) + A[j * N + i + 1] * u * (1 - v) + A[(j + 1) * N + i] * (1 - u) * v + A[(j + 1) * N + i + 1] * u * v;
  };

  // ---- 床（白い砂と崩落の岩）
  const floorMat = stoneMaterial({ key: 'cave-floor', tint: [0.95, 0.92, 0.84], sandTint: [1.7, 1.65, 1.5], terrain: true, algae: 0.12, algaeColor: [0.3, 0.4, 0.2], coral: 0, barnacle: 0, dust: 0.3, scale: 0.4 });
  const floorMesh = new THREE.Mesh(heightMesh(SIZE, SEG, (x, z) => bil(F, x, z), (x, z) => Math.max(THREE.MathUtils.smoothstep(bil(E, x, z), 0.8, 1.0), THREE.MathUtils.smoothstep(bil(P, x, z), 0.8, 2.5))), floorMat);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // ---- 天井（下向きの面）
  const roofMat = stoneMaterial({ key: 'cave-roof', tint: [1.0, 0.95, 0.85], algae: 0.1, algaeColor: [0.3, 0.4, 0.2], coral: 0, barnacle: 0, dust: 0.0, scale: 0.35 });
  const roofGeo = heightMesh(SIZE, SEG, (x, z) => bil(RF, x, z), undefined, true);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.castShadow = roofMesh.receiveShadow = true;
  roofMat.shadowSide = THREE.DoubleSide;
  roofMat.side = THREE.DoubleSide;
  group.add(roofMesh);
  // 天井が影を作るので、床の影用に岩の塊（F＝R の所）は天井側だけ描けば足りる

  // ---- 鍾乳石・石筍・石柱
  const sp: THREE.BufferGeometry[] = [];
  const cone = (x: number, y: number, z: number, r: number, h: number, dir: 1 | -1, seed: number) => {
    const g = new THREE.CylinderGeometry(dir > 0 ? r : r * 0.03, dir > 0 ? r * 0.03 : r, h, 8, 5, true);
    g.deleteAttribute('uv');
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const k = 1 + fbm3(px * 5 + seed, py * 3, pz * 5, 2, seed) * 0.35;
      p.setXYZ(i, px * k + x, py + y + h / 2 * -dir * 0 + (dir > 0 ? -h / 2 : h / 2) * 0, pz * k + z);
    }
    g.translate(0, dir > 0 ? -h / 2 : h / 2, 0);
    const ng = g.toNonIndexed();
    ng.computeVertexNormals();
    // aRock 無し：頂点属性を合わせる
    ng.setIndex([...Array(ng.attributes.position.count).keys()]);
    return ng;
  };
  for (let i = 0; i < 700; i++) {
    const k = Math.floor(R() * path.length);
    const s = path[k];
    if (s.node < 1.3) continue;
    const a = R() * 6.28, d = Math.sqrt(R()) * s.w * 0.75;
    const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
    const e = bil(E, x, z);
    if (e > 0.9) continue;
    const roof = bil(RF, x, z), floor = bil(F, x, z);
    if (holeMask(x, z) > 0.01) continue;
    const big = R() < 0.15;
    const h = (big ? 1.2 : 0.25) + R() * (big ? 2.2 : 1.1), r = 0.05 + h * 0.07 * (0.7 + R() * 0.6);
    sp.push(cone(x, roof + 0.25, z, r, h, 1, i));
    if (R() < 0.35 && roof - floor > 3) {
      const h2 = 0.2 + R() * 0.9;
      sp.push(cone(x + (R() - 0.5) * 0.3, floor - 0.1, z + (R() - 0.5) * 0.3, 0.06 + h2 * 0.1, h2, -1, i + 999));
    }
    // 石柱（上と下がつながる）：ごくまれ
    if (R() < 0.04 && roof - floor < 8 && s.w > 4) {
      const hh = roof - floor + 0.4;
      const g = new THREE.CylinderGeometry(0.35, 0.45, hh, 10, 6, true);
      g.deleteAttribute('uv');
      const pp = g.attributes.position as THREE.BufferAttribute;
      for (let q = 0; q < pp.count; q++) {
        const px = pp.getX(q), py = pp.getY(q), pz = pp.getZ(q), c = 1 + fbm3(px * 4, py * 1.5, pz * 4, 2, 5) * 0.5 + 0.35 * Math.pow(Math.abs(py) / (hh / 2), 3);
        pp.setXYZ(q, px * c + x, py + floor + hh / 2 - 0.1, pz * c + z);
      }
      const ng = g.toNonIndexed(); ng.computeVertexNormals();
      ng.setIndex([...Array(ng.attributes.position.count).keys()]);
      sp.push(ng);
    }
  }
  for (const g of sp) if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  if (sp.length) {
    const sm = new THREE.Mesh(mergeGeoms(sp), stoneMaterial({ key: 'cave-spele', tint: [1.1, 1.05, 0.95], algae: 0, coral: 0, barnacle: 0, dust: 0, scale: 0.5 }));
    sm.castShadow = sm.receiveShadow = true;
    group.add(sm);
  }

  // ---- 穴から見える空（まぶしい青白い円盤。アルファに距離を書いて霧をかけない）
  const sky = skyDiscMaterial([0.7, 1.35, 1.7]);
  const refr = refractedSun();
  const beams = new THREE.Group();
  const beamMats: THREE.ShaderMaterial[] = [];
  for (const h of HOLES) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(h.r + 2, 40).rotateX(-Math.PI / 2), sky);
    disc.position.set(h.x, -0.05, h.z);
    group.add(disc);
    // 光の柱：穴の縁から床まで、屈折した太陽の向きに傾ける
    const fl = bil(F, h.x, h.z);
    const depth = -fl + 2;
    const g = new THREE.CylinderGeometry(h.r + 0.2, h.r + 0.2, depth, 40, 24, true);
    g.translate(0, -depth / 2, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); // 0 から -depth
      p.setX(i, p.getX(i) + (refr.x * y) / refr.y);
      p.setZ(i, p.getZ(i) + (refr.z * y) / refr.y);
    }
    const bm = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uI: { value: h.r > 5 ? 1 : 1.4 }, uDepth: { value: depth } },
      vertexShader: `varying vec3 vW; varying vec3 vN; varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vY = position.y; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW; varying vec3 vN; varying float vY; uniform float uT, uI, uDepth;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec3 v = normalize(cameraPosition - vW);
          float f = abs(dot(normalize(vN), v));
          float edge = pow(f, 1.4);
          float depth = -vY;
          float ang = atan(vN.z, vN.x);
          float streak = 0.55 + 0.6 * vn(vec2(ang * 7.0 + uT * 0.05, depth * 0.06 - uT * 0.02)) + 0.3 * vn(vec2(ang * 19.0, depth * 0.15 + uT * 0.04));
          float prof = exp(-depth * 0.045) * smoothstep(0.0, 2.5, depth) * (1.0 - smoothstep(uDepth - 5.0, uDepth, depth));
          vec3 col = vec3(0.35, 0.8, 1.0) * edge * streak * prof * uI * 0.42;
          gl_FragColor = vec4(col, 0.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    beamMats.push(bm);
    const m = new THREE.Mesh(g, bm);
    m.position.set(h.x, 0, h.z);
    m.renderOrder = 5;
    m.frustumCulled = false;
    beams.add(m);
  }
  group.add(beams);

  // ---- ハロクライン（淡水と海水の境）：揺らぐ薄い層を重ねる
  const haloMats: THREE.ShaderMaterial[] = [];
  for (let k = 0; k < 4; k++) {
    const hm = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: k } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW; uniform float uT, uK;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 p = vW.xz * 0.35 + uK * 11.0;
          float a = vn(p + vec2(uT * 0.05, 0.0)) * 0.6 + vn(p * 2.3 - uT * 0.04) * 0.3 + vn(p * 5.7 + uT * 0.08) * 0.1;
          // 層の中の筋（schlieren）：細長い揺らぎ
          float s = vn(vec2(vW.x * 1.6 + vW.z * 0.4 + uT * 0.1, vW.z * 0.15 + uK));
          float alpha = smoothstep(0.35, 0.8, a) * (0.5 + 0.7 * s);
          float dist = length(vW - cameraPosition);
          float fade = exp(-dist * 0.02);
          gl_FragColor = vec4(vec3(0.38, 0.62, 0.7) * alpha * 0.13 * fade, 0.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    haloMats.push(hm);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), hm);
    pl.position.y = HALO + (k - 1.5) * 0.28;
    pl.renderOrder = 4;
    pl.frustumCulled = false;
    group.add(pl);
  }

  // 魚の住みかと見どころ
  const rocks = [
    { x: 0, z: -42, r: 7 }, { x: -7, z: -50, r: 4 }, { x: 8, z: -38, r: 4 }, { x: 14, z: -30, r: 3 },
    { x: 33, z: 12, r: 3 }, { x: -40, z: 60, r: 5 },
  ];
  const views = [
    { name: 'セノーテの光の柱', x: -13, y: -19, z: -45, yaw: 1.57, pitch: 0.12 },
    { name: 'ハロクライン', x: -12, y: -15.3, z: -30, yaw: 2.46, pitch: -0.1 },
    { name: '洞窟の入口', x: 6, y: -20.5, z: -34, yaw: 0.8, pitch: -0.12 },
    { name: '鍾乳石の通路', x: 34, y: -21.5, z: 8, yaw: -0.5, pitch: 0.05 },
    { name: '奥の部屋の暗がり', x: -29, y: -24.5, z: 56, yaw: -1.22, pitch: 0.08 },
  ];
  return {
    id: 'cave', name: '水中洞窟', sub: 'セノーテから暗い洞窟へ', group, half: 75,
    floor: (x, z) => bil(F, x, z),
    ceiling: (x, z) => Math.min(0, bil(RF, x, z)),
    rocks,
    start: { x: -8, z: -40, yaw: 2.4 },
    views,
    env: { sigma: [0.2, 0.05, 0.04], scatter: [0.006, 0.06, 0.1], turb: 0.012, sun: 1.0, hemi: 1.0, hemiColors: [0x7fc8d8, 0x7a9aa0], noSurface: true, particles: 1.4 },
    update(t) {
      for (const m of beamMats) m.uniforms.uT.value = t;
      for (const m of haloMats) m.uniforms.uT.value = t;
    },
  };
}
