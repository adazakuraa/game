// 種ごとの読み込み（板と形のデータ → 体のジオメトリと材質）と、個体の動き。
// 動き：個体はなめらかに向きを変えながら住みかの近くを泳ぐ。向きの履歴から、体の各節の「遅れた向き」を出して
// シェーダへ渡す（iBend）。泳ぐ速さで尾を振る回数と振幅を変える（速いほど速く大きく。体長あたりの速さで決める）。
import * as THREE from 'three';
import { buildFish, type FishBuild, type PlateData } from './body';
import { FIN_FRINGE, PLATE_FIX, fringeAt } from './shapes';
import { OFF } from '../flags';
import { fishMaterial, type SwimParams } from './fishMaterial';

export type SpeciesEntry = { id: string; name: string; grp: string; size: number; depth: [number, number]; fam?: string; flat?: boolean };

/** 泳ぎ方（体のどこが波打つか）。論文の分類（ウナギ型・アジ型・ベラ型・ハコフグ型など）を、ゲームの数値にしたもの */
type Mode = { env: [number, number, number]; lambda: number; amp: number; cruise: number; school: number; fins: number; glide: number };
// 数値の出どころ（体長 L あたり。A は尾の振れ幅の半分）：
// ・振れ幅の包絡線 A(x)/L = c0 + c1·x + c2·x²：シロイトダラ・サバ（アジ型）は 0.02 − 0.08x + 0.16x²
//   （Videler & Hess 1984）。頭が少し振れ（反動）、0.25L 付近が最も小さく、尾で 0.1L。尾の振れ幅（全幅）≒ 0.2L は
//   速さによらずほぼ一定（Bainbridge 1958）。
// ・波長 λ/L：ウナギ 0.6〜0.7、マス 0.9〜1.0（亜アジ型）、アジ・サバ 1.0〜1.1、マグロ 1.2 以上（Webb 1975、Videler 1993）。
// ・ベラ型：遅い時は体を曲げず胸びれで漕ぐ。速くなると尾も使う（Webb 1973、Drucker & Lauder 2000）。
// ・ハコフグ型：体は箱のまま、尾びれと背・しりびれだけ（Hove ほか 2001）。
const MODE: Record<string, Mode> = {
  sub: { env: [0.03, -0.1, 0.17], lambda: 0.95, amp: 1.0, cruise: 0.7, school: 0, fins: 0.5, glide: 0.35 }, // 亜アジ型（多くの魚）
  car: { env: [0.02, -0.08, 0.16], lambda: 1.05, amp: 1.0, cruise: 1.1, school: 0.6, fins: 0.3, glide: 0.25 }, // アジ型（アジ・サバ・イワシ）
  lab: { env: [0.005, -0.02, 0.06], lambda: 1.2, amp: 1.0, cruise: 0.45, school: 0, fins: 1.0, glide: 0 }, // ベラ型・チョウチョウウオ（胸びれで進む）
  bal: { env: [0.0, -0.01, 0.04], lambda: 1.4, amp: 1.0, cruise: 0.35, school: 0, fins: 1.0, glide: 0 }, // モンガラ（背・しりびれで進む）
  ost: { env: [0.0, 0.0, 0.03], lambda: 2.0, amp: 1.0, cruise: 0.3, school: 0, fins: 1.0, glide: 0 }, // ハコフグ・フグ（尾だけ）
  ang: { env: [0.045, 0.0, 0.055], lambda: 0.65, amp: 1.0, cruise: 0.35, school: 0, fins: 0.1, glide: 0 }, // ウナギ型（全身が波打つ。頭も振れる）
  shk: { env: [0.02, -0.06, 0.15], lambda: 1.0, amp: 1.0, cruise: 0.45, school: 0, fins: 0.0, glide: 0.2 }, // サメ（亜アジ型。大きいほどゆっくり）
  pip: { env: [0.005, 0.0, 0.025], lambda: 1.6, amp: 1.0, cruise: 0.25, school: 0, fins: 0.8, glide: 0 }, // ヤガラ・ヨウジ・ヘコアユ
  bot: { env: [0.03, -0.1, 0.17], lambda: 0.95, amp: 1.0, cruise: 0.0, school: 0, fins: 0.6, glide: 0 }, // 底でじっとする（カサゴ・ハゼ）
  ray: { env: [0.0, 0.0, 0.012], lambda: 1.0, amp: 1.0, cruise: 0.45, school: 0, fins: 0.0, glide: 0.45 }, // エイ：体は曲げず、翼で進む（尾は少しだけ）
};
/** エイの翼の羽ばたき（fishMaterial の Flap。span は組んだ体から決める） */
const FLAP: Record<string, { a: number; k: number; f: number }> = {
  gangiei: { a: 0.035, k: 7.0, f: 1.0 }, // 波打ち型：翼の縁に 1 本強の波
  madaratobiei: { a: 0.16, k: 1.6, f: 0.5 }, // 羽ばたき型
  manta: { a: 0.17, k: 1.3, f: 0.4 }, // 羽ばたき型（大きく、ゆっくり）
};
const GROUP_MODE: Record<string, string> = {
  CH: 'lab', NZ: 'lab', BE: 'lab', KW: 'bal', SZ: 'sub', HN: 'sub', TA: 'sub', ME: 'sub', HA: 'sub', AJ: 'car', SB: 'car', IW: 'car', TM: 'car',
  DT: 'car', HZ: 'bot', KS: 'bot', SN: 'sub', KO: 'sub', SK: 'car', TR: 'sub', SH: 'sub',
};
const SPECIES_MODE: Record<string, string> = {
  boxfish: 'ost', harisenbon: 'ost', kokutenfugu: 'ost', moyoufugu: 'ost', hanabirautsubo: 'ang', tsumaguro: 'shk', ootenjiku: 'shk',
  herayagara: 'pip', aoyagara: 'pip', hekoayu: 'pip', nishikifuuraiuo: 'pip', kaeruanko: 'bot', chromis: 'sub', takasago: 'car', sardine: 'car',
  ...Object.fromEntries(['hammerhead', 'whaleshark', 'oose', 'torafuzame', 'nekozame', 'dochizame', 'aozame', 'shirowani', 'nitari', 'ubazame', 'mitsukurizame', 'kagurazame', 'ondenzame', 'yoroizame'].map((k) => [k, 'shk'])),
  ...Object.fromEntries(['maanago', 'unagi', 'hamo', 'nutaunagi', 'ookamiuo', 'noro', 'rabuka', 'itachiuo'].map((k) => [k, 'ang'])),
  ...Object.fromEntries(['anko', 'meganeuo', 'namazu', 'pleco', 'kajika', 'dangouo', 'haokoze', 'ogurotoragisu', 'hebiginpo', 'giantkelpfish', 'dojou', 'gigi', 'shinkaikusauo', 'kooriuo', 'mebaru'].map((k) => [k, 'bot'])),
  youjiuo: 'pip', ginzame: 'lab', akamanbou: 'lab', itoyo: 'lab',
  // 体をまっすぐ保ち、長い背びれ（またはしりびれ）の波で進む種（アミア型・ジムノトゥス型。ユーザー確認：普通の魚がウナギのようにくねらない）
  gangiei: 'ray', madaratobiei: 'ray', manta: 'ray',
  amia: 'bal', blackghost: 'bal', oarfish: 'bal', sakegashira: 'bal', akanamada: 'bal',
  hatatatehaze: 'bot', yashahaze: 'bot', nisikiteguri: 'bot', magochi: 'bot', onidaruma: 'bot', houbou: 'bot', umitengu: 'bot',
};
/** 群れる種（数と群れの強さ） */
const SCHOOL: Record<string, number> = { chromis: 24, takasago: 30, sardine: 60, kasumiaji: 5, giganmeaji: 12, gonzui: 20, kingyohanadai: 18, hanagoi: 14, kinsenishimochi: 10, katsuo: 8, sorasuzu: 6, hatatatedai: 6, kiirohagi: 6, ojisan: 4 };

