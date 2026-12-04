import type { FishShape } from './models';

/**
 * (109) MF-3 ベラ・ブダイ型（BE）の種ごとの上書き（体高・額のこぶ・吻・尾柄・尾・背びれ・口）。
 * 重ね順は「グループの既定（fishGroups.ts の BE）→ 下位プラン（species2.ts の wrasse・bigwrasse・parrot）→ ここ」。
 * `species.ts` の `applyBeBodies()` が `SPECIES` の `fish` に重ねる（TA_SPEC と同じ形）。
 * (123) P-4 で作り直した 4 種（イラ・カンムリベラ・メガネモチノウオ・イロブダイ）はここに書かない（形を変えない。`species2.ts` の `BE_KEEP` で元の値を保つ）。
 * 数値は iNaturalist の写真（作業用・リポジトリには入れていない。要確認事項 QQ）の体高／標準体長・額の立ち・吻・尾の型に合わせた。
 */
type Over = Partial<FishShape>;
const D = (a: number, b: number, h: number, extra: Record<string, unknown> = {}) => [{ a, b, h, edge: 'round' as const, ...extra }];

export const BE_SPEC: Record<string, Over> = {
  // ---- ベラ型 wrasse（細長い葉巻形・とがった吻・小さな口と唇・低く長い背びれ）
  honsomewake: { H: 0.15, W: 0.1, nose: 0.4, ped: 0.1, tail: 'round', tailL: 0.17, tailH: 0.2 },
  yamabuki: { H: 0.21, nose: 0.45, ped: 0.12, tail: 'round', tailL: 0.17, tailH: 0.24 },
  nishikibera: { H: 0.24, nose: 0.5, ped: 0.13, tail: 'round', tailL: 0.16 },
  hokutobera: { H: 0.25, nose: 0.55, ped: 0.15, tailL: 0.15 },
  otomebera: { H: 0.22, nose: 0.45, ped: 0.11, tail: 'lunate', tailSpec: { fork: 0.4, upper: 1.2, lower: 1.2 }, tailL: 0.19, tailH: 0.3 },
  kamasubera: { H: 0.13, W: 0.1, nose: 0.2, ped: 0.07, mouthSpec: { gape: 0.3, jaw: 0.2 } },
  kyusen: { H: 0.19, nose: 0.45, ped: 0.1, tail: 'round', tailL: 0.19 },
  hoshisasanoha: { H: 0.27, nose: 0.55, ped: 0.15, tail: 'round', tailL: 0.16 },
  akasasanoha: { H: 0.25, nose: 0.5, ped: 0.13, tail: 'round', tailL: 0.17, tailH: 0.24 },
  honbera: { H: 0.23, nose: 0.5, ped: 0.12, tail: 'round', tailL: 0.15 },
  kugibera: { H: 0.21, nose: 0.3, ped: 0.11, tail: 'round', tailL: 0.18, mouthSpec: { gape: 0.15, jaw: 0, tube: 0.3 } },
  shirotasuki: { H: 0.17, W: 0.1, nose: 0.35, ped: 0.1, tail: 'round', tailL: 0.18, tailH: 0.2 },
  obitensu: { H: 0.26, nose: 0.55, ped: 0.14, tailL: 0.17, dorsal: D(0.14, 0.78, 0.055) },
  nisemochi: { H: 0.25, nose: 0.55, ped: 0.15, tail: 'round', tailL: 0.19, tailH: 0.28 },
  teresu: { H: 0.34, hump: 0.08, nose: 0.3, peak: 0.52, ped: 0.12, tail: 'round', tailL: 0.16, dorsal: D(0.12, 0.8, 0.08, { ray: [[0.04, 0.12]] }), mouthSpec: { gape: 0.15, jaw: 0 } },
  dekobugaraa: { H: 0.26, nose: 0.5, ped: 0.15, tail: 'truncate', tailL: 0.14, tailH: 0.3 },
  senasuji: { H: 0.2, nose: 0.4, ped: 0.11, tail: 'round', tailL: 0.17 },
  itohikibera: { H: 0.3, nose: 0.6, ped: 0.13, tail: 'truncate', tailL: 0.14, tailH: 0.33, dorsal: D(0.18, 0.76, 0.07, { ray: [[0.1, 0.25]] }) },
  kujakubera: { H: 0.28, nose: 0.55, ped: 0.15, tail: 'round', tailL: 0.19, tailH: 0.32, dorsal: D(0.2, 0.74, 0.1, { ray: [[0.55, 0.2]] }) },
  senorita: { H: 0.2, W: 0.11, nose: 0.4, ped: 0.1, tailSpec: { fork: 0.25, upper: 1, lower: 1 }, tailL: 0.17, tailH: 0.26 },
  // ---- 大型のベラ型 bigwrasse（額のこぶ・厚い唇）。イラ・カンムリベラ・メガネモチノウオは P-4 の形（ここに書かない）
  gitibera: { H: 0.27, nose: 0.45, ped: 0.13, hump: 0.05, tail: 'truncate', tailL: 0.17, mouthSpec: { gape: 0.2, jaw: 0.4, tube: 0.5 } },
  kitsunebera: { H: 0.31, nose: 0.4, ped: 0.15, hump: 0.12, tail: 'truncate', tailSpec: { fork: 0.2, upper: 1.15, lower: 1.15 }, mouthSpec: { gape: 0.25, jaw: -0.1 } },
  takibera: { H: 0.35, nose: 0.5, ped: 0.15, hump: 0.15, tail: 'lunate', tailSpec: { fork: 0.3, upper: 1.2, lower: 1.2 }, tailL: 0.2, tailH: 0.38 },
  kobudai: { H: 0.42, nose: 0.95, ped: 0.15, peak: 0.55, hump: 0.34, W: 0.2, tail: 'round', tailL: 0.17, parts: [{ k: 'lips', size: 0.1 }] },
  hohosuji: { H: 0.3, nose: 0.55, ped: 0.14, hump: 0.1, tail: 'round', tailL: 0.2, tailH: 0.34 },
  sheephead: { H: 0.38, nose: 0.9, ped: 0.15, peak: 0.55, hump: 0.3, tail: 'truncate', tailL: 0.17, parts: [{ k: 'lips', size: 0.09 }] },
  yaitobera: { H: 0.35, nose: 0.65, ped: 0.15, hump: 0.15, tail: 'round', tailL: 0.17 },
  // ---- ブダイ型 parrot（丸く大きな頭・くちばし・三日月の尾）。イロブダイは P-4 の形
  parrotfish: { H: 0.35, nose: 0.8, hump: 0.2, ped: 0.14 },
  aobudai: { H: 0.37, nose: 0.85, hump: 0.28, ped: 0.15, peak: 0.55 },
  hibudai: { H: 0.31, nose: 0.7, hump: 0.12, ped: 0.14 },
  hagebudai: { H: 0.3, nose: 0.7, hump: 0.1, ped: 0.13, tailL: 0.19 },
  aobudai2: { H: 0.33, nose: 0.8, hump: 0.2, ped: 0.14, tailSpec: { fork: 0.35, upper: 1.25, lower: 1.25 } },
  'aobudai-sleep': { H: 0.37, nose: 0.85, hump: 0.28, ped: 0.15, peak: 0.55, tail: 'round', tailSpec: undefined, tailL: 0.17 },
  budai: { H: 0.27, W: 0.14, nose: 0.6, hump: 0.04, ped: 0.12, tailL: 0.18, tailSpec: { fork: 0.2, upper: 1, lower: 1 } },
};
