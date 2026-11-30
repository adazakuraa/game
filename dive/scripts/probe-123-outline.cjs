/**
 * (123) 写真の魚 30 種の作り直しの合格判定（DESIGN-123 §2.2 の 4 条件のうち、数値で測れる 3 つ）。
 * Usage: node scripts/probe-123-outline.cjs [id ...] [--artifact=dist/artifact.html] [--out=out.json] [--report]
 *   id を省くと 30 種すべて。--report は結果を表示するだけで、FAIL でも終了コード 0（作り直す前の測定用）。
 * 測るもの（体は L0 のジオメトリを真横の (z,y) に投影して塗りつぶしたもの。種の「胴」は aFin<0.5 の三角形、「外形」は全体）：
 *   ① 輪郭の重なり IoU：胴 ≥ 0.85、外形（ひれを含む）≥ 0.75。参照は docs/ref/photo-outline-123.json（写真の輪郭 40 列）。
 *      体の全長（尾びれまで）を 1 にそろえ、下端を合わせて上下に ±8% だけずらして最もよく重なる位置で比べる。
 *   ② 上から見た最大の幅（胴の |x| の最大の 2 倍）が体の指定 `W` の ±10%。
 *   ③ 塗りの色：背・体側・腹（体の 25〜75% の列で、胴の行を上下 3 等分）の平均色と写真の参照色の ΔE（CIE76）≤ 15。
 * 「写真のまま」の artifact（今の main）では写真の板を測るので、IoU はほぼ 1・色は n/a になる（動作確認用）。
 * 写真を外した（手続きの体が出る）artifact で測ると、作り直す前の出発点の値になる。
 * ④ 種の目印（立体で出ているか）は目で見る（shot-species.cjs の撮影）ので、このプローブでは測らない。
 */
const { boot, parseSpec, arg, path, fs } = require('./lib-shapes.cjs');
const REF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'ref', 'photo-outline-123.json'), 'utf8')).species;
let ids = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((s) => parseSpec(s).id);
if (!ids.length) ids = Object.keys(REF);
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const OUT = arg('out', '');
const REPORT = process.argv.includes('--report');
// --sweep=file.json：{id: [{...体の指定の上書き}, ...]}。候補ごとに def.fish へ上書きして測る（数値の調整用。結果は id#番号）
const SWEEP = arg('sweep', '') ? JSON.parse(fs.readFileSync(path.resolve(arg('sweep', '')), 'utf8')) : null;
const ASCII = process.argv.includes('--ascii');
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : REPORT ? 'FAIL(参考)' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

