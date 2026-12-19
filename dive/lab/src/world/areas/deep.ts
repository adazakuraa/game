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
import { HeightGrid, boulderGeometry, deepLight, diverLight, surfaceMaterial, terrainGeometry } from '../blue-common';
import { mergeGeoms } from '../reef';
import { underwater } from '../../water/optics';
import { ventTower, tubewormClump, ventAnemoneGeometry } from '../deep-vent';
import { brisingidGeometry, glassSpongeGeometry, grenadierGeometry, clamGeometry, gorgonianBushGeometry, gorgonianGeometry, hagfishGeometry, osedaxGeometry, seaPigGeometry, seaStarGeometry, squatLobsterGeometry, crabGeometry, isopodGeometry, sharkGeometry, tubeGeo, urchinGeometry, whaleSkeleton } from '../deep-fauna';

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
function faunaMat(key: string, double = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: double ? THREE.DoubleSide : THREE.FrontSide });
  underwater(m, {}, key);
  return deepLight(m, key);
}

/** 骨の材質：頂点色（クリーム＋灰のしみ）の上に、世界座標の細かい穴・黒い斑・ざらつきを重ねる（写真 Meg_bitten_cetacean_vertebra：多孔質でざらざら） */
function boneMat(key: string) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  underwater(m, {
    fragmentHead: /* glsl */ `
      float bh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float bn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(bh3(i), bh3(i+vec3(1,0,0)), f.x), mix(bh3(i+vec3(0,1,0)), bh3(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(bh3(i+vec3(0,0,1)), bh3(i+vec3(1,0,1)), f.x), mix(bh3(i+vec3(0,1,1)), bh3(i+vec3(1,1,1)), f.x), f.y), f.z); }`,
  }, key);
  deepLight(m, key);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      #include <map_fragment>
      {
        float pit = smoothstep(0.80, 0.9, bn3(vWPos * 55.0));          // 小さなくぼみ（黒い点）
        float pit2 = smoothstep(0.84, 0.92, bn3(vWPos * 21.0 + 5.0));  // やや大きなくぼみ
        float rough = 0.82 + 0.3 * bn3(vWPos * 130.0);                 // ざらつき
        float blotch = smoothstep(0.62, 0.8, bn3(vWPos * 4.0 + 9.0));   // 黒い斑
        diffuseColor.rgb *= rough * (1.0 - 0.7 * pit) * (1.0 - 0.55 * pit2) * (1.0 - 0.5 * blotch);
      }`);
  };
  return m;
}

// ---- 光の中の粒（マリンスノー）と噴出孔の煙。足した光は、ライトの円錐の中と手元だけ見える。アルファは「距離」の書き込みを壊さない足し算
const ADD_BLEND = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } as const;
// 重要：画面の後処理は、アルファに入れた「距離（m÷1000）」で水の霧をかける。何も描かれていない所のアルファは 1（＝1000 m）で、
// そこに足し算で描いた煙や粒は霧で完全に消されていた（煙が見えなかった本当の原因）。アルファは Min で「手前の距離」を書き、煙が霧で消えないようにする。
function lightedSnow(n: number, box: number) {
  const base = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { base[i * 3] = Math.random(); base[i * 3 + 1] = Math.random(); base[i * 3 + 2] = Math.random(); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uTime: { value: 0 }, uBox: { value: box } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform vec3 uCam, uDir; uniform float uTime, uBox;
      varying float vLit; varying float vDist;
      void main() {
        vec3 p = position * uBox;
        p.y -= uTime * (0.025 + aSeed * 0.03);
        p.x += sin(uTime * 0.2 + aSeed * 6.28) * 0.4; p.z += cos(uTime * 0.17 + aSeed * 9.0) * 0.4;
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 wp = uCam + p;
        float size = 0.012 + aSeed * 0.018;
        float d = length(p);
        float cone = smoothstep(0.86, 0.985, dot(p / max(d, 0.01), uDir)) * exp(-d * 0.1);
        vLit = cone * 0.5 + exp(-d * 1.2) * 0.07; vDist = d;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(size * 760.0 / max(-mv.z, 0.2), 1.2, 2.6);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLit; varying float vDist;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q) * 2.0;
        if (r > 1.0) discard;
        gl_FragColor = vec4(vec3(0.7, 0.8, 0.9) * vLit * (1.0 - r * r), vDist / 1000.0);
      }`,
    depthWrite: false, depthTest: true, transparent: true, ...ADD_BLEND,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

