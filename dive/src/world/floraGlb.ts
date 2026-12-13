/**
 * 景色側（サンゴ・海藻・海草・イソギンチャクなど）の GLB を読む。ファクトリー出力の形だけを受ける：
 * 1 メッシュ・1 プリミティブ、POSITION / NORMAL / TEXCOORD_0（必須）、COLOR_0・_SWAY（任意）、index、画像 1 枚を埋め込み。
 * 座標は 1 単位 = 1 m、原点は足元の中心、+Y が上（魚の GLB と違い向きの変換はしない）。three に依存しない。
 */
export type FloraModel = {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  /** 頂点色（RGB 0〜1）。無ければ null */
  color: Float32Array | null;
  /** 揺れの重み（0〜1。根元 0・先端 1）。無ければ null＝高さ（Y）の 2 乗で揺らす */
  sway: Float32Array | null;
  index: Uint16Array | Uint32Array;
  image: Uint8Array;
  imageType: string;
};

type Accessor = { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean };
type View = { byteOffset?: number; byteLength: number; byteStride?: number };
const COMPS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * `upright`：長い軸が X（横に寝かせた形。ハオリムシの魚用 GLB など）を、立てる（x→+Y の回転）。
 * 回転後に足元の中心（Y の最小・XZ の中心）を原点にそろえる。NONFISH-DESIGN §5.9。
 */
export function parseFloraGlb(data: ArrayBuffer, opt: { upright?: boolean } = {}): FloraModel {
  const m = parseFloraGlbRaw(data);
  if (!opt.upright) return m;
  const P = m.position, N = m.normal;
  // すでに立っている形（Y 方向のほうが長い。工場が立てて作り直した GLB）は回さない
  { let ex = 0, ey = 0; for (let k = 0; k < P.length; k += 3) { ex = Math.max(ex, Math.abs(P[k])); ey = Math.max(ey, Math.abs(P[k + 1])); } if (ey >= ex) return m; }
  for (let k = 0; k < P.length; k += 3) {
    const x = P[k], y = P[k + 1];
    P[k] = -y; P[k + 1] = x;
    const nx = N[k], ny = N[k + 1];
    N[k] = -ny; N[k + 1] = nx;
  }
  let y0 = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let k = 0; k < P.length; k += 3) { y0 = Math.min(y0, P[k + 1]); x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); z0 = Math.min(z0, P[k + 2]); z1 = Math.max(z1, P[k + 2]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let k = 0; k < P.length; k += 3) { P[k] -= cx; P[k + 1] -= y0; P[k + 2] -= cz; }
  return m;
}

function parseFloraGlbRaw(data: ArrayBuffer): FloraModel {
  const dv = new DataView(data);
  if (data.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) throw new Error('GLB ではない');
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('JSON チャンクがない');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLen)));
  const binAt = 20 + jsonLen;
  if (dv.getUint32(binAt + 4, true) !== 0x004e4942) throw new Error('BIN チャンクがない');
  const bin = binAt + 8;
  if (json.meshes?.length !== 1 || json.meshes[0].primitives?.length !== 1) throw new Error('メッシュは 1 つだけにする');
  const node = (json.nodes ?? []).find((n: { mesh?: number }) => n.mesh === 0);
  if (!node) throw new Error('メッシュのノードがない');
  if (node.matrix || node.translation || node.rotation || node.scale) throw new Error('ノードの変形は焼き込んでおく');
  const prim = json.meshes[0].primitives[0];

  const read = (i: number, comps: number): number[] => {
    const a = json.accessors[i] as Accessor;
    const v = json.bufferViews[a.bufferView] as View;
    if (COMPS[a.type] !== comps) throw new Error('頂点データの形が違う');
    const size = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : a.componentType === 5121 ? 1 : 0;
    if (!size) throw new Error('読めない型 ' + a.componentType);
    const stride = v.byteStride ?? size * comps;
    const at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out = new Array<number>(a.count * comps);
    for (let k = 0; k < a.count; k++) {
      for (let c = 0; c < comps; c++) {
        const o = at + k * stride + c * size;
        let x = a.componentType === 5126 ? dv.getFloat32(o, true) : a.componentType === 5125 ? dv.getUint32(o, true) : a.componentType === 5123 ? dv.getUint16(o, true) : dv.getUint8(o);
        if (a.normalized) x /= a.componentType === 5123 ? 65535 : a.componentType === 5121 ? 255 : 1;
        out[k * comps + c] = x;
      }
    }
    return out;
  };
  const attr = (name: string, comps: number): number[] => {
    const i = prim.attributes?.[name];
    if (i === undefined) throw new Error(name + ' がない');
    return read(i, comps);
  };
  const P = attr('POSITION', 3), N = attr('NORMAL', 3), U = attr('TEXCOORD_0', 2);
  const n = P.length / 3;
  if (N.length !== P.length || U.length !== n * 2) throw new Error('頂点数がそろっていない');
  if (prim.indices === undefined) throw new Error('index がない');
  const I = read(prim.indices, 1);

  let color: Float32Array | null = null;
  if (prim.attributes?.COLOR_0 !== undefined) {
    const ca = json.accessors[prim.attributes.COLOR_0] as Accessor;
    const C = read(prim.attributes.COLOR_0, COMPS[ca.type]);
    const cc = COMPS[ca.type];
    if (C.length !== n * cc || cc < 3) throw new Error('COLOR_0 の頂点数が違う');
    color = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { color[k * 3] = C[k * cc]; color[k * 3 + 1] = C[k * cc + 1]; color[k * 3 + 2] = C[k * cc + 2]; }
  }
  let sway: Float32Array | null = null;
  if (prim.attributes?._SWAY !== undefined) {
    const S = read(prim.attributes._SWAY, 1);
    if (S.length !== n) throw new Error('_SWAY の頂点数が違う');
    sway = Float32Array.from(S, (x) => Math.min(1, Math.max(0, x)));
  }

  const img = json.images?.[0];
  if (json.images?.length !== 1 || img.bufferView === undefined) throw new Error('画像は 1 枚を埋め込む');
  const iv = json.bufferViews[img.bufferView] as View;
  const image = new Uint8Array(data.slice(bin + (iv.byteOffset ?? 0), bin + (iv.byteOffset ?? 0) + iv.byteLength));
  return {
    position: Float32Array.from(P), normal: Float32Array.from(N), uv: Float32Array.from(U), color, sway,
    index: n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I),
    image, imageType: img.mimeType,
  };
}
