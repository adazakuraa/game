import { BLUEHOLE, RUINS, type ZoneId } from '../world/layout';
import type { RayShape } from './models';
import { FISH_GROUPS, type GroupedShape } from './fishGroups';
import { MAM_LOOK, paintBeakPatch, paintMammal, type Paint } from './paint';
import { SHARK_SPEC } from './sharks';
import { TA_SPEC } from './taBodies';
import { BE_SPEC } from './beBodies';
import { CH_SPEC, CH_INDIVIDUAL } from './chBodies';
import { EEL_SPEC } from './eels';
import { ODD_SPEC } from './oddfish';
import type { WeatherId } from '../game/weather';
import type { APPROACH } from './creatures';

export type Behavior = 'school' | 'solo' | 'anemone' | 'crevice' | 'bottom' | 'drift' | 'buried' | 'static' | 'pelagic';
export type Kind = 'fish' | 'ray' | 'jelly' | 'squid' | 'octopus' | 'dumbo' | 'turtle' | 'lobster' | 'isopod' | 'nudi' | 'gardenEel' | 'inv' | 'none';
export type Region = [number, number, number, number] | 'anemones' | 'crevices' | 'reefSpots' | 'rockSpots' | 'vent' | 'whale' | 'eelPatch' | 'coralTops' | 'underTables' | 'wallSpots' | 'sandSpots' | 'grassSpots' | 'bommieSpots' | 'coldSpots' | 'caveSpots' | 'caveTopSpots' | 'kelpSpots'
  // Phase 9 S3: estuary and river homes (flora.ts `Homes`)
  | 'estChannel' | 'estFlat' | 'mangrove' | 'reed' | 'riverLow' | 'riverRiffle' | 'riverPool' | 'riverUp' | 'riverStones' | 'riverSand';
/** Micro-habitat: where in the 3D reef structure a species lives and how it reacts. */
export type Habitat = 'coralHover' | 'coralPick' | 'reefRoam' | 'midwater' | 'wall' | 'under' | 'perch' | 'burrow' | 'sandForage' | 'seagrass' | 'surface' | 'cleaner' | 'rockyRoam';

export type SpeciesDef = {
  id: string;
  name: string;
  sci: string;
  zone: ZoneId;
  depth: [number, number];
  size: number;
  desc: string;
  hint: string;
  /** 1 common .. 3 rare, 4 = legendary (prehistoric survivors: seldom present on a dive) */
  rarity: 1 | 2 | 3 | 4;
  kind: Kind;
  fish?: GroupedShape;
  ray?: RayShape;
  jelly?: { tentacles: number; tentLen: number; oral?: boolean; flat?: number; glowRim?: boolean };
  squid?: { armLen: number; tentLen: number; finSize: number };
  paint?: (p: Paint) => void;
  tex?: [number, number];
  count: number;
  groups: number;
  behavior: Behavior;
  region: Region;
  speed: number;
  flee: number;
  curious?: boolean;
  /** (107) 近寄ってくる（`curiousStep` を数値だけ変えて使う。`curious` と違い、餌・置き場所には影響しない）。値は `APPROACH` を上書き */
  approach?: Partial<typeof APPROACH>;
  swim?: [number, number, number]; // freq, amp, k
  flap?: [number, number, number];
  pulse?: [number, number];
  mat?: { rough?: number; metal?: number; translucent?: number; glow?: number; emissive?: number; additive?: boolean };
  photoRange?: number;
  spread?: number;
  hab?: Habitat;
  habLabel?: string;
  /** custom geometry builder (kind 'inv') */
  build?: () => import('three').BufferGeometry;
  /** per-individual colour variants (multiplied with the texture) */
  instColors?: string[];
  /** buried-type animals sit at their home point (e.g. on coral) instead of on the sand */
  anchorHome?: boolean;
  rainbow?: boolean;
  /** only out on night dives */
  when?: 'night';
  /** 修正バッチ2 F11 (32)：この天気の日だけ現れる（省略＝いつでも）。★2 以下・依頼や章の対象外。下の WEATHER_ONLY で足す */
  weather?: WeatherId[];
  /** 修正バッチ2 F9 (30)：最初のこの数の群れは、ふだんの region ではなく鯨骨（whalefall.ts）に住む */
  whale?: number;
  /**
   * Some individuals are aggressive. territory: guards its nest and charges a diver who comes close
   * (triggerfish); shark: circles a diver, then makes a bumping pass. chance = share of individuals.
   */
  aggro?: { kind: 'territory' | 'shark' | 'light'; chance: number; range: number; bite: number; speed: number; /** one hit empties the tank (air = 0 → blackout rescue) */ lethal?: boolean };
  /** A-1 (106)：獲物（銛で突いた魚）を運んでいる間だけ襲ってくる攻撃（`applyCarryAggro` が対象のサメに自動で付ける。手書きしない）。形は aggro と同じ */
  carryAggro?: NonNullable<SpeciesDef['aggro']>;
  /** fixed body pitch (e.g. razorfish swim head-down) */
  pitch?: number;
  /** F3-7 (72)：ウニ漁の間だけ銛で突いてはがせる図鑑のウニ（印は URCHIN_PICK から付く）。食べられない種は突くと刺さる（sting = エアの減り） */
  urchin?: { edible: boolean; pts: number; sting: number; text: string };
};

const fins = (p: Paint, c: string) => p.fill(c);

