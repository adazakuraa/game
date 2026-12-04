import type { FishShape } from './models';

/**
 * (109) MF-4 円盤形（CH）の種ごとの上書き（体高・最大高の位置・吻・尾柄・尾など数値だけ）。
 * 重ね順は「グループの既定（fishGroups.ts の CH：円盤の輪郭＋小さな口）→ 下位プラン（species2.ts の butterfly・longnose・banner・angel・batfish・ponyfish）→ ここ」。
 * `species.ts` の `applyChBodies()` が `SPECIES` の `fish` に重ねる（TA_SPEC・BE_SPEC と同じ形）。
 * ツノダシ・トゲチョウチョウウオは個別の指定（下位プランなし）なので、グループの既定の輪郭と口をここで足す（`CH_DEFAULT` を使う）。
 * 数値は iNaturalist の写真（作業用・リポジトリには入れていない。要確認事項 QV）の体高／体長・最大高の位置・吻の長さ・尾柄に合わせた。
 */
type Over = Partial<FishShape>;

export const CH_SPEC: Record<string, Over> = {
  // ---- チョウチョウウオ型 butterfly（円盤・小さな口・とがった背・しりびれの角）
  chouhan: { H: 0.74, peak: 0.52, nose: 0.3, ped: 0.13 },
  fuurai: { H: 0.7, peak: 0.55, nose: 0.25, ped: 0.15 },
  chouchouuo: { H: 0.66, peak: 0.56, nose: 0.35, ped: 0.14 },
  akebono: { H: 0.62, peak: 0.58, nose: 0.3, ped: 0.17 },
  amimecho: { H: 0.68, peak: 0.52, nose: 0.28, ped: 0.12 },
  kagamicho: { H: 0.76, peak: 0.6, nose: 0.2, ped: 0.17 },
  hanagurocho: { H: 0.64, peak: 0.62, nose: 0.44, ped: 0.13 },
  sudarecho: { H: 0.7, peak: 0.54, nose: 0.38, ped: 0.13 },
  segurocho: { H: 0.68, peak: 0.5, nose: 0.22, ped: 0.18 },
  tsukicho: { H: 0.78, peak: 0.5, nose: 0.18, ped: 0.14 },
  mikadocho: { H: 0.68, peak: 0.66, nose: 0.24, ped: 0.16 },
  kurakakecho: { H: 0.6, peak: 0.54, nose: 0.34, ped: 0.15 },
  mizorecho: { H: 0.58, peak: 0.52, nose: 0.26, ped: 0.12 },
  shichisencho: { H: 0.78, peak: 0.62, nose: 0.22, ped: 0.16 },
  amicho: { H: 0.66, peak: 0.47, nose: 0.16, ped: 0.17 },
  gomacho: { H: 0.62, peak: 0.64, nose: 0.22, ped: 0.12 },
  ittencho: { H: 0.8, peak: 0.56, nose: 0.16, ped: 0.15 },
  nisefuurai: { H: 0.82, peak: 0.54, nose: 0.34, ped: 0.12 },
  yuuzen: { H: 0.7, peak: 0.64, nose: 0.3, ped: 0.17 },
  sumitsuki: { H: 0.64, peak: 0.48, nose: 0.32, ped: 0.13 },
  misujicho: { H: 0.72, peak: 0.6, nose: 0.2, ped: 0.12 },
  yarikatagi: { H: 0.74, peak: 0.66, nose: 0.5, ped: 0.13 },
  shirakodai: { H: 0.6, peak: 0.58, nose: 0.26, ped: 0.13 },
  kinchakudai2: { H: 0.69, peak: 0.54, nose: 0.38, ped: 0.11 },
  kagokakidai: { H: 0.62, peak: 0.5, nose: 0.18, ped: 0.17 },
  // ---- ハタタテダイ型 banner（高い三角形・長い旗）
  hatatatedai: { H: 0.88, peak: 0.6, nose: 0.22, ped: 0.08 },
  tsunohatatate: { H: 0.84, peak: 0.58, nose: 0.3, ped: 0.1 },
  onihatatate: { H: 0.86, peak: 0.56, nose: 0.26, ped: 0.09 },
  minamihatatate: { H: 0.8, peak: 0.62, nose: 0.2, ped: 0.1 },
  murehatatate: { H: 0.75, peak: 0.57, nose: 0.34, ped: 0.13 },
  // ---- キンチャクダイ型 angel（楕円・丸い額・後ろへ伸びる背・しりびれ）
  tatejima: { H: 0.66, peak: 0.52, nose: 0.3 },
  sazanamiyakko: { H: 0.62, peak: 0.48, nose: 0.28 },
  nishikiyakko: { H: 0.7, peak: 0.5, nose: 0.44, ped: 0.14 },
  ruriyakko: { H: 0.56, peak: 0.58, nose: 0.3, ped: 0.14 },
  renten: { H: 0.6, peak: 0.5, nose: 0.26, ped: 0.15 },
  kinchakudai: { H: 0.66, peak: 0.58, nose: 0.36, ped: 0.18 },
  shitenyakko: { H: 0.58, peak: 0.52, nose: 0.42, ped: 0.17 },
  koganeyakko: { H: 0.54, peak: 0.6, nose: 0.34 },
  sujiyakko: { H: 0.5, peak: 0.5, nose: 0.4 },
  renten2: { H: 0.7, peak: 0.46, nose: 0.26 },
  adeyakko: { H: 0.6, peak: 0.56, nose: 0.36, ped: 0.13 },
  somewakeyakko: { H: 0.58, peak: 0.6, nose: 0.28, ped: 0.17 },
  nameyakko: { H: 0.62, peak: 0.54, nose: 0.24, ped: 0.17 },
  // ---- ツバメウオ型 batfish（とても高い）・ヒイラギ型 ponyfish
  mikazukitsubame: { H: 1.0, peak: 0.56, nose: 0.3 },
  akakukuri: { H: 0.9, peak: 0.6, nose: 0.3 },
  tsubameuo: { H: 0.95, peak: 0.62, nose: 0.34 },
  kurohoshimanjuu: { H: 0.72, peak: 0.55, nose: 0.3 },
  himetsubameuo: { H: 0.75, peak: 0.6, nose: 0.36 },
  hiiragi: { H: 0.46, peak: 0.58, nose: 0.3 },
};

/** 個別の指定（下位プランなし）のツノダシ・トゲチョウチョウウオに足すもの（グループの既定の輪郭と口。species.ts が `FISH_GROUPS.CH.defaults` から読む） */
export const CH_INDIVIDUAL: Record<string, Over> = {
  moorishidol: { mouthSpec: { gape: 0.1, jaw: 0, tube: 0.14 } },
  butterfly: { H: 0.7, peak: 0.56, nose: 0.36, ped: 0.14, mouthSpec: { gape: 0.1, jaw: 0, tube: 0.1 } },
};
