/**
 * 「視界に入る魚はすべて高精細」の確認（2026-12-14）。ダイブ中に、描く距離内で画面に入る個体を毎秒数え、
 * 軽量版・手続き生成の姿で描かれているもの（負け）と、本体待ちで描かれていないもの（隠れ）を分ける。
 * Usage: node scripts/probe-hi-gate.cjs [area=reef] [seconds=90] [--pc]   ※読み込み・描画は SwiftShader の速さで、実機ではない
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = process.env.PROBE_ROOT || path.join(__dirname, '..');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const AREA = args[0] || 'reef', SEC = +(args[1] || 90), PC = process.argv.includes('--pc');
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: !PC, isMobile: !PC });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html${process.env.PROBE_QUERY || ''}`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  await ev(() => document.getElementById('pr-skip')?.click()); await page.waitForTimeout(1500);
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.setState('title')); await page.waitForTimeout(800);
  await ev((a) => window.__THREE_GAME_TEST_HOOKS__.startAt(a), AREA);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.game.state === 'diving', null, { timeout: 90000, polling: 300 });
  await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.descent, null, { timeout: 60000, polling: 500 }).catch(() => {});
  let lowMax = 0, lowTotal = 0, samples = 0;
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < SEC) {
    const r = await ev(() => {
      const H = window.__THREE_GAME_TEST_HOOKS__, cr = H.game.creatures, cam = H.game.camera;
      cam.updateMatrixWorld(); const cp = cam.position, v = cp.clone();
      const cut = (s) => (s < 0.12 ? 20 : s < 0.35 ? 34 : s < 1 ? 46 : 52 + s * 3);
      const o = { hi: 0, na: 0, low: 0, hidden: 0, lowIds: {}, hidIds: {} };
      for (const rt of cr.list) {
        if (!rt.mesh && !H.photoIdOf(rt.def.id)) continue;
        const id = rt.def.id, photoCap = !!H.photoIdOf(id);
        for (const a of rt.agents) {
          if (rt.groups[a.g].absent || a.taken) continue;
          const d = a.p.distanceTo(cp); if (d > cut(a.s)) continue;
          v.copy(a.p).project(cam); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue; // 画面の中
          if (!photoCap) { o.na++; continue; }
          if (rt.hidden || !rt.mesh) { o.hidden++; o.hidIds[id] = 1; continue; }
          if (rt.photoHi) o.hi++; else { o.low++; o.lowIds[id] = rt.photo ? 'lo' : 'proc'; }
        }
      }
      const fl = H.game.flora, proc = [];
      for (const sl of fl.slotted) { const c0 = sl.set.cells?.[0]; if (c0 && c0.mesh.geometry === sl.geo && sl.set.group.visible && sl.set.group.parent) proc.push(sl.slot); }
      o.floraProc = proc.join(','); o.floraModels = (window.__floraModels || []).length;
      return { ...o, lowIds: Object.entries(o.lowIds).map(([k, x]) => k + ':' + x).join(' '), hidIds: Object.keys(o.hidIds).length, stats: H.photoStats(), tri: H.game.renderer.info.render.triangles, calls: H.game.renderer.info.render.calls };
    });
    samples++; lowTotal += r.low; lowMax = Math.max(lowMax, r.low);
    console.log(`t=${Math.round((Date.now() - t0) / 1000)}s 視界内 hi=${r.hi} 非写真風=${r.na} 軽量/手続き=${r.low} 本体待ちで非表示=${r.hidden}(${r.hidIds}種) 本体保持=${r.stats.hi} 保持MB=${(r.stats.bytes / 1048576).toFixed(0)} 景色:手続きのまま[${r.floraProc}] 差し替え済み${r.floraModels}スロット 三角形=${(r.tri / 1000).toFixed(0)}k 呼び出し=${r.calls} ${r.lowIds}`);
    await page.waitForTimeout(8000);
  }
  console.log(`RESULT 軽量/手続きで描かれた個体：最大 ${lowMax}、延べ ${lowTotal}（${samples} 回）／errors`, errs.length, errs.slice(0, 3));
  await browser.close(); server.close();
})();
