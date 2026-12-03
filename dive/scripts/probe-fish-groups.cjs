/**
 * (109) MF-0：魚のグループの「同じ下位プランの種どうしの輪郭の重なり」を測る道具（DESIGN-FISH-GROUPS §6.2・§7.3 の ⑥ 参照のない種の確かめ）。
 * Usage: node scripts/probe-fish-groups.cjs [id ...] [--group=KS,HA] [--plan=rockfish] [--rep] [--artifact=dist/artifact.html] [--out=out.json] [--strict] [--ref=id]
 *   指定がなければ 399 種すべて（docs/ref/fish-groups.json。`npx tsx scripts/fish-groups-list.mts --out=docs/ref/fish-groups.json` で書く）。
 *   体は probe-123-outline.cjs と同じく L0 のジオメトリを真横の (z,y) に投影して塗りつぶす（胴＝aFin<0.5 の三角形、外形＝目を除く全部）。
 *   全長（尾びれまで）を 1 にそろえ、下端を合わせ、上下に ±8% までずらして最もよく重なる位置で IoU を取る。格子は 200 列。
 * 測るもの（下位プランごと。1 種しかないプランは対象外）：
 *   ・基準の種（プランの代表＝体長が中央の 1 種。--ref=id で変える）との IoU（胴・外形）と、全ペアの最大 IoU（胴）
 *   ・合格の目安（§7.3）：基準の種との胴の IoU が 0.80 以上（同じグループの形に乗っている）かつ 0.98 未満（種の違いが数値で出ている）
 * MF-0 は道具の用意まで：今は同じプランの種どうしの形の違いが体高・幅の数値だけなので、0.98 以上（見分けがつかない）の組が多くて当たり前。
 * 既定は結果を表示するだけで終了コード 0（--strict で、0.98 以上の組があれば FAIL）。各グループの手順（MF-1〜）が、自分のグループを --strict で通す。
 * 前後の比べ方：同じ id で --out の JSON を見比べる（MF-0 は見た目を変えないので、変更前後の artifact で全値が一致する）。
 */
const { boot, expandIds, arg, path, fs } = require('./lib-shapes.cjs');
const REFS = process.argv.includes('--refs');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'ref', 'fish-groups.json'), 'utf8')).groups;
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const OUT = arg('out', '');
const STRICT = process.argv.includes('--strict');
const REFID = arg('ref', '');
let wanted = expandIds(process.argv.slice(2).filter((a) => !a.startsWith('--')));
const all = [];
for (const [g, v] of Object.entries(DATA)) for (const r of v.species) all.push({ ...r, grp: g });
if (!wanted.length) wanted = all.map((r) => ({ id: r.id }));
const want = new Set(wanted.map((x) => x.id));
// 下位プランごと（グループ・プラン名で束ねる。--rep などで絞ったときは、絞った種だけで測る）
const plans = new Map();
for (const r of all) if (want.has(r.id)) { const k = `${r.grp}/${r.plan}`; if (!plans.has(k)) plans.set(k, []); plans.get(k).push(r); }
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

