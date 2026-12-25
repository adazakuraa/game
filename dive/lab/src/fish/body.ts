// 板（横の画像）と形のデータから、魚の体を組む。WildTank の作り方を参考にした。
// ・体：上下の輪郭（列ごとに測った値）に、幅と断面の形（shapes.ts）を掛けた断面を並べてつなぐ（ロフト）。
//   色は横から投影（左右とも同じ板。背と腹の縁は少し内側を取って、縁の色が伸びた筋を抑える）。
// ・正中のひれ（背・しり・尾）：体の中心を通る 1 枚の膜。板のアルファで形を切り抜く。透明な区画は作らない。
// ・胸びれ：付け根をヒンジにして体から外へ開いた膜（前と上から見ても見える）。
// ・目：体の表面から出た球の一部。
// 座標：頭が +Z、上が +Y、左右が X。長さはメートル。各頂点に s（吻端 0 → 尾柄 1、尾びれは 1 より先）を持たせ、
// シェーダの背骨（fishMaterial.ts）がこれで体を曲げる。
import * as THREE from 'three';
import { addFans, type FanData } from './fan';
import { OFF } from '../flags';
import { addJaws, type JawData } from './jaw';
import { FIN_FRINGE, FLAT_FORM, fringeAt, formK, formOf, sectionOf, type BodyForm } from './shapes';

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
  rim?: number; // 1＝ひれと体の境目をなじませる種（tools/rim.py を掛けた板だけ。本人が挙げた種）
  finop?: number; // 1＝ひれのアルファに不透明度が入っている（tools/finalpha.py）
  touch?: number; // 1＝種ごとの手直し済み（tools/touch.py）
  nofill?: number; // 1＝胸びれの下の体を絵の側で直してある（周りの色で埋めない）
  pgen?: number; // 1＝胸びれを作り直した板（tools/pect.py）
  fill?: number[]; // 体に描かれた前の胸びれの型 [x, y, 幅, 高さ, 段の中の行]
  eyeb?: number; // 目の膨らみ（目の半径に対する比。既定 0.42）
  jaw?: JawData; // 開いた口（jaw.ts）
  fan?: FanData; // 扇のように開く胸びれと、1 本ずつの棘（tools/fan.py）
  srcfin?: number; // 1＝ひれの段が素材の輪郭から作った「魚の全体」（tools/srcfin.py）
  puff?: { w: number; h: number; max: number; z: number[] }; // 曲がった体（タツノオトシゴ類）：板の格子ごとの厚さ（半分、0〜255）。輪切りのロフトの代わりに使う
};

/** 前の面の色を取る列（s）を種ごとに決める（既定は吻の輪郭が 45° より立つ所まで。前の面の色の直し、?off=frontuv） */
const FRONT_S: Record<string, number> = { gigi: 0.05, kokutenfugu: 0.05 };
/** 上の面（背の正中）の色を、板の背の縁からどれだけ内側（体高の割合）で取るか（?off=topin） */
const TOP_IN: Record<string, number> = { katsuo: 0.12, kaeruanko: 0.15, coelacanth: 0.12 };
export const KIND = { body: 0, fin: 1, pect: 2, eye: 3 } as const;

export type FishBuild = {
  geometry: THREE.BufferGeometry;
  length: number; // 体長（吻端〜尾柄、m）
  zHead: number; // s=0 の z
  form: BodyForm;
  halfWidth: (s: number) => number;
  bounds: THREE.Box3;
};

type Arrays = { pos: number[]; nor: number[]; uv: number[]; uvb: number[]; s: number[]; kind: number[]; fin: number[]; hinge: number[]; join: number[]; idx: number[] };

/**
 * alphaAt(u, v): 板のアルファ（0〜1。u,v はテクスチャ座標）。ひれの膜の透明な区画を除くのに使う
 */
/**
 * 上から見た幅の包絡（最大の幅に対する比、s＝吻端 0〜尾柄 1）。実物の魚の背面の写真・図の輪郭を目安にした
 * （タイ・スズキ型：最も太いのは 0.25〜0.4、尾柄で最大の約 2 割）。ウナギ型は後ろまで太さが続く。ハコフグ型は箱なので使わない
 */
/** 胸びれの開き（splay：体から外へ、rad）と横への回し（roll）を種ごとに。トビウオは翼を少し開いて泳ぐ */
// lift：胸びれ全体（付け根も）を上へずらす量（体長比）。板の胸びれが体の下に離れて付いている種（ウミテング）
// up：付け根が板の胸びれの下の縁（翼が上へ描かれた種）。dih：付け根から後ろへの長さあたりの上下（droop の打ち消し）
// 翼・扇の胸びれの種（トビウオ・ホウボウ・ハナミノカサゴ・ウミテング・ハオコゼ）は ?off=wing で前の版
const PECT_POSE: Record<string, { splay?: number; roll?: number; lift?: number; up?: boolean; dih?: number; edge?: number; stick?: number }> = {
  tobiuo: { splay: 0.35, roll: 0.2 },
  // 胸びれが直角に突き出る・体から浮いて見えた種（レビュー）。実物は泳ぐ時に体に沿わせて斜め後ろへ寝かせている
  matsukasa: { splay: 0.14, roll: 0.1 },
  takanohadai: { splay: 0.14, roll: 0.1 },
  umitanago: { splay: 0.14, roll: 0.1 },
  nodoguro: { splay: 0.12, roll: 0.08 },
  ittoudai: { splay: 0.12, roll: 0.08 },
  barahata: { splay: 0.16, roll: 0.1 },
  onidaruma: { splay: 0.16, roll: 0.5, stick: 0.45 }, // 付け根が低く大きい：真下へ垂れると腹の下に円盤が浮いて見えるので、下半分を横へ寝かせる
  onikinme: { splay: 0.14, roll: 0.1 },
  umitengu: { splay: 0.25, roll: 1.45, lift: 0.055 }, // ウミテング：翼のような胸びれを水平に広げる
  lionfish: { splay: 0.9, roll: 0.3 }, // ハナミノカサゴ：大きな扇を横へ開く
};

// 翼・扇の胸びれ（2026-12 wing3）。体の側面に付け根を食い込ませ、上・前から見ても広げた面が見えるように
const WING_POSE: Record<string, { splay?: number; roll?: number; lift?: number; up?: boolean; dih?: number; edge?: number; stick?: number }> = {
  // トビウオ：翼（板では体の上へ描かれた胸びれ）を、付け根（下の縁）を体高の上 1/3 に置いて、ほぼ水平に外へ広げる
  tobiuo: { splay: 0.2, roll: 1.45, lift: 0.035, up: true, dih: 0.12 },
  // ホウボウ：大きな胸びれを左右へ扇のように開く（体に沿って畳まない）
  houbou: { splay: 0.75, roll: 1.3, edge: 0.4 },
  // ハナミノカサゴ：扇の付け根を体に付け、横から下へ斜めに広げる（正面を向いた円盤にしない）
  lionfish: { splay: 0.35, roll: 1.15, edge: 0.4 },
};

