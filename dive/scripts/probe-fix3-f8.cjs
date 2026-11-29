/**
 * 修正バッチ3 F3-8 probe：(59) 洞窟の入り口を穴に見せる
 * Usage: node scripts/probe-fix3-f8.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'spear', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'cave'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const ctx = await browser.newContext({ viewport: { width: 844, height: 480 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="cave"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving');
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'));
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  await page.waitForTimeout(1500);

  // 1. 実際の海底（当たり判定の高さ）は口でも穴のまま：セノーテの底から口を通って奥まで 22m 前後
  const floor = await page.evaluate(() => { const H = window.__THREE_GAME_TEST_HOOKS__; const C = [-330, 850], d = [0.6, 0.8]; const out = []; for (let u = 4; u <= 16; u += 1) out.push(+H.heightAt(C[0] + d[0] * u, C[1] + d[1] * u).toFixed(1)); return out; });
  check('口の中心線の海底は -20 より深い（塞がっていない）', floor.every((h) => h < -20), JSON.stringify(floor));

  // 2. セノーテの底から口を泳いで抜けられる（前へ 14 秒）
  const U = () => page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const C = [-330, 850], d = [0.6, 0.8]; return { u: (g.camera.position.x - C[0]) * d[0] + (g.camera.position.z - C[1]) * d[1], y: g.camera.position.y }; });
  await page.evaluate(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const C = [-330, 850], d = [0.6, 0.8]; g.paused = false; g.air = 9999; H.teleport(C[0] + d[0] * 3, -20, C[1] + d[1] * 3); g.yaw = Math.atan2(-d[0], -d[1]); g.pitch = 0; g.vel.set(0, 0, 0); });
  const u0 = (await U()).u; let maxY = -99, uMax = u0;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 80; i++) { await page.waitForTimeout(250); await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.air = 9999; }); const r = await U(); maxY = Math.max(maxY, r.y); uMax = Math.max(uMax, r.u); if (r.u > 16) break; }
  await page.keyboard.up('KeyW');
  const swim = { u0, uMax, maxY };
  check('口を泳いで抜けられる（3m 手前 → 口の奥 12m 以上）', swim.uMax > 14, JSON.stringify(swim));
  check('抜けるとき水面へ押し出されない（y が -17 より深いまま）', swim.maxY < -17, `maxY=${swim.maxY}`);

  // 3. 地形マテリアルに口の切り抜きが入っている（シェーダが通る・洞窟の岩は暗さ用の頂点色）
  const info = await page.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game; let terr = 0, cave = 0, caveCol = 0;
    g.scene.traverse((o) => { if (!o.isMesh) return; const k = (o.material.customProgramCacheKey && o.material.customProgramCacheKey()) || ''; if (/terrain/.test(k)) terr++; if (/rockcave/.test(k)) { cave++; if (o.geometry.attributes.color) caveCol++; } });
    return { terr, cave, caveCol };
  });
  check('地形チャンクがある', info.terr > 0, JSON.stringify(info));
  check('洞窟の床・天井は暗さの頂点色つきの 2 枚', info.cave === 2 && info.caveCol === 2, JSON.stringify(info));

  // 4. 口の手前から見て、口の奥が暗い（口の位置の画素の明るさ < 周りの壁）。夜でなく昼のまま
  const lum = async (x, y, w, h) => page.evaluate(async ([x, y, w, h]) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game; g.renderer.render(g.scene, g.camera);
    const src = g.renderer.domElement; const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const cx = c.getContext('2d'); cx.drawImage(src, 0, 0);
    const sx = Math.round(x * src.width), sy = Math.round(y * src.height), sw = Math.round(w * src.width), sh = Math.round(h * src.height);
    const d = cx.getImageData(sx, sy, sw, sh).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return s / (d.length / 4);
  }, [x, y, w, h]);
  await page.evaluate(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; const C = [-330, 850], d = [0.6, 0.8]; g.paused = false; g.vel.set(0, 0, 0); H.teleport(C[0] + d[0] * 9.7 - d[0] * 3, -20.5, C[1] + d[1] * 9.7 - d[1] * 3); g.yaw = Math.atan2(-d[0], -d[1]); g.pitch = 0; });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.paused = true; });
  const inside = await lum(0.45, 0.45, 0.1, 0.1);
  const around = await lum(0.05, 0.3, 0.12, 0.2);
  console.log(`      luminance: mouth=${inside.toFixed(1)} wall=${around.toFixed(1)}`);
  check('口の奥は周りの壁より暗い', inside < around, `mouth=${inside.toFixed(1)} wall=${around.toFixed(1)}`);
  const errs = errors.filter((e) => !/Failed to load resource/.test(e));
  check('エラーなし', errs.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} checks passed`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})();