async function runPlans() {
  const b = await boot(ARTIFACT, { width: 390, height: 844, dpr: 1 });
  const ids = [...plans.values()].flat().map((r) => r.id);
  // 1) 全種のマスク（胴・外形）を作る。ページの中で持つ（格子 200×200 ×2 ×種数）
  const built = await b.page.evaluate((ids) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, c = g.creatures;
    c.buildBudgetMs = 1e9;
    const GX = 200, GY = 200;
    window.__fgMasks = {};
    const info = {};
    for (const id of ids) {
      const rt = c.list.find((x) => x.def.id === id);
      if (!rt) { info[id] = { missing: true }; continue; }
      if (rt.mesh) c.disposeMesh(rt);
      rt.active = true;
      c.buildMesh(rt);
      const geo = rt.mesh.geometry, P = geo.attributes.position, F = geo.attributes.aFin, idx = geo.index ? geo.index.array : null;
      const nTri = (idx ? idx.length : P.count) / 3, vi = (t, k) => (idx ? idx[t * 3 + k] : t * 3 + k);
      let zMin = 9, zMax = -9, yMin = 9, yMax = -9;
      for (let i = 0; i < P.count; i++) {
        if (F && F.getX(i) > 1.5) continue;
        zMin = Math.min(zMin, P.getZ(i)); zMax = Math.max(zMax, P.getZ(i));
        yMin = Math.min(yMin, P.getY(i)); yMax = Math.max(yMax, P.getY(i));
      }
      const L = zMax - zMin, px = L / GX;
      const body = new Uint8Array(GX * GY), full = new Uint8Array(GX * GY);
      for (let t = 0; t < nTri; t++) {
        const v = [0, 1, 2].map((k) => vi(t, k));
        if (F && v.some((i) => F.getX(i) > 1.5)) continue;
        const isBody = !F || v.every((i) => F.getX(i) < 0.5);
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
          full[y * GX + x] = 1;
          if (isBody) body[y * GX + x] = 1;
        }
      }
      window.__fgMasks[id] = { body, full };
      info[id] = { L: +L.toFixed(4), hRatio: +((yMax - yMin) / L).toFixed(4) };
      c.disposeMesh(rt);
    }
    return info;
  }, ids);
  // 2) 下位プランごとの IoU（ページの中で。上下に ±8% = 16 行まで、2 行ずつずらして最大）
  const result = {};
  for (const [key, rows] of plans) {
    if (rows.length < 2) continue;
    const sorted = [...rows].sort((a, b) => a.size - b.size);
    const ref = (REFID && rows.find((r) => r.id === REFID)) || sorted[Math.floor((sorted.length - 1) / 2)];
    result[key] = await b.page.evaluate(([ids, refId]) => {
      const GX = 200, GY = 200, R = 16;
      const iou = (a, b2, dy) => {
        let i = 0, u = 0;
        for (let y = 0; y < GY; y++) {
          const y2 = y - dy;
          for (let x = 0; x < GX; x++) { const A = a[y * GX + x], B = y2 >= 0 && y2 < GY ? b2[y2 * GX + x] : 0; if (A && B) i++; if (A || B) u++; }
        }
        return u ? i / u : 0;
      };
      const best = (a, b2, a2, b3) => { let m = { v: -1, dy: 0 }; for (let dy = -R; dy <= R; dy += 2) { const v = iou(a, b2, dy); if (v > m.v) m = { v, dy }; } return { body: m.v, full: iou(a2, b3, m.dy) }; };
      const M = window.__fgMasks;
      const out = { ref: refId, species: {}, maxPair: { v: 0, a: '', b: '' }, nPairs: 0, nSame: 0 };
      for (const id of ids) {
        if (!M[id]) continue;
        if (id === refId) { out.species[id] = { body: 1, full: 1, isRef: true }; continue; }
        const r = best(M[id].body, M[refId].body, M[id].full, M[refId].full);
        out.species[id] = { body: +r.body.toFixed(4), full: +r.full.toFixed(4) };
      }
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        if (!M[ids[i]] || !M[ids[j]]) continue;
        const r = best(M[ids[i]].body, M[ids[j]].body, M[ids[i]].full, M[ids[j]].full);
        out.nPairs++;
        if (r.body >= 0.98) out.nSame++;
        if (r.body > out.maxPair.v) out.maxPair = { v: +r.body.toFixed(4), a: ids[i], b: ids[j] };
      }
      return out;
    }, [rows.map((r) => r.id), ref.id]);
    result[key].n = rows.length;
  }
  console.log('グループ/プラン\t種\t基準の種\t基準との胴IoU（最小〜最大）\t0.80 未満\t0.98 以上の組／全組\t最も似た組');
  let sameTotal = 0, lowTotal = 0;
  for (const [key, r] of Object.entries(result)) {
    const vals = Object.entries(r.species).filter(([, s]) => !s.isRef).map(([id, s]) => [id, s.body]);
    const mn = vals.length ? Math.min(...vals.map((x) => x[1])) : 1, mx = vals.length ? Math.max(...vals.map((x) => x[1])) : 1;
    const low = vals.filter((x) => x[1] < 0.8).map((x) => x[0]);
    sameTotal += r.nSame; lowTotal += low.length;
    console.log([key, r.n, r.ref, `${mn.toFixed(3)}〜${mx.toFixed(3)}`, low.length ? low.join(',') : '-', `${r.nSame}／${r.nPairs}`, `${r.maxPair.a}-${r.maxPair.b} ${r.maxPair.v}`].join('\t'));
  }
  console.log(`下位プラン ${Object.keys(result).length} 個：基準の種との胴の IoU が 0.80 未満の種 ${lowTotal}、0.98 以上（見分けがつかない）の組 ${sameTotal}`);
  const missing = Object.entries(built).filter(([, v]) => v.missing).map(([k]) => k);
  check('対象の種がすべてゲームに入っている', missing.length === 0, missing.slice(0, 5).join(','));
  if (STRICT) { check('同じ下位プランに見分けがつかない（IoU ≥ 0.98）組がない', sameTotal === 0, `${sameTotal} 組`); check('基準の種との胴の IoU が 0.80 未満の種がない', lowTotal === 0, `${lowTotal} 種`); }
  check('ページエラーなし', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ shapes: built, plans: result }, null, 1)); }
  await b.close();
  process.exit(failed ? 1 : 0);
}

