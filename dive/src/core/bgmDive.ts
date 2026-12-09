/**
 * 潜水中の BGM（12 エリア）。波の音・泡・イルカのような滑る音は入れない。
 * 1 曲ずつ「動機（1 小節の旋律の種）→ 展開の計画 → 伴奏の型・ベースの型・打楽器の型・楽器」を手で決めてある。サンゴ礁の曲は旋律を 8 小節ずつ書き下ろした（`ma`/`mb`、主音から数える）。
 * 作り方は「動機から作る（反復・移高・反行・逆行・拡大・縮小）」「強拍は和音の音、句の終わりは安定音」
 * 「くり返しは 2 回まで、楽器やオクターブを変えて」（音楽づくりのスキル melody-writer・chiptune-composer・game-soundtrack を参考）。
 * 音色は「海の中の音を音楽にした」G11〜G13 の系統（`FAM`：こだま・ソナー・うねり・水玉のような鍵盤打楽器）から、1 エリアの 5 曲が全部ちがう系統になるように選ぶ。
 */
import { type Song, type Bus, sp, nt, padS, swell, ping, hat, taiko, rnd, sn, registerSongs } from './bgm';

/** [楽器, 音量, オクターブ] */
type Ins = [string, number, number?];
/** [伴奏の型, 音量, オクターブ]（楽器は音色の系統 FAM が決める） */
type Acc = [string, number, number?];
/** 音色の系統。lead＝主の旋律、lead2＝2 番目の段・対旋律、acc＝伴奏、aoct＝伴奏のオクターブ、aecho＝伴奏にもこだま、pad＝下に敷く響き、fx＝海の音 */
interface Fam { lead: Ins; lead2: Ins; acc: string; aoct: number; aecho: boolean; pad: string; bass: string; fx: string }
const FAM: Record<string, Fam> = {
  glass: { lead: ['vibraphone', 0.5], lead2: ['celesta', 0.42, -1], acc: 'electric_piano_1', aoct: 1, aecho: true, pad: 'pad_2_warm', bass: 'acoustic_bass', fx: 'ping' },        // G11 水のきらめき
  whale: { lead: ['electric_piano_1', 0.48], lead2: ['vibraphone', 0.44], acc: 'syn:pluck', aoct: 1, aecho: true, pad: 'pad_2_warm', bass: 'fretless_bass', fx: 'swell ping' }, // G12 深い青のうねり
  drop: { lead: ['marimba', 0.5], lead2: ['vibraphone', 0.44], acc: 'kalimba', aoct: 2, aecho: true, pad: 'pad_2_warm', bass: 'acoustic_bass', fx: '' },                       // G13 ゆれる光
  harp: { lead: ['music_box', 0.46, -1], lead2: ['electric_piano_1', 0.45], acc: 'orchestral_harp', aoct: 0, aecho: false, pad: 'pad_7_halo', bass: 'fretless_bass', fx: 'ping' }, // 光の差す静けさ
  bell: { lead: ['electric_piano_2', 0.46], lead2: ['tubular_bells', 0.26, -1], acc: 'vibraphone', aoct: 0, aecho: true, pad: 'pad_8_sweep', bass: 'fretless_bass', fx: 'swell' }, // 遠くの鐘
  sun: { lead: ['kalimba', 0.5], lead2: ['steel_drums', 0.36], acc: 'electric_piano_2', aoct: 0, aecho: false, pad: 'pad_7_halo', bass: 'acoustic_bass', fx: 'ping' },        // 日なたの浅瀬
  ice: { lead: ['celesta', 0.44], lead2: ['music_box', 0.36, -1], acc: 'vibraphone', aoct: 0, aecho: true, pad: 'pad_8_sweep', bass: 'fretless_bass', fx: '' },               // 氷の粒（冷たい高音）
  frost: { lead: ['music_box', 0.42, -1], lead2: ['tubular_bells', 0.24, -1], acc: 'celesta', aoct: 0, aecho: true, pad: 'pad_7_halo', bass: 'fretless_bass', fx: '' },      // 凍った鈴
  cave: { lead: ['electric_piano_2', 0.46], lead2: ['marimba', 0.42, -1], acc: 'syn:pluck', aoct: 0, aecho: true, pad: 'pad_8_sweep', bass: 'fretless_bass', fx: 'drip' },  // 洞窟（しずくが落ちる）
  nylon: { lead: ['acoustic_guitar_nylon', 0.5], lead2: ['kalimba', 0.42], acc: 'acoustic_guitar_nylon', aoct: 0, aecho: false, pad: 'pad_2_warm', bass: 'acoustic_bass', fx: '' }, // 木陰のギター
  steel: { lead: ['acoustic_guitar_steel', 0.44], lead2: ['electric_piano_1', 0.44], acc: 'acoustic_guitar_nylon', aoct: 0, aecho: false, pad: 'pad_7_halo', bass: 'electric_bass_finger', fx: '' }, // 流れのギター
  wood: { lead: ['steel_drums', 0.38], lead2: ['marimba', 0.46], acc: 'acoustic_guitar_steel', aoct: 0, aecho: false, pad: 'pad_2_warm', bass: 'electric_bass_finger', fx: '' }, // 岸辺の木と金属
};
interface Rec {
  /** 音色の系統（FAM） */ f: string;
  n: string; key: number; sc: string; bpm: number;
  /** 拍子：3・4・5、6 は 8 分の 6、7 は 8 分の 7（拍＝8 分音符。bpm も 8 分音符で数える） */
  m: number;
  /** 和音の進行（PROGS の番号） */ pr?: number;
  /** 動機 A・B：「度数/長さ」を空白で区切る（度数は和音の根音からの音階の段。0 根音・2 三度・4 五度・7 オクターブ。r は休み） */
  a?: string; b?: string;
  /** A 部・B 部の 8 小節の計画。A/B＝動機、+n/-n 移高、i 反行、r 逆行、d 縮小、g 拡大、c 安定音で終わる、q 開いて終わる、o/u オクターブ上下、f 前半だけ。H＝和音の音を伸ばす、- 休み */
  pa?: string; pb?: string;
  /** 書き下ろしの旋律 A 部・B 部（ma/mb があればこちらを使い、動機と計画は使わない）。8 小節を「|」で区切る。度数は主音からの音階の段（0 主音・7 オクターブ上。r は休み） */
  ma?: string; mb?: string;
  /** 書き下ろしの旋律に合わせた和音の進行 A 部・B 部（8 小節ぶんの度数） */
  pA?: number[]; pB?: number[];
  acc: Acc; acc2?: Acc;
  bass?: [string, number];
  perc?: string; lp?: number;
  /** 海の音を系統（FAM）の既定から差し替える（swell・ping・drip＝洞窟のしずく） */
  fx?: string;
  /** 段の並び（8 小節ずつ）。大文字＝主の楽器、小文字＝2 番目の楽器＋対旋律 */
  form?: string;
}

/** 和音の進行 [A 部, B 部]（度数。音階の上に 3 度で積む） */
const PROGS: [number[], number[]][] = [
  [[0, 4, 5, 3, 0, 4, 3, 4], [5, 3, 0, 4, 5, 3, 1, 4]],   // 0 長調の王道
  [[0, 1, 0, 1, 5, 4, 1, 4], [3, 1, 5, 4, 3, 1, 4, 4]],   // 1 リディア（浮く II）
  [[0, 6, 3, 0, 0, 6, 3, 4], [3, 0, 6, 3, 4, 6, 0, 4]],   // 2 ミクソリディア（♭VII）
  [[0, 3, 0, 3, 0, 3, 6, 4], [2, 3, 5, 4, 2, 3, 1, 4]],   // 3 ドリアン（i–IV の行き来）
  [[0, 5, 2, 6, 0, 5, 3, 4], [3, 0, 5, 6, 3, 0, 4, 4]],   // 4 短調（i VI III VII）
  [[0, 1, 0, 1, 0, 6, 1, 0], [5, 6, 0, 1, 5, 3, 1, 0]],   // 5 フリジア（♭II）
  [[1, 4, 0, 5, 1, 4, 0, 0], [3, 2, 1, 4, 3, 6, 1, 4]],   // 6 ii–V–I（ジャズ風）
  [[0, 3, 0, 4, 0, 3, 4, 0], [5, 3, 0, 4, 5, 1, 4, 4]],   // 7 ワルツ
  [[0, 0, 5, 5, 0, 0, 6, 6], [5, 5, 3, 3, 0, 0, 6, 4]],   // 8 二つの和音を往き来（深い所）
  [[0, 6, 5, 4, 3, 2, 1, 4], [5, 4, 3, 2, 1, 4, 0, 4]],   // 9 下っていく
];

