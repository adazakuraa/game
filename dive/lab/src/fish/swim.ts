// 種ごとの泳ぎ方。実物の観察・論文の分類（ウナギ型・アジ型・マグロ型・ベラ型・モンガラ型・フグ型・エイ型など）と、
// 暮らし方（底に座る・その場に浮く・穴から顔を出す・逆立ちする）を、ゲームの数値にしたもの。?off=swim2 で 2026-12-24 より前の割り当て。
import { OFF } from '../flags';

export type Mode = {
  /** 体の波の包絡線・波長（体長比）・大きさ */ env: [number, number, number]; lambda: number; amp: number;
  /** ふだんの速さ（体長/秒） */ cruise: number; school: number;
  /** 胸びれの忙しさ */ fins: number; /** 打って滑る割合 */ glide: number;
  /** 止まっている平均の秒数（0＝止まらない） */ stay?: number;
  /** 底に座る */ rest?: boolean; /** 底の近くを泳ぐ */ low?: boolean;
  /** 胸びれで漕ぐ（左右に大きく開いて打つ） */ row?: boolean;
  /** 背びれ・しりびれの動き [振れ, 波の数, 始まる位置, 毎秒の回数] */ med?: [number, number, number, number];
  /** 速い時に尾も使う倍率 */ burst?: number;
  /** 観察の「ゆっくり」の速さ（体長/秒） */ view?: number;
};
// 数値の出どころ（体長 L あたり。A は尾の振れ幅の半分）：
// ・振れ幅の包絡線 A(x)/L = c0 + c1·x + c2·x²：シロイトダラ・サバ（アジ型）は 0.02 − 0.08x + 0.16x²
//   （Videler & Hess 1984）。頭が少し振れ（反動）、0.25L 付近が最も小さく、尾で 0.1L。尾の振れ幅（全幅）≒ 0.2L は
//   速さによらずほぼ一定（Bainbridge 1958）。
// ・波長 λ/L：ウナギ 0.6〜0.7、マス 0.9〜1.0（亜アジ型）、アジ・サバ 1.0〜1.1、マグロ 1.2 以上（Webb 1975、Videler 1993）。
// ・マグロ型：前半分はほとんど曲がらず、尾柄と三日月形の尾びれだけが速く振れる（Donley & Dickson 2000）。
// ・ベラ型：遅い時は体を曲げず胸びれで漕ぐ。速くなると尾も使う（Webb 1973、Drucker & Lauder 2000）。
// ・モンガラ型：背びれとしりびれを波打たせる。マンボウは背びれとしりびれを一緒に左右へ倒して進む（Watanabe & Sato 2008）。
// ・ハコフグ型：体は箱のまま、背・しりびれと胸びれを細かく振り、尾は舵（Hove ほか 2001）。
// ・アザラシ・セイウチ：後ろの足ひれを左右に振る（クジラの上下とは違う。Fish ほか 1988）。
const SUB: [number, number, number] = [0.03, -0.1, 0.17], ANG: [number, number, number] = [0.045, 0.0, 0.055];
const MODE: Record<string, Mode> = {
  sub: { env: SUB, lambda: 0.95, amp: 1.0, cruise: 0.7, school: 0, fins: 0.5, glide: 0.35 }, // 亜アジ型（多くの魚）
  car: { env: [0.02, -0.08, 0.16], lambda: 1.05, amp: 1.0, cruise: 1.1, school: 0.6, fins: 0.3, glide: 0.25 }, // アジ型（アジ・サバ・イワシ）
  thu: { env: [0.012, -0.075, 0.155], lambda: 1.3, amp: 1.0, cruise: 1.3, school: 0, fins: 0, glide: 0.15, view: 0.9 }, // マグロ型（体は固く、尾だけ）
  lab: { env: [0.005, -0.02, 0.06], lambda: 1.2, amp: 1.0, cruise: 0.45, school: 0, fins: 1.0, glide: 0, row: true, burst: 1.6, view: 0.4 }, // ベラ型（胸びれで漕ぐ）
  bal: { env: [0.0, -0.01, 0.04], lambda: 1.4, amp: 1.0, cruise: 0.35, school: 0, fins: 1.0, glide: 0, med: [0.34, 13, 0.45, 1.8], burst: 3, view: 0.35 }, // モンガラ・カワハギ
  amf: { env: [0.0, 0.0, 0.02], lambda: 1.4, amp: 1.0, cruise: 0.3, school: 0, fins: 0.6, glide: 0, med: [0.4, 26, 0.0, 1.6], burst: 3, view: 0.3 }, // 体をまっすぐ保ち、長いひれの波で進む（アミア・ナイフフィッシュ・リュウグウノツカイ）
  ost: { env: [0.0, 0.0, 0.03], lambda: 2.0, amp: 1.0, cruise: 0.3, school: 0, fins: 1.4, glide: 0, med: [0.6, 3, 0.4, 2.6], burst: 3, view: 0.3 }, // フグ・ハコフグ
  mol: { env: [0.0, 0.0, 0.015], lambda: 2.0, amp: 1.0, cruise: 0.3, school: 0, fins: 0.4, glide: 0, med: [0.6, 1.2, 0.4, 0.45], view: 0.3 }, // マンボウ（ゆっくり大きく倒す）
  ang: { env: ANG, lambda: 0.65, amp: 1.0, cruise: 0.35, school: 0, fins: 0.1, glide: 0 }, // ウナギ型（全身が波打つ。頭も振れる）
  anb: { env: ANG, lambda: 0.7, amp: 1.0, cruise: 0.3, school: 0, fins: 0.3, glide: 0, stay: 9, rest: true, view: 0.3 }, // 底で休み、時々体をくねらせて移る（オオカミウオ・ハイギョ・アナゴ）
  shk: { env: [0.02, -0.06, 0.15], lambda: 1.0, amp: 1.0, cruise: 0.45, school: 0, fins: 0.0, glide: 0.2 }, // サメ（大きいほどゆっくり）
  pip: { env: [0.003, 0.0, 0.012], lambda: 1.6, amp: 1.0, cruise: 0.22, school: 0, fins: 1.6, glide: 0, stay: 1.5, med: [0.5, 40, 0.0, 6], view: 0.15 }, // ヨウジウオ・タツノオトシゴ・ヤガラ（体は棒のまま、小さなひれを細かく）
  pie: { env: [0.012, 0.0, 0.04], lambda: 0.85, amp: 1.0, cruise: 0.3, school: 0, fins: 1.2, glide: 0, stay: 1, med: [0.4, 30, 0.0, 5], view: 0.25 }, // オイランヨウジ：細い体をウナギのようにくねらせる
  lea: { env: [0.002, 0.0, 0.01], lambda: 1.6, amp: 1.0, cruise: 0.12, school: 0, fins: 0.8, glide: 0, stay: 5, view: 0.08 }, // リーフィーシードラゴン（海藻のように漂う）
  bot: { env: SUB, lambda: 0.95, amp: 1.0, cruise: 0.0, school: 0, fins: 0.6, glide: 0, stay: 6, rest: true, view: 0.03 }, // 底に座ってじっとする（カサゴ・ハゼ・コチ・ヒラメ）
  stl: { env: SUB, lambda: 0.95, amp: 1.0, cruise: 0.0, school: 0, fins: 0.2, glide: 0, stay: 30, rest: true, view: 0.02 }, // ほとんど動かない待ち伏せ（オコゼ・アンコウ）
  hov: { env: SUB, lambda: 1.0, amp: 1.0, cruise: 0.4, school: 0, fins: 1.2, glide: 0, stay: 4, view: 0.12 }, // その場に浮き、胸びれで姿勢を保つ。時々すっと動く（ハタ・イットウダイ・テンジクダイ）
  sco: { env: [0.015, -0.05, 0.1], lambda: 1.0, amp: 1.0, cruise: 0.22, school: 0, fins: 0.0, glide: 0, stay: 4, low: true, view: 0.15 }, // ミノカサゴ：大きな胸びれを広げたまま、ゆっくり漂う
  cet: { env: [0.012, -0.05, 0.15], lambda: 1.25, amp: 1.0, cruise: 0.6, school: 0, fins: 0.0, glide: 0.3 }, // クジラ・イルカ（体と尾を上下に打つ）
  sea: { env: [0.02, -0.1, 0.17], lambda: 1.1, amp: 1.0, cruise: 0.6, school: 0, fins: 0.0, glide: 0.5 }, // アザラシ・セイウチ（後ろの足ひれを左右に）
  ray: { env: [0.0, 0.0, 0.012], lambda: 1.0, amp: 1.0, cruise: 0.45, school: 0, fins: 0.0, glide: 0.45 }, // エイ：体は曲げず、翼で進む（尾は少しだけ）
  rab: { env: [0.0, 0.0, 0.012], lambda: 1.0, amp: 1.0, cruise: 0.35, school: 0, fins: 0.0, glide: 0.45, low: true }, // 底の近くを滑るエイ
};
const set = (m: string, ids: string) => Object.fromEntries(ids.split(' ').map((k) => [k, m]));
const GROUP_MODE: Record<string, string> = {
  CH: 'lab', NZ: 'lab', BE: 'lab', KW: 'bal', SZ: 'sub', HN: 'sub', TA: 'sub', ME: 'sub', HA: 'sub', AJ: 'car', SB: 'car', IW: 'car', TM: 'car',
  DT: 'car', HZ: 'bot', KS: 'bot', SN: 'sub', KO: 'sub', SK: 'car', TR: 'sub', SH: 'sub', 哺乳類: 'cet',
};
const SPECIES_MODE: Record<string, string> = {
  ...set('shk', 'tsumaguro shirowani nitari hammerhead whaleshark hohojirozame yogore ondenzame helicoprion mosasaurus rabuka'),
  ...set('ang', 'zebrautsubo hanahige hanabirautsubo moray gardeneel nishikianago nutaunagi'),
  ...set('anb', 'maanago ookamiuo itachiuo noro lungfish dojou nekozame'),
  ...set('pip', 'herayagara hekoayu tatsunootoshigo pygmyseahorse'), leafyseadragon: 'lea', lagoonpipefish: 'pie',
  ...set('stl', 'onidaruma kiankou kumadorikaeruankou dangouo denkinamazu soccerpleco'),
  ...set('bot', 'hoshigonbe sarasagonbe benigonbe kudagonbe takanohadai flounder ohyou magochi yomegochi-female nisikiteguri ogurotoragisu houbou ainame hokke kajika kawayoshinobori nankyokukajika kooriuo shinkaikusauo namazu gigi doryaspis'),
  ...set('hov', 'ittoudai akaei2 aonomehata kanmonhata sarasahata yukatahata nunosarashi kue kihassoku kokuhanara barahata rurihata kinsenishimochi sukashitenjiku hatampo kinmemodoki2 matsukasa chouchoukoshoudai musujikoshoudai tsubametanabatauo clownfish hanabirakuma oyanirami bluegill blackbass flamingocichlid coelacanth menadoensis angler tengudai higedai kasago akoudai hatatatehaze shikonhatatatehaze nejirinbou odorihaze ryuuguuberaginpo elephantnose'),
  ...set('sub', 'nijiginpo nisekurosujiginpo yotsumeuo'),
  ...set('sco', 'lionfish kirinmino'),
  ...set('ost', 'sazanamifugu shimakinchaku hakofugu shimaumisuzume boxfish-juv kitamakura kusafugu'),
  ...set('amf', 'amia blackghost oarfish'),
  ...set('thu', 'tuna kihada isomaguro yokoshimasawara basyou ichthyosaurus'),
  ...set('car', 'sardine sanma wakasagi neontetra oikawa issentakasago umeiromodoki umeiro leedsichthys'),
  ...set('rab', 'madaraei reefstingray stingray'), ...set('ray', 'madaratobiei manta'), ...set('sea', 'gomafuazarashi seiuchi'),
  manbou: 'mol', matoudai: 'bal', discus: 'lab', itoyo: 'lab', akamanbou: 'lab', plesiosaurus: 'ost',
};
/** 底の近くで暮らす種（餌を探して底すれすれを泳ぐ・底の穴の上に浮く） */
const LOW = new Set('akahimeji indohimeji shirogisu akaamadai gonzui chouzame nigoi redtailcatfish akahachihaze kinsenhaze hatatatehaze shikonhatatatehaze nejirinbou odorihaze ryuuguuberaginpo kasago tatsunootoshigo pygmyseahorse leafyseadragon lagoonpipefish arandaspis elephantnose clownfish hanabirakuma koganekyusen teresu'.split(' '));
/** 水面のすぐ下で暮らす種 */
const SURFACE = new Set('yotsumeuo okizayori sanma medaka silverarowana teppouuo'.split(' '));
/** 尾で泳ぐのに、分類では胸びれで漕ぐ群に入っている種 */
const TAIL = new Set('kurohoshimanjuu tsubameuo akakukuri-juv himetsubameuo ginkagami'.split(' '));
/** 体の傾き（rad、頭上がりが +）：ヘコアユは頭を下にして泳ぐ */
const TILT: Record<string, number> = { hekoayu: -Math.PI / 2 };
/** 体を上下に打つ平たい魚（カレイの仲間：体を横に倒しているので、左右の波が上下になる） */
export const FLAT_VERT = new Set(['flounder', 'ohyou']);
/** 穴・砂から体の一部だけを出して暮らす種。show＝外に出す長さ（体長比）、pitch＝体の向き（rad、上が +）、n＝数、rock＝岩の穴 */
export type Den = { show: number; pitch: number; n: number; rock: boolean };
const DEN: Record<string, Den> = {
  moray: { show: 0.2, pitch: 0.16, n: 1, rock: true }, zebrautsubo: { show: 0.22, pitch: 0.14, n: 1, rock: true }, hanabirautsubo: { show: 0.21, pitch: 0.18, n: 1, rock: true },
  hanahige: { show: 0.34, pitch: 1.1, n: 2, rock: false }, maanago: { show: 0.2, pitch: 0.4, n: 1, rock: true },
  gardeneel: { show: 0.52, pitch: 1.42, n: 12, rock: false }, nishikianago: { show: 0.5, pitch: 1.42, n: 8, rock: false },
};
const NEW = !OFF.has('swim2');

type E = { id: string; grp: string };
export const modeName = (e: E) => SPECIES_MODE[e.id] ?? GROUP_MODE[e.grp] ?? 'sub';
export function modeOf(e: E): Mode {
  const m = MODE[modeName(e)];
  if (!NEW) return { ...m, stay: m.rest ? 5 : 0, med: undefined, row: false, burst: 0, low: false, view: 0.6 };
  // オトメベラ：胸びれで漕ぐだけでなく、体もくねらせる（2026-12-25 lab コメント）
  if (e.id === 'otomebera') return { ...m, env: [0.012, -0.045, 0.125], lambda: 1.05 };
  return TAIL.has(e.id) ? { ...MODE.sub, view: 0.4, cruise: 0.5 } : LOW.has(e.id) ? { ...m, low: true } : m;
}
export const denOf = (e: E): Den | undefined => (NEW ? DEN[e.id] : undefined);
export const tiltOf = (e: E) => (NEW ? TILT[e.id] ?? 0 : 0);
export const atSurface = (e: E) => NEW && SURFACE.has(e.id);
