import type { FishShape } from './models';

/**
 * (109) MF-2 タイ・イサキ・フエダイ型（TA）の種ごとの上書き（体高・額・吻・尾柄・尾・背びれ・口）。
 * 重ね順は「グループの既定（fishGroups.ts の TA）→ 下位プラン（species2.ts の bream・snapper・sweetlips・fusilier・knifejaw）→ ここ」。
 * `species.ts` の `applyTaBodies()` が `SPECIES` の `fish` に重ねる（SHARK_SPEC などと同じ形）。数値は iNaturalist の写真（作業用・リポジトリには入れていない）の
 * 体高／標準体長・額の立ち・吻の長さ・尾の切れ込みに合わせた。(123) P-3 で作り直した 8 種（マダイ・クロダイ・ヨコシマクロダイ・イシガキダイ・イシダイ・
 * ハマフエフキ・コロダイ・ムスジコショウダイ）はここに書かない（形を変えない）。`tailSpec: undefined` は下位プランの尾の指定を外して `tail` の型へ戻す。
 */
type Over = Partial<FishShape>;
const D = (a: number, b: number, h: number, jag: number, notch?: number | [number, number]) => [{ a, b, h, jag, ...(notch !== undefined ? { notch } : {}) }];

export const TA_SPEC: Record<string, Over> = {
  // ---- フエダイ型 snapper（長めの体・まっすぐな額・長い吻と大きな口）
  yosujifuedai: { H: 0.3, hump: 0.05, nose: 0.34, ped: 0.088, tailL: 0.21, tailH: 0.38 },
  nokogiridai: { H: 0.3, hump: 0.05, nose: 0.36, ped: 0.085, tailL: 0.25, tailH: 0.42 },
  isaki: { H: 0.29, hump: 0.08, nose: 0.42, ped: 0.09, tailSpec: { fork: 0.36, upper: 1, lower: 1 } },
  ittenfuedai: { H: 0.335, hump: 0.08, nose: 0.44, ped: 0.105 },
  nodoguro: { H: 0.27, hump: 0.05, nose: 0.5, ped: 0.08, mouthSpec: { gape: 0.6, jaw: 0.3, open: 0.1 } },
  nisekurohoshi: { H: 0.31, hump: 0.07, nose: 0.42, ped: 0.095 },
  madaratarumi: { H: 0.37, hump: 0.1, nose: 0.55, peak: 0.6, dorsal: D(0.22, 0.72, 0.1, 0.2, [0.6, 0.2]), tailSpec: { fork: 0.45, upper: 1, lower: 1 } },
  ubemehamata: { H: 0.27, hump: 0.05, nose: 0.45, ped: 0.085, tailL: 0.2, mouthSpec: { gape: 0.65, jaw: 0.3, open: 0.1 } },
  ginmedai: { H: 0.36, hump: 0.1, nose: 0.5, mouthSpec: { gape: 0.35, jaw: 0.1 } },
  himefuedai: { H: 0.42, hump: 0.2, nose: 0.44, peak: 0.56, ped: 0.11 },
  aochibiki: { H: 0.23, hump: 0.04, nose: 0.35, tailL: 0.24, tailSpec: { fork: 0.5, upper: 1.05, lower: 1.05 } },
  'bara-fuedai': { H: 0.34, hump: 0.1, nose: 0.4, ped: 0.11, tailL: 0.21, mouthSpec: { gape: 0.6, jaw: 0.2, open: 0.1 } },
  kotohiki: { H: 0.31, hump: 0.07, nose: 0.42, tail: 'truncate', tailSpec: undefined, tailL: 0.17, tailH: 0.3, dorsal: D(0.2, 0.74, 0.1, 0.3, [0.55, 0.6]), mouthSpec: { gape: 0.3, jaw: 0 } },
  suzuki: { H: 0.22, hump: 0.03, nose: 0.35, ped: 0.08, tailSpec: { fork: 0.4, upper: 1, lower: 1 }, dorsal: D(0.34, 0.7, 0.08, 0.3, [0.5, 0.75]), mouthSpec: { gape: 0.8, jaw: 0.1, open: 0.1 } },
  akame: { H: 0.27, hump: 0.12, nose: 0.5, tail: 'truncate', tailSpec: undefined, tailL: 0.19, tailH: 0.34, dorsal: D(0.26, 0.74, 0.12, 0.3, [0.45, 0.6]), mouthSpec: { gape: 0.8, jaw: 0.25, open: 0.1 } },
  gomafuedai: { H: 0.35, hump: 0.11, nose: 0.36, ped: 0.115, tailL: 0.2 },
  shimaisaki: { H: 0.3, hump: 0.06, nose: 0.36, tail: 'truncate', tailSpec: undefined, tailL: 0.17, tailH: 0.28, dorsal: D(0.2, 0.74, 0.11, 0.4, [0.5, 0.5]) },
  // ---- タイ型 bream（高い体・額が立つ・短い吻・とげの強い背びれ）
  mejina: { H: 0.41, hump: 0.13, nose: 0.55, ped: 0.11 },
  tengudai: { H: 0.5, hump: 0.12, nose: 0.35, peak: 0.56, tailL: 0.24, tailH: 0.4, mouthSpec: { gape: 0.3, jaw: 0.2 } },
  minamiisuzumi: { H: 0.36, hump: 0.08, nose: 0.45, tailL: 0.24, tailH: 0.42 },
  opaleye: { H: 0.38, hump: 0.1, nose: 0.6, mouthSpec: { gape: 0.3, jaw: 0 } },
  umitanago: { H: 0.44, W: 0.11, hump: 0.1, nose: 0.5, tailL: 0.2, anal: [{ a: 0.16, b: 0.36, h: 0.11 }] },
  kodai: { H: 0.42, hump: 0.13, nose: 0.45, peak: 0.56 },
  halfmoon: { H: 0.46, W: 0.12, hump: 0.1, nose: 0.5, tailL: 0.2 },
  kelpsurfperch: { H: 0.43, W: 0.11, hump: 0.08, nose: 0.5, anal: [{ a: 0.16, b: 0.36, h: 0.105 }] },
  teppouuo: { H: 0.42, W: 0.1, hump: 0.02, nose: 0.3, peak: 0.55, mouth: 'sup', mouthLift: 0.6, dorsal: D(0.24, 0.74, 0.08, 0.4), anal: [{ a: 0.16, b: 0.36, h: 0.1 }], mouthSpec: { gape: 0.5, jaw: 0.6 } },
  minamikurodai: { H: 0.38, hump: 0.09, nose: 0.42, peak: 0.54, ped: 0.12, tailH: 0.38 },
  medai: { H: 0.36, hump: 0.1, nose: 0.6, peak: 0.6, ped: 0.09, tailL: 0.24, dorsal: D(0.22, 0.74, 0.09, 0.3) },
  // ---- コショウダイ型 sweetlips（背の盛り上がり・厚い唇・小さな口・丸い尾）
  asiakoshoudai: { H: 0.34, hump: 0.1, nose: 0.6, ped: 0.13 },
  takanohadai: { H: 0.4, hump: 0.08, nose: 0.55, ped: 0.13, mouthSpec: { gape: 0.3, jaw: 0 } },
  ishigakidai2: { H: 0.38, hump: 0.12, nose: 0.6, ped: 0.15 },
  // ---- タカサゴ型 fusilier（細い紡錘形・小さな口・深い二叉の尾）
  umeiromodoki: { H: 0.24, nose: 0.45, tailL: 0.28, tailH: 0.4 },
  issentakasago: { H: 0.21, nose: 0.38, tailL: 0.26 },
  takabe: { H: 0.26, hump: 0.03, nose: 0.4, ped: 0.08 },
  takasago: { H: 0.23, nose: 0.46, tailL: 0.29 },
  kumasasa: { H: 0.25, nose: 0.4, tailL: 0.27, tailH: 0.42 },
};
