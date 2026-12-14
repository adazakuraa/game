/**
 * LOD 変更（2026-12-13）の確認：①ファインダーの対象（focus）に本体（hi）が来て、作り直さずに L0 が高精細になる
 * ②背後のそばの個体は「映っていない」扱い（差し替えできる）／前のそばは映っている扱い ③しきい値 30/12。
 * Usage: PROBE_ROOT=<play.html と fish/ の所> node scripts/probe-lod-hi.cjs [id]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const ID = process.argv[2] || 'clownfish';
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
const res = []; const check = (n, ok, d = '') => { res.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript((v) => { try { localStorage.setItem('blue-depths-debug-only', v); } catch {} }, JSON.stringify({ on: true, ids: [ID], per: 1 }));
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.startAt('reef'));
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
  await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
  check('LOD しきい値が 30/12', JSON.stringify(await ev(() => { const l = window.__THREE_GAME_TEST_HOOKS__.lod; return [l.l0, l.l2]; })) === '[30,12]');
  // 視線を下げて、写真風（軽量版）に差し替わるのを待つ
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.pitch = -1.5; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); });
  const st = () => ev((id) => { const g = window.__THREE_GAME_TEST_HOOKS__.game, rt = g.creatures.list.find((r) => r.def.id === id); return rt && rt.mesh ? { photo: !!rt.photo, hi: !!rt.photoHi, tris: (rt.mesh.geometry.index ? rt.mesh.geometry.index.count : rt.mesh.geometry.attributes.position.count) / 3, uuid: rt.mesh.uuid, n: rt.agents.length } : null; }, ID);
  let s = null;
  for (let i = 0; i < 200; i++) { await page.waitForTimeout(1500); s = await st(); if (s && s.photo) break; }
  if (!s?.photo) console.log('debug', JSON.stringify(await ev((id) => { const H = window.__THREE_GAME_TEST_HOOKS__, cr = H.game.creatures, rt = cr.list.find((r) => r.def.id === id); const a = rt.agents[0]; return { stats: H.photoStats(), wanted: cr.photoWanted(rt), onScreen: cr.onScreen(rt), drawable: cr.drawable(rt), d: a.p.distanceTo(H.game.camera.position), absent: rt.groups.map((g) => g.absent), only: !!cr.only, lod: a.lod }; }, ID)));
  check('写真風（軽量版）に差し替わった', !!s?.photo, JSON.stringify(s));
  if (!s?.photo) { console.log('errors', errs); await browser.close(); server.close(); process.exit(1); }
  const k = await ev((id) => { const rt = window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((r) => r.def.id === id); return rt.sizeK; }, ID);
  check('写真風の魚（改良サンプル 50 種の外）にも見た目が図鑑どおりの 1.1 倍（魚は 1.169×1.1。LOD の h と描画で共通の sizeK）', Math.abs(k - 1.169 * 1.1) < 1e-6, 'sizeK=' + k);
  // 狙った個体 focus を指定（遠くて小さいまま）：本体が来て、同じメッシュのまま高精細になる
  const dist = await ev((id) => { const g = window.__THREE_GAME_TEST_HOOKS__.game, rt = g.creatures.list.find((r) => r.def.id === id); { const fa = rt.agents[0]; Object.defineProperty(g.creatures, 'focus', { configurable: true, get: () => fa, set: () => {} }); } return rt.agents[0].p.distanceTo(g.camera.position); }, ID);
  const before = await st();
  for (let i = 0; i < 200; i++) { await page.waitForTimeout(1500); s = await st(); if (s.hi) break; }
  if (!s.hi) console.log('debug-hi', JSON.stringify(await ev((id) => { const H = window.__THREE_GAME_TEST_HOOKS__, cr = H.game.creatures, rt = cr.list.find((r) => r.def.id === id); return { stats: H.photoStats(), needsHi: cr.photoNeedsHi(rt), focusIn: rt.agents.includes(cr.focus), focus: !!cr.focus }; }, ID)));
  check(`focus（距離 ${dist.toFixed(1)}m）に本体が届き L0 が高精細になった`, s.hi && (s.tris > before.tris * 3 || before.tris > 4000), // 範囲方式（12 m）で、近い個体は focus 前に本体が届いていることもある
     `before ${before.tris} → after ${s.tris}`);
  check('作り直さずにその場で差し替えた（メッシュが同じ）', s.uuid === before.uuid);
  // 背後のそば／前のそば
  const on = await ev((id) => { const g = window.__THREE_GAME_TEST_HOOKS__.game, cr = g.creatures, rt = cr.list.find((r) => r.def.id === id), a = rt.agents[0]; delete cr.focus; cr.focus = null; a.lod = 1;
    const f = g.camera.getWorldDirection(g.camera.position.clone()); const out = {};
    g.camera.position.copy(a.p).addScaledVector(f, 1.0); cr.viewPos.copy(g.camera.position); cr.viewDir.copy(f); // 個体はカメラの背後 1 m
    out.behind = cr.onScreen(rt);
    g.camera.position.copy(a.p).addScaledVector(f, -1.0); cr.viewPos.copy(g.camera.position); // 個体はカメラの前 1 m
    out.front = cr.onScreen(rt); return out; }, ID);
  check('背後 1m の個体は「映っていない」', on.behind === false, JSON.stringify(on));
  check('前 1m の個体は「映っている」', on.front === true);
  check('ページのエラーなし', errs.length === 0, errs.slice(0, 2).join(' | '));
  await browser.close(); server.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