// ---------------------------------------------------------------------------------------------
// (109) MF-R：参照の輪郭との比べ（--refs）。DESIGN-FISH-GROUPS §7.3 の 8 項目を、参照のある種について測る。
// 参照は docs/ref/photo-outline-123.json（(123) の 30 種。輪郭だけ）と docs/ref/outline-groups.json（MF-R で足した種。輪郭＋目・口角・頭の終わり・尾の付け根）。
// 計算（投影・そろえ方・IoU）は probe-123-outline.cjs と同じ：L0 を (z,y) に投影して塗りつぶし（胴＝aFin<0.5 の三角形、外形＝目を除く全部）、格子 400 列、
//   下端を合わせて上下にずらして胴がいちばん重なる位置で比べる。真上は (z,x) に投影し、ref.top と比べる。
// 専用の体（サメ・哺乳類・ウミガメ・エイなど）は aFin でひれを分けていないものがあるので、aFin にひれ（0.5〜1.5）がなければ、
//   参照を作ったときと同じ方法（各列の最大の内接円。photo_fish.py の「胴」）で外形から胴を決める。
// ---------------------------------------------------------------------------------------------
const REFDIR = path.join(__dirname, '..', 'docs', 'ref');
function loadRefs() {
  const r = {};
  const p123 = path.join(REFDIR, 'photo-outline-123.json');
  if (fs.existsSync(p123)) for (const [id, v] of Object.entries(JSON.parse(fs.readFileSync(p123, 'utf8')).species)) r[id] = { ...v, from: '123' };
  const pg = path.join(REFDIR, 'outline-groups.json');
  if (fs.existsSync(pg)) for (const [id, v] of Object.entries(JSON.parse(fs.readFileSync(pg, 'utf8')).species)) r[id] = { ...(r[id] || {}), ...v, from: r[id] ? 'both' : 'groups' };
  return r;
}
// ページの中で動く関数（引数は 1 つの object で渡す）。外の変数は使えない
function measureInPage({ id, ref, view }) {
  const g = window.__THREE_GAME_TEST_HOOKS__.game, c = g.creatures;
  const rt = c.list.find((x) => x.def.id === id);
  if (!rt) return { missing: true };
  c.buildBudgetMs = 1e9; rt.active = true;
  if (rt.mesh) c.disposeMesh(rt);
  c.buildMesh(rt);
  const geo = rt.mesh.geometry, P = geo.attributes.position, F = geo.attributes.aFin;
  const idx = geo.index ? geo.index.array : null, nTri = (idx ? idx.length : P.count) / 3, vi = (t, k) => (idx ? idx[t * 3 + k] : t * 3 + k);
  const GX = 400;
  let hasFin = false;
  if (F) for (let i = 0; i < F.count; i++) { const f = F.getX(i); if (f > 0.5 && f < 1.5) { hasFin = true; break; } }
  const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return [i, u]; };
  const iouOf = (a, b) => { const [i, u] = iou(a, b); return u ? i / u : 0; };
  // 参照と同じ「胴」：各列の最大の内接円（距離変換）の ±1.15 倍。thin な膜（ひれ）は大きな円を持たない
  const dtCore = (full, GY) => {
    const INF = 1e9, d = new Float32Array(GX * GY);
    for (let k = 0; k < d.length; k++) d[k] = full[k] ? INF : 0;
    const at = (x, y) => (x < 0 || y < 0 || x >= GX || y >= GY ? INF : d[y * GX + x]);
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const k = y * GX + x; if (!d[k]) continue; d[k] = Math.min(d[k], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4142, at(x + 1, y - 1) + 1.4142); }
    for (let y = GY - 1; y >= 0; y--) for (let x = GX - 1; x >= 0; x--) { const k = y * GX + x; if (!d[k]) continue; d[k] = Math.min(d[k], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4142, at(x - 1, y + 1) + 1.4142); }
    const core = new Uint8Array(GX * GY);
    for (let x = 0; x < GX; x++) {
      let top = -1, bot = GY, yc = -1, best = -1;
      for (let y = 0; y < GY; y++) { const k = y * GX + x; if (full[k]) { top = y; if (bot === GY) bot = y; } if (d[k] > best && d[k] < INF) { best = d[k]; yc = y; } }
      if (top < 0 || yc < 0) continue;
      const r = best * 1.15, y0 = Math.max(bot, Math.ceil(yc - r)), y1 = Math.min(top, Math.floor(yc + r));
      for (let y = y0; y <= y1; y++) core[y * GX + x] = 1;
    }
    return core;
  };
  const raster = (axis) => {
    const V = axis === 'y' ? (i) => P.getY(i) : (i) => P.getX(i);
    let zMin = 9, zMax = -9, vMin = 9, vMax = -9, wMax = 0;
    for (let i = 0; i < P.count; i++) {
      if (F && F.getX(i) > 1.5) continue;
      zMin = Math.min(zMin, P.getZ(i)); zMax = Math.max(zMax, P.getZ(i)); vMin = Math.min(vMin, V(i)); vMax = Math.max(vMax, V(i));
      if (!F || F.getX(i) < 0.5) wMax = Math.max(wMax, Math.abs(P.getX(i)));
    }
    const L = zMax - zMin, px = L / GX, GY = Math.ceil((vMax - vMin) / px) + 1;
    const body = new Uint8Array(GX * GY), full = new Uint8Array(GX * GY);
    for (let t = 0; t < nTri; t++) {
      const v = [0, 1, 2].map((k) => vi(t, k));
      if (F && v.some((i) => F.getX(i) > 1.5)) continue;
      const isBody = !F || !hasFin || v.every((i) => F.getX(i) < 0.5);
      const q = v.map((i) => [(P.getZ(i) - zMin) / px, (V(i) - vMin) / px]);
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
        full[y * GX + x] = 1;
        if (isBody) body[y * GX + x] = 1;
      }
    }
    const core = hasFin ? body : dtCore(full, GY);
    // 目（aFin = 2）：x > 0 側の頂点の中心と直径（真横のとき）
    let eye = null;
    if (F && axis === 'y') {
      const pts = [];
      for (let i = 0; i < P.count; i++) if (F.getX(i) > 1.5 && P.getX(i) > 0) pts.push([P.getZ(i), P.getY(i)]);
      if (pts.length >= 3) {
        const zs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const zc = (Math.min(...zs) + Math.max(...zs)) / 2, yc = (Math.min(...ys) + Math.max(...ys)) / 2;
        eye = { x: (zc - zMin) / L, y: (yc - vMin) / L, d: Math.max(Math.max(...zs) - Math.min(...zs), Math.max(...ys) - Math.min(...ys)) / L };
      }
    }
    return { L, px, GY, vMin, body: core, full, wMax, eye };
  };
  const refMask = (R, prof, aspect, core, dy, pxRef) => {
    const N = prof.length; let vMin = 9; for (const r of prof) vMin = Math.min(vMin, r[1]);
    const m = new Uint8Array(GX * R.GY);
    for (let x = 0; x < GX; x++) {
      const u = ((x + 0.5) / GX) * (N - 1), i0 = Math.min(N - 2, Math.floor(u)), f = u - i0;
      const lo = (1 - f) * prof[i0][core ? 3 : 1] + f * prof[i0 + 1][core ? 3 : 1], hi = (1 - f) * prof[i0][core ? 2 : 0] + f * prof[i0 + 1][core ? 2 : 0];
      if (hi <= lo) continue;
      const y0 = Math.round((lo - vMin) / aspect / pxRef + dy), y1 = Math.round((hi - vMin) / aspect / pxRef + dy);
      for (let y = Math.max(0, y0); y < Math.min(R.GY, y1); y++) m[y * GX + x] = 1;
    }
    return m;
  };
  // 123 の計算（体の全長 L を 1 とみなす：参照の縦は /px = ×GX/L）に、そのまま合わせる。参考として、参照の長さを 1 とする計算（pxRef = 1/GX）も出す
  const align = (R, prof, aspect, pxRef) => {
    let best = { v: -1, dy: 0 };
    const range = Math.round(0.08 / R.px);
    for (let dy = -range; dy <= range; dy += 2) { const v = iouOf(R.body, refMask(R, prof, aspect, true, dy, pxRef)); if (v > best.v) best = { v, dy }; }
    return best;
  };
  const colStats = (m, GY) => { let maxH = 0, cols = 0; for (let x = 0; x < GX; x++) { let n = 0; for (let y = 0; y < GY; y++) n += m[y * GX + x]; if (n) { cols++; if (n > maxH) maxH = n; } } return { maxH, cols }; };
  const out = { kind: rt.def.kind, size: rt.def.size, tri0: nTri, hasFin, from: ref.from };
  const wDef = rt.def.fish && rt.def.fish.W ? rt.def.fish.W : null;
  // ---- 真横 ----
  if (view !== 'top' && ref.prof) {
    const R = raster('y'), pxA = R.px, pxB = 1 / GX;
    const b123 = align(R, ref.prof, ref.aspect, pxA), bTrue = align(R, ref.prof, ref.aspect, pxB);
    const rb = refMask(R, ref.prof, ref.aspect, true, b123.dy, pxA), rf = refMask(R, ref.prof, ref.aspect, false, b123.dy, pxA);
    const rbT = refMask(R, ref.prof, ref.aspect, true, bTrue.dy, pxB), rfT = refMask(R, ref.prof, ref.aspect, false, bTrue.dy, pxB);
    const side = { L: +R.L.toFixed(4), iouBody: +b123.v.toFixed(3), iouFull: +iouOf(R.full, rf).toFixed(3), iouBodyTrue: +bTrue.v.toFixed(3), iouFullTrue: +iouOf(R.full, rfT).toFixed(3), dy: +(b123.dy * R.px).toFixed(3) };
    // ⑤ 体高の比：胴の最大の高さ ÷ 胴の長さ（参照は長さを 1 とする計算の胴）。ゲーム側／参照側 − 1
    const gs = colStats(R.body, R.GY), rs = colStats(rbT, R.GY);
    side.hRatio = gs.cols ? +(gs.maxH / gs.cols).toFixed(3) : null; side.hRatioRef = rs.cols ? +(rs.maxH / rs.cols).toFixed(3) : null;
    side.hErr = side.hRatio && side.hRatioRef ? +(side.hRatio / side.hRatioRef - 1).toFixed(3) : null;
    if (ref.head && ref.ped) {
      const xh = Math.round(ref.head.x * GX), xp = Math.round(ref.ped.x * GX);
      const sub = (a, from, to) => { const m = new Uint8Array(a.length); for (let y = 0; y < R.GY; y++) for (let x = Math.max(0, from); x < Math.min(GX, to); x++) m[y * GX + x] = a[y * GX + x]; return m; };
      // ③ 頭の輪郭：えらぶたの後縁から吻端までの外形の IoU（胴の最適なずれで）
      side.iouHead = +iouOf(sub(R.full, xh, GX), sub(rf, xh, GX)).toFixed(3);
      // ④ ひれの領域（外形 − 胴）を 3 つに：尾（尾の付け根より後ろ）・背としり（付け根から頭の終わりまでの上下）・胸（頭の終わりの前後の腹側）
      const finG = new Uint8Array(R.full.length), finR = new Uint8Array(R.full.length);
      for (let k = 0; k < finG.length; k++) { finG[k] = R.full[k] && !R.body[k] ? 1 : 0; finR[k] = rf[k] && !rb[k] ? 1 : 0; }
      const mid = (m) => { // 胴の上下の中央の行（腹側の判定用）：各列の胴の中心を平均
        let s = 0, n = 0; for (let y = 0; y < R.GY; y++) for (let x = 0; x < GX; x++) if (m[y * GX + x]) { s += y; n++; } return n ? s / n : R.GY / 2; };
      const gMid = mid(R.body), rMid = mid(rb);
      const region = (m, name, midRow) => {
        const o = new Uint8Array(m.length);
        for (let y = 0; y < R.GY; y++) for (let x = 0; x < GX; x++) {
          const k = y * GX + x; if (!m[k]) continue;
          const pect = x >= xh - 0.15 * GX && x < xh + 0.1 * GX && y < midRow;
          const inTail = x < xp, inDS = !inTail && x < xh;
          if (name === 'tail' ? inTail : name === 'pect' ? pect : (inDS && !pect)) o[k] = 1;
        }
        return o;
      };
      for (const nm of ['tail', 'dorsal', 'pect']) {
        const a = region(finG, nm, gMid), b = region(finR, nm, rMid), [i, u] = iou(a, b);
        side['fin_' + nm] = u >= 30 ? +(i / u).toFixed(3) : null; side['finArea_' + nm] = [i, u];
      }
    }
    // ⑦ 目：中心の位置（体長に対する）と直径（参照との比）
    if (ref.eye && R.eye) {
      side.eye = { x: +R.eye.x.toFixed(3), d: +R.eye.d.toFixed(3), dx: +(R.eye.x - ref.eye.x).toFixed(3), dRatio: +(R.eye.d / ref.eye.d).toFixed(2) };
    } else if (ref.eye) side.eye = { noEye: true };
    // ⑥ 口：ゲームの形に口角の位置を取り出せる入口がない（口は画像の塗り）。MF-F の E3（口）が入ってから測る
    side.mouth = ref.mouth ? { ref: +(1 - ref.mouth.x).toFixed(3), game: null } : null;
    out.side = side;
    // ⑧ 上から見た最大の幅（胴の |x| の 2 倍）÷ 指定 W
    out.width = { w: +(R.wMax * 2).toFixed(3), W: wDef, ratio: wDef ? +((R.wMax * 2) / wDef).toFixed(3) : null };
  }
  // ---- 真上 ----
  if (view !== 'side' && ref.top) {
    const R = raster('x'), pxA = R.px;
    const b = align(R, ref.top.prof, ref.top.aspect, pxA), bT = align(R, ref.top.prof, ref.top.aspect, 1 / GX);
    const rf = refMask(R, ref.top.prof, ref.top.aspect, false, b.dy, pxA), rfT = refMask(R, ref.top.prof, ref.top.aspect, false, bT.dy, 1 / GX);
    out.top = { iouBody: +b.v.toFixed(3), iouFull: +iouOf(R.full, rf).toFixed(3), iouBodyTrue: +bT.v.toFixed(3), iouFullTrue: +iouOf(R.full, rfT).toFixed(3) };
  }
  return out;
}

