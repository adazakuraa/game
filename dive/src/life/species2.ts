import type { FishShape } from './models';
import { PLAN_COPIES, PLAN_GROUP, layerBody, type GroupedShape } from './fishGroups';
import { paintLook, type Look, type Paint } from './paint';
import type { Habitat, Region, SpeciesDef } from './species';
import type { ZoneId } from '../world/layout';

// ----------------------------------------------------------------------------- body plans
type Sh = GroupedShape;
const pect = (t = 0.7, len = 0.1, wid = 0.05, down = 0.4) => ({ t, len, wid, down });
/** (MF-1) ハタ型のプラン `grouper` の背・しり・胸びれを丸い型にする前の値。アオノメハタ（P-4 の形）と、`grouper` の写し（別グループの新しい下位プラン）が使う */
const GROUPER_OLD_FINS: Partial<Sh> = { dorsal: [{ a: 0.2, b: 0.75, h: 0.07, jag: 0.3 }], anal: [{ a: 0.16, b: 0.36, h: 0.08 }], pect: pect(0.7, 0.13, 0.08) };
/**
 * (MF-2) 下位プランに足した型（口 `mouthSpec`・尾の切れ込み `tailSpec`・背びれの切れ込み `notch`・胸びれの鎌 `kind`）を、
 * (123) P-3 で作り直した 8 種の形（マダイ・クロダイ・ヨコシマクロダイ・イシガキダイ・ハマフエフキ・コロダイ・ムスジコショウダイ）に及ぼさないための「元のプランの値」。
 * その種の `sh()` の上書きの先頭で広げる（例 `sh('bream', { ...TA_KEEP.bream, H: 0.4, ... })`）。種が自分で書いた欄が勝つ。
 */
export const TA_KEEP: Record<'bream' | 'snapper' | 'sweetlips' | 'fusilier', Partial<Sh>> = {
  bream: { dorsal: [{ a: 0.2, b: 0.74, h: 0.1, jag: 0.4 }], pect: pect(0.72, 0.16), mouthSpec: undefined, tailSpec: undefined },
  snapper: { dorsal: [{ a: 0.22, b: 0.72, h: 0.08, jag: 0.2 }], pect: pect(0.72, 0.14), mouthSpec: undefined, tailSpec: undefined },
  sweetlips: { mouthSpec: undefined },
  fusilier: { pect: pect(0.72), mouthSpec: undefined, tailSpec: undefined },
};
/**
 * (MF-3) 下位プラン wrasse・bigwrasse・parrot に足した型（口 `mouthSpec`・唇／くちばし `parts`・背・しりびれの縁 `edge`・胸びれの扇と高い付け根・尾の切れ込み）を、
 * (123) P-4 で作り直した 4 種（イラ・カンムリベラ・メガネモチノウオ・イロブダイ）の形に及ぼさないための、元のプランの値。その種の `sh()` の上書きの先頭で広げる（種が自分で書いた欄が勝つ）。
 */
