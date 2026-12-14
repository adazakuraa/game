/**
 * 写真風の魚：取得と状態の管理（PHOTO-MODEL-INTEGRATION-DESIGN §2・§3・§5）。
 * GLB は HTML に埋め込まず、`dive/fish/` から実行時に取る。取れない・壊れている・オフ・予算超過なら手続き生成のまま。
 * 画面の中身の差し替えは creatures.ts が行う（ここは読み込みと保持だけ）。
 */
import { parsePhotoGlb, type PhotoModel } from './photoGlb';
import { PHOTO_MANIFEST } from './photoManifest.gen';

export const PHOTO = {
  /** 同時に取りに行くファイル数 */
  parallel: 6, // 2026-12-14：3→6（待ち行列が長く、近くの種の軽量版が届くのが遅かったため）
  /** 読み込み時の縮小の上限（本体 / 軽量版）。試作の画像はどちらも 2048×1280。PC の本体は縮小しない */
  mobile: { hi: [1024, 640], lo: [512, 320] } as { hi: [number, number]; lo: [number, number] },
  pc: { hi: [1536, 960], lo: [512, 320] } as { hi: [number, number]; lo: [number, number] }, // 2026-12-14：PC の本体も縮小（2048×1280 は 1 種 14MB で、見える魚すべてを本体にすると持ちきれない）
  /** 本体（高精細）を同時に持てる種数。軽量版は全種ぶん持てるように、残りの予算を軽量版に回す（段階読み込み。設計 §5.1・P3 の実測：本体＋軽量版を一括で持つと PC で約 15 種しか写真風にならなかった） */
  hiMaxMobile: 1000, // 2026-12-14：種数の上限は実質撤廃（ユーザー決定）。メモリは下の予算だけで守る
  hiMaxPc: 1000,
  /** 写真テクスチャの上限（描き込みテクスチャの KEEP.texMB とは別枠） */
  /** 光沢の抑え（全種一律。写真に光と影が焼き込まれているので、鏡面は弱く）。材質は creatures.ts の makeMaterial の photo 分岐。目（vFin>1.5）の映り込みはシェーダ側で別に残す */
  matte: { roughness: 0.95, metalness: 0, envMapIntensity: 0.12 },
  budgetMobileMB: 360, // 2026-12-14：192→360（見える魚すべてを本体にする方針。1 種 3.5MB×約 60 種＋軽量版）。実機で落ちる／重いなら下げる
  budgetPcMB: 800,
};

/**
 * 写真風の魚の「見た目の長さ」の倍率（試験適用：改良サンプル 50 種だけ。ユーザーの実機確認後に他の種へ広げる）。
 * 倍率の所在：GLB の埋め込み寸法ではない（読み込み時に体長 1 へ正規化。photoGlb.ts）。表示の大きさは個体の `a.s`（種の全長 × 0.85〜1.15）の
 * そのまま。手続き生成の体は尾が z −0.669〜0.5（長さ 1.169）まで伸びるので、同じ `a.s` でも写真風は見た目が約 85%（設計書 §3）。
 * その差を戻す倍率。見た目だけで、当たり・撮影の評価・出現・行動は `a.s` のまま。1 にすれば元に戻る（この表から外す）。
 */
