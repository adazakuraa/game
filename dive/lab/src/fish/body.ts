// 板（横の画像）と形のデータから、魚の体を組む。WildTank の作り方を参考にした。
// ・体：上下の輪郭（列ごとに測った値）に、幅と断面の形（shapes.ts）を掛けた断面を並べてつなぐ（ロフト）。
//   色は横から投影（左右とも同じ板。背と腹の縁は少し内側を取って、縁の色が伸びた筋を抑える）。
// ・正中のひれ（背・しり・尾）：体の中心を通る 1 枚の膜。板のアルファで形を切り抜く。透明な区画は作らない。
// ・胸びれ：付け根をヒンジにして体から外へ開いた膜（前と上から見ても見える）。
// ・目：体の表面から出た球の一部。
// 座標：頭が +Z、上が +Y、左右が X。長さはメートル。各頂点に s（吻端 0 → 尾柄 1、尾びれは 1 より先）を持たせ、
// シェーダの背骨（fishMaterial.ts）がこれで体を曲げる。
import * as THREE from 'three';
import { OFF } from '../flags';
import { FIN_FRINGE, FLAT_FORM, fringeAt, formK, formOf, type BodyForm } from './shapes';

export type PlateData = {
  id: string;
  L: number;
  snout: number;
  tail: number;
  plate: { w: number; h: number; left: number; right: number; top: number; bottom: number; ph: number };
  stations: [number, number, number][];
  eye: { x: number; y: number; r: number } | null;
  pect: { x0: number; x1: number; y0: number; y1: number; hx: number; hy: number; px: [number, number, number, number] } | null;
  fins: { x0: number; x1: number; y0: number; y1: number } | null;
  swim: { freq?: number; amp?: number; lambda?: number };
};

export const KIND = { body: 0, fin: 1, pect: 2, eye: 3 } as const;

export type FishBuild = {
  geometry: THREE.BufferGeometry;
  length: number; // 体長（吻端〜尾柄、m）
  zHead: number; // s=0 の z
  form: BodyForm;
  halfWidth: (s: number) => number;
  bounds: THREE.Box3;
};

type Arrays = { pos: number[]; nor: number[]; uv: number[]; uvb: number[]; s: number[]; kind: number[]; fin: number[]; hinge: number[]; idx: number[] };

/**
 * alphaAt(u, v): 板のアルファ（0〜1。u,v はテクスチャ座標）。ひれの膜の透明な区画を除くのに使う
 */
/**
 * 上から見た幅の包絡（最大の幅に対する比、s＝吻端 0〜尾柄 1）。実物の魚の背面の写真・図の輪郭を目安にした
 * （タイ・スズキ型：最も太いのは 0.25〜0.4、尾柄で最大の約 2 割）。ウナギ型は後ろまで太さが続く。ハコフグ型は箱なので使わない
 */
/** 胸びれの開き（splay：体から外へ、rad）と横への回し（roll）を種ごとに。トビウオは翼を少し開いて泳ぐ */
// lift：胸びれ全体（付け根も）を上へずらす量（体長比）。板の胸びれが体の下に離れて付いている種（ウミテング）
const PECT_POSE: Record<string, { splay?: number; roll?: number; lift?: number }> = {
  tobiuo: { splay: 0.35, roll: 0.2 },
  // 胸びれが直角に突き出る・体から浮いて見えた種（レビュー）。実物は泳ぐ時に体に沿わせて斜め後ろへ寝かせている
  matsukasa: { splay: 0.14, roll: 0.1 },
  takanohadai: { splay: 0.14, roll: 0.1 },
  umitanago: { splay: 0.14, roll: 0.1 },
  nodoguro: { splay: 0.12, roll: 0.08 },
  ittoudai: { splay: 0.12, roll: 0.08 },
  barahata: { splay: 0.16, roll: 0.1 },
  onidaruma: { splay: 0.2, roll: 0.55 }, // 付け根が低く大きい：真下へ垂れると腹の下に円盤が浮いて見えるので、下半分を横へ寝かせる
  onikinme: { splay: 0.14, roll: 0.1 },
  umitengu: { splay: 0.25, roll: 1.45, lift: 0.055 }, // ウミテング：翼のような胸びれを水平に広げる
  lionfish: { splay: 0.9, roll: 0.3 }, // ハナミノカサゴ：大きな扇を横へ開く
};