(async () => {
  const b = await boot(ARTIFACT, { width: 390, height: 844, dpr: 1 });
  const result = {};
  const jobs = [];
  for (const id of ids) jobs.push(...(SWEEP && SWEEP[id] ? SWEEP[id].map((ov, n) => [id, `${id}#${n}`, ov]) : [[id, id, null]]));
  for (const [id, key, ov] of jobs) {
    if (!REF[id]) { console.log(`SKIP  ${id}: 参照データがない`); continue; }
    result[key] = await b.page.evaluate(([id, ref, ASCII, ov]) => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game, c = g.creatures;
      const rt = c.list.find((x) => x.def.id === id);
      if (!rt) return { missing: true };
      if (rt.mesh) c.disposeMesh(rt);
      if (ov) {
        window.__origFish = window.__origFish || {};
        if (!window.__origFish[id]) window.__origFish[id] = JSON.parse(JSON.stringify(rt.def.fish));
        rt.def.fish = Object.assign(JSON.parse(JSON.stringify(window.__origFish[id])), ov);
        if (rt.def.fishKey) delete rt.def.fishKey;
        if (c.geoCache && c.geoCache.clear) c.geoCache.clear();
      }
      c.buildMesh(rt);
      const geo = rt.mesh.geometry;
      const P = geo.attributes.position, F = geo.attributes.aFin, UV = geo.attributes.uv;
      const idx = geo.index ? geo.index.array : null;
      const nTri = (idx ? idx.length : P.count) / 3;
      const vi = (t, k) => (idx ? idx[t * 3 + k] : t * 3 + k);
      // 外形の範囲（目 aFin=2 は除く）
      let zMin = 9, zMax = -9, yMin = 9, yMax = -9, wMax = 0;
      for (let i = 0; i < P.count; i++) {
        if (F.getX(i) > 1.5) continue;
        zMin = Math.min(zMin, P.getZ(i)); zMax = Math.max(zMax, P.getZ(i));
        yMin = Math.min(yMin, P.getY(i)); yMax = Math.max(yMax, P.getY(i));
        if (F.getX(i) < 0.5) wMax = Math.max(wMax, Math.abs(P.getX(i)));
      }
      const L = zMax - zMin, GX = 400, px = L / GX;
      const GY = Math.ceil((yMax - yMin) / px) + 1;
      const body = new Uint8Array(GX * GY), full = new Uint8Array(GX * GY);
      const uvG = new Float32Array(GX * GY * 2).fill(-1);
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
          const k = y * GX + x;
          full[k] = 1;
          if (isBody) {
            body[k] = 1;
            if (UV) {
              uvG[k * 2] = a * UV.getX(v[0]) + bb * UV.getX(v[1]) + cc * UV.getX(v[2]);
              uvG[k * 2 + 1] = a * UV.getY(v[0]) + bb * UV.getY(v[1]) + cc * UV.getY(v[2]);
            }
          }
        }
      }
      // 参照（写真）の輪郭を同じ格子に：横は 40 列の線形補間、縦は全長を 1 とした長さの単位（高さ = 1 / aspect）
      const prof = ref.prof, N = prof.length;
      let vMin = 9;
      for (const r of prof) vMin = Math.min(vMin, r[1]);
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
      let best = { iouBody: -1, dy: 0 };
      const range = Math.round(0.08 / (px)) ;
      for (let dy = -range; dy <= range; dy += 2) {
        const v2 = iou(body, refMask(true, dy));
        if (v2 > best.iouBody) best = { iouBody: v2, dy };
      }
      const iouFull = iou(full, refMask(false, best.dy));
      // 色：胴の 25〜75% の列で上下 3 等分
      const labOf = (rgb) => {
        const lin = rgb.map((v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
        const X = (0.4124564 * lin[0] + 0.3575761 * lin[1] + 0.1804375 * lin[2]) / 0.95047, Y = 0.2126729 * lin[0] + 0.7151522 * lin[1] + 0.072175 * lin[2], Z = (0.0193339 * lin[0] + 0.119192 * lin[1] + 0.9503041 * lin[2]) / 1.08883;
        const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
        return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
      };
      let colors = null;
      const map = rt.mesh.material.map, img = map && map.image;
      if (UV && img && (img.width || img.naturalWidth) && (!('complete' in img) || img.complete)) {
        const cv = document.createElement('canvas');
        const W = img.width || img.naturalWidth, H = img.height || img.naturalHeight;
        cv.width = W; cv.height = H;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0);
        const data = cx.getImageData(0, 0, W, H).data;
        const acc = { back: [0, 0, 0, 0], side: [0, 0, 0, 0], belly: [0, 0, 0, 0] };
        for (let x = Math.floor(GX * 0.25); x < Math.floor(GX * 0.75); x++) {
          const ys = [];
          for (let y = 0; y < GY; y++) if (body[y * GX + x]) ys.push(y);
          if (ys.length < 3) continue;
          ys.forEach((y, n) => {
            const k = y * GX + x, u = uvG[k * 2], v = uvG[k * 2 + 1];
            if (u < 0) return;
            const band = n >= ys.length * 2 / 3 ? 'back' : n >= ys.length / 3 ? 'side' : 'belly'; // y が大きいほど背
            const tx = Math.min(W - 1, Math.max(0, Math.floor(u * W))), ty = Math.min(H - 1, Math.max(0, Math.floor((1 - v) * H)));
            const o = (ty * W + tx) * 4;
            const a = acc[band]; a[0] += data[o]; a[1] += data[o + 1]; a[2] += data[o + 2]; a[3]++;
          });
        }
        colors = {};
        for (const k of ['back', 'side', 'belly']) {
          const a = acc[k];
          if (!a[3]) { colors[k] = null; continue; }
          const rgb = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
          const l1 = labOf(rgb), l2 = ref.colors[k].lab;
          colors[k] = { rgb: rgb.map(Math.round), dE: +Math.hypot(l1[0] - l2[0], l1[1] - l2[1], l1[2] - l2[2]).toFixed(1) };
        }
      }
      let ascii = '';
      if (ASCII) {
        // 重ね図（#＝両方の胴、b＝体だけ、r＝写真の胴だけ、+＝外形の中、.＝空）
        const rb = refMask(true, best.dy), rf = refMask(false, best.dy), cw = 6, ch = 12;
        for (let y = GY - 1; y >= 0; y -= ch) {
          let line = '';
          for (let x = 0; x < GX; x += cw) {
            let a = 0, c2 = 0, f2 = 0, r2 = 0;
            for (let yy = y; yy > y - ch && yy >= 0; yy--) for (let xx = x; xx < x + cw; xx++) { const k = yy * GX + xx; a |= body[k]; c2 |= rb[k]; f2 |= full[k]; r2 |= rf[k]; }
            line += a && c2 ? '#' : a ? 'b' : c2 ? 'r' : f2 && r2 ? '+' : f2 ? 'f' : r2 ? 'p' : '.';
          }
          ascii += line + '\n';
        }
      }
      const W = rt.def.fish ? rt.def.fish.W : null;
      return { fish: JSON.parse(JSON.stringify(rt.def.fish)), ascii, size: rt.def.size, iouBody: +best.iouBody.toFixed(3), iouFull: +iouFull.toFixed(3), dy: +(best.dy * px).toFixed(3), width: +(wMax * 2).toFixed(3), W, widthRatio: W ? +((wMax * 2) / W).toFixed(3) : null, colors, tri0: nTri };
    }, [id, REF[id], ASCII, ov]);
    if (ASCII && result[key].ascii) console.log(key + '\n' + result[key].ascii + '（# 重なり / b 体の胴のみ / r 写真の胴のみ / f 体の外形のみ / p 写真の外形のみ / + 外形が重なる）');
  }
  console.log('id\t体長\tIoU胴\tIoU外形\t幅/W\tΔE 背/体側/腹');
  for (const id of Object.keys(result)) {
    const r = result[id];
    if (!r) continue;
    if (r.missing) { console.log(`${id}\t(定義がない)`); continue; }
    const de = r.colors ? ['back', 'side', 'belly'].map((k) => (r.colors[k] ? r.colors[k].dE : '-')).join('/') : 'n/a';
    console.log([id, r.size, r.iouBody, r.iouFull, r.widthRatio ?? '-', de].join('\t'));
  }
  for (const id of Object.keys(result)) {
    const r = result[id];
    if (!r || r.missing) continue;
    check(`${id}: 胴の IoU ${r.iouBody} ≥ 0.85`, r.iouBody >= 0.85);
    check(`${id}: 外形の IoU ${r.iouFull} ≥ 0.75`, r.iouFull >= 0.75);
    if (r.widthRatio !== null) check(`${id}: 上からの幅 ${r.widthRatio} × W が ±10%`, Math.abs(r.widthRatio - 1) <= 0.1);
    else console.log(`NOTE  ${id}: 体の指定 W がない`);
    if (r.colors) for (const k of ['back', 'side', 'belly']) { if (r.colors[k]) check(`${id}: ${k} の色差 ΔE ${r.colors[k].dE} ≤ 15`, r.colors[k].dE <= 15); }
    else console.log(`NOTE  ${id}: 塗りが読めない（写真の板など）`);
  }
  check('ページエラーなし', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(result, null, 1)); }
  await b.close();
  process.exit(failed && !REPORT ? 1 : 0);
})();
