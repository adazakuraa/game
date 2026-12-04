import type { FishShape } from './models';
import { mergeEye } from './eyes';

/**
 * (109) 普通の魚（kind 'fish' のうち専用の体を持たない 399 種）を、分類と形の似たグループごとにまとめる表（手順 MF-0）。
 * 設計：docs/DESIGN-FISH-GROUPS.md §2・§3.1・付録 A。判断：要確認事項 II〜IQ と、MF-0 の節（KE〜KJ）。
 *
 * 体は「グループの既定 → プラン（species2.ts の B）→ 種の上書き」の順に重ねる（species2.ts の sh()）。
 * MF-0 では **見た目を 1 つも変えない**ので、グループの既定はすべて空だった。MF-E で入れたのは**目**（`eye`：瞳孔の型・角膜のふくらみ。
 * 位置・大きさ at・y・d は書かない＝今の `eyes`・`eyeT` から読み替えた値のまま。各グループの目の作り込み〔位置・大きさ・向き out・虹彩の色〕は MF-1〜MF-13）だけ。形を変えるのは各グループの手順（MF-1〜MF-13）で、
 * そのときは自分のグループの塊（FISH_GROUPS のキー 1 つ）だけを触る（別の手順と衝突しないように 1 グループ 1 塊で書く）。
 * 新しい builder は作らない（buildFish v2 のまま。要確認事項 IK）。
 */

/** 21 のグループの記号（DESIGN-FISH-GROUPS §2） */
export type FishGroupId =
  | 'HA' | 'TA' | 'BE' | 'CH' | 'SZ' | 'KS' | 'HZ' | 'NZ' | 'KW' | 'AJ' | 'SB'
  | 'TM' | 'ME' | 'HN' | 'IW' | 'DT' | 'SN' | 'KO' | 'SK' | 'TR' | 'SH';

/**
 * グループの記号つきの体。(MF-F) `grp` は `FishShape`（models.ts）の欄へ移した（判断 KE）。他のファイルの型名を変えないため別名を残す。
 * buildFish は grp を読まないので、ジオメトリには影響しない。
 */
export type GroupedShape = FishShape;

export type FishGroupSpec = {
  /** グループの名前（表示・報告用） */
  label: string;
  /** 体の作りの系統（§2）：標準／E1 上下別の輪郭／E2 頭の断面。後の手順が拡張を足したときに使う */
  line: 'std' | 'E1' | 'E2';
  /** グループの既定値（`Partial<FishShape>`）。MF-0 では空。各グループの手順が、5 点（ひれ・体高・頭・フォルム・口。§3.3）の型をここへ入れる */
  defaults: Partial<FishShape>;
  /** 下位プラン（species2.ts の `B` のキー）。1 つのプランは 1 つのグループにしか入れない（PLAN_GROUP が作れなくなるので、読み込み時に検査する） */
  plans: readonly string[];
};

