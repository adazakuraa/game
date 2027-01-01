import * as THREE from 'three';
import { MISSION, Missions, type MissionCtx } from './missions';
import { BOARD_DAY, Kitchen, unlockNames, type LandSave, type Morning } from './kitchen';
import { CHAPTERS, PROLOGUE, SCENES, TUTORIAL, TUTORIAL_AIR, TUTORIAL_POINT, type SceneId, type StoryState } from './story';
import { SCENE_AT, SCENE_CLUE, Scenes } from './scenes';
import { JOURNALS, JOURNAL_END } from './journals';
import { SPOT, SPOTS, spotFocus, spotHintDist, spotInView, spotOpen, type SpotDef } from './spots';
import { RENDER, LOD, FLORA_LOD, LOAD } from './render';
import { setUwMobile } from '../render/underwater';
import { Diag } from '../ui/diag';
import { photoAssets, photoAvailable, photoIdOf, photoSetting, photoStats, setPhotoSetting } from '../life/photoModels';
import { makeQuest, placeQuestIn, QUEST, questArriveLine, questFarFromEntries, questThanksLine, type Quest } from './quests';
import { FIND_NAME, FINDS, Finds, openFind, type FindKind } from './finds';
import { buildHandSpear, buildKnife, buildSpeargun } from './gearModels';
import { BIG_KG, DISH, FISHING, fuguGradeOf, fuguScore, marketPrice, PENALTY, STORY, edibleInfo, isFugu, isGoodCatch, repelTier, fmtKg, nightOf, repLevel, timeLabel, weightOf, type Catch, type DishId } from './fishing';
import { AIR_TANK, evaluateShot, gradeOf, sAdvice, LEGACY_NEED, LEGACY_NEED_PCT, PHOTO, SHOP, yen, type GearId, type ShopItem } from './photoScore';
import { patchFogChunks, UW } from '../render/underwater';
import { LABWATER } from '../render/labwater/flag';
import { LabWater } from '../render/labwater';
import { AREA_ENV } from '../world/areaEnv';
import { areaHeightRevision } from '../world/areaHeight';
import { VolumeTerrain } from '../world/volumeTerrain';
import { resolveVolume } from '../world/volumeMove';
import { patchAt } from '../world/volumes';
import type { AreaPlace } from '../world/areaPlace';
import { LabAreas, areaKeysForPoint, labAreaIds, labAreasOn } from '../world/labAreas';
import { areaAt } from '../world/areaPlace';
import { rebuildHomes, restoreHomes, snapshotHomes, type HomesSnap } from '../world/areaHomes';
import { nominalDepth, nominalRange } from '../world/areaGame';
import { registerDemoAreaHeight, registerDemoVolume } from '../world/demoVolume';
import { Terrain } from '../world/terrain';
import { ESTUARY_WEDGE, Environment, NIGHTLIGHT, RIVER_WATER, ZONE_WATER } from '../world/environment';
import { Waterfall } from '../world/waterfall';
import { Flora } from '../world/flora';
import { Creatures, APPROACH, CURIOUS, OCTO, type PhotoTarget, type SpeciesRuntime } from '../life/creatures';
import { BAIT, dietOf, eatsBait, type BaitId } from './bait';
import { CHEST, CHEST_GEAR, CHESTS, Chests, type ChestGearId } from './chests';
import { WEATHER, WEATHER_COLOR, weatherMult as weatherMultOf, weatherMorning, weatherOf, type WeatherId } from './weather';
import { CARRY_SHARK, SPECIES, DEX_SPECIES, DEX_BY_ID, SPECIES_BY_ID, ZONE_ORDER } from '../life/species';
import { surfaceAt } from '../world/surface';
import { OBUCHI, obuchiAt, BLUEHOLE, CAVE_MOUTHS, caveMouthFrame, caveClampRoofAt, caveRoofAt, DIVE_POINTS, flowAt, FLOW_MIN_DEPTH, GATE, gateWeight, chartHeightAt, heightAt, RUINS, riverDist, SHORE_BLOCK, VENT, WATERFALL, WORLD, WRECK, zoneAt, ZONE_NAMES, type DivePoint } from '../world/layout';
import { Input } from '../core/input';
import { Audio } from '../core/audio';
import { Bgm, MENU_SONGS, type BgmMode } from '../core/bgm';
import { DIVE_AREAS } from '../core/bgmDive';
import { clamp, lerp } from '../utils/noise';
import { areaIdAt, siteOfPoint, type DiveSite } from './diveSite';
import { ASCENT, BoatTravel, DAWN, Dawn, PORT, routeFor } from '../ui/transit';
import { areaSilhouetteHtml } from '../ui/speciesSil';
import { areaTerrainSvg } from '../ui/areaTerrain';
import { applyAreaHero } from '../ui/areaHero';
import { NorenFx, type NorenTod } from '../ui/noren';
import { FinderFx, type FinderTarget } from '../ui/finder';
import { DiveLog, DIVE_LOG, type DiveLogInfo } from '../ui/diveLog';
import { DiveProbe } from './diveProbe';
import { Minimap } from '../ui/minimap';
import { TALK, TalkUI, type TalkLine } from '../ui/talk';
import { TOPLANE, TopLane } from '../ui/topLane';
import { ITEM_TIP_IDS, NIGHT_NO_LIGHT, NIGHT_REST, NO_LIGHT, repHowLines, baitLines, boardLines, claimLines, deepChartLines, introLines, kitchenLines, albumLines, praiseLines, replayLines, shopOpenLines } from './talks';
import { colliderCount, insideAny, resolveSphere } from '../world/colliders';
// DEBUG-PANEL:BEGIN（テスト用。完成版で削除）
import { debugOnlySetting, installDebugPanel } from './debug';
// DEBUG-PANEL:END

export type Save = LandSave & {
  /** dive points known (reached while diving, or from a chart) */
  discovered?: string[];
  /** current main-story chapter, and the last one whose briefing was read */
  storyMain?: number; storyRead?: number;
  /** special sights photographed */
  scenes?: Partial<Record<SceneId, { photo: string; t: number }>>;
  tutorial?: boolean;
  /** (136)：ウニ漁の初回チュートリアルを実施済みか（未実施のセーブは次にウニ漁へ潜ったときに実施。過去にウニ漁を遊んだ記録からは推定しない＝移行で勝手に実施済みにしない） */
  urchinTut?: boolean;
  /** 修正バッチ2 F4：見た吹き出しの台本 ID（一度きり） */
  talked?: string[];
  /** 修正バッチ2 F5：機能解放・新アイテムの台本の既読移行（1 で移行済み） */
  talkMig?: number;
  /** 修正バッチ3 F3-3 (63)：ダイブショップが開いた（ロングフィン入荷、または旧セーブで利用済み）。一度開いたらずっと開く */
  shopOn?: boolean;
  /** the night-dive hint (needlefish rush at the light) has been shown */
  nightHint?: boolean;
  /** air tank upgrade level (AIR_TANK) */
  airLv?: number;
  /** requests on the notice board, and the ones taken */
  board?: Quest[];
  quests?: Quest[];
  /** the notice board has been mentioned by the landlady (shown on the boat), and its how-to has been read */
  boardOn?: boolean; boardIntro?: boolean;
  questsDone?: number;
  /** Phase 2: gear already in stock under the old dex-share (%) rule, kept in stock; and the migration mark */
  stocked?: string[]; announced?: string[]; p1?: 1; p2?: 1;
  /** Phase 3: chapters cleared whose reward has not been received yet; dive points swum into; photo spots already paid */
  storyClaim?: number[]; mapFix?: 1; visited?: string[]; spots?: string[];
  /** 撮った写真スポットの写真（id → 画像）。タップで見られる */
  spotPhotos?: Record<string, string>;
  /** Phase 5: treasure chests opened, and sights named by a chest's notebook page */
  chests?: string[]; sceneHints?: SceneId[];
  /** 修正バッチ2 F8 (3)：拾った手記（拾った順）。sceneHints から読み込み時に作る（sceneHints も残す） */
  journals?: { scene: SceneId; t: number }[];
  /** 修正バッチ2 (1): HUD button sizes (device preference; progress resets keep it) */
  ui?: { shutter: number; ctl: number; base?: number };
 found: Record<string, { photo: string; depth: number; t: number; score?: number }>; dives: number; maxDepth: number; muted?: boolean; money?: number; owned?: string[]; earned?: number };
type Shot = { photo: string; depth: number; score: number; grade: string; value: number; isNew: boolean };
/** F8 (20)：光景に出会えたときの表示。主役が画面内・dist m 以内に入った瞬間に帯を bannerSec 秒。編集長のひとこと（初回の光景だけ別の文） */
/** タイトルのコンティニューから潜ってホームに着くまで（ms） */
const TITLE_DIVE_MS = 3000;
/** タイトル・メニューの BGM の既定（ラウンジ風） */
const BGM_DEFAULT_SONG = 'G12';
/** 潜水中に BGM を流すか（2026-12-11 本人決定：流さない。潜水用の曲はホームなどの曲として設定から選べる） */
const BGM_IN_DIVE = false;
/** しおさい亭に出入りするときの BGM のフェード（秒） */
const BGM_INN_FADE = { out: 2.4, in: 2.6 };
/** エリアの境目：前の曲が消える秒・次の曲が入る秒（重ねて交差させる）・新しい場所にいてから切り替えるまでの秒 */
const BGM_AREA_FADE = { out: 4, in: 4.5, stay: 1.5 };
/** 起動のローディング（LD1）を少なくとも出しておく時間（ヨットが真ん中まで走る長さ） */
const BOOT_MIN_MS = 2800;
const SCENE_SEE = { dist: 25, bannerSec: 3, lines: ['いい光景だ。落ち着いて、フレームに収めよう。', 'めったに見られない光景だよ。逃さずに撮ろう。', 'これは撮っておきたい。いい構図を探して。'] };

/** (136)：ウニ漁の初回チュートリアルのステップ（冒頭チュートリアルと同じ #coach の形）。完了条件は updateUrchinTutorial がステップ番号で見る */
const URCHIN_TUT: { text: string; praise: string }[] = [
  { text: '目の前にウニがいる。持ち替えボタンで銛に持ち替えて、ウニに近づいて狙ってみよう', praise: 'いいね！' },
  { text: '銛のボタンで3回突くと、ウニが岩からはがれる。はがしてみよう', praise: 'とれた！' },
  { text: 'ウニには種類がある。黒紫のムラサキウニと赤茶のアカウニは食べられる。でも、トゲの長いガンガゼと桃色のラッパウニは食べられないし、触ると刺さって痛い。気をつけて', praise: 'よし、ウニ漁をはじめよう！' },
];
/** (136)：最後の注意の文を読む時間（秒） */
const URCHIN_TUT_READ_SEC = 6;

/** (115)(116改)：写真スポット・光景に近づいたときのズームイン。発動距離 m（焦点・主役までの 3D 距離）・寄る／保つ／戻る秒・寄ったときの視野（元の fov × fovRatio） */
/** エリアを選んでから潜るまでのローディング画面の長さ（秒） */
const SPOTZOOM = { dist: 35, inSec: 0.45, holdSec: 0.9, outSec: 0.45, fovRatio: 0.45 };

/** (125)：依頼の現場の円に入ったときの短い停止（秒）と、依頼者の吹き出しの表示（秒）。停止中は updateDiver が止まり、エア・潜水時間・時計も進まない（ズームインと同じ扱い） */
const QUESTCUT = { sec: 2.6, bubbleSec: 5 };

/** (130)：別系統の表示が同じ瞬間に出る経路のずらし。光景の帯（SCENE_SEE.bannerSec = 3 秒）を読んでから編集長のひとことを出す */
const STAGGER = { sceneLineSec: 1.8 };

type State = 'loading' | 'start' | 'title' | 'diving' | 'paused' | 'result' | 'dex';

const SAVE_KEY = 'blue-depths-save-v1';
/** F6：拾い物の箱の海図に出さないエリア：入手元がほかにある（流氷＝ショップ・ブルーホール＝ショップ・水中洞窟＝しおさい亭・深海＝大気圧潜水服） */
const CHART_ONLY = new Set<string>([...GATE.areas, 'deep']);

/** 修正バッチ2 (8): air warnings — each shows once per dive (half-tank, then the last stretch), no constant blinking */
export const AIR_WARN = { halfFrac: 0.35, lastBar: 20, lastSec: 30 };
/** 修正バッチ2 (34): nitrogen narcosis — seconds spent below ~55 m before the diver blacks out */
/** エア切れの暗転：エア表示が 0 になってから視界の端が暗くなり、真っ暗になるまでの秒数 */
export const AIR_OUT = { sec: 5 };
export const NARCOSIS = { blackoutSec: 60, warnLeftSec: 20 };
/** 修正バッチ2 (1): HUD size settings (device preference, kept across progress resets) */
export const UI_SCALE = { min: 0.7, max: 1.3, step: 0.05, def: 1 };
/** (41) 基準サイズの改定（ui.base = 2）：旧 80%／75% がちょうどよかったので、これを新しい 100% にした（CSS 側の基準 px を ×0.8／×0.75 済み）。旧セーブは 新倍率 = 旧倍率 × 旧基準 ÷ 新基準 で換算 */
export const UI_REBASE = { ver: 2, shutter: 0.8, ctl: 0.75 };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** 漁協から借りるウニ用の銛（F7 (36)）。魚には使えない */
const LOAN_SPEAR = { ...FISHING.tools.hand, name: '漁協のヤス' };

/** 修正バッチ2 F2 (31): スティックの前後が縦にも進み始める視線の傾き（ラジアン） */
/** F3-4 (70)：視野。縦画面は横の視野 hTarget を目標に縦の fov を決め [portraitMin, portraitMax] で止める。横画面は据え置き */
const VIEW = { hTarget: (46 * Math.PI) / 180, portraitMin: 74, portraitMax: 86, landscape: 64 };
export const viewFov = (aspect: number): number =>
  aspect >= 1 ? VIEW.landscape : clamp((2 * Math.atan(Math.tan(VIEW.hTarget / 2) / aspect) * 180) / Math.PI, VIEW.portraitMin, VIEW.portraitMax);
const STICK = { vertFrom: (50 * Math.PI) / 180, vertFull: (70 * Math.PI) / 180 };

/** 新しいゲームの初期セーブ（F4-1 (77)：loadSave のフォールバックとデバッグの「リセット」で共用し、初期値の食い違いを防ぐ） */
export function freshSave(): Save {
  return { found: {}, dives: 0, maxDepth: 0, money: 0, owned: [], earned: 0, discovered: ['reef'], visited: ['reef'], storyMain: 0, storyRead: -1, airLv: 0, p1: 1, p2: 1, talked: [], talkMig: 1 };
}

/** 場所ごとの「写真」の背景（ホーム・潜る前のローディングで使う） */
const AREA_BG: Record<string, string> = {
  lagoon: 'linear-gradient(#8fd8cf,#3c9aa0 60%,#1d5f66)', reef: 'linear-gradient(#3aa9b8,#0f5a6e 60%,#06303e)', rocky: 'linear-gradient(#5a8f8a,#2c5652 60%,#14302d)',
  dropoff: 'linear-gradient(#1d5f8f,#0b2c4f 60%,#020c18)', deep: 'linear-gradient(#17407a,#091a3a 60%,#01050e)', cold: 'linear-gradient(#e6f4f6,#7fb3c2 30%,#1f4f66)',
  ruins: 'linear-gradient(#a99c78,#4d5a52 60%,#1c2a2c)', bluehole: 'linear-gradient(#2a6ad8,#0d2f78 60%,#020a24)', cave: 'linear-gradient(#566a70,#27353a 60%,#0a1114)',
  kelp: 'linear-gradient(#8ab060,#3c6a3a 60%,#16301c)', estuary: 'linear-gradient(#a3a56a,#5a6a3c 60%,#26301c)', river: 'linear-gradient(#7cc0cc,#36707c 60%,#16363e)',
};

/** 結果画面「ボートへ戻る」→ ホームの暗転（2026-12-08）。入り（暗くなる）と出（明ける）の秒 */
const RETURN_FADE = { inSec: 0.25, outSec: 0.5 };
/** 結果画面のあいだに、1 フレームで地形づくりに使ってよい時間 ms（最低 1 区画は作る） */
const RESULT_TERRAIN_MS = 6;

/** 画面の切り替えを見張る対象（開いているかどうかの組み合わせが変わったら、前の画面の通知を片づける） */
const SCREEN_IDS = ['title', 'dive-select', 'kitchen', 'shop', 'quests', 'album', 'dex', 'settings', 'result', 'journal', 'pause', 'hud', 'start'];

const _impV = new THREE.Vector3();
const _impD = new THREE.Vector3();

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(68, 1, 0.08, 1000);
  private terrain = new Terrain();
  /** 立体区画（庇・横穴を持つ地形。PR-2）のメッシュ。区画が無ければ何もしない */
  private volumes = new VolumeTerrain();
  /** ?labareas=... のときだけ。lab のエリアを世界に組み込む（PR-4〜）。null なら従来の世界 */
  private labAreas: LabAreas | null = null;
  private homesBase: HomesSnap | null = null;
  private mobileBuild = false;
  private env: Environment;
  /** ?labwater=1 のときだけ。lab の水の描画（PR-1）。null なら従来の描画 */
  private labWater: LabWater | null = null;
  private flora: Flora;
  private creatures: Creatures;
  private input: Input;
  private audio = new Audio();
  private bgm = new Bgm(() => this.audio.ctx);
  /** true のあいだは、場面に合わせた BGM の自動切り替えを止める（ローディング画面や暗転の演出が、フェードを自分で指揮するとき） */
  private bgmHold = false;
  private clock = new THREE.Clock();
  private state: State = 'loading';
  private save: Save;
  private yaw = 0;
  private pitch = 0;
  private vel = new THREE.Vector3();
  private air = 200;
  private airMax = 200;
  private diveTime = 0;
  private diveMaxDepth = 0;
  private pending = new Map<string, Shot>();
  private diveShots = 0;
  /** chapters whose S has already been shot on this dive: no more S advice for them (reset at dive start) */
  private sDoneCh = new Set<number>();
  private site: DiveSite = siteOfPoint(DIVE_POINTS[1]);
  private flowTmp = { x: 0, z: 0 };
  /** Phase 9 S2: air-use multiplier while swimming against the river's flow (1 .. 1.4), the toast flag, and the last flow felt */
  private flowAir = 1;
  private flowWarned = false;
  private waterfall!: Waterfall;
  private ads = false;
  private captureReq: PhotoTarget | null | undefined = undefined;
  private target: PhotoTarget | null = null;
  /** F4-6 (90)：トーストは上書きでなく待ち行列（表示中＋待ち）。表示の数え始めは shown、保留中は held */
  private toastCur: { text: string; kind: '' | 'warn' | 'danger'; dur: number; born: number; shown: number; held: boolean } | null = null;
  private toastQueue: { text: string; kind: '' | 'warn' | 'danger'; dur: number; born: number }[] = [];
  /** 今の画面の組み合わせ（state と開いている画面）。変わったら、前の画面で出た通知を片づける（2026-12-08） */
  private screenSig = '';
  private prevTickAt = 0;
  private topLane: TopLane | null = null;
  private discoverTimer = 0;
  private discoverAt = 0;
  private time = 0;
  private frame = 0;
  private titleT = 0;
  private narc = 0;
  /** Phase 6: seconds spent in the narcosis blackout band (narc >= 0.83) */
  private narcDeepT = 0;
  /** (12) the dex page was opened straight from a photo (discover card / result card) */
  private dexDirect = false;
  /** (8) which air warnings this dive has shown (1 = half, 2 = last) */
  private airWarned = 0;
  private airRate = 0.4;
  /** Phase 6: narcosis stage-2 disorientation: time left of the current instrument blur, and until the next */
  private narcBlur = 0;
  private narcBlurT = 0;
  private lastWarn = 0;
  /** Phase 9: last time the shore said "no further" */
  private lastShoreWarn = -99;
  /** Phase 5: last time the world's edge said "no further" */
  private lastEdgeWarn = -100;
  /** F6：海図のないエリアのゲート。この潜水の開始地点がもうエリアの中にあるとき（デバッグなど）は、その潜水だけゲートしない */
  private gateFree = new Set<string>();
  private lastGateWarn = -100;
  /** down-current cells for this dive (drop-off / blue water): centre, radius, sink speed m/s */
  private currents: { x: number; z: number; r: number; s: number }[] = [];
  private currentF = 0;
  private currentWarned = -100;
  private shake = 0;
  private lastClear = 20;
  private sonarBlips: { x: number; z: number; rare: boolean }[] = [];
  /** hit-stop: world freezes for a beat after a good shot */
  private freezeT = 0;
  private lastEncounter = -100;
  private coldWarned = -100;
  /** camera or spear in hand */
  private tool: 'camera' | 'spear' = 'camera';
  /** Phase 4: the day's weather on this dive, the bait selected, and its visible cloud */
  private weather: WeatherId = 'sunny';
  private baitKind: BaitId = 'krill';
  private baitPts: THREE.Points | null = null;
  private baitPtsT = 0;
  private reload = 0;
  private diveCatch: Catch[] = [];
  private spearT: ReturnType<Creatures['findSpearTarget']> = null;
  private spearFx!: THREE.Mesh;
  private spearAnim = -1;
  /** 銛が魚に届いた瞬間に出す手ごたえ（A案「ズシッ」）。突いた瞬間ではなく、銛・銛先の線が着いた瞬間に鳴らす（止めで線が出ないのを防ぐ） */
  private pendingHit: { kg: number; text: string; pos: THREE.Vector3 } | null = null;
  /** 突かれた魚：突いた位置にとどまって暴れ、そのまま引き寄せられてから消える（すぐ消えて手ごたえが消えないように）。pull は引き寄せの長さ（秒） */
  private impaled: { rt: SpeciesRuntime; agent: Parameters<Creatures['pluck']>[0]; pos0: THREE.Vector3; t: number; pull: number; hold: number; started: boolean; trickle: number; size: number } | null = null;
  private kickY = 0; // 縦の揺れ（突いた方向へ）。ヒットストップ中も動かすため、実時間（rawDt）で進める
  private rawDt = 0;
  private shakeClock = 0;
  private hitZoom = 0; // 突いた瞬間の押し込み（camera.zoom）
  private bloodPuffs: { m: THREE.Sprite; age: number; life: number; r0: number; r1: number; v: THREE.Vector3 }[] = [];
  private spearTo = new THREE.Vector3();
  /** dish eaten before this dive */
  private buff: DishId | null = null;
  private kitchen!: Kitchen;
  private noren!: NorenFx;
  /** ホームの「ダイブ」→ 選択画面の演出（ファインダー＋暗転） */
  private finder!: FinderFx;
  /** 潜る前のローディング（ダイブログ） */
  private diveLog!: DiveLog;
  /** 潜水の準備（シェーダの事前コンパイル。最大 RENDER.warmMaxMs）の完了。ダイブログが待つ */
  private diveWarm: Promise<unknown> = Promise.resolve();
  private coveredTick = 0;
  /** ダイブログ中の写真風モデルの先読み（beginDive が作る。使わない入り方では解決済み） */
  private divePreload: Promise<unknown> = Promise.resolve();
  private wantPreload = false;
  /** ダイブ開始の内訳の記録（実機の切り分け用。diveProbe.ts） */
  private diveProbe = new DiveProbe(() => this.renderer.info.programs?.length ?? 0);
  /** いまの時間帯（朝方・昼・夕方・夜）。暖簾の外の空の色に使う */
  private norenTod(): NorenTod { const l = timeLabel(this.save.clock ?? 0); return l === '朝' ? 'asa' : l === '昼' ? 'hiru' : l === '夕方' ? 'yu' : 'yoru'; }
  private scenes!: Scenes;
  private partView: SceneId | null = null;
  /** (116改)：ズームインの最中（対象のキー・経過秒・元の向きと視野・寄せ先の向き・対象位置の取り直し） */
  private spotZoom: { key: string; t: number; yaw0: number; pitch0: number; fov0: number; getPos: () => THREE.Vector3 } | null = null;
  /** (116改)：このダイブでズームインを出した対象（潜水ごとに各対象 1 回まで） */
  private zoomShown = new Set<string>();
  /** (125)：依頼の現場に入ったときの短い停止の最中（経過秒・長さ） */
  private questCut: { t: number; sec: number } | null = null;
  /** (125)：入り口の吹き出しを出した依頼の id（同じ依頼では潜水ごとに 1 回まで） */
  private questCutFor: string | null = null;
  private finds = new Finds();
  private diveFinds: FindKind[] = [];
  private pendingScenes = new Map<SceneId, { photo: string; pay: number }>();
  /** the sight the story staged for this dive (its circle shows from the start; lucky ones only once sensed) */
  private stagedScene: SceneId | null = null;
  /** photo spots shot this dive (paid on surfacing, first time only) */
  private pendingSpots = new Set<string>();
  private pendingSpotPhotos = new Map<string, string>();
  /** F8 (4)：このダイブで「見どころが近い…」が出たスポット（円はそこから出す） */
  private spotHinted = new Set<string>();
  /** F8 (20)：このダイブで「特別な光景」の帯を出した光景。帯が出ている残り秒 */
  private sceneAnnounced = new Set<SceneId>();
  private bannerT = 0;
  /** F8 (4)：章の光景の場所の手がかりを潜り始めに言ったか */
  private clueSaid = false;
  /** F8 (3)：浮上後に読む手記（拾った順）。結果画面を閉じたあとに 1 枚ずつ */
  private journalQueue: SceneId[] = [];
  /** first-person gear in hand */
  private vmHand!: THREE.Group;
  private vmGun!: THREE.Group;
  private vmGunShaft!: THREE.Mesh;
  /** the diver's knife (Phase 3: cutting the net off a turtle) */
  private vmKnife!: THREE.Group;
  private cutReady = false;
  /** Phase 5: permanent treasure chests, and the one within reach right now */
  private chests = new Chests();
  /** F3-2 (49)(53)：チュートリアルのダイブ（潜り始めから浮上まで）。光景・写真スポット・宝箱・ウミガメの演出・同行・依頼を止める */
  private tutDive = false;
  private chestReady: string | null = null;
  private pryIdx: number | null = null;
  /** F3-7 (72)：銛の先にある図鑑のウニ（ウニ漁の間だけ） */
  private pryWild: { rt: SpeciesRuntime; agent: Parameters<Creatures['pluck']>[0] } | null = null;
  private barJab = 0;
  /** first-dive tutorial: current step (-1 = off) */
  private tut = { step: -1, t: 0, moved: 0, looked: 0, praise: 0, down: 0, depth0: 0, repeat: 0, tapped: false, from: new THREE.Vector3() };
  /** (136)：ウニ漁の初回チュートリアルの状態（step -1＝実施していない／していない潜水）。冒頭チュートリアルとは別に持ち、表示は同じ #coach を使う */
  private uTut = { step: -1, t: 0, praise: 0 };
  private nightAnnounced = 0;
  private lastDt = 0;
  private questT = 0;
  /** the request whose task is running right now */
  private activeQuest: string | null = null;
  /** species photographed (B or better) in each zone this dive, for surveys */
  private surveySeen = new Map<string, Set<string>>();
  /** diner urchin harvest: a short dive that returns straight to the diner */
  private quick: { kind: 'urchin'; started: boolean; done?: boolean; ok?: boolean } | null = null;
  private missions!: Missions;
  /** request rewards earned this dive */
  private bonuses: { label: string; value: number }[] = [];
  private cold = 0;
  private dprCap = 1.5;
  private frameAvg = 16;
  /** adaptive pixel ratio asked for by the frame-time controller (Infinity = as sharp as the caps allow) */
  private dprWant = Infinity;
  /** consecutive fast checks, needed before the resolution is raised again */
  private dprFast = 0;
  /** on-screen performance readout (?diag or the debug row) */
  private diag: Diag;
  private paused = false;
  private reducedMotion = false;
  private stateBeforeDex: State = 'title';
  private photoCanvas = document.createElement('canvas');
  private fpsSamples: number[] = [];
  private minimap: Minimap | null = null;
  private tmpDir = new THREE.Vector3();
  /** M-0：showcaseView の個体の固定位置 */
  private showAnchor: THREE.Vector3 | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.alignBootBoat();
    void document.fonts?.ready.then(() => this.alignBootBoat());
    patchFogChunks();
    if (/[?&]sdfdemo=1(&|$)/.test(location.search)) registerDemoVolume(); // 検査用の立体区画（PR-2）
    if (/[?&]areademo=1(&|$)/.test(location.search)) registerDemoAreaHeight(); // 検査用のエリア高さ場の置き換え（PR-3）
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.mobileBuild = mobile;
    this.dprCap = mobile ? 1.5 : 2;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    // phones: single-sample shadows (no PCF) and one caustic layer (PHASE8-DESIGN §6.3-③)
    this.renderer.shadowMap.type = mobile ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    setUwMobile(mobile);
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setPixelRatio(this.targetDpr());
    this.diag = new Diag($('diag'), document.getElementById('diag-toggle') as HTMLButtonElement | null, this.renderer);
    this.photoCanvas.width = 320;
    this.photoCanvas.height = 240;

    const B: Record<string, number> = ((window as unknown as Record<string, unknown>).__BOOT_MS__ = {}) as Record<string, number>;
    let tm = performance.now();
    const mark = (k: string) => { const n = performance.now(); B[k] = Math.round(n - tm); tm = n; };
    mark('renderer');
    this.save = this.loadSave();
    this.audio.muted = !!this.save.muted;
    this.audio.unlock();   // はじめからサウンドは ON。ブラウザが許せばタイトルからすぐ鳴り、許さなければ最初のタップで鳴りはじめる
    this.scene.add(this.camera);
    this.env = new Environment(this.scene, this.camera, mobile);
    if (LABWATER) this.labWater = new LabWater(this.renderer, mobile);
    this.scene.environment = this.makeEnvMap();
    this.scene.environmentIntensity = 0.6;
    mark('env');
    this.scene.add(this.terrain.group);
    this.scene.add(this.volumes.group);
    { const ids = labAreaIds(); if (ids.length) { this.labAreas = new LabAreas(ids, mobile); this.scene.add(this.labAreas.group); } } // 景色（Flora）より先に：箱の中の今の景色を作らないため
    this.flora = new Flora();
    void this.flora.loadModels().then(() => { (window as unknown as { __floraModels?: string[] }).__floraModels = this.flora.modelStatus; }).catch((e) => console.warn("景色モデルの読み込みに失敗:", e));
    mark('flora');
    this.scene.add(this.flora.group);
    this.waterfall = new Waterfall(this.env.pointScale);
    this.scene.add(this.waterfall.group);
    this.homesBase = snapshotHomes(this.flora.homes); // lab のエリアを置く前の住みか点（エリアを入れ替えると戻す）
    this.creatures = new Creatures(this.flora.homes);
    this.flora.onHomesSynced = () => this.creatures.syncHomes(this.flora.movedHomes, this.flora.removedHomes); // 景色の GLB への差し替えで動いた・外れた住みか点に、魚の群れが追従する（CF-3）
    this.creatures.renderer = this.renderer; // draws the L2 atlas cells (PHASE8-DESIGN §1.3)
    mark('creatures');
    this.scene.add(this.creatures.group);
    this.missions = new Missions();
    this.scene.add(this.missions.group);
    this.scene.add(this.chests.group);
    this.missions.onRelease = () => this.creatures.stage.delete('turtle');
    this.missions.onEnd = (_kind, ok) => {
      if (this.activeQuest) {
        if (ok) this.completeQuest(this.activeQuest);
        this.activeQuest = null;
      }
      if (this.quick) {
        // back to the diner as soon as the harvest is over
        this.quick.done = true;
        this.quick.ok = ok;
        window.setTimeout(() => { if (this.state === 'diving' || this.state === 'paused') this.beginAscent(); }, 1600);
      }
    };
    this.spearFx = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.9, roughness: 0.28 }));
    this.spearFx.visible = false;
    this.spearFx.frustumCulled = false;
    this.scene.add(this.spearFx);
    this.scene.add(this.finds.group);
    this.scenes = new Scenes(this.creatures, this.flora.homes.coralTops);
    this.scene.add(this.scenes.group);
    // gear held in front of the mask (children of the camera)
    this.vmHand = buildHandSpear();
    const gun = buildSpeargun();
    this.vmGun = gun.gun;
    this.vmGunShaft = gun.shaft;
    this.vmKnife = buildKnife();
    for (const m of [this.vmHand, this.vmGun, this.vmKnife]) {
      m.position.set(0.14, -0.15, -0.28);
      m.rotation.set(0.05, 0.08, 0);
      m.visible = false;
      m.traverse((o) => { o.frustumCulled = false; });
      this.camera.add(m);
    }
    $('coach-skip').addEventListener('click', () => { if (this.uTut.step >= 0) this.endUrchinTutorial(true); else this.endTutorial(); });
    const prologueEnd = () => {
      this.audio.unlock();
      $('prologue').classList.add('hidden');
      this.save.storyRead = Math.max(this.save.storyRead ?? -1, 0);
      this.writeSave();
      this.paused = false;
      this.clock.getDelta();
      this.showCoach();
    };
    // プロローグは 1 枚ずつ。枠のどこをタップしても次へ、最後の 1 枚だけ「潜りはじめる」、「スキップ」で全部飛ばす
    $('pr-go').addEventListener('click', (e) => { e.stopPropagation(); this.prologueNext(prologueEnd); });
    $('prologue').addEventListener('click', () => this.prologueNext(prologueEnd));
    $('pr-skip').addEventListener('click', (e) => { e.stopPropagation(); prologueEnd(); });
    this.kitchen = new Kitchen({
      save: this.save,
      write: () => this.writeSave(),
      toast: (t, k, d) => this.toast(t, k ?? '', d),
      chime: (big) => this.audio.chime(big),
      sfx: (k) => (k === 'knife' ? this.audio.knife() : this.audio.warn(false)),
      changed: () => this.renderTitle(),
      known: (id) => !!this.save.found[id],
      grantMap: (id) => this.grantMap(id),
      urchinDive: () => this.quickUrchin(),
      dawn: (r) => this.playDawn(r),
      dusk: (apply, done) => this.playDusk(apply, done),
      hasTorch: () => this.hasTorch(),
      served: () => this.afterServe(),
      say: (lines) => { if (!this.talk.active && !this.talking) void this.playTalk(null, lines); },
      progress: () => ({ found: this.foundCount, chapter: this.save.storyMain ?? 0, spear: this.has('spear') }),
    });
    this.kitchen.ensureOrders();
    this.audio.onExhale = () => {
      if (this.state === 'diving') this.env.exhale(this.camera, this.ads || this.has('rebreather') ? 0 : 1);
    };

    this.input = new Input($('touch-surface'), $('stick'), $('knob'));
    this.bindUi();
    this.talk = new TalkUI($('toast').parentElement!);
    // F4-6 (90)：画面の上の文言は TopLane が優先度の順に上から積む（CSS の :has() のずらしは廃止）
    this.topLane = new TopLane();
    this.topLane.add($('mission'));
    this.topLane.add($('coach'));
    this.topLane.add($('scene-banner'), 'show');
    this.topLane.add($('map-found'));
    this.topLane.add($('talk-mini'));
    this.topLane.add($('toast'), 'show', true);
    this.topLane.watchAnchor($('hud-tl'));
    this.topLane.watchAnchor($('home-bar'));
    this.topLane.layout();
    this.dawnUI = new Dawn($('dawn'));
    this.noren = new NorenFx($('app') ?? document.body);
    this.finder = new FinderFx($('app') ?? document.body);
    this.diveLog = new DiveLog($('dive-loading'));
    this.travelUI = new BoatTravel($('travel'), $<HTMLCanvasElement>('tv-canvas'), () => this.ensureMinimap(), { engine: (sec) => this.audio.travel(sec), horn: () => this.audio.horn(), anchor: () => this.audio.anchor() });
    // チュートリアルの説明だけの段：パネルをタップすると次へ
    $('coach').addEventListener('click', () => { const st = TUTORIAL[this.tut.step]; if (st?.tap && this.tut.praise <= 0) this.tut.tapped = true; });
    $('open-kitchen').addEventListener('click', () => { this.audio.unlock(); if (!this.save.tutorial) return; if (this.noren.playing) return; void this.noren.play('in', this.norenTod(), () => this.kitchen.open()); });
    // 食堂から出るときも暖簾をくぐる（外の空は今の時間帯の色）
    $('k-close').addEventListener('click', (e) => { if (this.noren.playing) { e.stopImmediatePropagation(); return; } e.stopImmediatePropagation(); void this.noren.play('out', this.norenTod(), () => this.kitchen.close()); }, true);
    // DEBUG-PANEL:BEGIN（テスト用。完成版で削除。リセット・最大・各種デバッグ操作は game/debug.ts）
    installDebugPanel({ save: this.save, write: () => this.writeSave() });
    // DEBUG-PANEL:END
    $('open-quests').addEventListener('click', () => { if (!this.save.boardOn) return; $('quests').classList.remove('hidden'); this.renderQuests(); });
    $('story-card').addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('button, summary, details')) this.onTodoTap(); });
    const menu = $('home-menu'), mbtn = $('open-menu');
    const setMenu = (on: boolean) => { menu.classList.toggle('hidden', !on); mbtn.setAttribute('aria-expanded', String(on)); };
    mbtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(menu.classList.contains('hidden')); });
    menu.addEventListener('click', (e) => {
      // 鍵つきの項目（掲示板・実績）を押したときは、メニューを閉じずに、その項目が少し揺れるだけ
      const lk = (e.target as HTMLElement).closest<HTMLElement>('.locked');
      if (lk) { lk.classList.remove('lock-shake'); void lk.offsetWidth; lk.classList.add('lock-shake'); return; }
      setMenu(false);
    });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target as Node)) setMenu(false); });
    $('home-go').addEventListener('click', () => {
      // ライトがなくて夜のとき（大気圧潜水服もないとき）は、ダイブボタンを押した時点で女将さんが止める
      if (this.nightBlocked() && !this.has('ads')) { if (!this.talk.miniOpen && !this.talk.active) this.talk.showMini('okami', NIGHT_NO_LIGHT, 3.5, '#open-kitchen'); return; }
      if (this.finder.playing || this.noren.playing) return;
      this.renderTitle();
      // ファインダーの角が寄って暗転 → 真っ暗のあいだに選択画面へ（角は写真の四隅の印に収まる）
      void this.finder.play(this.diveSelectTarget(), () => {
        $('dive-select').classList.remove('hidden');
        this.resetScroll($('dive-select'));
        this.diveSelectShield = performance.now() + 700; // 明けきる前の連打は「この海へ潜る」に届かせない
      });
    });
    $('ds-close').addEventListener('click', () => $('dive-select').classList.add('hidden'));
    $('quests-close').addEventListener('click', () => { $('quests').classList.add('hidden'); this.renderTitle(); });
    $('open-album').addEventListener('click', () => { if (!this.albumOn()) return; $('album').classList.remove('hidden'); this.albumTab = 'scenes'; this.albumSel = ''; this.renderAlbum(); this.resetScroll($('album')); });
    $('album-close').addEventListener('click', () => $('album').classList.add('hidden'));
    $('open-shop').addEventListener('click', () => { this.audio.unlock(); this.updateShopOn(); if (!this.save.shopOn) return; $('shop').classList.remove('hidden'); this.shopFirst = true; this.shopTab = 'gear'; this.shopSel = ''; this.tankAsk = ''; this.renderShop(); this.resetScroll($('shop')); });
    $('shop-close').addEventListener('click', () => { $('shop').classList.add('hidden'); this.renderTitle(); });
    $('jr-ok').addEventListener('click', () => this.closeJournal());
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.installHooks();
    mark('ui');
  }

  // ------------------------------------------------------------------ setup
  private makeEnvMap(): THREE.Texture {
    const s = new THREE.Scene();
    const geo = new THREE.SphereGeometry(10, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ float h = normalize(vP).y;
        vec3 c = mix(vec3(0.02,0.08,0.12), vec3(0.25,0.6,0.75), smoothstep(-0.4, 0.6, h));
        c += vec3(1.0,1.0,0.95) * pow(max(h,0.0), 18.0) * 2.0; gl_FragColor = vec4(c,1.0); }`,
    });
    s.add(new THREE.Mesh(geo, mat));
    const pm = new THREE.PMREMGenerator(this.renderer);
    const t = pm.fromScene(s, 0.02).texture;
    pm.dispose();
    return t;
  }

  private loadSave(): Save {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const sv = JSON.parse(raw) as Save;
        if (!sv.owned) {
          // saves from the species-count unlock era keep the gear they had
          const n = Object.keys(sv.found).length;
          sv.owned = SHOP.filter((g) => n >= (LEGACY_NEED[g.id] ?? 1e9)).map((g) => g.id);
          sv.money = 0;
        }
        // Phase 1: saves from before the inn and the board intro keep the board, and skip the landlady's first hello
        if (!sv.p1) {
          if (sv.dives > 0) { sv.boardOn ??= true; sv.okami ??= { lore: 1 }; }
          sv.p1 = 1;
        }
        // Phase 2: stock moved from a dex share (%) to a species count; what was already in stock stays in stock
        if (!sv.p2) {
          if (sv.dives > 0) {
            const n = Object.keys(sv.found).length;
            const old = SHOP.filter((g) => LEGACY_NEED_PCT[g.id] !== undefined && Math.ceil((LEGACY_NEED_PCT[g.id]! / 100) * DEX_SPECIES.length) <= n).map((g) => g.id);
            sv.stocked = [...new Set([...(sv.stocked ?? []), ...old])];
          }
          sv.p2 = 1;
        }
        // Phase 3: maps actually swum in (for the new-map banner): places where something was photographed, and the lagoon
        if (!sv.visited) {
          const zones = new Set(Object.keys(sv.found).map((id) => SPECIES_BY_ID.get(id)?.zone as string | undefined));
          sv.visited = DIVE_POINTS.filter((dp) => dp.id === 'lagoon' || zones.has(dp.id) || (dp.id === 'dropoff' && zones.has('offshore'))).map((dp) => dp.id);
        }
        // 修正バッチ2 F8 (3)：手記。sceneHints から作る（なければ空）
        if (!sv.journals) sv.journals = (sv.sceneHints ?? []).map((scene, i) => ({ scene, t: i }));
        // 修正バッチ2 F4：吹き出しの既読。今までのプレイヤー（もう潜った人）は夜の休み方を見たことにする
        if (!sv.talked) sv.talked = sv.dives > 0 && sv.tutorial ? ['nightRest'] : [];
        // (117)：廃止した写真スポット（サンゴの根 'reef'）など、今は存在しないスポットの記録は読み込み時に取り除く
        if (sv.spots) sv.spots = sv.spots.filter((id) => SPOTS.some((s) => s.id === id));
        // 本人の指示で削除した種（キリンミノ 2026-12-27 など）の記録は読み込み時に取り除く（図鑑や獲物の一覧が種の定義を引くので残すと落ちる）
        for (const k of Object.keys(sv.found)) if (!SPECIES_BY_ID.has(k)) delete sv.found[k];
        if (sv.cooler) sv.cooler = sv.cooler.filter((c) => SPECIES_BY_ID.has(c.id));
        // discovered はダイブポイントの id（生き物の id ではない）。今は無いポイントだけ取り除く
        if (sv.discovered) sv.discovered = sv.discovered.filter((id) => DIVE_POINTS.some((d) => d.id === id));
        if (sv.board) sv.board = sv.board.filter((q) => !q.species || SPECIES_BY_ID.has(q.species));
        if (sv.quests) sv.quests = sv.quests.filter((q) => !q.species || SPECIES_BY_ID.has(q.species));
        // 廃止した光景（ライトに集まるマンタ 'mantanight'）の記録・手記・ヒントも読み込み時に取り除く（図鑑の一覧が SCENES を引くので残すと落ちる）
        if (sv.scenes) for (const k of Object.keys(sv.scenes)) if (!(k in SCENES)) delete (sv.scenes as Record<string, unknown>)[k];
        if (sv.journals) sv.journals = sv.journals.filter((j) => j.scene in SCENES);
        if (sv.sceneHints) sv.sceneHints = sv.sceneHints.filter((id) => id in SCENES);
        // (144)：依頼の円もエントリーポイントから離す。旧セーブで円の中心が近い依頼（掲示板・受注中の両方）は、
        // そのゾーンの中でエントリーから 40m 以上離れた場所に置き直す（photo／survey は円を持たないので対象外）。
        // 置き直せなかったものは元の場所のまま残す（セーブは壊さない）
        for (const q of [...(sv.board ?? []), ...(sv.quests ?? [])]) {
          if (q.kind === 'photo' || q.kind === 'survey' || questFarFromEntries(q.x, q.z)) continue;
          const np = placeQuestIn(q.zone, Math.random);
          if (np) { q.x = np.x; q.z = np.z; }
        }
        // 修正バッチ3 F3-3 (63)：ショップはロングフィン入荷まで鍵つき。もうショップを使っている旧セーブは最初から開いていて、解放の吹き出しは出さない
        if (sv.shopOn === undefined) {
          const used = (sv.owned ?? []).some((id) => SHOP.some((g) => g.id === id)) || (sv.airLv ?? 0) > 0 || !!sv.announced?.length || !!sv.stocked?.length;
          sv.shopOn = used;
          if (used) sv.talked = [...new Set([...(sv.talked ?? []), 'shopOpen'])];
        }
        if (sv.airLv === undefined) sv.airLv = sv.owned?.includes('tank') ? 4 : sv.dives > 0 ? 2 : 0;
        // 修正バッチ2 F5：もう機能を使っている人には解放の台本を出さない（読み込み時に 1 回だけ既読に）
        if ((sv.talkMig ?? 0) < 1) {
          const t = new Set(sv.talked ?? []);
          if (sv.dives > 0 && sv.tutorial) {
            const own = new Set<string>(sv.owned ?? []);
            if (SHOP.some((g) => own.has(g.id))) t.add('shopOpen');
            if ((sv.airLv ?? 0) >= 1) t.add('tankUp');
            if (sv.boardIntro) t.add('board');
            if (Object.keys(sv.scenes ?? {}).length) t.add('album');
            if (own.has('spear') && (sv.orders !== undefined || (sv.story ?? 0) > 0 || (sv.rep ?? 0) > 0)) t.add('kitchen');
            if (Object.values(sv.bait ?? {}).some((n) => (n ?? 0) > 0)) { t.add('bait'); t.add('item:bait'); }
            for (const id of ITEM_TIP_IDS) if (own.has(id)) t.add(`item:${id}`);
          }
          sv.talked = [...t];
          sv.talkMig = 1;
        }
        // 実績（アルバム）の案内は、これから見つける人だけに出す：もう光景や写真スポットを見つけている人は読み込み時に既読にする
        if (sv.tutorial && (Object.keys(sv.scenes ?? {}).length || (sv.spots ?? []).length || (sv.journals ?? []).length || (Object.keys(CHEST_GEAR) as ChestGearId[]).some((id) => (sv.owned ?? []).includes(id))) && !(sv.talked ?? []).includes('album')) sv.talked = [...(sv.talked ?? []), 'album'];
        if (!sv.discovered) {
          // earlier saves: every place where something was already photographed counts as found
          const zones = new Set(Object.keys(sv.found).map((id) => SPECIES_BY_ID.get(id)?.zone));
          sv.discovered = DIVE_POINTS.filter((dp) => dp.id === 'lagoon' || zones.has(dp.id as never) || (dp.id === 'dropoff' && zones.has('offshore'))).map((dp) => dp.id);
          sv.tutorial = sv.dives > 0;
          if (sv.owned?.length || Object.keys(sv.found).length) (sv.owned ??= []).push('spear');
        }
        // 修正バッチ2 F6：海図の入手元の整理。①ゲートの 3 つは、すでに泳いで入った（そこの生き物を撮った）人は海図を持っている扱い
        //   ②しおさい亭の話 Lv2 は水中洞窟の海図に変わったので、もう読んだ人には洞窟を渡す ③大気圧潜水服を持っている人は深海を知っている
        {
          const d = new Set(sv.discovered ?? ['lagoon']);
          const zones = new Set(Object.keys(sv.found).map((id) => SPECIES_BY_ID.get(id)?.zone as string | undefined));
          for (const a of GATE.areas) if (zones.has(a)) d.add(a);
          if ((sv.story ?? 0) >= 2) d.add('cave');
          if (sv.owned?.includes('ads')) { d.add('deep'); sv.talked = [...new Set([...(sv.talked ?? []), 'deepChart'])]; }
          // 2026-12-31：読み込みのたびに発見済みエリアが消える不具合（979f5f3）の復旧。残っている記録から 1 回だけ戻す：
          //   泳いだ場所・買った海図・読んだ話とクリアした章でもらった海図（拾っただけでまだ潜っていない海図は記録が無く、戻せない）
          if (!sv.mapFix) {
            const lost = [
              'reef', // 新しいゲームの最初から分かっている場所
              ...(sv.visited ?? []).filter((id) => id !== 'deep'), // 深海は下の大気圧潜水服で判定
              ...SHOP.filter((g) => sv.owned?.includes(g.id)).map((g) => g.map),
              ...STORY.slice(0, sv.story ?? 0).map((c) => c.map),
              ...CHAPTERS.slice(0, sv.storyMain ?? 0).map((c) => c.map),
            ];
            for (const id of lost) if (id && DIVE_POINTS.some((p) => p.id === id)) d.add(id);
            sv.mapFix = 1;
          }
          if (d.size > (sv.discovered ?? ['lagoon']).length) sv.discovered = [...d];
        }
        // (41) HUD ボタン基準の改定：見た目の大きさを変えずに倍率を換算（ui.base が付いたら移行済み）
        if (sv.ui && (sv.ui.base ?? 1) < UI_REBASE.ver) {
          const r = (v: number, f: number) => Math.round(clamp(Number.isFinite(v) ? v / f : 1, UI_SCALE.min, UI_SCALE.max) * 100) / 100;
          sv.ui = { shutter: r(sv.ui.shutter, UI_REBASE.shutter), ctl: r(sv.ui.ctl, UI_REBASE.ctl), base: UI_REBASE.ver };
        } else if (sv.ui) sv.ui.base = UI_REBASE.ver;
        // 2026-12-12：種を削除した版（セイテンベラ・キンメモドキ・セダカスズメダイ・スズメダイ・ベニテンジクダイ・ハーフムーン・ホタルジャコ）。
        // 種定義に無い id が残っていると図鑑の数や非 null 参照が壊れるので、読み込み時に取り除く（写真の記録は失われる。ほかの項目は触らない）
        for (const id of Object.keys(sv.found ?? {})) if (!DEX_BY_ID.has(id)) delete sv.found[id];
        if (sv.cooler) sv.cooler = sv.cooler.filter((c) => SPECIES_BY_ID.has(c.id));
        if (sv.orders) sv.orders = sv.orders.filter((o) => !o.species || SPECIES_BY_ID.has(o.species));
        for (const k of ['board', 'quests'] as const) if (sv[k]) sv[k] = sv[k]!.filter((q) => !q.species || SPECIES_BY_ID.has(q.species));
        return sv;
      }
    } catch {
      /* storage unavailable */
    }
    return freshSave();
  }

  private writeSave(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      /* quota or private mode: progress lives for this session only */
    }
  }

  private get foundCount(): number {
    return Object.keys(this.save.found).length;
  }

  private has(id: GearId | ChestGearId): boolean {
    // the strong light implies a torch (old saves bought it before the torch existed)
    if (id === 'torch') return !!this.save.owned?.includes('torch') || !!this.save.owned?.includes('light');
    return !!this.save.owned?.includes(id);
  }

  /** can the diver switch a light on (ADS suits carry their own) */
  private hasTorch(): boolean {
    return this.has('torch');
  }

  /** dusk has fallen on land and there is no torch: diving is not allowed until morning */
  private nightBlocked(): boolean {
    return nightOf(this.save.clock ?? 0) >= 0.5 && !this.hasTorch();
  }

  /** a shop item already in hand (a chart counts once its place is known) */
  private owns(g: (typeof SHOP)[number]): boolean {
    return this.has(g.id) || (!!g.map && this.discovered.has(g.map));
  }

  private get discovered(): Set<string> {
    return new Set(this.save.discovered ?? ['lagoon']);
  }

  /** A dive point becomes known: from now on the boat can go straight there. */
  private discover(id: string): boolean {
    if (this.discovered.has(id)) return false;
    (this.save.discovered ??= ['lagoon']).push(id);
    this.writeSave();
    if (this.minimap) this.minimap.known = this.discovered;
    return true;
  }

  private grantMap(id: string): void {
    this.discover(id);
  }

  // ------------------------------------------------------------------ story (photographer)
  private storyState(): StoryState {
    const f = Object.entries(this.save.found);
    return {
      dives: this.save.dives,
      found: f.length,
      sCount: f.filter(([, v]) => (v.score ?? 0) >= PHOTO.grades[0].min).length,
      // 「夜の魚」: fish-like kinds only (Phase 3)
      nightFound: f.filter(([id]) => { const d = SPECIES_BY_ID.get(id); return d?.when === 'night' && (d.kind === 'fish' || d.kind === 'ray' || d.kind === 'gardenEel'); }).length,
      scenes: this.save.scenes ?? {},
      rare3S: f.filter(([id, v]) => SPECIES_BY_ID.get(id)?.rarity === 3 && (v.score ?? 0) >= PHOTO.grades[0].min).length,
    };
  }

  private get chapter() {
    return CHAPTERS[this.save.storyMain ?? 0];
  }

  /** 修正バッチ2 F4：この起動でクリアした章（褒め言葉の吹き出し用） */
  private clearedIdx: number[] = [];
  talk!: TalkUI;
  private talking = false;
  /** F7：夜明けの演出（寝たとき・夜の潜水の後）と、ボートで向かう演出 */
  private dawnUI!: Dawn;
  private travelUI!: BoatTravel;
  private dawning = false;
  private traveling = false;
  /** ボートがいま浮かんでいる所（さっき潜った地点）。null は港。朝になると港に戻る */
  private boatAt: { x: number; z: number } | null = null;
  /** 夜に始めた潜水の後は朝にする：結果画面を閉じた時点で朝にする（(26)） */
  private diveNight = false;
  private morningDue = false;
  /** エア切れの暗転の最中（この間は endDive を待つ） */
  private blackingOut = false;
  private blackT = 0;
  /** エア切れで救助されたので、ボート画面に戻ったら女将さんが注意する（一度話したら false） */
  private airOutTalk = false;
  /** F4-3 (87)：夜明けの演出（＋ talkDelay）が終わると解決する。演出中でなければ null */
  private dawnDone: Promise<void> | null = null;
  private boatTalks = 0;
  /** このボート画面で夜の休み方を出した（同じ訪問では noLight を出さない） */
  private visitRest = false;
  private talkTimer = 0;

  /** Finish every chapter whose goal is met: hand over charts and move on. The reward waits on the chapter card until received (Phase 3). */
  private advanceStory(): void {
    const st = this.storyState();
    while ((this.save.storyMain ?? 0) < CHAPTERS.length && CHAPTERS[this.save.storyMain ?? 0].done(st)) {
      const ch = CHAPTERS[this.save.storyMain ?? 0];
      if (ch.reward) (this.save.storyClaim ??= []).push(this.save.storyMain ?? 0);
      if (ch.map) this.grantMap(ch.map);
      this.clearedIdx.push(this.save.storyMain ?? 0);
      this.save.storyMain = (this.save.storyMain ?? 0) + 1;
      this.writeSave();
      this.audio.chime(true);
    }
  }

  // ------------------------------------------------------------------ requests (taken on land)
  /** Board + held make QUEST.board slots: only a cleared request frees one, and one new request is put up for it (Phase 3). */
  private fillBoard(): void {
    const b = (this.save.board ??= []);
    const held = this.save.quests ?? [];
    const taken = [...b, ...held].map((q) => q.kind);
    const first = !b.length && !held.length;
    for (let k = 0; b.length + held.length < QUEST.board && k < 10; k++) {
      const q = makeQuest(this.discovered, Math.random, taken);
      if (q) { if (!first) q.fresh = true; b.push(q); taken.push(q.kind); }
    }
  }

  /** 受けた日の翌日の終わりまでに達成できなかった依頼は失敗（その日の朝が来た時点で外す）。古いセーブは今日から数える */
  private expireQuests(): void {
    const today = this.save.day ?? 1;
    const held = this.save.quests ?? [];
    const failed: Quest[] = [];
    for (const q of held) { q.day ??= today; if (q.day + 1 < today) failed.push(q); }
    if (!failed.length) return;
    this.save.quests = held.filter((q) => !failed.includes(q));
    for (const q of failed) this.surveySeen.delete(q.id);
    this.fillBoard();
    this.writeSave();
    this.toast(`依頼に失敗した：${failed.map((q) => q.title).join('、')}`, '', 3.2);
  }

  private renderQuests(): void {
    this.expireQuests();
    this.fillBoard();
    this.writeSave();
    const held = this.save.quests ?? [];
    const intro = $('q-intro');
    intro.classList.toggle('hidden', !!this.save.boardIntro);
    if (!this.save.boardIntro) {
      intro.innerHTML = `<b>依頼の掲示板</b>しおさい亭の女将さんが貼ってくれた、島の人からの頼みごと。<ul><li>「受ける」と、潜ったときのマップに場所が金色の円で出る</li><li>円の中に入ると依頼が始まる（写真や調査の依頼は、条件どおりに撮れば達成）</li><li>同時に受けられるのは${QUEST.maxHeld}件まで。達成すると、浮上したときに報酬がもらえる</li><li>依頼を1つ達成すると、新しい依頼が1つ貼り出される。「やめる」と掲示板に戻る</li><li>受けた日の翌日の終わりまでに達成できないと、依頼は失敗になる</li></ul><button type="button" class="btn sec" id="q-intro-ok">わかった</button>`;
      $('q-intro-ok').addEventListener('click', () => { this.save.boardIntro = true; this.writeSave(); this.renderQuests(); });
    }
    const ICON: Record<string, string> = {
      photo: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
      survey: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path d="M9 4v14M15 6v14"/>',
      tag: '<path d="M3 12l9-9h8v8l-9 9z"/><circle cx="16" cy="8" r="1.5"/>',
      urchin: '<circle cx="12" cy="13" r="5"/><path d="M12 3v3M4 8l2.5 2M20 8l-2.5 2M3 14h3M18 14h3"/>',
      trash: '<path d="M6 7h12l-1 13H7zM9 7V4h6v3"/>',
      lost: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
      treasure: '<path d="M4 10h16v10H4zM4 10l2-5h12l2 5"/><path d="M12 13v3"/>',
    };
    const card = (q: Quest, act: string) => `<div class="k-item q-row" data-qtalk="${q.id}"><span class="q-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ICON[q.kind] ?? ICON.survey}</svg></span><div class="q-main"><div class="what">${q.fresh ? '<span class="q-new">NEW</span>' : ''}${q.title}</div><div class="who">${q.giver}　<span class="q-place">${ZONE_NAMES[q.zone]}</span></div>${q.day !== undefined ? `<div class="hint">期限：${q.day + 1}日目の終わりまで</div>` : ''}</div><div class="acts"><div class="pay">${yen(q.reward)}</div>${act}</div></div>`;
    $('q-held').innerHTML = held.length ? held.map((q) => card(q, `<button type="button" class="btn sec" data-drop="${q.id}">やめる</button>`)).join('') : '<div class="k-empty">まだ依頼を受けていない。受けた依頼の場所は、潜ったときのマップに金色の円で出る。円に入ると始まる。</div>';
    const full = held.length >= QUEST.maxHeld;
    const board = this.save.board ?? [];
    $('q-board').innerHTML = (board.length ? board.map((q) => card(q, `<button type="button" class="btn ${full ? 'sec' : 'pri'}" data-take="${q.id}" ${full ? 'disabled' : ''}>${full ? `同時に${QUEST.maxHeld}件まで` : '受ける'}</button>`)).join('') : '<div class="k-empty">いま貼られている依頼はない。受けている依頼を達成すると、新しい依頼が貼り出される。</div>');
    // NEW marks last until the board has been seen once
    if (board.some((q) => q.fresh)) { for (const q of board) delete q.fresh; this.writeSave(); }
    // 依頼の枠をタップすると、依頼者が説明してくれる（ボタンを押したときは出さない）
    document.querySelectorAll<HTMLElement>('[data-qtalk]').forEach((el) => el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button') || this.talk.active || this.talking) return;
      const q = [...(this.save.quests ?? []), ...(this.save.board ?? [])].find((x) => x.id === el.dataset.qtalk);
      if (!q) return;
      let h = 7; for (const ch of q.giver) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      void this.playTalk(null, [{ who: 'gen', name: q.giver, face: h, text: q.desc }]);
    }));
    document.querySelectorAll<HTMLButtonElement>('[data-take]').forEach((b) => b.addEventListener('click', () => {
      const q = this.save.board!.find((x) => x.id === b.dataset.take);
      if (!q || (this.save.quests ?? []).length >= QUEST.maxHeld) return;
      this.save.board = this.save.board!.filter((x) => x !== q);
      q.day = this.save.day ?? 1;
      (this.save.quests ??= []).push(q);
      this.writeSave();
      this.audio.chime(false);
      this.renderQuests();
    }));
    document.querySelectorAll<HTMLButtonElement>('[data-drop]').forEach((b) => b.addEventListener('click', () => {
      // Phase 3: dropping a request puts it back on the board as it was (it never vanishes)
      const q = (this.save.quests ?? []).find((x) => x.id === b.dataset.drop);
      if (!q) return;
      this.save.quests = this.save.quests!.filter((x) => x !== q);
      (this.save.board ??= []).unshift(q);
      this.surveySeen.delete(q.id);
      this.writeSave();
      this.renderQuests();
    }));
  }

  /** Arriving at a request's place starts it (with how-to text); photo and survey requests finish on their own. */
  private questCheck(p: THREE.Vector3): void {
    if (this.ads || this.missions.active || this.tut.step >= 0) return;
    for (const q of this.save.quests ?? []) {
      if (q.kind === 'photo' || q.kind === 'survey') continue;
      if (Math.hypot(p.x - q.x, p.z - q.z) > QUEST.arrive) continue;
      const at = new THREE.Vector3(q.x, heightAt(q.x, q.z), q.z);
      const sp = q.species ? SPECIES_BY_ID.get(q.species) : undefined;
      // (143)：標識の対象が引けない依頼（旧セーブで種が消えている等）は始めない。別の種で代用すると、頼まれた対象と違うまま達成になってしまう
      if (q.kind === 'tag' && !sp) continue;
      if (q.kind === 'tag' && sp) this.creatures.placeNear(sp.id, new THREE.Vector3(q.x + 4, Math.max(at.y + 2, -12), q.z + 4));
      // (143)：開始できなかった依頼を「実行中」扱いにしない。以前は begin の成否を見ずに activeQuest を立てていたため、
      // 開始に失敗すると円が消え（blips の除外条件）、その潜水の間は入り直しても二度と始まらなかった。
      // 失敗したら円を残し、次に近づいたときに試し直す（この確認は 0.5 秒ごとに呼ばれる）
      if (!this.missions.begin(q.kind, this.missionCtx(), at, sp, q.reward)) continue;
      this.activeQuest = q.id;
      this.audio.chime(false);
      return;
    }
  }

  private completeQuest(id: string, label?: string): void {
    const q = (this.save.quests ?? []).find((x) => x.id === id);
    if (!q) return;
    this.save.quests = this.save.quests!.filter((x) => x !== q);
    this.save.questsDone = (this.save.questsDone ?? 0) + 1;
    // one cleared, one new on the board (Phase 3)
    this.fillBoard();
    // (125)：達成したら、依頼者からのお礼を小型吹き出しで出す（潜水中だけ。台本の最中は出さない。失敗では呼ばれない）
    const thanks = this.state === 'diving' && !this.talk.active;
    if (label !== undefined) {
      this.bonuses.push({ label: `依頼達成：${label}`, value: q.reward });
      this.updateDexChip();
      // (127)：お礼の吹き出しが出るときは、達成・報酬の知らせは吹き出しが閉じてから出す（同時に出すと被って読めない）。
      // 報酬の計算・金額は従来どおりで、知らせの順序だけを変える。お礼が出ない依頼は従来どおりすぐ出す
      if (thanks) this.questToast = `依頼達成！ ${q.title}　報酬 ${yen(q.reward)}`;
      else {
        this.toast(`依頼達成！ ${q.title}　報酬 ${yen(q.reward)}`, '', 3.5);
        this.audio.chime(true);
      }
    }
    this.writeSave();
    if (thanks) this.talk.showMiniSeq([{ who: 'gen', name: q.giver, text: questThanksLine(q) }], QUESTCUT.bubbleSec);
  }

  /** A photo may finish a magazine request or count toward a survey. */
  private questPhoto(id: string, grade: string, zone: string): void {
    if (!['S', 'A', 'B'].includes(grade)) return;
    for (const q of [...(this.save.quests ?? [])]) {
      if (q.kind === 'photo' && q.species === id) this.completeQuest(q.id, q.title);
      if (q.kind === 'survey' && q.zone === zone) {
        const set = this.surveySeen.get(q.id) ?? new Set();
        set.add(id);
        this.surveySeen.set(q.id, set);
        if (set.size >= QUEST.surveyNeed) this.completeQuest(q.id, q.title);
        else this.toast(`${q.title}：${set.size} / ${QUEST.surveyNeed}種類`, '', 1.6);
      }
    }
  }

  /** Achievements: the special sights, on their own screen. */
  private albumTab: 'scenes' | 'journals' | 'gear' = 'scenes';

  private albumSel = '';
  private renderAlbum(): void {
    const all = Object.keys(SCENES) as SceneId[];
    const jr = this.save.journals ?? [];
    const tabs = `<div class="al-tabs" role="tablist"><button type="button" class="al-tab${this.albumTab === 'scenes' ? ' on' : ''}" data-altab="scenes" role="tab">光景</button><button type="button" class="al-tab${this.albumTab === 'journals' ? ' on' : ''}" data-altab="journals" role="tab">手記</button><button type="button" class="al-tab${this.albumTab === 'gear' ? ' on' : ''}" data-altab="gear" role="tab">装備</button></div>`;
    if (this.albumTab === 'gear') {
      // 宝箱で見つけた装備
      const mine = (Object.keys(CHEST_GEAR) as ChestGearId[]).filter((id) => this.has(id));
      $('album-body').innerHTML = tabs + (mine.length
        ? `<div class="al-gear">${mine.map((id) => `<div class="tg-item"><b>${CHEST_GEAR[id].name}</b><span>${CHEST_GEAR[id].desc}</span></div>`).join('')}</div>`
        : '<p class="al-count">宝箱で見つけた装備は、まだない。</p>');
      this.bindAlbumTabs();
      return;
    }
    if (this.albumTab === 'journals') {
      // F8 (3)：拾った順に一覧。タップで本文。光景を撮った後は「◯◯に出会えた」の印
      $('album-body').innerHTML = tabs + (jr.length
        ? `<div class="al-journals">${jr.map((j, i) => `<button type="button" class="al-journal${this.save.scenes?.[j.scene] ? ' met' : ''}" data-jr="${j.scene}"><b>古い手記の切れはし　その${i + 1}</b><span>${this.save.scenes?.[j.scene] ? `◎ ${SCENES[j.scene].name}に出会えた` : 'タップで読む'}</span></button>`).join('')}</div>`
        : '<p class="al-count">まだ手記を拾っていない。</p>');
      this.bindAlbumTabs();
      return;
    }
    const got = all.filter((id) => this.save.scenes?.[id]);
    // A1：写真集。選んだ光景を大きな一枚で見せ、全部の光景は 4 列のコマで並べる
    if (!all.includes(this.albumSel as SceneId)) this.albumSel = (got[0] ?? all[0]) as string;
    const selId = this.albumSel as SceneId;
    const sc = SCENES[selId];
    const hasSel = !!this.save.scenes?.[selId];
    const hinted = (this.save.sceneHints ?? []).includes(selId);
    const heroBg = hasSel ? `background:#04202e url(${this.save.scenes![selId]!.photo}) center/cover` : 'background:linear-gradient(#0c2238,#06101c 60%,#02060c)';
    const nm = hasSel || hinted ? sc.name : '？？？';
    const ds = hasSel ? sc.desc : hinted ? `手記のヒント：${sc.note}` : sc.hint;
    $('album-body').innerHTML = `<div class="al-top"><span>ACHIEVEMENTS ／ 特別な光景</span><b>${got.length}<small> / ${all.length}</small></b></div>
      <div class="al-hero dev" style="${heroBg}"><div class="hh-grain"></div><svg viewBox="0 0 354 300" preserveAspectRatio="none" aria-hidden="true"><g stroke="rgba(255,255,255,.75)" stroke-width="1.2" fill="none"><path d="M12 30V12h18M324 12h18v18M342 270v18h-18M30 288H12v-18"/></g></svg><div class="al-cap"><i class="${hasSel ? 'got' : ''}">${hasSel ? 'COLLECTED ／ 出会えた' : 'UNDISCOVERED ／ 未発見'}</i><b>${nm}</b></div></div>
      <div class="al-desc">${ds}</div>
      <div class="sc-photos">${all.map((id, i) => { const on = !!this.save.scenes?.[id]; return `<button type="button" class="al-th${on ? ' got' : ''}${id === selId ? ' sel' : ''}" data-alsel="${id}" aria-label="${on ? SCENES[id].name : '未発見'}" ${on ? `style="background-image:url(${this.save.scenes![id]!.photo})"` : ''}><span>${i + 1}</span></button>`; }).join('')}</div>`
      // Phase 3: photo spots (pay once, the first time)
      // F4-1 (91)：見出しは区切りの節（.al-sec）にし、説明と未撮影スポットの ¥ 表記は出さない（報酬の支払いは今までどおり）
      + `<div class="al-count al-sec">写真スポット <b>${SPOTS.filter((s) => this.save.spots?.includes(s.id)).length}</b> / ？</div><div class="al-spots">${SPOTS.filter((s) => this.save.spots?.includes(s.id) || this.discovered.has(s.point)).map((s) => this.save.spots?.includes(s.id)
        ? `<button type="button" class="al-spot done" data-spot="${s.id}"><b>${s.name}</b><span>${DIVE_POINTS.find((d) => d.id === s.point)?.name ?? ''}・撮影済み</span></button>`
        : `<div class="al-spot"><b>？？？</b><span>${DIVE_POINTS.find((d) => d.id === s.point)?.name ?? ''}</span></div>`).join('')}</div>`;
    $('album-body').insertAdjacentHTML('afterbegin', tabs);
    $('album-body').querySelectorAll<HTMLElement>('[data-alsel]').forEach((b) => b.addEventListener('click', () => { this.albumSel = b.dataset.alsel!; this.renderAlbum(); }));
    $('album-body').querySelectorAll<HTMLElement>('[data-spot]').forEach((b) => b.addEventListener('click', () => this.showSpotPhoto(b.dataset.spot!)));
    this.bindAlbumTabs();
  }

  /** 撮った写真スポットの写真を大きく見る（タップで閉じる）。写真が残っていない古いセーブは知らせだけ */
  private showSpotPhoto(id: string): void {
    const sp = SPOTS.find((x) => x.id === id);
    const ph = this.save.spotPhotos?.[id];
    if (!sp) return;
    if (!ph) return;
    const o = document.createElement('div');
    o.className = 'spot-photo';
    o.innerHTML = `<img alt="${sp.name}" src="${ph}"><b>${sp.name}</b><small>タップで閉じる</small>`;
    o.addEventListener('click', () => o.remove());
    $('album').appendChild(o);
  }

  private bindAlbumTabs(): void {
    $('album-body').querySelectorAll<HTMLElement>('[data-altab]').forEach((b) => b.addEventListener('click', () => { this.albumTab = b.dataset.altab as 'scenes' | 'journals' | 'gear'; this.renderAlbum(); }));
    $('album-body').querySelectorAll<HTMLElement>('[data-jr]').forEach((b) => b.addEventListener('click', () => this.openJournal(b.dataset.jr as SceneId)));
  }

  /** Receive the editor's reward for a cleared chapter (Phase 3). */
  private claimStory(idx: number): void {
    const list = this.save.storyClaim ?? [];
    if (!list.includes(idx)) return;
    const ch = CHAPTERS[idx];
    this.save.storyClaim = list.filter((x) => x !== idx);
    this.save.money = (this.save.money ?? 0) + ch.reward;
    this.writeSave();
    this.audio.chime(true);
    this.renderTitle();
    const pop = document.createElement('div');
    pop.className = 'money-pop';
    pop.textContent = `+${yen(ch.reward)}`;
    $('t-goal').appendChild(pop);
    setTimeout(() => pop.remove(), 1600);
  }

  /**
   * 修正バッチ2 (39): 「今やること」カード（章の目標・報酬の受け取り・夜でライトがないときの案内）。
   * 常に同じ位置・金色の縁。報酬があるときは光る。
   */
  private renderStory(): void {
    const el = $('story-card');
    const i = this.save.storyMain ?? 0;
    const ch = CHAPTERS[i];
    const claims = (this.save.storyClaim ?? []).map((k) => `<div class="sc-claim"><span>第${k + 1}章「${CHAPTERS[k].title}」クリア！</span><button type="button" class="btn pri" data-claim="${k}">受け取る</button></div>`).join('');
    el.classList.toggle('glow', !!this.save.storyClaim?.length);
    const cleared = '';
    const alert = '';
    // 修正バッチ3 (60)：「次の入荷まであと◯種」「次の目標：あと¥◯」はボートのカードに出さない（ショップの中で見られる）
    if (!ch) {
      // (66)：全章クリア後は目標を押し付けない
      el.innerHTML = `${alert}${cleared}<div class="sc-enjoy">海を満喫しよう</div><div class="sc-rank">写真家の評価：表紙の写真家</div>`;
      this.bindClaims(el);
      return;
    }
    const st = this.storyState();
    // F4：章カードは「第◯章 目標：… 進み具合」の短い表示。編集長の話（依頼）は吹き出しで、タップするともう一度読める
    el.innerHTML = `<div class="td-kick"><span>第${i + 1}章　${i > 0 ? `写真家の評価：${CHAPTERS[i - 1].title2}` : '駆け出しの海中写真家'}</span></div>${alert}${cleared}<div class="sc-title">${ch.title}</div>` +
      `<div class="sc-goal">目標：${ch.goal}${ch.progress ? `　<b>${ch.progress(st)}</b>` : ''}${ch.needsLight && !this.hasTorch() ? `<small class="sc-wait">${this.stockGap(SHOP.find((x) => x.id === 'torch')!) > 0 ? 'ライトがまだない（図鑑を増やすと入荷する）' : 'ライトがない（ボートのショップで買える）'}</small>` : ''}</div>${ch.tips ? `<details class="sc-tips"><summary>編集長の「Sを取るコツ」</summary><ul>${ch.tips.map((t) => `<li>${t}</li>`).join('')}</ul></details>` : ''}`;
    // F4-1 (89)：「タップで編集長の話をもう一度」の文言は出さない（カードのタップで聞き直せる機能は残す）
    this.bindClaims(el);
  }

  /**
   * 「今やること」カードのタップ（F4。F4-1 (95) で右上のベルは廃止）：
   * 受け取れる報酬があればその「受け取る」の吹き出し、なければ今の依頼の吹き出しをもう一度。
   */
  private onTodoTap(): void {
    const el = $('story-card');
    el.scrollIntoView({ block: 'nearest' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    if (this.talk.active || this.talking || !this.talkOk()) return;
    const k = this.save.storyClaim?.[0];
    if (k !== undefined) { void this.playTalk(null, claimLines(k, yen(CHAPTERS[k].reward)), k); return; }
    const i = this.save.storyMain ?? 0;
    void this.playTalk(null, replayLines(i, CHAPTERS[i]?.progress?.(this.storyState()) ?? ''));
  }

  /** 吹き出しを出せる状態か：ボート画面で、ほかの画面・暗転が出ていない */
  private talkOk(): boolean {
    if (this.state !== 'title' || !this.save.tutorial) return false;
    if ($('title').classList.contains('hidden') || this.kitchen.isOpen) return false;
    for (const id of ['shop', 'quests', 'album', 'settings', 'map', 'dex', 'result', 'prologue']) if (!$(id).classList.contains('hidden')) return false;
    return !$('fade').classList.contains('on') && !this.dawning && !this.traveling;
  }

  // (114)：潜水中の道具の説明（旧 itemTip／itemTips）は廃止した。潜水中には操作説明を出さない

  /** 台本を 1 本出す。id があれば一度きり（見終わる／スキップで記録）。claim は報酬の受け取り */
  private async playTalk(id: string | null, lines: TalkLine[], claimIdx?: number, after?: () => void): Promise<void> {
    this.talking = true;
    try {
      const r = await this.talk.run(lines, { closeKitchen: () => { if (!this.dawning && this.kitchen.isOpen) this.kitchen.close(); },
        // F4-3 (87)：夜明けの演出が終わってボート画面に戻り、さらに DAWN.talkDelay 秒たってから次の段へ
        afterDawn: async () => {
          if (this.dawnDone) await this.dawnDone;
          else await new Promise<void>((res) => window.setTimeout(res, DAWN.talkDelay * 1000));
          if (this.kitchen.isOpen) this.kitchen.close();
        },
        // F5：女将さんの第 1 話を吹き出しで読んだので既読に（海図つきの話ならここで渡す）
        readStory: () => { const n = this.save.story ?? 0; if (n < 1) { const ch = STORY[n]; if (ch?.map) this.grantMap(ch.map); this.save.story = n + 1; this.writeSave(); this.kitchen.render(); } },
        // F5：掲示板の使い方カードは吹き出しで済んだので畳む
        boardSeen: () => { this.save.boardIntro = true; this.writeSave(); this.renderQuests(); },
        // F6：大気圧潜水服を買ったとき、編集長が深海の場所を教える（ここで深海を発見済みにしてダイブポイントに出す）
        grantDeep: () => { this.grantMap('deep'); this.renderTitle(); } });
      if (r.choice === 'claim' && claimIdx !== undefined) this.claimStory(claimIdx);
      if (id) { const t = (this.save.talked ??= []); if (!t.includes(id)) t.push(id); }
      after?.();
      this.writeSave();
    } finally { this.talking = false; }
  }

  /** ボート画面に戻ったとき／画面が整ったときに、キューの先頭から 1 つずつ（1 回のボート画面で最大 3 本） */
  private pumpTalks(): void {
    if (this.talking || this.talk.active || this.boatTalks >= 3) return;
    window.clearTimeout(this.talkTimer);
    this.talkTimer = window.setTimeout(() => void this.runTalks(), 450);
  }

  private async runTalks(): Promise<void> {
    let played = 0;
    while (this.boatTalks < 3 && !this.talking && this.talkOk()) {
      const t = this.nextTalk();
      if (!t) break;
      this.boatTalks++;
      played++;
      await this.playTalk(t.id, t.lines, t.claim, t.after);
    }
    if (played && this.state === 'title') this.renderTitle();
  }

  /** 割り込みの順番：①章の報酬・褒め言葉 → ②次の章の依頼 → ③機能の解放 → ④新アイテムの説明 →（⑤入荷の知らせはトースト）。F5 は ③④に足す */
  private nextTalk(): { id: string; lines: TalkLine[]; claim?: number; after?: () => void } | null {
    const talked = this.save.talked ??= [];
    const seen = (id: string) => talked.includes(id);
    // ⓪ エア切れで救助されて戻ったとき：女将さんの注意（ほかの話より先）
    if (this.airOutTalk) {
      return { id: 'airOut', lines: [
        { who: 'okami', text: 'おかえり。エアが切れて気を失ったって、船の人から聞いたよ。心臓が止まるかと思った。' },
        { who: 'okami', text: 'エアの残りは、潜る前だけじゃなく潜っている間も気にするんだよ。写真に夢中になっても、残りが半分を切ったら引き返す。' },
        { who: 'okami', text: '無理をして命を落としたら、図鑑も何もないんだからね。' },
      ], after: () => { this.airOutTalk = false; } };
    }
    // ① 章の報酬・褒め言葉
    const done = [...new Set([...(this.save.storyClaim ?? []), ...this.clearedIdx])].sort((a, b) => a - b);
    for (const k of done) {
      // 以前の版の「あとで」で報酬が残っている場合は、報酬の受け取りだけをもう一度出す（ホームのカードの受け取りボタンは廃止した）
      if (seen(`praise:${k}`) && this.save.storyClaim?.includes(k)) return { id: `claim:${k}`, lines: claimLines(k, yen(CHAPTERS[k].reward)), claim: k };
      if (seen(`praise:${k}`) || k >= (this.save.storyMain ?? 0)) continue;
      const ch = CHAPTERS[k];
      const mapName = ch.map ? DIVE_POINTS.find((d) => d.id === ch.map)?.name : '';
      return { id: `praise:${k}`, lines: praiseLines(k, yen(ch.reward), mapName), claim: this.save.storyClaim?.includes(k) ? k : undefined };
    }
    // ② 次の章の依頼
    const i = this.save.storyMain ?? 0;
    if (i >= 1 && i < CHAPTERS.length && (this.save.storyRead ?? -1) < i && !seen(`intro:${i}`)) {
      return { id: `intro:${i}`, lines: introLines(i), after: () => { this.save.storyRead = i; } };
    }
    // ③ 機能の解放：夜の休み方（初回のダイブの後）／ライトがまだないとき
    const night = nightOf(this.save.clock ?? 0) >= 0.5;
    if (night && !this.hasTorch() && !seen('nightRest')) { this.visitRest = true; return { id: 'nightRest', lines: NIGHT_REST }; }
    const torchGap = this.stockGap(SHOP.find((x) => x.id === 'torch')!) > 0;
    // F5 ③機能の解放（夜の休み方と同じ訪問では重ねない）。④新アイテム（item:<id>）の潜水中の説明は (114) で廃止
    if (this.visitRest) return null;
    if (!seen('deepChart') && this.has('ads')) return { id: 'deepChart', lines: deepChartLines() };
    const money = this.save.money ?? 0;
    const fins = SHOP.find((x) => x.id === 'fins')!;
    if (!seen('shopOpen') && this.save.shopOn && !this.owns(fins)) return { id: 'shopOpen', lines: shopOpenLines(money >= fins.price, yen(fins.price)) };
    if (!seen('board') && this.save.boardOn && !this.save.boardIntro) return { id: 'board', lines: boardLines() };
    // 実績（アルバム）は、光景か写真スポットをはじめて見つけるまで鍵つき。見つけたあとの最初のボート画面で、編集長が開き方を案内する
    if (!seen('album') && this.albumOn()) return { id: 'album', lines: albumLines() };
    if (!seen('kitchen') && this.has('spear') && (this.save.story ?? 0) < 1) return { id: 'kitchen', lines: kitchenLines() };
    const baitCost = Math.min(...BAIT.kinds.map((k) => k.price));
    if (!seen('bait') && this.has('spear') && repLevel(this.save.rep ?? 0) >= 2 && this.heldBaits().length === 0) return { id: 'bait', lines: baitLines(money >= baitCost) };
    return null;
  }

  /** 実績（アルバム）が開く条件：特別な光景か写真スポットを 1 つでも見つけた */
  private albumOn(): boolean {
    return Object.keys(this.save.scenes ?? {}).length > 0 || (this.save.spots ?? []).length > 0 || (this.save.journals ?? []).length > 0
      || (Object.keys(CHEST_GEAR) as ChestGearId[]).some((id) => this.has(id));
  }

  private bindClaims(el: HTMLElement): void {
    el.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((b) => b.addEventListener('click', () => { this.audio.unlock(); this.claimStory(Number(b.dataset.claim)); }));
  }

  /** (63)：ダイブショップが開く条件（ロングフィンの入荷）。一度開いたら固定して以後ずっと開く */
  private updateShopOn(): void {
    if (this.save.shopOn) return;
    if (this.stockGap(SHOP.find((x) => x.id === 'fins')!) === 0) { this.save.shopOn = true; this.writeSave(); }
  }

  /** (73)：注文を出した直後。初めてなら女将さんが評判の仕組みを説明する（pop が消える頃） */
  private afterServe(): void {
    if ((this.save.talked ?? []).includes('repHow')) return;
    window.setTimeout(() => {
      if (!this.kitchen.isOpen || this.talking || this.talk.active) return;
      const lv = repLevel(this.save.rep ?? 0);
      void this.playTalk('repHow', repHowLines(lv + 1, unlockNames(lv + 1)));
    }, 1700);
  }

  /** Species still needed before an item comes into stock (an absolute count: never divided by the dex size). */
  private stockGap(g: (typeof SHOP)[number]): number {
    if (g.rep) return repLevel(this.save.rep ?? 0) >= g.rep ? 0 : 1;
    if (this.save.stocked?.includes(g.id)) return 0;
    // F6：解放順の改定で入荷の種数が増えても、すでに入荷を知らせた物は引っ込めない
    if (this.save.announced?.includes(g.id)) return 0;
    return Math.max(0, g.need - this.foundCount);
  }

  private buy(id: GearId): void {
    const g = SHOP.find((x) => x.id === id)!;
    if (this.owns(g) || (this.save.money ?? 0) < g.price || this.stockGap(g) > 0 || (g.req && !this.has(g.req))) return;
    this.save.money = (this.save.money ?? 0) - g.price;
    (this.save.owned ??= []).push(id);
    if (g.map) this.grantMap(g.map);
    this.writeSave();
    this.audio.chime(true);
    this.renderTitle();
  }

  /** Pixel-ratio range for the current window: device / platform cap and the pixel-count cap, with a floor. */
  private dprRange(): { min: number; max: number } {
    const area = Math.max(1, window.innerWidth * window.innerHeight);
    const max = Math.min(devicePixelRatio, this.dprCap, Math.sqrt(RENDER.maxPixels / area));
    return { min: Math.min(max, Math.sqrt(RENDER.minPixels / area)), max };
  }

  /** The pixel ratio to render at: what the frame-time controller asks for, kept inside the range. */
  private targetDpr(): number {
    const r = this.dprRange();
    return clamp(this.dprWant, r.min, r.max);
  }

  /** Called every RENDER.checkFrames frames: step the resolution down when slow, up only after staying fast. */
  private adaptResolution(): void {
    const cur = this.renderer.getPixelRatio();
    let next = cur;
    if (this.frameAvg > RENDER.slowMs) {
      this.dprFast = 0;
      next = cur - RENDER.step;
    } else if (this.frameAvg < RENDER.fastMs) {
      if (++this.dprFast >= RENDER.fastChecks) {
        this.dprFast = 0;
        next = cur + RENDER.step;
      }
    } else this.dprFast = 0;
    if (next === cur) return;
    const r = this.dprRange();
    this.dprWant = clamp(next, r.min, r.max);
    if (Math.abs(this.dprWant - cur) > 1e-4) this.renderer.setPixelRatio(this.dprWant);
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.targetDpr());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = viewFov(w / h);
    this.camera.updateProjectionMatrix();
    // creature LOD (§1.1): on-screen size in px at the device's top resolution (the adaptive steps do not move it)
    this.creatures.lodFocal = (h * this.dprRange().max) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  /** F3-4 (74)：全画面の切り替え。使えない環境（fullscreenEnabled が false の iPhone Safari・allow なしの iframe）では出さない
   * 修正バッチ8 (137)(138)：切り替えの置き場所は設定画面の中（旧：一時停止メニューとボート画面のアイコン）。切り替えの動作そのものは変えていない */
  private bindFullscreen(): void {
    const d = document as Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const ok = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen);
    if (!ok) return; // 設定の全画面の行は hidden のまま
    const isOn = (): boolean => !!(d.fullscreenElement || d.webkitFullscreenElement);
    const sync = (): void => {
      const on = isOn();
      document.body.classList.toggle('fs-on', on);
      $('set-fs').textContent = on ? '全画面をやめる' : '全画面にする';
    };
    const toggle = (): void => {
      try {
        // fullscreenchange が届かない環境でも表示がずれないよう、切り替えの約束が解決したときにも sync する（切り替えの動作そのものは従来どおり）
        if (isOn()) {
          if (d.exitFullscreen) void d.exitFullscreen().then(sync, () => {});
          else d.webkitExitFullscreen?.();
        } else if (root.requestFullscreen) void root.requestFullscreen({ navigationUI: 'hide' }).then(sync, () => {});
        else root.webkitRequestFullscreen?.();
      } catch { /* ブラウザが拒んだら何もしない */ }
    };
    $('set-fs-row').classList.remove('hidden');
    $('set-fs').addEventListener('click', toggle);
    // S-2：タイトル画面の全画面ボタン。おすすめの札からは「全画面にして、横向きを試す」
    this.fsAvail = true;
    this.fsIsOn = isOn;
    this.fsEnter = (): void => {
      try {
        if (!isOn()) {
          const r = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : (root.webkitRequestFullscreen?.(), undefined);
          // 全画面にするだけ。向きは固定しない（2026-12-08 本人決定）
          void Promise.resolve(r).then(sync, () => {});
        }
      } catch { /* ブラウザが拒んだら何もしない */ }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
  }

  // ------------------------------------------------------------------ UI
  private bindUi(): void {
    const unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { capture: true });
    window.addEventListener('keydown', unlockAudio, { capture: true });
    // タッチでは pointerdown だけだと再生が許可されず、AudioContext が止まったまま作られる（タイトルで BGM が鳴らない）。指を離す・クリックでも再開する
    window.addEventListener('pointerup', unlockAudio, { capture: true });
    window.addEventListener('touchend', unlockAudio, { capture: true });
    window.addEventListener('click', unlockAudio, { capture: true });
    this.input.bindButton($('btn-up'), 'up', true);
    this.input.bindButton($('btn-down'), 'down', true);
    this.input.bindButton($('btn-boost'), 'boost', true);
    this.input.bindButton($('btn-shutter'), 'shutter');
    this.input.bindButton($('btn-light'), 'light');
    this.input.bindButton($('btn-tool'), 'tool');
    this.input.bindButton($('btn-bait'), 'bait');
    this.input.bindButton($('btn-bait-kind'), 'baitKind');
    $('btn-pause').addEventListener('click', () => this.setPaused(true));
    $('resume').addEventListener('click', () => this.setPaused(false));
    $('pause-release').addEventListener('click', () => this.openRelease());
    $('rc-no').addEventListener('click', () => $('release-confirm').classList.add('hidden'));
    $('rc-yes').addEventListener('click', () => { $('release-confirm').classList.add('hidden'); this.releaseOne(this.releaseIdx); });
    $('release-close').addEventListener('click', () => this.closeRelease());
    $('abort').addEventListener('click', () => { if (this.surfaceAnywhere()) this.beginAscent(); });
    $('dex-chip').addEventListener('click', () => this.openDex());
    $('open-dex').addEventListener('click', () => this.openDex());
    $('dex-close').addEventListener('click', () => { $<HTMLInputElement>('dex-q').value = ''; this.closeDex(); });
    $<HTMLInputElement>('dex-q').addEventListener('input', () => { this.dexView.q = $<HTMLInputElement>('dex-q').value; this.renderDex(); });
    // (45) the card itself lets touches through (the stick works under it); only its buttons take taps
    const openFromCard = () => {
      const id = $('discover').dataset.dex;
      if (!id) return;
      $('discover').classList.add('hidden');
      this.openDex(id);
    };
    $('discover').addEventListener('click', openFromCard);
    $('disc-dex').addEventListener('click', (e) => { e.stopPropagation(); openFromCard(); });
    $('disc-x').addEventListener('click', (e) => { e.stopPropagation(); $('discover').classList.add('hidden'); this.discoverTimer = 0; });
    // (12) opened straight from a photo → closing the page goes back to the dive / result; opened from the list → back to the list
    $('dd-close').addEventListener('click', () => {
      $('dex-detail').classList.add('hidden');
      if (this.dexDirect) this.closeDex();
    });
    $('surface-btn').addEventListener('click', () => this.beginAscent());
    // F3-5 (68)：浮上の演出はタップでいつでも飛ばせる
    $('ascent-tap').addEventListener('click', () => { this.finishAscent(true); });
    // F3-5 (69)：トーストはタップで消せる（F4-6：待ち行列の次へ進む。初回の操作の説明 #help は (114) で廃止）
    $('toast').addEventListener('click', () => this.advanceToast());
    // 連打しても 1 回だけ閉じる（閉じたあとの連打が、次の画面のボタンを押したことにならないように）
    $('res-ok').addEventListener('click', () => {
      if (this.state !== 'result' || this.resFading) return;
      // 手記・夜明けへ進むときは、それぞれの画面・暗転に任せる
      if (this.journalQueue.length || (this.morningDue && !this.dawning)) { this.closeResult(); return; }
      // 2026-12-08：ホームへはすぐ暗転して、暗いあいだにホームへ切り替え、明ける（押した手応えを先に出す）
      this.resFading = true;
      const f = $('fade');
      f.style.transition = `opacity ${RETURN_FADE.inSec}s ease-in`;
      f.classList.add('on');
      window.setTimeout(() => {
        this.closeResult();
        // 切り替えた後の最初の描画が済んでから明ける
        requestAnimationFrame(() => requestAnimationFrame(() => {
          f.style.transition = `opacity ${RETURN_FADE.outSec}s ease-out`;
          f.classList.remove('on');
          window.setTimeout(() => { f.style.transition = ''; this.resFading = false; }, RETURN_FADE.outSec * 1000 + 50);
        }));
      }, RETURN_FADE.inSec * 1000 + 20);
    });
    $('minimap-btn').addEventListener('click', () => this.toggleMap(true));
    $('map').addEventListener('click', () => this.toggleMap(false));
    this.bindSettings();
  }

  /** 修正バッチ2 (1): the settings screen — HUD button sizes through the CSS variables --shutter-k / --ctl-k */
  private settingsFromPause = false;
  private applyUi(): void {
    const k = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, UI_SCALE.min, UI_SCALE.max) : UI_SCALE.def);
    const ui = this.save.ui;
    const root = document.documentElement.style;
    root.setProperty('--shutter-k', String(k(ui?.shutter)));
    root.setProperty('--ctl-k', String(k(ui?.ctl)));
    const pct = (v: unknown) => `${Math.round(k(v) * 100)}%`;
    ($('set-shutter') as HTMLInputElement).value = String(Math.round(k(ui?.shutter) * 100));
    ($('set-ctl') as HTMLInputElement).value = String(Math.round(k(ui?.ctl) * 100));
    $('set-shutter-val').textContent = pct(ui?.shutter);
    $('set-ctl-val').textContent = pct(ui?.ctl);
  }
  private bindSettings(): void {
    this.applyUi();
    const set = (key: 'shutter' | 'ctl', v: number) => {
      const ui = (this.save.ui ??= { shutter: UI_SCALE.def, ctl: UI_SCALE.def, base: UI_REBASE.ver });
      ui[key] = clamp(v / 100, UI_SCALE.min, UI_SCALE.max);
      this.applyUi();
    };
    $('set-shutter').addEventListener('input', (e) => set('shutter', Number((e.target as HTMLInputElement).value)));
    $('set-ctl').addEventListener('input', (e) => set('ctl', Number((e.target as HTMLInputElement).value)));
    $('set-shutter').addEventListener('change', () => this.writeSave());
    $('set-ctl').addEventListener('change', () => this.writeSave());
    // 修正バッチ8 (138)：サウンドのオン・オフは設定画面に集約（旧：ボート画面のアイコン）。保存先（save.muted）と挙動は変えていない
    const syncSound = () => {
      const muted = !!this.save.muted;
      $('set-sound').textContent = muted ? 'サウンドをONにする' : 'サウンドをOFFにする';
    };
    $('set-sound').addEventListener('click', () => {
      this.save.muted = !this.save.muted;
      this.audio.setMuted(!!this.save.muted);
      syncSound();
      this.writeSave();
    });
    syncSound();
    // BGM：音量と、タイトル・メニューの曲（ランダム／固定）。端末ごとの設定（セーブには入れない）
    {
      const volEl = $<HTMLInputElement>('set-bgm-vol'), songEl = $<HTMLSelectElement>('set-bgm-song');
      let v = 70; try { const n = Number(localStorage.getItem('blue-depths-bgm-vol')); if (localStorage.getItem('blue-depths-bgm-vol') !== null && Number.isFinite(n)) v = Math.max(0, Math.min(100, n)); } catch { /* 既定 */ }
      volEl.value = String(v); $('set-bgm-vol-val').textContent = String(v); this.bgm.setVolume(v / 100);
      volEl.addEventListener('input', () => {
        const n = Number(volEl.value);
        $('set-bgm-vol-val').textContent = String(n); this.bgm.setVolume(n / 100);
        try { localStorage.setItem('blue-depths-bgm-vol', String(n)); } catch { /* 今回だけ有効 */ }
      });
      songEl.innerHTML = [{ id: 'random', name: 'ランダム（おまかせ）' }, ...MENU_SONGS, ...DIVE_AREAS.flatMap((a) => a.songs)].map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
      // 既定の曲はラウンジ風（B16。2026-12-07 本人決定）。自分で選んだ曲（ランダムを含む）はそのまま
      let pref = BGM_DEFAULT_SONG; try { pref = localStorage.getItem('blue-depths-bgm-song') ?? BGM_DEFAULT_SONG; } catch { /* 既定 */ }
      if (pref !== 'random' && !MENU_SONGS.some((s) => s.id === pref) && !DIVE_AREAS.some((a) => a.songs.some((x) => x.id === pref))) pref = BGM_DEFAULT_SONG;
      songEl.value = pref; this.bgm.pref = pref;
      songEl.addEventListener('change', () => {
        this.bgm.pref = songEl.value;
        try { localStorage.setItem('blue-depths-bgm-song', songEl.value); } catch { /* 今回だけ有効 */ }
      });
    }
    // 潜水中の BGM：エリアごとの音量の調整（デバッグ用。0〜200%。端末ごとの設定）
    {
      const box = $('set-dive-bgm');
      box.innerHTML = DIVE_AREAS.map((a) => `<div class="set-row"><label for="set-dive-${a.id}">${a.name}<b id="set-dive-${a.id}-val">100</b>%</label><input id="set-dive-${a.id}" type="range" min="0" max="200" step="5" value="100"></div>`).join('');
      for (const a of DIVE_AREAS) {
        const el = $<HTMLInputElement>(`set-dive-${a.id}`), id = a.songs[0]?.id, key = `blue-depths-bgm-dive-vol-${a.id}`;
        if (!id) continue;
        let n = 100; try { const raw = localStorage.getItem(key); const t = Number(raw); if (raw !== null && Number.isFinite(t)) n = Math.max(0, Math.min(200, t)); } catch { /* 既定 */ }
        el.value = String(n); $(`set-dive-${a.id}-val`).textContent = String(n); this.bgm.setTrim(id, n / 100);
        el.addEventListener('input', () => {
          const v = Number(el.value);
          $(`set-dive-${a.id}-val`).textContent = String(v); this.bgm.setTrim(id, v / 100);
          try { localStorage.setItem(key, String(v)); } catch { /* 今回だけ有効 */ }
        });
      }
    }
    $('set-reset').addEventListener('click', () => { this.save.ui = { shutter: UI_SCALE.def, ctl: UI_SCALE.def, base: UI_REBASE.ver }; this.applyUi(); this.writeSave(); });
    const open = (fromPause: boolean) => {
      this.settingsFromPause = fromPause;
      if (fromPause) $('pause').classList.add('hidden');
      $('set-title').classList.toggle('hidden', fromPause);
      $('settings').classList.remove('hidden');
      // 開き直したときは、いつも「操作」タブの一番上から
      document.querySelector<HTMLButtonElement>('[data-stab="ctl"]')?.click();
      for (const el of [$('settings'), document.querySelector<HTMLElement>('#settings .modal'), ...document.querySelectorAll<HTMLElement>('#settings .set-pane')]) if (el) el.scrollTop = 0;
    };
    this.bindFullscreen();
    this.bindStart();
    this.bindHomeSwap();
    $('open-settings').addEventListener('click', () => open(false));
    $('pause-settings').addEventListener('click', () => open(true));
    $('set-title').addEventListener('click', () => {
      $('settings').classList.add('hidden');
      $('home-menu').classList.add('hidden');
      this.settingsFromPause = false;
      this.writeSave();
      this.backToStart();
    });
    document.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
      document.querySelectorAll<HTMLElement>('[data-spane]').forEach((pn) => pn.classList.toggle('hidden', pn.dataset.spane !== b.dataset.stab));
    }));
    $('set-close').addEventListener('click', () => {
      $('settings').classList.add('hidden');
      if (this.settingsFromPause && this.state === 'paused') $('pause').classList.remove('hidden');
      this.settingsFromPause = false;
      this.writeSave();
    });
  }

  /** Stock notices go by "announced", not by dex-count deltas, so players who already met a threshold are told once too (Fix batch 1, P2-3). */
  private announceStock(): string[] {
    const ann = (this.save.announced ??= []);
    // 修正バッチ3 (61)：前の道具が要る物（強力ライト）は、その道具を買うまで知らせない
    const fresh = SHOP.filter((g) => !g.rep && !g.map && !this.has(g.id as GearId) && this.stockGap(g) === 0 && !ann.includes(g.id) && (!g.req || this.has(g.req)));
    if (!fresh.length) return [];
    ann.push(...fresh.map((g) => g.id));
    this.writeSave();
    return fresh.map((g) => g.name);
  }

  /** バッジの意味を統一：赤＝新しいこと（new）・数字＝件数（num）・緑＝いま使える（ok） */
  private setBadge(id: string, text: string, kind: 'new' | 'num' | 'ok' = 'ok'): void {
    const el = $(id);
    el.textContent = text;
    el.className = `bdg ${kind}${text ? '' : ' empty'}`;
  }

  private selDp = 'lagoon';
  private renderTitle(): void {
    this.advanceStory();
    this.renderStory();
    const pts = $('points');
    pts.innerHTML = '';
    const known = this.discovered;
    const dark = !!this.save.tutorial && nightOf(this.save.clock ?? 0) >= 0.5 && !this.hasTorch();
    // AM3：選んだ場所を大きな一枚で見せ、ほかの場所はフィルムのコマで並べる。潜るのはオレンジのボタン
    const usable = DIVE_POINTS.filter((dp) => known.has(dp.id));
    if (!usable.some((dp) => dp.id === this.selDp && !(dp.requires === 'ads' && !this.has('ads')))) this.selDp = (usable.find((dp) => !(dp.requires === 'ads' && !this.has('ads'))) ?? usable[0] ?? DIVE_POINTS[0]).id;
    let n = 0;
    for (const dp of usable) {
      n++;
      const locked = dp.requires === 'ads' && !this.has('ads');
      const b = document.createElement('button');
      b.className = 'pt fr' + (dark && !locked ? ' dim' : '') + (locked ? ' lockd' : '') + (dp.id === this.selDp ? ' on' : '');
      b.type = 'button';
      b.dataset.dp = dp.id;
      b.setAttribute('aria-label', dp.name);
      b.style.setProperty('--bg', AREA_BG[dp.id] ?? AREA_BG.reef);
      b.innerHTML = `${areaTerrainSvg(dp.id)}<span class="nm">${dp.name}</span>`;
      b.addEventListener('click', () => { if (!locked) { this.selDp = dp.id; this.renderTitle(); } });
      pts.appendChild(b);
    }
    if (DIVE_POINTS.some((dp) => !known.has(dp.id))) {
      // まだ見つけていない場所があるあいだだけ出す（数は出さない）。全部の海が開いたら、この「未発見」は消す（2026-12-09 本人の指示）
      const d = document.createElement('div');
      d.className = 'pt unknown';
      d.title = '海は広い。まだ何かあるかもしれない';
      d.innerHTML = `<span class="fno">？</span><span class="nm">未発見</span>`;
      pts.appendChild(d);
    }
    {
      const sel = DIVE_POINTS.find((d) => d.id === this.selDp) ?? DIVE_POINTS[0];
      const hero = $('home-hero');
      hero.style.background = AREA_BG[sel.id] ?? AREA_BG.reef;
      $('hh-name').textContent = sel.name;
      $('hh-tag').textContent = '';
      applyAreaHero(hero, sel.id);
      $('hh-sils').innerHTML = areaSilhouetteHtml(sel.id, zoneAt(sel.x, sel.z));
      hero.classList.remove('dev'); void hero.offsetWidth; hero.classList.add('dev');
      ($('home-dive') as HTMLButtonElement).onclick = () => { if (performance.now() < this.diveSelectShield) return; this.startDive(sel); };
    }
    this.renderDaytime();
    const spear = this.has('spear');
    // ドックの施設は消さずに、まだ使えないものは鍵つきで同じ位置に置く
    const lock = (id: string, on: boolean) => { $(id).classList.toggle('locked', on); $(id).setAttribute('aria-disabled', on ? 'true' : 'false'); };
    lock('open-kitchen', !this.save.tutorial);
    this.updateShopOn();
    lock('open-shop', !this.save.shopOn);
    lock('open-quests', !this.save.boardOn);
    lock('open-album', !this.albumOn());
    const questNew = this.save.boardOn && (!this.save.boardIntro || (this.save.board ?? []).some((q) => q.fresh));
    this.setBadge('quest-badge', questNew ? 'NEW' : '', 'new');
    // 掲示板はメニューの中なので、メニューのボタンにも知らせの点を出す
    this.setBadge('menu-badge', questNew ? 'NEW' : '', 'new');
    if (!this.save.tutorial) this.setBadge('k-badge', '');
    else if (nightOf(this.save.clock ?? 0) >= 0.5 && (!spear || !this.hasTorch())) this.setBadge('k-badge', '休む', 'ok');
    else if (!spear) this.setBadge('k-badge', '', 'ok');
    else {
      const ready = this.kitchen.readyCount();
      const lv = repLevel(this.save.rep ?? 0);
      if ((this.save.story ?? 0) < lv) this.setBadge('k-badge', 'NEW', 'new');
      else this.setBadge('k-badge', ready ? '作れる' : '', 'ok');
    }
    const money = this.save.money ?? 0;
    const buyable = SHOP.filter((g) => !this.owns(g) && this.stockGap(g) === 0 && money >= g.price && (!g.req || this.has(g.req))).length;
    this.setBadge('shop-badge', buyable ? '買える' : '', 'ok');
    const scenes = Object.keys(this.save.scenes ?? {}).length;
    this.setBadge('album-badge', '', 'num');
    $('open-album').title = `特別な光景 ${scenes} / ${Object.keys(SCENES).length}`;
    this.setBadge('dex-badge', '', 'new');
    $('t-goal').innerHTML = `<b>${yen(money)}</b>`;
    // 修正バッチ8 (139)：ボート画面の状態の帯に出していた「図鑑 ○種」は廃止（図鑑そのもの・図鑑画面はそのまま）
    // ロゴとキャッチコピーは、最初のダイブの前だけ大きく出す
    $('home-brand').classList.toggle('hidden', !!this.save.tutorial);
    if (!$('shop').classList.contains('hidden')) this.renderShop();
    if (this.state === 'title' && this.save.tutorial) {
      const names = this.announceStock();
      if (names.length) this.toast(`ダイブショップに${names.length > 2 ? `「${names[0]}」ほか${names.length - 1}点` : names.map((n) => `「${n}」`).join('と')}が入荷している`, '', 4.5);
    }
    if (this.state === 'title' && this.save.tutorial) this.pumpTalks();
  }

  /** Fish in the cooler that the shop takes as material (good catches, lightest first). */
  private fishFor(kg: number): number[] | null {
    const list = (this.save.cooler ?? []).map((c, i) => ({ c, i })).filter(({ c }) => isGoodCatch(SPECIES_BY_ID.get(c.id)!)).sort((a, b) => a.c.kg - b.c.kg);
    const out: number[] = [];
    let sum = 0;
    for (const { c, i } of list) { if (sum >= kg) break; out.push(i); sum += c.kg; }
    return sum >= kg ? out : null;
  }

  /** The air tank: one tank, upgraded step by step. */
  /** 強化の確認（ピルを 1 回押すと「購入する」に変わり、3.5 秒以内にもう一度押すと買う。誤タップ対策） */
  private tankAsk: '' | 'm' | 'f' = '';
  private tankAskTimer = 0;
  private renderTank(): void {
    const el = $('tank');
    el.classList.toggle('hidden', this.shopTab !== 'gear');
    if (this.shopTab !== 'gear') return;
    const lv = this.save.airLv ?? 0;
    const cur = AIR_TANK[lv], next = AIR_TANK[lv + 1];
    const money = this.save.money ?? 0;
    if (!next) { el.innerHTML = `<div class="tk-row"><div class="tk-t"><span class="tk-n">エアタンク</span><small>Lv${lv + 1} ／ ${cur.cap} bar（最大）</small></div></div>`; return; }
    const spear = this.has('spear');
    const fish = spear ? this.fishFor(next.kg) : null;
    const half = Math.round(next.price / 2 / 100) * 100;
    const coolerKg = (this.save.cooler ?? []).filter((c) => isGoodCatch(SPECIES_BY_ID.get(c.id)!)).reduce((a, c) => a + c.kg, 0);
    const okM = money >= next.price, okF = !!fish && money >= half;
    const pill = (k: 'm' | 'f', ok: boolean, label: string) => `<button type="button" class="tk-buy ${this.tankAsk === k ? 'ask' : ok ? 'can' : ''}" id="${k === 'm' ? 'tk-money' : 'tk-fish'}" ${ok ? '' : 'disabled'}>${this.tankAsk === k ? '購入する' : label}</button>`;
    el.innerHTML = `<div class="tk-row"><div class="tk-t"><span class="tk-n">エアタンク強化</span><small>Lv${lv + 1} → ${lv + 2} ／ ${cur.cap} → ${next.cap} bar</small>${spear ? `<small>魚を素材に安く強化できる（クーラーの食べられる魚 ${coolerKg.toFixed(1)}kg）</small>` : ''}</div>
      <div class="tk-pr">${pill('m', okM, yen(next.price))}${spear ? pill('f', okF, `魚${next.kg}kg＋${yen(half)}`) : ''}</div></div>`;
    const tap = (k: 'm' | 'f') => () => {
      window.clearTimeout(this.tankAskTimer);
      if (this.tankAsk === k) { this.tankAsk = ''; this.upgradeTank(k === 'f'); return; }
      this.tankAsk = k;
      this.tankAskTimer = window.setTimeout(() => { this.tankAsk = ''; this.renderTank(); }, 3500);
      this.renderTank();
    };
    document.getElementById('tk-money')?.addEventListener('click', tap('m'));
    document.getElementById('tk-fish')?.addEventListener('click', tap('f'));
  }

  private upgradeTank(withFish: boolean): void {
    const lv = this.save.airLv ?? 0;
    const next = AIR_TANK[lv + 1];
    if (!next) return;
    const price = withFish ? Math.round(next.price / 2 / 100) * 100 : next.price;
    if ((this.save.money ?? 0) < price) return;
    if (withFish) {
      const idx = this.fishFor(next.kg);
      if (!idx) return;
      this.save.cooler = this.save.cooler!.filter((_, i) => !idx.includes(i));
    }
    this.save.money = (this.save.money ?? 0) - price;
    this.save.airLv = lv + 1;
    this.writeSave();
    this.audio.chime(true);
    this.renderShop();
    this.renderTitle();
  }

  private shopSel = '';
  private shopFirst = false;
  private shopTab: 'gear' | 'fish' = 'gear';
  /** Gear, fishing tackle and charts: bought on their own screen (AS2：入荷ゲージ → G1：装備／漁具のタブ・行の中で買う). */
  private shopAnchor: { id: string; off: number } | null = null;
  private renderShop(): void {
    const money = this.save.money ?? 0;
    const found = this.foundCount;
    const spear = this.has('spear');
    if (!spear) this.shopTab = 'gear';
    const upgrades = new Set(SHOP.filter((x) => x.upgrade).map((x) => x.upgrade));
    const list = SHOP.filter((u) => (!u.rep || spear) && !upgrades.has(u.id) && (this.shopTab === 'fish') === !!u.rep);
    list.sort((a, b) => (a.rep ?? 0) - (b.rep ?? 0) || (a.need ?? 0) - (b.need ?? 0));
    const nextGap = Math.min(...SHOP.filter((u) => !u.rep && !this.owns(u) && this.stockGap(u) > 0).map((u) => this.stockGap(u)), Infinity);
    $('shop-status').innerHTML = `<div class="as-top"><span></span><span>FUNDS <b>${yen(money)}</b></span></div>
      ${nextGap < Infinity ? `<div class="as-next">次の入荷まで <b>${nextGap}</b> 種</div>` : ''}`;
    // 装備／漁具のタブ（漁具は手銛を持つと出る）
    const tabsEl = $('shop-tabs');
    tabsEl.classList.toggle('hidden', !spear);
    const fishNew = spear && SHOP.some((u) => u.rep && !this.owns(u) && this.stockGap(u) === 0);
    tabsEl.innerHTML = `<button type="button" role="tab" aria-selected="${this.shopTab === 'gear'}" class="${this.shopTab === 'gear' ? 'on' : ''}" data-stab="gear">装備</button><button type="button" role="tab" aria-selected="${this.shopTab === 'fish'}" class="${this.shopTab === 'fish' ? 'on' : ''}" data-stab="fish">漁具${fishNew ? '<sup>●</sup>' : ''}</button>`;
    tabsEl.querySelectorAll<HTMLButtonElement>('[data-stab]').forEach((b) => b.addEventListener('click', () => {
      const t = b.dataset.stab as 'gear' | 'fish';
      if (t === this.shopTab) return;
      this.shopTab = t; this.shopSel = ''; this.shopFirst = true; this.tankAsk = '';
      this.renderShop();
    }));
    this.renderTank();
    // 選んだ行が無い（開いたとき・タブを替えたとき）は、買える物の先頭を開いておく。'-' は「全部閉じた」
    if (this.shopSel !== '-' && !list.some((u) => u.id === this.shopSel)) this.shopSel = (list.find((u) => !this.owns(u) && this.stockGap(u) === 0) ?? list.find((u) => this.owns(u)))?.id ?? '-';
    const kind = (u: ShopItem) => (this.owns(u) ? 'own' : this.stockGap(u) === 0 ? 'can' : 'lock');
    let lastR = -1;
    list.forEach((u, i) => { if (kind(u) !== 'lock') lastR = i; });
    // 全部入荷しているときは、NOW の線も表記も出さない（ゲージは下まで満たす）
    const allOpen = list.length > 0 && lastR === list.length - 1;
    const nowHtml = allOpen ? '' : '<div class="as-now"><span>NOW ◂</span></div>';
    let html = lastR < 0 ? nowHtml : '';
    list.forEach((u, i) => {
      const k = kind(u), on = u.id === this.shopSel;
      const gap = this.stockGap(u);
      const state = k === 'own' ? 'OWNED' : k === 'can' ? yen(u.price) : u.rep ? `評判Lv${u.rep}` : `あと${gap}種`;
      const hidden = k === 'lock' && !u.rep && gap > 12;
      html += `<button type="button" class="as-row ${k}${on ? ' sel' : ''}" data-sel="${u.id}" aria-expanded="${on}"><span class="as-mk"></span><span class="as-nm">${hidden ? '— 未入荷' : u.name}</span><span class="as-st">${state}</span></button>`;
      if (on && k !== 'lock') html += this.shopPanel(u, k, gap, hidden, money);
      if (i === lastR) html += nowHtml;
    });
    const gearEl = $('gear'), keep = gearEl.scrollTop;
    gearEl.innerHTML = `<div class="as-in"><div class="as-line"></div><div class="as-fill"></div>${html}<div class="as-end"></div></div>`;
    // ゲージ：入荷した所（NOW の線）までターコイズで満たす。行の中が開くと高さが変わるので、実際の位置から測る
    const fit = () => {
      const now = gearEl.querySelector<HTMLElement>('.as-now'), fill = gearEl.querySelector<HTMLElement>('.as-fill');
      const inn = gearEl.querySelector<HTMLElement>('.as-in');
      if (fill) fill.style.height = now ? `${now.offsetTop}px` : `${inn?.offsetHeight ?? 0}px`;
    };
    fit();
    const nowEl = gearEl.querySelector<HTMLElement>('.as-now');
    if (this.shopFirst) {
      // 開いたとき・タブを替えたときは、NOW の線が画面の真ん中あたりに来るようにスクロールしておく
      this.shopFirst = false;
      const goto = () => { fit(); gearEl.scrollTop = nowEl ? Math.max(0, nowEl.offsetTop - gearEl.clientHeight * 0.55) : 0; };
      goto();
      requestAnimationFrame(goto);
    } else {
      gearEl.scrollTop = keep;
      // 押した行は画面の同じ位置に留める（前に開いていた行が閉じて高さが変わっても、押した行がずれない）
      const a = this.shopAnchor; this.shopAnchor = null;
      const row = a ? gearEl.querySelector<HTMLElement>(`[data-sel="${a.id}"]`) : null;
      if (a && row) gearEl.scrollTop = row.offsetTop - a.off;
      // 開いた中身（説明と購入ボタン）が画面の外にはみ出すときは、見える所まで動かす
      const sp = gearEl.querySelector<HTMLElement>('.as-sp');
      if (sp && sp.offsetTop + sp.offsetHeight > gearEl.scrollTop + gearEl.clientHeight) gearEl.scrollTop = sp.offsetTop + sp.offsetHeight - gearEl.clientHeight + 8;
    }
    gearEl.querySelectorAll<HTMLButtonElement>('[data-sel]').forEach((b) => b.addEventListener('click', () => { if (b.classList.contains('lock')) return; this.shopAnchor = { id: b.dataset.sel!, off: b.offsetTop - gearEl.scrollTop }; this.shopSel = this.shopSel === b.dataset.sel ? '-' : b.dataset.sel!; this.renderShop(); }));
    const tryBuy = (id: GearId) => {
      const g = SHOP.find((x) => x.id === id)!;
      if (this.owns(g)) return;
      if (this.stockGap(g) > 0) return;
      if (g.req && !this.has(g.req)) return;
      if ((this.save.money ?? 0) < g.price) return;
      this.buy(id);
    };
    gearEl.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => b.addEventListener('click', () => tryBuy(b.dataset.buy as GearId)));
  }

  /** 選んだ行の中に開く、説明と購入ボタン（名前は行に出ているので繰り返さない）。 */
  private shopPanel(cur: ShopItem, ck: string, cgap: number, hidden: boolean, money: number): string {
    const needReq = !!cur.req && !this.has(cur.req);
    const can = ck === 'can' && !needReq && money >= cur.price;
    const up = cur.upgrade ? SHOP.find((x) => x.id === cur.upgrade) : undefined;
    const upOn = !!up && this.has(up.id);
    const tag = ck === 'own' ? '' : ck === 'can' ? '' : cur.rep ? `LOCKED ／ 食堂の評判Lv${cur.rep}で入荷` : `LOCKED ／ 図鑑${cur.need}種で入荷（あと${cgap}種）`;
    const btn = ck === 'own' ? '' : ck === 'lock' ? '未入荷' : needReq ? `先に${SHOP.find((x) => x.id === cur.req)!.name}` : can ? '購入する' : '資金が足りない';
    let upBlock = '';
    if (up && ck === 'own') {
      const upGap = this.stockGap(up);
      const upCan = !upOn && upGap === 0 && money >= up.price;
      upBlock = `<button type="button" class="as-buy cut ${upCan ? 'can' : ''}" id="as-up" data-buy="${up.id}" ${upOn || !upCan ? 'aria-disabled="true"' : ''}><span>${upOn ? '強化済み：強力ライト' : upGap > 0 ? `強化：${up.name}（あと${upGap}種）` : `強化する：${up.name}`}</span><b>${upOn ? '' : yen(up.price)}</b></button>`;
    }
    return `<div class="as-sp">${tag ? `<div class="as-tag ${ck}">${tag}</div>` : ''}<div class="as-dd">${hidden ? `図鑑をあと${cgap}種埋めると入荷する。` : cur.desc}</div>` +
      (btn ? `<button type="button" class="as-buy cut ${can ? 'can' : ''}" id="as-buy" data-buy="${cur.id}" ${can ? '' : 'aria-disabled="true"'}><span>${btn}</span><b>${ck === 'can' ? yen(cur.price) : ''}</b></button>` : '') + upBlock + '</div>';
  }

  /** Time of day on the boat: shown here, changed in the diner (sleep till morning / go out at night). */
  private renderDaytime(): void {
    const c = this.save.clock ?? 0;
    const el = $('daytime');
    const w = WEATHER[weatherOf(this.save.day ?? 1)];
    const now = `<span class="hb-chip dt-now">${this.save.day ?? 1}日目・<b>${timeLabel(c)}</b>・${w.icon}${w.name}</span>`;
    const night = nightOf(c) >= 0.5;
    const buff = this.save.buff ? `<span class="hb-chip dt-buff" title="次のダイブに効く">まかない：${DISH[this.save.buff].name}</span>` : '';
    // (56)：夜の「しおさい亭へ帰る」ボタンはやめた。ドックの「しおさい亭」（夜は緑の「休む」）を押す
    el.innerHTML = `${now}${buff}`;
  }

  private toast(text: string, kind: '' | 'warn' | 'danger' = '', dur = 2.2): void {
    // F4-6 (90)：上書きでなく待ち行列で順に出す。danger は待たずに割り込む。
    // 同じ文の連続は 1 つにまとめる（表示中なら数え直し、待ち行列にあれば足さない）
    if (kind === 'danger') {
      this.toastQueue = this.toastQueue.filter((q) => q.text !== text);
      this.showToast({ text, kind, dur, born: performance.now() });
      return;
    }
    if (this.toastCur && this.toastCur.text === text) {
      this.toastCur.shown = 0;
      this.toastCur.dur = Math.max(this.toastCur.dur, dur);
      return;
    }
    if (this.toastQueue.some((q) => q.text === text)) return;
    if (!this.toastCur) {
      this.showToast({ text, kind, dur, born: performance.now() });
      return;
    }
    this.toastQueue.push({ text, kind, dur, born: performance.now() });
    if (this.toastQueue.length > TOPLANE.toastQueue) this.toastQueue.shift(); // 古い物から捨てる
  }

  private showToast(item: { text: string; kind: '' | 'warn' | 'danger'; dur: number; born: number }): void {
    const t = $('toast');
    t.textContent = item.text;
    t.className = 'show ' + item.kind;
    this.toastCur = { ...item, shown: 0, held: false };
    // 列に入りきらないときは TopLane が保留にする。表示時間は空いてから数える
    this.topLane?.layout();
    this.toastCur.held = this.topLane?.isHeld(t) ?? false;
  }

  /** 表示中のトーストを閉じて、待ち行列の次を出す */
  private advanceToast(): void {
    this.toastCur = null;
    $('toast').className = '';
    const next = this.toastQueue.shift();
    if (next) this.showToast(next);
  }

  /**
   * 画面が切り替わったら、前の画面で出た一時的な表示（通知・発見の札・光景の帯）を片づける（2026-12-08：画面を替えても残ることがあった）。
   * 切り替えと同じ操作で出した通知（例：掲示板を開いたときの「依頼に失敗した」）は残す＝前のフレームより前に出たものだけ消す
   */
  private watchScreen(): void {
    // 潜水中の一時停止・設定・図鑑は、潜水の続きとして扱う（戻ったときに警告などが消えていないように）
    const inDive = this.state === 'diving' || this.state === 'paused' || (this.state === 'dex' && (this.stateBeforeDex === 'diving' || this.stateBeforeDex === 'paused'));
    const sig = inDive ? 'dive' : this.state + ':' + SCREEN_IDS.map((id) => (document.getElementById(id)?.classList.contains('hidden') === false ? 1 : 0)).join('');
    if (this.screenSig && sig !== this.screenSig) {
      const before = this.prevTickAt;
      this.toastQueue = this.toastQueue.filter((q) => q.born >= before);
      if (this.toastCur && this.toastCur.born < before) this.advanceToast();
      if (this.discoverTimer > 0 && this.discoverAt < before) { $('discover').classList.add('hidden'); this.discoverTimer = 0; }
      if (this.state !== 'diving' && this.state !== 'paused') { this.bannerT = 0; $('scene-banner').classList.remove('show'); }
    }
    this.screenSig = sig;
    this.prevTickAt = performance.now();
  }

  private clearToasts(): void {
    this.toastCur = null;
    this.toastQueue = [];
    $('toast').className = '';
  }

  /** 画面を開き直したときは、中のスクロールを全部いちばん上に戻す（前に触っていた位置の続きにならないように） */
  private resetScroll(root: HTMLElement): void {
    root.scrollTop = 0;
    root.querySelectorAll<HTMLElement>('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; if (e.scrollLeft) e.scrollLeft = 0; });
  }
  private openDex(at?: string): void {
    if (this.state === 'dex') return;
    this.stateBeforeDex = this.state;
    if (this.state === 'diving') this.paused = true;
    this.state = 'dex';
    $('pause').classList.add('hidden');
    $('dex').classList.remove('hidden');
    this.dexView = { mode: 'areas', zone: '', q: '', more: 0, unk: false };
    this.renderDex();
    this.resetScroll($('dex'));
    // Phase 7: opened from a photo (result card / discover card) — go straight to the page
    this.dexDirect = false;
    if (at && (this.save.found[at] || this.pending.has(at))) { this.dexDirect = true; this.showDetail(at); }
  }

  private dexView: { mode: 'areas' | 'area'; zone: string; q: string; more: number; unk: boolean } = { mode: 'areas', zone: '', q: '', more: 0, unk: false };
  private dexGot(id: string): { photo: string; depth: number; score?: number } | undefined { return this.save.found[id] ?? this.pending.get(id); }

  /** 図鑑：エリアの一覧（Z1）→ そのエリアの写真のアルバム（Z5）。最初の画面の重さは、種の数ではなくエリアの数だけで決まる */
  private renderDex(): void {
    const grid = $('dex-grid');
    const v = this.dexView;
    const gotAll = DEX_SPECIES.filter((x) => this.dexGot(x.id)).length;
    $('dex-count').textContent = '';
    $('dex-title').textContent = v.mode === 'area' ? ZONE_NAMES[v.zone as keyof typeof ZONE_NAMES] : '図鑑';
    const ring = (n: number, tot: number, size: number, label: string): string => {
      const r = size / 2 - 4, c = 2 * Math.PI * r, f = tot ? n / tot : 0;
      return `<span class="dx-ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(214,247,241,.14)" stroke-width="4"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#5fe0cf" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><b>${label}</b></span>`;
    };
    const card = (x: (typeof DEX_SPECIES)[number]): HTMLButtonElement => {
      const f = this.dexGot(x.id);
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'dcard' + (f ? '' : ' unk');
      c.innerHTML = `<div class="ph" style="${f ? `background-image:url(${f.photo})` : ''}">${f ? '' : '?'}</div><div class="nm">${f ? x.name : '？？？'}</div>`;
      c.addEventListener('click', () => { this.dexDirect = false; this.showDetail(x.id); });
      return c;
    };
    const PAGE = 48;
    grid.innerHTML = '';
    // 合計の表示・エリア一覧へ戻るボタンはスクロールの外に固定する
    const pin = $('dex-pin');
    pin.innerHTML = '';
    if (v.q.trim()) {
      // 名前で探す：見つけた種だけが対象（名前は見つけるまで出さない）
      const q = v.q.trim();
      const hit = DEX_SPECIES.filter((x) => this.dexGot(x.id) && (x.name.includes(q) || x.sci.toLowerCase().includes(q.toLowerCase())));
      const head = document.createElement('div');
      head.className = 'dx-sub';
      head.textContent = hit.length ? `「${q}」に合う種 ${hit.length}` : `「${q}」に合う、見つけた種はない`;
      grid.appendChild(head);
      const g = document.createElement('div'); g.className = 'dx-cards';
      for (const x of hit.slice(0, PAGE)) g.appendChild(card(x));
      grid.appendChild(g);
      return;
    }
    if (v.mode === 'areas') {
      const top = document.createElement('div');
      top.className = 'dx-top';
      top.innerHTML = `${ring(gotAll, DEX_SPECIES.length, 64, String(gotAll))}<div><div class="dx-k">見つけた生き物</div><div class="dx-n">${gotAll} / ${DEX_SPECIES.length} 種</div></div>`;
      pin.appendChild(top);
      const rows = document.createElement('div'); rows.className = 'dx-areas';
      for (const z of ZONE_ORDER) {
        const list = DEX_SPECIES.filter((x) => x.zone === z);
        if (!list.length) continue;
        const got = list.filter((x) => this.dexGot(x.id)).length;
        // 解放済みのエリアだけ出す（そのエリアに行けるダイブポイントが発見済み、または撮った種がある）
        if (!got && !DIVE_POINTS.some((d) => zoneAt(d.x, d.z) === z && this.discovered.has(d.id))) continue;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'dx-area';
        b.innerHTML = `${ring(got, list.length, 46, String(got))}<span class="dx-an"><b>${ZONE_NAMES[z]}</b><small>${got} / ${list.length} 種</small></span><svg class="dx-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
        b.addEventListener('click', () => { this.dexView = { mode: 'area', zone: z, q: '', more: 0, unk: false }; this.renderDex(); grid.scrollTop = 0; });
        rows.appendChild(b);
      }
      grid.appendChild(rows);
      return;
    }
    const list = DEX_SPECIES.filter((x) => x.zone === v.zone);
    const found = list.filter((x) => this.dexGot(x.id));
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'btn sec dx-back';
    back.textContent = '← エリア一覧へ戻る';
    back.addEventListener('click', () => { this.dexView = { mode: 'areas', zone: '', q: '', more: 0, unk: false }; this.renderDex(); grid.scrollTop = 0; });
    pin.appendChild(back);
    const head = document.createElement('div');
    head.className = 'dx-top';
    head.innerHTML = `${ring(found.length, list.length, 56, String(found.length))}<div><div class="dx-k">撮れた種</div><div class="dx-n">${found.length} / ${list.length} 種</div></div>`;
    grid.appendChild(head);
    const g = document.createElement('div'); g.className = 'dx-cards';
    const shown = list.slice(0, PAGE * (1 + v.more));
    for (const x of shown) g.appendChild(card(x));
    grid.appendChild(g);
    if (list.length > shown.length) {
      const m = document.createElement('button'); m.type = 'button'; m.className = 'btn sec dx-more';
      m.textContent = `もっと見る（あと ${list.length - shown.length} 種）`;
      m.addEventListener('click', () => { v.more++; this.renderDex(); });
      grid.appendChild(m);
    }
  }

  private showDetail(id: string): void {
    const s = SPECIES_BY_ID.get(id)!;
    const f = this.save.found[id] ?? this.pending.get(id);
    const img = $<HTMLImageElement>('dd-photo');
    img.src = f ? f.photo : 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
    img.classList.toggle('none', !f);
    $('dd-zone').textContent = ZONE_NAMES[s.zone];
    $('dd-name').textContent = f ? s.name : '？？？';
    $('dd-sci').textContent = f ? s.sci : '';
    const size = s.size >= 1 ? s.size.toFixed(1) + 'm' : Math.round(s.size * 100) + 'cm';
    const grade = f && f.score !== undefined ? gradeOf(f.score).g : '';
    $('dd-meta').innerHTML = f ? `<div class="dd-tile"><span>水深</span><b>${(() => { const r = s.zone === 'deep' ? nominalRange(s.depth, labAreasOn()) : s.depth; return `${r[0]}〜${r[1]}`; })()}m</b></div><div class="dd-tile"><span>大きさ</span><b>約${size}</b></div><div class="dd-tile"><span>最高の写真</span><b>${grade ? grade + ' 評価' : `${f.depth.toFixed(1)}m`}</b></div>${this.pending.has(id) && !this.save.found[id] ? '<div class="dd-pend">未保存：浮上で登録</div>' : ''}` : '';
    $('dd-desc').textContent = f ? s.desc : s.hint;
    $('dex-detail').classList.remove('hidden');
  }

  private closeDex(): void {
    this.dexDirect = false;
    $('dex').classList.add('hidden');
    $('dex-detail').classList.add('hidden');
    this.state = this.stateBeforeDex;
    if (this.state === 'diving') {
      this.paused = false;
      this.clock.getDelta();
    } else if (this.state === 'paused') {
      $('pause').classList.remove('hidden');
    }
  }

  private boatPos(): { x: number; z: number } | null {
    return this.ads ? null : { x: this.flora.boat.position.x, z: this.flora.boat.position.z };
  }

  private toggleMap(open: boolean): void {
    if (!this.minimap) return;
    $('map').classList.toggle('hidden', !open);
    this.minimap.open = open;
    if (open) {
      this.input.reset();
      const mp = { x: this.camera.position.x, z: this.camera.position.z, yaw: this.displayYaw() };
      this.minimap.drawBig(mp.x, mp.z, mp.yaw, this.boatPos());
    }
  }

  /** 修正バッチ8 (151)：一時停止メニューの「持っている魚を放す」から小画面を開き、放す魚を1匹ずつ選ぶ。
   * 放した魚はその場で泳ぎ去る扱い（世界には戻さない。気絶で獲物を失うときと同じ）。
   * diveCatch は浮上するまでセーブに書かれないので、記録（図鑑・所持金）への影響はない。
   * 全部放すと運搬中ではなくなり、(106) の運搬中の誘引も外れる。 */
  private openRelease(): void {
    if (!this.diveCatch.length) return;
    const list = $('release-list');
    list.innerHTML = '';
    this.diveCatch.forEach((c, i) => {
      const def = SPECIES_BY_ID.get(c.id);
      const known = !!this.save.found[c.id] || this.pending.has(c.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sec';
      b.textContent = `${known && def ? def.name : '見たことのない魚'}（${fmtKg(c.kg)}）を放す`;
      b.addEventListener('click', () => this.askRelease(i, b.textContent ?? ''));
      list.appendChild(b);
    });
    $('pause').classList.add('hidden');
    $('release').classList.remove('hidden');
  }

  private releaseIdx = -1;
  /** 「放す」を押したら、本当に放すかの確認を出す */
  private askRelease(i: number, label: string): void {
    this.releaseIdx = i;
    $('rc-name').textContent = label.replace(/を放す$/, '');
    $('release-confirm').classList.remove('hidden');
  }

  /** 選んだ1匹を放して、一時停止メニューに戻る（続けて別の魚も放せる） */
  private releaseOne(i: number): void {
    if (i < 0 || i >= this.diveCatch.length) return;
    this.diveCatch.splice(i, 1);
    // 一時停止中は carryAggroOn() の state 条件が満たせないので、残りの条件だけで運搬中を入れ直す（再開後の毎フレーム更新でも同じ値になる）
    this.creatures.setCarrying(this.diveCatch.length > 0 && !this.tutDive && !this.ads && !this.ascent && this.missions.active?.kind !== 'urchin');
    $('release').classList.add('hidden');
    this.setPaused(true);
  }

  /** 放さずに一時停止メニューに戻る */
  private closeRelease(): void {
    $('release-confirm').classList.add('hidden');
    $('release').classList.add('hidden');
    this.setPaused(true);
  }

  private setPaused(p: boolean): void {
    if (this.state !== 'diving' && this.state !== 'paused') return;
    this.state = p ? 'paused' : 'diving';
    this.paused = p;
    $('pause').classList.toggle('hidden', !p);
    // 修正バッチ8 (151)：魚を持っているときだけ「持っている魚を放す」を出す
    $('pause-release').classList.toggle('hidden', !this.diveCatch.length);
    if (this.diveCatch.length) $('pause-release').textContent = `持っている魚を放す（${this.diveCatch.length}匹）`;
    // Phase 2: surfacing from the pause menu only with the signal float (or the ADS: F9 (30))
    const anywhere = this.surfaceAnywhere();
    $('abort').classList.toggle('hidden', !anywhere);
    this.input.reset();
    this.clock.getDelta();
  }

  // ------------------------------------------------------------------ flow
  start(): void {
    const B = (window as unknown as Record<string, Record<string, number>>).__BOOT_MS__;
    let tm = performance.now();
    const mark = (k: string) => { const n = performance.now(); B[k] = Math.round(n - tm); tm = n; };
    this.pickHome();
    this.titleCamera(0);
    this.terrain.prime(this.camera.position.x, this.camera.position.z, 90);
    this.setupHome();
    mark('terrainPrime');
    this.state = 'title';
    // S-2：起動したらスタート画面。自動操作（Playwright など）で開いたときは、従来どおり直接ボート画面か
    // プロローグへ入る（既存のプローブを壊さない。スタート画面を見たいときは URL に ?start=1。要確認事項 SA）
    let afterReload = false;
    try { afterReload = sessionStorage.getItem('bd-newgame') === '1'; sessionStorage.removeItem('bd-newgame'); } catch { /* なし */ }
    const wantStart = !navigator.webdriver || new URLSearchParams(location.search).has('start');
    const fresh = this.save.dives === 0 && !this.save.tutorial;
    if (afterReload) { this.titleCamera(0); this.showRecommend(); }
    else if (wantStart) this.showStart();
    else if (fresh) {
      $('title').classList.add('hidden');
      this.startDive(DIVE_POINTS.find((d) => d.id === TUTORIAL_POINT)!, false, true);
    } else this.renderTitle();
    mark('firstRender');
    this.endBoot();
    this.renderer.setAnimationLoop(() => this.tick());
    // build the bathymetric chart while the player is on the title screen
    window.setTimeout(() => this.ensureMinimap(), 1200);
  }

  private ensureMinimap(): Minimap {
    if (!this.minimap) this.minimap = new Minimap($<HTMLCanvasElement>('minimap'), $<HTMLCanvasElement>('bigmap'));
    this.minimap.known = this.discovered;
    return this.minimap;
  }

  // S-2：スタート画面（タイトル）。名前の衝突を避けて状態は 'start'（ボート画面は 'title'）
  private fsAvail = false;
  private fsIsOn: () => boolean = () => false;
  private fsEnter: () => void = () => {};
  /** セーブがある（遊び始めた記録がある）か。初回起動・チュートリアル前は「はじめから」だけを出す */
  private hasPlayedSave(): boolean {
    let raw: string | null = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch { /* ストレージなし */ }
    return !!raw && (this.save.dives > 0 || !!this.save.tutorial);
  }
  /** ローディングのボートが止まる位置を、タイトルの「L」の位置と同じにする（タイトルへ移るときに動かないように）。タイトルを見えない状態で一瞬だけ配置して測る */
  private alignBootBoat(): void {
    const ld = document.getElementById('loading'), st = document.getElementById('start');
    if (!ld || !st || ld.classList.contains('hidden') || !st.classList.contains('hidden')) return;
    const boat = ld.querySelector<HTMLElement>('.bt-boat'), bob = ld.querySelector<HTMLElement>('.bt-bob'), sail = boat?.querySelector<HTMLElement>('.ts-sail'), tSail = st.querySelector('.ts-sail');
    if (!boat || !bob || !sail || !tSail) return;
    st.style.visibility = 'hidden'; st.classList.remove('hidden');
    const to = tSail.getBoundingClientRect();
    st.classList.add('hidden'); st.style.visibility = '';
    // 舟のアニメーションには触らない（止めて戻すと最初からやり直しになり、舟が戻ってまた走ってくる）。
    // 位置は offsetLeft／offsetTop（変形を含まない配置だけの位置）から割り出す
    const curBy = parseFloat(ld.style.getPropertyValue('--by')) || 0;
    ld.style.setProperty('--bx', `${to.left - sail.offsetLeft}px`);
    ld.style.setProperty('--by', `${curBy + (to.top - (boat.offsetTop + sail.offsetTop))}px`);
  }
  /** 起動のローディング（LD1）を閉じる。タイトルへ行くときは、ヨットがタイトルの「L」の位置まで進んでから重なって消える */
  private endBoot(): void {
    const ld = $('loading');
    const st = $('start');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (st.classList.contains('hidden') || reduce) { ld.classList.add('hidden'); return; }
    const wait = Math.max(0, BOOT_MIN_MS - performance.now());
    // 回線が遅いと、最初の描画（ボートが走り出す）は読み込み開始からかなり後になる。performance.now() だけで待つと、
    // ボートがまだ左から来る途中で着地の動きに入ってしまうので、ボートの走る動きが終わるのも待つ
    const boat0 = $('bt-boat');
    const sailed = Promise.all(boat0.getAnimations().map((a) => a.finished.catch(() => undefined)));
    const waited = new Promise<void>((r) => window.setTimeout(r, wait));
    void Promise.all([sailed, waited]).then(() => {
      const boat = $('bt-boat');
      const from = boat.querySelector('.ts-sail')!.getBoundingClientRect();
      const to = st.querySelector('.ts-sail')!.getBoundingClientRect();
      // いまの位置は計算済みの行列ではなく実際の矩形から取る（ボートの基準は left:0 なので、矩形の left が現在の移動量）
      const curX = boat.getBoundingClientRect().left;
      ld.classList.add('bt-land');
      boat.style.animation = 'none';
      boat.style.transform = `translateX(${curX}px)`;
      void boat.offsetWidth;
      boat.style.transition = 'transform .7s ease-in-out';
      boat.style.transform = `translate(${curX + to.left - from.left}px, ${to.top - from.top}px)`;
      window.setTimeout(() => {
        ld.classList.add('bt-out');
        window.setTimeout(() => ld.classList.add('hidden'), 520);
      }, 720);
    });
  }
  /** タイトルへ戻る：暗転 → 深い所のタイトルから海面が下がってきて（ホームへ行くときの逆）いつものタイトルに戻る */
  private backToStart(): void {
    const st = $('start'), fade = $('fade');
    fade.classList.add('on');
    window.setTimeout(() => {
      st.classList.add('ts-go', 'ts-snap');
      this.showStart();
      void st.offsetWidth;
      fade.classList.remove('on');
      window.setTimeout(() => {
        st.classList.remove('ts-snap');
        st.classList.add('ts-back');
        void st.offsetWidth;
        st.classList.remove('ts-go');
        window.setTimeout(() => st.classList.remove('ts-back'), TITLE_DIVE_MS + 600);
      }, 700);
    }, 750);
  }
  private showStart(): void {
    this.state = 'start';
    $('title').classList.add('hidden');
    $('start').classList.remove('hidden');
    const has = this.hasPlayedSave();
    $('st-continue').classList.toggle('hidden', !has);
    $('st-new').className = has ? 'btn sec st-main' : 'btn pri st-main';
    $('st-new').textContent = has ? 'はじめから' : 'ニューゲーム';
    $('st-confirm').classList.add('hidden');
    $('st-log').textContent = has ? `LOG ${String(this.save.dives ?? 0).padStart(3, '0')} ／ 図鑑 ${this.foundCount}種 ／ ${yen(this.save.money ?? 0)}` : '';
    $('st-day').textContent = has ? `DAY ${this.save.day ?? 1} ▸` : '';
  }
  private bindStart(): void {
    const syncSnd = () => {
      const off = !!this.save.muted;
      const b = $('st-sound');
      b.setAttribute('aria-label', off ? 'サウンド：OFF（押すとON）' : 'サウンド：ON（押すとOFF）');
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/>${off ? '<path d="M16 9l5 6M21 9l-5 6"/>' : '<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>'}</svg>`;
    };
    syncSnd();
    $('st-sound').addEventListener('click', () => {
      this.audio.unlock();
      this.save.muted = !this.save.muted;
      this.audio.setMuted(!!this.save.muted);
      $('set-sound').textContent = this.save.muted ? 'サウンドをONにする' : 'サウンドをOFFにする';
      syncSnd();
      this.writeSave();
    });
    $('st-continue').addEventListener('click', () => this.diveFromTitle());
    $('st-new').addEventListener('click', () => {
      this.audio.unlock();
      if (this.hasPlayedSave()) $('st-confirm').classList.remove('hidden');
      else this.startGame('new');
    });
    $('st-no').addEventListener('click', () => $('st-confirm').classList.add('hidden'));
    $('st-yes').addEventListener('click', () => this.startGame('new'));
    $('rc-fs').addEventListener('click', () => { this.fsEnter(); this.beginNewGame(); });
    $('rc-go').addEventListener('click', () => this.beginNewGame());
  }
  /** タイトルのコンティニュー：海面が上がっていき（画面が沈む）、深さとともに暗くなって、約 3 秒でホームへ */
  private diveFromTitle(): void {
    const st = $('start');
    if (this.state !== 'start' || st.classList.contains('ts-go')) return;
    this.audio.unlock();
    st.classList.add('ts-go');
    window.setTimeout(() => {
      const fade = $('fade');
      fade.style.transition = 'none'; fade.classList.add('on'); void fade.offsetWidth; fade.style.transition = '';
      this.startGame('continue');
      st.classList.remove('ts-go');
      window.setTimeout(() => fade.classList.remove('on'), 60);
    }, TITLE_DIVE_MS);
  }
  /** スタート画面から。continue＝ボート画面へ。new＝（記録があれば消してから）おすすめの札 → プロローグ */
  private startGame(mode: 'continue' | 'new'): void {
    if (this.state !== 'start') return;
    this.audio.unlock();
    $('start').classList.add('hidden');
    if (mode === 'continue') {
      this.state = 'title';
      $('title').classList.remove('hidden');
      this.renderTitle();
      return;
    }
    if (this.hasPlayedSave()) {
      // セーブは 1 つだけ。初期値で上書きして読み込み直す（端末の設定 save.ui・サウンドは残す）
      const fresh = { ...freshSave(), ui: this.save.ui, muted: this.save.muted };
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(fresh)); sessionStorage.setItem('bd-newgame', '1'); } catch { /* ストレージなし */ }
      window.location.reload();
      return;
    }
    this.showRecommend();
  }
  /** 「全画面・横向きがおすすめ」の札。すでに全画面かつ横向きなら出さずにすぐ始める */
  private showRecommend(): void {
    const landscape = window.innerWidth >= window.innerHeight;
    if (this.fsIsOn() && landscape) { this.beginNewGame(); return; }
    this.state = 'start';
    $('title').classList.add('hidden');
    $('rc-fs').classList.toggle('hidden', !this.fsAvail);
    $('rc-note').classList.toggle('hidden', this.fsAvail);
    $('rc-go').textContent = this.fsAvail ? 'このままはじめる' : 'はじめる';
    $('recommend').classList.remove('hidden');
  }
  /** ニューゲーム：コンティニューと同じ「海面が上がっていく」演出のあと、ホームへは行かずサンゴ礁へ直行（プロローグ → チュートリアル） */
  private beginNewGame(): void {
    $('recommend').classList.add('hidden');
    const st = $('start');
    this.showStart();
    st.classList.add('ts-go');
    window.setTimeout(() => {
      const fade = $('fade');
      fade.style.transition = 'none'; fade.classList.add('on'); void fade.offsetWidth; fade.style.transition = '';
      this.state = 'title';
      $('title').classList.add('hidden');
      st.classList.add('hidden'); st.classList.remove('ts-go');
      this.startDive(DIVE_POINTS.find((d) => d.id === TUTORIAL_POINT)!, false, true);
    }, TITLE_DIVE_MS);
  }

  /** ホームの背景：解放済みのエリアの海を、ゆっくり前へ進みながら映す */
  private homeDp: DivePoint | null = null;
  private homeBase = 0;
  private homeSwapping = false;
  private homeRoute = { cx: 0, cz: 0, r: 30, a0: 0, dir: 1, ok: true };
  /** 円の道すじ上の点と進む向き（d はそこまでに進んだ距離） */
  private routeAt(R: { cx: number; cz: number; r: number; a0: number; dir: number }, d: number): { x: number; z: number; yaw: number } {
    const a = R.a0 + (d / R.r) * R.dir;
    const fx = -Math.sin(a) * R.dir, fz = Math.cos(a) * R.dir;
    return { x: R.cx + Math.cos(a) * R.r, z: R.cz + Math.sin(a) * R.r, yaw: Math.atan2(-fx, -fz) };
  }
  /** 水面に出ず、地形にぶつからない道すじを選ぶ：エリアのまわりで大きな円を試し、円の上と内外がいちばん深く開けているものにする。円なので終わりがなく、暗転でつなぐ必要もない */
  private chooseRoute(dp: DivePoint): { cx: number; cz: number; r: number; a0: number; dir: number; ok: boolean } {
    let best = { cx: dp.x, cz: dp.z, r: 30, a0: 0, dir: 1, ok: false };
    let bestScore = -1e9;
    for (let ox = -40; ox <= 40; ox += 20) for (let oz = -40; oz <= 40; oz += 20) for (const r of [24, 34, 46]) {
      const cx = dp.x + ox, cz = dp.z + oz;
      let top = -1e9, outside = 0;
      const n = Math.ceil((2 * Math.PI * r) / 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        for (const dr of [-6, 0, 6]) top = Math.max(top, heightAt(cx + Math.cos(a) * (r + dr), cz + Math.sin(a) * (r + dr)));
        if (areaIdAt(cx + Math.cos(a) * r, cz + Math.sin(a) * r) !== dp.id) outside++;
      }
      const score = -top - outside * 4 + r * 0.05;
      if (score > bestScore) { bestScore = score; best = { cx, cz, r, a0: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? 1 : -1, ok: top <= -4.5 && outside === 0 }; }
    }
    return best;
  }
  /** ホーム画面の何もない所をタップしたら、映る海をランダムに切り替える（海の絵だけを暗くしてから入れ替える。ボタンはそのまま） */
  private bindHomeSwap(): void {
    // 右のタブは「今やること」の枠のすぐ下に（枠の高さが変わっても、重ならない範囲でできるだけ上に）
    const card = $('story-card'), wrap = document.querySelector<HTMLElement>('.title-wrap.home')!;
    const placeDock = () => {
      const dock = wrap.querySelector<HTMLElement>('.dock');
      if (!dock || window.matchMedia('(orientation: landscape) and (max-height: 620px)').matches) { wrap.style.removeProperty('--dock-y'); return; }
      const w = wrap.getBoundingClientRect(), c = card.getBoundingClientRect();
      if (!c.height || !w.height) return;
      const y = c.bottom - w.top + 44 + dock.offsetHeight / 2;
      wrap.style.setProperty('--dock-y', `${Math.min(y, w.height * 0.62).toFixed(0)}px`);
    };
    new ResizeObserver(placeDock).observe(card);
    window.addEventListener('resize', placeDock);
    window.setTimeout(placeDock, 0);
    $('title').addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (this.state !== 'title' || this.homeSwapping || this.traveling || this.dawning || this.talk.active) return;
      if (!$('home-menu').classList.contains('hidden')) return; // メニューが開いているときのタップは閉じるだけ
      if (t.closest('button, a, input, select, summary, details, label, .dock, .home-menu, .home-bar, #q-board, .panel, [role="dialog"]')) return;
      if (!$('title').contains(t) || t.closest('section.screen') !== $('title')) return;
      if (DIVE_POINTS.filter((dp) => this.discovered.has(dp.id) && dp.requires !== 'ads').length < 2) return;
      this.homeSwapping = true;
      const cv = this.renderer.domElement;
      cv.style.transition = 'opacity .45s ease'; cv.style.opacity = '0';
      window.setTimeout(() => {
        this.pickHome(); this.setupHome();
        window.setTimeout(() => { cv.style.opacity = '1'; window.setTimeout(() => { cv.style.transition = ''; this.homeSwapping = false; }, 480); }, 250);
      }, 480);
    });
  }
  private pickHome(): void {
    let list = DIVE_POINTS.filter((dp) => this.discovered.has(dp.id) && dp.requires !== 'ads');
    // 夜は沖の海だと何も見えないので、浅いエリアだけ
    if (nightOf(this.save.clock ?? 0) >= 0.5) { const sh = list.filter((dp) => heightAt(dp.x, dp.z) > -14); if (sh.length) list = sh; }
    if (!list.length) return;
    const pool = (list.length > 1 ? list.filter((d) => d.id !== this.homeDp?.id) : list).slice().sort(() => Math.random() - 0.5);
    // ぶつからずに水中を進める道すじが取れるエリアだけを使う（浅すぎる川などは外す）
    let found = false;
    for (const dp of pool) {
      const r = this.chooseRoute(dp);
      if (r.ok) { this.homeDp = dp; this.homeRoute = r; found = true; break; }
    }
    if (!found) {
      this.homeDp = list.find((d) => d.id === 'lagoon') ?? list[0];
      this.homeRoute = this.chooseRoute(this.homeDp);
    }
    this.homeBase = this.titleT;
    this.homeY = NaN;
  }
  private setupHome(): void {
    const dp = this.homeDp;
    if (!dp) return;
    this.titleCamera(this.titleT);
    const cp = this.camera.position;
    this.terrain.prime(cp.x, cp.z, 80);
    this.volumes.prime(cp.x, cp.z);
    this.weather = weatherOf(this.save.day ?? 1);
    const w = WEATHER[this.weather];
    this.env.weatherLight = w.light; this.env.weatherFog = w.fog;
    const homeNight = nightOf(this.save.clock ?? 0);
    // ホーム画面の夜は、ダイビング中と同じライトをつけて、照らした範囲だけ明るくする（全体は本番の夜のまま。2026-12-07）
    this.env.night = homeNight;
    this.env.lightOn = homeNight >= 0.5;
    this.env.lightPower = this.has('light') ? 2.4 : 2;
    this.env.lightBoost = homeNight >= 0.5 ? 4 : 1;
    this.creatures.night = homeNight >= 0.5;
    this.creatures.ads = false;
    this.creatures.weatherMult = (def) => weatherMultOf(def, this.weather);
    this.gateFree = new Set(GATE.areas.filter((a) => gateWeight(a, dp.x, dp.z) >= GATE.edge));
    this.creatures.gate = {
      zone: (z) => (GATE.areas as readonly string[]).includes(z) && !this.discovered.has(z) && !this.gateFree.has(z),
      inside: (x, z) => this.gateBlocked(x, z, GATE.soft),
    };
    this.creatures.reshuffle(cp);
    this.creatures.primeAround(cp);
  }
  private titleCamera(t: number): void {
    const dp = this.homeDp;
    if (!dp) {
      const x = -20 + Math.sin(t * 0.03) * 14;
      const z = 205 + t * 0.6 % 40;
      this.camera.position.set(x, Math.max(heightAt(x, z) + 4.5, -9), z);
      this.camera.rotation.set(-0.12 + Math.sin(t * 0.1) * 0.03, Math.PI + 0.4 + Math.sin(t * 0.05) * 0.25, 0, 'YXZ');
      return;
    }
    const SPEED = 0.7;
    const d = Math.max(0, t - this.homeBase) * SPEED;
    const R = this.homeRoute;
    const { x, z, yaw } = this.routeAt(R, d);
    // 岩や起伏に合わせて上下しないよう、前方と左右の最も高い地形を見て、ゆっくり追わせる（上がるのは少し早く、下がるのはさらにゆっくり）
    let top = -1e9;
    for (let ahead = 0; ahead <= 28; ahead += 4) {
      const q = this.routeAt(R, d + ahead);
      for (const side of [-5, 0, 5]) top = Math.max(top, heightAt(q.x - Math.cos(q.yaw) * side, q.z + Math.sin(q.yaw) * side));
    }
    // 水面（0m）に出ないよう、カメラは水面から 1.5m 以上下に置く
    const target = Math.min(Math.max(top + 4, -14), -1.5);
    const dtH = Math.min(0.1, Math.max(0, t - this.homeLastT)); this.homeLastT = t;
    if (!Number.isFinite(this.homeY)) this.homeY = target;
    this.homeY += (target - this.homeY) * (1 - Math.exp(-dtH / (target > this.homeY ? 1.2 : 3.5)));
    this.camera.position.set(x, this.homeY, z);
    this.camera.rotation.set(-0.1 + Math.sin(t * 0.09) * 0.025, yaw + Math.sin(t * 0.06) * 0.1, 0, 'YXZ');
  }
  private homeY = NaN;
  /** 結果画面のあいだに次のホームを決めてあるか（toTitle で選び直さない） */
  private homeReady = false;
  /** 結果画面からホームへの暗転の最中か */
  private resFading = false;
  private homeLastT = 0;

  /** The diner's urchin harvest: straight to the rocks, straight back afterwards. */
  private quickUrchin(): void {
    const dp = DIVE_POINTS.find((d) => d.id === 'rocky')!;
    $('kitchen').classList.add('hidden');
    this.quick = { kind: 'urchin', started: false };
    this.startDive(dp, true);
  }


  /** 潜る前のダイブログに書く内容（その回の条件） */
  private diveLogInfo(dp: DivePoint, site: DiveSite): DiveLogInfo {
    const day = this.save.day ?? 1, w = WEATHER[weatherOf(day)];
    const depth = Math.max(1, Math.round(-heightAt(dp.x, dp.z)));
    const buff = site.ads ? null : this.save.buff ?? null;
    return {
      no: (this.save.dives ?? 0) + 1,
      name: dp.name,
      rows: [
        ['DAY', `${day}日目 ・ ${timeLabel(this.save.clock ?? 0)}`],
        ['WEATHER', site.ads ? '—' : `${w.icon} ${w.name}`],
        ['POINT', dp.name],
        ['DEPTH', `約 ${depth} m`],
        ['TANK', site.ads ? '大気圧潜水服' : `${AIR_TANK[this.save.airLv ?? 0].cap} bar`],
      ],
    };
  }

  /** 場面に合わせて BGM を切り替える（毎フレーム）。水中は鳴らさない。タイトル・メニューは 4 曲からランダム（設定で固定できる）、しおさい亭は専用の曲 */
  private syncBgm(): void {
    if (this.bgmHold || !this.audio.ctx) return;
    this.bgm.setMuted(this.audio.muted);
    // ニューゲームの導入（おすすめの札）は、曲のはじめの低い伴奏だけにする。どうせすぐ海に入る
    this.bgm.lowOnly = !$('recommend').classList.contains('hidden');
    const inWater = this.state === 'diving' || this.state === 'paused';
    const underwater = inWater || this.traveling;
    if (!inWater) this.bgmArea = '';   // 次に潜るときは、潜る場所のエリアから始める
    // 起動のローディング中は鳴らさない（タイトル画面が出たところから始める）
    const booting = !$('loading').classList.contains('hidden');
    // 潜水中は、今いる場所のエリアの曲。エリアの境目では前の曲が消えながら次の曲が入ってくる。ローディング（向かっている間）は鳴らさない
    const area = inWater && !this.traveling ? this.bgmAreaNow() : '';
    const dive = BGM_IN_DIVE && area ? this.diveSongOf(area) : '';
    const crossing = !!dive && this.bgm.mode === 'dive' && !!this.bgm.diveSong && this.bgm.diveSong !== dive;
    this.bgm.diveSong = dive;
    if (dive && !this.bgmPreloaded && this.bgm.ready) { this.bgmPreloaded = true; this.bgm.preload(DIVE_AREAS.flatMap((x) => x.songs.map((y) => y.id))); }   // 今の曲が鳴ってから、ほかのエリアの楽器も先に読む
    const mode: BgmMode = booting || (underwater && !dive) || this.traveling ? 'off' : dive ? 'dive' : this.kitchen.isOpen ? 'inn' : 'menu';
    // しおさい亭の出入り（メニューの曲 ↔ 亭の曲）は、ゆっくり消して、ゆっくり入れる（2026-12-07：速すぎたので）
    const innSwitch = (mode === 'inn') !== (this.bgm.mode === 'inn') && mode !== 'off' && this.bgm.mode !== 'off';
    this.bgm.setMode(mode, crossing ? BGM_AREA_FADE.out : underwater ? 1.2 : innSwitch ? BGM_INN_FADE.out : 0.8, crossing ? BGM_AREA_FADE.in : innSwitch ? BGM_INN_FADE.in : 1.8);
  }

  /** 曲を決めるエリア（潜水中の今いる場所）。境目の行き来で曲が入れ替わりすぎないよう、新しい場所に BGM_AREA_FADE.stay 秒いてから切り替える */
  private bgmAreaNow(): string {
    const p = this.camera.position, now = performance.now() / 1000;
    const z = zoneAt(p.x, p.z), here = z === 'offshore' ? 'dropoff' : z;   // 沖はドロップオフの曲
    if (!this.bgmArea) { this.bgmArea = this.site.area; this.bgmCand = ''; }
    if (here === this.bgmArea) this.bgmCand = '';
    else if (here !== this.bgmCand) { this.bgmCand = here; this.bgmCandSince = now; }
    else if (now - this.bgmCandSince >= BGM_AREA_FADE.stay) { this.bgmArea = here; this.bgmCand = ''; }
    return this.bgmArea;
  }
  private bgmArea = '';
  private bgmPreloaded = false;
  private bgmCand = '';
  private bgmCandSince = 0;

  /** そのエリアで潜水中に流す曲の id（エリアごとに 1 曲）。曲のないエリアは '' */
  private diveSongOf(area: string): string {
    return DIVE_AREAS.find((x) => x.id === area)?.songs[0]?.id ?? '';
  }

  /** 潜るエリアの lab の地形を作って世界へ置く（ほかのエリアは外す）。潜る前のダイブログの間に呼ぶ（重いので起動時には作らない） */
  private async prepareAreas(dp: DivePoint): Promise<void> {
    if (!this.labAreas) return;
    try {
      await this.labAreas.ensure(areaKeysForPoint(dp.id, this.mobileBuild), (changed) => this.onAreasChanged(changed));
    } catch (e) { console.error('lab のエリアの準備に失敗（昔の地形で潜ります）', e); }
  }

  private onAreasChanged(changed: AreaPlace[]): void {
    for (const pl of changed) { const r = pl.half + 30; this.terrain.invalidate(pl.cx - r, pl.cz - r, pl.cx + r, pl.cz + r); }
    this.flora.refilterScatter();
    if (this.homesBase) { restoreHomes(this.flora.homes, this.homesBase); rebuildHomes(this.flora.homes, this.labAreas!.hosts); }
  }

  /** 潜水中、泳いで別のエリアに近づいたら、その地形を読み込む（離れた分は外す） */
  private streaming = false;
  private streamAreas(): void {
    if (!this.labAreas || this.streaming || this.traveling || this.state !== 'diving' || this.paused || this.ascent) return;
    const p = this.camera.position;
    const want = this.labAreas.wantedAround(p.x, p.y, p.z);
    if (!want) return;
    this.streaming = true;
    const adding = want.some((k) => !this.labAreas!.keys.includes(k));
    if (adding) this.toast('この先の地形を読み込み中…', '', 2);
    // 作る間は画面が止まるので、先に 2 コマ描いて知らせを出す
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.state !== 'diving' || this.traveling) { this.streaming = false; return; }
      this.labAreas!.ensure(want, (changed) => {
        this.onAreasChanged(changed);
        this.chests.reseat();
        this.creatures.rehome(this.camera.position);
      }).catch((e) => console.error('エリアの読み込みに失敗', e)).finally(() => { this.streaming = false; });
    }));
  }

  private startDive(dp: DivePoint, quick = false, prologue = false, instant = false): void {
    if (dp.requires !== 'ads' && this.nightBlocked()) {
      $('dive-select').classList.add('hidden');
      // F4-3 (88)：押すたびに女将さんの小型吹き出し（しおさい亭を指す）。表示中は出し直さない
      if (!this.talk.miniOpen && !this.talk.active) this.talk.showMini('okami', NIGHT_NO_LIGHT, 3.5, '#open-kitchen');
      return;
    }
    if (!quick) this.quick = null;
    this.audio.unlock();
    this.diveProbe.begin(dp.id);
    const fade = $('fade');
    if (prologue || instant) {
      fade.classList.add('on');
      window.setTimeout(() => { void this.prepareAreas(dp).then(() => this.beginDive(siteOfPoint(dp), quick, prologue, fade, Promise.resolve())); }, 650);
      return;
    }
    if (this.traveling || this.dawning) return;
    // 潜る前のダイブログ（入り → 待ち → 出）。入りが終わったら潜水の準備（生き物の生成・シェーダの事前コンパイル）を始め、
    // 書き込みを最低の長さ見せて、準備も終わったら出へ。演出は途中で切れない（2026-12-08）
    this.traveling = true;
    this.audio.anchor();
    let site = siteOfPoint(dp);
    let hold!: Promise<void>;
    hold = this.diveLog.play(this.diveLogInfo(dp, site), async () => {
      fade.classList.add('on');
      this.wantPreload = true;
      await this.prepareAreas(dp); // lab のエリアを作る（開始位置が変わるので、そのあとで場所を決め直す）
      site = siteOfPoint(dp);
      try {
        this.diveProbe.time('潜水の準備 全体（同期）', () => this.beginDive(site, quick, prologue, fade, hold));
      } catch (e) {
        // 潜水の準備が途中で例外になっても、暗転とダイブログで固まらないよう、ボート画面へ戻す
        console.error('beginDive failed', e);
        fade.classList.remove('on');
        this.paused = true;
        this.toTitle();
        this.toast('潜水の準備に失敗しました。もう一度ためしてください', 'warn', 4);
        return Promise.resolve();
      }
      // 景色の GLB も待つ（そろうまで手続き生成の景色は隠してある。上限を超えたら待たずに入る）
      const flora = Promise.race([this.flora.modelsReady, new Promise<void>((r) => window.setTimeout(r, FLORA_LOD.waitMs))]);
      void this.divePreload.then(() => this.diveProbe.mark('写真モデルの先読み 完了'));
      void flora.then(() => this.diveProbe.mark('景色モデル 完了'));
      return Promise.all([this.diveWarm, this.divePreload, flora]);
    });
    void hold.then(() => { this.traveling = false; });
  }

  /** 暗転のあいだに潜水を始める（旧 startDive の本体）。hold が終わるまで暗転を解かない */
  private prologuePage = 0;
  private prologueBusy = false;
  private showProloguePage(fade: boolean): void {
    const set = (): void => {
      const last = this.prologuePage >= PROLOGUE.length - 1;
      $('pr-text').textContent = PROLOGUE[this.prologuePage];
      $('pr-go').textContent = last ? '潜りはじめる' : '次へ ▶';
      $('pr-dots').textContent = PROLOGUE.map((_, i) => (i === this.prologuePage ? '●' : '○')).join('');
      $('pr-skip').classList.toggle('hidden', last);
    };
    if (!fade) { set(); return; }
    this.prologueBusy = true;
    $('pr-text').classList.add('fade');
    window.setTimeout(() => { set(); $('pr-text').classList.remove('fade'); this.prologueBusy = false; }, 200);
  }
  private prologueNext(end: () => void): void {
    if (this.prologueBusy) return;
    if (this.prologuePage >= PROLOGUE.length - 1) { end(); return; }
    this.prologuePage++;
    this.showProloguePage(true);
  }

  private beginDive(site: DiveSite, quick: boolean, prologue: boolean, fade: HTMLElement, hold: Promise<void>): void {
    {
      const pre = this.wantPreload;
      this.wantPreload = false;
      this.divePreload = Promise.resolve();
      this.site = site;
      this.boatAt = quick ? this.boatAt : { x: site.x, z: site.z };
      this.ads = site.ads;
      // the dish eaten in the diner powers up this one dive
      this.buff = this.ads ? null : this.save.buff ?? null;
      if (this.buff) { this.save.buff = null; this.writeSave(); }
      this.airMax = (this.ads ? 220 : AIR_TANK[this.save.airLv ?? 0].cap) * (this.buff === 'nabe' ? 1.1 : 1);
      this.air = this.airMax;
      this.diveTime = 0;
      this.clearMapFound();
      this.sDoneCh.clear();
      this.flowWarned = false; this.flowAir = 1;
      this.narcDeepT = 0;
      this.airWarned = 0;
      this.narcBlur = 0;
      this.narcBlurT = 0;
      this.diveMaxDepth = 0;
      this.diveShots = 0;
      this.pending.clear();
      this.creatures.companion = null;
      this.tutDive = !this.save.tutorial && !this.ads;
      this.creatures.noCurious = this.tutDive;
      this.vel.set(0, 0, 0);
      // a few metres down after the giant-stride entry, clear of the boat's keel (~1.8 m draft)
      // 浅い所から潜るときは、地面の下に入らないよう海底の少し上から始める（水深 2.5m で -1.6m）
      const startY = this.ads ? -175 : Math.max(-3.2, heightAt(site.x, site.z) + 0.9);
      this.camera.position.set(site.x, startY, site.z);
      this.gateFree = new Set(GATE.areas.filter((a) => gateWeight(a, site.x, site.z) >= GATE.edge));
      this.yaw = site.yaw; // face offshore (+z); the estuary / river face upstream (-z)
      this.pitch = this.ads ? -0.5 : -0.35;
      // プロローグの説明中は潜水の更新が止まっていて向きが反映されないため、ここで向きを合わせておく（説明を読み終えた瞬間に視界が切り替わらないように）
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      // moored ~12 m up-current behind the diver, stern (ladder) facing the diver
      this.flora.placeBoat(site.boat.x, site.boat.z, site.boat.yaw); // 河口・川（上流向き）はボートが下流（+z）側
      this.ensureMinimap();
      this.flora.boat.visible = !this.ads;
      // 足元のまわりだけ同期で作る（以前は半径 80m を一度に作って 100〜500ms 止まっていた）。残りは暗転の間にコマを分けて作る（primeTerrainSpread）
      this.diveProbe.time('地形（足元）', () => { this.terrain.prime(site.x, site.z, 30); this.volumes.prime(site.x, site.z); });
      this.creatures.night = !this.ads && nightOf(this.save.clock ?? 0) >= 0.5;
      // Phase 4: the day's weather shapes this dive (ADS dives are always calm and clear)
      this.weather = this.ads ? 'sunny' : weatherOf(this.save.day ?? 1);
      const wNow = WEATHER[this.weather];
      this.creatures.weatherMult = (def) => weatherMultOf(def, this.weather);
      this.creatures.ads = this.ads;
      this.env.weatherLight = wNow.light;
      this.env.weatherFog = wNow.fog;
      this.creatures.clearBait();
      this.creatures.grab = null;
      this.clearBaitVisual();
      this.refreshBaitUi();
      this.creatures.gate = {
        zone: (z) => (GATE.areas as readonly string[]).includes(z) && !this.discovered.has(z) && !this.gateFree.has(z),
        inside: (x, z) => this.gateBlocked(x, z, GATE.soft),
      };
      this.diveProbe.time('生き物の配置（reshuffle）', () => this.creatures.reshuffle(this.camera.position));
      this.creatures.events.length = 0;
      this.placeCurrents();
      if (this.save.dives === 0 && !this.ads && !this.tutDive) {
        // first dive: something showy within the first minute (a sea turtle just ahead, 5-6 m down)
        const tz = site.z + 11, tx = site.x + 2;
        this.creatures.placeNear('turtle', new THREE.Vector3(tx, Math.max(heightAt(tx, tz) + 1.5, -6), tz));
      }
      // the new site's species are built while the screen is still fading in
      this.creatures.buildBudgetMs = 40;
      window.setTimeout(() => (this.creatures.buildBudgetMs = 6), pre ? DIVE_LOG.preloadMs + 400 : 2500); // 先読みの間は暗転の中なので、映っている種の差し替えも許す
      this.diveProbe.time('生き物の生成（primeAround）', () => this.creatures.primeAround(this.camera.position));
      if (pre) this.divePreload = this.creatures.photoPreload(this.camera.position, DIVE_LOG.preloadMs);
      // DEBUG-PANEL:BEGIN 「選んだ魚だけ」モード（無効なら null で通常どおり。有効なら選んだ種だけを周囲に置く）
      this.creatures.only = debugOnlySetting();
      this.creatures.applyOnly(this.camera.position, this.yaw);
      // DEBUG-PANEL:END
      this.env.lightOn = this.ads;
      this.env.lightPower = this.ads || this.has('light') ? 1.6 : 1;
      this.env.lightBoost = 1;
      this.creatures.stealth = this.has('rebreather') ? 0.5 : 1;
      this.env.night = this.ads ? 0 : nightOf(this.save.clock ?? 0);
      this.creatures.night = this.env.night >= 0.5;
      this.nightAnnounced = this.env.night >= 0.5 ? 2 : (this.save.clock ?? 0) >= FISHING.duskAt ? 1 : 0;
      this.tool = 'camera';
      this.reload = 0;
      this.diveCatch = [];
      this.diveFinds = [];
      this.pendingScenes.clear();
      this.spotHinted.clear();
      this.zoomShown.clear();
      this.questCut = null;
      this.questCutFor = null;
      this.sceneAnnounced.clear();
      this.bannerT = 0;
      $('scene-banner').classList.remove('show');
      this.clueSaid = false;
      this.sceneLine = null;
      this.questToast = null;
      this.activeQuest = null;
      this.surveySeen.clear();
      this.spearFx.visible = false;
      this.pendingHit = null; this.impaled = null; this.kickY = 0; this.hitZoom = 0; this.camera.zoom = 1; this.camera.updateProjectionMatrix();
      $('hud').classList.remove('spear');
      this.toolBtnHidden = !this.has('spear') || this.ads;
      $('btn-tool').classList.toggle('hidden', this.toolBtnHidden);
      this.vmHand.visible = this.vmGun.visible = false;
      // special sights: staged for the chapter that asks for them, later left to chance
      const ch = this.chapter;
      const nightNow = nightOf(this.save.clock ?? 0) >= 0.5;
      const sceneIds: SceneId[] = [];
      if (!this.ads && !quick && !this.tutDive && ch?.scene && !this.save.scenes?.[ch.scene]) sceneIds.push(ch.scene);
      // F7 (40)：ウニ漁（しおさい亭の仕込み）の間は光景などのイベントの抽選を止める（ウニ漁に集中できるように）
      // F4-4 (78)：運の光景は、ストーリーでマッコウクジラ（whalesleep）を撮るまで抽選しない
      if (!this.ads && !quick && !this.tutDive && this.save.scenes?.whalesleep) {
        // at most one sight left to luck per dive; the story ones only after the story has shown them
        const luck = (Object.keys(SCENES) as SceneId[]).filter((id) => {
          const S = SCENES[id];
          if (sceneIds.includes(id) || !S.points.includes(site.area) || !!S.night !== nightNow && id !== 'spawning') return false;
          if (CHAPTERS.some((c) => c.scene === id) && !this.save.scenes?.[id]) return false;
          return true;
        }).sort(() => Math.random() - 0.5);
        const hit = luck.find((id) => Math.random() < SCENES[id].chance);
        if (hit) sceneIds.push(hit);
      }
      this.scenes.start(sceneIds, new THREE.Vector3(site.x, 0, site.z));
      const fixed = ch?.scene ? SCENE_AT[ch.scene] : undefined;
      this.stagedScene = fixed && sceneIds.includes(ch!.scene!) ? ch!.scene! : null;
      this.pendingSpots.clear();
      this.pendingSpotPhotos.clear();
      // now and then something lies on the floor
      if (this.ads || !this.save.tutorial) this.finds.clear();
      else this.finds.spawn(new THREE.Vector3(site.x, 0, site.z), (x, z) => !(zoneAt(x, z) === 'cave') && caveRoofAt(x, z) === null);
      // the first dive is the tutorial
      this.tut.step = this.save.tutorial || this.ads ? -1 : 0;
      this.uTut.step = -1; this.uTut.t = 0; this.uTut.praise = 0; // (136)：ウニ漁チュートリアルは潜水ごとに仕切り直し（開始はウニ漁が始まった時点）
      this.tut.t = 0; this.tut.moved = 0; this.tut.looked = 0; this.tut.praise = 0; this.tut.down = 0; this.tut.repeat = 0; this.tut.depth0 = -this.camera.position.y;
      this.tut.from.copy(this.camera.position);
      $('coach').classList.toggle('hidden', this.tut.step < 0);
      $('hud').classList.remove('hl-air', 'hl-surface', 'hl-down', 'hl-up', 'tut-lock'); this.input.enabled = true;
      if (this.env.night && this.hasTorch()) { this.env.lightOn = true; $('btn-light').classList.add('on'); }
      if (this.env.night && !this.ads && !this.save.nightHint) {
        this.save.nightHint = true;
        this.writeSave();
        window.setTimeout(() => this.toast('夜はオキザヨリがライトに突進してくることがある。危ないときはライトを消そう', 'warn', 5), 2500);
      }
      this.creatures.shield = this.has('shield');
      if (this.minimap) this.minimap.blips = [];
      this.coldWarned = -100;
      this.missions.reset();
      this.missions.newDive();
      if (this.tutDive) this.chests.clear(); else this.chests.build(new Set(this.save.chests ?? []));
      this.bonuses = [];
      $('btn-light').classList.toggle('on', this.env.lightOn);
      $('btn-light').classList.toggle('dim', !this.ads && !this.hasTorch());
      $('btn-boost').classList.toggle('hidden', !this.has('scooter'));
      $('title').classList.add('hidden');
      $('dive-select').classList.add('hidden');
      $('result').classList.add('hidden');
      $('hud').classList.remove('hidden');
      $('mask').classList.add('on');
      this.updateDexChip();
      this.state = 'diving';
      this.paused = false;
      this.clock.getDelta();
      // the screen stays black until this dive's shaders are compiled (never longer than RENDER.warmMaxMs)
      this.diveNight = !this.ads && !quick && !prologue && nightOf(this.save.clock ?? 0) >= 0.5;
      this.diveWarm = Promise.all([
        Promise.race([this.diveProbe.time('シェーダの準備（同期の部分）', () => this.warmShaders()).then((v) => { this.diveProbe.mark('シェーダの準備 完了'); return v; }), new Promise((r) => window.setTimeout(r, RENDER.warmMaxMs))]),
        this.primeTerrainSpread(site.x, site.z).then(() => this.diveProbe.mark('地形（残り）完了')),
      ]);
      void Promise.all([this.diveWarm, hold])
        .finally(() => { fade.classList.remove('on'); this.diveProbe.ready(); });
      if (prologue) {
        // the opening story sits over the first view of the sea; the dive (and the tutorial) waits for a tap
        this.paused = true;
        $('coach').classList.add('hidden');
        this.prologuePage = 0;
        this.showProloguePage(false);
        $('zone-name').textContent = ZONE_NAMES[zoneAt(site.x, site.z)];
        $('prologue').classList.remove('hidden');
      }
      // (114)：潜水開始時の操作説明（#help の一覧・道具の説明の小型吹き出し）は出さない
    }
  }

  /** 潜水の準備の地形：半径 80m の残りを、1 コマ LOAD.terrainMsPerFrame ずつ作る（暗転の間。最長 6 秒で打ち切り、残りはいつもの 1 コマ 1 区画に任せる） */
  private primeTerrainSpread(x: number, z: number): Promise<void> {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (): void => {
        const left = this.terrain.update(x, z, 80, 99, LOAD.terrainMsPerFrame);
        if (left <= 0 || performance.now() - t0 > 6000 || this.state !== 'diving') resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /** stand-ins for materials that only appear during a dive; kept so that their programs stay compiled */
  private warm: THREE.Group | null = null;

  /**
   * Compile, while the screen is still black, every shader a dive can meet, so that nothing is compiled
   * (and stutters) when a new creature first appears (PHASE8-DESIGN §6.3-⑧).
   */
  private warmShaders(): Promise<unknown> {
    const first = !this.warm;
    if (!this.warm) {
      this.warm = new THREE.Group();
      const bait = new THREE.Points(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)),
        new THREE.PointsMaterial({ size: 0.09, transparent: true, opacity: 0.9, depthWrite: false }),
      );
      bait.frustumCulled = false;
      this.warm.add(...this.creatures.warmupObjects(), ...this.terrain.warmupObjects(), this.finds.warmupObject(), bait);
      // the atlas cells are drawn into a render target: those shaders are compiled by drawing a blank cell
      this.creatures.imp.warm(this.renderer);
    }
    const warm = this.warm;
    // species meshes may be disposed while the compile is being waited for: leave them out of this pass
    // (the stand-ins cover their shaders)
    this.scene.remove(this.creatures.group);
    this.scene.add(warm);
    // the vent's glow comes and goes with distance, and only the pressure-suit dive gets that close:
    // that dive builds the shaders for both light counts (the current one last)
    const glow = this.flora.ventLight;
    const lit = glow.visible;
    const done = Promise.all((this.ads ? [!lit, lit] : [lit]).map((v) => {
      glow.visible = v;
      return this.renderer.compileAsync(this.scene, this.camera);
    }));
    this.scene.remove(warm);
    this.scene.add(this.creatures.group);
    if (!first) return done;
    return done.then(() => {
      // compile() does not cover the shadow-depth shaders: draw the stand-ins once, unseen behind the fade
      warm.position.copy(this.camera.position);
      warm.scale.setScalar(1e-4);
      this.scene.add(warm);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
      this.scene.remove(warm);
      return this.warmShadowVariants();
    });
  }

  /** 影用シェーダの組み合わせの見本を数個ずつ、コマを分けて描く（1 コマに全部を詰めて固めない） */
  private async warmShadowVariants(): Promise<void> {
    const all = this.shadowWarmupObjects();
    for (let i = 0; i < all.length; i += 2) {
      const g = new THREE.Group();
      g.add(...all.slice(i, i + 2));
      g.position.copy(this.camera.position);
      g.scale.setScalar(1e-4);
      this.scene.add(g);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
      this.scene.remove(g);
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }
  }

  /**
   * 影（深度パス）の組み合わせの見本。景色のインスタンス（サンゴ・海藻・岩）は、実際に画面へ入るまで影用のシェーダが作られず、
   * 潜水の最初の数コマ（暗転の裏）で 3〜4 本まとめてコンパイルされて固まっていた（2026-12-14 計測）。
   * 影を落とす物の「インスタンス／インスタンスの色／アルファテスト」の全組み合わせを、先に 1 回描いて作っておく。
   */
  private shadowWarmupObjects(): THREE.Object3D[] {
    const geo = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) {
      geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    }
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    tex.needsUpdate = true;
    const out: THREE.Object3D[] = [];
    // 面の向き（前面・両面）で影用のシェーダも別になる（裏面は影用が前面と同じ。景色には使われていない）。
    // 本描画（色）のシェーダも一緒にできるので、いちばん軽い MeshBasicMaterial を使う
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const inst of [false, true]) for (const color of inst ? [false, true] : [false]) for (const alpha of [false, true]) {
      const mat = new THREE.MeshBasicMaterial(alpha ? { alphaTest: 0.5, map: tex, side } : { color: 0xffffff, side });
      const mesh = inst ? new THREE.InstancedMesh(geo, mat, 1) : new THREE.Mesh(geo, mat);
      if (mesh instanceof THREE.InstancedMesh && color) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      out.push(mesh);
    }
    return out;
  }

  /** 2-3 down-current cells at the drop-off edge and in the blue, different on every dive. */
  private placeCurrents(): void {
    this.currents = [];
    const want = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < 200 && this.currents.length < want; k++) {
      const x = -150 + Math.random() * 300, z = 330 + Math.random() * 320;
      const zone = zoneAt(x, z);
      if (zone !== 'dropoff' && zone !== 'offshore') continue;
      if (this.currents.some((c) => Math.hypot(c.x - x, c.z - z) < 60)) continue;
      this.currents.push({ x, z, r: 14 + Math.random() * 10, s: 0.8 + Math.random() * 0.6 });
    }
  }

  /** Bait kinds the diver actually holds, in shelf order. */
  private heldBaits(): typeof BAIT.kinds {
    return BAIT.kinds.filter((k) => (this.save.bait?.[k.id] ?? 0) > 0);
  }

  private cycleBaitKind(): void {
    const held = this.heldBaits();
    if (held.length < 2) return;
    const i = held.findIndex((k) => k.id === this.baitKind);
    this.baitKind = held[(i + 1) % held.length].id;
    this.refreshBaitUi();
  }

  /** Scatter the selected bait 1.5 m ahead: a sinking cloud of particles that lures fish in. */
  private scatterBait(): void {
    if (this.ads || !this.save.tutorial) return;
    const held = this.heldBaits();
    if (!held.length) return;
    if (!held.some((k) => k.id === this.baitKind)) this.baitKind = held[0].id;
    const kind = BAIT.kinds.find((k) => k.id === this.baitKind)!;
    const s = this.save;
    s.bait![kind.id] = (s.bait?.[kind.id] ?? 0) - 1;
    this.writeSave();
    const fwd = this.tmpDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const p = this.camera.position.clone().addScaledVector(fwd, 1.5);
    const gy = heightAt(p.x, p.z) + 0.5;
    if (p.y < gy) p.y = gy;
    this.creatures.dropBait(p, kind.id, (def) => eatsBait(def, kind.id), BAIT.life);
    // the visible cloud: soft particles that sink slowly and fade out in the last seconds
    this.clearBaitVisual();
    const N = 60;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = p.x + (Math.random() - 0.5) * 0.7;
      pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * 0.7;
      pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.7;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: kind.color, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false });
    this.baitPts = new THREE.Points(g, m);
    this.baitPts.frustumCulled = false;
    this.scene.add(this.baitPts);
    this.baitPtsT = 0;
    this.audio.chime(false);
    this.toast(`「${kind.name}」をまいた`, '', 1.6);
    this.refreshBaitUi();
  }

  private clearBaitVisual(): void {
    if (!this.baitPts) return;
    this.scene.remove(this.baitPts);
    this.baitPts.geometry.dispose();
    (this.baitPts.material as THREE.Material).dispose();
    this.baitPts = null;
  }

  /** Per-frame: the cloud sinks with time and fades out over its last seconds. */
  private updateBaitVisual(dt: number): void {
    if (!this.baitPts) return;
    if (!this.creatures.bait) { this.clearBaitVisual(); return; }
    this.baitPtsT += dt;
    const pos = this.baitPts.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - dt * 0.05);
    pos.needsUpdate = true;
    const left = BAIT.life - this.creatures.bait.t;
    (this.baitPts.material as THREE.PointsMaterial).opacity = left < 8 ? Math.max(0, left / 8) * 0.9 : 0.9;
  }

  private baitLabelPrev: string | null = null;
  private baitColorPrev = '';
  /** Bait buttons: shown while diving after the tutorial (never in the ADS), with kind and uses left. */
  private refreshBaitUi(): void {
    const held = this.heldBaits();
    const show = this.state === 'diving' && !this.ads && !!this.save.tutorial && held.length > 0;
    $('btn-bait').classList.toggle('hidden', !show);
    $('btn-bait-kind').classList.toggle('hidden', !(show && held.length > 1));
    if (held.length && !held.some((k) => k.id === this.baitKind)) this.baitKind = held[0].id;
    const kind = BAIT.kinds.find((k) => k.id === this.baitKind);
    // write the DOM only when a value changed (P4-5)
    const label = kind && show ? `${kind.name}×${this.save.bait?.[kind.id] ?? 0}` : '';
    if (label !== this.baitLabelPrev) { $('bait-label').textContent = label; this.baitLabelPrev = label; }
    const col = kind ? kind.color : '';
    if (col && col !== this.baitColorPrev) { $('btn-bait').style.color = col; this.baitColorPrev = col; }
  }

  /**
   * A-1 (106)：獲物を運んでいる間はどのサメも襲ってくる。運搬中の攻撃を起こしてよいか。
   * 除外：チュートリアルのダイブ・ウニ漁の依頼中・ADS・浮上の演出中（光景の演出中の個体・主役がサメの光景の種は creatures 側で除く）
   */
  private carryAggroOn(): boolean {
    return this.state === 'diving' && this.diveCatch.length > 0 && !this.tutDive && !this.ads && !this.ascent && this.missions.active?.kind !== 'urchin';
  }

  /** A-1：セーブで初めて運搬中の警告が出たとき、小型吹き出しで一度だけ説明する（`talked` に印。セーブ形式は変えない） */
  private carryTip(): void {
    const talked = (this.save.talked ??= []);
    if (talked.includes('carryShark') || this.talk.miniOpen || this.talk.active) return;
    talked.push('carryShark');
    this.writeSave();
    this.talk.showMini('editor', '獲物を持っていると、ふだんおとなしいサメも寄ってくる。銛で追い払うか、早めに浮上しよう', 6);
  }

  /** Warnings, charges and bites from territorial triggerfish / curious sharks. */
  private handleEncounters(): void {
    const ev = this.creatures.events;
    while (ev.length) {
      const e = ev.shift()!;
      const name = e.def.name;
      const eag = e.carry ? e.def.carryAggro : e.def.aggro; // A-1 (106)：運搬中の攻撃は carryAggro
      const shark = eag?.kind === 'shark';
      const light = eag?.kind === 'light';
      if (e.type === 'warn') {
        if (this.time - this.lastEncounter < 4) continue;
        this.lastEncounter = this.time;
        if (e.carry) this.carryTip();
        this.toast(e.carry ? `${name}が獲物の匂いに気づいた… こちらの周りを回り始めた` : light ? '水面近くで何かがライトに反応した…' : shark ? `${name}がこちらの周りを回り始めた…` : `${name}の縄張りに入った！ 威嚇されている`, 'warn', 3);
      } else if (e.type === 'repel') {
        this.toast(`シャークシールドが作動！ ${name}が向きを変えた`, 'warn', 2.5);
        this.shake = Math.max(this.shake, 0.3);
        continue;
      } else if (e.type === 'charge' && eag?.bite === 0) {
        // harmless display (the river's ayu guarding its rock): no alarm, no damage
        if (this.time - this.lastEncounter >= 4) { this.lastEncounter = this.time; this.toast(`${name}が縄張りの石から体当たりのしぐさをしている`, 'warn', 2.5); }
        continue;
      } else if (e.type === 'charge') {
        this.audio.warn();
        this.toast(light ? `${name}がライトめがけて突っ込んでくる！ ライトを消して！` : shark ? `${name}が突っ込んでくる！` : `${name}が突進してくる！ 離れて！`, 'danger', 2.5);
      } else if (e.type === 'approach') {
        // (141)：近寄ってきたときの説明（旧 (107) のトースト「おとなしいヘビだ…」）は出さない。
        // 挙動（近寄る・少し付いてくる・害なし）は creatures 側で従来どおり。ここは無害な接近を
        // 後段の噛みつき処理へ落とさないための受け口としてだけ残す
        continue;
      } else if (e.type === 'octoWarn') {
        this.toast(`${name}の腕がこちらに伸びてきた… 近づきすぎ注意（ゆっくり離れよう）`, 'warn', 3);
      } else if (e.type === 'grab') {
        const dmg = Math.round(OCTO.first * (e.def.size >= 1 ? OCTO.big : 1));
        this.air = Math.max(1, this.air - dmg);
        this.shake = Math.max(this.shake, 0.8);
        this.audio.warn();
        try { navigator.vibrate?.(160); } catch { /* not supported */ }
        this.toast(`${name}に吸盤で絡まれた！ エア −${dmg}bar　シャッター連打で振りほどこう`, 'danger', 3.5);
      } else if (eag?.bite === 0) {
        this.vel.addScaledVector(this.camera.position.clone().sub(e.p).setY(0.1).normalize(), 0.8);
        continue;
      } else {
        const bite = eag?.bite ?? 5;
        const lethal = !!eag?.lethal;
        const plankton = !!e.carry && CARRY_SHARK.planktonIds.includes(e.def.id);
        // Phase 11: an aggro hit may empty the tank (the 1 bar floor stays only for the octopus and the haul)
        this.air = lethal ? 0 : Math.max(0, this.air - bite);
        const push = this.camera.position.clone().sub(e.p).setY(0.3).normalize();
        this.vel.addScaledVector(push, shark ? 4.5 : 3);
        this.shake = 1;
        this.audio.warn();
        this.toast(lethal ? `${name}の一撃！ エアが一気に抜けた…` : light ? `${name}のくちばしが刺さった！ エア −${bite}bar` : plankton ? `${name}の巨体にぶつかられた！ エア −${bite}bar` : shark ? `${name}にぶつかられた！ エア −${bite}bar` : `${name}に噛まれた！ エア −${bite}bar`, 'danger', 3);
        const f = $('flash');
        f.classList.remove('go');
        f.classList.add('hurt');
        void f.offsetWidth;
        f.classList.add('go');
        window.setTimeout(() => f.classList.remove('hurt'), 500);
        try { navigator.vibrate?.(shark ? [80, 40, 160] : 120); } catch { /* not supported */ }
      }
    }
  }

  // ------------------------------------------------------------------ F3-5 (68) 浮上の演出／F4-1 (93) 差し替え：ゆっくり上がりながら暗転する
  private ascent: { t: number; y0: number; pitch0: number; ads: boolean; bubT: number } | null = null;

  /** 浮上の入り口（浮上ボタン・▲・一時停止の浮上・ウニ漁の終わり）。演出のあと endDive('surface')。気絶・窒素酔いは endDive を直接呼ぶ（今のまま） */
  private beginAscent(): void {
    if (this.ascent || (this.state !== 'diving' && this.state !== 'paused')) return;
    this.cancelSpotZoom(); // (116改)：ズームインより浮上の演出を優先する
    this.cancelQuestCut(); // (125)：依頼の短い停止より浮上の演出を優先する
    if (this.paused) this.setPaused(false);
    if (this.minimap?.open) this.toggleMap(false);
    this.talk.hideMini();
    this.clearToasts();
    if (this.tut.step >= 0) this.endTutorial(); // チュートリアル最後の「浮上」ボタンを押した
    this.input.reset();
    this.vel.set(0, 0, 0);
    this.ascent = { t: 0, y0: this.camera.position.y, pitch0: this.pitch, ads: this.ads, bubT: 0 };
    $('app').classList.add('ascending');
    $('ascent-tap').classList.remove('hidden');
    // 暗転は #fade の不透明度を毎フレーム直接決める（CSS の transition は切っておく）
    const f = $('fade');
    f.classList.remove('white');
    f.classList.add('on');
    f.style.transition = 'none';
    f.style.opacity = '0';
    this.audio.ascent(this.ads);
  }

  private updateAscent(dt: number): void {
    const a = this.ascent;
    if (!a) return;
    a.t += dt;
    const cam = this.camera;
    const k = Math.min(1, a.t / ASCENT.sec);
    const e = k * k * (3 - 2 * k); // ease-in-out
    cam.position.y = a.y0 + (0.3 - a.y0) * e;
    // 通常は少し上を向きながら上がる。ADS はウインチ巻き上げ：向きは変えずにまっすぐ上がる
    const pitch = a.ads ? a.pitch0 : a.pitch0 + (0.55 - a.pitch0) * e;
    cam.rotation.set(pitch, this.yaw, 0, 'YXZ');
    a.bubT -= dt;
    if (!a.ads && a.bubT <= 0) { a.bubT = 0.12; this.env.exhale(cam, 2.2); }
    // 上がりながら暗転する：fadeFrom（割合）から終わりにかけて真っ暗に
    const fk = Math.min(1, Math.max(0, (k - ASCENT.fadeFrom) / (1 - ASCENT.fadeFrom)));
    $('fade').style.opacity = String(fk * fk * (3 - 2 * fk));
    if (a.t >= ASCENT.sec) this.finishAscent(false);
  }

  /** 浮上の演出の後始末（#fade を CSS の制御に戻し、暗転を解く） */
  private stopAscentFx(): void {
    $('ascent-tap').classList.add('hidden');
    $('app').classList.remove('ascending');
    const f = $('fade');
    f.style.opacity = '';
    f.style.transition = '';
    f.classList.remove('on');
  }

  private finishAscent(skipped: boolean): void {
    if (!this.ascent) return;
    this.ascent = null;
    this.stopAscentFx();
    $('result').style.setProperty('--res-in', `${skipped ? ASCENT.skipOut : 0.3}s`);
    this.endDive('surface');
  }

  private endDive(reason: 'surface' | 'blackout' | 'narcosis'): void {
    this.resultFromTutorial = this.tutDive;
    if (this.state !== 'diving' && this.state !== 'paused') return;
    if (this.ascent && reason !== 'surface') { this.ascent = null; this.stopAscentFx(); }
    this.cancelSpotZoom(); // (116改)：ズームインの最中に潜水が終わっても視野を元に戻す
    this.cancelQuestCut(); // (125)：依頼の短い停止の最中に潜水が終わっても止めたままにしない
    const before = this.foundCount;
    const shots = [...this.pending.entries()];
    this.creatures.companion = null;
    this.creatures.clearBait();
    this.clearBaitVisual();
    this.clearMapFound();
    // F8：光景の帯・小型吹き出しは潜水が終わったら消す（結果画面に残さない）
    this.bannerT = 0;
    this.sceneLine = null;
    this.questToast = null;
    $('scene-banner').classList.remove('show');
    this.talk.hideMini();
    // discoveries are never lost (being rescued costs money instead: the penalty fits the mistake)
    for (const [id, f] of shots) {
      const old = this.save.found[id];
      if (!old || f.score > (old.score ?? -1)) this.save.found[id] = { photo: f.photo, depth: f.depth, score: f.score, t: Date.now() };
    }
    const gross = shots.reduce((a, [, f]) => a + f.value, 0) + this.bonuses.reduce((a, b) => a + b.value, 0);
    const earn = reason === 'surface' ? gross : Math.round((gross * PHOTO.blackoutKeep) / 10) * 10;
    const moneyBefore = this.save.money ?? 0;
    this.save.money = moneyBefore + earn;
    this.save.earned = (this.save.earned ?? 0) + earn;
    this.save.dives += 1;
    if (!this.quick) {
      this.save.clock = Math.max(this.save.clock ?? 0, FISHING.duskAt + FISHING.duskLen);
      (this.save.okami ??= { lore: 0 }).ev = 'back';
    }
    // F7 (26)：夜に始めた潜水の後は、結果画面を閉じたときに朝にする（ウニ漁の短い潜水は時間を変えない）
    this.morningDue = this.diveNight && !this.quick;
    this.diveNight = false;
    this.save.maxDepth = Math.max(this.save.maxDepth, this.diveMaxDepth);
    // the catch goes into the cooler at the diner; a blackout loses it to the sea
    let caught = reason === 'surface' ? this.diveCatch : [];
    // protected animals are found on the boat by the fisheries patrol: confiscated, fined, and the diner's name suffers
    const seized = caught.filter((c) => { const e = edibleInfo(SPECIES_BY_ID.get(c.id)!); return e.ok && e.protected; });
    let fine = 0;
    if (seized.length) {
      caught = caught.filter((c) => !seized.includes(c));
      fine = seized.length * PENALTY.protectedFine;
      this.save.money = Math.max(0, (this.save.money ?? 0) - fine);
      this.save.rep = Math.max(0, (this.save.rep ?? 0) - seized.length * PENALTY.protectedRep);
    }
    (this.save.cooler ??= []).push(...caught);
    // boxes picked up are opened on the boat
    const opened = reason === 'surface' ? this.diveFinds.map((k) => {
      const unknown = this.chartCandidates();
      const loot = openFind(k, unknown);
      this.save.money = (this.save.money ?? 0) + loot.yen;
      if (loot.map) this.grantMap(loot.map);
      return { k, loot };
    }) : [];
    // special sights are kept even after a blackout, like the dex
    for (const [id, v] of this.pendingScenes) (this.save.scenes ??= {})[id] = { photo: v.photo, t: Date.now() };
    // photo spots pay only the first time: kept even after a blackout, like the sights
    if (this.pendingSpots.size) this.save.spots = [...new Set([...(this.save.spots ?? []), ...this.pendingSpots])];
    for (const [id, ph] of this.pendingSpotPhotos) (this.save.spotPhotos ??= {})[id] = ph;
    if (this.tut.step >= 0) this.endTutorial();
    // (136)：ウニ漁チュートリアルの途中で潜水が終わったら、実施済みにはせずに閉じるだけ（次のウニ漁でやり直す）
    if (this.uTut.step >= 0) this.endUrchinTutorial(false);
    this.save.tutorial = true;
    this.scenes.stop();
    this.finds.clear();
    this.stagedScene = null;
    this.writeSave();
    this.setTool('camera');
    const after = this.foundCount;
    this.kitchen.newToday = after > before;
    this.state = 'result';
    this.paused = true;
    // 2026-12-08：次のホームの場所を、結果画面を見ているあいだに決めておく。結果画面の裏でカメラがそこへ移り、
    // 地形は毎フレーム少しずつ（terrain.update の 1 フレーム 2 区画）できていくので、「ボートへ戻る」で一度に作らずにすむ
    // （以前は押したときに地形をまとめて作り、約 0.5 秒止まっていた）。夜明けへ進むときは暗転の中で作るので決めない
    if (!this.morningDue) { this.pickHome(); this.homeReady = true; }
    $('pause').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('map').classList.add('hidden');
    if (this.minimap) this.minimap.open = false;
    $('mask').classList.remove('on');
    $('result').classList.remove('hidden');
    $('res-kicker').textContent = reason === 'surface' ? 'SURFACED' : reason === 'narcosis' ? 'NARCOSIS' : 'BLACKOUT';
    $('res-title').textContent = reason === 'surface' ? '無事に浮上しました' : reason === 'narcosis' ? '窒素酔いで意識を失った… 救助されました' : 'エア切れで気絶… 救助されました';
    const m = Math.floor(this.diveTime / 60);
    const s = Math.floor(this.diveTime % 60);
    $('res-stats').innerHTML = `<div>潜水時間<b>${m}:${String(s).padStart(2, '0')}</b></div><div>新種<b>${after - before}</b></div><div>写真の売上<b id="res-earn">¥0</b></div>`;
    // count the earnings up quickly (praise the result)
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 900);
      const el = document.getElementById('res-earn');
      if (el) el.textContent = yen(earn * (1 - (1 - k) ** 3));
      if (k < 1 && this.state === 'result') requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    const list = $('res-list');
    // RS4：いちばんの一枚を大きく、あとは種ごとの束（1 種につき売れるのは一番良い 1 枚）
    const ranked = [...shots].sort((a, b) => b[1].value - a[1].value);
    const hero = $('res-hero');
    hero.classList.toggle('hidden', !ranked.length);
    if (ranked.length) {
      const [hid, hf] = ranked[0];
      hero.innerHTML = `<img src="${hf.photo}" alt=""><div class="rh-fade"></div><div class="rh-row"><div><small>今回いちばんの一枚</small><b>${SPECIES_BY_ID.get(hid)!.name}</b></div><i class="rg g${hf.grade}">${hf.grade}</i></div>`;
    }
    list.innerHTML = shots.length
      ? ranked.map(([id, f]) => `<div class="res-card res-row" data-dex="${id}"><span class="rr-th"><img src="${f.photo}" alt=""></span><span class="rr-nm">${SPECIES_BY_ID.get(id)!.name}${f.isNew ? '<i class="rnew">NEW</i>' : ''}</span><i class="rg g${f.grade}">${f.grade}</i><small>${yen(f.value)}</small></div>`).join('')
      : `<div class="res-empty">${this.diveShots ? '新しい生き物は撮れませんでした。' : '今回は写真を撮りませんでした。'}</div>`;
    if (this.bonuses.length) list.insertAdjacentHTML('beforeend', this.bonuses.map((b) => `<div class="res-bonus">${b.label}<b>${yen(b.value)}</b></div>`).join(''));
    // Phase 3: the editor's chapter was cleared on this dive — the reward is received on the boat
    {
      const st = this.storyState();
      const clearedNow: { title: string; reward: number }[] = [];
      for (let k = this.save.storyMain ?? 0; k < CHAPTERS.length && CHAPTERS[k].done(st); k++) if (CHAPTERS[k].reward) clearedNow.push({ title: CHAPTERS[k].title, reward: CHAPTERS[k].reward! });
      if (clearedNow.length) list.insertAdjacentHTML('beforeend', `<div class="res-find"><span class="open">編集長の依頼${clearedNow.map((c) => `「${c.title}」`).join('')}をクリア！</span>ボートの章カードで報酬 <b>${clearedNow.map((c) => yen(c.reward)).join(' + ')}</b> を受け取ろう</div>`);
    }
    if (this.diveCatch.length) {
      list.insertAdjacentHTML('beforeend', reason === 'surface'
        ? caught.map((c) => `<div class="res-catch">獲物：${this.save.found[c.id] ? SPECIES_BY_ID.get(c.id)!.name : '見たことのない魚'}<b>${fmtKg(c.kg)}</b></div>`).join('')
        : `<div class="res-empty">気絶したときに獲物（${this.diveCatch.length}匹）は海に流されてしまった。</div>`);
    }
    if (seized.length) list.insertAdjacentHTML('beforeend', `<div class="res-empty">漁協の見回りに見つかった！ 保護されている${seized.map((c) => this.save.found[c.id] ? SPECIES_BY_ID.get(c.id)!.name : '見たことのない魚').join('・')}は没収、罰金 ${yen(fine)}。しおさい亭の評判も下がってしまった…</div>`);
    for (const { k, loot } of opened) list.insertAdjacentHTML('beforeend', `<div class="res-find">拾った「${FIND_NAME[k]}」を開けてみると…<span class="open">${loot.text}${loot.yen ? `　<b>+${yen(loot.yen)}</b>` : ''}</span></div>`);
    if (reason !== 'surface' && this.diveFinds.length) list.insertAdjacentHTML('beforeend', `<div class="res-empty">拾った物は気絶したときに落としてしまった。</div>`);
    this.diveCatch = [];
    this.diveFinds = [];
    if (!shots.length && !this.bonuses.length && caught.length) list.querySelector('.res-empty')?.remove();
    this.missions.reset();
    if (reason === 'narcosis' && shots.length) list.insertAdjacentHTML('beforeend', `<div class="res-empty">窒素酔いで意識を失い、救助された。図鑑の記録は残ったが、救助費用で売上は${Math.round(PHOTO.blackoutKeep * 100)}%に（${yen(gross)} → ${yen(earn)}）。55mより深く長く潜りすぎないようにしよう。</div>`);
    if (reason === 'blackout' && shots.length) list.insertAdjacentHTML('beforeend', `<div class="res-empty">気絶して救助された。図鑑の記録は残ったが、救助費用で売上は${Math.round(PHOTO.blackoutKeep * 100)}%に（${yen(gross)} → ${yen(earn)}）。エアに気をつけて早めに浮上しよう。</div>`);
    const stockedNow = SHOP.filter((g) => !this.has(g.id) && !g.rep && !this.save.stocked?.includes(g.id) && g.need > before && this.stockGap(g) === 0 && (!g.req || this.has(g.req)));
    if (stockedNow.length) { (this.save.announced ??= []).push(...stockedNow.map((g) => g.id)); this.writeSave(); }
    const affordable = SHOP.filter((g) => !this.has(g.id) && this.stockGap(g) === 0 && (!g.req || this.has(g.req)) && this.save.money! >= g.price && (moneyBefore < g.price || stockedNow.includes(g)));
    $('res-unlock').innerHTML = [
      ...affordable.map((g) => `「${g.name}」が買えるようになった！ ボートのショップへ`),
    ].join('<br>');
    if (affordable.length || stockedNow.length || earn > 0) this.audio.chime(affordable.length + stockedNow.length > 0);
    if (this.quick) {
      // the diner's harvest: no result screen, straight back to the shop. After a
      // harvest, changing the time of day leaves the diner for the menu (Phase 6).
      const ok = !!this.quick.ok;
      this.quick = null;
      if (ok) { this.save.rep = (this.save.rep ?? 0) + 1; this.writeSave(); }
      $('result').classList.add('hidden');
      this.toTitle();
      this.kitchen.open();
      this.kitchen.harvestResult(ok, earn);
      this.kitchen.leaveOnTimeChange = true;
    }
  }

  /** 浮上の結果画面を閉じる。夜に潜った後は、寝たのと同じ処理（朝にする）と夜明けの演出へ */
  private diveSelectShield = 0;
  /** 選択画面の大きな一枚（#home-hero）の四隅の印の位置。見えない状態で一度だけ出して測る */
  private diveSelectTarget(): FinderTarget | null {
    const ds = $('dive-select');
    ds.style.visibility = 'hidden';
    ds.classList.remove('hidden');
    this.resetScroll(ds);
    const r = $('home-hero').getBoundingClientRect();
    ds.classList.add('hidden');
    ds.style.visibility = '';
    if (r.width < 10 || r.height < 10) return null;
    // 印は viewBox 354×330 の (14,14)〜(340,316)（preserveAspectRatio=none で枠いっぱい）
    const sx = r.width / 354, sy = r.height / 330;
    return { x0: r.left + 14 * sx, y0: r.top + 14 * sy, x1: r.left + 340 * sx, y1: r.top + 316 * sy };
  }
  /** チュートリアルのダイブの浮上後は、ダイブ先の選択を出さずにホーム画面へ戻す */
  private resultFromTutorial = false;
  private closeResult(): void {
    // F8 (3)：拾った手記は、結果画面のあとに 1 枚ずつ読む
    if (this.journalQueue.length) { this.flushJournals(() => this.closeResult()); return; }
    if (this.morningDue && !this.dawning) { this.playDawn(this.kitchen.nextMorning()); return; }
    this.toTitle();
    // 2026-12-08：浮上のあとはホーム画面へ（以前は行き先の選択を開いていた）
    this.resultFromTutorial = false;
  }

  /**
   * F7 (10)：夜明けの演出。0.6 秒で暗転 → 「◯日目の朝」と天気を 1.2 秒 → 明けてボート画面へ（しおさい亭・結果画面は暗転のあいだに閉じる）。
   * 女将さんの朝のひとこと（天気・残りの魚の売上）はボート画面の吹き出しで 1 段だけ。タップで早送り。
   */
  private playDawn(r: Morning): void {
    if (this.dawning) return;
    this.dawning = true;
    this.morningDue = false;
    this.boatAt = null;
    this.audio.unlock();
    this.audio.dawn();
    this.bgmHold = true;
    this.bgm.fadeOut(DAWN.fadeIn + 0.4);
    const w = WEATHER[weatherOf(r.day)];
    this.expireQuests();
    let done!: () => void;
    this.dawnDone = new Promise<void>((res) => { done = res; });
    void this.dawnUI.play({ day: r.day, icon: w.icon, weather: w.name, color: WEATHER_COLOR[weatherOf(r.day)] }, () => {
      $('kitchen').classList.add('hidden');
      this.toTitle();
      this.bgmHold = false;
    }).then(async () => {
      // F4-3 (87)：明けてボート画面が見えてから DAWN.talkDelay 秒おいて話しかける（待つ間は dawning のまま＝ほかの吹き出しも出ない）
      await new Promise<void>((res) => window.setTimeout(res, DAWN.talkDelay * 1000));
      this.dawning = false;
      this.dawnDone = null;
      done();
      // 吹き出しの台本の途中（初回の夜の休み方など）なら、その台本が「おはよう」を言う
      // 女将さんの朝のひとこと：7 日目までは天気の話つき。8 日目以降は、残った魚の売上があるときだけ、それだけを伝える
      const morningText = r.day <= 7 ? r.line : r.left > 0 ? `クーラーに残っていた魚は、市場に卸しておいたよ（+${yen(r.v)}）。` : '';
      if (morningText && !this.talking && !this.talk.active && this.talkOk()) {
        await this.playTalk(null, [{ who: 'okami', text: morningText }]);
      }
      this.pumpTalks();
    });
  }

  /**
   * (128)：しおさい亭で「夜にする」ときの暗転。朝（playDawn）と同じ Dawn の暗転で、札は「夜」。
   * 真っ暗になった時点で apply（時計の切り替え・画面の更新）を呼び、明けたら done（知らせ）を呼ぶ。
   * 朝と違い日付も注文も変わらないので、ボート画面へは戻さず、しおさい亭は開いたままにする。
   * 演出の間は dawning を立てて、ほかの吹き出しや潜水の開始を止める（朝と同じ）。
   */
  private playDusk(apply: () => void, done?: () => void): void {
    if (this.dawning) return;
    this.dawning = true;
    this.audio.unlock();
    this.bgmHold = true;
    this.bgm.fadeOut(DAWN.fadeIn + 0.4);
    void this.dawnUI.playNight(() => { apply(); this.bgmHold = false; }).then(() => {
      this.dawning = false;
      done?.();
    });
  }

  private journalAfter: (() => void) | null = null;

  /** F8 (3)：浮上後に読む手記（拾った順）を 1 枚ずつ出す。終わったら after */
  private flushJournals(after?: () => void): void {
    const id = this.journalQueue.shift();
    if (!id) { after?.(); return; }
    this.openJournal(id, this.journalQueue.length > 0, () => this.flushJournals(after));
  }

  /** F8 (3)：手記の画面（紙の質感の 1 枚）。本文（2〜3 行）＋最後に意味深な一文。光景を撮った後は「◯◯に出会えた」の印 */
  private openJournal(scene: SceneId, more = false, onClose?: () => void): void {
    const n = (this.save.journals ?? []).findIndex((j) => j.scene === scene) + 1;
    $('jr-kicker').textContent = `古い手記の切れはし${n > 0 ? `　その${n}` : ''}`;
    $('jr-body').innerHTML = JOURNALS[scene].map((l) => `<p>${l}</p>`).join('');
    $('jr-end').textContent = JOURNAL_END;
    const met = !!this.save.scenes?.[scene];
    $('jr-met').classList.toggle('hidden', !met);
    $('jr-met').textContent = `◎ ${SCENES[scene].name}に出会えた`;
    $('jr-ok').textContent = more ? '次の手記へ' : '閉じる';
    this.journalAfter = onClose ?? null;
    $('journal').classList.remove('hidden');
    $('journal').scrollTop = 0;
    this.audio.chime(false);
  }

  private closeJournal(): void {
    $('journal').classList.add('hidden');
    const f = this.journalAfter;
    this.journalAfter = null;
    f?.();
  }

  private toTitle(): void {
    $('result').classList.add('hidden');
    $('title').classList.remove('hidden');
    $('title').scrollTop = 0; // F7 (37)：ボート画面に戻るときは一番上から
    this.state = 'title';
    if (!this.homeReady) this.pickHome(); // 結果画面のあいだに決めて地形を作ってあれば、その場所のまま
    this.homeReady = false;
    this.setupHome();
    this.env.lightOn = false;
    this.boatTalks = 0;
    this.visitRest = false;
    this.renderTitle();
  }

  private updateDexChip(): void {
    const newOnes = [...this.pending.keys()].filter((k) => !this.save.found[k]).length;
    const n = $('dex-new');
    n.textContent = '+' + newOnes;
    n.classList.toggle('hidden', newOnes === 0);
  }

  // ------------------------------------------------------------------ simulation
  private updateDiver(dt: number): void {
    this.lastDt = dt;
    const inp = this.input;
    inp.poll();
    const [lx, ly] = inp.takeLook();
    if (this.tut.step >= 0) this.tut.looked += Math.abs(lx) + Math.abs(ly);
    this.yaw -= lx;
    this.pitch = clamp(this.pitch - ly, -1.45, 1.45);
    if (inp.consume('light')) {
      if (!this.ads && !this.hasTorch()) this.toast('ライトを持っていない', 'warn', 2.5);
      else this.env.lightOn = !this.env.lightOn;
      $('btn-light').classList.toggle('on', this.env.lightOn);
    }
    if (inp.consume('dex')) this.openDex();
    if (inp.consume('map')) this.toggleMap(!this.minimap?.open);
    if (inp.consume('menu')) this.setPaused(true);
    if (inp.consume('surface') && this.canSurface()) this.beginAscent();
    // 川でも銛を使える（2026-12-09：禁止を撤廃）
    if (inp.consume('tool') && !this.toolBtnHidden) this.setTool(this.tool === 'camera' ? 'spear' : 'camera');
    if (inp.consume('baitKind')) this.cycleBaitKind();
    if (inp.consume('bait')) this.scatterBait();

    const cam = this.camera;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const boosting = inp.boost && this.has('scooter');
    let speed = (this.ads ? 2.3 : 2.4) * (this.has('fins') ? 1.3 : 1) * (this.has('goldfins') ? 1.1 : 1) * (this.buff === 'shioyaki' ? 1.08 : this.buff === 'fugu' ? 1.05 : 1) * (1 - Math.min(0.3, this.carryKg / 120));
    if (boosting) speed = 6;
    if (this.creatures.grab) speed *= 0.25; // Phase 4: an octopus on the arms — barely able to swim
    // 修正バッチ2 F2 (31): スティックの前後は水平に進む（開始時の約 20° 下向きで勝手に沈まない）。真上・真下を見ているとき
    // （|pitch| が STICK.vertFrom を超えたら）だけ、STICK.vertFull までに滑らかに見ている向きへ縦にも進む
    const vk = THREE.MathUtils.smoothstep(Math.abs(this.pitch), STICK.vertFrom, STICK.vertFull);
    const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    const dir = flat.multiplyScalar(1 - vk).addScaledVector(fwd, vk);
    const want = new THREE.Vector3().addScaledVector(dir, inp.moveY * speed).addScaledVector(right, inp.moveX * speed * 0.7);
    if (inp.up) want.y += speed * 0.75;
    if (inp.down) want.y -= speed * (this.ads ? 1.3 : 0.75);
    // neutral buoyancy drift + breathing bob
    want.y += Math.sin(this.time * (Math.PI * 2) / 5.2) * 0.06;
    this.vel.lerp(want, 1 - Math.exp(-dt * (boosting ? 2.4 : 1.6)));
    const prevX = cam.position.x, prevZ = cam.position.z, prevY = cam.position.y;
    cam.position.addScaledVector(this.vel, dt);
    // Phase 9 S1/S2: the estuary channel's (0.15 m/s) and the river's (0.2–0.8 m/s) flow carries the diver — but only below
    // FLOW_MIN_DEPTH: at the surface nothing pushes (same rule for both). Swimming against the river costs air (flowAir).
    this.flowAir = 1;
    if (!this.ads && cam.position.z < -60 && -cam.position.y >= FLOW_MIN_DEPTH) {
      flowAt(cam.position.x, cam.position.z, this.flowTmp, cam.position.y);
      const fx = this.flowTmp.x, fz = this.flowTmp.z, fm = Math.hypot(fx, fz);
      cam.position.x += fx * dt;
      cam.position.z += fz * dt;
      // S6 (S2 review Low-1): swimming against the flow costs air in the river zone only (the estuary's 0.15 m/s never does)
      if (zoneAt(cam.position.x, cam.position.z) === 'river') {
        if (this.vel.x * fx + this.vel.z * fz < 0 && Math.hypot(this.vel.x, this.vel.z) > 0.3) this.flowAir = 1 + 0.4 * Math.min(1, fm / 0.8);
        if (fm > 0.5 && !this.flowWarned) {
          this.flowWarned = true;
          this.toast('流れが速い（瀬）。流れに逆らうとエアが減りやすい', 'warn', 3.5);
        }
      }
    }
    // Phase 9: the island's shore (south): where the floor is shallower than SHORE_BLOCK.diver the diver cannot go.
    // Undo the horizontal step and cancel the velocity toward the land (the uphill direction), so he slides along the shore.
    if (cam.position.z < -60 && heightAt(cam.position.x, cam.position.z) > SHORE_BLOCK.diver) {
      cam.position.x = prevX; cam.position.z = prevZ;
      let gx = heightAt(prevX + 1, prevZ) - heightAt(prevX - 1, prevZ), gz = heightAt(prevX, prevZ + 1) - heightAt(prevX, prevZ - 1);
      const gl = Math.hypot(gx, gz);
      if (gl > 1e-6) {
        gx /= gl; gz /= gl;
        const into = this.vel.x * gx + this.vel.z * gz;
        if (into > 0) { this.vel.x -= into * gx; this.vel.z -= into * gz; }
      } else { this.vel.x = 0; this.vel.z = 0; }
      if (this.time - this.lastShoreWarn > 8) {
        this.lastShoreWarn = this.time;
        this.toast(this.shoreText(cam.position.x, cam.position.z), 'warn', 3);
      }
    }
    // down-current: the water itself sinks and spills seaward; escape by swimming sideways out of the cell
    this.currentF = 0;
    if (!this.ads) {
      for (const c of this.currents) {
        const d = Math.hypot(cam.position.x - c.x, cam.position.z - c.z);
        const f = clamp((c.r - d) / (c.r * 0.45), 0, 1) * clamp((-cam.position.y - 1.5) / 4, 0, 1);
        if (f <= 0) continue;
        this.currentF = Math.max(this.currentF, f);
        cam.position.y -= c.s * f * f * dt;
        cam.position.z += c.s * 0.3 * f * dt;
        cam.position.x += Math.sin(this.time * 0.7 + c.x) * c.s * 0.15 * f * dt;
      }
      if (this.currentF > 0.2 && this.time - this.currentWarned > 12) {
        this.currentWarned = this.time;
        this.audio.warn();
        this.toast('ダウンカレントに捕まった！ 横へ泳いで流れから抜けよう', 'danger', 3.5);
      }
      this.shake = Math.max(this.shake, this.currentF * 0.25);
    }
    const p = cam.position;
    // depth limits
    const depth = -p.y;
    if (!this.ads && depth > 58) {
      this.vel.y = Math.max(this.vel.y, (depth - 58) * 0.8);
      if (this.time - this.lastWarn > 4) {
        this.toast('スキューバの限界深度です。これ以上は潜れません', 'danger');
        this.lastWarn = this.time;
      }
    }
    // Phase 5: near the edge the current pushes back; touching it says why (design §1.5c)
    const edgeD = Math.min(p.x - WORLD.minX, WORLD.maxX - p.x, p.z - WORLD.minZ, WORLD.maxZ - p.z);
    let edgePushed = false, edgeShore = false;
    if (edgeD < 12) {
      const k = Math.max(0.05, edgeD / 12);
      // the message follows the closest wall the player is actually pushing on
      let best = Infinity;
      if (p.x - WORLD.minX < 12 && this.vel.x < 0) { this.vel.x *= k; edgePushed = true; if (p.x - WORLD.minX < best) { best = p.x - WORLD.minX; edgeShore = false; } }
      if (WORLD.maxX - p.x < 12 && this.vel.x > 0) { this.vel.x *= k; edgePushed = true; if (WORLD.maxX - p.x < best) { best = WORLD.maxX - p.x; edgeShore = false; } }
      if (p.z - WORLD.minZ < 12 && this.vel.z < 0) { this.vel.z *= k; edgePushed = true; if (p.z - WORLD.minZ < best) { best = p.z - WORLD.minZ; edgeShore = true; } }
      if (WORLD.maxZ - p.z < 12 && this.vel.z > 0) { this.vel.z *= k; edgePushed = true; if (WORLD.maxZ - p.z < best) { edgeShore = false; } }
    }
    // F6：海図のないエリア（流氷・ブルーホール・水中洞窟）は、縁の「流れが押し返す壁」で入れない。ゾーン判定（0.5）の手前（0.2）で止まる
    this.gateStep(p);
    const preX = p.x, preZ = p.z;
    p.x = clamp(p.x, WORLD.minX, WORLD.maxX);
    p.z = clamp(p.z, WORLD.minZ, WORLD.maxZ);
    // the pushback alone stops the player asymptotically, so the clamp rarely
    // bites: being held at the wall by the pushback counts as touching it too
    if (((p.x !== preX || p.z !== preZ) || (edgePushed && edgeD < 3)) && this.time - this.lastEdgeWarn > 4) {
      this.lastEdgeWarn = this.time;
      this.toast(edgeShore || preZ < WORLD.minZ ? 'ここから先は浜。これ以上は進めない' : '潮の流れが強い。これ以上は進めない（ボートに戻れなくなる）', 'warn', 3);
    }
    // corals, rocks and sponges are solid: slide around or over them instead of swimming through
    resolveSphere(p, 0.4, this.vel);
    this.flora.collideDynamic(p, 0.4, this.vel);
    this.creatures.collideBig(p, 0.4, this.vel);
    // 立体区画（庇・横穴・アーチ）の中は距離場で当てる（下をくぐれる）。外は従来の高さ場の床
    if (!resolveVolume(p, this.vel)) {
      const ground = heightAt(p.x, p.z) + 0.7;
      if (p.y < ground) {
        p.y = ground;
        this.vel.y = Math.max(0, this.vel.y);
      }
    }
    if (p.y > -0.35) {
      p.y = -0.35;
      this.vel.y = Math.min(0, this.vel.y);
    }
    // cave roof: stay under it inside the passage, on top of it above (the rock slab is ~2.3 m deep)
    const roof = caveClampRoofAt(p.x, p.z);
    if (roof !== null && p.y > roof - 0.55 && p.y < -1.8) {
      const down = p.y - roof < -1.8 - p.y;
      const toY = down ? roof - 0.55 : -1.8;
      // 修正バッチ4 F4-5 (99)：天井の中へ横から入った（通路の外の壁の斜面・天井の上の岩）ときは、1 コマで 1m 以上も上下に飛ばさず壁として止める
      const prevRoof = caveClampRoofAt(prevX, prevZ);
      const prevIn = prevRoof !== null && prevY > prevRoof - 0.55 && prevY < -1.8;
      if (Math.abs(toY - p.y) > 1 && !prevIn && (p.x !== prevX || p.z !== prevZ)) {
        p.x = prevX; p.z = prevZ; p.y = prevY; this.vel.x = 0; this.vel.z = 0; this.vel.y = Math.min(0, this.vel.y);
      } else if (down) { p.y = toY; this.vel.y = Math.min(0, this.vel.y); }
      else { p.y = toY; this.vel.y = Math.max(0, this.vel.y); }
    }
    // 口のアーチの中は、天井の判定（roof）が無くても洞窟の中として暗くする（入ってすぐ明るい→急に暗くなる、をなくす）
    const inMouth = CAVE_MOUTHS.some((mo) => { const f = caveMouthFrame(p.x, p.z, mo); return f.u > mo.uStart + 1.0 && f.u < mo.uEnd + 1 && Math.abs(f.l) < mo.half && p.y < mo.floor + mo.rise + 0.5; });
    this.env.shade = (roof !== null && p.y < roof) || inMouth ? 1 : 0;
    this.env.plankton = zoneAt(this.camera.position.x, this.camera.position.z) === 'river' ? 0 : Math.min(1, this.vel.length() / 1.5); // no night-sparkle in fresh water
    // camera orientation with subtle sway
    const sway = this.reducedMotion ? 0 : 1;
    const roll = Math.sin(this.time * 0.7) * 0.012 * sway + clamp(-inp.moveX * 0.06, -0.06, 0.06) + Math.sin(this.time * 1.9) * this.narc * 0.08;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.kickY = Math.max(0, this.kickY - this.rawDt * 1.1);
    this.hitZoom = Math.max(0, this.hitZoom - this.rawDt * 0.12);
    if (cam.zoom !== 1 + this.hitZoom) { cam.zoom = 1 + this.hitZoom; cam.updateProjectionMatrix(); }
    const sk = this.reducedMotion ? 0 : this.shake * this.shake;
    cam.rotation.set(
      this.pitch + Math.sin(this.time * 0.5) * 0.006 * sway + Math.sin(this.time * 37) * 0.03 * sk + Math.sin(this.shakeClock * 60) * this.kickY * 0.045 - this.kickY * this.kickY * 0.012,
      this.yaw + Math.sin(this.time * 29) * 0.03 * sk,
      roll + Math.sin(this.time * 23) * 0.04 * sk,
      'YXZ',
    );
    this.handleEncounters();

    // Phase 4: held by an octopus — air drains until the diver shakes free or it lets go
    const gr = this.creatures.grab;
    if (gr) {
      gr.t += dt;
      this.air = Math.max(1, this.air - OCTO.perSec * (gr.rt.def.size >= 1 ? OCTO.big : 1) * dt);
      this.shake = Math.max(this.shake, 0.25);
      if (gr.t >= OCTO.maxHold) {
        this.creatures.releaseGrab(this.camera.position);
        this.toast(`${gr.rt.def.name}は腕をほどいて離れていった`, '', 2.5);
      }
    }

    // air
    const d = this.bodyDepth();
    const moving = this.vel.length() > 0.5 ? 1.15 : 1;
    // cold cove without a drysuit: shivering triples air use
    const inCold = !this.ads && zoneAt(p.x, p.z) === 'cold';
    this.cold = inCold && !this.has('drysuit') ? 1 : 0;
    if (this.cold && this.time - this.coldWarned > 15) {
      this.coldWarned = this.time;
      this.audio.warn();
      this.toast(this.buff === 'nitsuke' ? '水温2℃！ まかないの煮付けのおかげで少しはましだが、エアの減りが2倍に' : '水温2℃！ 寒さで震えてエアの減りが3倍に（ドライスーツがあれば平気）', 'danger', 3.5);
    }
    // F3-2 (49)：チュートリアルの間はサンゴ礁の水深でも、エアの減りを浅瀬ラグーンのころ以下に抑える（深さの項は 3m まで・減りは 0.4 倍）
    const dAir = this.tut.step >= 0 ? Math.min(d, TUTORIAL_AIR.depthCap) : d;
    const rate = this.ads ? 0.26 : 0.42 * (1 + dAir / 10) * moving * (boosting ? 1.25 : 1) * (1 + this.narc * 0.5) * (1 + this.currentF * 0.8) * this.flowAir * (this.cold ? (this.buff === 'nitsuke' ? 2 : 3) : 1) * (this.buff === 'sashimi' ? 0.92 : this.buff === 'fugu' ? 0.95 : 1)
      * (1 + Math.min(PENALTY.carryAirMax, this.carryKg * PENALTY.carryAirPerKg)) * (this.tut.step >= 0 ? TUTORIAL_AIR.mult : 1) * (!this.ads && this.has('oldreg') ? 0.9 : 1);
    this.air = Math.max(0, this.air - rate * dt);
    this.airRate = rate;
    if (this.frame % 10 === 0) this.exploreCheck(p);
    const picked = this.finds.update(this.time, p);
    if (picked) {
      this.diveFinds.push(picked);
      this.audio.chime(true);
      this.freezeT = 0.12;
      this.toast(`「${FIND_NAME[picked]}」を拾った！ 中身はボートに戻ってから開けてみよう（持って泳ぐと少し息が上がる）`, '', 3.5);
    }
    this.scenes.update(dt, this.env.night, p, this.vel.length(), this.camera.getWorldDirection(this.tmpDir), this.env.lightOn);
    // F7 (40)：ウニ漁の間は光景の気配も出さない（掲示板のウニ漁も同じ）
    const sensed = this.frame % 15 === 0 && this.eventsAllowed() ? this.scenes.senseNear(p) : null;
    if (sensed && (!SCENES[sensed].night || this.env.night >= 0.5)) { this.audio.chime(false); this.toast(SCENES[sensed].sense, 'warn', 4); }
    if (this.tut.step < 0 && this.eventsAllowed()) this.updateEvents(dt, p);
    if (this.tut.step >= 0) this.updateTutorial(dt);
    if (this.uTut.step >= 0) this.updateUrchinTutorial(dt);
    if (this.frame % 6 === 0) this.checkSpotZoom();
    // the day goes on while diving: dusk, then night
    if (!this.ads) {
      this.save.clock = (this.save.clock ?? 0) + dt;
      const n = nightOf(this.save.clock);
      this.env.night = n;
      if (this.nightAnnounced === 0 && this.save.clock >= FISHING.duskAt) {
        this.nightAnnounced = 1;
        this.toast(this.hasTorch() ? '日が傾いてきた… 海が暗くなっていく' : 'ライトがない…暗くなる前に浮上しよう', 'warn', 3.5);
      } else if (this.nightAnnounced === 1 && n >= 0.5) {
        this.nightAnnounced = 2;
        this.creatures.nightFall(p);
        this.audio.chime(true);
        this.toast('夜の海になった。ライトをつけよう — 夜行性の生き物が動き出す', 'warn', 4);
      }
    }
    this.audio.breathRate = this.ads ? 0.8 : 1 + (this.air < 50 ? 0.4 : 0) + (boosting ? 0.3 : 0);
    this.diveTime += dt;
    this.diveMaxDepth = Math.max(this.diveMaxDepth, d);
    this.narc = this.ads ? 0 : clamp((d - 40) / 18, 0, 1);
    this.env.narcosis = this.narc;
    // Phase 6: stage 2 — the instruments lie briefly (disorientation); stage 3 — blackout
    if (!this.ads && this.narc >= 0.55) {
      this.narcBlurT -= dt;
      if (this.narcBlurT <= 0) { this.narcBlur = 0.4; this.narcBlurT = 2.2 + Math.random() * 1.6; }
    }
    if (this.narcBlur > 0) this.narcBlur -= dt;
    if (!this.ads && this.narc >= 0.83) {
      this.narcDeepT += dt;
      if (this.narcDeepT >= NARCOSIS.blackoutSec) { this.narcDeepT = 0; this.endDive('narcosis'); }
    } else this.narcDeepT = Math.max(0, this.narcDeepT - 2 * dt);
    if (this.air <= 0) {
      // エア切れ：表示が 0 になってから AIR_OUT.sec 秒かけて、視界の端から暗くなる。真っ暗になったら浮上（救助）の結果画面を出す
      if (!this.blackingOut) {
        this.blackingOut = true;
        this.blackT = 0;
        this.input.reset();
        $('airout').classList.add('on');
      }
      this.blackT += dt;
      const u = clamp(this.blackT / AIR_OUT.sec, 0, 1);
      $('airout').style.setProperty('--r', String(Math.round(100 - 140 * (u * u * (3 - 2 * u)))));
      if (this.blackT >= AIR_OUT.sec && (this.state === 'diving' || this.state === 'paused')) {
        this.airOutTalk = true; // 戻ったあとに女将さんが注意する
        this.endDive('blackout');
        this.blackingOut = false;
        window.setTimeout(() => $('airout').classList.remove('on'), 150);
      }
    } else this.airWarnings(dt);

    // occasional requests (mini-games), not during the tutorial
    if (this.tut.step < 0 && !this.tutDive) {
      this.missions.update(this.missionCtx());
      this.questT -= dt;
      if (this.questT <= 0) { this.questT = 0.5; this.questCheck(p); }
      this.checkQuestCut(); // (125)：依頼の現場の円に入ったら、短く止めて依頼者の吹き出し
    }
    // (114)：初めてのウニ漁の操作説明（小型吹き出し）は出さない。やることは開始時の案内の文で伝わる
    if (this.quick && !this.quick.started && this.diveTime > 0.6) {
      // diner urchin harvest: the urchins are right there when the diver arrives
      this.quick.started = true;
      const at = p.clone().addScaledVector(new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 6);
      at.y = heightAt(at.x, at.z);
      this.missions.begin('urchin', this.missionCtx(), at);
    }
    // (136)：ウニ漁の初回だけ、ウニ漁が始まったらチュートリアルを挟む（しおさい亭の仕込み・掲示板の依頼のどちらでも）。
    // チュートリアル中は制限時間が減らない（missionCtx の freezeTime）。終われば同じ潜水のまま通常のウニ漁が続く
    if (this.uTut.step < 0 && !this.save.urchinTut && this.tut.step < 0 && this.missions.active?.kind === 'urchin') {
      this.uTut.step = 0; this.uTut.t = 0; this.uTut.praise = 0;
      this.showUrchinCoach();
    }

    // photo target & shutter
    // sharp-photo distance: where water haze stays under ~50 % (FogExp2), shortened by narcosis
    const clear = (0.83 / this.env.fog.density) * (1 - this.narc * 0.3);
    this.lastClear = clear;
    const src = this.renderer.domElement;
    const aspect = src.width / src.height;
    const cropX = Math.min(0.62, (0.8 * 4) / (3 * aspect));
    const cropY = Math.min(0.8, (cropX * aspect * 3) / 4);
    cam.updateMatrixWorld();
    this.target = this.creatures.findTarget(cam, { clear, dark: d > 140 || this.env.night >= 0.5 || this.env.shade > 0, lightOn: this.env.lightOn, cropX, cropY, beam: this.has('light') ? 1.6 : 1, macro: this.has('macro'), wide: this.has('wide') });
    this.reload = Math.max(0, this.reload - dt);
    // F7 (36)：ウニを取るのは銛（持ち替えボタンで銛に替えた状態）のときだけ。前方 1.8m 以内にウニがあるとき、銛のボタンが「突いてはがす」になる
    const pryFwd = this.tmpDir.set(0, 0, -1).applyQuaternion(cam.quaternion).clone();
    this.pryIdx = this.tool === 'spear' ? this.missions.pryTarget(p, pryFwd) : null;
    // F3-7 (72)：依頼のウニが近くになければ、岩礁にもともといる図鑑のウニを突く（ウニ漁の円の中だけ）
    this.pryWild = this.tool === 'spear' && this.pryIdx === null && this.missions.wildOk ? this.creatures.urchinTarget(p, pryFwd, MISSION.pry.reach) : null;
    this.barJab = Math.max(0, this.barJab - dt);
    this.syncToolBtn();
    // the netted turtle: within reach the shutter button cuts; the knife then makes its strokes on its own (Phase 3)
    this.cutReady = this.tool === 'camera' && this.pryIdx === null && !this.pryWild && this.missions.cutReady(p);
    // Phase 5: treasure chests — the shutter button opens one within reach
    const nearChest = this.chests.update(p, dt);
    this.chestReady = this.tool === 'camera' && this.pryIdx === null && !this.pryWild && !this.cutReady ? nearChest : null;
    const cutK = this.missions.cutProgress();
    this.vmKnife.visible = cutK !== null || this.cutReady;
    if (cutK !== null) {
      // three diagonal slashes: raise, sweep down and across, back
      const n = MISSION.rescue.strokes, ph = (cutK * n) % 1, s = Math.sin(ph * Math.PI);
      // Phase 10: the tap thrusts the knife out toward the turtle first (lunge), then each stroke sweeps across the view
      const lunge = Math.max(0, 1 - cutK / 0.1);
      this.vmKnife.position.set(0.16 - s * 0.22 - lunge * 0.1, -0.1 + s * 0.04 + (1 - s) * 0.04, -0.3 - s * 0.26 - lunge * 0.14);
      this.vmKnife.rotation.set(0.35 - s * 0.9 - lunge * 0.3, 0.1 + s * 0.25, -0.5 + s * 1.3);
      if (ph > 0.4 && ph < 0.6) this.shake = Math.max(this.shake, 0.22); // the rope parts mid-stroke
      else if (ph < 0.5) this.shake = Math.max(this.shake, 0.08);
    } else {
      this.vmKnife.position.set(0.15, -0.14, -0.28);
      this.vmKnife.rotation.set(0.1, 0.1, -0.3 + Math.sin(this.time * 2) * 0.03);
    }
    if (this.creatures.grab) {
      // Phase 4: while grabbed, the shutter button is the shake-free button
      if (inp.consume('shutter')) {
        const g2 = this.creatures.grab!;
        g2.taps++;
        this.audio.shutter();
        this.shake = Math.max(this.shake, 0.35);
        if (g2.taps >= g2.need) {
          this.creatures.releaseGrab(this.camera.position);
          this.toast('振りほどいた！', '', 2);
        }
      }
    } else if (this.tool === 'spear') {
      this.spearT = this.urchinLoan ? null : this.creatures.findSpearTarget(cam, this.spearTool.range);
      this.updateSpearFx(dt);
      // 突いてはがす（ウニの判定は魚を突く fireSpear より先。手銛の reload は使わない）
      if ((this.pryIdx !== null || this.pryWild) && this.spearAnim < 0 && this.barJab > 0 && this.vmHand.visible) this.vmHand.position.z = -0.28 - Math.sin((this.barJab / 0.25) * Math.PI) * 0.18;
      if (inp.consume('shutter')) {
        if (this.pryIdx !== null || this.pryWild) this.pryUrchin();
        else if (this.urchinLoan) this.toast('借りたヤスはウニ専用。魚は獲れない', 'warn', 1.8);
        else this.fireSpear();
      }
    } else if (this.cutReady && inp.consume('shutter')) {
      this.missions.startCut();
      this.audio.chime(false);
    } else if (this.chestReady && inp.consume('shutter')) {
      this.openChest(this.chestReady);
    } else if (cutK !== null && inp.consume('shutter')) {
      // the strokes are already under way
    } else if (inp.consume('shutter')) {
      this.captureReq = this.target;
      this.audio.shutter();
      const f = $('flash');
      f.classList.remove('go');
      void f.offsetWidth;
      f.classList.add('go');
    }
  }

  /** テスト用：画面に映っているウニの数（取っていないもの。dist m 以内。縁の光は問わない） */
  private urchinOnScreen(dist = 1e9): number {
    const m = this.missions as unknown as { items: THREE.Vector3[]; taken: boolean[] };
    this.camera.updateMatrixWorld();
    const v = new THREE.Vector3();
    let n = 0;
    m.items.forEach((p, i) => {
      if (m.taken[i] || p.distanceTo(this.camera.position) > dist) return;
      v.copy(p).project(this.camera);
      if (v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1) n++;
    });
    return n;
  }

  /** F7 (36)：銛でウニを 1 回突く */
  private pryUrchin(): void {
    if (this.pryIdx === null && !this.pryWild) return;
    this.audio.shutter();
    const pc = { chime: (b: boolean) => this.audio.chime(b), toast: (t: string, k?: '' | 'warn' | 'danger', d?: number) => this.toast(t, k ?? '', d), sting: (bar: number, text: string) => { this.air = Math.max(1, this.air - bar); this.shake = Math.max(this.shake, 0.7); this.audio.warn(); this.toast(text, 'danger', 2.5); } };
    if (this.pryIdx !== null) this.missions.pry(this.pryIdx, pc);
    else if (this.pryWild && this.missions.pryWild(this.pryWild.agent, this.pryWild.rt.def, pc)) this.creatures.pluck(this.pryWild.agent);
    this.barJab = 0.25;
    this.shake = Math.max(this.shake, 0.15);
  }

  private toolBtnHidden = true;
  /** 持ち替えボタン：手銛を持っている人は常に（深海を除く）、持っていない人はウニ漁の間だけ（借りた銛）。ウニ漁が終わったらカメラに戻す */
  private syncToolBtn(): void {
    const hidden = this.ads || !(this.has('spear') || this.urchinLoan);
    if (hidden !== this.toolBtnHidden) { this.toolBtnHidden = hidden; $('btn-tool').classList.toggle('hidden', hidden); }
    if (this.tool === 'spear' && !this.has('spear') && !this.urchinLoan) this.setTool('camera');
  }

  /** What a request or happening needs from the dive. */
  private missionCtx(): MissionCtx {
    const p = this.camera.position;
    return {
      dt: this.lastDt, time: this.time, diveTime: this.diveTime, player: p, forward: this.tmpDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).clone(),
      zone: zoneAt(p.x, p.z),
      night: this.env.night >= 0.5,
      // (136)：ウニ漁の初回チュートリアル（未実施の間だけ目の前にウニを移す）と、その間の制限時間の停止
      urchinTutorial: !this.save.urchinTut,
      freezeTime: this.uTut.step >= 0,
      blocked: (x, z) => this.gateBlocked(x, z),
      nearbySpecies: () => this.creatures.randomNear(p, 25),
      toast: (t, k, d) => this.toast(t, k ?? '', d),
      holdToast: (text) => {
        // (127)：この出来事が掲示板の依頼で、達成のお礼の吹き出しが出る条件なら、知らせは吹き出しが閉じるまで待たせる
        if (!this.activeQuest || this.state !== 'diving' || this.talk.active) return false;
        this.questToast = text;
        return true;
      },
      chime: (big) => this.audio.chime(big),
      nearbyBig: () => this.creatures.randomNear(p, 30, 0.8),
      aim: () => (this.target && this.target.inRange ? { id: this.target.rt.def.id, dist: this.target.dist } : null),
      stage: (id, pose) => { if (pose) this.creatures.stage.set(id, [pose]); else this.creatures.stage.delete(id); },
      askRescue: () => this.askTurtle(),
      companion: (id, from) => { this.creatures.stage.delete(id); this.creatures.companion = { id, p: from.clone(), v: new THREE.Vector3(), yaw: this.yaw }; },
      sting: (bar, text) => { this.air = Math.max(1, this.air - bar); this.shake = Math.max(this.shake, 0.7); this.audio.warn(); this.toast(text, 'danger', 2.5); },
      reward: (v, label) => { this.bonuses.push({ label: label === '網に絡まったウミガメ' ? 'ウミガメを助けた（漁協からお礼）' : `依頼達成：${label}`, value: v }); this.shake = Math.max(this.shake, 0.4); this.freezeT = 0.15; this.updateDexChip(); },
    };
  }

  /** weight carried: the catch and anything picked up */
  private get carryKg(): number {
    return this.bagKg + this.diveFinds.length * FINDS.kg;
  }

  /**
   * Reaching a place while diving makes it a dive point the boat can go to. Phase 3: the first time the diver is
   * actually in a map (even one known only from a chart, and the deep sea) always gets its own banner (never a toast,
   * which the next toast would overwrite).
   */
  /** F6：その地点が、海図のないゲートの内側か（依頼の置き場所の確認用） */
  private gateBlocked(x: number, z: number, w0: number = GATE.edge): boolean {
    const known = this.discovered;
    return GATE.areas.some((a) => !known.has(a) && !this.gateFree.has(a) && gateWeight(a, x, z) >= w0);
  }

  /** F6：海図がない（discovered にない）ゲート対象のエリアに近づくと、壁に向かう速度を弱め、壁に触れたらトースト。壁の内側に入っていたら押し戻す */
  private gateStep(p: THREE.Vector3): void {
    const known = this.discovered;
    for (const a of GATE.areas) {
      if (known.has(a) || this.gateFree.has(a)) continue;
      const w = gateWeight(a, p.x, p.z);
      if (w < GATE.soft) continue;
      let gx = gateWeight(a, p.x + 1, p.z) - gateWeight(a, p.x - 1, p.z);
      let gz = gateWeight(a, p.x, p.z + 1) - gateWeight(a, p.x, p.z - 1);
      const gl = Math.hypot(gx, gz);
      if (gl < 1e-6) continue;
      gx /= gl; gz /= gl; // 壁の内側（重みが増える向き）
      const inward = this.vel.x * gx + this.vel.z * gz;
      let touched = false;
      if (w >= GATE.edge) {
        for (let i = 0; i < 80 && gateWeight(a, p.x, p.z) >= GATE.edge; i++) { p.x -= gx * 0.5; p.z -= gz * 0.5; }
        touched = true;
        if (inward > 0) { this.vel.x -= gx * inward; this.vel.z -= gz * inward; }
      } else if (inward > 0) {
        const k = clamp((GATE.edge - w) / (GATE.edge - GATE.soft), 0.03, 1);
        this.vel.x -= gx * inward * (1 - k); this.vel.z -= gz * inward * (1 - k);
        touched = w > GATE.edge * 0.75;
      }
      if (touched && this.time - this.lastGateWarn > GATE.toastEvery) {
        this.lastGateWarn = this.time;
        if (!this.talk.miniOpen && !this.talk.active) this.talk.showMiniSeq([{ who: 'gen', text: GATE.text, anon: true }], 3.5); // 海図がなくて行けないエリアは、吹き出しで止める
      }
    }
  }

  private exploreCheck(p: THREE.Vector3): void {
    const z = zoneAt(p.x, p.z);
    const id = z === 'offshore' ? 'dropoff' : z;
    const dp = DIVE_POINTS.find((d) => d.id === id);
    if (!dp) return;
    const fromChart = this.discovered.has(id);
    if (!this.ads && id !== 'deep') this.discover(id);
    const v = (this.save.visited ??= ['lagoon']);
    if (v.includes(id)) return;
    v.push(id);
    this.writeSave();
    // F4-1 (77)：チュートリアルの潜水では「新しいマップを発見」のバナーを出さない（visited には足すので、次の潜水でも出ない）
    if (this.tutDive) return;
    this.audio.chime(true);
    this.mapFoundQ.push({ name: dp.name, sub: fromChart ? '海図で知っていた場所に、はじめて来た' : id === 'deep' ? '大気圧潜水服で来られる場所' : '次からボートで直接行ける' });
  }

  /** banners waiting to be shown, and how long the current one stays */
  private mapFoundQ: { name: string; sub: string }[] = [];
  private mapFoundT = 0;
  /** Hide the new-map banner and drop what is queued (dive start / end: the banner is only updated while diving). */
  private clearMapFound(): void {
    this.mapFoundQ.length = 0;
    this.mapFoundT = 0;
    $('map-found').classList.add('hidden');
  }
  private updateMapFound(dt: number): void {
    if (this.mapFoundT > 0) {
      this.mapFoundT -= dt;
      if (this.mapFoundT <= 0) $('map-found').classList.add('hidden');
      return;
    }
    const n = this.mapFoundQ.shift();
    if (!n) return;
    $('mf-name').textContent = `「${n.name}」`;
    $('mf-sub').textContent = n.sub;
    const el = $('map-found');
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    this.mapFoundT = 3.8;
  }

  // ------------------------------------------------------------------ tutorial
  private updateTutorial(dt: number): void {
    const T = this.tut;
    const step = TUTORIAL[T.step];
    if (!step) return;
    const p = this.camera.position;
    T.moved = Math.max(T.moved, Math.hypot(p.x - T.from.x, p.z - T.from.z));
    if (T.praise > 0) {
      T.praise -= dt;
      if (T.praise <= 0) {
        T.step++;
        T.t = 0;
        T.down = 0;
        T.tapped = false;
        T.depth0 = -p.y;
        T.repeat = 0;
        if (T.step >= TUTORIAL.length) { this.endTutorial(); return; }
        this.showCoach();
      }
      return;
    }
    T.t += dt;
    if (this.input.down) T.down += dt;
    const ctx = { moved: T.moved, looked: T.looked, depth: -p.y, depth0: T.depth0, down: T.down, repeat: T.repeat, airShown: T.t, shots: [...this.pending.values()].length, species: this.pending.size, surfaceNear: this.canSurface(), t: T.t, alt: p.y - heightAt(p.x, p.z), tapped: T.tapped };
    this.showCoach();
    if (step.done(ctx)) {
      if (!step.praise) { T.praise = 0.01; return; } // 説明だけの段（タップで次へ）はほめ言葉を出さない
      T.praise = 1.4;
      $('coach').classList.add('praise');
      $('coach-text').textContent = step.praise;
      this.audio.chime(false);
    }
  }

  private showCoach(): void {
    const T = this.tut;
    const step = TUTORIAL[T.step];
    if (!step || T.praise > 0) return;
    // 最後の段：水面近くに来たらパネルを消し、浮上ボタンだけ光らせて、ほかの操作は止める
    const lockNow = !!step.lock && this.canSurface();
    $('hud').classList.toggle('tut-lock', lockNow);
    this.input.enabled = !lockNow;
    if (lockNow) { this.input.reset(); $('coach').classList.add('hidden'); $('hud').classList.add('hl-surface'); return; }
    $('coach').classList.remove('praise', 'hidden');
    $('coach-step').textContent = `チュートリアル ${T.step + 1}/${TUTORIAL.length}`;
    if ($('coach-text').textContent !== step.text) $('coach-text').textContent = step.text;
    $('coach').classList.toggle('tap', !!step.tap);
    $('hud').classList.toggle('hl-air', step.hl === 'air');
    $('hud').classList.toggle('hl-surface', step.hl === 'surface');
    $('hud').classList.toggle('hl-down', step.hl === 'down');
    $('hud').classList.toggle('hl-up', step.hl === 'up');
  }

  private endTutorial(): void {
    this.tut.step = -1;
    this.save.tutorial = true;
    this.writeSave();
    $('coach').classList.add('hidden');
    $('hud').classList.remove('hl-air', 'hl-surface', 'hl-down', 'hl-up', 'tut-lock');
    this.input.enabled = true;
  }

  // ------------------------------------------------------------------ (136) urchin tutorial
  /**
   * ウニ漁の初回チュートリアル（冒頭チュートリアルと同じ #coach の誘導ステップ）。
   * 目の前のウニを銛ではがすまでを実際にやらせて、最後に種類の注意を読む。
   * 実施中は制限時間が減らない（missionCtx.freezeTime）。終われば同じ潜水のままウニ漁が続く。
   */
  private updateUrchinTutorial(dt: number): void {
    const T = this.uTut;
    const step = URCHIN_TUT[T.step];
    if (!step) { this.endUrchinTutorial(true); return; }
    if (T.praise > 0) {
      T.praise -= dt;
      if (T.praise <= 0) {
        T.step++;
        T.t = 0;
        if (T.step >= URCHIN_TUT.length) { this.endUrchinTutorial(true); return; }
        this.showUrchinCoach();
      }
      return;
    }
    T.t += dt;
    const done = T.step === 0 ? this.tool === 'spear' && this.pryIdx !== null && this.pryIdx === this.missions.tutIdx
      : T.step === 1 ? this.missions.tutTaken()
      : T.t >= URCHIN_TUT_READ_SEC;
    this.showUrchinCoach();
    if (done) {
      T.praise = 1.4;
      $('coach').classList.add('praise');
      $('coach-text').textContent = step.praise;
      this.audio.chime(false);
    }
  }

  private showUrchinCoach(): void {
    const T = this.uTut;
    const step = URCHIN_TUT[T.step];
    if (!step || T.praise > 0) return;
    $('coach').classList.remove('praise', 'hidden');
    $('coach-step').textContent = `ウニ漁チュートリアル ${T.step + 1}/${URCHIN_TUT.length}`;
    if ($('coach-text').textContent !== step.text) $('coach-text').textContent = step.text;
  }

  /** done=true：最後まで終えた（またはスキップした）ので実施済みをセーブに残す。false：潜水が途中で終わっただけなので残さない */
  private endUrchinTutorial(done: boolean): void {
    this.uTut.step = -1;
    this.uTut.praise = 0;
    this.uTut.t = 0;
    if (done && !this.save.urchinTut) { this.save.urchinTut = true; this.writeSave(); }
    if (this.tut.step < 0) $('coach').classList.add('hidden');
  }

  // ------------------------------------------------------------------ spearfishing
  /** F7 (36)：手銛を持っていない人は、ウニ漁の間だけ漁協から借りたウニ用の銛（ヤス）を持つ。魚は獲れない */
  private get urchinLoan(): boolean {
    return !this.has('spear') && this.missions.active?.kind === 'urchin';
  }
  private get spearTool() {
    if (this.urchinLoan) return LOAN_SPEAR;
    return this.has('powerhead') ? FISHING.tools.big : this.has('speargun') ? FISHING.tools.gun : FISHING.tools.hand;
  }
  private get bagCap(): number {
    return FISHING.bag[this.has('bigcooler') ? 2 : this.has('cooler') ? 1 : 0];
  }
  private get bagKg(): number {
    return this.diveCatch.reduce((a, c) => a + c.kg, 0);
  }

  private setTool(t: 'camera' | 'spear'): void {
    this.tool = t;
    $('hud').classList.toggle('spear', t === 'spear');
    $('tool-label').textContent = t === 'spear' ? 'カメラ' : '銛';
    $('btn-shutter').setAttribute('aria-label', t === 'spear' ? '銛を突く' : 'シャッター');
    this.spearFx.visible = false;
    const gun = this.has('speargun') || this.has('powerhead');
    this.vmHand.visible = t === 'spear' && !gun;
    this.vmGun.visible = t === 'spear' && gun;
    this.vmGunShaft.visible = true;
    this.vmHand.position.z = -0.28;
  }

  /** Why the current spear target cannot be taken, or null if it can. */
  private spearBlock(t: NonNullable<Game['spearT']>): string | null {
    const def = t.rt.def;
    const e = edibleInfo(def);
    if (!e.ok) return e.reason;
    const kg = weightOf(def, t.agent.s);
    const T = this.spearTool;
    if (e.shark && !this.has('powerhead')) return 'サメは手強い。大物用の水中銃でないと歯が立たない';
    if (kg < FISHING.minKg) return '小さすぎる。逃がしてあげよう';
    if (kg > T.maxKg) return `${fmtKg(kg)}の大物。${T.name}では仕留めきれない`;
    if (this.bagKg + kg > this.bagCap) return `クーラーに入らない（あと${fmtKg(Math.max(0, this.bagCap - this.bagKg))}）`;
    if (t.dist > T.range) return `届かない — あと${(t.dist - T.range).toFixed(1)}m近づく`;
    return null;
  }

  /** What the diner taught: shown for species the player has identified (photographed) before. */
  private spearWarn(t: NonNullable<Game['spearT']>): string {
    const def = t.rt.def;
    if (!this.save.found[def.id] && !this.pending.has(def.id)) return '';
    const e = edibleInfo(def);
    if (!e.ok) return '';
    if (e.protected) return '　<span class="gC">獲ってはいけない生き物</span>';
    if (e.poison && this.has('fugulicense') && isFugu(def)) return '　<span class="gA">ふぐ：免許でさばける</span>';
    return '';
  }

  private hitChance(t: NonNullable<Game['spearT']>): number {
    const T = this.spearTool;
    const p = 0.95 - (t.ang / 0.3) * 0.4 - (t.dist / T.range) * 0.3 - Math.min(1, t.speed) * 0.3 + (this.buff === 'karaage' ? 0.08 : 0);
    return clamp(p, 0.05, 0.95);
  }

  /**
   * Phase 11: a thrust at a charging aggro animal. Returns true when the thrust was resolved here (repelled,
   * or a miss with a hint); the animal is never taken. Window and tiers: FISHING.repel / repelTier.
   */
  /** The repel window for a charging aggro animal: tier, whether it is inside the window, already reached, or in the "just" band. */
  private repelInfo(t: NonNullable<Game['spearT']>): { tierOk: boolean; reached: boolean; inReach: boolean; just: boolean } {
    const T = this.spearTool;
    const R = FISHING.repel;
    const def = t.rt.def;
    const hitD = def.size * 0.45 + R.hitBase;
    const d = t.agent.p.distanceTo(this.camera.position);
    const band = Math.min(R.justBand, (this.creatures.aggroOf(def, t.agent)?.speed ?? 3) * R.justSec);
    return { tierOk: T.tier >= repelTier(def, this.creatures.carrying), reached: d < hitD, inReach: d - def.size * 0.45 <= T.repelReach, just: d <= hitD + band };
  }

  /** Can this target be repelled right now? (a territory animal still posturing, modeT > 0, is not charging yet) */
  private repelling(t: NonNullable<Game['spearT']>): boolean {
    const ag = this.creatures.aggroOf(t.rt.def, t.agent);
    return !!ag && t.agent.mode === 2 && !(ag.kind === 'territory' && (t.agent.modeT ?? 0) > 0);
  }

  private tryRepel(t: NonNullable<Game['spearT']>): boolean {
    const T = this.spearTool;
    const R = FISHING.repel;
    const def = t.rt.def;
    const a = t.agent;
    const w = this.repelInfo(t);
    if (!w.tierOk) {
      this.spearTo.copy(a.p);
      this.toast(T.tier === 0 ? `${T.name}ではサメに効かない！` : `${T.name}では${def.name}を退けられない！ 大物用水中銃が要る`, 'warn', 2.2);
      return true;
    }
    if (w.reached || !w.inReach) {
      // out of the window (too far / already reached): an ordinary miss, the reload stays spent
      this.spearTo.copy(a.p);
      this.toast(w.reached ? '間に合わなかった…' : '突きが届かない… もっと引きつけてから突こう', 'warn', 1.8);
      return true;
    }
    const just = w.just;
    this.spearTo.copy(a.p);
    this.creatures.repel(a, just ? R.justCooldown : R.cooldown);
    // 修正バッチ8 (150)：撃退できたときの説明トーストは出さない（チャイム・止め・震えの手ごたえは残す）
    this.audio.chime(just);
    this.freezeT = 0.1;
    this.shake = Math.max(this.shake, just ? 0.5 : 0.3);
    try { navigator.vibrate?.(just ? 60 : 35); } catch { /* not supported */ }
    return true;
  }

  private fireSpear(): void {
    if (this.reload > 0) return;
    const T = this.spearTool;
    const cam = this.camera;
    const t = this.spearT;
    const fwd = this.tmpDir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this.spearTo.copy(cam.position).addScaledVector(fwd, T.range);
    this.spearAnim = 0;
    this.reload = T.reload;
    this.audio.spearWoosh();
    if (!t) return;
    if (this.impaled && t.agent === this.impaled.agent) return; // 引き寄せ中の魚は、もう一度は突けない
    if (this.repelling(t) && this.tryRepel(t)) return;
    const block = this.spearBlock(t);
    if (block) { this.toast(block, 'warn'); this.reload = 0.4; this.spearAnim = -1; return; }
    this.spearTo.copy(t.agent.p);
    const def = t.rt.def;
    if (Math.random() > this.hitChance(t)) {
      this.creatures.startle(t.agent, cam.position);
      this.toast('外れた… 魚が逃げていく', 'warn', 1.6);
      return;
    }
    const kg = weightOf(def, t.agent.s);
    this.impaled = { rt: t.rt, agent: t.agent, pos0: t.agent.p.clone(), t: 0, pull: 0.5, hold: 0, started: false, trickle: 0, size: 0 };
    this.diveCatch.push({ id: def.id, kg });
    // hauling the fish in on the line and holding it while it struggles costs breath
    const haul = PENALTY.haulBar + kg * PENALTY.haulBarPerKg;
    this.air = Math.max(1, this.air - haul);
    const known = !!this.save.found[def.id] || this.pending.has(def.id);
    this.pendingHit = { kg, text: `${known ? def.name : '見たことのない魚'}を獲った！${kg >= BIG_KG ? ` ${fmtKg(kg)}　大物だ！` : ''}`, pos: t.agent.p.clone() };
    // blood in the water: sharks nearby may come to see
    this.creatures.setCarrying(this.carryAggroOn()); // 突いた瞬間から運搬中（毎フレームの更新を待たない）
    // 修正バッチ8 (149)：血の匂いでサメが寄る挙動はそのまま。「寄ってきた」という説明トーストは出さない
    this.creatures.bloodIn(cam.position, FISHING.bloodRange, FISHING.bloodChance);
  }

  /** Thrust of the hand spear / flight of the gun's shaft and its retrieval on the line. */
  private updateSpearFx(dt: number): void {
    const fx = this.spearFx;
    if (this.spearAnim < 0) { fx.visible = false; this.vmGunShaft.visible = true; this.vmHand.position.z = -0.28; return; }
    this.spearAnim += dt;
    const cam = this.camera;
    const out = this.spearAnim < 0.1 ? this.spearAnim / 0.1 : Math.max(0, 1 - (this.spearAnim - 0.2) / 0.4);
    if (this.vmHand.visible) {
      // the sling launches the whole spear forward along the aim line, then the hand pulls it back
      const reach = Math.min(this.spearTool.range, this.spearTo.distanceTo(cam.position) + 0.2);
      this.vmHand.position.z = -0.28 - reach * out;
      fx.visible = false;
    } else {
      const from = this.tmpDir.set(0.14, -0.12, -1.0).applyQuaternion(cam.quaternion).add(cam.position);
      const len = from.distanceTo(this.spearTo) * out;
      fx.visible = len > 0.05;
      this.vmGunShaft.visible = !fx.visible;
      fx.position.copy(from);
      fx.lookAt(this.spearTo);
      fx.rotateY(Math.PI);
      fx.scale.set(1, 1, Math.max(0.01, len));
    }
    if (this.pendingHit && this.spearAnim >= 0.1) this.playHitFeel();
    if (this.spearAnim > 0.65) this.spearAnim = -1;
  }

  /** A案「ズシッ」：止める→突いた方向へ押し込む→ゆっくり戻す。大きさ（小・中・大物）で強さを変える。音は低く短く */
  private playHitFeel(): void {
    const h = this.pendingHit;
    if (!h) return;
    this.pendingHit = null;
    const i = h.kg >= BIG_KG ? 2 : h.kg >= 1.5 ? 1 : 0;
    const calm = this.reducedMotion;
    this.toast(h.text, '', 2.8);
    this.freezeT = [0.05, 0.08, 0.14][i]; // 止めは短く、止めている間も画面は揺れる（固まったように見えないように）
    if (!calm) { this.kickY = Math.max(this.kickY, [0.5, 0.8, 1.2][i]); this.hitZoom = Math.max(this.hitZoom, [0.04, 0.07, 0.11][i]); }
    this.audio.spearHit([0.5, 0.8, 1][i]);
    try { navigator.vibrate?.([[30], [45], [70, 40, 30]][i]); } catch { /* not supported */ }
    this.env.bubbleBurst(h.pos, [10, 18, 34][i]);
    this.spawnBlood(h.pos, [3, 8, 16][i], i);
    const im = this.impaled;
    if (im) { im.started = true; im.t = 0; im.size = i; im.pull = [0.5, 0.65, 0.9][i]; im.hold = [0.15, 0.3, 0.55][i]; }
  }

  /** 突かれた魚を、突いた位置で暴れさせてから、カメラの前へ引き寄せる。終わったら消す（獲った扱いは突いた時点で済んでいる）。生き物の更新の前に呼ぶ */
  private updateImpaled(dt: number): void {
    const im = this.impaled;
    if (!im) return;
    const a = im.agent;
    a.v.set(0, 0, 0);
    if (!im.started) { a.p.copy(im.pos0); return; }
    im.t += dt;
    const k = clamp((im.t - im.hold) / im.pull, 0, 1);
    const e = k * k * (3 - 2 * k);
    const amp = im.t < im.hold ? [0.05, 0.08, 0.12][im.size] : 0;   // 揺れは突いた場所で暴れる間だけ。引き寄せの間は揺らさない
    const cam = this.camera;
    const fwd = this.tmpDir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const carry = _impV.copy(cam.position).addScaledVector(fwd, 1.3).add(_impD.set(0, -0.35, 0));
    a.p.copy(im.pos0).lerp(carry, e);
    a.p.x += Math.sin(im.t * 47) * amp; a.p.y += Math.sin(im.t * 61) * amp * 0.7; a.p.z += Math.cos(im.t * 53) * amp;
    // 傷口からの血：引き寄せの間じゅう、少しずつ煙が出る
    im.trickle -= dt;
    if (im.trickle <= 0 && this.bloodPuffs.length < 40) { im.trickle = 0.09; this.spawnBlood(a.p, 1, im.size); }
    if (im.t >= im.hold + im.pull) { this.creatures.take(im.rt, a, cam.position); this.impaled = null; }
  }

  /** 血の煙：暗い赤の雲がふくらみ、ゆっくり漂ってから消える。大きいほど数・大きさ・長さが増える（size 0 小・1 中・2 大物。スプライト 40 個まで） */
  private spawnBlood(pos: THREE.Vector3, n: number, size = 1): void {
    if (!this.bloodTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d')!;
      // ふちがむらのある、にじんだ血の形：中心が濃く、まわりに小さな塊をいくつか重ねる
      for (let i = 0; i < 9; i++) {
        const x = 64 + (Math.random() - 0.5) * 46, y = 64 + (Math.random() - 0.5) * 46, r = 18 + Math.random() * 26;
        const gr = g.createRadialGradient(x, y, 1, x, y, r);
        gr.addColorStop(0, 'rgba(64,2,4,0.6)'); gr.addColorStop(0.6, 'rgba(70,3,5,0.3)'); gr.addColorStop(1, 'rgba(70,3,5,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      }
      this.bloodTex = new THREE.CanvasTexture(c);
    }
    const sz = [0.8, 1.1, 1.6][size];
    for (let k = 0; k < n && this.bloodPuffs.length < 40; k++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bloodTex, transparent: true, depthWrite: false, opacity: 0.7, rotation: Math.random() * 6.28 }));
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.35));
      this.scene.add(m);
      const sp = 0.25 + Math.random() * 0.35;
      this.bloodPuffs.push({ m, age: 0, life: 2.5 + Math.random() * 1.8 + size * 0.8, r0: 0.18 * sz, r1: (0.7 + Math.random() * 0.7) * sz, v: new THREE.Vector3((Math.random() - 0.5) * sp, 0.08 + Math.random() * 0.12, (Math.random() - 0.5) * sp) });
    }
  }
  private bloodTex: THREE.CanvasTexture | null = null;

  private updateBlood(dt: number): void {
    for (let i = this.bloodPuffs.length - 1; i >= 0; i--) {
      const b = this.bloodPuffs[i];
      b.age += dt;
      const k = b.age / b.life;
      if (k >= 1) { this.scene.remove(b.m); (b.m.material as THREE.SpriteMaterial).dispose(); this.bloodPuffs.splice(i, 1); continue; }
      b.m.position.addScaledVector(b.v, dt);
      b.m.scale.setScalar(b.r0 + (b.r1 - b.r0) * Math.sqrt(k));
      (b.m.material as THREE.SpriteMaterial).opacity = 0.7 * (1 - k) * (1 - k * 0.3);
    }
  }

  private canSurface(): boolean {
    // F9 (30)：ADS は HUD の浮上ボタンを出さず、水面近く以外は一時停止メニューの「浮上して終了」から浮上する
    // F4-1 (92)：HUD の浮上ボタンと ▲ キーは、フロート所持でも水面近く（y > -1.6）だけ。フロート・ADS のどこからでも浮上は一時停止メニューの「浮上して終了」（surfaceAnywhere）から
    // 2026-12-08：出る深さ（-1.6m）と消える深さ（-2.0m）に差をつける。境目で波に揺られてボタンが出たり消えたりし、押しても反応しないことがあった
    this.surfaceNear = this.camera.position.y > (this.surfaceNear ? -2.0 : -1.6);
    return this.surfaceNear;
  }
  private surfaceNear = false;

  /** The ADS is winched up, and the signal float calls the boat: both surface from anywhere. */
  private surfaceAnywhere(): boolean {
    return this.ads || this.has('float');
  }

  /** 光景用の大きい写真：画面の中央を 4:3 で切り出し、最大 800×600 で JPEG に（保存の重さは 1 枚 約 80KB。光景は 16 枚まで） */
  private hiResPhoto(src: HTMLCanvasElement, aspect: number): string {
    let sw = src.width * 0.62, sh = sw / aspect;
    if (sh > src.height * 0.8) { sh = src.height * 0.8; sw = sh * aspect; }
    const c = document.createElement('canvas');
    const k = Math.min(1, 800 / sw);
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    c.getContext('2d')!.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }

  private takePhoto(t: PhotoTarget | null): void {
    // capture center crop of the freshly rendered frame
    const src = this.renderer.domElement;
    const pc = this.photoCanvas;
    const ctx = pc.getContext('2d')!;
    const aspect = pc.width / pc.height;
    let sw = src.width * 0.62;
    let sh = sw / aspect;
    if (sh > src.height * 0.8) {
      sh = src.height * 0.8;
      sw = sh * aspect;
    }
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, pc.width, pc.height);
    const photo = pc.toDataURL('image/jpeg', 0.72);
    this.diveShots++;
    // special sights: the sleeping whales (any in-range shot of a staged one) or coral spawn filling the lens
    const particle = this.scenes.particlesInView(this.camera);
    const staged = t && t.inRange ? this.scenes.sceneOf(t.rt.def.id, t.rt.agents.indexOf(t.agent)) : null;
    // 特別な光景の写真は拡大して見るので、通常の写真（320×240）より大きく撮り直す
    const scenePhoto = particle || staged ? this.hiResPhoto(src, aspect) : photo;
    if (particle) this.sceneShot(particle, scenePhoto);
    else if (staged) this.sceneShot(staged, scenePhoto);
    const spot = particle || staged ? false : this.spotShot(photo, !!t && t.inRange);
    if (!t) {
      return;
    }
    const def = t.rt.def;
    if (!t.inRange) {
      if (spot) return;
      // 「小さすぎて写っていない」などの表示は出さない（2026-12-08 本人の希望）
      return;
    }
    const known = !!this.save.found[def.id];
    const depth = -t.agent.p.y;
    const ev = evaluateShot(t, this.lastClear, depth, this.currentF > 0.2, this.env.night >= 0.5);
    // the editor's advice while the chapter asks for an S (Phase 3)
    const chIdx = this.save.storyMain ?? 0;
    if (this.chapter?.tips && this.tut.step < 0 && !this.sDoneCh.has(chIdx) && !sAdvice(ev)) this.sDoneCh.add(chIdx); // S の助言の表示は廃止（章の達成の数え方だけ残す）
    this.missions.onPhoto(def.id, ev.grade.g);
    this.questPhoto(def.id, ev.grade.g, zoneAt(this.camera.position.x, this.camera.position.z));
    // a known species pays a share unless this beats the best photo on record
    const best = this.save.found[def.id]?.score ?? -1;
    const value = known && ev.score <= best ? Math.round((ev.value * PHOTO.repeatShare) / 10) * 10 : ev.value;
    const prev = this.pending.get(def.id);
    if (prev && this.tut.step >= 0) this.tut.repeat++;
    // one sale per species per dive (PHOTO.oncePerDive): the first shot's value is final; a later, better shot only
    // upgrades the photo kept in the dex. Diving again resets it (pending is cleared at the start of a dive).
    const shot: Shot = { photo, depth, score: ev.score, grade: ev.grade.g, value, isNew: !known };
    let record = known && ev.score > best && best >= 0;
    if (!prev) this.pending.set(def.id, shot);
    else if (ev.score > prev.score) { this.pending.set(def.id, { ...shot, value: prev.value, isNew: prev.isNew }); record = true; }
    this.showDiscover(def.id, photo, !known && !prev, ev, prev ? 0 : value, prev, record);
    if (!known && !prev) this.audio.chime(def.rarity >= 3);
    else if (ev.grade.g === 'S') this.audio.chime(true);
    this.updateDexChip();
    // hit-stop + small kick: the shot "lands"
    this.freezeT = ev.grade.g === 'S' ? 0.2 : ev.grade.g === 'A' ? 0.13 : 0.07;
    this.shake = Math.max(this.shake, ev.grade.g === 'S' ? 0.5 : 0.25);
  }

  private sceneShot(id: SceneId, photo: string): void {
    if (this.pendingScenes.has(id)) return;
    const first = !this.save.scenes?.[id];
    // Phase 3: the first photo of a sight is an achievement (1/3); repeats stay small (1/7 × repeatShare)
    const pay = Math.round((first ? SCENES[id].pay * PHOTO.sceneFirstShare : SCENES[id].pay * PHOTO.sceneShare * PHOTO.repeatShare) / 10) * 10;
    this.pendingScenes.set(id, { photo, pay });
    this.bonuses.push({ label: `特別な光景「${SCENES[id].name}」`, value: pay });
    this.updateDexChip();
    this.audio.chime(true);
    this.freezeT = 0.3;
    this.shake = Math.max(this.shake, 0.5);
    const el = $('discover');
    delete el.dataset.dex;
    el.classList.remove('hidden', 'known');
    const dp = $('disc-photo') as HTMLImageElement; dp.style.display = ''; dp.src = photo;
    $('disc-tag').textContent = first ? '実績解除！ 特別な光景' : '特別な光景';
    $('disc-name').textContent = SCENES[id].name;
    $('disc-sci').textContent = first ? 'めったに見られない瞬間を撮った！' : 'また出会えた！';
    $('disc-pay').textContent = `+${yen(pay)}`;
    $('disc-grade').classList.add('hidden');
    this.discoverTimer = 4.5; this.discoverAt = performance.now();
  }

  /** F8 (4)：今の時間帯・天気でこのスポットが撮れるか（条件に合わない日は気配も円も出ず、撮っても写らない） */
  private spotNow(s: SpotDef): boolean {
    return spotOpen(s, this.weather, this.env.night);
  }

  /** F3-2 (53)：光景・写真スポットの気配や円を出してよいか。チュートリアルのダイブと、ウニ漁（F7 (40)）の間は出さない */
  private eventsAllowed(): boolean {
    return !this.tutDive && this.missions.active?.kind !== 'urchin';
  }

  private evV = new THREE.Vector3();

  /**
   * F8 (4)(20)：潜水中のイベントの見せ方。①章の光景の場所の手がかり（潜り始め）②写真スポットの「見どころが近い…」③光景の主役が視界に入った帯。
   * ウニ漁の間は光景の気配と同じく出さない（F7 (40)）。
   */
  private updateEvents(dt: number, p: THREE.Vector3): void {
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) $('scene-banner').classList.remove('show');
    }
    if (this.frame % 6 !== 0 || this.state !== 'diving') return;
    if (this.sceneLine) {
      if (this.time > this.sceneLine.until) this.sceneLine = null;
      else if (this.time >= (this.sceneLine.from ?? 0) && !this.talk.active && !this.talk.miniOpen) { this.talk.showMini('editor', this.sceneLine.text, 5); this.sceneLine = null; }
    }
    // (127)：お礼の吹き出しが閉じたら、待たせていた達成・報酬の知らせを出す
    if (this.questToast && !this.talk.miniOpen && !this.talk.active) {
      const text = this.questToast;
      this.questToast = null;
      this.toast(text, '', 3.5);
      this.audio.chime(true);
    }
    const urchin = this.missions.active?.kind === 'urchin';
    // ① 章の光景は円を最初から出さない代わりに、編集長が場所の手がかりを言う（章の intro と同じ内容）
    const st = this.stagedScene;
    if (!this.clueSaid && st && this.diveTime > 4 && !this.talk.miniOpen && !this.talk.active && !urchin) {
      this.clueSaid = true;
      const clue = SCENE_CLUE[st];
      if (clue && !this.save.scenes?.[st]) this.talk.showMini('editor', clue, 9);
    }
    if (urchin) return;
    // ② 写真スポット：45m 以内に近づくと気配が出て、そこから円を出す
    const done = new Set([...(this.save.spots ?? []), ...this.pendingSpots]);
    for (const s of SPOTS) {
      if (this.spotHinted.has(s.id) || done.has(s.id) || !this.spotNow(s)) continue;
      if (!(this.discovered.has(s.point) || (s.point === 'deep' && this.ads))) continue;
      if (Math.hypot(p.x - s.x, p.z - s.z) > spotHintDist(s)) continue;
      this.spotHinted.add(s.id);
      this.audio.chime(false);
      const text = `${s.name}の見どころが近い…`;
      if (!this.talk.miniOpen && !this.talk.active) this.talk.showMini('editor', text, 4); // 吹き出しだけ（ほかの吹き出しが出ているときは出さない）
      break;
    }
    // ③ 光景の主役（star の個体、または粒子の演出）が画面内・25m 以内に入った瞬間
    for (const id of this.scenes.active) {
      if (this.sceneAnnounced.has(id) || this.pendingScenes.has(id)) continue;
      const S = SCENES[id];
      if (S.night && this.env.night < 0.5) continue;
      let seen = false;
      if (S.star) {
        for (const q of this.scenes.starPositions(id)) {
          if (q.distanceTo(this.camera.position) > SCENE_SEE.dist) continue;
          this.evV.copy(q).project(this.camera);
          if (this.evV.z < 1 && Math.abs(this.evV.x) < 1 && Math.abs(this.evV.y) < 1) { seen = true; break; }
        }
      } else seen = this.scenes.particlesInView(this.camera) === id;
      if (seen) { this.announceScene(id); break; }
    }
  }

  /**
   * (115)(116改)：(104) の光の輪・光の柱は廃止。代わりに、未撮影の写真スポット／出現中の光景に
   * SPOTZOOM.dist m まで近づいたら、カメラが対象へ短くズームインして編集長の吹き出しを出し、視点が戻る。
   * 潜水ごとに各対象 1 回まで。チュートリアル中・台本や小型吹き出しの表示中・攻撃を受けている間は出さない。
   */
  private checkSpotZoom(): void {
    if (this.spotZoom || this.ascent || this.state !== 'diving' || this.paused) return;
    if (this.tut.step >= 0 || !this.eventsAllowed()) return;
    if (this.talk.active || this.talk.miniOpen) return;
    if (this.shake > 0.05 || this.creatures.grab) return; // 危険な状況（攻撃を受けた直後・タコに掴まれている間）
    const cam = this.camera.position;
    let best: { key: string; text: string; d: number; getPos: () => THREE.Vector3 } | null = null;
    const done = new Set([...(this.save.spots ?? []), ...this.pendingSpots]);
    for (const s of SPOTS) {
      const key = `spot:${s.id}`;
      if (done.has(s.id) || this.zoomShown.has(key) || !this.spotNow(s)) continue;
      if (!(this.discovered.has(s.point) || (s.point === 'deep' && this.ads))) continue;
      const d = spotFocus(s, this.evV).distanceTo(cam);
      if (d > SPOTZOOM.dist) continue;
      if (!best || d < best.d) best = { key, text: s.zoom, d, getPos: () => spotFocus(s) };
    }
    for (const id of this.scenes.active) {
      const key = `scene:${id}`;
      if (this.pendingScenes.has(id) || this.zoomShown.has(key)) continue;
      const S = SCENES[id];
      if (S.night && this.env.night < 0.5) continue;
      const getPos = (): THREE.Vector3 | null => {
        if (S.star) {
          let near: THREE.Vector3 | null = null, nd = Infinity;
          for (const q of this.scenes.starPositions(id)) { const dd = q.distanceTo(cam); if (dd < nd) { nd = dd; near = q; } }
          return near;
        }
        const c = this.scenes.centre.get(id);
        return c ? new THREE.Vector3(c.x, c.y + 2, c.z) : null;
      };
      const pos = getPos();
      if (!pos) continue;
      const d = pos.distanceTo(cam);
      if (d > SPOTZOOM.dist) continue;
      if (!best || d < best.d) best = { key, text: S.zoom, d, getPos: () => getPos() ?? pos };
    }
    if (best) this.beginSpotZoom(best.key, best.text, best.getPos);
  }

  /** (116改)：ズームイン開始。操作は updateDiver が止まることで止まり、エアと潜水時間も浮上の演出と同じく進まない */
  private beginSpotZoom(key: string, text: string, getPos: () => THREE.Vector3): void {
    this.zoomShown.add(key);
    this.input.reset();
    this.vel.set(0, 0, 0);
    this.spotZoom = { key, t: 0, yaw0: this.yaw, pitch0: this.pitch, fov0: this.camera.fov, getPos };
    this.audio.chime(false);
    this.talk.showMini('editor', text, 4);
  }

  /** (116改)：ズームインの進行（寄る→保つ→戻る）。終わると視野を元に戻し、次のコマから通常の視点に戻る */
  private updateSpotZoom(rawDt: number): void {
    const z = this.spotZoom;
    if (!z) return;
    z.t += rawDt;
    const total = SPOTZOOM.inSec + SPOTZOOM.holdSec + SPOTZOOM.outSec;
    if (z.t >= total) { this.cancelSpotZoom(); return; }
    let k: number;
    if (z.t < SPOTZOOM.inSec) { const u = z.t / SPOTZOOM.inSec; k = u * u * (3 - 2 * u); }
    else if (z.t < SPOTZOOM.inSec + SPOTZOOM.holdSec) k = 1;
    else { const u = (z.t - SPOTZOOM.inSec - SPOTZOOM.holdSec) / SPOTZOOM.outSec; k = 1 - u * u * (3 - 2 * u); }
    const dir = z.getPos().clone().sub(this.camera.position);
    const yaw1 = Math.atan2(-dir.x, -dir.z);
    const pitch1 = clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -1.45, 1.45);
    let dy = yaw1 - z.yaw0;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.camera.rotation.set(z.pitch0 + (pitch1 - z.pitch0) * k, z.yaw0 + dy * k, 0, 'YXZ');
    this.camera.fov = z.fov0 * (1 - (1 - SPOTZOOM.fovRatio) * k);
    this.camera.updateProjectionMatrix();
  }

  /** (116改)：ズームインをやめる（視野だけ元に戻す。向きは通常の更新が上書きする） */
  private cancelSpotZoom(): void {
    if (!this.spotZoom) return;
    this.camera.fov = this.spotZoom.fov0;
    this.camera.updateProjectionMatrix();
    this.spotZoom = null;
  }

  /**
   * (125)：陸で受けた依頼の現場の円（missions の area）に実際に入ったら、画面を短く止めて
   * 依頼者からのメッセージを小型吹き出しで出す。判定は missions の inside（円の中か）にそろえ、
   * 止め方はズームインと同じ（tick で updateDiver の代わりに進める。エア・潜水時間・時計は進まない）。
   * 台本や吹き出しの表示中・攻撃を受けている間は割り込まず、空いてから出す。同じ依頼では潜水ごとに 1 回まで。
   * 円を持たない photo／survey の依頼と、海で自動発生する出来事（ウミガメ救出など）は対象外。
   */
  private checkQuestCut(): void {
    if (this.questCut || this.ascent || this.spotZoom) return;
    const id = this.activeQuest;
    if (!id || this.questCutFor === id) return;
    const a = this.missions.active;
    if (!a || !a.inside) return;
    if (this.talk.active || this.talk.miniOpen) return; // 吹き出しが空くまで待つ（消えはしない）
    if (this.shake > 0.05 || this.creatures.grab) return; // 危険な状況（攻撃を受けた直後・タコに掴まれている間）
    const q = (this.save.quests ?? []).find((x) => x.id === id);
    if (!q) return;
    this.questCutFor = id;
    this.input.reset();
    this.vel.set(0, 0, 0);
    this.questCut = { t: 0, sec: QUESTCUT.sec };
    this.audio.chime(false);
    this.talk.showMiniSeq([{ who: 'gen', name: q.giver, text: questArriveLine(q) }], QUESTCUT.bubbleSec);
  }

  /** (125)：短い停止の進行。終わると次のコマから通常の潜水に戻る */
  private updateQuestCut(rawDt: number): void {
    if (!this.questCut) return;
    this.questCut.t += rawDt;
    if (this.questCut.t >= this.questCut.sec) this.questCut = null;
  }

  /** (125)：短い停止をやめる（浮上・潜水の終了が優先） */
  private cancelQuestCut(): void { this.questCut = null; }

  /** F4-104：照準に入っている写真スポット・粒子の光景の名前（レチクルの下）。撮れる状態なら true も返す */
  private markLabel(): { html: string; ready: boolean } | null {
    const s = spotInView(this.camera, (q) => this.spotNow(q));
    if (s && this.eventsAllowed() && !(this.save.spots?.includes(s.id) || this.pendingSpots.has(s.id))) {
      return { html: `${s.name}<small><span class="gA">写真スポット</span>　+${yen(s.pay)}・タップで撮る</small>`, ready: true };
    }
    if (this.frame % 10 === 0) this.partView = this.eventsAllowed() ? this.scenes.particlesInView(this.camera) : null;
    const id = this.partView;
    if (id && this.scenes.active.has(id) && !this.pendingScenes.has(id)) return { html: `${SCENES[id].name}<small><span class="gS">特別な光景</span>　タップで撮る</small>`, ready: true };
    return null;
  }

  /** F8 (20)：専用の帯（上部・金色の縁・「特別な光景 ◯◯」を 3 秒）＋チャイム＋小型吹き出しで編集長のひとこと。操作は止めない */
  private announceScene(id: SceneId): void {
    this.sceneAnnounced.add(id);
    $('sb-name').textContent = SCENES[id].name;
    $('scene-banner').classList.add('show');
    this.bannerT = SCENE_SEE.bannerSec;
    this.audio.chime(true);
    const talked = (this.save.talked ??= []);
    const first = !talked.includes('sceneFirst') && !Object.keys(this.save.scenes ?? {}).length;
    if (first) { talked.push('sceneFirst'); this.writeSave(); }
    const line = first ? 'これはすごい…！ 撮影しよう' : SCENE_SEE.lines[(this.save.dives + this.sceneAnnounced.size) % SCENE_SEE.lines.length];
    // (130)：帯とチャイムは先に出し、編集長のひとことは帯を読んでから（STAGGER.sceneLineSec 秒後）に出す。
    // 同時に出すとタイミングが重なって読みにくいため。会話・別の小型吹き出しが出ている間も空くまで待つ（12 秒で失効）
    this.sceneLine = { text: line, until: this.time + 12, from: this.time + STAGGER.sceneLineSec };
  }

  /** F8 (20)：先に出ている表示があって言えなかった編集長のひとこと。from は (130) のずらし（この時刻より前には出さない） */
  private sceneLine: { text: string; until: number; from?: number } | null = null;

  /** (127)：お礼の吹き出しが閉じるまで待たせる、依頼達成・報酬の知らせ（文だけ。金額は bonuses に記録済み） */
  private questToast: string | null = null;

  /** F8 (22)：ウミガメが見つかった。潜水を止めて漁師の吹き出し（選ぶ段・暗くする）。true＝助ける */
  private async askTurtle(): Promise<boolean> {
    this.paused = true;
    this.input.reset();
    // (142)：表示中の小型吹き出しは talk.run が中断して待ち行列に戻し、会話が終わったら出し直す（以前は hideMini で捨てていた）
    let ok = false;
    try {
      const r = await this.talk.run([{ who: 'gen', text: '網に絡まったウミガメがいる！ 助けてくれないか？', choices: [{ id: 'help', label: '助ける' }, { id: 'skip', label: '今はやめる' }] }]);
      ok = !r.skipped && r.choice === 'help';
    } finally {
      if (this.state === 'diving') { this.paused = false; this.clock.getDelta(); this.input.reset(); }
    }
    return ok;
  }

  // (114)：ウミガメ救助の操作チュートリアル（旧 rescueTip の小型吹き出し 3 段）は廃止した。
  // 救助そのもの（選ぶ段・円・網切り・ついてくる）は missions 側の案内と依頼の表示で伝わる

  /** Circles for the sights of this dive: the staged one from the start, lucky ones once sensed; gone once photographed. */
  private sceneMarks(): { x: number; z: number; rare: boolean; r: number }[] {
    const out: { x: number; z: number; rare: boolean; r: number }[] = [];
    if (!this.eventsAllowed()) return out; // F7 (40)：ウニ漁の間・F3-2 (53)：チュートリアルのダイブは光景の円も出さない
    for (const [id, c] of this.scenes.centre) {
      if (!this.scenes.active.has(id) || this.pendingScenes.has(id)) continue;
      // F8 (4)：章の光景も、最初から円は出さない。近づいて気配の表示が出てから（章の光景が最初の 1 回は必ず出る決まりは startDive のまま）
      if (!this.scenes.sensed.has(id)) continue;
      out.push({ x: c.x, z: c.z, rare: true, r: SCENE_AT[id]?.r ?? 30 });
    }
    return out;
  }

  /** Aqua circles for the photo spots not yet shot, on known maps only. */
  private spotMarks(): { x: number; z: number; rare: boolean; r: number; spot: boolean }[] {
    if (!this.eventsAllowed()) return [];
    const known = this.discovered;
    const done = new Set([...(this.save.spots ?? []), ...this.pendingSpots]);
    // F8 (4)：ヒント（「見どころが近い…」）が出たスポットだけ円を出す。撮った所・今日の時間帯と天気で撮れない所は出さない
    return SPOTS.filter((s) => !done.has(s.id) && this.spotHinted.has(s.id) && this.spotNow(s) && (known.has(s.point) || (s.point === 'deep' && this.ads))).map((s) => ({ x: s.x, z: s.z, rare: false, r: s.r ?? SPOT.r, spot: true }));
  }

  /** A shot framing a photo spot: pays once, the first time (Phase 3). Returns whether a spot was in the frame. */
  private spotShot(photo: string, creature: boolean): boolean {
    if (this.tut.step >= 0) return false;
    const s = spotInView(this.camera, (q) => this.spotNow(q));
    if (!s) return false;
    if (this.save.spots?.includes(s.id) || this.pendingSpots.has(s.id)) {
      if (this.save.spots?.includes(s.id) && !this.save.spotPhotos?.[s.id]) { (this.save.spotPhotos ??= {})[s.id] = photo; this.writeSave(); }
      if (!creature) this.toast(`撮影済みの写真スポット「${s.name}」（報酬は最初の1回だけ）`, '', 2.2);
      return true;
    }
    this.pendingSpots.add(s.id);
    this.pendingSpotPhotos.set(s.id, photo);
    this.bonuses.push({ label: `写真スポット「${s.name}」`, value: s.pay });
    this.updateDexChip();
    this.audio.chime(true);
    if (creature) { this.toast(`写真スポット「${s.name}」も撮れた！ +${yen(s.pay)}（浮上すると受け取れる）`, '', 3.2); return true; }
    this.freezeT = 0.2;
    const el = $('discover');
    el.classList.remove('hidden', 'known');
    const dp = $('disc-photo') as HTMLImageElement; dp.style.display = ''; dp.src = photo;
    delete el.dataset.dex;
    $('disc-tag').textContent = '写真スポット';
    $('disc-name').textContent = s.name;
    $('disc-sci').textContent = s.desc;
    $('disc-pay').textContent = `+${yen(s.pay)}`;
    $('disc-grade').classList.add('hidden');
    this.discoverTimer = 4; this.discoverAt = performance.now();
    return true;
  }

  /** Phase 9 S6: charts a found box can hold — maps not yet known, and only maps where creatures live. */
  /** F6：拾い物の海図は、入手元がほかにあるエリア（ゲートの 3 つと深海）からは出さない（海図の入手元は 1 つだけ） */
  private chartCandidates(): { id: string; name: string }[] {
    return DIVE_POINTS.filter((d) => !this.discovered.has(d.id) && d.id !== 'lagoon' && !CHART_ONLY.has(d.id) && SPECIES.some((sp) => sp.zone === d.id || (d.id === 'dropoff' && sp.zone === 'offshore'))).map((d) => ({ id: d.id, name: d.name }));
  }

  /** Phase 5: open a permanent treasure chest. Saved at once, like sights and the dex. */
  private openChest(id: string): void {
    const def = CHESTS.find((c) => c.id === id);
    if (!def || (this.save.chests ?? []).includes(id)) return;
    this.save.chests = [...(this.save.chests ?? []), id];
    this.chests.open(id);
    this.audio.chime(true);
    this.freezeT = 0.25;
    this.shake = Math.max(this.shake, 0.4);
    if (def.gear) {
      this.save.owned = [...new Set([...(this.save.owned ?? []), def.gear])];
      const g = CHEST_GEAR[def.gear];
      this.chestCard('宝箱で見つけた装備', g.name, g.desc, '');
      // (114)：見つけた装備の使い方の説明（小型吹き出し）は出さない
    } else {
      // a page of an old notebook: an unphotographed sight, this map's first, unhinted first
      const unshot = (Object.keys(SCENES) as SceneId[]).filter((x) => !this.save.scenes?.[x]);
      const hinted = new Set(this.save.sceneHints ?? []);
      const pick = unshot.find((x) => SCENES[x].points.includes(def.map) && !hinted.has(x))
        ?? unshot.find((x) => SCENES[x].points.includes(def.map))
        ?? unshot.find((x) => !hinted.has(x))
        ?? unshot[0];
      if (pick) {
        this.save.sceneHints = [...new Set([...hinted, pick])];
        // F8 (3)：潜水中は短く（読むのは浮上してから）。手記はセーブの journals に拾った順で残す
        const jr = (this.save.journals ??= []);
        if (!jr.some((j) => j.scene === pick)) jr.push({ scene: pick, t: Date.now() });
        if (!this.journalQueue.includes(pick)) this.journalQueue.push(pick);
        this.talk.showMini('editor', '古い手記の切れはしを拾った…（浮上してから読もう）', 6);
      } else {
        this.save.money = (this.save.money ?? 0) + CHEST.silver;
        this.chestCard('宝箱', '古い銀貨', '手記はもう残っていなかった。代わりに古い銀貨が入っていた', `+${yen(CHEST.silver)}`);
      }
    }
    this.writeSave();
  }

  /** The discover card, without a photo (treasure contents). */
  private chestCard(tag: string, name: string, text: string, pay: string): void {
    const el = $('discover');
    delete el.dataset.dex;
    el.classList.remove('hidden', 'known');
    ($('disc-photo') as HTMLImageElement).style.display = 'none';
    $('disc-tag').textContent = tag;
    $('disc-name').textContent = name;
    $('disc-sci').textContent = text;
    $('disc-pay').textContent = pay;
    $('disc-grade').classList.add('hidden');
    this.discoverTimer = 5; this.discoverAt = performance.now();
  }

  private showDiscover(id: string, photo: string, isNew: boolean, ev?: ReturnType<typeof evaluateShot>, paid = 0, better?: Shot, record = false): void {
    const s = SPECIES_BY_ID.get(id)!;
    const el = $('discover');
    el.dataset.dex = id;
    el.classList.remove('hidden');
    el.classList.toggle('known', !isNew);
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    const dp2 = $<HTMLImageElement>('disc-photo'); dp2.style.display = ''; dp2.src = photo;
    $('disc-tag').textContent = isNew ? (s.rarity >= 4 ? '◆ 伝説の生き物を発見！！' : s.rarity >= 3 ? '★ 激レア発見！' : '新種発見！') : record ? '自己ベスト更新！' : '撮影成功（登録済み）';
    const gEl = $('disc-grade');
    if (ev) {
      gEl.className = 'disc-grade g' + ev.grade.g;
      gEl.innerHTML = `<b>${ev.grade.g}</b>`;
      gEl.classList.remove('hidden');
      $('disc-pay').textContent = paid > 0 ? `+${yen(paid)}${ev.bonus.length ? '　' + ev.bonus.join(' ') : ''}` : better ? '売上済み（1ダイブ1種1回）' : '';
    } else gEl.classList.add('hidden');
    $('disc-name').textContent = s.name;
    $('disc-sci').textContent = s.sci;
    this.discoverTimer = isNew ? 4.5 : 2.5; this.discoverAt = performance.now();
  }

  private static readonly _fwd = new THREE.Vector3();
  /** Phase 6: the depth of the centre of the (horizontal, ~1.7 m) body, not the head:
      the centre sits 0.85 m behind the eyes along the look axis. */
  /** Phase 9: what the shore says: the waterfall's cliff, the river's bank, or the beach */
  private shoreText(x: number, z: number): string {
    if (Math.hypot(x - WATERFALL.x, z - WATERFALL.z) < 15) return '滝の上へは登れない';
    if (z < -285 && z > -660) { const r = riverDist(x, z); if (r.d < r.w + 8) return 'ここから先は川岸。陸には上がれない'; }
    if (z < -436 && z > -525 && x > 296 && x < 460 && obuchiAt(x, z).w < 0.5 && Math.hypot((x - OBUCHI.x) / OBUCHI.rx, (z - OBUCHI.z) / OBUCHI.rz) < 1.25) return 'ここから先は大淵の岸。陸には上がれない';
    return 'ここから先は浜。これ以上は進めない';
  }
  private bodyDepth(): number {
    const p = this.camera.position;
    this.camera.getWorldDirection(Game._fwd);
    return Math.max(0, -p.y + Game._fwd.y * 0.85);
  }
  /** Phase 6: the heading the instruments show — narcosis stage 2 falsifies it briefly. */
  private displayYaw(): number { return this.yaw + (this.narcBlur > 0 ? 2.2 : 0); }

  /** (8) at most two warnings per dive: the tank is half gone, and the last stretch (few bar or ~30 s of air left) */
  private airWarnings(_dt: number): void {
    if (this.airWarned >= 2) return;
    const left = this.air / Math.max(0.01, this.airRate);
    if (this.air < AIR_WARN.lastBar || left < AIR_WARN.lastSec) {
      this.airWarned = 2;
      this.audio.warn(true);
      this.toast('エアがあとわずか！ すぐに浮上しよう', 'danger', 3);
    } else if (this.airWarned < 1 && this.air / this.airMax < AIR_WARN.halfFrac) {
      this.airWarned = 1;
      this.audio.warn();
      this.toast('エアが半分を切った… 戻り始めよう', 'warn', 3);
    }
  }

  private updateHud(dt: number): void {
    const p = this.camera.position;
    const d = nominalDepth(this.bodyDepth(), labAreasOn());
    // (13) narcosis stage 2: the depth readout flickers (the old heading read-out is gone)
    $('depth-value').textContent = this.narcBlur > 0 ? Math.max(0, d + (Math.sin(this.time * 41) > 0 ? 1 : -1) * (1.5 + 6 * ((this.time * 7) % 1))).toFixed(1) : d.toFixed(1);
    $('zone-name').textContent = ZONE_NAMES[zoneAt(p.x, p.z)];
    $('depth-warn').classList.toggle('hidden', this.ads || (d < 40 && this.currentF < 0.1 && !this.cold));
    $('depth-warn').textContent = this.narcDeepT > 0 ? (NARCOSIS.blackoutSec - this.narcDeepT <= NARCOSIS.warnLeftSec ? '窒素酔い：もうすぐ意識を失う！ 浅い所へ' : '窒素酔い：このままでは意識を失う') : this.currentF >= 0.1 ? 'ダウンカレント' : this.cold ? '低水温' : d > 52 ? '限界深度に接近' : '窒素酔い：エア消費増・視界が揺れる';
    const frac = this.air / this.airMax;
    $('air-value').textContent = String(Math.ceil(this.air));
    $('air-ring').style.strokeDashoffset = String(169.6 * (1 - frac));
    const air = $('air');
    air.classList.toggle('crit', this.airWarned >= 2);
    air.classList.toggle('low', frac < AIR_WARN.halfFrac && this.airWarned < 2);
    $('narc').style.opacity = String(this.narc * 0.8);
    $('narc').classList.toggle('deep', this.narcDeepT >= NARCOSIS.blackoutSec * 0.5);
    if (this.minimap && this.frame % 10 === 0) {
      if (this.has('sonar') && this.frame % 20 === 0) this.sonarBlips = this.creatures.sonar(p, 45, (id) => !!this.save.found[id] || this.pending.has(id));
      // (143)：円を出すのは「円に入ると始まる」依頼だけ。photo／survey は円を持たない仕様（条件どおりに撮れば達成）で、
      // 特に survey の座標は潜水ポイントそのものなので、円を出すとエントリー地点に「入っても何も起きない円」が出てしまっていた
      this.minimap.blips = [...(this.has('sonar') ? this.sonarBlips : []), ...this.missions.marks(), ...this.sceneMarks(), ...this.spotMarks(), ...(this.save.quests ?? []).filter((q) => q.kind !== 'photo' && q.kind !== 'survey' && q.id !== this.activeQuest).map((q) => ({ x: q.x, z: q.z, rare: true, r: QUEST.arrive }))];
    }
    this.minimap?.update(p.x, p.z, this.displayYaw(), this.boatPos(), false, this.has('compass'));
    if (this.minimap?.open && this.frame % 6 === 0) { const mp = { x: this.camera.position.x, z: this.camera.position.z, yaw: this.displayYaw() }; this.minimap.drawBig(mp.x, mp.z, mp.yaw, this.boatPos()); }

    this.refreshBaitUi();
    const sb = $('surface-btn');
    const can = this.canSurface();
    sb.classList.toggle('hidden', !can);

    // reticle
    const ret = $('reticle');
    ret.classList.remove('idle');
    const lab = $('ret-label');
    const t = this.target;
    const cc = $('catch-chip');
    cc.classList.toggle('hidden', this.urchinLoan ? true : this.tool !== 'spear' && !this.diveCatch.length);
    $('catch-val').textContent = `${this.bagKg.toFixed(1)}/${this.bagCap}kg`;
    cc.classList.toggle('full', this.bagKg >= this.bagCap - 0.05);
    $('btn-shutter').classList.toggle('reload', this.tool === 'spear' && this.reload > 0);
    if (this.creatures.grab) {
      const g = this.creatures.grab;
      ret.classList.add('lock');
      ret.classList.remove('far');
      lab.innerHTML = `${g.rt.def.name}に絡まれた！<small>シャッター連打で振りほどく（あと${Math.max(0, g.need - g.taps)}回）</small>`;
      $('btn-shutter').classList.add('ready');
      return this.updateToasts(dt);
    }
    if (this.chestReady) {
      ret.classList.add('lock');
      ret.classList.remove('far');
      lab.innerHTML = `宝箱<small>タップで開ける</small>`;
      $('btn-shutter').classList.add('ready');
      return this.updateToasts(dt);
    }
    if (this.cutReady || this.missions.cutProgress() !== null) {
      ret.classList.add('lock');
      ret.classList.remove('far');
      lab.innerHTML = `網に絡まったウミガメ<small>${this.cutReady ? 'タップで網を切る' : 'ナイフで網を切っている…'}</small>`;
      $('btn-shutter').classList.toggle('ready', this.cutReady);
      return this.updateToasts(dt);
    }
    if (this.pryIdx !== null || this.pryWild) {
      ret.classList.add('lock');
      ret.classList.remove('far');
      const left = this.pryIdx !== null ? this.missions.pryLeft(this.pryIdx) : this.missions.wildLeft(this.pryWild!.agent);
      lab.innerHTML = `${this.pryWild ? this.pryWild.rt.def.name : 'ウニ'}<small>銛で突いてはがす（あと${left}回突く）</small>`;
      $('btn-shutter').classList.add('ready');
      return this.updateToasts(dt);
    }
    if (this.tool === 'spear') {
      const st = this.spearT;
      // Phase 11: a charging aggro animal is judged by the repel window, not by the catch rules
      const rep = st && this.repelling(st) ? this.repelInfo(st) : null;
      const block = rep ? (!rep.tierOk ? `${this.spearTool.name}では退けられない` : rep.reached ? '間に合わない…' : !rep.inReach ? '引きつけてから突く（撃退）' : null) : st ? this.spearBlock(st) : null;
      ret.classList.toggle('lock', !!st && !block);
      ret.classList.toggle('far', !!st && !!block);
      ret.classList.toggle('idle', !st); // (43) 魚が枠にいないときは薄く
      $('btn-shutter').classList.toggle('ready', !!st && !block && this.reload <= 0);
      if (st) {
        const def = st.rt.def;
        const known = this.save.found[def.id] || this.pending.has(def.id);
        const kg = weightOf(def, st.agent.s);
        const sub = rep ? (block ?? `<span class="gA">${rep.just ? 'ジャスト！ 今だ（撃退）' : '突け！（撃退）'}</span>`) : (block ?? `<span class="gA">命中 ${Math.round(this.hitChance(st) * 100)}%</span>　約${fmtKg(kg)}${st.speed > 0.6 ? '　動きが速い' : st.ang > 0.12 ? '　中心で狙う↑' : ''}`) + this.spearWarn(st);
        lab.innerHTML = `${known ? def.name : '？？？'}<small>${sub}</small>`;
      } else lab.innerHTML = this.urchinLoan ? `<small>${this.spearTool.name}（ウニ専用）— ウニに近づいて突く</small>` : `<small>${this.spearTool.name}（射程${this.spearTool.range}m）— 魚に近づいて中央で狙う</small>`;
      return this.updateToasts(dt);
    }
    ret.classList.toggle('lock', !!t && t.inRange);
    ret.classList.toggle('far', !!t && !t.inRange);
    ret.classList.toggle('idle', !t); // (43)
    $('btn-shutter').classList.toggle('ready', !!t && t.inRange && !this.save.found[t.rt.def.id] && !this.pending.has(t.rt.def.id));
    if (t) {
      const known = this.save.found[t.rt.def.id] || this.pending.has(t.rt.def.id);
      const why: Record<string, string> = { small: '小さすぎる・もっと近づく', murky: '濁って霞んでいる・近づく', dark: '暗くて写らない・ライトで照らす', hidden: '岩陰に隠れている', ok: '' };
      let sub = why[t.reason];
      if (t.inRange) {
        // live grade: the player sees closer / side-on / centred pays more before pressing the shutter
        const ev = evaluateShot(t, this.lastClear, -t.agent.p.y, this.currentF > 0.2, this.env.night >= 0.5);
        const hint = t.fit < 0.99 && !t.tooBig ? 'はみ出している・少し離れる' : t.fill > PHOTO.fillMax ? '近すぎ・少し離れる' : t.side < 0.6 ? '横から狙うと↑' : t.frac < 0.2 ? '寄ると↑' : t.centred < 0.6 ? '中央で↑' : '';
        sub = `<span class="g${ev.grade.g}">評価 ${ev.grade.g}</span>${t.danger ? ' <span class="gS">危険手当！</span>' : ''}${hint ? '　' + hint : ''}`;
      }
      const sc = this.eventsAllowed() ? this.scenes.sceneOf(t.rt.def.id, t.rt.agents.indexOf(t.agent)) : null;
      const tag = sc && !this.pendingScenes.has(sc) && this.scenes.sensed.has(sc) ? `<span class="gS">特別な光景「${SCENES[sc].name}」</span>　` : '';
      lab.innerHTML = `${known ? t.rt.def.name : '？？？'}<small>${tag}${sub}</small>`;
    } else {
      const ml = this.markLabel();
      if (ml) {
        ret.classList.remove('idle');
        ret.classList.add('lock');
        ret.classList.remove('far');
        $('btn-shutter').classList.add('ready');
        lab.innerHTML = ml.html;
      } else lab.textContent = '';
    }
    this.updateToasts(dt);
  }

  private updateToasts(dt: number): void {
    this.updateMapFound(dt);
    if (this.toastCur) {
      if (this.toastCur.held) {
        // F4-6：上の列に空きが出たら表示を始める（表示時間はそれから数える）
        this.topLane?.layout();
        if (!this.topLane?.isHeld($('toast'))) {
          this.toastCur.held = false;
          this.toastCur.shown = 0;
        }
      } else {
        this.toastCur.shown += dt;
        // 1 件は最低 TOPLANE.toastMin だけ出す（指定が長いときは指定どおり）
        if (this.toastCur.shown >= Math.max(this.toastCur.dur, TOPLANE.toastMin)) this.advanceToast();
      }
    }
    if (this.discoverTimer > 0) {
      this.discoverTimer -= dt;
      if (this.discoverTimer <= 0) $('discover').classList.add('hidden');
    }
    // (142)：危険の警告（warn／danger のトースト）が出ている間と、チュートリアルの誘導（#coach）の
    // 表示中は、小型吹き出しを中断して座を譲る。終わったら中断していた吹き出しを出し直す
    this.talk.setMiniHold((!!this.toastCur && this.toastCur.kind !== '') || this.tut.step >= 0); // 水上のあいだは小型吹き出しを保留（水上の表示と重ならないように）
  }

  private tick(): void {
    const rawDt = this.clock.getDelta();
    this.watchScreen();
    this.syncBgm();
    let dt = Math.min(rawDt, 0.05);
    this.rawDt = dt; this.shakeClock += dt;
    if (this.freezeT > 0) { this.freezeT -= rawDt; dt = 0; }
    this.frame++;
    if (this.frame <= 6) ((window as unknown as Record<string, Record<string, number>>).__BOOT_MS__)['f' + this.frame] = Math.round(rawDt * 1000);
    // adaptive resolution
    this.frameAvg = lerp(this.frameAvg, rawDt * 1000, 0.05);
    if (this.frame % RENDER.checkFrames === 0) this.adaptResolution();
    if (!this.paused) this.time += dt;

    if (this.state === 'start' || this.state === 'title' || this.state === 'result' || (this.state === 'dex' && this.stateBeforeDex === 'title')) {
      this.titleT += dt;
      this.titleCamera(this.titleT);
    } else if (this.state === 'diving' && !this.paused) {
      if (this.ascent) this.updateAscent(Math.min(rawDt, 0.12)); // 演出は実時間に近づける（低フレームレートでも ASCENT.sec 秒前後）
      else if (this.spotZoom) this.updateSpotZoom(Math.min(rawDt, 0.12)); // (116改)：ズームインも実時間に近づける
      else if (this.questCut) this.updateQuestCut(Math.min(rawDt, 0.12)); // (125)：依頼の現場に入ったときの短い停止も実時間に近づける
      else this.updateDiver(dt);
    }
    // F3-6 (65)：ボートで向かう演出の間は、後ろの 3D の画面（不透明な海図で隠れている）を更新も描画もしない（走りが固まらないように）
    if (this.traveling && this.state !== 'diving') { this.updateToasts(rawDt); return; }
    const cp = this.camera.position;
    // 結果画面のあいだは、裏で次のホームの地形を 1 フレーム RESULT_TERRAIN_MS ミリ秒ずつ作る（画面は止まった紙面なので少し多めに）
    if (this.state === 'result') this.terrain.update(cp.x, cp.z, this.terrain.radius, 99, RESULT_TERRAIN_MS);
    else this.terrain.update(cp.x, cp.z, this.terrain.radius, this.state === 'diving' ? 1 : 2);
    this.volumes.update(cp.x, cp.z, this.state === 'diving' ? 1 : 2);
    if (this.frame % 20 === 0) this.streamAreas();
    this.labAreas?.update(this.time, dt, this.camera);
    // プロローグの説明中も生き物は動かす（説明を読み終えた瞬間に周りの様子が変わらないように）
    if (!this.paused || this.state === 'title' || !$('prologue').classList.contains('hidden')) {
      this.creatures.lightOn = this.env.lightOn;
      this.updateImpaled(dt);
      this.creatures.setCarrying(this.carryAggroOn());
      this.creatures.focus = this.state === 'diving' ? this.target?.agent ?? null : null;
      this.creatures.update(dt, cp, this.vel, this.camera.getWorldDirection(this.tmpDir));
    }
    if (this.state === 'diving' && !this.paused) this.updateBaitVisual(dt);
    this.flora.update(cp, this.time);
    this.env.update(dt, this.camera, this.renderer, this.time);
    if (this.labWater) {
      const e = this.env, depthNow = Math.max(0, -cp.y);
      const moon = e.night * Math.exp(-depthNow / NIGHTLIGHT.moonDepth) * (1 - e.shade);
      this.labWater.update(dt, this.time, cp, (x, z) => { const zone = zoneAt(x, z), a = areaAt(x, z); return { zone, env: (a && a.w > 0.3 ? a.place.env : undefined) ?? AREA_ENV[zone] }; }, areaHeightRevision, e.sun, e.hemi, {
        darkness: e.darkness, night: e.night, weatherLight: e.weatherLight,
        moonSun: NIGHTLIGHT.moonSun * moon * e.weatherLight,
        moonAmb: NIGHTLIGHT.amb * e.night * Math.exp(-depthNow / NIGHTLIGHT.ambDepth) * (1 - e.shade) * (0.6 + 0.4 * e.weatherLight),
      });
    }
    this.updateBlood(dt);
    this.waterfall.update(dt, this.camera, this.time);
    // image-based fill only adds sheen near the surface; it must not flatten the sun/shade contrast
    this.scene.environmentIntensity = (0.22 * Math.exp(Math.min(0, this.camera.position.y) / 25) + 0.01) * (1 - this.env.darkness * 0.95);
    if (this.state === 'diving' && !this.paused && !this.ascent && !this.spotZoom && !this.questCut) this.updateHud(dt);
    else this.updateToasts(rawDt);

    // ambience
    const reefNear = ['reef', 'rocky', 'lagoon'].includes(zoneAt(cp.x, cp.z)) ? clamp(1 - -cp.y / 40, 0, 1) * 0.25 : 0;
    // whale song fades with the square of the distance falloff (Phase 10): a linear fade still
    // reads as loud halfway across the 160 m range, the square puts 80 m at a quarter volume
    const whaleLin = clamp(1 - this.creatures.nearestOf('humpback', cp) / 160, 0, 1);
    const whale = whaleLin * whaleLin;
    const deep = clamp((-cp.y - 120) / 150, 0, 1);
    this.audio.update(dt, { diving: this.state === 'diving' && !this.paused, depth: -cp.y, reef: this.state === 'diving' ? reefNear : reefNear * 0.4, whale, deep, air: this.air });

    // ダイブログが画面を覆っている間は海がほぼ見えないので、間引いて描く（潜水の準備を先に進める）。全部止めないのは、テクスチャの転送などを暗転中に済ませるため
    if (!this.diveLog.playing || ++this.coveredTick % LOAD.coveredRenderEvery === 0) {
      this.diag.beforeRender();
      if (this.labWater) this.labWater.render(this.scene, this.camera); else this.renderer.render(this.scene, this.camera);
      this.diag.afterRender(this.creatures);
    }
    if (this.captureReq !== undefined) {
      const t = this.captureReq;
      this.captureReq = undefined;
      this.takePhoto(t);
    }
    this.publishDiagnostics();
  }

  // ------------------------------------------------------------------ test hooks
  private publishDiagnostics(): void {
    if (this.frame % 10 !== 0) return;
    const info = this.renderer.info;
    const c = this.renderer.domElement;
    (window as unknown as Record<string, unknown>).__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      elapsed: this.time,
      state: this.state,
      score: this.foundCount,
      targetScore: DEX_SPECIES.length,
      complete: this.foundCount >= DEX_SPECIES.length,
      air: this.air,
      depth: -this.camera.position.y,
      target: this.target ? { id: this.target.rt.def.id, inRange: this.target.inRange, dist: this.target.dist } : null,
      pending: [...this.pending.keys()],
      player: { position: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z }, speed: this.vel.length() },
      renderer: { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0 },
      creatures: { ...this.creatures.stats(), ...this.creatures.lodCounts() },
      diag: this.diag.values(this.creatures),
      flora: this.flora.instanceCount,
      frameMs: this.frameAvg,
      canvas: { clientWidth: c.clientWidth, clientHeight: c.clientHeight, width: c.width, height: c.height, dpr: this.renderer.getPixelRatio() },
    };
  }

  private installHooks(): void {
    const places: Record<string, { x: number; y: number; z: number; yaw: number; pitch: number; light?: boolean }> = {
      lagoon: { x: 22, y: -3.2, z: 64, yaw: Math.PI * 0.85, pitch: -0.2 },
      reef: { x: -30, y: -6.5, z: 230, yaw: Math.PI, pitch: -0.25 },
      reefdown: { x: -24, y: -5.5, z: 236, yaw: Math.PI * 0.8, pitch: -0.75 },
      rocky: { x: 118, y: -9, z: 232, yaw: Math.PI, pitch: -0.1 },
      wall: { x: 0, y: -16, z: 330, yaw: Math.PI, pitch: -0.45 },
      wreck: { x: WRECK.x - 12, y: -32, z: WRECK.z - 22, yaw: Math.PI * 0.85, pitch: -0.3 },
      offshore: { x: 0, y: -12, z: 520, yaw: Math.PI, pitch: 0.05 },
      cold: { x: -300, y: -7, z: 170, yaw: Math.PI * 0.9, pitch: -0.2 },
      ruins: { x: -330, y: -12, z: 445, yaw: Math.PI, pitch: -0.15 },
      bluehole: { x: BLUEHOLE.x, y: -9, z: BLUEHOLE.z - 55, yaw: Math.PI, pitch: -0.45 },
      cave: { x: -326, y: -20, z: 856, yaw: Math.PI * 0.82, pitch: -0.05 },
      kelp: { x: 330, y: -8, z: 150, yaw: Math.PI, pitch: 0.1 },
      surface: { x: 0, y: -4, z: 480, yaw: Math.PI, pitch: 0.75 },
      deep: { x: VENT.x - 14, y: heightAt(VENT.x - 14, VENT.z - 22) + 6, z: VENT.z - 22, yaw: Math.PI * 0.8, pitch: -0.15, light: true },
    };
    (window as unknown as Record<string, unknown>).__THREE_GAME_TEST_HOOKS__ = {
      start: (mode: 'continue' | 'new') => { if (this.state === 'start') this.startGame(mode); },
      startAt: (id: string) => { const dp = DIVE_POINTS.find((d) => d.id === id); if (dp) this.startDive(dp); },
      bgmInfo: () => ({ mode: this.bgm.mode, id: this.bgm.playingId, ready: this.bgm.ready, hold: this.bgmHold }),
      startState: () => ({ state: this.state, hasSave: this.hasPlayedSave() }),
      game: this,
      /** F3-9：腕前の判定（残り秒 → top/good/ok） */
      fuguGrade: (left: number) => fuguGradeOf(left),
      /** F4 追修正 (101)：合計点（学科の正解数・実技の正しい部位数・残り秒） */
      fuguScore: (q: number, p: number, left: number, finished = true) => fuguScore(q, p, left, finished),
      /** F4 追修正 (102)：トラフグ 1kg の市場価格（免許あり・腕前指定） */
      fuguMarket: (grade?: 'top' | 'good' | 'ok') => marketPrice(SPECIES_BY_ID.get('torafugu') ?? [...SPECIES_BY_ID.values()].find((d) => /トラフグ/.test(d.name))!, 1, true, grade),
      /** PR-2：立体区画の検査。(x,y,z) の距離場と上から見た床、当たり判定を 1 回かけた位置（区画の外なら handled=false） */
      volumeAt: (x: number, y: number, z: number) => { const pa = patchAt(x, z); return pa ? { id: pa.id, sdf: pa.sdf(x, y, z), top: pa.top(x, z) } : null; },
      volumeResolve: (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z), vv = new THREE.Vector3(); const handled = resolveVolume(v, vv); return { handled, x: v.x, y: v.y, z: v.z }; },
      volumeTiles: () => this.volumes.group.children.length,
      /** Phase 9: seabed / land height at (x, z) and its zone */
      heightAt: (x: number, z: number) => heightAt(x, z),
      /** 修正バッチ2 F2: 足元の高さ（岩・サンゴ頭の上面を含む） */
      surfaceAt: (x: number, z: number) => surfaceAt(x, z),
      zoneAt: (x: number, z: number) => zoneAt(x, z),
      /** F6：ゲートの重み（'cold' | 'bluehole' | 'cave'）と、その地点が海図のないゲートの内側か */
      gateWeight: (a: 'cold' | 'bluehole' | 'cave', x: number, z: number) => gateWeight(a, x, z),
      gateBlocked: (x: number, z: number) => this.gateBlocked(x, z),
      riverDist: (x: number, z: number) => { const r = riverDist(x, z); return { d: r.d, w: r.w }; },
      /** Phase 9 S1: the estuary's water table (zone base + salt-wedge layers) */
      estuaryWater: () => ({ base: ZONE_WATER.estuary, wedge: ESTUARY_WEDGE }),
      /** Phase 9 S1: water flow (m/s) at (x, z) */
      flowAt: (x: number, z: number, y?: number) => { const o = { x: 0, z: 0 }; flowAt(x, z, o, y); return o; },
      /** Phase 9 S2: the river's water table, the camera's river position / foam, the waterfall, the last air multiplier from flow */
      riverWater: () => ({ table: RIVER_WATER, zone: ZONE_WATER.river, t: this.env.riverT, foam: this.env.foamK, fall: WATERFALL, flowAir: this.flowAir, shore: (x: number, z: number) => this.shoreText(x, z) }),
      /** Phase 9 S3: number of points in a Homes list (estChannel, estFlat, mangrove, reed, riverLow, riverRiffle, riverPool, riverUp, riverStones, riverSand), the points themselves, and the scenery's instance counts */
      homesCount: (name: string) => ((this.flora.homes as unknown as Record<string, unknown[] | undefined>)[name] ?? []).length,
      homesList: (name: string) => ((this.flora.homes as unknown as Record<string, THREE.Vector3[] | undefined>)[name] ?? []).map((v) => [v.x, v.y, v.z]),
      offerMission: () => { this.missions.forceOffer = true; },
      /** Phase 3: photo spots with their focus points */
      spots: () => SPOTS.map((sp) => { const f = spotFocus(sp); return { id: sp.id, x: f.x, y: f.y, z: f.z, cx: sp.x, cz: sp.z, point: sp.point, r: sp.r ?? SPOT.r, when: sp.when ?? null, open: this.spotNow(sp) }; }),
      /** F4-103：場所が決まっている光景（SCENE_AT）の中心と円 */
      /** (116改)：ズームインの状態と、このダイブで出した対象 */
      spotZoom: () => (this.spotZoom ? { key: this.spotZoom.key, t: +this.spotZoom.t.toFixed(2) } : null),
      zoomShown: () => [...this.zoomShown],
      /** (124)：掲示板の台本（話者・文・指す先） */
      boardLines: () => boardLines().map((l) => ({ who: l.who, text: l.text, target: l.target ?? null })),
      /** (125)：依頼の短い停止の状態・出した依頼・実行中の依頼 */
      questCut: () => (this.questCut ? { t: +this.questCut.t.toFixed(2), sec: this.questCut.sec } : null),
      questCutFor: () => this.questCutFor,
      activeQuestId: () => this.activeQuest,
      markLabel: () => this.markLabel()?.html ?? null,
      sceneFixed: () => Object.entries(SCENE_AT).map(([id, c]) => ({ id, x: c!.x, z: c!.z, r: c!.r })),
      startMission: (k: 'urchin' | 'trash' | 'photo' | 'lost' | 'treasure' | 'rescue' | 'survey' | 'tag') => { this.missions.force = k; },
      /** F7：ウニ漁の状態（群れの中心・各ウニの位置と種類・取った印・報酬・夜か・持ち替え状態）。(136)：制限時間を復活したので time は残り秒（なければ null）。tutStep／tutIdx はウニ漁チュートリアルの状態 */
      urchinInfo: () => {
        const m = this.missions as unknown as { items: THREE.Vector3[]; taken: boolean[]; itemType: number[] };
        const a = this.missions.active;
        return a?.kind === 'urchin' ? {
          clusters: this.missions.clusters, reward: a.reward, need: a.need, got: a.got, time: a.t ?? null, loan: this.urchinLoan, tool: this.tool,
          tutStep: this.uTut.step, tutIdx: this.missions.tutIdx, tutDone: !!this.save.urchinTut,
          pryIdx: this.pryIdx, pryWild: this.pryWild ? this.pryWild.rt.def.id : null, btnToolHidden: this.toolBtnHidden, glow: this.missions.glowNow(), clear: this.lastClear, onScreen: this.urchinOnScreen(), onScreen15: this.urchinOnScreen(15), items: m.items.map((v, i) => ({ x: v.x, y: v.y, z: v.z, type: m.itemType[i], taken: m.taken[i] })),
        } : null;
      },
      /** F7：ウニ漁の最中に、カメラの正面 d m・高さそのままの位置へ（ウニの真上ではなく手前）移動して向きをウニに向ける */
      faceUrchin: (i: number, back = 1.2) => {
        const m = this.missions as unknown as { items: THREE.Vector3[] };
        const u = m.items[i];
        this.camera.position.set(u.x, u.y + 0.45, u.z + back);
        this.yaw = 0;
        this.pitch = -0.3;
        return true;
      },
      /** F3-7：図鑑のウニ（def.urchin つき）の個体の一覧。ウニ漁の円の中心に近い順（円がなければ潜った位置から） */
      wildUrchins: () => {
        const ar = this.missions.active?.area, c0 = ar ?? { x: this.camera.position.x, z: this.camera.position.z, r: 18 };
        const out: { id: string; k: number; x: number; y: number; z: number; taken: boolean; absent: boolean; d: number; inside: boolean }[] = [];
        for (const rt of this.creatures.list) {
          if (!rt.def.urchin) continue;
          rt.agents.forEach((a, k) => { const d = Math.hypot(a.p.x - c0.x, a.p.z - c0.z); out.push({ id: rt.def.id, k, x: a.p.x, y: a.p.y, z: a.p.z, taken: !!a.taken, absent: !!rt.groups[a.g].absent, d, inside: d <= c0.r }); });
        }
        return out.sort((a, b) => a.d - b.d);
      },
      /** F3-7：図鑑のウニの個体 (id, k) の 1.0m 手前（z 側）に立って向く。ウニ漁の円の外に出ないよう、呼ぶ側で円の中の個体を選ぶ */
      faceWild: (id: string, k: number, back = 1.0) => {
        const a = this.creatures.list.find((r) => r.def.id === id)?.agents[k];
        if (!a) return false;
        this.camera.position.set(a.p.x, a.p.y + 0.45, a.p.z + back);
        this.yaw = 0;
        this.pitch = -0.3;
        return true;
      },
      press: (n: string) => this.input.press(n),
      /** F7：ボートで向かう演出の 1 コマを描いて見せる（スクリーンショット用）。e は進み具合 0〜1 */
      travelPreview: (id: string, e: number) => {
        const dp = DIVE_POINTS.find((d) => d.id === id) ?? DIVE_POINTS[1];
        $('travel').classList.remove('hidden');
        $('travel').style.opacity = '1';
        $('tv-name').textContent = dp.name;
        $('tv-depth').textContent = `水深 ${Math.max(1, Math.round(-heightAt(dp.x, dp.z)))}m`;
        $('tv-name').parentElement!.classList.add('show');
        const map = this.ensureMinimap(), route = routeFor(dp.id, dp), cv = $<HTMLCanvasElement>('tv-canvas');
        map.drawRouteFrame(cv, map.buildRouteScene(cv, route, '港'), route, e, 0);
        return true;
      },
      /** F3-6：行き先 id の航路（港から）の折れ線と、1m 刻みで陸（heightAt > -0.5）に掛かる点の数 */
      routeInfo: (id: string) => {
        const dp = DIVE_POINTS.find((d) => d.id === id)!;
        const route = routeFor(dp.id, dp);
        let land = 0, n = 0;
        for (let d = 0; d <= route.len; d += 1) { const p = route.pos(d / route.len); n++; if (heightAt(p.x, p.z) > -0.5) land++; }
        return { pts: route.pts, len: route.len, land, n };
      },
      travelPreviewOff: () => { $('travel').classList.add('hidden'); },
      /** F7：掲示板のウニ漁を、いまの位置の 8m 前で始める（報酬は掲示板の値） */
      beginUrchin: (reward: number) => { const at = this.camera.position.clone().addScaledVector(new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 6); at.y = heightAt(at.x, at.z); this.missions.begin('urchin', this.missionCtx(), at, undefined, reward); return true; },
      missionReset: () => this.missions.reset(),
      scenesInfo: () => ({ active: this.scenes.active.size, marks: this.sceneMarks().length }),
      me: () => ({ x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z }),
      setToolHook: (t: 'camera' | 'spear') => this.setTool(t),
      /** F7：ウニ漁を終えて店に戻る（ok=達成扱い） */
      finishUrchin: (ok = true) => { if (this.quick) { this.quick.ok = ok; this.quick.done = true; this.endDive('surface'); } },
      /** F7：演出の状態（夜明け・移動）と、ボートの位置 */
      transit: () => ({ dawning: this.dawning, traveling: this.traveling, boatAt: this.boatAt, morningDue: this.morningDue, diveNight: this.diveNight, state: this.state }),
      currents: () => this.currents,
      /** Phase 5: treasure chests (id, position, opened) */
      /** Phase 9 S6: chart candidates of a found box, the kitchen's order pool, a board request from a seeded generator */
      chartCandidates: () => this.chartCandidates().map((d) => d.id),
      orderPool: () => (this.kitchen as unknown as { pool: (l: number) => { zone: string; name: string }[] }).pool(99).map((d) => ({ zone: d.zone, name: d.name })),
      makeQuest: (known: string[], seed: number) => {
        let st = seed >>> 0; // mulberry32
        const q = makeQuest(new Set(known), () => { st = (st + 0x6d2b79f5) >>> 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
        return q ? { kind: q.kind, zone: q.zone, x: q.x, z: q.z, title: q.title } : null;
      },
      chests: () => this.chests.list(),
      openChest: (id: string) => { this.openChest(id); },
      goChest: (id: string) => {
        const c = this.chests.list().find((x) => x.id === id);
        if (!c) return null;
        this.camera.position.set(c.x + 1.2, c.y + 0.7, c.z);
        this.terrain.prime(c.x, c.z, 80);
        return c;
      },
      currentF: () => this.currentF,
      /** 写真風の魚：読み込みの状態と保持しているテクスチャ容量（確認用） */
      photoStats: () => photoStats(),
      /** 測定用：直近のダイブ開始の先読みの結果（待った ms・そろったか・必要な種数・そろった種数） */
      preloadInfo: () => this.creatures.preloadInfo,
      /** 測定用：その種の写真風の画像が読み込み済みか（lo / hi）と、目録の id */
      photoAssets: (id: string) => { const a = photoAssets(id); return a ? { hi: !!a.hi } : null; },
      photoIdOf: (id: string) => photoIdOf(id),
      /** LOD のしきい値そのもの（実行中に書き換えて測れる。測定用） */
      lod: LOD,
      showcase: (id: string, dist = 2, side = 1) => {
        const cam = this.camera;
        cam.updateMatrixWorld();
        const f = new THREE.Vector3();
        cam.getWorldDirection(f);
        const pos = cam.position.clone().addScaledVector(f, dist);
        const rt = this.creatures.list.find((r) => r.def.id === id);
        if (rt) rt.active = true;
        this.creatures.pin = { id, p: pos, yaw: Math.atan2(f.x, f.z) + (side * Math.PI) / 2 };
        return !!rt;
      },
      /**
       * M-0：種 id の個体を 1 頭、開けた水中に固定し（向きは +z）、カメラをその周りに回して見る（撮影用）。
       * az：個体の右側から見る向きを 0 とした方位（度。90＝正面、180＝左側、−90＝後ろ）。el：カメラの仰角（度。+ で上から見下ろす）。
       * dist：個体の中心までの距離（m）。個体の位置は最初の呼び出しの「カメラの 8m 前」に固定（`fresh` で置き直し）。
       */
      showcaseView: (id: string, az = 0, el = 0, dist = 3, fresh = false, aimEye = false) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        if (!rt) return false;
        rt.active = true;
        const cam = this.camera;
        if (fresh || !this.showAnchor) {
          cam.updateMatrixWorld();
          const f = new THREE.Vector3();
          cam.getWorldDirection(f);
          this.showAnchor = cam.position.clone().addScaledVector(f, 8);
        }
        const P = this.showAnchor;
        // MF-E：aimEye＝カメラの向き先を「目の中心」にする（目の頂点＝aFin 2 の x>0 側の重心。個体の向きは +z 固定）
        let T = P;
        if (aimEye && rt.mesh) {
          const pos = rt.mesh.geometry.getAttribute('position'), fin = rt.mesh.geometry.getAttribute('aFin');
          const c = new THREE.Vector3(); let n = 0;
          for (const side of [1, 0]) {
            for (let i = 0; i < pos.count; i++) if (fin.getX(i) >= 1.5 && (side ? pos.getX(i) > 0 : true)) { c.x += pos.getX(i); c.y += pos.getY(i); c.z += pos.getZ(i); n++; }
            if (n) break;
          }
          if (n) T = P.clone().add(c.multiplyScalar((rt.agents[0]?.s ?? 1) / n));
        }
        const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
        const off = new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).multiplyScalar(dist);
        cam.position.copy(T).add(off);
        const d = T.clone().sub(cam.position);
        this.yaw = Math.abs(el) >= 89 ? Math.PI : Math.atan2(-d.x, -d.z); // 真上・真下からは頭が画面の上になる向き
        this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
        cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
        cam.updateMatrixWorld();
        this.creatures.pin = { id, p: P.clone(), yaw: 0 };
        this.creatures.update(0, cam.position, this.vel, cam.getWorldDirection(this.tmpDir));
        this.paused = true;
        return true;
      },
      /** M-0：撮影用に HUD を隠す／戻す */
      hudVisible: (v: boolean) => { $('hud').classList.toggle('hidden', !v); },
      /** MF-E：撮影用に太陽の向きを決める（仰角 elDeg・方位 azDeg）。目の映り込みの確認用 */
      setSunDir: (elDeg: number, azDeg = 0) => {
        const e = (elDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180;
        UW.uSunDir.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
      },
      seed: () => undefined,
      setState: (name: string) => {
        if (name === 'title') {
          this.toTitle();
          return { state: name };
        }
        if (name === 'dex') {
          this.openDex();
          return { state: name };
        }
        const pl = places[name];
        if (!pl) throw new Error('unknown state ' + name);
        if (this.state !== 'diving' || (name === 'deep') !== this.ads) {
          this.state = 'title';
          this.startDive(DIVE_POINTS.find((d) => d.id === (name === 'deep' ? 'deep' : 'reef')) ?? DIVE_POINTS[1], false, false, true);
          return new Promise((res) => window.setTimeout(() => res(this.applyPlace(pl, name)), 900));
        }
        return this.applyPlace(pl, name);
      },
      setPausedForScreenshot: (p: boolean) => {
        this.paused = p;
      },
      setReducedMotion: (v: boolean) => {
        this.reducedMotion = v;
      },
      hideDebugUi: () => undefined,
      look: (yaw: number, pitch: number) => {
        this.yaw = yaw;
        this.pitch = pitch;
      },
      divePoint: (id: string) => DIVE_POINTS.find((d) => d.id === id),
      teleport: (x: number, y: number, z: number) => {
        this.camera.position.set(x, y, z);
        this.terrain.prime(x, z, 80);
      },
      findSpecies: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        const a = rt?.agents[0];
        if (!a) return null;
        const f = new THREE.Vector3(0, 0, 1).applyQuaternion(a.q);
        return { x: a.p.x, y: a.p.y, z: a.p.z, fx: f.x, fz: f.z, s: a.s };
      },
      triReport: () => {
        const out: Record<string, number> = {};
        this.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.visible) return;
          let vis = true;
          o.traverseAncestors((a) => { if (!a.visible) vis = false; });
          if (!vis) return;
          const g = m.geometry;
          const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
          const n = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1;
          const key = (m.material as THREE.Material & { customProgramCacheKey?: () => string }).customProgramCacheKey?.() ?? m.name ?? 'mesh';
          out[key] = (out[key] ?? 0) + tris * n;
        });
        return out;
      },
      portrait: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        if (!rt || !rt.agents.length) return false;
        const a = rt.agents[0];
        this.paused = false;
        const s = rt.def.size;
        const d = Math.max(0.35, s * 1.6);
        // side view: camera to the fish's right
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(a.q);
        const cx = a.p.x + right.x * d, cy = a.p.y + s * 0.15, cz = a.p.z + right.z * d;
        this.camera.position.set(cx, cy, cz);
        this.terrain.prime(cx, cz, 40);
        const dx = a.p.x - cx, dy = a.p.y - cy, dz = a.p.z - cz;
        this.yaw = Math.atan2(-dx, -dz);
        this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
        this.camera.updateMatrixWorld();
        this.creatures.update(0, this.camera.position, this.vel, this.camera.getWorldDirection(this.tmpDir));
        this.paused = true;
        return true;
      },
      aimAt: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        const a = rt?.agents[0];
        if (!a) return false;
        const c = this.camera.position;
        const dx = a.p.x - c.x, dy = a.p.y - c.y, dz = a.p.z - c.z;
        this.yaw = Math.atan2(-dx, -dz);
        this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        return true;
      },
      shadowInfo: () => {
        const sh = this.env.sun.shadow;
        return { map: !!sh.map, size: sh.mapSize.x, int: sh.intensity, en: this.renderer.shadowMap.enabled, pos: this.env.sun.position.toArray().map((v) => Math.round(v)), tgt: this.env.sun.target.position.toArray().map((v) => Math.round(v)), sunI: this.env.sun.intensity, hemi: this.env.hemi.intensity };
      },
      probe: (id: string, dist: number) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        const a = rt?.agents[0];
        if (!a) return null;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(a.q);
        this.camera.position.set(a.p.x + right.x * dist, a.p.y + 0.05, a.p.z + right.z * dist);
        this.yaw = Math.atan2(right.x, right.z);
        this.pitch = 0;
        this.camera.rotation.set(0, this.yaw, 0, 'YXZ');
        this.camera.updateMatrixWorld();
        this.creatures.update(0, this.camera.position, this.vel, this.camera.getWorldDirection(this.tmpDir));
        const d = Math.max(0, -this.camera.position.y);
        const clear = (0.83 / this.env.fog.density);
        const t = this.creatures.findTarget(this.camera, { clear, dark: d > 140, lightOn: this.env.lightOn, cropX: 0.6, cropY: 0.8 });
        this.paused = true;
        return t ? { id: t.rt.def.id, reason: t.reason, frac: +t.frac.toFixed(3), dist: +t.dist.toFixed(1), clear: +clear.toFixed(1) } : null;
      },
      /** (123) P-0：撮影の判定（findTarget の結果）から点数・評価・値段を出す（前後比較プローブ用。ゲームの動作は変えない） */
      evalShot: (t: Parameters<typeof evaluateShot>[0], clear: number, depth: number) => {
        const ev = evaluateShot(t, clear, depth, false, false);
        return { score: ev.score, grade: ev.grade.g, value: ev.value, parts: ev.parts };
      },
      collisionTest: (i: number) => {
        // drop the diver onto a coral head; the solver must push it out within a few frames
        const top = this.flora.homes.coralTops[i % this.flora.homes.coralTops.length];
        this.camera.position.set(top.x, top.y - 0.3, top.z);
        this.vel.set(0, -1, 0);
        return { colliders: colliderCount(), insideBefore: insideAny(this.camera.position, 0.4) };
      },
      insideNow: () => insideAny(this.camera.position, 0.4),
      aimAndShoot: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        const a = rt?.agents[0];
        if (!a) return false;
        const c = this.camera.position;
        const dx = a.p.x - c.x, dy = a.p.y - c.y, dz = a.p.z - c.z;
        this.yaw = Math.atan2(-dx, -dz);
        this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        this.input.press('shutter');
        return true;
      },
      targetDebug: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        const a = rt?.agents[0];
        if (!a) return null;
        this.camera.updateMatrixWorld();
        const v = a.p.clone().project(this.camera);
        const src = this.renderer.domElement;
        return { ndc: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)], w: src.width, h: src.height, yaw: this.yaw, pitch: this.pitch, t: this.target ? this.target.reason : null, paused: this.paused, active: rt!.active };
      },
      drawStats: () => {
        let creatures = 0, flora = 0, terrain = 0, other = 0, casters = 0;
        this.scene.traverseVisible((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh && !(o as THREE.Points).isPoints) return;
          if ((m as unknown as THREE.InstancedMesh).isInstancedMesh && (m as unknown as THREE.InstancedMesh).count === 0) return;
          if (m.castShadow) casters++;
          let p: THREE.Object3D | null = o;
          while (p && p !== this.creatures.group && p !== this.flora.group && p !== this.terrain.group) p = p.parent;
          if (p === this.creatures.group) creatures++; else if (p === this.flora.group) flora++; else if (p === this.terrain.group) terrain++; else other++;
        });
        return { creatures, flora, terrain, other, casters };
      },
      nearFish: (r = 25) => {
        const c = this.camera.position;
        const out: Record<string, number> = {};
        for (const rt of this.creatures.list) for (const a of rt.agents) if (a.p.distanceTo(c) < r) out[rt.def.id] = (out[rt.def.id] ?? 0) + 1;
        return out;
      },
      unlockAll: () => {
        for (const s of SPECIES.slice(0, 40)) this.save.found[s.id] = this.save.found[s.id] ?? { photo: '', depth: 0, t: 0 };
      },
      /** 生き物の居場所の点（洞窟の確認用）。名前は Homes の欄 */
      homePoints: (k: 'caveSpots') => this.flora.homes[k].map((p) => [Math.round(p.x), Math.round(p.y), Math.round(p.z)]),
      /** 点 (x, z) から R m 以内にいる生き物の数（いない・取られたものは除く）。洞窟の出口の魚の確認用 */
      agentsNear: (x: number, z: number, R = 30) => {
        let n = 0;
        for (const rt of this.creatures.list) for (const a of rt.agents) if (!rt.groups[a.g].absent && !a.taken && Math.hypot(a.p.x - x, a.p.z - z) < R) n++;
        return n;
      },
      /** Phase 4: distribution metrics around the diver (cf. PHASE4-DESIGN §0) */
      spreadStats: (R = 40) => {
        const c = this.camera.position;
        const corals = [...this.flora.homes.coralTops, ...this.flora.homes.coralAll].filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < R);
        const agents: { x: number; y: number; z: number; id: string; swim: boolean }[] = [];
        for (const rt of this.creatures.list) {
          const swim = rt.def.kind === 'fish' || rt.def.kind === 'ray' || rt.def.kind === 'squid' || rt.def.kind === 'turtle';
          for (const a of rt.agents) if (!rt.groups[a.g].absent && !a.taken) agents.push({ x: a.p.x, y: a.p.y, z: a.p.z, id: rt.def.id, swim });
        }
        let empty = 0;
        for (const p of corals) {
          let has = false;
          for (const a of agents) { if (Math.abs(a.x - p.x) < 2.5 && Math.abs(a.z - p.z) < 2.5 && Math.abs(a.y - p.y) < 2.5) { has = true; break; } }
          if (!has) empty++;
        }
        const cells = new Map<string, Set<string>>();
        for (const a of agents) {
          if (!a.swim || Math.hypot(a.x - c.x, a.z - c.z) > R) continue;
          const k = Math.floor(a.x / 5) + ',' + Math.floor(a.z / 5);
          let s = cells.get(k);
          if (!s) cells.set(k, (s = new Set()));
          s.add(a.id);
        }
        let cells4 = 0, maxSp = 0;
        for (const s of cells.values()) { if (s.size >= 4) cells4++; maxSp = Math.max(maxSp, s.size); }
        return { corals: corals.length, emptyPct: corals.length ? Math.round((empty / corals.length) * 100) : 0, cells4plus: cells4, cells: cells.size, maxSpecies: maxSp };
      },
      /** Phase 4: how tightly fish near the diver bunch up (max neighbours within 1.5 m) */
      clump: (r = 8) => {
        const c = this.camera.position;
        const near: THREE.Vector3[] = [];
        for (const rt of this.creatures.list) for (const a of rt.agents) if (!rt.groups[a.g].absent && a.p.distanceTo(c) < r) near.push(a.p);
        let max = 0;
        for (const p of near) { let n = 0; for (const q of near) if (p.distanceTo(q) < 1.5) n++; max = Math.max(max, n); }
        return { fish: near.length, maxClump: max };
      },
      curiousState: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        if (!rt) return null;
        return rt.groups.map((g) => ({ cur: g.cur ?? 0, curT: Math.round((g.curT ?? 0) * 10) / 10, absent: !!g.absent }));
      },
      /** Phase 10: the cutting motion's state (progress, ropes snapped, net opacity) */
      cutFx: () => this.missions.cutFx(),
      curiousConsts: () => ({ ...CURIOUS }),
      approachConsts: () => ({ ...APPROACH }),
      callCurious: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        if (!rt) return false;
        const g = rt.groups[0];
        const c = this.camera.position;
        g.absent = false; g.cur = 0; g.curT = 0;
        g.c.set(c.x + 12, c.y - 1, c.z); g.t.copy(g.c); g.home.copy(g.c);
        for (const a of rt.agents) if (a.g === 0) a.p.copy(g.c).add(a.off);
        return true;
      },
      giveBait: (n = 3) => {
        this.save.bait = { krill: n, chunk: n, weed: n };
        this.writeSave();
        this.refreshBaitUi();
      },
      dropBait: (kind: string) => {
        this.baitKind = kind as BaitId;
        this.scatterBait();
        return this.creatures.baitInfo();
      },
      baitInfo: () => this.creatures.baitInfo(),
      /** Fix batch 1 (P4-1): the diet the bait system infers for a species id */
      /** Phase 9 S4: what happens if this species is speared (protected / poison / category) */
      /** F3-1：図鑑の全種の id（図鑑の数のプローブ用） */
      /** 出現数の上限の確認用：いま（潜水開始時の抽選で）いることになっている種の id とレア度とエリア */
      presentSpecies: () => this.creatures.list.filter((rt) => rt.groups.some((g) => !g.absent)).map((rt) => ({ id: rt.def.id, rarity: rt.def.rarity, zone: String(rt.def.zone) })),
      /** エア切れの暗転の確認用 */
      setAir: (n: number) => { this.air = n; },
      airOutInfo: () => ({ blackingOut: this.blackingOut, t: this.blackT, r: $('airout').style.getPropertyValue('--r'), on: $('airout').classList.contains('on'), talk: this.airOutTalk, state: this.state }),
      speciesIds: () => DEX_SPECIES.map((x) => x.id),
      edible: (id: string) => { const d = SPECIES_BY_ID.get(id); return d ? edibleInfo(d) : undefined; },
      dietOf: (id: string) => { const d = SPECIES_BY_ID.get(id); return d ? dietOf(d) : undefined; },
      placeOcto: (id: string) => {
        const rt = this.creatures.list.find((r) => r.def.id === id);
        const a = rt?.agents[0];
        if (!rt || !a) return false;
        rt.groups[a.g].absent = false;
        rt.active = true;
        const f = new THREE.Vector3();
        this.camera.getWorldDirection(f);
        const x = this.camera.position.x + f.x * 2.5, z = this.camera.position.z + f.z * 2.5;
        a.p.set(x, heightAt(x, z) + 0.1, z);
        a.gx = undefined; a.alarm = 0; a.octCd = 0; a.octT = 0; a.v.set(0, 0, 0);
        return true;
      },
      octo: () => {
        const g = this.creatures.grab;
        return { grab: !!g, id: g?.rt.def.id ?? null, taps: g?.taps ?? 0, need: g?.need ?? 0, t: g ? Math.round(g.t * 10) / 10 : 0, air: Math.round(this.air) };
      },
      weather: () => this.weather,
      weatherOfDay: (d: number) => weatherOf(d),
      weatherMorning: (d: number) => weatherMorning(d),
      setWeather: (w: string) => {
        this.weather = w as WeatherId;
        this.creatures.weatherMult = (def) => weatherMultOf(def, this.weather);
        this.env.weatherLight = WEATHER[this.weather].light;
        this.env.weatherFog = WEATHER[this.weather].fog;
        return this.weather;
      },
      weatherMult: (id: string, w: string) => {
        const def = SPECIES_BY_ID.get(id);
        return def ? weatherMultOf(def, w as WeatherId) : null;
      },
      targetInfo: () => this.target ? { id: this.target.rt.def.id, reason: this.target.reason, inRange: this.target.inRange, fit: Math.round(this.target.fit * 100) / 100, fill: Math.round((this.target.fill ?? 0) * 100) / 100, tooBig: !!this.target.tooBig, dist: Math.round(this.target.dist * 10) / 10 } : null,
    };
  }

  private applyPlace(pl: { x: number; y: number; z: number; yaw: number; pitch: number; light?: boolean }, name: string) {
    this.camera.position.set(pl.x, pl.y, pl.z);
    this.yaw = pl.yaw;
    this.pitch = pl.pitch;
    this.vel.set(0, 0, 0);
    this.terrain.prime(pl.x, pl.z, 90);
    this.creatures.primeAround(this.camera.position);
    if (pl.light) {
      this.env.lightOn = true;
      this.env.lightPower = 1.6;
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    return { state: name };
  }
}
