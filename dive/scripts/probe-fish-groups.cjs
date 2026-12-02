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

(async () => {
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
})();
