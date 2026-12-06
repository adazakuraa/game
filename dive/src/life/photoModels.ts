/**
 * 写真風の魚：取得と状態の管理（PHOTO-MODEL-INTEGRATION-DESIGN §2・§3・§5）。
 * GLB は HTML に埋め込まず、`dive/fish/` から実行時に取る。取れない・壊れている・オフ・予算超過なら手続き生成のまま。
 * 画面の中身の差し替えは creatures.ts が行う（ここは読み込みと保持だけ）。
 */
import { parsePhotoGlb, type PhotoModel } from './photoGlb';
import { PHOTO_MANIFEST } from './photoManifest.gen';

export const PHOTO = {
  /** 同時に取りに行くファイル数 */
  parallel: 2,
  /** 読み込み時の縮小の上限（本体 / 軽量版）。試作の画像はどちらも 2048×1280。PC の本体は縮小しない */
  mobile: { hi: [1024, 640], lo: [512, 320] } as { hi: [number, number]; lo: [number, number] },
  pc: { hi: null, lo: [1024, 640] } as { hi: null; lo: [number, number] },
  /** 写真テクスチャの上限（描き込みテクスチャの KEEP.texMB とは別枠） */
  budgetMobileMB: 96,
  budgetPcMB: 256,
};

/** 1 つのモデルを共有する種（種 id → モデル id） */
export const PHOTO_ALIAS: Record<string, string> = { hikarikinme2: 'hikarikinme' };
/** 強制的に手続き生成にする種（出来の悪いモデルを 1 行で戻す） */
export const PHOTO_DENY = new Set<string>([]);

export type PhotoLevel = { model: PhotoModel; image: ImageBitmap };
export type PhotoAssets = { hi: PhotoLevel; lo: PhotoLevel; bytes: number };

type Entry = { state: 'idle' | 'loading' | 'ready' | 'failed'; assets?: PhotoAssets };

const KEY = 'blue-depths-photo';
const CACHE = 'blue-depths-fish';

const entries = new Map<string, Entry>();
const queue: string[] = [];
let running = 0;
let stored = true;
let urlOff = false;
let base: string | null = null;
let mobile = true;

if (typeof window !== 'undefined') {
  try { stored = localStorage.getItem(KEY) !== '0'; } catch { /* 保存が使えない */ }
  urlOff = new URLSearchParams(window.location.search).get('photo') === '0';
  mobile = window.matchMedia?.('(pointer: coarse)').matches ?? true;
  // `--page` の出力（dive/play.html）にだけ meta がある。開発サーバーは dive/ をそのまま配る
  base = document.querySelector<HTMLMetaElement>('meta[name="fish-base"]')?.content ?? (import.meta.env.DEV ? 'fish/' : null);
  if (window.location.protocol === 'file:') base = null;
}

/** この公開版で写真風の魚が使えるか（設定の行を出すかどうか） */
export function photoAvailable(): boolean { return base !== null && typeof createImageBitmap === 'function'; }
export function photoEnabled(): boolean { return photoAvailable() && stored && !urlOff; }
export function photoSetting(): boolean { return stored && !urlOff; }
export function setPhotoSetting(on: boolean): void {
  stored = on;
  urlOff = false;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 保存が使えない */ }
}

/** 種 id のモデル id。目録に無い・拒否リストなら null */
export function photoIdOf(speciesId: string): string | null {
  const id = PHOTO_ALIAS[speciesId] ?? speciesId;
  return !PHOTO_DENY.has(speciesId) && Object.prototype.hasOwnProperty.call(PHOTO_MANIFEST, id) ? id : null;
}

function heldBytes(): number {
  let b = 0;
  for (const e of entries.values()) b += e.assets?.bytes ?? 0;
  return b;
}

/** 読み込み後の画像（縮小後・ミップ込み）の大きさの見積もり。`load` の `bytes` と同じ式 */
function estimateBytes(id: string): number {
  const m = PHOTO_MANIFEST[id];
  const size = mobile ? PHOTO.mobile : PHOTO.pc;
  const one = (tex: [number, number], max: [number, number] | null) => {
    const w = max && tex[0] > max[0] ? max[0] : tex[0];
    const h = max && tex[0] > max[0] ? Math.round((tex[1] * max[0]) / tex[0]) : tex[1];
    return w * h * 4 * (4 / 3);
  };
  return one(m.hi.tex, size.hi) + one(m.lo.tex, size.lo);
}

/** 読み込み中（まだ heldBytes に入っていない）の見積もりの合計。これを数えないと、近くの種が一斉に予約されて上限を大きく超える（P3 の実測：PC で 594MB） */
function pendingBytes(): number {
  let b = 0;
  for (const [id, e] of entries) if (e.state === 'loading') b += estimateBytes(id);
  return b;
}

