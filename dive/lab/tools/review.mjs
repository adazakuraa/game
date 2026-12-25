// 全種の点検表を作る：cd dive && node lab/tools/review.mjs <出力フォルダ> [id,id,...|all]
//   環境変数 PER=1 枚に並べる種の数（既定 6）、AMP=泳ぎの振れ（既定 0＝まっすぐ）、FRONT=1 で正面の顔だけを大きく、BREATH=1 で口とえらを開いた姿
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const lab = join(dirname(fileURLToPath(import.meta.url)), '..');
const cat = JSON.parse(readFileSync(join(lab, 'catalog.json'), 'utf8'));
const out = process.argv[2] || 'review';
const ids = !process.argv[3] || process.argv[3] === 'all' ? cat.map((c) => c.id) : process.argv[3].split(',');
const PER = Number(process.env.PER || 6), AMP = Number(process.env.AMP || 0);
mkdirSync(out, { recursive: true });
const server = await createServer({ root: join(lab, '..'), logLevel: 'error', server: { port: Number(process.env.PORT || 5210), host: '127.0.0.1' } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text().slice(0, 300)));
page.on('pageerror', (e) => console.error('[err]', e.message));
// PLATES=フォルダ：公開前の板を、そのフォルダにある種だけ差し替えて見る。OFF=旗,旗：直しを切った版と比べる
if (process.env.PLATES) await page.route('**/lab/plates/*', (r) => {
  const f = join(process.env.PLATES, new URL(r.request().url()).pathname.split('/').pop());
  return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: f.endsWith('json') ? 'application/json' : 'image/webp' }) : r.continue();
});
await page.goto(server.resolvedUrls.local[0] + 'lab/tools/review.html' + '?off=' + (process.env.OFF || '') + (process.env.FRONT ? '&front' : ''));
await page.waitForFunction(() => window.reviewReady === true, null, { timeout: 60000 });
const nums = {};
for (let k = 0; k < ids.length; k += PER) {
  const rows = [];
  for (const id of ids.slice(k, k + PER)) {
    const e = cat.find((c) => c.id === id);
    try {
      const r = await page.evaluate(([e, a, b]) => window.reviewFish(e, a, b), [e, AMP, !!process.env.BREATH]);
      nums[id] = r.hw; rows.push({ t: `${k + rows.length + 1} ${id} ${e.name} [${e.grp}] w/L ${r.hw.join(' ')}`, img: r.img });
    } catch (err) { console.error('NG', id, String(err).slice(0, 200)); }
  }
  const png = await page.evaluate(async (rows) => {
    const ims = [];
    for (const r of rows) { const im = new Image(); im.src = r.img; await im.decode(); ims.push(im); }
    const c = document.createElement('canvas'); c.width = ims[0].width; c.height = rows.length * (ims[0].height + 20);
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.font = '15px sans-serif'; g.fillStyle = '#fff';
    rows.forEach((r, i) => { const y = i * (ims[i].height + 20); g.fillText(r.t, 4, y + 15); g.drawImage(ims[i], 0, y + 20); });
    return c.toDataURL('image/jpeg', 0.85);
  }, rows);
  writeFileSync(join(out, `r-${String(k / PER).padStart(2, '0')}.jpg`), Buffer.from(png.split(',')[1], 'base64'));
}
writeFileSync(join(out, 'widths.json'), JSON.stringify(nums));
await browser.close(); await server.close();
console.log('done', Object.keys(nums).length);
