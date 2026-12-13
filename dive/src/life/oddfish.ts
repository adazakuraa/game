import * as THREE from 'three';
import { finGrid, finalize, fishEnvelope, fishWidthEnvelope, setAttr, type FinTrace, type FishLayout, type FishShape } from './models';
import { angles, capK, limb, pchip, sstep, tube, type Part, type Prof, type Pts, type V3 } from './bodykit';
import { BEAK_PATCH, beakUV } from './fishParts';

/**
 * M-6（依頼 109）：特別な形の魚の専用の体 `buildOdd(spec, shape, detail, fixed)`（`life/oddfish.ts`）。`kind: 'fish'` のまま、
 * `FishShape.odd` の指定があれば `buildFish` の代わりに呼ばれる（サメ・ウツボ類と同じ仕組み）。
 *  - seahorse：タツノオトシゴ・ハナタツ・ヒポカンパス。立った姿勢（種の `pitch`）・曲がった首・管状の口・巻いた尾・体の環節・冠。
 *                まっすぐ作った `tube` を、尾の端から吻まで 1 本の曲線に沿って曲げる（曲がった管は tube だけでは作れないため）。
 *  - pipe：ヨウジウオ 3 種・ヘラヤガラ・アオヤガラ・ヘコアユ。まっすぐな細い体・管状の長い吻・環節・小さな背びれ・尾びれ（尾糸）。
 *  - puffer：フグ（トラフグ・モヨウフグなど）・ハリセンボン（針）。丸い胴・小さな口とくちばし・小さな背びれとしりびれを後ろに寄せる。
 *  - box：ハコフグ・コンゴウフグ。箱形の断面（`tube` の指数を上げる）・細い尾柄・小さなひれ・角。
 *  - angler：アンコウ（平たい頭と大きな口）・カエルアンコウ（丸い体と手のような胸びれ）・チョウチンアンコウ（発光の玉の誘引突起）。
 * 約束は他の専用の体と同じ：長さ 1（尾びれ・尾糸の端まで z −0.5…0.5、+z が前）・横から見た投影の画像（UV は buildFish と同じ割り当て）。
 *   体は自由な大きさで組み立ててから、最後に長さ 1 へ一様にそろえる（比率は変わらない）。L1 は同じ作りで細かさだけ落とす。
 *   1 種＝1 つのジオメトリ（`finalize` で 1 つにまとめる）。泳ぎの型は seahorse（タツノオトシゴ・ハナタツ・ヒポカンパス・ヨウジウオ）。
 * 種の指定は `ODD_SPEC`（id → `OddSpec`、`SHARK_SPEC`・`EEL_SPEC` と同じ形）。大きさ・色・塗りは今までどおり種の `fish`・`paint`。
 */

export type OddSpec =
  | { type: 'seahorse'; /** 頭の大きさの倍率 */ head?: number; /** 吻の長さの倍率 */ snout?: number; /** 冠の高さ（頭の半高さの倍率） */ crown?: number; /** 腹のふくらみ */ belly?: number; /** 尾の巻き数 */ coil?: number; /** 環節の数 */ rings?: number }
  | {
      type: 'pipe';
      /** 吻の長さ（全長の割合） */ snout: number;
      /** 環節の数（0 でなし） */ rings?: number;
      /** 頭の太さの倍率 */ headK?: number;
      /** 吻が上下に平たい（アオヤガラ） */ flat?: boolean;
      /** 横に平たい刃（ヘコアユ）：体の後ろが細い針になる */ blade?: boolean;
      /** 尾びれ：長さ・高さ（体長に対する比）と形、尾糸の長さ */ fan?: [number, number]; fork?: boolean; fil?: number;
      /** 背びれ・しりびれ（体の長さに対する位置 a〜b と高さ h）。尾側が 0 */ dorsal?: [number, number, number]; anal?: [number, number, number];
      /** 下あごのひげ（ヘラヤガラ） */ barbel?: boolean;
    }
  | {
      type: 'puffer';
      /** 針の数（ハリセンボン） */ spines?: number;
      /** 背びれ・しりびれ（体長に対する位置 a〜b と高さ h） */ dorsal?: [number, number, number]; anal?: [number, number, number];
      /** 背の稜（キタマクラ・シマキンチャク：頭の後ろが盛り上がる） */ ridge?: number;
      /** 腹の垂れ */ sag?: number;
      /** M-6 写真での再調整：体高・幅の倍率、目の大きさの倍率、胴の輪郭を魚雷形（最大が胴の中ほど・吻へゆるやかにすぼむ）にする */ hk?: number; wk?: number; eyeK?: number; torpedo?: boolean;
    }
  | { type: 'box'; /** M-6 写真での再調整：体高・幅の倍率、目の大きさの倍率 */ hk?: number; wk?: number; eyeK?: number; /** 甲羅が尾柄へゆるやかに細くなる輪郭 */ soft?: boolean; /** 角（眼の上）の長さ（体長に対する比） */ horns?: number; /** うしろのとげ */ rear?: number; /** 断面の指数（既定 4.2：大きいほど箱形） */ box?: number }
  | { type: 'angler'; form: 'flat' | 'frog' | 'deep'; /** 誘引突起の長さ（体長に対する比） */ lure?: number; /** 下あごの突き出し */ jaw?: number; /** 玉を光らせる（aGlow） */ glow?: boolean };

export type OddType = OddSpec['type'];

