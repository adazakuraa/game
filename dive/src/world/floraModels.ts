/**
 * 景色側の GLB（サンゴ・海藻・海草・イソギンチャクなど）：取得・ゲーム座標への合わせ込み・材質。
 * 設計：ルートの要確認事項.md AA-1〜AA-7（決定済み）。
 *  - GLB は HTML に埋め込まず `dive/flora/` から実行時に取る。取れない・壊れている・`?flora=0`・目録が空なら今の手続き生成のまま。
 *  - ファイル名は `<スロット>.glb`（標準）・`<スロット>_far.glb`（遠景。無ければ標準を使う）・`<スロット>_v2.glb` …（形の追加。置き物を形ごとに順番に割り振る）。
 *  - 材質は GLB のものを使わず、ゲーム側の水中用材質（霧・コースティクス・揺れ）にベースカラー画像だけを貼る。色のばらつきはインスタンス色。
 *  - 大きさ：GLB の高さを、置き換える手続き生成の形の高さに合わせる（足元の中心が原点。Y=0 が根元）。
 *  - 揺れ：頂点属性 `_SWAY`（0〜1）があればそれ、無ければ高さ（Y）の 2 乗（今の SWAY_VERTEX）。
 */
import * as THREE from 'three';
import { FLORA_MANIFEST, type FloraEntry } from './floraManifest.gen';
import { parseFloraGlb } from './floraGlb';
import { SWAY_VERTEX, underwaterMaterial } from '../render/underwater';

export type SlotStyle = {
  /** 揺れの強さ（0＝揺れない。flora.ts の plantMat／softMat の値に合わせる） */
  sway: number;
  /** 揺れの速さの倍率（イソギンチャク 2.1） */
  speed?: number;
  /** アルファ切り抜き（ケルプ・海草・ウミウチワの葉の板） */
  cutout?: boolean;
  rough: number;
  emissive?: number;
  caustic?: number;
  /** 描画距離（m）・遠景に切り替える距離（m）の上書き。三角形の多い形（ウミウチワ 724）を、遠くで軽くするため */
  view?: number;
  farDist?: number;
  /** GLB の長い軸が X（寝かせた形）のとき、読み込み時に立てる（floraGlb.ts `upright`） */
  upright?: boolean;
  /** 置き物の大きさの上限（GLB の網の棒が太く見えすぎないように）。手続き生成の大きさの上限を超える個体は、読み込み時にこの値へ縮める */
  scaleMax?: number;
};

/** 置き換えられるスロット（flora.ts の `add`／`solid` の最後の引数と同じ名前）。形の数の上限は全体で 20 程度（AA-3） */
export const FLORA_SLOTS: Record<string, SlotStyle> = {
  'carpet-bush': { sway: 0, rough: 0.85 },
  'carpet-brain': { sway: 0, rough: 0.75 },
  'carpet-stag': { sway: 0, rough: 0.82 },
  'carpet-plate': { sway: 0, rough: 0.82 },
  brain: { sway: 0, rough: 0.75 },
  'branch-1': { sway: 0, rough: 0.82 },
  'branch-2': { sway: 0, rough: 0.82 },
  'branch-3': { sway: 0, rough: 0.82 },
  table: { sway: 0, rough: 0.82 },
  bush: { sway: 0, rough: 0.85 },
  soft: { sway: 0.12, rough: 0.7 },
  /** ヤギ（枝状のゴルゴニアン）。手続き生成の形は無い（GLB 専用。2026-12-13） */
  /** ハオリムシ（熱水噴出域の群れ。魚用 GLB は横に寝ているので立てて読む。NONFISH-DESIGN §5.9） */
  tubeworm: { sway: 0.05, rough: 0.6, cutout: true, caustic: 0.5, upright: true, view: 40, farDist: 8 },
  yagi: { sway: 0.03, rough: 0.9, cutout: true, caustic: 0.5 },
  anemone: { sway: 1.6, speed: 2.1, rough: 0.55, emissive: 0x1a0a10 },
  sponge: { sway: 0, rough: 0.92 },
  seagrass: { sway: 0.12, rough: 0.7, cutout: true, caustic: 0.8 },
  kelp: { sway: 0.045, rough: 0.7, cutout: true, caustic: 0.8 },
  'kelp-under': { sway: 0.045, rough: 0.7, cutout: true, caustic: 0.8 },
  'kelp-giant': { sway: 0.9, rough: 0.7, cutout: true, caustic: 0.8 },
};