export const SPECIES: SpeciesDef[] = [
  // ======================================================== 浅瀬ラグーン
  {
    id: 'gardeneel', name: 'チンアナゴ', sci: 'Heteroconger hassi', zone: 'lagoon', depth: [4, 7], size: 0.38, rarity: 1,
    desc: '砂底に巣穴を掘り、体の半分を出して流れてくるプランクトンを食べる。驚くとすぐに砂の中へ隠れる。',
    hint: 'ラグーンの開けた砂地。近づきすぎると隠れてしまう。',
    kind: 'gardenEel', fish: { H: 0.05, W: 0.05, tail: 'none', nose: 0.7, ped: 0.6, peak: 0.5, eyes: 0.5, eyeT: 0.95, segs: 16, rings: 6 },
    paint: (p) => { p.fill('#f1ece0'); p.spots(60, 0.004, 0.008, '#222', undefined, false); p.eye(0.5, '#ddd'); },
    count: 46, groups: 1, behavior: 'buried', region: 'eelPatch', speed: 0, flee: 5.5, swim: [1.5, 0.25, 2], photoRange: 9,
  },
  {
    id: 'stingray', name: 'アカエイ', sci: 'Hemitrygon akajei', zone: 'lagoon', depth: [3, 8], size: 0.9, rarity: 1,
    desc: '砂地に潜って身を隠す平たい魚。尾に毒棘をもつので、むやみに近づかないこと。',
    hint: 'ラグーンの砂底をゆっくり滑るように泳ぐ。',
    kind: 'ray', ray: { span: 0.85, len: 0.9, thick: 0.06, tail: 1.0 },
    paint: (p) => {
      p.fill('#efe6dc');
      const gr = p.g.createRadialGradient(p.W * 0.55, p.H * 0.25, 4, p.W * 0.55, p.H * 0.25, p.W * 0.4);
      gr.addColorStop(0, '#8a5a3a'); gr.addColorStop(1, '#a87048');
      p.g.fillStyle = gr; p.g.fillRect(0, 0, p.W, p.H / 2);
      p.blotch(40, 2, 8, ['rgba(60,35,20,0.25)', 'rgba(200,150,110,0.2)']);
      p.g.fillStyle = '#e6d6c8'; p.g.fillRect(0, p.H / 2, p.W, p.H / 2);
      p.g.fillStyle = '#e8a050'; p.g.fillRect(0, p.H / 2 + 4, p.W, 3);
    },
    tex: [256, 256],
    count: 4, groups: 4, behavior: 'bottom', region: [-140, 140, -40, 120], speed: 0.6, flee: 4, flap: [0.9, 0.06, 4], swim: [0.8, 0.12, 2],
  },
  {
    id: 'flounder', name: 'ヒラメ', sci: 'Paralichthys olivaceus', zone: 'lagoon', depth: [3, 9], size: 0.55, rarity: 2,
    desc: '左側に両目が寄った平たい魚。体色を砂地にそっくり変えて、待ち伏せで小魚を捕らえる。',
    hint: '砂地にじっと擬態している。目をこらして探そう。',
    kind: 'ray', ray: { span: 0.45, len: 0.85, thick: 0.05, flounder: true },
    paint: (p) => {
      p.fill('#f0ebe0');
      p.g.fillStyle = '#b8a888'; p.g.fillRect(0, 0, p.W, p.H / 2);
      p.blotch(120, 2, 7, ['rgba(110,95,70,0.5)', 'rgba(230,220,190,0.5)', 'rgba(80,70,50,0.35)']);
      p.g.fillStyle = '#f4f0ea'; p.g.fillRect(0, p.H / 2, p.W, p.H / 2);
    },
    tex: [256, 256],
    count: 5, groups: 5, behavior: 'static', region: [-150, 150, -40, 118], speed: 0, flee: 2.2, flap: [1.5, 0.02, 10], photoRange: 9,
  },
  {
    id: 'boxfish', name: 'ミナミハコフグ', sci: 'Ostracion cubicus', zone: 'lagoon', depth: [2, 14], size: 0.2, rarity: 1,
    desc: '硬い骨板の箱に包まれた体。幼魚は鮮やかな黄色に黒い水玉。小さなヒレを懸命に動かして泳ぐ。',
    hint: '海草のあいだやサンゴの根元をよたよた泳ぐ。',
    kind: 'fish', fish: { H: 0.5, W: 0.46, peak: 0.55, nose: 0.85, ped: 0.18, tail: 'round', tailL: 0.2, tailH: 0.32, dorsal: [{ a: 0.18, b: 0.3, h: 0.12 }], anal: [{ a: 0.18, b: 0.3, h: 0.1 }], pect: { t: 0.72, len: 0.08, wid: 0.06, down: 0.3 }, eyes: 0.12, eyeT: 0.82, rings: 8 },
    paint: (p) => { fins(p, '#e8c040'); p.shade('#f2d020', '#f6d830', '#f0e080'); p.spots(26, 0.012, 0.016, '#1a1a1a'); p.spots(26, 0.005, 0.007, '#fff'); p.eye(0.12, '#2a3040'); },
    hab: 'seagrass', count: 8, groups: 6, behavior: 'solo', region: 'grassSpots', speed: 0.25, flee: 2.5, swim: [3.2, 0.03, 4], photoRange: 7,
  },
  {
    id: 'turtle', name: 'アオウミガメ', sci: 'Chelonia mydas', zone: 'lagoon', depth: [2, 20], size: 1.0, rarity: 2,
    desc: '海草を主食とする大型のウミガメ。前脚を翼のように羽ばたかせ、ゆったりと泳ぐ。息継ぎのため時々水面へ。',
    hint: '海草藻場やサンゴ礁をゆったりと回遊している。',
    kind: 'turtle',
    mat: { rough: 0.85 }, // R-3：平らなひれが水面を映して白く浮くのを抑える
    // R-3：地色だけ（甲板の筋・縁・皮膚は life/turtles.ts の paintTurtleMarks が TURTLE_SPEC.look で塗る）
    paint: (p) => { p.fill('#e6d9a8'); p.g.fillStyle = '#6a5428'; p.g.fillRect(0, 0, p.W, p.H / 2); },
    tex: [256, 256],
    count: 3, groups: 3, behavior: 'solo', region: [-150, 150, -20, 300], speed: 0.6, flee: 2, curious: true, flap: [0.55, 0.22, 0.5], photoRange: 18,
  },
  // ======================================================== サンゴ礁
  {
    id: 'clownfish', name: 'カクレクマノミ', sci: 'Amphiprion ocellaris', zone: 'reef', depth: [3, 15], size: 0.1, rarity: 1,
    desc: 'イソギンチャクと共生する小さな魚。体表の粘液で刺胞から身を守り、外敵から守ってもらう。',
    hint: 'サンゴ礁のイソギンチャクを探そう。',
    kind: 'fish', fish: { grp: 'SZ', H: 0.42, W: 0.2, peak: 0.58, nose: 0.55, ped: 0.24, tail: 'round', tailL: 0.22, tailH: 0.38, dorsal: [{ a: 0.2, b: 0.7, h: 0.13 }], anal: [{ a: 0.18, b: 0.4, h: 0.12 }], pect: { t: 0.7, len: 0.1, wid: 0.07, down: 0.4 }, pelvic: true, eyes: 0.14 },
    paint: (p) => { fins(p, '#f07018'); p.g.fillStyle = '#111'; p.g.fillRect(0, 0, p.U(-0.47), p.H); p.shade('#f06010', '#f87a18', '#f89040'); p.bar(0.3, 0.07, '#fafafa', '#111'); p.bar(0.03, 0.09, '#fafafa', '#111'); p.bar(-0.38, 0.06, '#fafafa', '#111'); p.eye(0.14, '#f06010'); },
    count: 18, groups: 9, behavior: 'anemone', region: 'anemones', speed: 0.35, flee: 0, swim: [5, 0.05, 6], photoRange: 6,
  },
  {
    id: 'bluetang', name: 'ナンヨウハギ', sci: 'Paracanthurus hepatus', zone: 'reef', depth: [2, 40], size: 0.25, rarity: 1,
    desc: '鮮やかな青に黒いパレット模様、黄色い尾が目印。尾の付け根に鋭い棘を隠している。',
    hint: '枝サンゴのまわりを群れで泳ぐ。',
    kind: 'fish', fish: { grp: 'NZ', H: 0.5, W: 0.12, peak: 0.55, nose: 0.6, ped: 0.12, tail: 'truncate', tailL: 0.2, tailH: 0.42, dorsal: [{ a: 0.12, b: 0.78, h: 0.08, sweep: 0.1 }], anal: [{ a: 0.12, b: 0.55, h: 0.07 }], pect: { t: 0.68, len: 0.12, wid: 0.06, down: 0.6 }, eyes: 0.11 },
    paint: (p) => {
      fins(p, '#1a3cc0'); p.g.fillStyle = '#f8d020'; p.g.fillRect(0, 0, p.U(-0.48), p.H);
      p.shade('#1640d8', '#2050e0', '#3a70e8');
      p.clipBody(() => { p.g.fillStyle = '#0a0a20'; p.g.beginPath(); p.g.moveTo(p.U(0.38), p.V(0.12)); p.g.quadraticCurveTo(p.U(0.0), p.V(0.26), p.U(-0.3), p.V(0.05)); p.g.quadraticCurveTo(p.U(-0.38), p.V(-0.06), p.U(-0.3), p.V(-0.09)); p.g.quadraticCurveTo(p.U(-0.0), p.V(0.05), p.U(0.2), p.V(0.0)); p.g.quadraticCurveTo(p.U(0.35), p.V(-0.02), p.U(0.38), p.V(0.12)); p.g.fill(); p.g.fillStyle = '#f8d020'; p.g.fillRect(p.U(-0.5), p.V(0.04), p.U(-0.4) - p.U(-0.5), p.V(-0.04) - p.V(0.04)); });
      p.eye(0.11, '#222');
    },
    hab: 'coralHover', count: 30, groups: 5, behavior: 'school', region: 'coralTops', speed: 0.6, flee: 3, swim: [3.5, 0.05, 5], spread: 2.5,
  },
  {
    id: 'moorishidol', name: 'ツノダシ', sci: 'Zanclus cornutus', zone: 'reef', depth: [3, 60], size: 0.2, rarity: 2,
    desc: '長く伸びた背ビレの糸と、白・黒・黄の縞模様が美しい。つがいや小さな群れで行動する。',
    hint: 'サンゴ礁の根のまわりをペアで泳ぐ。',
    kind: 'fish', fish: { grp: 'CH', H: 0.95, W: 0.1, peak: 0.6, nose: 0.15, ped: 0.08, tail: 'truncate', tailL: 0.16, tailH: 0.3, dorsal: [{ a: 0.25, b: 0.62, h: 0.3, sweep: 0.6 }], anal: [{ a: 0.2, b: 0.5, h: 0.22, }], filament: 0.7, pect: { t: 0.65, len: 0.1, wid: 0.05, down: 0.5 }, eyes: 0.07 },
    paint: (p) => {
      fins(p, '#f4f2ea'); p.g.fillStyle = '#111'; p.g.fillRect(0, 0, p.U(-0.5), p.H);
      p.shade('#f6f4ee', '#f8f6f0', '#f0eee6');
      p.clipBody(() => { p.g.fillStyle = '#f2d24a'; p.g.fillRect(p.U(-0.2), 0, p.U(0.18) - p.U(-0.2), p.H); });
      p.bar(0.28, 0.16, '#111'); p.bar(-0.28, 0.12, '#111');
      p.g.fillStyle = '#f08030'; p.g.beginPath(); p.g.ellipse(p.U(0.46), p.V(0.02), 5, 3, 0, 0, Math.PI * 2); p.g.fill();
      p.g.fillStyle = '#f4f2ea'; p.g.fillRect(p.U(-0.6), p.V(1.2), p.U(-0.1) - p.U(-0.6), p.V(0.5) - p.V(1.2));
      p.eye(0.07, '#333');
    },
    hab: 'coralPick', count: 10, groups: 5, behavior: 'solo', region: 'coralTops', speed: 0.5, flee: 3, swim: [2.4, 0.04, 4], spread: 1.2,
  },
  {
    id: 'butterfly', name: 'トゲチョウチョウウオ', sci: 'Chaetodon auriga', zone: 'reef', depth: [1, 30], size: 0.18, rarity: 1,
    desc: '白い体に斜めの線、後ろ半分が黄色。背ビレの黒い眼状斑で天敵の目をあざむく。',
    hint: 'サンゴの上をついばむようにペアで泳ぐ。',
    kind: 'fish', fish: { grp: 'CH', H: 0.72, W: 0.1, peak: 0.55, nose: 0.25, ped: 0.15, tail: 'round', tailL: 0.17, tailH: 0.4, dorsal: [{ a: 0.12, b: 0.72, h: 0.12, sweep: 0.2 }], anal: [{ a: 0.12, b: 0.45, h: 0.12 }], pect: { t: 0.66, len: 0.1, wid: 0.06, down: 0.5 }, eyes: 0.08 },
    paint: (p) => {
      fins(p, '#f2c830'); p.shade('#f8f6ee', '#fbfaf5', '#f2f0e8');
      p.clipBody(() => {
        p.g.strokeStyle = 'rgba(60,60,60,0.55)'; p.g.lineWidth = 1.2;
        for (let i = -8; i < 12; i++) { p.g.beginPath(); p.g.moveTo(p.U(-0.2 + i * 0.05), p.V(0.5)); p.g.lineTo(p.U(-0.2 + i * 0.05 - 0.25), p.V(-0.5)); p.g.stroke(); }
        const gr = p.g.createLinearGradient(p.U(0.05), 0, p.U(-0.3), 0); gr.addColorStop(0, 'rgba(245,200,40,0)'); gr.addColorStop(1, 'rgba(245,200,40,1)');
        p.g.fillStyle = gr; p.g.fillRect(p.U(-0.55), 0, p.U(0.05) - p.U(-0.55), p.H);
        p.g.fillStyle = '#111'; p.g.fillRect(p.U(0.36), 0, p.U(0.42) - p.U(0.36), p.H);
      });
      p.g.fillStyle = '#111'; p.g.beginPath(); p.g.arc(p.U(-0.22), p.V(0.4), 4, 0, Math.PI * 2); p.g.fill();
      p.eye(0.08, '#111');
    },
    hab: 'coralPick', count: 14, groups: 7, behavior: 'solo', region: 'coralTops', speed: 0.4, flee: 2.8, swim: [2.8, 0.04, 4], spread: 1,
  },
  {
    id: 'parrotfish', name: 'ナンヨウブダイ', sci: 'Chlorurus microrhinos', zone: 'reef', depth: [2, 30], size: 0.65, rarity: 2,
    desc: 'くちばしのような歯でサンゴをかじり、消化できない骨格を白い砂として排出する。サンゴ礁の砂の多くは彼らが作る。',
    hint: 'サンゴ礁の底近くを悠々と泳ぐ。',
    kind: 'fish', fish: sh('parrot'),
    paint: (p) => {
      fins(p, '#2aa890'); p.shade('#147a70', '#24a090', '#58c0a8'); p.scales(0.2, 5);
      p.clipBody(() => { p.g.fillStyle = 'rgba(240,120,150,0.55)'; for (let i = 0; i < 12; i++) p.g.fillRect(p.U(-0.4 + i * 0.065), p.V(0.12), 3, p.V(-0.12) - p.V(0.12)); });
      p.g.fillStyle = '#e8f0e0'; p.g.beginPath(); p.g.ellipse(p.U(0.49), p.V(-0.01), 5, 4, 0, 0, Math.PI * 2); p.g.fill();
      p.eye(0.1, '#e8a020');
    },
    hab: 'reefRoam', count: 6, groups: 3, behavior: 'school', region: [-180, 160, 140, 335], speed: 0.7, flee: 4, swim: [2.2, 0.06, 4], spread: 3,
  },
  {
    id: 'chromis', name: 'デバスズメダイ', sci: 'Chromis viridis', zone: 'reef', depth: [1, 12], size: 0.08, rarity: 1,
    desc: '青緑色に輝く小さな魚。枝サンゴの上に群れで浮かび、危険が迫るとサンゴの枝の間へ一斉に逃げ込む。',
    hint: '枝サンゴの真上に雲のように群れている。',
    kind: 'fish', fish: { grp: 'SZ', H: 0.38, W: 0.14, peak: 0.6, nose: 0.5, ped: 0.14, tail: 'fork', tailL: 0.28, tailH: 0.46, dorsal: [{ a: 0.2, b: 0.7, h: 0.1 }], anal: [{ a: 0.18, b: 0.42, h: 0.1 }], pect: { t: 0.7, len: 0.1, wid: 0.05, down: 0.4 }, eyes: 0.13, rings: 8, segs: 12 },
    paint: (p) => { fins(p, 'rgba(140,230,220,1)'); p.shade('#40b8c0', '#78e0d8', '#c8f4ee'); p.eye(0.13, '#2a6060'); },
    hab: 'coralHover', count: 200, groups: 16, behavior: 'school', region: 'coralTops', speed: 0.5, flee: 2.5, swim: [6, 0.05, 6], spread: 1.6, mat: { metal: 0.3, rough: 0.35 }, photoRange: 8,
  },
  {
    id: 'lionfish', name: 'ハナミノカサゴ', sci: 'Pterois volitans', zone: 'reef', depth: [2, 50], size: 0.3, rarity: 2,
    desc: '扇のように広がる胸ビレと、毒をもつ長い背ビレの棘。ゆっくりと獲物に近づき、一瞬で吸い込む。',
    hint: 'サンゴや岩の陰にふわりと浮かんでいる。',
    kind: 'fish', fish: { grp: 'KS', H: 0.32, W: 0.16, peak: 0.6, nose: 0.5, ped: 0.15, tail: 'round', tailL: 0.2, tailH: 0.3, dorsal: [{ a: 0.35, b: 0.82, h: 0.38, jag: 0.6, sweep: 0.25 }, { a: 0.12, b: 0.32, h: 0.14 }], anal: [{ a: 0.15, b: 0.35, h: 0.12 }], pect: { t: 0.7, len: 0.42, wid: 0.32, down: 0.9, out: 0.8 }, eyes: 0.1 },
    paint: (p) => {
      p.fill('#e8d0c0');
      p.g.strokeStyle = '#8a2a18'; p.g.lineWidth = 3;
      for (let i = 0; i < 30; i++) { p.g.beginPath(); p.g.moveTo(i * 10, 0); p.g.lineTo(i * 10 - 30, p.H); p.g.stroke(); }
      p.shade('#a83018', '#d86040', '#f0e0d0');
      p.clipBody(() => { p.g.fillStyle = '#f6eee4'; for (let i = 0; i < 16; i++) p.g.fillRect(p.U(-0.45 + i * 0.06), 0, 2.5, p.H); });
      p.eye(0.1, '#a02010');
    },
    hab: 'under', count: 5, groups: 5, behavior: 'solo', region: 'underTables', speed: 0.12, flee: 1.5, swim: [1.5, 0.02, 3], photoRange: 10,
  },
  // ======================================================== 岩礁
  {
    id: 'moray', name: 'ドクウツボ', sci: 'Gymnothorax javanicus', zone: 'rocky', depth: [3, 50], size: 1.3, rarity: 2,
    desc: '岩の隙間から頭を出し、口を開け閉めして呼吸する。見た目は怖いが、普段は臆病で岩穴から出てこない。',
    hint: '岩礁の大きな岩の隙間をのぞき込もう。',
    kind: 'fish', fish: { H: 0.08, W: 0.07, peak: 0.6, nose: 0.6, ped: 0.4, tail: 'none', dorsal: [{ a: 0.0, b: 0.82, h: 0.025, sweep: 0 }], anal: [{ a: 0.0, b: 0.5, h: 0.02 }], eyes: 0.18, eyeT: 0.93, segs: 30, rings: 8 },
    paint: (p) => { fins(p, '#6a5a2a'); p.shade('#6a5a30', '#8a7a44', '#b0a468'); p.spots(300, 0.0022, 0.004, 'rgba(25,18,8,0.8)'); p.g.fillStyle = 'rgba(14,10,6,0.9)'; p.g.beginPath(); p.g.arc(p.U(0.28), p.V(0), Math.max(3, p.W / 90), 0, Math.PI * 2); p.g.fill(); p.eye(0.18, '#7a86a8'); p.mouth('rgba(20,10,5,0.9)', 0.05); },
    count: 5, groups: 5, behavior: 'crevice', region: 'crevices', speed: 0, flee: 0, swim: [0.8, 0.015, 8], photoRange: 9,
  },
  {
    id: 'lobster', name: 'イセエビ', sci: 'Panulirus japonicus', zone: 'rocky', depth: [5, 30], size: 0.35, rarity: 2,
    desc: '長い触角をもつ大型のエビ。昼間は岩穴に潜み、夜になると出てきて貝などを食べる。',
    hint: '岩の隙間から長い触角がのぞいている。',
    kind: 'lobster',
    paint: (p) => { p.fill('#8a3a20'); p.blotch(80, 2, 6, ['rgba(250,200,120,0.4)', 'rgba(60,20,10,0.5)']); for (let i = 0; i < 8; i++) { p.g.fillStyle = 'rgba(240,220,160,0.6)'; p.g.fillRect(0, i * 32 + 12, p.W, 3); } },
    tex: [128, 256],
    count: 6, groups: 6, behavior: 'crevice', region: 'crevices', speed: 0, flee: 0, swim: [1.2, 0.04, 3], photoRange: 7,
  },
  {
    id: 'octopus', name: 'マダコ', sci: 'Octopus sinensis', zone: 'rocky', depth: [2, 40], size: 0.6, rarity: 2,
    desc: '高い知能をもち、皮膚の色や質感を一瞬で変えて岩に溶け込む。危険を感じると墨を吐いて逃げる。',
    hint: '岩礁の岩の上。擬態しているのでよく見て。',
    kind: 'octopus',
    paint: (p) => { p.fill('#7a5a40'); p.blotch(160, 3, 10, ['rgba(160,110,70,0.6)', 'rgba(50,30,20,0.5)', 'rgba(200,170,130,0.4)']); },
    tex: [256, 256],
    count: 3, groups: 3, behavior: 'static', region: 'rockSpots', speed: 0, flee: 2.5, swim: [0.7, 0.05, 1], photoRange: 8,
  },
  {
    id: 'knifejaw', name: 'イシダイ', sci: 'Oplegnathus fasciatus', zone: 'rocky', depth: [3, 30], size: 0.45, rarity: 1,
    desc: '白地に7本の黒い横縞。硬いくちばし状の歯でウニや貝を噛み砕く、磯の王者。',
    hint: '岩礁の中層を小さな群れで泳ぐ。',
    kind: 'fish', fish: sh('knifejaw'),
    paint: (p) => { fins(p, '#3a3a3a'); p.shade('#bab3a2', '#e8e1cd', '#e8e4db'); for (let i = 0; i < 7; i++) p.bar(0.38 - i * 0.12, 0.045, '#1c1c1c'); p.scales(0.15, 4); p.eye(0.09, '#d0b040'); paintBeakPatch(p); },
    hab: 'rockyRoam', count: 9, groups: 3, behavior: 'school', region: [60, 200, 50, 330], speed: 0.6, flee: 3.5, swim: [2.6, 0.05, 4], spread: 2,
  },
  {
    id: 'nudibranch', name: 'アオウミウシ', sci: 'Hypselodoris festiva', zone: 'rocky', depth: [1, 25], size: 0.06, rarity: 2,
    desc: '鮮やかな青に黄色の縁取り。派手な色は「毒があるぞ」という警告。カイメンを食べて暮らす。',
    hint: 'とても小さい。岩の表面をじっくり探そう。',
    kind: 'nudi',
    paint: (p) => { p.fill('#2040d0'); p.g.fillStyle = '#f8d020'; p.g.fillRect(0, 0, p.W * 0.12, p.H); p.g.fillRect(p.W * 0.88, 0, p.W * 0.12, p.H); p.g.fillRect(p.W * 0.47, 0, p.W * 0.06, p.H); p.g.fillStyle = '#101010'; p.g.fillRect(p.W * 0.3, 0, p.W * 0.04, p.H); p.g.fillRect(p.W * 0.66, 0, p.W * 0.04, p.H); p.g.fillStyle = '#f08020'; p.g.fillRect(0, 0, p.W, p.H * 0.08); },
    tex: [64, 128],
    count: 10, groups: 10, behavior: 'static', region: 'rockSpots', speed: 0, flee: 0, swim: [0.5, 0.05, 2], photoRange: 3.2, mat: { rough: 0.3 },
  },
  {
    id: 'whitetip', name: 'ネムリブカ', sci: 'Triaenodon obesus', zone: 'rocky', depth: [8, 40], size: 1.5, rarity: 2,
    desc: '昼間は岩陰や砂地でじっと休んでいることが多い、おとなしいサメ。ヒレの先が白い。夜に狩りをする。',
    hint: '岩礁のまわりの砂地近くをゆっくり泳ぐ。',
    kind: 'fish', fish: { H: 0.15, W: 0.15, peak: 0.6, nose: 0.6, ped: 0.15, tail: 'hetero', tailL: 0.25, tailH: 0.3, dorsal: [{ a: 0.5, b: 0.66, h: 0.11, sweep: 0.6 }, { a: 0.18, b: 0.24, h: 0.05 }], anal: [{ a: 0.18, b: 0.25, h: 0.04 }], pect: { t: 0.64, len: 0.2, wid: 0.1, down: 0.35, out: 0.7 }, eyes: 0.06, eyeT: 0.9 },
    paint: (p) => {
      fins(p, '#7a7e80'); p.g.fillStyle = '#f4f4f2'; p.g.fillRect(p.U(-0.75), p.V(0.3), p.U(-0.62) - p.U(-0.75), p.V(0.18) - p.V(0.3));
      p.g.fillRect(p.U(0.08), p.V(0.21), p.U(0.12) - p.U(0.08), 5);
      p.shade('#6e7274', '#868a8c', '#e8e8e6', 0.55); p.noise(0.15); p.eye(0.06, '#555'); p.gill('rgba(0,0,0,0.3)', 0.78);
    },
    count: 3, groups: 3, behavior: 'solo', region: [50, 200, 60, 340], speed: 0.6, flee: 2.5, swim: [1.2, 0.06, 3], photoRange: 16,
  },
  // ======================================================== 沖
  {
    id: 'sardine', name: 'マイワシ', sci: 'Sardinops melanostictus', zone: 'offshore', depth: [4, 30], size: 0.2, rarity: 1,
    desc: '銀色に輝く体の側面に黒い点が並ぶ。巨大な群れ「ベイトボール」をつくり、捕食者から身を守る。',
    hint: '沖の中層。キラキラ光る大群を探せ。',
    kind: 'fish', fish: { grp: 'IW', H: 0.2, W: 0.12, peak: 0.6, nose: 0.4, ped: 0.08, tail: 'fork', tailL: 0.26, tailH: 0.3, dorsal: [{ a: 0.42, b: 0.56, h: 0.07 }], pect: { t: 0.72, len: 0.08, wid: 0.03, down: 0.6 }, eyes: 0.16, rings: 8, segs: 12 },
    paint: (p) => { fins(p, 'rgba(160,180,190,1)'); p.shade('#1e4a6a', '#a8c0cc', '#eef4f6', 0.4); p.clipBody(() => { for (let i = 0; i < 9; i++) { p.g.fillStyle = '#10202a'; p.g.beginPath(); p.g.arc(p.U(0.3 - i * 0.07), p.V(0.0), 2, 0, Math.PI * 2); p.g.fill(); } }); p.eye(0.16, '#c0c8d0'); },
    count: 260, groups: 2, behavior: 'school', region: [-120, 120, 360, 700], speed: 1.6, flee: 5, swim: [7, 0.04, 6], spread: 7, mat: { metal: 0.65, rough: 0.25 }, photoRange: 20,
  },
  {
    id: 'tuna', name: 'クロマグロ', sci: 'Thunnus orientalis', zone: 'offshore', depth: [5, 60], size: 2.0, rarity: 2,
    desc: '時速80kmにもなる海の超特急。体温を水温より高く保つ特殊な仕組みをもち、大海原を回遊する。',
    hint: '沖の群れ（イワシ）を狙って高速で現れる。',
    kind: 'fish', fish: { grp: 'SB', H: 0.26, W: 0.2, peak: 0.55, nose: 0.3, ped: 0.04, tail: 'lunate', tailL: 0.2, tailH: 0.5, dorsal: [{ a: 0.48, b: 0.62, h: 0.1, sweep: 0.3 }, { a: 0.3, b: 0.38, h: 0.1, sweep: 0.5 }], anal: [{ a: 0.3, b: 0.38, h: 0.09 }], pect: { t: 0.7, len: 0.16, wid: 0.04, down: 0.3, out: 0.7 }, eyes: 0.1 },
    paint: (p) => {
      fins(p, '#2a3448'); p.shade('#0c1a38', '#506a88', '#e8eef2', 0.45); p.noise(0.08, false);
      p.clipBody(() => { for (let i = 0; i < 7; i++) { p.g.fillStyle = '#f0c020'; p.g.fillRect(p.U(-0.45 + i * 0.035), p.V(0.06), 3, 3); p.g.fillRect(p.U(-0.45 + i * 0.035), p.V(-0.06), 3, 3); } });
      p.eye(0.1, '#888'); p.gill('rgba(0,0,0,0.25)', 0.78);
    },
    count: 7, groups: 1, behavior: 'pelagic', region: [-150, 150, 380, 720], speed: 3.2, flee: 6, swim: [3.5, 0.03, 3], spread: 4, mat: { metal: 0.5, rough: 0.3 }, photoRange: 22,
  },
  {
    id: 'manta', name: 'オニイトマキエイ', sci: 'Mobula birostris', zone: 'dropoff', depth: [5, 40], size: 4.2, rarity: 3,
    desc: '翼を広げると5mを超える世界最大級のエイ。プランクトンを頭の前の頭鰭で口へ流し込んで食べる。',
    hint: 'ドロップオフの壁沿い、浅めの中層を舞うように泳ぐ。',
    kind: 'ray', ray: { span: 1.0, len: 0.42, thick: 0.05, manta: true },
    paint: (p) => {
      p.fill('#f0f0ee'); p.g.fillStyle = '#16181c'; p.g.fillRect(0, 0, p.W, p.H / 2);
      p.g.fillStyle = 'rgba(240,240,240,0.7)'; p.g.beginPath(); p.g.ellipse(p.W * 0.62, p.H * 0.12, 20, 9, 0.4, 0, Math.PI * 2); p.g.fill(); p.g.beginPath(); p.g.ellipse(p.W * 0.62, p.H * 0.38, 20, 9, -0.4, 0, Math.PI * 2); p.g.fill();
      p.g.fillStyle = '#f4f4f2'; p.g.fillRect(0, p.H / 2, p.W, p.H / 2);
      p.blotch(14, 3, 8, ['rgba(30,30,35,0.7)']);
      p.g.fillStyle = '#26282c'; p.g.fillRect(0, p.H * 0.5, p.W, 6); p.g.fillRect(0, p.H - 6, p.W, 6);
    },
    tex: [256, 256],
    count: 5, groups: 3, behavior: 'pelagic', region: [-160, 160, 330, 470], speed: 1.1, flee: 0, curious: true, flap: [0.32, 0.2, 2.5], photoRange: 30,
  },
  {
    id: 'whaleshark', name: 'ジンベエザメ', sci: 'Rhincodon typus', zone: 'offshore', depth: [3, 40], size: 9, rarity: 3,
    desc: '全長10mを超える世界最大の魚。大きな口で海水ごとプランクトンを吸い込む、おだやかな巨人。',
    hint: '沖の浅い中層。大きな影を探そう。',
    kind: 'fish', fish: { H: 0.2, W: 0.25, headW: 1.05, peak: 0.45, nose: 0.9, ped: 0.12, belly: 0.02, hump: 0.12, tail: 'hetero', tailL: 0.17, tailH: 0.4, dorsal: [{ a: 0.42, b: 0.6, h: 0.1, sweep: 0.5 }, { a: 0.18, b: 0.24, h: 0.04 }], anal: [{ a: 0.18, b: 0.24, h: 0.035 }], pect: { t: 0.66, len: 0.2, wid: 0.08, down: 0.25, out: 0.7 }, eyes: 0.04, eyeT: 0.93 },
    paint: (p) => { fins(p, '#2c3a48'); p.shade('#243444', '#3a4c5c', '#d8dcdc', 0.58); p.eye(0.04, '#333'); },
    count: 1, groups: 1, behavior: 'pelagic', region: [-100, 100, 400, 680], speed: 0.9, flee: 0, curious: true, swim: [0.45, 0.06, 2.4], photoRange: 45,
  },
  {
    id: 'hammerhead', name: 'アカシュモクザメ', sci: 'Sphyrna lewini', zone: 'dropoff', depth: [15, 60], size: 2.6, rarity: 3,
    desc: 'T字型の頭部「頭翼」で獲物の電気を感じ取る。時には数百匹もの大群をつくることがある。',
    hint: 'ドロップオフの深め。群れで回遊している。',
    kind: 'fish', fish: { H: 0.12, W: 0.12, peak: 0.6, nose: 0.6, ped: 0.08, tail: 'hetero', tailL: 0.3, tailH: 0.36, dorsal: [{ a: 0.5, b: 0.64, h: 0.19, sweep: 0.65 }, { a: 0.18, b: 0.24, h: 0.05 }], anal: [{ a: 0.18, b: 0.25, h: 0.05 }], pect: { t: 0.64, len: 0.2, wid: 0.07, down: 0.35, out: 0.7 }, ceph: 0.32, eyes: 0.05, eyeT: 0.9 },
    paint: (p) => { fins(p, '#756f64'); p.shade('#756f64', '#8c8a80', '#eeeee8', 0.5); p.noise(0.1); },
    count: 9, groups: 1, behavior: 'pelagic', region: [-140, 140, 360, 520], speed: 1.2, flee: 7, swim: [1.1, 0.06, 3], spread: 5, photoRange: 28,
  },
  {
    id: 'dolphin', name: 'ミナミハンドウイルカ', sci: 'Tursiops aduncus', zone: 'offshore', depth: [0, 25], size: 2.3, rarity: 2,
    desc: '高い知能と好奇心をもつ海の哺乳類。群れで暮らし、ダイバーに近づいて遊ぶこともある。息継ぎのため水面へ。',
    hint: '沖の水面近く。好奇心旺盛でこちらに寄ってくる。',
    kind: 'fish', fish: { H: 0.2, W: 0.16, peak: 0.55, nose: 0.2, ped: 0.06, tail: 'flukes', eyes: 0.06, eyeT: 0.85, bendY: true, cet: { kind: 'dolphin', beak: 0.6 } },
    paint: (p) => paintMammal(p, { ...MAM_LOOK.dolphin, bellySpots: [120, 0.0028, 'rgba(60,66,74,0.55)', 0.3, 0.8] }),
    count: 5, groups: 1, behavior: 'pelagic', region: [-150, 150, 380, 700], speed: 2.6, flee: 0, curious: true, swim: [1.5, 0.08, 2], spread: 4, mat: { rough: 0.3 }, photoRange: 26,
  },
  {
    id: 'humpback', name: 'ザトウクジラ', sci: 'Megaptera novaeangliae', zone: 'offshore', depth: [5, 45], size: 13, rarity: 3,
    desc: '長い胸ビレと複雑な「歌」で知られる大型のクジラ。冬になると暖かい海へ子育てにやってくる。',
    hint: '沖の深い青の中。遠くから歌声が聞こえたら近い。',
    kind: 'fish', fish: { H: 0.23, W: 0.2, peak: 0.58, nose: 0.85, ped: 0.06, tail: 'flukes', eyes: 0.04, eyeT: 0.8, bendY: true, cet: { kind: 'humpback' } },
    paint: (p) => paintMammal(p, MAM_LOOK.humpback),
    count: 2, groups: 1, behavior: 'pelagic', region: [-120, 120, 520, 715], speed: 1.3, flee: 0, curious: true, swim: [0.3, 0.05, 1.6], photoRange: 70,
  },
  {
    id: 'moonjelly', name: 'ミズクラゲ', sci: 'Aurelia coerulea', zone: 'offshore', depth: [1, 20], size: 0.3, rarity: 1,
    desc: '透きとおった傘に4つの輪（生殖腺）が見える。泳ぐ力は弱く、海流にのって漂う。',
    hint: 'ドロップオフから沖の浅い所をふわふわ漂う。',
    kind: 'jelly', jelly: { tentacles: 28, tentLen: 0.2, oral: true, flat: 0.45 },
    paint: (p) => {
      p.fill('rgba(220,235,245,0.9)'); const g = p.g;
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; g.strokeStyle = 'rgba(230,140,200,0.95)'; g.lineWidth = 5; g.beginPath(); g.ellipse(p.W / 2 + Math.cos(a) * 26, p.H / 2 + Math.sin(a) * 26, 14, 9, a, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; g.beginPath(); g.moveTo(p.W / 2, p.H / 2); g.lineTo(p.W / 2 + Math.cos(a) * 128, p.H / 2 + Math.sin(a) * 128); g.stroke(); }
    },
    tex: [256, 256],
    count: 40, groups: 4, behavior: 'drift', region: [-150, 150, 330, 640], speed: 0.1, flee: 0, pulse: [1.1, 0.12], swim: [0.8, 0.08, 2], spread: 9, mat: { translucent: 0.42, rough: 0.2 }, photoRange: 9,
  },
  // ======================================================== 深海
  {
    id: 'atolla', name: 'ムラサキカムリクラゲ', sci: 'Atolla wyvillei', zone: 'deep', depth: [200, 430], size: 0.18, rarity: 2,
    desc: '深海に暮らす赤いクラゲ。襲われると青い光を傘の縁にぐるぐると走らせ「警報」を発する。',
    hint: '深海の中層。暗闇に灯る青い光の輪。',
    kind: 'jelly', jelly: { tentacles: 22, tentLen: 0.35, flat: 0.5, glowRim: true },
    paint: (p) => { p.fill('#6a0a18'); const gr = p.g.createRadialGradient(p.W / 2, p.H / 2, 4, p.W / 2, p.H / 2, 110); gr.addColorStop(0, '#300408'); gr.addColorStop(0.6, '#8a1020'); gr.addColorStop(1, '#a02030'); p.g.fillStyle = gr; p.g.fillRect(0, 0, p.W, p.H); },
    tex: [256, 256],
    count: 14, groups: 6, behavior: 'drift', region: [-150, 150, 730, 1060], speed: 0.12, flee: 0, pulse: [0.7, 0.1], swim: [0.6, 0.08, 2], spread: 10, mat: { translucent: 0.8, glow: 0x3a8cff, rough: 0.3 }, photoRange: 12,
  },
  {
    id: 'angler', name: 'チョウチンアンコウ', sci: 'Himantolophus groenlandicus', zone: 'deep', depth: [250, 430], size: 0.3, rarity: 3,
    desc: '頭から伸びた「誘引突起」の先端を発光細菌で光らせ、近寄ってきた獲物を大きな口で丸のみにする。',
    hint: '深海の底近く。暗闇でゆらめく小さな光をたどれ。',
    kind: 'fish', fish: { H: 0.75, W: 0.62, peak: 0.55, nose: 0.95, ped: 0.2, tail: 'round', tailL: 0.22, tailH: 0.3, dorsal: [{ a: 0.12, b: 0.25, h: 0.08 }], anal: [{ a: 0.12, b: 0.22, h: 0.08 }], pect: { t: 0.5, len: 0.12, wid: 0.08, down: 0.3 }, lure: true, eyes: 0.05, eyeT: 0.8, rings: 12 },
    paint: (p) => { fins(p, '#1a1614'); p.shade('#1e1a18', '#2a2420', '#3a302a'); p.noise(0.4); p.clipBody(() => { p.g.fillStyle = '#0a0808'; p.g.beginPath(); p.g.ellipse(p.U(0.48), p.V(-0.05), 12, 10, 0, 0, Math.PI * 2); p.g.fill(); p.g.fillStyle = '#e8e0d0'; for (let i = 0; i < 9; i++) { p.g.beginPath(); p.g.moveTo(p.U(0.42) + i * 2.6, p.V(0.04)); p.g.lineTo(p.U(0.42) + i * 2.6 + 1, p.V(-0.04)); p.g.lineTo(p.U(0.42) + i * 2.6 + 2, p.V(0.04)); p.g.fill(); } }); p.eye(0.05, '#334'); },
    count: 3, groups: 3, behavior: 'solo', region: [-120, 140, 860, 1060], speed: 0.15, flee: 0, swim: [1.3, 0.03, 3], mat: { glow: 0x9fe6ff, rough: 0.5 }, photoRange: 9,
  },
  {
    id: 'giantsquid', name: 'ダイオウイカ', sci: 'Architeuthis dux', zone: 'deep', depth: [250, 420], size: 9, rarity: 3,
    desc: '全長10mを超える伝説の巨大イカ。直径30cmにもなる巨大な目で、暗闇の中の天敵マッコウクジラを見張る。',
    hint: '深海の中層の奥深く。めったに出会えない。',
    kind: 'squid', squid: { armLen: 0.35, tentLen: 0.8, finSize: 0.12 },
    paint: (p) => { p.fill('#8a2818'); p.blotch(200, 2, 6, ['rgba(220,100,70,0.5)', 'rgba(60,10,5,0.4)']); },
    tex: [256, 128],
    count: 1, groups: 1, behavior: 'solo', region: [-100, 120, 820, 1050], speed: 0.6, flee: 0, swim: [0.4, 0.06, 4], flap: [0.5, 0.1, 1], photoRange: 36,
  },
  {
    id: 'oarfish', name: 'リュウグウノツカイ', sci: 'Regalecus russelii', zone: 'deep', depth: [150, 320], size: 5.5, rarity: 3,
    desc: '銀色の帯のような体に赤いたてがみ状の背ビレ。体を垂直に立てて漂う姿が目撃されている。',
    hint: '深海の入口。銀の帯がゆっくり立ち泳ぎしている。',
    kind: 'fish', fish: { H: 0.05, W: 0.012, peak: 0.85, nose: 0.6, ped: 0.15, tail: 'none', dorsal: [{ a: 0.0, b: 0.97, h: 0.03, sweep: 0 }, { a: 0.92, b: 0.99, h: 0.12, sweep: 0.3 }], pect: { t: 0.92, len: 0.03, wid: 0.01, down: 0.3 }, eyes: 0.3, eyeT: 0.97, segs: 40, rings: 8 },
    paint: (p) => { fins(p, '#e02a30'); p.shade('#a8b4c0', '#dfe6ec', '#c8d0d8'); p.clipBody(() => { p.g.fillStyle = 'rgba(60,70,90,0.5)'; for (let i = 0; i < 160; i++) p.g.fillRect(p.rnd() * p.W, p.V(-0.02 + p.rnd() * 0.04), 2, 1); }); p.spots(40, 0.004, 0.008, 'rgba(70,56,52,0.6)', [-0.45, 0.4, 0, p.fish!.shape.H * 0.4]); p.eye(0.3, '#ccc'); },
    count: 2, groups: 2, behavior: 'solo', region: [-140, 140, 720, 900], speed: 0.3, flee: 0, swim: [0.6, 0.05, 6], mat: { metal: 0.7, rough: 0.25 }, photoRange: 30,
  },
  {
    id: 'dumbo', name: 'メンダコ', sci: 'Opisthoteuthis depressa', zone: 'deep', depth: [200, 430], size: 0.25, rarity: 2,
    desc: 'ひらべったい体と耳のようなヒレがかわいい深海のタコ。ヒレをぱたぱた動かして海底近くを泳ぐ。',
    hint: '深海の海底近く。オレンジ色の小さな影。',
    kind: 'dumbo',
    paint: (p) => { p.fill('#e06a30'); p.blotch(60, 3, 9, ['rgba(255,150,90,0.5)', 'rgba(160,50,20,0.4)']); },
    tex: [128, 128],
    count: 5, groups: 5, behavior: 'bottom', region: [-140, 160, 820, 1060], speed: 0.15, flee: 0, pulse: [0.8, 0.06], flap: [1.0, 0.1, 0], mat: { rough: 0.5 }, photoRange: 9,
  },
  {
    id: 'isopod', name: 'ダイオウグソクムシ', sci: 'Bathynomus giganteus', zone: 'deep', depth: [250, 430], size: 0.4, rarity: 2,
    desc: 'ダンゴムシの仲間で最大級。海底に落ちてくる死骸を食べる深海の掃除屋。何年も絶食できるという。',
    hint: '深海の海底、熱水噴出孔や鯨骨の近くを這っている。',
    kind: 'isopod',
    paint: (p) => { p.fill('#c8b8a0'); for (let i = 0; i < 9; i++) { p.g.fillStyle = 'rgba(120,100,80,0.6)'; p.g.fillRect(0, i * 28 + 22, p.W, 4); } p.noise(0.25, true, false); },
    tex: [128, 256],
    count: 6, groups: 6, behavior: 'bottom', region: 'vent', speed: 0.06, flee: 0, swim: [1.5, 0.02, 3], photoRange: 8,
  },
  {
    id: 'tubeworm', name: 'ハオリムシ', sci: 'Lamellibrachia satsuma', zone: 'deep', depth: [300, 430], size: 1.2, rarity: 2,
    desc: '口も消化管もなく、体内の共生細菌が熱水の硫化水素からつくる栄養で生きる。熱水噴出孔に群生する。',
    hint: '深海の熱水噴出孔（ブラックスモーカー）のまわり。',
    kind: 'none',
    count: 1, groups: 1, behavior: 'static', region: 'vent', speed: 0, flee: 0, photoRange: 18,
  },
];