export const ODD_SPEC: Record<string, OddSpec> = {
  // タツノオトシゴ型（数値違い）
  tatsunootoshigo: { type: 'seahorse', head: 1, snout: 1, crown: 1, belly: 1, coil: 1.3, rings: 11 },
  hanatatsu: { type: 'seahorse', head: 1.05, snout: 1.15, crown: 0.8, belly: 1.0, coil: 1.2, rings: 12 },
  pacificseahorse: { type: 'seahorse', head: 1.1, snout: 0.95, crown: 0.9, belly: 1.3, coil: 1.4, rings: 10 },
  // ヨウジウオ 3 種（同じ関数でまっすぐな体）
  youjiuo: { type: 'pipe', snout: 0.13, rings: 28, fan: [0.07, 0.03], dorsal: [0.42, 0.58, 0.02] },
  lagoonpipefish: { type: 'pipe', snout: 0.08, rings: 20, fan: [0.11, 0.075], dorsal: [0.42, 0.56, 0.02] },
  ishiyouji: { type: 'pipe', snout: 0.08, rings: 24, fan: [0.06, 0.035], dorsal: [0.4, 0.55, 0.02] },
  // ヤガラ・ヘコアユ（トゲウオ目：ヨウジウオ型の関数。要確認事項 IM）
  herayagara: { type: 'pipe', snout: 0.22, headK: 1.3, fan: [0.07, 0.05], dorsal: [0.1, 0.26, 0.035], anal: [0.1, 0.26, 0.03], barbel: true },
  aoyagara: { type: 'pipe', snout: 0.2, headK: 1.2, flat: true, fan: [0.05, 0.03], fork: true, fil: 0.14 },
  hekoayu: { type: 'pipe', snout: 0.3, blade: true, fan: [0.05, 0.05], dorsal: [0.2, 0.34, 0.03] },
  // ハコフグ（箱形）
  boxfish: { type: 'box', hk: 0.88, wk: 0.9, soft: true, box: 3.4 },
  // Phase 12
  'boxfish-juv': { type: 'box', hk: 0.9, wk: 0.92, soft: true, box: 3.0 },
  shimaumisuzume: { type: 'box', hk: 0.9, wk: 0.9, soft: true, horns: 0.14, rear: 0.1 },
  pygmyseahorse: { type: 'seahorse', head: 1.15, snout: 0.7, crown: 0.7, belly: 1.3, coil: 1.4, rings: 9 },
  nishikifuuraiuo: { type: 'pipe', snout: 0.3, blade: true, fan: [0.05, 0.05], dorsal: [0.2, 0.34, 0.03] },
  kurohako: { type: 'box', hk: 0.85, wk: 0.88, soft: true, box: 3.6  },
  konguoufugu: { type: 'box', hk: 0.92, wk: 0.92, soft: true, horns: 0.12, rear: 0.08 },
  // フグ目（フグ・ハリセンボン）14 種のうちハコフグ以外
  torafugu: { type: 'puffer', hk: 0.55, wk: 0.58, eyeK: 0.8, torpedo: true, dorsal: [0.66, 0.8, 0.07] },
  higanfugu: { type: 'puffer', hk: 0.57, wk: 0.6, eyeK: 0.8, torpedo: true, dorsal: [0.66, 0.8, 0.07] },
  kusafugu: { type: 'puffer', hk: 0.46, wk: 0.52, eyeK: 0.8, torpedo: true, dorsal: [0.66, 0.8, 0.07] },
  moyoufugu: { type: 'puffer', hk: 0.64, wk: 0.66, eyeK: 0.8, torpedo: true, dorsal: [0.66, 0.8, 0.07] },
  kokutenfugu: { type: 'puffer', hk: 0.72, wk: 0.72, eyeK: 0.8, torpedo: true, dorsal: [0.66, 0.8, 0.07] },
  sazanamifugu: { type: 'puffer', hk: 0.68, wk: 0.7, eyeK: 0.75, torpedo: true, dorsal: [0.66, 0.8, 0.07] },
  shimakinchaku: { type: 'puffer', hk: 0.65, wk: 0.7, eyeK: 0.9, torpedo: true, ridge: 0.12, dorsal: [0.7, 0.82, 0.07] },
  kitamakura: { type: 'puffer', hk: 0.64, wk: 0.7, eyeK: 0.9, torpedo: true, ridge: 0.12, dorsal: [0.7, 0.82, 0.07] },
  harisenbon: { type: 'puffer', hk: 0.67, wk: 0.67, eyeK: 0.8, torpedo: true, spines: 46, dorsal: [0.7, 0.84, 0.09] },
  ishigakifugu: { type: 'puffer', hk: 0.68, wk: 0.68, eyeK: 0.8, torpedo: true, spines: 42, dorsal: [0.7, 0.84, 0.09] },
  hitozurahari: { type: 'puffer', spines: 42, dorsal: [0.7, 0.84, 0.09] },
  // アンコウ型
  anko: { type: 'angler', form: 'flat', lure: 0.16, jaw: 1 },
  kurogutsu: { type: 'angler', form: 'flat', lure: 0.12, jaw: 1 },
  kaeruanko: { type: 'angler', form: 'frog', lure: 0.1, jaw: 0.7 },
  angler: { type: 'angler', form: 'deep', lure: 0.28, jaw: 1.1, glow: true },
};

// ---------------------------------------------------------------------------- 共通の部品

type Ctx = {
  spec: OddSpec;
  s: FishShape;
  detail: 0 | 1;
  parts: Part[];
  fins: FinTrace[];
  /** 体の形（横から見た輪郭の画像に使う） */
  silh: Part[];
};
/** 組み立ての結果（自由な大きさ）：目の位置（z）・口の高さ・鰓の位置 */
type Info = { eyeZ: number; eyeR: number; mouthY: number; gillZ: number; eyeBias?: number };

const spow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** 背・しりのひれ：根は体の上（下）の線、縁は丸い。a〜b は z、yAt は体の面の高さ、dir は +1 背 / −1 尻 */
function medianFin(c: Ctx, za: number, zb: number, yAt: (z: number) => number, dir: 1 | -1, h: number, o: { sweep?: number; flap?: number; cols?: number; thick?: number } = {}) {
  const n = c.detail ? 3 : o.cols ?? 8;
  const root: Pts = [], edge: Pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const z = lerp(za, zb, u);
    const y0 = yAt(z) * 0.94;
    const hh = h * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, Math.pow(u, 0.85)))), 0.75) * (1 - (o.sweep ?? 0.3) * u);
    root.push([z, y0]);
    edge.push([z, y0 + dir * Math.max(hh, h * 0.04)]);
  }
  c.parts.push(finGrid({ root, edge, rows: c.detail ? 1 : 2, map: (a, b) => [0, b, a], half: () => o.thick ?? 0.003 }));
  c.fins.push({ root, edge });
}

