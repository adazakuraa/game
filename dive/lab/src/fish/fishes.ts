// 種ごとの読み込み（板と形のデータ → 体のジオメトリと材質）と、個体の動き。
// 動き：個体はなめらかに向きを変えながら住みかの近くを泳ぐ。向きの履歴から、体の各節の「遅れた向き」を出して
// シェーダへ渡す（iBend）。泳ぐ速さで尾を振る回数と振幅を変える（速いほど速く大きく。体長あたりの速さで決める）。
import * as THREE from 'three';
import { buildFish, type FishBuild, type PlateData } from './body';
import { FIN_FRINGE, PLATE_FIX, fringeAt } from './shapes';
import { OFF } from '../flags';
import { FIN_CLEAR, FIN_LAYER } from './finpass';
import { skinOf } from './skin';
import { FLAT_VERT, atSurface, denOf, modeName, modeOf, tiltOf, type Den, type Mode } from './swim';
import { denProp } from './den';
import { fishMaterial, type SwimParams } from './fishMaterial';

export type SpeciesEntry = { id: string; name: string; grp: string; size: number; depth: [number, number]; fam?: string; ord?: string; flat?: boolean; zone?: string };

/** エイの翼の羽ばたき（fishMaterial の Flap。span は組んだ体から決める） */
const FLAP: Record<string, { a: number; k: number; f: number }> = {
  gangiei: { a: 0.035, k: 7.0, f: 1.0 }, // 波打ち型：翼の縁に 1 本強の波
  madaraei: { a: 0.035, k: 7.0, f: 1.0 }, // 波打ち型（底生のエイ。ガンギエイと同じ）
  madaratobiei: { a: 0.16, k: 1.6, f: 0.5 }, // 羽ばたき型
  // 羽ばたき型（大きく、ゆっくり）。波の数を減らして翼全体が上下するように（前は翼の後ろだけが帆のように立って見えた。?off=mantaflap で前の版）
  manta: OFF.has('mantaflap') ? { a: 0.17, k: 1.3, f: 0.4 } : { a: 0.12, k: 0.7, f: 0.4 },
};
/**
 * 群れ（種の習性ごと。2026-12-25）。?off=school で前の版（15 種だけ・群れ方は 1 種類）
 * - travel：向きと速さをそろえて泳ぎ回る（イワシ・タカサゴ・アジ・ブリ）。前の魚が曲がり、後ろへ順に伝わる
 * - hold：同じ場所に、流れへ頭を向けて浮かぶ（ハナダイ・スズメダイはばらけて餌をつつく、フエダイ・ヒメジ・ハタンポは密に固まる）
 * - pair：2 匹で連れ立つ（チョウチョウウオ・アイゴ・ハゼ）
 * gap＝仲間との間（体長比）、low＝底からの高さ（m。無ければ中層）
 */
export type School = { n: number; kind: 'travel' | 'hold' | 'pair'; gap: number; low?: number };
const SCHOOL_OLD: Record<string, number> = { chromis: 24, takasago: 30, sardine: 60, kasumiaji: 5, giganmeaji: 12, gonzui: 20, kingyohanadai: 18, hanagoi: 14, kinsenishimochi: 10, katsuo: 8, sorasuzu: 6, hatatatedai: 6, hekoayu: 8, kiirohagi: 6, ojisan: 4 };
const SCHOOL: Record<string, School> = {};
{
  const put = (kind: School['kind'], gap: number, list: string, low?: number) => { for (const t of list.split(' ')) { const [id, n] = t.split(':'); SCHOOL[id] = { n: n ? +n : 2, kind, gap, low }; } };
  if (OFF.has('school')) for (const [id, n] of Object.entries(SCHOOL_OLD)) SCHOOL[id] = { n, kind: 'travel', gap: 1.1 };
  else {
    put('travel', 0.95, 'sardine:110 konoshiro:16 sanma:20 wakasagi:20 ginkagami:16 hadakaiwashi:16 kinmemodoki2:30');
    put('travel', 1.5, 'takasago:30 issentakasago:20 umeiromodoki:22 umeiro:20 takabe:22 isaki:14 kasumiaji:6 giganmeaji:12 gt:3 katsuo:8 buri:9 tuna:5 kihada:5 shiira:4 burimodoki:6 ibodai:12 sabahi:8 bora:9 hokke:4 '
      + 'neontetra:26 heteromorpha:22 sumatra:12 medaka:14 honmoroko:12 oikawa:7 ugui:8 hakuren:5 ayu:9 piranha:8 nipponbaratanago:7 himetsubameuo:12 tsubameuo:7 tengumodoki:9 kotohiki:9 kobanaji:6');
    put('travel', 2, 'onikamasu:5 hammerhead:5 madaratobiei:3 handoiruka:4 kamairuka:4 isomaguro:3');
    put('travel', 1.3, 'shimahagi:14 amiaigo:8 mejina:7 umitanago:6 shirogisu:7 ojisan:4 kagokakidai:6', 0.35);
    put('travel', 0.42, 'gonzui:34', 0.12); // ゴンズイ玉
    put('hold', 2.4, 'chromis:24 kingyohanadai:24 hanagoi:16 sumirenaga:14 rokusen:10 oyabicha:12 amamisuzu:10 mitsuboshi:8 misuji:8 rurisuzu:7 sorasuzu:8 remonsuzu:5 akamongara:7 hatatatedai:7 kiirohagi:5 bluetang:6 rurihata:4 kagamicho:4 tsubametanabatauo:4 kasumichouchouuo:14');
    put('hold', 1.5, 'yosujifuedai:20 akahimeji:14 musujikoshoudai:5 kinsenishimochi:12 matsukasa:4', 0.5);
    put('hold', 0.9, 'sukashitenjiku:40 hatampo:18 hekoayu:9');
    put('pair', 1.3, 'chouchouuo chouhan segurocho sudarecho hanagurocho mikadocho misujicho shichisencho nisefuurai fuurai amicho sumitsuki shirakodai hifukiaigo sangoaigo majiriaigo nejirinbou hatatatehaze shikonhatatatehaze akahachihaze ittoudai tengukawahagi');
  }
}
/** 潮の来る方（うねりと同じ軸）。浮かぶ群れは、どの種もこちらへ頭を向ける */
const UPSTREAM = Math.atan2(-1, -0.45);

/**
 * 胸びれの動き（?off=pectstill で前の版：全種が同じ大きさで羽ばたく）。多くの魚は胸びれでは泳がず、泳ぐ間は体に寄せ、
 * ゆっくり小さく揺らして姿勢を整える程度（ユーザー指摘）。胸びれで進む種（ベラ型 labriform：ベラ・ブダイ・ニザダイ・
 * チョウチョウウオ・スズメダイ・クマノミ、ハコフグ・フグ）だけ今の動き。翼・扇の種（別担当）も今のまま
 */
const PECT_SWIM = new Set(['clownfish', 'chromis', 'houbou']);
const PECT_STILL = new Set(['kurohoshimanjuu', 'tsubameuo', 'himetsubameuo', 'hiiragi', 'ginkagami']); // lab の群だが尾で泳ぐ種
function pectAmpOf(e: SpeciesEntry): number {
  if (OFF.has('pectstill')) return 1;
  if (PECT_SWIM.has(e.id)) return 1;
  const m = modeName(e);
  if (m === 'sco') return 0.35; // ミノカサゴ：広げた扇を、ゆっくり小さくあおぐ
  if (m === 'hov' || m === 'pip' || m === 'bal') return 0.55;
  if ((m === 'lab' || m === 'ost') && !PECT_STILL.has(e.id)) return 1;
  return 0.22;
}

const NO_SCALES = new Set(['boxfish', 'harisenbon', 'kokutenfugu', 'moyoufugu', 'hanabirautsubo', 'tsumaguro', 'ootenjiku', 'kaeruanko', 'gonzui', 'herayagara', 'aoyagara', 'nishikifuuraiuo', 'onidaruma', 'futairo', 'umitengu',
  // 鱗の無い（見えない）種：サメ・エイ、クジラの仲間、フグ、ナマズ、ウナギの仲間、アンコウ、古い甲冑魚など
  'hammerhead', 'whaleshark', 'nekozame', 'shirowani', 'nitari', 'ondenzame', 'rabuka', 'yogore', 'hohojirozame', 'helicoprion', 'madaraei', 'reefstingray', 'stingray', 'madaratobiei', 'manta',
  'humpback', 'shachi', 'gomafuazarashi', 'seiuchi', 'makkou', 'kamairuka', 'handoiruka', 'shiroiruka', 'semikujira', 'amazonkawairuka', 'mosasaurus', 'plesiosaurus', 'ichthyosaurus',
  'sazanamifugu', 'kusafugu', 'shimakinchaku', 'kitamakura', 'hakofugu', 'shimaumisuzume', 'boxfish-juv', 'manbou', 'gigi', 'namazu', 'denkinamazu', 'redtailcatfish', 'soccerpleco',
  'moray', 'zebrautsubo', 'hanahige', 'nishikianago', 'gardeneel', 'maanago', 'nutaunagi', 'tatsunootoshigo', 'pygmyseahorse', 'leafyseadragon', 'lagoonpipefish', 'hekoayu',
  'kumadorikaeruankou', 'kiankou', 'angler', 'dangouo', 'kajika', 'kooriuo', 'magochi', 'yomegochi-female', 'nisikiteguri', 'chouzame', 'dunkleosteus', 'arandaspis', 'doryaspis', 'mizuuo', 'wanitokagegisu', 'shinkaikusauo', 'blackghost']);

export type SpeciesRender = {
  entry: SpeciesEntry;
  build: FishBuild;
  material: THREE.MeshStandardMaterial;
  geometry: THREE.BufferGeometry;
  /** ひれだけを別に描く材質と、体／ひれの三角形（finpass.ts）。?off=finclear では無し */
  fin?: { material: THREE.MeshStandardMaterial; body: THREE.BufferAttribute; fins: THREE.BufferAttribute };
  scale: number; // 実物の体長 / 板の体長
  mode: Mode;
  pectAmp: number; // 胸びれの動きの大きさ（1＝胸びれで泳ぐ種）
};

const texLoader = new THREE.TextureLoader();

// 胸びれが別の部品として無く、体に描かれているだけの種（ウナギ・ヤガラ・タツノオトシゴなど、もともと無い・目立たない種は除く）
// 胸びれの位置と大きさを種ごとに（無ければ下の既定）。s＝付け根の位置、len＝長さ（体長比）、
// y / top / bot＝付け根・上の縁・下の縁の高さ（付け根の位置の体の輪郭で、腹 0〜背 1）
// ハナミノカサゴ：体に描かれた大きな扇（付け根の後ろ、体高の大半を覆う）を切り抜いて、横へ開く立体の胸びれにする
const SYNTH_PECT_AT: Record<string, { s: number; len: number; y: number; top: number; bot: number }> = {
  lionfish: { s: 0.36, len: 0.3, y: 0.6, top: 0.82, bot: -0.08 },
};
const SYNTH_PECT = new Set(['lionfish', 'onikamasu', 'gonzui', 'yashahaze', 'kokutenfugu', 'kagokakidai', 'moorishidol', 'meganeagoamadai', 'magochi', 'harisenbon', 'hadakaiwashi', 'ookamiuo']);

/**
 * 板の画像を直す：
 * ① 胸びれの付け根の下の体に描かれた胸びれ（写真の模様）をぼかして消す（立体の胸びれと二重に見えない）
 * ② 胸びれの部品が無い種は、体に描かれた胸びれを扇形に切り抜いて、板の下に足す（立体の胸びれにする）
 */
function fixPectoral(d: PlateData, img: HTMLImageElement | HTMLCanvasElement, id: string, flat = false): HTMLCanvasElement {
  const P = d.plate;
  // 工場の目の位置が実際の目からずれている種（板の絵の瞳の中心を測った。目の膨らみが眉の上に乗り、目が二重に見えた）
  if (EYE_FIX[id] && !OFF.has('eyefix')) d.eye = EYE_FIX[id];
  const L = d.stations[0][0] - d.stations[d.stations.length - 1][0];
  const toPx = (x: number) => ((P.left - x) / (P.left - P.right)) * P.w;
  const toPy = (y: number) => ((P.top - y) / (P.top - P.bottom)) * P.h;
  let pect = d.pect;
  let synth = false;
  // ?off=pect-<id>：種ごとの胸びれを作る前の版（SYNTH_PECT_AT の種は胸びれを切り抜かない）
  const at = OFF.has('pect-' + id) ? undefined : SYNTH_PECT_AT[id];
  if (!pect && !d.fan && SYNTH_PECT.has(id) && !flat && !(SYNTH_PECT_AT[id] && !at)) { // 平たい魚（板が背中の図）は胸びれを体の絵から切り抜かない
    // 位置：吻端から 0.27L、体の中心より少し下。長さ 0.16L、高さ 0.09L
    const hx = d.stations[0][0] - 0.27 * L;
    let best = d.stations[0];
    for (const st of d.stations) if (Math.abs(st[0] - hx) < Math.abs(best[0] - hx)) best = st;
    const yc = (best[1] + best[2]) / 2, hh = (best[1] - best[2]) / 2;
    const hy = yc - hh * 0.25;
    const len = 0.16 * L, ht = Math.min(0.09 * L, hh * 0.9);
    pect = { x0: hx, x1: hx - len, y0: hy + ht * 0.45, y1: hy - ht * 0.55, hx, hy, px: [0, 0, 0, 0] };
    if (at) {
      const x = d.stations[0][0] - at.s * L;
      let q = d.stations[0];
      for (const st of d.stations) if (Math.abs(st[0] - x) < Math.abs(q[0] - x)) q = st;
      const yAt = (f: number) => q[2] + f * (q[1] - q[2]);
      pect = { x0: x, x1: x - at.len * L, y0: yAt(at.top), y1: yAt(at.bot), hx: x, hy: yAt(at.y), px: [0, 0, 0, 0] };
    }
    synth = true;
  }
  const finH = synth && pect ? Math.max(8, Math.round(toPy(pect.y1) - toPy(pect.y0))) : 0;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height + finH;
  const c = cv.getContext('2d')!;
  c.drawImage(img, 0, 0);
  if (!pect) return cv;
  const fx0 = toPx(pect.x0), fx1 = toPx(pect.x1), fy0 = toPy(pect.y0), fy1 = toPy(pect.y1);
  const fw = Math.max(4, fx1 - fx0), fh = Math.max(4, fy1 - fy0);
  if (synth) {
    // ② 体の絵から扇形に切り抜いて、板の下（胸びれの段）へ
    const tmp = document.createElement('canvas');
    tmp.width = Math.ceil(fw); tmp.height = finH;
    const t = tmp.getContext('2d')!;
    t.drawImage(img, fx0, fy0, fw, fh, 0, 0, fw, finH);
    // 扇形：付け根（左）が細く、後ろへ広がって丸く終わる
    t.globalCompositeOperation = 'destination-in';
    t.beginPath();
    t.moveTo(0, finH * 0.42);
    t.quadraticCurveTo(fw * 0.55, -finH * 0.1, fw * 0.98, finH * 0.35);
    t.quadraticCurveTo(fw * 1.05, finH * 0.75, fw * 0.6, finH * 1.0);
    t.quadraticCurveTo(fw * 0.25, finH * 0.85, 0, finH * 0.62);
    t.closePath();
    t.fill();
    // 鰭条の筋を少し（薄いひれに見せる）
    t.globalCompositeOperation = 'source-atop';
    t.strokeStyle = 'rgba(0,0,0,0.13)';
    t.lineWidth = Math.max(1, finH / 28);
    for (let k = 0; k < 9; k++) {
      const a = -0.5 + (k / 8) * 1.0;
      t.beginPath(); t.moveTo(0, finH * 0.52); t.lineTo(fw, finH * 0.52 + Math.tan(a) * fw * 0.6); t.stroke();
    }
    c.clearRect(0, img.height, cv.width, finH);
    c.drawImage(tmp, 0, img.height); // 焼いた板と同じく段の左端に置く
    P.ph = finH; // 板の全体の高さが変わる
    // 元の胸びれの段が空（ph=0）だった種なので、段の始まり＝ 2h ＝ img.height
    pect.px = [Math.round(fx0), Math.round(fy0), Math.ceil(fw), finH];
    d.pect = pect;
  }
  // ① 体に描かれた胸びれを消す：胸びれの形（段の不透明な所）の下の体の画素を、周りの体の色だけから埋める（押し引き法）。
  //   ぼかすだけだと白いひれの色が平均に混ざって残り、透ける胸びれの「裏の色」が白っぽくなった（レビュー）
  //   体の段に胸びれが描かれておらず、模様（縞・うろこの網目）が続いている種は埋めない（埋めると消し跡がぼやけた斑に見えた）
  // SYNTH_PECT_AT の種も埋めない：胸びれの膜は裏の体の色を透かして見せるので、扇の模様を体に残す（埋めると無地の板になった）
  // 作り直した胸びれ（tools/pect.py）は、体に描かれた前の胸びれの型を段の下に別に持つ（fill の 5 番目＝型の始まる行）。使ったら消す
  const f = d.fill;
  if (f) { fillUnderFin(c, P, [f[0], f[1], f[2], f[3]], f[4]); c.clearRect(0, P.h * 2 + f[4], P.w, f[3]); }
  else if (!d.pgen && pect.px[2] > 2 && pect.px[3] > 2 && !at && !((NOFILL.has(id) || d.nofill) && !OFF.has('nofill'))) fillUnderFin(c, P, pect.px);
  // ③ 胸びれの部品が体の皮（縞・斑点・うろこ）を切り抜いただけの種は、ひれの膜に描き直す（白い貼り紙に見えないように）
  if (!synth && !d.pgen && SKIN_PECT.has(id) && !OFF.has('skinpect') && pect.px[2] > 4 && pect.px[3] > 4) skinToFin(c, P, pect.px);
  return cv;
}