import { MORE_SPECIES, sh } from './species2';
import { INVERTS } from './species3';
import { MORE_FISH } from './species4';
import { FISH_300 } from './species5';
import { INVERTS_2 } from './species6';
import { COLD_SPECIES } from './species7';
import { WILD_SPECIES } from './species8';
import { SITE_SPECIES } from './species9';
import { KELP_SPECIES } from './species10';
import { MORE_600 } from './species11';
import { FUGU_SPECIES } from './species12';
import { ESTUARY_RIVER_SPECIES } from './species13';
import { WHALE_FALL_SPECIES } from './species14';
SPECIES.push(...MORE_SPECIES, ...MORE_FISH, ...FISH_300, ...INVERTS, ...INVERTS_2, ...COLD_SPECIES, ...WILD_SPECIES, ...SITE_SPECIES, ...KELP_SPECIES, ...MORE_600, ...FUGU_SPECIES, ...ESTUARY_RIVER_SPECIES, ...WHALE_FALL_SPECIES);

/**
 * Phase 4 balance pass (runs once, before any Creatures are built):
 * - coral-dwelling species keep their head count but split into more, smaller groups,
 *   so fish sit on many corals instead of piling onto a few (under-table species excluded:
 *   there are only ~140 tables, more groups there just crowd them).
 * - non-reef zones get more individuals/groups of their common fish, so the reef's species
 *   richness stops dominating the whole sea. Counts and draw calls grow only via instances.
 */