/** 尾びれ：根（z0）の高さ ph の縦線から、長さ len・高さ th の扇（fork なら二又）。z は後ろへ */
function caudal(c: Ctx, z0: number, ph: number, len: number, th: number, o: { fork?: boolean; fil?: number; yc?: number } = {}) {
  if (len <= 0) return;
  const n = c.detail ? 4 : 8;
  const yc = o.yc ?? 0;
  const root: Pts = [], edge: Pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const e = Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * u)), 0.6);
    root.push([z0, yc + ph * (2 * u - 1)]);
    const fk = o.fork ? 1 - 0.45 * Math.exp(-(((u - 0.5) / 0.22) ** 2)) : 1;
    edge.push([z0 - len * (0.35 + 0.65 * e) * fk, yc + (th / 2) * (2 * u - 1)]);
  }
  c.parts.push(finGrid({ root, edge, rows: c.detail ? 1 : 2, map: (a, b) => [0, b, a], half: () => 0.0025 }));
  c.fins.push({ root, edge });
  if (o.fil && !c.detail) {
    // 尾糸：中央の 2 本の軟条が細く長く伸びる（アオヤガラ）
    const r: Pts = [[z0 - len * 0.5, yc + 0.003], [z0 - len * 0.5, yc - 0.003]];
    const e: Pts = [[z0 - len * 0.5 - o.fil, yc + 0.0012], [z0 - len * 0.5 - o.fil, yc - 0.0012]];
    c.parts.push(finGrid({ root: r, edge: e, rows: 2, map: (a, b) => [0, b, a], half: () => 0.0012 }));
  }
}

/** 胸びれ（limb）：体の側面から外へ・後ろへ。付け根は (x, y, z)、len・wid は大きさ。detail 1 では省くか粗く */
function pectoral(c: Ctx, x0: number, y0: number, z0: number, len: number, wid: number, o: { down?: number; out?: number; cols?: number } = {}) {
  const cols = c.detail ? 3 : o.cols ?? 6;
  for (const side of [-1, 1]) {
    const outline: Pts = [[0, 0]];
    for (let i = 1; i <= cols; i++) {
      const u = i / cols;
      outline.push([len * Math.sin(Math.PI * 0.5 * Math.pow(u, 0.8)) * (1 - 0.1 * u), -wid * u * (0.9 + 0.2 * Math.sin(Math.PI * u))]);
    }
    outline.push([0.004, -wid * 1.05]);
    const d: V3 = [side * (o.out ?? 0.8), -(o.down ?? 0.1), -0.55];
    c.parts.push(limb([x0 * side, y0, z0], d, outline, cols, c.detail ? 1 : 2, side, 0.0015));
  }
}

/** 先の細い円錐（針・角・ひげ）。origin から dir へ len。base は根の半径 */
function spike(origin: V3, dir: V3, len: number, base: number, sides = 3): Part {
  const g = new THREE.ConeGeometry(base, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()));
  g.translate(origin[0], origin[1], origin[2]);
  return g;
}

/** 管の継ぎ目（背の j = 0 と j = R）の法線をそろえる */
function seam(g: Part, S: number, R: number) {
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= S; i++) {
    const a = i * (R + 1), b = a + R;
    const nx = n.getX(a) + n.getX(b), ny = n.getY(a) + n.getY(b), nz = n.getZ(a) + n.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    n.setXYZ(a, nx / l, ny / l, nz / l);
    n.setXYZ(b, nx / l, ny / l, nz / l);
  }
}

// ---------------------------------------------------------------------------- タツノオトシゴ