export const PHOTO_SIZE_K = 1.169;
export const PHOTO_SIZE_IDS = new Set<string>(['aburahaya', 'adeyakko', 'ainame', 'akaei2', 'akahachihaze', 'akame', 'akasasanoha', 'akebonohaze', 'aobudai', 'aobudai2', 'boxfish', 'dokutsubeni', 'dunkleosteus', 'fuusenuo', 'hanagoi', 'hanahaze', 'himefuedai', 'himetsubameuo', 'honbera', 'hoshigonbe', 'houbou', 'houraieso', 'ishigakidai2', 'isokasago', 'isomaguro', 'ittencho', 'kamasubera', 'kamatsuka', 'katakuchi', 'kelpgreenling', 'kelprockfish', 'kinsenishimochi', 'koroda', 'kurodai', 'kyusen', 'mizuuo', 'nettaisuzu', 'obitensu', 'okizayori', 'onidaruma', 'otomebera', 'ruriyakko', 'soushihagi', 'sujiara', 'tengumodoki', 'teresu', 'tsumuburi', 'tsunohatatate', 'yashahaze', 'yosujifuedai']);
/**
 * 補正を掛ける種の `kind`（2026-12-13：サンプル 50 種だけだった補正を、写真風の魚（kind `fish`）の全種へ広げた。ユーザーの判断
 * 「50 種以外も 1 倍の大きさになるように」）。1.169 は魚の手続き生成の体（尾まで 1.169）に合わせた値なので、魚以外（エイ・ウミガメ・
 * エビ・タコ・イカ・クラゲ・ウミウシなど、体の作りと長さの取り方が別）には掛けていない。掛けるなら kind をここへ足す（要確認事項 SIZE-1）。
 */
export const PHOTO_SIZE_KINDS = new Set<string>(['fish']);
/**
 * 2026-12-14（ユーザー決定・確定）：体の見た目は **「図鑑どおりの見た目」の 1.1 倍**（ユーザーが 1.2 から再決定）。写真風の全種（魚も魚以外も）に同じ 1.1 を掛ける。
 * 「図鑑どおりの見た目」は、魚が補正 `PHOTO_SIZE_K`（1.169。手続き生成の体の長さに合わせた値）を掛けた状態、魚以外は補正なし（1.0）の状態。
 * したがって描画の倍率は **魚＝1.169×1.1＝約 1.286、魚以外＝1.1**。補正の値そのものを 1.1 に置き換えてはいけない（魚が約 6% 小さくなる）。
 * 描画の倍率・LOD の h・本体の取得判定は全部 `rt.sizeK` を使う。当たり・撮影の評価・出現・行動は `a.s`（図鑑値）のまま。
 * 手続き生成の体の長さは魚で 1.169 なので、差し替え前（手続き生成）は 1.1 を掛ければ写真風と同じ見た目になる（`PHOTO_PROC_K`）。
 */
export const PHOTO_VISUAL = 1.1;
export const PHOTO_PROC_K = PHOTO_VISUAL;
export function photoSizeK(speciesId: string, kind = 'fish'): number { return (PHOTO_SIZE_IDS.has(speciesId) || PHOTO_SIZE_KINDS.has(kind) ? PHOTO_SIZE_K : 1) * PHOTO_VISUAL; }

/** 1 つのモデルを共有する種（種 id → モデル id） */
export const PHOTO_ALIAS: Record<string, string> = { hikarikinme2: 'hikarikinme' };
/** 強制的に手続き生成にする種（出来の悪いモデルを 1 行で戻す） */
/**
 * 上から撮った形で作られているが `swim.view` を持たない円盤型（エイ・カレイ・アンコウ・ウミウシ）。読み込み時に水平に寝かせる（photoGlb.ts `top`）。
 * 工場の GLB は x＝前・y＝翼幅・z＝厚み（背は −z 側。目が −z 側に付いている）なので、`flip` で前後軸まわりに 180° 回して背を上へ向ける。
 * 見分け方：`extras.swim.flat === true` で `view` が無いもの（エイ類・ヒラメ・マガレイ・アンコウ・ウミウシ 6 種）。`view: 'top'` の GLB（カニ・ヒトデなど）は目が無く、
 * 上下が対称なので触らない。新しい円盤型の GLB は工場側で `view: 'top'`（背が +z）を書いてもらうのが本筋（NONFISH-FACTORY-SPEC §1）。
 */
