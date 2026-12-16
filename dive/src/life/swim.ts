import type { SpeciesDef } from './species';

/**
 * 泳ぎ v2（PHASE8-DESIGN §4.2）：背骨の線で曲げるうねりの型と調整値。
 * 振幅の分布 A(s) は s＝0 頭 … 1 尾（体長比）。シェーダには A(1)＝1 に正規化した係数と、尾の振幅を別に渡す。
 */
export type SwimMode = 'anguilliform' | 'subcarangiform' | 'carangiform' | 'thunniform' | 'labriform' | 'cetacean' | 'pinniped' | 'seahorse';

type ModeDef = {
  /** A(q) = a0 + a1 q + a2 q²、q = max(0, (s − s0) / (1 − s0))（設計の表の係数そのまま） */
  a: [number, number, number];
  s0: number;
  /** 波長（体長比） */
  lambda: number;
  /** 尾の片振幅（体長比） */
  tail: number;
  /** 胸びれの羽ばたきの強さ（体長比。胸びれ型が主、他は 0.3 倍） */
  flap: number;
};

export const SWIM_MODES: Record<SwimMode, ModeDef> = {
  anguilliform: { a: [0.04, 0.04, 0], s0: 0, lambda: 0.6, tail: 0.08, flap: 0.012 },
  subcarangiform: { a: [0.02, -0.08, 0.16], s0: 0, lambda: 1.0, tail: 0.1, flap: 0.012 },
  carangiform: { a: [0.01, -0.05, 0.14], s0: 0, lambda: 1.1, tail: 0.09, flap: 0.012 },
  // 尾柄から後ろだけ（s > 0.75）。前は 0.05 倍でほぼ動かない
  thunniform: { a: [0.05, 0, 0.95], s0: 0.75, lambda: 1.2, tail: 0.08, flap: 0.012 },
  // 体はほぼ止める（0.01）。胸びれの羽ばたきが主
  labriform: { a: [0.01, 0, 0.01], s0: 0, lambda: 1.0, tail: 0.02, flap: 0.04 },
  // 海生哺乳類（F12a）：体を上下に（シェーダの BEND_Y）しならせる。前の 3 割はほぼ動かず、後ろ半分から尾びれへ振幅が増える
  cetacean: { a: [0.03, 0.12, 0.85], s0: 0.3, lambda: 1.6, tail: 0.09, flap: 0.006 },
  // アザラシ・アシカ：腰から後ろを上下に、前肢をかく（flap）
  pinniped: { a: [0.04, 0.1, 0.86], s0: 0.45, lambda: 1.4, tail: 0.05, flap: 0.035 },
  // タツノオトシゴ・ヨウジウオ（M-6）：体はほとんど曲げず、背びれ（aFlap の付いた部分）と胸びれだけが小さく揺れる
  seahorse: { a: [0.02, 0, 0.03], s0: 0, lambda: 1.2, tail: 0.012, flap: 0.03 },
};

/** 個体ごとの泳ぎの調整値（目視で決めた最終値。§10.3） */
export const SWIM = {
  /** 尾の振りの周波数の範囲（Hz）。小魚の実際の 10Hz 超は震えに見えるため 4Hz で頭打ち（BH） */
  fMin: 0.6,
  fMax: 4,
  /** 海生哺乳類（大きい体）の尾の振りの下限（Hz）。ゆっくり泳ぐクジラが小魚の速さで振らないように */
  fMinMam: 0.12,
  /** 1 回の振りで進む距離（体長比）：f = f0 + U / (stride·L) */
  stride: 0.7,
  /** 速さによる振幅の倍率 ampK の範囲 */
  ampLo: 0.6,
  ampHi: 1.0,
  /** 「振って→滑る」：滑空の長さ（秒）と滑空中の ampK、振る長さ（秒） */
  glide: [0.4, 1.2] as [number, number],
  glideAmp: 0.15,
  beat: [0.6, 1.6] as [number, number],
  /** 止まり気味とみなす速さ（m/s、def.speed に対する割合と下限） */
  slowK: 0.3,
  slowMin: 0.05,
  /** 向きの変化率（rad/s）の頭打ちと、C 字の曲げの強さ κ（体長比 / (rad/s)） */
  turnMax: 2,
  kappa: 0.07,
  /** 頭を先に曲げる：曲げ（tn）＝進みたい向きとのずれ × leadK（上限 leadMax）。立ち上がり leadIn・戻り leadOut（1/秒）。曲げが戻るとき尾を強く蹴る量 kick */
  leadK: 2.2,
  leadMax: 2.6,
  leadIn: 12,
  leadOut: 5,
  kick: 0.25,
  /** 逃げ始めの C スタート：秒数と曲げ・振幅の強め */
  cStart: 0.2,
  cStartTurn: 2.5,
  cStartAmp: 1.25,
  /** 型の表の振幅に掛ける全体の倍率（目視で調整：表の値そのままでは尾が大きく振れすぎて見えた） */
  ampScale: 0.8,
  /** def.swim の振幅（旧値）を倍率に読み替えるときの基準（F() の既定値）と範囲 */
  ampRef: [0.05, 0.04] as [number, number],
  ampMul: [0.3, 1.6] as [number, number],
};

