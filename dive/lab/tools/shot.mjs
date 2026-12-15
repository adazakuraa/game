// dive/lab の画面を撮る（確認用）。使い方：node lab/tools/shot.mjs <出力フォルダ> [手順の JSON]
// 先に dive をルートにした静的サーバ（例：python3 -m http.server 5300 -d dive）を立てておく。
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'shots';
const steps = JSON.parse(process.argv[3] || '[]');
const url = process.env.LAB_URL || 'http://127.0.0.1:5300/lab/play.html';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.W || 1280), height: Number(process.env.H || 720) } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
await page.goto(url + (process.env.Q || ''));
await page.waitForFunction(() => window.__lab && window.__lab.ready(), null, { timeout: 240000 }).catch(() => logs.push('timeout ready'));
for (const s of steps) {
  if (s.js) await page.evaluate(s.js);
  await page.waitForTimeout(s.wait ?? 1500);
  if (s.shot) await page.screenshot({ path: `${out}/${s.shot}.png` });
}
writeFileSync(`${out}/log.txt`, logs.join('\n'));
console.log(logs.slice(0, 30).join('\n'));
await browser.close();