const EYE_FIX: Record<string, { x: number; y: number; r: number }> = {
  ginmedai: { x: 0.12435, y: 0.0, r: 0.0062 }, // 元は x 0.11889, y 0.01074, r 0.00574（瞳より右上の眉の所）
};

// 体の段の胸びれの場所に胸びれが描かれていない種（板を見て確かめた。2026-12 pectoral2）
const NOFILL = new Set(['fuurai', 'matsukasa', 'himetsubameuo']);

// 胸びれの部品が体の皮の切り抜き（模様ごと）になっている種（板の胸びれの段を見て確かめた。2026-12 pectoral）
const SKIN_PECT = new Set(['fuurai', 'futasujitamagashira', 'hiiragi', 'himetsubameuo', 'teppouuo', 'ojisan', 'matsukasa', 'barahata', 'chouchoukoshoudai', 'hamafuefuki']);

/**
 * 胸びれの段を「ひれの膜」に描き直す：体の模様は強くぼかして平均の色へ寄せ（斑点・縞を消す）、少し暗く透けた色にし、
 * 付け根から放射状の鰭条を描き、形を付け根が細く後ろへ広がる扇形にする（多角形の切り抜きの角を消す）
 */
function skinToFin(c: CanvasRenderingContext2D, P: PlateData['plate'], px: [number, number, number, number]) {
  const fw = px[2], fh = px[3];
  const y0 = P.h * 2;
  const src = c.getImageData(0, y0, fw, fh);
  // 平均の色（不透明な所だけ）
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < fw * fh; i++) if (src.data[i * 4 + 3] > 128) { r += src.data[i * 4]; g += src.data[i * 4 + 1]; b += src.data[i * 4 + 2]; n++; }
  if (n < 16) return;
  r /= n; g /= n; b /= n;
  const t = document.createElement('canvas');
  t.width = fw; t.height = fh;
  const x = t.getContext('2d')!;
  // ぼかした元の色（ひれの付け根と先の色の差だけ残す）。canvas の filter は環境によって効かず、
  // 何も描かれないことがあった（ひれが丸ごと消えた）ので、不透明な画素だけの箱型ぼかしを自前で
  const R = Math.max(3, Math.round(Math.min(fw, fh) / 5));
  const bl = new ImageData(fw, fh);
  const pass = (inp: Float32Array, out: Float32Array, dx: number, dy: number) => {
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let d = -R; d <= R; d++) {
        const X = i + d * dx, Y = j + d * dy;
        if (X < 0 || Y < 0 || X >= fw || Y >= fh) continue;
        const o = (Y * fw + X) * 4;
        sr += inp[o]; sg += inp[o + 1]; sb += inp[o + 2]; sw += inp[o + 3];
      }
      const o = (j * fw + i) * 4;
      out[o] = sr; out[o + 1] = sg; out[o + 2] = sb; out[o + 3] = sw;
    }
  };
  const f0 = new Float32Array(fw * fh * 4), f1 = new Float32Array(fw * fh * 4), f2 = new Float32Array(fw * fh * 4);
  for (let i = 0; i < fw * fh; i++) {
    const w = src.data[i * 4 + 3] > 128 ? 1 : 0;
    f0[i * 4] = src.data[i * 4] * w; f0[i * 4 + 1] = src.data[i * 4 + 1] * w; f0[i * 4 + 2] = src.data[i * 4 + 2] * w; f0[i * 4 + 3] = w;
  }
  pass(f0, f1, 1, 0); pass(f1, f2, 0, 1);
  for (let i = 0; i < fw * fh; i++) {
    const w = Math.max(1e-6, f2[i * 4 + 3]);
    bl.data[i * 4] = f2[i * 4] / w; bl.data[i * 4 + 1] = f2[i * 4 + 1] / w; bl.data[i * 4 + 2] = f2[i * 4 + 2] / w;
    bl.data[i * 4 + 3] = src.data[i * 4 + 3];
  }
  x.putImageData(bl, 0, 0);
  // 平均の色へ寄せ、少し暗く・少し青みのある膜の色に（白い皮のまま浮かない）
  x.globalCompositeOperation = 'source-atop';
  const k = 0.82;
  x.fillStyle = `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k * 1.03)},0.7)`;
  x.fillRect(0, 0, fw, fh);
  // 鰭条：付け根（左の中ほど）から放射状に、明暗の細い筋
  const ry = fh * 0.45, lw = Math.max(1, fh / 40);
  for (let q = 0; q < 14; q++) {
    const a = -0.75 + (q / 13) * 1.4;
    x.strokeStyle = q % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.08)';
    x.lineWidth = lw * (q % 2 ? 1.2 : 0.8);
    x.beginPath(); x.moveTo(0, ry); x.lineTo(fw * 1.05, ry + Math.tan(a) * fw * 0.75); x.stroke();
  }
  // 先ほど少し暗く（縁の膜が薄く、水の色が透ける）
  const gr = x.createLinearGradient(0, 0, fw, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,30,40,0.25)');
  x.fillStyle = gr; x.fillRect(0, 0, fw, fh);
  // 形：元の切り抜きの形と扇形の重なり（付け根は細く、後ろの縁は丸く）
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = '#000'; // 型は不透明で塗る（直前のグラデーションのままだと透明度が型に移り、ひれが丸ごと消えた）
  x.beginPath();
  x.moveTo(0, fh * 0.3);
  x.quadraticCurveTo(fw * 0.55, -fh * 0.12, fw, fh * 0.22);
  x.quadraticCurveTo(fw * 1.08, fh * 0.7, fw * 0.62, fh * 1.0);
  x.quadraticCurveTo(fw * 0.25, fh * 0.92, 0, fh * 0.68);
  x.closePath();
  x.fill();
  // 元の形も守る（体の外に出ていた部分だけを使う）
  const m = x.getImageData(0, 0, fw, fh);
  for (let i = 0; i < fw * fh; i++) m.data[i * 4 + 3] = Math.min(m.data[i * 4 + 3], src.data[i * 4 + 3]);
  c.clearRect(0, y0, fw, fh);
  c.putImageData(m, 0, y0);
}

/** 胸びれの段のアルファを型にして、体の段のその場所を周りの色で埋める */
function fillUnderFin(c: CanvasRenderingContext2D, P: PlateData['plate'], px: [number, number, number, number], row = 0) {
  const [fx, fy, fw, fh] = px;
  const pad = 18, grow = OFF.has("fillsmooth") ? 4 : 7; // 体に描かれたひれは段の型より少し大きい（縁の線が残った）
  const x0 = Math.max(0, fx - pad), y0 = Math.max(0, fy - pad);
  const x1 = Math.min(P.w, fx + fw + pad), y1 = Math.min(P.h, fy + fh + pad);
  const W = x1 - x0, H = y1 - y0;
  if (W < 4 || H < 4) return;
  const body = c.getImageData(x0, y0, W, H);
  const band = c.getImageData(0, P.h * 2 + row, fw, fh); // 胸びれの段（左端から）
  // ひれの型（少し太らせる）
  const fin = new Uint8Array(W * H);
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
    if (band.data[(j * fw + i) * 4 + 3] < 40) continue;
    const bx = fx + i - x0, by = fy + j - y0;
    for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) {
      const X = bx + dx, Y = by + dy;
      if (X >= 0 && Y >= 0 && X < W && Y < H) fin[Y * W + X] = 1;
    }
  }
  // 押し引き法：知っている画素（体の画素で、ひれの外）だけの重み付き平均を縮めて、穴を粗い段から埋める
  type Lv = { w: number; h: number; c: Float32Array; a: Float32Array };
  const lv: Lv[] = [];
  const L0: Lv = { w: W, h: H, c: new Float32Array(W * H * 3), a: new Float32Array(W * H) };
  for (let i = 0; i < W * H; i++) {
    const known = !fin[i] && body.data[i * 4 + 3] > 128 ? 1 : 0;
    L0.a[i] = known;
    for (let k = 0; k < 3; k++) L0.c[i * 3 + k] = body.data[i * 4 + k] * known;
  }
  lv.push(L0);
  while (lv[lv.length - 1].w > 1 || lv[lv.length - 1].h > 1) {
    const p = lv[lv.length - 1];
    const w = Math.max(1, Math.ceil(p.w / 2)), h = Math.max(1, Math.ceil(p.h / 2));
    const n: Lv = { w, h, c: new Float32Array(w * h * 3), a: new Float32Array(w * h) };
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x, o = (y >> 1) * w + (x >> 1);
      n.a[o] += p.a[i];
      for (let k = 0; k < 3; k++) n.c[o * 3 + k] += p.c[i * 3 + k];
    }
    lv.push(n);
  }
  // 粗い段から細かい段へ：重みの足りない所を、1 つ粗い段の色で補う。
  // 粗い段の色は双線形で引き伸ばす（最近傍だと粗い段の升目がモザイク状の四角い斑に見えた。レビュー：boxfish）
  const smooth = !OFF.has('fillsmooth');
  for (let l = lv.length - 2; l >= 0; l--) {
    const p = lv[l], q = lv[l + 1];
    const qc = new Float32Array(q.w * q.h * 3);
    for (let i = 0; i < q.w * q.h; i++) { const w = Math.max(1e-6, q.a[i]); for (let k = 0; k < 3; k++) qc[i * 3 + k] = q.c[i * 3 + k] / w; }
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x;
      const need = Math.max(0, 1 - p.a[i]);
      if (need <= 0) continue;
      if (smooth) {
        const gx = Math.min(q.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), gy = Math.min(q.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const ax = Math.floor(gx), ay = Math.floor(gy), bx = Math.min(q.w - 1, ax + 1), by = Math.min(q.h - 1, ay + 1);
        const fx = gx - ax, fy = gy - ay;
        for (let k = 0; k < 3; k++) {
          const v = (qc[(ay * q.w + ax) * 3 + k] * (1 - fx) + qc[(ay * q.w + bx) * 3 + k] * fx) * (1 - fy)
            + (qc[(by * q.w + ax) * 3 + k] * (1 - fx) + qc[(by * q.w + bx) * 3 + k] * fx) * fy;
          p.c[i * 3 + k] += v * need;
        }
      } else {
        const o = (y >> 1) * q.w + (x >> 1);
        for (let k = 0; k < 3; k++) p.c[i * 3 + k] += qc[o * 3 + k] * need;
      }
      p.a[i] += need;
    }
  }
  // 埋めた色は平らで、ぼやけた斑に見える（消し跡）。ひれの外の近くの体から模様（うろこ・斑点の明暗）を移して質感を戻す。
  // 元の場所は、ひれの周り（型のすぐ外の輪）の色が一番よく合うずらし方を選ぶ（縞の向きなどが続くように）。
  // 移すのは細かい成分（その画素 − 周りの平均）だけ。大きな明るさの流れは埋めた色のまま
  if (smooth) {
    const all = c.getImageData(0, 0, P.w, P.h).data;
    const inFin = (X: number, Y: number) => X >= x0 && Y >= y0 && X < x1 && Y < y1 && fin[(Y - y0) * W + (X - x0)] === 1;
    const ok = (X: number, Y: number) => X >= 0 && Y >= 0 && X < P.w && Y < P.h && all[(Y * P.w + X) * 4 + 3] > 200 && !inFin(X, Y);
    // 輪：型の外で、型から 1〜3 px の体の画素
    const ring: number[] = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      if (fin[y * W + x] || body.data[(y * W + x) * 4 + 3] <= 200) continue;
      let near = false;
      for (let d = 1; d <= 3 && !near; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && fin[Y * W + X]) near = true; }
      if (near) ring.push(x0 + x, y0 + y);
    }
    let best: [number, number] | null = null, bestE = Infinity;
    const cand: [number, number][] = [];
    for (let k = 0; k < 16; k++) {
      const an = (k / 16) * Math.PI * 2;
      for (const rr of [1.15, 1.6]) cand.push([Math.round(Math.cos(an) * (fw + 2 * grow) * rr * 0.6), Math.round(Math.sin(an) * (fh + 2 * grow) * rr)]);
    }
    for (const [ox, oy] of cand) {
      // 穴がずらした先でほぼ体の中に収まること
      let n = 0, tot = 0;
      for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
        if (!fin[y * W + x] || body.data[(y * W + x) * 4 + 3] <= 128) continue;
        tot++;
        if (ok(x0 + x + ox, y0 + y + oy)) n++;
      }
      if (n < tot * 0.9) continue;
      let e = 0, m = 0;
      for (let r = 0; r < ring.length; r += 2) {
        const X = ring[r], Y = ring[r + 1];
        if (!ok(X + ox, Y + oy)) continue;
        const o1 = (Y * P.w + X) * 4, o2 = ((Y + oy) * P.w + X + ox) * 4;
        for (let k = 0; k < 3; k++) e += Math.abs(all[o1 + k] - all[o2 + k]);
        m++;
      }
      if (m < ring.length / 4) continue;
      e /= m;
      if (e < bestE) { bestE = e; best = [ox, oy]; }
    }
    if (best) {
      const [ox, oy] = best;
      const R = 6;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!fin[i] || body.data[i * 4 + 3] <= 128) continue;
        const X = x0 + x + ox, Y = y0 + y + oy;
        if (!ok(X, Y)) continue;
        const mean = [0, 0, 0];
        let nm = 0;
        for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) if (ok(X + dx, Y + dy)) { const o = ((Y + dy) * P.w + X + dx) * 4; mean[0] += all[o]; mean[1] += all[o + 1]; mean[2] += all[o + 2]; nm++; }
        const a = Math.max(1e-6, L0.a[i]), o = (Y * P.w + X) * 4;
        for (let k = 0; k < 3; k++) L0.c[i * 3 + k] += (all[o + k] - mean[k] / Math.max(1, nm)) * a;
      }
    }
  }
  // 埋めた所と元の体の境目はなめらかに混ぜる（型をぼかした重み。中は埋めた色、縁は元の色へ）
  const m = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = fin[i];
  if (smooth) {
    const R = 3, tmp = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0, n = 0; for (let d = -R; d <= R; d++) { const X = x + d; if (X >= 0 && X < W) { a += fin[y * W + X]; n++; } } tmp[y * W + x] = a / n; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0, n = 0; for (let d = -R; d <= R; d++) { const Y = y + d; if (Y >= 0 && Y < H) { a += tmp[Y * W + x]; n++; } } m[y * W + x] = Math.min(1, (a / n) * 1.6); }
  }
  for (let i = 0; i < W * H; i++) {
    if (m[i] <= 0 || body.data[i * 4 + 3] <= 128) continue;
    const a = Math.max(1e-6, L0.a[i]);
    for (let k = 0; k < 3; k++) body.data[i * 4 + k] = body.data[i * 4 + k] * (1 - m[i]) + (L0.c[i * 3 + k] / a) * m[i];
  }
  c.putImageData(body, x0, y0);
}

/** 体に混ざった翼のうち、立体の胸びれと二重になる範囲を透明にする（FIN_FRINGE の cut） */
function cutFringe(d: PlateData, cv: HTMLCanvasElement, id: string) {
  const fr = FIN_FRINGE[id];
  if (!fr?.cut || OFF.has('fringe') || d.srcfin) return;
  const P = d.plate, st = d.stations;
  const xH = st[0][0], L = xH - st[st.length - 1][0];
  const c = cv.getContext('2d')!;
  const img = c.getImageData(0, 0, P.w, P.h);
  const toPy = (y: number) => ((P.top - y) / (P.top - P.bottom)) * P.h;
  for (let px = 0; px < P.w; px++) {
    const x = P.left + ((P.right - P.left) * (px + 0.5)) / P.w;
    const s = (xH - x) / L;
    if (s <= 0 || s >= 1) continue;
    let i = 0;
    while (i < st.length - 2 && st[i + 1][0] > x) i++;
    const f = (x - st[i][0]) / (st[i + 1][0] - st[i][0] || 1);
    const t = st[i][1] + (st[i + 1][1] - st[i][1]) * f, b = st[i][2] + (st[i + 1][2] - st[i][2]) * f;
    for (const side of fr.cut) {
      const k = fringeAt(side === 'd' ? fr.d : fr.a, s);
      if (k <= 0) continue;
      // 境目は少しぼかす（切り口が直線に見えないように）
      const edge = side === 'd' ? toPy(t - k * (t - b)) : toPy(b + k * (t - b));
      for (let py = 0; py < P.h; py++) {
        const dist = side === 'd' ? edge - py : py - edge; // 正＝ひれの側
        if (dist <= -3) continue;
        const a = Math.max(0, Math.min(1, (3 - dist) / 6));
        img.data[(py * P.w + px) * 4 + 3] *= a;
      }
    }
  }
  c.putImageData(img, 0, 0);
}