/**
 * 写真風モデル用の補正（実機フィードバック 2026-12-06）。表の値は手続き生成の体に合わせてあり、写真風の板状の体では
 * 胸びれ型（カワハギなど）の尾がほぼ動かず、ターンの曲げも小さく見えた。「泳いでいる動きが読み取れる」ことを優先する。
 */
export const PHOTO_SWIM = {
  /** 尾の片振幅の下限（体長比。ampScale・ampMul を掛けた後）。seahorse の型には使わない */
  tailMin: 0.07,
  /** 尾の振りが小さい型（胸びれ型）は、体のうねりの形を carangiform に替える（尾が主、頭は動かさない） */
  lowTail: 0.06,
  /** 「滑空」中の振幅（手続き生成は SWIM.glideAmp＝0.15）。止まって見えない程度に残す。胸びれ型の常時滑空はしない */
  glideAmp: 0.45,
  /** 胸びれの振れ角（rad）。胸びれ型（labriform）が主、他は小さめ。ヒンジのまわりの回転（シェーダの PHOTO_GLB の分岐） */
  flapAng: 0.3,
  flapAngLabriform: 0.55,
  /** ターンの C 字の曲げの強さ κ（SWIM.kappa の約 2.5 倍） */
  kappa: 0.18,
  /** ターン中の傾き（rad / (rad/s)）と上限。旋回の内側へ体を傾ける */
  roll: 0.14,
  rollMax: 0.28,
};

/** S3 の試験（5 体型だけ）から全体型へ広げるスイッチ */
const SWIM_V2_ALL = true;

const ANGUILLA = /ウツボ|アナゴ|ウナギ|ハモ|ヤガラ|ダツ|ギンポ|ヌタウナギ|ラブカ/;
const THUNNUS = /マグロ|カツオ|サワラ|サバ|カジキ|サメ|ザメ|ブカ$/;
const CARANX = /アジ|カマス|ブリ|カンパチ|ヒラマサ|ツムブリ|シイラ|イワシ|ニシン|サヨリ|トビウオ/;
const LABRUS = /ベラ|ブダイ|フグ|ハリセンボン|ハギ|モンガラ|ハコ|マンボウ/;
/** 体を曲げずにヒレの波で進むもの（タツノオトシゴ・ヨウジウオ、リュウグウノツカイの仲間）：体型テンプレートより優先 */
const FIN_WAVE = /リュウグウノツカイ|サケガシラ|アカナマダ/;
/** 体は曲げず、尾びれだけを振って進むもの（ヤガラ・オキザヨリ・ヘコアユ。2026-12-14 写真チェック：くねくね泳ぐことはない）。ANGUILLA より先に判定 */
const TAIL_ONLY = /ヤガラ|オキザヨリ|ヘコアユ/;
/** (M-6) 背びれだけで小さく揺れる専用の型 */
const SEAHORSE = /タツノオトシゴ|ハナタツ|ヒポカンパス|ヨウジ/;
/** 魚の体で作ってあるが魚ではないもの（鳥）は従来の動きのまま。ウミヘビは 2026-12-14 に外した（体は専用のウナギ型・写真風はまっすぐに直して、左右にくねらせる） */
const NOT_FISH = /ペンギン/;

/**
 * 種ごとの泳ぎ方の指定（体型・名前からの推定より優先）。2026-12-14 写真チェック：
 *  - アオヤガラ・ヘラヤガラ・オキザヨリ：体はくねらせず、尾びれ（尾柄から後ろ）だけを振る（thunniform）。名前の判定（ヤガラ→ウナギ型）ではくねくねしていた
 *  - ヘコアユ：頭を下に向けて立つ細い体で、体はまったく曲げない（seahorse：ひれだけが小さく揺れる）
 */