export const BE_KEEP: Record<'wrasse' | 'bigwrasse' | 'parrot', Partial<Sh>> = {
  wrasse: {},
  bigwrasse: { dorsal: [{ a: 0.18, b: 0.74, h: 0.06 }], anal: [{ a: 0.16, b: 0.42, h: 0.06 }], pect: pect(0.7, 0.13, 0.06, 0.3), mouthSpec: undefined, parts: undefined },
  parrot: { tailSpec: undefined, dorsal: [{ a: 0.18, b: 0.74, h: 0.06, sweep: 0.1 }], anal: [{ a: 0.15, b: 0.4, h: 0.06 }], pect: pect(0.7, 0.12, 0.06), mouthSpec: undefined, parts: undefined },
};
const B: Record<string, Sh> = {
  damsel: { swimMode: 'subcarangiform', xs: 2.5, wPeak: 0.62, scaleN: 38, H: 0.44, W: 0.16, peak: 0.58, nose: 0.5, ped: 0.16, tail: 'fork', tailL: 0.24, tailH: 0.42, dorsal: [{ a: 0.18, b: 0.72, h: 0.1 }], anal: [{ a: 0.16, b: 0.42, h: 0.11 }], pect: pect(), pelvic: true, eyes: 0.13, rings: 10, segs: 14 },
  clown: { swimMode: 'subcarangiform', xs: 2.2, scaleN: 40, H: 0.42, W: 0.2, peak: 0.58, nose: 0.55, ped: 0.24, tail: 'round', tailL: 0.22, tailH: 0.38, dorsal: [{ a: 0.2, b: 0.7, h: 0.13 }], anal: [{ a: 0.18, b: 0.4, h: 0.12 }], pect: pect(), pelvic: true, eyes: 0.14, rings: 10, segs: 14 },
  butterfly: { swimMode: 'subcarangiform', xs: 2.8, wPeak: 0.6, scaleN: 44, H: 0.72, W: 0.1, peak: 0.55, nose: 0.25, ped: 0.15, tail: 'round', tailL: 0.17, tailH: 0.4, dorsal: [{ a: 0.12, b: 0.72, h: 0.12, sweep: 0.2, edge: 'point' }], anal: [{ a: 0.12, b: 0.45, h: 0.12, edge: 'point' }], pect: pect(0.66), eyes: 0.08, mouthSpec: { gape: 0.1, jaw: 0, tube: 0.1 } },
  longnose: { swimMode: 'subcarangiform', xs: 2.8, scaleN: 44, H: 0.62, W: 0.1, peak: 0.5, nose: 0.05, ped: 0.15, tail: 'truncate', tailL: 0.14, tailH: 0.34, dorsal: [{ a: 0.12, b: 0.66, h: 0.14, jag: 0.4, edge: 'point', ray: [[0.85, 0.1]] }], anal: [{ a: 0.12, b: 0.4, h: 0.12, edge: 'point' }], pect: pect(0.6), eyes: 0.07, eyeT: 0.76,
    mouthSpec: { gape: 0.1, jaw: 0, tube: 0.3 },
    outline: { top: [[0, 1], [0.14, 0.92], [0.3, 1.04], [0.52, 1.04], [0.68, 0.96], [0.78, 0.86], [1, 1]], bot: [[0, 1], [0.14, 0.92], [0.3, 1.03], [0.55, 1.02], [0.7, 0.94], [0.8, 0.88], [1, 1]], w: [[0, 1], [0.6, 1], [1, 0.8]] } },
  banner: { swimMode: 'subcarangiform', xs: 2.8, scaleN: 44, H: 0.85, W: 0.1, peak: 0.6, nose: 0.2, ped: 0.08, tail: 'truncate', tailL: 0.16, tailH: 0.3, dorsal: [{ a: 0.25, b: 0.62, h: 0.25, sweep: 0.5, edge: 'point' }], anal: [{ a: 0.2, b: 0.5, h: 0.2, edge: 'point' }], filament: 0.55, pect: pect(0.65), eyes: 0.07,
    mouthSpec: { gape: 0.1, jaw: 0, tube: 0.1 },
    outline: { top: [[0, 1], [0.14, 0.92], [0.32, 1.05], [0.55, 1.06], [0.78, 0.96], [0.9, 0.84], [1, 1]], bot: [[0, 1], [0.14, 0.9], [0.32, 0.98], [0.58, 0.98], [0.82, 0.94], [0.93, 0.9], [1, 1]], w: [[0, 1], [0.6, 1], [1, 0.85]] } },
  angel: { swimMode: 'subcarangiform', xs: 2.7, scaleN: 50, H: 0.62, W: 0.14, peak: 0.55, nose: 0.35, ped: 0.16, tail: 'round', tailL: 0.18, tailH: 0.42, dorsal: [{ a: 0.08, b: 0.72, h: 0.14, sweep: 0.35, edge: 'point', ray: [[0.95, 0.06]] }], anal: [{ a: 0.08, b: 0.42, h: 0.14, edge: 'point' }], pect: pect(0.68), pelvic: true, eyes: 0.08,
    mouthSpec: { gape: 0.1, jaw: 0.15 },
    outline: { top: [[0, 1], [0.14, 0.94], [0.34, 1.05], [0.56, 1.04], [0.8, 0.98], [0.92, 0.92], [1, 1]], bot: [[0, 1], [0.14, 0.94], [0.34, 1.06], [0.6, 1.05], [0.84, 0.98], [0.94, 0.94], [1, 1]], w: [[0, 1], [0.6, 1], [1, 0.9]] } },
  tang: { swimMode: 'labriform', xs: 2.6, scaleN: 80, H: 0.52, W: 0.12, peak: 0.55, nose: 0.55, ped: 0.1, tail: 'lunate', tailL: 0.2, tailH: 0.44, dorsal: [{ a: 0.12, b: 0.78, h: 0.08, sweep: 0.1 }], anal: [{ a: 0.12, b: 0.55, h: 0.07 }], pect: pect(0.68, 0.12, 0.06, 0.6), eyes: 0.1, eyeT: 0.8 },
  sailtang: { swimMode: 'labriform', xs: 2.6, scaleN: 80, H: 0.6, W: 0.11, peak: 0.55, nose: 0.4, ped: 0.1, tail: 'truncate', tailL: 0.16, tailH: 0.34, dorsal: [{ a: 0.1, b: 0.78, h: 0.32, sweep: 0.3 }], anal: [{ a: 0.1, b: 0.55, h: 0.26 }], pect: pect(0.68), eyes: 0.08, eyeT: 0.8 },
  unicorn: { swimMode: 'subcarangiform', xs: 2.4, scaleN: 80, H: 0.36, W: 0.13, peak: 0.55, nose: 0.75, ped: 0.08, tail: 'lunate', tailL: 0.2, tailH: 0.4, dorsal: [{ a: 0.12, b: 0.78, h: 0.06 }], anal: [{ a: 0.12, b: 0.5, h: 0.06 }], pect: pect(0.7), eyes: 0.09, eyeT: 0.8 },
  // (MF-3) BE の下位プラン：共通（labriform・xs 2.2）は fishGroups.ts の BE の既定。型の違い＝口・唇・背びれの縁・胸びれの扇と高い付け根・尾
  wrasse: { swimMode: 'labriform', xs: 2.2, scaleN: 40, H: 0.27, W: 0.13, peak: 0.6, nose: 0.5, ped: 0.14, tail: 'truncate', tailL: 0.16, tailH: 0.26, dorsal: [{ a: 0.18, b: 0.74, h: 0.05, sweep: 0.05, edge: 'round' }], anal: [{ a: 0.16, b: 0.42, h: 0.05, edge: 'round' }], pect: { ...pect(0.72, 0.1, 0.05, 0.3), kind: 'fan', y: 0.62 }, eyes: 0.1, mouthSpec: { gape: 0.2, jaw: 0 }, parts: [{ k: 'lips', size: 0.045 }] },
  bigwrasse: { swimMode: 'labriform', xs: 2.2, scaleN: 36, hump: 0.22, H: 0.36, W: 0.18, peak: 0.6, nose: 0.75, ped: 0.15, tail: 'round', tailL: 0.17, tailH: 0.34, dorsal: [{ a: 0.18, b: 0.74, h: 0.06, edge: 'round' }], anal: [{ a: 0.16, b: 0.42, h: 0.06, edge: 'round' }], pect: { ...pect(0.7, 0.13, 0.06, 0.3), kind: 'fan', y: 0.6 }, eyes: 0.06, eyeT: 0.85, mouthSpec: { gape: 0.22, jaw: 0.1 }, parts: [{ k: 'lips', size: 0.07 }] },
  parrot: { swimMode: 'labriform', xs: 2.2, scaleN: 30, hump: 0.14, H: 0.34, W: 0.18, peak: 0.6, nose: 0.75, ped: 0.15, tail: 'lunate', tailL: 0.2, tailH: 0.36, tailSpec: { fork: 0.3, upper: 1, lower: 1 }, dorsal: [{ a: 0.18, b: 0.74, h: 0.06, sweep: 0.1, edge: 'round' }], anal: [{ a: 0.15, b: 0.4, h: 0.06, edge: 'round' }], pect: { ...pect(0.7, 0.12, 0.06), kind: 'fan', y: 0.6 }, pelvic: true, eyes: 0.1, mouthSpec: { gape: 0.12, jaw: 0 }, parts: [{ k: 'beak', size: 0.09 }] },
  grouper: { swimMode: 'subcarangiform', xs: 2.1, xsBot: 2.2, mouth: 'sup', scaleN: 70, hump: 0.08, H: 0.32, W: 0.18, peak: 0.55, nose: 0.6, ped: 0.18, tail: 'round', tailL: 0.18, tailH: 0.3, dorsal: [{ a: 0.2, b: 0.75, h: 0.08, jag: 0.3, edge: 'round' }], anal: [{ a: 0.16, b: 0.36, h: 0.085, edge: 'round' }], pect: { ...pect(0.7, 0.145, 0.1), kind: 'round' }, pelvic: true, eyes: 0.09 },
  lyre: { swimMode: 'subcarangiform', xs: 2.2, mouth: 'sup', scaleN: 70, H: 0.32, W: 0.17, peak: 0.55, nose: 0.55, ped: 0.12, tail: 'lunate', tailL: 0.26, tailH: 0.5, dorsal: [{ a: 0.2, b: 0.75, h: 0.07 }], anal: [{ a: 0.16, b: 0.36, h: 0.1 }], pect: pect(0.7, 0.13, 0.08), pelvic: true, eyes: 0.09 },
  // (MF-2) TA の下位プラン：共通の部分（swimMode・xs 2.4・二叉の尾・W）は fishGroups.ts の TA の既定。ここは型の違い（口・尾の切れ込み・背びれの切れ込み・胸びれの鎌）
  snapper: { swimMode: 'subcarangiform', xs: 2.4, scaleN: 56, hump: 0.1, H: 0.34, W: 0.15, peak: 0.6, nose: 0.45, ped: 0.1, tail: 'fork', tailL: 0.22, tailH: 0.36, dorsal: [{ a: 0.22, b: 0.72, h: 0.08, jag: 0.2, notch: [0.6, 0.2] }], anal: [{ a: 0.18, b: 0.38, h: 0.08 }], pect: { ...pect(0.72, 0.14), kind: 'sickle' }, pelvic: true, eyes: 0.1, mouthSpec: { gape: 0.55, jaw: 0.2, open: 0.1 }, tailSpec: { fork: 0.48, upper: 1, lower: 1 } },
  fusilier: { swimMode: 'carangiform', xs: 2.2, scaleN: 60, H: 0.26, W: 0.14, peak: 0.6, nose: 0.4, ped: 0.07, tail: 'fork', tailL: 0.26, tailH: 0.38, dorsal: [{ a: 0.3, b: 0.7, h: 0.06 }], anal: [{ a: 0.2, b: 0.38, h: 0.05 }], pect: { ...pect(0.72), kind: 'sickle' }, eyes: 0.12, rings: 10, segs: 14, mouthSpec: { gape: 0.3, jaw: 0.15 }, tailSpec: { fork: 0.62, upper: 1.08, lower: 1.08, shape: 'lance' } },
  goat: { swimMode: 'subcarangiform', xs: 2, mouth: 'inf', scaleN: 40, H: 0.24, W: 0.15, peak: 0.6, nose: 0.55, ped: 0.1, tail: 'fork', tailL: 0.22, tailH: 0.3, dorsal: [{ a: 0.5, b: 0.66, h: 0.1 }, { a: 0.25, b: 0.36, h: 0.07 }], anal: [{ a: 0.22, b: 0.34, h: 0.06 }], pect: pect(0.72), eyes: 0.11 },
  cardinal: { swimMode: 'subcarangiform', xs: 2.3, scaleN: 36, H: 0.36, W: 0.16, peak: 0.6, nose: 0.45, ped: 0.16, tail: 'fork', tailL: 0.2, tailH: 0.34, dorsal: [{ a: 0.55, b: 0.7, h: 0.14 }, { a: 0.3, b: 0.45, h: 0.12 }], anal: [{ a: 0.28, b: 0.42, h: 0.11 }], pect: pect(0.72), pelvic: true, eyes: 0.2, rings: 10, segs: 14 },
  soldier: { swimMode: 'subcarangiform', xs: 2.3, scaleN: 34, H: 0.38, W: 0.16, peak: 0.58, nose: 0.5, ped: 0.1, tail: 'fork', tailL: 0.24, tailH: 0.4, dorsal: [{ a: 0.25, b: 0.75, h: 0.12, jag: 0.4 }], anal: [{ a: 0.2, b: 0.38, h: 0.12 }], pect: pect(0.72, 0.12), pelvic: true, eyes: 0.2 },
  sweeper: { swimMode: 'subcarangiform', xs: 2.5, scaleN: 44, H: 0.42, W: 0.12, peak: 0.7, nose: 0.6, ped: 0.08, tail: 'truncate', tailL: 0.14, tailH: 0.24, dorsal: [{ a: 0.62, b: 0.72, h: 0.14 }], anal: [{ a: 0.08, b: 0.5, h: 0.08 }], pect: pect(0.75), eyes: 0.18, rings: 10, segs: 14 },
  // Phase 9 S5: freshwater plans (PHASE9-DESIGN §4.5). loach (ドジョウ) is carp with H 0.12 in species13.ts.
  carp: { swimMode: 'carangiform', xs: 2.4, scaleN: 50, hump: 0.05, H: 0.3, W: 0.16, peak: 0.58, nose: 0.45, ped: 0.12, tail: 'fork', tailL: 0.2, tailH: 0.34, mouth: 'inf', dorsal: [{ a: 0.2, b: 0.7, h: 0.13 }], anal: [{ a: 0.16, b: 0.3, h: 0.08 }], pect: pect(0.72, 0.12, 0.06), pelvic: true, eyes: 0.08 },
  salmon: { swimMode: 'carangiform', xs: 2.3, scaleN: 70, H: 0.22, W: 0.13, peak: 0.55, nose: 0.5, ped: 0.06, tail: 'fork', tailL: 0.2, tailH: 0.3, dorsal: [{ a: 0.4, b: 0.56, h: 0.1 }, { a: 0.18, b: 0.24, h: 0.035 }], anal: [{ a: 0.2, b: 0.3, h: 0.06 }], pect: pect(0.72, 0.12, 0.05), pelvic: true, eyes: 0.1 },
  catfish: { swimMode: 'anguilliform', xs: 2, scaleN: 0, H: 0.18, W: 0.24, peak: 0.72, nose: 0.8, headW: 1.4, ped: 0.2, tail: 'round', tailL: 0.14, tailH: 0.16, dorsal: [{ a: 0.62, b: 0.7, h: 0.05 }], anal: [{ a: 0.05, b: 0.62, h: 0.07 }], pect: pect(0.72, 0.1, 0.05, 0.5), eyes: 0.08, eyeT: 0.85 },
  goby: { swimMode: 'subcarangiform', xs: 2, scaleN: 30, H: 0.16, W: 0.14, peak: 0.6, nose: 0.6, ped: 0.35, tail: 'round', tailL: 0.2, tailH: 0.18, dorsal: [{ a: 0.5, b: 0.66, h: 0.12 }, { a: 0.18, b: 0.45, h: 0.08 }], anal: [{ a: 0.18, b: 0.42, h: 0.06 }], pect: pect(0.75, 0.1, 0.06), eyes: 0.25, eyeT: 0.88, rings: 8, segs: 14 },
  dartgoby: { swimMode: 'subcarangiform', xs: 2, scaleN: 30, H: 0.2, W: 0.1, peak: 0.6, nose: 0.6, ped: 0.3, tail: 'truncate', tailL: 0.18, tailH: 0.2, dorsal: [{ a: 0.55, b: 0.7, h: 0.3, sweep: 0.2 }, { a: 0.15, b: 0.45, h: 0.1 }], anal: [{ a: 0.15, b: 0.42, h: 0.09 }], pect: pect(0.75), eyes: 0.22, eyeT: 0.88, rings: 8, segs: 14 },
  blenny: { swimMode: 'anguilliform', xs: 2, scaleN: 0, H: 0.18, W: 0.13, peak: 0.7, nose: 0.9, ped: 0.35, tail: 'round', tailL: 0.16, tailH: 0.18, dorsal: [{ a: 0.05, b: 0.85, h: 0.06 }], anal: [{ a: 0.05, b: 0.5, h: 0.05 }], pect: pect(0.78, 0.12, 0.07, 0.5), eyes: 0.22, eyeT: 0.9, rings: 8, segs: 14 },
  hawk: { swimMode: 'subcarangiform', xs: 2.1, scaleN: 40, H: 0.3, W: 0.16, peak: 0.62, nose: 0.5, ped: 0.2, tail: 'truncate', tailL: 0.18, tailH: 0.26, dorsal: [{ a: 0.2, b: 0.78, h: 0.1, jag: 0.5 }], anal: [{ a: 0.18, b: 0.38, h: 0.08 }], pect: pect(0.68, 0.16, 0.08, 0.7), eyes: 0.13 },
  trigger: { swimMode: 'labriform', xs: 2.4, scaleN: 30, hump: 0.06, H: 0.5, W: 0.16, peak: 0.55, nose: 0.55, ped: 0.12, tail: 'lunate', tailL: 0.2, tailH: 0.36, dorsal: [{ a: 0.15, b: 0.4, h: 0.1 }, { a: 0.62, b: 0.72, h: 0.12 }], anal: [{ a: 0.15, b: 0.4, h: 0.1 }], pect: pect(0.68, 0.08), eyes: 0.08, eyeT: 0.78 },
  puffer: { swimMode: 'labriform', xs: 2, scaleN: 0, H: 0.46, W: 0.42, peak: 0.55, nose: 0.8, ped: 0.2, tail: 'round', tailL: 0.2, tailH: 0.3, dorsal: [{ a: 0.18, b: 0.28, h: 0.1 }], anal: [{ a: 0.18, b: 0.28, h: 0.09 }], pect: pect(0.72, 0.08, 0.07, 0.2), eyes: 0.13, rings: 12 },
  porcupine: { swimMode: 'labriform', xs: 2, scaleN: 0, H: 0.5, W: 0.48, peak: 0.55, nose: 0.85, ped: 0.22, tail: 'round', tailL: 0.18, tailH: 0.26, dorsal: [{ a: 0.16, b: 0.26, h: 0.1 }], anal: [{ a: 0.16, b: 0.26, h: 0.1 }], pect: pect(0.72, 0.1, 0.08, 0.2), eyes: 0.18, rings: 12 },
  file: { swimMode: 'labriform', xs: 2.6, scaleN: 0, H: 0.5, W: 0.1, peak: 0.55, nose: 0.2, ped: 0.12, tail: 'round', tailL: 0.18, tailH: 0.3, dorsal: [{ a: 0.12, b: 0.42, h: 0.07 }, { a: 0.75, b: 0.8, h: 0.12 }], anal: [{ a: 0.12, b: 0.42, h: 0.07 }], eyes: 0.09, eyeT: 0.78 },
  rabbit: { swimMode: 'subcarangiform', xs: 2.4, scaleN: 0, H: 0.42, W: 0.13, peak: 0.55, nose: 0.35, ped: 0.12, tail: 'fork', tailL: 0.2, tailH: 0.36, dorsal: [{ a: 0.12, b: 0.78, h: 0.1, jag: 0.4 }], anal: [{ a: 0.12, b: 0.4, h: 0.09 }], pect: pect(0.7), eyes: 0.1 },
  needle: { swimMode: 'anguilliform', xs: 2, scaleN: 0, H: 0.07, W: 0.06, peak: 0.6, nose: 0.15, ped: 0.4, tail: 'fork', tailL: 0.1, tailH: 0.12, dorsal: [{ a: 0.08, b: 0.2, h: 0.04 }], anal: [{ a: 0.08, b: 0.22, h: 0.04 }], eyes: 0.5, eyeT: 0.8, segs: 26, rings: 8 },
  cornet: { swimMode: 'anguilliform', xs: 2, scaleN: 0, H: 0.045, W: 0.045, peak: 0.5, nose: 0.05, ped: 0.5, tail: 'fork', tailL: 0.1, tailH: 0.06, dorsal: [{ a: 0.12, b: 0.18, h: 0.03 }], anal: [{ a: 0.12, b: 0.18, h: 0.03 }], eyes: 0.6, eyeT: 0.7, segs: 28, rings: 6 },
  lizard: { swimMode: 'subcarangiform', xs: 2, scaleN: 40, H: 0.15, W: 0.15, peak: 0.65, nose: 0.6, ped: 0.25, tail: 'fork', tailL: 0.15, tailH: 0.16, dorsal: [{ a: 0.55, b: 0.7, h: 0.08 }], pect: pect(0.72, 0.1, 0.05, 0.2), eyes: 0.2, eyeT: 0.88 },
  scorp: { swimMode: 'subcarangiform', xs: 2, mouth: 'sup', scaleN: 0, H: 0.3, W: 0.2, peak: 0.65, nose: 0.7, ped: 0.18, tail: 'round', tailL: 0.16, tailH: 0.26, dorsal: [{ a: 0.18, b: 0.8, h: 0.12, jag: 0.6 }], anal: [{ a: 0.18, b: 0.32, h: 0.09 }], pect: pect(0.68, 0.16, 0.12, 0.8), eyes: 0.12 },
  lion: { swimMode: 'subcarangiform', xs: 2.1, scaleN: 50, H: 0.32, W: 0.16, peak: 0.6, nose: 0.5, ped: 0.15, tail: 'round', tailL: 0.2, tailH: 0.3, dorsal: [{ a: 0.35, b: 0.82, h: 0.38, jag: 0.6, sweep: 0.25 }, { a: 0.12, b: 0.32, h: 0.14 }], anal: [{ a: 0.15, b: 0.35, h: 0.12 }], pect: { t: 0.7, len: 0.42, wid: 0.32, down: 0.9, out: 0.8 }, eyes: 0.1 },
  stone: { swimMode: 'subcarangiform', xs: 2, mouth: 'sup', scaleN: 0, H: 0.38, W: 0.32, peak: 0.6, nose: 0.9, ped: 0.25, tail: 'round', tailL: 0.14, tailH: 0.24, dorsal: [{ a: 0.2, b: 0.8, h: 0.08, jag: 0.6 }], pect: pect(0.66, 0.16, 0.14, 0.9), eyes: 0.06, eyeT: 0.84 },
  jack: { swimMode: 'carangiform', xs: 2.6, keel: 0.15, scaleN: 60, hump: 0.12, H: 0.38, W: 0.14, peak: 0.58, nose: 0.45, ped: 0.05, tail: 'lunate', tailL: 0.2, tailH: 0.44, dorsal: [{ a: 0.18, b: 0.5, h: 0.06 }, { a: 0.56, b: 0.62, h: 0.1 }], anal: [{ a: 0.18, b: 0.42, h: 0.06 }], pect: { t: 0.7, len: 0.2, wid: 0.04, down: 0.3, out: 0.7 }, eyes: 0.09 },
  barracuda: { swimMode: 'carangiform', xs: 2, mouth: 'sup', scaleN: 80, H: 0.14, W: 0.12, peak: 0.55, nose: 0.2, ped: 0.1, tail: 'fork', tailL: 0.18, tailH: 0.24, dorsal: [{ a: 0.6, b: 0.68, h: 0.08 }, { a: 0.25, b: 0.32, h: 0.06 }], anal: [{ a: 0.25, b: 0.32, h: 0.05 }], eyes: 0.18, eyeT: 0.85 },
  anthias: { swimMode: 'subcarangiform', xs: 2.3, scaleN: 50, H: 0.36, W: 0.13, peak: 0.6, nose: 0.5, ped: 0.12, tail: 'lunate', tailL: 0.24, tailH: 0.44, dorsal: [{ a: 0.2, b: 0.75, h: 0.09 }], anal: [{ a: 0.18, b: 0.4, h: 0.1 }], pect: pect(0.72), pelvic: true, eyes: 0.13, rings: 10, segs: 14 },
  shark: { swimMode: 'thunniform', xs: 2, mouth: 'inf', scaleN: 0, H: 0.15, W: 0.15, peak: 0.6, nose: 0.6, ped: 0.15, tail: 'hetero', tailL: 0.25, tailH: 0.3, dorsal: [{ a: 0.5, b: 0.66, h: 0.11, sweep: 0.6 }, { a: 0.18, b: 0.24, h: 0.05 }], anal: [{ a: 0.18, b: 0.25, h: 0.04 }], pect: { t: 0.64, len: 0.2, wid: 0.1, down: 0.35, out: 0.7 }, eyes: 0.06, eyeT: 0.9 },
  nurse: { swimMode: 'subcarangiform', xs: 2, mouth: 'inf', scaleN: 0, H: 0.13, W: 0.17, peak: 0.6, nose: 0.9, ped: 0.15, tail: 'hetero', tailL: 0.28, tailH: 0.18, dorsal: [{ a: 0.32, b: 0.42, h: 0.08, sweep: 0.4 }, { a: 0.2, b: 0.28, h: 0.07 }], anal: [{ a: 0.2, b: 0.27, h: 0.05 }], pect: { t: 0.66, len: 0.16, wid: 0.1, down: 0.25, out: 0.7 }, eyes: 0.04, eyeT: 0.9 },
  mullet: { swimMode: 'subcarangiform', xs: 2, scaleN: 40, H: 0.22, W: 0.18, peak: 0.6, nose: 0.6, ped: 0.1, tail: 'fork', tailL: 0.2, tailH: 0.26, dorsal: [{ a: 0.5, b: 0.6, h: 0.08 }, { a: 0.25, b: 0.33, h: 0.06 }], anal: [{ a: 0.24, b: 0.32, h: 0.05 }], pect: pect(0.72), eyes: 0.12 },
  sweetlips: { swimMode: 'subcarangiform', xs: 2.3, scaleN: 56, hump: 0.12, H: 0.36, W: 0.15, peak: 0.6, nose: 0.6, ped: 0.14, tail: 'truncate', tailL: 0.18, tailH: 0.32, dorsal: [{ a: 0.18, b: 0.74, h: 0.08, jag: 0.3 }], anal: [{ a: 0.18, b: 0.36, h: 0.08 }], pect: pect(0.7), pelvic: true, eyes: 0.08, mouthSpec: { gape: 0.35, jaw: 0 } },
  bream: { swimMode: 'subcarangiform', xs: 2.4, scaleN: 60, hump: 0.12, H: 0.42, W: 0.15, peak: 0.58, nose: 0.5, ped: 0.1, tail: 'fork', tailL: 0.22, tailH: 0.36, dorsal: [{ a: 0.2, b: 0.74, h: 0.1, jag: 0.4, notch: [0.58, 0.25] }], anal: [{ a: 0.16, b: 0.36, h: 0.09 }], pect: { ...pect(0.72, 0.16), kind: 'sickle' }, pelvic: true, eyes: 0.1, mouthSpec: { gape: 0.4, jaw: 0 }, tailSpec: { fork: 0.52, upper: 1, lower: 1 } },
  // (MF-2) イシダイ（species.ts の個別の指定だった体）を下位プランにした。数値は元のまま（P-3 の形。グループの既定の xs 2.4 だけ元の 2 へ戻す）
  knifejaw: { swimMode: 'subcarangiform', xs: 2, H: 0.5, W: 0.15, hump: 0.13, belly: -0.03, peak: 0.53, nose: 0.5, ped: 0.17, tail: 'truncate', tailL: 0.15, tailH: 0.33, dorsal: [{ a: 0.18, b: 0.72, h: 0.105, jag: 0.3 }], anal: [{ a: 0.15, b: 0.38, h: 0.135 }], pect: { t: 0.7, len: 0.12, wid: 0.07, down: 0.5 }, pelvic: true, eyes: 0.09, parts: [{ k: 'beak' }] },
  batfish: { swimMode: 'subcarangiform', xs: 2.8, scaleN: 50, H: 0.95, W: 0.1, peak: 0.6, nose: 0.35, ped: 0.08, tail: 'truncate', tailL: 0.14, tailH: 0.3, dorsal: [{ a: 0.2, b: 0.62, h: 0.4, sweep: 0.5, edge: 'point' }], anal: [{ a: 0.2, b: 0.55, h: 0.36, edge: 'point' }], pect: pect(0.7), eyes: 0.06,
    mouthSpec: { gape: 0.1, jaw: 0 },
    outline: { top: [[0, 1], [0.12, 0.94], [0.3, 1.06], [0.6, 1.06], [0.84, 0.92], [0.94, 0.84], [1, 1]], bot: [[0, 1], [0.12, 0.94], [0.3, 1.05], [0.6, 1.04], [0.84, 0.94], [0.94, 0.9], [1, 1]], w: [[0, 1], [0.6, 1], [1, 0.85]] } },
  // (MF-4) ヒイラギ類：小さく強く側扁した銀色の体。額がへこみ、口は小さく斜め上を向く（下あごが前）
  ponyfish: { swimMode: 'subcarangiform', xs: 2.8, scaleN: 50, H: 0.5, W: 0.1, peak: 0.58, nose: 0.3, ped: 0.1, tail: 'fork', tailL: 0.18, tailH: 0.34, dorsal: [{ a: 0.2, b: 0.62, h: 0.2, sweep: 0.3 }], anal: [{ a: 0.2, b: 0.55, h: 0.2 }], pect: pect(0.7), eyes: 0.1,
    mouthSpec: { gape: 0.1, jaw: 0.3, tube: 0.06 },
    outline: { top: [[0, 1], [0.14, 0.92], [0.32, 1.04], [0.58, 1.04], [0.78, 0.94], [0.88, 0.76], [1, 1]], bot: [[0, 1], [0.14, 0.92], [0.32, 1.05], [0.58, 1.05], [0.82, 0.96], [0.93, 0.9], [1, 1]], w: [[0, 1], [0.6, 1], [1, 0.85]] } },
  sunfish: { swimMode: 'labriform', xs: 2.4, scaleN: 0, H: 0.8, W: 0.22, peak: 0.36, nose: 0.1, ped: 0.13, tail: 'none', pect: pect(0.68, 0.07, 0.05, 0.2), eyes: 0.05, eyeT: 0.85 },
  tuna: { swimMode: 'thunniform', xs: 2, keel: 0.3, scaleN: 0, hump: 0.06, H: 0.26, W: 0.2, peak: 0.55, nose: 0.3, ped: 0.04, tail: 'lunate', tailL: 0.2, tailH: 0.5, dorsal: [{ a: 0.48, b: 0.62, h: 0.1, sweep: 0.3 }, { a: 0.3, b: 0.38, h: 0.1, sweep: 0.5 }], anal: [{ a: 0.3, b: 0.38, h: 0.09 }], pect: { t: 0.7, len: 0.16, wid: 0.04, down: 0.3, out: 0.7 }, eyes: 0.1 },
  mahi: { swimMode: 'carangiform', xs: 2.5, scaleN: 0, hump: 0.18, H: 0.3, W: 0.11, peak: 0.85, nose: 0.95, ped: 0.06, tail: 'fork', tailL: 0.24, tailH: 0.4, dorsal: [{ a: 0.08, b: 0.95, h: 0.08, sweep: 0.05 }], anal: [{ a: 0.08, b: 0.45, h: 0.06 }], pect: pect(0.8), eyes: 0.08, eyeT: 0.9 },
  sail: { swimMode: 'thunniform', xs: 2.2, keel: 0.2, scaleN: 0, H: 0.16, W: 0.12, peak: 0.6, nose: 0.1, ped: 0.05, tail: 'lunate', tailL: 0.15, tailH: 0.4, dorsal: [{ a: 0.3, b: 0.85, h: 0.32, sweep: 0.2 }], anal: [{ a: 0.25, b: 0.32, h: 0.08 }], pect: pect(0.8, 0.14, 0.03), eyes: 0.15, eyeT: 0.78 },
  flying: { swimMode: 'carangiform', xs: 2.1, scaleN: 40, H: 0.2, W: 0.16, peak: 0.65, nose: 0.6, ped: 0.08, tail: 'fork', tailL: 0.24, tailH: 0.32, dorsal: [{ a: 0.25, b: 0.4, h: 0.05 }], anal: [{ a: 0.25, b: 0.38, h: 0.05 }], pect: { t: 0.72, len: 0.55, wid: 0.22, down: 0.1, out: 0.6 }, eyes: 0.2 },
  viper: { swimMode: 'subcarangiform', xs: 2.2, mouth: 'sup', scaleN: 0, H: 0.14, W: 0.08, peak: 0.75, nose: 0.85, ped: 0.15, tail: 'fork', tailL: 0.12, tailH: 0.16, dorsal: [{ a: 0.82, b: 0.86, h: 0.25, sweep: 0.8 }], anal: [{ a: 0.08, b: 0.18, h: 0.06 }], eyes: 0.35, eyeT: 0.9, lure: false },
  fang: { swimMode: 'subcarangiform', xs: 2, mouth: 'sup', scaleN: 0, H: 0.5, W: 0.25, peak: 0.7, nose: 0.95, ped: 0.15, tail: 'fork', tailL: 0.2, tailH: 0.3, dorsal: [{ a: 0.2, b: 0.6, h: 0.06 }], anal: [{ a: 0.15, b: 0.3, h: 0.06 }], pect: pect(0.7), eyes: 0.06, eyeT: 0.82 },
  barreleye: { swimMode: 'labriform', xs: 2, scaleN: 40, H: 0.26, W: 0.16, peak: 0.6, nose: 0.6, ped: 0.15, tail: 'fork', tailL: 0.2, tailH: 0.26, dorsal: [{ a: 0.28, b: 0.36, h: 0.08 }], anal: [{ a: 0.2, b: 0.28, h: 0.06 }], pect: { t: 0.72, len: 0.2, wid: 0.1, down: 0.1, out: 0.7 }, eyes: 0.14, eyeT: 0.84 },
  rattail: { swimMode: 'anguilliform', xs: 2, mouth: 'inf', scaleN: 50, H: 0.16, W: 0.14, peak: 0.85, nose: 0.6, ped: 0.4, tail: 'none', dorsal: [{ a: 0.75, b: 0.82, h: 0.18, sweep: 0.3 }, { a: 0.0, b: 0.7, h: 0.025, sweep: 0 }], anal: [{ a: 0.0, b: 0.72, h: 0.03 }], pect: pect(0.8, 0.12), eyes: 0.22, eyeT: 0.9, segs: 24 },
  chimaera: { swimMode: 'labriform', xs: 2, mouth: 'inf', scaleN: 0, H: 0.2, W: 0.14, peak: 0.8, nose: 0.6, ped: 0.4, tail: 'none', dorsal: [{ a: 0.7, b: 0.8, h: 0.22, sweep: 0.3 }, { a: 0.1, b: 0.66, h: 0.04 }], anal: [{ a: 0.0, b: 0.3, h: 0.03 }], pect: { t: 0.72, len: 0.3, wid: 0.14, down: 0.2, out: 0.7 }, eyes: 0.24, eyeT: 0.88, segs: 24 },
  tripod: { swimMode: 'subcarangiform', xs: 2, scaleN: 40, H: 0.13, W: 0.12, peak: 0.7, nose: 0.6, ped: 0.25, tail: 'fork', tailL: 0.16, tailH: 0.18, dorsal: [{ a: 0.5, b: 0.62, h: 0.06 }], anal: [{ a: 0.18, b: 0.3, h: 0.05 }], pect: { t: 0.75, len: 0.4, wid: 0.03, down: -0.3, out: 0.8 }, eyes: 0.1, eyeT: 0.88 },
  gulper: { swimMode: 'anguilliform', xs: 2, mouth: 'sup', scaleN: 0, H: 0.1, W: 0.08, peak: 0.95, nose: 0.98, ped: 0.6, tail: 'none', dorsal: [{ a: 0.0, b: 0.6, h: 0.02 }], eyes: 0.1, eyeT: 0.96, segs: 30, rings: 8 },
  frilled: { swimMode: 'anguilliform', xs: 2, scaleN: 0, H: 0.08, W: 0.08, peak: 0.6, nose: 0.85, ped: 0.4, tail: 'hetero', tailL: 0.18, tailH: 0.12, dorsal: [{ a: 0.18, b: 0.26, h: 0.04 }], anal: [{ a: 0.15, b: 0.3, h: 0.04 }], pect: pect(0.8, 0.08, 0.05, 0.3), eyes: 0.12, eyeT: 0.95, segs: 30, rings: 8 },
};
/**
 * (MF-4) 下位プラン batfish に足した型（背・しりびれの縁・口・輪郭）を、`batfish` の写し（ホウネンエソの `hatchetBatfish`）に及ぼさないための、元のプランの値。
 * 写しを作るとき `{ ...B[from], ...CH_KEEP[from] }` で元に戻す（TA_KEEP と同じ）。
 */
