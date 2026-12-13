/**
 * 写真風の魚の GLB を読んで、ゲームの頂点規約へ変換する（PHOTO-MODEL-INTEGRATION-DESIGN §4.3）。
 * three に依存しない（node で単体テストする）。対象はファクトリー出力の形だけ：
 * 1 メッシュ・1 プリミティブ、POSITION / NORMAL / TEXCOORD_0 / _FIN、画像 1 枚を埋め込み。それ以外は例外にする。
 */

export type PhotoSwim = { length: number; snout: number };

export type PhotoModel = {
  /** ゲーム座標：頭 +Z（吻端 z=+0.5）、体長 1、背 +Y */
  position: Float32Array;
  normal: Float32Array;
  /** glTF の向きのまま（テクスチャは flipY = false で貼る） */
  uv: Float32Array;
  /** 0＝体・口、1＝ひれ、2＝目 */
  aFin: Float32Array;
  /** 胸びれ（部位 4）だけ ±（付け根 0 → 先端 1。符号は体の左右）。`_PIV` が無い GLB は全部 0（動かさない） */
  aFlap: Float32Array;
  /** 胸びれの付け根のヒンジ点（ゲーム座標）。胸びれの頂点だけ非 0（x の符号が体の左右）、他は 0。無ければ null */
  piv: Float32Array | null;
  /** 魚以外：GLB が持つ動きの重み（`_BEND`・`_PULSE`。無ければ undefined＝形から推定する photoMotion.ts）。`_FLAP` があれば aFlap に入る */
  aBendG?: Float32Array;
  aPulseG?: Float32Array;
  index: Uint16Array | Uint32Array;
  image: Uint8Array;
  imageType: string;
  swim: PhotoSwim;
};

type Accessor = { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean };
type View = { byteOffset?: number; byteLength: number; byteStride?: number };

const COMPS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * 体の厚み（横幅）の倍率。GLB（工場側）は薄めに出てくるので、読み込み時に横幅だけ広げる（P3 後の本人の指摘「全体的に体が薄い」）。
 * 1.0 で GLB のまま。長さ・高さ・写真の色は変えない。調整はこの 1 か所。
 */
export const PHOTO_THICK = 1.1;
/** 輪郭を押し出しただけの板（`swim.extrude2d`）の高さの倍率（NONFISH-DESIGN §5.1。タコが横から縞の板に見えるのを抑える） */
export const EXTRUDE_FLAT = 0.55;

/** `_PIV` を持つ部位：4＝胸びれ（1 点軸）、2＝背びれ・3＝臀びれ（頂点ごとにその列の付け根。分離済みヒレ） */
const isPivPart = (part: number): boolean => part === 4 || part === 2 || part === 3;
/** aFin の印：0＝体、1＝ひれ、2＝目、3＝分離した背びれ・臀びれ（シェーダ内では 1＝ひれとして扱う。前後軸まわりの横倒れ sway で回す） */
export const FIN_SEP = 3;

/**
 * `top`：上から撮った形（GLB の x＝前、y＝左右、z＝厚み）を、水平に寝かせる（エイ・ヒトデ・カニなど。ゲームの円盤型の体と同じ向き：
 * 翼幅が X、頭が +Z、厚みが Y）。`swim.view === 'top'` の GLB は自動で寝かせる。そうでない円盤型は呼び出し側が指定する。
 */
