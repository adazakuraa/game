/**
 * 修正バッチ3 F3-4 probe: (70)縦画面の視野 (71)ミニマップ 100m・縁の印 (75)横画面のミニマップ位置 (74)全画面ボタン
 * Usage: node scripts/probe-fix3-f4.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>, SHOT_DIR=<dir>)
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
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish'];
  const base = { found: Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }])), dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon', 'reef'], visited: ['lagoon', 'reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 300, tutorial: true, talked: ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  async function boot(vp) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
    await page.goto(url);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(800);
    return page;
  }
  const toDive = async (page) => {
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
    await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
    await page.waitForTimeout(800);
  };
  const rect = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom, hidden: getComputedStyle(document.querySelector(s)).display === 'none' }; }, sel);

  // ===== (70) fov
  const fovOf = (page) => page.evaluate(() => { const c = window.__THREE_GAME_TEST_HOOKS__.game.camera; return { fov: c.fov, h: 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) * 180 / Math.PI, lod: window.__THREE_GAME_TEST_HOOKS__.game.creatures.lodFocal }; });
  const P = await boot({ width: 390, height: 844 });
  let f = await fovOf(P);
  check('A1 390×844 の縦 fov は 84〜86°、横の視野は約 45°', f.fov >= 84 && f.fov <= 86.01 && f.h > 44 && f.h < 47, `fov=${f.fov.toFixed(1)} h=${f.h.toFixed(1)}`);
  await P.setViewportSize({ width: 844, height: 390 }); await P.waitForTimeout(2000);
  f = await fovOf(P);
  check('A2 844×390（横画面）は fov 64° のまま', Math.abs(f.fov - 64) < 1e-6, `fov=${f.fov}`);
  await P.setViewportSize({ width: 768, height: 1024 }); await P.waitForTimeout(2000);
  f = await fovOf(P);
  check('A3 768×1024（タブレット縦）は 74〜86° の範囲で式どおり', f.fov >= 74 && f.fov <= 86, `fov=${f.fov.toFixed(1)} h=${f.h.toFixed(1)}`);
  await P.setViewportSize({ width: 360, height: 800 }); await P.waitForTimeout(2000);
  f = await fovOf(P);
  check('A4 360×800（細い縦）は上限 86° で止まる', Math.abs(f.fov - 86) < 1e-6, `fov=${f.fov.toFixed(1)}`);
  await P.setViewportSize({ width: 390, height: 844 }); await P.waitForTimeout(2000);
  await toDive(P);
  // 撮影の fill：同じ魚・同じ距離で fov 74 と今の fov を比べる
  const fills = await P.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, c = g.creatures;
    const rt = c.list.find((x) => x.agents[0]);
    if (!rt) return null;
    for (const r2 of c.list) for (const gr of r2.groups) gr.absent = r2 !== rt;
    if (!rt.mesh) c.buildMesh(rt);
    const out = {};
    const clear = 0.83 / g.env.fog.density;
    h.probe(rt.def.id, Math.max(1.6, rt.def.size * 2));
    for (const fov of [74, g.camera.fov]) {
      const keep = g.camera.fov; g.camera.fov = fov; g.camera.updateProjectionMatrix();
      const tg = c.findTarget(g.camera, { clear, dark: false, lightOn: false, cropX: 0.6, cropY: 0.8 });
      out[fov === 74 ? 'old' : 'new'] = tg ? tg.fill : null;
      g.camera.fov = keep; g.camera.updateProjectionMatrix();
    }
    return out;
  });
  check('A5 同じ魚・同じ距離の fill は新しい視野で小さくなる（約 0.83 倍）', fills && fills.old && fills.new && fills.new / fills.old > 0.75 && fills.new / fills.old < 0.92, JSON.stringify(fills));
  await P.screenshot({ path: path.join(SHOT, 'fix3-f4-fov-after.png') });
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.fov = 74; g.camera.updateProjectionMatrix(); });
  await P.waitForTimeout(300);
  await P.screenshot({ path: path.join(SHOT, 'fix3-f4-fov-before.png') });
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.camera.fov = 85; g.camera.updateProjectionMatrix(); });

  // ===== (75)(71) HUD
  const sizes = [[390, 844], [667, 375], [844, 390], [932, 430]];
  for (const [w, h] of sizes) {
    await P.setViewportSize({ width: w, height: h }); await P.waitForTimeout(500);
    const d = await rect(P, '#hud-depth'), m = await rect(P, '#minimap-btn'), a = await rect(P, '#air');
    if (w < h) {
      check(`B ${w}×${h} 縦画面：ミニマップは箱の下・112px`, m.y >= d.b && Math.abs(m.x - d.x) < 1 && Math.abs(m.w - 112) < 1, `d=${d.x},${d.y},${d.b} m=${m.x},${m.y},${m.w}`);
      check(`B ${w}×${h} 縦画面：ミニマップが右上のエアと被らない`, m.r <= a.x || m.b <= a.y, `m.r=${m.r} air.x=${a.x}`);
    } else {
      check(`B ${w}×${h} 横画面：ミニマップは箱の右（上端そろい・隙間 8px）`, Math.abs(m.y - d.y) < 1 && Math.abs(m.x - (d.r + 8)) < 1.5, `d=${d.x},${d.y},${d.r} m=${m.x},${m.y},${m.w}`);
      check(`B ${w}×${h} 横画面：ミニマップがエアと被らない・左下のスティックの領域の外`, (m.r <= a.x || m.b <= a.y) && m.b < h * 0.5, `m.b=${m.b}`);
    }
    await P.screenshot({ path: path.join(SHOT, `fix3-f4-hud-${w}x${h}.png`) });
  }
  // 縁の印：依頼の円を 100m 以上離れた所に置く
  await P.setViewportSize({ width: 390, height: 844 }); await P.waitForTimeout(400);
  const rim = await P.evaluate(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, mm = g.minimap, p = g.camera.position;
    mm.blips = [{ x: p.x + 120, z: p.z, r: 10 }, { x: p.x - 30, z: p.z + 10, r: 6, spot: true }];
    mm.update(p.x, p.z, 0, null, true);
    const c = document.getElementById('minimap'), ctx = c.getContext('2d'), s = c.width;
    // 縁の帯（中心から s*0.40〜0.5）に黄色い印があるか（海図は x が反転しているので向きは問わない）
    const d0 = ctx.getImageData(0, 0, s, s).data, d = [];
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const r = Math.hypot(x - s / 2, y - s / 2); if (r > s * 0.38 && r < s * 0.5) { const i = (y * s + x) * 4; d.push(d0[i], d0[i + 1], d0[i + 2], d0[i + 3]); } }
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] > 170 && d[i + 2] < 140) n++;
    return { n, size: s };
  });
  check('C1 縁の外の依頼の円は縁の印（黄の三角）で出る', rim.n > 5, JSON.stringify(rim));
  await P.screenshot({ path: path.join(SHOT, 'fix3-f4-minimap-rim.png'), clip: { x: 0, y: 0, width: 200, height: 260 } });

  // ===== (74) 全画面（修正バッチ8 (137)(138) で置き場所は設定画面の中へ移動。切り替えの動作は同じ）
  await P.setViewportSize({ width: 390, height: 844 });
  const fe = await P.evaluate(() => document.fullscreenEnabled);
  const btnHidden = async (sel) => (await rect(P, sel)).hidden || (await P.evaluate((s) => document.querySelector(s).classList.contains('hidden'), sel));
  check('D1 fullscreenEnabled が true の環境では設定の中に全画面の行が出る', fe && !(await btnHidden('#set-fs-row')));
  await P.evaluate(() => { document.getElementById('set-fs').click(); });
  await P.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 5000 }).catch(() => {});
  await P.waitForFunction(() => document.getElementById('set-fs').textContent === '全画面をやめる', null, { timeout: 10000 }).catch(() => {});
  const on = await P.evaluate(() => ({ el: !!document.fullscreenElement, cls: document.body.classList.contains('fs-on'), txt: document.getElementById('set-fs').textContent, val: document.getElementById('set-fs-val').textContent }));
  check('D2 押すと全画面に入り、文字と状態の表示が変わる', on.el && on.cls && on.txt === '全画面をやめる' && on.val === 'オン', JSON.stringify(on));
  await P.evaluate(() => document.getElementById('set-fs').click());
  await P.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 }).catch(() => {});
  await P.waitForFunction(() => document.getElementById('set-fs').textContent === '全画面にする', null, { timeout: 10000 }).catch(() => {});
  const off = await P.evaluate(() => ({ el: !!document.fullscreenElement, cls: document.body.classList.contains('fs-on'), txt: document.getElementById('set-fs').textContent, val: document.getElementById('set-fs-val').textContent }));
  check('D3 もう一度押すと元に戻る', !off.el && !off.cls && off.txt === '全画面にする' && off.val === 'オフ', JSON.stringify(off));
  // allow なしの iframe / API なし
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const p2 = await ctx2.newPage();
  p2.setDefaultTimeout(60000);
  await p2.addInitScript((sv) => { localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }); Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { get: () => false }); }, base);
  await p2.goto(url);
  await p2.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await p2.waitForTimeout(600);
  const hid = await p2.evaluate(() => getComputedStyle(document.getElementById('set-fs-row')).display === 'none');
  check('D4 fullscreenEnabled が false なら設定の全画面の行は隠れる', hid, JSON.stringify(hid));
  await p2.screenshot({ path: path.join(SHOT, 'fix3-f4-home-nofs.png') });
  await ctx2.close();
  await P.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.paused = false; });
  await P.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.game.state = 'home'; });
  check('E ページエラー 0', errors.length === 0, errors.join(' | ').slice(0, 200));

  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} PASS`);
  process.exit(fail.length ? 1 : 0);
})();