// ───── 12 エリアの曲 ─────
const AREAS: { id: string; name: string; recs: Rec[] }[] = [
  // ラグーン・サンゴ礁・ドロップオフ・海底遺跡は採用曲。ほかは候補 5 曲ずつ（旋律は 8 小節ずつ書き下ろし、主音から数える）
  { id: 'lagoon', name: '浅瀬ラグーン', recs: [
    { f: 'glass', n: 'こもれびの泡', key: 62, sc: 'lyd', bpm: 180, m: 6, pr: 1, a: '0/1 2/1 4/1 7/3', b: '6/2 4/1 2/3', pa: 'A B A+1 Bq A B Ar Bc', pb: 'B B+1 A Ai B Bi A Hc',
      acc: ['roll', 0.28], bass: ['root', 0.4] },
  ] },
  { id: 'reef', name: 'サンゴ礁', recs: [
    { f: 'glass', n: 'リーフの朝', key: 65, sc: 'maj', bpm: 100, m: 4, pA: [0, 2, 5, 3, 0, 2, 3, 4], pB: [3, 4, 2, 5, 1, 4, 0, 4],
      ma: '2/1 2/.5 3/.5 4/1 2/1 | 4/1.5 3/.5 2/1 r/1 | 0/.5 1/.5 2/1 5/1 4/1 | 3/3 r/1 | 2/1 2/.5 3/.5 4/1 7/1 | 6/1.5 4/.5 4/2 | 5/1 4/1 3/1 2/1 | 1/3 r/1',
      mb: '5/.5 5/.5 5/.5 4/.5 5/2 | 6/.5 6/.5 6/.5 5/.5 4/2 | 4/1 2/1 6/1 4/1 | 5/3 r/1 | 3/.5 3/.5 3/.5 1/.5 3/1 5/1 | 4/2 6/1 8/1 | 7/2 4/1 2/1 | 1/2 4/1 r/1',
      acc: ['broken', 0.18], bass: ['walk', 0.38] },
  ] },
  { id: 'rocky', name: '岩礁', recs: [
    { f: 'drop', n: 'イソギンチャクのゆらぎ', key: 62, sc: 'dor', bpm: 92, m: 4, pA: [0, 3, 0, 3, 6, 3, 0, 4], pB: [2, 3, 6, 0, 2, 3, 4, 4],
      ma: '0/.5 2/.5 r/.5 3/.5 4/1 3/.5 2/.5 | 0/2 r/1 -1/.5 0/.5 | 2/.5 4/.5 r/.5 5/.5 6/1 5/.5 4/.5 | 3/3 r/1 | 4/.5 4/.5 r/.5 3/.5 4/1 6/1 | 5/1.5 4/.5 3/2 | 2/.5 3/.5 4/.5 2/.5 1/1 -1/1 | 0/3 r/1',
      mb: '7/1 r/.5 6/.5 7/1 4/1 | 5/1 r/.5 4/.5 3/2 | 6/1 r/.5 5/.5 6/1 3/1 | 4/3 r/1 | 2/.5 3/.5 4/.5 5/.5 6/.5 5/.5 4/1 | 3/.5 4/.5 2/1 0/2 | 1/1 2/1 4/1 3/1 | 4/3 r/1',
      acc: ['ost', 0.18], bass: ['pulse', 0.4], perc: 'hand' },
    { f: 'nylon', n: 'カサゴの昼寝', key: 60, sc: 'mix', bpm: 132, m: 6, pA: [0, 0, 6, 6, 3, 3, 4, 4], pB: [3, 4, 0, 5, 3, 6, 4, 4],
      ma: '4/3 5/1 4/2 | 2/3 0/3 | 1/2 2/1 3/2 4/1 | 6/6 | 4/3 5/1 4/2 | 7/3 6/2 4/1 | 3/2 2/1 1/2 -1/1 | 0/6',
      mb: '7/2 8/1 7/2 6/1 | 4/3 r/3 | 6/2 7/1 6/2 4/1 | 3/3 r/3 | 2/1 3/1 4/1 6/2 7/1 | 9/3 8/2 7/1 | 6/2 4/1 3/2 1/1 | 4/6',
      acc: ['broken', 0.16], bass: ['root', 0.4] },
    { f: 'wood', n: '潮だまりの散歩', key: 64, sc: 'dor', bpm: 100, m: 3, pA: [0, 3, 0, 3, 2, 6, 4, 4], pB: [2, 6, 3, 0, 2, 6, 4, 4],
      ma: '0/1 0/.5 1/.5 2/1 | 4/2 3/1 | 2/1 2/.5 3/.5 4/1 | 1/3 | 4/1 4/.5 5/.5 6/1 | 7/2 6/.5 5/.5 | 4/1 3/1 1/1 | 0/3',
      mb: '7/2 9/1 | 8/1 7/1 6/1 | 6/2 8/1 | 7/1 6/1 4/1 | 4/1.5 5/.5 4/1 | 3/1 2/1 1/1 | 2/1 -1/1 1/1 | 0/2 r/1',
      acc: ['waltz', 0.16], bass: ['waltz', 0.38] },
    { f: 'bell', n: '岩かげのかくれんぼ', key: 62, sc: 'mix', bpm: 96, m: 5, pA: [0, 6, 0, 6, 3, 3, 6, 4], pB: [3, 0, 6, 3, 3, 0, 4, 4],
      ma: '0/1 2/1 4/1 3/1 2/1 | 1/1.5 2/.5 0/1 r/2 | 4/1 6/1 7/1 6/1 4/1 | 5/3 r/2 | 7/1 6/1 4/1 6/1 5/1 | 3/1.5 4/.5 2/1 r/2 | 1/1 2/1 3/1 4/1 1/1 | 0/3 r/2',
      mb: '9/2 7/1 8/2 | 6/2 4/1 r/2 | 7/2 5/1 6/2 | 4/3 r/2 | 4/.5 5/.5 6/1 7/1 9/2 | 8/1 7/1 6/1 4/2 | 3/1 4/1 2/1 1/2 | 4/3 r/2',
      acc: ['arp', 0.14], bass: ['root', 0.38] },
    { f: 'sun', n: 'タイドプール', key: 65, sc: 'dor', bpm: 100, m: 4, pA: [0, 0, 6, 6, 0, 0, 3, 4], pB: [3, 3, 0, 0, 1, 1, 4, 4],
      ma: 'r/.5 4/.5 4/.5 2/.5 r/.5 4/.5 5/1 | 4/.5 2/.5 r/1 r/2 | r/.5 3/.5 3/.5 1/.5 r/.5 3/.5 4/1 | 2/4 | r/.5 4/.5 4/.5 6/.5 r/.5 7/.5 6/1 | 4/.5 3/.5 r/1 2/.5 3/.5 4/1 | 2/1.5 1/.5 0/1 1/1 | -1/2 0/2',
      mb: '6/1 4/1 6/1.5 7/.5 | 4/2 r/2 | 5/1 3/1 5/1.5 6/.5 | 3/2 r/2 | 2/.5 3/.5 4/1 6/.5 7/.5 8/1 | 7/1.5 6/.5 4/2 | 3/1 2/.5 1/.5 2/1 4/1 | 0/3 r/1',
      acc: ['bossa', 0.14], bass: ['sync', 0.38], perc: 'shaker' },
  ] },
  { id: 'dropoff', name: 'ドロップオフ', recs: [
    { f: 'bell', n: '大物の気配', key: 62, sc: 'min', bpm: 72, m: 4, pr: 4, a: '0/2 2/1 1/1', b: '4/3 2/1', pa: '- A - A+1 B B+1 Ai Hc', pb: 'B B-1 A A+1 B Bi A Hc',
      acc: ['ost', 0.2, -1], bass: ['pulse', 0.4], perc: 'taiko', lp: 4500 },
  ] },
  { id: 'cold', name: '流氷の入り江', recs: [
    { f: 'ice', n: '氷の下の光', key: 69, sc: 'lyd', bpm: 84, m: 3, pA: [0, 1, 0, 1, 4, 1, 0, 1], pB: [5, 1, 2, 0, 5, 1, 4, 4],
      ma: '4/3 | 5/1 4/1 1/1 | 2/3 | r/1 0/1 1/1 | 4/2 7/1 | 6/3 | 5/1 4/1 2/1 | 3/2 r/1',
      mb: '7/2 8/1 | 9/3 | 8/1 7/1 4/1 | 5/3 | 4/1 2/1 4/1 | 7/2 6/1 | 5/1.5 4/.5 1/1 | 0/2 r/1',
      acc: ['pad', 0.12], acc2: ['trem', 0.08], bass: ['drone', 0.32] },
    { f: 'frost', n: '凍える鈴', key: 64, sc: 'min', bpm: 70, m: 4, pA: [0, 5, 3, 4, 0, 5, 6, 4], pB: [5, 6, 0, 0, 3, 6, 4, 4],
      ma: '7/1 6/1 4/1 2/1 | 3/2 2/2 | 5/1 4/1 2/1 0/1 | 1/4 | 7/1 6/1 4/1 6/1 | 9/2 7/2 | 6/1 4/1 3/1 1/1 | 2/4',
      mb: '4/.5 5/.5 4/1 r/1 9/1 | 8/2 7/2 | 2/.5 3/.5 2/1 r/1 7/1 | 6/2 4/2 | 5/1 6/1 7/1 8/1 | 9/3 7/1 | 6/1 4/1 1/1 -1/1 | 0/4',
      acc: ['arp', 0.14], bass: ['root', 0.34] },
    { f: 'bell', n: '白い息', key: 62, sc: 'dor', bpm: 120, m: 6, pA: [0, 0, 3, 3, 6, 6, 4, 4], pB: [2, 3, 0, 6, 2, 3, 4, 4],
      ma: '0/3 2/3 | 4/5 r/1 | 3/2 4/1 5/3 | 4/6 | 7/3 6/2 4/1 | 3/3 2/3 | 1/2 2/1 3/2 1/1 | 0/6',
      mb: '4/3 7/3 | 9/5 r/1 | 8/2 7/1 6/3 | 4/6 | 6/2 7/1 8/3 | 7/3 6/3 | 4/2 3/1 2/2 1/1 | 4/6',
      acc: ['bell', 0.16], acc2: ['pad', 0.1], bass: ['root', 0.36] },
    { f: 'ice', n: '流氷のきしみ', key: 66, sc: 'min', bpm: 76, m: 4, pA: [0, 0, 5, 5, 3, 3, 4, 4], pB: [5, 3, 0, 4, 5, 3, 6, 4],
      ma: '4/1 5/1 4/2 | 4/1 5/1 7/2 | 6/1 5/1 4/1 3/1 | 4/4 | 2/1 3/1 2/2 | 2/1 3/1 5/2 | 4/1 3/1 2/1 1/1 | 0/4',
      mb: '7/2 r/.5 7/.5 8/1 | 7/1.5 5/.5 4/2 | 5/2 r/.5 5/.5 6/1 | 5/1.5 3/.5 2/2 | 4/1 5/1 6/1 7/1 | 8/2 9/2 | 7/1 5/1 4/1 1/1 | 4/4',
      acc: ['trem', 0.08], acc2: ['pad', 0.1], bass: ['drone', 0.34] },
    { f: 'frost', n: 'オーロラの影', key: 60, sc: 'lyd', bpm: 66, m: 5, pA: [0, 0, 1, 1, 0, 0, 4, 1], pB: [5, 5, 1, 1, 2, 2, 4, 4],
      ma: '0/2 4/3 | 3/2 2/1 1/2 | 2/2 6/3 | 4/5 | 7/2 6/1 4/2 | 5/2 4/1 3/2 | 4/1 3/1 2/1 1/2 | 0/5',
      mb: '9/3 8/2 | 7/2 4/3 | 8/3 7/2 | 6/5 | 4/1 6/1 8/1 7/2 | 6/2 4/3 | 3/2 2/1 1/2 | 4/5',
      acc: ['pad', 0.12], acc2: ['bell', 0.1], bass: ['drone', 0.3] },
  ] },
  { id: 'ruins', name: '海底遺跡', recs: [
    { f: 'whale', n: '岩のすきま', key: 57, sc: 'dor', bpm: 88, m: 4, pr: 3, a: '0/.5 r/.5 0/.5 1/.5 2/.5 r/.5 4/1', b: '2/.5 1/.5 0/.5 -1/.5 0/2', pa: 'A A B Bc A A+1 B Bc', pb: 'B+2 B+1 A A-1 B B Ai Hc',
      acc: ['ost', 0.22], bass: ['pulse', 0.45], perc: 'clock', lp: 4500 },
  ] },
  { id: 'bluehole', name: 'ブルーホール', recs: [
    { f: 'harp', n: '青の深淵', key: 62, sc: 'min', bpm: 112, m: 6, pA: [0, 5, 2, 6, 0, 5, 3, 4], pB: [5, 3, 0, 4, 5, 3, 6, 4],
      ma: '4/2 3/1 4/2 7/1 | 6/3 4/3 | 2/2 1/1 2/2 6/1 | 4/3 r/3 | 4/2 3/1 4/2 9/1 | 8/3 7/2 6/1 | 5/2 4/1 3/2 2/1 | 1/6',
      mb: '7/5 6/1 | 5/3 2/3 | 4/5 3/1 | 2/3 0/3 | 5/2 6/1 7/3 | 9/3 7/3 | 8/2 7/1 6/2 5/1 | 4/6',
      acc: ['roll', 0.16], bass: ['root', 0.38], lp: 5000 },
    { f: 'whale', n: '底なしの夢', key: 60, sc: 'dor', bpm: 70, m: 4, pA: [0, 3, 0, 3, 6, 2, 6, 4], pB: [2, 6, 3, 0, 2, 6, 4, 4],
      ma: '0/1.5 2/.5 4/2 | 3/1.5 2/.5 1/2 | 2/1.5 4/.5 6/2 | 5/4 | 4/1.5 5/.5 7/2 | 6/1.5 5/.5 4/1 3/1 | 2/1 1/1 -1/1 1/1 | 0/4',
      mb: '7/3 8/1 | 9/2 7/2 | 6/3 7/1 | 8/2 6/2 | 5/1 6/1 7/1 9/1 | 11/2 9/1 7/1 | 6/1 5/1 4/1 2/1 | 4/4',
      acc: ['pad', 0.12], acc2: ['arp', 0.08], bass: ['root', 0.38], lp: 4500 },
    { f: 'bell', n: '光の届く最後の場所', key: 57, sc: 'min', bpm: 90, m: 3, pA: [0, 2, 5, 6, 0, 2, 3, 4], pB: [5, 6, 2, 2, 5, 6, 4, 4],
      ma: '0/1 4/1 7/1 | 6/2 4/1 | 2/1 4/1 6/1 | 5/2 r/1 | 4/1 5/1 7/1 | 9/2 7/1 | 8/1 7/1 5/1 | 4/2 r/1',
      mb: '9/3 | 8/1 6/1 4/1 | 7/3 | 6/1 4/1 2/1 | 5/2 6/1 | 7/2 4/1 | 3/1 2/1 1/1 | 0/3',
      acc: ['waltz', 0.14], bass: ['waltz', 0.36], lp: 4500 },
    { f: 'nylon', n: '沈む星', key: 64, sc: 'min', bpm: 76, m: 4, pA: [0, 6, 5, 4, 3, 2, 1, 4], pB: [5, 4, 3, 2, 1, 4, 0, 4],
      ma: '7/2 6/1 4/1 | 6/2 5/1 3/1 | 5/2 4/1 2/1 | 4/2 1/2 | 3/1 4/1 5/1 3/1 | 2/1 3/1 4/1 2/1 | 1/1 2/1 3/1 1/1 | 1/2 r/2',
      mb: 'r/.5 4/.5 5/.5 7/.5 9/2 | 8/1 7/1 5/2 | r/.5 3/.5 4/.5 5/.5 7/2 | 6/1 5/1 4/2 | r/.5 2/.5 3/.5 4/.5 6/1 5/1 | 4/1 3/1 2/2 | 3/1 2/1 1/1 -1/1 | 0/4',
      acc: ['arp', 0.14], bass: ['root', 0.38], lp: 4500 },
    { f: 'frost', n: '青い大聖堂', key: 57, sc: 'dor', bpm: 62, m: 4, pA: [0, 0, 6, 6, 3, 3, 4, 4], pB: [2, 2, 6, 6, 3, 3, 0, 0],
      ma: '4/4 | 3/2 2/2 | 4/3 6/1 | 5/4 | 7/4 | 6/2 5/2 | 4/2 3/1 1/1 | 2/4',
      mb: '9/2 8/2 | 7/2 6/2 | 8/2 7/2 | 6/2 5/2 | 4/1 5/1 6/1 7/1 | 8/2 9/2 | 7/1.5 6/.5 5/1 3/1 | 4/4',
      acc: ['block', 0.16], acc2: ['pad', 0.1], bass: ['root', 0.36], lp: 5000 },
  ] },
  { id: 'cave', name: '水中洞窟', recs: [
    { f: 'cave', n: 'しずくの回廊', key: 57, sc: 'min', bpm: 66, m: 4, pA: [0, 0, 5, 5, 0, 0, 1, 4], pB: [5, 5, 3, 3, 1, 1, 4, 4],
      ma: 'r/2 0/1 1/1 | 2/3 r/1 | r/2 2/1 3/1 | 1/3 r/1 | r/1 4/1 5/1 4/1 | 2/2 3/1 1/1 | 0/1 -1/1 0/1 1/1 | 0/4',
      mb: '5/2 4/1 5/1 | 7/3 r/1 | 6/2 5/1 6/1 | 4/3 r/1 | 3/1 4/1 5/1 6/1 | 7/1.5 6/.5 5/2 | 4/1 2/1 1/1 -1/1 | 0/4',
      acc: ['ost', 0.16, -1], bass: ['pulse', 0.38], lp: 3800 },
    { f: 'whale', n: 'セノーテの闇', key: 52, sc: 'phr', bpm: 108, m: 6, pA: [0, 1, 0, 1, 0, 6, 1, 0], pB: [5, 6, 0, 1, 5, 3, 1, 0],
      ma: '0/3 1/2 0/1 | -1/6 | 0/2 1/1 2/2 1/1 | 0/6 | 4/3 5/2 4/1 | 2/3 1/3 | 2/2 1/1 0/2 -1/1 | 0/6',
      mb: '7/3 8/2 7/1 | 5/6 | 4/2 5/1 6/2 5/1 | 4/6 | 2/3 4/2 5/1 | 6/3 5/3 | 4/2 2/1 1/2 -1/1 | 0/6',
      acc: ['drone', 0.12], acc2: ['roll', 0.08], bass: ['drone', 0.38], lp: 3800, fx: 'swell drip' },
    { f: 'cave', n: '行き止まりの影', key: 52, sc: 'phr', bpm: 72, m: 5, pA: [0, 0, 1, 1, 0, 0, 6, 1], pB: [5, 5, 6, 6, 3, 3, 1, 1],
      ma: '0/1 0/1 1/1 r/2 | 0/1 0/1 -1/1 r/2 | 0/1 0/1 1/1 2/1 1/1 | 0/5 | 4/1 4/1 5/1 r/2 | 4/1 2/1 1/1 r/2 | 2/1 1/1 0/1 -1/1 -2/1 | -1/5',
      mb: '5/2 4/1 5/2 | 7/3 r/2 | 6/2 5/1 4/2 | 5/3 r/2 | 1/1 2/1 4/1 5/1 7/1 | 8/3 7/2 | 5/1 4/1 2/1 1/2 | 0/5',
      acc: ['pulse', 0.12, -1], bass: ['drone', 0.38], perc: 'taiko', lp: 3800 },
    { f: 'bell', n: '鍾乳石のこだま', key: 59, sc: 'min', bpm: 78, m: 3, pA: [0, 4, 5, 1, 0, 4, 3, 4], pB: [3, 0, 5, 4, 3, 0, 1, 4],
      ma: '4/2 3/1 | 2/1 1/1 0/1 | 1/2 2/1 | 4/3 | 7/2 6/1 | 5/1 4/1 3/1 | 4/2 1/1 | 2/3',
      mb: 'r/1 9/1 8/1 | 7/3 | r/1 7/1 6/1 | 5/3 | 4/1 5/1 6/1 | 7/1.5 6/.5 4/1 | 3/1 1/1 -1/1 | 0/3',
      acc: ['bell', 0.16], bass: ['waltz', 0.36], lp: 4000, fx: 'swell drip' },
    { f: 'drop', n: 'せまい通路', key: 55, sc: 'min', bpm: 84, m: 4, pA: [0, 0, 0, 0, 5, 5, 4, 4], pB: [3, 3, 0, 0, 5, 5, 4, 4],
      ma: '0/.5 0/.5 1/.5 0/.5 r/1 -1/1 | 0/.5 0/.5 1/.5 2/.5 r/2 | 0/.5 0/.5 1/.5 0/.5 r/1 3/1 | 2/3 r/1 | 4/.5 4/.5 5/.5 4/.5 r/1 2/1 | 4/.5 4/.5 5/.5 6/.5 r/2 | 7/.5 6/.5 5/.5 4/.5 3/.5 2/.5 1/1 | 1/3 r/1',
      mb: '3/2 4/2 | 5/1.5 4/.5 3/2 | 0/2 1/2 | 2/1.5 1/.5 0/2 | 5/2 6/2 | 7/1.5 6/.5 5/2 | 4/1 3/1 2/1 1/1 | -1/4',
      acc: ['broken', 0.16, -1], bass: ['pulse', 0.4], perc: 'rim', lp: 3600, fx: 'drip' },
  ] },
  { id: 'kelp', name: '海藻の森', recs: [
    { f: 'drop', n: 'ゆれる森', key: 65, sc: 'mix', bpm: 144, m: 6, pA: [0, 6, 3, 0, 0, 6, 3, 4], pB: [3, 3, 0, 0, 6, 6, 4, 4],
      ma: '2/2 4/1 3/2 2/1 | 1/2 2/1 0/3 | 2/2 4/1 3/2 2/1 | 4/6 | 5/2 7/1 6/2 5/1 | 4/2 5/1 3/3 | 2/2 3/1 4/2 1/1 | 0/6',
      mb: '4/1 5/1 6/1 7/3 | 6/1 5/1 4/1 3/3 | 4/1 5/1 6/1 8/3 | 7/6 | 9/3 8/3 | 7/3 6/3 | 5/2 4/1 3/2 2/1 | 4/6',
      acc: ['arp', 0.14], bass: ['root', 0.38] },
    { f: 'nylon', n: 'ラッコの寝床', key: 62, sc: 'maj', bpm: 96, m: 3, pA: [0, 3, 0, 4, 0, 3, 4, 0], pB: [5, 3, 0, 4, 5, 1, 4, 4],
      ma: '2/2 1/1 | 0/1 1/1 4/1 | 3/2 2/1 | 1/3 | 2/2 1/1 | 0/1 4/1 7/1 | 6/1 5/1 4/1 | 2/3',
      mb: '5/2 4/1 | 3/2 5/1 | 4/2 2/1 | 0/3 | 5/1 6/1 7/1 | 8/2 6/1 | 5/1 4/1 1/1 | 4/3',
      acc: ['waltz', 0.14], bass: ['waltz', 0.36] },
    { f: 'harp', n: 'こもれびのケルプ', key: 67, sc: 'mix', bpm: 80, m: 4, pA: [0, 3, 6, 0, 0, 3, 6, 4], pB: [3, 4, 0, 6, 3, 1, 4, 4],
      ma: '4/3 3/.5 2/.5 | 3/2 1/2 | 2/3 1/.5 0/.5 | 1/4 | 4/3 5/.5 6/.5 | 7/2 6/1 5/1 | 4/1 3/1 2/1 1/1 | 0/4',
      mb: 'r/1 7/1 9/1 7/1 | 6/3 r/1 | r/1 6/1 8/1 6/1 | 5/3 r/1 | r/1 4/1 6/1 4/1 | 3/2 5/2 | 4/1 3/1 2/1 1/1 | 4/4',
      acc: ['broken', 0.14], bass: ['root', 0.36] },
    { f: 'whale', n: '森の奥へ', key: 62, sc: 'dor', bpm: 90, m: 4, pA: [0, 3, 0, 3, 0, 3, 6, 4], pB: [2, 3, 2, 3, 6, 6, 4, 4],
      ma: '0/1 1/.5 2/.5 r/1 4/1 | 3/1 2/.5 1/.5 r/2 | 0/1 1/.5 2/.5 r/1 5/1 | 4/1 3/.5 2/.5 r/2 | 4/1 5/.5 6/.5 r/1 7/1 | 6/1 5/.5 4/.5 r/1 3/1 | 2/1 1/1 -1/1 1/1 | 0/2 r/2',
      mb: '7/1.5 6/.5 4/1 r/1 | 6/1.5 5/.5 3/1 r/1 | 5/1.5 4/.5 2/1 r/1 | 4/.5 3/.5 2/.5 1/.5 2/2 | 3/1 4/1 5/1 6/1 | 7/2 9/2 | 8/1 7/1 6/1 4/1 | 4/2 r/2',
      acc: ['off', 0.14], bass: ['walk', 0.38], perc: 'brush' },
    { f: 'sun', n: 'ゆらめく柱', key: 60, sc: 'mix', bpm: 100, m: 5, pA: [0, 0, 6, 6, 3, 3, 0, 0], pB: [3, 4, 0, 6, 3, 4, 4, 4],
      ma: '4/1 2/1 4/1 5/1 4/1 | 2/2 r/3 | 3/1 1/1 3/1 4/1 3/1 | 1/2 r/3 | 4/1 2/1 4/1 6/1 7/1 | 6/2 4/3 | 3/1 2/1 1/1 2/1 1/1 | 0/2 r/3',
      mb: '7/2 9/1 8/1 7/1 | 6/2 4/1 5/1 6/1 | 7/2 5/1 4/1 3/1 | 4/5 | 2/2 4/1 5/1 7/1 | 8/2 7/1 6/1 5/1 | 4/2 3/1 2/1 1/1 | 0/5',
      acc: ['ost', 0.12], bass: ['pulse', 0.36], perc: 'shaker' },
  ] },
  { id: 'estuary', name: '河口', recs: [
    { f: 'steel', n: 'マングローブの根', key: 62, sc: 'dor', bpm: 96, m: 4, pA: [0, 0, 3, 3, 0, 0, 6, 4], pB: [2, 2, 3, 3, 6, 6, 4, 4],
      ma: 'r/.5 0/.5 2/.5 3/.5 4/1 r/1 | r/.5 4/.5 3/.5 2/.5 0/1 r/1 | r/.5 2/.5 3/.5 4/.5 6/1 r/1 | 5/1 4/1 3/2 | r/.5 0/.5 2/.5 3/.5 4/1 7/1 | 6/1 4/1 r/2 | 3/1 2/1 1/1 -1/1 | 0/3 r/1',
      mb: '7/2 6/1 4/1 | 5/2 4/1 2/1 | 3/1 4/1 5/1 7/1 | 6/3 r/1 | 4/1.5 5/.5 4/1 2/1 | 3/1.5 4/.5 3/1 1/1 | 2/1 3/1 4/1 5/1 | 4/3 r/1',
      acc: ['strum', 0.1], bass: ['reggae', 0.4] },
    { f: 'wood', n: '満ち潮', key: 63, sc: 'mix', bpm: 150, m: 6, pA: [0, 0, 6, 6, 0, 0, 3, 4], pB: [3, 3, 6, 6, 0, 0, 4, 4],
      ma: '0/1 1/1 2/1 3/2 4/1 | 2/6 | 1/1 2/1 3/1 4/2 5/1 | 3/6 | 2/1 3/1 4/1 5/2 6/1 | 7/3 6/3 | 4/2 3/1 2/2 1/1 | 0/6',
      mb: '7/2 r/1 7/2 6/1 | 5/2 r/1 4/3 | 6/2 r/1 6/2 5/1 | 4/3 2/3 | 3/2 4/1 5/2 6/1 | 7/2 8/1 9/3 | 8/2 7/1 6/2 4/1 | 4/6',
      acc: ['roll', 0.12], bass: ['root', 0.38] },
    { f: 'drop', n: '干潟の足あと', key: 64, sc: 'maj', bpm: 104, m: 4, pA: [0, 4, 5, 3, 0, 4, 3, 4], pB: [3, 4, 0, 5, 1, 4, 0, 4],
      ma: '2/.5 r/.5 2/.5 r/.5 1/.5 r/.5 0/1 | 4/.5 r/.5 4/.5 r/.5 3/.5 r/.5 2/1 | 5/.5 r/.5 5/.5 r/.5 4/.5 r/.5 3/.5 4/.5 | 2/3 r/1 | 2/.5 r/.5 2/.5 r/.5 1/.5 r/.5 0/1 | 6/.5 r/.5 6/.5 r/.5 5/.5 r/.5 4/1 | 3/.5 4/.5 5/.5 3/.5 2/1 1/1 | 0/3 r/1',
      mb: '5/1.5 6/.5 7/2 | 6/1.5 5/.5 4/2 | 4/1.5 5/.5 6/2 | 5/1.5 4/.5 3/2 | 2/1 4/1 6/1 8/1 | 7/1.5 5/.5 4/2 | 3/1 2/1 1/1 2/1 | 4/3 r/1',
      acc: ['bossa', 0.12], bass: ['sync', 0.38], perc: 'shaker' },
    { f: 'nylon', n: '汽水のまどろみ', key: 59, sc: 'mix', bpm: 88, m: 3, pA: [0, 6, 0, 6, 3, 3, 4, 4], pB: [3, 0, 6, 3, 1, 4, 0, 4],
      ma: '4/1.5 3/.5 2/1 | 3/1.5 2/.5 1/1 | 2/1.5 1/.5 0/1 | 1/3 | 4/1.5 5/.5 6/1 | 7/1.5 6/.5 4/1 | 3/1 2/1 1/1 | 0/3',
      mb: '6/3 | 5/1 4/1 3/1 | 4/2 6/1 | 5/3 | 7/2 6/.5 5/.5 | 4/2 2/1 | 3/1 1/1 -1/1 | 0/3',
      acc: ['arp', 0.12], bass: ['waltz', 0.36] },
    { f: 'sun', n: 'ハゼの巣穴', key: 65, sc: 'mix', bpm: 100, m: 4, pA: [0, 6, 0, 6, 3, 4, 0, 4], pB: [3, 3, 0, 0, 6, 6, 4, 4],
      ma: '0/.5 0/.5 r/1 4/.5 4/.5 r/1 | 3/.5 2/.5 1/.5 2/.5 r/2 | 0/.5 0/.5 r/1 5/.5 5/.5 r/1 | 4/.5 3/.5 2/.5 3/.5 r/2 | 7/.5 7/.5 r/1 6/.5 6/.5 r/1 | 5/.5 4/.5 3/.5 4/.5 5/2 | 6/.5 5/.5 4/.5 3/.5 2/.5 1/.5 2/1 | 0/3 r/1',
      mb: '4/1 r/.5 6/.5 r/.5 7/.5 r/1 | 6/1 r/.5 4/.5 r/.5 3/.5 r/1 | 2/1 r/.5 4/.5 r/.5 5/.5 r/1 | 4/2 r/2 | 1/.5 2/.5 3/.5 4/.5 5/.5 6/.5 7/1 | 8/2 6/2 | 7/1 5/1 4/1 1/1 | 4/3 r/1',
      acc: ['off2', 0.12], bass: ['oct', 0.3], perc: 'hand' },
  ] },
  { id: 'river', name: '川', recs: [
    { f: 'steel', n: '瀬の流れ', key: 67, sc: 'maj', bpm: 168, m: 6, pA: [0, 4, 5, 3, 0, 4, 3, 4], pB: [5, 3, 0, 4, 5, 3, 1, 4],
      ma: '4/1 3/1 2/1 4/1 3/1 2/1 | 1/1 2/1 3/1 2/3 | 4/1 3/1 2/1 5/1 4/1 3/1 | 2/3 r/3 | 7/1 6/1 5/1 7/1 6/1 5/1 | 4/1 5/1 6/1 5/3 | 4/1 3/1 2/1 1/2 -1/1 | 0/6',
      mb: '2/3 4/3 | 7/5 r/1 | 5/3 4/3 | 2/5 r/1 | 3/3 5/3 | 8/3 7/2 6/1 | 5/2 4/1 3/2 1/1 | 4/6',
      acc: ['roll', 0.12], bass: ['root', 0.38] },
    { f: 'harp', n: '淵の静けさ', key: 62, sc: 'dor', bpm: 72, m: 4, pA: [0, 6, 3, 0, 0, 6, 3, 4], pB: [3, 6, 2, 0, 3, 6, 4, 4],
      ma: '0/2 r/.5 4/.5 3/.5 2/.5 | 3/4 | 2/2 r/.5 6/.5 5/.5 4/.5 | 4/4 | 7/2 r/.5 6/.5 4/.5 3/.5 | 4/2 2/2 | 1/1 2/1 3/1 1/1 | 0/4',
      mb: '4/1 3/1 4/2 | 6/1 5/1 6/2 | 8/1 7/1 8/2 | 9/4 | 7/1 6/1 4/2 | 5/1 4/1 2/2 | 3/1 2/1 1/1 -1/1 | 0/4',
      acc: ['arp', 0.12], bass: ['drone', 0.34] },
    { f: 'sun', n: '上流をめざして', key: 62, sc: 'mix', bpm: 106, m: 4, pA: [0, 6, 0, 6, 0, 6, 3, 4], pB: [3, 3, 0, 0, 3, 3, 6, 4],
      ma: '0/.5 0/.5 2/.5 0/.5 4/1 2/1 | 1/.5 1/.5 3/.5 1/.5 4/2 | 0/.5 0/.5 2/.5 0/.5 4/1 7/1 | 6/3 r/1 | 4/.5 4/.5 6/.5 4/.5 7/1 6/1 | 5/.5 5/.5 4/.5 3/.5 4/2 | 3/.5 2/.5 1/.5 2/.5 3/1 1/1 | 0/3 r/1',
      mb: '7/2 8/1 9/1 | 8/2 7/1 6/1 | 7/2 6/1 4/1 | 6/3 r/1 | 3/1 4/1 5/1 6/1 | 7/1 8/1 9/2 | 8/1 6/1 4/1 1/1 | 4/3 r/1',
      acc: ['pulse', 0.1], bass: ['pulse', 0.38], perc: 'shaker' },
    { f: 'nylon', n: 'アユの群れ', key: 64, sc: 'maj', bpm: 120, m: 3, pA: [0, 3, 4, 0, 5, 3, 4, 4], pB: [3, 4, 0, 5, 1, 4, 0, 4],
      ma: '4/.5 5/.5 4/.5 2/.5 0/1 | 1/.5 2/.5 1/.5 -1/.5 -3/1 | 0/.5 1/.5 2/.5 4/.5 5/1 | 4/3 | 7/.5 8/.5 7/.5 5/.5 4/1 | 5/.5 6/.5 5/.5 3/.5 1/1 | 2/.5 3/.5 4/.5 2/.5 1/1 | 0/3',
      mb: '9/1 7/1 5/1 | 8/2 6/1 | 7/1 5/1 3/1 | 6/2 4/1 | 5/1 4/1 3/1 | 4/1 5/1 6/1 | 7/2 6/1 | 4/3',
      acc: ['waltz', 0.12], bass: ['waltz', 0.36] },
    { f: 'bell', n: '滝つぼ', key: 60, sc: 'lyd', bpm: 84, m: 5, pA: [0, 1, 0, 1, 5, 1, 4, 4], pB: [5, 5, 1, 1, 2, 2, 4, 4],
      ma: '4/3 2/1 0/1 | 1/3 r/2 | 4/3 2/1 1/1 | 2/3 r/2 | 7/3 5/1 4/1 | 3/2 4/1 5/2 | 4/1 3/1 2/1 1/2 | 0/5',
      mb: 'r/1 4/1 5/1 7/2 | 9/3 7/2 | r/1 3/1 4/1 6/2 | 8/3 6/2 | 7/1 6/1 5/1 4/2 | 3/1 2/1 1/1 0/2 | 1/2 2/1 3/2 | 4/5',
      acc: ['bell', 0.12], acc2: ['roll', 0.06], bass: ['root', 0.36] },
  ] },
  { id: 'deep', name: '深海', recs: [
    { f: 'whale', n: '水圧', key: 52, sc: 'phr', bpm: 60, m: 5, pA: [0, 0, 0, 0, 1, 1, 0, 0], pB: [5, 5, 6, 6, 1, 1, 0, 0],
      ma: 'r/3 0/1 1/1 | 0/5 | r/3 -1/1 0/1 | -2/5 | r/2 2/1 1/1 0/1 | 1/3 r/2 | 4/2 2/1 1/2 | 0/5',
      mb: '4/3 5/2 | 4/5 | 6/3 5/2 | 4/5 | 7/2 8/1 7/2 | 5/3 4/2 | 2/2 1/1 0/2 | 0/5',
      acc: ['drone', 0.14], bass: ['drone', 0.4], lp: 3000 },
    { f: 'cave', n: '発光するもの', key: 55, sc: 'min', bpm: 150, m: 7, pA: [0, 0, 5, 5, 0, 0, 6, 4], pB: [3, 3, 1, 1, 5, 5, 4, 4],
      ma: '0/2 2/2 4/3 | 3/2 2/2 1/3 | 0/2 2/2 4/2 5/1 | 4/7 | 7/2 6/2 4/3 | 5/2 4/2 3/3 | 2/2 1/2 -1/3 | 0/7',
      mb: 'r/2 8/2 7/3 | r/2 6/2 5/3 | r/2 7/2 6/1 5/2 | 4/7 | 2/1 3/1 4/2 5/3 | 7/2 6/2 4/3 | 5/2 4/2 2/3 | 1/7',
      acc: ['ost', 0.14, -1], bass: ['drone', 0.38], perc: 'rim', lp: 3200, fx: '' },
    { f: 'frost', n: '深海の鼓動', key: 50, sc: 'min', bpm: 66, m: 5, pA: [0, 5, 0, 5, 3, 3, 4, 4], pB: [5, 6, 0, 0, 1, 1, 4, 4],
      ma: '0/3 4/2 | 3/1 2/1 1/3 | 0/3 5/2 | 4/5 | 4/2 7/1 6/2 | 5/1 4/1 3/3 | 2/2 1/1 0/1 -1/1 | 0/5',
      mb: '7/1 7/1 7/1 6/2 | 4/5 | 6/1 6/1 6/1 5/2 | 3/5 | 2/1 4/1 5/1 7/2 | 8/3 7/2 | 5/2 4/1 1/2 | 4/5',
      acc: ['pulse', 0.1, -1], bass: ['pulse', 0.4], perc: 'taiko', lp: 3500 },
    { f: 'bell', n: '目のない魚', key: 58, sc: 'phr', bpm: 130, m: 7, pA: [0, 1, 0, 1, 0, 6, 1, 0], pB: [5, 6, 0, 1, 5, 3, 1, 0],
      ma: '0/3 1/2 0/2 | -1/3 0/2 1/2 | 2/3 1/2 0/2 | 1/7 | 4/3 5/2 4/2 | 2/3 4/2 5/2 | 6/3 5/2 4/2 | 5/7',
      mb: '7/1 6/1 5/1 4/2 5/2 | 4/7 | 6/1 5/1 4/1 2/2 4/2 | 1/7 | 0/3 2/2 4/2 | 5/3 4/2 2/2 | 1/3 0/2 -1/2 | 0/7',
      acc: ['broken', 0.12, -1], bass: ['drone', 0.38], lp: 3200 },
    { f: 'harp', n: 'マリンスノー', key: 53, sc: 'phr', bpm: 96, m: 6, pA: [0, 0, 6, 6, 5, 5, 1, 1], pB: [3, 3, 0, 0, 5, 6, 1, 0],
      ma: '7/3 6/3 | 4/3 r/3 | 6/3 5/3 | 2/3 r/3 | 5/2 4/1 2/2 1/1 | 0/6 | 4/2 2/1 1/2 -1/1 | 0/6',
      mb: '9/3 8/3 | 7/6 | 8/3 7/3 | 5/6 | 4/2 5/1 7/3 | 8/2 7/1 5/3 | 4/2 2/1 1/3 | 0/6',
      acc: ['roll', 0.12], bass: ['drone', 0.36], lp: 3500 },
  ] },
];