// 腹びれ（対のひれ）の範囲 [s0, s1] と開きの角（rad）。板では腹の下の 1 枚の膜なので、前から見て 1 本の棒・浮いた破片に見えた
// くさび形のひれ（下の finwedge）を使う種（全種に広げる前に、問題のない種との比較が要る）
const FIN_WEDGE = new Set(['kingyohanadai', 'akaei2']);
const PELVIC: Record<string, [number, number, number]> = {
  kingyohanadai: [0.25, 0.45, 0.45],
  akaei2: [0.33, 0.55, 0.45],
  indohimeji: [0.36, 0.56, 0.4],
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
  const zHead0 = zOf(xHead); // s=0 の z
  const sOf = (x: number) => (xHead - x) / L;
  const u = (x: number) => (P.left - x) / (P.left - P.right);
  const vBody = (y: number) => 1 - ((P.top - y) / (P.top - P.bottom) * P.h) / T;
  const vFin = (y: number) => 1 - (P.h + (P.top - y) / (P.top - P.bottom) * P.h) / T;

  // 輪郭を s で補間（Catmull-Rom）
  type Sta = { s: number; t: number; b: number };
  const interp = (sts: Sta[], s: number, sEnd: number) => {
    const x = Math.min(sEnd, Math.max(0, s));
    let i = 0;
    while (i < sts.length - 2 && sts[i + 1].s < x) i++;
    const a = sts[Math.max(0, i - 1)], b = sts[i], c = sts[i + 1], e = sts[Math.min(sts.length - 1, i + 2)];
    const f = (x - b.s) / Math.max(1e-6, c.s - b.s);
    const cr = (p0: number, p1: number, p2: number, p3: number) =>
      0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    return { t: cr(a.t, b.t, c.t, e.t), b: cr(a.b, b.b, c.b, e.b) };
  };
  const sts0: Sta[] = st.map(([x, t, b]) => ({ s: sOf(x), t, b }));
  // ひれが付く範囲の輪郭のとがり・波打ちを削る（工場の部位分けでひれの付け根が体に入っていた。?off=contourfin で前の版）。
  // 内側へ削るだけ（外へは広げない：板の体の段の外は透明）。削った所はひれの段の同じ絵が続く
  if (d.rim && d.srcfin && d.fins && !flat && !OFF.has('contourfin')) {
    const N = sts0.length, Hm = Math.max(...sts0.map((p) => p.t - p.b));
    const avg = (v: number[], w: number) => v.map((_, i) => { let a = 0, n = 0; for (let k = 0; k < N; k++) { const q = (sts0[k].s - sts0[i].s) / w; if (Math.abs(q) < 3) { const g = Math.exp(-q * q / 2); a += v[k] * g; n += g; } } return a / n; });
    for (const top of [true, false]) {
      const y0 = sts0.map((p) => (top ? p.t : -p.b));
      const cov = avg(sts0.map((p, i) => (p.s > 0.1 && p.s < 0.97 && alphaAt(u(st[i][0]), vFin((top ? 1 : -1) * (y0[i] + 0.025 * L))) > 0.5 ? 1 : 0)), 0.012);
      let y = y0;
      for (let r = 0; r < 4; r++) { const m = avg(y, 0.022); y = y.map((v, i) => Math.min(y0[i], m[i])); }
      y.forEach((v, i) => { const q = y0[i] - Math.min(y0[i] - v, 0.14 * Hm) * cov[i]; if (top) sts0[i].t = q; else sts0[i].b = -q; });
    }
  }
  let sts = sts0;
  let sMax = 1; // 体（ロフト）の終わり。尾柄をひれの段から延ばした時は 1 より先
  const contour = (s: number) => interp(sts, s, sMax);
  const contourB = (s: number) => interp(sts0, s, 1); // 体の段の輪郭（色を取る所）
  // ひれが体に混ざった種は、体の芯の高さで幅を決める（form.core：半分の高さの上限 ÷ 体長）
  // 尾柄（尾の付け根のいちばん細い所）。元の GLB の「体」に尾びれの付け根が含まれる種は、そこから後ろで高さがまた増える。
  // その部分は体ではなく尾びれなので、幅を尾柄から細らせて膜の厚さにする（バラハタ・クマノミなどで尾が太く見えた）
  // ---- つなぎ目：尾柄の延長（?off=joins または ?off=pedext で前の版）
  // 工場の部位分けでは、尾柄（尾の付け根の、鱗のある太い所）が「尾びれ」の部品に入っている種が多い（マダイなど）。
  // そのままだと体の板は尾柄の手前で丸く細って終わり、その先の尾柄は薄い膜になる（体が尖って終わり、尾柄が紙のように薄い）。
  // ひれの段で体の中心を通る不透明な帯（尾柄）を測り、尾びれが広がり始める所まで体のロフトを延ばす。
  // 色はその区間だけひれの段から取る（段の切り替えは同じ s に輪を 2 つ置いて、段の間を補間しない）
  const joins = !OFF.has('joins') && !flat;
  let sSwitch = Infinity; // ここから先の輪はひれの段の色
  let uvRun: ((s: number) => { t: number; b: number }) | null = null;
  if (joins && !OFF.has('pedext') && d.fins) {
    const fy0 = d.fins.y0, fy1 = d.fins.y1;
    const bodyH = (s: number) => { const c = contour(s); return c.t - c.b; };
    let hBody = 0;
    for (let k = 0; k <= 10; k++) hBody = Math.max(hBody, bodyH(0.2 + k * 0.05));
    // x 列で、高さ yc を通る不透明な帯（ひれの段）
    const run = (s: number, yc: number) => {
      const x = xHead - s * L;
      if (x > d.fins!.x0 || x < d.fins!.x1 || yc > fy0 || yc < fy1) return null;
      const a = (y: number) => alphaAt(u(x), vFin(y)) >= 0.5;
      if (!a(yc)) return null;
      const dy = (fy0 - fy1) / 400;
      let t = yc, b = yc;
      while (t + dy < fy0 && a(t + dy)) t += dy;
      while (b - dy > fy1 && a(b - dy)) b -= dy;
      return { t, b };
    };
    const STEP = 0.005;
    const samp: { s: number; t: number; b: number; fin: boolean; rt: number; rb: number }[] = [];
    let yc = 0, hMin = Infinity, started = false, sEnd = 1;
    for (let k = 0; k <= 80; k++) {
      const inBody = k <= 30; // s ≤ 1
      const ss = inBody ? 0.85 + k * STEP : 1 + (k - 30) * STEP;
      const cb = contour(Math.min(1, ss));
      if (inBody) yc = (cb.t + cb.b) / 2;
      const r = run(ss, yc);
      const okRun = !!r && r.t - r.b < hBody * 0.6 && r.t - r.b > 0.02 * L;
      if (inBody) {
        // 体の段がある所：体とひれの段の帯の大きい方（和）
        const fin = okRun && r!.t - r!.b >= cb.t - cb.b;
        if (fin) { started = true; hMin = Math.min(hMin, r!.t - r!.b); }
        if (started && !okRun) { started = false; break; }
        samp.push(okRun ? { s: ss, t: Math.max(cb.t, r!.t), b: Math.min(cb.b, r!.b), fin: started, rt: r!.t, rb: r!.b } : { s: ss, t: cb.t, b: cb.b, fin: false, rt: 0, rb: 0 });
      } else {
        if (!started || !okRun) break;
        const h = r!.t - r!.b;
        // 尾びれが広がり始めたら（最も細い所から 2 割増し）終わり
        if (h > hMin * 1.2) break;
        hMin = Math.min(hMin, h);
        yc = (r!.t + r!.b) / 2;
        samp.push({ s: ss, t: r!.t, b: r!.b, fin: true, rt: r!.t, rb: r!.b });
        sEnd = ss;
      }
    }
    if (started && sEnd > 1.012) {
      // 体の段の丸く細った終わりと、ひれの段の帯の始まりの間がくびれないよう、0.85 の輪郭と帯の始まりを結ぶ線より内へ入れない
      const i0 = samp.findIndex((p) => p.fin);
      const p0 = samp[0], p1 = samp[i0];
      if (d.rim && !OFF.has('contourfin')) {
        // 背びれ・しりびれの後ろの端が尾柄の帯に混ざると、体の輪郭がとがる（マダイ）。いちばん細い所までを結ぶ線で切る
        let e = i0;
        for (let i = i0; i < samp.length; i++) if (samp[i].t - samp[i].b < samp[e].t - samp[e].b) e = i;
        const pe = { ...samp[e] }, tol = 0.012 * L;
        for (let i = 1; i < e; i++) {
          const q = samp[i], f = (q.s - p0.s) / Math.max(1e-6, pe.s - p0.s), t = p0.t + (pe.t - p0.t) * f + tol * (1 - f), b = p0.b + (pe.b - p0.b) * f - tol * (1 - f);
          if (q.t > t) { q.t = t; q.rt = Math.min(q.rt, t); }
          if (q.b < b) { q.b = b; q.rb = Math.max(q.rb, b); }
        }
      }
      for (let i = 1; i < i0; i++) {
        const f = (samp[i].s - p0.s) / Math.max(1e-6, p1.s - p0.s);
        samp[i].t = Math.max(samp[i].t, p0.t + (p1.t - p0.t) * f);
        samp[i].b = Math.min(samp[i].b, p0.b + (p1.b - p0.b) * f);
      }
      // 和の輪郭をならす（帯の始まりの段差を消す）
      const sm = samp.map((p, i) => {
        let t = 0, b = 0, n = 0;
        for (let j = Math.max(0, i - 3); j <= Math.min(samp.length - 1, i + 3); j++) { t += samp[j].t; b += samp[j].b; n++; }
        return { s: p.s, t: t / n, b: b / n };
      });
      // 色を取る帯（ひれの段の実際の帯）
      const runs = samp.filter((p) => p.fin);
      sSwitch = runs[0].s;
      uvRun = (s: number) => {
        let i = 0;
        while (i < runs.length - 2 && runs[i + 1].s < s) i++;
        const a = runs[i], c = runs[Math.min(runs.length - 1, i + 1)];
        const f = Math.min(1, Math.max(0, (s - a.s) / Math.max(1e-6, c.s - a.s)));
        return { t: a.rt + (c.rt - a.rt) * f, b: a.rb + (c.rb - a.rb) * f };
      };
      sts = sts.filter((p) => p.s < 0.85).concat(sm);
      sMax = sEnd;
    }
  }
  let sPed = 1;
  if (sMax > 1) sPed = sMax;
  else {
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
    if (form.ped && !OFF.has('pedfix')) sPed = form.ped; // 尾柄の端の決め打ち（ピラルクー）
  }
  // ジンベエザメの頭（form.head）：板の吻は尖って高さが無いので、頭を上下に平たい板にし、吻端は切り落とした平らな面にする。
  // 腹の線は吻端から板の腹へまっすぐ下り、背は頭の後ろ（sHead〜sBack）で板の高さへ急に上がる。
  // 色（UV）は板の元の輪郭へ割り戻して取る（形だけ変え、模様は板のまま）
  // 輪郭のくぼみを包絡で埋める（form.hullTop / hullBot。?off=hull で前の版）。上側の凸包を s で引く
  const hullOf = (range: [number, number] | undefined, top: boolean) => {
    if (!range || OFF.has('hull')) return null;
    const [h0, h1] = range, N = 60;
    const pts: [number, number][] = [];
    for (let k = 0; k <= N; k++) { const s = h0 + ((h1 - h0) * k) / N, c = contour(s); pts.push([s, top ? c.t : -c.b]); }
    // 上側の凸包（単調鎖）
    const H: [number, number][] = [];
    for (const p of pts) {
      while (H.length >= 2) {
        const [a, b] = [H[H.length - 2], H[H.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0) H.pop(); else break;
      }
      H.push(p);
    }
    return (s: number) => {
      if (s <= h0 || s >= h1) return null;
      let i = 0;
      while (i < H.length - 2 && H[i + 1][0] < s) i++;
      const f = (s - H[i][0]) / Math.max(1e-6, H[i + 1][0] - H[i][0]);
      const v = H[i][1] + (H[i + 1][1] - H[i][1]) * f;
      return top ? v : -v;
    };
  };
  const hullT = hullOf(form.hullTop, true), hullB = hullOf(form.hullBot, false);
  const headAt = (s: number) => {
    const c = contour(s);
    const hd = form.head;
    if ((hullT || hullB) && !hd) {
      const t = hullT?.(s), b = hullB?.(s);
      return { t: t != null ? Math.max(c.t, t) : c.t, b: b != null ? Math.min(c.b, b) : c.b, t0: c.t, b0: c.b };
    }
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
  // 部位ごとの断面（shapes.ts の SECTION。?off=section で前の版：頭から尾まで同じ断面）
  const SEC = flat || d.puff || (FIN_FRINGE[d.id] && !d.srcfin) || OFF.has('section') ? null : sectionOf(d.id, grp);
  const rawWidth = (s: number) => {
    const { t, b } = contour(s);
    let hh = Math.max(0, (t - b) / 2);
    if (form.core) hh = Math.min(hh, form.core * L);
    let w = formK(form, s) * hh;
    if (form.maxW) w = Math.min(w, form.maxW * L);
    if (form.nose && s < form.nose && !OFF.has('nose')) { const f = Math.max(0, s / form.nose); w *= 1 - (1 - f) * (1 - f); }
    else if (SEC && !form.head && !form.hammer && s < SEC.nose[0]) { const f = 1 - Math.max(0, s / SEC.nose[0]); w *= SEC.nose[1] + (1 - SEC.nose[1]) * Math.sqrt(1 - f * f); }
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
  const wPed0 = baseWidth(Math.min(sMax, sPed));
  // 尾柄の後ろ 15% は、体の太さから尾びれの付け根の厚さへなめらかに細る（太い体からいきなり薄い膜にしない）
  // 尾柄の端（尾びれの付け根）の厚さ：最大の幅の 15%（実物の尾柄は付け根でも少し厚みがあり、尾びれの膜へ続けて細る）
  const finRoot = OFF.has('taper') ? 0.006 * L : Math.max(0.006 * L, Math.min(0.016 * L, wMax * 0.15));
  const taper = (s: number, w: number) => {
    const s0 = Math.min(sPed, sMax) - 0.15;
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

  // 体の表面の横の位置（s と高さ y で。ロフトの断面と同じ式）。輪郭の外は 0
  const fringeD = OFF.has('fringe') || d.srcfin ? undefined : FIN_FRINGE[d.id];
  const puff = d.puff;
  const puffAt = (x: number, y: number) => {
    const q = puff!, gx = Math.min(q.w - 1e-4, Math.max(0, ((x - d.plate.left) / (d.plate.right - d.plate.left)) * q.w)), gy = Math.min(q.h - 1e-4, Math.max(0, ((d.plate.top - y) / (d.plate.top - d.plate.bottom)) * q.h));
    const i = Math.floor(gx), j = Math.floor(gy), f = gx - i, k = gy - j, Z = (a: number, b: number) => q.z[b * (q.w + 1) + a];
    return ((Z(i, j) * (1 - f) + Z(i + 1, j) * f) * (1 - k) + (Z(i, j + 1) * (1 - f) + Z(i + 1, j + 1) * f) * k) * (q.max / 255);
  };
  // ---- 部位ごとの断面：いちばん太い高さ c（−1＝腹 … 1＝背）と、そこから背・腹への細り方が、頭・胴・尾で変わる。
  // 写真の正面（タテジマキンチャクダイ・ゴマモンガラ・メガネモチノウオ・サザナミフグなど）では、頭は頬とえらぶた（下 1/3）が
  // いちばん太く、背へ向かって細る。上下対称の卵形・ひし形ではない
  const secAt = (s: number) => {
    const S = SEC!, m = (q: [number, number, number]) => {
      const f = s < 0.45 ? Math.min(1, Math.max(0, (s - 0.18) / 0.27)) : Math.min(1, (s - 0.45) / 0.45), k = f * f * (3 - 2 * f);
      return s < 0.45 ? q[0] + (q[1] - q[0]) * k : q[1] + (q[2] - q[1]) * k;
    };
    return { c: m(S.c), nt: m(S.nt), nb: m(S.nb) };
  };
  const boxK = (s: number) => {
    if (!SEC?.box) return 0;
    const sm = (f: number) => { const x = Math.min(1, Math.max(0, f)); return x * x * (3 - 2 * x); };
    return sm((s - 0.02) / 0.16) * (1 - sm((s - 0.72) / 0.2));
  };
  const boxQ = (v: number) => { // 箱の断面：高さ v での幅の割合
    const B = SEC!.box!;
    for (let i = 0; i < B.length - 1; i++) if (v <= B[i][0] && v >= B[i + 1][0]) { const f = (B[i][0] - v) / Math.max(1e-6, B[i][0] - B[i + 1][0]); return B[i][1] + (B[i + 1][1] - B[i][1]) * f; }
    return 0;
  };
  const boxP = (g: number) => { // 箱の断面の輪郭を長さで等分した点（g：0＝背の正中 〜 1＝腹の正中）
    const B = SEC!.box!, len = B.slice(1).map((q, i) => Math.hypot(q[0] - B[i][0], q[1] - B[i][1])), T = len.reduce((a, q) => a + q, 0);
    let r = g * T, i = 0;
    while (i < len.length - 1 && r > len[i]) { r -= len[i]; i++; }
    const f = Math.min(1, r / Math.max(1e-6, len[i]));
    return { v: B[i][0] + (B[i + 1][0] - B[i][0]) * f, q: B[i][1] + (B[i + 1][1] - B[i][1]) * f };
  };
  const secQ = (s: number, v: number) => {
    const { c, nt, nb } = secAt(s), n = v >= c ? nt : nb, f = v >= c ? (v - c) / (1 - c) : (c - v) / (1 + c);
    const e = Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, f), n)), 1 / n), k = boxK(s);
    return k > 0 ? e + (boxQ(v) - e) * k : e;
  };
  const sEye = d.eye ? sOf(d.eye.x) : -1;
  const sGill = SEC && d.pect ? sOf(d.pect.hx) - 0.012 : -1;
  const gillOk = !!SEC && SEC.gill > 0 && sEye > 0 && sGill > sEye + 0.05 && sGill < 0.42;
  /** 断面の上の起伏：えらぶた（後ろの縁で一段落ちる）・眼窩のふくらみ・目の前の頬のくぼみ。戻り値は足す量（m） */
  const relief = (s: number, y: number, v: number, w: number) => {
    if (!SEC) return 0;
    let o = 0;
    if (gillOk && s < sGill + 0.03 && s > sEye) {
      const up = Math.min(1, (s - sEye) / (sGill - sEye)), dn = s > sGill ? Math.max(0, 1 - (s - sGill) / 0.022) : 1;
      const win = Math.max(0, 1 - Math.pow(Math.abs(v + 0.15) / 0.85, 4));
      o += SEC.gill * w * up * up * dn * win;
    }
    if (d.eye && SEC.orb > 0) {
      const r = d.eye.r, q = Math.hypot(xHead - s * L - d.eye.x, y - d.eye.y) / (r * 2.1);
      if (q < 1) o += SEC.orb * r * (1 - q * q) ** 2;
      const q2 = Math.hypot(xHead - s * L - (d.eye.x + r * 1.9), (y - (d.eye.y - r * 1.2)) * 0.9) / (r * 2.2);
      if (q2 < 1 && SEC.gill > 0) o -= 0.06 * w * (1 - q2 * q2) ** 2;
    }
    return o;
  };
  const latAt = (s: number, y: number) => {
    if (puff) return puffAt(xHead - s * L, y);
    const { t, b } = contour(s);
    const yc = (t + b) / 2, hh = Math.max(1e-5, (t - b) / 2);
    if (Math.abs(y - yc) >= hh) return 0;
    const w = Math.max(1e-5, halfWidth(s));
    if (SEC) { const v = (y - yc) / hh, q = secQ(s, v); return Math.max(0, w * q + relief(s, y, v, w) * Math.min(1, q * 3)); }
    const yn = Math.abs(y - yc) / hh, n = y >= yc ? form.nTop : form.nBot;
    let lat = w * Math.pow(Math.max(0, 1 - Math.pow(yn, n)), 1 / n);
    if (fringeD) {
      const fd = fringeAt(fringeD.d, s), fa = fringeAt(fringeD.a, s);
      if (fd > 0 || fa > 0) {
        const ct = t - fd * (t - b), cb = b + fa * (t - b);
        const ycC = (ct + cb) / 2, hhC = Math.max(1e-5, (ct - cb) / 2);
        const ynC = Math.min(1, Math.abs(y - ycC) / hhC);
        const nn = y >= ycC ? form.nTop : form.nBot;
        const m = Math.pow(Math.max(0, 1 - Math.pow(ynC, nn)), 1 / nn);
        // 断面の角 a での sin（|c| = yn^(n/2)）
        const sn = Math.sqrt(Math.max(0, 1 - Math.pow(yn, n)));
        lat = Math.max(Math.min(w, 0.0025 * L) * Math.pow(sn, 0.3), w * m);
      }
    }
    return lat;
  };

  // ---- 前の面の色（?off=frontuv で前の版）
  // 吻端の近く（前を向いた面）は、板の先端の数列（唇・口の暗い色、ひげ・縁の伸びた画素）が顔いっぱいに広がり、
  // 前から見ると顔が黒褐色や灰白色のかたまりになった（ヤシャハゼ・ギギ・コクテンフグ）。
  // 横からはほぼ真横向きに見えない（輪郭が 45° より立っている）区間 s＜sF は、少し後ろの列 sF の色（高さはその列の輪郭に割り戻す）を取る
  let sF = 0;
  if (!flat && !form.head && !OFF.has('frontuv')) {
    const rad = (q: number) => { const c = contour(q); return ((c.t - c.b) / 2 + halfWidth(q)) / 2; };
    const ds = 0.0025;
    for (let q = 0; q < 0.08; q += ds) {
      sF = q;
      if ((rad(q + ds) - rad(q)) / (ds * L) < 0.8) break;
    }
    sF = Math.min(0.05, Math.max(0.012, FRONT_S[d.id] ?? sF));
    if (d.eye && FRONT_S[d.id] === undefined) sF = Math.min(sF, Math.max(0, sOf(d.eye.x) - 0.04));
  }
  const topIn = OFF.has('topin') ? 0 : TOP_IN[d.id] ?? 0;
  const frontS = (s: number) => (s < sF ? sF * 0.8 + 0.2 * s : s);

  const A: Arrays = { pos: [], nor: [], uv: [], uvb: [], s: [], kind: [], fin: [], hinge: [], join: [], idx: [] };
  const vert = (x: number, y: number, z: number, U: number, V: number, s: number, kind: number, fin = 0, h: number[] = [0, 0, 0, 0]) => {
    A.pos.push(x, y, z);
    A.nor.push(0, 0, 0);
    A.uv.push(U, V);
    A.s.push(s);
    A.kind.push(kind);
    A.fin.push(fin);
    A.hinge.push(...h);
    A.uvb.push(U, V);
    A.join.push(1, 0.01, 0, 0);
    return A.s.length - 1;
  };

  // 口の暗い線（form.head）：前の面での高さ（頭の半分の高さに対する割合）と色（板に描かれた目の瞳の色）
  const MOUTH = [-0.34, -0.12];
  const mouthU = u(form.eyeAt?.[0] ?? d.eye?.x ?? xHead), mouthV = vBody(form.eyeAt?.[1] ?? d.eye?.y ?? 0);
  // ---- 体（ロフト）
  const NS = 56, NR = SEC?.box ? 48 : 36;
  const ring0 = A.s.length;
  const fringe = OFF.has('fringe') || d.srcfin ? undefined : FIN_FRINGE[d.id];
  const finT = 0.0025 * L; // 体に混ざったひれの所の厚さ（半分）
  // 輪の並び。尾柄を延ばした時は 1 より先にも置き、色の段を切り替える s には輪を 2 つ（体の段・ひれの段）置く
  const rings: { s: number; fin: boolean }[] = [];
  {
    const ss: number[] = [];
    for (let i = 0; i <= NS; i++) {
      const q = i / NS;
      ss.push(q < 0.3 ? 0.3 * Math.pow(q / 0.3, 1.6) : q); // 頭の近くを細かく
    }
    if (gillOk) ss.push(sGill - 0.004, sGill + 0.006, sGill + 0.014, sGill + 0.023);
    if (SEC && d.eye && SEC.orb > 0 && sEye > 0) for (const q of [-1.6, -1, -0.4, 0.2, 0.8, 1.4]) { const v = sEye + (q * d.eye.r) / L; if (v > 0.004) ss.push(v); }
    ss.sort((a, b) => a - b);
    for (let i = ss.length - 2; i > 0; i--) if (ss[i + 1] - ss[i] < 0.0015) ss.splice(i, 1);
    if (sMax > 1) {
      const n = Math.max(2, Math.ceil((sMax - 1) * NS * 1.5));
      for (let k = 1; k <= n; k++) ss.push(1 + ((sMax - 1) * k) / n);
    }
    for (const v of ss) {
      if (Math.abs(v - sSwitch) < 1e-4) continue;
      if (v > sSwitch && !rings.some((r) => r.fin)) rings.push({ s: sSwitch, fin: false }, { s: sSwitch, fin: true });
      rings.push({ s: v, fin: v > sSwitch });
    }
  }
  if (puff) {
    // 曲がった体：横から見た絵の輪郭を、その場所の太さで左右へふくらませた面（表と裏）
    rings.length = 0;
    const { w: gw, h: gh, z: gz } = puff;
    for (const side of [1, -1]) {
      const base = A.s.length;
      for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++) {
        const x = d.plate.left + ((d.plate.right - d.plate.left) * i) / gw, y = d.plate.top - ((d.plate.top - d.plate.bottom) * j) / gh;
        vert(side * gz[j * (gw + 1) + i] * (puff.max / 255), y, zOf(x), u(x), vBody(y), sOf(x), KIND.body);
      }
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const o = j * (gw + 1) + i, a = base + o, b = a + 1, c = a + gw + 1, e = c + 1;
        if (!(gz[o] || gz[o + 1] || gz[o + gw + 1] || gz[o + gw + 2])) continue;
        side > 0 ? A.idx.push(a, b, c, b, e, c) : A.idx.push(a, c, b, b, c, e);
      }
    }
  }
  const sJaw = d.jaw ? sOf(P.left - (d.jaw.x * (P.left - P.right)) / P.w) : 0;
  if (d.jaw) { while (rings.length && rings[0].s < sJaw + 1e-4) rings.shift(); rings.unshift({ s: sJaw, fin: false }); }
  const dupRing = rings.findIndex((r) => r.fin); // ひれの段の最初の輪（前の輪と同じ位置）
  for (const ring of rings) {
    const s = ring.s;
    const x = xHead - s * L;
    const { t, b, t0, b0 } = headAt(s);
    const yc = (t + b) / 2, hh = Math.max(1e-5, (t - b) / 2);
    const w = Math.max(1e-5, halfWidth(s));
    const toPlate = (y: number) => (t === t0 && b === b0 ? y : b0 + ((y - b) / Math.max(1e-6, t - b)) * (t0 - b0));
    // 色を取る輪郭：延ばした尾柄の近くでは、体の段（またはひれの段の帯）の実際の高さに正規化して取る（板の外の透明な画素を取らない）
    const uvc = uvRun && s >= 0.85 ? (ring.fin ? uvRun(s) : contourB(s)) : null;
    for (let j = 0; j < NR; j++) {
      const a = (j / NR) * Math.PI * 2; // 0＝背、π＝腹
      const c = Math.cos(a), sn = Math.sin(a);
      const n = c >= 0 ? form.nTop : form.nBot;
      let y = yc + hh * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      let lat = w * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      if (SEC) {
        const g = secAt(s), m = c >= 0 ? g.nt : g.nb;
        let v = c >= 0 ? g.c + (1 - g.c) * Math.pow(c, 2 / m) : g.c - (1 + g.c) * Math.pow(-c, 2 / m), q = Math.pow(Math.abs(sn), 2 / m);
        const kb = boxK(s);
        if (kb > 0) { const e = boxP(Math.min(a, 2 * Math.PI - a) / Math.PI); v += (e.v - v) * kb; q += (e.q - q) * kb; }
        y = yc + hh * v;
        const sg = Math.abs(sn) < 1e-6 ? 0 : Math.sign(sn);
        lat = sg * Math.max(0, w * q + relief(s, y, v, w) * Math.min(1, q * 3));
      }
      if (flat && form.trunk && !OFF.has('flatsec')) {
        // 平たい魚の断面：中央の胴（幅 trunk）は厚く、翼は薄い（wing）。背（nTop）は丸く盛り上がり、腹は under の割合で低い。
        // 左右の翼は同じ形（前の版は板の上下＝左右の翼で nTop と nBot が入れ替わり、左右で厚さが違っていた）
        y = yc + hh * c;
        const gT = Math.exp(-(((hh * Math.abs(c)) / (form.trunk * L)) ** 2));
        const wing = form.wing ?? 0.25;
        lat = w * Math.sign(sn) * (wing + (1 - wing) * gT) * Math.pow(Math.abs(sn), 2 / (sn >= 0 ? form.nTop : form.nBot)) * (sn < 0 ? form.under ?? 1 : 1);
        if (form.knob && sn > 0) { const [ks, ky, kr, kh] = form.knob, q = ((s - ks) ** 2 + (Math.abs(y - yc) / L - ky) ** 2) / (kr * kr); lat += kh * L * Math.exp(-q); } // 目と噴水孔の盛り上がり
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
        // 上の面の色を板の縁から少し内側で取る種（TOP_IN。?off=topin で前の版）：板の背の縁の数画素が明るい・縞の種で、
        // 上から見ると背の正中に白い線や明るい継ぎ目、規則的な横縞が出た（カツオ・カエルアンコウ・オオセ・シーラカンス）
        const ti = topIn * (1 - Math.min(1, th / 0.25));
        const yArc = t - (th + ti) * (t - b);
        const k = Math.abs(c), m = Math.min(1, Math.max(0, (k - 0.75) / 0.23));
        yUV += (yArc - yUV) * m * m * (3 - 2 * m) * 0.7;
      }
      // 口（ジンベエザメ）：吻端の前面の腹側を、板の瞳の暗い色に（前から見て頭の幅いっぱいの暗い横線）
      if (form.head && !OFF.has('wshead')) {
        // 口：吻端から口の端（s＜mouth）まで、横から回り込む暗い線（前の面は下の格子で同じ高さに描く）
        const dyN = (y - yc) / hh;
        if (s < (form.mouth ?? 0) * (1 - 0.5 * Math.abs(sn) ** 8) && dyN > MOUTH[0] && dyN < MOUTH[1]) { vert(lat, y, zOf(x), mouthU, mouthV, s, KIND.body); continue; }
      } else if (form.mouth && d.eye && s < form.mouth && c < 0.25) { vert(lat, y, zOf(x), u(d.eye.x), vBody(d.eye.y), s, KIND.body); continue; }
      if (uvc) yUV = (uvc.t + uvc.b) / 2 + ((yUV - yc) / hh) * ((uvc.t - uvc.b) / 2) * 0.94;
      if (s < sF && !uvc) {
        const sU = frontS(s), cU = contourB(sU);
        // 高さは実際の高さのまま取る（輪ごとに列の全高を割り戻すと、色が先端へ放射状に縮んで、くさび形の模様になった。?off=facey で前の版）
        const yN = cU.b + ((yUV - b) / Math.max(1e-6, t - b)) * (cU.t - cU.b), mg = 0.04 * (cU.t - cU.b);
        const yR = Math.min(cU.t - mg, Math.max(cU.b + mg, yUV));
        vert(lat, y, zOf(x), u(xHead - sU * L), vBody(OFF.has('facey') ? yN : yR), s, KIND.body);
        continue;
      }
      // 箱形の体（ハコフグ）：上の面は板の縁の内側の色を取り（縁の画素の伸びた横縞を出さない）、
      // 前の面は横の位置で列をずらす（同じ列を取ると前から見て横縞の帯になった）。?off=boxuv で前の版
      let xU = x;
      if (form.boxUV && !OFF.has('boxuv')) {
        const [inset, sF] = form.boxUV;
        yUV = yc + (yUV - yc) * (1 - inset * Math.pow(Math.abs(c), 1.5));
        if (s < sF) {
          const fw = 1 - s / sF, lw = Math.min(1, Math.abs(lat) / w);
          xU = xHead - (s * (1 - fw) + fw * (sF * 0.9 + 0.12 * (1 - lw))) * L;
        }
      }
      vert(lat, y, zOf(x), u(xU), uvc ? (ring.fin ? vFin(yUV) : vBody(yUV)) : vBody(toPlate(yUV)), s, KIND.body);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    if (i + 1 === dupRing) continue; // 色の段の切り替え（同じ位置の輪どうし）はつながない
    for (let j = 0; j < NR; j++) {
      const a = ring0 + i * NR + j, b = ring0 + i * NR + ((j + 1) % NR), c = a + NR, e = b + NR;
      A.idx.push(a, c, b, b, c, e);
    }
  }
  // 吻端と尾柄の端をふさぐ
  for (const end of puff ? [] : [0, rings.length - 1]) {
    const s = rings[end].s;
    const x = xHead - s * L;
    const { t, b, t0, b0 } = headAt(s);
    const yc = (t + b) / 2;
    const face = end === 0 && form.head && !OFF.has('wshead');
    const dark = end === 0 && form.mouth && d.eye && !face; // 口のある吻端は中心も口の色
    const uvc = end > 0 && uvRun && rings[end].fin ? uvRun(s) : null;
    // 平らな吻端（form.head）：ふさぎは少し奥に（前の面は下で横縞の格子で作る）
    const sU = end === 0 && !dark ? frontS(s) : s, cU = contourB(sU);
    const tip = vert(0, yc, zOf(x) + (end === 0 ? (face ? -0.003 : 0.004) * L : 0), dark ? u(d.eye!.x) : sU !== s ? u(xHead - sU * L) : u(x), dark ? vBody(d.eye!.y) : uvc ? vFin((uvc.t + uvc.b) / 2) : sU !== s ? vBody(OFF.has('facey') ? (cU.t + cU.b) / 2 : Math.min(cU.t, Math.max(cU.b, yc))) : vBody((t0 + b0) / 2), s, KIND.body);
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
    // 背・しり・腹びれの厚さを付け根から縁まで一様に細らせる（くさび形。?off=finwedge で前の版）。
    // 前の版は付け根のすぐ上（0.015L）で膜の厚さになり、真正面・真上から見ると膜が線にもならず消えて、
    // 揺れで横へずれたひれの先だけが体から離れた点・破片に見えた（ハタンポの背びれ、キンギョハナダイの腹びれ）
    const wedge = joins && !OFF.has('finwedge') && FIN_WEDGE.has(d.id);
    // 列ごとの、体の輪郭から外のひれの縁までの距離（上と下）
    const colExt = (x: number, s: number) => {
      const c = contour(Math.min(sMax, Math.max(0, s)));
      let up = 0, dn = 0;
      const N = 120;
      for (let k = 1; k <= N; k++) {
        const yU = c.t + ((fy0 - c.t) * k) / N, yD = c.b - ((c.b - fy1) * k) / N;
        if (yU <= fy0 && alphaAt(u(x), vFin(yU)) > 0.3) up = yU - c.t;
        if (yD >= fy1 && alphaAt(u(x), vFin(yD)) > 0.3) dn = c.b - yD;
      }
      return { up, dn };
    };
    const extCols: { up: number; dn: number }[] = [];
    if (wedge) for (let i = 0; i <= GX; i++) { const x = fx0 + (fx1 - fx0) * (i / GX); extCols.push(colExt(x, sOf(x))); }
    // 腹びれ（対）：[s0, s1] の範囲の体より下のひれを、左右の 2 枚に分けて外へ開く（?off=pelvic で前の版）
    const pel = OFF.has('pelvic') ? undefined : PELVIC[d.id];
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
      // 素材の輪郭から作ったひれの段（srcfin）は魚の全体が入っているので、胴の中にすっぽり隠れる区画は作らない
      if (any && d.srcfin && !puff) {
        const sa = sOf(fx0 + (fx1 - fx0) * (i / GX)), sb = sOf(fx0 + (fx1 - fx0) * ((i + 1) / GX));
        const ya = fy0 + (fy1 - fy0) * (j / GY), yb = fy0 + (fy1 - fy0) * ((j + 1) / GY);
        if (Math.min(sa, sb) >= 0.02 && Math.max(sa, sb) <= Math.min(sMax, 0.97)) {
          const ca = contour(sa), cb2 = contour(sb), m = flat ? 0.03 : 0.12;
          if (Math.max(ya, yb) < Math.min(ca.t - m * (ca.t - ca.b), cb2.t - m * (cb2.t - cb2.b)) && Math.min(ya, yb) > Math.max(ca.b + m * (ca.t - ca.b), cb2.b + m * (cb2.t - cb2.b))) any = false;
        }
      }
      // 延ばした尾柄の中にすっぽり入る膜の区画は作らない（体の面と重なってちらつかない）
      if (any && sMax > 1) {
        const xa = fx0 + (fx1 - fx0) * (i / GX), xb = fx0 + (fx1 - fx0) * ((i + 1) / GX);
        const ya = fy0 + (fy1 - fy0) * (j / GY), yb = fy0 + (fy1 - fy0) * ((j + 1) / GY);
        const sa = sOf(xa), sb = sOf(xb);
        if (Math.min(sa, sb) >= sSwitch && Math.max(sa, sb) <= sMax) {
          const ca = contour(sa), cb2 = contour(sb);
          const m = 0.15;
          const top = Math.min(ca.t - m * (ca.t - ca.b), cb2.t - m * (cb2.t - cb2.b)), bot = Math.max(ca.b + m * (ca.t - ca.b), cb2.b + m * (cb2.t - cb2.b));
          if (Math.max(ya, yb) < top && Math.min(ya, yb) > bot) any = false;
        }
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
        let th: number;
        if (!joins || OFF.has('tailjoin')) {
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
          th = edgeT + Math.max(0, baseT - edgeT) * Math.exp(-dist / (s >= 0 && s <= 1 ? 0.015 : 0.045));
        } else {
          // つなぎ目：尾柄の端（体の終わり sMax）で、体の太さと尾びれの膜の厚さが段にならないようにする。
          // ・尾びれの厚さは体の終わりの太さそのものから始める（前は 0.02 先の値から始まり、付け根で 4 割薄く段になった）
          // ・付け根からの距離は上下も数える（尾柄の高さより上下の葉は、尾柄の太さのまま厚くならない）
          // ・付け根の断面は体の終わりの断面と同じ形（上下の端ほど薄い）。そこから後ろへ細る
          if (s >= 0 && s <= sMax) {
            const c = contour(s);
            dist = Math.max(0, y - c.t, c.b - y) / L;
            baseT = Math.min(halfWidth(s) * 0.12, 0.003 * L);
            th = edgeT + Math.max(0, baseT - edgeT) * Math.exp(-dist / 0.015);
            if (wedge && dist > 0) {
              const e = extCols[i], H = y > c.t ? e.up : e.dn;
              if (H > 0) {
                const f = Math.min(1, (dist * L) / H);
                const root = Math.min(halfWidth(s) * 0.22, 0.0045 * L);
                th = Math.max(th, edgeT + Math.max(0, root - edgeT) * Math.pow(1 - f, 1.3));
              }
            }
          } else if (s > sMax) {
            const rootT = Math.max(Math.min(halfWidth(sMax) * 0.12, 0.003 * L), latAt(sMax, y));
            th = edgeT + Math.max(0, rootT - edgeT) * Math.exp(-(s - sMax) / 0.045);
            dist = s - sMax + 0.02; // 揺れの量（前と同じ。尾柄の端から数える）
          } else {
            dist = -s + 0.02;
            th = edgeT + Math.max(0, halfWidth(0) - edgeT) * Math.exp(-dist / 0.045);
          }
        }
        let xo = side * th;
        if (pel && s > pel[0] - 0.03 && s < pel[1] + 0.03) {
          const c = contour(Math.min(1, Math.max(0, s)));
          if (y < c.b) {
            const f = Math.min(1, (s - (pel[0] - 0.03)) / 0.03, ((pel[1] + 0.03) - s) / 0.03);
            xo += side * (c.b - y) * Math.tan(pel[2]) * f * f * (3 - 2 * f);
          }
        }
        vert(xo, y, zOf(x), u(x), vFin(y), s, KIND.fin, dist);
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
    const pectJoin = joins && !OFF.has('pectroot') && swimKind !== 'shk';
    const pectLen = Math.abs(zOf(p.x1) - zOf(p.x0));
    for (const side of [1, -1]) {
      const base = A.s.length;
      const wH = halfWidth(sH);
      // 付け根の高さでの体の表面の横位置（断面の形から）
      const yc = (cH.t + cH.b) / 2, hh = Math.max(1e-5, (cH.t - cH.b) / 2);
      const yn = Math.min(0.98, Math.abs(hy - yc) / hh);
      const n = hy >= yc ? form.nTop : form.nBot;
      const surf = SEC ? latAt(Math.min(sMax, sH), yc + Math.sign(hy - yc) * yn * hh) : wH * Math.pow(1 - Math.pow(yn, n), 1 / n);
      // 付け根は体の表面の少し内側（隙間が見えないように、根元を体に埋める）
      const pose = OFF.has('pect-' + d.id) ? undefined : (!OFF.has('wing') && WING_POSE[d.id]) || PECT_POSE[d.id]; // ?off=pect-<id> で種ごとの姿勢を切った前の版
      const lift = (pose?.lift ?? 0) * L;
      const hz = zOf(p.hx), hx = side * surf * 0.96;
      // ?off=pectfold：既定の開きを前の版（0.3）に。実物は泳ぐ間、胸びれを体の側面にほぼ沿わせて後ろ上方へ寝かせる
      // （前・上から見て耳・翼のように張り出した：レビュー）
      const fold = !OFF.has('pectfold') && swimKind !== 'shk';
      const splay = pose?.splay ?? (fold ? 0.13 : 0.3), droop = 0.18; // 泳いでいる時の胸びれは体に沿って斜め後ろ（開きすぎない） // 開き（rad）と下がり
      // 付け根が体の下の方にある胸びれ（サメ・イワシ・コイ・サケなど）は、下へ垂らさず横へ開く。
      // ひれの上の縁を付け根に残し、下の部分ほど外へ回す（真下に付いて見えないように。ユーザー確認）
      const yrel = (hy - cH.b) / Math.max(1e-6, cH.t - cH.b);
      // サメ・エイ型の胸びれは水平に張り出した翼。横の画像には斜めの細い影しか写らないので、
      // ほぼ水平（約 20° 下）まで回し、横の長さを影の高さの 1.8 倍に戻す（実物の比率）
      const shark = swimKind === 'shk' && !OFF.has('sharkfin');
      const roll = pose?.roll ?? (shark ? 1.22 : Math.min(1, Math.max(0, (0.45 - yrel) / 0.35)) * (fold ? 0.3 : 0.8));
      const span = shark ? 1.8 : 1;
      const up = !!pose?.up;
      const edge = pose?.edge ?? 0; // 付け根の列の高さ（板の胸びれの上の縁 0 〜下の縁 1）。その上は体の側面に沿わせる
      const dih = pose?.dih ?? 0; // 後ろへ行くほど上げる（+）・下げる（−）傾き（droop を打ち消して水平に保つ）
      // 断面が高さで変わる体（SEC）では、付け根の上の縁の所の体の表面から始める（下ぶくれの体で、上の縁が体から浮かないように）
      const root0 = 0.96 * (SEC && pectJoin && roll > 0 && !up ? Math.min(surf, Math.max(0.3 * surf, latAt(Math.min(sMax, sH), Math.min(cH.t, p.y0 - edge * (p.y0 - p.y1))))) : surf);
      for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
        const x = p.x0 + (p.x1 - p.x0) * (i / GX), y = p.y0 + (p.y1 - p.y0) * (j / GY);
        // 付け根からの距離に沿って外へ回す（ヒンジは縦の軸）
        const dz = zOf(x) - hz, dy = y - hy;
        const r = -dz; // 後ろへの長さ
        const zz = hz - r * Math.cos(splay);
        if (shark) {
          // サメの胸びれは上から見た形（後ろへ流れた三角形）を作る。横の画像の影は形の手がかりにならない。
          // 付け根の弦 cR、張り出し sp、先へ行くほど後ろへ流れ（後退角）、先の弦は付け根の 3 割。下へ約 20°
          // ?off=sharkpect2：前から見て細い棒が体幅の 2 倍以上に突き出た（レビュー）。張り出しを短く、付け根の弦を広く、
          // 下へもう少し垂らし、膜に厚み（付け根ほど厚く、先へ薄くなる膨らみ）を付ける
          const sp2 = !OFF.has('sharkpect2');
          const cR = Math.min(0.15 * L, Math.max(0.1 * L, Math.abs(zOf(p.x1) - zOf(p.x0)) * 0.9)) * (sp2 ? 1.12 : 1);
          const sp = Math.min(0.19 * L, Math.max(0.12 * L, Math.abs(p.y1 - p.y0) * 1.6)) * (sp2 ? 0.72 : 1);
          const uu = i / GX, vv = j / GY;
          // 前の縁は外へ行くほど後ろへ（曲がった後退）、後ろの縁は内側へくぼむ。先の弦は付け根の 2 割
          const lead = cR * 1.05 * Math.pow(vv, 1.4);
          const back = lead + uu * cR * (1 - 0.8 * vv) - uu * (1 - uu) * Math.sin(Math.PI * vv) * cR * 0.18;
          const lat = vv * sp;
          // 厚み：前の縁から後ろの縁へ山なりの膨らみ（前寄りが厚い）。付け根で弦の約 1 割、先で 0
          const thick = sp2 ? cR * 0.11 * Math.pow(1 - vv, 1.3) * Math.sin(Math.PI * Math.pow(uu, 0.7)) : 0;
          const xs = hx + side * lat * (sp2 ? 0.9 : 0.94), ys = hy - lat * (sp2 ? 0.44 : 0.34) - uu * 0.01 * L + thick, zs = hz - back;
          // 色は付け根の上の体の色（背の色）。裏も同じ
          const xB = p.hx + (zOf(p.hx + 1e-3) > zOf(p.hx) ? -1 : 1) * back;
          const Ub = u(xB), Vb = vBody(cH.t - (0.1 + (form.pectV ?? 0) * vv) * (cH.t - cH.b)); // pectV：斑点のある種は先へ行くほど下の色（同じ高さだけ取ると縞になる）
          const id = vert(xs, ys, zs, Ub, Vb, sOf(p.hx) + (back / L) * 0.6, KIND.pect, back / L * 0.5, [hx, hy, hz, side]);
          A.uvb[id * 2] = Ub; A.uvb[id * 2 + 1] = Vb;
          continue;
        }
        // up（翼の種）：板の胸びれが付け根から上へ広がる種（トビウオ）。下の縁を付け根に残し、上の部分ほど外へ回す
        const below = up ? Math.max(0, y - p.y1) : Math.max(0, p.y0 - edge * (p.y0 - p.y1) - y); // 付け根の縁からの距離
        let xx = side * root0 + side * (r * Math.sin(splay) + below * span * Math.sin(roll));
        const yy = up ? p.y1 + below * span * Math.cos(roll) - r * Math.sin(droop) * 0.5 + r * dih
          : hy + dy + below - below * span * Math.cos(roll) - r * Math.sin(droop) * 0.5 + r * dih;
        if (pectJoin) {
          // つなぎ目（?off=pectroot）：付け根の列は 1 点（ヒンジ）の横位置に縦に並ぶので、体の表面が細い所（腹側・頭側）では
          // 付け根が体から浮いて隙間が見え、太い所では体に埋まる。付け根の近くは、その高さ・前後の位置の体の表面に付ける。
          // また、ひれの面が体の中に食い込まないよう、付け根より後ろは体の表面より外に置く
          const sV = (zHead0 - zz) / L;
          const surfV = latAt(sV, yy);
          const wR = Math.pow(1 - Math.min(1, r / Math.max(1e-6, 0.3 * pectLen)), 2);
          // 体の輪郭の外（腹や背の縁より外）の点は、表面が無い（0）ので動かさない（中心へ引き込まない）
          if (surfV > 0) {
            let ax = Math.abs(xx) + (surfV * 0.97 - root0) * wR;
            if (pose?.stick) { const q = Math.min(1, r / (pose.stick * pectLen)); ax += (surfV * 0.97 - ax) * (1 - q * q * (3 - 2 * q)); } // 付け根の列を、上から下まで体の表面に付ける
            // 体の面はふくらんでいるので、粗い格子の面が弦で横切って埋まる。後ろほど少し離して、上半分が消えないようにする（?off=pectlift）
            const q = Math.min(1, r / Math.max(1e-6, 0.25 * pectLen)), old = OFF.has('pectlift');
            ax = Math.max(ax, surfV * (old ? 0.97 : 0.97 + 0.04 * q) + (old ? 0.004 : 0.009) * L * q);
            xx = side * ax;
          }
        }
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

  if (d.jaw) { const c = contour(sJaw); addJaws(d.jaw, { vert, idx: A.idx, L, W: P.w, h: P.h, T, k: (P.left - P.right) / P.w, t: c.t, b: c.b, w: halfWidth(sJaw), z: zOf(xHead - sJaw * L), s: sJaw }); }
  if (d.fan) addFans(d.fan, { vert, idx: A.idx, L, plate: P, T, zOf, sOf, latAt, PECT: KIND.pect, FIN: KIND.fin });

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
    const surf = puff ? puffAt(e.x, e.y) : SEC ? latAt(sE, yc + Math.sign(e.y + dyE - yc) * yn * hh) : halfWidth(sE) * Math.pow(1 - Math.pow(yn, n), 1 / n);
    const R = e.r * 1.08, bulge = e.r * (d.eyeb ?? 0.42);
    const eyeJoin = joins && !OFF.has('eyerim');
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
          // つなぎ目（?off=eyerim）：目の縁は、その場所の体の表面に合わせる（吻の方へ細る頭では、中心の高さの幅のままだと
          // 縁の前側が体から浮いて段になり、後ろ側は埋まる）。中ほどの輪は、中心の膨らみから縁へなめらかに移る
          let o = out;
          if (eyeJoin) {
            const local = latAt(sOf(x), y);
            const f = b / NB;
            // 縁が体の輪郭の外に出る所（表面が 0）は合わせない（縁が中心へ落ち込まないように）
            if (local > 0) o = out + (local - surf) * f * f * (3 - 2 * f);
          }
          vert(side * o, y + dyE, zOf(x), u(x), vBody(y), sOf(x), KIND.eye);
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

  // ---- 付け根のなじませ帯（aJoin）：体とひれの境目で、陰影・色・透けが線で切り替わらないようにする（?off=finjoin で前の版）
  // x＝体の輪郭からの距離（体長比。外が正）、y＝帯の幅、z＝その列にひれがあるか（0〜1）、w＝折り返しの向き（上が正）×体長あたりの板の縦の量。尾は 0
  if (d.rim && d.fins && !puff && !OFF.has('finjoin')) {
    const N = 96, f = d.fins, raw: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const sc = (i / N) * sMax, x = xHead - sc * L, c = contour(sc);
      let up = 0, dn = 0;
      for (let k = 1; k <= 48; k++) {
        const yU = c.t + ((f.y0 - c.t) * k) / 48, yD = c.b - ((c.b - f.y1) * k) / 48;
        if (yU <= f.y0 && yU > c.t && alphaAt(u(x), vFin(yU)) > 0.5) up = (yU - c.t) / L;
        if (yD >= f.y1 && yD < c.b && alphaAt(u(x), vFin(yD)) > 0.5) dn = (c.b - yD) / L;
      }
      raw.push([up, dn]);
    }
    const ext = (s: number, q: 0 | 1) => { // 前後の列とならす
      const t = (Math.min(sMax, Math.max(0, s)) / sMax) * N; let a = 0, w = 0;
      for (let k = Math.max(0, Math.floor(t) - 3); k <= Math.min(N, Math.floor(t) + 4); k++) { const g = Math.max(0, 4 - Math.abs(k - t)); a += raw[k][q] * g; w += g; }
      return a / Math.max(w, 1e-6);
    };
    const band = (e: number): [number, number] => { const g = Math.min(1, Math.max(0, (e - 0.006) / 0.02)); return [Math.min(0.055, Math.max(0.012, e * 0.42)), g * g * (3 - 2 * g)]; };
    for (let i = 0; i < A.s.length; i++) {
      const k = A.kind[i]; if (k !== KIND.body && k !== KIND.fin) continue;
      const y = A.pos[i * 3 + 1], s = A.s[i]; if (s < 0) continue;
      const c = contour(Math.min(sMax, s)), up = y > (c.t + c.b) / 2, dir = up ? 1 : -1, d0 = (up ? y - c.t : c.b - y) / L;
      const kv = vBody(L) - vBody(0), [w, g] = band(ext(s, up ? 0 : 1));
      let o = [d0, w, g, dir * kv];
      if (k === KIND.fin) {
        if (s > sMax) {
          o = [Math.max(s - sMax, d0), 0.035, 1, 0];
          A.uvb[i * 2] = u(xHead - (2 * sMax - s) * L); A.uvb[i * 2 + 1] = vBody(Math.min(c.t - 0.1 * (c.t - c.b), Math.max(c.b + 0.1 * (c.t - c.b), y)));
        } else A.uvb[i * 2 + 1] = vBody(y); // 輪郭より外は、材質の側で体の模様を折り返して読む
      } else {
        const e = Math.max(0, sMax - s);
        if (1 - e / 0.035 > g * (1 + d0 / w)) o = [-e, 0.035, 1, 0];
      }
      for (let q = 0; q < 4; q++) A.join[i * 4 + q] = o[q];
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
  g.setAttribute('aJoin', new THREE.Float32BufferAttribute(A.join, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(A.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(A.s, 1));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(A.kind, 1));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(A.fin, 1));
  g.setAttribute('aHinge', new THREE.Float32BufferAttribute(A.hinge, 4));
  g.setAttribute('aUvB', new THREE.Float32BufferAttribute(A.uvb, 2));
  g.setIndex(A.idx);
  g.computeVertexNormals();
  if (dupRing > 0) {
    // 色の段を切り替える輪の対（同じ位置）は法線を平均する（境目に陰の線を出さない）
    const nA = g.attributes.normal as THREE.BufferAttribute;
    const v = new THREE.Vector3(), w2 = new THREE.Vector3();
    for (let j = 0; j < NR; j++) {
      const p = ring0 + (dupRing - 1) * NR + j, q = p + NR;
      v.fromBufferAttribute(nA, p).add(w2.fromBufferAttribute(nA, q)).normalize();
      nA.setXYZ(p, v.x, v.y, v.z); nA.setXYZ(q, v.x, v.y, v.z);
    }
  }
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
    if (form.span && !OFF.has('mantaspan')) {
      // 翼を横へ広げる（?off=mantaspan で前の版）。中心の胴（±a）はそのまま、その外を f 倍。法線は逆の比で傾ける
      const a = form.span[0] * L, f = form.span[1];
      const pA = g.attributes.position as THREE.BufferAttribute, nA = g.attributes.normal as THREE.BufferAttribute;
      const n = new THREE.Vector3();
      for (let i = 0; i < pA.count; i++) {
        const y = pA.getY(i);
        if (Math.abs(y) <= a) continue;
        pA.setY(i, Math.sign(y) * (a + (Math.abs(y) - a) * f));
        n.fromBufferAttribute(nA, i); n.y /= f; n.normalize();
        nA.setXYZ(i, n.x, n.y, n.z);
      }
    }
    g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  }
  g.computeBoundingBox();
  return { geometry: g, length: L, zHead: zOf(xHead), form, halfWidth, bounds: g.boundingBox!.clone() };
}
