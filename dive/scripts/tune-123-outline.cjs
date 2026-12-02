/**
 * (123) P-3 用：体の数値を座標降下で探し、写真の輪郭（docs/ref/photo-outline-123.json）との IoU を最大にする作業用ツール。
 * Usage: node scripts/tune-123-outline.cjs id[:fixedKey=val,...] ... [--artifact=dist/artifact.html] [--iters=3]
 * 出力：探索後の値（species のコードへは手で写す）。胴 IoU と外形 IoU の和を最大に（W は動かさない）。
 */
const { boot, parseSpec, arg, path, fs } = require('./lib-shapes.cjs');
const REF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'ref', 'photo-outline-123.json'), 'utf8')).species;
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((s) => parseSpec(s).id);
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const ITERS = +arg('iters', '3');
(async () => {
  const b = await boot(ARTIFACT, { width: 390, height: 844, dpr: 1 });
  for (const id of ids) {
    const res = await b.page.evaluate(([id, ref, ITERS]) => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game, c = g.creatures;
      const rt = c.list.find((x) => x.def.id === id);
      if (!rt) return { missing: true };
      const f0 = JSON.parse(JSON.stringify(rt.def.fish));
      const parts = rt.def.fish.parts;
      const measure = () => {
        if (rt.mesh) c.disposeMesh(rt);
        c.buildMesh(rt);
        const geo = rt.mesh.geometry, P = geo.attributes.position, F = geo.attributes.aFin;
        const idx = geo.index ? geo.index.array : null;
        const nTri = (idx ? idx.length : P.count) / 3;
        const vi = (t, k) => (idx ? idx[t * 3 + k] : t * 3 + k);
        let zMin = 9, zMax = -9, yMin = 9, yMax = -9;
        for (let i = 0; i < P.count; i++) {
          if (F.getX(i) > 1.5) continue;
          zMin = Math.min(zMin, P.getZ(i)); zMax = Math.max(zMax, P.getZ(i));
          yMin = Math.min(yMin, P.getY(i)); yMax = Math.max(yMax, P.getY(i));
        }
        const L = zMax - zMin, GX = 300, px = L / GX, GY = Math.ceil((yMax - yMin) / px) + 1;
        const body = new Uint8Array(GX * GY), full = new Uint8Array(GX * GY);
        for (let t = 0; t < nTri; t++) {
          const v = [0, 1, 2].map((k) => vi(t, k));
          if (v.some((i) => F.getX(i) > 1.5)) continue;
          const isBody = v.every((i) => F.getX(i) < 0.5);
          const q = v.map((i) => [(P.getZ(i) - zMin) / px, (P.getY(i) - yMin) / px]);
          const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))), x1 = Math.min(GX - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
          const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), y1 = Math.min(GY - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
          const den = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]);
          if (Math.abs(den) < 1e-9) continue;
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const fx = x + 0.5, fy = y + 0.5;
            const a = ((q[1][1] - q[2][1]) * (fx - q[2][0]) + (q[2][0] - q[1][0]) * (fy - q[2][1])) / den;
            const bb = ((q[2][1] - q[0][1]) * (fx - q[2][0]) + (q[0][0] - q[2][0]) * (fy - q[2][1])) / den;
            const cc = 1 - a - bb;
            if (a < -0.02 || bb < -0.02 || cc < -0.02) continue;
            full[y * GX + x] = 1; if (isBody) body[y * GX + x] = 1;
          }
        }
        const prof = ref.prof, N = prof.length;
        let vMin = 9; for (const r of prof) vMin = Math.min(vMin, r[1]);
        const refMask = (core, dy) => {
          const m = new Uint8Array(GX * GY);
          for (let x = 0; x < GX; x++) {
            const u = ((x + 0.5) / GX) * (N - 1), i0 = Math.min(N - 2, Math.floor(u)), f = u - i0;
            const lo = (1 - f) * prof[i0][core ? 3 : 1] + f * prof[i0 + 1][core ? 3 : 1];
            const hi = (1 - f) * prof[i0][core ? 2 : 0] + f * prof[i0 + 1][core ? 2 : 0];
            if (hi <= lo) continue;
            const y0 = Math.round(((lo - vMin) / ref.aspect / px) + dy), y1 = Math.round(((hi - vMin) / ref.aspect / px) + dy);
            for (let y = Math.max(0, y0); y < Math.min(GY, y1); y++) m[y * GX + x] = 1;
          }
          return m;
        };
        const iou = (a, b2) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b2[k]) i++; if (a[k] || b2[k]) u++; } return u ? i / u : 0; };
        let best = { v: -1, dy: 0 };
        const range = Math.round(0.08 / px);
        for (let dy = -range; dy <= range; dy += 2) { const v2 = iou(body, refMask(true, dy)); if (v2 > best.v) best = { v: v2, dy }; }
        return { body: best.v, full: iou(full, refMask(false, best.dy)) };
      };
      // 探索する項目：[取得, 設定, 最小, 最大, 刻み比]
      const F = () => rt.def.fish;
      const items = [
        ['H', (v) => (F().H = v), 0.2, 0.7],
        ['hump', (v) => (F().hump = v), 0, 0.3],
        ['peak', (v) => (F().peak = v), 0.35, 0.85],
        ['nose', (v) => (F().nose = v), 0.2, 0.9],
        ['ped', (v) => (F().ped = v), 0.05, 0.25],
        ['tailL', (v) => (F().tailL = v), 0.1, 0.32],
        ['tailH', (v) => (F().tailH = v), 0.15, 0.6],
        ['wPeak', (v) => (F().wPeak = v), 0.45, 0.8],
        ['belly', (v) => (F().belly = v), -0.2, 0.3],
        ['d.h', (v) => (F().dorsal[0].h = v), 0.07, 0.2],
        ['an.h', (v) => (F().anal[0].h = v), 0.06, 0.2],
      ];
      const cur = {};
      const getv = (n) => { const f = F(); switch (n) { case 'd.a': return f.dorsal[0].a; case 'd.b': return f.dorsal[0].b; case 'd.h': return f.dorsal[0].h; case 'an.a': return f.anal[0].a; case 'an.b': return f.anal[0].b; case 'an.h': return f.anal[0].h; case 'belly': return f.belly ?? 0; case 'hump': return f.hump ?? 0.1; case 'wPeak': return f.wPeak ?? 0.65; case 'tailL': return f.tailL ?? 0.2; case 'tailH': return f.tailH ?? 0.35; default: return f[n] ?? 0.5; } };
      const score = (m) => m.body * 1.0 + m.full * 0.6;
      let m = measure(), s = score(m);
      const start = { ...m };
      let step = 0.25;
      for (let it = 0; it < ITERS; it++) {
        for (const [n, set, lo, hi] of items) {
          let v0 = getv(n);
          for (const d of [step, -step]) {
            const v = Math.min(hi, Math.max(lo, v0 + d * (hi - lo) * 0.3));
            if (v === v0) continue;
            set(v);
            const m2 = measure(), s2 = score(m2);
            if (s2 > s + 1e-4) { s = s2; m = m2; v0 = v; } else set(v0);
          }
          cur[n] = v0;
        }
        step *= 0.5;
      }
      const f = F();
      const out = { start, end: m, params: { H: f.H, hump: f.hump, peak: f.peak, nose: f.nose, ped: f.ped, tailL: f.tailL, tailH: f.tailH, wPeak: f.wPeak, belly: f.belly, dorsal: f.dorsal[0], anal: f.anal[0] } };
      rt.def.fish = f0; rt.def.fish.parts = parts;
      return out;
    }, [id, REF[id], ITERS]);
    console.log(id, JSON.stringify(res));
  }
  await b.close();
})();