export const PHOTO_TOP = new Set<string>([
  'stingray', 'madaraei', 'yakkoei', 'gangiei', 'manta', 'madaratobiei', 'ushibanatobiei', // エイ
  'flounder', 'magarei', // ヒラメ・マガレイ
  'anko', // アンコウ
  'hanagasaumiushi', 'koiboumiushi', 'mikadoumiushi', 'sarasaumiushi', 'udefuritsuno', 'aominoumiushi', // ウミウシ
]);
/** `PHOTO_TOP` のうち左右を反転して読む種（GLB の目の側が種の実際と逆のもの）。ヒラメは左、カレイは右に目がある（手続き生成の `BATOID_SPEC.eyeSide` と同じ） */
export const PHOTO_MIRROR = new Set<string>(['magarei']);
export const PHOTO_DENY = new Set<string>([]);

export type PhotoLevel = { model: PhotoModel; image: ImageBitmap };
/** lo は必ずある。hi は近づいた種だけ（段階読み込み） */
export type PhotoAssets = { lo: PhotoLevel; hi?: PhotoLevel; bytes: number };

type Entry = { state: 'idle' | 'loading' | 'ready' | 'failed'; assets?: PhotoAssets; hiLoading?: boolean; hiFailed?: boolean; prio?: number };

const KEY = 'blue-depths-photo';
const CACHE = 'blue-depths-fish';

const entries = new Map<string, Entry>();
/** 通信の内訳（実機で通信が詰まっているかを見る用。診断表示 `?diag` に出る） */
const NET = { fetched: 0, netBytes: 0, netMs: 0, netMax: 0, cacheHits: 0, decodeMs: 0, jobs: 0 };
type Job = { id: string; level: 'lo' | 'hi' };
const queue: Job[] = [];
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

/** 読み込み後の画像（縮小後・ミップ込み）の大きさの見積もり。`bytesOf` と同じ式 */
function estimateBytes(id: string, lv: 'lo' | 'hi'): number {
  const t = PHOTO_MANIFEST[id][lv].tex;
  const max = (mobile ? PHOTO.mobile : PHOTO.pc)[lv];
  const w = max && t[0] > max[0] ? max[0] : t[0];
  const h = max && t[0] > max[0] ? Math.round((t[1] * max[0]) / t[0]) : t[1];
  return w * h * 4 * (4 / 3);
}
const bytesOf = (l: PhotoLevel): number => l.image.width * l.image.height * 4 * (4 / 3);

/** 読み込み中（まだ heldBytes に入っていない）の見積もりの合計。これを数えないと、近くの種が一斉に予約されて上限を大きく超える（P3 の実測：PC で 594MB） */
function pendingBytes(upTo = Infinity): number {
  let b = 0;
  // upTo：この距離（優先度）より遠い種の待ちは数えない。遠い種の待ち行列が予算を埋めて、近い種が断られないように（2026-12-14）
  for (const j of queue) if ((entries.get(j.id)?.prio ?? 1e5) <= upTo) b += estimateBytes(j.id, j.level);
  for (const j of active) b += estimateBytes(j.id, j.level);
  return b;
}
const active = new Set<Job>();
/** 読み込みの優先度：その種の一番近い個体の距離（m）。小さいほど先。呼ばれていない種は遠い扱い */
export function setPhotoPriority(speciesId: string, dist: number): void {
  const id = photoIdOf(speciesId);
  const e = id ? entries.get(id) : undefined;
  if (e) e.prio = dist;
}
function takeNext(): Job {
  let best = 0, bs = Infinity;
  for (let i = 0; i < queue.length; i++) {
    const j = queue[i];
    // 近い種から。本体は同じ距離なら軽量版より先（4 m 分だけ近い扱い）。遠い種の本体が、近い種の軽量版を追い越さないように（2026-12-14 の測定）
    const sc = (entries.get(j.id)?.prio ?? 1e5) - (j.level === 'hi' ? 4 : 0);
    if (sc < bs) { bs = sc; best = i; }
  }
  return queue.splice(best, 1)[0];
}

