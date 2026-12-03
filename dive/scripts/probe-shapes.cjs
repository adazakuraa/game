/**
 * M-0：種の体の計測。L0／L1 の三角形数・生成時間（1 種）・撮影の判定（frac・fit）を表にして JSON に保存する。
 * Usage: node scripts/probe-shapes.cjs <id[:place]> [...] [--group=KS,HA] [--plan=rockfish] [--rep] [--artifact=dist/artifact.html] [--out=out.json] [--l0=4500] [--l1=400] [--ms=8]
 *   --group／--plan／--rep は魚のグループ単位の指定（(109) MF-0。lib-shapes.cjs の expandIds。下位プランごとの代表種だけなら --group=KS --rep）。
 *   --l0 は L0 の上限（既定は体長で決まる：0.4m 未満 1500／1.5m 未満 2500／それ以上 4500）。--l1 は L1 の上限（既定 400）。
 *   体が「専用」（サメ・哺乳類。M-1 以降は新しい体）のときだけ L0／L1／生成時間を判定に入れる。写真・共通の魚は表示のみ（NOTE）。
 *   生成時間は（暖機のあと 1 回測る）SwiftShader の VM での値（1 種 8ms 以下が目安）。撮影の判定は変更前後で frac・fit の分布が変わらないことを比べる。
 * 変更前後を比べるときは、同じ id・同じ場所で、--artifact を変えて 2 回流し、--out の JSON を見比べる（配置の乱数で「出ない」が揺れる）。
 */
const { boot, findSpecies, expandIds, arg, path, fs } = require('./lib-shapes.cjs');
const ids = expandIds(process.argv.slice(2).filter((a) => !a.startsWith('--')));
if (!ids.length) { console.error('種 id か --group／--plan を指定してください（例: node scripts/probe-shapes.cjs hammerhead:wall、node scripts/probe-shapes.cjs --group=KS --rep）'); process.exit(2); }
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const OUT = arg('out', '');
const L1MAX = parseInt(arg('l1', '400'), 10);
const MSMAX = parseFloat(arg('ms', '8'));
const L0ARG = arg('l0', '');
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
(async () => {
  const b = await boot(ARTIFACT, { width: 390, height: 844, dpr: 1 });
  const result = {};
  for (const { id, place } of ids) {
    const found = await findSpecies(b.page, id, place);
    if (!found) { result[id] = { missing: true }; continue; }
    result[id] = { place: found, ...(await b.page.evaluate(async (id) => {
      const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, c = g.creatures;
      const rt = c.list.find((x) => x.def.id === id);
      const saved = [];
      for (const r2 of c.list) for (const gr of r2.groups) { saved.push(gr.absent); gr.absent = r2 !== rt; }
      rt.groups[0].absent = false;
      const tri = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      // 生成時間：いったん捨てて作り直す（作ってあれば disposeMesh）
      if (rt.mesh) c.disposeMesh(rt);
      c.buildMesh(rt); // 1 回目は JIT の暖機（捨てる）
      c.disposeMesh(rt);
      const t0 = performance.now();
      c.buildMesh(rt);
      const buildMs = performance.now() - t0;
      const f = rt.def.fish;
      const out = { size: rt.def.size, kind: rt.def.kind, tri0: tri(rt.mesh.geometry), tri1: rt.geo1 ? tri(rt.geo1) : 0, buildMs: +buildMs.toFixed(1), special: !!(f && (f.shark || f.cet || f.pin || f.eel || f.odd)) || ['turtle', 'ray', 'lobster', 'isopod', 'squid', 'octopus', 'dumbo'].includes(rt.def.kind), shots: [] };
      const clear = 0.83 / g.env.fog.density;
      for (const k of [1.2, 2, 3.2]) {
        const dist = Math.max(1.6, rt.def.size * k);
        const t = h.probe(id, dist);
        const tg = c.findTarget(g.camera, { clear, dark: false, lightOn: false, cropX: 0.6, cropY: 0.8 });
        out.shots.push({ k, dist: +dist.toFixed(1), reason: t?.reason ?? null, frac: t?.frac ?? null, fit: tg ? +tg.fit.toFixed(2) : null });
      }
      for (const r2 of c.list) for (const gr of r2.groups) gr.absent = saved.shift();
      g.paused = false;
      return out;
    }, id)) };
  }
  console.log('id\t場所\t体長\tL0\tL1\t生成ms\t撮影(fit @1.2/2/3.2)');
  for (const { id } of ids) {
    const r = result[id];
    if (r.missing) { console.log(`${id}\t(出ない)`); continue; }
    console.log([id, r.place, r.size, r.tri0, r.tri1, r.buildMs, r.shots.map((s) => s.fit ?? '-').join('/')].join('\t'));
  }
  for (const { id } of ids) {
    const r = result[id];
    if (r.missing) { console.log(`SKIP  ${id}: どの場所にも出ていない`); continue; }
    const l0max = L0ARG ? parseInt(L0ARG, 10) : r.size < 0.4 ? 1500 : r.size < 1.5 ? 2500 : 4500;
    if (r.special && r.tri1 > 0) {
      check(`${id}: L0 ${r.tri0.toFixed(0)} ≤ ${l0max}`, r.tri0 <= l0max);
      check(`${id}: L1 ${r.tri1.toFixed(0)} ≤ ${L1MAX} かつ L0 の半分以下`, r.tri1 > 0 && r.tri1 <= L1MAX && r.tri1 <= r.tri0 * 0.5);
      if (r.buildMs <= MSMAX) check(`${id}: 生成 ${r.buildMs}ms ≤ ${MSMAX}ms`, true);
      else if (process.argv.includes('--strict-ms')) check(`${id}: 生成 ${r.buildMs}ms ≤ ${MSMAX}ms`, false);
      else console.log(`WARN  ${id}: 生成 ${r.buildMs}ms > ${MSMAX}ms（目安。既存のサメも超える。--strict-ms で FAIL 扱い）`);
    } else console.log(`NOTE  ${id}: 専用の体ではない（L0 ${r.tri0.toFixed(0)}・L1 ${r.tri1.toFixed(0)}・${r.buildMs}ms は表示のみ）`);
    check(`${id}: 撮影の判定が出る`, r.shots.some((s) => s.fit !== null));
  }
  check('ページエラーなし', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(result, null, 1)); }
  await b.close();
  process.exit(failed ? 1 : 0);
})();
