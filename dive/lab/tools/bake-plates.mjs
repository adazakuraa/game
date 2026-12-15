// 既存の写真風 GLB から、dive/lab の新しい魚の「板」（webp）と形のデータ（json）を作る。
// 使い方：cd dive && node lab/tools/bake-plates.mjs [id,id,...]（省略すると lab/species.json の全種）
// Vite の開発サーバ（dive が root）で tools/bake.html を開き、Playwright のヘッドレス Chromium で描く。
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lab = join(here, '..');
const root = join(lab, '..');
const arg = process.argv[2];
const ids = arg ? arg.split(',') : JSON.parse(readFileSync(join(lab, 'species.json'), 'utf8')).map((s) => s.id);
const outDir = join(lab, 'plates');
mkdirSync(outDir, { recursive: true });

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: false, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
await page.goto(url + 'lab/tools/bake.html');
await page.waitForFunction(() => window.bakeReady === true, null, { timeout: 60000 });
let ok = 0;
for (const id of ids) {
  try {
    const r = await page.evaluate((id) => window.bakeFish(id), id);
    writeFileSync(join(outDir, id + '.json'), JSON.stringify(r.data));
    writeFileSync(join(outDir, id + '.webp'), Buffer.from(r.webp.split(',')[1], 'base64'));
    ok++;
    console.log('ok', id, r.data.plate.w + 'x' + (r.data.plate.h * 2 + r.data.plate.ph), r.data.eye ? 'eye' : 'NO-EYE', r.data.pect ? 'pect' : '-');
  } catch (e) {
    console.error('NG', id, String(e).slice(0, 200));
  }
}
await browser.close();
await server.close();
console.log(`${ok}/${ids.length}`);
