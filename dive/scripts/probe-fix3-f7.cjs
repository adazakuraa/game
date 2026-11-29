/**
 * 修正バッチ3 F3-7 probe：(72) ウニ漁の範囲にいる図鑑のウニも突いて取れる
 * Usage: node scripts/probe-fix3-f7.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path');
const http = require('http');
const fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const url = `http://127.0.0.1:${server.address().port}/`;
  const ids = ['gardeneel', 'stingray', 'flounder', 'boxfish', 'turtle', 'clownfish', 'bluetang', 'moorishidol', 'butterfly', 'parrotfish', 'chromis', 'lionfish', 'moray', 'lobster'];
  const found = Object.fromEntries(ids.map((id) => [id, { photo: '', depth: 5, t: 1, score: 50 }]));
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'item:urchin', 'deepChart'];
  const base = { found, dives: 4, maxDepth: 5, money: 1000, owned: ['float', 'spear'], earned: 0, discovered: ['lagoon', 'reef', 'rocky'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 3, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3 };
  const H = (page, fn, ...a) => page.evaluate(([f, args]) => window.__THREE_GAME_TEST_HOOKS__[f](...args), [fn, a]);
  const waitState = (page, s, t = 90000) => page.waitForFunction((x) => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === x, s, { timeout: t });
  const jsClick = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(url);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await jsClick(page, '[data-dp="rocky"]');
  await waitState(page, 'diving');
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.tut.step = -1; g.paused = false; });
  await page.waitForTimeout(1500);

  // 置き直す：図鑑のウニの個体を (x, z) の近くの海底に置く（群れは「いる」ことにする）
  const place = (id, k, x, z) => page.evaluate(([id, k, x, z]) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const rt = g.creatures.list.find((r) => r.def.id === id), a = rt.agents[k];
    rt.groups[a.g].absent = false; a.taken = false;
    a.p.set(x, window.__THREE_GAME_TEST_HOOKS__.heightAt ? window.__THREE_GAME_TEST_HOOKS__.heightAt(x, z) + 0.1 : a.p.y, z);
    return { x: a.p.x, y: a.p.y, z: a.p.z };
  }, [id, k, x, z]);
  const wildWait = async (id, ms = 6000) => { try { await page.waitForFunction((id) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.pryWild && g.pryWild.rt.def.id === id; }, id, { timeout: ms }); return id; } catch { return wild(); } };
  const wild = () => page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.pryWild ? g.pryWild.rt.def.id : null; });
  const state = () => page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const a = g.missions.active; return { got: a ? a.got : null, air: g.air, tool: g.tool, inside: a ? a.inside : null }; });
  const takenOf = (id, k) => page.evaluate(([id, k]) => !!window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((r) => r.def.id === id).agents[k].taken, [id, k]);
  const diag = (id, k) => page.evaluate(([id, k]) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const a = g.creatures.list.find((r) => r.def.id === id).agents[k]; const c = g.camera.position; const f = { x: 0, y: 0, z: -1 }; const fw = new g.camera.position.constructor(0, 0, -1).applyQuaternion(g.camera.quaternion); const v = a.p.clone().sub(c); const d = v.length(); return { d: +d.toFixed(2), dot: +v.normalize().dot(fw).toFixed(2), taken: !!a.taken, absent: !!g.creatures.list.find((r) => r.def.id === id).groups[a.g].absent, inside: g.missions.active && g.missions.active.inside, tool: g.tool, pryIdx: g.pryIdx }; }, [id, k]);
  const pry = async (n) => { for (let i = 0; i < n; i++) { await H(page, 'press', 'shutter'); await page.waitForTimeout(220); } await page.waitForTimeout(200); };
  const setTool = (t) => page.evaluate((t) => window.__THREE_GAME_TEST_HOOKS__.game.setTool(t), t);

  // ===== 印
  const marks = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.filter((r) => r.def.urchin).map((r) => `${r.def.id}:${r.def.urchin.edible ? r.def.urchin.pts : 'x' + r.def.urchin.sting}`));
  check('A1 図鑑のウニ 7 種に印が付く（ムラサキ・キタムラサキ・パープル・バフン・ガンガゼ・ラッパ・パイプ）', marks.length === 7, marks.join(' '));

  // ===== 普通のダイブでは取れない
  let me = await H(page, 'me');
  await place('murasakiuni', 0, me.x, me.z - 3);
  await H(page, 'faceWild', 'murasakiuni', 0, 1.0);
  await setTool('spear');
  await page.waitForTimeout(500);
  check('B1 普通のダイブ（ウニ漁でない）では、銛でも図鑑のウニは取れない（pryWild なし）', (await wild()) === null);
  await pry(3);
  check('B2 3 回突いても取れない', !(await takenOf('murasakiuni', 0)));

  // ===== ウニ漁を始める
  await setTool('camera');
  await H(page, 'beginUrchin', 1500);
  await page.waitForTimeout(800);
  const info = await H(page, 'urchinInfo');
  me = await H(page, 'me');
  const ar = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.game.missions.active.area);
  check('C0 ウニ漁が始まり、円がある', !!info && !!ar, JSON.stringify(ar));
  // 依頼用のウニは先に片付ける（近くにあると、そちらが先に対象になるため。図鑑のウニだけを試す）
  await page.evaluate(() => { const m = window.__THREE_GAME_TEST_HOOKS__.game.missions; m.taken.fill(true); for (const rt of window.__THREE_GAME_TEST_HOOKS__.game.creatures.list) if (rt.def.urchin) for (const a of rt.agents) a.taken = true; });
  const near = (i) => ({ x: ar.x + Math.cos(i * 1.3) * 6, z: ar.z + Math.sin(i * 1.3) * 6 });
  const put = async (id, k, i) => { const p = near(i); return place(id, k, p.x, p.z); };
  // 地形や岩に押されて位置がずれることがあるので、対象になるまで場所を変えて置き直す（プローブの置き方の揺れ。ゲームの判定ではない）
  const aim = async (id, i) => { for (let t = 0; t < 6; t++) { await put(id, 0, i + t * 7); await H(page, 'faceWild', id, 0, 1.0); if ((await wildWait(id, 2500)) === id) return true; } return false; };

  // カメラのまま
  await put('murasakiuni', 1, 0);
  await H(page, 'faceWild', 'murasakiuni', 1, 1.0);
  await page.waitForTimeout(500);
  check('C1 カメラのままでは「突いてはがす」にならない', (await wild()) === null);

  // ムラサキウニ 1 点
  await setTool('spear');
  await page.waitForTimeout(500);
  const s0 = await state();
  check('C2 銛に持ち替えて近づくと、図鑑のムラサキウニが突く対象になる', (await wildWait('murasakiuni')) === 'murasakiuni', `inside=${s0.inside}`);
  const lab = await page.evaluate(() => document.getElementById('reticle-label')?.textContent ?? document.querySelector('#hud')?.textContent ?? '');
  await pry(1);
  const s1 = await state();
  check('C3 1〜2 回目ではまだ取れない', !(await takenOf('murasakiuni', 1)) && s1.got === s0.got);
  await pry(2);
  const s2 = await state();
  check('C4 3 回突くと取れて 1 点（個体は消える）', (await takenOf('murasakiuni', 1)) && s2.got === s0.got + 1, `got ${s0.got}→${s2.got}`);
  await page.waitForTimeout(300);
  check('C5 取ったウニはもう対象にならない', (await wild()) === null);

  // バフンウニ 2 点（高級）
  const okB = await aim('bafununi', 1);
  const b0 = await state();
  const dbg = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const a = g.creatures.list.find((r) => r.def.id === 'bafununi').agents[0]; const c = g.camera.position; const f = { x: 0, y: 0, z: -1 }; return { cam: [c.x, c.y, c.z].map((v) => +v.toFixed(2)), ag: [a.p.x, a.p.y, a.p.z].map((v) => +v.toFixed(2)), inside: g.missions.active && g.missions.active.inside, tool: g.tool, pryIdx: g.pryIdx }; });
  check('C6 バフンウニも対象になる', okB, JSON.stringify(await diag('bafununi', 0)));
  await pry(3);
  const b1 = await state();
  check('C7 バフンウニは 2 点', (await takenOf('bafununi', 0)) && b1.got === b0.got + 2, `got ${b0.got}→${b1.got}`);

  // ガンガゼ：刺さる（エア -10）・取れない・点なし
  const okG = await aim('gangaze', 2);
  const g0 = await state();
  await pry(1);
  check('C8 ガンガゼも対象になる', okG, JSON.stringify(await diag('gangaze', 0)));
  const g1 = await state();
  check('C9 ガンガゼは突くと刺さる（エアが 10 前後減る）。取れず、点も増えない', g0.air - g1.air >= 9 && !(await takenOf('gangaze', 0)) && g1.got === g0.got, `air ${g0.air.toFixed(1)}→${g1.air.toFixed(1)} got ${g0.got}→${g1.got}`);

  // ラッパ・パイプ
  for (const [id, drop] of [['rappauni', 14], ['paipuuni', 8]]) {
    const okA = await aim(id, id === 'rappauni' ? 3 : 5);
    const a0 = await state();
    const tgt = okA ? id : null;
    await pry(1);
    const a1 = await state();
    check(`C10 ${id} は突くと刺さる（-${drop}）・取れない`, tgt === id && a0.air - a1.air >= drop - 1 && !(await takenOf(id, 0)), `${JSON.stringify(await diag(id, 0))} tgt=${tgt} air ${a0.air.toFixed(1)}→${a1.air.toFixed(1)} inside=${a0.inside}`);
  }

  // 円の外：突けない
  await place('murasakiuni', 2, ar.x + ar.r + 25, ar.z);
  await H(page, 'faceWild', 'murasakiuni', 2, 1.0);
  await page.waitForTimeout(600);
  const o = await state();
  check('C11 ウニ漁の円の外では図鑑のウニは取れない', (await wild()) === null && o.inside === false, `inside=${o.inside}`);

  // 点数が達成に数えられる：need に届けば成功
  await put('murasakiuni', 3, 0);
  await page.evaluate(() => { const a = window.__THREE_GAME_TEST_HOOKS__.game.missions.active; a.got = a.need - 1; });
  await H(page, 'faceWild', 'murasakiuni', 3, 1.0);
  await page.waitForTimeout(500);
  await pry(3);
  await page.waitForTimeout(800);
  const done = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return { active: g.missions.active ? g.missions.active.got : 'ended' }; });
  check('C12 図鑑のウニの点でも依頼の達成（need 点）に届く', done.active === 'ended' || done.active >= info.need, JSON.stringify(done));

  // 次のダイブで戻る
  const back = await page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const rt = g.creatures.list.find((r) => r.def.id === 'murasakiuni'); const before = rt.agents.filter((a) => a.taken).length; g.creatures.reshuffle(g.camera.position); return { before, after: rt.agents.filter((a) => a.taken).length }; });
  check('C13 次のダイブでは取ったウニが戻る（taken が解ける）', back.before >= 1 && back.after === 0, JSON.stringify(back));
  check('Z ページエラーなし', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close(); server.close();
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