const TOP_PROF: Record<string, [number, number][] | null> = {
  def: [[0, 1], [0.45, 1], [0.6, 0.84], [0.75, 0.6], [0.85, 0.42], [0.93, 0.3], [1, 0.24]],
  car: [[0, 1], [0.5, 1], [0.65, 0.8], [0.8, 0.52], [0.9, 0.32], [1, 0.2]], // アジ・マグロ：尾柄が細い
  ang: [[0, 1], [0.65, 1], [0.85, 0.8], [1, 0.55]],
  shk: [[0, 1], [0.45, 1], [0.65, 0.75], [0.8, 0.5], [0.92, 0.32], [1, 0.26]],
  ost: null,
  flat: null,
};
function profAt(p: [number, number][], s: number) {
  if (s <= p[0][0]) return p[0][1];
  for (let i = 0; i < p.length - 1; i++) if (s <= p[i + 1][0]) {
    const f = (s - p[i][0]) / (p[i + 1][0] - p[i][0]);
    const c = f * f * (3 - 2 * f);
    return p[i][1] + (p[i + 1][1] - p[i][1]) * c;
  }
  return p[p.length - 1][1];
}

export function buildFish(d: PlateData, grp: string, alphaAt: (u: number, v: number) => number, flat = false, swimKind = 'sub'): FishBuild {
  const P = d.plate;
  const T = P.h * 2 + P.ph; // 板の全体の高さ（px）
  // 平たい魚（エイ・アンコウ）：元の GLB は横のカメラから背中が見える向きなので、板は「上から見た形」。
  // 同じやり方で組んでから、最後に体を 90° 倒す（板の上下＝左右の翼、幅＝背と腹の厚さ）
  const form = flat ? (FLAT_FORM[d.id] ?? FLAT_FORM['-']) : formOf(d.id, grp);
  const st = d.stations;
  const xHead = st[0][0], xTail = st[st.length - 1][0];
  const L = xHead - xTail; // 体の長さ（GLB の座標）
  // GLB の x（頭が +x）→ ここの z（頭が +z）。原点は体の中央
  const zOf = (x: number) => x - (xHead + xTail) / 2;
  const sOf = (x: number) => (xHead - x) / L;
  const u = (x: number) => (P.left - x) / (P.left - P.right);
  const vBody = (y: number) => 1 - ((P.top - y) / (P.top - P.bottom) * P.h) / T;
  const vFin = (y: number) => 1 - (P.h + (P.top - y) / (P.top - P.bottom) * P.h) / T;

  // 輪郭を s で補間（Catmull-Rom）
  const sts = st.map(([x, t, b]) => ({ s: sOf(x), t, b }));
  const contour = (s: number) => {
    const x = Math.min(1, Math.max(0, s));
    let i = 0;
    while (i < sts.length - 2 && sts[i + 1].s < x) i++;
    const a = sts[Math.max(0, i - 1)], b = sts[i], c = sts[i + 1], e = sts[Math.min(sts.length - 1, i + 2)];
    const f = (x - b.s) / Math.max(1e-6, c.s - b.s);
    const cr = (p0: number, p1: number, p2: number, p3: number) =>
      0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    return { t: cr(a.t, b.t, c.t, e.t), b: cr(a.b, b.b, c.b, e.b) };
  };
  // ひれが体に混ざった種は、体の芯の高さで幅を決める（form.core：半分の高さの上限 ÷ 体長）
  // 尾柄（尾の付け根のいちばん細い所）。元の GLB の「体」に尾びれの付け根が含まれる種は、そこから後ろで高さがまた増える。
  // その部分は体ではなく尾びれなので、幅を尾柄から細らせて膜の厚さにする（バラハタ・クマノミなどで尾が太く見えた）
  let sPed = 1;
  {
    let minH = Infinity, minS = 1;
    for (let k = 0; k <= 60; k++) {
      const ss = 0.55 + (k / 60) * 0.43;
      const c = contour(ss), h = c.t - c.b;
      if (h < minH) { minH = h; minS = ss; }
    }
    let after = 0;
    for (let k = 1; k <= 20; k++) {
      const ss = minS + (k / 20) * (1 - minS);
      const c = contour(ss);
      after = Math.max(after, c.t - c.b);
    }
    if (after > minH * 1.12) sPed = minS;
  }
  // ジンベエザメの頭（form.head）：板の吻は尖って高さが無いので、頭を上下に平たい板にし、吻端は切り落とした平らな面にする。
  // 腹の線は吻端から板の腹へまっすぐ下り、背は頭の後ろ（sHead〜sBack）で板の高さへ急に上がる。
  // 色（UV）は板の元の輪郭へ割り戻して取る（形だけ変え、模様は板のまま）
  const headAt = (s: number) => {
    const c = contour(s);
    const hd = form.head;
    if (!hd || OFF.has('wshead') || s >= hd[3]) return { t: c.t, b: c.b, t0: c.t, b0: c.b };
    const [hF, hH, sH, sB] = hd;
    const sm = (x: number) => { const f = Math.min(1, Math.max(0, x)); return f * f * (3 - 2 * f); };
    const c0 = contour(0.06), yF = (c0.t + c0.b) / 2 - hF * L; // 吻端の下の縁（口の下あご）
    const cB = contour(sH);
    const b = s < sH ? yF + (cB.b - yF) * (s / sH) : c.b;
    // 頭の半分の高さ ÷ 体長。吻端の縁は丸く（いきなり切った筒に見えないよう、前の 2.5% で高さを 7 割まで落とす。上下とも）
    const h1 = (hF + (hH - hF) * sm(s / sH)) * L, hh = h1 * (0.7 + 0.3 * Math.sqrt(sm(s / 0.025)));
    const bR = b + (h1 - hh);
    let t = bR + 2 * hh;
    if (s > sH) { const k = sm((s - sH) / (sB - sH)); t = t + (c.t - t) * k; }
    return { t, b: bR, t0: c.t, b0: c.b };
  };
  const rawWidth = (s: number) => {
    const { t, b } = contour(s);
    let hh = Math.max(0, (t - b) / 2);
    if (form.core) hh = Math.min(hh, form.core * L);
    let w = formK(form, s) * hh;
    if (form.maxW) w = Math.min(w, form.maxW * L);
    return w;
  };
  // 上から見た幅の包絡：実物の魚は体の前 1/3 で最も太く、そこから尾柄へ一様に細る。
  // 板の体高（ひれや尾びれの付け根が混ざる）から幅を出すだけだと、尾柄の直前まで太いままで、最後に急に細る（ユーザー確認）
  const prof = TOP_PROF[flat ? 'flat' : swimKind] ?? TOP_PROF.def;
  let wMax = 0;
  for (let k = 0; k <= 20; k++) wMax = Math.max(wMax, rawWidth(0.12 + (k / 20) * 0.4));
  const baseWidth = (s: number) => {
    const w = rawWidth(s);
    if (!prof || OFF.has('taper')) return w;
    return Math.min(w, wMax * profAt(prof, s));
  };
  const wPed0 = baseWidth(Math.min(1, sPed));
  // 尾柄の後ろ 15% は、体の太さから尾びれの付け根の厚さへなめらかに細る（太い体からいきなり薄い膜にしない）
  // 尾柄の端（尾びれの付け根）の厚さ：最大の幅の 15%（実物の尾柄は付け根でも少し厚みがあり、尾びれの膜へ続けて細る）
  const finRoot = OFF.has('taper') ? 0.006 * L : Math.max(0.006 * L, Math.min(0.016 * L, wMax * 0.15));
  const taper = (s: number, w: number) => {
    const s0 = Math.min(sPed, 1) - 0.15;
    if (s <= s0) return w;
    const f = Math.min(1, (s - s0) / 0.15);
    const k = f * f * (3 - 2 * f);
    return Math.max(Math.min(w, finRoot), w * (1 - k) + finRoot * k);
  };
  // シュモクザメの頭（左右に張り出した平たい板）。体の幅の包絡には入れず、吻端の近くだけ広げる
  const hammerW = (s: number) => {
    if (!form.hammer) return 0;
    const [s1, hw] = form.hammer;
    if (s >= s1) return 0;
    const f = s / s1, k = f < 0.55 ? 1 : 1 - ((f - 0.55) / 0.45) ** 2 * (3 - 2 * ((f - 0.55) / 0.45));
    return hw * L * Math.min(1, 0.75 + f * 2) * k;
  };
  const halfWidth = (s: number) => {
    if (s <= sPed) return Math.max(hammerW(s), taper(s, baseWidth(s)));
    // 尾柄より後ろ：尾柄の幅から、膜の厚さ（0.4% L）まで細る
    const f = Math.min(1, (s - sPed) / Math.max(0.02, 1 - sPed));
    const fin = 0.004 * L;
    const wPed = Math.min(wPed0, finRoot);
    return Math.min(baseWidth(s), fin + (wPed - fin) * Math.pow(1 - f, 1.6));
  };

  const A: Arrays = { pos: [], nor: [], uv: [], uvb: [], s: [], kind: [], fin: [], hinge: [], idx: [] };
  const vert = (x: number, y: number, z: number, U: number, V: number, s: number, kind: number, fin = 0, h: number[] = [0, 0, 0, 0]) => {
    A.pos.push(x, y, z);
    A.nor.push(0, 0, 0);
    A.uv.push(U, V);
    A.s.push(s);
    A.kind.push(kind);
    A.fin.push(fin);
    A.hinge.push(...h);
    A.uvb.push(U, V);
    return A.s.length - 1;
  };

  // 口の暗い線（form.head）：前の面での高さ（頭の半分の高さに対する割合）と色（板に描かれた目の瞳の色）
  const MOUTH = [-0.34, -0.12];
  const mouthU = u(form.eyeAt?.[0] ?? d.eye?.x ?? xHead), mouthV = vBody(form.eyeAt?.[1] ?? d.eye?.y ?? 0);
  // ---- 体（ロフト）
  const NS = 56, NR = 32;
  const ring0 = A.s.length;
  const fringe = OFF.has('fringe') ? undefined : FIN_FRINGE[d.id];
  const finT = 0.0025 * L; // 体に混ざったひれの所の厚さ（半分）
  for (let i = 0; i <= NS; i++) {
    const q = i / NS;
    const s = q < 0.3 ? 0.3 * Math.pow(q / 0.3, 1.6) : q; // 頭の近くを細かく
    const x = xHead - s * L;
    const { t, b, t0, b0 } = headAt(s);
    const yc = (t + b) / 2, hh = Math.max(1e-5, (t - b) / 2);
    const w = Math.max(1e-5, halfWidth(s));
    const toPlate = (y: number) => (t === t0 && b === b0 ? y : b0 + ((y - b) / Math.max(1e-6, t - b)) * (t0 - b0));
    for (let j = 0; j < NR; j++) {
      const a = (j / NR) * Math.PI * 2; // 0＝背、π＝腹
      const c = Math.cos(a), sn = Math.sin(a);
      const n = c >= 0 ? form.nTop : form.nBot;
      let y = yc + hh * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      let lat = w * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      if (flat && form.trunk && !OFF.has('flatsec')) {
        // 平たい魚の断面：中央の胴（幅 trunk）は厚く、翼は薄い（wing）。背（nTop）は丸く盛り上がり、腹は under の割合で低い。
        // 左右の翼は同じ形（前の版は板の上下＝左右の翼で nTop と nBot が入れ替わり、左右で厚さが違っていた）
        y = yc + hh * c;
        const gT = Math.exp(-(((hh * Math.abs(c)) / (form.trunk * L)) ** 2));
        const wing = form.wing ?? 0.25;
        lat = w * Math.sign(sn) * (wing + (1 - wing) * gT) * Math.pow(Math.abs(sn), 2 / (sn >= 0 ? form.nTop : form.nBot)) * (sn < 0 ? form.under ?? 1 : 1);
      }
      if (fringe) {
        // 体の芯（ひれを除いた高さ）で断面を作り直す。芯の外は膜の厚さ
        const fd = fringeAt(fringe.d, s), fa = fringeAt(fringe.a, s);
        if (fd > 0 || fa > 0) {
          const ct = t - fd * (t - b), cb = b + fa * (t - b);
          const ycC = (ct + cb) / 2, hhC = Math.max(1e-5, (ct - cb) / 2);
          const yn = Math.min(1, Math.abs(y - ycC) / hhC);
          const nn = y >= ycC ? form.nTop : form.nBot;
          const m = Math.pow(Math.max(0, 1 - Math.pow(yn, nn)), 1 / nn);
          lat = Math.sign(sn) * Math.max(Math.min(w, finT) * Math.pow(Math.abs(sn), 0.3), w * m);
        }
      }
      // 背と腹の縁ほど、板の少し内側の色を取る（縁の画素の伸びを防ぐ）
      const edge = Math.pow(Math.abs(c), 6);
      let yUV = yc + (y - yc) * (1 - 0.06 * edge);
      if (!flat && !OFF.has('arcuv')) {
        // 上下を向いた面は、横の画像の投影だと数画素が背中いっぱいに伸びて縞になる（ハコフグ・ジンベエザメ）。
        // 背と腹の近くだけ、断面の角度に比例した割り当て（画像の上側の帯を背中まで回り込ませる）に寄せる
        const th = Math.min(a, 2 * Math.PI - a) / Math.PI; // 0＝背、1＝腹
        const yArc = t - th * (t - b);
        const k = Math.abs(c), m = Math.min(1, Math.max(0, (k - 0.75) / 0.23));
        yUV += (yArc - yUV) * m * m * (3 - 2 * m) * 0.7;
      }
      // 口（ジンベエザメ）：吻端の前面の腹側を、板の瞳の暗い色に（前から見て頭の幅いっぱいの暗い横線）
      if (form.head && !OFF.has('wshead')) {
        // 口：吻端から口の端（s＜mouth）まで、横から回り込む暗い線（前の面は下の格子で同じ高さに描く）
        const dyN = (y - yc) / hh;
        if (s < (form.mouth ?? 0) * (1 - 0.5 * Math.abs(sn) ** 8) && dyN > MOUTH[0] && dyN < MOUTH[1]) { vert(lat, y, zOf(x), mouthU, mouthV, s, KIND.body); continue; }
      } else if (form.mouth && d.eye && s < form.mouth && c < 0.25) { vert(lat, y, zOf(x), u(d.eye.x), vBody(d.eye.y), s, KIND.body); continue; }
      vert(lat, y, zOf(x), u(x), vBody(toPlate(yUV)), s, KIND.body);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = ring0 + i * NR + j, b = ring0 + i * NR + ((j + 1) % NR), c = a + NR, e = b + NR;
    A.idx.push(a, c, b, b, c, e);
  }
  // 吻端と尾柄の端をふさぐ
  for (const end of [0, NS]) {
    const s = end === 0 ? 0 : 1;
    const x = xHead - s * L;
    const { t, b, t0, b0 } = headAt(s);
    const yc = (t + b) / 2;
    const face = end === 0 && form.head && !OFF.has('wshead');
    const dark = end === 0 && form.mouth && d.eye && !face; // 口のある吻端は中心も口の色
    // 平らな吻端（form.head）：ふさぎは少し奥に（前の面は下で横縞の格子で作る）
    const tip = vert(0, yc, zOf(x) + (end === 0 ? (face ? -0.003 : 0.004) * L : 0), dark ? u(d.eye!.x) : u(x), dark ? vBody(d.eye!.y) : vBody((t0 + b0) / 2), s, KIND.body);
    for (let j = 0; j < NR; j++) {
      const a = ring0 + end * NR + j, b2 = ring0 + end * NR + ((j + 1) % NR);
      end === 0 ? A.idx.push(tip, a, b2) : A.idx.push(tip, b2, a);
    }
  }

  // 平らな吻端の前の面（form.head）：横の行で格子を組み、口の線の上下に行を置いて、幅いっぱいの暗い横線にする。
  // 面はわずかに前へふくらむ。後ろのふさぎ（少し奥）が格子と輪のすき間を埋める
  if (form.head && !OFF.has('wshead')) {
    const { t, b, t0, b0 } = headAt(0);
    const yc = (t + b) / 2, hh = (t - b) / 2, w = halfWidth(0), z0 = zOf(xHead);
    const rows = [-1, -0.8, -0.58, MOUTH[0] - 0.04, MOUTH[0], MOUTH[1], MOUTH[1] + 0.04, 0.2, 0.5, 0.75, 0.92, 1];
    const NC = 12, base = A.s.length;
    for (const dy of rows) {
      const n = dy >= 0 ? form.nTop : form.nBot;
      const lm = w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(dy), n)), 1 / n);
      const y = yc + dy * hh, dark = dy >= MOUTH[0] && dy <= MOUTH[1];
      for (let i = 0; i <= NC; i++) {
        const fx = (i / NC) * 2 - 1, lat = lm * fx;
        const z = z0 + 0.01 * L * (1 - fx * fx) * (1 - dy * dy);
        if (dark) vert(lat, y, z, mouthU, mouthV, 0, KIND.body);
        else {
          // 色は吻端の 1 列だと横縞になるので、横へ行くほど少し後ろの列（板の吻の側面の模様）から取る
          const sc = 0.02 + 0.05 * Math.abs(fx), hc = headAt(sc);
          vert(lat, y, z, u(xHead - sc * L), vBody(hc.b0 + ((y - b) / (t - b)) * (hc.t0 - hc.b0)), 0, KIND.body);
        }
      }
    }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < NC; i++) {
      const a = base + r * (NC + 1) + i, b2 = a + 1, c = a + NC + 1, e = c + 1;
      A.idx.push(a, b2, c, b2, e, c);
    }
  }

  // ---- 正中のひれ（背・しり・尾）：厚みのある膜（左右 2 枚）
  // 実物のひれは付け根が厚く（筋肉と鰭条の基部）、縁へ向かって薄くなる。尾びれは尾柄の太さから続けて細る。
  // 厚さ（半分）＝ 縁の厚さ ＋（付け根の厚さ − 縁）× exp(−付け根からの距離 / 0.045L)
  const finSides: [number, number, number][] = []; // [始まり, 終わり, 向き] 法線の向きを後でそろえる
  if (d.fins) {
    const fx0 = d.fins.x0, fx1 = d.fins.x1, fy0 = d.fins.y0, fy1 = d.fins.y1;
    const GX = 72, GY = 36;
    const edgeT = 0.0008 * L;
    const keep: boolean[] = [];
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      // 区画の中の板のアルファを数点で見て、すべて透明なら作らない
      let any = false;
      for (let q = 0; q <= 2 && !any; q++) for (let r = 0; r <= 2 && !any; r++) {
        const x = fx0 + (fx1 - fx0) * ((i + q / 2) / GX), y = fy0 + (fy1 - fy0) * ((j + r / 2) / GY);
        if (alphaAt(u(x), vFin(y)) > 0.05) any = true;
      }
      // 吻端より前で、体の中心より下にあるひれの断片は工場の部位の付け違い（リュウグウベラギンポの腹びれが吻の前に出ていた）。
      // 上にあるもの（チョウチンアンコウの誘引突起）は残す
      if (any && !OFF.has('snoutcut')) {
        const xc = fx0 + (fx1 - fx0) * ((i + 0.5) / GX), yc0 = fy0 + (fy1 - fy0) * ((j + 0.5) / GY);
        const s0 = sOf(xc);
        if (s0 < -0.02) { const c0 = contour(0); if (yc0 < (c0.t + c0.b) / 2) any = false; }
      }
      keep.push(any);
    }
    for (const side of [1, -1]) {
      const base = A.s.length;
      for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
        const x = fx0 + (fx1 - fx0) * (i / GX), y = fy0 + (fy1 - fy0) * (j / GY);
        const s = sOf(x);
        // 体の輪郭からの距離（体長比）。ひれの縁ほど大きく揺れる
        let dist: number, baseT: number;
        if (s >= 0 && s <= 1) {
          const c = contour(s);
          dist = Math.max(0, y - c.t, c.b - y) / L;
          // 背・しりびれは薄い膜。付け根だけわずかに厚い（ユーザー確認：厚さはほとんど要らない）
          baseT = Math.min(halfWidth(s) * 0.12, 0.003 * L);
        } else {
          dist = (s > 1 ? s - 1 : -s) + 0.02;
          // 尾びれは尾柄の太さから続ける
          baseT = halfWidth(1); // 体の終わりの厚さから続ける
        }
        const th = edgeT + Math.max(0, baseT - edgeT) * Math.exp(-dist / (s >= 0 && s <= 1 ? 0.015 : 0.045));
        vert(side * th, y, zOf(x), u(x), vFin(y), s, KIND.fin, dist);
      }
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
        if (!keep[j * GX + i]) continue;
        const a = base + j * (GX + 1) + i, b = a + 1, c = a + GX + 1, e = c + 1;
        side > 0 ? A.idx.push(a, b, c, b, e, c) : A.idx.push(a, c, b, b, c, e);
      }
      finSides.push([base, A.s.length, side]);
    }
  }

  // ---- 胸びれ：付け根をヒンジに、体から外へ開く（左右）
  // 付け根が吻端の前や尾の近くにある胸びれは、工場の部位の付け違い（リュウグウベラギンポなど）。作らない
  const pectOk = d.pect && sOf(d.pect.hx) > 0.08 && sOf(d.pect.hx) < 0.6;
  if (d.pect && pectOk && !flat) {
    const p = d.pect;
    const sH = sOf(p.hx);
    const cH = contour(sH);
    const hy = Math.min(cH.t, Math.max(cH.b, p.hy));
    const GX = 14, GY = 10;
    for (const side of [1, -1]) {
      const base = A.s.length;
      const wH = halfWidth(sH);
      // 付け根の高さでの体の表面の横位置（断面の形から）
      const yc = (cH.t + cH.b) / 2, hh = Math.max(1e-5, (cH.t - cH.b) / 2);
      const yn = Math.min(0.98, Math.abs(hy - yc) / hh);
      const n = hy >= yc ? form.nTop : form.nBot;
      const surf = wH * Math.pow(1 - Math.pow(yn, n), 1 / n);
      // 付け根は体の表面の少し内側（隙間が見えないように、根元を体に埋める）
      const pose = OFF.has('pect-' + d.id) ? undefined : PECT_POSE[d.id]; // ?off=pect-<id> で種ごとの姿勢を切った前の版
      const lift = (pose?.lift ?? 0) * L;
      const hz = zOf(p.hx), hx = side * surf * 0.96;
      const splay = pose?.splay ?? 0.3, droop = 0.18; // 泳いでいる時の胸びれは体に沿って斜め後ろ（開きすぎない） // 開き（rad）と下がり
      // 付け根が体の下の方にある胸びれ（サメ・イワシ・コイ・サケなど）は、下へ垂らさず横へ開く。
      // ひれの上の縁を付け根に残し、下の部分ほど外へ回す（真下に付いて見えないように。ユーザー確認）
      const yrel = (hy - cH.b) / Math.max(1e-6, cH.t - cH.b);
      // サメ・エイ型の胸びれは水平に張り出した翼。横の画像には斜めの細い影しか写らないので、
      // ほぼ水平（約 20° 下）まで回し、横の長さを影の高さの 1.8 倍に戻す（実物の比率）
      const shark = swimKind === 'shk' && !OFF.has('sharkfin');
      const roll = pose?.roll ?? (shark ? 1.22 : Math.min(1, Math.max(0, (0.45 - yrel) / 0.35)) * 0.8);
      const span = shark ? 1.8 : 1;
      for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
        const x = p.x0 + (p.x1 - p.x0) * (i / GX), y = p.y0 + (p.y1 - p.y0) * (j / GY);
        // 付け根からの距離に沿って外へ回す（ヒンジは縦の軸）
        const dz = zOf(x) - hz, dy = y - hy;
        const r = -dz; // 後ろへの長さ
        const zz = hz - r * Math.cos(splay);
        if (shark) {
          // サメの胸びれは上から見た形（後ろへ流れた三角形）を作る。横の画像の影は形の手がかりにならない。
          // 付け根の弦 cR、張り出し sp、先へ行くほど後ろへ流れ（後退角）、先の弦は付け根の 3 割。下へ約 20°
          const cR = Math.min(0.15 * L, Math.max(0.1 * L, Math.abs(zOf(p.x1) - zOf(p.x0)) * 0.9));
          const sp = Math.min(0.19 * L, Math.max(0.12 * L, Math.abs(p.y1 - p.y0) * 1.6));
          const uu = i / GX, vv = j / GY;
          // 前の縁は外へ行くほど後ろへ（曲がった後退）、後ろの縁は内側へくぼむ。先の弦は付け根の 2 割
          const lead = cR * 1.05 * Math.pow(vv, 1.4);
          const back = lead + uu * cR * (1 - 0.8 * vv) - uu * (1 - uu) * Math.sin(Math.PI * vv) * cR * 0.18;
          const lat = vv * sp;
          const xs = hx + side * lat * 0.94, ys = hy - lat * 0.34 - uu * 0.01 * L, zs = hz - back;
          // 色は付け根の上の体の色（背の色）。裏も同じ
          const xB = p.hx + (zOf(p.hx + 1e-3) > zOf(p.hx) ? -1 : 1) * back;
          const Ub = u(xB), Vb = vBody(cH.t - 0.1 * (cH.t - cH.b));
          const id = vert(xs, ys, zs, Ub, Vb, sOf(p.hx) + (back / L) * 0.6, KIND.pect, back / L * 0.5, [hx, hy, hz, side]);
          A.uvb[id * 2] = Ub; A.uvb[id * 2 + 1] = Vb;
          continue;
        }
        const below = Math.max(0, p.y0 - y); // ひれの上の縁からの下への距離
        const xx = hx + side * (r * Math.sin(splay) + below * span * Math.sin(roll));
        const yy = hy + dy + below - below * span * Math.cos(roll) - r * Math.sin(droop) * 0.5;
        const U = ((i / GX) * p.px[2]) / P.w; // 胸びれの段は左端から置いてある（bake.ts）
        const V = 1 - (P.h * 2 + (j / GY) * p.px[3]) / T;
        const id = vert(xx, yy + lift, zz, U, V, sOf(p.hx) + (r / L) * 0.6, KIND.pect, Math.max(0, r / L), [hx, hy + lift, hz, side]);
        // 透ける胸びれ：ひれの裏にある体の色（板の体の段の同じ場所）。シェーダで混ぜる
        A.uvb[id * 2] = u(x); A.uvb[id * 2 + 1] = vBody(y);
      }
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
        let any = false;
        for (let q = 0; q <= 2 && !any; q++) for (let rr = 0; rr <= 2 && !any; rr++) {
          const U = (((i + q / 2) / GX) * p.px[2]) / P.w;
          const V = 1 - (P.h * 2 + ((j + rr / 2) / GY) * p.px[3]) / T;
          if (alphaAt(U, V) > 0.05) any = true;
        }
        if (!any && !shark) continue;
        const a = base + j * (GX + 1) + i, b = a + 1, c = a + GX + 1, e = c + 1;
        A.idx.push(a, b, c, b, e, c);
      }
    }
  }

  // ---- 目：体の表面から出た球の一部（左右）
  if (d.eye && !flat) { // 平たい魚の目は背の模様（両目が上を向く）として板に描かれている
    // form.eyeAt：板の json の目の位置が描かれた目とずれている種（ジンベエザメ：json は鰓のあたり、描かれた目は口の端のすぐ後ろ）
    const e = form.eyeAt && !OFF.has('wshead') ? { x: form.eyeAt[0], y: form.eyeAt[1], r: form.eyeAt[2] } : d.eye;
    const sE = sOf(e.x);
    const cE = headAt(sE);
    // 形を変えた頭（form.head）では、板の目の高さを新しい輪郭へ写す（dyE：形の y − 板の y）
    const dyE = cE.t0 === cE.t && cE.b0 === cE.b ? 0 : cE.b + ((e.y - cE.b0) / Math.max(1e-6, cE.t0 - cE.b0)) * (cE.t - cE.b) - e.y;
    const yc = (cE.t + cE.b) / 2, hh = Math.max(1e-5, (cE.t - cE.b) / 2);
    const yn = Math.min(0.95, Math.abs(e.y + dyE - yc) / hh);
    const n = e.y + dyE >= yc ? form.nTop : form.nBot;
    const surf = halfWidth(sE) * Math.pow(1 - Math.pow(yn, n), 1 / n);
    const R = e.r * 1.08, bulge = e.r * 0.42;
    const NA = 16, NB = 6;
    for (const side of [1, -1]) {
      const base = A.s.length;
      const top = vert(side * (surf + bulge), e.y + dyE, zOf(e.x), u(e.x), vBody(e.y), sE, KIND.eye);
      for (let b = 1; b <= NB; b++) {
        const ph = (b / NB) * (Math.PI / 2);
        const rr = R * Math.sin(ph);
        const out = surf + bulge * Math.cos(ph) - e.r * 0.05 * (b / NB);
        for (let a = 0; a < NA; a++) {
          const th = (a / NA) * Math.PI * 2;
          const x = e.x + Math.cos(th) * rr, y = e.y + Math.sin(th) * rr;
          vert(side * out, y + dyE, zOf(x), u(x), vBody(y), sOf(x), KIND.eye);
        }
      }
      for (let a = 0; a < NA; a++) {
        const a1 = (a + 1) % NA;
        side > 0 ? A.idx.push(top, base + 1 + a, base + 1 + a1) : A.idx.push(top, base + 1 + a1, base + 1 + a);
        for (let b = 1; b < NB; b++) {
          const p0 = base + 1 + (b - 1) * NA + a, p1 = base + 1 + (b - 1) * NA + a1, q0 = p0 + NA, q1 = p1 + NA;
          side > 0 ? A.idx.push(p0, q0, p1, p1, q0, q1) : A.idx.push(p0, p1, q0, p1, q1, q0);
        }
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(A.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(A.s, 1));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(A.kind, 1));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(A.fin, 1));
  g.setAttribute('aHinge', new THREE.Float32BufferAttribute(A.hinge, 4));
  g.setAttribute('aUvB', new THREE.Float32BufferAttribute(A.uvb, 2));
  g.setIndex(A.idx);
  g.computeVertexNormals();
  // ひれの 2 枚は外を向く法線にそろえる（膨らみの分だけ傾くので、付け根が丸く見える）
  {
    const nA = g.attributes.normal as THREE.BufferAttribute;
    for (const [a, b, side] of finSides) for (let i = a; i < b; i++) {
      if (nA.getX(i) * side < 0) nA.setXYZ(i, -nA.getX(i), -nA.getY(i), -nA.getZ(i));
    }
  }
  if (flat && form.vtail && !OFF.has('vtail')) {
    // 尾びれを縦に（アンコウ：板は横向きの絵なので、倒すと尾びれが水平になり、横から見て線になる）。
    // 尾柄より後ろのひれを、尾の中心線のまわりに −90° 回しておく（下で体ごと +90° 倒すと縦になる）。付け根の近くはなめらかに
    const pA = g.attributes.position as THREE.BufferAttribute, nA = g.attributes.normal as THREE.BufferAttribute;
    const cT = contour(1), yT = (cT.t + cT.b) / 2;
    for (let i = 0; i < pA.count; i++) {
      if (A.kind[i] !== KIND.fin || A.s[i] <= 1) continue;
      const f = Math.min(1, (A.s[i] - 1) / 0.05), th = -(Math.PI / 2) * f * f * (3 - 2 * f);
      const co = Math.cos(th), si = Math.sin(th);
      const x = pA.getX(i), yy = pA.getY(i) - yT;
      pA.setXY(i, x * co - yy * si, yT + x * si + yy * co);
      const nx = nA.getX(i), ny = nA.getY(i);
      nA.setXY(i, nx * co - ny * si, nx * si + ny * co);
    }
  }
  if (flat) {
    // 体を倒す：板の上下（GLB の y）→ 左右、左右の厚さ → 上下。中心を体の芯にそろえる
    let ym = 0;
    for (const [, t, b] of st) ym += (t + b) / 2;
    ym /= st.length;
    g.translate(0, -ym, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  }
  g.computeBoundingBox();
  return { geometry: g, length: L, zHead: zOf(xHead), form, halfWidth, bounds: g.boundingBox!.clone() };
}