/** 揺れの重みを頂点属性で受ける版（`_SWAY` があるモデル）。長さの目安は 1 m の植物 */
const SWAY_WEIGHTED = /* glsl */ `
  {
    float phase = 0.0;
    #ifdef USE_INSTANCING
      phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
    #endif
    float hgt = max( position.y, 0.0 );
    float k = aSway * aSway * SWAY_AMT * 2.0;
    transformed.x += sin( uTime * 1.1 + phase + hgt * 0.8 ) * k;
    transformed.z += cos( uTime * 0.83 + phase * 1.3 + hgt * 0.6 ) * k * 0.7;
  }
`;

/** GLB に置き換えた置き物のインスタンス色の効き（0＝無視・1＝手続き生成と同じ掛け合わせ）。GLB の画像が色を持つので弱める（AA-7。サンプルは白っぽい基準色ではなかった） */
export const FLORA_TINT = 0.12;

/**
 * 岩との重なりの避け方（ユーザーの実機での指摘：GLB に置き換えた置き物が岩にめり込む）。置き物の位置は手続き生成の形を前提に決まっているので、
 * 置き換えた形の足元の大きさ（GLB の外形 × 個別の拡大率 × FLORA_FOOT）が岩の足元（岩の外形 × FLORA_ROCK_FOOT）と重なるときは、岩から離れる向きにずらし、
 * ずらす量が上限（FLORA_NUDGE_MAX m ＋ 足元の半径の半分）を超える・ずらしても別の岩と重なるときはその個体を出さない（当たりも無効にする）。
 */
export const FLORA_FOOT = 0.9;
export const FLORA_ROCK_FOOT = 0.9;
export const FLORA_NUDGE_MAX = 1.2;
/** 岩の表面に座らせる（PR #260）：岩の上面の法線の高さ成分（1＝水平）がこれ以上なら座らせる。未満（ほぼ垂直の側面）は従来のずらす／外す */
export const FLORA_SEAT_MIN_NY = 0.3;
/** 座らせるときの傾き：上向きと岩の法線の中間（0＝傾けない・1＝岩の法線に合わせる） */
export const FLORA_SEAT_TILT = 0.6;

export type FloraVariant = {
  slot: string;
  variant: number;
  /** 読み込んだままの形（合わせ込み前） */
  std: THREE.BufferGeometry;
  far: THREE.BufferGeometry | null;
  map: THREE.Texture;
  weighted: boolean;
  vertexColors: boolean;
  mat?: THREE.Material;
};

let base: string | null = null;
let urlOff = false;
let urlV2 = false;
let mobile = true;
if (typeof window !== 'undefined') {
  urlOff = new URLSearchParams(window.location.search).get('flora') === '0';
  urlV2 = new URLSearchParams(window.location.search).get('flora') === 'v2'; // 高精細サンプル（v3）を使わず v2 のまま
  mobile = window.matchMedia?.('(pointer: coarse)').matches ?? true;
  base = document.querySelector<HTMLMetaElement>('meta[name="flora-base"]')?.content ?? (import.meta.env.DEV ? 'flora/' : null);
  if (window.location.protocol === 'file:') base = null;
}

/** 目録にあるスロット（差し替えの対象）。届くまで手続き生成の置き物を隠す対象を決める */
export const FLORA_MANIFEST_SLOTS = new Set<string>(FLORA_MANIFEST.map((e) => e.slot));

/** この公開版で景色の GLB を取りに行くか */
export const floraModelsEnabled = (): boolean => base !== null && !urlOff && FLORA_MANIFEST.length > 0 && typeof createImageBitmap === 'function';

function toGeometry(m: ReturnType<typeof parseFloraGlb>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  if (m.color) g.setAttribute('color', new THREE.BufferAttribute(m.color, 3));
  if (m.sway) g.setAttribute('aSway', new THREE.BufferAttribute(m.sway, 1));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

async function fetchModel(url: string, upright = false): Promise<ReturnType<typeof parseFloraGlb>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return parseFloraGlb(await res.arrayBuffer(), { upright });
}