const FIXED_MODE: Record<string, SwimMode> = { aoyagara: 'thunniform', herayagara: 'thunniform', okizayori: 'thunniform', hekoayu: 'seahorse',
  rabuka: 'subcarangiform' }; // ラブカ：名前（ANGUILLA）と体型（frilled の swimMode）でウナギ型になっていたのを、ほかの魚と同じ型に（2026-12-15 ユーザー指示）

/**
 * 泳ぎ方の型。体型テンプレートに書いた `fish.swimMode` が優先、なければ kind・体型・名前から推定。
 * null は旧来の動き（魚以外、縦に振る海の哺乳類 `bendY`、魚の体で作ったペンギン・ウミヘビ、砂から出るチンアナゴ）。
 * 名前の判定は体型テンプレートの swimMode より先（ペンギンは体型 tuna を使っている）。
 */
export function swimModeOf(def: SpeciesDef): SwimMode | null {
  if (def.kind !== 'fish' || !def.fish) return null;
  const f = def.fish;
  if (f.cet) return 'cetacean';
  if (f.pin) return 'pinniped';
  if (f.bendY || f.tail === 'flukes' || NOT_FISH.test(def.name)) return null;
  if (SEAHORSE.test(def.name)) return 'seahorse';
  if (FIN_WAVE.test(def.name)) return 'labriform';
  if (FIXED_MODE[def.id]) return FIXED_MODE[def.id]; // 種ごとの指定が先（ヘコアユは体を曲げない seahorse）
  if (TAIL_ONLY.test(def.name)) return 'thunniform';
  if (f.swimMode) return f.swimMode;
  if (!SWIM_V2_ALL) return null;
  if (ANGUILLA.test(def.name)) return 'anguilliform';
  if (f.tail === 'none' || (f.H <= 0.1 && f.W <= 0.1)) return 'anguilliform';
  if (THUNNUS.test(def.name) || f.tail === 'hetero') return 'thunniform';
  if (LABRUS.test(def.name)) return 'labriform';
  if (CARANX.test(def.name)) return 'carangiform';
  if (f.tail === 'lunate' && (f.ped ?? 0.1) <= 0.05) return 'thunniform';
  return 'subcarangiform';
}

/** シェーダの uniform 用：A(1)＝1 に正規化した係数 */
export function swimUniforms(mode: SwimMode, def: SpeciesDef, photo = false) {
  const m0 = SWIM_MODES[mode];
  const low = photo && mode !== 'seahorse' && m0.tail * SWIM.ampScale < PHOTO_SWIM.lowTail;
  const m: ModeDef = low ? { ...SWIM_MODES.carangiform, lambda: m0.lambda, flap: m0.flap } : m0;
  const a1 = m.a[0] + m.a[1] + m.a[2];
  const sw = def.swim;
  const ref = def.size < 0.4 ? SWIM.ampRef[0] : SWIM.ampRef[1];
  const mul = sw ? Math.min(SWIM.ampMul[1], Math.max(SWIM.ampMul[0], sw[1] / ref)) : 1;
  return {
    a: [m.a[0] / a1, m.a[1] / a1, m.a[2] / a1, m.s0] as [number, number, number, number],
    k: (2 * Math.PI) / m.lambda,
    tail: photo && mode !== 'seahorse' ? Math.max(PHOTO_SWIM.tailMin, (low ? m.tail * SWIM.ampScale : m.tail * SWIM.ampScale * mul)) : m.tail * SWIM.ampScale * mul,
    // 写真風：胸びれは振れ角（rad）。型と、def.swim の振幅の読み替え（mul）に連動。手続き生成は体長比の移動量のまま
    flap: photo ? (mode === 'labriform' ? PHOTO_SWIM.flapAngLabriform : PHOTO_SWIM.flapAng) * (0.75 + 0.25 * mul) : m.flap,
  };
}

/** 周波数の下限 f0（Hz）：def.swim の周波数（rad/s）を読み替える。なければ F() の既定と同じ式 */
export function swimF0(def: SpeciesDef): number {
  const w = def.swim ? def.swim[0] : Math.max(0.8, 5.5 - def.size * 4);
  return w / (2 * Math.PI);
}

/** 個体の速さ U（m/s）と体長 L（m）からの周波数（Hz） */
export function swimFreq(f0: number, U: number, L: number, fMin: number = SWIM.fMin): number {
  return Math.min(SWIM.fMax, Math.max(fMin, f0 + U / (SWIM.stride * Math.max(0.02, L))));
}
