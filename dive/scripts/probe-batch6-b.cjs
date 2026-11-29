/**
 * バッチ6-B probe：(127) お礼の吹き出しの後に達成・報酬の表示／(130) 見切れ減点の例外と表示のタイミングずらし／(131) 夜の明るさ（月明かりの環境光）
 * - (127) 依頼達成時、お礼の小型吹き出しが出ている間は「依頼達成！」トーストが出ず、吹き出しが閉じてから出る。お礼が出ない経路（潜水中でない等）では即時に出る
 * - (130) マッコウクジラ（鮮明に写せる距離でも枠に収まらない種）は tooBig になり、見切れの減点・S 止めが効かない。通常の種（ヨゴレ）では従来どおり効く
 * - (130) 光景の発見では、帯が先に出て、編集長のひとことは STAGGER 秒ずらして出る
 * - (131) 夜は月明かりで hemi / sun が底上げされる（ただし昼よりは暗い）。darkness の意味は変えない（ユーザー決定で (131) は環境光のみ。ミニマップ・水面の光は入れない）
 * Usage: node scripts/probe-batch6-b.cjs [dist/artifact.html]   (PROBE_CHROME=<chromium binary>)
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
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const errors = [];
  const allTalked = ['nightRest', 'noLight', 'intro:0', 'intro:1', 'praise:0', 'kitchen', 'shopOpen', 'tankUp', 'board', 'album', 'bait', 'item:spear', 'item:float', 'item:torch', 'item:bait', 'deepChart'];
  const base = { found: {}, dives: 6, maxDepth: 20, money: 9000, owned: ['float', 'torch'], earned: 0, discovered: ['lagoon', 'reef', 'rocky', 'dropoff', 'kelp'], visited: ['lagoon'], storyMain: 1, storyRead: 1, storyClaim: [], day: 5, clock: 100, tutorial: true, talked: allTalked, p1: 1, p2: 1, talkMig: 1, airLv: 0, boardOn: true, boardIntro: true, rep: 10, story: 3, spots: [] };

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((sv) => { if (!localStorage.getItem('blue-depths-save-v1')) localStorage.setItem('blue-depths-save-v1', JSON.stringify(sv)); }, base);
  await page.goto(url);
  await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const H = () => window.__THREE_GAME_TEST_HOOKS__;

  // ---- 潜水の準備（ラグーン）
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-dp="lagoon"]').click());
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__ && window.__THREE_GAME_DIAGNOSTICS__.state === 'diving', null, { timeout: 240000 });
  await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 240000 });
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__, g = H.game; H.setWeather('sunny'); g.tut.step = -1; g.tutDive = false; g.paused = false; g.air = 9999; g.clueSaid = true; g.scenes.stop(); g.save.spots = H.spots().map((s) => s.id); g.pendingSpots.clear(); g.talk.hideMini(); g.input.poll = () => {}; });
  await page.waitForTimeout(1000);

  // ================= (130) 大きな対象の見切れ減点の例外 =================
  // 対象だけを残して固定し、横から決まった距離で findTarget + evalShot を見る（probe-123-judge と同じやり方）
  const isolate = (id) => ev((id) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, c = g.creatures;
    const rt = c.list.find((x) => x.def.id === id);
    const savedG = [];
    for (const r2 of c.list) for (const gr of r2.groups) { savedG.push(gr.absent); gr.absent = r2 !== rt; }
    rt.groups[0].absent = false;
    const savedT = rt.agents.map((a) => a.taken);
    rt.agents.forEach((a, i) => { if (i > 0) a.taken = true; });
    rt.active = true;
    if (!rt.mesh) c.buildMesh(rt);
    return { savedG, savedT };
  }, id);
  const restore = (id, saved) => ev(([id, saved]) => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game, c = g.creatures;
    const rt = c.list.find((x) => x.def.id === id);
    rt.agents.forEach((a, i) => { a.taken = saved.savedT[i]; });
    for (const r2 of c.list) for (const gr of r2.groups) gr.absent = saved.savedG.shift();
    c.pin = null; g.showAnchor = null; g.paused = false;
  }, [id, saved]);

  // ---- マッコウクジラ：鮮明な距離（clear=22）でも収まらない
  // 縦画面の切り抜きでは近すぎると fit が候補の下限（0.4）を割って対象から外れるので、ドロップオフの開けた水で
  // 20m から狙う（それでも fit は 1 未満＝実際には見切れている）。ゲーム側の鮮明距離も 20m を超える場所にいる
  await ev(() => { window.__THREE_GAME_TEST_HOOKS__.teleport(0, -25, 410); });
  await page.waitForTimeout(600);
  const savedM = await isolate('makkou');
  await ev(() => { window.__THREE_GAME_TEST_HOOKS__.showcaseView('makkou', 0, 0, 20, true); });
  const mk = await ev(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, c = g.creatures;
    g.camera.updateMatrixWorld();
    const t = c.findTarget(g.camera, { clear: 22, dark: false, lightOn: true, cropX: 0.62, cropY: 0.215 });
    if (!t) return null;
    const a0 = t.rt.agents[0];
    const evA = h.evalShot(t, 22, -a0.p.y);
    const evB = h.evalShot({ ...t, tooBig: false }, 22, -a0.p.y);
    return { id: t.rt.def.id, fit: +t.fit.toFixed(3), fill: +t.fill.toFixed(2), tooBig: !!t.tooBig, evA: { score: evA.score, grade: evA.grade, fit: evA.parts.fit }, evB: { score: evB.score, grade: evB.grade, fit: evB.parts.fit } };
  });
  check('C1 (130) マッコウクジラが対象になる', !!mk && mk.id === 'makkou', JSON.stringify(mk));
  check('C2 (130) 実際には見切れている（fit < 0.99）', !!mk && mk.fit < 0.99, mk && `fit=${mk.fit} fill=${mk.fill}`);
  check('C3 (130) それでも tooBig と判定される（鮮明な距離でも収まらない）', !!mk && mk.tooBig === true, mk && `fill=${mk.fill}`);
  check('C4 (130) 例外ありでは fit が 1 として数えられ、点数が例外なしより高い', !!mk && mk.evA.fit === 1 && mk.evA.score > mk.evB.score, mk && JSON.stringify({ a: mk.evA, b: mk.evB }));
  check('C5 (130) 例外なしでは従来どおり S 止め（69 以下）が効く', !!mk && mk.evB.score <= 69 && mk.evB.fit < 0.99, mk && JSON.stringify(mk.evB));

  // ---- 実際の撮影でも「見切れ減点」が出ない
  // （この VM ではコマが遅く、シャッターの取りこぼしがあるので、写るまで狙い直す）
  await ev(() => { window.__THREE_GAME_TEST_HOOKS__.game.paused = false; });
  await page.waitForTimeout(600);
  let shot = null;
  for (let i = 0; i < 12 && !shot; i++) {
    await ev(() => window.__THREE_GAME_TEST_HOOKS__.aimAndShoot('makkou'));
    try {
      await page.waitForFunction(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.pending.get('makkou'); }, null, { timeout: 20000 });
      shot = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; const s = g.pending.get('makkou'); return { grade: s.grade, score: s.score, pay: document.getElementById('disc-pay').textContent }; });
    } catch { /* 狙い直す */ }
  }
  check('C6 (130) マッコウクジラを実際に撮れる', !!shot, JSON.stringify(shot));
  check('C7 (130) 撮影結果に「見切れ減点」が出ない', !!shot && !shot.pay.includes('見切れ減点'), shot && shot.pay);
  check('C8 (130) 見切れていても評価が S か A になる', !!shot && (shot.grade === 'S' || shot.grade === 'A'), shot && `${shot.grade} ${shot.score}`);
  await restore('makkou', savedM);

  // ---- ヨゴレ（通常の大きさ）：近すぎれば従来どおり見切れ扱い
  const savedY = await isolate('yogore');
  await ev(() => { window.__THREE_GAME_TEST_HOOKS__.showcaseView('yogore', 0, 0, 3.5, true); });
  const yg = await ev(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game, c = g.creatures;
    g.camera.updateMatrixWorld();
    const t = c.findTarget(g.camera, { clear: 18, dark: false, lightOn: true, cropX: 0.62, cropY: 0.215 });
    if (!t) return null;
    const a0 = t.rt.agents[0];
    const evA = h.evalShot(t, 18, -a0.p.y);
    return { id: t.rt.def.id, fit: +t.fit.toFixed(3), tooBig: !!t.tooBig, score: evA.score, partsFit: evA.parts.fit };
  });
  check('C9 (130) ヨゴレが対象になる', !!yg && yg.id === 'yogore', JSON.stringify(yg));
  check('C10 (130) ヨゴレは tooBig にならない（離れれば収まる）', !!yg && yg.tooBig === false, yg && `fit=${yg.fit}`);
  check('C11 (130) ヨゴレでは見切れの減点・S 止めが従来どおり効く', !!yg && yg.fit < 0.8 && yg.score <= 69, yg && JSON.stringify(yg));
  await restore('yogore', savedY);
  await ev(() => { document.getElementById('discover').classList.add('hidden'); });

  // ================= (130) 光景の発見：帯と編集長のひとことをずらす =================
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.scenes = {}; g.talk.hideMini(); });
  await page.waitForTimeout(400);
  const ann = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.announceScene('whalesleep');
    const m = document.getElementById('talk-mini');
    return { banner: document.getElementById('scene-banner').classList.contains('show'), miniHidden: m.classList.contains('hidden'), line: g.sceneLine ? { text: g.sceneLine.text, delay: +(g.sceneLine.from - g.time).toFixed(2) } : null };
  });
  check('C12 (130) 光景の帯はすぐ出る', ann.banner === true, JSON.stringify(ann));
  check('C13 (130) 編集長のひとことは同時には出ない', ann.miniHidden === true, JSON.stringify(ann));
  check('C14 (130) ひとことは約 1.8 秒ずらして予定される', !!ann.line && ann.line.delay > 1.3 && ann.line.delay < 2.3, ann.line && `delay=${ann.line.delay}`);
  let lineShown = false;
  try {
    await page.waitForFunction(() => { const m = document.getElementById('talk-mini'); return m && !m.classList.contains('hidden') && m.querySelector('.tk-text').textContent.includes('すごい'); }, null, { timeout: 300000 });
    lineShown = true;
  } catch { /* timeout */ }
  check('C15 (130) ずらしたひとことが後から出る', lineShown);
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.talk.hideMini(); document.getElementById('scene-banner').classList.remove('show'); });

  // ================= (127) お礼 → 達成・報酬の順 =================
  await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.__log = [];
    const orig = g.toast.bind(g);
    g.toast = (t, k, d) => { g.__log.push({ ev: 'toast', t: Date.now(), text: String(t) }); return orig(t, k, d); };
    g.__iv = setInterval(() => {
      const m = document.getElementById('talk-mini');
      const vis = !!m && !m.classList.contains('hidden');
      const txt = vis ? m.querySelector('.tk-text').textContent : '';
      const last = g.__log[g.__log.length - 1];
      if (!last || last.ev !== 'mini' || last.vis !== vis || last.text !== txt) g.__log.push({ ev: 'mini', t: Date.now(), vis, text: txt });
    }, 150);
  });
  const me = await ev(() => window.__THREE_GAME_TEST_HOOKS__.me());
  await ev((m) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.save.quests = [{ id: 'qprobe1', kind: 'trash', giver: '町内会', title: '海のごみ拾い', desc: '', zone: 'lagoon', x: m.x, z: m.z, reward: 1200 }]; }, me);
  try { await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.questCut(), null, { timeout: 180000 }); } catch { /* FAIL として記録 */ }
  check('C16 (127) 準備：依頼が始まる', (await ev(() => window.__THREE_GAME_TEST_HOOKS__.activeQuestId())) === 'qprobe1');
  try { await page.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__.questCut() === null, null, { timeout: 180000 }); } catch { /* timeout */ }
  await ev(() => window.__THREE_GAME_TEST_HOOKS__.game.talk.hideMini());
  const items0 = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.missions.active ? g.missions.items.map((v) => ({ x: v.x, y: v.y, z: v.z })) : []; });
  for (let idx = 0; idx < items0.length; idx++) {
    const gone = await ev(() => !window.__THREE_GAME_TEST_HOOKS__.game.missions.active);
    if (gone) break;
    await ev((p) => { const H = window.__THREE_GAME_TEST_HOOKS__; H.teleport(p.x, p.y, p.z); H.game.vel.set(0, 0, 0); }, items0[idx]);
    try { await page.waitForFunction((i) => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return !g.missions.active || g.missions.taken[i]; }, idx, { timeout: 60000 }); } catch { /* 次で判定 */ }
  }
  let cleared = false;
  try { await page.waitForFunction(() => !window.__THREE_GAME_TEST_HOOKS__.game.missions.active, null, { timeout: 60000 }); cleared = true; } catch { /* timeout */ }
  check('C17 (127) 準備：依頼を達成できる', cleared);
  // 達成トーストが（お礼の後に）出るまで記録を続ける
  let toastSeen = false;
  try {
    await page.waitForFunction(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return (g.__log || []).some((e) => e.ev === 'toast' && e.text.includes('依頼達成')); }, null, { timeout: 180000 });
    toastSeen = true;
  } catch { /* timeout */ }
  const log = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; clearInterval(g.__iv); return g.__log; });
  const thanksEvts = log.filter((e) => e.ev === 'mini' && e.vis && e.text.includes('ありがとう'));
  const toastEvt = log.find((e) => e.ev === 'toast' && e.text.includes('依頼達成'));
  let thanksEnd = 0;
  if (thanksEvts.length) {
    const start = thanksEvts[0].t;
    const after = log.find((e) => e.ev === 'mini' && e.t > start && !(e.vis && e.text.includes('ありがとう')));
    thanksEnd = after ? after.t : Date.now();
  }
  check('C18 (127) お礼の吹き出しが出る', thanksEvts.length > 0, JSON.stringify(thanksEvts.slice(0, 1)));
  check('C19 (127) 達成・報酬の知らせはお礼の後にだけ出る', toastSeen && !!toastEvt && thanksEvts.length > 0 && toastEvt.t >= thanksEnd - 300 && toastEvt.t > thanksEvts[0].t, JSON.stringify({ toast: toastEvt, thanksStart: thanksEvts[0] && thanksEvts[0].t, thanksEnd }));
  const bonus = await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; return g.bonuses.filter((b) => b.label.includes('依頼達成')); });
  check('C20 (127) 報酬の記録は従来どおり（金額は変わらない）', bonus.length === 1 && bonus[0].value === 1200, JSON.stringify(bonus));

  // ---- お礼が出ない経路（潜水中でない）では即時に知らせる
  await page.waitForTimeout(4500); // 前のトーストが流れ切るのを待つ
  const imm = await ev(() => {
    const g = window.__THREE_GAME_TEST_HOOKS__.game;
    g.save.quests.push({ id: 'qprobe2', kind: 'photo', giver: '編集長', title: '写真の依頼', desc: '', zone: 'lagoon', x: 0, z: 0, species: 'isaki', reward: 500 });
    g.state = 'paused'; // 潜水中でない状態を再現（この evaluate の中ではコマは進まない）
    g.completeQuest('qprobe2', '写真の依頼');
    const inToast = (g.toastCur && g.toastCur.text.includes('依頼達成')) || g.toastQueue.some((q) => q.text.includes('依頼達成'));
    const held = g.questToast;
    g.state = 'diving';
    return { inToast, held };
  });
  check('C21 (127) お礼が出ない経路では達成の知らせが即時に出る（待たされない）', imm.inToast === true && imm.held === null, JSON.stringify(imm));

  // ================= (131) 夜の明るさ（月明かりの環境光のみ） =================
  // 月明かりは水深で弱まるので、浅い固定位置で昼と夜を比べる
  await ev(() => { const H = window.__THREE_GAME_TEST_HOOKS__; H.setWeather('sunny'); H.teleport(0, -3, 60); });
  await page.waitForTimeout(1200);
  const day = await ev(() => { const e = window.__THREE_GAME_TEST_HOOKS__.game.env; return { hemi: +e.hemi.intensity.toFixed(3), sun: +e.sun.intensity.toFixed(3), night: e.night }; });
  await ev(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.nightAnnounced = 2; g.save.clock = 800; });
  await page.waitForTimeout(2500);
  const night = await ev(() => { const e = window.__THREE_GAME_TEST_HOOKS__.game.env; return { hemi: +e.hemi.intensity.toFixed(3), sun: +e.sun.intensity.toFixed(3), night: e.night, darkness: +e.darkness.toFixed(3) }; });
  check('C22 (131) 夜になる（env.night = 1）', night.night >= 0.99, JSON.stringify({ day, night }));
  check('C23 (131) 夜の環境光が底上げされている（旧来の約 0.03 より十分高い）', night.hemi > 0.1, JSON.stringify({ day, night }));
  check('C24 (131) それでも昼よりは暗い（夜らしさは残る）', night.hemi < day.hemi && night.sun < day.sun, JSON.stringify({ day, night }));
  check('C25 (131) 月明かりの方向光が入る（旧来の約 0.08 より高い）', night.sun > 0.4, JSON.stringify({ day, night }));
  check('C26 (131) darkness の意味は変えていない（暗さの判定は従来どおり）', night.darkness >= 0.95, JSON.stringify(night));

  check('C27 ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} PASS`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