function buildSeahorse(c: Ctx, sp: Extract<OddSpec, { type: 'seahorse' }>): Info {
  const { s, detail } = c;
  const Hh = (s.H / 2) * 1.3, Ww = (s.W / 2) * 1.2; // 胴の太さの目安（前後・左右の半分。写真のタツノオトシゴは胴が太く尾が短い）
  const coil = sp.coil ?? 1.3;
  // 背骨の曲線（z：上、y：−前。世界では y が後ろ・−y が前＝腹側）。尾の端 → 尾の付け根 → 胴 → 首 → 頭 → 吻
  const f2y = (f: number) => -f;
  const pts: THREE.Vector3[] = [];
  const turns = coil;
  const cc = { f: 0.085, z: -0.2 };
  const nsp = 14;
  // 巻いた尾：内側の端 → 外側の始まり（θ = π）へ
  for (let i = 0; i <= nsp; i++) {
    const u = 1 - i / nsp; // 1＝内側の端 … 0＝始まり
    const th = Math.PI + u * turns * 2 * Math.PI;
    const r = lerp(0.085, 0.022, u);
    pts.push(new THREE.Vector3(0, f2y(cc.f + r * Math.cos(th)), cc.z + r * Math.sin(th)));
  }
  const key: [number, number][] = [[0, -0.12], [0, -0.06], [0.02, 0.06], [0.04, 0.17], [0.045, 0.25], [0.07, 0.31], [0.115, 0.345], [0.17, 0.35]];
  for (const [f, z] of key) pts.push(new THREE.Vector3(0, f2y(f), z));
  const snoutLen = 0.12 * (sp.snout ?? 1) * (sp.head ?? 1);
  pts.push(new THREE.Vector3(0, f2y(0.17 + snoutLen), 0.34));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const N = 400;
  const dense = curve.getPoints(N);
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + dense[i].distanceTo(dense[i - 1]));
  const total = cum[N];
  const uOf = (z: number, from = 0) => { // 曲線の中で z（上向き）がはじめてこの値になる所の割合（from 以降）
    for (let i = Math.floor(from * N); i < N; i++) if (dense[i].z >= z) return cum[i] / total;
    return 1;
  };
  const rootI = (() => { let k = nsp * 0 + 0; for (let i = 0; i <= N; i++) if (Math.abs(dense[i].z - -0.06) < 0.004 && dense[i].y > -0.02) { k = i; break; } return k; })();
  const uR = cum[rootI] / total; // 尾の付け根
  const uN = uOf(0.25, uR); // 首
  const uH = uOf(0.335, uN); // 頭の中心
  const uS = Math.min(0.97, uH + (1 - uH) * 0.28); // 吻の始まり
  const at = (u: number): { p: THREE.Vector3; t: THREE.Vector3 } => {
    const d = u * total;
    let i = 0, lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    i = lo;
    const k = (d - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]);
    const p = dense[i].clone().lerp(dense[i + 1], k);
    const t = dense[Math.min(N, i + 1)].clone().sub(dense[Math.max(0, i - 1)]).normalize();
    return { p, t };
  };
  const hk = sp.head ?? 1;
  const bk = sp.belly ?? 1;
  const mix = (a: number, b: number, k: number) => lerp(a, b, k);
  // 太さ（u：尾の端 → 吻）。top＝背側（+y）、bot＝腹側（−y）、w＝半幅
  const wP = pchip([[0, 0.006], [uR * 0.5, 0.012], [uR, 0.7 * Ww * 0.55], [mix(uR, uN, 0.25), Ww * 0.95], [mix(uR, uN, 0.7), Ww], [uN, Ww * 0.72], [uH, Ww * 0.78 * hk], [uS, Ww * 0.42 * hk], [1, 0.013]]);
  const tP = pchip([[0, 0.006], [uR * 0.5, 0.011], [uR, 0.012], [mix(uR, uN, 0.3), Hh * 0.5], [mix(uR, uN, 0.75), Hh * 0.5], [uN, Hh * 0.42], [uH, Hh * 0.55 * hk], [uS, Hh * 0.38 * hk], [1, 0.013]]);
  const bP = pchip([[0, 0.006], [uR * 0.5, 0.011], [uR, 0.015], [mix(uR, uN, 0.3), Hh * 0.95 * bk], [mix(uR, uN, 0.7), Hh * 1.1 * bk], [uN, Hh * 0.72], [uH, Hh * 0.62 * hk], [uS, Hh * 0.34 * hk], [1, 0.013]]);
  const P: Prof = { top: tP, bot: bP, w: wP, cy: () => 0, t0: 0, t1: 1, cap0: 0.012, cap1: 0.02, box: 2.4 };
  const R = detail ? 6 : 8;
  const S = detail ? 18 : 46;
  const ts: number[] = [];
  for (let i = 0; i <= S; i++) ts.push(i / S);
  const nr = sp.rings ?? 11;
  const g = tube(P, {
    S, ang: angles(R), ts,
    // 環節：胴と尾に節の盛り上がり（背・腹の稜が強く、横は弱い）
    rm: (t, a) => {
      if (t > uN) return 1;
      const k = t < uR ? (t / uR) : (t - uR) / Math.max(1e-6, uN - uR);
      const n = t < uR ? nr * 1.6 : nr;
      const ridge = 0.5 + 0.5 * Math.cos(2 * Math.PI * n * k);
      return 1 + (t < uR ? 0.1 : 0.07) * ridge * (0.6 + 0.4 * Math.abs(Math.cos(a)));
    },
  });
  // まっすぐな管（z = t − 0.5）を曲線に沿わせる
  {
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.min(1, Math.max(0, pos.getZ(i) + 0.5));
      const { p, t } = at(u);
      const ny = t.z, nz = -t.y; // 面内の法線（背側＝ +y のとき tz > 0）
      const yl = pos.getY(i);
      pos.setXYZ(i, pos.getX(i), p.y + ny * yl, p.z + nz * yl);
    }
    seam(g, S, R);
  }
  c.parts.push(g);
  c.silh.push(g);

  // 冠（コロネット）：頭の上のとがった冠
  if (!detail && (sp.crown ?? 1) > 0) {
    const h = at(uH);
    c.parts.push(spike([0, h.p.y + Hh * 0.35 * hk, h.p.z + Hh * 0.35 * hk], [0, 0.55, 1], Hh * 0.85 * (sp.crown ?? 1), Hh * 0.2, 4));
  }
  // 背びれ（背側＝ +y の面。波打つ小さな揺れ）：胴の上のほうに 1 枚
  {
    const ua = mix(uR, uN, 0.28), ub = mix(uR, uN, 0.78);
    const n = detail ? 3 : 8;
    const root: Pts = [], edge: Pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const { p, t } = at(mix(ua, ub, u));
      const ny = t.z, nz = -t.y;
      const top = tP(mix(ua, ub, u));
      const h = Hh * 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.03)), 0.7);
      root.push([p.z + nz * top * 0.9, p.y + ny * top * 0.9]);
      edge.push([p.z + nz * (top * 0.9 + h), p.y + ny * (top * 0.9 + h)]);
    }
    const fg = finGrid({ root, edge, rows: detail ? 1 : 2, map: (a, b) => [0, b, a], half: () => 0.0025, flap: 1 });
    c.parts.push(fg);
    c.fins.push({ root, edge });
  }
  // 胸びれ（頭のすぐ後ろ、耳のような小さな扇）
  if (!detail) {
    const { p } = at(mix(uN, uH, 0.35));
    pectoral(c, wP(uN) * 0.8, p.y - Hh * 0.05, p.z, Hh * 0.55, Hh * 0.45, { out: 0.55, down: 0, cols: 4 });
  }
  const eh = at(uH + (uS - uH) * 0.15);
  return { eyeZ: eh.p.z, eyeR: Math.min(s.eyes ?? 0.18, 0.6) * s.H * 0.9, mouthY: at(1).p.y, gillZ: at(uN).p.z - 0.01, eyeBias: eh.p.y };
}

// ---------------------------------------------------------------------------- ヨウジウオ・ヤガラ・ヘコアユ

