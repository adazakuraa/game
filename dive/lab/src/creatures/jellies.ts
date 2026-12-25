// クラゲ 4 種。傘（拍動でつぼむ）・口腕（ひだのある帯）・縁の触手。透ける所は霧の後に重ねる。
import * as THREE from 'three';
import { canvas, glass, grid, mat, mesh, mottle, smooth, tube, type Creature } from './common';

type Jelly = {
  R: number; H: number; roll: number; lappet: number; nLap: number; bell: THREE.Texture; inner?: string; op: number;
  tent?: { n: number; len: number; r: number; col: string; op: number };
  oral: { n: number; len: number; w: number; col: string; op: number; frill: number; r0: number; curl: number };
  speed: number; y: number;
};
function jellyOf(q: Jelly): Creature {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  body.position.y = q.y;
  const pulse = (t: number) => { const ph = (t * q.speed) % 1; return ph < 0.35 ? smooth(0, 0.35, ph) : 1 - smooth(0.35, 1, ph); };
  // 傘の点：u＝まわり、v 0＝頂点 → 1＝縁。inn＝内側の面
  const bellPt = (t: number, inn: boolean) => (u: number, v: number, o: THREE.Vector3) => {
    const a = u * Math.PI * 2, p = pulse(t - v * 0.12);
    const th = v * Math.PI * 0.5 * q.roll;
    const lap = 1 + q.lappet * smooth(0.82, 1, v) * Math.abs(Math.sin((a * q.nLap) / 2));
    const r = q.R * Math.sin(th) * lap * (1 - 0.2 * p * v * v) * (inn ? 0.92 : 1);
    const y = q.H * (Math.cos(th) - 0.15) * (1 + 0.12 * p) * (inn ? 0.62 : 1) - q.lappet * 0.3 * q.R * smooth(0.85, 1, v) * Math.abs(Math.cos((a * q.nLap) / 2));
    o.set(Math.cos(a) * r, y, Math.sin(a) * r);
  };
  const outer = grid(96, 24, bellPt(0, false)), inner = grid(96, 16, bellPt(0, true));
  mesh(inner, glass({ color: q.inner ?? '#ffffff', map: q.bell, opacity: q.op * 0.7 }), body, 2);
  mesh(outer, glass({ map: q.bell, opacity: q.op }), body, 5);
  // 触手：縁から下へなびく
  const tents: { g: ReturnType<typeof tube>; path: (t: number) => (s: number, o: THREE.Vector3) => void }[] = [];
  const e = new THREE.Vector3();
  if (q.tent) {
    const T = q.tent, m = glass({ color: T.col, opacity: T.op, emissive: T.col, emissiveIntensity: 0.12 });
    for (let i = 0; i < T.n; i++) {
      const u = (i + 0.5) / T.n, a = u * Math.PI * 2, len = T.len * (0.7 + 0.3 * Math.abs(Math.sin(i * 12.9)));
      const path = (t: number) => (s: number, o: THREE.Vector3) => {
        bellPt(t, false)(u, 0.985, e);
        const k = 1 + 0.25 * Math.sin(s * 3 + i) * s - 0.15 * s, w = Math.sin(s * 9 - t * 2 + i * 2.3) * 0.02 * s;
        o.set(e.x * k + Math.cos(a + 1.57) * w, e.y - len * s, e.z * k + Math.sin(a + 1.57) * w);
      };
      const g = tube(len > 0.2 ? 30 : 6, 4, path(0), (s) => T.r * (1 - 0.6 * s));
      mesh(g, m, body, 1); tents.push({ g, path });
    }
  }
  // 口腕：ねじれながら垂れる、縁にひだのある帯
  const O = q.oral, om = glass({ color: O.col, opacity: O.op, emissive: O.col, emissiveIntensity: 0.1 });
  const orals = Array.from({ length: O.n }, (_, i) => {
    const a = (i / O.n) * Math.PI * 2 + 0.4, len = O.len * (0.8 + 0.2 * Math.abs(Math.sin(i * 7.3)));
    const f = (t: number) => (u: number, v: number, o: THREE.Vector3) => {
      const s = u, x = v * 2 - 1;
      const tw = a + 1.57 + s * O.curl + Math.sin(t + s * 4 + i) * 0.3;
      const w = O.w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, s * 1.1))) * (1 - smooth(0.8, 1, s) * 0.8);
      const fr = Math.sin(s * O.frill + x * 3 + i - t * 1.5) * Math.abs(x) * w * 0.45;
      const rr = q.R * O.r0 * (1 + s * 0.7), drift = Math.sin(s * 5 - t * 1.3 + i * 2) * 0.03 * s;
      o.set(Math.cos(a) * rr + Math.cos(tw) * x * w - Math.sin(tw) * fr + drift, q.H * 0.25 - len * s - pulse(t) * 0.01, Math.sin(a) * rr + Math.sin(tw) * x * w + Math.cos(tw) * fr + drift);
    };
    const g = grid(48, 6, f(0)); mesh(g, om, body, 3); return { g, f };
  });
  return {
    group,
    update(t) {
      outer.set(bellPt(t, false)); inner.set(bellPt(t, true));
      for (const x of tents) x.g.move(x.path(t));
      for (const x of orals) x.g.set(x.f(t));
      group.position.y = pulse(t - 0.15) * 0.025;
    },
  };
}
/** 傘の絵：x＝まわり、canvas の下（v＝0）が頂点 */
const bellTex = (base: string, draw: (g: CanvasRenderingContext2D, r: () => number) => void) => canvas(1024, 256, (g, r) => { g.fillStyle = base; g.fillRect(0, 0, 1024, 256); draw(g, r); }, 11);

