/**
 * 立体区画（PR-2）の検査：?sdfdemo=1 の検査用区画で、(1) 高さ場の区画が置き換わる (2) アーチの下をくぐれる・脚には当たる
 * (3) heightAt が区画の上面を返す (4) 範囲の縁で距離場が高さ場と一致 (5) 画面を保存。
 * 使い方: node scripts/probe-volume.cjs [dist/play.html] [--out=/tmp/vol]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'dist', 'play.html');
const OUT = arg('out', '/tmp/vol'), DEMO = arg('demo', '1'), Q = arg('q', ''); // --q=&areademo=1 のように URL を足せる
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const html = fs.readFileSync(FILE);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const seed = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: [], earned: 0, discovered: ['lagoon','reef'], visited: ['lagoon','reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest','noLight','intro:0','intro:1','praise:0','shopOpen','board','album','kitchen','bait','tankUp'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errs = [];
  page.on('console', (m) => { if (/WebGL|Shader|framebuffer|ERROR:/i.test(m.text()) && !/GPU stall|parallel_shader|GLB ではない|読めません/.test(m.text())) errs.push(m.text().slice(0, 800)); });
  page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 300)));
  await page.addInitScript((sv) => localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)), seed);
  await page.goto(`http://127.0.0.1:${server.address().port}/?sdfdemo=${DEMO}${Q}`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const res = await page.evaluate(async () => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game, out = {};
    if (g.state === 'start') H.start('continue');
    await new Promise((r) => setTimeout(r, 1500));
    if (g.state !== 'title') H.setState('title');
    await new Promise((r) => setTimeout(r, 500));
    H.startAt('reef');
    await new Promise((resolve) => { const t0 = performance.now(); const chk = () => { const fade = document.getElementById('fade'); if ((g.state === 'diving' && !fade.classList.contains('on') && !g.traveling) || performance.now() - t0 > 90000) resolve(); else setTimeout(chk, 50); }; chk(); });
    await new Promise((r) => setTimeout(r, 2500));
    const h0 = H.heightAt(-30, 215);
    out.heightOutside = H.heightAt(-60, 215);
    const base = H.volumeAt(0, -5, 300); out.outsideRegion = base;
    // アーチ：脚の上・隙間の中・まぐさの上
    const hc = H.heightAt(0, 240);
    out.archGapTop = H.heightAt(0, 240); // 隙間の真上＝まぐさの上面が返るはず
    out.legTop = H.heightAt(5, 240);
    // 隙間の中（まぐさの下）は岩の外：距離が正
    const gapY = H.volumeAt(0, 0, 0); void gapY;
    // 柱の空気の区間（距離場が 0.5 より大きい）を y 方向に探す（x=0 の隙間と、x=5 の脚）
    const air = (x, z) => { const r = []; let start = null; for (let y = -30; y <= 0; y += 0.1) { const v = H.volumeAt(x, y, z); const open = v && v.sdf > 0.5; if (open && start === null) start = y; if (!open && start !== null) { r.push([+start.toFixed(1), +(y - 0.1).toFixed(1)]); start = null; } } if (start !== null) r.push([+start.toFixed(1), 0]); return r; };
    out.airGap = air(0, 240); out.airLeg = air(5, 240);
    // 隙間の中を南→北へ泳ぐ（z 226 → 254）：通り抜けられるか。隙間の下側の空気の区間の中ほどの高さを使う
    const gap = out.airGap.find((r) => r[1] - r[0] > 1.5 && r[0] > -20) || out.airGap[0];
    const swim = (x, y0) => { const p = { x, y: y0, z: 226 }; let stuck = 0; for (let i = 0; i < 400; i++) { const nz = p.z + 3 * 0.016; const r = H.volumeResolve(p.x, p.y, nz); p.x = r.x; p.y = r.y; if (r.z === nz) p.z = nz; p.z = r.z; if (Math.abs(r.z - nz) > 1e-6) stuck++; } return { endZ: +p.z.toFixed(2), endY: +p.y.toFixed(2), pushedSteps: stuck }; };
    if (gap) { const ym = (gap[0] + gap[1]) / 2; out.swimGap = swim(0, ym); out.swimGapY = ym; }
    out.swimIntoLeg = swim(5, (gap ? (gap[0] + gap[1]) / 2 : -8));
    // 縁（x=-40 の手前）：距離場と高さ場（y − 自然な海底）が合うか
    const e = H.volumeAt(-39.9, H.heightAt(-39.9, 240), 240); out.edgeSdfAtTop = e && +e.sdf.toFixed(3);
    out.tiles = H.volumeTiles();
    out.areaDemo = { centerReef: +H.heightAt(-60, 235).toFixed(2), wantCenter: +(-9 + 3 * Math.sin(0) * Math.cos(0)).toFixed(2), band: +H.heightAt(-60 + 75 + 9, 235).toFixed(2), outside: +H.heightAt(-60 + 75 + 30, 235).toFixed(2) };
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  // 画面：アーチを正面（南 z=225 から北向き）と、まぐさの下
  for (const [name, x, dy, z, yaw] of [['front', 0, 1.2, 222, Math.PI], ['under', 0, -0.6, 232, Math.PI]]) {
    await page.evaluate(async ({ x, dy, z, yaw }) => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
      const gy = H.heightAt(x, z);
      g.camera.position.set(x, gy + 1.2 + dy + 3, z); g.yaw = yaw; g.pitch = -0.05; g.vel?.set?.(0, 0, 0);
      await new Promise((r) => setTimeout(r, 3500));
    }, { x, dy, z, yaw });
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  }
  console.log('errors:', errs.length ? errs : 'なし');
  await browser.close(); server.close();
})();
