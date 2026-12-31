/**
 * Rendering budget of Phase 8 (docs/PHASE8-DESIGN.md §6): how many pixels are drawn and how the
 * resolution follows the frame time.
 */
export const RENDER = {
  /** 【画素数の上限】canvas pixels never exceed this */
  maxPixels: 900_000,
  /** 【画素数の下限】the adaptive resolution stops here */
  minPixels: 300_000,
  /** pixel-ratio step of one adjustment */
  step: 0.15,
  /** frames between two checks */
  checkFrames: 90,
  /** average frame time (ms) above which the resolution drops */
  slowMs: 36,
  /** average frame time (ms) below which the resolution may rise ... */
  fastMs: 24,
  /** ... after this many checks in a row */
  fastChecks: 3,
  /** longest the dive's black screen waits for shaders to compile (ms) */
  warmMaxMs: 2500,
};

/** 【影を落とすもの】§6.3-①: only what is near casts a sun shadow */
export const SHADOW = {
  /** half width (m) of the square the sun's shadow camera covers */
  half: 15,
  /** flora cells closer than this cast (S8: 30 -> 16, just past the shadow camera's 15 m half width;
   *  at 30 the §6.1 shadow-pass caps were unreachable) */
  floraDist: 16,
  /** creatures at least this long (m) ... */
  creatureSize: 0.6,
  /** ... with an individual closer than this cast */
  creatureDist: 20,
};

/** 【植生の遠景】§6.3-②: scatter cells and the distance where the coarse geometry takes over */
export const FLORA_LOD = { maxCell: 35, farDist: 25, /** 2026-12-14「視界に入るものはすべて高精細」：GLB の景色が遠景の簡易形（`_far`）に落ちる距離（m）。Infinity＝落とさない（描く距離まで標準の形）。reef で三角形が約 87 万→約 180 万に増える。重い時は 25（従来）や 45（霧で見え方が 2 割以下）へ戻す。URL `?floraFar=1` で従来の距離 */ glbFarDist: Infinity, /** ダイブ開始で景色モデルの読み込みを待つ上限（ms）。超えたら待たずに入る（そろうまで手続き生成の景色は隠す） */ waitMs: 4000 };

/** 【小物の表示距離】§6.3-④: chests, finds and request boxes beyond this are not drawn */
export const PROP_VIEW = 60;

/** 【生成済みの種】§6.3-⑥: meshes kept at once, and how long a species must have been away to be dropped */
export const KEEP = { species: 260, idleSec: 90, texMB: 11, idleTexSec: 10 };
// Phase 9 S7: texMB caps the species' painted maps (RGBA, no mipmaps) so that with the 8 MB impostor atlas the
// creatures stay within the 20 MB of §6.1 (120 species of 320x160 river fish alone were 20.2 MB). Only species
// away for idleTexSec or longer are dropped for it; the nearby ones are never evicted.

/** 【遠い個体の間引き】§6.3-⑦: beyond `mid` every 2nd frame, beyond `far` every 4th (time is accumulated) */
export const THIN = { mid: 25, far: 45, maxDt: 0.2 };

/**
 * 【生き物の LOD】§1.1: level by the body's height on screen (px at the highest resolution of the device):
 * L0 from `l0` up, L1 between, L2 (atlas card) below `l2`. Going down needs `hyst` less (25.5 / 10.2 px).
 * 2026-12-13（試行）：120/24 → 30/12。通常の遊泳では L0 がほぼ出なかったため（要確認事項 LOD-1〜5）。実機で見て決める。戻すなら 120/24。
 */
/** near：自分からこの距離（m）以内の個体は大きさによらず L0（高精細）。2026-12-14 に 8→12→50 m（範囲方式。ユーザー方針「見える魚はすべて高精細」。霧 FogExp2 0.03 で 50 m は見え方が約 10%＝見える限界）。preload：ダイブ開始の先読みで待つ範囲 m。0 で無効。pre：（2026-12-14 本体が届くまで描かない方式）描く距離（drawCut）のさらに外側 m まで、近づく種の本体を先に取る余白 */
export const LOD = { l0: 30, l2: 12, hyst: 0.15, near: 50, preload: 12, pre: 30 };

/** 【遠景のカード】§1.3: the shared atlas (cells of 128×64), cells drawn per frame, first capacity, card margin */
export const IMPOSTOR = { atlasW: 2048, atlasH: 1024, cols: 16, rows: 16, supersample: 2, perFrame: 4, capacity: 1024, margin: 0.05, gain: 1.25 };

/** 潜る前の読み込みを短くするための値（2026-12-31 本人指示「ロードが長すぎる」） */
export const LOAD = {
  /** ダイブログが覆っている間、海を何コマに 1 回描くか */
  coveredRenderEvery: 8,
  /** 暗転中に地形を作る 1 コマの持ち時間 ms（画面の動きは CSS なので止まって見えない） */
  terrainMsPerFrame: 24,
};