function buildPipe(c: Ctx, sp: Extract<OddSpec, { type: 'pipe' }>): Info {
  const { s, detail } = c;
  const fanL = sp.fan?.[0] ?? 0;
  const hh = (sp.blade ? s.H : s.H) / 2;
  const ww = s.W / 2;
  const us = 1 - sp.snout;
  const er = (s.eyes ?? 0.5) * s.H * 0.5;
  const headK = Math.max(sp.headK ?? 1.12, (er * 1.15) / Math.max(1e-4, Math.min(hh, ww)));
  // 高さ・幅の包絡線（u：0 尾 → 1 吻）
  const env = pchip(sp.blade
    ? [[0, 0.05], [0.22, 0.35], [0.4, 0.9], [0.5, 1], [0.66, 0.95], [us - 0.02, 0.7], [us + 0.02, 0.3], [1, 0.14]]
    : [[0, 0.3], [0.3, 0.85], [0.45, 1], [us - 0.18, 1], [us - 0.04, headK], [us + 0.04, headK * 0.62], [us + 0.15, headK * 0.36 + 0.06], [1, 0.3]]);
  const wEnv = pchip(sp.blade
    ? [[0, 0.3], [0.3, 0.8], [0.5, 1], [us - 0.02, 0.8], [us + 0.02, 0.9], [1, 0.9]]
    : [[0, 0.3], [0.3, 0.85], [0.45, 1], [us - 0.18, 1], [us - 0.04, headK], [us + 0.04, headK * 0.62], [us + 0.15, headK * 0.36 + 0.06], [1, 0.3]]);
  const flatK = (u: number) => (sp.flat ? 1 + 0.9 * sstep(us - 0.02, us + 0.1, u) : 1); // 吻が横に広がる
  const flatH = (u: number) => (sp.flat ? 1 - 0.45 * sstep(us - 0.02, us + 0.1, u) : 1);
  const t0 = fanL; // 体は t0 〜 1（尾びれが t < t0）
  const L = 1 - t0;
  const P: Prof = {
    top: (t) => hh * env((t - t0) / L) * flatH((t - t0) / L),
    bot: (t) => hh * env((t - t0) / L) * flatH((t - t0) / L) * (sp.blade ? 1 : 0.95),
    w: (t) => ww * wEnv((t - t0) / L) * flatK((t - t0) / L),
    cy: () => 0, t0, t1: 1, cap0: sp.blade ? 0.0 : 0.012, cap1: 0.012, box: sp.blade ? 2.2 : 2.8,
  };
  const S = detail ? 14 : 44;
  const R = detail ? 6 : 8;
  const ts: number[] = [];
  for (let i = 0; i <= S; i++) { const u = i / S; ts.push(t0 + L * u); }
  const nr = sp.rings ?? 0;
  const g = tube(P, {
    S, ang: angles(R), ts,
    rm: (t, a) => {
      const u = (t - t0) / L;
      if (!nr || u > us - 0.02) return 1;
      return 1 + 0.07 * (0.5 + 0.5 * Math.cos(2 * Math.PI * nr * u)) * (0.5 + 0.5 * Math.abs(Math.sin(a)));
    },
  });
  seam(g, S, R);
  c.parts.push(g);
  c.silh.push(g);
  const zOf = (u: number) => t0 + L * u - 0.5;
  // ひれ：背・しり
  const topAt = (z: number) => P.top(z + 0.5) * capK(P, z + 0.5);
  if (sp.dorsal) medianFin(c, zOf(sp.dorsal[0]), zOf(sp.dorsal[1]), topAt, 1, hh * (sp.blade ? 0.9 : 1) * Math.max(0.4, sp.dorsal[2] / Math.max(0.01, s.H) * 1.6), { sweep: 0.4, cols: 6 });
  if (sp.anal) medianFin(c, zOf(sp.anal[0]), zOf(sp.anal[1]), (z) => -P.bot(z + 0.5), -1, hh * Math.max(0.4, sp.anal[2] / Math.max(0.01, s.H) * 1.6), { sweep: 0.4, cols: 5 });
  // 尾びれ（尾の付け根は体の最初の輪切り）
  if (fanL > 0) {
    if (sp.blade) {
      // ヘコアユ：体の後ろ（針）の下側に小さな尾びれ
      caudal(c, zOf(0.18), P.bot(t0 + L * 0.18) * 0.6, fanL, sp.fan![1] * 0.6, { yc: -P.bot(t0 + L * 0.18) * 0.6 });
    } else caudal(c, zOf(0.02), Math.max(0.004, P.top(t0) * 1.2), fanL, sp.fan![1], { fork: sp.fork, fil: sp.fil });
  }
  // ひげ（ヘラヤガラ：下あごの先）
  if (sp.barbel && !detail) c.parts.push(spike([0, -P.bot(us + 0.2) * 0.9, zOf(us + 0.18)], [0, -0.7, 0.35], hh * 0.9, hh * 0.1, 3));
  // 胸びれ
  if (!detail) pectoral(c, P.w(zOf(us - 0.06) + 0.5) * 0.9, 0, zOf(us - 0.06), Math.max(0.012, hh * 0.9), Math.max(0.008, hh * 0.8), { cols: 3 });
  return { eyeZ: zOf(us + 0.01), eyeR: er, mouthY: -P.bot(1) * 0.2, gillZ: zOf(us - 0.05) };
}

// ---------------------------------------------------------------------------- フグ・ハリセンボン・ハコフグ