export function moonJelly(): Creature {
  const c = jellyOf({
    R: 0.46, H: 0.27, roll: 1.02, lappet: 0.035, nLap: 8, op: 0.3, speed: 0.6, y: 0.02,
    bell: bellTex('#cfe4f2', (g, r) => { // 放射管と縁
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
      for (let i = 0; i < 32; i++) { const x = (i + 0.5) * 32; g.beginPath(); g.moveTo(x, 170); g.quadraticCurveTo(x + (r() - 0.5) * 26, 80, x + (r() - 0.5) * 12, 0); g.stroke(); }
      g.fillStyle = 'rgba(214,180,230,0.9)'; g.fillRect(0, 0, 1024, 10);
    }),
    tent: { n: 110, len: 0.09, r: 0.0022, col: '#e8f0ff', op: 0.7 },
    oral: { n: 4, len: 0.36, w: 0.04, col: '#e6d6f2', op: 0.55, frill: 30, r0: 0.12, curl: 1.2 },
  });
  // 生殖腺：傘の中の 4 つの馬蹄形（ミズクラゲの目印）
  const m = glass({ color: '#d678c8', opacity: 0.85, emissive: '#8a3a80', emissiveIntensity: 0.3 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const t = mesh(new THREE.TorusGeometry(0.085, 0.017, 8, 30, Math.PI * 1.55), m, c.group, 4);
    t.position.set(Math.cos(a) * 0.14, 0.17, Math.sin(a) * 0.14);
    t.rotation.set(Math.PI / 2, 0, a + Math.PI * 0.22);
  }
  return c;
}
/** ダイオウクラゲ：大きな暗い赤茶の傘と、幅の広い 4 本の長い口腕。縁の触手は無い */
export const stygiomedusa = () => jellyOf({
  R: 0.13, H: 0.11, roll: 1.05, lappet: 0.05, nLap: 20, op: 0.9, speed: 0.25, y: 0.36, inner: '#c89090',
  bell: bellTex('#843034', (g, r) => mottle(g, r, 1024, 256, ['rgba(30,6,10,0.6)', 'rgba(130,56,48,0.5)'], 700, 3, 14)),
  oral: { n: 4, len: 0.85, w: 0.055, col: '#6e2a2a', op: 0.85, frill: 9, r0: 0.28, curl: 2.2 },
});
export const seaNettle = () => jellyOf({
  R: 0.14, H: 0.095, roll: 1.02, lappet: 0.06, nLap: 32, op: 0.72, speed: 0.55, y: 0.36,
  bell: bellTex('#e8b49a', (g, r) => { // 16 本の赤い放射の帯と、中央の輪
    for (let i = 0; i < 16; i++) {
      const x = (i + 0.5) * 64;
      g.fillStyle = 'rgba(128,20,10,1)'; g.beginPath(); g.moveTo(x - 6, 220); g.lineTo(x + 6, 220); g.lineTo(x + 19, 12); g.lineTo(x - 19, 12); g.fill();
    }
    g.fillStyle = 'rgba(165,66,40,0.85)'; g.fillRect(0, 222, 1024, 18);
    mottle(g, r, 1024, 256, ['rgba(150,50,30,0.5)'], 500, 1, 4);
  }),
  tent: { n: 48, len: 0.78, r: 0.0022, col: '#c8664c', op: 0.75 },
  oral: { n: 4, len: 0.6, w: 0.032, col: '#efc6ae', op: 0.75, frill: 45, r0: 0.18, curl: 4 },
});
export function nomura(): Creature {
  const c = jellyOf({
    R: 0.4, H: 0.3, roll: 0.98, lappet: 0.07, nLap: 48, op: 0.82, speed: 0.4, y: 0.16, inner: '#d8b0a0',
    bell: bellTex('#c99a86', (g, r) => {
      mottle(g, r, 1024, 256, ['rgba(150,84,70,0.55)', 'rgba(232,205,190,0.5)', 'rgba(120,66,60,0.4)'], 1800, 1, 7);
      g.fillStyle = 'rgba(132,62,52,0.75)'; g.fillRect(0, 0, 1024, 26);
    }),
    oral: { n: 14, len: 0.45, w: 0.075, col: '#b3705c', op: 0.88, frill: 55, r0: 0.36, curl: 3 },
  });
  // 口腕から伸びる、たくさんの細い糸
  const m = mat({ color: '#d9b09a' }), threads: { g: ReturnType<typeof tube>; path: (t: number) => (s: number, o: THREE.Vector3) => void }[] = [];
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, r = 0.05 + 0.15 * ((i * 0.618) % 1), len = 0.25 + 0.3 * ((i * 0.377) % 1);
    const path = (t: number) => (s: number, o: THREE.Vector3) => o.set(Math.cos(a) * r * (1 + s * 0.8) + Math.sin(s * 7 - t * 1.4 + i) * 0.025 * s, 0.02 - len * s, Math.sin(a) * r * (1 + s * 0.8) + Math.cos(s * 6 - t + i) * 0.02 * s);
    const g = tube(20, 4, path(0), (s) => 0.0028 * (1 - 0.5 * s)); mesh(g, m, c.group); threads.push({ g, path });
  }
  return { group: c.group, update(t, s) { c.update(t, s); for (const x of threads) x.g.move(x.path(t)); } };
}