export const SPREAD_DATA = {
  coralGroupSize: 4,
  zoneBoost: { lagoon: 1.5, kelp: 1.5, rocky: 1.3, cold: 1.3, dropoff: 1.2 } as Partial<Record<ZoneId, number>>,
};
function balanceZones() {
  for (const d of SPECIES) {
    const coralHab = d.hab === 'coralHover' || d.hab === 'coralPick' || d.hab === 'under' || d.hab === 'cleaner';
    const coralReg = d.region === 'coralTops' || d.region === 'bommieSpots'; // underTables excluded
    if (coralHab && coralReg && !['anemone', 'static', 'buried'].includes(d.behavior))
      d.groups = Math.max(d.groups, Math.ceil(d.count / SPREAD_DATA.coralGroupSize));
    const k = SPREAD_DATA.zoneBoost[d.zone];
    if (k && d.kind === 'fish' && d.rarity <= 2 && ['school', 'solo', 'bottom'].includes(d.behavior) && !d.aggro) {
      d.count = Math.round(d.count * k);
      d.groups = Math.min(d.count, Math.ceil(d.groups * k));
    }
  }
}
/**
 * Phase 5: each map needs its own fish (design §6.2). Existing species move to the
 * ruins / blue hole / cave (no new species — that is Phase 12), so the three sparse
 * maps reach ten fish each. Ids do not change, so saves and the dex carry over.
 */