// ───── 旋律の組み立て ─────
interface Nt { p: number; d: number; g: number | null }
function parseMotif(s: string): Nt[] {
  let p = 0; const out: Nt[] = [];
  for (const tk of s.trim().split(/\s+/)) { const [g, d] = tk.split('/'); const dd = Number(d); out.push({ p, d: dd, g: g === 'r' ? null : Number(g) }); p += dd; }
  return out;
}
const near = (x: number, set: number[]): number => set.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
/** 計画の 1 語（A+1i など）を、その小節の音の並びにする */
function realize(tok: string, A: Nt[], B: Nt[], beats: number): Nt[] {
  if (tok === '-') return [];
  const h = /^H(c|\d)?$/.exec(tok);
  if (h) return [{ p: 0, d: beats, g: h[1] === 'c' ? 0 : h[1] ? Number(h[1]) : 4 }];
  const m = /^([AB])([+-]\d+)?([a-z]*)$/.exec(tok);
  if (!m) return [];
  let ns = (m[1] === 'A' ? A : B).map((n) => ({ ...n }));
  const sh = m[2] ? Number(m[2]) : 0;
  const len = ns.reduce((a, n) => Math.max(a, n.p + n.d), 0);
  for (const f of m[3]) {
    const tones = ns.filter((n) => n.g !== null);
    if (f === 'i' && tones.length) { const c = tones[0].g!; for (const n of tones) n.g = 2 * c - n.g!; }
    else if (f === 'r') { const gs = tones.map((n) => n.g).reverse(); tones.forEach((n, k) => { n.g = gs[k]; }); }
    else if (f === 'd') { const half = ns.map((n) => ({ ...n, p: n.p / 2, d: n.d / 2 })); ns = [...half, ...half.map((n) => ({ ...n, p: n.p + len / 2 }))]; }
    else if (f === 'g') ns = ns.map((n) => ({ ...n, p: n.p * 2, d: n.d * 2 })).filter((n) => n.p < beats).map((n) => ({ ...n, d: Math.min(n.d, beats - n.p) }));
    else if (f === 'c' || f === 'q') { const last = [...ns].reverse().find((n) => n.g !== null); if (last) { last.g = near(last.g! + sh, f === 'c' ? [0, 4, 7] : [1, 6]) - sh; last.d = beats - last.p; } }
    else if (f === 'o' || f === 'u') for (const n of tones) n.g = n.g! + (f === 'o' ? 7 : -7);
    else if (f === 'f') ns = ns.filter((n) => n.p < len / 2);
  }
  return ns.map((n) => ({ ...n, g: n.g === null ? null : Math.max(-3, Math.min(11, n.g + sh)) }));
}