/**
 * 噴出孔の煙（黒煙：black smoker）。すべての噴出するチムニーの頂から、途切れない 1 本の柱。
 * 以前の版は「ふわっとした灰色のガス」（足し算の丸いぼかし粒）で、写真の黒煙とは違った。今は：
 *  ・粒（ビルボード）は不透明で、縁は雑音で凸凹の「塊」。球のように奥行きを持たせて（gl_FragDepth）塊同士が食い込み、カリフラワー状の輪郭になる。
 *  ・色は黒（鉄硫化物の微粒子）が基調。ライトの当たる面だけ灰〜青灰に見え、影・塊の谷は黒。上へ行くほど希釈されて灰色が増す。
 *  ・ライトがなくても、空の微かな明かり（上向きの面だけ暗い青灰）で塊の凹凸が読める。後ろのチムニーを隠す（不透明）。
 *  ・噴出直後は細く（幅 20〜30 cm）、上へ乱流で太る。1 本の中の粒は高さ方向に等間隔（層化）で、必ず重なるので途切れない。上端は縮んで消える。
 * 写真（Sully / High Rise / Brothers / Main Endeavour / Atlantic）の計測は ref-deep/NOTES.md の「黒煙」節。
 * 画面の後処理は、アルファに入れた「距離（m÷1000）」で水の霧をかける。不透明に描けば、アルファはそのまま距離になり、霧で消えない。
 */
