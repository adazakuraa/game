/**
 * 修正バッチ4 F4-105 probe：(105) ナマコ・ウニが岩や地面にめり込まない
 * Usage: node scripts/probe-fix4-f105.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 * 底面の判定：体の下の点（ウニ＝中心＋半径 0.4s の輪、ナマコ＝向きに沿って ±0.4s）の surfaceAt の最大値 − 個体の y が
 * ウニは 0.1s + 0.03、這うナマコ（向きが変わる・20cm ごとの置き直し）は 0.3s + 0.03 以下。浮き：下の点のどれにも届かない高さが 0.5s + 0.05 以下。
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
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'item:urchin', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch', 'spear'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp', 'cold'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  let ctx, page;
  const boot = async () => {
    if (ctx) await ctx.close();
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    page = await ctx.newPage(); page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1200);
  };
  const measure = () => page.evaluate(() => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, cam = g.camera.position;
    const URCH = /uni$|gangaze|urchin/, CUKE = /namako|janome|torafu$|ooikari/;
    const out = [];
    for (const rt of g.creatures.list) {
      const id = rt.def.id, u = URCH.test(id), c = CUKE.test(id);
      if ((!u && !c) || id === 'yumenamako' || id === 'senjunamako') continue;
      for (const a of rt.agents) {
        if (rt.groups[a.g].absent || Math.hypot(a.p.x - cam.x, a.p.z - cam.z) > 40) continue; // 40m まで（これより遠い這う個体は、近づくまで動かされず置き直されない）
        const s = a.s, pts = [[0, 0]];
        if (u) for (let j = 0; j < 8; j++) { const t = j / 8 * Math.PI * 2; pts.push([Math.cos(t) * 0.4 * s, Math.sin(t) * 0.4 * s]); }
        else { const q = a.q; const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); for (const t of [-0.4, -0.2, 0.2, 0.4]) pts.push([fx * t * s, fz * t * s]); }
        let hi = -1e9; for (const [dx, dz] of pts) hi = Math.max(hi, H.surfaceAt(a.p.x + dx, a.p.z + dz));
        out.push({ id, s, emb: hi - a.p.y, cen: a.p.y - H.surfaceAt(a.p.x, a.p.z), urchin: u });
      }
    }
    return out;
  });
  const dive = async (id) => {
    await page.evaluate((s) => document.querySelector(s).click(), `[data-dp="${id}"]`);
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 90000 });
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
    await page.waitForTimeout(2500);
  };
  let total = 0;
  for (const id of ['rocky', 'reef', 'kelp', 'cold', 'lagoon']) {
    await boot();
    await dive(id);
    const r = await measure();
    const emb = r.filter((o) => o.emb > (o.urchin ? 0.1 : 0.3) * o.s + 0.03);
    const fl = r.filter((o) => -o.emb > 0.5 * o.s + 0.05);
    total += r.length;
    check(`${id}：ウニ・ナマコ ${r.length} 個体が表面に沈んでいない`, r.length > 0 && emb.length === 0, emb.length ? JSON.stringify(emb.slice(0, 3)) : '');
    check(`${id}：浮いていない（体の下の点のどれにも届かず浮く高さが体の半分以内）`, fl.length === 0, fl.length ? JSON.stringify(fl.slice(0, 3)) : '');
  }
  // ウニ漁の依頼用ウニ
  await boot();
  await dive('rocky');
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.beginUrchin(1500));
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => { const H = window.__THREE_GAME_TEST_HOOKS__; const i = H.urchinInfo(); return i ? i.items.map((v) => ({ y: v.y, hi: Math.max(...[[0, 0], [0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]].map(([dx, dz]) => H.surfaceAt(v.x + dx, v.z + dz))), c: H.surfaceAt(v.x, v.z) })) : null; });
  check('ウニ漁：依頼用のウニがある', !!m && m.length > 0, m ? String(m.length) : '');
  if (m) {
    check('ウニ漁：依頼用のウニの底面が表面より下に沈んでいない（0.03m 以内）', m.every((o) => o.hi - o.y <= 0.03), JSON.stringify(m.filter((o) => o.hi - o.y > 0.03).slice(0, 3)));
    check('ウニ漁：浮いていない（足元の最大との差 0.25m 以内（岩の縁の崖を除く））', m.every((o) => o.y - o.hi <= 0.25), JSON.stringify(m.filter((o) => o.y - o.hi > 0.25).slice(0, 3)));
  }
  check('ページエラーなし', errors.length === 0, errors.join(' | '));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} PASS（個体 ${total}）`);
  await browser.close(); server.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