export function modeOf(e: SpeciesEntry): Mode {
  return MODE[modeName(e)];
}
export function modeName(e: SpeciesEntry): string {
  return SPECIES_MODE[e.id] ?? GROUP_MODE[e.grp] ?? 'sub';
}

const NO_SCALES = new Set(['boxfish', 'harisenbon', 'kokutenfugu', 'moyoufugu', 'hanabirautsubo', 'tsumaguro', 'ootenjiku', 'kaeruanko', 'gonzui', 'herayagara', 'aoyagara', 'nishikifuuraiuo', 'onidaruma', 'futairo', 'umitengu']);

export type SpeciesRender = {
  entry: SpeciesEntry;
  build: FishBuild;
  material: THREE.MeshStandardMaterial;
  geometry: THREE.BufferGeometry;
  scale: number; // 実物の体長 / 板の体長
  mode: Mode;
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
function fixPectoral(d: PlateData, img: HTMLImageElement, id: string, flat = false): HTMLCanvasElement {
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
  if (!pect && SYNTH_PECT.has(id) && !flat && !(SYNTH_PECT_AT[id] && !at)) { // 平たい魚（板が背中の図）は胸びれを体の絵から切り抜かない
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
  if (pect.px[2] > 2 && pect.px[3] > 2 && !at && !(NOFILL.has(id) && !OFF.has('nofill'))) fillUnderFin(c, P, pect.px);
  // ③ 胸びれの部品が体の皮（縞・斑点・うろこ）を切り抜いただけの種は、ひれの膜に描き直す（白い貼り紙に見えないように）
  if (!synth && SKIN_PECT.has(id) && !OFF.has('skinpect') && pect.px[2] > 4 && pect.px[3] > 4) skinToFin(c, P, pect.px);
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
function fillUnderFin(c: CanvasRenderingContext2D, P: PlateData['plate'], px: [number, number, number, number]) {
  const [fx, fy, fw, fh] = px;
  const pad = 18, grow = OFF.has("fillsmooth") ? 4 : 7; // 体に描かれたひれは段の型より少し大きい（縁の線が残った）
  const x0 = Math.max(0, fx - pad), y0 = Math.max(0, fy - pad);
  const x1 = Math.min(P.w, fx + fw + pad), y1 = Math.min(P.h, fy + fh + pad);
  const W = x1 - x0, H = y1 - y0;
  if (W < 4 || H < 4) return;
  const body = c.getImageData(x0, y0, W, H);
  const band = c.getImageData(0, P.h * 2, fw, fh); // 胸びれの段（左端から）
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
  if (!fr?.cut || OFF.has('fringe')) return;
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

/** 板そのものの直し（shapes.ts の PLATE_FIX。今はバショウカジキだけ）。d.stations と canvas を書き換える */
function fixPlate(d: PlateData, cv: HTMLCanvasElement, id: string) {
  const fx = PLATE_FIX[id];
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
      while (op(top - 1)) top--;
      while (op(bot + 1)) bot++;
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
  // 胸びれの直し（ユーザー確認：胸びれが体の模様として描かれているだけで、分離していないと平たく見える）
  const canvas = fixPectoral(data, img, e.id, !!e.flat);
  fixPlate(data, canvas, e.id);
  cutFringe(data, canvas, e.id);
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
    return px[(y * cw + x) * 4 + 3] / 255;
  };
  const build = buildFish(data, e.grp, alphaAt, !!e.flat, modeName(e));
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mode = modeOf(e);
  const { material } = fishMaterial(tex, build.length, build.zHead, { amp: mode.amp, env: mode.env, lambda: mode.lambda, pivot: 0.3, flap: FLAP[e.id] ? { ...FLAP[e.id], span: Math.max(-build.bounds.min.x, build.bounds.max.x) } : undefined, belly: e.flat && e.id !== 'anko' ? 0.92 : 0, flat: !!e.flat, clearFin: e.flat || modeName(e) === 'shk' ? 0.15 : 1 }, NO_SCALES.has(e.id) ? 0 : 0.4);
  // 実物の大きさにそろえる（板は GLB の大きさ。体長は e.size m）
  return { entry: e, build, material, geometry: build.geometry, scale: e.size / build.length, mode };
}

// ---------------- 個体の動き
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
};

export type Habitat = { center: THREE.Vector3; radius: number; floor: (x: number, z: number) => number; top: number };

export class FishGroup {
  readonly mesh: THREE.InstancedMesh;
  readonly fish: Fish[] = [];
  private iSwim: THREE.InstancedBufferAttribute;
  private iBend: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private sc = new THREE.Vector3();
  time = 0;
  /** 観察用：その場で泳ぐ（前へ進まない） */
  hover = false;

  constructor(readonly sp: SpeciesRender, count: number, readonly hab: Habitat, rnd = Math.random) {
    const g = sp.geometry.clone();
    this.iSwim = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.iBend = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.iSwim.setUsage(THREE.DynamicDrawUsage);
    this.iBend.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iSwim', this.iSwim);
    g.setAttribute('iBend', this.iBend);
    this.mesh = new THREE.InstancedMesh(g, sp.material, count);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    const L = sp.entry.size;
    for (let i = 0; i < count; i++) {
      const p = hab.center.clone().add(new THREE.Vector3((rnd() - 0.5) * 2, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 2).multiplyScalar(Math.min(hab.radius, 1 + count * L * 0.4)));
      const yaw = rnd() * Math.PI * 2;
      const f: Fish = {
        pos: p, yaw, pitch: 0, speed: L * sp.mode.cruise, target: p.clone(), phase: rnd() * 6.28, pPhase: rnd() * 6.28, fPhase: rnd() * 6.28,
        hist: new Float32Array(HIST).fill(yaw), histT: new Float32Array(HIST), head: 0, amp: 1, wait: rnd() * 3, beats: 2 + Math.floor(rnd() * 4), gliding: 0,
      };
      this.pickTarget(f, rnd);
      this.fish.push(f);
    }
  }

  private pickTarget(f: Fish, rnd = Math.random) {
    const h = this.hab;
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * h.radius;
    const x = h.center.x + Math.cos(a) * r, z = h.center.z + Math.sin(a) * r;
    const fl = h.floor(x, z);
    const bottom = this.sp.mode.cruise === 0;
    const y = bottom ? fl + this.sp.entry.size * 0.25 : Math.min(h.top, Math.max(fl + 0.6, h.center.y + (rnd() - 0.5) * 3));
    f.target.set(x, y, z);
  }

  update(dt: number) {
    this.time += dt;
    const sp = this.sp, L = sp.entry.size, mode = sp.mode;
    const n = this.fish.length;
    const school = SCHOOL[sp.entry.id] ? 1 : 0;
    // 群れの中心と向き
    let cx = 0, cy = 0, cz = 0, hx = 0, hz = 0;
    if (school) for (const f of this.fish) { cx += f.pos.x; cy += f.pos.y; cz += f.pos.z; hx += Math.sin(f.yaw); hz += Math.cos(f.yaw); }
    cx /= n; cy /= n; cz /= n;
    const lead = this.fish[0];
    for (let i = 0; i < n; i++) {
      const f = this.fish[i];
      let desiredYaw = f.yaw, desiredPitch = 0, desiredSpeed = L * Math.max(0.15, mode.cruise);
      if (this.hover) {
        desiredSpeed = L * 0.5;
      } else {
        let tx = f.target.x, ty = f.target.y, tz = f.target.z;
        if (school && i > 0) {
          // 群れ：先頭の目標へ向かいつつ、中心に寄り、仲間と向きをそろえ、近すぎる仲間から離れる
          tx = lead.target.x * 0.5 + cx * 0.5 + Math.sin(i * 2.4) * L * 3;
          ty = lead.target.y * 0.5 + cy * 0.5 + Math.cos(i * 1.7) * L * 1.5;
          tz = lead.target.z * 0.5 + cz * 0.5 + Math.cos(i * 2.4) * L * 3;
        }
        const dx = tx - f.pos.x, dy = ty - f.pos.y, dz = tz - f.pos.z;
        const dist = Math.hypot(dx, dz);
        if (mode.cruise === 0) {
          // 底の魚：じっとして、ときどき短く移る
          f.wait -= dt;
          if (f.wait > 0) desiredSpeed = 0;
          else if (dist < L * 0.6) { f.wait = 2 + Math.random() * 6; this.pickTarget(f); }
          else desiredSpeed = L * 1.2;
        } else if (dist < Math.max(L * 2, 0.4) && (!school || i === 0)) this.pickTarget(f);
        desiredYaw = Math.atan2(dx, dz);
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
        // 底と水面を避ける
        const fl = this.hab.floor(f.pos.x + Math.sin(f.yaw) * L * 2, f.pos.z + Math.cos(f.yaw) * L * 2);
        if (f.pos.y < fl + L * 0.6 && mode.cruise > 0) desiredPitch = 0.4;
        if (f.pos.y > this.hab.top) desiredPitch = -0.3;
      }
      // 向きはなめらかに（旋回の速さは体長あたりで決める：小さい魚ほど速く曲がれる）
      const turnRate = (mode.cruise === 0 ? 4 : 2.2) / Math.max(0.6, Math.sqrt(L / 0.15));
      const dyaw = wrap(desiredYaw - f.yaw);
      const step = Math.max(-turnRate * dt, Math.min(turnRate * dt, dyaw));
      f.yaw = wrap(f.yaw + step);
      f.pitch += (desiredPitch - f.pitch) * Math.min(1, dt * 1.5);
      f.speed += (desiredSpeed - f.speed) * Math.min(1, dt * (desiredSpeed > f.speed ? 1.6 : 0.8));
      if (!this.hover) {
        const cp = Math.cos(f.pitch);
        f.pos.x += Math.sin(f.yaw) * cp * f.speed * dt;
        f.pos.z += Math.cos(f.yaw) * cp * f.speed * dt;
        f.pos.y += Math.sin(f.pitch) * f.speed * dt;
      }
      // 尾の振り（Bainbridge 1958：U/L ≒ 0.75 f − 1 → f ≒ (U/L + 1) / 0.75）。大きい魚ほど筋肉の収縮が遅く、
      // 同じ U/L でも打つ回数は少ない（Wardle 1975）。曲がる時は強く速く打つ
      const rel = f.speed / L;
      const turning = Math.abs(step) / Math.max(1e-4, dt);
      const sizeK = Math.max(0.45, Math.min(1.3, Math.pow(0.25 / L, 0.2)));
      let freq = ((Math.min(rel, 4) + 1) / 0.75) * sizeK * 0.8 + 0.8 * turning;
      // 振れ幅は速さによらずほぼ一定（尾で全幅 0.2L）。ほとんど止まっている時だけ小さい
      let ampT = Math.min(1.3, 0.35 + 1.3 * Math.min(rel, 0.5) + 0.4 * turning);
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
      f.pPhase += dt * Math.PI * 2 * (0.8 + mode.fins * 1.6 * (rel < 0.4 ? 1 : 0.5));
      f.fPhase += dt * Math.PI * 2 * (1.0 + mode.fins * 1.2);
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
      this.e.set(-f.pitch, f.yaw, 0);
      this.q.setFromEuler(this.e);
      const s = sp.scale;
      this.sc.set(s, s, s);
      this.m.compose(f.pos, this.q, this.sc);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.iBend.needsUpdate = true;
    this.iSwim.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private yawAt(f: Fish, t: number): number {
    for (let k = 0; k < HIST; k++) {
      const i = (f.head - k + HIST) % HIST;
      if (f.histT[i] <= t) return f.hist[i];
    }
    return f.hist[(f.head + 1) % HIST];
  }
}

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function angLerp(a: number, b: number, t: number) {
  return a + wrap(b - a) * t;
}
export function schoolSize(id: string) {
  return SCHOOL[id] ?? 1;
}
