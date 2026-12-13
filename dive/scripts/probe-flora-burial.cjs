// 景色モデルが岩に埋まる・岩の陰に隠れる個体の数（形ごと）。?floraFix=0（処理前）と既定（処理後）を比べる。
//  使い方: node scripts/probe-flora-burial.cjs [--url=http://127.0.0.1:5190/]
const { chromium } = require('playwright');
const url = (process.argv.find(a => a.startsWith('--url=')) || '').slice(6) || 'http://127.0.0.1:5190/';
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const run = async (u) => {
    const page = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await page.goto(u);
    await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
    await page.waitForFunction(() => window.__floraModels && window.__floraModels.length > 0, null, { timeout: 150000 });
    const r = await page.evaluate(() => JSON.parse(JSON.stringify(window.__THREE_GAME_TEST_HOOKS__.game.flora.burialStats)));
    await page.close();
    return { r, errs };
  };
  const q = (x) => url + (url.includes('?') ? '&' : '?') + x;
  const before = await run(q('floraFix=0')), after = await run(url);
  console.log('| 形 | 個数 | 岩の近く | 埋没>3割 | 埋没>6割 | 遮蔽（見える方向 0） | 座らせ配置の対象外 | 処理後：持ち上げ | 移動 | 除外 |\n|---|---|---|---|---|---|---|---|---|---|');
  let T = { n: 0, near: 0, b30: 0, b60: 0, h: 0, u: 0, l: 0, m: 0, x: 0 };
  for (const [s, v] of Object.entries(before.r)) {
    const a = after.r[s];
    console.log(`| ${s} | ${v.n} | ${v.near} | ${v.before.buried30} | ${v.before.buried60} | ${v.before.hidden} | ${v.before.unhandled} | ${a.lifted} | ${a.moved} | ${a.removed} |`);
    T.n += v.n; T.near += v.near; T.b30 += v.before.buried30; T.b60 += v.before.buried60; T.h += v.before.hidden; T.u += v.before.unhandled; T.l += a.lifted; T.m += a.moved; T.x += a.removed;
  }
  console.log(`| 合計 | ${T.n} | ${T.near} | ${T.b30} | ${T.b60} | ${T.h} | ${T.u} | ${T.l} | ${T.m} | ${T.x} |`);
  console.log('errors:', [...before.errs, ...after.errs].join('|') || 'なし');
  await b.close();
})();
