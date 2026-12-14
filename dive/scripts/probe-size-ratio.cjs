/**
 * 写真風の見た目の大きさが「図鑑どおりの見た目」の何倍かを測る（2026-12-14、1gojwt 系の大きさ 1.2 倍の確認）。
 * 各種を 1 種だけ出し、①`?photo=0`（手続き生成。倍率 1＝補正前の「図鑑どおり」）と ②写真風（軽量版）に差し替わった後の
 * ジオメトリの外形（体の前後 z 長・最大辺）× `rt.sizeK` を測り、② ÷ ① を出す。魚は ①の長さが 1.169 なので、期待は魚・魚以外とも約 1.2。
 * Usage: PROBE_ROOT=<play.html と fish/ の所> node scripts/probe-size-ratio.cjs id1 id2 ...
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const IDS = process.argv.slice(2);
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const measure = async (id, photo) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
    await page.addInitScript((v) => { try { localStorage.setItem('blue-depths-debug-only', v); } catch {} }, JSON.stringify({ on: true, ids: [id], per: 1 }));
    const ev = (f, a) => page.evaluate(f, a);
    await page.goto(`http://127.0.0.1:${server.address().port}/play.html${photo ? '' : '?photo=0'}`);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
    await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
    await ev((id) => { const H = window.__THREE_GAME_TEST_HOOKS__; H.startAt(H.game.creatures.list.find((r) => r.def.id === id)?.def.zone ? 'reef' : 'reef'); }, id);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
    await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.pitch = -1.5; g.camera.rotation.set(g.pitch, g.yaw, 0, 'YXZ'); });
    const st = () => ev((id) => { const rt = window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((r) => r.def.id === id); if (!rt || !rt.mesh) return null;
      const geo = rt.mesh.geometry; geo.computeBoundingBox(); const b = geo.boundingBox; const sz = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
      return { photo: !!rt.photo, sizeK: rt.sizeK ?? 1, z: sz[2], max: Math.max(...sz), kind: rt.def.kind }; }, id);
    let s = null;
    for (let i = 0; i < (photo ? 120 : 8); i++) { await page.waitForTimeout(1500); s = await st(); if (s && (!photo || s.photo)) break; }
    await page.close(); return s;
  };
  console.log('id kind | 手続き生成(倍率1)の z長/最大辺 | 写真風の z長×sizeK / 最大辺×sizeK | 見た目の比（写真風÷手続き生成。z長 / 最大辺）');
  for (const id of IDS) {
    const p = await measure(id, false), q = await measure(id, true);
    if (!p || !q || !q.photo) { console.log(id, '測れず', JSON.stringify({ p, q })); continue; }
    console.log(`${id} ${q.kind} | ${p.z.toFixed(3)} / ${p.max.toFixed(3)} | sizeK=${q.sizeK.toFixed(4)} ${(q.z * q.sizeK).toFixed(3)} / ${(q.max * q.sizeK).toFixed(3)} | ${(q.z * q.sizeK / (p.z * p.sizeK)).toFixed(3)} / ${(q.max * q.sizeK / (p.max * p.sizeK)).toFixed(3)}`);
  }
  await browser.close(); server.close();
})();