const MAP_RUINS: Region = [RUINS.x - 70, RUINS.x + 68, RUINS.z - 75, RUINS.z + 93];
const MAP_HOLE: Region = [BLUEHOLE.x - 22, BLUEHOLE.x + 22, BLUEHOLE.z - 22, BLUEHOLE.z + 22];
const MAP_RIM: Region = [BLUEHOLE.x - 42, BLUEHOLE.x + 42, BLUEHOLE.z - 40, BLUEHOLE.z + 40];
const MAP_MOVES: { id: string; zone: ZoneId; region: Region; depth: [number, number]; hint: string }[] = [
  { id: 'tsubameuo', zone: 'ruins', region: MAP_RUINS, depth: [5, 25], hint: '遺跡の沈没船のまわりを、群れでゆったり漂う' },
  { id: 'mikazukitsubame', zone: 'ruins', region: MAP_RUINS, depth: [5, 25], hint: '遺跡の柱や沈没船の陰に寄りそう' },
  { id: 'isomaguro', zone: 'ruins', region: MAP_RUINS, depth: [8, 24], hint: '遺跡の上を、沖から群れで回ってくる' },
  { id: 'madaratarumi', zone: 'ruins', region: MAP_RUINS, depth: [8, 24], hint: '遺跡の石段や柱のまわりに群れる' },
  { id: 'yokosimakurodai', zone: 'ruins', region: MAP_RUINS, depth: [8, 24], hint: '遺跡の石の陰に群れて休む' },
  { id: 'kokuhanara', zone: 'ruins', region: MAP_RUINS, depth: [8, 24], hint: '遺跡の石組みのすき間を住みかにする' },
  { id: 'azahata', zone: 'ruins', region: MAP_RUINS, depth: [10, 24], hint: '遺跡の崩れた石の下にじっとしている' },
  { id: 'sumirenaga', zone: 'bluehole', region: MAP_RIM, depth: [15, 50], hint: 'ブルーホールの壁の深いところに群れる' },
  { id: 'kudagonbe', zone: 'bluehole', region: MAP_RIM, depth: [20, 50], hint: 'ブルーホールの深い壁の、ヤギ（ムチのようなサンゴ）に乗っている' },
  { id: 'hanagonbe', zone: 'bluehole', region: MAP_RIM, depth: [20, 50], hint: 'ブルーホールの壁のくぼみに隠れている' },
  { id: 'kinmemodoki2', zone: 'bluehole', region: MAP_HOLE, depth: [25, 50], hint: 'ブルーホールの鍾乳石の陰に群れる' },
  { id: 'akebonohaze', zone: 'bluehole', region: MAP_HOLE, depth: [40, 55], hint: 'ブルーホールの底の砂地。巣穴の上でホバリングする' },
  { id: 'akamatsukasa', zone: 'cave', region: 'caveSpots', depth: [20, 28], hint: '水中洞窟の暗い通路に群れる。ライトで照らそう' },
  { id: 'hatampo', zone: 'cave', region: 'caveSpots', depth: [20, 28], hint: '水中洞窟の奥に、群れで浮かんでいる' },
  { id: 'sukashitenjiku', zone: 'cave', region: 'caveSpots', depth: [20, 28], hint: '水中洞窟の天井近くに群れる' },
  { id: 'kinmemodoki', zone: 'cave', region: 'caveSpots', depth: [20, 28], hint: '水中洞窟の入口の暗がりに、群れで渦を巻く' },
  // Phase 9 S4: the lagoon's two brackish-water fish move to the estuary (ids unchanged, saves carry over)
  { id: 'bora', zone: 'estuary', region: 'estChannel', depth: [0.3, 5], hint: '河口の澪筋を群れで上り下りする。水面から跳ねることも' },
  { id: 'kurohoshimanjuu', zone: 'estuary', region: 'mangrove', depth: [0.5, 4], hint: 'マングローブの根のあいだに群れる' },
  { id: 'nezumigochi', zone: 'cave', region: 'caveTopSpots', depth: [1, 4], hint: '水中洞窟の上の、浅い白砂の台地' },
  { id: 'kotohiki', zone: 'cave', region: 'caveTopSpots', depth: [1, 4], hint: '水中洞窟の上の浅い砂地を、群れで走り回る' },
  { id: 'kusafugu', zone: 'cave', region: 'caveTopSpots', depth: [1, 4], hint: '水中洞窟の上の浅い砂地。砂にもぐって目だけ出すことも' },
  { id: 'itohikihaze', zone: 'cave', region: 'caveTopSpots', depth: [1, 4], hint: '水中洞窟の上の砂地。巣穴のそばにいる' },
];
function applyMapMoves() {
  const byId = new Map(SPECIES.map((d) => [d.id, d]));
  for (const m of MAP_MOVES) {
    const d = byId.get(m.id);
    if (!d) continue;
    d.zone = m.zone;
    d.region = m.region;
    d.depth = m.depth;
    d.hint = m.hint;
  }
}
applyMapMoves();

