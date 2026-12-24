// ミノカサゴの仲間の、扇のように開く胸びれ・腹びれと、1 本ずつ立つ背びれの棘（tools/fan.py が板の 3 段目に絵を並べる）。
// 実物：胸びれは左右へ蝶のように開き、条ごとに山折り・谷折りになる。棘は太さのある円錐で、左右へ交互に少し傾く。
export type FanData = {
  fans: { px: number[]; n: number; root: number[][]; R: number; ang: number[]; tilt: number; curl: number; pleat: number; back: number }[];
  spines: { px: number[]; p: number[][] }[];
};
type Vert = (x: number, y: number, z: number, U: number, V: number, s: number, kind: number, fin?: number, h?: number[]) => number;
type Ctx = { vert: Vert; idx: number[]; L: number; plate: { w: number; h: number; left: number; right: number; top: number; bottom: number }; T: number; zOf: (x: number) => number; sOf: (x: number) => number; latAt: (s: number, y: number) => number; PECT: number; FIN: number };

export function addFans(d: FanData, c: Ctx) {
  const P = c.plate, k = (P.left - P.right) / P.w;
  const X = (px: number) => P.left - px * k, Y = (py: number) => P.top - py * k;
  const V = (q: number[], t: number) => 1 - (P.h * 2 + q[1] + Math.min(q[3] - 1, Math.max(1, t * q[3]))) / c.T;
  for (const f of d.fans) for (const side of [1, -1]) {
    const NG = f.n - 1, SUB = 4, NR = 12, N = NG * SUB, base: number[] = [];
    const [r0, r1] = f.root, R = f.R * k;
    // 扇の面：e1＝外（少し後ろ）、e2＝上（少し後ろ）。n＝面の向き（反りと山折りの方向）
    const e1 = [side * Math.cos(f.tilt), -0.08, -Math.sin(f.tilt)], e2 = f.back ? [side * 0.25, 0.8, 0.45] : [side * 0.1, 0.96, -0.24];
    const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(nn[0], nn[1], nn[2]);
    const flip = nn[2] / nl > 0 ? -1 / nl : 1 / nl, n = nn.map((v) => v * flip); // 後ろ向き
    const mx = X((r0[0] + r1[0]) / 2), my = Y((r0[1] + r1[1]) / 2), hs = c.sOf(mx), hinge = [side * c.latAt(hs, my) * 0.9, my, c.zOf(mx), side];
    for (let i = 0; i <= N; i++) {
      const u = i / N, x0 = X(r0[0] + (r1[0] - r0[0]) * u), y0 = Y(r0[1] + (r1[1] - r0[1]) * u), a = ((f.ang[0] + (f.ang[1] - f.ang[0]) * u) * Math.PI) / 180;
      const s0 = c.sOf(x0), lx = side * Math.max(0.004 * c.L, c.latAt(s0, y0) * 0.92);
      const q = (i % SUB) / SUB, fold = Math.cos(q * 2 * Math.PI) * 0.5; // 条が山、膜の中ほどが谷
      const len = R * (0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, u * 1.15))) * (1 - 0.38 * Math.max(0, (u - 0.7) / 0.3) ** 1.5) * (1 - 0.05 * Math.abs(Math.sin(i * 1.7)) * (i % SUB === 0 ? 1 : 0.5));
      for (let j = 0; j <= NR; j++) {
        const t = j / NR, r = len * t, o = R * (f.curl * t * t + f.pleat * fold * Math.min(1, t * 3));
        const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
        base.push(c.vert(lx + e1[0] * ca + e2[0] * sa + n[0] * o, y0 + e1[1] * ca + e2[1] * sa + n[1] * o, c.zOf(x0) + e1[2] * ca + e2[2] * sa + n[2] * o,
          (f.px[0] + u * f.px[2]) / P.w, V(f.px, t), s0, c.PECT, (r / c.L) * 0.7, hinge));
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < NR; j++) { const a = base[i * (NR + 1) + j], b = base[(i + 1) * (NR + 1) + j]; c.idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  d.spines.forEach((sp, m) => {
    const NS = 8, lean = (m % 2 ? 1 : -1) * 0.13, ids: number[] = [], p0 = sp.p[0];
    sp.p.forEach((p, j) => {
      const t = j / (sp.p.length - 1), pa = sp.p[Math.max(0, j - 1)], pb = sp.p[Math.min(sp.p.length - 1, j + 1)];
      let dx = pb[0] - pa[0], dy = pb[1] - pa[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const dist = Math.hypot(p[0] - p0[0], p[1] - p0[1]), w = p[2] * (j === sp.p.length - 1 ? 0.3 : 1);
      const th = Math.min(w * 0.8, 3.6 * (1.1 - 0.75 * t)); // 横の太さ：先の飾り（幅の広い皮弁）は薄い
      for (let q = 0; q < NS; q++) {
        const a = (q / NS) * Math.PI * 2, o = Math.cos(a) * w, px = p[0] - dy * o, py = p[1] + dx * o;
        ids.push(c.vert((lean * dist * (0.4 + 0.6 * t) + Math.sin(a) * th) * k, Y(py), c.zOf(X(px)), (sp.px[0] + (0.5 + 0.46 * Math.cos(a)) * sp.px[2]) / P.w, V(sp.px, t), c.sOf(X(p0[0])), c.FIN, ((dist * k) / c.L) * 0.3));
      }
    });
    for (let j = 0; j < sp.p.length - 1; j++) for (let q = 0; q < NS; q++) { const a = ids[j * NS + q], b = ids[j * NS + ((q + 1) % NS)], e = a + NS, g = b + NS; c.idx.push(a, b, e, b, g, e); }
  });
}
