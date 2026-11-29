/**
 * 修正バッチ3 F3-2 probe: (49)チュートリアルはサンゴ礁 (53)チュートリアル中はイベントを起こさない
 * Usage: node scripts/probe-fix3-f2.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const SHOT = process.env.SHOT_DIR || '/tmp';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const url = `http://127.0.0.1:${server.address().port}/`;
  async function boot(seed) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    if (seed) await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, seed);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    return page;
  }
  const ev = (page, fn, arg) => page.evaluate(fn, arg);
  const closePrologue = async (page) => {
    await page.waitForFunction(() => { const p = document.getElementById('prologue'); return p && !p.classList.contains('hidden') && document.getElementById('pr-text').textContent.length > 0; }, null, { timeout: 60000 });
    const texts = [];
    for (let i = 0; i < 4; i++) {
      const t = await ev(page, () => document.getElementById('pr-text').textContent);
      texts.push(t);
      if (i < 3) {
        await ev(page, () => document.getElementById('pr-go').click());
        await page.waitForFunction((o) => document.getElementById('pr-text').textContent !== o, t, { timeout: 8000 });
        await page.waitForTimeout(300);
      } else await ev(page, () => document.getElementById('pr-go').click());
    }
    return texts;
  };
  const diving = (page) => page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving' && !window.__THREE_GAME_TEST_HOOKS__.game.paused, null, { timeout: 90000 });
  const snap = (page) => ev(page, () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    const c = g.camera.position;
    return {
      point: g.point.id, zone: H.zoneAt(c.x, c.z), pos: [c.x, c.y, c.z].map((v) => +v.toFixed(1)), floor: +H.heightAt(c.x, c.z).toFixed(1),
      step: g.tut.step, tutDive: g.tutDive, discovered: g.save.discovered, visited: g.save.visited,
      scenes: g.scenes.active.size, marks: H.scenesInfo().marks, spotHinted: g.spotHinted.size,
      chests: H.chests().length, companion: !!g.creatures.companion, noCurious: g.creatures.noCurious, air: +g.air.toFixed(1), airMax: g.airMax, airRate: +g.airRate.toFixed(3),
      finds: g.finds && g.finds.items ? g.finds.items.length : -1, mapFoundQ: g.mapFoundQ.length,
    };
  });

  // ============ A. 新しいゲーム：サンゴ礁で始まる
  const page = await boot(null);
  const texts = await closePrologue(page);
  check('A1 プロローグの文がサンゴ礁になっていて、ラグーンの語がない', texts.some((t) => t.includes('サンゴ礁')) && !texts.some((t) => t.includes('ラグーン')), texts[3]);
  await diving(page);
  await page.waitForTimeout(2500);
  let s = await snap(page);
  console.log(JSON.stringify(s));
  check('A2 始まる場所が reef（サンゴ礁の海域・チュートリアル 1 段目）', s.point === 'reef' && s.zone === 'reef' && s.step === 0 && s.tutDive === true);
  check('A3 新しいセーブは discovered / visited に lagoon と reef（マップ発見の帯は出ない）', ['discovered', 'visited'].every((k) => s[k].includes('lagoon') && s[k].includes('reef')) && s.mapFoundQ === 0);
  check('A4 チュートリアルのダイブ：光景 0・気配 0・宝箱 0・同行なし・好奇心の追従なし', s.scenes === 0 && s.marks === 0 && s.spotHinted === 0 && s.chests === 0 && !s.companion && s.noCurious === true);
  // 実測：潜った状態で 2 秒待って減り率を読む（動かない）。深いところ（水深 14m）でも深さの項は 3m で頭打ち
  const rates = [];
  for (const y of [-3.2, -8, -14]) {
    await ev(page, (yy) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.position.set(g.point.x, yy, g.point.z); g.tut.step = Math.max(g.tut.step, 0); }, y);
    await page.waitForTimeout(1500);
    const r = await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { rate: g.airRate, cap: g.airMax }; });
    rates.push(+r.rate.toFixed(3));
    s.cap = r.cap;
  }
  const worst = Math.max(...rates) * 1.15 * 240;
  check('A5 チュートリアル中のエアの減り：水深 3〜14m でも同じ・4 分（動き続けて）で 60% 以内', rates.every((r) => Math.abs(r - rates[0]) < 0.01) && worst <= 0.6 * s.cap, `rate=${rates.join('/')} 4分=${worst.toFixed(1)}/${s.cap}`);
  await page.screenshot({ path: path.join(SHOT, 'fix3-f2-start.png') });
  await ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.position.set(g.point.x, -3.2, g.point.z); });
  const turtleD = () => ev(page, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const rt = g.creatures.list.find((r) => r.def.id === 'turtle'); if (!rt) return -1; const c = rt.groups[0].c; return Math.hypot(c.x - (g.point.x + 2), c.z - (g.point.z + 11)); });
  const td = await turtleD();
  check('A5b 初回ダイブのウミガメ演出（開始点の 11m 先）を置いていない', td < 0 || td > 3, `dist=${td.toFixed(1)}`);
  // サンゴの塊の上に出ていないか：足元の高さと開始点の周り
  const around = await ev(page, () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    const dp = g.point; const out = [];
    for (let dx = -6; dx <= 6; dx += 3) for (let dz = -6; dz <= 6; dz += 3) out.push(+(H.surfaceAt(dp.x + dx, dp.z + dz) - H.heightAt(dp.x + dx, dp.z + dz)).toFixed(2));
    return { floor: +H.heightAt(dp.x, dp.z).toFixed(1), rise: out };
  });
  console.log('start surroundings', JSON.stringify(around));
  check('A6 開始点の真下に岩・サンゴ頭がない（周り 6m の盛り上がりが 1.2m 未満）', Math.max(...around.rise) < 1.2, JSON.stringify(around));
  await page.close();

  // ============ B. チュートリアル後（tutorial: true）の 2 回目のダイブでは従来どおり
  const base = { found: {}, dives: 1, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon', 'reef'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  base.dives = 0;
  const p2 = await boot(base);
  await ev(p2, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.startDive(g.point ? g.point : null, false, false, true); });
  await p2.close();
  // tutorial 済みで dives 0 のセーブ（テスト用）で reef に潜る
  const p3 = await boot(base);
  await ev(p3, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.startDive({ id: 'reef', name: 'サンゴ礁', x: -30, z: 215 }, false, false, true); });
  await p3.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000 });
  await p3.waitForTimeout(1500);
  const b = await snap(p3);
  const tdB = await ev(p3, () => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const rt = g.creatures.list.find((r) => r.def.id === 'turtle'); const c = rt.groups[0].c; return Math.hypot(c.x - (g.point.x + 2), c.z - (g.point.z + 11)); });
  check('B1 チュートリアル後の初回ダイブでは従来どおり（宝箱あり・ウミガメ演出あり・好奇心の追従あり・tutDive なし）', b.tutDive === false && b.step === -1 && b.chests > 0 && b.noCurious === false && tdB < 3, `chests=${b.chests} turtle=${tdB.toFixed(1)}`);
  await p3.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} PASS` + (errors.length ? `  pageerrors=${errors.length}` : ''));
  errors.slice(0, 5).forEach((e) => console.log('ERR', e));
  await browser.close();
  server.close();
  process.exit(failed.length || errors.length ? 1 : 0);
})();
