// 全種の見た目の検査用：観察モードで各種を横・前・上・斜めから撮り、種ごとに 1 枚の横並びにして、
// 何種かずつまとめた一覧画像（sheet-NN.png）を出す。レビュー（人やサブエージェント）が全種を漏れなく見るため。
// 使い方：先に dive をルートにした静的サーバ（python3 -m http.server 5300 -d dive）を立て、
//   node lab/tools/audit.mjs <出力フォルダ> [id,id,...]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || 'audit';
const all = JSON.parse(readFileSync(join(here, '..', 'species.json'), 'utf8'));
const ids = process.argv[3] ? process.argv[3].split(',') : all.map((s) => s.id);
const name = Object.fromEntries(all.map((s) => [s.id, s.name]));
const PER = Number(process.env.PER || 5); // 1 枚の一覧に並べる種の数
mkdirSync(out, { recursive: true });

const W = 960, H = 720, CW = 480, CH = 360; // 画面と、そこから切り出す中央の大きさ
const views = ['side', 'front', 'top', 'quarter'];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const url = (process.env.LAB_URL || 'http://127.0.0.1:5300/lab/play.html') + '?audit&only=' + ids.join(',');
await page.goto(url);
await page.waitForFunction(() => window.__lab && window.__lab.ready(), null, { timeout: 600000 });
// 画面の文字や操作ボタンは隠す
// 背景の海草は切る（魚の見た目の検査には要らず、ソフトウェア描画では重い）
await page.evaluate(() => window.__lab.set('grass', false));
await page.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden !important} canvas{visibility:visible !important}' });

const shots = [];
for (const id of ids) {
  await page.evaluate((id) => { window.__lab.openView(id); window.__lab.setSwim(0, false); }, id);
  const row = [];
  for (const v of views) {
    await page.evaluate((v) => window.__lab.setView(v), v);
    await page.waitForTimeout(v === 'side' ? 1600 : 900);
    row.push(await page.screenshot({ clip: { x: (W - CW) / 2, y: (H - CH) / 2, width: CW, height: CH }, type: 'png' }));
  }
  if (!process.env.NOOLD) {
    // 旧モデル（本編の GLB）を同じ位置・同じ向きで（比べるため。2 段目）
    await page.evaluate(() => window.__lab.setOldOnly(true));
    await page.waitForFunction(() => window.__lab.oldReady(), null, { timeout: 20000 }).catch(() => {});
    for (const v of views) {
      await page.evaluate((v) => window.__lab.setView(v), v);
      await page.waitForTimeout(700);
      row.push(await page.screenshot({ clip: { x: (W - CW) / 2, y: (H - CH) / 2, width: CW, height: CH }, type: 'png' }));
    }
    await page.evaluate(() => window.__lab.setOldOnly(false));
  }
  shots.push({ id, row });
  process.stdout.write('.');
}
// 一覧に組む（ブラウザの canvas で合成）
const sheet = await browser.newPage();
for (let k = 0; k < shots.length; k += PER) {
  const part = shots.slice(k, k + PER);
  const data = part.map((s) => ({ id: s.id, name: name[s.id] || s.id, imgs: s.row.map((b) => 'data:image/png;base64,' + b.toString('base64')) }));
  const png = await sheet.evaluate(async ({ data, CW, CH }) => {
    const sc = 0.5, cw = CW * sc, ch = CH * sc, lab = 22;
    const rows = Math.ceil(data[0].imgs.length / 4); // 1 段目＝新しい魚、2 段目＝旧モデル
    const c = document.createElement('canvas');
    c.width = cw * 4; c.height = data.length * (ch * rows + lab);
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < data.length; i++) {
      const y = i * (ch * rows + lab);
      g.fillStyle = '#fff'; g.font = '16px sans-serif';
      g.fillText(`${data[i].name}（${data[i].id}）  横 / 前 / 上 / 斜め${rows > 1 ? '　上段＝新しい魚・下段＝旧モデル' : ''}`, 6, y + 16);
      for (let j = 0; j < data[i].imgs.length; j++) {
        const im = new Image(); im.src = data[i].imgs[j]; await im.decode();
        g.drawImage(im, (j % 4) * cw, y + lab + Math.floor(j / 4) * ch, cw, ch);
      }
    }
    return c.toDataURL('image/png');
  }, { data, CW, CH });
  const fs = await import('node:fs');
  fs.writeFileSync(join(out, `${process.env.PREFIX || 'sheet'}-${String(k / PER).padStart(2, '0')}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
console.log('\n' + Math.ceil(shots.length / PER) + ' sheets');
await browser.close();
