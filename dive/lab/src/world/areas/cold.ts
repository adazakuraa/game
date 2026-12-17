// 流氷の入り江（オホーツク・知床の流氷の下）。
// 写真の観察：頭上は割れた氷盤が隙間を挟んで広がり、氷の下面は白く青く光って凹凸と気泡（空気の銀の粒）が付く。
// 隙間（リード）からは青白い光が柱になって水中へ降りる。水は冷たく澄んだ青緑。海底は暗い礫と転石で、褐色の昆布と紅藻がまばらに付く。
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import type { Area, AreaCtx } from '../area';
import { fbm, rng, vnoise } from '../noise';
import { tex } from '../reef';
import { Seabed } from './seabed-kit';
import type { Boulder } from './seabed-kit';
import { buildKelp } from './kelp-kit';

type Floe = { x: number; z: number; R: number; thick: number; seed: number; keel?: { x: number; z: number; r: number; d: number } };

/** 氷盤の配置：格子の目に 1 枚ずつ、ところどころ欠け（広いリード）、少しずらして重ねる */
function makeFloes(): Floe[] {
  const R = rng(4242);
  const out: Floe[] = [];
  const cell = 24;
  for (let gz = -4; gz <= 4; gz++) for (let gx = -4; gx <= 4; gx++) {
    // 中央付近に広めのリード（見どころ）
    if (Math.abs(gx) <= 0 && gz === 0 && R() < 2) continue;
    if (R() < 0.22) continue;
    const x = gx * cell + (R() - 0.5) * 8, z = gz * cell + (R() - 0.5) * 8;
    const r = 10 + R() * 4.5;
    const f: Floe = { x, z, R: r, thick: 0.7 + R() * 0.9, seed: Math.floor(R() * 1e5) };
    if (R() < 0.45) f.keel = { x: x + (R() - 0.5) * r, z: z + (R() - 0.5) * r, r: 1.5 + R() * 2.5, d: 1.5 + R() * 2.5 };
    out.push(f);
  }
  return out;
}

function floeRadius(f: Floe, th: number) {
  // 氷盤の輪郭：丸ではなく、角ばった割れ口（低周波＋ギザ）
  const c = Math.cos(th), s = Math.sin(th);
  const n1 = vnoise(c * 1.7 + f.seed, s * 1.7, f.seed), n2 = vnoise(c * 5 + 3, s * 5 + f.seed, f.seed + 1);
  return f.R * (1 + 0.28 * n1 + 0.08 * n2);
}

/** 氷の下面の高さ（氷盤の内側ならその下、外は null） */
function floeBottom(f: Floe, x: number, z: number): number | null {
  const dx = x - f.x, dz = z - f.z;
  const d = Math.hypot(dx, dz);
  const r = floeRadius(f, Math.atan2(dz, dx));
  if (d > r) return null;
  const rho = d / r;
  let b = -(f.thick * (1 - 0.45 * rho * rho * rho));
  b -= (0.5 + 0.5 * fbm(x * 0.35, z * 0.35, 3, f.seed)) * 0.5 + Math.max(0, fbm(x * 0.9 + 4, z * 0.9, 2, f.seed + 2)) * 0.35;
  if (f.keel) {
    const kd = Math.hypot(x - f.keel.x, z - f.keel.z);
    b -= f.keel.d * Math.exp(-Math.pow(kd / f.keel.r, 2)) * (0.8 + 0.2 * vnoise(x * 1.5, z * 1.5, f.seed));
  }
  return b;
}