export const CH_KEEP: Record<'batfish', Partial<Sh>> = {
  batfish: { dorsal: [{ a: 0.2, b: 0.62, h: 0.4, sweep: 0.5 }], anal: [{ a: 0.2, b: 0.55, h: 0.36 }], mouthSpec: undefined, outline: undefined },
};
// (109) MF-0：分類のずれを直すための新しい下位プラン。数値は元のプランの写し（見た目は変えない。fishGroups.ts の PLAN_COPIES）
for (const [to, from] of Object.entries(PLAN_COPIES)) {
  if (!B[from]) throw new Error(`species2: プラン ${to} の元 ${from} がない`);
  if (B[to]) throw new Error(`species2: プラン ${to} はすでにある`);
  B[to] = from === 'grouper' ? { ...B[from], ...GROUPER_OLD_FINS } : { ...B[from], ...(TA_KEEP as Record<string, Partial<Sh>>)[from], ...(CH_KEEP as Record<string, Partial<Sh>>)[from] }; // (MF-2) TA の 4 プランの写しも元の値のまま // (MF-1) grouper の写しはひれを前の値のまま（別グループの見た目を変えない）
}
for (const g of Object.keys(PLAN_GROUP)) if (!B[g]) throw new Error(`fishGroups: プラン ${g}（${PLAN_GROUP[g]}）が species2.ts の B にない`);
/** 体：グループの既定 → プラン → 種の上書き。グループに入るプランなら `grp` が付く（fishGroups.ts）。 */
export const sh = (k: string, o: Partial<Sh> = {}): Sh => layerBody(k, B[k], o);

// ----------------------------------------------------------------------------- regions
const REEF: Region = [-190, 190, 135, 335];
const EDGE: Region = [-180, 180, 290, 360];
const LAG: Region = [-180, 180, -50, 115];
const ROCK: Region = [60, 200, 60, 330];
const OFF: Region = [-150, 150, 380, 700];
const DROP: Region = [-170, 170, 335, 470];
const DEEP: Region = [-150, 150, 730, 1060];
const SURF: Region = [-150, 150, 60, 650];

const HAB: Record<Habitat, { behavior: SpeciesDef['behavior']; region: Region; speed: number; flee: number; spread: number; label: string }> = {
  coralHover: { behavior: 'school', region: 'coralTops', speed: 0.4, flee: 2.6, spread: 1.0, label: '枝サンゴの真上に群れて浮かぶ' },
  coralPick: { behavior: 'solo', region: 'coralTops', speed: 0.35, flee: 2.4, spread: 0.8, label: 'サンゴの表面をついばみながら移動する' },
  reefRoam: { behavior: 'school', region: REEF, speed: 0.55, flee: 3.5, spread: 2.2, label: 'サンゴ礁の上を回遊する' },
  rockyRoam: { behavior: 'school', region: ROCK, speed: 0.5, flee: 3.5, spread: 2.2, label: '岩礁の岩のまわりを泳ぐ' },
  midwater: { behavior: 'school', region: EDGE, speed: 0.9, flee: 5, spread: 4, label: '礁の縁の中層に群れる' },
  wall: { behavior: 'school', region: 'wallSpots', speed: 0.3, flee: 2.2, spread: 2.2, label: 'ドロップオフの壁沿いに群れる' },
  under: { behavior: 'solo', region: 'underTables', speed: 0.12, flee: 1.8, spread: 0.6, label: 'テーブルサンゴや岩棚の下の暗がりに潜む' },
  perch: { behavior: 'static', region: 'coralTops', speed: 0, flee: 1.6, spread: 0.3, label: 'サンゴや岩の上にじっと乗っている' },
  burrow: { behavior: 'buried', region: 'sandSpots', speed: 0, flee: 3.2, spread: 0.6, label: '砂地の巣穴の上でホバリングし、驚くと穴に隠れる' },
  sandForage: { behavior: 'school', region: 'sandSpots', speed: 0.35, flee: 3, spread: 1.6, label: '砂地すれすれで餌を探す' },
  seagrass: { behavior: 'school', region: 'grassSpots', speed: 0.35, flee: 3, spread: 2, label: '海草藻場をゆっくり移動する' },
  surface: { behavior: 'school', region: SURF, speed: 0.9, flee: 4, spread: 3, label: '水面直下を泳ぐ' },
  cleaner: { behavior: 'anemone', region: 'coralTops', speed: 0.3, flee: 0, spread: 0.5, label: 'サンゴの根の「クリーニングステーション」で客を待つ' },
};

export type FishSpec = {
  id: string; name: string; sci: string; zone: ZoneId; d: [number, number]; size: number; r?: 1 | 2 | 3 | 4;
  body: Sh; look: Look; hab: Habitat; n: number; g?: number; desc: string;
  region?: Region; speed?: number; flee?: number; spread?: number; swim?: [number, number, number]; metal?: number; photoRange?: number; glow?: number; behavior?: SpeciesDef['behavior']; pitch?: number;
  aggro?: SpeciesDef['aggro'];
};

export function F(s: FishSpec): SpeciesDef {
  const h = HAB[s.hab];
  const sz = s.size;
  return {
    id: s.id, name: s.name, sci: s.sci, zone: s.zone, depth: s.d, size: sz, rarity: s.r ?? 1,
    desc: s.desc, hint: `${zoneLabel[s.zone]}。${h.label}。`,
    kind: 'fish', fish: s.body,
    paint: (p: Paint) => paintLook(p, s.look),
    count: s.n, groups: s.g ?? (['perch', 'burrow', 'under', 'coralPick', 'cleaner'].includes(s.hab) ? s.n : Math.max(1, Math.round(s.n / 6))),
    behavior: s.behavior ?? h.behavior, region: s.region ?? h.region,
    speed: s.speed ?? h.speed * Math.min(2.5, 0.6 + sz * 2), flee: s.flee ?? h.flee, spread: s.spread ?? h.spread,
    swim: s.swim ?? [Math.max(0.8, 5.5 - sz * 4), sz < 0.4 ? 0.05 : 0.04, 4],
    mat: { metal: s.metal ?? 0.08, rough: (s.metal ?? 0) > 0.3 ? 0.3 : 0.5, glow: s.glow },
    photoRange: s.photoRange ?? Math.max(3.5, Math.min(30, sz * 14 + 3)),
    hab: s.hab, habLabel: h.label, pitch: s.pitch, aggro: s.aggro,
  };
}
const zoneLabel: Record<ZoneId, string> = { lagoon: '浅瀬ラグーン', reef: 'サンゴ礁', rocky: '岩礁', dropoff: 'ドロップオフ', offshore: '沖の大海原', deep: '深海', cold: '流氷の入り江', ruins: '海底遺跡', bluehole: 'ブルーホール', cave: '水中洞窟', kelp: '海藻の森', estuary: '河口', river: '川' };

// ----------------------------------------------------------------------------- catalog
const Y = '#f6d21e', BK = '#141414', WH = '#f6f4ee';

