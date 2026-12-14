/**
 * M-0：種の体の撮影。指定した種を開けた水中に 1 頭だけ固定し、横・上・前・斜め下の 4 方向から撮る（HUD なし）。
 * Usage: node scripts/shot-species.cjs <id[:place]> [<id[:place]> ...] [--group=KS,HA] [--plan=rockfish] [--rep] [--tag=before] [--out=docs/screenshots] [--artifact=dist/artifact.html] [--views=side,top,front,oblique,below,eye] [--sun=仰角,方位] [--size=640x480] [--dist=2.2] [--min=1.0]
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
const VIEWS = { side: [0, 0], top: [0, 90], front: [90, 0], oblique: [45, 35], below: [30, -40], eye: [0, 0] }; // eye（MF-E）：目の中心を見る。距離は体長×0.35（0.3〜1m）、--sun=高さ,方位 で太陽の向き
const ZOOM = parseFloat(arg('eyezoom', '1')); // eye 視点だけ：画面中央を ZOOM 倍に切り出す（dpr を ZOOM にして画素を保つ）
const SUN = arg('sun', '').split(',').filter(Boolean).map(Number);
const URL_ = arg('url', null); // 例: --url=http://127.0.0.1:5190/（写真風 GLB を読ませるとき）
const WAIT = parseInt(arg('wait', '0'), 10); // 各視点の撮影前に待つ ms（GLB の読み込み・差し替え待ち）
const views = arg('views', 'side,top,front,oblique').split(',');
const PITCH = arg('pitch', null); // 例: --pitch=-1.2：種の def.pitch を上書きして撮る（砂から立ち上がるチンアナゴなど、撮影の既定の水平姿勢でない向きを見る用）
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await boot(ARTIFACT, { width: W, height: H, dpr: views.includes('eye') ? ZOOM : 1, url: URL_ });
  let missing = 0;
  for (const { id, place } of ids) {
    const found = await findSpecies(b.page, id, place);
    if (!found) { console.log(`SKIP  ${id}: どの場所にも出ていない`); missing++; continue; }
    const { size, kind } = await b.page.evaluate((id) => { const d = window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((x) => x.def.id === id).def; return { size: d.size, kind: d.kind }; }, id);
    if (PITCH !== null) await b.page.evaluate(([id, p]) => { window.__THREE_GAME_TEST_HOOKS__.game.creatures.list.find((x) => x.def.id === id).def.pitch = p; }, [id, parseFloat(PITCH)]);
    const dist = Math.max(MIN, size * K);
    await b.page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.hudVisible(false); });
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      if (!VIEWS[v]) { console.log(`SKIP  view ${v}`); continue; }
      let [az, el] = VIEWS[v];
      const eyeV = v === 'eye';
      let vd = dist;
      if (eyeV) { vd = Math.min(1, Math.max(0.3, size * 0.35)); if (kind === 'ray' || kind === 'turtle') el = 65; }
      await b.page.evaluate(([id, az, el, vd, fresh, eyeV, sun]) => {
        const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game;
        if (sun.length) h.setSunDir(sun[0], sun[1] ?? 0);
        h.showcaseView(id, az, el, vd, fresh, eyeV);
        window.__step(2, 0.01); // 個体を固定位置へ。dt が小さいので泳ぎはほぼ止まる
        h.showcaseView(id, az, el, vd, false, eyeV);
        g.renderer.render(g.scene, g.camera);
      }, [id, az, el, vd, i === 0, eyeV, SUN]);
      if (WAIT) {
        for (let k = 0; k < 6; k++) {
          await b.page.waitForTimeout(WAIT / 6);
          await b.page.evaluate(([id, az, el, vd, eyeV]) => { const h = window.__THREE_GAME_TEST_HOOKS__, g = h.game; window.__step(2, 0.01); h.showcaseView(id, az, el, vd, false, eyeV); g.renderer.render(g.scene, g.camera); }, [id, az, el, vd, eyeV]);
        }
      }
      const file = path.join(OUT, `${TAG}-${id}-${v}.png`);
      await b.page.screenshot(eyeV && ZOOM > 1 ? { path: file, clip: { x: W / 2 - W / ZOOM / 2, y: H / 2 - H / ZOOM / 2, width: W / ZOOM, height: H / ZOOM } } : { path: file });
      console.log(`SHOT  ${id} ${v} (${found}, 体長 ${size}m, 距離 ${dist.toFixed(1)}m) → ${path.relative(process.cwd(), file)}`);
    }
    await b.page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__.hudVisible(true); const g = window.__THREE_GAME_TEST_HOOKS__.game; g.creatures.pin = null; g.paused = false; });
  }
  if (b.errors.length) console.log('ページエラー:', b.errors.slice(0, 3).join(' | '));
  await b.close();
  process.exit(missing || b.errors.length ? 1 : 0);
})();
