// 魚の板では作れない体形（ウミガメ・イカ・タコ・クラゲ・ウミヘビ）の共通部品。
// 座標：頭が +Z、背が +Y。体の大きさ 1 で組み、呼び出し側が実寸へ拡大する。
import * as THREE from 'three';
import { OPTICS, underwater } from '../water/optics';
import { FINPASS, WATER_LIGHT } from '../fish/finpass';

export type Creature = { group: THREE.Group; update: (t: number, speed: number) => void };
/** 透ける体（クラゲ・膜）を描く層。霧の後に重ねる（pipeline の glass） */
export const GLASS_LAYER = 2;

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void, seed = 7) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!, rng(seed));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** 下地の色に、大小の斑点を散らす */
export function mottle(g: CanvasRenderingContext2D, r: () => number, w: number, h: number, cols: string[], n: number, rmin: number, rmax: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[(r() * cols.length) | 0];
    const x = r() * w, y = r() * h, a = rmin + (rmax - rmin) * r() * r();
    g.beginPath(); g.ellipse(x, y, a, a * (0.6 + r() * 0.6), r() * 6.28, 0, 6.29); g.fill();
  }
}

export function mat(o: THREE.MeshStandardMaterialParameters) {
  return underwater(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide, ...o }), {}, 'sp');
}
/** 透ける材質：霧と水の色を自分で掛けて、ふつうに重ねる（画面のアルファ＝距離は変えない） */
export function glass(o: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false, ...o });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  underwater(m, {}, 'spg');
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    sh.uniforms.uScatter = FINPASS.uScatter;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform vec3 uScatter;\n${WATER_LIGHT}\nvoid main() {`)
      .replace(/gl_FragColor\.a = clamp\(distance\(vWPos, cameraPosition\) \/ 1000\.0, 0\.0, 1\.0\);/, `{
  float dist = distance(vWPos, cameraPosition);
  vec3 dir = (vWPos - cameraPosition) / max(dist, 1e-4);
  vec3 Tr = exp(-(uSigma * uFog.x + uTurb * uFog.y) * dist);
  gl_FragColor.rgb = gl_FragColor.rgb * Tr + waterLight(dir, max(0.0, -cameraPosition.y)) * (1.0 - Tr);
  // 膜は縁（斜めから見る所）ほど濃く見える
  float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
  gl_FragColor.a = clamp(diffuseColor.a * (0.65 + 1.3 * rim * rim), 0.0, 0.96);
}`);
  };
  void OPTICS;
  return m;
}

export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, parent?: THREE.Object3D, order = 0) {
  const o = new THREE.Mesh(geo, m);
  o.frustumCulled = false;
  if ((m as THREE.Material).transparent) { o.layers.set(GLASS_LAYER); o.renderOrder = order; } else o.castShadow = true;
  parent?.add(o);
  return o;
}

/** (u, v) 0..1 の格子の面。f が点を返す。uv は既定で (u, v)。set() で組み直せる */
export function grid(nu: number, nv: number, f: (u: number, v: number, out: THREE.Vector3) => void, uv?: (u: number, v: number, p: THREE.Vector3) => [number, number], flip = false) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((nu + 1) * (nv + 1) * 3), uvs = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = new THREE.Vector3();
  const fill = (fn: typeof f, first = false) => {
    let k = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
      fn(i / nu, j / nv, p); pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
      if (first) { const t = uv ? uv(i / nu, j / nv, p) : [i / nu, j / nv]; uvs[k * 2] = t[0]; uvs[k * 2 + 1] = t[1]; }
    }
  };
  fill(f, true);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return Object.assign(g, { set: (fn: typeof f) => { fill(fn); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); } });
}

/**
 * 管。path(s)（s＝0〜1）が芯、rad(s) が半径 [横, 縦]。uv＝(s, まわり)。まわり 0＝右（+X 側）、0.25＝上、0.75＝下（腹・吸盤）。
 * set() で芯を差し替えて動かす
 */
export function tube(ns: number, nr: number, path: (s: number, out: THREE.Vector3) => void, rad: (s: number) => number | [number, number]) {
  const c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), T = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  let cur = path;
  const f = (u: number, v: number, out: THREE.Vector3) => {
    cur(u, c); cur(Math.max(0, u - 0.01), a); cur(Math.min(1, u + 0.01), b); T.subVectors(b, a).normalize();
    // 上の向き：まっすぐ上を向く管（クラゲの触手など）でも安定するように、平行なら +Z を使う
    up.set(0, 1, 0); if (Math.abs(T.y) > 0.95) up.set(0, 0, 1);
    side.crossVectors(up, T).normalize(); up.crossVectors(T, side).normalize();
    const r = rad(u), [rx, ry] = typeof r === 'number' ? [r, r] : r, an = v * Math.PI * 2;
    out.copy(c).addScaledVector(side, Math.cos(an) * rx).addScaledVector(up, Math.sin(an) * ry);
  };
  const g = grid(ns, nr, f, undefined, true);
  const set0 = g.set;
  return Object.assign(g, { move: (p: typeof path) => { cur = p; set0(f); } });
}

/** 目：黒目と虹彩の玉。pupil＝'round' | 'w'（コウイカ） | 'bar'（タコの横長） */
export function eye(r: number, iris: string, pupil: 'round' | 'w' | 'bar' = 'round') {
  const tex = canvas(128, 128, (g) => {
    g.fillStyle = '#1a1410'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = iris; g.beginPath(); g.arc(64, 64, 40, 0, 6.29); g.fill();
    g.fillStyle = '#050405'; g.strokeStyle = '#050405';
    if (pupil === 'w') { g.lineWidth = 12; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(34, 52); g.lineTo(48, 76); g.lineTo(64, 58); g.lineTo(80, 76); g.lineTo(94, 52); g.stroke(); }
    else if (pupil === 'bar') { g.beginPath(); g.ellipse(64, 64, 30, 9, 0, 0, 6.29); g.fill(); }
    else { g.beginPath(); g.arc(64, 64, 24, 0, 6.29); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(52, 50, 5, 0, 6.29); g.fill();
  });
  // 前半球だけに模様を平らに投影（正面が +Z）
  const geo = new THREE.SphereGeometry(r, 20, 14), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    uv.setXY(i, z > 0 ? 0.5 + x * 0.5 : 0.02, z > 0 ? 0.5 + y * 0.5 : 0.02);
  }
  return new THREE.Mesh(geo, mat({ map: tex, roughness: 0.12, side: THREE.FrontSide }));
}
/** 左右の目を置く（外を向く） */
export function eyes(parent: THREE.Object3D, r: number, x: number, y: number, z: number, iris: string, pupil: 'round' | 'w' | 'bar' = 'round', fwd = 0.25) {
  for (const s of [1, -1]) {
    const e = eye(r, iris, pupil);
    e.position.set(s * x, y, z);
    e.lookAt(s * x + s, y + 0.12, z + fwd);
    parent.add(e);
  }
}
