/**
 * F4-6 (90) probe：画面の上の文言の列（TopLane）とトーストの待ち行列
 * - 上の列：表示中の要素が優先度の順に上から積まれ、矩形が互いに重ならない（390×844・844×390・360×640）
 * - 縦画面の列の始まりは左上の水深の箱（#hud-depth）の下端＋6px（(135) で変更。当初はミニマップを含む
 *   #hud-tl の下端だった）、横画面は画面の上（10px）
 * - 縦画面で列が伸びたら右の撮影結果（#discover）を列の下へ下げ、収まったら定位置（200px）に戻す
 * - トースト：上書きでなく順番に出る／1 件は最低 1.2 秒出る／danger は割り込む／同じ文は 1 つにまとめる／待ち行列は最大 3（古い物から捨てる）
 * 位置の測定は transition/animation を切って最終位置で測る（アニメーションの途中経過は見ない）。
 * トーストの時間経過は updateToasts(dt) を直接呼んで進める（この VM は 1 コマ数秒で、実時間待ちでは決まらないため）。
 * Usage: node scripts/probe-fix4-toplane.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
 */
const path = require('path'), http = require('http'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const ARTIFACT = process.argv[2] || path.join(__dirname, '..', 'dist', 'artifact.html');
const EXE = process.env.PROBE_CHROME;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
(async () => {
  const html = fs.readFileSync(ARTIFACT);
  const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: [] };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.addStyleTag({ content: '* { transition: none !important; animation: none !important; }' });

  // ---- 潜水の準備（ラグーン）。HUD の自動更新で測定が乱れないよう、内部の paused を立てて止める
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="lagoon"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 });
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; g.tut.step = -1; g.tutDive = false; g.paused = true; g.air = 9999; g.env.night = 0; g.clueSaid = true; g.scenes.stop(); g.talk.hideMini(); g.clearToasts(); });
  await page.waitForTimeout(500);

  // 組み合わせをまとめて出し、TopLane に積ませて矩形を返す（1 回の evaluate で完結させ、ゲームのフレームに割り込ませない）
  const combo = (opts) => ev((o) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const el = (id) => document.getElementById(id);
    const show = (id, on) => { const e = el(id); if (id === 'scene-banner') e.classList.toggle('show', on); else e.classList.toggle('hidden', !on); };
    el('ms-title').textContent = '依頼の進み'; el('ms-prog').textContent = 'あと 3 つ';
    el('coach-step').textContent = 'チュートリアル'; el('coach-text').textContent = o.coachText || 'コーチの文';
    el('sb-name').textContent = '光景のバナー';
    el('mf-name').textContent = '新しいマップ'; el('mf-sub').textContent = 'エリア名';
    el('talk-mini').querySelector('.tk-name').textContent = '女将のハルさん';
    el('talk-mini').querySelector('.tk-text').textContent = o.miniText || '小型吹き出しの文';
    show('mission', !!o.mission); show('coach', !!o.coach); show('scene-banner', !!o.banner); show('map-found', !!o.mapfound); show('talk-mini', !!o.mini);
    g.clearToasts();
    if (o.toast) g.toast(o.toast, '', 600);
    if (o.discover) { el('disc-name').textContent = '撮影の結果'; el('discover').classList.remove('hidden'); }
    else el('discover').classList.add('hidden');
    g.topLane.layout();
    const rect = (id) => { const r = el(id).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, left: r.left, right: r.right }; };
    const out = { hud: rect('hud-tl'), hudDepth: rect('hud-depth'), held: el('toast').dataset.laneHold === '1' };
    for (const id of ['mission', 'coach', 'scene-banner', 'map-found', 'talk-mini', 'toast', 'discover']) out[id] = rect(id);
    return out;
  }, opts);
  const overlapV = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); // >0 で縦に重なる
  const overlap2D = (a, b) => overlapV(a, b) > 0.5 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5;
  const laneOrder = ['mission', 'coach', 'scene-banner', 'map-found', 'talk-mini', 'toast'];

  // ---- A1：縦画面 390×844、重なりやすい組み合わせ（依頼＋光景＋新しいマップ＋小型吹き出し＋トースト）
  const a1 = await combo({ mission: true, banner: true, mapfound: true, mini: true, toast: 'トーストの文' });
  const a1Ids = ['mission', 'scene-banner', 'map-found', 'talk-mini', 'toast'];
  check('T1 (90) 縦画面：組み合わせの全要素が出ている', a1Ids.every((id) => a1[id].height > 0), JSON.stringify(a1Ids.map((id) => [id, Math.round(a1[id].height)])));
  let a1Overlap = '';
  for (let i = 0; i < a1Ids.length; i++) for (let j = i + 1; j < a1Ids.length; j++) if (overlapV(a1[a1Ids[i]], a1[a1Ids[j]]) > 0.5) a1Overlap += `${a1Ids[i]}×${a1Ids[j]} `;
  check('T2 (90) 縦画面：表示中の要素どうしが重ならない', a1Overlap === '', a1Overlap);
  check('T3 (90) 縦画面：優先度の順に上から積まれる', a1Ids.every((id, i) => i === 0 || a1[id].top > a1[a1Ids[i - 1]].top), a1Ids.map((id) => `${id}:${Math.round(a1[id].top)}`).join(' '));
  check('T4 (90)(135) 縦画面：列の始まりは水深の箱の下端＋6px（ミニマップの下端まで下げない）', Math.abs(a1.mission.top - (a1.hudDepth.bottom + 6)) <= 2.5, `mission.top=${a1.mission.top.toFixed(1)} hudDepth.bottom=${a1.hudDepth.bottom.toFixed(1)} hud.bottom=${a1.hud.bottom.toFixed(1)}`);
  check('T5 (90) 縦画面：トーストは保留にならない（列が 45% に収まる）', !a1.held && a1.toast.height > 0, `held=${a1.held}`);
  try { await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'screenshots', 'fix4-toplane-portrait.png') }); } catch { /* 撮影は補助 */ }

  // ---- A2：縦画面で列が伸びたら #discover を下げ、収まったら戻す
  const a2 = await combo({ mission: true, banner: true, mapfound: true, mini: true, toast: 'トーストの文', discover: true });
  const laneBottom = Math.max(...a1Ids.map((id) => a2[id].bottom));
  check('T6 (90) 縦画面：撮影の結果は列の下端より下に下がる', a2.discover.top >= laneBottom - 1 && !overlap2D(a2.discover, a2.toast) && !overlap2D(a2.discover, a2['talk-mini']), `discover.top=${a2.discover.top.toFixed(1)} laneBottom=${laneBottom.toFixed(1)}`);
  const a2b = await combo({ discover: true });
  check('T7 (90) 列が空になったら撮影の結果は定位置（200px）に戻る', Math.abs(a2b.discover.top - 200) <= 3, `discover.top=${a2b.discover.top.toFixed(1)}`);

  // ---- A3：横画面 844×390（依頼＋光景＋小型吹き出し＋トースト）。列の始まりは画面の上
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  const a3 = await combo({ mission: true, banner: true, mini: true, toast: 'トーストの文' });
  const a3Ids = ['mission', 'scene-banner', 'talk-mini', 'toast'];
  let a3Overlap = '';
  for (let i = 0; i < a3Ids.length; i++) for (let j = i + 1; j < a3Ids.length; j++) if (overlapV(a3[a3Ids[i]], a3[a3Ids[j]]) > 0.5) a3Overlap += `${a3Ids[i]}×${a3Ids[j]} `;
  check('T8 (90) 横画面：表示中の要素どうしが重ならない', a3Overlap === '' && a3Ids.every((id) => a3[id].height > 0), a3Overlap);
  check('T9 (90) 横画面：列の始まりは画面の上（10px）', Math.abs(a3.mission.top - 10) <= 2.5, `mission.top=${a3.mission.top.toFixed(1)}`);
  try { await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'screenshots', 'fix4-toplane-landscape.png') }); } catch { /* 撮影は補助 */ }

  // ---- A4：小さい縦画面 360×640（コーチ＋小型吹き出し＋トースト）
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(300);
  const a4 = await combo({ coach: true, mini: true, toast: 'トースト' });
  const a4Ids = ['coach', 'talk-mini', 'toast'];
  let a4Overlap = '';
  for (let i = 0; i < a4Ids.length; i++) for (let j = i + 1; j < a4Ids.length; j++) if (overlapV(a4[a4Ids[i]], a4[a4Ids[j]]) > 0.5) a4Overlap += `${a4Ids[i]}×${a4Ids[j]} `;
  check('T10 (90) 小さい縦画面：重ならず、コーチ→小型吹き出し→トーストの順', a4Overlap === '' && a4Ids.every((id, i) => a4[id].height > 0 && (i === 0 || a4[id].top > a4[a4Ids[i - 1]].top)), a4Overlap + a4Ids.map((id) => `${id}:${Math.round(a4[id].top)}`).join(' '));
  check('T11 (90) 小さい縦画面：列の始まりは左上 HUD の下端＋6px', Math.abs(a4.coach.top - (a4.hud.bottom + 6)) <= 2.5, `coach.top=${a4.coach.top.toFixed(1)} hud.bottom=${a4.hud.bottom.toFixed(1)}`);

  // ---- B：トーストの待ち行列（時間を updateToasts(dt) で進める）
  // 一連の操作は 1 回の evaluate の中で同期に終える（ポーズ中でもゲームのループが実時間で
  // トーストを進めるため、evaluate をまたぐと状態が変わってしまう）
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await combo({}); // 列を空に戻す
  const b1 = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const t = document.getElementById('toast');
    const snap = () => ({ text: t.textContent, cls: t.className, cur: g.toastCur ? g.toastCur.text : null, shown: g.toastCur ? +g.toastCur.shown.toFixed(2) : null, queue: g.toastQueue.map((q) => q.text) });
    g.clearToasts(); g.toast('A', '', 0.5);
    const s1 = snap();
    g.toast('B', '', 2); g.toast('C', '', 2);
    const s2 = snap();
    g.updateToasts(0.6);
    const s3 = snap();
    g.updateToasts(0.7);
    const s4 = snap();
    g.toast('B', '', 2); // 表示中と同じ文
    const s5 = snap();
    g.toast('危険！', 'danger', 2);
    const s6 = snap();
    return { s1, s2, s3, s4, s5, s6 };
  });
  check('T12 (90) トースト：最初の 1 件はすぐ出る', b1.s1.text === 'A' && b1.s1.cls.includes('show') && b1.s1.cur === 'A', JSON.stringify(b1.s1));
  check('T13 (90) トースト：続けた分は上書きでなく待ち行列に入る', b1.s2.text === 'A' && b1.s2.queue.join(',') === 'B,C', JSON.stringify(b1.s2));
  check('T14 (90) トースト：1 件は最低 1.2 秒出る（0.5 秒指定でも 0.6 秒では切り替わらない）', b1.s3.cur === 'A', JSON.stringify(b1.s3));
  check('T15 (90) トースト：最低表示を過ぎたら次の順番に出る', b1.s4.cur === 'B' && b1.s4.text === 'B', JSON.stringify(b1.s4));
  check('T16 (90) トースト：表示中と同じ文は 1 つにまとめる（行列に足さず数え直し）', b1.s5.cur === 'B' && b1.s5.queue.join(',') === 'C' && b1.s5.shown === 0, JSON.stringify(b1.s5));
  check('T17 (90) トースト：danger は待ち行列を飛ばして割り込む', b1.s6.cur === '危険！' && b1.s6.text === '危険！' && b1.s6.cls.includes('danger') && b1.s6.queue.join(',') === 'C', JSON.stringify(b1.s6));
  const b2 = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    const t = document.getElementById('toast');
    const snap = () => ({ text: t.textContent, cls: t.className, cur: g.toastCur ? g.toastCur.text : null, queue: g.toastQueue.map((q) => q.text) });
    g.clearToasts(); g.toast('1', '', 2); g.toast('2', '', 2); g.toast('3', '', 2); g.toast('4', '', 2); g.toast('5', '', 2);
    const s1 = snap();
    for (let i = 0; i < 6; i++) g.updateToasts(3);
    const s2 = snap();
    return { s1, s2 };
  });
  check('T18 (90) トースト：待ち行列は最大 3 で古い物から捨てる', b2.s1.cur === '1' && b2.s1.queue.join(',') === '3,4,5', JSON.stringify(b2.s1));
  check('T19 (90) トースト：全部出終わると消える', b2.s2.cur === null && b2.s2.cls === '' && b2.s2.queue.length === 0, JSON.stringify(b2.s2));

  check('T20 ページエラーなし', errors.length === 0, errors.join(' | '));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