/**
 * 修正バッチ2 F9 (30)：鯨骨（whalefall.ts）を深海の掃除屋の住みかに足す。最初の `whale` 個の群れが骨に住む。
 * 群れが 1 つだけの種（グソクムシ以外）は、元の場所を残すため群れ・頭数を増やしてから割り当てる。
 */
const WHALE_HOMES_OF: { id: string; whale: number; groups?: number; count?: number }[] = [
  { id: 'isopod', whale: 3 },
  { id: 'goemonkoshiori', whale: 1, groups: 2 },
  { id: 'sodara', whale: 1 },
  { id: 'kagurazame', whale: 1, groups: 2, count: 2 },
  { id: 'ondenzame', whale: 1, groups: 2, count: 2 },
];
function applyWhaleFall() {
  const byId = new Map(SPECIES.map((d) => [d.id, d]));
  for (const w of WHALE_HOMES_OF) {
    const d = byId.get(w.id);
    if (!d) continue;
    d.whale = w.whale;
    if (w.groups) d.groups = w.groups;
    if (w.count) d.count = w.count;
    if (d.zone === 'deep') d.hint = d.hint.replace(/。?$/, '。鯨骨のまわりにも集まる。');
  }
}
applyWhaleFall();

/** 修正バッチ2 F12b (18)：サメの専用の体（sharks.ts）。 */
/** 専用の体（サメ・ウツボ類）は 399 種のグループに入れない：共有のプラン（blenny・gulper など）から付いた grp を外す（MF-0） */
const withoutGrp = (f: GroupedShape): GroupedShape => { const { grp: _g, ...rest } = f; return rest; };