function buildRound(c: Ctx, sp: Extract<OddSpec, { type: 'puffer' | 'box' }>): Info {
  const { s, detail } = c;
  const box = sp.type === 'box';
  const H = s.H * (sp.hk ?? 1), W = s.W * (sp.wk ?? 1);
  const env = fishEnvelope(s);
  const wEnv = fishWidthEnvelope(s);
  const pf = sp.type === 'puffer' ? sp : undefined;
  const ridge = pf?.ridge ?? 0;
  const sag = pf?.sag ?? (sp.type === 'puffer' ? 0.18 : 0.1);
  let P: Prof;
  if (box) {
    // 甲羅（箱形）：細い尾柄 → 箱の背 → 丸い吻。断面の指数を上げる
    const carap = (t: number) => sstep(0.12, 0.34, t);
    const prof = (sp as { soft?: boolean }).soft ? pchip([[0, 0.2], [0.12, 0.24], [0.26, 0.62], [0.4, 0.92], [0.58, 1], [0.8, 0.97], [0.94, 0.8], [1, 0.5]]) : pchip([[0, 0.2], [0.18, 0.22], [0.3, 0.7], [0.42, 0.97], [0.6, 1], [0.82, 0.96], [0.94, 0.78], [1, 0.45]]);
    P = {
      top: (t) => (H / 2) * prof(t) * (0.92 + 0.08 * carap(t)),
      bot: (t) => (H / 2) * prof(t) * (0.98 + 0.02 * carap(t)),
      w: (t) => (W / 2) * prof(t) * (0.5 + 0.5 * carap(t)),
      cy: () => 0, t0: 0, t1: 1, cap0: 0.04, cap1: 0.1, box: (sp as Extract<OddSpec, { type: 'box' }>).box ?? 4.2,
    };
  } else {
    const tp = pf?.torpedo ? pchip([[0, 0.2], [0.12, 0.3], [0.3, 0.64], [0.48, 0.92], [0.62, 1], [0.8, 0.96], [0.93, 0.8], [1, 0.52]]) : env;
    const twp = pf?.torpedo ? pchip([[0, 0.2], [0.12, 0.3], [0.3, 0.64], [0.48, 0.92], [0.62, 1], [0.8, 0.96], [0.93, 0.82], [1, 0.54]]) : wEnv;
    P = {
      top: (t) => (H / 2) * tp(t) * (1 + ridge * Math.exp(-(((t - 0.72) / 0.1) ** 2))),
      bot: (t) => (H / 2) * tp(t) * (1 + sag * sstep(0.3, 0.65, t)),
      w: (t) => (W / 2) * twp(t),
      cy: () => 0, t0: 0, t1: 1, cap0: 0.035, cap1: 0.06, box: 2.1,
    };
  }
  const S = detail ? 10 : box ? 22 : 24;
  const R = detail ? 8 : box ? 12 : 14;
  const ts: number[] = [];
  for (let i = 0; i <= S; i++) { const u = i / S; ts.push(u * u * (3 - 2 * u) * 0.35 + u * 0.65); }
  const g = tube(P, { S, ang: angles(R), ts });
  seam(g, S, R);
  c.parts.push(g);
  c.silh.push(g);
  const top = (z: number) => P.top(z + 0.5) * capK(P, z + 0.5);
  const bot = (z: number) => -P.bot(z + 0.5) * capK(P, z + 0.5);
  const tl = s.tailL ?? 0.2, th = s.tailH ?? 0.3;
  const ped = Math.max(0.01, P.top(0.02) * (box ? 1.3 : 1));
  // 尾びれ
  caudal(c, -0.5 + 0.02, ped, tl, th * (box ? 0.7 : 1));
  // 背びれ・しりびれ：小さく、後ろに寄せる（フグ）／ほとんどない（ハコフグ）
  const dz = (a: number) => -0.5 + a;
  const dd = pf?.dorsal ?? [0.66, 0.8, 0.06];
  const an = pf?.anal ?? [dd[0] - 0.02, dd[1] - 0.02, dd[2] * 0.9];
  const fh = box ? 0.5 : 1;
  medianFin(c, dz(dd[0]), dz(dd[1]), top, 1, dd[2] * fh * (box ? 0.9 : 1) * (H / 0.46) * 0.9, { sweep: 0.3, cols: 5 });
  medianFin(c, dz(an[0]), dz(an[1]), bot, -1, an[2] * fh * (H / 0.46) * 0.9, { sweep: 0.3, cols: 5 });
  // 胸びれ
  const pc = s.pect;
  const pt = pc?.t ?? 0.72;
  if (!detail) {
    const px = (z: number, y: number) => {
      const k = Math.min(1, Math.abs(y) / Math.max(1e-4, y >= 0 ? P.top(z + 0.5) : P.bot(z + 0.5)));
      return (P.w(z + 0.5) * Math.pow(Math.max(0, 1 - Math.pow(k, P.box)), 1 / P.box)) * 0.95;
    };
    pectoral(c, px(pt - 0.5, -H * 0.05), -H * 0.04, pt - 0.5, (pc?.len ?? 0.08) * 1.2, (pc?.wid ?? 0.07) * 1.3, { down: 0.1 });
  }
  const eyeT = s.eyeT ?? 0.82;
  // くちばし（フグ：上下 2 枚の歯の板。画像は右上隅の色見本。ハコフグは唇だけ）
  if (!detail && !box) {
    const bz = 0.5 - 0.02, by = -0.1 * P.bot(0.97) * 0 - 0.012 * H;
    const hw = Math.max(0.01, P.w(0.97) * 0.34);
    for (const k of [1, -1]) {
      const g = new THREE.ConeGeometry(hw, H * 0.12, 5, 1, true);
      g.rotateX(Math.PI / 2);
      g.scale(1, k > 0 ? 0.55 : 0.4, 1);
      g.translate(0, by + k * H * 0.018, bz - H * 0.02);
      g.userData.uvMode = 'beak';
      c.parts.push(g);
    }
  }
  // 針（ハリセンボン）：体の表面から斜め後ろへ
  if (pf?.spines && !detail) {
    const n = pf.spines;
    for (let k = 0; k < n; k++) {
      const u = 0.16 + 0.74 * ((k + 0.5) / n);
      const ph = k * 2.399963; // 黄金角
      const cy = Math.cos(ph), sy = Math.sin(ph);
      if (cy < -0.55) continue; // 腹の中央は針なし
      const t = u;
      const y = (cy >= 0 ? P.top(t) : P.bot(t)) * Math.abs(cy) ** 0.9 * Math.sign(cy) * capK(P, t);
      const x = P.w(t) * capK(P, t) * sy;
      const nrm: V3 = [x / Math.max(1e-4, P.w(t) ** 2), y / Math.max(1e-4, (cy >= 0 ? P.top(t) : P.bot(t)) ** 2), 0.55];
      const len = H * 0.17 * (0.8 + 0.4 * ((k * 7) % 5) / 5);
      c.parts.push(spike([x * 0.97, y * 0.97, t - 0.5], [nrm[0] * 0.2, nrm[1] * 0.2, -0.9], len, H * 0.018, 3));
    }
  }
  // 角・とげ（コンゴウフグ）：眼の上の 1 対の角と、うしろの 1 対のとげ
  if (box && !detail) {
    const bx = sp as Extract<OddSpec, { type: 'box' }>;
    if (bx.horns) for (const side of [-1, 1]) c.parts.push(spike([side * P.w(0.8) * 0.45, P.top(0.8) * 0.8, 0.8 - 0.5], [side * 0.15, 0.55, 0.8], bx.horns, H * 0.05, 4));
    if (bx.rear) for (const side of [-1, 1]) c.parts.push(spike([side * P.w(0.34) * 0.5, -P.bot(0.34) * 0.6, 0.34 - 0.5], [side * 0.2, -0.3, -1], bx.rear, H * 0.04, 4));
  }
  return { eyeZ: eyeT - 0.5, eyeR: (s.eyes ?? 0.13) * H * ((sp as { eyeK?: number }).eyeK ?? 1), mouthY: -0.015 * H, gillZ: eyeT - 0.5 - 0.08 };
}

// ---------------------------------------------------------------------------- アンコウ型

