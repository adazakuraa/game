// 流氷の入り江（オホーツク・知床の流氷の下）。写真の観察は ref-cold/NOTES.md（報告に要点）。
// 氷の作りは cold-ice.ts：厚さの違う氷盤・不規則な縁・下面の凸凹。厚い氷は光を通さず暗い灰緑、薄い氷と隙間だけが青緑に明るい。
// 海底は暗い砂礫と転石。ヒトデ（まばらにたくさん）・ウニ（少し）・褐藻（少し）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { underwater } from '../../water/optics';
import type { Area, AreaCtx } from '../area';
import { fbm, hash2, rng, vnoise } from '../noise';
import { Seabed } from './seabed-kit';
import type { Boulder } from './seabed-kit';
import { buildKelp } from './kelp-kit';
import { buildIceChunks, buildIceField, ICE_HALF, makeIceMaterial } from './cold-ice';

/** ヒトデ：5 本の腕の平たい星（中心が少し盛り上がる） */
function starGeom() {
  const pos: number[] = [0, 0.3, 0], idx: number[] = [];
  const tips: number[] = [], notch: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, b = a + Math.PI / 5;
    pos.push(Math.cos(a), 0.03, Math.sin(a)); tips.push(pos.length / 3 - 1);
    pos.push(Math.cos(b) * 0.36, 0.14, Math.sin(b) * 0.36); notch.push(pos.length / 3 - 1);
  }
  for (let i = 0; i < 5; i++) {
    const t = tips[i], nA = notch[(i + 4) % 5], nB = notch[i];
    idx.push(0, nB, t, 0, t, nA);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** ウニ：丸い殻と放射状の短いとげ */
function urchinGeom() {
  const base = new THREE.IcosahedronGeometry(0.55, 1).toNonIndexed();
  const parts: THREE.BufferGeometry[] = [base];
  const ico = new THREE.IcosahedronGeometry(1, 1);
  const seen = new Set<string>();
  const p = ico.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize();
    if (v.y < -0.35) continue;
    const key = v.toArray().map((q) => q.toFixed(2)).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const c = new THREE.ConeGeometry(0.045, 0.5, 4).toNonIndexed();
    c.translate(0, 0.25, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
    c.translate(v.x * 0.5, v.y * 0.5, v.z * 0.5);
    parts.push(c);
  }
  const g = mergeGeometries(parts.map((q) => { q.deleteAttribute('uv'); return q; }))!;
  g.computeVertexNormals();
  return g;
}

/** 氷に覆われた所の暗さの地図（海底・海藻の環境光に掛ける）。氷が厚いほど暗く、周囲をぼかす */
function iceShadeTexture(draft: (x: number, z: number) => number) {
  const N = 81, S = (ICE_HALF * 2) / (N - 1);
  const t = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = draft(-ICE_HALF + i * S, -ICE_HALF + j * S);
    t[j * N + i] = d <= 0 ? 1 : Math.exp(-d * 1.12 * 1.2);
  }
  // 海底から見上げる空の広がりぶん、周りの氷の透け方を平均する（半径 約 8 m を 2 回）
  let a = t;
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0, w = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const ii = Math.min(N - 1, Math.max(0, i + di)), jj = Math.min(N - 1, Math.max(0, j + dj));
        const wt = 1 / (1 + (di * di + dj * dj) * 0.35);
        s += a[jj * N + ii] * wt; w += wt;
      }
      b[j * N + i] = s / w;
    }
    a = b;
  }
  const u8 = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) u8[i] = Math.round(Math.min(1, a[i]) * 255);
  const tex = new THREE.DataTexture(u8, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 材質の環境光（空の光）に、氷の被覆の暗さを掛ける。直射は影（影の地図）で既に氷に遮られる */
function applyIceShade(root: THREE.Object3D, tex: THREE.Texture) {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mm of Array.isArray(m) ? m : [m]) {
      if (!(mm as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      const prev = mm.onBeforeCompile, key = mm.customProgramCacheKey.bind(mm);
      mm.onBeforeCompile = (sh, r) => {
        prev.call(mm, sh, r);
        sh.uniforms.uIceShade = { value: tex };
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uIceShade;')
          .replace('reflectedLight.indirectSpecular *= ambT;', `reflectedLight.indirectSpecular *= ambT;
            { float ish = mix(0.28, 1.0, texture2D(uIceShade, (vWPos.xz + ${ICE_HALF.toFixed(1)}) / ${(ICE_HALF * 2).toFixed(1)}).r); reflectedLight.indirectDiffuse *= ish; reflectedLight.indirectSpecular *= ish; }`);
      };
      mm.customProgramCacheKey = () => key() + ':iceshade';
      mm.needsUpdate = true;
    }
  });
}

