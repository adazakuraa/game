// 海草の群落（ラグーン）。株の位置だけを全域ぶん持ち、カメラのまわりの株だけを描く。
//  ・近く：葉が 1 枚ずつ分かれた株。遠く：幅の広い葉を数枚にまとめた株。境は葉の高さで入れ替える（急に変わらない）
//  ・揺れ：場所ごとに違う強さのうねり（ゆっくり流れる雑音）＋株ごとの周期。全体が同じ拍子で動かないように、正弦波 1 つでは作らない
import * as THREE from 'three';
import { underwater } from '../../water/optics';
import { rng } from '../noise';
import { CURRENT } from '../reef';

export type SeagrassOpts = {
  size: number;
  /** 0..1 の茂り具合（株の数と葉の長さに効く） */
  density: (x: number, z: number) => number;
  ground: (x: number, z: number) => number;
  mobile: boolean;
  seed: number;
  push: THREE.Vector4[];
};

const CELL = 5;
const LOD = {
  pc: { perM2: 18, blades: 22, farBlades: 7, seg: 3, near: 9.5, far: 32, hw: [0.0035, 0.007] as [number, number] },
  mobile: { perM2: 14, blades: 15, farBlades: 5, seg: 2, near: 7, far: 26, hw: [0.005, 0.0085] as [number, number] },
};

function tuftGeo(R: () => number, blades: number, seg: number, spread: number, len: [number, number], hw: [number, number], lean: [number, number]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], info: number[] = [], off: number[] = [], idx: number[] = [];
  for (let b = 0; b < blades; b++) {
    const H = len[0] + R() * (len[1] - len[0]), W = hw[0] + R() * (hw[1] - hw[0]), rot = R() * 6.2832, tw = (R() - 0.5) * 0.9;
    const a = R() * 6.2832, d = spread * Math.sqrt(R()), le = lean[0] + R() * (lean[1] - lean[0]), dir = R(), base = pos.length / 3;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, w = W * (1 - Math.pow(t, 4) * 0.75), an = rot + t * tw;
      for (const side of [-1, 1]) {
        pos.push(Math.cos(an) * w * side, t * H, Math.sin(an) * w * side);
        nor.push(-Math.sin(an), 0.9, Math.cos(an)); // 上向きを強めて、群落の面として光を受ける
        info.push(t, H, le, dir);
        off.push(Math.cos(a) * d, Math.sin(a) * d);
      }
    }
    for (let s = 0; s < seg; s++) { const q = base + s * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 2));
  g.setIndex(idx);
  return g;
}

export type Seagrass = { group: THREE.Group; tufts: number; update(t: number, cam: THREE.PerspectiveCamera): void };