/** 使える状態の中身。オフ・未読み込み・失敗なら null */
export function photoAssets(speciesId: string): PhotoAssets | null {
  const id = photoEnabled() ? photoIdOf(speciesId) : null;
  return (id && entries.get(id)?.assets) || null;
}

/** 読み込みを予約する（何度呼んでもよい） */
export function requestPhoto(speciesId: string): void {
  const id = photoEnabled() ? photoIdOf(speciesId) : null;
  if (!id) return;
  const e = entries.get(id) ?? { state: 'idle' };
  entries.set(id, e);
  if (e.state !== 'idle') return;
  // 読み込み済み＋読み込み中＋この種の見積もりが上限を超えるなら予約しない（idle のまま。枠が空けば次の呼び出しで予約される）
  if (heldBytes() + pendingBytes() + estimateBytes(id) > (mobile ? PHOTO.budgetMobileMB : PHOTO.budgetPcMB) * 1048576) return;
  e.state = 'loading';
  queue.push(id);
  pump();
}

/** その種の画像を捨てる（メッシュを解放した時）。次に近づいたら取り直す（キャッシュから） */
export function releasePhoto(speciesId: string): void {
  const id = photoIdOf(speciesId);
  const e = id ? entries.get(id) : undefined;
  if (!e?.assets) return;
  e.assets.hi.image.close();
  e.assets.lo.image.close();
  e.assets = undefined;
  e.state = 'idle';
}

/** 組み立てに失敗した種は、このセッションではもう使わない */
export function failPhoto(speciesId: string): void {
  releasePhoto(speciesId);
  const id = photoIdOf(speciesId);
  if (id) entries.set(id, { state: 'failed' });
}

export function photoStats(): { ready: number; loading: number; failed: number; bytes: number } {
  const s = { ready: 0, loading: 0, failed: 0, bytes: heldBytes() };
  for (const e of entries.values()) if (e.state !== 'idle') s[e.state]++;
  return s;
}

function pump(): void {
  // 同時に parallel 種まで（1 種の中は軽量版 → 本体の順なので、同時に取るファイルも parallel まで）
  while (running < PHOTO.parallel && queue.length) {
    const id = queue.shift()!;
    const e = entries.get(id)!;
    running++;
    void load(id)
      .catch(() => load(id)) // 再試行は 1 回だけ
      .then((assets) => { e.assets = assets; e.state = 'ready'; })
      .catch((err) => { e.state = 'failed'; console.warn('写真風モデルを読めません:', id, err); })
      .finally(() => { running--; pump(); });
  }
}

async function load(id: string): Promise<PhotoAssets> {
  const v = PHOTO_MANIFEST[id].v;
  const size = mobile ? PHOTO.mobile : PHOTO.pc;
  const lo = await level(`${base}${id}_lo.glb?v=${v}`, size.lo);
  let hi: PhotoLevel;
  try { hi = await level(`${base}${id}.glb?v=${v}`, size.hi); } catch (err) { lo.image.close(); throw err; }
  const bytes = [hi, lo].reduce((a, l) => a + l.image.width * l.image.height * 4 * (4 / 3), 0);
  return { hi, lo, bytes };
}

async function level(url: string, max: [number, number] | null): Promise<PhotoLevel> {
  const model = parsePhotoGlb(await fetchBytes(url));
  const opts: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const blob = new Blob([model.image as BlobPart], { type: model.imageType });
  let image = await createImageBitmap(blob, opts);
  if (max && image.width > max[0]) {
    const h = Math.round((image.height * max[0]) / image.width); // 縦横比は保つ
    image.close();
    image = await createImageBitmap(blob, { ...opts, resizeWidth: max[0], resizeHeight: h, resizeQuality: 'high' });
  }
  return { model, image };
}

/** Cache Storage にあればそれを使う（URL に内容のハッシュが付くので古くならない）。使えない環境は普通の fetch */
async function fetchBytes(url: string): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try { cache = 'caches' in window ? await caches.open(CACHE) : null; } catch { cache = null; }
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) {
    const buf = await hit.arrayBuffer();
    try { parsePhotoGlb(buf); return buf; } catch { await cache!.delete(url); }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  if (cache) {
    const copy = res.clone();
    const path = url.split('?')[0];
    void (async () => {
      // 同じファイルの古い版を消してから入れる
      for (const k of await cache!.keys()) if (k.url.split('?')[0].endsWith('/' + path)) await cache!.delete(k);
      await cache!.put(url, copy);
    })().catch(() => {});
  }
  return res.arrayBuffer();
}