export const FISH_GROUPS: Record<FishGroupId, FishGroupSpec> = {
  // ---- ハタ型（MF-1）
  // (MF-1) 共通の体：大きな頭（体長の 0.35。鰓の位置も同じ）、大きな口（口裂が目の後ろ縁に届く・下あごが前・わずかに開く）、厚い唇、
  // 目は頭の前寄りの高い所（小さめ・少し上向き）。目の大きさ d は書かない（種の体高 H から決まる今の値のまま）。
  // 背・しり・胸びれの型（丸い軟条部・大きく丸い胸びれ）は下位プラン `grouper`（species2.ts）。尾の型・体高・こぶは種の上書き。
  HA: {
    label: 'ハタ型', line: 'std',
    defaults: {
      mouthSpec: { gape: 0.6, jaw: 0.5, open: 0.2 },
      parts: [{ k: 'lips', size: 0.085 }],
      eye: { pupil: 'notch', headL: 0.35, at: 0.34, y: 0.38, out: 0.12 },
    },
    plans: ['grouper', 'lyre'],
  },
  // ---- タイ・イサキ・フエダイ型（MF-2）
  // (MF-2) 共通の体＝bream と snapper の共通部分（側扁した楕円 xs 2.4・二叉の尾・1 本の背びれ・W 0.15・縦の泳ぎ subcarangiform）。
  // 型の違い（口 mouthSpec・尾の切れ込み tailSpec・背びれの切れ込み・胸びれの鎌・唇）は下位プラン（species2.ts）、種ごとの体高・額・吻・尾は種の上書き（taBodies.ts の TA_SPEC）。
  // 5 つの下位プラン：タイ bream・フエダイ snapper・コショウダイ sweetlips（厚い唇）・タカサゴ fusilier（紡錘形）・イシダイ knifejaw（くちばし。個別の指定から下位プランにした）
  TA: {
    label: 'タイ・イサキ・フエダイ型', line: 'std',
    defaults: { swimMode: 'subcarangiform', xs: 2.4, W: 0.15, tail: 'fork' },
    plans: ['bream', 'snapper', 'sweetlips', 'fusilier', 'knifejaw'],
  },
  // ---- ベラ・ブダイ型（MF-3）
  // (MF-3) 共通の体＝細長い葉巻形（xs 2.2）・胸びれで泳ぐ（labriform）・低く長い背びれ。型の違い（口・唇／くちばし・背びれの縁・胸びれの扇と高い付け根・尾）は下位プラン（species2.ts）、
  // 種ごとの体高・額のこぶ・吻・尾は種の上書き（beBodies.ts の BE_SPEC）。3 つの下位プラン：ベラ wrasse・大型のベラ bigwrasse（額のこぶ・厚い唇）・ブダイ parrot（くちばし・三日月の尾）
  BE: { label: 'ベラ・ブダイ型', line: 'std', defaults: { swimMode: 'labriform', xs: 2.2 }, plans: ['wrasse', 'bigwrasse', 'parrot'] },
  // ---- チョウチョウウオ・キンチャクダイ・ツバメウオ型（円盤形。MF-4）
  // (MF-4) 共通の体＝円盤（E1 `outline`：尾柄の急なくびれ → 丸い胴 → 額のへこみ → 小さく突き出た口）＋小さな端位の口（`mouthSpec`）＋薄い半幅。
  // 型の違い（吻の長さ・額の立ち・背びれの旗・えらぶた〜口の丸み）は下位プラン（species2.ts の butterfly・longnose・banner・angel・batfish・ponyfish）、
  // 種ごとの体高・最大高の位置・吻・尾柄・尾は種の上書き（chBodies.ts の CH_SPEC）。ヒイラギは batfish から新しい下位プラン ponyfish にした（要確認事項 QU）。
  CH: {
    label: '円盤形（チョウチョウウオ・キンチャクダイ・ツバメウオ）', line: 'E1',
    defaults: {
      outline: {
        top: [[0, 1], [0.14, 0.92], [0.32, 1.04], [0.55, 1.03], [0.78, 0.96], [0.9, 0.84], [1, 1]],
        bot: [[0, 1], [0.14, 0.92], [0.32, 1.03], [0.58, 1.02], [0.82, 0.95], [0.93, 0.9], [1, 1]],
        w: [[0, 1], [0.6, 1], [1, 0.85]],
      },
      mouthSpec: { gape: 0.1, jaw: 0 },
    },
    plans: ['butterfly', 'longnose', 'banner', 'angel', 'batfish', 'ponyfish'],
  },
  // ---- スズメダイ・クマノミ型（MF-5）
  SZ: { label: 'スズメダイ・クマノミ型', line: 'std', defaults: {}, plans: ['damsel', 'clown'] },
  // ---- カサゴ・カジカ・コチ型（MF-6）。分類のずれた種の移し先（新しい下位プランは PLAN_COPIES）を含む
  KS: {
    label: 'カサゴ・カジカ・コチ型', line: 'E2', defaults: {},
    plans: ['scorp', 'lion', 'stonefish', 'rockfish', 'rockfishGrouper', 'greenling', 'greenlingMullet', 'kajika', 'kajikaMullet', 'gurnard', 'flathead', 'lumpsucker', 'snailfish', 'snailfishBlenny'],
  },
  // ---- ハゼ・ギンポ・エソ型（MF-7）
  HZ: { label: 'ハゼ・ギンポ・エソ型', line: 'E2', defaults: { eye: { bulge: 0.5 } }, plans: ['goby', 'dartgoby', 'blenny', 'lizard'] },
  // ---- ニザダイ・アイゴ型（MF-8）
  NZ: { label: 'ニザダイ・アイゴ型', line: 'std', defaults: {}, plans: ['tang', 'sailtang', 'unicorn', 'rabbit'] },
  // ---- カワハギ・モンガラ型（MF-8）
  KW: { label: 'カワハギ・モンガラ型', line: 'E1', defaults: {}, plans: ['trigger', 'file'] },
  // ---- アジ型（MF-9）
  AJ: { label: 'アジ型', line: 'std', defaults: {}, plans: ['jack'] },
  // ---- サバ・マグロ・カジキ型（MF-9）
  SB: { label: 'サバ・マグロ・カジキ型', line: 'std', defaults: { eye: { bulge: 0.15 } }, plans: ['tuna', 'sail'] },
  // ---- カマス・ボラ・シイラ・コバンザメ（MF-9）
  TM: { label: 'カマス・ボラ・シイラ・コバンザメ', line: 'std', defaults: {}, plans: ['mullet', 'barracuda', 'mahi', 'remora'] },
  // ---- 大きな目の夜行性：テンジクダイ・イットウダイ・キンメダイ型（MF-10）
  ME: { label: 'テンジクダイ・イットウダイ・キンメダイ型', line: 'std', defaults: { eye: { bulge: 0.45 } }, plans: ['cardinal', 'soldier', 'sweeper', 'pinecone'] },
  // ---- ハナダイ・ゴンベ型（MF-10）
  HN: { label: 'ハナダイ・ゴンベ型', line: 'std', defaults: {}, plans: ['anthias', 'hawk'] },
  // ---- イワシ・ニシン・キュウリウオ型（MF-11）
  IW: { label: 'イワシ・ニシン・キュウリウオ型', line: 'std', defaults: {}, plans: ['herring'] },
  // ---- ダツ・トビウオ・メダカ型（MF-11）
  DT: { label: 'ダツ・トビウオ・メダカ型', line: 'std', defaults: {}, plans: ['flying', 'halfbeak'] },
  // ---- ヒメジ・キス・トラギス型（MF-11）
  SN: { label: 'ヒメジ・キス・トラギス型', line: 'std', defaults: {}, plans: ['goat', 'sandperch', 'whiting'] },
  // ---- コイ・ナマズ型（淡水。MF-12）
  KO: { label: 'コイ・ナマズ型', line: 'std', defaults: {}, plans: ['carp', 'carpDamsel', 'carpLizard', 'catfish', 'catfishRattail'] },
  // ---- サケ・マス型（MF-12）
  SK: { label: 'サケ・マス型', line: 'std', defaults: {}, plans: ['salmon', 'salmonMullet'] },
  // ---- タラ・ギンダラ・ソコダラ型（MF-12）
  TR: { label: 'タラ・ギンダラ・ソコダラ型', line: 'std', defaults: {}, plans: ['cod', 'sablefish', 'grenadier', 'eelpout'] },
  // ---- 深海魚（MF-13）
  SH: { label: '深海魚', line: 'std', defaults: {}, plans: ['viper', 'fang', 'barreleye', 'lantern', 'lanternLizard', 'tripod', 'gulper', 'hatchet', 'hatchetBatfish', 'lancet'] },
};