async function loadEntry(e: FloraEntry): Promise<FloraVariant> {
  const useV3 = !!e.v3 && !urlV2;
  const stem = `${base}${useV3 ? 'v3/' : ''}${e.slot}${e.variant > 1 ? '_v' + e.variant : ''}`;
  const ver = useV3 ? e.v3!.v : e.v;
  const std = await fetchModel(`${stem}.glb?v=${ver}`, !!FLORA_SLOTS[e.slot].upright);
  const far = (useV3 ? e.v3!.far : e.far) ? await fetchModel(`${stem}_far.glb?v=${ver}`, !!FLORA_SLOTS[e.slot].upright).catch((err) => { console.warn('景色の遠景モデルを読めません:', stem, err); return null; }) : null;
  const opts: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const blob = new Blob([std.image as BlobPart], { type: std.imageType });
  let image = await createImageBitmap(blob, opts);
  const max = mobile ? 512 : 1024;
  if (image.width > max) {
    const h = Math.round((image.height * max) / image.width);
    image.close();
    image = await createImageBitmap(blob, { ...opts, resizeWidth: max, resizeHeight: h, resizeQuality: 'high' });
  }
  const map = new THREE.Texture(image);
  map.flipY = false; // glTF の向きのまま
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return { slot: e.slot, variant: e.variant, std: toGeometry(std), far: far ? toGeometry(far) : null, map, weighted: !!std.sway, vertexColors: !!std.color };
}

/** 目録にある形をすべて取る。失敗した形は黙って飛ばす（その置き物は手続き生成のまま） */
export async function loadFloraModels(): Promise<FloraVariant[]> {
  if (!floraModelsEnabled()) return [];
  const out: FloraVariant[] = [];
  let next = 0;
  const worker = async () => {
    while (next < FLORA_MANIFEST.length) {
      const e = FLORA_MANIFEST[next++];
      if (!FLORA_SLOTS[e.slot]) { console.warn('景色モデルのスロット名が未定義:', e.slot); continue; }
      try { out.push(await loadEntry(e)); } catch (err) { console.warn('景色モデルを読めません:', e.slot, e.variant, err); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  out.sort((a, b) => (a.slot === b.slot ? a.variant - b.variant : a.slot < b.slot ? -1 : 1));
  return out;
}

/** ゲーム側の水中用材質（形ごとに 1 つ） */
export function floraMaterial(v: FloraVariant): THREE.Material {
  if (v.mat) return v.mat;
  const st = FLORA_SLOTS[v.slot];
  const std = new THREE.MeshStandardMaterial({
    map: v.map, roughness: st.rough, vertexColors: v.vertexColors,
    side: st.cutout ? THREE.DoubleSide : THREE.FrontSide, alphaTest: st.cutout ? 0.35 : 0, transparent: false,
    ...(st.emissive ? { emissive: st.emissive } : {}),
  });
  let body: string | undefined;
  if (st.sway > 0) {
    body = (v.weighted ? SWAY_WEIGHTED : SWAY_VERTEX).replace('SWAY_AMT', st.sway.toFixed(3));
    if (st.speed) body = body.replace('uTime * 1.1', `uTime * ${st.speed.toFixed(1)}`);
  }
  v.mat = underwaterMaterial(std, {
    key: `flora-${v.slot}-${v.variant}`,
    ...(body ? { vertexBody: body } : {}),
    ...(v.weighted && st.sway > 0 ? { vertexHead: 'attribute float aSway;' } : {}),
    ...(st.caustic ? { caustic: st.caustic } : {}),
  });
  return v.mat;
}

/**
 * GLB の形を、置き換える手続き生成の形（ref）の大きさに合わせる：高さを揃え、水平は中心を原点に、底の高さを ref の底に。
 * 標準と遠景は同じ変換（遠景だけ別の大きさにならないように）。ref と大きく違うとき（4 倍以上）は警告を出して 4 倍までにとどめる。
 */
export function fitFloraGeometry(v: FloraVariant, ref: THREE.BufferGeometry): { geo: THREE.BufferGeometry; far: THREE.BufferGeometry | null } {
  ref.computeBoundingBox();
  const rb = ref.boundingBox!;
  const gb = v.std.boundingBox!;
  const gh = gb.max.y - gb.min.y, rh = rb.max.y - rb.min.y;
  let s = gh > 1e-4 && rh > 1e-4 ? rh / gh : 1;
  if (s > 4 || s < 0.25) { console.warn(`景色モデルの高さが手続き生成の形と大きく違います: ${v.slot} 倍率 ${s.toFixed(2)}`); s = Math.min(4, Math.max(0.25, s)); }
  const cx = (gb.min.x + gb.max.x) / 2, cz = (gb.min.z + gb.max.z) / 2;
  const fit = (g: THREE.BufferGeometry) => {
    const c = g.clone();
    c.translate(-cx, -gb.min.y, -cz);
    c.scale(s, s, s);
    c.translate(0, rb.min.y, 0);
    c.computeBoundingBox();
    c.computeBoundingSphere();
    return c;
  };
  return { geo: fit(v.std), far: v.far ? fit(v.far) : null };
}