export function buildColdArea(ctx: AreaCtx): Area {
  const group = new THREE.Group();
  const SIZE = 160;

  // ---- 海底：浅い砂礫の斜面。沖（+z）ほど深い
  const baseH = (x: number, z: number) => -8.5 - (z + 75) * 0.07 - Math.max(0, z - 30) * 0.12 + fbm(x * 0.035, z * 0.035, 4, 3) * 1.8 + fbm(x * 0.15, z * 0.15, 3, 8) * 0.25;
  const R = rng(77);
  const boulders: Boulder[] = [];
  // 転石帯：まだらに集まる（大小混じる）
  for (let i = 0; i < 420 && boulders.length < 110; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150;
    if (fbm(x * 0.03 + 5, z * 0.03, 3, 6) < -0.05 && R() < 0.8) continue;
    const r = 0.35 + Math.pow(R(), 2.6) * 3.8;
    if (boulders.some((b) => Math.hypot(b.x - x, b.z - z) < (b.r + r) * 0.7)) continue;
    boulders.push({ x, z, r, h: r * (0.5 + R() * 0.35), seed: Math.floor(R() * 1e6), y: baseH(x, z) });
  }
  const bed = new Seabed({
    height: baseH, boulders,
    // 写真：海底は暗い（黒〜濃い灰褐色）の砂礫。岩は暗く藻でくすむ
    sandTint: [0.46, 0.44, 0.4], rockTint: [0.42, 0.44, 0.45],
    algaeUp: [0.22, 0.24, 0.14], algaeSide: [0.4, 0.36, 0.34],
    algaeAmount: 0.8, cobble: 0.3, ripple: 0.2, knobScale: 1,
  });
  group.add(bed.group);

  // ---- 氷（高さ場 → LOD 付きの区画メッシュ）
  const field = buildIceField(ctx.mobile ? 0.45 : 0.3);
  const iceMat = makeIceMaterial();
  const ice = buildIceChunks(field, iceMat, ctx.mobile);
  group.add(ice.group);
  ice.update(new THREE.PerspectiveCamera().translateX(0));
  const draft = field.draft;

  // 隙間から見える水面（裏から見た明るい空）。氷の外だけ見える
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0.36, 0.64, 0.8), side: THREE.DoubleSide });
  underwater(skyMat, {}, 'icesky');
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000).rotateX(Math.PI / 2), skyMat);
  sky.position.y = 0.2;
  group.add(sky);

  // ---- 氷のかけら（ブラッシュアイス）：氷の縁の外に浮かぶ小さな不規則な塊。明るい隙間に暗い影として見える
  {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const k = 0.72 + 0.5 * hash2(Math.round(x * 50), Math.round(y * 50 + z * 90), 5);
      pp.setXYZ(i, x * k, y * k * 0.55, z * k);
    }
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x6f9096, emissive: new THREE.Color(0.05, 0.2, 0.24), roughness: 0.6, flatShading: true });
    underwater(m, {}, 'icebrash');
    const N = ctx.mobile ? 120 : 260;
    const im = new THREE.InstancedMesh(g, m, N);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
    let n = 0;
    for (let tries = 0; tries < N * 60 && n < N; tries++) {
      const x = (R() - 0.5) * 2 * (ICE_HALF - 8), z = (R() - 0.5) * 2 * (ICE_HALF - 8);
      if (draft(x, z) > 0) continue;
      // 近くに氷がある（縁から 5 m 以内）場所だけ
      let near = 0;
      for (let k = 0; k < 6; k++) { const a = k * 1.047; if (draft(x + Math.cos(a) * 4.5, z + Math.sin(a) * 4.5) > 0.15) near++; }
      if (!near) continue;
      const s = 0.08 + Math.pow(R(), 2.6) * 0.5;
      P.set(x, -s * 0.12, z);
      S.set(s * (0.8 + R() * 0.8), s * (0.5 + R() * 0.5), s * (0.8 + R() * 0.8));
      Q.setFromEuler(E.set((R() - 0.5) * 0.4, R() * 6.28, (R() - 0.5) * 0.4));
      M.compose(P, Q, S);
      im.setMatrixAt(n++, M);
    }
    im.count = n;
    group.add(im);
  }

  // ---- 氷の下面に付く気泡：下面のくぼみ（周りより高い所）に少し溜まる。写真では細かい粒が少し見える程度
  {
    const bubbleN = ctx.mobile ? 500 : 1100;
    const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({ color: 0xaac8cc, roughness: 0.3, emissive: new THREE.Color(0.1, 0.22, 0.25) }), bubbleN);
    underwater(bub.material as THREE.MeshStandardMaterial, {}, 'icebub');
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    let n = 0, guard = 0;
    while (n < bubbleN && guard++ < bubbleN * 80) {
      const x = (R() - 0.5) * 2 * (ICE_HALF - 4), z = (R() - 0.5) * 2 * (ICE_HALF - 4);
      const d = draft(x, z);
      if (d < 0.15) continue;
      const around = (draft(x + 1.2, z) + draft(x - 1.2, z) + draft(x, z + 1.2) + draft(x, z - 1.2)) / 4;
      if (around - d < 0.05 && R() < 0.9) continue; // くぼみ（周りより下面が高い所）に集まる
      const r = 0.012 + Math.pow(R(), 3) * 0.07;
      P.set(x, -d + r * 0.2, z);
      S.set(r, r * 0.4, r);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      M.compose(P, Q, S);
      bub.setMatrixAt(n++, M);
    }
    bub.count = n;
    group.add(bub);
  }

  // ---- 海底の生き物（写真：暗い砂礫の海底に、ヒトデがまばらに多数、ウニが少し）
  const onBoulder = (x: number, z: number) => boulders.some((b) => Math.hypot(b.x - x, b.z - z) < b.r * 1.05);
  {
    const starN = ctx.mobile ? 900 : 2200;
    const stars = new THREE.InstancedMesh(starGeom(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true }), starN);
    underwater(stars.material as THREE.MeshStandardMaterial, {}, 'icestar');
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    let n = 0;
    for (let tries = 0; tries < starN * 30 && n < starN; tries++) {
      const x = (R() - 0.5) * 2 * (ICE_HALF - 6), z = (R() - 0.5) * 2 * (ICE_HALF - 6);
      // 群れる場所と、ほとんどいない場所
      if (vnoise(x * 0.08 + 9, z * 0.08, 71) < -0.05 && R() < 0.85) continue;
      if (onBoulder(x, z)) continue;
      const s = 0.05 + Math.pow(R(), 2) * 0.1;
      P.set(x, bed.floor(x, z) - 0.005, z);
      S.set(s, s * (0.9 + R() * 0.4), s);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      M.compose(P, Q, S);
      stars.setMatrixAt(n, M);
      const k = R();
      stars.setColorAt(n, C.setRGB(0.62 + k * 0.2, 0.5 + k * 0.12 + R() * 0.1, 0.44 + R() * 0.12)); // 淡い橙〜クリーム
      n++;
    }
    stars.count = n;
    group.add(stars);

    const urchinN = ctx.mobile ? 50 : 110;
    const ur = new THREE.InstancedMesh(urchinGeom(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), urchinN);
    underwater(ur.material as THREE.MeshStandardMaterial, {}, 'iceurchin');
    n = 0;
    for (let tries = 0; tries < urchinN * 40 && n < urchinN; tries++) {
      const x = (R() - 0.5) * 2 * (ICE_HALF - 6), z = (R() - 0.5) * 2 * (ICE_HALF - 6);
      if (onBoulder(x, z)) continue;
      const s = 0.07 + R() * 0.07;
      P.set(x, bed.floor(x, z) + s * 0.35, z);
      S.set(s, s, s);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      M.compose(P, Q, S);
      ur.setMatrixAt(n, M);
      const k = R();
      ur.setColorAt(n, C.setRGB(0.28 + k * 0.2, 0.1 + k * 0.05, 0.14 + k * 0.1)); // 暗い赤褐色〜紫
      n++;
    }
    ur.count = n;
    group.add(ur);
  }

  // ---- 昆布（褐色の長い帯）と紅藻（赤いちぢれ）：転石に付く。少なめ（写真で確かめられた量ではない）
  const push: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0));
  const kombu: { x: number; y: number; z: number; H: number; stipes: number; spread: number }[] = [];
  const red: typeof kombu = [];
  for (const b of boulders) {
    if (hash2(b.seed, 3, 9) < 0.5) continue;
    const nk = Math.min(4, 1 + Math.floor(b.r * 0.9 * R()));
    for (let k = 0; k < nk; k++) {
      const a = R() * 6.28, d = b.r * (0.2 + R() * 0.9);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      kombu.push({ x, y: bed.floor(x, z) - 0.05, z, H: 0.3, stipes: 3 + Math.floor(R() * 4), spread: 0.15 });
    }
    for (let k = 0; k < 1 + Math.floor(b.r); k++) {
      const a = R() * 6.28, d = b.r * (0.3 + R() * 0.9);
      const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
      red.push({ x, y: bed.floor(x, z) - 0.03, z, H: 0.3, stipes: 3, spread: 0.12 });
    }
  }
  const kombuK = buildKelp(kombu, {
    stipeW: 0.012, leafGap: 0.45, leafLen: [1.2, 3.2], leafW: [0.14, 0.26], leafFrom: 0.05, leafUp: [0.82, 0.97],
    canopy: 0, canopyGap: 0, leafLo: [0.14, 0.09, 0.03], leafHi: [0.3, 0.2, 0.05], stipeCol: [0.2, 0.16, 0.06],
    glow: 0.03, sway: 0.1, lean: 0.05, clampSurface: false, seg: 7,
  }, 31, push);
  const redK = buildKelp(red, {
    stipeW: 0.006, leafGap: 0.07, leafLen: [0.18, 0.45], leafW: [0.015, 0.04], leafFrom: 0.02, leafUp: [0.3, 0.85],
    canopy: 0, canopyGap: 0, leafLo: [0.3, 0.05, 0.08], leafHi: [0.62, 0.14, 0.2], stipeCol: [0.3, 0.07, 0.08],
    glow: 0.08, sway: 0.06, lean: 0.04, clampSurface: false, seg: 3,
  }, 47, push);
  const grass = new THREE.Group();
  grass.add(kombuK.mesh, redK.mesh);
  group.add(grass);

  // 氷に覆われた所では空の光（環境光）が暗い：海底・岩・海藻・生き物の材質に掛ける
  const shade = iceShadeTexture(draft);
  applyIceShade(bed.group, shade);
  applyIceShade(grass, shade);
  for (const o of group.children) if ((o as THREE.InstancedMesh).isInstancedMesh && o !== ice.group) {
    const im = o as THREE.InstancedMesh;
    if ((im.material as THREE.MeshStandardMaterial).isMeshStandardMaterial && !((im.material as THREE.Material).customProgramCacheKey().includes('icebub') || (im.material as THREE.Material).customProgramCacheKey().includes('icebrash'))) applyIceShade(im, shade);
  }

  const ceiling = (x: number, z: number) => -draft(x, z);

  // ---- 見どころ用の場所探し（氷の高さ場から）
  const pick = (score: (x: number, z: number) => number, cx = 0, cz = 0, rad = 50, step = 3) => {
    let best = { x: cx, z: cz }, bs = -1e9;
    for (let z = cz - rad; z <= cz + rad; z += step) for (let x = cx - rad; x <= cx + rad; x += step) {
      if (Math.abs(x) > 62 || Math.abs(z) > 62) continue;
      const s = score(x, z) - Math.hypot(x - cx, z - cz) * 0.01;
      if (s > bs) { bs = s; best = { x, z }; }
    }
    return best;
  };
  const meanD = (x: number, z: number, r: number) => { let s = 0, c = 0; for (let k = 0; k < 12; k++) { const a = k * 0.5236; s += draft(x + Math.cos(a) * r, z + Math.sin(a) * r); c++; } return (s + draft(x, z)) / (c + 1); };
  // 開いた水面（リード）：周りも空いている所
  const lead = pick((x, z) => (draft(x, z) <= 0 ? 1 : -9) + (meanD(x, z, 3) <= 0.001 ? 2 : 0) - meanD(x, z, 7) * 0.6, 0, 0, 24, 2);
  const lead2 = pick((x, z) => (draft(x, z) <= 0 ? 1 : -9) + (meanD(x, z, 3) <= 0.001 ? 2 : 0) - meanD(x, z, 7) * 0.6, -36, 28, 22, 2);
  // 厚い氷の真下
  const thick = pick((x, z) => meanD(x, z, 6) + meanD(x, z, 2) + (draft(x, z) > 1.2 ? 1 : 0), 18, 10, 52, 3);
  // 薄い氷（0.15〜0.5 m）が広がる所
  const thin = pick((x, z) => { const a = meanD(x, z, 2.5); return draft(x, z) > 0.12 && draft(x, z) < 0.55 && a > 0.1 && a < 0.6 ? 1 - a : -1; }, -14, -10, 55, 2);
  // 厚い氷の縁：開いた水と厚い氷（1.3 m 以上）が 4 m 離れて向き合う所
  let edge = { x: 0, z: 0, yaw: 0 }, es = -1;
  for (let z = -56; z <= 56; z += 2) for (let x = -56; x <= 56; x += 2) {
    if (draft(x, z) > 0) continue;
    for (let k = 0; k < 8; k++) {
      const a = k * 0.785, dx = Math.cos(a), dz = Math.sin(a);
      const d4 = draft(x + dx * 4, z + dz * 4), d7 = draft(x + dx * 7, z + dz * 7);
      if (d4 > 1.1 && d7 > 1.1 && draft(x - dx * 6, z - dz * 6) <= 0 && draft(x - dx * 3, z - dz * 3) <= 0) {
        const s = d4 + d7 - Math.hypot(x, z) * 0.01;
        if (s > es) { es = s; edge = { x, z, yaw: Math.atan2(dx, dz) }; }
      }
    }
  }

  const bigRock = boulders.filter((b) => b.r > 1.8).sort((a, b) => Math.hypot(a.x - 10, a.z + 10) - Math.hypot(b.x - 10, b.z + 10))[0] ?? { x: 10, z: -10 };
  const rocks = boulders.filter((b) => b.r > 0.8).map((b) => ({ x: b.x, z: b.z, r: b.r }));
  const under = (x: number, z: number, y: number) => Math.min(y, ceiling(x, z) - 0.4);
  const dirTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  return {
    id: 'cold', name: '流氷の入り江', sub: '水温2℃', group, half: 72,
    floor: (x, z) => bed.floor(x, z),
    rocks,
    start: { x: lead.x, z: lead.z - 6, yaw: 0 },
    views: [
      { name: '厚い氷を真下から見上げる', x: thick.x, y: under(thick.x, thick.z, -5.2), z: thick.z, yaw: 0.4, pitch: 0.95 },
      { name: '氷の隙間から差す光', x: lead.x, y: -6.5, z: lead.z - 3, yaw: 0, pitch: 0.8 },
      { name: '氷の縁の断面', x: edge.x, y: -1.5, z: edge.z, yaw: edge.yaw, pitch: 0.05 },
      { name: '薄い氷ごしの光', x: thin.x, y: under(thin.x, thin.z, -3.2), z: thin.z, yaw: 1.0, pitch: 0.7 },
      { name: '氷の下の海底', x: bigRock.x - 4, y: bed.floor(bigRock.x - 4, bigRock.z - 6) + 1.6, z: bigRock.z - 6, yaw: Math.atan2(4, 6), pitch: -0.15 },
      { name: '氷の下を見渡す', x: lead2.x, y: -4.5, z: lead2.z, yaw: dirTo(lead2.x, lead2.z, thick.x, thick.z), pitch: 0.12 },
    ],
    env: {
      // 水は冷たく暗い青緑。氷に覆われて全体は暗く、隙間だけ明るい
      sigma: [0.4, 0.07, 0.055], scatter: [0.004, 0.05, 0.06], turb: 0.008,
      sun: 0.75, hemi: 1.35, hemiColors: [0x8fc8d0, 0x22343a], noSurface: true, particles: 0.6,
    },
    grass,
    ceiling,
    push,
    update: (t, _dt, cam) => { kombuK.flow.value = t; redK.flow.value = t; ice.update(cam); },
  };
}
