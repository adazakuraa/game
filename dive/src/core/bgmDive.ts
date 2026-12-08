/**
 * 潜水中の BGM（12 エリア × 5 曲）。波の音・イルカのような滑る音は入れない。
 * 1 曲ずつ「動機（1 小節の旋律の種）→ 展開の計画 → 伴奏の型・ベースの型・打楽器の型・楽器」を手で決めてある。
 * 作り方は「動機から作る（反復・移高・反行・逆行・拡大・縮小）」「強拍は和音の音、句の終わりは安定音」
 * 「くり返しは 2 回まで、楽器やオクターブを変えて」（音楽づくりのスキル melody-writer・chiptune-composer・game-soundtrack を参考）。
 */
import { type Song, type Bus, sp, padS, swell, ping, hat, taiko, rnd, sn, registerSongs } from './bgm';

/** [楽器, 音量, オクターブ] */
type Ins = [string, number, number?];
/** [伴奏の型, 楽器, 音量, オクターブ] */
type Acc = [string, string, number, number?];
interface Rec {
  n: string; key: number; sc: string; bpm: number;
  /** 拍子：3・4・5、6 は 8 分の 6（拍＝8 分音符。bpm も 8 分音符で数える） */
  m: number;
  /** 和音の進行（PROGS の番号） */ pr: number;
  /** 動機 A・B：「度数/長さ」を空白で区切る（度数は和音の根音からの音階の段。0 根音・2 三度・4 五度・7 オクターブ。r は休み） */
  a: string; b: string;
  /** A 部・B 部の 8 小節の計画。A/B＝動機、+n/-n 移高、i 反行、r 逆行、d 縮小、g 拡大、c 安定音で終わる、q 開いて終わる、o/u オクターブ上下、f 前半だけ。H＝和音の音を伸ばす、- 休み */
  pa: string; pb: string;
  lead: Ins; lead2?: Ins; sus?: boolean; echo?: number;
  acc: Acc; acc2?: Acc;
  bass?: [string, string, number];
  perc?: string; fx?: string; lp?: number;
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

// ───── 12 エリア × 5 曲 ─────
const AREAS: { id: string; name: string; recs: Rec[] }[] = [
  { id: 'lagoon', name: '浅瀬ラグーン', recs: [
    { n: '陽だまりの砂', key: 60, sc: 'maj', bpm: 96, m: 4, pr: 0, a: '4/.5 4/.5 2/.5 4/1 7/1 r/.5', b: '2/1.5 1/.5 0/1 r/1', pa: 'A B A+1 B A B Ai Bc', pb: 'B+2 B+1 A B Bi A B+1 Hc',
      lead: ['marimba', 0.5], lead2: ['vibraphone', 0.42], acc: ['bossa', 'acoustic_guitar_nylon', 0.3], bass: ['sync', 'acoustic_bass', 0.45], perc: 'shaker' },
    { n: '海草のゆれ', key: 65, sc: 'maj', bpm: 120, m: 3, pr: 7, a: '4/2 2/1', b: '7/1 4/1 2/1', pa: 'A A-1 B A A+1 B Bi Hc', pb: 'B B-1 A Ai B B+1 A Hc',
      lead: ['pan_flute', 0.45], lead2: ['ocarina', 0.4], sus: true, acc: ['waltz', 'orchestral_harp', 0.3], bass: ['waltz', 'fretless_bass', 0.45], fx: 'swell' },
    { n: 'こもれびの泡', key: 62, sc: 'lyd', bpm: 180, m: 6, pr: 1, a: '0/1 2/1 4/1 7/3', b: '6/2 4/1 2/3', pa: 'A B A+1 Bq A B Ar Bc', pb: 'B B+1 A Ai B Bi A Hc',
      lead: ['vibraphone', 0.45], lead2: ['celesta', 0.4, -1], acc: ['roll', 'orchestral_harp', 0.28], bass: ['root', 'acoustic_bass', 0.4], fx: 'ping' },
    { n: 'やわらかな潮', key: 64, sc: 'maj', bpm: 70, m: 4, pr: 9, a: '2/3 1/.5 0/.5', b: '4/2 7/2', pa: 'A - A+1 - B - Bi Hc', pb: 'B A B+1 A Bi A-1 B Hc',
      lead: ['pan_flute', 0.45], lead2: ['electric_piano_2', 0.4], sus: true, acc: ['pulse', 'electric_piano_2', 0.2], bass: ['root', 'fretless_bass', 0.4], fx: 'swell ping' },
    { n: 'ひるさがり', key: 67, sc: 'mix', bpm: 104, m: 4, pr: 2, a: '0/.5 2/.5 4/.5 r/.5 4/.5 5/.5 4/1', b: '7/.5 6/.5 4/1 2/1 r/1', pa: 'A A B Bc A A+1 B Bc', pb: 'B+1 B A A+1 B Bi A Hc',
      lead: ['steel_drums', 0.45], lead2: ['kalimba', 0.45], acc: ['off', 'acoustic_guitar_steel', 0.26], bass: ['reggae', 'acoustic_bass', 0.45], perc: 'hand' },
  ] },
  { id: 'reef', name: 'サンゴ礁', recs: [
    { n: '魚たちの群れ', key: 62, sc: 'maj', bpm: 112, m: 4, pr: 0, a: '0/.75 2/.75 4/.5 7/1 4/1', b: '5/.5 4/.5 2/.5 0/.5 2/2', pa: 'A B A+2 B A Bi A+1 Bc', pb: 'B B+1 B+2 A B B-1 A Hc',
      lead: ['marimba', 0.5], lead2: ['steel_drums', 0.42], acc: ['off', 'electric_piano_1', 0.22], bass: ['oct', 'electric_bass_finger', 0.35], perc: 'hand' },
    { n: 'きらめく枝', key: 64, sc: 'lyd', bpm: 216, m: 6, pr: 1, a: '4/1 3/1 2/1 4/2 7/1', b: '0/1 1/1 2/1 4/3', pa: 'A A+1 B A A-1 B Ai Bc', pb: 'B B+2 A A B Bi A Hc',
      lead: ['kalimba', 0.5], lead2: ['vibraphone', 0.42], acc: ['roll', 'marimba', 0.28], bass: ['root', 'acoustic_bass', 0.42], perc: 'shaker' },
    { n: '色の波', key: 65, sc: 'lyd', bpm: 100, m: 4, pr: 1, a: '0/.5 1/.5 2/.5 3/.5 4/1 6/1', b: '7/1 4/.5 2/.5 4/2', pa: 'A B Ar B A+2 B Ai Bc', pb: 'B Bi A A+1 B+1 Bi A Hc',
      lead: ['vibraphone', 0.45], lead2: ['electric_piano_2', 0.42], acc: ['arp', 'kalimba', 0.18, 1], bass: ['sync', 'fretless_bass', 0.42], perc: 'rim' },
    { n: 'はじける泡', key: 60, sc: 'maj', bpm: 126, m: 5, pr: 0, a: '0/1 4/1 2/.5 4/.5 7/2', b: '7/.5 6/.5 4/1 2/1 0/2', pa: 'A B A+1 B A B+1 Ar Bc', pb: 'B A B-1 A B Ai B Hc',
      lead: ['marimba', 0.5], lead2: ['kalimba', 0.45], acc: ['ost', 'acoustic_guitar_nylon', 0.25], bass: ['pulse', 'acoustic_bass', 0.4], perc: 'clock' },
    { n: 'にぎやかな礁', key: 67, sc: 'maj', bpm: 120, m: 4, pr: 6, a: '2/.5 4/.5 2/.5 0/.5 r/.5 2/.5 4/1', b: '7/1.5 6/.5 4/1.5 r/.5', pa: 'A B A B+1 A+1 B Ai Bc', pb: 'B B-1 A Ar B B+2 A Hc',
      lead: ['accordion', 0.36], lead2: ['vibraphone', 0.42], acc: ['bossa', 'acoustic_guitar_nylon', 0.3], bass: ['walk', 'acoustic_bass', 0.45], perc: 'shaker' },
  ] },
  { id: 'rocky', name: '岩礁', recs: [
    { n: '岩のすきま', key: 57, sc: 'dor', bpm: 88, m: 4, pr: 3, a: '0/.5 r/.5 0/.5 1/.5 2/.5 r/.5 4/1', b: '2/.5 1/.5 0/.5 -1/.5 0/2', pa: 'A A B Bc A A+1 B Bc', pb: 'B+2 B+1 A A-1 B B Ai Hc',
      lead: ['marimba', 0.5], lead2: ['koto', 0.45], acc: ['ost', 'acoustic_guitar_nylon', 0.22], bass: ['pulse', 'fretless_bass', 0.45], perc: 'clock', lp: 4500 },
    { n: '潜むもの', key: 64, sc: 'phr', bpm: 90, m: 3, pr: 5, a: '0/2 1/1', b: '4/1.5 2/.5 1/1', pa: 'A - A+1 - B B-1 A Hc', pb: 'B - B+1 - A A-1 B Hc',
      lead: ['shakuhachi', 0.42], lead2: ['koto', 0.45], sus: true, acc: ['trem', 'vibraphone', 0.1], bass: ['drone', 'acoustic_bass', 0.4], fx: 'swell', lp: 4500 },
    { n: '影の回廊', key: 55, sc: 'dor', bpm: 80, m: 4, pr: 6, a: '4/1 2/.5 3/.5 4/1 r/1', b: '6/1 4/1 2/1 0/1', pa: 'A B A+1 B Ai B A Bc', pb: 'B+1 A B A Bi A+2 B Hc',
      lead: ['acoustic_guitar_nylon', 0.5], lead2: ['electric_piano_1', 0.45], acc: ['off2', 'electric_piano_1', 0.2], bass: ['walk', 'acoustic_bass', 0.45], perc: 'brush', lp: 4500 },
    { n: 'ゆっくりの潮', key: 57, sc: 'min', bpm: 132, m: 6, pr: 4, a: '4/3 2/2 1/1', b: '0/2 1/1 2/3', pa: 'A B A-1 B A+1 B Ar Bc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['ocarina', 0.4], lead2: ['pan_flute', 0.42], sus: true, acc: ['roll', 'orchestral_harp', 0.26], bass: ['root', 'fretless_bass', 0.42], fx: 'swell', lp: 4500 },
    { n: '岩陰の灯り', key: 60, sc: 'mix', bpm: 92, m: 4, pr: 2, a: 'r/.5 4/.5 4/.5 2/.5 4/1 r/1', b: '7/.5 6/.5 4/.5 2/.5 0/2', pa: 'A A+1 B A A A-1 B Bc', pb: 'B B+1 A A Bi B A Hc',
      lead: ['kalimba', 0.48], lead2: ['vibraphone', 0.42], acc: ['off', 'electric_piano_2', 0.22], bass: ['sync', 'electric_bass_finger', 0.38], perc: 'rim', lp: 4500 },
  ] },
  { id: 'dropoff', name: 'ドロップオフ', recs: [
    { n: '青の断崖', key: 62, sc: 'lyd', bpm: 64, m: 4, pr: 1, a: '0/1 7/2 4/1', b: '9/2 7/1 4/1', pa: 'A B A+1 Bq A B Ai Hc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['pan_flute', 0.45], lead2: ['vibraphone', 0.42], sus: true, acc: ['pad', 'pad_7_halo', 0.1], acc2: ['bell', 'tubular_bells', 0.12], bass: ['drone', 'fretless_bass', 0.4], fx: 'swell' },
    { n: '大物の気配', key: 62, sc: 'min', bpm: 72, m: 4, pr: 4, a: '0/2 2/1 1/1', b: '4/3 2/1', pa: '- A - A+1 B B+1 Ai Hc', pb: 'B B-1 A A+1 B Bi A Hc',
      lead: ['electric_piano_1', 0.5], lead2: ['pad_4_choir', 0.22], acc: ['ost', 'acoustic_grand_piano', 0.2, -1], bass: ['pulse', 'acoustic_bass', 0.4], perc: 'taiko', fx: 'swell', lp: 4500 },
    { n: '沖へのひろがり', key: 64, sc: 'maj', bpm: 168, m: 6, pr: 0, a: '4/2 7/1 4/2 2/1', b: '2/1 4/1 7/2 9/2', pa: 'A B A+1 B Ai B A Hc', pb: 'B+1 A B A B-1 Ai B Hc',
      lead: ['vibraphone', 0.45], lead2: ['electric_piano_2', 0.42], acc: ['roll', 'acoustic_grand_piano', 0.18], bass: ['root', 'acoustic_bass', 0.4], fx: 'ping' },
    { n: '落ちていく青', key: 59, sc: 'min', bpm: 84, m: 3, pr: 9, a: '7/1 6/1 4/1', b: '4/1 2/1 0/1', pa: 'A A-1 A-2 B A A-1 Bi Hc', pb: 'B B-1 A A-1 B B+1 A Hc',
      lead: ['acoustic_grand_piano', 0.45], lead2: ['celesta', 0.4, -1], acc: ['waltz', 'acoustic_grand_piano', 0.16], bass: ['waltz', 'fretless_bass', 0.42], fx: 'swell', lp: 4500 },
    { n: 'はるかな壁', key: 55, sc: 'dor', bpm: 58, m: 4, pr: 3, a: '4/3 2/1', b: '1/2 0/2', pa: 'A B A+1 Bq A B A+2 Hc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['shakuhachi', 0.42], lead2: ['ocarina', 0.4], sus: true, acc: ['trem', 'orchestral_harp', 0.1], acc2: ['pad', 'pad_8_sweep', 0.1], bass: ['drone', 'acoustic_bass', 0.4], fx: 'swell ping', lp: 4500 },
  ] },
  { id: 'cold', name: '流氷の入り江', recs: [
    { n: '氷の天井', key: 62, sc: 'min', bpm: 66, m: 4, pr: 4, a: '4/.5 7/.5 4/.5 2/.5 0/2', b: '2/.5 4/.5 2/.5 1/.5 -1/2', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 Ai B A B Hc',
      lead: ['music_box', 0.45, -1], lead2: ['celesta', 0.4, -1], acc: ['pad', 'pad_7_halo', 0.1], fx: 'ping', lp: 3600 },
    { n: '凍える静けさ', key: 57, sc: 'min', bpm: 60, m: 3, pr: 4, a: '4/1 2/2', b: '0/2 1/1', pa: 'A - A+1 - B - Bi Hc', pb: 'B - B+1 A - B A Hc',
      lead: ['acoustic_grand_piano', 0.45], lead2: ['vibraphone', 0.42], acc: ['broken', 'acoustic_grand_piano', 0.12], bass: ['root', 'acoustic_bass', 0.3], fx: 'ping', lp: 3600 },
    { n: 'ひび割れる音', key: 62, sc: 'dor', bpm: 84, m: 4, pr: 3, a: '0/.5 4/.5 0/.5 4/.5 2/1 1/1', b: '7/1 4/1 2/1 r/1', pa: 'A A B Bi A A+1 B Hc', pb: 'B B-1 A A B+1 Bi A Hc',
      lead: ['kalimba', 0.48], lead2: ['marimba', 0.48], acc: ['bell', 'tubular_bells', 0.11], acc2: ['pad', 'pad_2_warm', 0.08], bass: ['pulse', 'fretless_bass', 0.35], perc: 'clock', lp: 3600 },
    { n: '白い光', key: 67, sc: 'lyd', bpm: 150, m: 6, pr: 1, a: '4/2 3/1 4/3', b: '7/3 6/1 4/2', pa: 'A B A+1 B Ai B A Hc', pb: 'B A B-1 A B A+1 Bi Hc',
      lead: ['pan_flute', 0.45], lead2: ['celesta', 0.4, -1], sus: true, acc: ['roll', 'orchestral_harp', 0.24], acc2: ['pad', 'pad_7_halo', 0.08], bass: ['root', 'fretless_bass', 0.3], lp: 3600 },
    { n: 'ゆっくり沈む雪', key: 60, sc: 'maj', bpm: 56, m: 4, pr: 9, a: '7/1 6/1 4/1 2/1', b: '4/2 2/1 0/1', pa: 'A B A-1 B A B A+1 Hc', pb: 'B A Bi A B A B+1 Hc',
      lead: ['vibraphone', 0.45], lead2: ['electric_piano_1', 0.45], acc: ['block', 'electric_piano_1', 0.18], bass: ['root', 'electric_bass_finger', 0.35], fx: 'swell', lp: 3600 },
  ] },
  { id: 'ruins', name: '海底遺跡', recs: [
    { n: '石の階段', key: 57, sc: 'phr', bpm: 76, m: 4, pr: 5, a: '0/1 1/1 2/1 3/1', b: '4/1 3/.5 2/.5 1/2', pa: 'A A+1 A+2 B A A+1 B Hc', pb: 'B B-1 A A+1 Bi B A Hc',
      lead: ['koto', 0.5], lead2: ['shakuhachi', 0.4], acc: ['ost', 'orchestral_harp', 0.2], bass: ['drone', 'acoustic_bass', 0.4], perc: 'taiko', lp: 4000 },
    { n: '沈んだ祈り', key: 62, sc: 'dor', bpm: 66, m: 3, pr: 3, a: '4/2 2/1', b: '1/2 0/1', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 A B A Bi Hc',
      lead: ['pan_flute', 0.42], lead2: ['ocarina', 0.4], sus: true, acc: ['pad', 'pad_4_choir', 0.12], acc2: ['waltz', 'orchestral_harp', 0.14], bass: ['root', 'fretless_bass', 0.35], fx: 'ping', lp: 4000 },
    { n: '朽ちた帆柱', key: 57, sc: 'min', bpm: 156, m: 6, pr: 4, a: '0/1 0/1 2/1 4/2 2/1', b: '4/1 5/1 4/1 2/3', pa: 'A B A B A+1 B Ai Bc', pb: 'B B+1 A A B Bi A Hc',
      lead: ['accordion', 0.34], lead2: ['acoustic_guitar_nylon', 0.48], acc: ['roll', 'acoustic_guitar_nylon', 0.24], bass: ['root', 'acoustic_bass', 0.4], fx: 'swell', lp: 4000 },
    { n: '眠る街', key: 60, sc: 'min', bpm: 62, m: 4, pr: 4, a: '2/1 4/1 2/1 1/1', b: '0/2 -1/1 0/1', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B-1 A B A+1 Bi Hc',
      lead: ['music_box', 0.48, -1], lead2: ['vibraphone', 0.42], acc: ['broken', 'orchestral_harp', 0.16], bass: ['root', 'fretless_bass', 0.3], fx: 'swell', lp: 4000 },
    { n: '忘れられた響き', key: 62, sc: 'dor', bpm: 92, m: 5, pr: 3, a: '0/1 2/.5 4/.5 2/1 1/1 0/1', b: '4/1.5 2/1.5 1/1 r/1', pa: 'A B A+1 B A B Ar Bc', pb: 'B B+1 A A-1 B Bi A Hc',
      lead: ['vibraphone', 0.45], lead2: ['tubular_bells', 0.28], acc: ['ost', 'marimba', 0.22], bass: ['pulse', 'acoustic_bass', 0.4], perc: 'hand', lp: 4000 },
  ] },
  { id: 'bluehole', name: 'ブルーホール', recs: [
    { n: '底なしの青', key: 59, sc: 'lyd', bpm: 56, m: 4, pr: 1, a: '0/2 4/2', b: '6/3 4/1', pa: 'A B A+1 B A B A+2 Hc', pb: 'B A Bi A B A B+1 Hc',
      lead: ['electric_piano_1', 0.5], lead2: ['pan_flute', 0.42], echo: 2, acc: ['pad', 'pad_8_sweep', 0.1], bass: ['drone', 'fretless_bass', 0.35], fx: 'swell ping', lp: 4200 },
    { n: '光の柱', key: 62, sc: 'lyd', bpm: 74, m: 4, pr: 1, a: '0/.5 2/.5 4/.5 7/2.5', b: '7/.5 4/.5 2/.5 3/2.5', pa: 'A B A+1 B Ai B A+2 Hc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['celesta', 0.42], lead2: ['vibraphone', 0.42], acc: ['arp', 'orchestral_harp', 0.2], bass: ['root', 'acoustic_bass', 0.3], lp: 4200 },
    { n: '吸い込まれる', key: 55, sc: 'min', bpm: 144, m: 6, pr: 4, a: '7/2 4/1 2/2 0/1', b: '4/3 2/3', pa: 'A A-1 B A A-2 B Ai Hc', pb: 'B B-1 A A B+1 B A Hc',
      lead: ['pan_flute', 0.45], lead2: ['electric_piano_2', 0.42], sus: true, acc: ['roll', 'acoustic_grand_piano', 0.16], bass: ['root', 'fretless_bass', 0.38], fx: 'swell', lp: 4200 },
    { n: '青の祈り', key: 64, sc: 'maj', bpm: 66, m: 3, pr: 7, a: '4/1 7/1 4/1', b: '2/2 0/1', pa: 'A B A+1 B Ai B A Hc', pb: 'B A B+1 A B Ai B Hc',
      lead: ['ocarina', 0.42], lead2: ['pan_flute', 0.42], sus: true, acc: ['pad', 'pad_4_choir', 0.12], acc2: ['bell', 'celesta', 0.1, -1], bass: ['root', 'fretless_bass', 0.3], lp: 4200 },
    { n: 'まっすぐ下へ', key: 57, sc: 'dor', bpm: 96, m: 4, pr: 3, a: '4/1.5 2/1.5 0/1', b: '4/.5 2/.5 4/.5 2/.5 1/2', pa: '- - A A B A B Hc', pb: 'B B A A Bi B A Hc',
      lead: ['vibraphone', 0.45], lead2: ['electric_piano_1', 0.45], acc: ['ost', 'marimba', 0.24], acc2: ['pad', 'pad_2_warm', 0.08], bass: ['oct', 'fretless_bass', 0.3], perc: 'shaker', lp: 4200 },
  ] },
  { id: 'cave', name: '水中洞窟', recs: [
    { n: 'ライトの輪', key: 64, sc: 'min', bpm: 58, m: 4, pr: 8, a: '4/1 r/1 2/1 r/1', b: '1/1 r/1 0/2', pa: 'A A-1 B Hc A A+1 Bi Hc', pb: 'B A B+1 A B Ai B Hc',
      lead: ['electric_piano_1', 0.5], lead2: ['vibraphone', 0.45], echo: 2, acc: ['trem', 'electric_piano_2', 0.07], acc2: ['pad', 'pad_8_sweep', 0.08], bass: ['drone', 'acoustic_bass', 0.35], fx: 'ping', lp: 2800 },
    { n: '闇のこだま', key: 62, sc: 'dor', bpm: 66, m: 4, pr: 3, a: '0/.5 2/.5 4/1 r/2', b: '4/.5 3/.5 2/1 r/2', pa: 'A B A+1 B A B Ai Bc', pb: 'B A B-1 A Bi A B Hc',
      lead: ['kalimba', 0.5], lead2: ['marimba', 0.48], echo: 3, acc: ['pad', 'pad_2_warm', 0.07], bass: ['pulse', 'fretless_bass', 0.3], perc: 'clock', lp: 2800 },
    { n: 'しずくの音', key: 57, sc: 'min', bpm: 72, m: 3, pr: 4, a: '7/.5 r/.5 4/.5 r/.5 2/1', b: '0/1 2/1 1/1', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['celesta', 0.45, -1], lead2: ['music_box', 0.45, -1], echo: 2, acc: ['waltz', 'marimba', 0.15], bass: ['waltz', 'acoustic_bass', 0.3], fx: 'ping', lp: 2800 },
    { n: 'せまい通路', key: 64, sc: 'phr', bpm: 84, m: 5, pr: 5, a: '0/1 1/1 0/1 r/2', b: '4/1 2/1 1/1 0/2', pa: 'A A B A A+1 A Bi Hc', pb: 'B B-1 A A B Bi A Hc',
      lead: ['shakuhachi', 0.42], lead2: ['koto', 0.48], sus: true, acc: ['ost', 'acoustic_grand_piano', 0.18, -1], bass: ['pulse', 'fretless_bass', 0.35], perc: 'rim', lp: 2800 },
    { n: '暗がりの奥', key: 60, sc: 'min', bpm: 50, m: 4, pr: 8, a: '0/2 2/2', b: '4/2 1/2', pa: 'A - B - A - Bi Hc', pb: 'B - A - B - A Hc',
      lead: ['tubular_bells', 0.3, -1], lead2: ['electric_piano_1', 0.45], acc: ['pad', 'pad_8_sweep', 0.11], bass: ['drone', 'acoustic_bass', 0.35], fx: 'swell ping', lp: 2800 },
  ] },
  { id: 'kelp', name: '海藻の森', recs: [
    { n: 'ゆれる緑', key: 62, sc: 'dor', bpm: 168, m: 6, pr: 3, a: '4/2 2/1 4/2 7/1', b: '6/2 4/1 2/3', pa: 'A B A+1 B A B Ai Bc', pb: 'B A B+1 A B Bi A Hc',
      lead: ['pan_flute', 0.45], lead2: ['kalimba', 0.48], sus: true, acc: ['roll', 'acoustic_guitar_nylon', 0.25], bass: ['root', 'acoustic_bass', 0.4], perc: 'shaker' },
    { n: '木漏れ日の森', key: 65, sc: 'maj', bpm: 88, m: 4, pr: 0, a: '2/.5 4/.5 7/.5 4/.5 2/1 0/1', b: '4/1 5/1 4/.5 2/.5 r/1', pa: 'A B A+1 B A B Ar Bc', pb: 'B B+1 A A B Bi A Hc',
      lead: ['marimba', 0.5], lead2: ['vibraphone', 0.42], acc: ['arp', 'orchestral_harp', 0.2], bass: ['sync', 'fretless_bass', 0.38] },
    { n: '流れにまかせて', key: 60, sc: 'maj', bpm: 112, m: 3, pr: 7, a: '4/1.5 2/.5 4/1', b: '7/2 4/1', pa: 'A A+1 B A A A-1 B Hc', pb: 'B B-1 A A+1 B Bi A Hc',
      lead: ['electric_piano_2', 0.45], lead2: ['accordion', 0.3], acc: ['waltz', 'vibraphone', 0.15], bass: ['waltz', 'acoustic_bass', 0.42] },
    { n: '緑のカーテン', key: 57, sc: 'dor', bpm: 70, m: 4, pr: 3, a: '0/1.5 2/.5 4/2', b: '6/1.5 4/.5 2/2', pa: 'A B A+1 B A B+1 Ai Hc', pb: 'B A B-1 A B Ai B Hc',
      lead: ['ocarina', 0.42], lead2: ['pan_flute', 0.42], sus: true, acc: ['pad', 'pad_7_halo', 0.1], acc2: ['broken', 'kalimba', 0.13], bass: ['root', 'fretless_bass', 0.38] },
    { n: 'そよぐ梢', key: 64, sc: 'mix', bpm: 100, m: 4, pr: 2, a: '4/.5 2/.5 4/1 r/.5 7/.5 4/1', b: '2/.5 0/.5 2/1 4/2', pa: 'A B A B+1 A B Ai Bc', pb: 'B A B+1 A B Bi A Hc',
      lead: ['steel_drums', 0.42], lead2: ['marimba', 0.48], acc: ['off', 'acoustic_guitar_steel', 0.24], bass: ['reggae', 'acoustic_bass', 0.42], perc: 'hand' },
  ] },
  { id: 'estuary', name: '河口', recs: [
    { n: '川と海のあいだ', key: 62, sc: 'mix', bpm: 84, m: 4, pr: 2, a: '0/1 2/.5 4/1.5 2/1', b: '7/1 6/.5 4/1.5 2/1', pa: 'A B A+1 B A B Ai Bc', pb: 'B A B+1 A B Bi A Hc',
      lead: ['acoustic_guitar_nylon', 0.5], lead2: ['accordion', 0.3], acc: ['strum', 'acoustic_guitar_steel', 0.18], bass: ['sync', 'acoustic_bass', 0.42], perc: 'shaker' },
    { n: 'にごりの光', key: 57, sc: 'dor', bpm: 76, m: 4, pr: 6, a: '4/.75 2/.25 3/1 4/2', b: '6/.75 4/.25 2/1 0/2', pa: 'A B A+1 B A B+1 Ai Bc', pb: 'B A B-1 A B A Bi Hc',
      lead: ['vibraphone', 0.45], lead2: ['electric_piano_1', 0.45], acc: ['off2', 'electric_piano_1', 0.18], bass: ['walk', 'acoustic_bass', 0.42], perc: 'brush' },
    { n: 'マングローブの根', key: 60, sc: 'mix', bpm: 186, m: 6, pr: 2, a: '0/1 2/1 0/1 4/3', b: '7/1 4/1 2/1 0/3', pa: 'A A B A A+1 A Bi Bc', pb: 'B B+1 A A B Bi A Hc',
      lead: ['kalimba', 0.5], lead2: ['marimba', 0.48], acc: ['roll', 'marimba', 0.2], bass: ['root', 'acoustic_bass', 0.42], perc: 'hand' },
    { n: '潮のみちひき', key: 65, sc: 'maj', bpm: 64, m: 4, pr: 0, a: '0/1 2/1 4/1 7/1', b: '7/1 4/1 2/1 0/1', pa: 'A B A+1 B+1 A B Ai Hc', pb: 'B A B-1 A-1 B A Bi Hc',
      lead: ['pan_flute', 0.45], lead2: ['electric_piano_2', 0.42], sus: true, acc: ['pulse', 'electric_piano_2', 0.15], bass: ['root', 'fretless_bass', 0.35], fx: 'swell' },
    { n: '干潟の夕べ', key: 55, sc: 'maj', bpm: 92, m: 3, pr: 7, a: '4/2 2/.5 1/.5', b: '0/2 2/1', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 A B Ai B Hc',
      lead: ['acoustic_guitar_steel', 0.5], lead2: ['accordion', 0.28], acc: ['waltz', 'acoustic_guitar_nylon', 0.22], bass: ['waltz', 'acoustic_bass', 0.42] },
  ] },
  { id: 'river', name: '川', recs: [
    { n: '瀬の流れ', key: 67, sc: 'maj', bpm: 126, m: 4, pr: 0, a: '0/.5 1/.5 2/.5 4/.5 2/.5 1/.5 0/1', b: '4/.5 5/.5 7/1 4/.5 2/.5 4/1', pa: 'A B A+1 B A B Ai Bc', pb: 'B B+1 A A B Bi A Hc',
      lead: ['marimba', 0.5], lead2: ['kalimba', 0.48], acc: ['arp', 'acoustic_guitar_nylon', 0.2], bass: ['pulse', 'acoustic_bass', 0.4], perc: 'shaker' },
    { n: '淵のしずけさ', key: 60, sc: 'maj', bpm: 64, m: 4, pr: 9, a: '4/2 2/1 1/1', b: '0/3 r/1', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 A B Ai B Hc',
      lead: ['pan_flute', 0.45], lead2: ['acoustic_grand_piano', 0.42], sus: true, acc: ['broken', 'acoustic_grand_piano', 0.14], bass: ['root', 'fretless_bass', 0.3] },
    { n: '上流への道', key: 62, sc: 'mix', bpm: 198, m: 6, pr: 2, a: '0/1 4/1 7/2 4/1 2/1', b: '6/1 7/1 4/3 r/1', pa: 'A A+1 B A A A+2 B Bc', pb: 'B B-1 A A B Bi A Hc',
      lead: ['ocarina', 0.42], lead2: ['acoustic_guitar_nylon', 0.48], sus: true, acc: ['roll', 'acoustic_guitar_nylon', 0.24], bass: ['root', 'acoustic_bass', 0.42], perc: 'hand' },
    { n: 'きらめく水面', key: 64, sc: 'maj', bpm: 104, m: 4, pr: 0, a: '7/.5 4/.5 2/.5 4/.5 7/1 r/1', b: '9/.5 7/.5 4/1 2/2', pa: 'A B A+1 B A B Ar Bc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['steel_drums', 0.42], lead2: ['vibraphone', 0.42], acc: ['off', 'electric_piano_1', 0.2], bass: ['reggae', 'electric_bass_finger', 0.38], perc: 'rim' },
    { n: '滝の予感', key: 57, sc: 'dor', bpm: 90, m: 4, pr: 3, a: '0/1 0/.5 2/.5 4/2', b: '4/1 4/.5 6/.5 7/2', pa: 'A A+1 B B+1 A A+2 B Hc', pb: 'B B-1 A A+1 B Bi A Hc',
      lead: ['koto', 0.5], lead2: ['shakuhachi', 0.4], acc: ['arp', 'orchestral_harp', 0.2], bass: ['pulse', 'fretless_bass', 0.4], perc: 'taiko' },
  ] },
  { id: 'deep', name: '深海', recs: [
    { n: '光のとどかない所', key: 57, sc: 'min', bpm: 50, m: 4, pr: 8, a: '4/3 r/1', b: '2/2 1/2', pa: 'A - B - A+1 - Bi Hc', pb: 'B - A - B+1 - A Hc',
      lead: ['electric_piano_1', 0.5], lead2: ['vibraphone', 0.45], echo: 2, acc: ['pad', 'pad_8_sweep', 0.12], bass: ['drone', 'acoustic_bass', 0.35], fx: 'swell', lp: 2400 },
    { n: '圧力の音', key: 58, sc: 'phr', bpm: 60, m: 4, pr: 5, a: '0/1 1/1 0/2', b: '4/1 3/1 1/2', pa: 'A A B A A A+1 B Hc', pb: 'B B-1 A A B Bi A Hc',
      lead: ['electric_piano_2', 0.48], lead2: ['pad_4_choir', 0.22], acc: ['ost', 'acoustic_grand_piano', 0.2, -1], bass: ['pulse', 'acoustic_bass', 0.35], perc: 'taiko', fx: 'swell', lp: 2400 },
    { n: 'ひとりの深み', key: 57, sc: 'min', bpm: 60, m: 3, pr: 4, a: '4/1 2/1 1/1', b: '0/3', pa: 'A A-1 B A A A+1 B Hc', pb: 'B A B A-1 B A Bi Hc',
      lead: ['music_box', 0.5, -1], lead2: ['celesta', 0.42, -1], acc: ['bell', 'orchestral_harp', 0.14], fx: 'ping', lp: 2400 },
    { n: 'クジラの歌', key: 62, sc: 'dor', bpm: 54, m: 4, pr: 3, a: '0/2 4/1 2/1', b: '7/2 6/1 4/1', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 A Bi A B Hc',
      lead: ['pad_4_choir', 0.26], lead2: ['shakuhachi', 0.4], sus: true, acc: ['pad', 'pad_7_halo', 0.1], bass: ['drone', 'fretless_bass', 0.3], fx: 'swell', lp: 2400 },
    { n: '底の底', key: 60, sc: 'min', bpm: 66, m: 5, pr: 8, a: '0/1 2/1 1/1 0/2', b: '4/2 2/1 0/2', pa: 'A B A+1 B A B Ai Hc', pb: 'B A B+1 A B Ai B Hc',
      lead: ['tubular_bells', 0.28, -1], lead2: ['electric_piano_1', 0.45], acc: ['ost', 'marimba', 0.22, -1], bass: ['drone', 'acoustic_bass', 0.35], fx: 'swell ping', lp: 2400 },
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
  const [progA, progB] = PROGS[R.pr];
  const form = R.form ?? 'AaBa';
  const six = R.m === 6, beats = R.m;
  const A = parseMotif(R.a), B = parseMotif(R.b);
  const planA = R.pa.split(/\s+/), planB = R.pb.split(/\s+/);
  const mk = R.key < 55 ? R.key + 12 : R.key;                   // 旋律の主音（だいたい 55〜67）
  const insts = new Set<string>();
  for (const v of [R.lead, R.lead2, R.acc && [R.acc[1]], R.acc2 && [R.acc2[1]], R.bass && [R.bass[1]]]) if (v && !String(v[0]).startsWith('syn:')) insts.add(String(v[0]));
  if (R.perc === 'clock') insts.add('woodblock');
  const hum = (v: number): number => v * rnd(0.9, 1.08);
  const note = (b: Bus, c: BaseAudioContext, inst: string, m: number, t: number, vol: number, dur: number, sus: boolean, wet = 0.32): void => {
    sp(c, b, inst, m, t + rnd(0, 0.01), sus ? { vol: hum(vol), dur, att: 0.06, rel: 0.4, wet } : { vol: hum(vol), wet });
  };
  return {
    id, name, gain: 1, lp: R.lp, insts: [...insts], bpm: R.bpm, beats, bars: form.length * 8,
    bar(c: BaseAudioContext, b: Bus, i: number, t: number, spb: number): void {
      const sec = i >> 3, bi = i & 7, L = form[sec], isB = L.toUpperCase() === 'B', alt = L === L.toLowerCase();
      const r = (isB ? progB : progA)[bi], sc = R.sc;
      const ue = six ? spb : spb / 2, E = six ? 6 : beats * 2, barT = spb * beats;
      const ct = (o: number): number[] => [0, 2, 4, 6, 7].map((d) => sn(mk - 12 + 12 * o, sc, r + d));
      // 伴奏
      for (const [k, A2] of [[0, R.acc], [1, R.acc2]] as [number, Acc | undefined][]) {
        if (!A2 || (k === 1 && sec === 0)) continue;
        const [st, inst, vol, o = 0] = A2, C = ct(o);
        const ch = (tt: number, idx: number[], v = vol, strum = 0.012): void => idx.forEach((j, q) => note(b, c, inst, C[j], tt + q * strum, v, 0, false, 0.3));
        if (st === 'pad') padS(c, b, inst, C.slice(0, 4), t, barT, vol, 0.55);
        else if (st === 'drone') padS(c, b, inst, [C[0], C[2]], t, barT, vol, 0.55);
        else if (st === 'arp') for (let e = 0; e < E; e++) note(b, c, inst, C[[0, 1, 2, 3, 4, 3, 2, 1][e % 8]], t + e * ue, vol * (e % 2 ? 0.8 : 1), 0, false);
        else if (st === 'roll') for (let e = 0; e < E; e++) note(b, c, inst, C[[0, 2, 4, 3, 2, 1][e % 6]], t + e * ue, vol * (e % 3 ? 0.8 : 1), 0, false);
        else if (st === 'ost') for (let e = 0; e < E; e++) note(b, c, inst, C[[0, 2, 4, 2][e % 4]], t + e * ue, vol * (e % 2 ? 0.75 : 1), 0, false);
        else if (st === 'broken') for (let e = 0; e < E; e++) note(b, c, inst, C[[0, 2, 1, 2][e % 4]], t + e * ue, vol * (e % 2 ? 0.75 : 1), 0, false);
        else if (st === 'pulse') for (let e = 0; e < E; e += six ? 3 : 2) ch(t + e * ue, [0, 1, 2]);
        else if (st === 'off') for (let e = six ? 2 : 1; e < E; e += six ? 3 : 2) ch(t + e * ue, [1, 2, 3], vol, 0.006);
        else if (st === 'off2') for (const e of six ? [3] : beats === 3 ? [2, 4] : beats === 5 ? [2, 6] : [2, 6]) ch(t + e * ue, [0, 1, 2, 3]);
        else if (st === 'waltz') for (const e of six ? [2, 4] : beats === 3 ? [2, 4] : [2, 6]) ch(t + e * ue, [1, 2, 3], vol * 0.85, 0.008);
        else if (st === 'bossa') for (const e of (i % 2 ? [1, 4, 6] : [0, 3, 6]).filter((x) => x < E)) ch(t + e * ue, [0, 1, 2, 3], vol, 0.01);
        else if (st === 'strum') [0, 2, 3, 5, 6, 7].filter((e) => e < E).forEach((e, q) => { const idx = q % 2 ? [3, 2, 1] : [0, 1, 2, 3]; ch(t + e * ue, idx, vol * (q % 2 ? 0.7 : 1), 0.015); });
        else if (st === 'bell') for (let e = 0; e < E; e += six ? 3 : 4) note(b, c, inst, C[(e / (six ? 3 : 4)) % 2 ? 3 : 2] + 12, t + e * ue, vol, 0, false, 0.6);
        else if (st === 'trem') for (let e = 0; e < E * 2; e++) note(b, c, inst, C[e % 2 ? 2 : 0] + 12, t + e * ue / 2, vol * (0.6 + 0.4 * Math.sin((e / (E * 2)) * Math.PI)), 0, false, 0.5);
        else if (st === 'block') ch(t, [0, 1, 2, 3], vol, 0.02);
      }
      // ベース
      if (R.bass && i >= 4) {
        const [st, inst, vol] = R.bass, mb = mk - 24, root = sn(mb, sc, r), fifth = sn(mb, sc, r + 4);
        const bn = (p: number, m: number, d: number): void => note(b, c, inst, m, t + p * ue, vol, d * ue, true, 0.12);
        if (st === 'root') { if (six) { bn(0, root, 3); bn(3, fifth, 3); } else bn(0, root, E); }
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
          if (P === 'shaker') hat(c, b, tt, beat ? 0.016 : 0.01, 0.05, 8000);
          else if (P === 'brush' && (six ? e === 3 : e === 2 || e === 6)) hat(c, b, tt, 0.03, 0.22, 2600);
          else if (P === 'rim' && (six ? e === 4 : e % 4 === 3)) hat(c, b, tt, 0.03, 0.03, 3500);
          else if (P === 'hand' && [0, 3, 4, 6, 7].includes(e % 8)) taiko(c, b, tt, e % 8 === 0 || e % 8 === 4 ? 0.09 : 0.06, e % 8 === 0 || e % 8 === 4 ? 180 : 260);
          else if (P === 'clock' && beat) note(b, c, 'woodblock', e % 4 === 0 ? 68 : 64, tt, 0.07, 0, false, 0.4);
          else if (P === 'taiko' && (e === 0 || (bi % 2 === 1 && e === (six ? 3 : 4)))) taiko(c, b, tt, 0.2, 60);
        }
      }
      // 海の音（うねり・ソナー）
      if (R.fx) {
        if (R.fx.includes('swell') && bi % 2 === 0) swell(c, b, t, sn(mk - 12, sc, r), barT * 2, 0.022);
        if (R.fx.includes('ping') && bi % 4 === 0) ping(c, b, t + spb * 0.5, sn(mk + 12, sc, r + 4), 0.035, 1);
      }
      // 旋律（はじめの 2 小節は伴奏だけ）
      if (sec === 0 && bi < 2) return;
      const lead = alt ? (R.lead2 ?? R.lead) : R.lead, other = alt ? R.lead : R.lead2;
      const plan = isB ? planB : planA, ns = realize(plan[bi], A, B, beats);
      const base = mk + 12 * (lead[2] ?? 0), unit = six ? spb : spb;
      const sus = !!R.sus && lead === R.lead || ['pan_flute', 'ocarina', 'shakuhachi', 'accordion', 'pad_4_choir'].includes(lead[0]);
      for (const n of ns) {
        if (n.g === null) continue;
        const m = sn(base, sc, r + n.g), tt = t + n.p * unit, d = n.d * unit;
        note(b, c, lead[0], m, tt, lead[1], d * 0.96, sus, 0.4);
        if (R.echo) for (let k = 1; k <= R.echo; k++) note(b, c, lead[0], m, tt + k * spb * (six ? 1.5 : 0.75), lead[1] * Math.pow(0.4, k), d * 0.5, sus, 0.7);
      }
      // 2 番目の段は、もう一方の楽器が和音の音を長く添える（対旋律）
      if (alt && other && bi % 2 === 0) {
        const osus = ['pan_flute', 'ocarina', 'shakuhachi', 'accordion', 'pad_4_choir'].includes(other[0]);
        note(b, c, other[0], sn(mk + 12 * (other[2] ?? 0), sc, r + (bi % 4 ? 2 : 4)), t, other[1] * 0.4, barT * 2 * 0.9, osus, 0.5);
      }
    },
  };
}

/** 各曲の音量の補正（B16 とそろえる）。曲の id → 倍率 */
const D_GAIN: Record<string, number> = { 'D-estuary-1': 2.02, 'D-estuary-2': 1.41, 'D-estuary-3': 1.82, 'D-estuary-4': 1.43, 'D-estuary-5': 1.88, 'D-river-1': 1.76, 'D-river-2': 2.21, 'D-river-3': 1.43, 'D-river-4': 1.33, 'D-river-5': 1.2, 'D-deep-1': 1.86, 'D-deep-2': 1.48, 'D-deep-3': 3.43, 'D-deep-4': 1.68, 'D-deep-5': 1.62, 'D-dropoff-1': 1.6, 'D-dropoff-2': 1.4, 'D-dropoff-3': 2.26, 'D-dropoff-4': 1.62, 'D-dropoff-5': 1.3, 'D-cold-1': 2.85, 'D-cold-2': 3.89, 'D-cold-3': 1.76, 'D-cold-4': 1.57, 'D-cold-5': 1.62, 'D-ruins-1': 1.55, 'D-ruins-2': 1.38, 'D-ruins-3': 1.43, 'D-ruins-4': 1.86, 'D-ruins-5': 1.86, 'D-lagoon-1': 1.36, 'D-lagoon-2': 1.02, 'D-lagoon-3': 1.86, 'D-lagoon-4': 1.36, 'D-lagoon-5': 1.62, 'D-reef-1': 1.14, 'D-reef-2': 2.0, 'D-reef-3': 1.38, 'D-reef-4': 1.57, 'D-reef-5': 1.46, 'D-rocky-1': 1.35, 'D-rocky-2': 1.62, 'D-rocky-3': 1.26, 'D-rocky-4': 1.11, 'D-rocky-5': 1.74, 'D-bluehole-1': 1.43, 'D-bluehole-2': 3.13, 'D-bluehole-3': 1.32, 'D-bluehole-4': 1.4, 'D-bluehole-5': 1.45, 'D-cave-1': 2.54, 'D-cave-2': 2.19, 'D-cave-3': 2.37, 'D-cave-4': 1.51, 'D-cave-5': 1.8, 'D-kelp-1': 1.7, 'D-kelp-2': 1.6, 'D-kelp-3': 2.32, 'D-kelp-4': 1.5, 'D-kelp-5': 1.55 };
export const DIVE_AREAS: { id: string; name: string; songs: { id: string; name: string }[] }[] = AREAS.map((a) => ({ id: a.id, name: a.name, songs: a.recs.map((r, k) => ({ id: `D-${a.id}-${k + 1}`, name: `${a.name} ${k + 1}「${r.n}」` })) }));
export const DIVE_SONGS: Song[] = AREAS.flatMap((a) => a.recs.map((r, k) => { const id = `D-${a.id}-${k + 1}`; const s = mkDive(id, `${a.name} ${k + 1}「${r.n}」`, r); s.gain *= D_GAIN[id] ?? 1; return s; }));
registerSongs(DIVE_SONGS);
