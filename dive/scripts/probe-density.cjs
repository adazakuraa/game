// 魚の局所密度の偏り：ダイバー周辺 R m の魚（kind fish・遊泳/底生とも）を cell m 四方の格子に分け、1 マスの匹数と種数の分布を出す。
//  使い方: node scripts/probe-density.cjs [--url=] [--places=reef,rocky,...] [--cell=5] [--r=50] [--secs=3] [--json=out.json] [--q=クエリ]
const { chromium } = require('playwright');
const arg = (k, d) => ((process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3)) || d;
const url = arg('url', 'http://127.0.0.1:5190/'), secs = +arg('secs', 3), CELL = +arg('cell', 5), R = +arg('r', 50);
const places = arg('places', 'reef,reefdown,lagoon,rocky,wall,kelp,wreck,offshore').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto(url + (url.includes('?') ? '&' : '?') + arg('q', 'x=1'));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
  await page.waitForFunction(() => window.__floraModels && window.__floraModels.length > 0, null, { timeout: 150000 }).catch(() => {});
  const all = [];
  for (const pl of places) {
    try { await page.evaluate((p) => window.__THREE_GAME_TEST_HOOKS__.setState(p), pl); } catch (e) { continue; }
    await page.waitForTimeout(secs * 1000);
    const cells = await page.evaluate(({ CELL, R }) => {
      const g = window.__THREE_GAME_TEST_HOOKS__.game, cam = g.camera.position, m = new Map();
      for (const rt of g.creatures.list) {
        const d = rt.def; if (d.kind !== 'fish') continue;
        for (const a of rt.agents) {
          const grp = rt.groups[a.g]; if (!grp || grp.absent || a.taken) continue;
          if (Math.hypot(a.p.x - cam.x, a.p.z - cam.z) > R) continue;
          const k = Math.floor(a.p.x / CELL) + ',' + Math.floor(a.p.z / CELL);
          let c = m.get(k); if (!c) m.set(k, (c = { n: 0, sp: {}, reg: {} }));
          c.n++; c.sp[d.id] = (c.sp[d.id] || 0) + 1; const rg = (typeof d.region === 'string' ? d.region : 'box') + '/' + (d.hab || d.behavior); c.reg[rg] = (c.reg[rg] || 0) + 1;
        }
      }
      return [...m.entries()].map(([k, c]) => ({ k, n: c.n, s: Object.keys(c.sp).length, top: Object.entries(c.sp).sort((a, b) => b[1] - a[1]).slice(0, 6), reg: Object.entries(c.reg).sort((a, b) => b[1] - a[1]).slice(0, 3) }));
    }, { CELL, R });
    all.push({ place: pl, cells });
  }
  const out = arg('json', ''); if (out) require('fs').writeFileSync(out, JSON.stringify(all));
  const pct = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))] : 0;
  console.log(`格子 ${CELL} m・半径 ${R} m。場所ごとの 1 マスの匹数・種数（魚のいるマスだけ）`);
  const rows = [];
  for (const { place, cells } of all) {
    const n = cells.map(c => c.n), s = cells.map(c => c.s), tot = n.reduce((a, b) => a + b, 0);
    const sorted = n.slice().sort((a, b) => b - a), top10 = sorted.slice(0, Math.max(1, Math.ceil(cells.length * 0.1))).reduce((a, b) => a + b, 0);
    rows.push({ 場所: place, 匹数: tot, マス: cells.length, 匹中央: pct(n, 0.5), 匹p90: pct(n, 0.9), 匹max: Math.max(0, ...n), 種中央: pct(s, 0.5), 種p90: pct(s, 0.9), 種max: Math.max(0, ...s), '種≥7のマス': cells.filter(c => c.s >= 7).length, '匹≥40のマス': cells.filter(c => c.n >= 40).length, '上位1割に集中%': +(100 * top10 / (tot || 1)).toFixed(0) });
  }
  console.table(rows);
  console.log('## 最も混んだマス（匹数順 12）');
  const flat = all.flatMap(a => a.cells.map(c => ({ ...c, place: a.place }))).sort((x, y) => y.n - x.n).slice(0, 12);
  for (const c of flat) console.log(`${c.place} ${c.k}: ${c.n} 匹・${c.s} 種 ／ ${c.top.map(([i, v]) => i + '×' + v).join(' ')} ／ ${c.reg.map(([r, v]) => r + '×' + v).join(' ')}`);
  console.log('## 種数の多いマス（12）');
  for (const c of all.flatMap(a => a.cells.map(c => ({ ...c, place: a.place }))).sort((x, y) => y.s - x.s).slice(0, 12)) console.log(`${c.place} ${c.k}: ${c.s} 種・${c.n} 匹 ／ ${c.top.map(([i, v]) => i + '×' + v).join(' ')}`);
  console.log('errors:', errs.join('|') || 'なし');
  await b.close();
})();