// ───── 曲を作る ─────
function mkDive(id: string, name: string, R: Rec): Song {
  const progA = R.pA ?? PROGS[R.pr ?? 0][0], progB = R.pB ?? PROGS[R.pr ?? 0][1];
  const form = R.form ?? 'AaBa';
  const six = R.m === 6 || R.m === 7, beats = R.m;   // six＝8 分音符で数える拍子（6/8・7/8）
  const A = parseMotif(R.a ?? 'r/1'), B = parseMotif(R.b ?? 'r/1');
  const planA = (R.pa ?? '').split(/\s+/), planB = (R.pb ?? '').split(/\s+/);
  const full = R.ma && R.mb ? [R.ma, R.mb].map((x) => x.split('|').map(parseMotif)) : null;   // 書き下ろしの旋律（主音から数える）
  const mk = R.key < 55 ? R.key + 12 : R.key;                   // 旋律の主音（だいたい 55〜67）
  const F = FAM[R.f];
  const padIn = (st: string): boolean => st === 'pad' || st === 'drone';
  const accInst = (a: Acc, k: number): string => padIn(a[0]) ? F.pad : k === 0 ? F.acc : F.lead2[0];
  const bed = !padIn(R.acc[0]) && !(R.acc2 && padIn(R.acc2[0]));   // 下に敷く響きがない曲には、系統のパッドを薄く足す
  const insts = new Set<string>([F.lead[0], F.lead2[0], accInst(R.acc, 0), F.pad, F.bass]);
  if (R.acc2) insts.add(accInst(R.acc2, 1));
  if (R.perc === 'clock') insts.add('woodblock');
  const fx = R.fx ?? F.fx;
  if (fx.includes('drip')) insts.add('kalimba');
  for (const n of [...insts]) if (n.startsWith('syn:')) insts.delete(n);
  const hum = (v: number): number => v * rnd(0.9, 1.08);
  const note = (b: Bus, c: BaseAudioContext, inst: string, m: number, t: number, vol: number, dur: number, sus: boolean, wet = 0.32): void => {
    if (inst.startsWith('syn:')) { nt(c, b, [inst, hum(vol)], m, t + rnd(0, 0.01), dur || 0.5, wet); return; }
    sp(c, b, inst, m, t + rnd(0, 0.01), sus ? { vol: hum(vol), dur, att: 0.06, rel: 0.4, wet } : { vol: hum(vol), wet });
  };
  const bpm = six ? Math.min(R.bpm, 198) : Math.min(R.bpm, 108);   // 速すぎる曲は抑える（水の中のゆったりした感じ）
  return {
    id, name, gain: 1, lp: R.lp, insts: [...insts], bpm, beats, bars: form.length * 8,
    bar(c: BaseAudioContext, b: Bus, i: number, t: number, spb: number): void {
      const sec = i >> 3, bi = i & 7, L = form[sec], isB = L.toUpperCase() === 'B', alt = L === L.toLowerCase();
      const r = (isB ? progB : progA)[bi], sc = R.sc;
      const ue = six ? spb : spb / 2, E = six ? beats : beats * 2, barT = spb * beats;
      const ct = (o: number): number[] => [0, 2, 4, 6, 7].map((d) => sn(mk - 12 + 12 * o, sc, r + d));
      // 伴奏
      for (const [k, A2] of [[0, R.acc], [1, R.acc2]] as [number, Acc | undefined][]) {
        if (!A2 || (k === 1 && sec === 0)) continue;
        const [st, vol0, o0 = 0] = A2, inst = accInst(A2, k), o = o0 + (k === 0 && !padIn(st) ? F.aoct : 0), C = ct(o);
        const vol = inst === 'kalimba' || inst.startsWith('syn:') ? vol0 * 0.8 : vol0;
        const echo = k === 0 && F.aecho && ['arp', 'roll', 'ost', 'broken', 'bell'].includes(st);
        const note1 = (bb: Bus, cc: BaseAudioContext, ins: string, m: number, tt: number, v: number, d: number, su: boolean, w = 0.32): void => {
          note(bb, cc, ins, m, tt, v, d, su, w);
          if (echo) note(bb, cc, ins, m, tt + spb * (six ? 1.5 : 0.75), v * 0.35, d, su, 0.7);   // 水の中のこだま
        };
        const ch = (tt: number, idx: number[], v = vol, strum = 0.012): void => idx.forEach((j, q) => note(b, c, inst, C[j], tt + q * strum, v, 0, false, 0.3));
        if (st === 'pad') padS(c, b, inst, C.slice(0, 4), t, barT, vol, 0.55);
        else if (st === 'drone') padS(c, b, inst, [C[0], C[2]], t, barT, vol, 0.55);
        else if (st === 'arp') for (let e = 0; e < E; e++) note1(b, c, inst, C[[0, 1, 2, 3, 4, 3, 2, 1][e % 8]], t + e * ue, vol * (e % 2 ? 0.8 : 1), 0, false);
        else if (st === 'roll') for (let e = 0; e < E; e++) note1(b, c, inst, C[[0, 2, 4, 3, 2, 1][e % 6]], t + e * ue, vol * (e % 3 ? 0.8 : 1), 0, false);
        else if (st === 'ost') for (let e = 0; e < E; e++) note1(b, c, inst, C[[0, 2, 4, 2][e % 4]], t + e * ue, vol * (e % 2 ? 0.75 : 1), 0, false);
        else if (st === 'broken') for (let e = 0; e < E; e++) note1(b, c, inst, C[[0, 2, 1, 2][e % 4]], t + e * ue, vol * (e % 2 ? 0.75 : 1), 0, false);
        else if (st === 'pulse') for (let e = 0; e < E; e += six ? 3 : 2) ch(t + e * ue, [0, 1, 2, 3]);
        else if (st === 'off') for (let e = six ? 2 : 1; e < E; e += six ? 3 : 2) ch(t + e * ue, [1, 2, 3], vol, 0.006);
        else if (st === 'off2') for (const e of six ? [3] : beats === 3 ? [2, 4] : beats === 5 ? [2, 6] : [2, 6]) ch(t + e * ue, [0, 1, 2, 3]);
        else if (st === 'waltz') for (const e of six ? [2, 4] : beats === 3 ? [2, 4] : [2, 6]) ch(t + e * ue, [1, 2, 3], vol * 0.85, 0.008);
        else if (st === 'bossa') for (const e of (i % 2 ? [1, 4, 6] : [0, 3, 6]).filter((x) => x < E)) ch(t + e * ue, [0, 1, 2, 3], vol, 0.01);
        else if (st === 'strum') [0, 2, 3, 5, 6, 7].filter((e) => e < E).forEach((e, q) => { const idx = q % 2 ? [3, 2, 1] : [0, 1, 2, 3]; ch(t + e * ue, idx, vol * (q % 2 ? 0.7 : 1), 0.015); });
        else if (st === 'bell') for (let e = 0; e < E; e += six ? 3 : 4) note1(b, c, inst, C[(e / (six ? 3 : 4)) % 2 ? 3 : 2] + 12, t + e * ue, vol, 0, false, 0.6);
        else if (st === 'trem') for (let e = 0; e < E * 2; e++) note(b, c, inst, C[e % 2 ? 2 : 0] + 12, t + e * ue / 2, vol * (0.6 + 0.4 * Math.sin((e / (E * 2)) * Math.PI)), 0, false, 0.5);
        else if (st === 'block') ch(t, [0, 1, 2, 3], vol, 0.02);
      }
      if (bed && sec > 0) padS(c, b, F.pad, ct(0).slice(0, 4), t, barT, 0.07, 0.55);
      // ベース
      if (R.bass && i >= 4) {
        const [st, vol] = R.bass, inst = F.bass, mb = mk - 24, root = sn(mb, sc, r), fifth = sn(mb, sc, r + 4);
        const bn = (p: number, m: number, d: number): void => note(b, c, inst, m, t + p * ue, vol, d * ue, true, 0.12);
        if (st === 'root') { if (beats === 7) { bn(0, root, 4); bn(4, fifth, 3); } else if (six) { bn(0, root, 3); bn(3, fifth, 3); } else bn(0, root, E); }
        else if (st === 'drone') bn(0, sn(mb, sc, 0), E);
        else if (st === 'waltz') { if (six) { bn(0, root, 3); bn(3, root, 3); } else bn(0, root, Math.min(E, 6)); }
        else if (st === 'pulse') for (let e = 0; e < E; e += six ? 3 : 2) bn(e, e === 0 ? root : (e / 2) % 2 ? fifth : root, six ? 2.6 : 1.7);
        else if (st === 'walk') for (let e = 0, k = 0; e < E; e += six ? 3 : 2, k++) bn(e, sn(mb, sc, r + [0, 2, 4, 5, 4][k % 5]), six ? 2.6 : 1.8);
        else if (st === 'reggae') for (const [p, n, d] of [[0, 0, 3], [3, 4, 1], [4, 0, 2], [6, 4, 1]] as number[][]) { if (p < E) bn(p, sn(mb, sc, r + n), d); }
        else if (st === 'sync') for (const [p, d] of (six ? [[0, 3], [3, 3]] : [[0, 3], [3, 3], [6, 2]]) as number[][]) { if (p < E) bn(p, p === 6 ? fifth : root, d); }
        else if (st === 'oct') for (let e = 0; e < E; e++) bn(e, root + (e % 2 ? 12 : 0), 0.9);
      }
      // 打楽器（はじめの段とB 部の大文字では休む）
      if (R.perc && sec > 0 && !(isB && !alt)) {
        const P = R.perc;
        for (let e = 0; e < E; e++) {
          const tt = t + e * ue, beat = six ? e % 3 === 0 : e % 2 === 0;
          if (P === 'shaker') hat(c, b, tt, beat ? 0.012 : 0.008, 0.05, 8000);
          else if (P === 'brush' && (six ? e === 3 : e === 2 || e === 6)) hat(c, b, tt, 0.03, 0.22, 2600);
          else if (P === 'rim' && (six ? e === 4 : e % 4 === 3)) hat(c, b, tt, 0.03, 0.03, 3500);
          else if (P === 'hand' && [0, 3, 4, 6, 7].includes(e % 8)) taiko(c, b, tt, e % 8 === 0 || e % 8 === 4 ? 0.06 : 0.04, e % 8 === 0 || e % 8 === 4 ? 180 : 260);
          else if (P === 'clock' && beat) note(b, c, 'woodblock', e % 4 === 0 ? 68 : 64, tt, 0.05, 0, false, 0.5);
          else if (P === 'taiko' && (e === 0 || (bi % 2 === 1 && e === (six ? 3 : 4)))) taiko(c, b, tt, 0.14, 60);
        }
      }
      // 海の音（うねり・ソナー）
      if (fx) {
        if (fx.includes('swell') && bi % 2 === 0) swell(c, b, t, sn(mk - 12, sc, r), barT * 2, 0.022);
        if (fx.includes('ping') && bi % 4 === 0) ping(c, b, t + spb * 0.5, sn(mk + 12, sc, r + 4), 0.035, 1);
        if (fx.includes('drip')) for (let k = Math.floor(rnd(0, 2.6)); k > 0; k--) note(b, c, 'kalimba', sn(mk + 24, sc, Math.floor(rnd(0, 7))), t + rnd(0, barT), 0.045, 0, false, 0.9);   // 天井から落ちるしずく（高く短い音、滑らない）
      }
      // 旋律（はじめの 2 小節は伴奏だけ）
      if (!full && sec === 0 && bi < 2) return;
      const lead = alt ? F.lead2 : F.lead, other = alt ? F.lead : F.lead2;
      const plan = isB ? planB : planA, ns = full ? full[isB ? 1 : 0][bi] ?? [] : realize(plan[bi], A, B, beats);
      const base = mk + 12 * (lead[2] ?? 0), unit = spb, sus = false;
      for (const n of ns) {
        if (n.g === null) continue;
        const m = sn(base, sc, full ? n.g : r + n.g), tt = t + n.p * unit, d = n.d * unit;
        note(b, c, lead[0], m, tt, lead[1], d * 0.96, sus, 0.4);
        for (let k = 1; k <= 2; k++) note(b, c, lead[0], m, tt + k * spb * (six ? 1.5 : 0.75), lead[1] * Math.pow(0.4, k), d * 0.5, sus, 0.7);
      }
      // 2 番目の段は、もう一方の楽器が和音の音を長く添える（対旋律）
      if (alt && other && bi % 2 === 0) {
        note(b, c, other[0], sn(mk + 12 * (other[2] ?? 0), sc, r + (bi % 4 ? 2 : 4)), t, other[1] * 0.4, barT * 2 * 0.9, false, 0.5);
      }
    },
  };
}

