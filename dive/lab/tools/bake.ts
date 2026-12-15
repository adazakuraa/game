// 既存の写真風 GLB（dive/fish/<id>.glb）を真横から正射影で描き、新しい魚の「板」を作る（dive/lab の道具。ブラウザで動く）。
// 出力：板の画像（体・正中のひれ・胸びれの 3 段）と、形のデータ（体の上下の輪郭・目・胸びれ）。
// 使い方は tools/bake-plates.mjs（Playwright でこのページを開いて window.bakeFish(id) を呼ぶ）。
import * as THREE from 'three';

type Parsed = { pos: Float32Array; uv: Float32Array; part: Float32Array; index: Uint32Array | null; image: Blob; swim: any };

async function parseGlb(url: string): Promise<Parsed> {
  const buf = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const bin = 20 + jsonLen + 8;
  const prim = json.meshes[0].primitives[0];
  const read = (ai: number, comps: number) => {
    const a = json.accessors[ai], bv = json.bufferViews[a.bufferView];
    const stride = bv.byteStride || comps * 4, base = bin + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const out = new Float32Array(a.count * comps);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < comps; c++) out[i * comps + c] = dv.getFloat32(base + i * stride + c * 4, true);
    return out;
  };
  const fin = json.accessors[prim.attributes._FIN];
  const finComps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[fin.type as string] as number;
  const finAll = read(prim.attributes._FIN, finComps);
  const part = new Float32Array(fin.count);
  for (let i = 0; i < fin.count; i++) part[i] = Math.round(finAll[i * finComps]);
  let index: Uint32Array | null = null;
  if (prim.indices !== undefined) {
    const a = json.accessors[prim.indices], bv = json.bufferViews[a.bufferView];
    const base = bin + (bv.byteOffset || 0) + (a.byteOffset || 0);
    index = new Uint32Array(a.count);
    const size = a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    for (let i = 0; i < a.count; i++) index[i] = size === 4 ? dv.getUint32(base + i * 4, true) : size === 2 ? dv.getUint16(base + i * 2, true) : dv.getUint8(base + i);
  }
  const img = json.images[0], ibv = json.bufferViews[img.bufferView];
  const image = new Blob([new Uint8Array(buf, bin + (ibv.byteOffset || 0), ibv.byteLength)], { type: img.mimeType });
  return { pos: read(prim.attributes.POSITION, 3), uv: read(prim.attributes.TEXCOORD_0, 2), part, index, image, swim: json.nodes[0]?.extras?.swim ?? {} };
}

const W = 1024; // 板の横幅（px）
const SS = 2; // 色の段は 2 倍で描いて縮める（縁のギザギザを消す）

