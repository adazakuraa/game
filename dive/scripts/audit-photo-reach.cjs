/**
 * 高精細（本体 hi）に届く種の洗い出し（2026-12-14）。全種を、届かない理由別に分ける：
 *  ①写真風モデルの目録に無い ②GLB ファイルが無い ③別名（PHOTO_ALIAS）で他種のモデルを使う ④拒否リスト ⑤届く
 * 使い方: node scripts/audit-photo-reach.cjs [--out=file.json]    ※読み取りの失敗は probe-photo-glb.mts で見る
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ROOT = path.join(__dirname, '..');
const OUT = (process.argv.find((x) => x.startsWith('--out=')) || '').slice(6);
const MIME = { '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary' };
(async () => {
  const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'play.html'); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/play.html`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000, polling: 500 });
  const sp = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.map((rt) => ({ id: rt.def.id, kind: rt.def.kind, size: rt.def.size, beh: rt.def.behavior, zone: rt.def.zone })));
  await browser.close(); server.close();
  const man = fs.readFileSync(path.join(ROOT, 'src/life/photoManifest.gen.ts'), 'utf8');
  const keys = new Set([...man.matchAll(/^\s*'([^']+)': \{ v:/gm)].map((m) => m[1]));
  const alias = Object.fromEntries([...fs.readFileSync(path.join(ROOT, 'src/life/photoModels.ts'), 'utf8').matchAll(/PHOTO_ALIAS[^=]*=\s*\{([^}]*)\}/g)].flatMap((m) => [...m[1].matchAll(/(\w+):\s*'([^']+)'/g)].map((x) => [x[1], x[2]])));
  const res = { reach: [], noModel: [], noFile: [], alias: [] };
  for (const s of sp) {
    const id = alias[s.id] ?? s.id;
    if (!keys.has(id)) { res.noModel.push(s); continue; }
    const miss = ['', '_lo'].filter((x) => !fs.existsSync(path.join(ROOT, 'fish', id + x + '.glb')));
    if (miss.length) { res.noFile.push({ ...s, miss }); continue; }
    (alias[s.id] ? res.alias : res.reach).push(s);
  }
  const by = (a, f) => a.reduce((m, x) => (m[f(x)] = (m[f(x)] || 0) + 1, m), {});
  console.log('全種', sp.length, '届く', res.reach.length, '別名', res.alias.length, 'モデルなし', res.noModel.length, 'ファイル欠け', res.noFile.length, '目録のうち種に無い', [...keys].filter((k) => !sp.some((s) => (alias[s.id] ?? s.id) === k)).length);
  console.log('モデルなしの kind', JSON.stringify(by(res.noModel, (x) => x.kind)));
  console.log('届く種の kind', JSON.stringify(by(res.reach, (x) => x.kind)));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
})();
