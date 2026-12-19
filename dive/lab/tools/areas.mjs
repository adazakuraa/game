// エリアの景色を撮る。使い方：node lab/tools/areas.mjs <出力フォルダ> <エリア id,id,...> [見どころの番号,...]
// 環境変数：LAB_URL（lab/play.html の URL）、W・H（画面の大きさ）、FISH（?only= に渡す種。既定は魚 2 種だけで速くする。all で全種）、
//   LIGHT（例 "sun=1.2,exposure=1.3" 光の倍率）、WAIT（撮る前の待ち ms）
// 例：LAB_URL=http://127.0.0.1:5300/lab/play.html node lab/tools/areas.mjs /tmp/x reef,lagoon
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'areas';
const ids = (process.argv[3] || 'reef').split(',');
const only = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
const base = process.env.LAB_URL || 'http://127.0.0.1:5300/lab/play.html';
const fish = process.env.FISH ?? 'adeyakko,madai';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.W || 1280), height: Number(process.env.H || 720) } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
const sep = base.includes('?') ? '&' : '?';
await page.goto(`${base}${sep}area=${ids[0]}${fish === 'all' ? '' : '&only=' + fish}`);
await page.waitForFunction(() => window.__lab && window.__lab.ready(), null, { timeout: 600000 }).catch(() => logs.push('timeout ready'));
await page.evaluate(() => { document.querySelectorAll('.bar,#info,#fps,#updown').forEach((e) => (e.style.display = 'none')); });
if (process.env.LIGHT) await page.evaluate((s) => { const L = window.__lab.light; for (const kv of s.split(',')) { const [k, v] = kv.split('='); L[k] = +v; } window.__lab.applyLight(); }, process.env.LIGHT);
for (const id of ids) {
  await page.evaluate((i) => window.__lab.setArea(i), id);
  await page.waitForTimeout(Number(process.env.WAIT || 2500));
  const n = await page.evaluate(() => window.__lab.area().views.length);
  for (let i = 0; i < n; i++) {
    if (only && !only.includes(i)) continue;
    await page.evaluate((k) => window.__lab.gotoSpot(k), i);
    await page.evaluate(() => document.getElementById('spotname').classList.remove('show'));
    await page.waitForTimeout(Number(process.env.WAIT || 2500));
    await page.screenshot({ path: `${out}/${id}-${i}.png`, timeout: 240000 });
  }
}
console.log(logs.slice(0, 30).join('\n') || 'ログなし');
await browser.close();