/** 各曲の音量の補正（B16 とそろえる）。曲の id → 倍率 */
const D_GAIN: Record<string, number> = { 'D-dropoff-1': 1.31, 'D-lagoon-1': 1.46, 'D-reef-1': 1.7, 'D-ruins-1': 0.63,
  'D-rocky-1': 1.97, 'D-rocky-2': 2.43, 'D-rocky-3': 2.14, 'D-rocky-4': 1.6, 'D-rocky-5': 2.02, 'D-cold-1': 2.11, 'D-cold-2': 2.45, 'D-cold-3': 1.46, 'D-cold-4': 2.32, 'D-cold-5': 3.02, 'D-cave-1': 0.98, 'D-cave-2': 1.55, 'D-cave-3': 0.92, 'D-cave-4': 1.62, 'D-cave-5': 1.93, 'D-bluehole-1': 1.57, 'D-bluehole-2': 1.48, 'D-bluehole-3': 1.6, 'D-bluehole-4': 3.13, 'D-bluehole-5': 2.69, 'D-deep-1': 1.74, 'D-deep-2': 1.04, 'D-deep-3': 1.64, 'D-deep-4': 1.64, 'D-deep-5': 2.09, 'D-kelp-1': 2.66, 'D-kelp-2': 2.85, 'D-kelp-3': 1.8, 'D-kelp-4': 0.73, 'D-kelp-5': 2.16, 'D-estuary-1': 1.38, 'D-estuary-2': 2.16, 'D-estuary-3': 2.21, 'D-estuary-4': 2.63, 'D-estuary-5': 1.95, 'D-river-1': 1.46, 'D-river-2': 2.02, 'D-river-3': 1.97, 'D-river-4': 2.66, 'D-river-5': 1.82 };
export const DIVE_AREAS: { id: string; name: string; songs: { id: string; name: string }[] }[] = AREAS.map((a) => ({ id: a.id, name: a.name, songs: a.recs.map((r, k) => ({ id: `D-${a.id}-${k + 1}`, name: `${a.name} ${k + 1}「${r.n}」` })) }));
export const DIVE_SONGS: Song[] = AREAS.flatMap((a) => a.recs.map((r, k) => { const id = `D-${a.id}-${k + 1}`; const s = mkDive(id, `${a.name} ${k + 1}「${r.n}」`, r); s.gain *= D_GAIN[id] ?? 1; return s; }));
registerSongs(DIVE_SONGS);