/**
 * 分類のずれを直すために作る新しい下位プラン（新しい名前 → 元のプラン）。**数値は元のプランの写し**（MF-0 では見た目を変えない。
 * 形を変えるのは各グループの手順で、そのときに数値の書き下しへ置き換える）。species2.ts が B に足す。
 * 名前は付録 A の下位プラン名。同じ名前に元のプランの違う種が来る場合は、後ろに元のプラン名を付けて分けた（例：rockfishGrouper）。
 * 元のプランが別のグループ・グループ外の種とも共有されていて、そちらを動かさないほうがよい場合（専用の体・M-6 など）は、
 * グループの側の種を新しいプランへ移した（stonefish・halfbeak・herring・coelacanth・penguin）。
 */
export const PLAN_COPIES: Readonly<Record<string, string>> = {
  // KS：カサゴ・カジカ・コチ型へ
  stonefish: 'stone',           // オニダルマオコゼ・オニオコゼ（アンコウ 3 種は M-6 で stone のまま）
  rockfish: 'snapper',          // ウスメバル・メバル・エゾメバル
  rockfishGrouper: 'grouper',   // クロソイ
  greenling: 'grouper',         // アイナメ
  greenlingMullet: 'mullet',    // ホッケ
  kajika: 'lizard',             // トクビレ
  kajikaMullet: 'mullet',       // ハタハタ
  gurnard: 'goat',              // ホウボウ
  flathead: 'lizard',           // マゴチ
  lumpsucker: 'puffer',         // ダンゴウオ・フウセンウオ・ホテイウオ・ナメダンゴ
  snailfish: 'rattail',         // シンカイクサウオ（M-3 の前から変わらない rattail の数値。要確認事項 IM）
  snailfishBlenny: 'blenny',    // クサウオ
  // ME・SH
  pinecone: 'puffer',           // マツカサウオ → ME
  hatchet: 'puffer',            // ムネエソ → SH
  hatchetBatfish: 'batfish',    // ホウネンエソ → SH
  lancet: 'barracuda',          // ミズウオ → SH
  lantern: 'fusilier',          // ハダカイワシ・ヨコエソ → SH
  lanternLizard: 'lizard',      // アオメエソ → SH
  // TM・SN・IW・DT
  remora: 'mullet',             // コバンザメ → TM
  sandperch: 'lizard',          // オグロトラギス → SN
  whiting: 'mullet',            // シロギス → SN
  herring: 'fusilier',          // IW の 7 種（タカサゴ類は TA の fusilier のまま）
  halfbeak: 'needle',           // オキザヨリ・メダカ → DT（ヨウジウオ類・アカナマダは needle のまま）
  // KO・SK・TR
  catfishRattail: 'rattail',    // ゴンズイ → KO（rattail は M-3 のウツボ類だけが使う。要確認事項 IM）
  carpDamsel: 'damsel',         // ニッポンバラタナゴ → KO
  carpLizard: 'lizard',         // カマツカ → KO
  salmonMullet: 'mullet',       // シロザケ・カラフトマス・サクラマス・ギンザケ → SK
  cod: 'grouper',               // マダラ・スケトウダラ・コマイ → TR
  sablefish: 'grouper',         // ギンダラ・アブラボウズ → TR
  grenadier: 'rattail',         // ソコダラ → TR
  eelpout: 'rattail',           // ノロゲンゲ → TR
  // グループ外（399 種に入らない種を、グループのプランから離す）
  coelacanth: 'grouper',        // シーラカンス
  penguin: 'tuna',              // コウテイペンギン・イワトビペンギン
};

