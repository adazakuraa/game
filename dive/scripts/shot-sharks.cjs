/**
 * R-2：サメ 21 種の撮影（前後の比較用）。shot-species.cjs と同じ仕組みだが、
 *  - 地形・植物・滝を隠して背景を水の色だけにする（大型のクジラが岩に隠れないように）
 *  - 体長が画面の幅の約 80% になる距離に寄る（横・上。前は体の幅に合わせて近づく）
 * Usage: node scripts/shot-mammals.cjs [--tag=r1-before] [--out=<dir>] [--artifact=dist/artifact.html] [--ids=dolphin,shachi] [--size=800x500]
 *   出力: <out>/<tag>-<id>-<side|top|front>.png
 */
const { boot, findSpecies, arg, path, fs } = require('./lib-shapes.cjs');
const ALL = 'ubazame hammerhead itachizame oomejirozame megalodon yoshikiri aozame shirowani dochizame leopardshark kagurazame ondenzame darumazame yoroizame nitari mitsukurizame hornshark nekozame ootenjiku torafuzame oose'.split(' ');
const ids = arg('ids', '') ? arg('ids', '').split(',') : ALL;
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const OUT = path.resolve(arg('out', path.join(__dirname, '..', 'docs', 'screenshots')));
const TAG = arg('tag', 'r2');
const [W, H] = arg('size', '800x500').split('x').map(Number);
const VIEWS = { side: [0, 0], top: [0, 90], front: [90, 0] };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await boot(ARTIFACT, { width: W, height: H, dpr: 1 });
  for (const id of ids) {
    const found = await findSpecies(b.page, id);
    if (!found) { console.log(`SKIP ${id}`); continue; }
    await b.page.evaluate(() => {
      const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
      h.hudVisible(false);
      for (const e of document.querySelectorAll('#toast,#coach,#scene-banner,#talk-mini,#mission,#map-found,#discover')) e.style.display = 'none';
      if (g.env.surface) g.env.surface.visible = false; // 前から撮るとき水面の裏側が帯になって写らないように
      g.terrain.group.visible = false; g.flora.group.visible = false; if (g.waterfall) g.waterfall.group.visible = false;
    });
    const size = await b.page.evaluate((id) => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((x) => x.def.id === id).def.size, id);
    for (const [i, v] of Object.keys(VIEWS).entries()) {
      const [az, el] = VIEWS[v];
      await b.page.evaluate(([id, az, el, size, v, fresh]) => {
        const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
        const vf = (g.camera.fov * Math.PI) / 180, aspect = g.camera.aspect;
        const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
        // 横・上：体長が幅の 80%。前：鼻先から、体の幅（体長の約 0.3）が画面の高さの 60% になる距離（個体の中心が基準なので体長の半分を足す）
        const dist = v === 'front' ? size * 0.5 + (size * 0.3) / 0.8 / (2 * Math.tan(vf / 2)) : (size / 0.8) / (2 * Math.tan(v === 'top' ? Math.min(hf, vf) / 2 : hf / 2));
        h.showcaseView(id, az, el, Math.max(0.25, dist), fresh);
        if (fresh && g.showAnchor) g.showAnchor.y = -Math.max(7, (size / 0.8) / (2 * Math.tan(Math.min(hf, vf) / 2)) + 3); // 上から撮るとき、カメラが水面より下に収まる深さに固定（種の大きさに応じて）
        h.showcaseView(id, az, el, Math.max(0.25, dist), false);
        window.__step(2, 0.01);
        h.showcaseView(id, az, el, Math.max(0.25, dist), false);
        g.renderer.render(g.scene, g.camera);
      }, [id, az, el, size, v, i === 0]);
      await b.page.screenshot({ path: path.join(OUT, `${TAG}-${id}-${v}.png`) });
    }
    await b.page.evaluate(() => { const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.pin = null; g.paused = false; if (g.env.surface) g.env.surface.visible = true; g.terrain.group.visible = true; g.flora.group.visible = true; if (g.waterfall) g.waterfall.group.visible = true; });
    console.log(`SHOT ${id} (${found}, ${size}m)`);
  }
  if (b.errors.length) console.log('ページエラー:', b.errors.slice(0, 3).join(' | '));
  await b.close();
})();
