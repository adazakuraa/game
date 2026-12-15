// 海草（立体のリボン）とサンゴ（既存の GLB を流用）。
// 海草（WildTank の水草の考え方）：
// ・板の画像ではなく、根元から先へ曲がる中央の筋に沿って幅を持たせたリボン。先ほど細く、少しねじれる。
// ・揺れは根からの距離で重みが決まる（根元は動かず、先ほど大きく）。流れの向きになびき、波でゆっくり揺れる。
// ・ダイバーや魚が近づくと、押されて曲がり、ゆっくり戻る（uPush：位置と半径）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { underwater } from '../water/optics';
import { rng, fbm } from './noise';
import { CURRENT, Reef, SIZE, mergeGeoms } from './reef';

export function buildSeagrass(reef: Reef, seed = 11, mobile = false): THREE.Mesh {
  const R = rng(seed);
  const SEG = mobile ? 5 : 7;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], root: number[] = [], info: number[] = [], idx: number[] = [];
  let blades = 0;
  const target = mobile ? 9000 : 20000; // 葉の枚数（株は 1/3 ほど）
  // 群落：礁池側の砂地に、まだらに
  const patches: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < 26; i++) {
    const x = (R() - 0.5) * SIZE * 0.8, z = -SIZE * 0.42 + R() * SIZE * 0.45;
    if (reef.rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 2)) continue;
    patches.push({ x, z, r: 2 + R() * 6 });
  }
  let guard = 0;
  while (blades < target && guard++ < target * 6) {
    const pt = patches[Math.floor(R() * patches.length)];
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * pt.r;
    const x = pt.x + Math.cos(a) * d, z = pt.z + Math.sin(a) * d;
    // 群落の縁ほどまばら
    const dens = 0.5 + 0.5 * fbm(x * 0.4, z * 0.4, 2, 4);
    if (R() > dens * (1 - Math.pow(d / pt.r, 3))) continue;
    if (reef.rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.r * 1.1)) continue;
    const y = reef.ground(x, z);
    // 1 株に 2〜4 枚の葉（アマモ・リュウキュウスガモの株）。葉は根元から先までほぼ同じ幅で、先だけ丸く細る
    const nb = 2 + Math.floor(R() * 3);
    const Hs = 0.22 + R() * 0.42 * (1 - (d / pt.r) * 0.5);
    const rot0 = R() * Math.PI * 2;
    for (let b = 0; b < nb; b++) {
      const H = Hs * (0.65 + R() * 0.45);
      const W = 0.004 + R() * 0.0035;
      const rot = rot0 + (R() - 0.5) * 0.5;
      const lean = 0.08 + R() * 0.3;
      const sd = R();
      const base = pos.length / 3;
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG;
        const w = W * (1 - Math.pow(t, 6) * 0.85);
        const tw = rot + t * (sd - 0.5) * 0.8;
        const cx = Math.cos(tw) * w, cz = Math.sin(tw) * w;
        for (const side of [-1, 1]) {
          pos.push(cx * side, t * H, cz * side);
          nor.push(-Math.sin(tw), 0.15, Math.cos(tw));
          uv.push(side < 0 ? 0 : 1, t);
          root.push(x, y, z);
          // 株の中で倒れる向きをずらす（扇形に開く）
          info.push(t, H, lean, (sd + b * 0.27) % 1);
        }
      }
      for (let s = 0; s < SEG; s++) {
        const a0 = base + s * 2;
        idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
      blades++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -10, 0), SIZE);
  const mat = new THREE.MeshStandardMaterial({ color: 0x5f8a3a, roughness: 0.7, side: THREE.DoubleSide });
  underwater(mat, {
    uniforms: { ...reef.uniforms, uCur: { value: CURRENT } },
    vertexHead: /* glsl */ `
      attribute vec3 aRoot; attribute vec4 aInfo;
      uniform vec4 uPush[8]; uniform float uFlow; uniform vec2 uCur;
      varying float vT; varying float vVar;
      vec3 bladeOffset(float t, float H) {
        vec3 o = vec3(0.0);
        float wgt = t * t; // 根元は動かない
        // 流れでなびく＋波でゆっくり揺れる（場所で位相がずれる）
        float ph = uFlow * 1.3 + dot(aRoot.xz, vec2(0.37, 0.53));
        vec2 sway = uCur * (0.25 + 0.12 * sin(ph)) + vec2(sin(ph * 1.7 + aInfo.w * 6.0), cos(ph * 1.3)) * 0.06;
        o.xz += sway * wgt * H * 1.4;
        o.xz += vec2(cos(aInfo.w * 6.28), sin(aInfo.w * 6.28)) * aInfo.z * wgt * H;
        // 押される：近くのダイバー・魚から離れる向きへ倒れる
        for (int i = 0; i < 8; i++) {
          vec4 p = uPush[i];
          vec3 d = (aRoot + vec3(0.0, t * H, 0.0)) - p.xyz;
          float r = p.w;
          float k = r > 0.0 ? smoothstep(r * 1.6, 0.0, length(d)) : 0.0;
          o.xz += normalize(d.xz + 1e-4) * k * wgt * H * 1.2;
          o.y -= k * wgt * H * 0.35;
        }
        // 倒れても長さが大きく変わらないように、横に動いた分だけ下げる
        float lat = length(o.xz);
        o.y -= lat * lat / max(0.05, H) * 0.5;
        return o;
      }
    `,
    vertexBegin: /* glsl */ `
      vec3 transformed = position + aRoot + bladeOffset(aInfo.x, aInfo.y);
      vT = aInfo.x; vVar = aInfo.w;
    `,
    fragmentHead: `varying float vT; varying float vVar;`,
  }, 'grass');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      // 根元は暗く、先は明るく黄みを帯びる。古い葉は先が茶色く、付着物で白っぽい
      vec3 c = mix(vec3(0.16, 0.24, 0.08), vec3(0.42, 0.55, 0.2), vT);
      c = mix(c, vec3(0.45, 0.4, 0.22), smoothstep(0.7, 1.0, vT) * step(0.6, vVar));
      c *= 0.8 + 0.4 * vVar;
      diffuseColor.rgb = c;
      totalEmissiveRadiance += c * 0.04 * vT; // 薄い葉は光が透ける
    `);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** サンゴ：既存の GLB（dive/flora）を岩の上面と砂地に置く */
export async function buildCorals(reef: Reef, base: string, mobile: boolean): Promise<THREE.Group> {
  const group = new THREE.Group();
  const loader = new GLTFLoader();
  const kinds: { name: string; h: [number, number]; onRock: number; count: number }[] = [
    { name: 'table', h: [0.5, 1.0], onRock: 0.9, count: 10 },
    { name: 'branch-1', h: [0.5, 1.1], onRock: 0.8, count: 22 },
    { name: 'branch-2', h: [0.4, 0.9], onRock: 0.8, count: 18 },
    { name: 'branch-3', h: [0.3, 0.7], onRock: 0.7, count: 22 },
    { name: 'brain', h: [0.3, 0.8], onRock: 0.6, count: 18 },
    { name: 'brain_v2', h: [0.3, 0.7], onRock: 0.6, count: 12 },
    { name: 'bush', h: [0.3, 0.7], onRock: 0.7, count: 20 },
    { name: 'bush_v2', h: [0.3, 0.6], onRock: 0.7, count: 14 },
    { name: 'yagi', h: [0.6, 1.3], onRock: 1.0, count: 10 },
    { name: 'anemone', h: [0.25, 0.4], onRock: 0.9, count: 8 },
    { name: 'carpet-plate', h: [0.15, 0.3], onRock: 1.0, count: 26 },
  ];
  const R = rng(91);
  const spots = reef.coralSpots.slice();
  await Promise.all(kinds.map(async (k) => {
    let gltf;
    try {
      gltf = await loader.loadAsync(`${base}${k.name}${mobile ? '_far' : ''}.glb`);
    } catch {
      try { gltf = await loader.loadAsync(`${base}${k.name}.glb`); } catch { return; }
    }
    let src: THREE.Mesh | null = null;
    gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !src) src = o as THREE.Mesh; });
    if (!src) return;
    const m = src as THREE.Mesh;
    const geo = m.geometry.clone();
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const hgt = Math.max(1e-3, bb.max.y - bb.min.y);
    const oldMat = m.material as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshStandardMaterial({ map: oldMat.map ?? null, vertexColors: !!geo.attributes.color, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.4 });
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    underwater(mat, {}, 'coral');
    const n = Math.round(k.count * (mobile ? 1.4 : 2.4)); // 根の上はびっしり（実際の礁の被度に寄せる）
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let p: THREE.Vector3, up = new THREE.Vector3(0, 1, 0);
      if (R() < k.onRock && spots.length) {
        const sIdx = Math.floor(R() * spots.length);
        const s = spots.splice(sIdx, 1)[0];
        p = s.p.clone();
        up = s.n.clone().lerp(new THREE.Vector3(0, 1, 0), 0.6).normalize();
      } else {
        // 砂地のサンゴも根の周りに寄せる（何もない砂地にぽつんと立てない）
        const rk = reef.rocks[Math.floor(R() * reef.rocks.length)];
        const a = R() * 6.283, d = rk.r * (1.0 + R() * 1.6);
        const x = rk.x + Math.cos(a) * d, z = rk.z + Math.sin(a) * d;
        p = new THREE.Vector3(x, reef.floor(x, z), z);
      }
      const h = k.h[0] + R() * (k.h[1] - k.h[0]);
      const sc = h / hgt;
      Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28));
      S.set(sc * (0.85 + R() * 0.3), sc, sc * (0.85 + R() * 0.3));
      P.copy(p).addScaledVector(up, -0.05 - bb.min.y * sc);
      M.compose(P, Q, S);
      inst.setMatrixAt(i, M);
      col.setHSL(R() * 0.08 - 0.02, 0.1, 0.92 + R() * 0.08);
      inst.setColorAt(i, col);
    }
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  }));
  return group;
}

export { mergeGeoms };
