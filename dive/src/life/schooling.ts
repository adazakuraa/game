import type { SpeciesDef } from './species';

/**
 * 群れの作り方（2026-12 本人指示：群れでよく見られる種を除き、基本は群れさせない）。
 * 考え方：実際に「大きな群れ」を作る種だけ `SCHOOLERS` に入れ、今までの群れの大きさを保つ。
 * それ以外の魚は、同じ種の総数 `count` は変えず、1 群れの匹数を `LONER_GROUP`（2 匹）以下にして、群れの数を増やす
 * （単独か、つがい・ペアの少数で散らばって出る）。サンゴ周りの住みか（`region`・`hab`・サンゴへの集まり）は触らない。
 */
export const LONER_GROUP = 2;
/** 本人の許可（2026-12-14「魚をもっと減らしてもいい」）：群れない魚の総数にかける係数。4 匹未満の種は減らさない（どの種も必ず残る） */
export const LONER_COUNT_K = 0.7;

export const SCHOOLERS: ReadonlySet<string> = new Set([
  // ニシン・イワシ類とその仲間（ベイトボール）
  'sardine', 'katakuchi', 'nishin', 'konoshiro', 'sappa', 'takabe', 'karafutoshishamo', 'suketoudara', 'komai', 'hokke', 'hatahata', 'kyuriuo',
  // 中深層の発光魚・ハダカイワシ類（大きな群れで昇降する）
  'yokoeso', 'hadakaiwashi', 'muneeso', 'hounenneso',
  // アジ・カツオ・マグロ・ブリ類・サバ・カマス（外洋の回遊群）
  'maaji', 'giganmeaji', 'katsuo', 'kihada', 'mebachi', 'tuna', 'masaba', 'buri', 'tsumuburi', 'kanpachi', 'hirenagakanpachi', 'akakamasu', 'hammerhead',
  // フエダイ・イサキ・タカサゴ・ウメイロ類（サンゴ礁・岩礁の昼の群れ）
  'issentakasago', 'himefuedai', 'yosujifuedai', 'isaki', 'rokusenfuedai', 'umeiro', 'umeiromodoki', 'takasago', 'kumasasa', 'nisekurohoshi',
  // ハナダイ・ハタタテ・モンガラ類のうち壁沿いで大群になる種
  'kingyohanadai', 'hanagoi', 'akanehanagoi', 'kerama', 'sumirenaga', 'nagahanadai', 'blueholeanthias', 'murehatatate', 'akamongara', 'kinmemodoki2',
  // 洞窟・岩陰に密集する種（ハタンポ・キンメモドキ・テンジクダイ類）
  'hatampo', 'tsumagurohatanpo', 'sukashitenjiku',
  // サンゴ上に雲のように群れるスズメダイ類とヘコアユ
  'chromis', 'aobasuzu', 'hekoayu',
  // 幼魚の玉・水面や川の小魚の群れ
  'gonzui', 'hiiragi', 'medaka', 'ayu', 'ugui', 'oikawa', 'honmoroko', 'kawamutsu', 'aburahaya', 'bora', 'tobiuo', 'offshoreflying', 'amiaigo', 'mejina',
  // 遡上・産卵で群れる
  'shirozake', 'karafutomasu',
  // 群れを作る水鳥・海獣・外洋の群れ性の動物
  'iwatobipengin', 'kouteipengin', 'dolphin', 'hashinaga', 'hanagondou', 'shachi', 'makkou', 'piranha', 'tobihaze',
]);

/** SCHOOLERS 以外の魚の群れを、同じ総数のまま 2 匹以下の小さな群れに分ける（species.ts の最後に 1 回） */
export function applyGroupSizes(all: SpeciesDef[]): void {
  for (const d of all) {
    if (d.kind !== 'fish' || SCHOOLERS.has(d.id)) continue;
    if (d.count >= 4) {
      const n = Math.max(3, Math.round(d.count * LONER_COUNT_K));
      d.count = n;
      if (d.groups > n) d.groups = n;
    }
    if (d.count / Math.max(1, d.groups) <= LONER_GROUP) continue;
    d.groups = Math.ceil(d.count / LONER_GROUP);
  }
}