export function buildColdArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const SIZE = 160;

  // ---- 海底：浅い礫の斜面。沖（+z）ほど深い
  const baseH = (x: number, z: number) => -8.5 - (z + 75) * 0.07 - Math.max(0, z - 30) * 0.12 + fbm(x * 0.035, z * 0.035, 4, 3) * 1.8 + fbm(x * 0.15, z * 0.15, 3, 8) * 0.25;
  const R = rng(77);
  const boulders: Boulder[] = [];
  // 転石帯：まだらに集まる（氷河が運んだ岩のように大小混じる）
  for (let i = 0; i < 420 && boulders.length < 130; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    if (fbm(x * 0.03 + 5, z * 0.03, 3, 6) < -0.05 && R() < 0.8) continue;
    const r = 0.35 + Math.pow(R(), 2.6) * 3.8;
    if (boulders.some((b) => Math.hypot(b.x - x, b.z - z) < (b.r + r) * 0.7)) continue;
    boulders.push({ x, z, r, h: r * (0.5 + R() * 0.35), seed: Math.floor(R() * 1e6), y: baseH(x, z) });
  }
  const bed = new Seabed({
    height: baseH, boulders,
    sandTint: [0.75, 0.72, 0.64], rockTint: [0.55, 0.57, 0.58],
    algaeUp: [0.3, 0.3, 0.16], algaeSide: [0.5, 0.46, 0.42],
    algaeAmount: 0.9, cobble: 0.28, ripple: 0.25, knobScale: 1,
  });
  group.add(bed.group);

  // ---- 氷：氷盤ごとに下面のメッシュ（ふち→縁の壁）。影を落とす（隙間から光の柱が降りる）
  const floes = makeFloes();
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xdff4ff, roughness: 0.35, normalMap: tex('coast_sand_01_r', false), side: THREE.DoubleSide });
  underwater(iceMat, {
    vertexHead: `attribute float aT; varying float vT;`,
    vertexBegin: `#include <begin_vertex>\n vT = aT;`,
    fragmentHead: /* glsl */ `
      varying float vT;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float ice1(vec2 p){ float a = abs(vn(p * 0.9) - 0.5) * 2.0; float b = abs(vn(p * 2.7 + 5.0) - 0.5) * 2.0; return a * 0.7 + b * 0.35 + vn(p * 9.0) * 0.12; }
    `,
  }, 'ice');
  const prevI = iceMat.onBeforeCompile;
  iceMat.onBeforeCompile = (sh, r) => {
    prevI(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        // 下面のえくぼ（スカロップ）と結晶のすじ：ノイズの勾配で法線を曲げる
        vec2 q = vWPos.xz;
        float e = 0.12;
        float a0 = ice1(q), ax = ice1(q + vec2(e, 0.0)), az = ice1(q + vec2(0.0, e));
        vec3 gW = vec3((ax - a0) / e, 0.0, (az - a0) / e);
        normal = normalize(normal + (viewMatrix * vec4(gW, 0.0)).xyz * 0.55);
      }`).replace('#include <emissivemap_fragment>', /* glsl */ `
      #include <emissivemap_fragment>
      {
        // 上から透けてくる光：薄い所（縁）ほど明るく、結晶のむらと筋
        float n = vn(vWPos.xz * 0.5) * 0.5 + vn(vWPos.xz * 1.7) * 0.3 + vn(vWPos.xz * 6.0) * 0.2;
        float streak = 0.5 + 0.5 * sin(vWPos.x * 3.0 + vn(vWPos.xz * 0.7) * 9.0);
        float thin = 1.0 - clamp(vT, 0.0, 1.0);
        float scal = ice1(vWPos.xz);
        vec3 glowC = mix(vec3(0.1, 0.4, 0.72), vec3(0.45, 0.88, 1.0), thin * 0.8 + n * 0.3);
        glowC *= 0.85 + 0.3 * thin * sin((vWPos.x + vWPos.z) * 11.0 + vn(vWPos.xz * 2.0) * 6.0); // 縁の壁の縦すじ
        totalEmissiveRadiance += glowC * (0.35 + 0.35 * n + 0.15 * streak + 0.6 * scal) * (0.75 + 0.5 * thin);
        diffuseColor.rgb *= 0.8 + 0.3 * n;
      }
    `);
  };
  const iceGeoms: THREE.BufferGeometry[] = [];
  for (const f of floes) {
    const NR = 26, NA = 72;
    const pos: number[] = [], th: number[] = [], idx: number[] = [];
    pos.push(f.x, floeBottom(f, f.x, f.z)!, f.z); th.push(1);
    for (let j = 1; j <= NR; j++) {
      const rho = Math.pow(j / NR, 0.9);
      for (let a = 0; a < NA; a++) {
        const ang = (a / NA) * Math.PI * 2;
        const rr = floeRadius(f, ang) * rho * (j === NR ? 0.999 : 1);
        const x = f.x + Math.cos(ang) * rr, z = f.z + Math.sin(ang) * rr;
        const b = floeBottom(f, x, z) ?? -0.2;
        pos.push(x, b, z);
        th.push(Math.min(1, -b / 1.8));
      }
    }
    // 縁の壁（上面の高さへ）
    const wall = pos.length / 3;
    for (let a = 0; a < NA; a++) {
      const o = 1 + (NR - 1) * NA + a;
      pos.push(pos[o * 3], 0.12, pos[o * 3 + 2]); th.push(0);
    }
    for (let a = 0; a < NA; a++) idx.push(0, 1 + (a + 1) % NA, 1 + a);
    for (let j = 1; j < NR; j++) for (let a = 0; a < NA; a++) {
      const a0 = 1 + (j - 1) * NA + a, a1 = 1 + (j - 1) * NA + (a + 1) % NA, b0 = a0 + NA, b1 = a1 + NA;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
    const last = 1 + (NR - 1) * NA;
    for (let a = 0; a < NA; a++) {
      const a0 = last + a, a1 = last + (a + 1) % NA, w0 = wall + a, w1 = wall + (a + 1) % NA;
      idx.push(a0, a1, w0, a1, w1, w0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(th, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    // 下面の法線は下向きに（向きが逆なら面の順を入れ替える）
    const ny = g.attributes.normal.getY(1 + 5 * NA);
    if (ny > 0) { const ix = g.index!.array as Uint32Array | Uint16Array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
    iceGeoms.push(g);
  }
  // まとめる（頂点数が多いので 32 ビット index）
  const merged = (() => {
    let nv = 0, ni = 0;
    for (const g of iceGeoms) { nv += g.attributes.position.count; ni += g.index!.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv), I = new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const g of iceGeoms) {
      P.set(g.attributes.position.array as Float32Array, vo * 3); N.set(g.attributes.normal.array as Float32Array, vo * 3); T.set(g.attributes.aT.array as Float32Array, vo);
      const ix = g.index!.array;
      for (let i = 0; i < ix.length; i++) I[io++] = ix[i] + vo;
      vo += g.attributes.position.count;
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(P, 3));
    m.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    m.setAttribute('aT', new THREE.BufferAttribute(T, 1));
    m.setIndex(new THREE.BufferAttribute(I, 1));
    return m;
  })();
  const iceMesh = new THREE.Mesh(merged, iceMat);
  iceMesh.castShadow = true;
  iceMesh.receiveShadow = false;
  group.add(iceMesh);

  // 隙間から見える水面（裏から見た明るい空）。氷の外だけ見える
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0.42, 0.7, 0.85), side: THREE.DoubleSide });
  underwater(skyMat, {}, 'icesky');
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000).rotateX(Math.PI / 2), skyMat);
  sky.position.y = 0.2;
  group.add(sky);

  // 氷の下面に付く気泡（空気の銀のつぶ）：氷の下面のくぼみに集まる
  const bubbleN = ctx.mobile ? 1800 : 4200;
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: 0.2, metalness: 0.0, emissive: new THREE.Color(0.55, 0.8, 0.9) }), bubbleN);
  underwater(bub.material as THREE.MeshStandardMaterial, {}, 'icebub');
  {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    let n = 0, guard = 0;
    while (n < bubbleN && guard++ < bubbleN * 30) {
      const f = floes[Math.floor(R() * floes.length)];
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * f.R * 0.95;
      const x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
      const b = floeBottom(f, x, z);
      if (b === null) continue;
      if (vnoise(x * 0.8, z * 0.8, 31) < -0.1 && R() < 0.85) continue; // 集まる場所と空く場所
      const r = 0.02 + Math.pow(R(), 3) * 0.16;
      P.set(x, b + r * 0.15, z);
      S.set(r, r * 0.35, r);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      M.compose(P, Q, S);
      bub.setMatrixAt(n++, M);
    }
    bub.count = n;
  }
  group.add(bub);

  // ---- 昆布（褐色の長い帯）と紅藻（赤いちぢれ）
  const push: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const kombu: { x: number; y: number; z: number; H: number; stipes: number; spread: number }[] = [];
  const red: typeof kombu = [];
  for (const b of boulders) {
    const nk = Math.min(6, 1 + Math.floor(b.r * 1.5 * R()));
    for (let k = 0; k < nk; k++) {
      const a = R() * 6.28, d = b.r * (0.2 + R() * 0.9);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      kombu.push({ x, y: bed.floor(x, z) - 0.05, z, H: 0.3, stipes: 3 + Math.floor(R() * 4), spread: 0.15 });
    }
    for (let k = 0; k < 2 + Math.floor(b.r * 2); k++) {
      const a = R() * 6.28, d = b.r * (0.3 + R() * 0.9);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      red.push({ x, y: bed.floor(x, z) - 0.03, z, H: 0.3, stipes: 3, spread: 0.12 });
    }
  }
  const kombuK = buildKelp(kombu, {
    stipeW: 0.012, leafGap: 0.45, leafLen: [1.2, 3.2], leafW: [0.14, 0.26], leafFrom: 0.05, leafUp: [0.82, 0.97],
    canopy: 0, canopyGap: 0, leafLo: [0.14, 0.09, 0.03], leafHi: [0.3, 0.2, 0.05], stipeCol: [0.2, 0.16, 0.06],
    glow: 0.08, sway: 0.1, lean: 0.05, clampSurface: false, seg: 7,
  }, 31, push);
  const redK = buildKelp(red, {
    stipeW: 0.006, leafGap: 0.07, leafLen: [0.18, 0.45], leafW: [0.015, 0.04], leafFrom: 0.02, leafUp: [0.3, 0.85],
    canopy: 0, canopyGap: 0, leafLo: [0.3, 0.05, 0.08], leafHi: [0.62, 0.14, 0.2], stipeCol: [0.3, 0.07, 0.08],
    glow: 0.2, sway: 0.06, lean: 0.04, clampSurface: false, seg: 3,
  }, 47, push);
  const grass = new THREE.Group();
  grass.add(kombuK.mesh, redK.mesh);
  group.add(grass);

  const ceiling = (x: number, z: number) => {
    let c = 0;
    for (const f of floes) {
      if (Math.abs(x - f.x) > f.R * 1.4 || Math.abs(z - f.z) > f.R * 1.4) continue;
      const b = floeBottom(f, x, z);
      if (b !== null && b < c) c = b;
    }
    return c;
  };

  // 見どころ用：隙間（氷の無い所）の探索
  const leadNear = (tx: number, tz: number) => {
    let best = { x: tx, z: tz }, bd = 1e9;
    for (let dz = -20; dz <= 20; dz += 2) for (let dx = -20; dx <= 20; dx += 2) {
      const x = tx + dx, z = tz + dz;
      if (ceiling(x, z) < -0.01) continue;
      // 周りも空いている所を優先
      let open = 0;
      for (const [ax, az] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (ceiling(x + ax, z + az) >= -0.01) open++;
      const d = Math.hypot(dx, dz) - open * 3;
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return best;
  };
  const lead = leadNear(0, 0);
  const lead2 = leadNear(-40, 25);

  const bigRock = boulders.filter((b) => b.r > 1.8).sort((a, b) => Math.hypot(a.x - 10, a.z + 10) - Math.hypot(b.x - 10, b.z + 10))[0] ?? { x: 10, z: -10 };
  const rocks = boulders.filter((b) => b.r > 0.8).map((b) => ({ x: b.x, z: b.z, r: b.r }));
  return {
    id: 'cold', name: '流氷の入り江', sub: '水温2℃', group, half: 72,
    floor: (x, z) => bed.floor(x, z),
    rocks,
    start: { x: lead.x, z: lead.z - 6, yaw: 0 },
    views: [
      { name: '氷の下面と気泡', x: lead2.x - 8, y: -3.2, z: lead2.z - 4, yaw: 0.6, pitch: 0.35 },
      { name: '氷の隙間から差す光', x: lead.x, y: -7, z: lead.z - 4, yaw: 0, pitch: 0.75 },
      { name: '海底の転石と昆布', x: bigRock.x - 4, y: bed.floor(bigRock.x - 4, bigRock.z - 6) + 1.6, z: bigRock.z - 6, yaw: Math.atan2(4, 6), pitch: -0.15 },
      { name: '氷の下を泳ぐ', x: -30, y: -4.5, z: -10, yaw: 1.4, pitch: 0.1 },
    ],
    env: {
      sigma: [0.4, 0.07, 0.04], scatter: [0.005, 0.06, 0.12], turb: 0.008,
      sun: 1.2, hemi: 1.7, hemiColors: [0xbfe6f4, 0x33505a], noSurface: true, particles: 1.5,
    },
    grass,
    ceiling,
    push,
    update: (t) => { kombuK.flow.value = t; redK.flow.value = t; },
  };
}
