/**
 * ?labwater=1（lab の水の描画）の見え方を確かめる：エリアごとに潜って画面を保存し、コンソールの GL エラーも拾う。
 * 使い方: node scripts/probe-labwater.cjs [dist/play.html] [--areas=reef,cave] [--out=/tmp/lw] [--lw=1|0]
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'dist', 'play.html');
const AREAS = arg('areas', 'reef,cave').split(','), OUT = arg('out', '/tmp/lw'), LW = arg('lw', '1'), Q = arg('q', ''), CAM = arg('cam', ''); // --cam=x,z,yaw,pitch でその場所・向きから撮る // --q=&labareas=lagoon
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const html = fs.readFileSync(FILE);
  const ROOT = path.join(__dirname, '..');
  const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json' };
  // play.html 以外（lab/tex・flora・fish の実行時に読む物）は dive/ のファイルをそのまま返す。なければ html
  const server = http.createServer((q, r) => { const u = decodeURIComponent((q.url || '/').split('?')[0]); const f = path.join(ROOT, u); if (u !== '/' && f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); } else { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const seed = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: ['ads'], earned: 0, discovered: ['lagoon','reef','rocky','dropoff','cold','ruins','bluehole','cave','kelp','estuary','river','deep'], visited: ['lagoon','reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest','noLight','intro:0','intro:1','praise:0','shopOpen','board','album','kitchen','bait','tankUp','deepChart'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  for (const area of AREAS) {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(120000);
    const errs = [];
    page.on('console', (m) => { if (/WebGL|Shader|framebuffer|ERROR:/i.test(m.text())) { if (!/GPU stall|parallel_shader/.test(m.text())) errs.push(m.text().slice(0, 600)); }; });
    page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
    await page.addInitScript((sv) => localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)), seed);
    await page.goto(`http://127.0.0.1:${server.address().port}/?labwater=${LW}${Q}`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    await page.evaluate(async (area) => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
      if (g.state === 'start') H.start('continue');
      await new Promise((r) => setTimeout(r, 1500));
      if (g.state !== 'title') H.setState('title');
      await new Promise((r) => setTimeout(r, 500));
      H.startAt(area);
      await new Promise((resolve) => { const t0 = performance.now(); const chk = () => { const fade = document.getElementById('fade'); if ((g.state === 'diving' && !fade.classList.contains('on') && !g.traveling) || performance.now() - t0 > 90000) resolve(); else setTimeout(chk, 50); }; chk(); });
      await new Promise((r) => setTimeout(r, 6000)); // 水の色が寄るのを待つ
    }, area);
    if (CAM) { const [cx, cz, yaw, pitch] = CAM.split(',').map(Number); await page.evaluate(async ({ cx, cz, yaw, pitch }) => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.camera.position.set(cx, H.heightAt(cx, cz) + 1.6, cz); g.yaw = yaw; g.pitch = pitch ?? -0.1; await new Promise((r) => setTimeout(r, 4000)); }, { cx, cz, yaw, pitch }); }
    await page.screenshot({ path: path.join(OUT, `${area}-lw${LW}${Q ? '-q' : ''}.png`) });
    console.log(area, 'lw=' + LW, errs.length ? errs.slice(0, 5) : 'エラーなし');
    await ctx.close();
  }
  await browser.close(); server.close();
})();