async function runRefs() {
  const refs = loadRefs();
  const view = arg('view', 'both');
  let ids = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((s) => s.split(':')[0]);
  const gArg = arg('group', '');
  if (!ids.length) ids = Object.keys(refs);
  if (gArg) { const set = new Set(); for (const g of gArg.split(',')) for (const r of (DATA[g] ? DATA[g].species : [])) set.add(r.id); ids = ids.filter((i) => set.has(i)); }
  const nr = ids.filter((i) => !refs[i]); if (nr.length) console.log(`NOTE  参照がない種は測らない：${nr.join(',')}`);
  ids = ids.filter((i) => refs[i]);
  const b = await boot(ARTIFACT, { width: 390, height: 844, dpr: 1 });
  const result = {};
  for (const id of ids) result[id] = await b.page.evaluate(measureInPage, { id, ref: refs[id], view });
  const f = (v, d = 2) => (v === null || v === undefined ? '-' : typeof v === 'number' ? v.toFixed(d) : String(v));
  console.log('id\t参照\t①胴\t②外形\t③頭\t④尾\t④背尻\t④胸\t⑤体高比(差)\t⑥口\t⑦目dx\t⑦目d比\t⑧幅/W\t真上:胴\t真上:外形');
  for (const id of ids) {
    const r = result[id];
    if (r.missing) { console.log(`${id}\t(定義がない)`); continue; }
    const s = r.side || {}, t = r.top || {};
    console.log([id, r.from, f(s.iouBody, 3), f(s.iouFull, 3), f(s.iouHead, 3), f(s.fin_tail, 3), f(s.fin_dorsal, 3), f(s.fin_pect, 3), s.hRatio === undefined ? '-' : `${f(s.hRatio, 3)}(${s.hErr >= 0 ? '+' : ''}${f(s.hErr, 2)})`, s.mouth ? `参照${s.mouth.ref}/ゲーム-` : '-', s.eye && !s.eye.noEye ? f(s.eye.dx, 3) : '-', s.eye && !s.eye.noEye ? f(s.eye.dRatio, 2) : '-', r.width ? f(r.width.ratio, 2) : '-', f(t.iouBody, 3), f(t.iouFull, 3)].join('\t'));
  }
  // 合格の扱い（§7.3）：①②⑤ は必須。③④⑥⑦ は下回ったら理由を出す（参考）。真上の参照があれば ⑧ の IoU ≥ 0.80
  const need = [], note = [];
  for (const id of ids) {
    const r = result[id]; if (!r || r.missing) continue;
    const s = r.side, t = r.top;
    if (s) {
      need.push([`${id}: ① 胴 ${s.iouBody} ≥ 0.85`, s.iouBody >= 0.85]);
      need.push([`${id}: ② 外形 ${s.iouFull} ≥ 0.75`, s.iouFull >= 0.75]);
      if (s.hErr !== null && s.hErr !== undefined) need.push([`${id}: ⑤ 体高比 ${s.hRatio}（参照 ${s.hRatioRef}、差 ${s.hErr}）±10%`, Math.abs(s.hErr) <= 0.1]);
      if (s.iouHead !== undefined && s.iouHead < 0.8) note.push(`${id}: ③ 頭 ${s.iouHead} < 0.80（理由：参照の写真の姿勢・口の開き・ひれの開きなどを見て書く）`);
      if (s.fin_tail != null && s.fin_tail < 0.6) note.push(`${id}: ④ 尾 ${s.fin_tail} < 0.60`);
      if (s.fin_dorsal != null && s.fin_dorsal < 0.55) note.push(`${id}: ④ 背・しり ${s.fin_dorsal} < 0.55`);
      if (s.eye && !s.eye.noEye && (Math.abs(s.eye.dx) > 0.02 || Math.abs(s.eye.dRatio - 1) > 0.2)) note.push(`${id}: ⑦ 目 ずれ ${s.eye.dx}／直径比 ${s.eye.dRatio}（基準：±0.02／±20%）`);
      if (s.mouth) note.push(`${id}: ⑥ 口：ゲーム側に口角を取り出す入口がない（参照の口角は吻端から頭の長さの ${s.mouth.ref} ではなく体長の ${s.mouth.ref} の位置）`);
    }
    if (r.width && r.width.ratio !== null) need.push([`${id}: ⑧ 上からの幅 ${r.width.ratio} × W が ±10%`, Math.abs(r.width.ratio - 1) <= 0.1]);
    if (t) need.push([`${id}: ⑧ 真上の外形 IoU ${t.iouFull} ≥ 0.80`, t.iouFull >= 0.8]);
  }
  const nFail = need.filter((x) => !x[1]).length;
  console.log(`\n参照のある種 ${ids.length}：必須の項目 ${need.length} のうち基準を割った ${nFail}、参考の項目の知らせ ${note.length}`);
  if (process.argv.includes('--verbose')) { for (const [n, ok] of need) console.log(`${ok ? 'PASS' : 'FAIL(参考)'}  ${n}`); for (const n of note) console.log('NOTE  ' + n); }
  else for (const [n, ok] of need) if (!ok) console.log(`FAIL(参考)  ${n}`);
  const errs = b.errors.length;
  console.log(`${errs ? 'FAIL' : 'PASS'}  ページエラーなし${errs ? ' — ' + b.errors.slice(0, 3).join(' | ') : ''}`);
  if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), note: 'iouBody/iouFull は (123) の計算（参照の縦を /px＝×GX/L）、*True は参照の長さを 1 とする計算。', refs: result }, null, 1)); }
  await b.close();
  // 既定は測るだけ（基準を割っても終了コード 0）。--strict で必須の項目が 1 つでも割れたら FAIL
  process.exit(errs || (STRICT && nFail) ? 1 : 0);
}

if (REFS) runRefs(); else runPlans();