/**
 * メガネアゴアマダイ（アゴアマダイ科）の板を組み直す。工場の板は巣穴から頭を出した写真の頭だけで（上を向いて斜め）、
 * 胴・尾柄・尾びれ・長い背びれが無く、大きな目の丸い塊が後ろへ尖るだけに見えた（レビュー）。
 * 実物：頭が大きく（体長の 1/3 ほど）、胴は細長くやや側扁し、背びれは頭の後ろから尾柄まで低く長く続き、
 * しりびれは体の後ろ半分、尾びれは丸い。頭の写真を水平に回して前に置き、胴は頭の写真の体側の模様（斑）で塗り、
 * ひれは手で描く。体の段・ひれの段・目・輪郭（stations）を作り直す
 */
function rebuildJawfish(d: PlateData, img: HTMLImageElement): HTMLCanvasElement {
  const P0 = d.plate;
  const W = 1024, H = 300; // 新しい段の大きさ（体の段・ひれの段とも）
  const pxW = (P0.left - P0.right) / P0.w; // 1 画素の大きさ（GLB の単位。縦横同じ）
  // 元の写真の頭：重心 (468, 366)、体の軸は右下へ約 22°。水平に回し、縮めて左に置く
  const th = (-22 * Math.PI) / 180, sc = 0.31, C0 = [468, 366], C1 = [166, 154];
  const T = (x: number, y: number): [number, number] => {
    const dx = x - C0[0], dy = y - C0[1];
    return [C1[0] + sc * (dx * Math.cos(th) - dy * Math.sin(th)), C1[1] + sc * (dx * Math.sin(th) + dy * Math.cos(th))];
  };
  const mk = (h = H) => { const c = document.createElement('canvas'); c.width = W; c.height = h; return c; };
  // 頭
  const head = mk(), hc = head.getContext('2d', { willReadFrequently: true })!;
  hc.translate(C1[0], C1[1]); hc.rotate(th); hc.scale(sc, sc); hc.translate(-C0[0], -C0[1]);
  hc.drawImage(img, 0, 0, P0.w, P0.h, 0, 0, P0.w, P0.h);
  hc.setTransform(1, 0, 0, 1, 0, 0);
  const ha = hc.getImageData(0, 0, W, H).data;
  const colExt = (data: Uint8ClampedArray, x: number): [number, number] | null => {
    let t = -1, b = -1;
    for (let y = 0; y < H; y++) if (data[(y * W + x) * 4 + 3] > 128) { if (t < 0) t = y; b = y; }
    return t < 0 ? null : [t, b];
  };
  // 頭の後ろの端（写真の切れ目）の少し前で、胴へつなぐ
  // 頭の高さは鰓蓋の上（x=225 あたり）で測る（写真の後ろの切れ目は細い）
  const xJ = 225, xF = 330; // 胴の始まり・頭の写真が消えきる所
  const eJ = colExt(ha, xJ) ?? [80, 230];
  const xP = 858; // 尾柄の端（尾びれの付け根）
  const cJ = (eJ[0] + eJ[1]) / 2, hJ = (eJ[1] - eJ[0]) / 2;
  const cP = (eJ[0] + eJ[1]) / 2 - 4, hP = Math.max(28, ((eJ[1] - eJ[0]) / 2) * 0.42);
  const sm = (f: number) => { const k = Math.min(1, Math.max(0, f)); return k * k * (3 - 2 * k); };
  const ctr = (x: number) => cJ + (cP - cJ) * sm((x - xJ) / (xP - xJ));
  // 胴は前半でほぼ同じ高さ、後ろ 4 割で尾柄へ細る
  const hh = (x: number) => { const f = (x - xJ) / (xP - xJ); return hJ * 0.94 + (hP - hJ * 0.94) * (0.35 * f + 0.65 * sm((f - 0.3) / 0.7)); };
  // ---- 体の段
  const body = mk(), bc = body.getContext('2d', { willReadFrequently: true })!;
  bc.save();
  bc.beginPath();
  bc.moveTo(xJ - 40, ctr(xJ) - hh(xJ));
  for (let x = xJ; x <= xP; x += 6) bc.lineTo(x, ctr(x) - hh(x));
  for (let x = xP; x >= xJ; x -= 6) bc.lineTo(x, ctr(x) + hh(x));
  bc.lineTo(xJ - 40, ctr(xJ) + hh(xJ));
  bc.closePath();
  bc.clip();
  bc.fillStyle = 'rgb(150,115,75)';
  bc.fillRect(0, 0, W, H);
  // 模様：写真の頬〜体側の斑の区画を、左右に鏡写しにしながら並べる（継ぎ目が目立たないように）
  const pw = 430, ph2 = 250, sx = 330, sy = 300; // 元の写真の区画（透明な所を含まない）
  const tileH = hJ * 2.3, tileW = (pw * tileH) / ph2;
  let k = 0;
  for (let x = xJ - 60; x < xP + 20; x += tileW, k++) {
    bc.save();
    const cy = ctr(Math.min(xP, x + tileW / 2));
    bc.translate(x + (k % 2 ? tileW : 0), cy - tileH / 2);
    bc.scale(k % 2 ? -1 : 1, 1);
    bc.drawImage(img, sx, sy, pw, ph2, 0, 0, tileW, tileH);
    bc.restore();
  }
  // 背は暗く、腹は明るく
  for (let x = xJ - 40; x <= xP; x += 2) {
    const c = ctr(x), h = hh(x);
    const g = bc.createLinearGradient(0, c - h, 0, c + h);
    g.addColorStop(0, 'rgba(55,38,22,0.55)');
    g.addColorStop(0.35, 'rgba(70,50,30,0.12)');
    g.addColorStop(0.65, 'rgba(240,225,200,0.0)');
    g.addColorStop(1, 'rgba(240,228,205,0.45)');
    bc.fillStyle = g;
    bc.fillRect(x, c - h - 1, 2, 2 * h + 2);
  }
  bc.restore();
  // 頭を重ねる（後ろの端は胴へぼかす）
  hc.globalCompositeOperation = 'destination-in';
  const fade = hc.createLinearGradient(xJ - 10, 0, xF, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  hc.fillStyle = fade;
  hc.fillRect(0, 0, W, H);
  bc.drawImage(head, 0, 0);
  // ---- ひれの段
  const fin = mk(), fc = fin.getContext('2d')!;
  // ひれの色：胴の平均の色を少し明るく
  const bd = bc.getImageData(xJ, 0, xP - xJ, H).data;
  const avg = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < bd.length; i += 4) if (bd[i + 3] > 200) { avg[0] += bd[i]; avg[1] += bd[i + 1]; avg[2] += bd[i + 2]; n++; }
  const col = avg.map((v) => Math.round(Math.min(255, (v / Math.max(1, n)) * 1.05)));
  const finFill = `rgba(${col[0]},${col[1]},${col[2]},0.82)`;
  const ray = 'rgba(60,40,25,0.35)';
  // 背びれ：頭の後ろ（鰓蓋の上）から尾柄まで、低く長い
  const xD0 = 268, xD1 = xP - 4, dH = Math.max(30, hJ * 0.55);
  const dTop = (x: number) => ctr(x) - hh(x) + 4;
  const dEdge = (x: number) => dTop(x) - dH * Math.min(1, (x - xD0) / 45) * (x > xD1 - 30 ? Math.max(0.35, (xD1 - x) / 30) : 1) * (1 + 0.06 * Math.sin(x / 9));
  fc.fillStyle = finFill;
  fc.beginPath();
  fc.moveTo(xD0, dTop(xD0));
  for (let x = xD0; x <= xD1; x += 3) fc.lineTo(x, dEdge(x));
  for (let x = xD1; x >= xD0; x -= 6) fc.lineTo(x, dTop(x));
  fc.closePath(); fc.fill();
  // しりびれ：体の後ろ半分の腹側
  const xA0 = 540, xA1 = xP - 4, aH = Math.max(26, hJ * 0.45);
  const aBot = (x: number) => ctr(x) + hh(x) - 4;
  const aEdge = (x: number) => aBot(x) + aH * Math.min(1, (x - xA0) / 35) * (x > xA1 - 30 ? Math.max(0.35, (xA1 - x) / 30) : 1) * (1 + 0.06 * Math.sin(x / 8));
  fc.beginPath();
  fc.moveTo(xA0, aBot(xA0));
  for (let x = xA0; x <= xA1; x += 3) fc.lineTo(x, aEdge(x));
  for (let x = xA1; x >= xA0; x -= 6) fc.lineTo(x, aBot(x));
  fc.closePath(); fc.fill();
  // 尾びれ：丸い（付け根は尾柄の高さ、後ろで少し広がって丸く終わる）
  const xT0 = xP - 10, xT1 = 1008, tH = Math.max(60, hP * 1.9);
  fc.beginPath();
  fc.moveTo(xT0, cP - hP);
  fc.bezierCurveTo(xT0 + 50, cP - tH, xT1 - 30, cP - tH, xT1, cP);
  fc.bezierCurveTo(xT1 - 30, cP + tH, xT0 + 50, cP + tH, xT0, cP + hP);
  fc.closePath(); fc.fill();
  // 鰭条
  fc.strokeStyle = ray; fc.lineWidth = 1.4;
  for (let x = xD0 + 14; x < xD1; x += 13) { fc.beginPath(); fc.moveTo(x, dTop(x)); fc.lineTo(x + 6, dEdge(x + 6) + 2); fc.stroke(); }
  for (let x = xA0 + 12; x < xA1; x += 12) { fc.beginPath(); fc.moveTo(x, aBot(x)); fc.lineTo(x + 6, aEdge(x + 6) - 2); fc.stroke(); }
  for (let q = 0; q <= 10; q++) {
    const a = -0.75 + (q / 10) * 1.5;
    fc.beginPath(); fc.moveTo(xT0 + 2, cP + a * hP * 0.8);
    fc.lineTo(xT0 + 2 + Math.cos(a * 0.9) * (xT1 - xT0 - 14), cP + Math.sin(a * 0.9) * tH * 1.05); fc.stroke();
  }
  // 背びれの暗い斑（実物は背びれの前に目立つ黒い斑がある種が多い。控えめに）
  fc.globalCompositeOperation = 'source-atop';
  fc.fillStyle = 'rgba(40,28,18,0.35)';
  for (const x of [330, 470, 610, 750]) { fc.beginPath(); fc.ellipse(x, dTop(x) - dH * 0.45, 14, 9, 0, 0, Math.PI * 2); fc.fill(); }
  fc.globalCompositeOperation = 'source-over';
  // ---- まとめる
  const out = mk(H * 2), oc = out.getContext('2d', { willReadFrequently: true })!;
  oc.drawImage(body, 0, 0);
  oc.drawImage(fin, 0, H);
  const left = P0.left, top = (H / 2) * pxW;
  const xOf = (px: number) => left - (px + 0.5) * pxW, yOf = (py: number) => top - (py + 0.5) * pxW;
  // 輪郭（体の段の不透明な範囲）
  const ba = oc.getImageData(0, 0, W, H).data;
  let x0 = 0, x1 = W - 1;
  while (x0 < W && !colExt(ba, x0)) x0++;
  while (x1 > 0 && !colExt(ba, x1)) x1--;
  const st: [number, number, number][] = [];
  for (let q = 0; q <= 40; q++) {
    const px = Math.round(x0 + ((x1 - x0) * q) / 40), e = colExt(ba, px);
    if (e) st.push([xOf(px), yOf(e[0]) + pxW / 2, yOf(e[1]) - pxW / 2]);
  }
  d.stations = st;
  // ひれの段の範囲
  const fa = oc.getImageData(0, H, W, H).data;
  let fx0 = W, fx1 = 0, fy0 = H, fy1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fa[(y * W + x) * 4 + 3] > 10) { fx0 = Math.min(fx0, x); fx1 = Math.max(fx1, x); fy0 = Math.min(fy0, y); fy1 = Math.max(fy1, y); }
  d.fins = { x0: xOf(fx0), x1: xOf(fx1), y0: yOf(fy0), y1: yOf(fy1) };
  // 目（元の写真の目の位置を同じ変換で）
  if (d.eye) {
    const ex = ((P0.left - d.eye.x) / (P0.left - P0.right)) * P0.w, ey = ((P0.top - d.eye.y) / (P0.top - P0.bottom)) * P0.h;
    const [nx, ny] = T(ex, ey);
    d.eye = { x: xOf(nx), y: yOf(ny), r: d.eye.r * sc };
  }
  d.plate = { w: W, h: H, left, right: left - W * pxW, top, bottom: top - H * pxW, ph: 0 };
  d.pect = null;
  return out;
}

/**
 * リュウグウノツカイの頭の冠：背びれの前の数本が長く伸びた赤い鰭条（先に小さな旗のような膜）。
 * 工場の板では大きな帆になっていたので PLATE_FIX.cap で消し、ここでひれの段に描き足す
 */
function drawOarCrest(d: PlateData, cv: HTMLCanvasElement) {
  const P = d.plate, st = d.stations;
  const xH = st[0][0], L = xH - st[st.length - 1][0];
  const c = cv.getContext('2d')!;
  const pxOf = (x: number) => ((P.left - x) / (P.left - P.right)) * P.w;
  const pyOf = (y: number) => ((P.top - y) / (P.top - P.bottom)) * P.h;
  const topAt = (s: number) => {
    const x = xH - s * L;
    let i = 0;
    while (i < st.length - 2 && st[i + 1][0] > x) i++;
    const f = Math.min(1, Math.max(0, (x - st[i][0]) / (st[i + 1][0] - st[i][0] || 1)));
    const t = st[i][1] + (st[i + 1][1] - st[i][1]) * f, b = st[i][2] + (st[i + 1][2] - st[i][2]) * f;
    return { x, y: t - 0.3 * (t - b) }; // 背びれの付け根（白い体の背）のあたり
  };
  const depth = (() => { const q = topAt(0.3); return (pyOf(st[0][2]) - pyOf(q.y)) || 60; })();
  let minPx = Infinity, minPy = Infinity;
  for (let i = 0; i < 6; i++) {
    const b = topAt(0.065 + i * 0.012);
    const bx = pxOf(b.x), by = pyOf(b.y) + P.h;
    const ang = ((12 + i * 7) * Math.PI) / 180; // 鉛直から後ろへの傾き
    const len = Math.max(60, P.h * 0.28) * (1 - i * 0.12) * Math.max(0.8, Math.min(1.4, depth / 70));
    const tx = bx + Math.sin(ang) * len, ty = by - Math.cos(ang) * len;
    c.strokeStyle = 'rgba(214,48,58,0.95)';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx, by + 6); c.quadraticCurveTo(bx + Math.sin(ang) * len * 0.4, by - Math.cos(ang) * len * 0.55, tx, ty); c.stroke();
    // 先の旗（小さな膜）
    c.fillStyle = 'rgba(226,60,66,0.95)';
    c.beginPath(); c.ellipse(tx + 4, ty + 6, 6, 12, ang + 0.3, 0, Math.PI * 2); c.fill();
    minPx = Math.min(minPx, bx - 8); minPy = Math.min(minPy, ty - 12 - P.h);
  }
  // 付け根の低い膜（鰭条の間）
  const b0 = topAt(0.06), b1 = topAt(0.14);
  c.fillStyle = 'rgba(210,60,70,0.85)';
  c.beginPath();
  c.moveTo(pxOf(b0.x), pyOf(b0.y) + P.h + 6);
  c.lineTo(pxOf(b0.x) + 10, pyOf(b0.y) + P.h - 22);
  c.lineTo(pxOf(b1.x), pyOf(b1.y) + P.h - 14);
  c.lineTo(pxOf(b1.x), pyOf(b1.y) + P.h + 6);
  c.closePath(); c.fill();
  // ひれの段の範囲を冠まで広げる（範囲の外はひれの膜を作らない）
  if (d.fins) {
    const xOf = (px: number) => P.left - (px / P.w) * (P.left - P.right), yOf = (py: number) => P.top - (py / P.h) * (P.top - P.bottom);
    d.fins = { ...d.fins, x0: Math.max(d.fins.x0, xOf(minPx)), y0: Math.max(d.fins.y0, yOf(minPy)) };
  }
}

/**
 * チョウチンアンコウの誘引突起の先（エスカ）：工場の板では黒い玉だった。実物は発光する明るい玉なので、
 * ひれの段のその場所に明るい球を描く（?off=anglerlure で前の版）。位置は板で測った GLB の座標
 */
function drawLure(d: PlateData, cv: HTMLCanvasElement) {
  const P = d.plate;
  const at = { x: 0.0924, y: 0.0988, r: 0.0078 };
  const px = ((P.left - at.x) / (P.left - P.right)) * P.w, py = ((P.top - at.y) / (P.top - P.bottom)) * P.h + P.h;
  const r = (at.r / (P.left - P.right)) * P.w;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(px - r * 0.25, py - r * 0.25, r * 0.1, px, py, r);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.45, 'rgba(235,250,235,1)');
  g.addColorStop(0.85, 'rgba(150,210,200,1)');
  g.addColorStop(1, 'rgba(90,120,110,1)');
  c.fillStyle = g;
  c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
}

