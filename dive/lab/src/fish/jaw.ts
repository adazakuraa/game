// ハナヒゲウツボの開いた口：上あご・下あごを別の筒にし、先に葉のような鼻の飾り（左右）と下あごのひげを立体で付ける。
// 板には口を閉じた 1 枚の絵しか無いので、体は口の角で終え、あごの絵は板の 3 段目（tools/touch.py が描く）を使う。
export type JawData = { x: number; up: number; lo: number; a: number[]; px: { jaw: number[]; leaf: number[]; in: number[] } };
type Vert = (x: number, y: number, z: number, U: number, V: number, s: number, kind: number) => number;

export function addJaws(j: JawData, c: { vert: Vert; idx: number[]; L: number; W: number; h: number; T: number; k: number; t: number; b: number; w: number; z: number; s: number }) {
  const { vert, idx, L } = c, yc = (c.t + c.b) / 2, hh = (c.t - c.b) / 2;
  const uv = (q: number[], x: number, y: number): [number, number] => [(q[0] + 1 + x * (q[2] - 2)) / c.W, 1 - (c.h * 2 + q[1] + 1 + y * (q[3] - 2)) / c.T];
  const NS = 12, NR = 14;
  for (const up of [1, -1]) {
    const len = (up > 0 ? j.up : j.lo) * c.k, a0 = j.a[up > 0 ? 0 : 1], bend = up > 0 ? 0.5 : -0.12;
    let y = yc + up * hh * 0.5, z = c.z - 0.006 * L; const ids: number[] = [], tip = { y: 0, z: 0, a: 0 };
    for (let i = 0; i <= NS; i++) {
      const f = i / NS, a = up * a0 * Math.min(1, f * 3) + bend * f * f, taper = 1 - 0.62 * Math.pow(f, 0.8), H = hh * 0.56 * taper * (i === NS ? 0.55 : 1), W = c.w * (1 - 0.5 * f) * (i === NS ? 0.6 : 1);
      if (i) { y += Math.sin(a) * len / NS; z += Math.cos(a) * len / NS; }
      for (let k = 0; k < NR; k++) {
        const th = (k / NR) * Math.PI * 2, o = Math.cos(th) * up, v = Math.cos(th) * H * (o < 0 ? 0.45 : 1); // 口の内側（向かい合う面）は平たい
        const [U, V] = o < -0.35 ? uv(j.px.in, f, 0.5 + 0.45 * Math.sin(th)) : uv(j.px.jaw, f, (up > 0 ? 0 : 0.5) + 0.25 + 0.24 * o);
        ids.push(vert(Math.sin(th) * W, y + v * Math.cos(a), z - v * Math.sin(a), U, V, c.s - (z - c.z) / L, 0));
      }
      tip.y = y; tip.z = z; tip.a = a;
    }
    for (let i = 0; i < NS; i++) for (let k = 0; k < NR; k++) { const p = i * NR + k, q = i * NR + ((k + 1) % NR); idx.push(ids[p], ids[p + NR], ids[q], ids[q], ids[p + NR], ids[q + NR]); }
    const [cu, cv] = uv(j.px.jaw, 1, up > 0 ? 0.25 : 0.75), m = vert(0, tip.y, tip.z + 0.002 * L, cu, cv, c.s, 0);
    for (let k = 0; k < NR; k++) idx.push(m, ids[NS * NR + ((k + 1) % NR)], ids[NS * NR + k]);
    const W = c.w * 0.4, R = hh * (up > 0 ? 1.35 : 0.75), r = hh * 0.2, sT = c.s - (tip.z - c.z) / L;
    if (up > 0) { // 鼻の飾り：細い付け根から扇のように開く葉。前上へ立ち、縁は波打って外へ反る
      for (const side of [1, -1]) {
        const NI = 6, NJ = 10, g: number[] = [];
        for (let i = 0; i <= NI; i++) for (let q = 0; q <= NJ; q++) {
          const f = i / NI, e = (q / NJ) * 2 - 1, sp = e * 0.95, d = R * (0.12 + f) * (1 - 0.16 * e * e), cup = R * 0.35 * f * f * (1 - 0.7 * e * e) + R * 0.07 * f * Math.sin(q * 2.4);
          const fw = d * Math.cos(sp), sd = d * Math.sin(sp), el = tip.a + 0.75, [U, V] = uv(j.px.leaf, q / NJ, 1 - f);
          g.push(vert(side * (W * 0.7 + sd * 0.55 + fw * 0.42 + cup), tip.y + hh * 0.05 + fw * Math.sin(el) - sd * 0.45 * side * side, tip.z - 0.002 * L + fw * Math.cos(el) * 0.75 - cup * 0.3, U, V, sT, 0));
        }
        for (let i = 0; i < NI; i++) for (let q = 0; q < NJ; q++) { const p = i * (NJ + 1) + q; idx.push(g[p], g[p + 1], g[p + NJ + 1], g[p + 1], g[p + NJ + 2], g[p + NJ + 1]); }
      }
    } else for (const side of [-1, 0, 1]) { // 下あごの先のひげ 3 本
      const g: number[] = [], N = 6, l = R * (side ? 0.85 : 1.1);
      for (let i = 0; i <= N; i++) { const f = i / N, q = r * 0.55 * (1 - 0.8 * f); for (let k = 0; k < 5; k++) { const th = (k / 5) * 6.283, [U, V] = uv(j.px.jaw, 0.9, 0.75); g.push(vert(side * (W * 0.7 + l * f * 0.45) + Math.cos(th) * q, tip.y - l * f * (0.55 + 0.4 * f), tip.z + l * f * (0.55 - 0.5 * f) + Math.sin(th) * q, U, V, sT, 0)); } }
      for (let i = 0; i < N; i++) for (let k = 0; k < 5; k++) { const p = i * 5 + k, q = i * 5 + ((k + 1) % 5); idx.push(g[p], g[p + 5], g[q], g[q], g[p + 5], g[q + 5]); }
    }
  }
}