/** プラン → グループ（FISH_GROUPS の plans から作る。1 つのプランが 2 つのグループに入っていたら読み込み時に例外） */
export const PLAN_GROUP: Readonly<Record<string, FishGroupId>> = (() => {
  const m: Record<string, FishGroupId> = {};
  for (const [g, spec] of Object.entries(FISH_GROUPS) as [FishGroupId, FishGroupSpec][]) {
    for (const p of spec.plans) {
      if (m[p]) throw new Error(`fishGroups: プラン ${p} が 2 つのグループ（${m[p]}・${g}）に入っている`);
      m[p] = g;
    }
  }
  return m;
})();

/** 体（sh() が返した物）→ プラン名。計測の道具・報告用（体を複製すると外れる。ジオメトリには関係しない） */
const PLAN_OF = new WeakMap<object, string>();
export const planOf = (f: object | undefined): string | undefined => (f ? PLAN_OF.get(f) : undefined);

/** 体の重ね方：グループの既定 → プラン → 種の上書き。グループに入るプランなら grp を付ける（種の上書きで grp を替えてもよい） */
export function layerBody(plan: string, planShape: FishShape, o: Partial<GroupedShape> = {}): GroupedShape {
  const g = PLAN_GROUP[plan];
  const r: GroupedShape = g ? { ...FISH_GROUPS[g].defaults, ...planShape, grp: g, ...o } : { ...planShape, ...o };
  // (MF-E) 目の指定は欄ごとに重ねる（グループの既定 → プラン → 種）。どれにもなければ eye は付けない
  const eye = mergeEye(g ? FISH_GROUPS[g].defaults.eye : undefined, planShape.eye, o.eye);
  if (eye) r.eye = eye;
  PLAN_OF.set(r, plan);
  return r;
}

/** 体のグループ（専用の体や、どのグループにも入らない種は undefined） */
export const groupOf = (f: GroupedShape | undefined): FishGroupId | undefined => f?.grp;