function ventSmoke(srcs: THREE.Vector3[], perCol: number, colH: number) {
  const n = srcs.length * perCol;
  const pos = new Float32Array(n * 3), aA = new Float32Array(n * 3);
  let k = 0;
  srcs.forEach((s, ci) => {
    for (let i = 0; i < perCol; i++, k++) {
      pos[k * 3] = s.x; pos[k * 3 + 1] = s.y; pos[k * 3 + 2] = s.z;
      aA[k * 3] = (i + 0.5) / perCol;   // 位相（等間隔）
      aA[k * 3 + 1] = Math.abs(Math.sin((k + 1) * 12.9898 + ci * 78.233) * 43758.5453) % 1; // 乱数
      aA[k * 3 + 2] = ci;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aA', new THREE.BufferAttribute(aA, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(VENT.x, 0, VENT.z), 1e5);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uTime: { value: 0 }, uH: { value: colH } },
    vertexShader: /* glsl */ `
      attribute vec3 aA; uniform vec3 uCam, uDir; uniform float uTime, uH;
      varying float vAge, vSeed, vLamp, vSize, vVz, vFade, vDist;
      void main() {
        float rate = 0.065 + fract(aA.z * 0.37) * 0.012;
        float age = fract(aA.x + uTime * rate);              // 0=穴 → 1=上端
        float h = pow(age, 1.12) * uH;
        float rc = 0.06 + 0.1 * pow(h, 0.85);                // 柱の半径：噴口で約 6 cm、上へ乱流で太る
        vec2 j = vec2(fract(aA.y * 91.7) - 0.5, fract(aA.y * 37.3 + 0.31) - 0.5) * 2.0;
        float jl = length(j); if (jl > 1.0) j /= jl;
        vec3 wp = position + vec3(j.x * rc * 0.85, h, j.y * rc * 0.85);
        wp.x += sin(uTime * 0.25 + aA.z * 2.0 + age * 2.5) * age * age * 1.5;
        wp.z += cos(uTime * 0.21 + aA.z * 3.0 + age * 2.2) * age * age * 1.1;
        vec3 p = wp - uCam;
        float d = length(p);
        float size = 0.5 * rc + 0.06;                         // 塊の半径（m）
        float cone = smoothstep(0.8, 0.985, dot(p / max(d, 0.01), uDir)) * exp(-d * 0.06);
        vLamp = cone + exp(-d * 0.45) * 0.3;
        vAge = age; vSeed = aA.y; vSize = size; vDist = d;
        // 上端は縮んで消える／噴口の直後は小さく／カメラのすぐ前の大きな塊は消す
        float fade = (1.0 - smoothstep(0.86, 1.0, age)) * smoothstep(0.0, 0.025, age) * smoothstep(0.3, 1.6, d);
        vFade = fade;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        vVz = mv.z;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(2.0 * size * 1000.0 / max(-mv.z, 0.2), 2.0, 420.0);
        if (fade < 0.02) gl_PointSize = 0.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform mat4 projectionMatrix;
      varying float vAge, vSeed, vLamp, vSize, vVz, vFade, vDist;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p){ return vn(p) * 0.55 + vn(p * 2.13 + 7.0) * 0.3 + vn(p * 4.4 + 3.0) * 0.15; }
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float ca = cos(vSeed * 6.283), sa = sin(vSeed * 6.283);
        vec2 qr = mat2(ca, -sa, sa, ca) * q;
        float tt = uTime * 0.12;
        float n = fb(qr * 1.7 + vSeed * 31.0 + vec2(tt, -tt * 0.7) * (0.6 + vAge));
        float r = length(q);
        float shrink = smoothstep(0.86, 1.0, vAge) * 1.1 + (1.0 - vFade) * 0.9;
        float edge = r + (n - 0.5) * 0.7 - 0.66 + shrink;
        if (edge > 0.0) discard;                                // 縁は雑音で凸凹（くっきり）
        float hgt = sqrt(max(0.0, 1.0 - r * r)) * 0.75 + (n - 0.5) * 0.7 - shrink * 0.5; // 塊の盛り上がり
        float dx = dFdx(q.x), dy = dFdy(q.y);
        vec3 N = normalize(vec3(-dFdx(hgt) / max(abs(dx), 1e-5) * sign(dx), dFdy(hgt) / max(abs(dy), 1e-5) * sign(dy), 1.0));
        float diffuse = max(N.z, 0.0);
        float dil = smoothstep(0.04, 0.9, vAge);                // 希釈：黒 → 灰
        float albedo = mix(0.05, 0.5, dil);
        vec3 lampC = vec3(0.62, 0.68, 0.78);
        vec3 ambC = vec3(0.03, 0.04, 0.06) * (0.4 + 0.6 * N.y) * (0.5 + 0.8 * dil);   // 空の微かな明かり：上向きの面だけ青灰
        float lamp = vLamp * (0.15 + 0.85 * diffuse) * 0.07;
        vec3 col = lampC * lamp * albedo + ambC + vec3(0.004, 0.005, 0.007);
        col *= 0.25 + 1.1 * smoothstep(0.15, 0.75, n) * smoothstep(-0.2, 0.5, hgt); // 塊の谷は暗い
        float bulge = max(hgt, 0.0) * vSize;
        gl_FragColor = vec4(col, (vDist - bulge) / 1000.0);
        float zv = vVz + bulge;                                  // 視点側へ盛り上げた奥行き
        float ndc = (projectionMatrix[2][2] * zv + projectionMatrix[3][2]) / (-zv);
        gl_FragDepth = clamp(ndc * 0.5 + 0.5, 0.0, 1.0);
      }`,
    depthWrite: true, depthTest: true, transparent: false,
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
    key: 'deep-terr', deep: true, sandTex: 'coast_sand_01', sand: [0.17, 0.22, 0.26], rock: [0.3, 0.3, 0.28], top: [0.3, 0.3, 0.25],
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
    if (Math.hypot(x - VENT.x, z - VENT.z) < 14) return; // チムニー群の中は塔と瓦礫に任せる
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
  const rockMat = surfaceMaterial({ key: 'deep-rock', deep: true, rock: [0.26, 0.29, 0.29], top: [0.42, 0.42, 0.36], sandSlope: -1, topAmt: 0.55, strata: 0, ripple: 0 });
  if (parts.length) {
    const rm = new THREE.Mesh(mergeGeoms(parts), rockMat);
    group.add(rm);
    const pos = rm.geometry.attributes.position, nrm = rm.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i += 3) if (nrm.getY(i) > 0.3) spots.push({ p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)), n: new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)), oc: Math.hypot(pos.getX(i) - OUTCROP.x, pos.getZ(i) - OUTCROP.z) < 16 });
  }

  // 熱水噴出孔：太い塔（NOAA の写真）・錆橙の細い尖塔（Rainbow）・崩れた瓦礫。LOD は塔ごと（近い＝高精細＋ハオリムシ、中＝低ポリ、遠＝低ポリの塔だけ）
  // life：'heavy'＝ハオリムシ・イソギンチャクが一面（NOAA の写真）、'light'＝ごく少量、省略＝何も付かない裸の硫化物の塔（Brothers・Atlantic の写真：暗灰〜錆橙の塔だけで煙が立つ）
  type TowerDef = { dx: number; dz: number; H: number; rb: number; kind: 'fat' | 'spire' | 'talus'; seed: number; life?: 'heavy' | 'light' };
  const towerDefs: TowerDef[] = [
    { dx: 0, dz: 0, H: 6.5, rb: 1.0, kind: 'fat', seed: 11, life: 'heavy' }, { dx: -6.5, dz: 3, H: 4.2, rb: 0.8, kind: 'fat', seed: 12, life: 'light' }, { dx: 7, dz: -3, H: 3.4, rb: 0.7, kind: 'fat', seed: 13, life: 'heavy' },
    { dx: 3, dz: 7.5, H: 5.2, rb: 0.3, kind: 'spire', seed: 14 }, { dx: 4.4, dz: 8.6, H: 3.6, rb: 0.24, kind: 'spire', seed: 15 }, { dx: 2, dz: 9.2, H: 2.6, rb: 0.2, kind: 'spire', seed: 16 }, { dx: 5.6, dz: 6.6, H: 4.2, rb: 0.26, kind: 'spire', seed: 17 },
    { dx: -3, dz: -7, H: 2.4, rb: 0.6, kind: 'fat', seed: 18 }, { dx: 11, dz: 3, H: 1.2, rb: 1.1, kind: 'talus', seed: 19 }, { dx: -11, dz: -2, H: 1.4, rb: 1.2, kind: 'talus', seed: 20 },
    { dx: 3.5, dz: -9, H: 1.0, rb: 0.9, kind: 'talus', seed: 21, life: 'light' }, { dx: -8, dz: 8, H: 0.9, rb: 0.8, kind: 'talus', seed: 22 }, { dx: 8.5, dz: -8, H: 1.2, rb: 1.0, kind: 'talus', seed: 23 },
    // 裸の塔を足す（付着のない塔が多数派）
    { dx: -10, dz: 7, H: 3.0, rb: 0.65, kind: 'fat', seed: 24 }, { dx: 12, dz: -7, H: 2.6, rb: 0.6, kind: 'fat', seed: 25 }, { dx: -1.5, dz: 12, H: 3.4, rb: 0.22, kind: 'spire', seed: 26 }, { dx: 9.5, dz: 8.5, H: 2.2, rb: 0.2, kind: 'spire', seed: 27 },
  ];
  const towers: { def: TowerDef; x: number; z: number; y: number; tw: ReturnType<typeof ventTower>; lo: ReturnType<typeof ventTower>; lod: THREE.LOD; hiG: THREE.Group; loG: THREE.Group }[] = [];
  const chimTops: THREE.Vector3[] = [];
  const ventMat = faunaMat('deep-vent');
  for (const d of towerDefs) {
    const x = VENT.x + d.dx, z = VENT.z + d.dz, y = grid.floor(x, z) - 0.25;
    const tw = ventTower(0, 0, 0, d.H, d.rb, d.seed, d.kind, 1), lo = ventTower(0, 0, 0, d.H, d.rb, d.seed, d.kind, 0);
    // 衝突用：低い所の点を床の格子へ
    for (const s of tw.surf) if (s.t < 0.45) grid.stamp(s.p.x + x, s.p.y + y, s.p.z + z);
    const lod = new THREE.LOD();
    const hiG = new THREE.Group(), loG = new THREE.Group();
    hiG.add(new THREE.Mesh(tw.geo, ventMat)); loG.add(new THREE.Mesh(lo.geo, ventMat));
    lod.addLevel(hiG, 0); lod.addLevel(loG, ctx.mobile ? 22 : 34); lod.addLevel(new THREE.Group(), 110);
    lod.position.set(x, y, z);
    group.add(lod);
    towers.push({ def: d, x, y, z, tw, lo, lod, hiG, loG });
    if (d.kind === 'fat' || d.kind === 'spire') { chimTops.push(tw.top.clone().add(new THREE.Vector3(x, y, z))); rocks.push({ x, z, r: 1.2 + d.rb * 1.4 }); }
    else rocks.push({ x, z, r: d.rb * 1.4 });
  }
  
  // 光の中の粒（マリンスノー）と煙（噴出するチムニー＝fat・spire のすべての頂から）
  const snow = lightedSnow(ctx.mobile ? 500 : 1100, 14);
  const smoke = ventSmoke(chimTops.map((t) => t.clone().add(new THREE.Vector3(0, -0.15, 0))), ctx.mobile ? 80 : 130, 13);
  group.add(snow, smoke);

  const anemoneGeo = ventAnemoneGeometry();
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
  const herd = (list = herdCenters) => (): Pt => { const c = Rf() < 0.3 ? list[0] : list[Math.floor(Rf() * list.length)]; const x = c.x + gauss() * c.r, z = c.z + gauss() * c.r; return inBounds(x, z) && !rocks.some((o) => Math.hypot(o.x - x, o.z - z) < o.r * 0.9) ? { x, z } : null; };
  const rockSpot = (oc: boolean | null, prob = 1) => () => { if (!spots.length || Rf() > prob) return null; for (let k = 0; k < 8; k++) { const s = spots[Math.floor(Rf() * spots.length)]; if (oc === null || s.oc === oc) return s; } return null; };
  const near = (cx: number, cz: number, rx: number, rz: number) => (): Pt => { const a = Rf() * 6.283, d = Math.sqrt(Rf()); return { x: cx + Math.cos(a) * d * rx, z: cz + Math.sin(a) * d * rz }; };
  const mob = ctx.mobile;
  // 泥の上：根拠のある物だけ。ブタナマコ（Scotoplanes の写真）、ヒトデ（Nymphaster の写真）。クモヒトデ・エビ・カニ・ウニ・マンガン塊・巣穴・細いナマコ・ウミエラ・海綿は、深海底の写真で確認できていないので置かない。
  placeAt(seaPigGeometry(), faunaMat('deep-pig'), mob ? 50 : 110, [0.12, 0.2], herd(), jit([0.6, 0.57, 0.7], 0.12));
  placeAt(seaStarGeometry(), faunaMat('deep-star'), mob ? 14 : 30, [0.2, 0.32], plain, jit([0.7, 0.62, 0.55], 0.1), { flat: true, sink: -0.01 });
  // 海底の粒：以前はマンガン塊（黒い小塊）を一画に撒いていたが、ライトに白い粒の散らばりに見え「地面の粒」と不評だったので全廃（2026-12-19）。
  // 硬い岩の上（岩の上面の点）。ウミユリ（NOAA stalked crinoid）、ヤギ類（Sea fans の写真）
  placeAt(crinoidGeometry(), faunaMat('deep-crinoid', true), mob ? 50 : 110, [0.5, 1.0], rockSpot(true, 1), jit([1, 1, 1], 0.15));
  placeAt(crinoidGeometry(), faunaMat('deep-crinoid2', true), mob ? 10 : 25, [0.5, 1.0], rockSpot(false, 0.5), jit([1, 1, 1], 0.15));
  for (let i = 0; i < 3; i++) placeAt(gorgonianBushGeometry(40 + i), faunaMat('deep-gb' + i, true), mob ? 5 : 10, [0.4, 1.0], rockSpot(true, 1), jit([1, 1, 1], 0.1));
  placeAt(gorgonianGeometry(33, [0.92, 0.78, 0.3]), faunaMat('deep-gt', true), mob ? 25 : 60, [0.2, 0.5], rockSpot(true, 1), jit([1, 1, 1], 0.1));
  placeAt(gorgonianGeometry(34, [0.92, 0.78, 0.3]), faunaMat('deep-gt2', true), mob ? 8 : 20, [0.2, 0.5], rockSpot(false, 0.5), jit([1, 1, 1], 0.1));

  // 写真（Brisingid_Seastar：岩の上の橙の 14 本腕のヒトデ、Caulophacus：柄の先に杯のガラス海綿）。岩の上と泥の上に
  placeAt(brisingidGeometry(), faunaMat('deep-bris', true), mob ? 14 : 32, [0.4, 0.75], rockSpot(true, 1), jit([1, 1, 1], 0.1));
  placeAt(glassSpongeGeometry(), faunaMat('deep-gsp', true), mob ? 4 : 7, [0.4, 0.7], herd(), jit([1, 1, 1], 0.08), { sink: -0.02 });
  placeAt(glassSpongeGeometry(), faunaMat('deep-gsp2', true), mob ? 4 : 8, [0.4, 0.7], rockSpot(true, 1), jit([1, 1, 1], 0.08), { sink: -0.02 });
  // ソコダラ（写真 Coryphaenoides）：海底すれすれをゆっくり泳ぐ。鯨骨の周りと泥の上に少数
  const grens: { m: THREE.Mesh; cx: number; cz: number; r: number; sp: number; ph: number; hh: number }[] = [];
  for (let i = 0; i < (mob ? 4 : 7); i++) {
    const g = grenadierGeometry(); const m = new THREE.Mesh(g, faunaMat('deep-gren' + (i % 2)));
    const near = i < 3; const cx = near ? WHALE.x + (Rf() - 0.5) * 10 : (Rf() - 0.5) * 100, cz = near ? WHALE.z + (Rf() - 0.5) * 8 : (Rf() - 0.5) * 100;
    const sc = 0.7 + Rf() * 0.5; m.scale.setScalar(sc); group.add(m);
    grens.push({ m, cx, cz, r: 3 + Rf() * 5, sp: (0.04 + Rf() * 0.04) * (Rf() < 0.5 ? -1 : 1), ph: Rf() * 6.28, hh: 0.25 + Rf() * 0.4 });
  }

  // サメ（ユーザーの参考画像：骨の上を泳ぐ灰色の大きな魚）。鯨骨の周りをゆっくり周回
  const sharks: { m: THREE.Mesh; r: number; sp: number; ph: number; hh: number }[] = [];
  for (let i = 0; i < (mob ? 1 : 2); i++) {
    const m = new THREE.Mesh(sharkGeometry(), faunaMat('deep-shark', true)); m.scale.setScalar(2.1 + i * 0.4); group.add(m);
    sharks.push({ m, r: 6.5 + i * 2.2, sp: (0.028 + i * 0.006) * (i ? -1 : 1), ph: i * 3.1, hh: 2.0 + i * 0.9 });
  }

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

  const wc = Math.cos(WHALE.yaw), ws = Math.sin(WHALE.yaw);
  const wl = (lx: number, lz: number) => ({ x: WHALE.x + lx * wc - lz * ws, z: WHALE.z + lx * ws + lz * wc });
  // ---- 鯨骨生物群集：骨だけの段階（肉は食べ尽くされ、骨に Osedax と細菌マット）
  const whale = whaleSkeleton(WHALE.x, WHALE.z, (x, z) => grid.floor(x, z), WHALE.yaw);
  group.add(new THREE.Mesh(whale.geo, boneMat('deep-bone2')));
  for (const o of whale.obstacles) rocks.push(o);
  {
    // 骨の足元：以前は骨の周りに楕円の「茶色い絨毯」を敷いていたが、写真にそんな板はない。
    // 写真（Whalefall_hires.jpg）：黄色い細菌マットは「骨そのもの」の表面と、骨が泥に接する縁のすぐ脇（数十 cm）にだけ。泥との境は急で、周りは一様な暗いオリーブ褐色の泥。
    // 写真（MBNMS Whale Fall Octopuses）：泥の上には、骨の近くにだけ赤褐色の染み（不定形、数十 cm〜1 m）がまだらにあり、縁はぼやける。
    // → 骨の接地点ごとに小さな不定形の黄色いマット片、骨の近傍に薄い赤褐色の染みを少数。どちらも半透明の縁で泥に溶ける。
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const blob = (cx: number, cz: number, rad: number, rgb: number[], alpha: number, seed: number, soft: number) => {
      const NA = 18, base = pos.length / 3;
      pos.push(cx, grid.floor(cx, cz) + 0.03, cz); col.push(rgb[0], rgb[1], rgb[2], alpha);
      for (let a = 0; a < NA; a++) for (const ring of [0.6, 1]) {
        const th = (a / NA) * 6.283, rr = rad * ring * (0.65 + 0.7 * (fbm3(Math.cos(th) * 1.6 + seed, Math.sin(th) * 1.6, seed, 2, 93) + 0.5));
        const x = cx + Math.cos(th) * rr, z = cz + Math.sin(th) * rr;
        pos.push(x, grid.floor(x, z) + 0.03, z);
        col.push(rgb[0], rgb[1], rgb[2], ring < 1 ? alpha : alpha * (1 - soft));
      }
      for (let a = 0; a < NA; a++) {
        const a2 = (a + 1) % NA, i0 = base + 1 + a * 2, i1 = base + 1 + a2 * 2;
        idx.push(base, i0, i1, i0, i0 + 1, i1, i1, i0 + 1, i1 + 1);
      }
    };
    // 写真（Whalefall_hires）の範囲：マットは骨と泥の接する縁だけ（数十 cm）。ユーザーの参考画像には泥の上のマットがない。以前の赤褐色の染みは全廃
    const low = whale.anchors.filter((a) => a.p.y - grid.floor(a.p.x, a.p.z) < 0.4);
    for (let i = 0; i < low.length; i += 4) { const a = low[i]; blob(a.p.x + a.n.x * 0.12, a.p.z + a.n.z * 0.12, 0.09 + Rf() * 0.16, [0.52, 0.5, 0.3], 0.7, i, 0.35); }
    if (idx.length) {
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      pg.setIndex(idx); pg.computeVertexNormals();
      const pm = faunaMat('deep-patch', true) as THREE.MeshStandardMaterial; pm.transparent = true; pm.depthWrite = false; pm.polygonOffset = true; pm.polygonOffsetFactor = -2;
      group.add(new THREE.Mesh(pg, pm));
    }
  }
  // ホネクイハナムシ：骨の上面に、赤〜桃の羽毛状の鰓の房が密に立つ（ユーザーの参考画像）。実写真（Whalefall_hires）はまばらな白い房なので、密度は絵に寄せた
  const anch = (): { p: THREE.Vector3; n: THREE.Vector3 } | null => {
    for (let k = 0; k < 10; k++) { const a = whale.anchors[Math.floor(Rf() * whale.anchors.length)]; if (!a) return null; if (fbm3(a.p.x * 1.2, a.p.y * 1.2, a.p.z * 1.2, 2, 96) > -0.3) return a; }
    return null;
  };
  // 実写真（Whalefall_hires.jpg）：赤褐色のトゲの丸い生き物（ウニ）、白い小さな貝、赤い小さなエビ・カニが少数。
  const wz = (): Pt => near(WHALE.x + 1, WHALE.z, 7, 4)();
  placeAt(osedaxGeometry(), faunaMat('deep-osedax2', true), mob ? 650 : 1700, [0.08, 0.14], anch, jit([1, 1, 1], 0.12), { sink: 0.005 });
  placeAt(clamGeometry(), faunaMat('deep-clam'), mob ? 25 : 60, [0.035, 0.06], () => near(WHALE.x + 1, WHALE.z, 6, 3)(), jit([1, 1, 1], 0.12), { flat: true });
  placeAt(squatLobsterGeometry(), faunaMat('deep-lob2', true), mob ? 6 : 14, [0.1, 0.16], wz, jit([1, 1, 1], 0.15));
  placeAt(urchinGeometry(), faunaMat('deep-urc2'), mob ? 20 : 45, [0.05, 0.09], anch, jit([0.85, 0.35, 0.3], 0.2));
  placeAt(urchinGeometry(), faunaMat('deep-urc3'), mob ? 10 : 20, [0.05, 0.09], wz, jit([0.85, 0.35, 0.3], 0.2));
  // 大きなカニ（赤橙・長い脚。ユーザーの参考画像。骨の脇の泥の上）と、白い等脚類（泥の上に点在。同じく参考画像）
  {
    const spots2 = [wl(0.3, -2.7), wl(-2.2, 3.0), wl(3.4, 2.9), wl(-0.5, -4.6)];
    let ci = 0;
    placeAt(crabGeometry(), faunaMat('deep-crab', true), mob ? 3 : 4, [0.85, 1.15], () => { const p = spots2[ci++ % spots2.length]; return { x: p.x, z: p.z }; }, jit([1, 1, 1], 0.08));
    placeAt(isopodGeometry(), faunaMat('deep-iso', true), mob ? 22 : 48, [0.09, 0.15], () => near(WHALE.x + 1, WHALE.z, 8, 5)(), jit([1, 1, 1], 0.1), { flat: true, sink: -0.005 });
  }
  // ヌタウナギ（骨に群がる）
  for (let i = 0; i < 12; i++) {
    const a = whale.anchors[Math.floor(Rf() * whale.anchors.length)];
    const g = hagfishGeometry(300 + i); g.scale(0.7 + Rf() * 0.4, 0.8, 0.8); g.rotateY(Rf() * 6.28);
    g.translate(a.p.x, a.p.y + 0.02, a.p.z);
    group.add(new THREE.Mesh(g, faunaMat('deep-hag' + i, true)));
  }

  // ハオリムシの束・白いイソギンチャク・カニ：塔の側面と根元に。写真（NOAA Nur04512 / Expl2366）では太い塔の側面がほぼ一面のハオリムシ
  const clumpHi = tubewormClump(5, 1), clumpLo = tubewormClump(5, 0);
  const wormMat = faunaMat('deep-worm', true);
  const mkInst = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cols?: THREE.Color[]) => {
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => { im.setMatrixAt(i, m); if (cols) im.setColorAt(i, cols[i]); });
    im.frustumCulled = false; return im;
  };
  for (const T of towers) {
    const d = T.def; if (!d.life) continue; // 裸の塔には何も付けない
    const heavy = d.life === 'heavy';
    const mats: THREE.Matrix4[] = [], amats: THREE.Matrix4[] = [], acol: THREE.Color[] = [];
    const want = !heavy ? 5 : d.kind === 'fat' ? Math.round(30 + d.H * 14) : 12;
    for (let tries = 0; tries < want * 6 && mats.length < want; tries++) {
      const s = T.tw.surf[Math.floor(Rf() * T.tw.surf.length)];
      if (d.kind === 'talus' && s.t > 0.5) continue;
      if (s.t > 0.9) continue;
      // 束になる：ノイズの高い所だけ（密な所と空いた所）
      if (fbm3(s.p.x * 0.9, s.p.y * 0.9, s.p.z * 0.9, 2, 77) < -0.12 + s.t * 0.25) continue;
      const up = s.n.clone().lerp(Y, 0.55).normalize();
      Q.setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Rf() * 6.28));
      const sc = 0.5 + Rf() * 0.8; S.set(sc, sc, sc);
      M.compose(P.copy(s.p).addScaledVector(s.n, -0.03), Q, S); mats.push(M.clone());
    }
    // 根元の地面にも
    for (let i = 0; i < (!heavy ? 2 : d.kind === 'fat' ? 22 : 6); i++) {
      const a = Rf() * 6.283, rr = d.rb * (1.6 + Rf() * 1.8), x = T.x + Math.cos(a) * rr, z = T.z + Math.sin(a) * rr;
      Q.setFromAxisAngle(Y, Rf() * 6.28); const sc = 0.4 + Rf() * 0.5; S.set(sc, sc, sc);
      M.compose(P.set(x - T.x, grid.floor(x, z) - 0.02 - T.y, z - T.z), Q, S); mats.push(M.clone());
    }
    T.hiG.add(mkInst(clumpHi, wormMat, mats)); T.loG.add(mkInst(clumpLo, wormMat, mats));
    // 白いイソギンチャク（Ifremer 00574：壁に点々と）
    for (let tries = 0; tries < 160 && amats.length < (!heavy ? 6 : d.kind === 'fat' ? 26 : 8); tries++) {
      const s = T.tw.surf[Math.floor(Rf() * T.tw.surf.length)]; if (s.t > 0.9) continue;
      Q.setFromUnitVectors(Y, s.n); const sc = 0.035 + Rf() * 0.03; S.set(sc, sc, sc);
      M.compose(P.copy(s.p), Q, S); amats.push(M.clone()); acol.push(C.clone().setRGB(1, 1, 1));
    }
    T.hiG.add(mkInst(anemoneGeo, faunaMat('deep-vanem', true), amats, acol));
  }

  const ready = Promise.resolve();
  // ダイバーのライト
  const lamp = diverLight(group, { spot: 90, point: 6, reach: 36, angle: 0.42, penumbra: 0.9 });
  lamp.point.distance = 9;
  const dirV = new THREE.Vector3();

  const fy = (x: number, z: number, up: number) => grid.floor(x, z) + up;
  const look = (name: string, x: number, z: number, up: number, tx: number, tz: number, pitch: number): AreaView => ({ name, x, y: fy(x, z, up), z, yaw: Math.atan2(tx - x, tz - z), pitch });
  const wFar = wl(0, -5), wMid = wl(1.5, 0), wNear = wl(1.5, -3.4);
  const hc = herdCenters[0];
  const views: AreaView[] = [
    { name: '泥の海底（ライトの中）', x: -30, y: fy(-30, -40, 2.2), z: -40, yaw: 0.25, pitch: -0.42 },
    look('鯨骨（遠景）', wFar.x, wFar.z, 2.4, wMid.x, wMid.z, -0.22),
    look('鯨骨（肋骨とホネクイハナムシ）', wNear.x, wNear.z, 1.5, wMid.x, wMid.z, -0.45),
    look('ブタナマコの群れ', hc.x - 2.2, hc.z - 2.2, 1.3, hc.x, hc.z, -0.5),
    look('海山の岩（海綿・ウミユリ・ヤギ類）', OUTCROP.x + 7, OUTCROP.z - 7, 2.5, OUTCROP.x, OUTCROP.z, -0.1),
    look('熱水噴出孔のチムニー群', VENT.x - 3, VENT.z - 13, 3.2, VENT.x, VENT.z, -0.05),
    look('付着のない塔と煙の柱', VENT.x + 1, VENT.z + 8.3, 1.8, VENT.x - 1.5, VENT.z + 12, 0.12),
    look('鯨骨（カニと等脚類）', wl(2.6, -4.3).x, wl(2.6, -4.3).z, 1.1, wl(0.3, -2.7).x, wl(0.3, -2.7).z, -0.38),
    look('鯨骨（頭骨と下顎）', wl(-6.6, -4.6).x, wl(-6.6, -4.6).z, 2.4, wl(-6.6, 0).x, wl(-6.6, 0).z, -0.3),
    look('チムニーの側面（ハオリムシ）', VENT.x + 3.5, VENT.z - 3.4, 2.0, VENT.x, VENT.z, -0.18),
  ];

  return {
    id: 'deep', name: '深海', sub: '大気圧潜水服が必要', group, half: 72,
    floor: (x, z) => grid.floor(x, z),
    rocks,
    start: { x: -30, z: -40, yaw: 0.25 },
    views,
    // 光はほぼ届かない：太陽 0、空の光は暗い藍の微かな明るさだけ。水の吸収は小さく（水深ぶんの減衰は材質側で外してある）
    env: { sigma: [0.012, 0.0045, 0.004], scatter: [0.0009, 0.0025, 0.0075], turb: 0.0008, sun: 0, hemi: 0.14, hemiColors: [0x1c2c48, 0x0a0c10], noSurface: true, particles: 0.3 },
    ceiling: (x, z) => grid.floor(x, z) + 45,
    update(t, _dt, cam) {
      lamp.update(cam);
      for (const g of grens) {
        const a = g.ph + t * g.sp, x = g.cx + Math.cos(a) * g.r, z = g.cz + Math.sin(a) * g.r * 0.7;
        const dx = -Math.sin(a) * g.sp, dz = Math.cos(a) * 0.7 * g.sp;
        g.m.position.set(x, grid.floor(x, z) + g.hh + Math.sin(t * 0.5 + g.ph) * 0.05, z);
        g.m.rotation.set(0, Math.atan2(-dz, dx), -0.12);
      }
      for (const g of sharks) {
        const a = g.ph + t * g.sp, x = WHALE.x + 1 + Math.cos(a) * g.r, z = WHALE.z + Math.sin(a) * g.r * 0.55;
        const dx = -Math.sin(a) * g.sp * g.r, dz = Math.cos(a) * 0.55 * g.sp * g.r;
        g.m.position.set(x, grid.floor(x, z) + g.hh + Math.sin(t * 0.3 + g.ph) * 0.15, z);
        g.m.rotation.set(0, Math.atan2(-dz, dx), Math.sin(t * 0.9 + g.ph) * 0.03);
      }
      dirV.set(0, 0, -1).applyQuaternion(cam.quaternion);
      for (const o of [snow, smoke]) {
        const u = (o.material as THREE.ShaderMaterial).uniforms;
        u.uCam.value.copy(cam.position); u.uDir.value.copy(dirV); u.uTime.value = t;
      }
    },
    ready,
  };
}