/** 板そのものの直し（shapes.ts の PLATE_FIX。今はバショウカジキだけ）。d.stations と canvas を書き換える */
function fixPlate(d: PlateData, cv: HTMLCanvasElement, id: string) {
  // srcfin の板はひれが素材どおりに揃っているので、工場の切れ端の直し（消す・張る・尾柄を移す）は要らない
  const fx = d.srcfin ? undefined : PLATE_FIX[id];
  if (!fx || OFF.has('platefix')) return;
  const P = d.plate, st = d.stations;
  const xH = st[0][0], L = xH - st[st.length - 1][0];
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const img = c.getImageData(0, 0, P.w, P.h * 2);
  const A = (px: number, py: number) => (py * P.w + px) * 4 + 3;
  const xOf = (px: number) => P.left + ((P.right - P.left) * (px + 0.5)) / P.w;
  const yOf = (py: number) => P.top - ((py + 0.5) / P.h) * (P.top - P.bottom);
  const pyOf = (y: number) => ((P.top - y) / (P.top - P.bottom)) * P.h;
  const sOf = (x: number) => (xH - x) / L;
  const botAt = (x: number) => {
    let i = 0;
    while (i < st.length - 2 && st[i + 1][0] > x) i++;
    const f = Math.min(1, Math.max(0, (x - st[i][0]) / (st[i + 1][0] - st[i][0] || 1)));
    return st[i][2] + (st[i + 1][2] - st[i][2]) * f;
  };
  // ① 帆の高さを抑える（体の段とひれの段の両方）。境目は少しぼかす
  let capY: ((s: number, x: number) => number) | null = null;
  if (fx.cap) {
    const cap = fx.cap;
    capY = (s, x) => {
      if (s < cap[0][0] || s > cap[cap.length - 1][0]) return Infinity;
      let i = 0;
      while (i < cap.length - 2 && cap[i + 1][0] < s) i++;
      const f = (s - cap[i][0]) / (cap[i + 1][0] - cap[i][0]);
      return botAt(x) + (cap[i][1] + (cap[i + 1][1] - cap[i][1]) * f) * L;
    };
    for (let px = 0; px < P.w; px++) {
      const x = xOf(px), yc = capY(sOf(x), x);
      if (!isFinite(yc)) continue;
      const e = pyOf(yc);
      if (fx.capRun) {
        // ひれのつながった所だけ消す（離れて上にある糸状の鰭条は残す）
        for (const band of [0, P.h]) {
          for (let py = Math.min(P.h - 1, Math.floor(e + 3)); py >= 0; py--) {
            const i = A(px, py + band);
            if (py < e - 3 && img.data[i] < 20) break;
            img.data[i] *= Math.max(0, Math.min(1, (py - e + 3) / 6));
          }
        }
        continue;
      }
      for (let py = 0; py < P.h; py++) {
        const k = Math.max(0, Math.min(1, (py - e + 3) / 6)); // 0＝上（消す）
        if (k >= 1) continue;
        img.data[A(px, py)] *= k;
        img.data[A(px, py + P.h)] *= k;
      }
    }
    for (const q of st) q[1] = Math.min(q[1], Math.max(q[2] + 0.01 * L, capY(sOf(q[0]), q[0])));
  }
  // ⑤ 吻を作り直す（吻端〜snout の輪郭を丸い吻にし、その外の体の段を透明にする）
  if (fx.snout) {
    const s1 = fx.snout;
    const q1 = st.reduce((a, q) => (Math.abs(sOf(q[0]) - s1) < Math.abs(sOf(a[0]) - s1) ? q : a), st[0]);
    const yc = (q1[1] + q1[2]) / 2, h1 = (q1[1] - q1[2]) / 2;
    const hAt = (s: number) => h1 * Math.sqrt(Math.max(0.12, Math.min(1, s / s1)));
    for (const q of st) {
      const s = sOf(q[0]);
      if (s >= s1) continue;
      q[1] = yc + hAt(s); q[2] = yc - hAt(s);
    }
    for (let px = 0; px < P.w; px++) {
      const s = sOf(xOf(px));
      if (s >= s1) continue;
      const t = pyOf(yc + hAt(Math.max(0, s))), b = pyOf(yc - hAt(Math.max(0, s)));
      for (let py = 0; py < P.h; py++) {
        const dd = Math.max(t - py, py - b, s < 0 ? 99 : 0);
        if (dd > 0) img.data[A(px, py)] *= Math.max(0, 1 - dd / 2);
      }
    }
  }
  // ③ ひれの段の、体の中心より下の断片を消す（工場の部位の付け違いで、頭の下に浮いたひれ片・吻から垂れた糸）
  if (fx.clearBelow) {
    const [s0, s1] = fx.clearBelow;
    for (let px = 0; px < P.w; px++) {
      const x = xOf(px), s = sOf(x);
      if (s < s0 || s > s1) continue;
      let i = 0;
      while (i < st.length - 2 && st[i + 1][0] > x) i++;
      const q = st[Math.max(0, Math.min(st.length - 1, s < 0 ? 0 : i))];
      const yc = pyOf((q[1] + q[2]) / 2) - 2;
      for (let py = Math.max(0, Math.floor(yc)); py < P.h; py++) img.data[A(px, py + P.h)] = 0;
    }
  }
  // ④ ばらばらのトゲの間に膜を張る（ひれの段。体の輪郭の上で、隣り合うトゲの先を結んだ線から少し下がった所まで）
  if (fx.web) {
    const [s0, s1] = fx.web;
    const pxOf = (ss: number) => Math.round(((P.left - (xH - ss * L)) / (P.left - P.right)) * P.w);
    const a0 = Math.max(0, Math.min(pxOf(s0), pxOf(s1))), a1 = Math.min(P.w - 1, Math.max(pxOf(s0), pxOf(s1)));
    const tAt = (x: number) => {
      let i = 0;
      while (i < st.length - 2 && st[i + 1][0] > x) i++;
      const f = Math.min(1, Math.max(0, (x - st[i][0]) / (st[i + 1][0] - st[i][0] || 1)));
      return pyOf(st[i][1] + (st[i + 1][1] - st[i][1]) * f);
    };
    // 列ごとの、体の上にあるトゲの最も高い行
    const top: number[] = [];
    for (let px = a0; px <= a1; px++) {
      const tb = tAt(xOf(px));
      let r = -1;
      for (let py = 0; py < tb; py++) if (img.data[A(px, py + P.h)] > 128) { r = py; break; }
      top.push(r);
    }
    // トゲの先（局所の最も高い所）
    const peaks: [number, number][] = [];
    for (let k = 0; k < top.length; k++) {
      if (top[k] < 0) continue;
      let best = true;
      for (let j = Math.max(0, k - 12); j <= Math.min(top.length - 1, k + 12); j++) if (top[j] >= 0 && top[j] < top[k]) best = false;
      if (best && (!peaks.length || k - peaks[peaks.length - 1][0] > 12)) peaks.push([k, top[k]]);
    }
    // 膜の色：トゲの画素の平均（同じ行の色を写すと、トゲの横縞が膜に伸びて筋になった）
    const avg = [0, 0, 0];
    let nAvg = 0;
    for (let px = a0; px <= a1; px++) {
      const tb = tAt(xOf(px));
      for (let py = 0; py < tb; py++) {
        const i = A(px, py + P.h);
        if (img.data[i] > 128) { for (let ch = 0; ch < 3; ch++) avg[ch] += img.data[i - 3 + ch]; nAvg++; }
      }
    }
    for (let ch = 0; ch < 3; ch++) avg[ch] /= Math.max(1, nAvg);
    for (let q = 0; q < peaks.length - 1; q++) {
      const [k0, r0] = peaks[q], [k1, r1] = peaks[q + 1];
      for (let k = k0; k <= k1; k++) {
        const px = a0 + k, f = (k - k0) / Math.max(1, k1 - k0);
        const tb = tAt(xOf(px)) + 2;
        const sag = 0.4 * Math.sin(Math.PI * f); // 膜はトゲの間で下がる（切れ込み）
        const env = r0 + (r1 - r0) * f;
        const e = env + (tb - env) * sag;
        for (let py = Math.max(0, Math.floor(e)); py <= Math.min(P.h - 1, tb); py++) {
          const i = A(px, py + P.h);
          if (img.data[i] > 128) continue;
          // 付け根ほど少し暗く（体の影）、縁ほど明るい
          const g = 0.85 + 0.2 * Math.min(1, Math.max(0, (tb - py) / Math.max(1, tb - e)));
          for (let ch = 0; ch < 3; ch++) img.data[i - 3 + ch] = Math.min(255, avg[ch] * g);
          img.data[i] = Math.round(215 * Math.min(1, (py - e + 1) / 2));
        }
      }
    }
  }
  // ⑤ ひれの段の切れ端を消す（drop：範囲に入るかたまり、specks：小さなかたまり）。?off=finfix で前の版
  if ((fx.drop || fx.specks) && !OFF.has('finfix')) {
    const W = P.w, Hh = P.h, lab = new Int32Array(W * Hh).fill(-1);
    const op = (i: number) => img.data[(i + W * Hh) * 4 + 3] > 40;
    const stack: number[] = [];
    for (let i0 = 0; i0 < W * Hh; i0++) {
      if (lab[i0] >= 0 || !op(i0)) continue;
      const pix: number[] = [];
      lab[i0] = i0; stack.push(i0);
      let xMin = W, xMax = 0, ySum = 0;
      while (stack.length) {
        const i = stack.pop()!;
        pix.push(i);
        const x = i % W, y = (i / W) | 0;
        xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); ySum += y;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= Hh) continue;
          const j = Y * W + X;
          if (lab[j] < 0 && op(j)) { lab[j] = i0; stack.push(j); }
        }
      }
      let kill = !!fx.specks && pix.length < fx.specks;
      if (!kill && fx.drop) {
        const sA = sOf(xOf(xMin)), sB = sOf(xOf(xMax));
        const s0 = Math.min(sA, sB), s1 = Math.max(sA, sB);
        const xm = xOf((xMin + xMax) / 2);
        let i = 0;
        while (i < st.length - 2 && st[i + 1][0] > xm) i++;
        const q = st[Math.min(st.length - 1, i)];
        const above = yOf(ySum / pix.length) > (q[1] + q[2]) / 2;
        for (const [d0, d1, side] of fx.drop) if (s0 >= d0 && s1 <= d1 && (!side || (side === 'd') === above)) kill = true;
      }
      if (kill) for (const i of pix) img.data[(i + W * Hh) * 4 + 3] = 0;
    }
  }
  // ⑥ 糸状の鰭条を太らせる（?off=finfix で前の版）
  if (fx.thread && !OFF.has('finfix')) {
    const [s0, s1, r] = fx.thread;
    const src = new Uint8ClampedArray(img.data);
    for (let py = 0; py < P.h; py++) for (let px = 0; px < P.w; px++) {
      const s = sOf(xOf(px));
      if (s < s0 || s > s1) continue;
      const o = ((py + P.h) * P.w + px) * 4;
      if (src[o + 3] > 128) continue;
      let best = -1, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const X = px + dx, Y = py + dy, dd = dx * dx + dy * dy;
        if (X < 0 || Y < 0 || X >= P.w || Y >= P.h || dd > r * r || dd >= bd) continue;
        const q = ((Y + P.h) * P.w + X) * 4;
        if (src[q + 3] > 128) { best = q; bd = dd; }
      }
      if (best >= 0) for (let ch = 0; ch < 4; ch++) img.data[o + ch] = src[best + ch];
    }
  }
  // ⑦ ひれの段の輪郭をならす：アルファをぼかして閾値で切り直す。新しく不透明になる画素の色は周りの不透明な画素の平均（?off=finfix）
  if (fx.smooth && !OFF.has('finfix')) {
    for (const [s0, s1, r] of fx.smooth) {
      const pxA = Math.max(0, Math.floor(Math.min(...[s0, s1].map((q) => ((P.left - (xH - q * L)) / (P.left - P.right)) * P.w))) - r);
      const pxB = Math.min(P.w - 1, Math.ceil(Math.max(...[s0, s1].map((q) => ((P.left - (xH - q * L)) / (P.left - P.right)) * P.w))) + r);
      const W2 = pxB - pxA + 1, H2 = P.h;
      const a = new Float32Array(W2 * H2), cr = new Float32Array(W2 * H2 * 3);
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
        const o = ((y + P.h) * P.w + x + pxA) * 4, v = img.data[o + 3] / 255;
        a[y * W2 + x] = v;
        for (let ch = 0; ch < 3; ch++) cr[(y * W2 + x) * 3 + ch] = img.data[o + ch] * v;
      }
      // 箱型ぼかし（横・縦）
      const blur = (inp: Float32Array, n: number) => {
        const t = new Float32Array(inp.length), out = new Float32Array(inp.length);
        for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) for (let ch = 0; ch < n; ch++) {
          let sum = 0, c = 0;
          for (let d = -r; d <= r; d++) { const X = x + d; if (X < 0 || X >= W2) continue; sum += inp[(y * W2 + X) * n + ch]; c++; }
          t[(y * W2 + x) * n + ch] = sum / c;
        }
        for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) for (let ch = 0; ch < n; ch++) {
          let sum = 0, c = 0;
          for (let d = -r; d <= r; d++) { const Y = y + d; if (Y < 0 || Y >= H2) continue; sum += t[(Y * W2 + x) * n + ch]; c++; }
          out[(y * W2 + x) * n + ch] = sum / c;
        }
        return out;
      };
      const ab = blur(a, 1), cb = blur(cr, 3);
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
        const s = sOf(xOf(x + pxA));
        if (s < s0 || s > s1) continue;
        const k = y * W2 + x, o = ((y + P.h) * P.w + x + pxA) * 4;
        const na = Math.max(0, Math.min(1, (ab[k] - 0.5) * 4 + 0.5));
        if (na > 0.02 && a[k] < 0.5) for (let ch = 0; ch < 3; ch++) img.data[o + ch] = cb[k * 3 + ch] / Math.max(1e-4, ab[k]);
        img.data[o + 3] = Math.round(na * 255);
      }
    }
  }
  // ② 尾柄をひれの段から体の段へ移し、体の輪郭を延ばす
  if (fx.ped) {
    const [s0, s1] = fx.ped;
    const px0 = Math.round(((P.left - (xH - s0 * L)) / (P.left - P.right)) * P.w);
    const px1 = Math.round(((P.left - (xH - s1 * L)) / (P.left - P.right)) * P.w);
    const last = st[st.length - 1];
    let yMid = pyOf((st[st.length - 1][1] + last[2]) / 2);
    const keep = st.filter((q) => q[0] > xOf(px0));
    const add: [number, number, number][] = [];
    for (let px = px0; px <= px1; px++) {
      // 中心の行から上下へ、不透明な所をたどる（ひれの段と体の段のどちらか）
      const op = (py: number) => py >= 0 && py < P.h && (img.data[A(px, py + P.h)] > 128 || img.data[A(px, py)] > 128);
      let mid = Math.round(yMid);
      if (!op(mid)) { let k = 1; while (k < 40 && !op(mid - k) && !op(mid + k)) k++; mid = op(mid - k) ? mid - k : mid + k; }
      if (!op(mid)) continue;
      let top = mid, bot = mid;
      const lim = fx.pedMax ? fx.pedMax * ((pyOf(last[2]) - pyOf(last[1])) / 2) : Infinity;
      while (op(top - 1) && mid - (top - 1) <= lim) top--;
      while (op(bot + 1) && bot + 1 - mid <= lim) bot++;
      yMid = (top + bot) / 2;
      // ひれの段の尾柄を体の段へ写し、ひれの段からは消す（膜と二重にしない）
      for (let py = top; py <= bot; py++) {
        const fi = (py * P.w + px) * 4, ff = ((py + P.h) * P.w + px) * 4;
        if (img.data[ff + 3] > img.data[fi + 3]) for (let ch = 0; ch < 4; ch++) img.data[fi + ch] = img.data[ff + ch];
        img.data[ff + 3] = 0;
      }
      if ((px - px0) % 6 === 0 || px === px1) add.push([xOf(px), yOf(top), yOf(bot + 1)]);
    }
    if (add.length > 1) d.stations = [...keep, ...add];
  }
  c.putImageData(img, 0, 0);
}

/**
 * 翼・扇の胸びれの種の色（2026-12 wing3）。ハナミノカサゴの扇を鰭条と透ける膜に描き直す案は、白い斑の扇に見えたので入れていない
 * ・ホウボウ（?off=wingcol）：体の赤み。板の赤い背が水の色でくすんで灰緑に見えた（実物は赤っぽい）。赤みのある画素だけ強める
 */
function wingFix(d: PlateData, cv: HTMLCanvasElement, id: string) {
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const P = d.plate;
  if (id === 'houbou' && !OFF.has('wingcol')) {
    const im = c.getImageData(0, 0, cv.width, P.h);
    const a = im.data;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] < 8) continue;
      const r = a[i], g = a[i + 1], b = a[i + 2];
      const w = Math.min(1, Math.max(0, (r - Math.max(g, b)) / 40)); // 赤みのある所だけ（白い腹・緑のひれは変えない）
      if (w <= 0) continue;
      a[i] = Math.min(255, r * (1 + 0.18 * w) + 12 * w);
      a[i + 1] = g * (1 - 0.16 * w);
      a[i + 2] = b * (1 - 0.12 * w);
    }
    c.putImageData(im, 0, 0);
  }
}

