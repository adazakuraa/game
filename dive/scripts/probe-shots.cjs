/** 組み込んだエリアの目視確認：1 回の起動で、指定の場所へ飛んで画面を保存し、床の高さも表示する（エリア移植）。
 *  使い方: node scripts/probe-shots.cjs [dist/play.html] --out=/tmp/shots --shots='名前:x,z,yaw,pitch[,dy];...' [--q=&labareas=1] */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'dist', 'play.html');
const OUT = arg('out', '/tmp/shots'), Q = arg('q', '&labareas=1'), WAIT = +arg('wait', '7000'), START = arg('start', 'reef');
const SHOTS = arg('shots', '').split(';').filter(Boolean).map((s) => { const [n, v] = s.split(':'); const [x, z, yaw, pitch, dy, ay] = v.split(',').map(Number); return { n, x, z, yaw, pitch, dy: dy ?? 1.6, ay }; });
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const html = fs.readFileSync(FILE), ROOT = path.join(__dirname, '..');
  const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json' };
  const server = http.createServer((q, r) => { const u = decodeURIComponent((q.url || '/').split('?')[0]); const f = path.join(ROOT, u); if (u !== '/' && f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); } else { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const seed = { found: {}, dives: 3, maxDepth: 5, money: 0, owned: ['ads'], earned: 0, discovered: ['lagoon','reef','rocky','dropoff','cold','ruins','bluehole','cave','kelp','estuary','river','deep'], visited: ['lagoon','reef'], storyMain: 1, storyRead: 1, storyClaim: [], day: 1, clock: 300, tutorial: true, talked: ['nightRest','noLight','intro:0','intro:1','praise:0','shopOpen','board','album','kitchen','bait','tankUp','deepChart'], p1: 1, p2: 1, talkMig: 1, airLv: 0 };
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(180000);
  const errs = [];
  page.on('console', (m) => { if (/WebGL|Shader|framebuffer|ERROR:/i.test(m.text()) && !/GPU stall|parallel_shader|GLB ではない|読めません/.test(m.text())) errs.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
  await page.addInitScript((sv) => localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)), seed);
  await page.goto(`http://127.0.0.1:${server.address().port}/?x=1${Q}`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  await page.evaluate(async (area) => {
    const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
    if (g.state === 'start') H.start('continue');
    await new Promise((r) => setTimeout(r, 1500));
    if (g.state !== 'title') H.setState('title');
    await new Promise((r) => setTimeout(r, 500));
    H.startAt(area);
    await new Promise((resolve) => { const t0 = performance.now(); const chk = () => { const fade = document.getElementById('fade'); if ((g.state === 'diving' && !fade.classList.contains('on') && !g.traveling) || performance.now() - t0 > 120000) resolve(); else setTimeout(chk, 300); }; chk(); });
  }, START);
  for (const s of SHOTS) {
    const info = await page.evaluate(async (s) => {
      const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game;
      const fl = H.heightAt(s.x, s.z);
      g.camera.position.set(s.x, s.ay !== undefined ? s.ay : fl + s.dy, s.z); g.yaw = s.yaw; g.pitch = s.pitch;
      if (g.vel) g.vel.set(0, 0, 0);
      await new Promise((r) => setTimeout(r, 7000));
      return { hosts: g.labAreas ? g.labAreas.hosts.length : 0, labWater: !!g.labWater, floor: +fl.toFixed(2), centerTop: +H.heightAt(-330, 505).toFixed(2), wreckFloor: +H.heightAt(-55, 396).toFixed(2) };
    }, s);
    await page.waitForTimeout(WAIT - 7000 > 0 ? WAIT - 7000 : 0);
    await page.screenshot({ path: path.join(OUT, `${s.n}.png`) });
    console.log(s.n, JSON.stringify(info));
  }
  console.log('errors', errs.slice(0, 6));
  await browser.close(); server.close();
})();