function applySharkBodies() {
  for (const d of SPECIES) {
    const sp = SHARK_SPEC[d.id];
    if (!sp || !d.fish || d.kind !== 'fish') continue;
    d.fish = { ...withoutGrp(d.fish), shark: sp, ...(sp.drawEye ? { eyes: 0.05, eyeT: 0.93 } : {}) };
  }
}
applySharkBodies();

/** (109) MF-2：タイ・イサキ・フエダイ型の種ごとの上書き（taBodies.ts）。グループの既定 → 下位プラン → これ。 */
function applyTaBodies() {
  for (const d of SPECIES) {
    const o = TA_SPEC[d.id];
    if (!o || !d.fish || d.kind !== 'fish') continue;
    Object.assign(d.fish, o); // 体を作り直さず上書き（プラン名の記録 planOf を保つ）
  }
}
applyTaBodies();

/** (109) MF-3：ベラ・ブダイ型の種ごとの上書き（beBodies.ts）。グループの既定 → 下位プラン → これ。 */
function applyBeBodies() {
  for (const d of SPECIES) {
    const o = BE_SPEC[d.id];
    if (!o || !d.fish || d.kind !== 'fish') continue;
    Object.assign(d.fish, o);
  }
}
applyBeBodies();

/** (109) MF-4：円盤形の種ごとの上書き（chBodies.ts）。個別の指定のツノダシ・トゲチョウチョウウオには、グループの既定の輪郭（`FISH_GROUPS.CH.defaults.outline`）も足す。 */
function applyChBodies() {
  for (const d of SPECIES) {
    if (!d.fish || d.kind !== 'fish') continue;
    const ind = CH_INDIVIDUAL[d.id];
    if (ind) Object.assign(d.fish, { outline: FISH_GROUPS.CH.defaults.outline }, ind);
    const o = CH_SPEC[d.id];
    if (o) Object.assign(d.fish, o);
  }
}
applyChBodies();