function buildAngler(c: Ctx, sp: Extract<OddSpec, { type: 'angler' }>): Info {
  const { s, detail } = c;
  const H = s.H, W = s.W;
  const form = sp.form;
  // 包絡線（t：0 尾 → 1 吻）。高さ・幅
  const h = pchip(form === 'flat'
    ? [[0, 0.12], [0.12, 0.3], [0.26, 0.72], [0.4, 0.95], [0.7, 1], [0.92, 0.85], [1, 0.45]]
    : form === 'frog'
      ? [[0, 0.1], [0.14, 0.3], [0.3, 0.8], [0.55, 1], [0.8, 0.95], [0.94, 0.8], [1, 0.45]]
      : [[0, 0.1], [0.16, 0.35], [0.35, 0.85], [0.55, 1], [0.8, 0.95], [0.94, 0.78], [1, 0.4]]);
  const w = pchip(form === 'flat'
    ? [[0, 0.1], [0.12, 0.22], [0.26, 0.58], [0.38, 0.97], [0.68, 1], [0.9, 0.94], [1, 0.62]]
    : [[0, 0.1], [0.14, 0.3], [0.3, 0.8], [0.55, 1], [0.8, 0.95], [0.94, 0.78], [1, 0.45]]);
  const flat = form === 'flat';
  const P: Prof = {
    top: (t) => (H / 2) * h(t) * (flat ? 0.62 : 0.95),
    bot: (t) => (H / 2) * h(t) * (flat ? 0.62 : 1.02),
    w: (t) => (W / 2) * w(t),
    cy: () => 0, t0: 0, t1: 1, cap0: 0.03, cap1: 0.07, box: flat ? 2.6 : 2.1,
  };
  const S = detail ? 10 : 24;
  const R = detail ? 8 : 14;
  const ts: number[] = [];
  for (let i = 0; i <= S; i++) ts.push(i / S);
  const g = tube(P, { S, ang: angles(R), ts });
  seam(g, S, R);
  c.parts.push(g);
  c.silh.push(g);
  const top = (z: number) => P.top(z + 0.5) * capK(P, z + 0.5);
  const bot = (z: number) => -P.bot(z + 0.5) * capK(P, z + 0.5);
  const tl = s.tailL ?? 0.2, th = s.tailH ?? 0.3;
  caudal(c, -0.5 + 0.02, Math.max(0.01, P.top(0.02) * 1.5), tl, th);
  // 下あご：前に突き出た平たいすくい（口は大きく、下あごが上あごより前）
  const jaw = (sp.jaw ?? 1) * (flat ? 0.06 : 0.04);
  if (!detail) {
    const e = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); // 下半球
    const jw = P.w(0.93) * 0.8;
    e.scale(jw, Math.max(0.008, P.bot(0.93) * 0.45), jaw + 0.05);
    e.translate(0, -P.bot(0.93) * 0.35, 0.93 - 0.5 + jaw * 0.6);
    c.parts.push(e);
    c.silh.push(e);
  }
  // 背びれ（うしろの軟条部）・しりびれ
  const dd = s.dorsal?.[0], an = s.anal?.[0];
  if (!flat || true) {
    medianFin(c, -0.5 + (dd?.a ?? 0.12) + 0.05, -0.5 + (dd?.b ?? 0.28) + 0.2, top, 1, (dd?.h ?? 0.08) * (H / 0.5) * 1.1, { sweep: 0.2, cols: 6 });
    medianFin(c, -0.5 + (an?.a ?? 0.12) + 0.05, -0.5 + (an?.b ?? 0.25) + 0.16, bot, -1, (an?.h ?? 0.08) * (H / 0.5), { sweep: 0.2, cols: 5 });
  }
  // 胸びれ：平たいアンコウは頭の左右に広い腕、カエルアンコウは手のような太い腕
  if (!detail) {
    const pc = s.pect;
    const pt = flat ? 0.62 : 0.55;
    pectoral(c, P.w(pt) * 0.95, -P.bot(pt) * 0.3, pt - 0.5, (pc?.len ?? 0.12) * (flat ? 1.5 : 1.15), (pc?.wid ?? 0.08) * (flat ? 1.8 : 1.4), { down: flat ? 0 : 0.3, out: flat ? 1.1 : 0.7, cols: 5 });
  }
  // 誘引突起（イリシウム）と餌（エスカ）：頭のてっぺんから前・上へ
  const lureLen = (sp.lure ?? 0.15);
  const base = new THREE.Vector3(0, top(0.88 - 0.5 + 0.5 - 0.0) * 0.95, 0.88 - 0.5);
  if (!detail) {
    const tip = new THREE.Vector3(0, base.y + lureLen * (flat ? 0.7 : 1.0) + H * 0.2, base.z + lureLen * (flat ? 1.0 : 0.9));
    const mid = new THREE.Vector3(0, base.y + lureLen * 0.9 + H * 0.15, base.z + lureLen * 0.15);
    const stalk = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(base, mid, tip), 6, Math.max(0.0035, H * 0.012), 4, false);
    c.parts.push(stalk);
    if (sp.glow) {
      const bulb = new THREE.SphereGeometry(Math.max(0.018, H * 0.05), 10, 6);
      bulb.translate(tip.x, tip.y, tip.z);
      setAttr(bulb, 'aGlow', () => 1);
      c.parts.push(bulb);
      // 玉の下のふさ（小さな突起）
      for (let k = 0; k < 3; k++) c.parts.push(spike([tip.x, tip.y - H * 0.04, tip.z], [(k - 1) * 0.5, -1, 0.15 * (k - 1)], H * 0.06, H * 0.01, 3));
    } else {
      const bulb = new THREE.SphereGeometry(Math.max(0.012, H * 0.03), 8, 5);
      bulb.scale(1.1, 0.8, 1.3);
      bulb.translate(tip.x, tip.y, tip.z);
      c.parts.push(bulb);
    }
    // 頭のうしろの 2 本の棘（第 2・第 3 の背の棘）
    if (flat) for (let k = 0; k < 2; k++) c.parts.push(spike([0, top(0.82 - k * 0.07 - 0.0 + 0) * 0.9, 0.82 - 0.5 - k * 0.07], [0, 0.5, 0.25], H * 0.18, H * 0.018, 3));
  }
  return { eyeZ: 0.8 - 0.5 + (flat ? 0.04 : -0.02), eyeR: (s.eyes ?? 0.1) * H * (flat ? 0.9 : 1), mouthY: -P.bot(0.97) * 0.3, gillZ: 0.55 - 0.5 };
}

// ---------------------------------------------------------------------------- 仕上げ