// ---------------- 色の補正（?off=tint で全部、?off=tint-<id> で種ごとに前の版）
// 板（旧モデルから焼いた写真の色）が実物と違う種、水中の色かぶりで実物の色から遠く見える種を、種で絞って直す。
// 板の画像ファイルは書き換えず、読み込んだ後の canvas（体の段・ひれの段。胸びれの段は触らない）に掛ける。
// 1 つの種に複数の操作を順に掛ける：
//   y：体の輪郭の中の高さ（腹 0〜背 1）で範囲を絞る（縁は 0.08 でぼかす。ひれの段は体の外なので背びれ＞1・腹びれ＜0）
//   band：'body'（体の段）/'fin'（ひれの段）/ 省略で両方
//   sel：色相（度）の範囲 h と最低の彩度 s・明るさ v で画素を選ぶ
//   hue（度ずらす）/ sat・val（倍率）/ to＋mix（明るさを保って指定の色に寄せる）
//   despot：周りより暗い斑点を周りの色に寄せる（amt＝寄せる割合、k＝どれだけ暗い所から効かせるか）
//   dots：小さな点を散らす（n 個、半径 r＝体高の割合、色 col、不透明度 a、y の範囲）
type TintOp = {
  band?: 'body' | 'fin';
  y?: [number, number];
  x?: [number, number]; // 吻端 0〜尾 1（s）で範囲を絞る
  sel?: { h: [number, number]; s?: number; v?: number };
  hue?: number; sat?: number; val?: number;
  to?: [number, number, number]; mix?: number;
  despot?: { amt: number; k?: number };
  dots?: { n: number; r: number; col: [number, number, number]; a: number; y: [number, number]; x?: [number, number] };
  eyeArc?: { cols: [number, number, number][]; r: number; w: number }; // 目の後ろの U 字の帯（メガネゴンベ）
};
export const TINT: Record<string, TintOp[]> = {
};

function rgb2hsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx > 0 ? d / mx : 0, mx];
}
function hsv2rgb(h: number, s: number, v: number): [number, number, number] {
  h = ((h % 360) + 360) % 360 / 60;
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  return ([[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]] as [number, number, number][])[i % 6];
}
const ramp = (x: number, lo: number, hi: number, fe = 0.08) => Math.min(1, Math.max(0, (x - lo) / fe + 0.5), Math.max(0, (hi - x) / fe + 0.5));
function hueIn(h: number, [a, b]: [number, number]) {
  // 範囲の縁は 12° でぼかす（a＞b なら 0° をまたぐ）
  const d = (x: number) => ((x % 360) + 360) % 360;
  const w = d(b - a), o = d(h - a);
  if (o <= w) return Math.min(1, o / 12 + 0.3, (w - o) / 12 + 0.3);
  return Math.max(0, 1 - Math.min(o - w, 360 - o) / 12);
}
function applyTint(d: PlateData, cv: HTMLCanvasElement, id: string) {
  const ops = TINT[id];
  if (!ops || OFF.has('tint') || OFF.has('tint-' + id)) return;
  const P = d.plate;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const H2 = Math.min(cv.height, P.h * 2), W = P.w;
  const img = c.getImageData(0, 0, W, H2);
  const px = img.data;
  const st = d.stations, xHead = st[0][0], L = xHead - st[st.length - 1][0];
  const xOfPx = (i: number) => P.left - (i / W) * (P.left - P.right);
  const yOfPx = (j: number) => P.top - (j / P.h) * (P.top - P.bottom);
  // 列ごとの体の輪郭（背 t・腹 b。GLB の座標）
  const colT = new Float32Array(W), colB = new Float32Array(W), colS = new Float32Array(W);
  for (let i = 0; i < W; i++) {
    const x = xOfPx(i);
    let k = 0;
    while (k < st.length - 2 && st[k + 1][0] > x) k++;
    const a = st[k], b = st[k + 1], f = Math.min(1, Math.max(0, (a[0] - x) / Math.max(1e-9, a[0] - b[0])));
    colT[i] = a[1] + (b[1] - a[1]) * f; colB[i] = a[2] + (b[2] - a[2]) * f; colS[i] = (xHead - x) / L;
  }
  const yFrac = (i: number, j: number) => {
    const y = yOfPx(j >= P.h ? j - P.h : j);
    return (y - colB[i]) / Math.max(1e-9, colT[i] - colB[i]);
  };
  // 周りの色（despot 用）：縮めて広げたぼかし
  let blur: Uint8ClampedArray | null = null;
  const getBlur = () => {
    if (blur) return blur;
    const sw = Math.max(4, Math.round(W / 24)), sh = Math.max(4, Math.round(H2 / 24));
    const a = document.createElement('canvas'); a.width = sw; a.height = sh;
    const ax = a.getContext('2d')!; ax.imageSmoothingEnabled = true; ax.imageSmoothingQuality = 'high';
    ax.drawImage(cv, 0, 0, W, H2, 0, 0, sw, sh);
    const bb = document.createElement('canvas'); bb.width = W; bb.height = H2;
    const bx = bb.getContext('2d', { willReadFrequently: true })!; bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high';
    bx.drawImage(a, 0, 0, sw, sh, 0, 0, W, H2);
    blur = bx.getImageData(0, 0, W, H2).data;
    return blur;
  };
  for (const op of ops) {
    if (op.dots || op.eyeArc) continue;
    const bl = op.despot ? getBlur() : null;
    for (let j = 0; j < H2; j++) {
      const fin = j >= P.h;
      if (op.band === 'body' && fin) continue;
      if (op.band === 'fin' && !fin) continue;
      for (let i = 0; i < W; i++) {
        const o = (j * W + i) * 4;
        if (px[o + 3] < 8) continue;
        let w = 1;
        if (op.y) w *= ramp(yFrac(i, j), op.y[0], op.y[1]);
        if (op.x) w *= ramp(colS[i], op.x[0], op.x[1], 0.04);
        if (w <= 0) continue;
        let r = px[o] / 255, g = px[o + 1] / 255, b = px[o + 2] / 255;
        let [h, sa, v] = rgb2hsv(r, g, b);
        if (op.sel) {
          w *= hueIn(h, op.sel.h);
          if (op.sel.s !== undefined) w *= Math.min(1, Math.max(0, (sa - op.sel.s) / 0.08 + 0.5));
          if (op.sel.v !== undefined) w *= Math.min(1, Math.max(0, (v - op.sel.v) / 0.08 + 0.5));
          if (w <= 0) continue;
        }
        let nr = r, ng = g, nb = b;
        if (bl) {
          const br = bl[o] / 255, bg = bl[o + 1] / 255, bb = bl[o + 2] / 255;
          const lc = 0.3 * r + 0.59 * g + 0.11 * b, lb = 0.3 * br + 0.59 * bg + 0.11 * bb;
          const k = op.despot!.k ?? 0.9;
          const m = Math.min(1, Math.max(0, (lb * k - lc) / Math.max(0.02, lb * 0.25))) * op.despot!.amt;
          nr += (br - nr) * m; ng += (bg - ng) * m; nb += (bb - nb) * m;
        }
        if (op.hue !== undefined || op.sat !== undefined || op.val !== undefined) {
          [h, sa, v] = rgb2hsv(nr, ng, nb);
          [nr, ng, nb] = hsv2rgb(h + (op.hue ?? 0), Math.min(1, sa * (op.sat ?? 1)), Math.min(1, v * (op.val ?? 1)));
        }
        if (op.to) {
          const lum = 0.3 * nr + 0.59 * ng + 0.11 * nb, lt = 0.3 * op.to[0] + 0.59 * op.to[1] + 0.11 * op.to[2];
          const f = lum / Math.max(1e-3, lt), m = op.mix ?? 0.5;
          nr += (Math.min(1, op.to[0] * f) - nr) * m; ng += (Math.min(1, op.to[1] * f) - ng) * m; nb += (Math.min(1, op.to[2] * f) - nb) * m;
        }
        px[o] = (r + (nr - r) * w) * 255; px[o + 1] = (g + (ng - g) * w) * 255; px[o + 2] = (b + (nb - b) * w) * 255;
      }
    }
  }
  c.putImageData(img, 0, 0);
  // 点・模様を描く（体の段の中だけ：source-atop で透明な所には描かない）
  c.save();
  c.beginPath(); c.rect(0, 0, W, P.h); c.clip();
  c.globalCompositeOperation = 'source-atop';
  let seed = 1;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const op of ops) {
    if (op.dots) {
      const D = op.dots;
      c.fillStyle = `rgba(${D.col.map((v) => Math.round(v * 255)).join(',')},${D.a})`;
      for (let n = 0; n < D.n; n++) {
        const sx = (D.x ?? [0.12, 0.85])[0] + rnd() * ((D.x ?? [0.12, 0.85])[1] - (D.x ?? [0.12, 0.85])[0]);
        const i = Math.round(((P.left - (xHead - sx * L)) / (P.left - P.right)) * W);
        if (i < 0 || i >= W) continue;
        const fy = D.y[0] + rnd() * (D.y[1] - D.y[0]);
        const y = colB[i] + fy * (colT[i] - colB[i]);
        const j = ((P.top - y) / (P.top - P.bottom)) * P.h;
        const rr = D.r * ((colT[i] - colB[i]) / (P.top - P.bottom)) * P.h * (0.7 + 0.6 * rnd());
        c.beginPath(); c.ellipse(i, j, rr * 1.15, rr, 0, 0, Math.PI * 2); c.fill();
      }
    }
    if (op.eyeArc && d.eye) {
      // 目の後ろに、目を囲む U 字（後ろへ開かず、前が開いた弧）を色の帯で重ねる
      const E = op.eyeArc;
      const ex = ((P.left - d.eye.x) / (P.left - P.right)) * W, ey = ((P.top - d.eye.y) / (P.top - P.bottom)) * P.h;
      const er = (d.eye.r / (P.top - P.bottom)) * P.h;
      E.cols.forEach((col, k) => {
        c.strokeStyle = `rgba(${col.map((v) => Math.round(v * 255)).join(',')},0.9)`;
        c.lineWidth = er * E.w;
        c.beginPath();
        // 画像の右が尾。弧は目の上から後ろを回って目の下へ（-100°〜100°、0°＝後ろ）
        c.ellipse(ex + er * 0.2, ey, er * (E.r + k * E.w), er * (E.r * 0.85 + k * E.w), 0, -1.75, 1.75);
        c.stroke();
      });
    }
  }
  c.restore();
}

/** srcfin の板：体の輪郭の外へはみ出した胸びれの絵を、ひれの段から消す（胸びれは立体で別に作るので二重になる） */
function cutPectOut(d: PlateData, cv: HTMLCanvasElement) {
  const q = d.pect?.px, P = d.plate, st = d.stations;
  if (d.pgen) return; // 作り直した胸びれは、はみ出した絵を tools/pect.py が消してある
  if (!q || q[2] < 3 || q[3] < 3) return;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const m = c.getImageData(0, P.h * 2, q[2], q[3]).data;
  const x0 = Math.max(0, q[0] - 3), y0 = Math.max(0, q[1] - 3), w = Math.min(P.w - x0, q[2] + 6), h = Math.min(P.h - y0, q[3] + 6);
  const f = c.getImageData(x0, y0 + P.h, w, h);
  const R = 3;
  for (let x = 0; x < w; x++) {
    const X = P.left + ((P.right - P.left) * (x + x0 + 0.5)) / P.w;
    let i = 0;
    while (i < st.length - 2 && st[i + 1][0] > X) i++;
    const k = Math.min(1, Math.max(0, (X - st[i][0]) / (st[i + 1][0] - st[i][0] || 1)));
    const b = ((P.top - (st[i][2] + (st[i + 1][2] - st[i][2]) * k)) / (P.top - P.bottom)) * P.h, t = ((P.top - (st[i][1] + (st[i + 1][1] - st[i][1]) * k)) / (P.top - P.bottom)) * P.h;
    for (let y = 0; y < h; y++) {
      if (y + y0 < b && y + y0 > t) continue;
      let hit = false;
      for (let dy = -R; dy <= R && !hit; dy++) for (let dx = -R; dx <= R && !hit; dx++) {
        const mx = x + x0 - q[0] + dx, my = y + y0 - q[1] + dy;
        if (mx >= 0 && my >= 0 && mx < q[2] && my < q[3] && m[(my * q[2] + mx) * 4 + 3] > 90) hit = true;
      }
      if (hit) f.data[(y * w + x) * 4 + 3] = 0;
    }
  }
  c.putImageData(f, x0, y0 + P.h);
}

/**
 * 板の透明な所へ周りの色を広げたテクスチャ（?off=bleed で前の版）。透明な画素は黒なので、縮小・補間でひれの縁が黒い点線になり、
 * 体の輪郭の外まで垂れた胸びれが「裏の体の色」として黒を拾って真っ黒になっていた。押し引き法で段ごとに埋め、アルファは変えない。
 * canvas は透明な画素の色を失うので ImageData のまま GPU へ渡す
 */
function bleedTexture(d: PlateData, cv: HTMLCanvasElement): THREE.Texture {
  const img = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, cv.width, cv.height), D = img.data, W = cv.width;
  for (const [y0, H] of [[0, d.plate.h], [d.plate.h, d.plate.h], [d.plate.h * 2, cv.height - d.plate.h * 2]]) {
    if (H < 2) continue;
    type Lv = { w: number; h: number; c: Float32Array; a: Uint8Array };
    const l0: Lv = { w: W, h: H, c: new Float32Array(W * H * 3), a: new Uint8Array(W * H) };
    let any = false;
    for (let i = 0, o = y0 * W * 4; i < W * H; i++, o += 4) if (D[o + 3] > (d.finop ? 132 : 150)) { l0.a[i] = 1; any = true; l0.c[i * 3] = D[o]; l0.c[i * 3 + 1] = D[o + 1]; l0.c[i * 3 + 2] = D[o + 2]; }
    if (!any) continue;
    const lv = [l0];
    while (lv[lv.length - 1].w > 1 || lv[lv.length - 1].h > 1) {
      const p = lv[lv.length - 1], w = (p.w + 1) >> 1, h = (p.h + 1) >> 1, n: Lv = { w, h, c: new Float32Array(w * h * 3), a: new Uint8Array(w * h) };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let k = 0, r = 0, g = 0, b = 0;
        for (let q = 0; q < 4; q++) {
          const X = x * 2 + (q & 1), Y = y * 2 + (q >> 1);
          if (X >= p.w || Y >= p.h || !p.a[Y * p.w + X]) continue;
          const o = (Y * p.w + X) * 3; r += p.c[o]; g += p.c[o + 1]; b += p.c[o + 2]; k++;
        }
        if (k) { const o = (y * w + x) * 3; n.a[y * w + x] = 1; n.c[o] = r / k; n.c[o + 1] = g / k; n.c[o + 2] = b / k; }
      }
      lv.push(n);
    }
    for (let q = lv.length - 2; q >= 0; q--) {
      const p = lv[q], u = lv[q + 1];
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        const i = y * p.w + x;
        if (p.a[i]) continue;
        const o = ((y >> 1) * u.w + (x >> 1)) * 3;
        p.c[i * 3] = u.c[o]; p.c[i * 3 + 1] = u.c[o + 1]; p.c[i * 3 + 2] = u.c[o + 2];
      }
    }
    for (let i = 0, o = y0 * W * 4; i < W * H; i++, o += 4) if (!l0.a[i]) { D[o] = l0.c[i * 3]; D[o + 1] = l0.c[i * 3 + 1]; D[o + 2] = l0.c[i * 3 + 2]; }
  }
  const t = new THREE.Texture(img as unknown as HTMLImageElement);
  t.needsUpdate = true;
  return t;
}

export async function loadSpecies(base: string, e: SpeciesEntry): Promise<SpeciesRender> {
  // 平たい魚として扱うようにした種の前の版（?off=flat-<id>。例：flat-magochi）
  if (e.flat && OFF.has('flat-' + e.id)) e = { ...e, flat: false };
  const [data, img] = await Promise.all([
    fetch(`${base}${e.id}.json`).then((r) => r.json() as Promise<PlateData>),
    new Promise<HTMLImageElement>((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = `${base}${e.id}.webp`;
    }),
  ]);
  // メガネアゴアマダイ：板が頭の写真だけなので、胴・尾・ひれを足した板に組み直す（?off=jawbody で前の版）
  const src = e.id === 'meganeagoamadai' && !OFF.has('jawbody') ? rebuildJawfish(data, img) : img;
  // 胸びれの直し（ユーザー確認：胸びれが体の模様として描かれているだけで、分離していないと平たく見える）
  const canvas = fixPectoral(data, src, e.id, !!e.flat);
  if (data.srcfin) cutPectOut(data, canvas);
  fixPlate(data, canvas, e.id);
  if (e.id === 'oarfish' && !data.srcfin && !OFF.has('oarcrest')) drawOarCrest(data, canvas);
  if (e.id === 'angler' && !data.srcfin && !OFF.has('anglerlure')) drawLure(data, canvas);
  cutFringe(data, canvas, e.id);
  if (!data.srcfin) wingFix(data, canvas, e.id);
  applyTint(data, canvas, e.id);
  // アルファを読む（ひれの膜の透明な区画を作らないため）。小さく縮めて読む
  const cw = 256, ch = Math.round((256 * canvas.height) / canvas.width);
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(canvas, 0, 0, cw, ch);
  const px = cx.getImageData(0, 0, cw, ch).data;
  const alphaAt = (u: number, v: number) => {
    const x = Math.min(cw - 1, Math.max(0, Math.floor(u * cw)));
    const y = Math.min(ch - 1, Math.max(0, Math.floor((1 - v) * ch)));
    const a = px[(y * cw + x) * 4 + 3] / 255;
    return data.finop ? Math.min(1, a / 0.6) : a; // finop：0.55 以上がひれの中
  };
  const build = buildFish(data, e.grp, alphaAt, !!e.flat, modeName(e));
  const tex = OFF.has('bleed') ? new THREE.CanvasTexture(canvas) : bleedTexture(data, canvas);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mode = modeOf(e), den = denOf(e);
  const swim = { ...{ amp: mode.amp, env: mode.env, lambda: mode.lambda, pivot: 0.3, photo: !!data.srcfin, join: !!data.rim, vert: !OFF.has('vert') && (modeName(e) === 'cet' || FLAT_VERT.has(e.id) || (!!den && !den.rock)), flap: FLAP[e.id] ? { ...FLAP[e.id], span: Math.max(-build.bounds.min.x, build.bounds.max.x) } : undefined, belly: e.flat && e.id !== 'anko' ? 0.92 : 0, flat: !!e.flat, clearFin: e.flat || modeName(e) === 'shk' ? 0.15 : 1, pectAmp: pectAmpOf(e), row: mode.row && !data.fan, med: mode.med }, skin: skinOf(e.id, e.grp), size: e.size, tri: OFF.has('tri') ? undefined : TRI[e.id] };
  if (!OFF.has('breath')) (swim as SwimParams).breath = breathOf(e, data, build);
  if (!OFF.has('mouth')) (swim as SwimParams).mouth = mouthOf(e, data, build, canvas, (swim as SwimParams).breath);
  if (SPOTTY.has(e.id) && data.eye && !OFF.has('facespot')) (swim as SwimParams).face = [1, (data.plate.left - data.eye.x - data.eye.r * 1.5) / (data.plate.left - data.plate.right)];
  const glint = NO_SCALES.has(e.id) ? 0 : 0.4;
  const { material } = fishMaterial(tex, build.length, build.zHead, swim, glint);
  let fin: SpeciesRender['fin'];
  if (FIN_CLEAR) {
    const ix = build.geometry.index!.array, kd = build.geometry.getAttribute('aKind').array, b: number[] = [], f: number[] = [];
    for (let i = 0; i < ix.length; i += 3) (kd[ix[i]] > 0.5 && kd[ix[i]] < 2.5 ? f : b).push(ix[i], ix[i + 1], ix[i + 2]);
    if (f.length) fin = { material: fishMaterial(tex, build.length, build.zHead, { ...swim, fin: true, finop: !!data.finop }, 0).material, body: new THREE.Uint32BufferAttribute(b, 1), fins: new THREE.Uint32BufferAttribute(f, 1) };
  }
  // 実物の大きさにそろえる（板は GLB の大きさ。体長は e.size m）
  return { entry: e, build, material, fin, geometry: build.geometry, scale: e.size / build.length, mode, pectAmp: pectAmpOf(e) };
}

