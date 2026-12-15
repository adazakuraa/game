// 種ごとの読み込み（板と形のデータ → 体のジオメトリと材質）と、個体の動き。
// 動き：個体はなめらかに向きを変えながら住みかの近くを泳ぐ。向きの履歴から、体の各節の「遅れた向き」を出して
// シェーダへ渡す（iBend）。泳ぐ速さで尾を振る回数と振幅を変える（速いほど速く大きく。体長あたりの速さで決める）。
import * as THREE from 'three';
import { buildFish, type FishBuild, type PlateData } from './body';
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
const SYNTH_PECT = new Set(['onikamasu', 'gonzui', 'yashahaze', 'kokutenfugu', 'kagokakidai', 'moorishidol', 'meganeagoamadai', 'magochi', 'harisenbon', 'hadakaiwashi', 'ookamiuo']);

/**
 * 板の画像を直す：
 * ① 胸びれの付け根の下の体に描かれた胸びれ（写真の模様）をぼかして消す（立体の胸びれと二重に見えない）
 * ② 胸びれの部品が無い種は、体に描かれた胸びれを扇形に切り抜いて、板の下に足す（立体の胸びれにする）
 */
function fixPectoral(d: PlateData, img: HTMLImageElement, id: string): HTMLCanvasElement {
  const P = d.plate;
  const L = d.stations[0][0] - d.stations[d.stations.length - 1][0];
  const toPx = (x: number) => ((P.left - x) / (P.left - P.right)) * P.w;
  const toPy = (y: number) => ((P.top - y) / (P.top - P.bottom)) * P.h;
  let pect = d.pect;
  let synth = false;
  if (!pect && SYNTH_PECT.has(id)) {
    // 位置：吻端から 0.27L、体の中心より少し下。長さ 0.16L、高さ 0.09L
    const hx = d.stations[0][0] - 0.27 * L;
    let best = d.stations[0];
    for (const st of d.stations) if (Math.abs(st[0] - hx) < Math.abs(best[0] - hx)) best = st;
    const yc = (best[1] + best[2]) / 2, hh = (best[1] - best[2]) / 2;
    const hy = yc - hh * 0.25;
    const len = 0.16 * L, ht = Math.min(0.09 * L, hh * 0.9);
    pect = { x0: hx, x1: hx - len, y0: hy + ht * 0.45, y1: hy - ht * 0.55, hx, hy, px: [0, 0, 0, 0] };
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
  // ① 体に描かれた胸びれを、周りの色でぼかして消す（縁はなだらかに）
  {
    const pad = 0.35;
    const rx0 = Math.max(0, fx0 - fw * 0.1), ry0 = Math.max(0, fy0 - fh * pad), rw = fw * 1.15, rh = fh * (1 + pad * 2);
    const small = document.createElement('canvas');
    small.width = Math.max(2, Math.round(rw / 14)); small.height = Math.max(2, Math.round(rh / 14));
    const sc = small.getContext('2d')!;
    sc.drawImage(img, rx0, ry0, rw, rh, 0, 0, small.width, small.height);
    const blur = document.createElement('canvas');
    blur.width = Math.ceil(rw); blur.height = Math.ceil(rh);
    const b = blur.getContext('2d')!;
    b.imageSmoothingEnabled = true;
    b.drawImage(small, 0, 0, blur.width, blur.height);
    b.globalCompositeOperation = 'destination-in';
    const g = b.createRadialGradient(blur.width * 0.45, blur.height * 0.5, 0, blur.width * 0.45, blur.height * 0.5, Math.max(blur.width, blur.height) * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0.9)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = g;
    b.fillRect(0, 0, blur.width, blur.height);
    // 体の段の中だけ（体の外の透明な所には塗らない）
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.beginPath(); c.rect(0, 0, cv.width, P.h); c.clip();
    c.drawImage(blur, rx0, ry0);
    c.restore();
  }
  return cv;
}

export async function loadSpecies(base: string, e: SpeciesEntry): Promise<SpeciesRender> {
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
  const canvas = fixPectoral(data, img, e.id);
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
  const { material } = fishMaterial(tex, build.length, build.zHead, { amp: mode.amp, env: mode.env, lambda: mode.lambda, pivot: 0.3, flap: FLAP[e.id] ? { ...FLAP[e.id], span: Math.max(-build.bounds.min.x, build.bounds.max.x) } : undefined, belly: e.flat && e.id !== 'anko' ? 0.92 : 0 }, NO_SCALES.has(e.id) ? 0 : 0.4);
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
