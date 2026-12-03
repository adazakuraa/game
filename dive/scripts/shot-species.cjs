/**
 * M-0：種の体の撮影。指定した種を開けた水中に 1 頭だけ固定し、横・上・前・斜め下の 4 方向から撮る（HUD なし）。
 * Usage: node scripts/shot-species.cjs <id[:place]> [<id[:place]> ...] [--group=KS,HA] [--plan=rockfish] [--rep] [--tag=before] [--out=docs/screenshots] [--artifact=dist/artifact.html] [--views=side,top,front,oblique] [--size=640x480] [--dist=2.2] [--min=1.0]
 *   出力: <out>/<tag 接頭辞>-<id>-<view>.png   例: --tag=m1-before → m1-before-umigame-side.png
 *   --dist は体長に対する倍率（既定 2.2）。種が出ない場所なら他の場所を順に探す。PROBE_CHROME で Chromium を指定。
 * 方向は Game.ts のテストフック showcaseView(id, az, el, dist) を使う（az：個体の右側＝0°・正面＝90°、el：+ で上から）。
 */
const { boot, findSpecies, expandIds, arg, path, fs } = require('./lib-shapes.cjs');
const ids = expandIds(process.argv.slice(2).filter((a) => !a.startsWith('--')));
if (!ids.length) { console.error('種 id か --group／--plan を指定してください（例: node scripts/shot-species.cjs umigame:reef、node scripts/shot-species.cjs --group=KS --rep）'); process.exit(2); }
const ARTIFACT = path.resolve(arg('artifact', path.join(__dirname, '..', 'dist', 'artifact.html')));
const OUT = path.resolve(arg('out', path.join(__dirname, '..', 'docs', 'screenshots')));
const TAG = arg('tag', 'shot');
const K = parseFloat(arg('dist', '2.2'));
const MIN = parseFloat(arg('min', '1.0')); // 距離の下限（m）。小さい種（タツノオトシゴなど）は 0.3 くらいまで近づける
const [W, H] = arg('size', '640x480').split('x').map(Number);
const VIEWS = { side: [0, 0], top: [0, 90], front: [90, 0], oblique: [45, 35], below: [30, -40] };
const views = arg('views', 'side,top,front,oblique').split(',');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await boot(ARTIFACT, { width: W, height: H, dpr: 1 });
  let missing = 0;
  for (const { id, place } of ids) {
    const found = await findSpecies(b.page, id, place);
    if (!found) { console.log(`SKIP  ${id}: どの場所にも出ていない`); missing++; continue; }
    const size = await b.page.evaluate((id) => window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((x) => x.def.id === id).def.size, id);
    const dist = Math.max(MIN, size * K);
    await b.page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.hudVisible(false); });
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      if (!VIEWS[v]) { console.log(`SKIP  view ${v}`); continue; }
      const [az, el] = VIEWS[v];
      await b.page.evaluate(([id, az, el, dist, fresh]) => {
        const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
        h.showcaseView(id, az, el, dist, fresh);
        window.__step(2, 0.01); // 個体を固定位置へ。dt が小さいので泳ぎはほぼ止まる
        h.showcaseView(id, az, el, dist, false);
        g.renderer.render(g.scene, g.camera);
      }, [id, az, el, dist, i === 0]);
      const file = path.join(OUT, `${TAG}-${id}-${v}.png`);
      await b.page.screenshot({ path: file });
      console.log(`SHOT  ${id} ${v} (${found}, 体長 ${size}m, 距離 ${dist.toFixed(1)}m) → ${path.relative(process.cwd(), file)}`);
    }
    await b.page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.hudVisible(true); const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.pin = null; g.paused = false; });
  }
  if (b.errors.length) console.log('ページエラー:', b.errors.slice(0, 3).join(' | '));
  await b.close();
  process.exit(missing || b.errors.length ? 1 : 0);
})();
