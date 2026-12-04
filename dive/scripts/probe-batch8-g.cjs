/**
 * 修正バッチ8 (146) probe: 女将さんの天気の話は天気ごとに初回だけ。
 * 同じ天気が 2 回来たら天気の話は初回のみで、2 回目は通常の朝の挨拶（LINES.morning）に差し替わること。
 * 別の天気ではその天気の初回として天気の話が出ること。掲示板の紹介の朝（5 日目）でも初回判定が効くこと。
 * Usage: node scripts/probe-batch8-g.cjs [dist/artifact.html]
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(process.env.PROBE_CHROME ? { executablePath: process.env.PROBE_CHROME } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  console.log('loaded, waiting for hooks…');
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 600000, polling: 1000 });
  console.log('hooks ready');
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.getElementById('pr-skip')?.click());
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('reef'));
  await page.waitForTimeout(1500);
  console.log('in reef state');

  const out = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, k = g.kitchen;
    const GREETINGS = ['おはよう。今日もいい凪だよ', 'おはよう。朝ごはん、しっかり食べていきな', 'おはよう。今日はどこに潜るんだい？'];
    const daysOf = (w, n, from = 2) => { const r = []; for (let d = from; r.length < n && d < 3000; d++) if (h.weatherOfDay(d) === w) r.push(d); return r; };
    const morningOn = (day) => { g.save.day = day - 1; g.save.cooler = []; return k.nextMorning().line; };
    const res = { greetings: GREETINGS };

    // 通常の朝：掲示板は紹介済みにして干渉を消し、天気の話は未聞きから始める
    g.save.boardOn = true;
    delete g.save.weatherTold;

    // 雨：初回は天気の話、2 回目は通常の挨拶
    const [r1, r2] = daysOf('rain', 2);
    res.r1 = r1; res.r2 = r2;
    res.rainFirst = morningOn(r1);
    res.toldAfterRain1 = [...(g.save.weatherTold ?? [])];
    res.rainSecond = morningOn(r2);
    res.toldAfterRain2 = [...(g.save.weatherTold ?? [])];
    res.rainTalk = h.weatherMorning(r1);

    // 晴れ：雨の後でも、その天気の初回は天気の話。2 回目は挨拶
    const [s1, s2] = daysOf('sunny', 2, r2 + 1);
    res.s1 = s1; res.s2 = s2;
    res.sunFirst = morningOn(s1);
    res.sunTalk = h.weatherMorning(s1);
    res.sunSecond = morningOn(s2);

    // 荒天：また別の天気の初回として天気の話が出る
    const [t1] = daysOf('storm', 1, s2 + 1);
    res.t1 = t1;
    res.stormFirst = morningOn(t1);
    res.stormTalk = h.weatherMorning(t1);
    res.toldFinal = [...(g.save.weatherTold ?? [])];

    // 掲示板の紹介の朝（5 日目）：天気の話が初回でない場合は挨拶が頭になり、店の台詞は掲示板の話だけ
    const w5 = h.weatherOfDay(5);
    g.save.weatherTold = [w5];
    g.save.boardOn = false;
    g.save.day = 4;
    g.save.cooler = [];
    const rb = k.nextMorning();
    res.boardRepeat = { line: rb.line, kline: k.line, boardOn: g.save.boardOn, boardNew: rb.boardNew };

    // 掲示板の紹介の朝：天気の話が初回なら、頭は天気の話で、店の台詞は天気＋掲示板
    g.save.weatherTold = [];
    g.save.boardOn = false;
    g.save.day = 4;
    g.save.cooler = [];
    const rb2 = k.nextMorning();
    res.boardFirst = { line: rb2.line, kline: k.line, told: [...(g.save.weatherTold ?? [])], w5, talk: h.weatherMorning(5) };
    return res;
  });
  console.log(JSON.stringify(out, null, 1));

  check('雨の初回：天気の話そのもの（「〜が出るかもね」付き）', out.rainFirst === out.rainTalk && /が出るかもね/.test(out.rainFirst), out.rainFirst);
  check('雨の初回：聞いた天気に rain が記録される', JSON.stringify(out.toldAfterRain1) === '["rain"]', JSON.stringify(out.toldAfterRain1));
  check('雨の 2 回目：天気の話ではなく通常の朝の挨拶', out.greetings.includes(out.rainSecond) && !/が出るかもね/.test(out.rainSecond), out.rainSecond);
  check('雨の 2 回目：記録は増えない', JSON.stringify(out.toldAfterRain2) === '["rain"]', JSON.stringify(out.toldAfterRain2));
  check('晴れの初回（雨の後）：晴れの天気の話が出る', out.sunFirst === out.sunTalk, out.sunFirst);
  check('晴れの 2 回目：通常の朝の挨拶', out.greetings.includes(out.sunSecond), out.sunSecond);
  check('荒天の初回：荒天の天気の話が出る', out.stormFirst === out.stormTalk, out.stormFirst);
  check('聞いた天気は rain・sunny・storm の 3 つ', JSON.stringify([...out.toldFinal].sort()) === '["rain","storm","sunny"]', JSON.stringify(out.toldFinal));
  check('掲示板の朝（天気は既聞）：頭は通常の挨拶、店の台詞は掲示板の話だけ', out.boardRepeat.boardNew === true && out.greetings.includes(out.boardRepeat.line) && out.boardRepeat.kline.startsWith('おはよう。そうそう、島の人から依頼が来ているよ'), JSON.stringify(out.boardRepeat));
  check('掲示板の朝（天気が初回）：頭は天気の話、店の台詞は天気＋掲示板、天気も記録される', out.boardFirst.line === out.boardFirst.talk && out.boardFirst.kline.startsWith(out.boardFirst.talk) && out.boardFirst.kline.includes('島の人から依頼が来ているよ') && out.boardFirst.told.includes(out.boardFirst.w5), JSON.stringify(out.boardFirst));

  check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} passed`);
  await browser.close(); server.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