export function parsePhotoGlb(data: ArrayBuffer, opt: { top?: boolean } = {}): PhotoModel {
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
  const raw = node.extras?.swim as (Partial<PhotoSwim> & { view?: string; extrude2d?: boolean }) | undefined;
  if (!raw || !(raw.length! > 0)) throw new Error('swim.length がない');
  // 吻端（snout）を持たない種（タコ・ヒトデ類・クラゲの大半など。HH-1）は、体の中心を原点とみなす（snout＝体長の半分）
  const swim: PhotoSwim = { length: raw.length!, snout: raw.snout! > 0 ? raw.snout! : raw.length! / 2 };
  const top = opt.top ?? raw.view === 'top';
  // 輪郭を押し出しただけの板（extrude2d。タコ・イセエビなど）は厚みが出すぎて、横から縞の板に見える。高さ（厚み）を縮める（EXTRUDE_FLAT）
  const flatY = raw.extrude2d && !top ? EXTRUDE_FLAT : 1;
  const prim = json.meshes[0].primitives[0];

  const read = (i: number, comps: number): number[] => {
    const a = json.accessors[i] as Accessor;
    const v = json.bufferViews[a.bufferView] as View;
    if (COMPS[a.type] !== comps || a.normalized) throw new Error('頂点データの形が違う');
    const size = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : a.componentType === 5121 ? 1 : 0;
    if (!size) throw new Error('読めない型 ' + a.componentType);
    const stride = v.byteStride ?? size * comps;
    const at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out = new Array<number>(a.count * comps);
    for (let k = 0; k < a.count; k++) {
      for (let c = 0; c < comps; c++) {
        const o = at + k * stride + c * size;
        out[k * comps + c] = a.componentType === 5126 ? dv.getFloat32(o, true) : a.componentType === 5125 ? dv.getUint32(o, true) : a.componentType === 5123 ? dv.getUint16(o, true) : dv.getUint8(o);
      }
    }
    return out;
  };

  const attr = (name: string, comps: number): number[] => {
    const i = prim.attributes?.[name];
    if (i === undefined) throw new Error(name + ' がない');
    return read(i, comps);
  };
  const P = attr('POSITION', 3), N = attr('NORMAL', 3), U = attr('TEXCOORD_0', 2), F = attr('_FIN', 3);
  const n = P.length / 3;
  if (N.length !== P.length || U.length !== n * 2 || F.length !== P.length) throw new Error('頂点数がそろっていない');
  if (prim.indices === undefined) throw new Error('index がない');
  const I = read(prim.indices, 1);

  // `_PIV`（任意）：胸びれのヒンジ点。ファクトリーの出力は Blender 座標（x 前・y 側方・z 上）のまま入っていることがあるので、
  // glTF 座標（x 前・y 上・z 側方＝(bx, bz, −by)）と読んだ時と、根元（重み 0 付近）の頂点との近さを比べて、近い方に決める
  let V: number[] | null = null;
  if (prim.attributes?._PIV !== undefined) {
    const raw = read(prim.attributes._PIV, 3);
    const roots: number[] = [];
    for (let k = 0; k < n; k++) if (isPivPart(Math.round(F[k * 3])) && F[k * 3 + 1] < 0.05) roots.push(k);
    const dist = (conv: (r: number[], k: number) => number[]) => {
      let sum = 0;
      for (const k of roots) { const v = conv(raw, k); sum += Math.hypot(v[0] - P[k * 3], v[1] - P[k * 3 + 1], v[2] - P[k * 3 + 2]); }
      return sum;
    };
    const asGltf = (r: number[], k: number) => [r[k * 3], r[k * 3 + 1], r[k * 3 + 2]];
    const asBlender = (r: number[], k: number) => [r[k * 3], r[k * 3 + 2], -r[k * 3 + 1]];
    const conv = roots.length && dist(asBlender) < dist(asGltf) ? asBlender : asGltf;
    V = new Array<number>(n * 3).fill(0);
    for (let k = 0; k < n; k++) if (isPivPart(Math.round(F[k * 3]))) { const v = conv(raw, k); V[k * 3] = v[0]; V[k * 3 + 1] = v[1]; V[k * 3 + 2] = v[2]; }
    if (!roots.length && !V.some((x) => x !== 0)) V = null;
  }
  const piv = V ? new Float32Array(n * 3) : null;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
  const aFin = new Float32Array(n), aFlap = new Float32Array(n);
  const L = swim.length;
  for (let k = 0; k < n; k++) {
    const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
    // 頭 +X → +Z（Y 軸まわりに -90°。向きは裏返らない）。横幅（ゲームの X）だけ PHOTO_THICK 倍して体に厚みを持たせる
    // （背・尾・しりびれは横幅がほぼ 0 なので変わらず、胸びれ・目は体の表面と一緒に外へ出る。法線は逆転置で補正）
    // 上から撮った形（top）は、x＝前・y＝左右・z＝厚み → ゲームの (X, Y, Z) = (y, z, x)（回転のみ。厚みの倍率は掛けない）
    position[k * 3] = top ? y / L : (-z / L) * PHOTO_THICK;
    position[k * 3 + 1] = top ? z / L : (y / L) * flatY;
    position[k * 3 + 2] = 0.5 - (swim.snout - x) / L;
    const nx = top ? N[k * 3 + 1] : -N[k * 3 + 2] / PHOTO_THICK, ny = top ? N[k * 3 + 2] : N[k * 3 + 1] / flatY, nz = N[k * 3], nl = Math.hypot(nx, ny, nz) || 1;
    normal[k * 3] = nx / nl;
    normal[k * 3 + 1] = ny / nl;
    normal[k * 3 + 2] = nz / nl;
    const part = Math.round(F[k * 3]);
    // 部位 2・3（背・臀びれ）は _PIV（頂点ごとの付け根）があるときだけ分離ひれ（3）。_PIV が無い従来の GLB は部位 1 と同じ通常ひれ（1）
    const sep = (part === 2 || part === 3) && !!V && (V[k * 3] !== 0 || V[k * 3 + 1] !== 0 || V[k * 3 + 2] !== 0);
    aFin[k] = sep ? FIN_SEP : part >= 1 && part <= 5 ? 1 : part === 6 ? 2 : 0;
    if ((part === 4 || sep) && V && piv) {
      // 頭 +X → +Z の変換を位置と同じに（ヒンジ点は位置と同じ座標系）
      piv[k * 3] = (-V[k * 3 + 2] / L) * PHOTO_THICK;
      piv[k * 3 + 1] = V[k * 3 + 1] / L;
      piv[k * 3 + 2] = 0.5 - (swim.snout - V[k * 3]) / L;
      // 左右の符号はヒンジ点の x から（付け根の頂点は重み 0 でも符号を持てるように、別の属性 aPiv の x で見る）
      const w = Math.min(1, Math.max(0, F[k * 3 + 1]));
      // 胸びれ：符号は体の左右。分離ひれ：符号は付け根が体の中心線より上（背びれ＋）か下（臀びれ−）か（先端が体の外へ振れる向きをそろえるため。後で決める）
      aFlap[k] = sep ? w : (piv[k * 3] < 0 ? -1 : 1) * w;
    }
  }
  // 分離ひれの符号：付け根の高さが体（部位 0）の高さの中央より上なら +、下なら −
  let by0 = Infinity, by1 = -Infinity;
  for (let k = 0; k < n; k++) if (aFin[k] === 0) { by0 = Math.min(by0, position[k * 3 + 1]); by1 = Math.max(by1, position[k * 3 + 1]); }
  if (piv && by1 > by0) {
    const mid = (by0 + by1) / 2;
    for (let k = 0; k < n; k++) if (aFin[k] === FIN_SEP) aFlap[k] = (piv[k * 3 + 1] >= mid ? 1 : -1) * aFlap[k];
  }

  // 魚以外の動きの重み（任意。要求仕様 §3）
  const optAttr = (name: string): Float32Array | undefined => {
    const i = prim.attributes?.[name];
    if (i === undefined) return undefined;
    const a = read(i, 1);
    return a.length === n ? Float32Array.from(a) : undefined;
  };
  const gFlap = optAttr('_FLAP');
  if (gFlap) aFlap.set(gFlap);
  const aBendG = optAttr('_BEND'), aPulseG = optAttr('_PULSE');

  const img = json.images?.[0];
  if (json.images?.length !== 1 || img.bufferView === undefined) throw new Error('画像は 1 枚を埋め込む');
  const iv = json.bufferViews[img.bufferView] as View;
  const image = new Uint8Array(data.slice(bin + (iv.byteOffset ?? 0), bin + (iv.byteOffset ?? 0) + iv.byteLength));

  return {
    position, normal, uv: Float32Array.from(U), aFin, aFlap, piv, aBendG, aPulseG,
    index: n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I),
    image, imageType: img.mimeType, swim: { length: L, snout: swim.snout },
  };
}