export async function bakeFish(id: string, base = '/fish/') {
  const g = await parseGlb(`${base}${id}.glb`);
  const bmp = await createImageBitmap(g.image, { imageOrientation: 'none', premultiplyAlpha: 'none' });
  const tex = new THREE.Texture(bmp as any);
  tex.colorSpace = THREE.NoColorSpace; // 画素をそのまま写す
  tex.flipY = false;
  tex.needsUpdate = true;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setAttribute('part', new THREE.BufferAttribute(g.part, 1));
  if (g.index) geo.setIndex(new THREE.BufferAttribute(g.index, 1));
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pad = 0.03 * (bb.max.x - bb.min.x);
  // カメラは -z 側から +z を見る：GLB の +x（頭）が画面の左に来る
  const left = bb.max.x + pad, right = bb.min.x - pad, top = bb.max.y + pad, bottom = bb.min.y - pad;
  const H = Math.ceil(W * (top - bottom) / (left - right));
  const cam = new THREE.OrthographicCamera(-(left - right) / 2, (left - right) / 2, (top - bottom) / 2, -(top - bottom) / 2, 0.01, 100);
  cam.position.set((left + right) / 2, (top + bottom) / 2, -10);
  cam.up.set(0, 1, 0);
  cam.lookAt((left + right) / 2, (top + bottom) / 2, 0);

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, parts: { value: new THREE.Vector4(0, 0, 0, 0) }, mode: { value: 0 } },
    vertexShader: `attribute float part; varying vec2 vUv; varying float vPart;
      void main(){ vUv = uv; vPart = part; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec4 parts; uniform float mode; varying vec2 vUv; varying float vPart;
      void main(){
        float p = floor(vPart + 0.5);
        bool on = (p == parts.x || p == parts.y || p == parts.z || p == parts.w);
        if (!on) discard;
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.45) discard;
        gl_FragColor = mode < 0.5 ? vec4(c.rgb, 1.0) : vec4(1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const scene = new THREE.Scene();
  scene.add(mesh);
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const grab = (parts: number[], mode: number, scale: number): ImageData => {
    const p = [...parts, -1, -1, -1, -1].slice(0, 4);
    mat.uniforms.parts.value.set(p[0], p[1], p[2], p[3]);
    mat.uniforms.mode.value = mode;
    renderer.setSize(W * scale, H * scale, false);
    renderer.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(renderer.domElement, 0, 0, W, H);
    return ctx.getImageData(0, 0, W, H);
  };
  // 色：体（目を含む）・正中のひれ・胸びれ。マスクは等倍
  const colBody = grab([0, 6], 0, SS);
  const colFins = grab([1, 2, 3], 0, SS);
  const colPect = grab([4], 0, SS);
  const mBody = grab([0, 6], 1, 1);
  const mFins = grab([1, 2, 3], 1, 1);
  const mEye = grab([6], 1, 1);
  const mPect = grab([4], 1, 1);
  renderer.dispose();

  const on = (m: ImageData, x: number, y: number) => m.data[(y * W + x) * 4 + 3] > 127;
  const gx = (px: number) => left + (right - left) * (px + 0.5) / W; // 画素 → GLB の x
  const gy = (py: number) => top + (bottom - top) * (py + 0.5) / H;

  // 体の上下の輪郭（列ごと）
  const colTop = new Float32Array(W).fill(-1), colBot = new Float32Array(W).fill(-1);
  let bx0 = W, bx1 = -1;
  for (let x = 0; x < W; x++) {
    let t = -1, b = -1;
    for (let y = 0; y < H; y++) if (on(mBody, x, y)) { if (t < 0) t = y; b = y; }
    if (t >= 0 && b - t >= 1) { colTop[x] = t; colBot[x] = b + 1; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); }
  }
  // 細い糸や破片で輪郭が跳ねないように、中央値で均す
  const med = (arr: Float32Array, x: number, r: number) => {
    const v: number[] = [];
    for (let k = -r; k <= r; k++) { const i = x + k; if (i >= bx0 && i <= bx1 && arr[i] >= 0) v.push(arr[i]); }
    v.sort((a, b) => a - b);
    return v.length ? v[v.length >> 1] : -1;
  };
  const N = 40;
  const stations: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const px = Math.round(bx0 + (bx1 - bx0) * i / N);
    const t = med(colTop, px, 4), b = med(colBot, px, 4);
    if (t < 0) continue;
    stations.push([+gx(px).toFixed(5), +gy(t).toFixed(5), +gy(b).toFixed(5)]);
  }

  // 目（部位 6）：重心と半径
  let ex = 0, ey = 0, en = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(mEye, x, y)) { ex += x; ey += y; en++; }
  const eye = en > 4 ? { x: +gx(ex / en).toFixed(5), y: +gy(ey / en).toFixed(5), r: +(Math.sqrt(en / Math.PI) * (left - right) / W).toFixed(5) } : null;

  // 胸びれ（部位 4）：外接矩形と付け根（前の端の 12% の列の中心）
  let p0 = W, p1 = -1, q0 = H, q1 = -1, pn = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(mPect, x, y)) { p0 = Math.min(p0, x); p1 = Math.max(p1, x); q0 = Math.min(q0, y); q1 = Math.max(q1, y); pn++; }
  let pect: any = null;
  if (pn > 30) {
    const lim = p0 + Math.max(2, (p1 - p0) * 0.12);
    let hy = 0, hn = 0;
    for (let y = q0; y <= q1; y++) for (let x = p0; x <= lim; x++) if (on(mPect, x, y)) { hy += y; hn++; }
    pect = { x0: +gx(p0).toFixed(5), x1: +gx(p1 + 1).toFixed(5), y0: +gy(q0).toFixed(5), y1: +gy(q1 + 1).toFixed(5), hx: +gx(p0).toFixed(5), hy: +gy(hy / hn).toFixed(5), px: [p0, q0, p1 + 1 - p0, q1 + 1 - q0] };
  }

  // 体の色は外側へ広げる（縁を取るときに背景の色が混ざらないように）
  dilate(colBody, W, H, 10);

  // 正中のひれの範囲（体の外にあるひれの画素の外接矩形）
  let f0 = W, f1 = -1, g0 = H, g1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(mFins, x, y) && !on(mBody, x, y)) { f0 = Math.min(f0, x); f1 = Math.max(f1, x); g0 = Math.min(g0, y); g1 = Math.max(g1, y); }
  const fins = f1 >= 0 ? { x0: +gx(f0).toFixed(5), x1: +gx(f1 + 1).toFixed(5), y0: +gy(g0).toFixed(5), y1: +gy(g1 + 1).toFixed(5) } : null;
  // ひれの色：体の中（ひれ板は体の中を通る）は透明に、ひれの縁は内側の色で少し広げる
  for (let i = 0; i < W * H; i++) if (mFins.data[i * 4 + 3] < 128) colFins.data[i * 4 + 3] = 0;
  bleedRgb(colFins, W, H, 3);

  // 板：上から 体 / 正中のひれ / 胸びれ（切り出し）
  const ph = pect ? pect.px[3] : 0;
  const out = document.createElement('canvas');
  out.width = W; out.height = H * 2 + ph;
  const octx = out.getContext('2d')!;
  octx.putImageData(colBody, 0, 0);
  octx.putImageData(colFins, 0, H);
  if (pect) {
    const [x, y, w, h] = pect.px;
    const crop = new ImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const s = ((y + j) * W + x + i) * 4, d = (j * w + i) * 4;
      const m = mPect.data[s + 3] > 127;
      crop.data[d] = colPect.data[s]; crop.data[d + 1] = colPect.data[s + 1]; crop.data[d + 2] = colPect.data[s + 2]; crop.data[d + 3] = m ? 255 : 0;
    }
    bleedRgb(crop, w, h, 3);
    octx.putImageData(crop, 0, H * 2);
  }
  const webp = out.toDataURL('image/webp', 0.86);
  return {
    data: {
      id, L: g.swim.length ?? (bb.max.x - bb.min.x), snout: bb.max.x, tail: bb.min.x,
      plate: { w: W, h: H, left, right, top, bottom, ph },
      stations, eye, pect, fins,
      swim: { freq: g.swim.freq, amp: g.swim.amp, lambda: g.swim.lambda },
    },
    webp,
  };
}

/** 不透明な画素の色を、透明な画素へ n 回まで広げて不透明にする（体の板） */
function dilate(img: ImageData, w: number, h: number, n: number) {
  const d = img.data;
  for (let it = 0; it < n; it++) {
    const src = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] > 127) continue;
      let r = 0, g = 0, b = 0, c = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = (Y * w + X) * 4;
        if (src[j + 3] > 127) { r += src[j]; g += src[j + 1]; b += src[j + 2]; c++; }
      }
      if (c) { d[i] = r / c; d[i + 1] = g / c; d[i + 2] = b / c; d[i + 3] = 255; }
    }
  }
}

/** 透明な画素の RGB だけを隣の色で埋める（アルファは変えない。縁のにじみ止め） */
function bleedRgb(img: ImageData, w: number, h: number, n: number) {
  const d = img.data;
  const filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  for (let it = 0; it < n; it++) {
    const was = filled.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (was[k]) continue;
      let r = 0, g = 0, b = 0, c = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X;
        if (was[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; c++; }
      }
      if (c) { d[k * 4] = r / c; d[k * 4 + 1] = g / c; d[k * 4 + 2] = b / c; filled[k] = 1; }
    }
  }
}

(window as any).bakeFish = bakeFish;
(window as any).bakeReady = true;