export const MORE_SPECIES: SpeciesDef[] = [
  // ============================== サンゴ礁：スズメダイ・クマノミ
  F({ id: 'rurisuzu', name: 'ルリスズメダイ', sci: 'Chrysiptera cyanea', zone: 'reef', d: [0.5, 10], size: 0.07, body: sh('damsel'), hab: 'coralHover', n: 80, g: 12,
    look: { c: ['#1c5ae8', '#2a74f4', '#4a8ef8'], fin: '#2a6ae8', tail: '#3a7af0', iris: '#123' }, desc: '瑠璃色に輝く小さなスズメダイ。浅いサンゴの枝の間を出入りする。' }),
  F({ id: 'misuji', name: 'ミスジリュウキュウスズメダイ', sci: 'Dascyllus aruanus', zone: 'reef', d: [0.5, 20], size: 0.07, body: sh('damsel', { H: 0.56 }), hab: 'coralHover', n: 60, g: 10,
    look: { c: [WH, WH, '#ececec'], fin: BK, tail: '#dcdcdc', bars: [[0.32, 0.12, BK], [0.02, 0.14, BK], [-0.3, 0.1, BK]] }, desc: '白黒3本の太い帯。枝サンゴ1群体に家族で暮らし、危険を感じると枝の奥へ逃げ込む。' }),
  F({ id: 'mitsuboshi', name: 'ミツボシクロスズメダイ', sci: 'Dascyllus trimaculatus', zone: 'reef', d: [1, 40], size: 0.09, body: sh('damsel', { H: 0.56 }), hab: 'coralHover', n: 30, g: 8,
    look: { c: ['#1a1a1c', '#202022', '#26262a'], fin: '#151515', ocel: [[0.05, 0.42, 4, WH], [0.3, 0.05, 3.5, WH]] }, desc: '黒い体に白い点が3つ。幼魚はイソギンチャクに隠れることもある。' }),
  F({ id: 'sorasuzu', name: 'ソラスズメダイ', sci: 'Pomacentrus coelestis', zone: 'reef', d: [1, 20], size: 0.07, body: sh('damsel'), hab: 'coralHover', n: 60, g: 10,
    look: { c: ['#2e6cf0', '#3c82f6', '#f2d23a'], mid: 0.55, fin: '#3a7af0', tail: Y, anal: Y, iris: '#123' }, desc: '空色の体に黄色い腹と尾。サンゴのがれ場の上で群れる。' }),
  F({ id: 'nettaisuzu', name: 'ネッタイスズメダイ', sci: 'Pomacentrus moluccensis', zone: 'reef', d: [1, 14], size: 0.07, body: sh('damsel'), hab: 'coralHover', n: 50, g: 9,
    look: { c: ['#f6d020', '#f8dc2a', '#fae860'], fin: '#f4cc20' }, desc: '全身鮮やかなレモンイエロー。枝サンゴの周りから離れない。' }),
  F({ id: 'yosuji', name: 'フタスジリュウキュウスズメダイ', sci: 'Dascyllus reticulatus', zone: 'reef', d: [1, 30], size: 0.07, body: sh('damsel', { H: 0.55 }), hab: 'coralHover', n: 40, g: 8,
    look: { c: ['#9aa6ae', '#c0c8cc', '#dfe3e4'], fin: '#2a2a2a', tail: '#d0d4d6', bars: [[0.3, 0.07, '#1e1e1e'], [-0.18, 0.06, '#1e1e1e']], net: 'rgba(80,90,100,0.35)' }, desc: '銀灰色に2本の黒帯。ハナヤサイサンゴなどに群れて暮らす。' }),
  F({ id: 'hamakumanomi', name: 'ハマクマノミ', sci: 'Amphiprion frenatus', zone: 'reef', d: [1, 12], size: 0.11, body: sh('clown'), hab: 'cleaner', behavior: 'anemone', region: 'anemones', n: 10, g: 5,
    look: { c: ['#c8340c', '#e04a12', '#e86020'], fin: '#e05010', bars: [[0.3, 0.06, WH, BK]] }, desc: '赤オレンジの体に白帯1本。イソギンチャクに強く縄張りをもつ。' }),
  F({ id: 'kumanomi', name: 'クマノミ', sci: 'Amphiprion clarkii', zone: 'reef', d: [1, 20], size: 0.12, body: sh('clown'), hab: 'cleaner', behavior: 'anemone', region: 'anemones', n: 10, g: 5,
    look: { c: ['#3a2410', '#5a3410', '#f09030'], mid: 0.4, fin: '#f0a020', tail: '#f6e080', bars: [[0.3, 0.07, WH, '#222'], [0.0, 0.08, WH, '#222']] }, desc: '黒褐色の体に白帯2本、ヒレは黄色。いろいろなイソギンチャクと共生する。' }),
  F({ id: 'hanabirakuma', name: 'ハナビラクマノミ', sci: 'Amphiprion perideraion', zone: 'reef', d: [2, 20], size: 0.09, body: sh('clown'), hab: 'cleaner', behavior: 'anemone', region: 'anemones', n: 10, g: 5,
    look: { c: ['#f0a07a', '#f6b48e', '#f8c4a2'], fin: '#f6c0a0', bars: [[0.3, 0.025, WH]], hl: [[0.5, 0.08, WH, -0.45, 0.45]] }, desc: '淡いピンク色に背中の白線。花びらのような可憐なクマノミ。' }),
  // ============================== サンゴ礁：チョウチョウウオ・ヤッコ
  F({ id: 'chouhan', name: 'チョウハン', sci: 'Chaetodon lunula', zone: 'reef', d: [1, 30], size: 0.18, body: sh('butterfly'), hab: 'coralPick', n: 8, g: 4,
    look: { c: ['#e8b028', '#f0c030', '#f2cc44'], fin: '#e8aa20', tail: '#f0b828', eyeBar: BK, bars: [[0.3, 0.05, WH]], ocel: [[-0.32, 0.36, 5, BK]], lines: { n: 6, color: 'rgba(200,90,20,0.6)', ang: 30 } }, desc: '黄色の体に黒い仮面。夜行性で、昼はペアでサンゴの陰にいることが多い。' }),
  F({ id: 'fuurai', name: 'フウライチョウチョウウオ', sci: 'Chaetodon vagabundus', zone: 'reef', d: [1, 30], size: 0.17, body: sh('butterfly'), hab: 'coralPick', n: 8, g: 4,
    look: { c: [WH, '#f8f6f0', '#f0eee6'], fin: Y, tail: Y, eyeBar: BK, lines: { n: 9, color: 'rgba(60,60,60,0.55)', ang: 40 }, rear: [-0.25, '#f2c030'] }, desc: '白地に細い斜線、後ろ半分が黄色。サンゴ礁のどこにでもいる「風来坊」。' }),
  F({ id: 'chouchouuo', name: 'チョウチョウウオ', sci: 'Chaetodon auripes', zone: 'reef', d: [1, 20], size: 0.18, body: sh('butterfly'), hab: 'coralPick', n: 8, g: 4,
    look: { c: ['#e0b030', '#e8bc3a', '#eec84c'], fin: '#e0a020', eyeBar: BK, lines: { n: 10, color: 'rgba(120,70,10,0.45)', ang: 0 } }, desc: '黄褐色に細い縦じま。日本の岩礁やサンゴ礁でごく普通に見られる。' }),
  F({ id: 'fueyakko', name: 'フエヤッコダイ', sci: 'Forcipiger flavissimus', zone: 'reef', d: [2, 60], size: 0.18, body: sh('longnose'), hab: 'coralPick', n: 6, g: 3,
    look: { c: [Y, '#f8d828', '#f8dc40'], fin: Y, tail: '#e8e0c0', front: [0.25, '#1a1a1a'], hl: [[-0.25, 0.5, WH, 0.25, 0.55]], ocel: [[-0.42, -0.35, 3, BK]] }, desc: '笛のように長い口先で、サンゴの隙間の小動物をつまみ出す。' }),
  F({ id: 'hatatatedai', name: 'ハタタテダイ', sci: 'Heniochus acuminatus', zone: 'reef', d: [2, 75], size: 0.22, body: sh('banner'), hab: 'reefRoam', n: 8, g: 2,
    look: { c: [WH, WH, '#f0f0ea'], fin: Y, tail: Y, dorsal: WH, bars: [[0.3, 0.14, BK], [-0.08, 0.14, BK]] }, desc: '白黒の帯と旗のように伸びた背ビレ。ツノダシとよく間違えられる。' }),
  F({ id: 'tatejima', name: 'タテジマキンチャクダイ', sci: 'Pomacanthus imperator', zone: 'reef', d: [3, 70], size: 0.32, r: 2, body: sh('angel'), hab: 'under', n: 4, g: 4,
    look: { c: ['#203a9a', '#2848b0', '#3050b8'], fin: '#2a40a0', tail: Y, lines: { n: 14, color: '#f2d030', w: 2.2, ang: 0 }, front: [0.32, '#1a2a6a'], eyeBar: '#101830' }, desc: '青地に黄色の縦じまが並ぶ豪華なヤッコ。幼魚は青に白い渦巻き模様で別の魚のよう。' }),
  F({ id: 'sazanamiyakko', name: 'サザナミヤッコ', sci: 'Pomacanthus semicirculatus', zone: 'reef', d: [2, 40], size: 0.3, r: 2, body: sh('angel'), hab: 'under', n: 4, g: 4,
    look: { c: ['#3a3a28', '#4a4a30', '#5a5432'], fin: '#3a5a7a', tail: '#4a6a8a', spots: [[60, 0.003, 0.006, '#7ab0e0']], scales: 0.15 }, desc: '成魚は暗い黄緑に青い小点。岩棚の下をゆったり泳ぐ。' }),
  F({ id: 'nishikiyakko', name: 'ニシキヤッコ', sci: 'Pygoplites diacanthus', zone: 'reef', d: [3, 50], size: 0.22, r: 2, body: sh('angel'), hab: 'under', n: 4, g: 4,
    look: { c: ['#f0a020', '#f4b030', '#f6c040'], fin: '#2a3a8a', tail: Y, bars: [[0.3, 0.035, WH, '#2a3a8a'], [0.18, 0.035, WH, '#2a3a8a'], [0.06, 0.035, WH, '#2a3a8a'], [-0.06, 0.035, WH, '#2a3a8a'], [-0.18, 0.035, WH, '#2a3a8a'], [-0.3, 0.03, WH, '#2a3a8a']] }, desc: 'オレンジに青縁の白い帯が並ぶ。サンゴ礁の洞窟の入口によくいる。' }),
  F({ id: 'ruriyakko', name: 'ルリヤッコ', sci: 'Centropyge bispinosa', zone: 'reef', d: [5, 45], size: 0.09, body: sh('angel', { H: 0.55 }), hab: 'under', n: 8, g: 6,
    look: { c: ['#2a2a9a', '#e86a20', '#f08a30'], mid: 0.55, fin: '#2a2a90', lines: { n: 12, color: 'rgba(40,40,140,0.6)', ang: 0 } }, desc: 'オレンジと瑠璃色のグラデーション。サンゴの隙間からほとんど離れない。' }),
  F({ id: 'renten', name: 'レンテンヤッコ', sci: 'Centropyge tibicen', zone: 'reef', d: [3, 35], size: 0.12, body: sh('angel', { H: 0.55 }), hab: 'under', n: 6, g: 6,
    look: { c: ['#141428', '#1a1a34', '#202040'], fin: '#1a1a34', anal: Y, ocel: [[0.0, 0.1, 7, WH]] }, desc: '黒い体の側面に大きな白い斑。腹ビレが黄色い小型のヤッコ。' }),
  // ============================== サンゴ礁：ハギ・アイゴ
  F({ id: 'hirenaga', name: 'ヒレナガハギ', sci: 'Zebrasoma veliferum', zone: 'reef', d: [1, 30], size: 0.3, r: 2, body: sh('sailtang'), hab: 'reefRoam', n: 6, g: 3,
    look: { c: ['#5a4a30', '#c8b070', '#d8c890'], fin: '#3a3020', tail: '#c0b060', bars: [[0.3, 0.06, '#2a2418'], [0.1, 0.08, '#3a3020'], [-0.12, 0.08, '#3a3020'], [-0.3, 0.06, '#3a3020']], spots: [[30, 0.004, 0.008, '#e8dca0']] }, desc: '帆のように大きな背ビレと尻ビレ。ヒレを広げて相手を威嚇する。' }),
  F({ id: 'kiirohagi', name: 'キイロハギ', sci: 'Zebrasoma flavescens', zone: 'reef', d: [1, 45], size: 0.18, body: sh('sailtang', { dorsal: [{ a: 0.1, b: 0.78, h: 0.2, sweep: 0.3 }], anal: [{ a: 0.1, b: 0.55, h: 0.16 }] }), hab: 'reefRoam', n: 10, g: 3,
    look: { c: [Y, '#f8d820', '#f8e040'], fin: '#f4d010' }, desc: '全身鮮やかな黄色。藻を食べながら小さな群れで礁を巡る。' }),
  F({ id: 'nijihagi', name: 'ニジハギ', sci: 'Acanthurus lineatus', zone: 'reef', d: [0.5, 6], size: 0.3, body: sh('tang'), hab: 'reefRoam', n: 10, g: 3,
    look: { c: ['#f0b020', '#f0b828', '#c8d0e0'], mid: 0.4, fin: '#2a5aa0', tail: '#2a4a90', lines: { n: 9, color: '#1a3a9a', w: 2.2, y0: 0.48, y1: 0.0 } }, desc: '黄色と青の縞が美しい。波の打ち寄せる礁原で縄張りを守る。' }),
  F({ id: 'shimahagi', name: 'シマハギ', sci: 'Acanthurus triostegus', zone: 'reef', d: [0.5, 20], size: 0.2, body: sh('tang'), hab: 'reefRoam', n: 30, g: 2, spread: 4,
    look: { c: ['#c8d0b0', '#dfe2cc', '#eef0e2'], fin: '#c8c8b0', eyeBar: '#222', bars: [[0.22, 0.025, '#222'], [0.05, 0.025, '#222'], [-0.12, 0.025, '#222'], [-0.3, 0.025, '#222']] }, desc: '囚人服のような細い縞。大群で礁原の藻をいっせいに食べ尽くす。' }),
  F({ id: 'tenguhagi', name: 'テングハギ', sci: 'Naso unicornis', zone: 'reef', d: [1, 80], size: 0.5, r: 2, body: sh('unicorn', { peak: 0.58, nose: 0.55, ped: 0.12, hump: 0.13, tail: 'lunate', tailL: 0.17, tailH: 0.44, pedW: 0.2, parts: [{ k: 'horn', len: 0.075, r: 0.06, t: 0.88, ang: 0.45 }] }), hab: 'midwater', n: 10, g: 2,
    look: { c: ['#5a6a70', '#7a8a8e', '#8a9496'], fin: '#6a7a80', tail: '#5a6a70', snout: '#4a5a60' }, desc: '額の角が特徴的な大型のハギ。礁の縁の中層を群れで泳ぐ。' }),
  F({ id: 'hifukiaigo', name: 'ヒフキアイゴ', sci: 'Siganus unimaculatus', zone: 'reef', d: [1, 25], size: 0.2, body: sh('rabbit'), hab: 'coralPick', n: 6, g: 3,
    look: { c: [Y, '#f8d828', '#f8e050'], fin: Y, front: [0.22, '#f2f0e8'], hl: [[0.0, 0.25, '#1a1a1a', 0.3, 0.55]], ocel: [[-0.05, 0.25, 4, BK]] }, desc: '黄色い体に白黒の顔。ヒレの棘には毒があるので要注意。' }),
  // ============================== サンゴ礁：ベラ・ブダイ
  F({ id: 'honsomewake', name: 'ホンソメワケベラ', sci: 'Labroides dimidiatus', zone: 'reef', d: [1, 40], size: 0.09, body: sh('wrasse', { H: 0.2 }), hab: 'cleaner', n: 10, g: 10,
    look: { c: ['#7ab0e8', '#a8d0f4', '#e8f0f8'], fin: '#3a6ad8', tail: '#2a5ad0', hl: [[0.0, 0.14, '#111', -0.55, 0.5]] }, desc: '他の魚の体の寄生虫を食べる「掃除屋」。大きな魚も口を開けて掃除を待つ。' }),
  F({ id: 'yamabuki', name: 'ヤマブキベラ', sci: 'Thalassoma lutescens', zone: 'reef', d: [1, 30], size: 0.22, body: sh('wrasse'), hab: 'reefRoam', n: 8, g: 4, speed: 0.9,
    look: { c: ['#5ac080', '#f0d040', '#f4dc58'], mid: 0.3, fin: '#e8c830', tail: '#3aa070', front: [0.3, '#3a9a8a'], lines: { n: 3, color: 'rgba(230,100,140,0.6)', ang: 0, y0: 0.4, y1: 0.2 } }, desc: '雄は緑と黄色、頭にピンクの線。せわしなく泳ぎ回る。' }),
  F({ id: 'nishikibera', name: 'ニシキベラ', sci: 'Thalassoma cupido', zone: 'reef', d: [1, 20], size: 0.15, body: sh('wrasse'), hab: 'reefRoam', n: 10, g: 4, speed: 0.9,
    look: { c: ['#2a8a5a', '#d84a4a', '#3a9a6a'], mid: 0.5, fin: '#2a7a5a', hl: [[0.2, 0.12, '#2a7a6a'], [-0.15, 0.12, '#2a7a6a']] }, desc: '緑と赤の錦模様。ダイバーの周りに寄ってきてつつくこともある。' }),
  F({ id: 'kanmuri', name: 'カンムリベラ', sci: 'Coris aygula', zone: 'reef', d: [2, 30], size: 0.5, r: 2, body: sh('bigwrasse', { ...BE_KEEP.bigwrasse, H: 0.32, peak: 0.5, nose: 0.9, ped: 0.25, hump: 0.12, belly: 0.15, parts: [{ k: 'lips', size: 0.08 }] }), hab: 'sandForage', n: 3, g: 3, speed: 0.6,
    look: { c: ['#8a8580', '#858d88', '#75877f'], fin: '#5a6a5a', bars: [[-0.12, 0.05, '#7ac08a']], spots: [[30, 0.003, 0.006, '#5a9a6a']] }, desc: '成魚は暗緑色で額がこぶ状に出る。幼魚は白地にオレンジの眼状斑。' }),
  F({ id: 'napoleon', name: 'メガネモチノウオ', sci: 'Cheilinus undulatus', zone: 'dropoff', d: [3, 60], size: 1.6, r: 3, body: sh('bigwrasse', { ...BE_KEEP.bigwrasse, H: 0.32, peak: 0.5, nose: 0.75, ped: 0.22, hump: 0.2, belly: 0.15, parts: [{ k: 'lips', size: 0.09 }] }), hab: 'midwater', region: [-160, 160, 300, 380], n: 1, g: 1, speed: 0.5, flee: 0,
    look: { c: ['#748f98', '#7a8b91', '#60838d'], fin: '#4a7a88', lines: { n: 18, color: 'rgba(20,60,60,0.5)', ang: 60 }, eyeBar: '#1a3a3a' }, desc: '「ナポレオンフィッシュ」。こぶのある額と分厚い唇をもつ巨大ベラ。人懐こい個体もいる。' }),
  F({ id: 'aobudai', name: 'アオブダイ', sci: 'Scarus ovifrons', zone: 'reef', d: [3, 30], size: 0.6, r: 2, body: sh('parrot'), hab: 'reefRoam', n: 4, g: 2,
    look: { c: ['#1a4a9a', '#2a62b0', '#3a72c0'], fin: '#2a52a0', scales: 0.2, snout: '#5a8ac8' }, desc: '全身が青い大型のブダイ。成長すると額がこぶ状にふくらむ。' }),
  F({ id: 'irobudai', name: 'イロブダイ', sci: 'Cetoscarus ocellatus', zone: 'reef', d: [2, 30], size: 0.4, r: 2, body: sh('parrot', { ...BE_KEEP.parrot, H: 0.26, ped: 0.2, parts: [{ k: 'beak', size: 0.1 }] }), hab: 'reefRoam', n: 3, g: 3,
    look: { c: ['#aeae98', '#869395', '#233e7f'], mid: 0.6, fin: '#e8608a', tail: '#3a8a6a', spots: [[30, 0.004, 0.008, '#e8f0a0']], scales: 0.2 }, desc: '成魚は緑とピンクの鮮やかな配色。幼魚は白い体にオレンジの帯と黒い眼状斑。' }),
  // ============================== サンゴ礁：ハタ・ゴンベ・フエダイ・タカサゴ
  F({ id: 'nijihata', name: 'ニジハタ', sci: 'Cephalopholis urodeta', zone: 'reef', d: [2, 40], size: 0.25, body: sh('grouper', { H: 0.29, hump: 0.05, peak: 0.56, ped: 0.17, tailL: 0.2, tailH: 0.32 }), hab: 'perch', n: 5, g: 5,
    look: { c: ['#a8301a', '#c03a1e', '#c84828'], fin: '#a8301a', tail: '#a03020', spots: [[40, 0.003, 0.006, '#3a90d0']], hl: [[-0.0, 0.0, '#fff', -0.6, -0.55]] }, desc: '赤い小型のハタ。尾ビレに白い斜め線がある。サンゴの上で獲物を待ち伏せる。' }),
  F({ id: 'barahata', name: 'バラハタ', sci: 'Variola louti', zone: 'dropoff', d: [3, 150], size: 0.6, r: 2, body: sh('lyre', { H: 0.24, peak: 0.4, nose: 0.45, ped: 0.4, tailL: 0.28, tailH: 0.3 }), hab: 'midwater', region: [-160, 160, 300, 380], n: 3, g: 3, speed: 0.5,
    look: { c: ['#a2736d', '#bd7467', '#a48476'], fin: '#b86058', tail: '#b86058', finEdge: '#f0d040', spots: [[70, 0.004, 0.008, '#f0a0d0']] }, desc: '三日月形の尾ビレをもつ赤いハタ。毒をもつことがあるので食用には注意。' }),
  F({ id: 'aonomehata', name: 'アオノメハタ', sci: 'Cephalopholis argus', zone: 'reef', d: [1, 40], size: 0.4, body: sh('grouper', { H: 0.36, peak: 0.45, nose: 0.65, ped: 0.25, tailL: 0.16, tailH: 0.26, hump: 0.04, belly: 0.15, ...GROUPER_OLD_FINS }), hab: 'perch', n: 4, g: 4,
    look: { c: ['#8f805b', '#957f63', '#736e78'], fin: '#6a5a40', spots: [[90, 0.004, 0.007, '#5aa0e0']], bars: [[0.0, 0.06, 'rgba(255,255,255,0.12)']] }, desc: '暗褐色に青い小点がびっしり。目の周りが青い。' }),
  F({ id: 'megane-gonbe', name: 'メガネゴンベ', sci: 'Paracirrhites arcatus', zone: 'reef', d: [1, 30], size: 0.12, body: sh('hawk'), hab: 'perch', n: 8, g: 8,
    look: { c: ['#c86a5a', '#e08a72', '#f0b0a0'], fin: '#e08a72', hl: [[0.0, 0.08, WH, -0.5, 0.1]], ocel: [[0.37, 0.15, 4, '#f08a30', '#2a8aa0']] }, desc: '目の後ろに眼鏡のような模様。ハナヤサイサンゴの枝の上にちょこんと乗っている。' }),
  F({ id: 'hoshigonbe', name: 'ホシゴンベ', sci: 'Paracirrhites forsteri', zone: 'reef', d: [1, 35], size: 0.18, body: sh('hawk'), hab: 'perch', n: 6, g: 6,
    look: { c: ['#5a3a2a', '#c86a3a', '#f0e0c0'], mid: 0.45, fin: '#c86a3a', front: [0.25, '#c84a3a'], spots: [[30, 0.003, 0.005, '#3a1a1a', [0.2, 0.5, -0.1, 0.4]]] }, desc: '頭に赤い小点が散らばるゴンベ。サンゴの上から獲物に飛びかかる。' }),
  F({ id: 'yosujifuedai', name: 'ヨスジフエダイ', sci: 'Lutjanus kasmira', zone: 'reef', d: [3, 150], size: 0.3, body: sh('snapper'), hab: 'midwater', n: 40, g: 2, spread: 4,
    look: { c: ['#f0c020', '#f4cc30', '#f8e8a0'], mid: 0.4, fin: Y, hl: [[0.32, 0.05, '#4a9ae0'], [0.15, 0.05, '#4a9ae0'], [-0.02, 0.05, '#4a9ae0'], [-0.19, 0.05, '#4a9ae0']] }, desc: '黄色い体に4本の青い縦線。昼間は大きな群れで根の周りにとどまる。' }),
  F({ id: 'nokogiridai', name: 'ノコギリダイ', sci: 'Gnathodentex aureolineatus', zone: 'reef', d: [3, 30], size: 0.25, body: sh('snapper'), hab: 'midwater', n: 24, g: 2, spread: 3,
    look: { c: ['#8a8a90', '#c0c4c8', '#e8eaec'], fin: '#e0c060', lines: { n: 6, color: 'rgba(240,200,60,0.55)', ang: 0, y0: 0.0, y1: -0.4 }, ocel: [[-0.3, 0.32, 4, '#f0c020']] }, desc: '銀色の体に金色の線、背中に黄色い点。群れで根の上に浮かぶ。' }),
  F({ id: 'umeiromodoki', name: 'ウメイロモドキ', sci: 'Caesio teres', zone: 'reef', d: [2, 40], size: 0.28, body: sh('fusilier'), hab: 'midwater', n: 60, g: 2, spread: 6, speed: 1.1,
    look: { c: ['#f2d020', '#3a7ad8', '#c0d8f0'], mid: 0.45, fin: '#3a7ad8', tail: Y, rear: [-0.05, '#f2d020'] }, desc: '青い体に黄色い背中と尾。中層を大群で泳ぎ、プランクトンを食べる。' }),
  F({ id: 'issentakasago', name: 'イッセンタカサゴ', sci: 'Pterocaesio tile', zone: 'reef', d: [2, 50], size: 0.22, body: sh('fusilier'), hab: 'midwater', n: 60, g: 2, spread: 6, speed: 1.1,
    look: { c: ['#3a6ac8', '#5a8ad8', '#e88a9a'], mid: 0.55, fin: '#d07080', tail: '#3a5aa8', hl: [[0.15, 0.05, '#80d0f0']] }, desc: '青い背と赤い腹、体側に光る一本線。礁の縁を大群で流れるように泳ぐ。' }),
  F({ id: 'asiakoshoudai', name: 'アジアコショウダイ', sci: 'Plectorhinchus picus', zone: 'reef', d: [3, 50], size: 0.6, r: 2, body: sh('sweetlips'), hab: 'under', n: 4, g: 2,
    look: { c: ['#3a3a3a', '#e8e8e4', '#f0f0ea'], mid: 0.3, fin: '#e8e0c0', spots: [[50, 0.005, 0.01, '#1a1a1a']], snout: '#c8c0b0' }, desc: '分厚い唇をもつ大型のコショウダイ。昼は岩棚の下でじっと休んでいる。' }),
  // ============================== サンゴ礁：夜の魚（テーブル下）
  F({ id: 'akamatsukasa', name: 'アカマツカサ', sci: 'Myripristis berndti', zone: 'reef', d: [2, 50], size: 0.25, body: sh('soldier'), hab: 'under', n: 24, g: 8,
    look: { c: ['#c82a1a', '#e03a22', '#f06a4a'], fin: '#e8402a', dorsal: '#f0c040', scales: 0.3, eyeBar: '#6a0a0a', iris: '#111' }, desc: '大きな目をもつ真っ赤な夜行性の魚。昼は暗がりに群れている。' }),
  F({ id: 'ittoudai', name: 'ウケグチイットウダイ', sci: 'Sargocentron spiniferum', zone: 'reef', d: [3, 120], size: 0.35, body: sh('soldier', { tail: 'fork' }), hab: 'under', n: 6, g: 4,
    look: { c: ['#c83a2a', '#d84a32', '#e8a090'], fin: '#e05a40', dorsal: '#c82a1a', lines: { n: 8, color: 'rgba(255,220,200,0.5)', ang: 0 }, iris: '#111' }, desc: 'えらに鋭い棘をもつ赤いイットウダイ。岩の割れ目の奥に潜む。' }),
  F({ id: 'kinsenishimochi', name: 'キンセンイシモチ', sci: 'Ostorhinchus properuptus', zone: 'reef', d: [1, 20], size: 0.09, body: sh('cardinal'), hab: 'under', n: 48, g: 10, spread: 0.8,
    look: { c: ['#c8a050', '#e0c070', '#f0dca0'], fin: '#e8d090', lines: { n: 5, color: 'rgba(200,120,40,0.7)', ang: 0 }, ocel: [[-0.42, 0.0, 3, BK]] }, desc: '金色の縦線が並ぶテンジクダイ。雄が卵を口の中で守って育てる。' }),
  F({ id: 'sukashitenjiku', name: 'スカシテンジクダイ', sci: 'Rhabdamia gracilis', zone: 'reef', d: [2, 20], size: 0.06, body: sh('cardinal', { H: 0.3 }), hab: 'under', n: 60, g: 4, spread: 1.0,
    look: { c: ['rgba(220,220,210,1)', '#e8e6dc', '#f2f0e8'], fin: '#e0ded0', hl: [[0.0, 0.02, '#c8a050']] }, desc: '体が半透明の小さなテンジクダイ。岩陰に雲のような大群をつくる。', metal: 0.4 }),
  F({ id: 'hatampo', name: 'ミナミハタンポ', sci: 'Pempheris oualensis', zone: 'reef', d: [1, 30], size: 0.18, body: sh('sweeper'), hab: 'under', region: 'underTables', n: 30, g: 3, spread: 1.4,
    look: { c: ['#8a5a3a', '#c88a5a', '#e8c0a0'], fin: '#a06a40', anal: '#3a2a1a' }, desc: '大きな目と長い尻ビレ。洞窟の中に群れ、夜になると出てくる。', metal: 0.3 }),
  // ============================== サンゴ礁：フグ・カワハギ・モンガラ
  F({ id: 'harisenbon', name: 'ハリセンボン', sci: 'Diodon holocanthus', zone: 'reef', d: [1, 40], size: 0.3, body: sh('porcupine'), hab: 'under', n: 5, g: 5,
    look: { c: ['#8a7a5a', '#c8b890', '#f0ece0'], mid: 0.45, fin: '#c8b890', spots: [[24, 0.008, 0.016, '#3a2a1a', [-0.3, 0.45, -0.05, 0.45]]], iris: '#2a4a3a' }, desc: '危険を感じると水を吸って膨らみ、全身の棘を立てる。実際の棘は約400本。' }),
  F({ id: 'kokutenfugu', name: 'コクテンフグ', sci: 'Arothron nigropunctatus', zone: 'reef', d: [2, 25], size: 0.25, body: sh('puffer'), hab: 'coralPick', n: 4, g: 4,
    look: { c: ['#8a8a90', '#a8a8ac', '#e8e0c0'], mid: 0.6, fin: '#8a8a90', spots: [[18, 0.006, 0.01, BK]], snout: '#3a3a3a' }, desc: '灰色の体に黒い点。サンゴの先端をかじって食べる。' }),
  F({ id: 'shimakinchaku', name: 'シマキンチャクフグ', sci: 'Canthigaster valentini', zone: 'reef', d: [1, 55], size: 0.09, body: sh('puffer', { H: 0.42, W: 0.3 }), hab: 'coralPick', n: 8, g: 6,
    look: { c: ['#f0ece6', '#f6f2ea', '#fafaf6'], fin: '#e8c060', tail: '#f0c060', saddle: [[0.25, 0.08, '#1a1a1a'], [0.05, 0.09, '#1a1a1a'], [-0.18, 0.08, '#1a1a1a']], spots: [[30, 0.003, 0.005, '#d08040']] }, desc: '黒い鞍模様をもつ小さなフグ。毒をもつので、そっくりに擬態するカワハギもいる。' }),
  F({ id: 'monngara', aggro: { kind: 'territory', chance: 0.25, range: 3, bite: 6, speed: 2.2 }, name: 'モンガラカワハギ', sci: 'Balistoides conspicillum', zone: 'reef', d: [1, 75], size: 0.4, r: 2, body: sh('trigger', { H: 0.34, peak: 0.59, nose: 0.7, tailL: 0.24, tailH: 0.38 }), hab: 'reefRoam', n: 2, g: 2,
    look: { c: ['#848a92', '#647595', '#a4b4c9'], fin: '#3a4048', tail: '#3a4048', spots: [[18, 0.012, 0.02, WH, [-0.2, 0.3, -0.45, -0.1]]], net: 'rgba(232,192,32,0.3)', snout: '#f0b030' }, desc: '黒い体の腹側に大きな白い水玉。派手な見た目でダイバーに大人気。' }),
  F({ id: 'gomamongara', aggro: { kind: 'territory', chance: 0.6, range: 4.5, bite: 10, speed: 2.6 }, name: 'ゴマモンガラ', sci: 'Balistoides viridescens', zone: 'reef', d: [1, 50], size: 0.6, r: 2, body: sh('trigger'), hab: 'sandForage', n: 2, g: 2, flee: 0,
    look: { c: ['#4a5a3a', '#8a8a5a', '#c8b880'], fin: '#3a4a2a', tail: '#3a4a2a', net: 'rgba(30,40,20,0.6)', front: [0.25, '#3a4a30'] }, desc: '産卵期には砂地の巣を守って、近づくダイバーにも突進してくる。' }),
  F({ id: 'murasame', name: 'ムラサメモンガラ', sci: 'Rhinecanthus aculeatus', zone: 'reef', d: [0.5, 5], size: 0.22, body: sh('trigger'), hab: 'sandForage', n: 4, g: 4,
    look: { c: ['#8a7a5a', '#d8ccb0', '#f2eee6'], mid: 0.45, fin: '#d8ccb0', hl: [[0.05, 0.05, '#2a4ab0', 0.15, 0.48]], bars: [[-0.2, 0.08, '#2a2a2a'], [-0.1, 0.03, '#3a6ac0']], snout: '#e8b040' }, desc: '前衛的な模様から「ピカソ・トリガー」と呼ばれる。浅い砂地とサンゴの境目にいる。' }),
  F({ id: 'tengukawahagi', name: 'テングカワハギ', sci: 'Oxymonacanthus longirostris', zone: 'reef', d: [0.5, 30], size: 0.1, body: sh('file', { nose: 0.05 }), hab: 'coralPick', n: 8, g: 4,
    look: { c: ['#2a8a7a', '#30a088', '#40b098'], fin: '#e8a020', spots: [[40, 0.008, 0.012, '#f0a020']], snout: '#f0a020' }, desc: '緑の体にオレンジの水玉。ミドリイシのポリプだけを食べる。' }),
  // ============================== サンゴ礁：その他
  F({ id: 'herayagara', name: 'ヘラヤガラ', sci: 'Aulostomus chinensis', zone: 'reef', d: [1, 120], size: 0.6, body: sh('cornet', { H: 0.08, W: 0.07 }), hab: 'coralPick', n: 4, g: 4, swim: [0.6, 0.01, 3],
    look: { c: ['#8a6a3a', '#a08048', '#b89060'], fin: '#a08048', lines: { n: 6, color: 'rgba(240,220,180,0.4)', ang: 0 } }, desc: '笛のような細長い体。サンゴや大きな魚に寄り添い、体を立てて獲物を待ち伏せる。' }),
  F({ id: 'kirinmino', name: 'キリンミノ', sci: 'Dendrochirus zebra', zone: 'reef', d: [2, 70], size: 0.2, r: 2, body: sh('lion', { pect: { t: 0.7, len: 0.32, wid: 0.36, down: 0.9, out: 0.8 } }), hab: 'under', n: 4, g: 4,
    look: { c: ['#8a3a2a', '#c86a50', '#f0d0c0'], fin: '#e8d0c0', bars: [[0.3, 0.04, '#5a1a10'], [0.15, 0.05, '#5a1a10'], [0.0, 0.05, '#5a1a10'], [-0.15, 0.05, '#5a1a10'], [-0.3, 0.04, '#5a1a10']] }, desc: '扇形の胸ビレをもつ小型のミノカサゴ。夜に狩りをして、昼は岩陰で休む。' }),
  F({ id: 'onidaruma', name: 'オニダルマオコゼ', sci: 'Synanceia verrucosa', zone: 'reef', d: [0.5, 30], size: 0.3, r: 3, body: sh('stonefish'), hab: 'perch', region: 'sandSpots', n: 3, g: 3, flee: 0,
    look: { c: ['#6a5a4a', '#7a6a58', '#8a7a64'], fin: '#6a5a4a', blotch: [60, ['rgba(140,90,70,0.6)', 'rgba(60,50,40,0.6)', 'rgba(180,160,120,0.4)']], noise: 0.3 }, desc: '世界最強クラスの毒棘をもつ。岩そっくりに擬態し、ほとんど見分けがつかない。' }),
  F({ id: 'hanabirautsubo', name: 'ハナビラウツボ', sci: 'Gymnothorax meleagris', zone: 'reef', d: [1, 40], size: 0.9, r: 2, body: sh('rattail', { H: 0.09, W: 0.08, tail: 'none', dorsal: [{ a: 0, b: 0.82, h: 0.025, sweep: 0 }], anal: [{ a: 0, b: 0.5, h: 0.02 }], pect: undefined, eyes: 0.18, eyeT: 0.93, segs: 30, rings: 8, peak: 0.6, nose: 0.6 }), hab: 'perch', behavior: 'crevice', region: 'crevices', n: 3, g: 3, swim: [0.8, 0.015, 8],
    look: { c: ['#3a2418', '#4a2c1c', '#5a3420'], fin: '#3a2418', spots: [[420, 0.003, 0.0052, '#f4ecd0']], iris: '#f0e0a0' }, desc: '茶色の体に白い花びらのような斑点。口の中まで白い。岩の隙間から顔を出す。' }),
  // ============================== ラグーン・砂地・海草
  F({ id: 'amiaigo', name: 'アミアイゴ', sci: 'Siganus spinus', zone: 'lagoon', d: [0.5, 8], size: 0.2, body: sh('rabbit'), hab: 'seagrass', n: 30, g: 3, spread: 3,
    look: { c: ['#6a6a4a', '#8a8a6a', '#b8b8a0'], fin: '#8a8a6a', net: 'rgba(240,240,220,0.35)' }, desc: '網目模様のアイゴ。海草を食べる。稚魚の群れは沖縄で「スク」と呼ばれる。' }),
  F({ id: 'bora', name: 'ボラ', sci: 'Mugil cephalus', zone: 'lagoon', d: [0.3, 5], size: 0.5, body: sh('mullet', { H: 0.27, anal: [{ a: 0.24, b: 0.32, h: 0.04 }], xsTop: 2.6 }), hab: 'surface', region: [-160, 160, -50, 150], n: 16, g: 2, spread: 3,
    look: { c: ['#2a2e2c', '#8c8e84', '#a69c96'], mid: 0.4, fin: '#8a98a2', lines: { n: 7, color: 'rgba(60,70,80,0.35)', ang: 0 } }, desc: '出世魚。水面近くを群れで泳ぎ、ときどき水面から跳ねる。', metal: 0.5 }),
  F({ id: 'okizayori', aggro: { kind: 'light', chance: 1, range: 12, bite: 8, speed: 7 }, name: 'オキザヨリ', sci: 'Tylosurus crocodilus', zone: 'lagoon', d: [0.2, 3], size: 1.1, r: 2, body: sh('halfbeak'), hab: 'surface', n: 6, g: 2, speed: 1.4, spread: 3,
    look: { c: ['#2a5a6a', '#8ab8c4', '#e8f0f2'], mid: 0.4, fin: '#5a8a98', hl: [[0.0, 0.18, '#3a7a9a']] }, desc: 'ダツの仲間。槍のような長いくちばし。水面直下を素早く泳ぐ。光に向かって突進することがある。', metal: 0.5 }),
  F({ id: 'ojisan', name: 'オジサン', sci: 'Parupeneus multifasciatus', zone: 'lagoon', d: [1, 40], size: 0.25, body: sh('goat'), hab: 'sandForage', n: 12, g: 4,
    look: { c: ['#c86a8a', '#e09aa8', '#f0d0d0'], fin: '#e8b0b8', bars: [[0.1, 0.06, '#2a1a1a'], [-0.1, 0.04, '#2a1a1a'], [-0.3, 0.05, '#2a1a1a']] }, desc: 'あごの2本のひげで砂の中の餌を探る。この「ひげ」が名前の由来。' }),
  F({ id: 'housuzi', name: 'ホウライヒメジ', sci: 'Parupeneus ciliatus', zone: 'lagoon', d: [1, 40], size: 0.3, body: sh('goat'), hab: 'sandForage', n: 8, g: 3,
    look: { c: ['#a86a5a', '#c88a7a', '#e8c8c0'], fin: '#d0a090', hl: [[0.15, 0.08, WH, 0.0, 0.5], [-0.05, 0.08, '#6a3a3a', -0.1, 0.45]], ocel: [[-0.36, 0.15, 3, '#3a1a1a']] }, desc: 'ひげで砂を掘り返しながら移動する。後ろにはおこぼれを狙う魚がついてくる。' }),
  F({ id: 'minamiakaeso', name: 'ミナミアカエソ', sci: 'Synodus variegatus', zone: 'lagoon', d: [2, 50], size: 0.25, body: sh('lizard'), hab: 'perch', region: 'sandSpots', n: 6, g: 6,
    look: { c: ['#a86a5a', '#c89a88', '#f0e8e0'], mid: 0.45, fin: '#d0b0a0', saddle: [[0.25, 0.05, '#8a2a2a'], [0.05, 0.05, '#8a2a2a'], [-0.15, 0.05, '#8a2a2a'], [-0.32, 0.05, '#8a2a2a']] }, desc: 'トカゲのような顔の待ち伏せ型ハンター。砂の上でじっと獲物を待つ。' }),
  F({ id: 'ogurotoragisu', name: 'オグロトラギス', sci: 'Parapercis sp.', zone: 'lagoon', d: [2, 25], size: 0.22, body: sh('sandperch', { H: 0.17, tail: 'truncate' }), hab: 'perch', region: 'sandSpots', n: 6, g: 6,
    look: { c: ['#c8b8a0', '#e0d4c0', '#f2ece2'], fin: '#e0d0b0', spots: [[30, 0.004, 0.008, '#6a5a4a']], ocel: [[-0.48, 0.0, 4, BK, WH]] }, desc: '砂地に腹ビレで体を支えて座る。尾の黒い眼状斑が目印。' }),
  F({ id: 'hatatatehaze', name: 'ハタタテハゼ', sci: 'Nemateleotris magnifica', zone: 'reef', d: [6, 60], size: 0.07, body: sh('dartgoby'), hab: 'burrow', n: 12, g: 6, flee: 3.5,
    look: { c: [WH, '#f6f0e8', '#f8f4ee'], front: [0.3, '#f0d070'], rear: [-0.15, '#e8502a'], fin: '#e8502a', dorsal: '#f0c0a0' }, desc: '長い背ビレを旗のように立ててホバリング。近づくとすぐ巣穴に隠れてしまう。' }),
  F({ id: 'hanahaze', name: 'ハナハゼ', sci: 'Ptereleotris hanae', zone: 'lagoon', d: [3, 50], size: 0.1, body: sh('dartgoby', { tail: 'round' }), hab: 'burrow', n: 12, g: 6,
    look: { c: ['#a8c8e8', '#c8e0f2', '#e8f2f8'], fin: '#b8d0e8', tail: '#f0e0a0' }, desc: '淡い水色の体。テッポウエビの巣穴を間借りして暮らす。' }),
  F({ id: 'yashahaze', name: 'ヤシャハゼ', sci: 'Stonogobiops yasha', zone: 'lagoon', d: [10, 40], size: 0.05, r: 2, body: sh('goby'), hab: 'burrow', n: 8, g: 6,
    look: { c: [WH, '#f6f6f2', '#fafaf8'], fin: '#2a2a2a', lines: { n: 4, color: '#e8602a', w: 3, ang: 30 } }, desc: '白地にオレンジの斜め線。共生するコトブキテッポウエビと一緒に巣穴の前にいる。' }),
  F({ id: 'ootenjiku', name: 'オオテンジクザメ', sci: 'Nebrius ferrugineus', zone: 'lagoon', d: [3, 70], size: 2.6, r: 3, body: sh('nurse'), hab: 'perch', region: 'sandSpots', n: 1, g: 1, flee: 0, photoRange: 20,
    look: { c: ['#9a7c4c', '#b09460', '#d8c8a0'], mid: 0.55, fin: '#9a7c4c', noise: 0.1 }, desc: '大きいがおとなしいサメ。昼間は砂地や岩棚の下でじっと眠っている。' }),
  F({ id: 'ira', name: 'イラ', sci: 'Choerodon azurio', zone: 'rocky', d: [5, 30], size: 0.4, body: sh('bigwrasse', { ...BE_KEEP.bigwrasse, H: 0.3, peak: 0.55, nose: 0.8, ped: 0.22, hump: 0.1, belly: 0.15, parts: [{ k: 'lips', size: 0.08 }] }), hab: 'rockyRoam', n: 4, g: 2,
    look: { c: ['#b7a295', '#908184', '#5b6962'], fin: '#a07868', bars: [[0.12, 0.06, '#5a2a2a']], hl: [[0.25, 0.04, '#5a8ae0', 0.3, 0.5]] }, desc: '額が張り出した大型のベラ。体の中央に黒い斜めの帯がある。' }),
  // ============================== 岩礁
  F({ id: 'ishigakidai', name: 'イシガキダイ', sci: 'Oplegnathus punctatus', zone: 'rocky', d: [3, 30], size: 0.5, body: sh('bream', { ...TA_KEEP.bream, H: 0.41, hump: 0.09, peak: 0.51, nose: 0.4, ped: 0.12, tailL: 0.19, tailH: 0.3, belly: -0.03, dorsal: [{ a: 0.2, b: 0.74, h: 0.08, jag: 0.4 }], anal: [{ a: 0.16, b: 0.36, h: 0.095 }], parts: [{ k: 'beak' }] }), hab: 'rockyRoam', n: 4, g: 2,
    look: { c: ['#97a8a3', '#a0aba9', '#92999d'], fin: '#3a3a3a', spots: [[90, 0.006, 0.012, '#1a1a1a']] }, desc: '石垣のような黒い斑点。イシダイと同じく硬い歯でウニやサザエを噛み砕く。' }),
  F({ id: 'mejina', name: 'メジナ', sci: 'Girella punctata', zone: 'rocky', d: [1, 20], size: 0.35, body: sh('bream'), hab: 'rockyRoam', n: 20, g: 3, spread: 3,
    look: { c: ['#2a3a3a', '#3a4848', '#5a6868'], fin: '#2a3434', scales: 0.25, iris: '#3a8ab0' }, desc: '黒っぽい体に青い目。磯釣りで人気の「グレ」。群れで岩礁を泳ぐ。' }),
  F({ id: 'kagokakidai', name: 'カゴカキダイ', sci: 'Microcanthus strigatus', zone: 'rocky', d: [1, 20], size: 0.15, body: sh('butterfly', { H: 0.6 }), hab: 'rockyRoam', n: 16, g: 3,
    look: { c: [Y, '#f8d828', '#f8e050'], fin: Y, lines: { n: 5, color: '#1a1a1a', w: 3.2, ang: 15 } }, desc: '黄色に黒い斜めの縞。駕籠をかつぐ人の姿に見立てた名前。' }),
  F({ id: 'nizadai', name: 'ニザダイ', sci: 'Prionurus scalprum', zone: 'rocky', d: [1, 20], size: 0.4, body: sh('tang'), hab: 'rockyRoam', n: 24, g: 3, spread: 3,
    look: { c: ['#4a4a44', '#5a5a52', '#7a7a70'], fin: '#3a3a34', tail: '#3a3a34', spots: [[5, 0.008, 0.01, '#1a1a1a', [-0.45, -0.3, -0.05, 0.05]]] }, desc: '尾の付け根に黒い骨質板が並ぶ。群れで岩の藻を食べる。' }),
  F({ id: 'gonzui', name: 'ゴンズイ', sci: 'Plotosus japonicus', zone: 'rocky', d: [1, 20], size: 0.15, body: sh('catfishRattail', { H: 0.16, W: 0.12, peak: 0.8, nose: 0.85, ped: 0.4, eyes: 0.12 }), hab: 'sandForage', region: [40, 200, 40, 320], n: 60, g: 2, spread: 1.0, speed: 0.4,
    look: { c: ['#3a2a1e', '#4a3424', '#6a5a48'], fin: '#3a2a1e', hl: [[0.12, 0.07, '#f0d040'], [-0.08, 0.07, '#f0d040']] }, desc: '黄色い2本線のナマズの仲間。幼魚は「ゴンズイ玉」と呼ばれる団子状の群れをつくる。毒棘あり。' }),
  F({ id: 'haokoze', name: 'ハオコゼ', sci: 'Paracentropogon rubripinnis', zone: 'rocky', d: [1, 15], size: 0.08, body: sh('scorp'), hab: 'perch', region: 'rockSpots', n: 8, g: 8,
    look: { c: ['#8a4a3a', '#a85a48', '#c88a7a'], fin: '#c84a3a', blotch: [40, ['rgba(60,20,10,0.5)', 'rgba(240,200,180,0.4)']] }, desc: '小さいが背ビレに毒棘をもつ。藻場の岩の上でじっとしている。' }),
  F({ id: 'oyabicha', name: 'オヤビッチャ', sci: 'Abudefduf vaigiensis', zone: 'rocky', d: [0.5, 15], size: 0.15, body: sh('damsel', { H: 0.5 }), hab: 'surface', region: [40, 200, 40, 330], n: 24, g: 3,
    look: { c: [Y, '#d8e0d0', '#eef0e8'], mid: 0.35, fin: '#c8d0c0', bars: [[0.22, 0.04, '#1a1a1a'], [0.06, 0.04, '#1a1a1a'], [-0.1, 0.04, '#1a1a1a'], [-0.26, 0.04, '#1a1a1a']] }, desc: '黄色い背中と5本の黒帯。浅い岩礁の水面近くで群れる。' }),
  F({ id: 'kawahagi', name: 'カワハギ', sci: 'Stephanolepis cirrhifer', zone: 'rocky', d: [1, 50], size: 0.2, body: sh('file'), hab: 'rockyRoam', n: 6, g: 3,
    look: { c: ['#8a7a5a', '#a8986a', '#c8bc94'], fin: '#c8b080', blotch: [30, ['rgba(60,50,30,0.4)']] }, desc: '硬い皮をはいで料理することが名の由来。おちょぼ口で餌を吹き出して探す。' }),
  F({ id: 'kitamakura', name: 'キタマクラ', sci: 'Canthigaster rivulata', zone: 'rocky', d: [1, 30], size: 0.13, body: sh('puffer', { H: 0.4, W: 0.3 }), hab: 'rockyRoam', n: 8, g: 4,
    look: { c: ['#8a6a3a', '#c8a870', '#f0e8d8'], mid: 0.45, fin: '#d8a050', hl: [[0.0, 0.06, '#5a3a20'], [-0.2, 0.05, '#5a3a20']], lines: { n: 6, color: 'rgba(80,140,200,0.4)', ang: 0, y0: 0.45, y1: 0.25 } }, desc: '皮膚に毒をもつ小型のフグ。名前は「北枕」から。' }),
  F({ id: 'isaki', name: 'イサキ', sci: 'Parapristipoma trilineatum', zone: 'rocky', d: [3, 40], size: 0.35, body: sh('snapper'), hab: 'midwater', region: [50, 200, 60, 330], n: 40, g: 2, spread: 4,
    look: { c: ['#6a6a50', '#9a9a7a', '#d8d8c8'], mid: 0.45, fin: '#8a8a6a', hl: [[0.2, 0.05, '#e8e0a0'], [0.02, 0.05, '#e8e0a0'], [-0.16, 0.04, '#e8e0a0']] }, desc: '若魚は3本の縦じま（ウリ坊）。岩礁の中層に大きな群れをつくる。' }),
  F({ id: 'takanohadai', name: 'タカノハダイ', sci: 'Goniistius zonatus', zone: 'rocky', d: [1, 20], size: 0.35, body: sh('sweetlips', { tail: 'fork' }), hab: 'perch', region: 'rockSpots', n: 6, g: 6,
    look: { c: ['#8a8070', '#b8b0a0', '#e0dcd0'], fin: '#c0b8a8', tail: '#e0dcd0', lines: { n: 7, color: 'rgba(90,60,40,0.75)', w: 4, ang: -35 }, spots: [[20, 0.004, 0.007, WH, [-0.65, -0.5, -0.15, 0.15]]] }, desc: '鷹の羽のような斜めの縞。胸ビレで体を支えて岩の上にとまっている。' }),
  F({ id: 'akahata', name: 'アカハタ', sci: 'Epinephelus fasciatus', zone: 'rocky', d: [2, 60], size: 0.3, body: sh('grouper', { H: 0.31, hump: 0.07, peak: 0.5, ped: 0.2, tailL: 0.17 }), hab: 'perch', region: 'rockSpots', n: 5, g: 5,
    look: { c: ['#c84a3a', '#d86a52', '#f0b0a0'], fin: '#d86a52', bars: [[0.3, 0.06, '#a02a20'], [0.14, 0.06, '#a02a20'], [-0.02, 0.06, '#a02a20'], [-0.18, 0.06, '#a02a20'], [-0.34, 0.05, '#a02a20']], dorsal: '#3a1a1a' }, desc: '赤い横じまの小型のハタ。岩の上や穴の入口でじっと獲物を待つ。' }),
  F({ id: 'kasago', name: 'カサゴ', sci: 'Sebastiscus marmoratus', zone: 'rocky', d: [2, 50], size: 0.22, body: sh('scorp'), hab: 'perch', region: 'rockSpots', n: 6, g: 6,
    look: { c: ['#6a3a2a', '#8a4a34', '#c8988a'], fin: '#8a4a34', blotch: [60, ['rgba(220,180,160,0.5)', 'rgba(40,20,10,0.5)']] }, desc: '岩の色にとけこむ根魚。大きな口で近くを通る小魚を一瞬でのみこむ。' }),
  F({ id: 'torautsubo', name: 'トラウツボ', sci: 'Muraena pardalis', zone: 'rocky', d: [2, 30], size: 0.9, r: 2, body: sh('rattail', { H: 0.09, W: 0.08, tail: 'none', dorsal: [{ a: 0, b: 0.82, h: 0.03, sweep: 0 }], anal: [{ a: 0, b: 0.5, h: 0.02 }], pect: undefined, eyes: 0.18, eyeT: 0.93, segs: 30, rings: 8, peak: 0.6, nose: 0.6 }), hab: 'perch', behavior: 'crevice', region: 'crevices', n: 3, g: 3, swim: [0.8, 0.015, 8],
    look: { c: ['#a8541e', '#c0702c', '#ecd9b0'], fin: '#a8541e', bars: [[0.3, 0.03, '#4a2008'], [0.18, 0.03, '#4a2008'], [0.06, 0.03, '#4a2008'], [-0.06, 0.03, '#4a2008'], [-0.18, 0.03, '#4a2008'], [-0.3, 0.03, '#4a2008']], spots: [[150, 0.003, 0.006, '#f8f0e0']] }, desc: 'オレンジの体に白と黒の斑。角のような鼻管をもつ派手なウツボ。' }),
  F({ id: 'soushihagi', name: 'ソウシハギ', sci: 'Aluterus scriptus', zone: 'rocky', d: [2, 80], size: 0.7, r: 2, body: sh('file', { H: 0.34 }), hab: 'rockyRoam', n: 2, g: 2,
    look: { c: ['#8a8a6a', '#a8a88a', '#c8c8b0'], fin: '#a8a88a', spots: [[50, 0.004, 0.008, '#2a2a2a']], lines: { n: 10, color: 'rgba(80,140,220,0.6)', ang: 25 } }, desc: '大きなカワハギの仲間。内臓に強い毒をもつので食べてはいけない。' }),
  F({ id: 'yaeyamaginpo', name: 'ヤエヤマギンポ', sci: 'Salarias fasciatus', zone: 'rocky', d: [0.3, 8], size: 0.12, body: sh('blenny'), hab: 'perch', region: 'rockSpots', n: 8, g: 8,
    look: { c: ['#4a5a3a', '#6a7a5a', '#a8b090'], fin: '#6a7a5a', blotch: [50, ['rgba(20,30,20,0.6)', 'rgba(200,220,180,0.4)']] }, desc: '岩の藻をはむ愛嬌のある顔。岩の上や穴からひょっこり顔を出す。' }),
  // ============================== 沖・ドロップオフ
  F({ id: 'kingyohanadai', name: 'キンギョハナダイ', sci: 'Pseudanthias squamipinnis', zone: 'dropoff', d: [3, 35], size: 0.1, body: sh('anthias'), hab: 'wall', n: 120, g: 6, spread: 2.4,
    look: { c: ['#f07a30', '#f8903a', '#f8a860'], fin: '#f8803a', dorsal: '#f06030', hl: [[0.0, 0.06, '#c060c0', 0.3, 0.55]] }, desc: 'オレンジ色の小さな魚が壁一面に群れる。雌から雄に性転換する。' }),
  F({ id: 'hanagoi', name: 'ハナゴイ', sci: 'Pseudanthias pascalus', zone: 'dropoff', d: [5, 60], size: 0.12, body: sh('anthias'), hab: 'wall', n: 60, g: 4, spread: 2.4,
    look: { c: ['#7a3ab8', '#9050d0', '#a868d8'], fin: '#8040c8', dorsal: '#f06090' }, desc: '鮮やかな紫色のハナダイ。ドロップオフの中層に群れてプランクトンを食べる。' }),
  F({ id: 'kasumiaji', name: 'カスミアジ', sci: 'Caranx melampygus', zone: 'dropoff', d: [2, 190], size: 0.8, r: 2, body: sh('jack', { keel: 0.3 }), hab: 'midwater', region: DROP, n: 4, g: 1, speed: 2.2, spread: 3,
    look: { c: ['#979ffb', '#6987a3', '#819587'], mid: 0.45, fin: '#2a6ad8', tail: '#2a6ad8', spots: [[40, 0.003, 0.006, '#1a2a3a', [-0.2, 0.5, 0.0, 0.45]]] }, desc: '青いヒレをもつアジ。群れで礁の縁を回り、小魚を追い込んで狩る。', metal: 0.5 }),
  F({ id: 'gt', name: 'ロウニンアジ', sci: 'Caranx ignobilis', zone: 'dropoff', d: [5, 80], size: 1.4, r: 3, body: sh('jack', { nose: 0.7, hump: 0.2 }), hab: 'midwater', region: DROP, n: 2, g: 1, speed: 2.2, spread: 3,
    look: { c: ['#3a4a50', '#8a989c', '#d8dee0'], mid: 0.45, fin: '#3a4448', tail: '#2a3438' }, desc: '「GT」と呼ばれる最強の釣りターゲット。礁の縁を悠々とパトロールする。', metal: 0.5 }),
  F({ id: 'onikamasu', name: 'オニカマス', sci: 'Sphyraena barracuda', zone: 'dropoff', d: [1, 100], size: 1.3, r: 2, body: sh('barracuda', { tailL: 0.16, tailH: 0.28, anal: [{ a: 0.25, b: 0.32, h: 0.04 }], mouthLift: 2 }), hab: 'midwater', region: DROP, n: 6, g: 2, speed: 0.6, spread: 4,
    look: { c: ['#2c87a7', '#9c9195', '#f2d9bf'], mid: 0.4, fin: '#3a4448', fangs: '#f0ead8', bars: [[0.2, 0.03, 'rgba(30,40,50,0.5)'], [0.05, 0.03, 'rgba(30,40,50,0.5)'], [-0.1, 0.03, 'rgba(30,40,50,0.5)'], [-0.25, 0.03, 'rgba(30,40,50,0.5)']], spots: [[10, 0.004, 0.007, '#1a1a1a', [-0.4, 0.0, -0.5, 0.0]]] }, desc: '「バラクーダ」。鋭い牙をもち、中層でじっと浮かんで獲物を狙う。', metal: 0.6 }),
  F({ id: 'mikazukitsubame', name: 'ナンヨウツバメウオ', sci: 'Platax orbicularis', zone: 'dropoff', d: [2, 30], size: 0.45, r: 2, body: sh('batfish'), hab: 'midwater', region: [-160, 160, 300, 390], n: 6, g: 1, speed: 0.4, flee: 0, spread: 3,
    look: { c: ['#8a8a88', '#b8b8b4', '#d8d8d4'], fin: '#5a5a58', bars: [[0.33, 0.05, '#2a2a28'], [0.15, 0.06, 'rgba(40,40,40,0.5)']] }, desc: '円盤のような体のツバメウオ。好奇心が強く、群れでダイバーについてくる。' }),
  F({ id: 'tsumuburi', name: 'ツムブリ', sci: 'Elagatis bipinnulata', zone: 'offshore', d: [1, 150], size: 0.9, r: 2, body: sh('jack', { H: 0.24, tail: 'fork', tailL: 0.24 }), hab: 'midwater', region: OFF, n: 12, g: 1, speed: 2.5, spread: 4,
    look: { c: ['#2a5ab0', '#7ab0d0', '#f0e8a0'], mid: 0.5, fin: '#e8d050', hl: [[0.12, 0.05, '#7ad0f0'], [-0.05, 0.05, '#f0d040']] }, desc: '「レインボーランナー」。青と黄の縦線が美しい高速の回遊魚。', metal: 0.5 }),
  F({ id: 'shiira', name: 'シイラ', sci: 'Coryphaena hippurus', zone: 'offshore', d: [0.5, 20], size: 1.2, r: 2, body: sh('mahi', { tailL: 0.14, tailH: 0.26, anal: [{ a: 0.08, b: 0.45, h: 0.05 }] }), hab: 'surface', region: OFF, n: 4, g: 1, speed: 2.4,
    look: { c: ['#2d6dad', '#777f75', '#ffc16d'], mid: 0.5, fin: '#2a8aa0', tail: '#e8d050', spots: [[30, 0.004, 0.008, '#2a6a9a']] }, desc: '金緑色に輝く外洋の魚。雄は額が切り立っている。流木や漂流物の下に集まる。', metal: 0.4 }),
  F({ id: 'katsuo', name: 'カツオ', sci: 'Katsuwonus pelamis', zone: 'offshore', d: [1, 100], size: 0.7, body: sh('tuna', { nose: 0.15, tailL: 0.12, tailH: 0.26, dorsal: [{ a: 0.48, b: 0.62, h: 0.07, sweep: 0.3 }, { a: 0.3, b: 0.38, h: 0.07, sweep: 0.5 }], anal: [{ a: 0.3, b: 0.38, h: 0.04 }], parts: [{ k: 'finlets', n: 7 }] }), hab: 'midwater', region: OFF, n: 30, g: 1, speed: 3.2, spread: 6,
    look: { c: ['#2a302c', '#6e7a88', '#cad0c8'], mid: 0.4, fin: '#2a3458', lines: { n: 4, color: 'rgba(40,50,80,0.6)', w: 3, ang: 0, y0: -0.1, y1: -0.45 } }, desc: '腹に縦じまのある回遊魚。大群で黒潮にのって北上する。', metal: 0.5 }),
  F({ id: 'basyou', name: 'バショウカジキ', sci: 'Istiophorus platypterus', zone: 'offshore', d: [0, 50], size: 2.6, r: 3, body: sh('sail', { H: 0.17, dorsal: [{ a: 0.28, b: 0.76, h: 0.3, sweep: 0.12 }], parts: [{ k: 'bill', len: 0.2, r: 0.085 }] }), hab: 'midwater', region: OFF, n: 2, g: 1, speed: 3.2,
    look: { c: ['#4a5584', '#7a8ea2', '#a6b4bc'], mid: 0.45, fin: '#2a3a7a', dorsal: '#2a4a9a', bars: [[0.2, 0.02, 'rgba(120,180,240,0.6)'], [0.0, 0.02, 'rgba(120,180,240,0.6)'], [-0.2, 0.02, 'rgba(120,180,240,0.6)']] }, desc: '芭蕉の葉のような巨大な背ビレ。時速100km以上で泳ぐといわれる。', metal: 0.4 }),
  F({ id: 'yogore', aggro: { kind: 'shark', chance: 0.5, range: 14, bite: 35, speed: 3.6 }, name: 'ヨゴレ', sci: 'Carcharhinus longimanus', zone: 'offshore', d: [0, 150], size: 2.5, r: 3, body: sh('shark', { H: 0.21, peak: 0.5, nose: 0.5, ped: 0.12, hump: 0.1, tailL: 0.22, tailH: 0.36, pect: { t: 0.64, len: 0.3, wid: 0.1, down: 0.3, out: 0.7 }, dorsal: [{ a: 0.5, b: 0.68, h: 0.16, sweep: 0.5 }, { a: 0.18, b: 0.24, h: 0.05 }] }), hab: 'midwater', region: OFF, n: 1, g: 1, speed: 1.0, flee: 0, swim: [1.0, 0.06, 3],
    look: { c: ['#7a7a70', '#8a8a80', '#e8e8e4'], mid: 0.55, fin: '#7a7a70' }, desc: '外洋性のサメ。丸く大きな胸ビレの先が白い。好奇心旺盛で船の周りにやってくる。' }),
  F({ id: 'silvertip', aggro: { kind: 'shark', chance: 0.3, range: 12, bite: 25, speed: 3.4 }, name: 'ツマジロ', sci: 'Carcharhinus albimarginatus', zone: 'dropoff', d: [10, 200], size: 2.2, r: 3, body: sh('shark', { H: 0.192, peak: 0.62, nose: 0.17, ped: 0.11, tailL: 0.19, tailH: 0.27, pect: { t: 0.64, len: 0.26, wid: 0.08, down: 0.3, out: 0.7 } }), hab: 'midwater', region: DROP, n: 1, g: 1, speed: 1.1, flee: 0, swim: [1.1, 0.06, 3],
    look: { c: ['#5a6670', '#7a868e', '#e8ecee'], mid: 0.55, fin: '#5a6670' }, desc: 'すべてのヒレの先が白く縁取られるメジロザメの仲間。ドロップオフの潮通しのよい場所を回遊する。' }),
  F({ id: 'manbou', name: 'マンボウ', sci: 'Mola mola', zone: 'offshore', d: [0, 200], size: 2.2, r: 3, body: sh('sunfish', { H: 0.73, peak: 0.34, nose: 0.02, ped: 0.07, xs: 2.5, parts: [{ k: 'clavus', len: 0.07, lobes: 8, a: 0.38, fin: 0.47 }] }), hab: 'midwater', region: OFF, n: 1, g: 1, speed: 0.4, flee: 0, swim: [0.4, 0.01, 1],
    look: { c: ['#7a6e5e', '#98998e', '#8e8b78'], fin: '#7a7468', noise: 0.15, spots: [[30, 0.005, 0.012, 'rgba(255,255,255,0.4)']] }, desc: '尾ビレのない不思議な形の巨大魚。背ビレと尻ビレをはばたかせて泳ぐ。' }),
  F({ id: 'tobiuo', name: 'トビウオ', sci: 'Cheilopogon sp.', zone: 'offshore', d: [0, 3], size: 0.3, body: sh('flying'), hab: 'surface', region: OFF, n: 20, g: 2, speed: 2.4, spread: 3,
    look: { c: ['#1a3a8a', '#7a9ac8', '#e8eef4'], mid: 0.4, fin: '#5a7ac0' }, desc: '大きな胸ビレを広げて水面から飛び出し、数百mも滑空する。', metal: 0.5 }),
  // ============================== 深海
  F({ id: 'houraieso', name: 'ホウライエソ', sci: 'Chauliodus sloani', zone: 'deep', d: [200, 430], size: 0.3, r: 2, body: sh('viper'), hab: 'midwater', region: DEEP, n: 6, g: 6, speed: 0.15, flee: 0, glow: 0x6ab8ff,
    look: { c: ['#1a2a30', '#3a4a50', '#5a6a70'], fin: '#1a2a30', spots: [[30, 0.003, 0.005, '#7ad0ff', [-0.4, 0.4, -0.45, -0.3]]], snout: '#e8e8e0' }, desc: '口に収まりきらない長い牙をもつ深海魚。腹側に発光器が並ぶ。' }),
  F({ id: 'onikinme', name: 'オニキンメ', sci: 'Anoplogaster cornuta', zone: 'deep', d: [250, 430], size: 0.16, r: 2, body: sh('fang'), hab: 'midwater', region: DEEP, n: 5, g: 5, speed: 0.15, flee: 0,
    look: { c: ['#1a1410', '#2a201a', '#3a2c22'], fin: '#1a1410', noise: 0.3, snout: '#e8e0d0' }, desc: '体の大きさに比べて世界一長い牙をもつ魚。真っ黒な体で光を反射しない。' }),
  F({ id: 'demenigisu', name: 'デメニギス', sci: 'Macropinna microstoma', zone: 'deep', d: [200, 430], size: 0.15, r: 3, body: sh('barreleye'), hab: 'midwater', region: DEEP, n: 3, g: 3, speed: 0.1, flee: 0, glow: 0x50f0a0,
    look: { c: ['#2a2a2a', '#3a3a38', '#4a4a46'], fin: '#5a5a58', front: [0.3, 'rgba(160,220,200,0.6)'], ocel: [[0.38, 0.25, 4, '#3af0a0']] }, desc: '頭が透明なドームになっていて、中の緑色の目が上を向いている不思議な魚。' }),
  F({ id: 'hadakaiwashi', name: 'ハダカイワシ', sci: 'Myctophidae', zone: 'deep', d: [150, 400], size: 0.08, body: sh('lantern', { H: 0.22 }), hab: 'midwater', region: [-150, 150, 700, 950], n: 80, g: 3, speed: 0.4, flee: 3, spread: 5,
    look: { c: ['#2a3a48', '#6a7a88', '#a8b4bc'], fin: '#4a5a68', spots: [[16, 0.004, 0.006, '#80e0ff', [-0.4, 0.4, -0.4, -0.2]]] }, desc: '体中に発光器をもつ小魚。夜になると数百mも浮上する「日周鉛直移動」を行う。', metal: 0.5, glow: 0x60c0ff }),
  F({ id: 'mitsukurizame', name: 'ミツクリザメ', sci: 'Mitsukurina owstoni', zone: 'deep', d: [250, 430], size: 3.0, r: 3, body: sh('shark', { nose: 0.1, H: 0.13, tail: 'hetero', tailL: 0.3, tailH: 0.22 }), hab: 'midwater', region: DEEP, n: 1, g: 1, speed: 0.6, flee: 0,
    look: { c: ['#b89a9c', '#cbb0b0', '#e8d6d4'], fin: '#b8989a', noise: 0.1 }, desc: '「ゴブリンシャーク」。長く突き出た鼻と、獲物に向かって飛び出すあごをもつ。' }),
  F({ id: 'rabuka', name: 'ラブカ', sci: 'Chlamydoselachus anguineus', zone: 'deep', d: [200, 430], size: 1.6, r: 3, body: sh('frilled'), hab: 'midwater', region: DEEP, n: 1, g: 1, speed: 0.4, flee: 0, swim: [0.7, 0.07, 6],
    look: { c: ['#3a3430', '#4a443e', '#5a524a'], fin: '#3a3430', bars: [[0.4, 0.015, '#8a4040'], [0.37, 0.015, '#8a4040'], [0.34, 0.015, '#8a4040']] }, desc: '「生きた化石」と呼ばれる原始的なサメ。ウナギのような体とフリル状のえらをもつ。' }),
  F({ id: 'ginzame', name: 'ギンザメ', sci: 'Chimaera phantasma', zone: 'deep', d: [150, 430], size: 0.9, r: 2, body: sh('chimaera', { H: 0.172, peak: 0.7, nose: 0.3, ped: 0.1, tailL: 0.357 }), hab: 'sandForage', region: DEEP, n: 3, g: 3, speed: 0.3, flee: 0,
    look: { c: ['#6c6a68', '#8a8e8c', '#a8a094'], fin: '#7a7c7c', noise: 0.08 }, desc: 'サメやエイに近い軟骨魚。大きな胸ビレをはばたかせて海底近くを泳ぐ。', metal: 0.4 }),
  F({ id: 'sodara', name: 'ソコダラ', sci: 'Coryphaenoides sp.', zone: 'deep', d: [250, 430], size: 0.5, body: sh('grenadier'), hab: 'sandForage', region: DEEP, n: 6, g: 3, speed: 0.25, flee: 0,
    look: { c: ['#6a6058', '#8a8078', '#a8a098'], fin: '#6a6058', scales: 0.2 }, desc: 'ネズミのしっぽのように細く伸びた尾をもつ。深海底で最もよく見られる魚のひとつ。' }),
  F({ id: 'nagazueeso', name: 'ナガヅエエソ', sci: 'Bathypterois guentheri', zone: 'deep', d: [300, 430], size: 0.25, r: 2, body: sh('tripod'), hab: 'perch', region: [-150, 150, 850, 1060], n: 5, g: 5, flee: 0,
    look: { c: ['#3a3a3a', '#4a4a48', '#5a5a58'], fin: '#2a2a2a' }, desc: '長いヒレを三脚のように使って海底に立ち、流れてくる餌を待つ。' }),
  F({ id: 'fuusenunagi', name: 'フウセンウナギ', sci: 'Eurypharynx pelecanoides', zone: 'deep', d: [250, 430], size: 0.6, r: 3, body: sh('gulper'), hab: 'midwater', region: DEEP, n: 2, g: 2, speed: 0.2, flee: 0, swim: [0.8, 0.08, 6], glow: 0xff60a0,
    look: { c: ['#141414', '#1a1a1a', '#222'], fin: '#141414', front: [0.35, '#2a2a2a'], ocel: [[-0.52, 0, 3, '#ff6aa0']] }, desc: '体のほとんどが口という深海魚。風船のように口を膨らませて獲物を丸のみにする。' }),
  // ============================== 魚以外・エイ・カメ
  {
    id: 'yakkoei', name: 'ヤッコエイ', sci: 'Neotrygon orientalis', zone: 'lagoon', depth: [2, 50], size: 0.4, rarity: 2, hab: 'sandForage', habLabel: HAB.sandForage.label,
    desc: '青い水玉模様の小型のエイ。砂地に半分埋まって休んでいることが多い。', hint: '浅瀬ラグーンやサンゴ礁の砂地。砂に半分埋まっている。',
    kind: 'ray', ray: { span: 0.8, len: 0.8, thick: 0.07, tail: 0.7 }, tex: [256, 256],
    paint: (p) => { p.fill('#e8e0d4'); p.g.fillStyle = '#9a7048'; p.g.fillRect(0, 0, p.W, p.H / 2); p.g.fillStyle = '#3a8ae8'; for (let i = 0; i < 60; i++) { p.g.beginPath(); p.g.arc(p.rnd() * p.W * 0.8 + p.W * 0.1, p.rnd() * p.H * 0.4 + p.H * 0.05, 2 + p.rnd() * 3, 0, Math.PI * 2); p.g.fill(); } p.g.fillStyle = '#f0e8e0'; p.g.fillRect(0, p.H / 2, p.W, p.H / 2); },
    count: 4, groups: 4, behavior: 'bottom', region: 'sandSpots', speed: 0.3, flee: 3, flap: [1.2, 0.04, 5], swim: [0.8, 0.1, 2],
  },
  {
    id: 'madaratobiei', name: 'マダラトビエイ', sci: 'Aetobatus narinari', zone: 'dropoff', depth: [2, 60], size: 1.8, rarity: 3, hab: 'midwater', habLabel: HAB.midwater.label,
    desc: '黒地に白い水玉の翼を羽ばたかせ、群れで空を飛ぶように泳ぐエイ。', hint: 'ドロップオフの中層。礁の縁を群れで飛ぶように泳ぐ。',
    kind: 'ray', ray: { span: 1.0, len: 0.5, thick: 0.06, manta: true, tail: 1.6 }, tex: [256, 256],
    paint: (p) => { p.fill('#f2f2f0'); p.g.fillStyle = '#1a2028'; p.g.fillRect(0, 0, p.W, p.H / 2); p.g.fillStyle = '#f0f0ec'; for (let i = 0; i < 120; i++) { p.g.beginPath(); p.g.arc(p.rnd() * p.W, p.rnd() * p.H * 0.48, 1.5 + p.rnd() * 2, 0, Math.PI * 2); p.g.fill(); } },
    count: 4, groups: 1, behavior: 'pelagic', region: [-160, 160, 320, 420], speed: 1.0, flee: 6, flap: [0.5, 0.18, 2.5], spread: 4, photoRange: 22,
  },
  {
    id: 'akaumigame', name: 'アカウミガメ', sci: 'Caretta caretta', zone: 'offshore', depth: [1, 40], size: 1.0, rarity: 3, hab: 'midwater', habLabel: HAB.midwater.label,
    desc: '大きな頭をもつウミガメ。日本の砂浜で産卵する。硬い貝やカニも噛み砕く。', hint: '沖の浅い中層をゆったり泳ぐ。',
    kind: 'turtle', tex: [256, 256],
    mat: { rough: 0.85 }, // R-3：平らなひれが水面を映して白く浮くのを抑える
    // R-3：地色だけ（模様は paintTurtleMarks）
    paint: (p) => { p.fill('#e4c88e'); p.g.fillStyle = '#86461f'; p.g.fillRect(0, 0, p.W, p.H / 2); },
    count: 1, groups: 1, behavior: 'pelagic', region: [-120, 120, 380, 650], speed: 0.6, flee: 0, curious: true, flap: [0.5, 0.22, 0.5], photoRange: 18,
  },
  {
    id: 'kouika', name: 'コブシメ', sci: 'Sepia latimanus', zone: 'reef', depth: [1, 30], size: 0.45, rarity: 2, hab: 'coralPick', habLabel: HAB.coralPick.label,
    desc: '大型のコウイカ。体の色や模様を一瞬で変え、腕を広げてサンゴに擬態する。', hint: 'サンゴ礁の枝サンゴの周り。色を変えながら漂う。',
    kind: 'squid', squid: { armLen: 0.18, tentLen: 0.12, finSize: 0.05 }, tex: [256, 128],
    paint: (p) => { p.fill('#b8a080'); p.blotch(160, 2, 7, ['rgba(80,50,30,0.5)', 'rgba(240,230,210,0.5)', 'rgba(120,90,60,0.4)']); },
    count: 4, groups: 2, behavior: 'solo', region: 'coralTops', speed: 0.25, flee: 2.5, swim: [0.8, 0.04, 4], flap: [2.2, 0.06, 2], photoRange: 9,
  },
  {
    id: 'katsuonoeboshi', name: 'カツオノエボシ', sci: 'Physalia physalis', zone: 'offshore', depth: [0, 1], size: 0.25, rarity: 2, hab: 'surface', habLabel: HAB.surface.label,
    desc: '青い浮き袋で海面を漂うクダクラゲの仲間。長い触手に猛毒をもつ「電気クラゲ」。', hint: '沖の海面。見上げると青い浮き袋が浮かんでいる。',
    kind: 'jelly', jelly: { tentacles: 18, tentLen: 3.5, flat: 0.9 }, tex: [256, 256],
    paint: (p) => { const gr = p.g.createRadialGradient(p.W / 2, p.H / 2, 4, p.W / 2, p.H / 2, 120); gr.addColorStop(0, '#c890f0'); gr.addColorStop(1, '#3a7af0'); p.g.fillStyle = gr; p.g.fillRect(0, 0, p.W, p.H); p.g.fillStyle = '#5a5af0'; p.g.fillRect(0, p.H * 0.9, p.W, p.H * 0.1); },
    count: 8, groups: 3, behavior: 'drift', region: [-150, 150, 380, 700], speed: 0.08, flee: 0, pulse: [0.3, 0.02], swim: [0.5, 0.1, 1], spread: 8, mat: { translucent: 0.75, rough: 0.2 }, photoRange: 10,
  },
  {
    id: 'koumoridako', name: 'コウモリダコ', sci: 'Vampyroteuthis infernalis', zone: 'deep', depth: [250, 430], size: 0.25, rarity: 3, hab: 'midwater', habLabel: HAB.midwater.label,
    desc: '「地獄の吸血イカ」という学名をもつが、実際はマリンスノーを食べるおとなしい生き物。', hint: '深海の中層。赤黒いマントのような姿。',
    kind: 'dumbo', tex: [128, 128],
    paint: (p) => { p.fill('#4a0a14'); p.blotch(40, 3, 8, ['rgba(120,20,40,0.5)', 'rgba(20,0,0,0.5)']); },
    count: 3, groups: 3, behavior: 'drift', region: [-140, 140, 760, 1050], speed: 0.1, flee: 0, pulse: [0.7, 0.08], flap: [1.0, 0.1, 0], mat: { rough: 0.5, glow: 0x50a0ff }, photoRange: 9,
  },
  {
    id: 'senjunamako', name: 'センジュナマコ', sci: 'Scotoplanes globosa', zone: 'deep', depth: [300, 430], size: 0.15, rarity: 2, hab: 'sandForage', habLabel: HAB.sandForage.label,
    desc: '「海のブタ」と呼ばれるピンク色のナマコ。脚のような管足で深海の泥の上を歩く。', hint: '深海の泥底を群れで歩いている。',
    kind: 'nudi', tex: [64, 128],
    paint: (p) => { p.fill('#e8a8b0'); p.blotch(30, 2, 5, ['rgba(255,220,220,0.5)', 'rgba(180,100,110,0.4)']); },
    count: 14, groups: 3, behavior: 'bottom', region: [-140, 160, 860, 1060], speed: 0.04, flee: 0, swim: [0.6, 0.03, 2], spread: 3, photoRange: 6, mat: { rough: 0.4, translucent: 0.85 },
  },
  {
    id: 'goemonkoshiori', name: 'ゴエモンコシオリエビ', sci: 'Shinkaia crosnieri', zone: 'deep', depth: [300, 430], size: 0.12, rarity: 2, hab: 'perch', habLabel: '熱水噴出孔のまわりに密集する',
    desc: '熱水噴出孔の周りに群がるエビ。胸の毛に共生細菌を育てて食べる。', hint: '深海の熱水噴出孔のまわりにびっしり。',
    kind: 'isopod', tex: [128, 256],
    paint: (p) => { p.fill('#f0ece4'); p.noise(0.2, true, false); for (let i = 0; i < 9; i++) { p.g.fillStyle = 'rgba(180,170,160,0.6)'; p.g.fillRect(0, i * 28 + 22, p.W, 3); } },
    count: 30, groups: 1, behavior: 'bottom', region: 'vent', speed: 0.03, flee: 0, swim: [1.5, 0.02, 3], spread: 6, photoRange: 6,
  },
];