const budgetBytes = (): number => (mobile ? PHOTO.budgetMobileMB : PHOTO.budgetPcMB) * 1048576;
const hiMax = (): number => (mobile ? PHOTO.hiMaxMobile : PHOTO.hiMaxPc);
/** 本体を hiMax 種ぶん持つための予約（軽量版はこの分を除いた予算で持つ） */
function hiReserve(): number {
  const one = mobile ? 1024 * 640 * 4 * (4 / 3) : 1536 * 960 * 4 * (4 / 3);
  return Math.min(hiMax(), 12) * one; // 予約は最大 12 種ぶんで頭打ち（上限撤廃後も軽量版の枠が消えないように。24 だと本体が増えた時に近くの軽量版が断られた）
}
function hiCount(): number {
  let n = 0;
  for (const e of entries.values()) if (e.assets?.hi) n++;
  for (const e of entries.values()) if (e.hiLoading) n++;
  return n;
}

/** 使える状態の中身。オフ・未読み込み・失敗なら null。lo は必ずあり、hi は本体を読み込んだ種だけ */
export function photoAssets(speciesId: string): PhotoAssets | null {
  const id = photoEnabled() ? photoIdOf(speciesId) : null;
  return (id && entries.get(id)?.assets) || null;
}

/** 軽量版の枠が埋まりかけている（読み込み済み＋読み込み中が、軽量版の上限に近い）。本体を遠慮なく手放してよい合図 */
export function photoUnderPressure(): boolean {
  return heldBytes() + pendingBytes(60) > budgetBytes() - hiReserve() - 8 * 1048576;
}

/** 本体（hi）を取りに行く意味がもう無い（読み込み済み・失敗・モデル無し・オフ）。先読みの完了判定に使う */
export function photoHiSettled(speciesId: string): boolean {
  const id = photoEnabled() ? photoIdOf(speciesId) : null;
  if (!id) return true;
  const e = entries.get(id);
  return !!e && (e.state === 'failed' || !!e.hiFailed || !!e.assets?.hi);
}

/** 軽量版の読み込みを予約する（何度呼んでもよい） */
export function requestPhoto(speciesId: string): void {
  const id = photoEnabled() ? photoIdOf(speciesId) : null;
  if (!id) return;
  const e = entries.get(id) ?? { state: 'idle' };
  entries.set(id, e);
  if (e.state !== 'idle') return;
  // 読み込み済み＋読み込み中＋この種の見積もりが（本体用の予約を除いた）上限を超えるなら予約しない（idle のまま。枠が空けば次の呼び出しで予約される）
  if (heldBytes() + pendingBytes(e.prio ?? 1e5) + estimateBytes(id, 'lo') > budgetBytes() - hiReserve()) return;
  e.state = 'loading';
  queue.push({ id, level: 'lo' });
  pump();
}

/** 本体（高精細）の読み込みを予約する。軽量版が読み込み済みで、本体の枠（hiMax 種）と予算に空きがある時だけ */
export function requestPhotoHi(speciesId: string): void {
  const id = photoEnabled() ? photoIdOf(speciesId) : null;
  const e = id ? entries.get(id) : undefined;
  if (!id || !e || e.state !== 'ready' || !e.assets || e.assets.hi || e.hiLoading || e.hiFailed) return;
  if (hiCount() >= hiMax()) return;
  if (heldBytes() + pendingBytes(e.prio ?? 1e5) + estimateBytes(id, 'hi') > budgetBytes()) return;
  e.hiLoading = true;
  queue.unshift({ id, level: 'hi' }); // 本体は近づいている種のものなので先に
  pump();
}

/** 本体だけ捨てる（遠ざかった種。軽量版は残す）。メッシュは呼び出し側が作り直す */
export function releasePhotoHi(speciesId: string): void {
  const id = photoIdOf(speciesId);
  const e = id ? entries.get(id) : undefined;
  if (!e?.assets?.hi) return;
  e.assets.hi.image.close();
  e.assets = { lo: e.assets.lo, bytes: bytesOf(e.assets.lo) };
}