/** M-3 (109)：ウツボ・ウナギ・ウミヘビ・リボン型の専用の体（eels.ts）。 */
function applyEelBodies() {
  for (const d of SPECIES) {
    const sp = EEL_SPEC[d.id];
    if (!sp || !d.fish || d.kind !== 'fish') continue;
    d.fish = { ...withoutGrp(d.fish), eel: sp };
  }
}
applyEelBodies();

/** M-6 (109)：特別な形の魚（タツノオトシゴ・ヨウジウオ・ヤガラ・ヘコアユ・フグ・ハコフグ・アンコウ）の専用の体（oddfish.ts）。 */
function applyOddBodies() {
  for (const d of SPECIES) {
    const sp = ODD_SPEC[d.id];
    if (!sp || !d.fish || d.kind !== 'fish') continue;
    d.fish = { ...withoutGrp(d.fish), odd: sp };
  }
}
applyOddBodies();

/** サメか（異尾 または 名前が「〜ザメ／サメ〜／〜ブカ」）。銛漁の食材判定（fishing.ts）と運搬中の攻撃（A-1）が共有する */
export const SHARKISH = (def: SpeciesDef) => def.fish?.tail === 'hetero' || /ザメ|^サメ|サメ$|ブカ$/.test(def.name);

/**
 * A-1 (106)：獲物を運んでいる間は、どのサメも襲ってくる。対象は SHARKISH のうち、もとから aggro のある種と
 * サメでない種（コバンザメ・ギンザメ・ダンクルオステウス）を除いたもの。数値は大きさ比例（設計 §1.2・要確認事項 GD）。
 */
export const CARRY_SHARK = {
  /** サメではない種（SHARKISH に当たるが対象外）。外したい種はここに足すだけ */
  excludeIds: ['kobanzame', 'ginzame', 'dunkleosteus'],
  /** プランクトン食（噛まずに体当たり。要確認事項 GC）。外したいなら excludeIds へ */
  planktonIds: ['whaleshark', 'ubazame'],
  chance: 0.5,
  biteBase: 6, biteK: 8, biteMin: 8, biteMax: 40, planktonBite: 15,
  rangeBase: 8, rangeK: 2, rangeMin: 8, rangeMax: 18,
  speedBase: 2.0, speedK: 0.4, speedMin: 2.2, speedMax: 3.4, planktonSpeed: 2.0,
  /** 運搬中の攻撃で同時に周回・突進する数の上限（全体。要確認事項 GE） */
  maxAtOnce: 2,
  /** 追い払いに要る道具の段：この大きさ（m）以上は大物用水中銃（2）、未満は水中銃（1）。手銛（0）では追い払えない（要確認事項 GG） */
  bigTierSize: 3.5,
};
const _clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
function applyCarryAggro() {
  const C = CARRY_SHARK;
  for (const d of SPECIES) {
    if (d.aggro || C.excludeIds.includes(d.id) || !SHARKISH(d)) continue;
    const plankton = C.planktonIds.includes(d.id);
    d.carryAggro = {
      kind: 'shark', chance: C.chance,
      range: _clamp(Math.round(C.rangeBase + C.rangeK * d.size), C.rangeMin, C.rangeMax),
      bite: plankton ? C.planktonBite : _clamp(Math.round(C.biteBase + C.biteK * d.size), C.biteMin, C.biteMax),
      speed: plankton ? C.planktonSpeed : _clamp(C.speedBase + C.speedK * d.size, C.speedMin, C.speedMax),
    };
  }
}
applyCarryAggro();

/** F3-7 (72)：ウニ漁で突ける図鑑のウニ。食べられる種は点数（バフンウニは高級で 2 点）、食べられない種は刺さる（依頼のウニの値と同じ） */
export const URCHIN_PICK: Record<string, SpeciesDef['urchin']> = {
  murasakiuni: { edible: true, pts: 1, sting: 0, text: '' },
  kitamurasakiuni: { edible: true, pts: 1, sting: 0, text: '' },
  purpleurchin: { edible: true, pts: 1, sting: 0, text: '' },
  bafununi: { edible: true, pts: 2, sting: 0, text: '' },
  gangaze: { edible: false, pts: 0, sting: 10, text: 'ガンガゼの長いトゲが刺さった！ 痛い…（エア -10）' },
  rappauni: { edible: false, pts: 0, sting: 14, text: 'ラッパウニの毒でしびれる！（エア -14）' },
  paipuuni: { edible: false, pts: 0, sting: 8, text: 'パイプウニの太いトゲが刺さった！（エア -8）' },
};
for (const d of SPECIES) { const u = URCHIN_PICK[d.id]; if (u) d.urchin = u; }

/**
 * 修正バッチ2 F11 (32)：天気限定の種（既存種から 8 種。新種は足さない）。★2 以下だけ。
 * 章・撮影依頼・標識の依頼・食堂の注文の対象にはならない（quests.ts / kitchen.ts が `weather` つきを除く）。
 * その天気は `weatherOf` が 60 日以内に必ず 1 回は来るようにしてある（修正バッチ8 (147) 補足で 7 日から 60 日へ）。
 */
const WEATHER_LABEL: Record<WeatherId, string> = { sunny: '晴れ', cloudy: '曇り', rain: '雨', storm: '荒天' };
export const WEATHER_ONLY: { id: string; weather: WeatherId[]; hint: string }[] = [
  { id: 'himetsubameuo', weather: ['rain'], hint: '雨で川の水が増えた日、河口の濁りに群れて現れる。' },
  { id: 'nokogirigazami', weather: ['rain'], hint: '雨の日、マングローブの河口の底を歩き回る。' },
  { id: 'namazu', weather: ['rain'], hint: '雨で水かさが増した日、川の岩陰からのそりと出てくる。' },
  { id: 'unagi', weather: ['rain'], hint: '雨の日、川を下って海へ向かう。' },
  { id: 'yoshikiri', weather: ['storm'], hint: '海が荒れた日、沖の浅いところまで上がってくる。' },
  { id: 'sodeika', weather: ['storm'], hint: '海が荒れた日、沖の表層に浮かび上がる。' },
  { id: 'yureikurage', weather: ['cloudy'], hint: '曇りの日、沖の中層をゆらゆら漂う。' },
  { id: 'ushibanatobiei', weather: ['cloudy'], hint: '曇りの日、沖で群れて泳ぐ。' },
];
function applyWeatherOnly() {
  const byId = new Map(SPECIES.map((d) => [d.id, d]));
  for (const w of WEATHER_ONLY) {
    const d = byId.get(w.id);
    if (!d) continue;
    d.weather = w.weather;
    d.hint = `${w.hint}${w.weather.map((x) => WEATHER_LABEL[x]).join('・')}の日だけ現れる。`;
  }
}
applyWeatherOnly();
balanceZones();

export const SPECIES_BY_ID = new Map(SPECIES.map((s) => [s.id, s]));
export const ZONE_ORDER: ZoneId[] = ['lagoon', 'estuary', 'river', 'reef', 'rocky', 'dropoff', 'offshore', 'kelp', 'cold', 'ruins', 'bluehole', 'cave', 'deep'];