/** えらで息をしない種（クジラ・アザラシ・海の爬虫類）と、泳いで口から水を通すマグロ型は動かさない。エイ・ヒラメは板が背なので対象外 */
const NO_GILL = new Set(['mosasaurus', 'plesiosaurus', 'ichthyosaurus', 'meganeagoamadai']);
function breathOf(e: SpeciesEntry, d: PlateData, b: FishBuild): [number, number, number, number] | undefined {
  const m = modeName(e);
  if (e.flat || !d.eye || ['cet', 'sea', 'thu', 'ray', 'rab'].includes(m) || NO_GILL.has(e.id)) return undefined;
  const s0 = (b.zHead - d.eye.x + d.eye.r * 1.2) / b.length, s1 = d.pect ? (b.zHead - d.pect.hx) / b.length - 0.012 : s0 + 0.1;
  if (!(s0 > 0.01 && s1 > s0 + 0.03 && s1 < 0.45)) return undefined;
  // 口の高さ＝吻の先の芯
  const P = b.geometry.getAttribute('position'), K = b.geometry.getAttribute('aKind');
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < P.count; i++) if (K.getX(i) < 0.5 && (b.zHead - P.getZ(i)) / b.length < 0.012) { lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
  if (hi < lo) return undefined;
  return [s0, s1, (lo + hi) / 2, m === 'shk' ? 0.05 : 0.13];
}

/** 頭に斑点・まだら・鱗の模様がある種（正面で模様が同心円に伸びる）。頭を横切る帯の種は、帯の位置が大事なので入れない */
const SPOTTY = new Set(('aonomehata kanmonhata sarasahata yukatahata chouchoukoshoudai sarasagonbe hoshigonbe obitensu nodogurobera hokutobera-fem ogurotoragisu ishigakidai kurohoshimanjuu amiaigo majiriaigo '
  + 'gomafuazarashi hokke ainame dangouo nankyokukajika hanabirautsubo moray denkinamazu amia soccerpleco coelacanth menadoensis barahata yuuzen kusafugu gengorobuna koi higedai indokaeruuo '
  + 'nekozame whaleshark piranha oyanirami hime noro lungfish').split(' '));
/** 正面の口を描き足さない種：口が下や先端の筒にある・絵の口がすでに正面へ出ている種 */
const NO_MOUTH = new Set(('elephantnose chouzame soccerpleco dangouo kumadorikaeruankou angler onidaruma lionfish kirinmino oarfish mizuuo basyou okizayori gar sanma arandaspis doryaspis nutaunagi meganeagoamadai '
  + 'monngara gomamongara hakofugu shimaumisuzume boxfish-juv sazanamifugu shimakinchaku kitamakura kusafugu harisenbon manbou namazu gigi gonzui dojou hanahige pygmyseahorse amazonkawairuka plesiosaurus ichthyosaurus '
  + 'mosasaurus seiuchi').split(' '));
/**
 * 正面の口の高さ：板の吻の近くの列から、まわりより暗い細い線（口の線）を探す。見つからなければ吻の先の芯。
 * 横から見た絵の口と、正面に描く線がつながる
 */
function mouthOf(e: SpeciesEntry, d: PlateData, b: FishBuild, cv: HTMLCanvasElement, br?: [number, number, number, number]): [number, number, number, number] | undefined {
  const m = modeName(e);
  if (e.flat || !d.eye || ['shk', 'cet', 'ray', 'rab', 'pip', 'pie', 'lea', 'mol'].includes(m) || NO_MOUTH.has(e.id)) return undefined;
  const P = b.geometry.getAttribute('position'), K = b.geometry.getAttribute('aKind'), L = b.length;
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < P.count; i++) if (K.getX(i) < 0.5 && (b.zHead - P.getZ(i)) / L < 0.012) { lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
  if (hi < lo) return undefined;
  const tip = (lo + hi) / 2, p = d.plate, X = (x: number) => Math.round(((p.left - x) / (p.left - p.right)) * p.w), Y = (y: number) => ((p.top - y) / (p.top - p.bottom)) * p.ph;
  const sEye = (b.zHead - d.eye.x) / L, x0 = X(b.zHead - 0.012 * L), x1 = Math.max(x0 + 2, X(b.zHead - Math.min(0.04, sEye * 0.45) * L));
  const y0 = Math.max(0, Math.floor(Y(tip + 0.03 * L))), y1 = Math.min(p.ph, Math.ceil(Y(tip - 0.045 * L)));
  let yM = tip, sure = 0;
  if (y1 - y0 > 6) {
    const px = cv.getContext('2d', { willReadFrequently: true })!.getImageData(x0, y0, x1 - x0, y1 - y0), W = px.width, H = px.height, r = Math.max(2, Math.round((0.008 * L * p.ph) / (p.top - p.bottom)));
    const row = new Float32Array(H), n = new Float32Array(H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4; if (px.data[o + 3] < 200) continue; row[j] += px.data[o] * 0.3 + px.data[o + 1] * 0.59 + px.data[o + 2] * 0.11; n[j]++; }
    for (let j = r; j < H - r; j++) {
      if (n[j] < W * 0.6 || n[j - r] < W * 0.6 || n[j + r] < W * 0.6) continue;
      const v = row[j] / n[j], nb = Math.min(row[j - r] / n[j - r], row[j + r] / n[j + r]), c = (nb - v) / Math.max(20, nb);
      if (c > sure) { sure = c; yM = p.top - ((j + y0) / p.ph) * (p.top - p.bottom); }
    }
    if (sure < 0.08) yM = tip;
  }
  // 口の幅：目の手前の頭の幅から。吻の長い種（チョウチョウウオなど）は先が細いので小さくなる
  const w = Math.min(b.halfWidth(Math.min(0.05, sEye * 0.5)), 0.075 * L) / L;
  if (br) br[2] = yM;
  return [yM, w * 0.78, Math.min(0.004, Math.max(0.0018, w * 0.07)), 0.85];
}

/** 上と前を向いた面の模様を、横の絵から向きごとに取る種（横からの投影だと引き伸ばされる）：[上の面に写す高さ, 左右の割合, 前後の割合, 前の面の強さ] */
const TRI: Record<string, [number, number, number, number]> = { onidaruma: [0.125, 0.55, 0.85, 1], lionfish: [0.3, 0.7, 1, 1], kirinmino: [0.38, 0.6, 1, 1] };

// ---------------- 個体の動き
// 動きの細部（2026-12-25）：?off=lively で前の版、?off=indiv で個体差なし、?off=breath でえら呼吸なし
const LIVELY = !OFF.has('lively'), INDIV = !OFF.has('indiv');
/** 底や岩をついばむ仲間（チョウチョウウオ・ニザダイ・ベラ／ブダイ・スズメダイ・カワハギ） */
const GRAZE = new Set(['CH', 'NZ', 'BE', 'SZ', 'KW']);
const HIST = 48; // 向きの履歴（約 1.6 秒）
export type Fish = {
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  speed: number;
  target: THREE.Vector3;
  phase: number; // 尾の位相
  pPhase: number; // 胸びれ
  fPhase: number; // ひれの縁
  hist: Float32Array; // yaw の履歴
  histT: Float32Array;
  head: number;
  amp: number;
  wait: number;
  beats: number; // 続けて打つ尾の回数（打つ→滑る、の泳ぎ）
  gliding: number; // 滑っている残りの秒
  yawV: number; // 向きの変わる速さ（rad/秒。急に始まったり止まったりしない）
  prevYaw: number;
  roll: number;
  breath: number; // えら呼吸の位相
  size: number; // 大きさの個体差（倍率）
  graze: number; // 底をついばんでいる残りの秒（>0）。-1＝ついばむ場所へ向かっている、0＝ふつう
  trip: number; // 今の目的地へ向かっている秒（着けない時は選び直す）
  flA: number; // 前の方の床の高さ・今いる所の床の高さ（数フレームごとに測り直す）
  flB: number;
  fear: number; // 逃げている残りの秒
  off: THREE.Vector3; // 群れの中の居場所（半径 1 の球の中）
  nb: Fish[]; // 近くの仲間（6 匹まで。ときどき選び直す）
  home?: { pos: THREE.Vector3; yaw: number }; // 穴の口（穴にすむ種）
};

export type Habitat = { center: THREE.Vector3; radius: number; floor: (x: number, z: number) => number; top: number; /** 岩から外への向き（穴の口の向き） */ face?: number; /** 岩との距離（洞窟・穴の地形） */ solid?: (x: number, y: number, z: number) => number; /** エリアの半幅 */ half?: number; /** これより深くへは行かない（ダイバーから見えない深さ） */ deep?: number };

/** ゼブラウツボの穴の出入り：[秒, 出る長さ（den.show に対する比。0＝ふだんの位置、負＝奥へ）]。この順を繰り返す */
const DEN_PEEK: [number, number][] = [[0, 0], [7, 0.02], [10.5, 0.5], [13, 0.45], [17, 0], [18.5, 0.04], [19, -0.85], [22, -0.85], [23.8, -0.45], [26, -0.45], [30, 0]];
const DEN_PEEK_T = DEN_PEEK[DEN_PEEK.length - 1][0];

export class FishGroup {
  readonly mesh: THREE.InstancedMesh;
  readonly fish: Fish[] = [];
  private iSwim: THREE.InstancedBufferAttribute;
  private iBend: THREE.InstancedBufferAttribute;
  private iVar: THREE.InstancedBufferAttribute;
  /** 近づくと逃げる相手（ダイバー）。main.ts が泳ぐモードの時だけ入れる */
  static threat: THREE.Vector3 | null = null;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private sc = new THREE.Vector3();
  private at = new THREE.Vector3();
  time = 0;
  /** 観察用：その場で泳ぐ（前へ進まない） */
  hover = false;
  /** 穴から顔を出している（swim.ts の DEN）。false で全身を出して泳ぐ */
  den: Den | undefined;
  private props: THREE.Object3D[] = [];
  private denY = 0;

  constructor(readonly sp: SpeciesRender, count: number, readonly hab: Habitat, rnd = Math.random, inDen = true) {
    const g = sp.geometry.clone();
    this.iSwim = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.iBend = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.iSwim.setUsage(THREE.DynamicDrawUsage);
    this.iBend.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iSwim', this.iSwim);
    g.setAttribute('iBend', this.iBend);
    this.iVar = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iVar', this.iVar);
    this.mesh = new THREE.InstancedMesh(g, sp.material, count);
    this.mesh.castShadow = OFF.has('fishshadow'); // 魚の影はくっきり出すぎる（ユーザー指摘）ので既定では落とさない。?off=fishshadow で前の版
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    if (sp.fin) { // ひれは同じ頂点・同じ個体の並びを使い、別の層で描く
      g.setIndex(sp.fin.body);
      const fg = new THREE.BufferGeometry();
      for (const k of Object.keys(g.attributes)) fg.setAttribute(k, g.attributes[k]);
      fg.setIndex(sp.fin.fins);
      const fm = new THREE.InstancedMesh(fg, sp.fin.material, count);
      fm.instanceMatrix = this.mesh.instanceMatrix;
      fm.receiveShadow = true;
      fm.frustumCulled = false;
      fm.layers.set(FIN_LAYER);
      this.mesh.add(fm);
    }
    const L = sp.entry.size;
    for (let i = 0; i < count; i++) {
      const p = hab.center.clone().add(new THREE.Vector3((rnd() - 0.5) * 2, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 2).multiplyScalar(Math.min(hab.radius, 1 + count * L * 0.4)));
      const yaw = rnd() * Math.PI * 2;
      const f: Fish = {
        pos: p, yaw, pitch: 0, speed: L * sp.mode.cruise, target: p.clone(), phase: rnd() * 6.28, pPhase: rnd() * 6.28, fPhase: rnd() * 6.28,
        hist: new Float32Array(HIST).fill(yaw), histT: new Float32Array(HIST), head: 0, amp: 1, wait: rnd() * 3, beats: 2 + Math.floor(rnd() * 4), gliding: 0,
        yawV: 0, prevYaw: yaw, roll: 0, breath: rnd() * 6.28, size: INDIV && inDen ? 1 + (rnd() + rnd() - 1) * 0.13 : 1, graze: 0, fear: 0, trip: 0, flA: -1e9, flB: -1e9,
        off: ballPoint(new THREE.Vector3(), rnd), nb: [],
      };
      if (INDIV && inDen) this.iVar.setXYZW(i, f.breath, (rnd() + rnd() - 1) * 0.16, (rnd() + rnd() - 1) * 0.22, 1); // 観察の 1 匹は板の色のまま
      else this.iVar.setXYZW(i, f.breath, 0, 0, 1);
      this.pickTarget(f, rnd, true);
      const md = sp.mode;
      if (md.rest || md.low || md.stay || atSurface(sp.entry)) { f.pos.copy(f.target); f.wait = (md.stay ?? 0) * rnd(); } // 底・水面の種は、はじめからその高さに
      this.fish.push(f);
    }
    const sc = SCHOOL[sp.entry.id];
    if (sc && count > 1 && !OFF.has('school')) { // はじめから群れの形で置く
      const R = this.schoolR(sc), c = this.fish[0].pos.copy(this.fish[0].target);
      const at = c.clone();
      if (sc.kind === 'hold') at.y = this.schoolY(sc, at.x, at.z);
      this.anchor.copy(at);
      this.fish.forEach((f, i) => { if (i || sc.kind !== 'pair') f.pos.copy(f.off).multiplyScalar(R).add(at); f.yaw = f.prevYaw = sc.kind === 'hold' ? UPSTREAM : this.fish[0].yaw; f.hist.fill(f.yaw); f.wait = rnd() * 5; });
    }
    const den = denOf(sp.entry);
    if (den && inDen) this.makeDens(den, rnd);
  }

  /** 群れの中心（hold は居場所、travel は今の重心） */
  readonly anchor = new THREE.Vector3();
  private frame = 0;
  private slot = new THREE.Vector3();
  /** 群れの半径：1 匹が gap 体長の間をとって詰まる大きさ */
  private schoolR(s: School) { return Math.max(0.8, 0.92 * Math.cbrt(this.fish.length)) * s.gap * this.sp.entry.size; }
  private schoolY(s: School, x: number, z: number) {
    const h = this.hab, fl = h.floor(x, z), R = this.schoolR(s);
    return Math.min(h.top - R * 0.4, fl + (s.low !== undefined ? s.low + R * 0.55 : Math.max(0.5, this.sp.entry.size * 2) + R * 0.7));
  }

  /** 観察用：穴を作って入る */
  enterDen() { const den = denOf(this.sp.entry); if (den) this.makeDens(den, Math.random); }