/** その種の画像を全部捨てる（メッシュを解放した時）。次に近づいたら取り直す（キャッシュから） */
export function releasePhoto(speciesId: string): void {
  const id = photoIdOf(speciesId);
  const e = id ? entries.get(id) : undefined;
  if (!e?.assets) return;
  e.assets.hi?.image.close();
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

export function photoStats(): { ready: number; loading: number; failed: number; hi: number; bytes: number; net: typeof NET } {
  const s = { ready: 0, loading: 0, failed: 0, hi: 0, bytes: heldBytes(), net: NET };
  for (const e of entries.values()) { if (e.state !== 'idle') s[e.state]++; if (e.assets?.hi) s.hi++; }
  return s;
}

function pump(): void {
  // 同時に parallel 件まで
  while (running < PHOTO.parallel && queue.length) {
    const job = takeNext();
    const e = entries.get(job.id)!;
    running++;
    active.add(job);
    void loadLevel(job.id, job.level)
      .catch(() => loadLevel(job.id, job.level)) // 再試行は 1 回だけ
      .then((lv) => {
        if (job.level === 'lo') { e.assets = { lo: lv, bytes: bytesOf(lv) }; e.state = 'ready'; }
        else if (e.assets && e.state === 'ready') { e.assets = { lo: e.assets.lo, hi: lv, bytes: bytesOf(e.assets.lo) + bytesOf(lv) }; }
        else lv.image.close(); // 読み込み中に軽量版ごと捨てられた
      })
      .catch((err) => {
        if (job.level === 'lo') e.state = 'failed';
        else e.hiFailed = true; // 本体だけ失敗した種は軽量版のまま使い続ける（このセッションでは本体を取り直さない）
        console.warn('写真風モデルを読めません:', job.id, job.level, err);
      })
      .finally(() => { if (job.level === 'hi') e.hiLoading = false; active.delete(job); running--; pump(); });
  }
}

async function loadLevel(id: string, lv: 'lo' | 'hi'): Promise<PhotoLevel> {
  const v = PHOTO_MANIFEST[id].v;
  const size = mobile ? PHOTO.mobile : PHOTO.pc;
  return level(`${base}${id}${lv === 'lo' ? '_lo' : ''}.glb?v=${v}`, size[lv], PHOTO_TOP.has(id), PHOTO_MIRROR.has(id));
}

async function level(url: string, max: [number, number] | null, top = false, mirror = false): Promise<PhotoLevel> {
  const bytes = await fetchBytes(url);
  const td = performance.now();
  const model = parsePhotoGlb(bytes, top ? { top: true, flip: true, mirror } : {});
  const opts: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const blob = new Blob([model.image as BlobPart], { type: model.imageType });
  let image = await createImageBitmap(blob, opts);
  if (max && image.width > max[0]) {
    const h = Math.round((image.height * max[0]) / image.width); // 縦横比は保つ
    image.close();
    image = await createImageBitmap(blob, { ...opts, resizeWidth: max[0], resizeHeight: h, resizeQuality: 'high' });
  }
  NET.decodeMs += performance.now() - td; NET.jobs++;
  return { model, image };
}

/** Cache Storage にあればそれを使う（URL に内容のハッシュが付くので古くならない）。使えない環境は普通の fetch */
async function fetchBytes(url: string): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try { cache = 'caches' in window ? await caches.open(CACHE) : null; } catch { cache = null; }
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) {
    NET.cacheHits++;
    const buf = await hit.arrayBuffer();
    try { parsePhotoGlb(buf); return buf; } catch { await cache!.delete(url); }
  }
  const t0 = performance.now();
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
  const buf = await res.arrayBuffer();
  const dt = performance.now() - t0;
  NET.fetched++; NET.netBytes += buf.byteLength; NET.netMs += dt; NET.netMax = Math.max(NET.netMax, dt);
  return buf;
}
