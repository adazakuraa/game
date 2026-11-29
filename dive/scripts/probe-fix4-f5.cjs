/**
 * 修正バッチ4 F4-5 probe：(81) 海図のないゲートのエリアの生き物は 0、地図の霧なし、新しい文言
 * Usage: node scripts/probe-fix4-f5.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'item:urchin', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'spear', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const ctx = await browser.newContext({ viewport: { width: 400, height: 240 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1000);
  const dive = (disc, dp) => page.evaluate(async ({ disc, dp }) => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
    g.save.discovered = disc; g.tut.step = -1; g.state = 'title';
    g.startDive(dp);
    const t0 = performance.now();
    while ((g.state !== 'diving' || document.getElementById('fade').classList.contains('on')) && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 200));
    g.tut.step = -1;
    const C = g.creatures, GATE = ['cold', 'bluehole', 'cave'];
    const out = { zoneOpen: GATE.map((a) => [a, !C.gate.zone(a)]), n: {}, bad: 0, insideGroups: 0, shown: 0 };
    for (const a of GATE) out.n[a] = { groups: 0, present: 0 };
    for (const rt of C.list) for (const g2 of rt.groups) {
      if (GATE.includes(rt.def.zone)) { out.n[rt.def.zone].groups++; if (!g2.absent) out.n[rt.def.zone].present++; }
      if (!g2.absent) { out.shown++; if (C.gate.inside(g2.home.x, g2.home.z)) out.insideGroups++; }
    }
    return out;
  }, { disc, dp });
  const reef = { id: 'reef', name: 'reef', sub: '', x: 0, z: 150 };

  // A. 海図なし：ゲートのエリアの種は全群れ absent、住みかがゲートの内側（重み ≥ 0.06）の群れも 0
  const A = await dive(['lagoon', 'reef', 'rocky'], reef);
  console.log(JSON.stringify(A));
  check('A1 海図なし：流氷・ブルーホール・洞窟の種の群れは 1 つも出ない', GATE_ALL(A, 0), JSON.stringify(A.n));
  check('A2 海図なし：どのエリアの種も、住みかがゲートの内側の群れは出ない', A.insideGroups === 0, `inside=${A.insideGroups} shown=${A.shown}`);
  check('A3 海図なし：ゲート外の生き物は今までどおり出る', A.shown > 50, `shown=${A.shown}`);
  // B. 海図あり：ゲートのエリアの種が出る
  const B = await dive(['lagoon', 'reef', 'rocky', 'cold', 'bluehole', 'cave'], reef);
  console.log(JSON.stringify(B));
  check('B1 海図あり：3 エリアとも種の群れが出る', Object.values(B.n).every((v) => v.present > 0), JSON.stringify(B.n));
  // C. ゲートの中から潜り始めた潜水（gateFree）は、そのエリアの生き物が出る
  const C1 = await dive(['lagoon', 'reef', 'rocky'], { id: 'cold', name: 'cold', sub: '', x: -300, z: 130 });
  console.log(JSON.stringify(C1));
  check('C1 流氷の中から潜り始めた潜水：流氷の種が出る（他の 2 エリアは出ない）', C1.n.cold.present > 0 && C1.n.bluehole.present === 0 && C1.n.cave.present === 0, JSON.stringify(C1.n));
  // D. 文言・地図
  const D = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { hasView: 'view' in g.minimap }; });
  check('D1 地図は霧の絵を持たない', D.hasView === false, JSON.stringify(D));
  check('エラーなし', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
function GATE_ALL(o, n) { return Object.values(o.n).every((v) => v.present === n); }