  private makeDens(den: Den, rnd: () => number) {
    const L = this.sp.entry.size, b = this.sp.build.bounds, h = this.hab;
    const body = Math.max(b.max.x, 0.028 * this.sp.build.length) * this.sp.scale; // 体の太さ（半分）
    // 穴の口に来る所の体の芯の高さ（板の中心からのずれ）
    const P = this.sp.geometry.getAttribute('position'), S = this.sp.geometry.getAttribute('aS'), K = this.sp.geometry.getAttribute('aKind');
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < P.count; i++) if (K.getX(i) < 0.5 && Math.abs(S.getX(i) - den.show) < 0.03) { lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
    this.denY = hi > lo ? ((lo + hi) / 2) * this.sp.scale : 0;
    this.fish.forEach((f, i) => {
      const a = rnd() * 6.28, q = i ? (den.rock ? L * 0.9 : Math.sqrt(rnd()) * Math.max(0.5, L * 4)) : 0;
      const x = h.center.x + Math.cos(a) * q, z = h.center.z + Math.sin(a) * q, fl = h.floor(x, z);
      const r = body * (den.rock ? 1.7 : 1.25), R = den.rock ? Math.max(L * 0.3, r * 3) : r * 4, up = den.rock ? R * 0.45 : 0;
      const yaw = this.hover ? 0 : den.rock ? (h.face ?? 0) + (rnd() - 0.5) * 0.8 : 0.6 + (rnd() - 0.5) * 0.5; // 砂の種は流れへ向かって同じ向き
      const p = denProp(den.rock, r, R, up, 1 + (hash(this.sp.entry.id) % 50) + i);
      p.position.set(x, fl + up, z); p.rotation.y = yaw;
      f.home = { pos: p.position.clone(), yaw };
      this.mesh.add(p); this.props.push(p);
    });
    this.setDen(true);
  }

  /** 穴に入る／出て泳ぐ */
  setDen(on: boolean) {
    const den = denOf(this.sp.entry);
    if (!den || !this.props.length) return;
    this.den = on ? den : undefined;
    for (const p of this.props) p.visible = on;
    for (const m of [this.sp.material, this.sp.fin?.material]) {
      const u = m?.userData.uniforms; if (!u) continue;
      u.uClip.value = on ? den.show + (den.rock ? 0.32 : 0.1) : 99; u.uDenFade.value = on && den.rock ? 0.3 : 0; u.uPivot.value = on ? den.show : 0.3; u.uBendV.value = on ? 1 : u.uVert.value > 0.5 ? 0 : 1;
      u.uVert.value = on && !den.rock ? 1 : 0;
      if (!on) u.uBendV.value = 1;
    }
  }