export function buildOdd(spec: OddSpec, shape: FishShape, detail: 0 | 1 = 0, fixed?: FishLayout): { geo: THREE.BufferGeometry; layout: FishLayout } {
  const c: Ctx = { spec, s: shape, detail, parts: [], fins: [], silh: [] };
  let info: Info;
  switch (spec.type) {
    case 'seahorse': info = buildSeahorse(c, spec); break;
    case 'pipe': info = buildPipe(c, spec); break;
    case 'puffer':
    case 'box': info = buildRound(c, spec); break;
    case 'angler': info = buildAngler(c, spec); break;
  }
  // ---- 長さ 1 にそろえる（z −0.5…0.5。L1 は L0 と同じ変換）
  let sc: number, dz: number;
  if (fixed?.odd) { sc = fixed.odd.sc; dz = fixed.odd.dz; }
  else {
    let zMin = 1e9, zMax = -1e9;
    for (const g of c.parts) {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { zMin = Math.min(zMin, p.getZ(i)); zMax = Math.max(zMax, p.getZ(i)); }
    }
    sc = 1 / (zMax - zMin);
    dz = -0.5 - zMin * sc;
  }
  const tr = (g: Part) => { g.scale(sc, sc, sc); g.translate(0, 0, dz); };
  for (const g of c.parts) tr(g);
  const mapPts = (a: Pts): Pts => a.map(([z, y]) => [z * sc + dz, y * sc]);
  const fins: FinTrace[] = c.fins.map((f) => ({ root: mapPts(f.root), edge: mapPts(f.edge) }));

  // ---- 横から見た投影の輪郭（体の頂点から。z を 40 区間に分けて上下の端を取る）
  const NB = 40;
  const lo = new Float32Array(NB).fill(1e9), hi = new Float32Array(NB).fill(-1e9);
  for (const g of c.silh) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const b = Math.min(NB - 1, Math.max(0, Math.floor((p.getZ(i) + 0.5) * NB)));
      lo[b] = Math.min(lo[b], p.getY(i)); hi[b] = Math.max(hi[b], p.getY(i));
    }
  }
  for (let b = 0; b < NB; b++) if (lo[b] > hi[b]) { // 空の区間：近いほうから補う
    let k = 1, found = false;
    while (!found && k < NB) {
      for (const bb of [b - k, b + k]) if (bb >= 0 && bb < NB && lo[bb] <= hi[bb]) { lo[b] = lo[bb]; hi[b] = hi[bb]; found = true; break; }
      k++;
    }
  }
  let yAbs = 0, zLo = 1e9, zHi = -1e9, yTop = 0, yLow = 0;
  for (const g of c.parts) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { yTop = Math.max(yTop, p.getY(i)); yLow = Math.max(yLow, -p.getY(i)); zLo = Math.min(zLo, p.getZ(i)); zHi = Math.max(zHi, p.getZ(i)); }
  }
  yAbs = Math.max(yTop, yLow);
  let hMax = 0;
  for (let b = 0; b < NB; b++) hMax = Math.max(hMax, Math.abs(hi[b]), Math.abs(lo[b]));
  const Hs = 2 * hMax;
  const midAt = (t: number) => { const b = Math.min(NB - 1, Math.max(0, Math.floor(t * NB))); return (hi[b] + lo[b]) / 2; };
  const halfAt = (t: number) => { const b = Math.min(NB - 1, Math.max(0, Math.floor(t * NB))); return Math.max(1e-4, (hi[b] - lo[b]) / 2); };
  const eT = info.eyeZ * sc + dz + 0.5;

  // ---- 目（体の面に埋めた球冠。L1 は画像だけ）
  const er = info.eyeR * sc;
  const eyeY = midAt(eT) + 0.22 * halfAt(eT);
  const eyeParts: Part[] = [];
  if (!detail && er > 0) {
    const ez = eT - 0.5;
    let sx = 0;
    for (const g of c.silh) {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - ez) < er * 1.2 && Math.abs(p.getY(i) - eyeY) < er * 1.2 && p.getX(i) > sx) sx = p.getX(i);
    }
    if (sx <= 0) sx = Math.max(0.004, er);
    for (const side of [-1, 1]) {
      const e = new THREE.SphereGeometry(er, 10, 5, 0, Math.PI * 2, 0, (117 * Math.PI) / 180);
      e.rotateZ(-Math.PI / 2);
      if (side < 0) e.rotateY(Math.PI);
      e.translate(side * (sx - 0.4 * er), eyeY, ez);
      e.userData.eye = true;
      e.userData.c = [eyeY, ez];
      eyeParts.push(e);
      c.parts.push(e);
    }
  }

  // ---- 画像の範囲と UV（buildFish と同じ：横から見た投影）
  let yMax = Math.max(yAbs, hMax) * 1.03;
  let zMin = Math.min(-0.5, zLo), zMax = Math.max(0.5, zHi) + 0.004;
  if (fixed) { yMax = fixed.yMax; zMin = fixed.zMin; zMax = fixed.zMax; }
  const uvF = (z: number) => (z - zMin) / (zMax - zMin);
  const vF = (y: number) => (y + yMax) / (2 * yMax);
  const bendW = (z: number) => Math.pow(Math.min(1, Math.max(0, (0.5 - z) / 1.0)), 1.6) * 0.95 + 0.05;
  const list = c.parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    const ec = g.userData.c as [number, number] | undefined;
    const um = g.userData.uvMode as string | undefined;
    for (let i = 0; i < p.count; i++) {
      let u: number, v: number;
      if (um === 'beak') [u, v] = beakUV();
      else if (ec) { u = uvF(eT - 0.5 + (p.getZ(i) - ec[1]) * 1.25); v = vF(eyeY + (p.getY(i) - ec[0]) * 1.25); }
      else { u = uvF(p.getZ(i)); v = vF(p.getY(i)); }
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    n.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    n.userData = g.userData;
    return n;
  });
  list.forEach((g, i) => {
    const src = c.parts[i];
    if (!g.attributes.aBend) setAttr(g, 'aBend', (_x, _y, z) => bendW(z));
    if (!g.attributes.aFin) setAttr(g, 'aFin', () => (src.userData.eye ? 2 : (src.userData.fin ?? (c.silh.includes(src) || src.userData.uvMode ? 0 : src.attributes.aFlap || fins.length ? 1 : 0))));
  });
  const geo = finalize(list);

  const envL = (t: number) => (2 * halfAt(t)) / Hs;
  const layout: FishLayout = {
    zMin, zMax, yMax, env: envL, top: () => 1, mid: midAt, v2: true, fins,
    shape: { ...shape, H: Hs, belly: 0, eyes: er / Hs, eyeT: eT, ...(spec.type === 'puffer' ? { parts: [{ k: 'beak' }] } : {}) },
    gillT: info.gillZ * sc + dz + 0.5,
    mouthY: info.mouthY * sc,
    odd: { sc, dz },
  };
  return { geo, layout };
}

