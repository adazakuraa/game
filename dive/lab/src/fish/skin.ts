// 種ごとの肌の質感（2026-12-24。ユーザー指摘「種によっては見た目がツルツルしすぎている」）。
// それまでは全種が同じ粗さ・同じ照り返しだった。?off=skin で前の版
//  rough＝表面の粗さ（小さいほどつや）、spec＝照り返しの強さの倍率、
//  bump＝板の絵の明暗（うろこの縁・しわ・いぼ）から作る凹凸の強さ、grain＝手続きの細かい粒の強さ、cells＝粒の細かさ（体長あたりの数）、
//  glint＝うろこ 1 枚ずつのきらめき
export type Skin = { rough: number; spec: number; bump: number; grain: number; cells: number; glint: number };
const K = (rough: number, spec: number, bump: number, grain: number, cells: number, glint: number): Skin => ({ rough, spec, bump, grain, cells, glint });
const SKIN = {
  silver: K(0.44, 1, 0.5, 0, 0, 0.45), // 銀色の細かいうろこ（イワシ・アジ・サバ）
  scale: K(0.58, 0.75, 1, 0.12, 150, 0.4), // ふつうのうろこ
  coarse: K(0.66, 0.6, 1.3, 0.2, 130, 0.3), // 厚い皮膚と大きなうろこ（ハタ・ベラ・ブダイ・カサゴ）
  slime: K(0.52, 0.7, 0.8, 0.16, 110, 0), // ぬめりのある肌（ウツボ・ナマズ・ハゼ）
  shark: K(0.78, 0.4, 0.8, 0.3, 240, 0), // 楯鱗（サメ肌）
  leather: K(0.8, 0.4, 1.1, 0.4, 170, 0), // ざらざらの革（カワハギ・モンガラ・フグ）
  wart: K(0.92, 0.2, 2, 1, 60, 0), // いぼと皮のひだ（オニダルマオコゼ・カエルアンコウ）
  armor: K(0.7, 0.55, 1.2, 0.25, 90, 0), // 骨の板（ハコフグ・甲冑魚・チョウザメ）
  mammal: K(0.6, 0.6, 0.5, 0.08, 90, 0), // 哺乳類のなめらかな皮膚
  hide: K(0.8, 0.35, 1.2, 0.35, 120, 0), // 爬虫類・厚くしわのある皮膚
};
const GROUP: Record<string, keyof typeof SKIN> = { AJ: 'silver', IW: 'silver', SB: 'silver', HA: 'coarse', BE: 'coarse', KS: 'coarse', HZ: 'slime', KW: 'leather', 哺乳類: 'mammal' };
const each = (k: keyof typeof SKIN, ids: string) => Object.fromEntries(ids.split(' ').map((i) => [i, k]));
const SPECIES: Record<string, keyof typeof SKIN> = {
  ...each('wart', 'onidaruma kumadorikaeruankou kaeruanko dangouo leafyseadragon'),
  ...each('shark', 'tsumaguro ootenjiku hammerhead whaleshark nekozame shirowani nitari ondenzame yogore hohojirozame helicoprion rabuka madaraei reefstingray stingray akaei2 madaratobiei manta manbou'),
  ...each('armor', 'hakofugu boxfish-juv boxfish shimaumisuzume chouzame gar matsukasa dunkleosteus doryaspis arandaspis tatsunootoshigo pygmyseahorse lagoonpipefish hekoayu soccerpleco houbou'),
  ...each('leather', 'sazanamifugu kusafugu shimakinchaku kitamakura harisenbon kokutenfugu moyoufugu kiankou angler matoudai'),
  ...each('slime', 'moray zebrautsubo hanahige hanabirautsubo nishikianago gardeneel maanago nutaunagi blackghost noro ookamiuo itachiuo namazu denkinamazu gigi gonzui redtailcatfish dojou kajika nankyokukajika kooriuo yomegochi-female nisikiteguri elephantnose wanitokagegisu mizuuo kobanzame'),
  ...each('hide', 'mosasaurus plesiosaurus ichthyosaurus seiuchi'),
  ...each('mammal', 'handoiruka kamairuka shachi shiroiruka amazonkawairuka makkou humpback semikujira gomafuazarashi'),
  ...each('silver', 'silverarowana sanma sardine hatampo ginkagami takabe wakasagi sukashitenjiku oarfish'),
  ...each('coarse', 'coelacanth menadoensis lungfish piraruku amia eusthenopteron leedsichthys flounder ohyou magochi'),
};
export const skinOf = (id: string, grp: string): Skin => SKIN[SPECIES[id] ?? GROUP[grp] ?? 'scale'];