  /** 穴の魚：頭をゆっくり振り、時々引っ込む・伸び出す */
  private updateDen(den: Den, dt: number) {
    const L = this.sp.entry.size, t = this.time, s = this.sp.scale;
    this.fish.forEach((f, i) => {
      if (!f.home) return;
      const k = i * 2.4 + (hash(this.sp.entry.id) % 7), w = (a: number, b: number) => Math.sin(t * a + k) * 0.6 + Math.sin(t * b + k * 1.7) * 0.4;
      // 引っ込み：ふだんは出ていて、ときどき 1〜2 秒ですっと引く
      const pull = Math.pow(Math.max(0, Math.sin(t * 0.19 + k)), 14);
      let ext = w(0.33, 0.21) * 0.025 - pull * den.show * 0.6, look = 0, nod = 0;
      // ゼブラウツボ：休む → 身を乗り出して左右をうかがう → ゆっくり戻る → さっと奥へ → 顔を少しのぞかせて待ち、そろそろと出る
      const peek = this.sp.entry.id === 'zebrautsubo';
      if (peek) {
        const c = (t + k * 3) % DEN_PEEK_T;
        let j = 1;
        while (j < DEN_PEEK.length - 1 && c > DEN_PEEK[j][0]) j++;
        const [t0, a0] = DEN_PEEK[j - 1], [t1, a1] = DEN_PEEK[j], q = THREE.MathUtils.smootherstep(c, t0, t1);
        ext = (a0 + (a1 - a0) * q) * den.show + Math.sin(t * 0.8 + k) * 0.006;
        look = THREE.MathUtils.smoothstep(ext, 0, den.show * 0.3) * Math.sin(t * 1.1 + k); // 乗り出している間は首を振る
        nod = Math.sin(t * 3.6 + k) * 0.022; // えら呼吸に合わせて頭が小さく上下する
        for (const m of [this.sp.material, this.sp.fin?.material]) {
          const u = m?.userData.uniforms; if (u) { u.uClip.value = den.show + 0.32 + ext; u.uPivot.value = den.show + ext; }
        }
      }
      const out = ext * L;
      if (den.rock) this.iBend.setXYZW(i, w(0.45, 0.27) * (peek ? 0.3 : 0.55) + look * 0.6, w(0.4, 0.31) * 0.12 + look * 0.15, 0, 0);
      else this.iBend.setXYZW(i, -1.7 * (den.pitch / 1.42) ** 5 - w(0.9, 0.5) * 0.2, -0.25 - w(0.8, 0.6) * 0.12, 0.0, 0); // 流れてくる餌へ頭を向けて、体を鉤形に曲げる
      f.phase += dt * 1.6; f.pPhase += dt * 4; f.fPhase += dt * 3;
      this.breathe(i, f, dt, 0);
      this.iSwim.setXYZW(i, f.phase, den.rock ? 0.12 : 0.18, f.pPhase, f.fPhase);
      f.yaw = f.home.yaw + w(0.23, 0.37) * 0.08 + look * 0.22;
      this.e.set(-(den.pitch + w(0.29, 0.17) * 0.05 + nod), f.yaw, 0); this.q.setFromEuler(this.e);
      // uPivot（＝show）の所が穴の口に来るように置く
      const off = new THREE.Vector3(0, -this.denY, out - (this.sp.build.zHead - den.show * this.sp.build.length) * s).applyQuaternion(this.q);
      f.pos.copy(f.home.pos).add(off);
      this.sc.set(s, s, s); this.m.compose(f.pos, this.q, this.sc); this.mesh.setMatrixAt(i, this.m);
    });
    this.iVar.needsUpdate = true; this.iBend.needsUpdate = true; this.iSwim.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** 底に座った時の、体の中心の高さ */
  private get restH() { return Math.max(0.006, -this.sp.build.bounds.min.y * this.sp.scale * 0.92); }

  /** えら呼吸を進める。大きい魚ほどゆっくり、逃げた後・速く泳ぐ時は速く。速く泳ぐ間は口を開けたまま水を通すので動きは小さい */
  private breathe(i: number, f: Fish, dt: number, rel: number) {
    const L = this.sp.entry.size;
    f.breath += dt * 6.283 * Math.min(2, 1.05 * Math.pow(0.25 / L, 0.25)) * (1 + (f.fear > 0 ? 0.8 : 0) + 0.3 * Math.min(rel, 1.5));
    this.iVar.setX(i, f.breath); this.iVar.setW(i, 1 - 0.7 * smooth(1.2, 2.4, rel));
  }

  /** 片付け（エリアを変えた時） */
  dispose() {
    this.mesh.geometry.dispose(); this.mesh.dispose();
    for (const c of this.mesh.children) if (c instanceof THREE.InstancedMesh) { c.geometry.dispose(); c.dispose(); }
  }

  /** 目的地を選ぶ。陸や岩の中は選び直す */
  private pickTarget(f: Fish, rnd = Math.random, first = false) {
    f.trip = 0;
    const h = this.hab, L = this.sp.entry.size, m = (h.half ?? 1e9) * 0.95;
    for (let k = 0; k < 8; k++) {
      this.pickOnce(f, rnd, first);
      const t = f.target;
      if (Math.abs(t.x) < m && Math.abs(t.z) < m && h.floor(t.x, t.z) + this.restH * 0.5 < Math.min(t.y, h.top) + 0.01 && (!h.solid || this.sp.mode.rest || h.solid(t.x, t.y, t.z) > Math.min(0.5, L * 0.3))) return;
    }
    if (!first) f.target.copy(h.center);
  }

  private pickOnce(f: Fish, rnd: () => number, first: boolean) {
    const h = this.hab;
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * h.radius;
    let x = h.center.x + Math.cos(a) * r, z = h.center.z + Math.sin(a) * r;
    const mode = this.sp.mode, L = this.sp.entry.size;
    if (mode.stay && !first) { // じっとする種は、近くへ短く移るだけ（遠くまで泳ぎ続けない）
      const d = L * (mode.stay > 20 ? 0.8 + rnd() : 2 + rnd() * 5), nx = f.pos.x + Math.cos(a) * d, nz = f.pos.z + Math.sin(a) * d;
      if (Math.hypot(nx - h.center.x, nz - h.center.z) < h.radius) { x = nx; z = nz; }
    }
    const fl = h.floor(x, z);
    const y = mode.rest ? fl + this.restH : mode.low ? Math.min(h.top, fl + Math.max(this.restH * 1.6, L * (0.3 + rnd() * 0.8))) : atSurface(this.sp.entry) ? h.top + 1 - L * 0.4 - rnd() * 0.4 : Math.min(h.top, Math.max(fl + 0.6, h.deep ?? -1e9, h.center.y + (rnd() - 0.5) * 3));
    f.target.set(x, y, z);
    const sch = SCHOOL[this.sp.entry.id];
    if (sch?.kind === 'travel' && sch.low !== undefined) f.target.y = Math.min(h.top, this.schoolY(sch, x, z));
    // ベラ・チョウチョウウオ・スズメダイ・カワハギなど：半分ほどは底へ下りて、頭を下げてついばむ
    f.graze = 0;
    if (LIVELY && !first && GRAZE.has(this.sp.entry.grp) && (!sch || sch.kind === 'pair') && !atSurface(this.sp.entry) && !mode.rest && !mode.stay && tiltOf(this.sp.entry) === 0 && L < 0.8 && h.center.y - fl < 5 && rnd() < 0.6) {
      f.target.y = Math.min(h.top, fl + L * 0.55 + 0.02); f.graze = -1;
    }
  }

  private frameN = 0;
  update(dt: number) {
    this.time += dt; this.frameN++;
    if (this.den) { this.updateDen(this.den, dt); return; }
    const sp = this.sp, L = sp.entry.size, mode = sp.mode;
    const n = this.fish.length, h = this.hab;
    const sch = !OFF.has('school') && n > 1 && !this.hover && !mode.rest ? SCHOOL[sp.entry.id] : undefined;
    const school = OFF.has('school') && SCHOOL[sp.entry.id] ? 1 : 0;
    if (sch) this.schoolStep(sch, dt);
    // 群れの中心と向き
    let cx = 0, cy = 0, cz = 0, hx = 0, hz = 0;
    if (school) for (const f of this.fish) { cx += f.pos.x; cy += f.pos.y; cz += f.pos.z; hx += Math.sin(f.yaw); hz += Math.cos(f.yaw); }
    cx /= n; cy /= n; cz /= n;
    const lead = this.fish[0];
    for (let i = 0; i < n; i++) {
      const f = this.fish[i];
      let desiredYaw = f.yaw, desiredPitch = 0, desiredSpeed = L * Math.max(0.15, mode.cruise), peck = 0;
      if (LIVELY && !mode.stay) desiredSpeed *= 1 + 0.28 * Math.sin(this.time * 0.41 + i * 1.9) * Math.sin(this.time * 0.23 + i * 0.7); // 速さは一定でなく、ゆるやかに変わる
      if (this.hover) {
        desiredSpeed = f.speed; // 速さは観察の画面が決める
      } else {
        let tx = f.target.x, ty = f.target.y, tz = f.target.z;
        if (school && i > 0) {
          // 群れ：先頭の目標へ向かいつつ、中心に寄り、仲間と向きをそろえ、近すぎる仲間から離れる
          tx = lead.target.x * 0.5 + cx * 0.5 + Math.sin(i * 2.4) * L * 3;
          ty = lead.target.y * 0.5 + cy * 0.5 + Math.cos(i * 1.7) * L * 1.5;
          tz = lead.target.z * 0.5 + cz * 0.5 + Math.cos(i * 2.4) * L * 3;
        }
        if (sch?.kind === 'pair' && i > 0) {
          // 連れ：前の魚の斜め後ろへ。追いついたら向きと速さを合わせる
          const back = L * 0.7, side = L * sch.gap * (i % 2 ? 1 : -1), a = lead.yaw;
          tx = lead.pos.x - Math.sin(a) * back + Math.cos(a) * side; tz = lead.pos.z - Math.cos(a) * back - Math.sin(a) * side; ty = lead.pos.y + Math.sin(this.time * 0.5) * L * 0.3;
        }
        const dx = tx - f.pos.x, dy = ty - f.pos.y, dz = tz - f.pos.z;
        const dist = Math.hypot(dx, dz);
        const mate = sch?.kind === 'pair' && i > 0;
        if (sch && sch.kind !== 'pair') {
          desiredSpeed = this.want.speed[i];
        } else if (mate) {
          desiredSpeed = Math.min(L * 3, lead.speed * (dist < L ? 1 : 1.1) + Math.max(0, dist - L * 0.5) * 0.9);
          if (lead.graze > 0 && f.graze <= 0 && dist < L * 1.5) { f.graze = lead.graze; f.target.y = this.hab.floor(f.pos.x, f.pos.z) + L * 0.55 + 0.02; }
          else if (f.graze > 0) f.graze -= dt;
          f.wait = lead.wait;
        } else if (mode.stay) {
          // 底の魚・その場に浮く魚：じっとして、ときどき短く移る
          f.wait -= dt;
          if (f.wait > 0) desiredSpeed = 0;
          else if (dist < L * 0.6) { f.wait = mode.stay * (0.4 + Math.random() * 1.2); this.pickTarget(f); }
          else desiredSpeed = L * (mode.cruise > 0 ? mode.cruise * 1.5 : 1.2);
        } else if (f.graze > 0) {
          f.graze -= dt;
          if (f.graze <= 0) this.pickTarget(f);
        } else if (dist < Math.max(L * 2, f.graze < 0 ? 0.15 : 0.4) && (!school || i === 0)) {
          if (f.graze < 0) f.graze = 2.5 + Math.random() * 4; else this.pickTarget(f);
        }
        if (h.solid || h.half) { f.trip += dt; if (f.trip > 40 && (!sch || i === 0) && !mode.stay && f.graze <= 0) this.pickTarget(f); }
        const grazing = f.graze > 0;
        desiredYaw = sch && sch.kind !== 'pair' ? this.want.yaw[i] : mate && !grazing && dist < L * 0.6 ? lead.yaw : (mode.stay && f.wait > 0 && !mate) || grazing ? f.yaw : Math.atan2(dx, dz);
        if (school) {
          const ay = Math.atan2(hx, hz);
          desiredYaw = angLerp(desiredYaw, ay, 0.35);
          for (let k = Math.max(0, i - 3); k < Math.min(n, i + 4); k++) {
            if (k === i) continue;
            const o = this.fish[k];
            const ex = f.pos.x - o.pos.x, ez = f.pos.z - o.pos.z;
            const d2 = ex * ex + ez * ez;
            if (d2 < L * L * 1.2 && d2 > 1e-6) desiredYaw = angLerp(desiredYaw, Math.atan2(ex, ez), 0.25);
          }
        }
        desiredPitch = Math.max(-0.5, Math.min(0.5, Math.atan2(dy, Math.max(0.1, dist)) * 0.8));
        if (sch && sch.kind !== 'pair') desiredPitch = this.want.pitch[i];
        // 底と水面を避ける
        if (f.flB < -1e8 || (this.frameN + i) % (L < 0.6 ? 4 : 8) === 0) {
          f.flA = h.floor(f.pos.x + Math.sin(f.yaw) * L * 2, f.pos.z + Math.cos(f.yaw) * L * 2);
          f.flB = h.floor(f.pos.x, f.pos.z);
        }
        const fl = h.solid && !mode.rest ? -1e9 : f.flA; // 岩の距離がある地形は、下の押し戻しで避ける（庇の下では床の高さが頭の上になる）
        if (f.pos.y < fl + (mode.low ? this.restH * 1.2 : L * 0.6) && !mode.rest) desiredPitch = 0.4;
        if (mode.stay && f.wait > 0 && !sch) desiredPitch = 0;
        if (f.pos.y > this.hab.top) desiredPitch = -0.3;
        if (grazing) {
          // 頭を下げてその場にとどまり、2〜3 回つついては休む
          desiredSpeed = 0; desiredPitch = -0.75;
          f.pos.y += (f.target.y - f.pos.y) * Math.min(1, dt * 1.2);
          peck = Math.pow(Math.max(0, Math.sin(this.time * 7 + i * 2.1)), 4) * (Math.sin(this.time * 1.3 + i) > -0.2 ? 1 : 0);
        }
        // ダイバーが近づきすぎると、身をひるがえして逃げる（大きい魚・待ち伏せの種は動じない）
        const th = FishGroup.threat;
        if (f.fear > 0) f.fear -= dt;
        if (LIVELY && th && L < 0.6 && !(mode.stay && mode.stay > 20)) {
          const ex = f.pos.x - th.x, ez = f.pos.z - th.z, d = Math.hypot(ex, f.pos.y - th.y, ez);
          if (d < (mode.rest ? 0.45 : sch && sch.kind !== 'pair' ? Math.min(1.6, 0.8 + L * 2) : 0.75) && f.fear <= 0) { f.fear = 0.9 + Math.random() * 0.5; f.graze = 0; f.wait = 0; }
          if (f.fear > 0) { desiredYaw = Math.atan2(ex, ez) + Math.sin(i * 5.3) * 0.5; desiredSpeed = L * 5; desiredPitch = Math.max(desiredPitch, 0); if (d > 2.5) f.fear = 0; }
        }
      }
      // 向きはなめらかに（旋回の速さは体長あたりで決める：小さい魚ほど速く曲がれる）
      const turnRate = ((mode.rest ? 4 : 2.2) / Math.max(0.6, Math.sqrt(L / 0.15))) * (f.fear > 0 ? 4 : 1);
      const dyaw = wrap(desiredYaw - f.yaw);
      let step = Math.max(-turnRate * dt, Math.min(turnRate * dt, dyaw));
      if (LIVELY && !this.hover) {
        // 向きの変わる速さにも勢いを持たせる：ゆるく曲がり始め、向き終わる前にゆるむ
        const want = Math.max(-turnRate, Math.min(turnRate, dyaw * (f.fear > 0 ? 12 : 2.5)));
        f.yawV += (want - f.yawV) * Math.min(1, dt * (f.fear > 0 ? 20 : 5));
        step = f.yawV * dt;
      }
      f.yaw = wrap(f.yaw + step);
      const rate = wrap(f.yaw - f.prevYaw) / Math.max(1e-4, dt); // 観察の「曲がる」は外から向きを変えるので、実際の変化から測る
      f.prevYaw = f.yaw;
      if (LIVELY) {
        // 旋回の内側へ体を傾ける。速く泳ぐ種（サメ・マグロ・アジ）ほど深く、胸びれで漕ぐ種・底の種は浅い
        const k = mode.rest || tiltOf(sp.entry) !== 0 ? 0 : mode.row || mode.med ? 0.12 : 0.32;
        const roll = Math.max(-0.5, Math.min(0.5, -rate * k * Math.min(1.4, 0.4 + f.speed / L))) + (mode.rest ? 0 : Math.sin(this.time * 0.9 + i * 2.7) * 0.025);
        f.roll += (roll - f.roll) * Math.min(1, dt * 4);
      }
      f.pitch += (desiredPitch - f.pitch) * Math.min(1, dt * 1.5);
      f.speed += (desiredSpeed - f.speed) * Math.min(1, dt * (f.fear > 0 ? 9 : f.graze > 0 ? 3 : desiredSpeed > f.speed ? 1.6 : 0.8));
      if (!this.hover) {
        const cp = Math.cos(f.pitch);
        // 浮かぶ群れ：流れに逆らって泳いだ分だけ流されるので、その場にとどまる（居場所へは少しずつ寄る）
        if (sch?.kind === 'hold' && f.fear <= 0 && this.want.slip[i]) {
          this.slot.copy(f.off).multiplyScalar(this.schoolR(sch)).add(this.anchor).sub(f.pos).multiplyScalar(0.9).clampLength(0, L * 0.7);
          f.pos.addScaledVector(this.slot, dt);
        } else {
        f.pos.x += Math.sin(f.yaw) * cp * f.speed * dt;
        f.pos.z += Math.cos(f.yaw) * cp * f.speed * dt;
        f.pos.y += Math.sin(f.pitch) * f.speed * dt;
        }
        if (LIVELY && !mode.rest && f.pos.y > -14) {
          // 浅い所は波のうねりで、近くの魚がそろって行き来する（深いほど小さい）
          const sw = Math.cos(this.time * 1.15 + f.pos.x * 0.12) * 0.075 * Math.exp(f.pos.y / 7) * dt;
          f.pos.x += sw; f.pos.z += sw * 0.45;
        }
        if (LIVELY && !mode.rest && !h.solid) { // 底や岩にめり込まない（斜面・岩へ向かって泳いだ時）
          const g = f.flB + this.restH;
          if (f.pos.y < g) f.pos.y = f.pos.y < g - 0.3 ? f.pos.y + (g - f.pos.y) * Math.min(1, dt * 8) : g;
        }
        if (h.solid && !mode.rest && (i + this.frameN) % (L < 0.6 ? 6 : 4) === 0) {
          // 洞窟・穴の岩に当たらない：近づいたら外向きへ押し戻す
          const p = f.pos, mg = Math.min(1.5, 0.06 + L * 0.3), d = h.solid(p.x, p.y, p.z);
          if (d < mg) {
            const e = 0.07, S = h.solid, gx = S(p.x + e, p.y, p.z) - S(p.x - e, p.y, p.z), gy = S(p.x, p.y + e, p.z) - S(p.x, p.y - e, p.z), gz = S(p.x, p.y, p.z + e) - S(p.x, p.y, p.z - e);
            const l = Math.max(1e-6, Math.hypot(gx, gy, gz)), k = (Math.min(0.3, mg - d) * Math.min(1, dt * 36)) / l;
            p.x += gx * k; p.y += gy * k; p.z += gz * k; f.trip += dt * 4;
          }
        }
        if (mode.rest) { // 底に座る：床の高さへ下りる
          const g = f.flB + this.restH + (f.speed > L * 0.3 ? L * 0.15 : 0);
          f.pos.y += (g - f.pos.y) * Math.min(1, dt * 3);
        } else if (mode.stay && f.wait > 0) f.pos.y += Math.sin(this.time * 0.8 + i) * L * 0.02 * dt; // 浮いている間のわずかな上下
      }
      // 尾の振り（Bainbridge 1958：U/L ≒ 0.75 f − 1 → f ≒ (U/L + 1) / 0.75）。大きい魚ほど筋肉の収縮が遅く、
      // 同じ U/L でも打つ回数は少ない（Wardle 1975）。曲がる時は強く速く打つ
      const rel = f.speed / L;
      const turning = Math.min(4, Math.abs(LIVELY ? rate : step / Math.max(1e-4, dt)));
      const sizeK = Math.max(0.45, Math.min(1.3, Math.pow(0.25 / L, 0.2)));
      let freq = ((Math.min(rel, 4) + 1) / 0.75) * sizeK * 0.8 + 0.8 * turning;
      // 振れ幅は速さによらずほぼ一定（尾で全幅 0.2L）。ほとんど止まっている時だけ小さい
      let ampT = Math.min(1.3, 0.35 + 1.3 * Math.min(rel, 0.5) + 0.4 * turning);
      if (mode.stay && rel < 0.2) ampT = Math.min(ampT, (mode.rest ? 0.015 : 0.1) + 0.4 * turning + rel); // 座っている・浮いている間は尾を振らない
      if (mode.row && turning < 0.3) ampT *= 0.5 + 0.5 * smooth(0.6, 1.2, rel); // 胸びれで漕いでいる間、体はほぼまっすぐ
      if (mode.burst) ampT *= 1 + mode.burst * smooth(1, 2, rel); // 速い時は尾も使う
      // 打つ→滑る（Weihs 1974、Videler & Weihs 1982）：数回打ったら、体をまっすぐにして少し滑る（真っすぐ進む時だけ）
      if (mode.glide > 0 && !this.hover && turning < 0.3 && rel > 0.2) {
        if (f.gliding > 0) {
          f.gliding -= dt;
          ampT = 0.04; freq *= 0.3;
          f.speed *= 1 - dt * 0.12; // 滑る間は少しずつ遅くなる
        } else if (f.beats <= 0) {
          f.gliding = (0.4 + Math.random() * 0.9) * mode.glide / 0.3;
          f.beats = 2 + Math.floor(Math.random() * 4);
        }
      } else f.gliding = 0;
      const ph0 = f.phase;
      f.phase += dt * freq * Math.PI * 2;
      if (Math.floor(f.phase / (Math.PI * 2)) > Math.floor(ph0 / (Math.PI * 2)) && f.gliding <= 0) f.beats--;
      f.amp += (ampT - f.amp) * Math.min(1, dt * 4);
      // 胸びれで泳がない種は、ゆっくり揺らす程度（pectstill）
      // 漕ぐ種は速いほど忙しく打ち、尾に切り替わる速さ（2 体長/秒）では体に寄せて休める
      f.pPhase += dt * Math.PI * 2 * (mode.row ? (1.1 + 1.5 * Math.min(rel, 1.5)) * sizeK * (1 - 0.6 * smooth(1.6, 2.2, rel)) : (0.8 + mode.fins * 1.6 * (rel < 0.4 ? 1 : 0.5)) * (this.sp.pectAmp < 1 ? 0.45 : 1));
      f.fPhase += dt * Math.PI * 2 * (mode.med ? mode.med[3] * (0.6 + 0.8 * Math.min(rel, 1.5)) * (mode.rest ? 1 : Math.min(1.2, sizeK * 1.2)) : 1.0 + mode.fins * 1.2);
      // 向きの履歴
      f.head = (f.head + 1) % HIST;
      f.hist[f.head] = f.yaw;
      f.histT[f.head] = this.time;
      // 体の各節の遅れ：その節が今いる場所を頭が通った時刻 = s × 体長 / 速さ
      const v = Math.max(f.speed, L * 0.25);
      const b = [0, 1 / 3, 2 / 3, 1].map((s) => {
        const tau = (s * L) / v;
        return Math.max(-1.1, Math.min(1.1, wrap(this.yawAt(f, this.time - tau) - f.yaw)));
      });
      // 節の向き θ は「頭が通った時の向き − 今の向き」（Y 軸まわり。yaw が増える向き＝体の +X 側）
      this.iBend.setXYZW(i, b[0], b[1], b[2], b[3]);
      this.iSwim.setXYZW(i, f.phase, f.amp, f.pPhase, f.fPhase);
      this.breathe(i, f, dt, rel);
      this.e.set(-(f.pitch + tiltOf(sp.entry)), f.yaw, f.roll);
      this.q.setFromEuler(this.e);
      const s = sp.scale * f.size;
      this.sc.set(s, s, s);
      if (peck > 0) this.at.set(0, 0, peck * L * 0.09).applyQuaternion(this.q).add(f.pos); else this.at.copy(f.pos);
      this.m.compose(this.at, this.q, this.sc);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.iVar.needsUpdate = true;
    this.iBend.needsUpdate = true;
    this.iSwim.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** 群れの 1 匹ずつの、行きたい向き・傾き・速さ（schoolStep が決める） */
  private want = { yaw: [] as number[], pitch: [] as number[], speed: [] as number[], slip: [] as boolean[] };

  private schoolStep(s: School, dt: number) {
    const fish = this.fish, n = fish.length, L = this.sp.entry.size, W = this.want, D = s.gap * L, R = this.schoolR(s), c = this.anchor, t = this.time;
    const cruise = L * Math.max(0.5, this.sp.mode.cruise);
    this.frame++;
    if (s.kind === 'pair') return;
    // 近くの仲間を選び直す（1 回に 1/8 ずつ）。おびえは仲間へ少し弱まって伝わる＝波のように広がる
    for (let i = this.frame % 8; i < n; i += 8) {
      const f = fish[i], d: [number, Fish][] = [];
      for (const o of fish) if (o !== f) {
        const q = f.pos.distanceToSquared(o.pos);
        if (d.length < 6 || q < d[d.length - 1][0]) { let k = d.length; while (k > 0 && d[k - 1][0] > q) k--; d.splice(k, 0, [q, o]); if (d.length > 6) d.pop(); }
      }
      f.nb = d.map((q) => q[1]);
      if (f.fear <= 0 && L < 0.6) { let m = 0; for (const o of f.nb) if (o.fear > m) m = o.fear; if (m > 0.45) f.fear = m - 0.22; }
    }
    if (s.kind === 'hold') {
      for (let i = 0; i < n; i++) {
        const f = fish[i];
        f.wait -= dt;
        if (f.wait <= 0) { // 居場所を少しずつ変える（流れてきた餌をつつきに出る）
          f.wait = (s.gap > 2 ? 1.2 : 5) + Math.random() * (s.gap > 2 ? 4 : 9);
          ballPoint(this.slot, Math.random); const a = s.gap > 2 ? 0.35 : 0.15; f.off.lerp(this.slot, a).multiplyScalar(1 / Math.sqrt((1 - a) ** 2 + a * a)).clampLength(0, 1); // 混ぜて縮んだ分を戻す（中心に固まらない）
        }
        this.slot.copy(f.off).multiplyScalar(R).add(c);
        const x = this.slot.x - f.pos.x, y = this.slot.y - f.pos.y, z = this.slot.z - f.pos.z, d = Math.hypot(x, z);
        const far = d > (W.slip[i] ? L * 4 : L * 1.2) + D * 0.3;
        W.slip[i] = !far;
        const flow = UPSTREAM + Math.sin(t * 0.13 + c.x) * 0.25 + Math.sin(i * 7.3 + t * 0.31) * (s.gap > 2 ? 0.45 : 0.2);
        // 前や横へ出る時は、行く方へ少し頭を向ける。下がる時は向きを変えずに流される
        const lean = Math.min(1, d / (L * 1.5)) * Math.max(0, Math.cos(wrap(Math.atan2(x, z) - flow)) + 0.35);
        W.yaw[i] = far ? Math.atan2(x, z) : angLerp(flow, Math.atan2(x, z), Math.min(0.7, lean * 0.6));
        W.pitch[i] = Math.max(-0.45, Math.min(0.45, far ? Math.atan2(y, Math.max(0.1, d)) : (y / (L * 2)) * 0.35 + Math.sin(i * 3.1 + t * 0.4) * 0.06));
        W.speed[i] = far ? Math.min(L * 2.2, d * 0.7 + L * 0.5) : L * (0.45 + 0.9 * lean);
      }
      return;
    }
    // travel
    c.set(0, 0, 0); let hx = 0, hz = 0;
    for (const f of fish) { c.add(f.pos); hx += Math.sin(f.yaw); hz += Math.cos(f.yaw); }
    c.divideScalar(n); const hl = Math.max(1e-3, Math.hypot(hx, hz)); hx /= hl; hz /= hl;
    const g = fish[0].target;
    if (Math.hypot(g.x - c.x, g.z - c.z) < Math.max(R, L * 2, 0.5)) {
      for (let k = 0; k < 6; k++) { this.pickTarget(fish[0]); if (Math.hypot(g.x - c.x, g.z - c.z) > this.hab.radius * 0.6 && (g.x - c.x) * hx + (g.z - c.z) * hz > 0) break; } // なるべく前の方へ（急に引き返さない）
    }
    const gd = Math.max(1e-3, g.distanceTo(c)), gx = (g.x - c.x) / gd, gy = (g.y - c.y) / gd, gz = (g.z - c.z) / gd;
    for (let i = 0; i < n; i++) {
      const f = fish[i], px = f.pos.x - c.x, py = f.pos.y - c.y, pz = f.pos.z - c.z;
      const along = (px * hx + pz * hz) / R, front = Math.min(1, Math.max(0, 0.4 + along * 0.6));
      // 行き先を知っているのは主に前の魚。後ろは隣の仲間に合わせるので、曲がり始めが後ろへ伝わる
      let vx = gx * (0.15 + 0.75 * front), vy = gy * (0.2 + 0.5 * front), vz = gz * (0.15 + 0.75 * front), brake = 0;
      const m = f.nb.length || 1;
      for (const o of f.nb) {
        const ex = f.pos.x - o.pos.x, ey = f.pos.y - o.pos.y, ez = f.pos.z - o.pos.z, d = Math.max(1e-3, Math.hypot(ex, ey * 1.5, ez)); // 上下は詰まって並ぶ
        const near = Math.max(0, 1 - d / D), k = near * near * 5 - Math.min(0.35, Math.max(0, d / D - 1.2) * 0.3);
        vx += (Math.sin(o.yaw) * 1.1 + (ex / d) * k) / m; vy += (Math.sin(o.pitch) * 0.8 + (ey / d) * k * 1.4) / m; vz += (Math.cos(o.yaw) * 1.1 + (ez / d) * k) / m;
        if (near > 0.3 && ex * hx + ez * hz < 0) brake = Math.max(brake, near);
      }
      // はぐれた魚は群れへ戻る（進む方へは長め、横と上下は短め）
      const side = Math.abs(px * hz - pz * hx) / R, out = Math.max(0, Math.hypot(along / 2.1, side, py / (R * 0.45)) - 0.8), pl = Math.max(1e-3, Math.hypot(px, py, pz));
      const pull = Math.min(2.2, out * 1.3);
      vx -= (px / pl) * pull; vy -= (py / pl) * pull; vz -= (pz / pl) * pull;
      W.yaw[i] = Math.atan2(vx, vz) + Math.sin(t * 0.7 + i * 2.3) * 0.05;
      W.pitch[i] = Math.max(-0.45, Math.min(0.45, Math.atan2(vy, Math.max(0.2, Math.hypot(vx, vz)))));
      W.speed[i] = cruise * Math.min(2.2, Math.max(0.45, 1 - along * 0.16 + out * 0.5 - brake * 0.4)) * (1 + 0.1 * Math.sin(t * 0.6 + i * 1.9));
    }
  }

  private yawAt(f: Fish, t: number): number {
    for (let k = 0; k < HIST; k++) {
      const i = (f.head - k + HIST) % HIST;
      if (f.histT[i] <= t) return f.hist[i];
    }
    return f.hist[(f.head + 1) % HIST];
  }
}

/** 半径 1 の球の中の点（上下は平たく） */
function ballPoint(v: THREE.Vector3, rnd: () => number) {
  const a = rnd() * 6.283, u = rnd() * 2 - 1, r = Math.cbrt(rnd()), q = Math.sqrt(1 - u * u) * r;
  return v.set(Math.cos(a) * q, u * r * 0.6, Math.sin(a) * q);
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(s: string) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function angLerp(a: number, b: number, t: number) {
  return a + wrap(b - a) * t;
}
/** 群れる種の一覧（lab の「群れ」メニュー） */
export function schoolList() { return Object.entries(SCHOOL).map(([id, s]) => ({ id, ...s })); }
export function schoolSize(id: string) {
  return denOf({ id, grp: '' })?.n ?? SCHOOL[id]?.n ?? 1;
}