export function buildSeagrass(o: SeagrassOpts): Seagrass {
  const R = rng(o.seed), L = o.mobile ? LOD.mobile : LOD.pc;
  // ---- 株の配置：ずらした格子（完全な乱数より固まりや隙間ができにくい）。茂り具合の確率で間引く
  const step = 1 / Math.sqrt(L.perM2), half = o.size * 0.49, NC = Math.ceil((half * 2) / CELL);
  const cells: number[][] = Array.from({ length: NC * NC }, () => []);
  let tufts = 0;
  for (let gx = -half; gx < half; gx += step) for (let gz = -half; gz < half; gz += step) {
    const x = gx + R() * step * 1.1, z = gz + R() * step * 1.1, pick = R();
    if (x >= half || z >= half) continue;
    const d = o.density(x, z);
    if (pick >= d) continue;
    const e = 0.25, sx = (o.ground(x + e, z) - o.ground(x - e, z)) / (2 * e), sz = (o.ground(x, z + e) - o.ground(x, z - e)) / (2 * e);
    // 縁の株は短く、茂みの中は長い
    const h = (0.45 + 0.55 * d) * (0.75 + 0.5 * R());
    cells[Math.floor((z + half) / CELL) * NC + Math.floor((x + half) / CELL)].push(x, o.ground(x, z) - 0.01, z, h, R() * 6.2832, R(), sx, sz);
    tufts++;
  }
  const data = cells.map((c) => new Float32Array(c));
  const flow = { value: 0 };
  const layer = (near: boolean) => {
    const src = near ? tuftGeo(R, L.blades, L.seg, 0.17, [0.14, 0.34], L.hw, [0.1, 0.55]) : tuftGeo(R, L.farBlades, 2, 0.2, [0.18, 0.32], [0.014, 0.022], [0.15, 0.5]);
    const g = new THREE.InstancedBufferGeometry();
    g.index = src.index;
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
    const r = near ? L.near : L.far, cap = Math.ceil(Math.PI * (r + CELL) * (r + CELL) * L.perM2 * 1.1);
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8);
    buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buf, 4, 0));
    g.setAttribute('iMisc', new THREE.InterleavedBufferAttribute(buf, 4, 4));
    g.instanceCount = 0;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.5 });
    underwater(mat, {
      uniforms: { uFlow: flow, uPush: { value: o.push }, uCur: { value: CURRENT }, uRange: { value: near ? new THREE.Vector4(-2, -1, L.near - 2.5, L.near) : new THREE.Vector4(L.near - 2.5, L.near, L.far - 7, L.far) } },
      vertexHead: /* glsl */ `
        attribute vec4 aInfo; attribute vec2 aOff; attribute vec4 iPos; attribute vec4 iMisc;
        uniform float uFlow; uniform vec2 uCur; uniform vec4 uRange; uniform vec4 uPush[8];
        varying float vT; varying vec2 vVar;
        float sgH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679)); p += dot(p, p.yx + 19.19); return fract(p.x * p.y * 95.43); }
        float sgN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(sgH(i), sgH(i + vec2(1.0, 0.0)), f.x), mix(sgH(i + vec2(0.0, 1.0)), sgH(i + 1.0), f.x), f.y); }
        vec2 sgSway(vec2 r, float t, float rnd) {
          float T = uFlow - t * 0.55 - rnd * 0.6; // 葉先ほど遅れて動く
          vec2 per = vec2(-uCur.y, uCur.x);
          float gust = sgN(r * 0.10 - uCur * T * 0.17);                                  // 大きなうねり：場所を変えながら通り過ぎる
          float mid = sgN(r * 0.36 + per * T * 0.14 - uCur * T * 0.27 + 7.0) - 0.5;      // 中くらいの渦
          float surge = sin(T * 0.85 + sgN(r * 0.06 + 3.0) * 9.0 + rnd * 1.6);           // 寄せては返す動き（拍子は場所と株で違う）
          float a = 0.08 + 0.62 * gust * gust + 0.55 * mid + surge * (0.07 + 0.16 * gust);
          float b = (sgN(r * 0.45 + vec2(T * 0.19, -T * 0.13) + 19.0) - 0.5) * 0.6 + sin(T * (1.1 + rnd * 1.2) + rnd * 40.0) * 0.05;
          return uCur * a + per * b;
        }`,
      vertexNormal: /* glsl */ `
        float iCr = cos(iMisc.x), iSr = sin(iMisc.x); mat2 iRot = mat2(iCr, iSr, -iSr, iCr);
        vec3 objectNormal = normal; objectNormal.xz = iRot * objectNormal.xz; objectNormal = normalize(objectNormal);`,
      vertexBegin: /* glsl */ `
        vec2 iOff = iRot * aOff;
        vec3 iRoot = iPos.xyz + vec3(iOff.x, dot(iMisc.zw, iOff), iOff.y);
        float iD = distance((modelMatrix * vec4(iPos.xyz, 1.0)).xz, cameraPosition.xz);
        float iK = smoothstep(uRange.x, uRange.y, iD) * (1.0 - smoothstep(uRange.z, uRange.w, iD));
        float sH = aInfo.y * iPos.w * iK, sT = aInfo.x, sW = sT * (0.35 + 0.65 * sT);
        vec3 transformed = vec3(position.x, 0.0, position.z) * smoothstep(0.0, 0.3, iK); transformed.xz = iRot * transformed.xz;
        vec2 sO = sgSway(iRoot.xz, sT, iMisc.y) * 1.25 + vec2(cos(aInfo.w * 6.2832 + iMisc.x), sin(aInfo.w * 6.2832 + iMisc.x)) * aInfo.z;
        for (int i = 0; i < 8; i++) { if (uPush[i].w > 0.0) { vec3 d = iRoot + vec3(0.0, sT * sH, 0.0) - uPush[i].xyz; sO += normalize(d.xz + 1e-4) * smoothstep(uPush[i].w * 1.6, 0.0, length(d)) * 1.2; } }
        float sL = length(sO); sO *= min(1.0, 0.95 / max(sL, 1e-3)); sL = min(sL, 0.95);
        transformed += iRoot + vec3(sO.x * sW * sH, sT * sH * sqrt(1.0 - 0.75 * sL * sL * sT), sO.y * sW * sH);
        vT = sT; vVar = vec2(iMisc.y, sgN(iPos.xz * 0.13 + 31.0));`,
      fragmentHead: 'varying float vT; varying vec2 vVar;',
      fragmentNormal: 'normal *= faceDirection;', // 薄い葉は光を通すので、裏も表と同じ明るさ（裏返すと半分の葉が黒く見える）
    }, near ? 'seagrass-n' : 'seagrass-f');
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r2) => {
      prev(sh, r2);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
        vec3 gc = mix(vec3(0.17, 0.25, 0.09), vec3(0.36, 0.44, 0.17), vT);
        gc = mix(gc, vec3(0.42, 0.36, 0.18), smoothstep(0.55, 1.0, vT) * (0.25 + 0.6 * step(0.6, vVar.x)));  // 先は枯れて褐色
        gc = mix(gc, gc * vec3(1.15, 1.0, 0.75), vVar.y);                                                      // 場所ごとの色のむら
        diffuseColor.rgb = gc * (0.85 + 0.4 * fract(vVar.x * 7.3)) * mix(0.7, 1.15, vT);`);
    };
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.receiveShadow = true;
    return { mesh, g, buf, cap, r, near };
  };
  const layers = [layer(true), layer(false)];
  const group = new THREE.Group();
  for (const l of layers) group.add(l.mesh);

  // ---- カメラのまわりの株を並べ直す（少し動いた・向きが変わった時だけ）
  const last = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), lastDir = new THREE.Vector3();
  const update = (t: number, cam: THREE.PerspectiveCamera) => {
    flow.value = t;
    cam.getWorldDirection(dir);
    const cx = cam.position.x, cz = cam.position.z;
    if (Math.hypot(cx - last.x, cz - last.z) < 0.5 && dir.dot(lastDir) > 0.992) return;
    last.set(cx, 0, cz); lastDir.copy(dir);
    const dh = Math.hypot(dir.x, dir.z), wide = Math.abs(dir.y) > 0.6; // 真下・真上を向く時は全方向
    const hf = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.2;
    for (const l of layers) {
      const arr = l.buf.array as Float32Array, r0 = l.near ? 0 : L.near - 3.2, r1 = l.r + 0.7;
      let n = 0;
      const i0 = Math.max(0, Math.floor((cx - r1 + half) / CELL)), i1 = Math.min(NC - 1, Math.floor((cx + r1 + half) / CELL));
      const j0 = Math.max(0, Math.floor((cz - r1 + half) / CELL)), j1 = Math.min(NC - 1, Math.floor((cz + r1 + half) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = data[j * NC + i];
        if (!c.length) continue;
        const dx = (i + 0.5) * CELL - half - cx, dz = (j + 0.5) * CELL - half - cz, d = Math.hypot(dx, dz), pad = CELL * 0.71;
        if (d - pad > r1 || d + pad < r0) continue;
        if (!wide && d > pad + 1.5 && Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / (d * dh)))) > hf + Math.asin(Math.min(1, pad / d))) continue;
        // 遠いほど間引く（葉の幅が広いので、見た目の茂りは保てる）
        const keep = l.near ? 1 : 1 - 0.55 * Math.min(1, Math.max(0, (d - 12) / 14));
        for (let k = 0; k < c.length && n < l.cap; k += 8) {
          if (keep < 1 && c[k + 5] > keep) continue;
          for (let q = 0; q < 8; q++) arr[n * 8 + q] = c[k + q];
          n++;
        }
      }
      l.g.instanceCount = n;
      l.mesh.visible = n > 0;
      l.buf.clearUpdateRanges(); l.buf.addUpdateRange(0, n * 8);
      l.buf.needsUpdate = true;
    }
  };
  return { group, tufts, update };
}
