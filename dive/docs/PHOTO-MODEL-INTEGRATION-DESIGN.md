# 写真風モデル 統合設計（PHOTO-MODEL-INTEGRATION-DESIGN）

対象：BLUE DEPTHS（`dive/`）。作成 2026-12-06。基準コミット `main` = `66cbddd`。
モデルの作り方・画像規格・性能ルールの正本は [`PHOTO-MODEL-PIPELINE.md`](PHOTO-MODEL-PIPELINE.md)。本書は「作った GLB をゲームにどう載せるか」を決める。**本書の作成ではゲームコードを変更していない。**

「**暫定**」と書いた項目は、設計者の判断で仮に決めたもの。「**確定**」は本人（オーナー）の決定。一覧は §11。2026-12-06 の本人決定を反映した。

---

## 0. 要点

| 項目 | 決定 |
| --- | --- |
| 構成 | 単一 HTML（`play.html`）はそのまま。魚の GLB だけを `dive/fish/<id>.glb`・`<id>_lo.glb` に外置きして遅延読み込み |
| フォールバック | 全種の手続き生成を残す。GLB が無い・未完成・失敗・オフ・予算超過なら今の表示 |
| 泳ぎ・動き | **アダプタ方式（推奨）**：読み込み時に GLB をゲームの頂点規約へ変換し、今のシェーダと InstancedMesh をそのまま使う |
| 置き換え対象 | **確定：全 655 種**＝A 通常の魚 **399**／B 特殊体形（サメ類を含む）**83**／C 魚以外 **173** |
| メモリ | 写真テクスチャの上限：スマホ 96MB／PC 256MB（今の描き込みテクスチャの予算とは別枠） |
| アーティファクト版 | **確定：対象外**。写真風モデルは載せず、このゲームのアーティファクト版は今後更新しない（§2.4） |

### 着手前に知っておくべきこと（前提とコードのずれ）

1. **「488 種」は `FISH_GROUPS` の数ではない。** 488 は `kind: 'fish'` の種数。`FISH_GROUPS` に入るのは 399 種（§7.2）。
2. **台帳の 365 種は量産対象として使えない。** 通常の魚の約半分が抜け、魚以外が混ざる（§7.3）。台帳は `SPECIES` の実体から作り直す。
3. **フウライチョウチョウウオは収録済み**（`id: 'fuurai'`、`species2.ts`、体長 0.17m、reef）。キットのカタログに無い種として選ばれた試作種で、試作 GLB はそのまま最初の組み込み種に使える。
4. **キットの GLB は向きがゲームと違う**（キットのコードは体軸が X で頭が +X 側。ゲームは頭が +Z）。変換が必要。
5. **オーナーが普段遊ぶのは GitHub Pages 版**（`dive/play.html`。**確定**）。以前の `CLAUDE.md` などの「アーティファクト版で遊んでいる」という記述は誤りで、直した。

---

## 1. 今の仕組み（コードを読んで確認した事実）

| 項目 | 内容 | 場所 |
| --- | --- | --- |
| 種データ | `SPECIES`（655 件）。`species.ts` が `species2`〜`14` を足し、体の上書き・移住・個体数調整を適用 | `src/life/species*.ts` |
| 生成 | `Creatures` が起動時に全種の個体（群れ・位置）を作る。メッシュ・テクスチャ・材質は描ける距離に来てから `buildMesh`（同期、1 フレームの時間予算あり） | `creatures.ts` |
| 描画 | 種ごとに `InstancedMesh`（L0）＋`InstancedMesh`（L1）。L2 は全種共通の 1 枚のアトラスに描いたカード | `creatures.ts`・`impostors.ts` |
| LOD | 画面上の体高 px：L0≥120、L2<24、下げる側に 15% の余裕。ファインダー内の個体は常に L0 | `game/render.ts` `LOD` |
| 解放 | `KEEP = { species: 120, idleSec: 90, texMB: 11, idleTexSec: 10 }` | 同上 |
| 泳ぎ | 頂点シェーダ `SWIM_V2`。体は長さ 1・頭が +Z、`s = 0.5 − z`。個体ごとの `aSwim`（位相・振幅・旋回・胸びれ位相）、型ごとの `SWIM_MODES` | `swim.ts`・`makeMaterial` |
| 水中の見え方 | `underwaterMaterial`（霧・深度の光・コースティクス） | `render/underwater.ts` |
| 遊びの判定 | 撮影・銛・衝突は個体の位置・向き・`def.size`・`def.fish.H` を使い、メッシュの形は読まない | `creatures.ts` |
| ビルド | `vite build`（`base: './'`、アセットは全部インライン）→ `make-artifact.mjs` が 1 枚の HTML にする。`--page` を付けると GitHub Pages 用 | `vite.config.ts`・`scripts/make-artifact.mjs` |
| 公開 | `dive/play.html`（今 約 2.9MB）を GitHub Pages で配信（遊ぶ版）。アーティファクト版は更新しない | `.claude/skills/publish-artifact` |

---

## 2. 単一 HTML と外部 GLB の共存

### 2.1 置き場所

```
dive/
  play.html                  … 今まで通り（コードと手続き生成）
  fish/
    <modelId>.glb            … 本体（約 5,000 三角形・約 318KB）
    <modelId>_lo.glb         … 軽量版（約 700 三角形・約 176KB）
    CREDITS.md               … 方式の出典（CC0 キット）と画像の生成元
  src/life/photoManifest.gen.ts … 自動生成の目録（手で編集しない）
  scripts/gen-photo-manifest.mjs
```

- `play.html` は `…/game/dive/play.html` で配信されているので、相対 URL `fish/<id>.glb` がそのまま `…/game/dive/fish/<id>.glb` になる。絶対パスは書かない。
- GLB は **`import` しない**（`assetsInlineLimit` が大きいので、import すると HTML に埋め込まれる）。実行時に `fetch` する。
- ファクトリー側の出力 `public/fish/v2/` から `dive/fish/` へ、**合格分だけ**コピーする。元画像・`.blend` はリポジトリに入れない。
- `dive/public/` は使わない（`dist/` へ丸ごと複製され、置き場所も `play.html` の隣にならない）。
- 開発サーバー（Vite、root は `dive/`）では `fish/` がそのまま配信される。`vite preview` は `dist/` を配るので、確認時は `dive/` を静的配信して `play.html` を開く。

### 2.2 目録（manifest）

`gen-photo-manifest.mjs` が `dive/fish/` を走査して生成し、HTML に同梱する（目録の取得で通信を増やさない）。

```ts
export const PHOTO_MANIFEST: Record<string /* modelId */, {
  v: string;                       // 2 ファイルの内容ハッシュ（8 桁）。URL は fish/<id>.glb?v=<v>
  hi: { bytes: number; tris: number; tex: [number, number] };
  lo: { bytes: number; tris: number; tex: [number, number] };
}> = { /* 生成 */ };
```

生成時の検査（失敗したらビルドを止める）：
- 本体と軽量版が**ペア**で揃っている。
- id が `SPECIES` にある（または §3.1 の別名表にある）。
- 三角形 ≤ 6,000／≤ 900、ファイル ≤ 450KB／≤ 250KB（**暫定**の上限。試作値に約 2 割以上の余裕。B・C の試作で型ごとに見直す）。
- 型ごとに必要な属性がある（魚の方式は `swim.length`・`swim.snout` と `_FIN`。§4.3・§4.4）。

### 2.3 ビルドへの組み込み

```jsonc
"scripts": {
  "manifest": "node scripts/gen-photo-manifest.mjs",
  "build": "npm run manifest && tsc && vite build",
  "artifact": "npm run build && node scripts/make-artifact.mjs dist dist/artifact.html && node scripts/make-artifact.mjs dist dist/play.html --page"
}
```

- `make-artifact.mjs` の `--page` の出力にだけ `<meta name="fish-base" content="fish/">` を足す。ゲームはこの meta がある時（開発時は `import.meta.env.DEV` の時）だけ外部モデルを使う。
- `npm run artifact` は検証用の名前としてそのまま残す。`dist/artifact.html` は既存のプローブが手元で開くためだけに出し、**公開しない**。
- `dist/play.html` → `dive/play.html` のコピーは今の手順（スキル `publish-artifact`）のまま。
- **モデルを足したら、必ずビルドして `play.html` も更新する**（目録が HTML の中にあるため）。同じ PR に入れる。
- `GLTFLoader`（`three/addons`、npm 同梱・無料）を足すので `play.html` は少し大きくなる。増分は P1 で実測する。Draco・meshopt・KTX2 は P1 では使わない。

### 2.4 アーティファクト版（確定：対象外）

**写真風モデルはアーティファクト版に実装しない。このゲームのアーティファクト版の更新自体を今後しない。**（2026-12-06 本人決定）
理由：本人が遊ぶのは GitHub Pages 版で、アーティファクト版は不要。

- 公開先は `dive/play.html`（https://adazakuraa.github.io/game/dive/play.html ）だけ。
- 公開済みのアーティファクト（claude.ai の URL）は更新を止めた時点の内容のまま残る。本件では削除しない。
- 容量の制約（1 枚の HTML に収める）は写真風モデルには掛からない。単一 HTML＋外部 GLB の構成（§2.1）はそのまま。

### 2.5 配信の制限

GitHub Pages は公開サイト 1GB まで・転送量は月 100GB が目安（[公式](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)）。全 655 種（約 324MB。§5.5）は収まるが、**差し替えのたびに Git の履歴が増える**。全種を 2 回作り直すと、リポジトリの推奨 1GB に近づく。仮のモデルを何度もコミットしない。P4・P5・P6 の終わりに `.git` の大きさを確認し、超えそうなら GLB の置き場所を別リポジトリの Pages に移すなどを検討する。

---

## 3. 種とモデルの対応・フォールバック

### 3.1 対応付け

- 既定は **modelId ＝ 種の id**。台帳・`SPECIES` の `id` をファクトリーでもそのまま使う（和名・学名で引かない。学名は 4 組が重複している：`hibudai`/`aobudai-sleep`、`hikarikinme`/`hikarikinme2`、`mahitode`/`kihitode`、`mizuhikigani`/`kurenai`）。
- 別名表（1 つのモデルを共有）は `src/life/photoModels.ts` に手書きする。最初は `{ hikarikinme2: 'hikarikinme' }` だけ（**暫定**）。`aobudai-sleep`（寝袋）・`renten2`（幼魚）は見た目が違うので別モデル。
- 同じ場所に、強制的に手続き生成にする一覧 `PHOTO_DENY` を置く（出来の悪いモデルを 1 行で戻せる）。
- `kind === 'fish'` でも魚でない 17 種（哺乳類 14・ペンギン 2・ウミヘビ 1）は C。**魚の方式では作らず、C の派生方式で置き換える。`kind` だけで方式を判定しない**（付録の分類を使う）。

### 3.2 フォールバックと差し替え

種ごとの状態：`none`（目録に無い）→ 手続き生成のまま。`idle` → `loading` → `ready` / `failed`。

1. 種が描ける距離に来たら、今まで通り**まず手続き生成で作る**（待たせない。穴が空かない）。同時に軽量版の取得を予約する。
2. `ready` になったら、**その種のどの個体も画面内で L0／L1 でない時**（または潜水開始の暗転中）にメッシュを差し替える。目の前で見た目が変わらないようにする。ファインダーの対象・同行中の個体の種は差し替えない。
3. 失敗（404・通信・壊れたファイル・属性の不足）は 1 回だけ再試行し、その後はそのセッション中 `failed`。エラー表示は出さず、診断表示に件数を出す。
4. `file://`・オフライン・設定でオフ・予算超過でも同じく手続き生成。
5. 手続き生成のコードは**消さない**。全種が写真風になった後も、読み込み前の表示として使う。

設定に「写真風の魚：オン／オフ」を足す（通信量と端末の負荷の逃げ道）。URL の `?photo=0` でも切れるようにする（比較・不具合の切り分け用）。

### 3.3 遊びを変えない

写真風モデルは**見た目だけ**。当たり判定・撮影の評価・値段・出現・行動は `def` の値のままにし、GLB の寸法から逆算しない。大きさは今と同じ `a.s`（個体の体長）で拡大する。

---

## 4. 泳ぎの付け方

### 4.1 キット側の実装（公開コードから確認できた範囲）

出典：[fish-kit.js](https://cda-social.github.io/fish/kit/fish-kit.js)・[README](https://cda-social.github.io/fish/kit/README.md)（CC0）。コードは長く、一部の補助関数の中身は読めていない。

- GLB の `userData.swim`：`length`・`amp`・`snout`・`env`（既定 `[0.02, -0.08, 0.16]`）・`photo`（頭の写真の対応）など。
- 属性 `_FIN`（three.js では `_fin`）：x＝部位（0 体、1 背びれ、2 しりびれ、3 尾びれ、4 胸びれ、5 腹びれ、6 目、7 えらぶた、8 下あご、9 上あご）、y＝重み（胸びれは付け根→先端）、z＝部位ごとの値（背・しりびれ・尾の畳み角）。
- 本体の波は `長さ × amp × A(s) × sin(2π(s/λ − 位相))`。**ゲームの `subcarangiform` と同じ形で、包絡の既定値も同じ。**
- まとめ描画でない経路は 1 匹ごとに材質と uniform を持つ。アルファテスト 0.5・両面描画。

### 4.2 比較

| 観点 | ① photo-fish 方式の移植 | ② アダプタ方式 |
| --- | --- | --- |
| 描画 | 1 匹 1 メッシュ・1 材質が基本。群れ（数十〜百匹超）で描画呼び出しが急増 | 今の InstancedMesh のまま（種ごと L0・L1 の 2 回） |
| 水中の見え方 | `underwaterMaterial` を移植先に作り直して組み合わせる必要 | そのまま使える |
| L2 カード・撮影・同行・演出 | つなぎ直しが必要 | そのまま |
| 段階移行 | 手続き生成と 2 系統の泳ぎが並ぶ（同じ種の切り替えで動きが変わる） | 動きは同じで見た目だけ変わる |
| 口・えらの開閉、びれの畳み | 使える | 使えない（静止姿勢） |
| 実装量 | 大 | 小（変換関数＋材質の分岐） |

**推奨：②アダプタ方式。** スマホ最優先と段階移行の両方に合う。キットからは `_FIN` の部位分けと `swim` の寸法を使う。口の開閉などは今のゲームにも無いので、失うものは新機能の可能性だけ。必要になったら接写の 1 匹だけに後から足せる。

### 4.3 アダプタの仕様（`src/life/photoModels.ts`）

**ジオメトリ変換（読み込み時に 1 回）**
1. 最初のメッシュを取り、ノードの変形を焼き込む。
2. 頭 +X → +Z に回し、`swim.length`・`swim.snout` で長さ 1・吻端 z=+0.5 にそろえる（新 z = 0.5 −（snout − 旧 x）/ length、新 x = −旧 z / length、新 y = 旧 y / length）。**実際の軸と上下の中心は P0 で実ファイルを見て確定する**（README は「+Z 向き」と書くが、キットのコードの体軸は X）。
3. `_fin` からゲームの属性を作る。

| ゲームの属性 | 値 |
| --- | --- |
| `aFin` | 部位 0・7〜9 → 0（体）／1〜5 → 1（膜。縁の透け感は使わず一律）／6 → 2（目の光） |
| `aFlap` | 部位 4 だけ `sign(新 x) × _fin.y`、他は 0 |
| `aBend`・`aPulse`・`aGlow` | 0 |
| `aAO` | 1 |

4. `_piv`・`jaw`・`flutter`・`finH` は使わず削除する。あごの板（部位 8・9）が静止姿勢で不自然に見える場合は、その三角形を落とす（P0 で確認）。

**泳ぎの値**：型と振幅・波長は**ゲームの `swimModeOf(def)` と `SWIM_MODES` を正**にする。GLB の `amp`・`env` は使わない。ファクトリーの `SPECIES` 行の `swim` は、ゲームの型に合わせて写す（キットの動きを単体で確認する時にそろう）。型が合わない種が出たら、種ごとの上書きを目録の外（`photoModels.ts`）に足す。

**P0 の実測（2026-12-06、`fish/fuurai.glb`・`fuurai_lo.glb`）**
- メッシュ 1 つ（`fuurai_body`）。属性は POSITION・NORMAL・TEXCOORD_0・`_FIN`・`_PIV`（`_PIV` は全頂点 0）。画像は WebP 1 枚で、**本体も軽量版も 2048×1280**。三角形 4,888／662。
- X −0.1003〜+0.1001（頭 +X）、Y −0.079〜+0.071、Z ±0.015。`swim.length` 0.2・`snout` 0.1。変換後は吻端 z=+0.5004、長さ 1.002、面の裏返りなし（`scripts/probe-photo-glb.mts`）。
- `_FIN` の部位は **0（体）・1（ひれ全部が 1 まとめ）・6（目）だけ**。胸びれ（4）が無いので胸びれは羽ばたかない。口の部位（7〜9）も無い。
- 材質は `alphaMode: BLEND` だが、ゲームでは切り抜き（`alphaTest` 0.5）にする。
- 手続き生成の体は尾が `a.s` より後ろに伸びる（z −0.669〜0.5）。写真風は全長が `a.s` なので、**見た目の長さは約 85%**。

**P1 の実装で設計から変えた点**（要確認事項 PM）：`GLTFLoader` でなく専用の小さなパーサ（`src/life/photoGlb.ts`）。軽量版 → 本体を続けて読み、両方そろってから差し替える（段階読み込み・先読み・L0 の上限・潜水終了時の解放・コンテキスト喪失の処理は P2）。

**材質**（`makeMaterial` に `photo` の分岐。`defines: PHOTO_GLB`、キャッシュキーに `-ph`）
- `map` は GLB の画像。`alphaTest: 0.5`、両面。
- `FISH_SCALES`・`FISH_V2`・`SHEEN_MAP` は**付けない**。写真にうろこがあるので重ねない。また `SHEEN_MAP` はテクスチャのアルファを光沢に使うので、アルファ抜きと衝突する。`uSheen` は 0。
- 目の光（`vFin > 1.5`）は残す。
- `warmupObjects()` に写真用の材質を足し、潜る前にコンパイルする。

**周辺で一緒に直す所**（見落とすと不具合になる）
- `impostors.ts` のセル描画 `cellMat` は、写真モデルの時 `alphaTest` が要る（無いと抜き部分が四角く残る）。
- `heldTexBytes()` は今すべての `map` を数え、上限 11MB。写真テクスチャを混ぜると描き込み側が追い出され続けるので、**別の勘定にする**。
- 今の `disposeMesh` は L0 の `map` 1 枚だけを捨てる。写真モデルは本体と軽量版で別の画像なので両方を `dispose` し、`ImageBitmap` は `close()` する。
- 影の描画でもアルファ抜きが効くことを確認する。

**発光部の指定ができるまで手続き生成のままにする A の種（移行中の一時状態）**：光る種（`glow`・`emissive`・点滅）は `aGlow` が必要で、GLB には無い。`houraieso`・`demenigisu`・`hadakaiwashi`・`muneeso`・`hikarikinme`・`hikarikinme2`・`yokoeso`・`hounenneso`・`akame` の 9 種は、発光部の指定方法（§4.4 の `_GLOW`）を P3 で作ってから差し替える。B の `angler`・`fuusenunagi`・`mitsumatayariuo`・`darumazame` も同じ扱い。

### 4.4 B・C の動き（暫定）

B・C もアダプタ方式にする。今の手続き生成の体は頂点の重み `aBend`・`aFlap`・`aPulse`・`aGlow` と `def.swim`・`flap`・`pulse` で動いている。派生方式の GLB は、Blender 側で `_BEND`・`_FLAP`・`_PULSE`・`_GLOW` を書き出し、アダプタがそのまま対応するゲームの属性にする（型ごとの重みの付け方は、今の `models.ts` などの手続きの体を手本にする）。

- 半透明（クラゲ型など）は `alphaTest` でなく `def.mat.translucent` の半透明材質を使う。
- 色違いの個体（`instColors`）、虹色（`kushikurage`）、発光は今の材質の分岐を写真用の材質にも付ける。
- ハオリムシ（`kind: 'none'`）は `Creatures` でなく背景（`flora.ts` の熱水噴出孔の群生）が描いている。置き換えは背景側で行う。

---

## 5. 読み込み・メモリ・LOD・解放

### 5.1 読み込みの順番

- **同時 2 件**まで（**暫定**）。優先順：①ファインダーの対象の本体 ②近い種の軽量版 ③L0 に近づいた種の本体 ④先読み。
- **軽量版が先。** 本体は、その種の個体が L0 の距離の 2 倍以内に来たら取得する。届くまでは軽量版を L0 にも使う。
- **ゾーンの先読み**：潜水開始時に、そのダイブ地点のゾーンの種のうち ★1・★2 を、普通種から順に**軽量版だけ最大 5MB（約 28 種）**取得する（**暫定**）。reef は 223 種あり（うち A は 157）、全部の先読みはしない。暗転は読み込みのために延ばさない（最大でも 3 秒で打ち切る）。
- ゾーンを移ったら先読みの列を入れ替える。それ以外は近づいた時に取る（今の「描ける距離で作る」と同じ考え方）。
- GPU への転送は `renderer.initTexture` を使い 1 フレーム 1 枚まで。画像の展開は `ImageBitmap`。
- 取得したファイルは Cache Storage に `?v=` 付き URL で保存し、2 回目から通信しない。目録に無くなった版は消す。使えない環境では通常の HTTP キャッシュに任せる。

### 5.2 テクスチャメモリ予算

GPU 上の 1 枚（RGBA）：2048×1280 は約 10.5MB（パイプライン文書の「約 10MB」）、ミップマップ込みで約 14MB。写真はミップマップが無いとちらつくので付ける。

**スマホは読み込み時に縮小する**（本体 1024×640、軽量版 512×320。ファイルは 1 種類のまま）。

| | 本体の画像 | 軽量版の画像 | 写真テクスチャ上限 |
| --- | --- | --- | --- |
| スマホ | 1024×640（3.5MB）× 最大 16 種 ≒ 56MB | 512×320（0.9MB）× 最大 40 種 ≒ 35MB | **96MB** |
| PC | 2048×1280（14MB）× 最大 12 種 ≒ 168MB | 1024×640（3.5MB）× 最大 24 種 ≒ 84MB | **256MB** |

- 数値は**暫定**。軽量版の画像の実寸は未確認（目録に記録して計算に使う）。P2 の実機で確かめて直す。
- これは今の生き物の予算（描き込み 11MB＋アトラス 8MB）とは**別枠の追加**。
- 上限を超える種は手続き生成のまま（読み込まない）。
- 将来の圧縮（KTX2。道具は無料）は P7 で効果を見て判断する。

### 5.3 LOD 切替

画面上の大きさで切り替える今の方式をそのまま使う：L0（本体）≥120px、L1（軽量版）24〜120px、L2（カード。写真モデルから描く）<24px、余裕 15%。

距離の目安（縦持ち 844px・解像度 1.5 倍・縦の視野 74°。`lodFocal ≒ 840`）：L0 は `約 7 × 体長 × H` 以内、L2 は `約 35 × 体長 × H` より遠く。

| 例 | 体長 / H | 本体に切替 | カードに切替 |
| --- | --- | --- | --- |
| フウライチョウチョウウオ | 0.17m / 0.72 | 約 0.9m | 約 4.3m |
| マダイ | 0.5m / 0.35 | 約 1.2m | 約 6.1m |
| クロマグロ | 2m / 0.26 | 約 3.6m | 約 18m |

三角形の上限（**暫定**）：写真モデルの L0 は同時にスマホ 16 匹まで（約 8 万三角形。超えた分は近い順に残し、他は軽量版）。生き物全体でスマホ 15 万三角形を超えないことを P2 で確認する。群れの多い種は軽量版でも重くなる（662 × 150 匹 ≒ 10 万）ので、超える場合は写真モデルの種だけ L2 の境目を上げる（24 → 40px）。

### 5.4 解放

| 対象 | いつ捨てるか |
| --- | --- |
| 本体 | 10 秒以上 L0 で使わず、上限超過または 16 種超（遠い・古い順） |
| 軽量版 | 今の `KEEP` と同じ考え方：90 秒不在、または上限超過で 10 秒不在 |
| 潜水終了 | 本体はすべて捨てる。軽量版は残してよい（次の潜水の暗転中に整理） |
| WebGL コンテキスト喪失 | 全部捨てて、手続き生成から作り直す。そのセッションの上限を半分にする |

ファインダーの対象・同行・演出中の種は捨てない。

### 5.5 全体の容量

| 範囲 | ファイル容量（318＋176KB／種） |
| --- | --- |
| A 399 種 | 約 197MB |
| A＋B 482 種 | 約 238MB |
| **全 655 種** | **約 324MB**（B・C も魚と同じ大きさと仮定。未確認） |

パイプライン文書の「約 155MB」は本体だけ（488 × 318KB）の値で、軽量版を含まない。実際の 1 回の潜水で取るのは近づいた種の分だけ。

---

## 6. 変更するファイル（実装時の見取り図）

| ファイル | 内容 |
| --- | --- |
| 新 `src/life/photoModels.ts` | 別名表・除外表・読み込み列・変換・キャッシュ・予算の定数 `PHOTO_MODEL` |
| 新 `src/life/photoManifest.gen.ts`・`scripts/gen-photo-manifest.mjs` | 目録 |
| `creatures.ts` | `buildMesh`／`disposeMesh` に差し替え経路、材質の分岐、予算の勘定、warmup |
| `impostors.ts` | セル描画のアルファ抜き |
| `game/Game.ts`・設定画面 | 先読み、設定「写真風の魚」、診断表示 |
| `package.json`・`make-artifact.mjs` | §2.3 |
| ルート・`dive/` の `CLAUDE.md`、`README.md`、`DESIGN.md` | 「アセットは手続き生成」「生き物はすべて手続きの体」の記述を方針転換に合わせて直す（P1） |

---

## 7. 全種の確定リストと分類

### 7.1 数え方と結果（全 655 種が置き換え対象：確定）

`species.ts` が書き出す `SPECIES`（追加・上書き適用後の実体）を束ねて Node で読み、数えた。id は 655 件すべて一意。分類は `kind`・専用の体の指定（`shark`／`eel`／`odd`／`cet`／`pin`）・`FISH_GROUPS` を機械的に使い、少数の例外を手で指定した（全 id は付録）。

| 分類 | 種数 | 内訳 | 扱い |
| --- | ---: | --- | --- |
| **A1** 通常の魚 | 376 | `FISH_GROUPS` の大半 | 現行パイプラインで作る |
| **A2** 通常の魚（注意） | 23 | 長いひれ・吻、翼状の胸びれ、ひげ、平たい頭、球形、古代魚など | 同じ方法で作り、レンダリングで重点確認。破綻したら `PHOTO_DENY` |
| **B1** 扁平（ヒラメ・カレイ） | 2 | | 派生方式（上から見た画像で作り、寝かせる） |
| **B2** エイ | 8 | | 派生方式（上面の画像＋翼の羽ばたき） |
| **B3** 細長（ウツボ・アナゴ・リボン型ほか） | 15 | 専用の体 14＋チンアナゴ | 派生方式（帯状の `width` 0.22、`anguilliform`。チンアナゴは砂から出る姿勢） |
| **B4** 特殊な形 | 27 | フグ・ハリセンボン 11、ハコフグ型 3、タツノオトシゴ類 3、ヨウジ・ヤガラ・ヘコアユ 6、アンコウ 4 | 派生方式（球・箱は 2 方向の画像、タツノオトシゴ類は曲がった体、アンコウは上面も使う） |
| **B5** サメ・ギンザメ・ラブカ | 28 | 専用の体 26＋ネムリブカ・ラブカ | **置き換える（確定）**。水平のひれと頭の形は真横 1 枚から作れないので、上面の画像を足す派生方式（方式は暫定） |
| **B6** その他の特殊体形 | 3 | マゴチ、フウセンウナギ、ミツマタヤリウオ | 個別の派生方式 |
| **C** 魚以外 | 173 | 下の表 | **置き換える（確定）**。クラスごとに派生方式を設計・試作 |
| **合計** | **655** | A 399／B 83／C 173 | |

C の内訳：無脊椎・その他（`inv`。首長竜・オオサンショウウオを含む）66、ウミウシ型（`nudi`）27、甲殻類 27（`isopod` 18・`lobster` 9。三葉虫を含む）、クラゲ型（`jelly`）17、哺乳類 14、頭足類 14（イカ 7・タコ 5・メンダコ型 2）、ウミガメ 4、鳥 2、ウミヘビ 1、体の無いもの（ハオリムシ）1。
B・C が手続き生成で表示されるのは**移行中の一時状態**で、最終形ではない。ある型の試作が通らない時は、方式を変えて試し直す。

C のクラスごとの派生方式（**方式は暫定。どれも未試作**）。キットの構築は魚専用なので、C はそのまま流用できない。

**B・C の派生方式の詳細（画像の撮り方・体の作り方・テクスチャ・アダプタへの影響・試作第 1 号・着手順）は [`PHOTO-MODEL-BC-DERIVATION-DESIGN.md`](PHOTO-MODEL-BC-DERIVATION-DESIGN.md) を正とする。** 下の表はその概要で、§8 の P5・P6 の順序は同書 §7 が上書きする。

| クラス | 種数 | 作り方の案 | 動き |
| --- | ---: | --- | --- |
| 哺乳類 | 14 | 真横＋真上の画像（尾びれ・胸びれが水平） | 上下のうねり（今の `cetacean`・`pinniped`） |
| ウミガメ | 4 | 真上＋真横。甲羅・頭・4 本のひれを分けて作る | 前ひれの羽ばたき |
| 鳥（ペンギン） | 2 | 真横＋正面 | 今の動き＋翼 |
| ウミヘビ | 1 | B3 の細長い型を流用 | 体のうねり |
| 頭足類（イカ 7・タコ 5・メンダコ型 2） | 14 | 胴は画像から、腕は曲線に沿った管。イカはキットのイカ（CC0。GLB でなく three.js で形を作る方式。[配布元](https://cda-social.github.io/fish/gallery.html)）の流用も比べる | 拍動・ひれ波・腕のゆれ |
| 甲殻類 | 27 | 真上＋真横。胴と脚・はさみを分けて組む | 脚の小さな動き |
| クラゲ型 | 17 | 真横の画像を回転体にし、触手は帯。半透明・発光 | 傘の拍動 |
| ウミウシ型 | 27 | 真横＋真上。突起は別部品 | ゆっくりした波打ち |
| 無脊椎・その他（`inv`） | 66 | 形で分ける：放射（ヒトデ・ウニ）／筒（ナマコ）／殻（貝）／エビ型／固着／大型の個別（首長竜・アノマロカリス・オオサンショウウオなど） | 型ごと（固着は静止） |
| ハオリムシ | 1 | 管の群生 1 株を作り、背景側で差し替え | なし |

### 7.2 「488」の内訳

`kind: 'fish'` の 488 種 ＝ `FISH_GROUPS` の 21 グループ 399 ＋ サメの専用の体 26 ＋ 特別な形 27 ＋ ウツボ型 15 ＋ 鯨類 9 ＋ 鰭脚類など 5 ＋ グループ外 7。

- 分類で見ると A 399／B 72／C 17（哺乳類 14・ペンギン 2・エラブウミヘビ）。
- A の 399 は `FISH_GROUPS` の 399 と**同数だが同じ集合ではない**：マゴチ・フウセンウナギ・ミツマタヤリウオを B6 に出し、マンボウ・シーラカンス・ダンクルオステウス（グループ外）を A2 に入れた。
- 魚全体は 482 種（488 − 魚でない 17 ＋ `ray` 10 ＋ `gardenEel` 1）。`area-fish-list.mjs` と同じ定義。

### 7.3 台帳 365 との差

台帳は本リポジトリの外（`~/workspace/fish-factory/ledger.json`）にあり、中身は確認していない。次のように再現できた。

- `species*.ts` の本文から `id … name … sci: '文字列' … size` を正規表現で拾うと **366 件**。台帳の 365 との 1 件差は台帳を見ないと特定できない。
- 残り **289 種**は、`fx(…)`・`nf(…)` のように引数の並びで定義されていて、文字列の拾い出しにかからない。
- 366 件の内訳：A 202／B 50／C 114。**拾えていない 289 件の内訳：A 197／B 33／C 59。**

結論：**量産対象は全 655 種**（順番は A → B → C）。台帳は本文の拾い出しでなく `SPECIES` を実行して作り直し、`class` 欄（A1〜C）を持たせる。付録の `+` が拾えていない種。
参考：パイプライン文書の 365・488、`CLAUDE.md` の「600 種」は、現在の実数 655 とは異なる。

### 7.4 ゾーン別（種の定義上の `zone`）

| ゾーン | 全種 | A | B | C |
| --- | ---: | ---: | ---: | ---: |
| lagoon | 54 | 21 | 13 | 20 |
| estuary | 18 | 13 | 1 | 4 |
| river | 24 | 18 | 1 | 5 |
| reef | 223 | 157 | 17 | 49 |
| rocky | 100 | 59 | 11 | 30 |
| dropoff | 27 | 18 | 6 | 3 |
| offshore | 49 | 21 | 8 | 20 |
| kelp | 23 | 12 | 5 | 6 |
| cold | 49 | 31 | 3 | 15 |
| ruins | 10 | 10 | 0 | 0 |
| bluehole | 11 | 9 | 1 | 1 |
| cave | 13 | 10 | 1 | 2 |
| deep | 54 | 20 | 16 | 18 |

---

## 8. 段階移行

各フェーズは 1 つ以上の PR。次へ進む前に完了条件を満たす。本人決定により、**種ごとの目視では止めない**（まとめて後追い確認）。

| フェーズ | 内容 | 完了条件 | 検証方法 |
| --- | --- | --- | --- |
| **P0 形式の確定** | `fuurai` の試作 GLB 2 点を受け取り、軸・寸法・`_FIN`・`swim`・アルファ・画像寸法を実ファイルで確認。変換関数を単体で作る。台帳を作り直す | 変換後の吻端 z=+0.5・長さ 1・背が +Y。本書の §4.3 を実測に合わせて確定。台帳 655 行で A=399 | GLB の中身を読むスクリプトの出力。横・上・前の撮影 |
| **P1 基盤＋1 種** | 目録、読み込み、フォールバック、差し替え、材質、解放、設定、ビルド | `play.html` で `fuurai` が写真風で泳ぐ。ファイルを消す・壊す・オフにすると従来表示でエラーなし。アーティファクト版はモデルの取得 0 件 | `npm run artifact`。Playwright で静的配信して撮影と通信記録（200／404／オフ）。`fish-geometry-hash` と `probe-123-judge` が変更前に取った基準値と全一致 |
| **P2 試験 12 種と予算** | `fuurai`・`clownfish`・`chromis`・`kurosuzu`（黒い魚）・`tatejima`・`akahata`・`madai`・`nodoguro`・`maaji`・`sardine`（大群）・`kawahagi`・`tuna` | 12 種が表示・泳ぎ・L0/L1/L2 すべて破綻なし。上限超過で手続き生成に戻る。実機で 10 分潜って落ちない・体感の引っかかりが許容範囲 | `renderer.info`・自前の勘定で三角形とメモリを記録。潜り直し 20 回で解放漏れなし。**本人の実機確認**（ここで §2.4 と §5 の数値を判断） |
| **P3 reef・lagoon の A** | 21＋157 種。コンタクトシート。発光部の指定方法（`_GLOW`） | 対象ゾーンの A の 95% 以上が目録にあり、残りは理由を記録して P4 の終わりまでに解消。壊れたモデルは `PHOTO_DENY`（一時） | 目録の検査、全モデルの自動撮影（横）を一覧にして後追い確認。ゾーンを通して泳ぎ、通信量と最大メモリを記録 |
| **P4 残りの A** | rocky → cold → offshore・dropoff → river・estuary → kelp・deep・cave・ruins・bluehole | **A 399 種すべて**が目録にある（別名を含む）。サイト 1GB・`.git` の大きさを確認 | 同上。件数の突き合わせスクリプト |
| **P5 B の置き換え** | B3 → B5（サメ類）→ B4 → B1・B2 → B6 の順に、型ごとに 1 種で試作してから量産 | **B 83 種すべて**が新しいモデルに置き換わり、目録にある。試作が通らない型は方式を変えて試し直す（従来のままでは完了にしない） | 型ごとの前後比較画像、自動撮影の一覧、本人の後追い確認、件数の突き合わせ |
| **P6 C の置き換え** | §7.1 のクラスごとに派生方式を設計 → 1 種で試作 → 量産。ハオリムシは背景側 | **C 173 種すべて**が置き換わり、**全 655 種の置き換えが完了**。`PHOTO_DENY` が空 | 同上。付録の 655 id と目録（＋背景のハオリムシ）の突き合わせが過不足なし |
| **P7 仕上げと最適化** | KTX2、先読み・予算の調整、容量の整理 | 全 655 種を載せた状態で実機の計測が予算内。判断を本書に追記 | 実機の計測、全ゾーンを通す確認 |

## 9. 制約

- **無料のみ**：three.js 同梱の `GLTFLoader`、Blender、GitHub Pages。有料素材・有料 API・外部 CDN は使わない。画像生成はパイプライン文書の手段の範囲内。
- **スマホ最優先**：縮小テクスチャ、軽量版を先に、同時読み込み 2、上限超過は手続き生成、オフの設定。
- **`IMPROVEMENT_TRACKER.md`**：内容を削らない・要約しない。実装フェーズで状態を追記するだけ。本設計ではトラッカーを変更していない。
- 魚の写真を (123) P-6 で全廃した経緯があり、本件はその後の**方針転換**。過去の記録は書き換えず、現行ルールの文だけを直す。

## 10. リスク

| リスク | 対策 |
| --- | --- |
| 手続き生成の隣に写真風が並ぶ移行中の違和感 | ゾーン単位でまとめて増やす。設定でオフにできる |
| 写真の光の焼き込みと水中の光が重なって不自然 | P2 で `roughness`・`envMapIntensity`・明るさの係数を調整（`PHOTO_MODEL` の定数） |
| スマホのメモリ不足でタブが落ちる | §5.2 の上限、喪失時に半分、実機確認を P2 の完了条件にする |
| 腹が黒い・細い部分の欠落 | パイプラインの画像規格と目視。1 行で従来に戻せる |
| 生成画像の種の正確さ（色・模様） | コンタクトシートで学名と並べて確認 |
| リポジトリの肥大 | 合格分だけコミット。P4〜P6 の終わりに容量を確認（§2.5） |
| B・C の派生方式が作れない・時間がかかる | 型ごとに 1 種で試作してから量産。置き換わるまで手続き生成で遊べる状態を保つ |

## 11. 決定の一覧

### 確定（本人決定 2026-12-06）

1. 遊ぶ版は GitHub Pages 版。アーティファクト版は写真風モデルの対象外で、このゲームのアーティファクト版は今後更新しない（§2.4）。
2. 置き換え対象は全 655 種。
3. サメ類（B5）も C（魚以外 173 種）も新しいモデルで置き換える。手続き生成は移行中の一時状態（読み込み前と失敗時の表示には残す）。

### 暫定（違っていれば直してください）

4. サメ類は分類上 B のまま（置き換え方式が A と違うという意味。§7.1）。
5. B・C のクラスごとの派生方式と動きの付け方（§4.4・§7.1）。
6. 泳ぎの値はゲーム側が正で、GLB の `amp`・`env` は使わない（§4.3）。
7. 別名は `hikarikinme2` → `hikarikinme` だけ（§3.1）。
8. 予算：スマホ 96MB・PC 256MB、縮小寸法、同時 2 件、先読み 5MB、L0 16 匹（§5）。
9. ファイルと三角形の上限（§2.2）。
10. 光る A の 9 種は発光部の指定ができてから差し替える（§4.3）。

---

## 12. 確認できていないこと

- 試作 GLB の中身は 2026-12-06 に実ファイルで確認した（§4.3）。他の魚の出力が同じ形かは未確認。
- P1 の実装は、代わりの道具（`esbuild` と `racing/vendor` の three r170）でしか動かしていない。正規のビルド（three 0.184・vite・型チェック）と実機は未確認。
- 台帳 `ledger.json` は見ていない（§7.3）。
- B・C の派生方式はどれも試作していない。
- 本設計はコードを読んだ机上の設計で、ビルドも実機の計測もしていない（作業環境でパッケージを取得できなかった）。

---

## 付録：全 655 種の分類

`id 和名` の順。`+` は本文の拾い出し（§7.3 の 366 件）にかからない種。

### A1：通常の魚（376）

`clownfish` カクレクマノミ、`bluetang` ナンヨウハギ、`butterfly` トゲチョウチョウウオ、`parrotfish` ナンヨウブダイ、`chromis` デバスズメダイ、`knifejaw` イシダイ、`sardine` マイワシ、`tuna` クロマグロ、+`rurisuzu` ルリスズメダイ、`misuji` ミスジリュウキュウスズメダイ、`mitsuboshi` ミツボシクロスズメダイ、`sorasuzu` ソラスズメダイ、`nettaisuzu` ネッタイスズメダイ、`yosuji` フタスジリュウキュウスズメダイ、`hamakumanomi` ハマクマノミ、`kumanomi` クマノミ、`hanabirakuma` ハナビラクマノミ、`chouhan` チョウハン、`fuurai` フウライチョウチョウウオ、`chouchouuo` チョウチョウウオ、`fueyakko` フエヤッコダイ、`hatatatedai` ハタタテダイ、`tatejima` タテジマキンチャクダイ、`sazanamiyakko` サザナミヤッコ、`nishikiyakko` ニシキヤッコ、`ruriyakko` ルリヤッコ、`renten` レンテンヤッコ、`hirenaga` ヒレナガハギ、`kiirohagi` キイロハギ、`nijihagi` ニジハギ、`shimahagi` シマハギ、`tenguhagi` テングハギ、`hifukiaigo` ヒフキアイゴ、`honsomewake` ホンソメワケベラ、`yamabuki` ヤマブキベラ、`nishikibera` ニシキベラ、`kanmuri` カンムリベラ、`napoleon` メガネモチノウオ、`aobudai` アオブダイ、`irobudai` イロブダイ、`nijihata` ニジハタ、`barahata` バラハタ、`aonomehata` アオノメハタ、`megane-gonbe` メガネゴンベ、`hoshigonbe` ホシゴンベ、`yosujifuedai` ヨスジフエダイ、`nokogiridai` ノコギリダイ、`umeiromodoki` ウメイロモドキ、`issentakasago` イッセンタカサゴ、`asiakoshoudai` アジアコショウダイ、`akamatsukasa` アカマツカサ、`ittoudai` ウケグチイットウダイ、`kinsenishimochi` キンセンイシモチ、`sukashitenjiku` スカシテンジクダイ、`hatampo` ミナミハタンポ、`monngara` モンガラカワハギ、`gomamongara` ゴマモンガラ、`murasame` ムラサメモンガラ、`tengukawahagi` テングカワハギ、`onidaruma` オニダルマオコゼ、`amiaigo` アミアイゴ、`bora` ボラ、`okizayori` オキザヨリ、`ojisan` オジサン、`housuzi` ホウライヒメジ、`minamiakaeso` ミナミアカエソ、`ogurotoragisu` オグロトラギス、`hatatatehaze` ハタタテハゼ、`hanahaze` ハナハゼ、`yashahaze` ヤシャハゼ、`ira` イラ、`ishigakidai` イシガキダイ、`mejina` メジナ、`kagokakidai` カゴカキダイ、`nizadai` ニザダイ、`gonzui` ゴンズイ、`haokoze` ハオコゼ、`oyabicha` オヤビッチャ、`kawahagi` カワハギ、`isaki` イサキ、`takanohadai` タカノハダイ、`akahata` アカハタ、`kasago` カサゴ、`soushihagi` ソウシハギ、`yaeyamaginpo` ヤエヤマギンポ、`kingyohanadai` キンギョハナダイ、`hanagoi` ハナゴイ、`kasumiaji` カスミアジ、`gt` ロウニンアジ、`onikamasu` オニカマス、`mikazukitsubame` ナンヨウツバメウオ、`tsumuburi` ツムブリ、`shiira` シイラ、`katsuo` カツオ、`houraieso` ホウライエソ、`onikinme` オニキンメ、`demenigisu` デメニギス、`hadakaiwashi` ハダカイワシ、`sodara` ソコダラ、`akebono` アケボノチョウチョウウオ、`amimecho` アミメチョウチョウウオ、`kagamicho` カガミチョウチョウウオ、`hanagurocho` ハナグロチョウチョウウオ、`sudarecho` スダレチョウチョウウオ、`segurocho` セグロチョウチョウウオ、`tsukicho` ツキチョウチョウウオ、`mikadocho` ミカドチョウチョウウオ、`kurakakecho` クラカケチョウチョウウオ、`tsunohatatate` ツノハタタテダイ、`kinchakudai` キンチャクダイ、`shitenyakko` シテンヤッコ、`koganeyakko` ヘラルドコガネヤッコ、`montsukihagi` モンツキハギ、`sazanamihagi` サザナミハギ、`tengumodoki` テングハギモドキ、`namidakurohagi` ナミダクロハギ、`gomahagi` ゴマハギ、`sangoaigo` サンゴアイゴ、`kumadori` クマドリ、`tsumajiro` ツマジロモンガラ、`gitibera` ギチベラ、`hokutobera` セイテンベラ、`otomebera` オトメベラ、`kamasubera` カマスベラ、`akahimeji` アカヒメジ、`futasujihimeji` フタスジヒメジ、`hamafuefuki` ハマフエフキ、`ittenfuedai` イッテンフエダイ、`yokosimakurodai` ヨコシマクロダイ、`koroda` コロダイ、`musujikoshoudai` ムスジコショウダイ、`kinmemodoki` キンメモドキ、`rokusen` ロクセンスズメダイ、`kuroyurihaze` クロユリハゼ、`matsukasa` マツカサウオ、`madai` マダイ、`kurodai` クロダイ、`takabe` タカベ、`shirogisu` シロギス、`giganmeaji` ギンガメアジ、`maaji` マアジ、`buri` ブリ、`sawara` サワラ、`kinmedai` キンメダイ、`muneeso` ムネエソ、`mizuuo` ミズウオ、`nodoguro` アカムツ、`hiuchidai` オレンジラフィー、+`amamisuzu` アマミスズメダイ、+`kurosuzu` クロスズメダイ、+`kurosora` クロソラスズメダイ、+`shikokusuzu` シコクスズメダイ、+`nagasakisuzu` ナガサキスズメダイ、+`ishigakisuzu` イシガキスズメダイ、+`sedakasuzu` セダカスズメダイ、+`remonsuzu` レモンスズメダイ、+`akanehanagoi` アカネハナゴイ、+`sumirenaga` スミレナガハナダイ、+`kerama` ケラマハナダイ、+`takasago` タカサゴ、+`nisekurohoshi` ニセクロホシフエダイ、+`madaratarumi` マダラタルミ、+`akakamasu` アカカマス、+`ubemehamata` ムツ、+`mizorecho` ミゾレチョウチョウウオ、+`shichisencho` シチセンチョウチョウウオ、+`amicho` アミチョウチョウウオ、+`gomacho` ゴマチョウチョウウオ、+`ittencho` イッテンチョウチョウウオ、+`nisefuurai` ニセフウライチョウチョウウオ、+`onihatatate` オニハタタテダイ、+`minamihatatate` ミナミハタタテダイ、+`akakukuri` アカククリ、`tsubameuo` ツバメウオ、+`kitsunebera` キツネベラ、+`takibera` タキベラ、+`kyusen` キュウセン、+`hoshisasanoha` ホシササノハベラ、+`honbera` ホンベラ、+`kobudai` コブダイ、+`kugibera` クギベラ、+`shirotasuki` シロタスキベラ、+`obitensu` オビテンスモドキ、+`nisemochi` ニセモチノウオ、+`hohosuji` ホホスジモチノウオ、+`hibudai` ヒブダイ、+`hagebudai` ハゲブダイ、+`kanmonhata` カンモンハタ、+`yukatahata` ユカタハタ、+`sujiara` スジアラ、+`yamihata` ヤミハタ、+`mahata` マハタ、+`kue` クエ、+`onikasago` オニカサゴ、+`yomehimeji` ヨメヒメジ、+`marukuchi` マルクチヒメジ、+`okinahimeji` オキナヒメジ、+`himeji` ヒメジ、+`nejirinbou` ネジリンボウ、+`datehaze` ダテハゼ、+`yanodatehaze` ヤノダテハゼ、+`akahachihaze` アカハチハゼ、+`itohikihaze` イトヒキハゼ、+`kaeruuo` カエルウオ、+`futairo` フタイロカエルウオ、+`hikarikinme` ヒカリキンメダイ、+`teresu` テンス、+`kanpachi` カンパチ、+`isomaguro` イソマグロ、+`kihada` キハダ、+`mebachi` メバチ、+`katakuchi` カタクチイワシ、+`masaba` マサバ、+`hirenagakanpachi` ヒレナガカンパチ、+`yokoeso` ヨコエソ、+`shinkaikusauo` シンカイクサウオ、+`noro` ノロゲンゲ、+`ginmedai` ギンメダイ、+`medai` メダイ、+`mehikari` アオメエソ、+`kinmemodoki2` キンメモドキ（深場）、+`sarasagonbe` サラサゴンベ、+`isogonbe` イソゴンベ、+`kinchakuhagi` ミヤコテングハギ、+`nannyoukinme` ナンヨウキンメ、+`aobudai2` ナガブダイ、+`sujihagi` スジクロハギ、+`hanagonbe` ハナゴンベ、+`nijiginpo` オウゴンニジギンポ、+`sujiyakko` タテジマヤッコ、+`yuuzen` ユウゼン、+`renten2` ニシキヤッコ（幼魚）、+`kurohoshi` クロホシイシモチ、+`suzumedai` スズメダイ、+`nishikigoi` ネンブツダイ、+`akaei2` ホウセキキントキ、+`dekobugaraa` オハグロベラ、`kemushikajika` ケムシカジカ、`gisukajika` ギスカジカ、`hokke` ホッケ、`nishin` ニシン、`kurosoi` クロソイ、`usumebaru` ウスメバル、`ainame` アイナメ、`madara` マダラ、`kichiji` キチジ、`gindara` ギンダラ、`suketoudara` スケトウダラ、`shirozake` シロザケ、`karafutoshishamo` カラフトシシャモ、`hatahata` ハタハタ、`kusauo` クサウオ、`tokubire` トクビレ、`nijikajika` ニジカジカ、`muroranginpo` ムロランギンポ、`hikarikinme2` ヒカリキンメダイ、`tsumagurohatanpo` ツマグロハタンポ、`kasurihata` カスリハタ、`himefuedai` ヒメフエダイ、`kappore` カッポレ、`aochibiki` アオチビキ、`tengudai` テングダイ、`aobudai-sleep` ブダイ（寝袋）、`benitenjikudai` ベニテンジクダイ、`shimofuritanabata` シモフリタナバタウオ、`isokasago` イソカサゴ、`hotarujako` ホタルジャコ、`minamiisuzumi` ミナミイスズミ、`garibaldi` ガリバルディ、`sheephead` カリフォルニアシープヘッド、`kelpbass` ケルプバス、`giantkelpfish` ジャイアントケルプフィッシュ、`blacksmith` ブラックスミス、`opaleye` オパールアイ、`giantseabass` ジャイアントシーバス、+`aobasuzu` アオバスズメダイ、+`nezusuzu` ネズスズメダイ、+`shirikiruri` シリキルリスズメダイ、+`hirenagasuzu` ヒレナガスズメダイ、+`shimasuzu` シマスズメダイ、+`sejirokuma` セジロクマノミ、+`touaka` トウアカクマノミ、+`sumitsuki` スミツキトノサマダイ、+`misujicho` ミスジチョウチョウウオ、+`yarikatagi` ヤリカタギ、+`shirakodai` シラコダイ、+`murehatatate` ムレハタタテダイ、+`adeyakko` アデヤッコ、+`somewakeyakko` ソメワケヤッコ、+`nameyakko` ナメラヤッコ、+`senasuji` セナスジベラ、+`itohikibera` イトヒキベラ、+`kujakubera` クジャクベラ、+`akasasanoha` アカササノハベラ、+`budai` ブダイ、+`gomaaigo` ゴマアイゴ、+`aigo` アイゴ、+`akamongara` アカモンガラ、+`umazurahagi` ウマヅラハギ、+`amimehagi` アミメハギ、+`higehagi` ヒゲハギ、+`kokuhanara` コクハンアラ、+`azahata` アザハタ、+`yaitohata` ヤイトハタ、+`kudagonbe` クダゴンベ、+`bara-fuedai` バラフエダイ、+`manjuishimochi` マンジュウイシモチ、+`akebonohaze` アケボノハゼ、+`kobanzame` コバンザメ、+`ayameebisu` アヤメエビス、+`kurohoshimanjuu` クロホシマンジュウダイ、+`kotohiki` コトヒキ、+`oniokoze` オニオコゼ、+`umitanago` ウミタナゴ、+`suzuki` スズキ、+`dainangin` ダイナンギンポ、+`isoginpo` イソギンポ、+`hebiginpo` ヘビギンポ、+`mebaru` メバル、+`kasagoaka` ウッカリカサゴ、+`ishigakidai2` コショウダイ、+`kodai` ヘダイ、+`hoshikaiwari` ホシカイワリ、+`ikegatsuo` イケカツオ、+`hounenneso` ホウネンエソ、+`aburabouzu` アブラボウズ、+`ezomebaru` エゾメバル、+`komai` コマイ、+`kyuriuo` キュウリウオ、+`karafutomasu` カラフトマス、+`sakuramasu` サクラマス、+`kelprockfish` ケルプロックフィッシュ、+`halfmoon` ハーフムーン、+`senorita` セニョリータ、+`nagahanadai` ナガハナダイ、+`dokutsubeni` オキナワベニハゼ、+`kinchakudai2` タキゲンロクダイ、+`akahochibi` オオスジイシモチ、+`kobanaji` コバンアジ、+`daitoukaji` ヨコスジカジカ、+`ginzake` ギンザケ、+`ookamiuo2` ムスジガジ、+`blueholeanthias` フタイロハナゴイ、+`kelpgreenling` ペインテッドグリーンリング、+`kelpsurfperch` ブラックパーチ、+`shiira2` ツバメコノシロ、+`rockyfilefish` ヨソギ、+`kumasasa` クマササハナムロ、+`yaitobera` ヤイトベラ、+`akame` アカメ、+`mahaze` マハゼ、+`tobihaze` トビハゼ、+`teppouuo` テッポウウオ、+`gomafuedai` ゴマフエダイ、+`minamikurodai` ミナミクロダイ、+`shimaisaki` シマイサキ、+`hiiragi` ヒイラギ、+`sappa` サッパ、+`konoshiro` コノシロ、+`himetsubameuo` ヒメツバメウオ、+`koi` コイ、+`gengorobuna` ゲンゴロウブナ、+`nigoi` ニゴイ、+`dojou` ドジョウ、+`nipponbaratanago` ニッポンバラタナゴ、+`medaka` メダカ、+`ayu` アユ、+`oikawa` オイカワ、+`ugui` ウグイ、+`kawamutsu` カワムツ、+`kamatsuka` カマツカ、+`kawayoshinobori` カワヨシノボリ、+`yamame` ヤマメ、+`iwana` イワナ、+`aburahaya` アブラハヤ、+`kajika` カジカ

### A2：通常の魚（注意）（23）

`moorishidol` ツノダシ、`lionfish` ハナミノカサゴ、`kirinmino` キリンミノ、`basyou` バショウカジキ、`manbou` マンボウ、`tobiuo` トビウオ、`nagazueeso` ナガヅエエソ、`nisikiteguri` ニシキテグリ、`kimiokoze` キミオコゼ、`minokasago` ミノカサゴ、`houbou` ホウボウ、`dangouo` ダンゴウオ、`fuusenuo` フウセンウオ、`hoteiuo` ホテイウオ、`coelacanth` シーラカンス、`dunkleosteus` ダンクルオステウス、+`nezumigochi` ネズミゴチ、+`makajiki` マカジキ、+`kuromaguro2` ナメダンゴ、+`offshoreflying` ハマトビウオ、+`reefdragonet` コウワンテグリ、+`namazu` ナマズ、+`gigi` ギギ

### B1：扁平（2）

`flounder` ヒラメ、`magarei` マガレイ

### B2：エイ（8）

`stingray` アカエイ、`manta` オニイトマキエイ、`yakkoei` ヤッコエイ、`madaratobiei` マダラトビエイ、`gangiei` ガンギエイ、+`madaraei` マダラエイ、+`ushibanatobiei` ウシバナトビエイ、+`batray` コウモリエイ

### B3：細長（15）

`gardeneel` チンアナゴ、`moray` ドクウツボ、`oarfish` リュウグウノツカイ、`hanabirautsubo` ハナビラウツボ、`torautsubo` トラウツボ、`utsubo` ウツボ、+`hanahige` ハナヒゲウツボ、+`zebrautsubo` ゼブラウツボ、+`sakegashira` サケガシラ、`ookamiuo` オオカミウオ、+`akanamada` アカナマダ、+`wolfeel` ウルフイール、+`maanago` アナゴ、+`unagi` ウナギ、+`nutaunagi` ヌタウナギ

### B4：特殊な形（27）

`boxfish` ミナミハコフグ、`angler` チョウチンアンコウ、`harisenbon` ハリセンボン、`kokutenfugu` コクテンフグ、`shimakinchaku` シマキンチャクフグ、`herayagara` ヘラヤガラ、`kitamakura` キタマクラ、`kurohako` クロハコフグ、`sazanamifugu` サザナミフグ、`ishigakifugu` イシガキフグ、`konguoufugu` コンゴウフグ、`anko` アンコウ、+`kaeruanko` オオモンカエルアンコウ、+`hekoayu` ヘコアユ、`pacificseahorse` ヒポカンパス・インゲンス、+`moyoufugu` モヨウフグ、+`hitozurahari` ヒトヅラハリセンボン、+`aoyagara` アオヤガラ、+`tatsunootoshigo` タツノオトシゴ、+`hanatatsu` ハナタツ、+`youjiuo` ヨウジウオ、+`kurogutsu` クロアンコウ、+`lagoonpipefish` オイランヨウジ、+`ishiyouji` イシヨウジ、`torafugu` トラフグ、`higanfugu` ヒガンフグ、`kusafugu` クサフグ

### B5：サメ・ギンザメ・ラブカ（28）

`whitetip` ネムリブカ、`whaleshark` ジンベエザメ、`hammerhead` アカシュモクザメ、`ootenjiku` オオテンジクザメ、`yogore` ヨゴレ、`silvertip` ツマジロ、`mitsukurizame` ミツクリザメ、`rabuka` ラブカ、`ginzame` ギンザメ、`oose` オオセ、`tsumaguro` ツマグロ、`torafuzame` トラフザメ、`nitari` ニタリ、`ubazame` ウバザメ、`yoroizame` ヨロイザメ、+`dochizame` ドチザメ、+`nekozame` ネコザメ、+`itachizame` イタチザメ、+`aozame` アオザメ、+`shirowani` シロワニ、`megalodon` メガロドン、`oomejirozame` オオメジロザメ、`leopardshark` ヒョウモンザメ、+`yoshikiri` ヨシキリザメ、+`kagurazame` カグラザメ、+`ondenzame` オンデンザメ、+`darumazame` ダルマザメ、+`hornshark` ホーンシャーク

### B6：その他の特殊体形（3）

`fuusenunagi` フウセンウナギ、`magochi` マゴチ、+`mitsumatayariuo` ミツマタヤリウオ

### C：無脊椎・その他（66）

`kuronamako` クロナマコ、`aohitode` アオヒトデ、`manjuhitode` マンジュウヒトデ、`komonyadokari` コモンヤドカリ、`shiranami` シラナミ、`ibarakanzashi` イバラカンザシ、`umishida` ニッポンウミシダ、`onihitode` オニヒトデ、`gangaze` ガンガゼ、`otohimeebi` オトヒメエビ、`murasakiuni` ムラサキウニ、`itomakihitode` イトマキヒトデ、`kushikurage` ウリクラゲ、`hikaribo` ヒカリボヤ、`umiyuri` トリノアシ、`ooguchiboya` オオグチボヤ、`shirouri` シロウリガイ、`yumenamako` ユメナマコ、`tezurumozuru` テヅルモヅル、`yatsudehitode` ヤツデヒトデ、`togemomiji` トゲモミジガイ、`mahitode` マヒトデ、`akahitode` アカヒトデ、`kumohitode` ニッポンクモヒトデ、`nisekuronamako` ニセクロナマコ、`baikanamako` バイカナマコ、`manamako` マナマコ、`ooikari` オオイカリナマコ、`isoginchakumoebi` イソギンチャクモエビ、`kotobukiebi` コトブキテッポウエビ、`kitamurasakiuni` キタムラサキウニ、`kihitode` キヒトデ、`botanebi` トヤマエビ、`futabasuzukiryu` フタバスズキリュウ、`ammonite` アンモナイト、`anomalocaris` アノマロカリス、`hokkokuakaebi` ホッコクアカエビ、`akashimashirahige` アカシマシラヒゲエビ、`oumugai` オウムガイ、`purpleurchin` パープルウニ、`batstar` バットスター、`kelpshrimp` ケルプシュリンプ、+`jyuzuberi` ジュズベリヒトデ、+`rappauni` ラッパウニ、+`paipuuni` パイプウニ、+`bafununi` バフンウニ、+`janome` ジャノメナマコ、+`torafu` トラフナマコ、+`himeshako` ヒメシャコガイ、+`kuroawabi` クロアワビ、+`horagai` ホラガイ、+`hoshidakara` ホシダカラ、+`sazae` サザエ、+`umiusagi` ウミウサギガイ、+`keyari` ケヤリムシ、+`teppouebi` テッポウエビ、+`monhanashako` モンハナシャコ、+`akaumi` コブヒトデ、+`sarasaebi` サラサエビ、+`kakurekumanomiebi` アカホシカクレエビ、+`shiomaneki` シオマネキ、+`yamatoshijimi` ヤマトシジミ、+`magaki` マガキ、+`dobugai` ドブガイ、+`oosanshouuo` オオサンショウウオ、`honekuihanamushi` ホネクイハナムシ

### C：ウミウシ型（27）

`nudibranch` アオウミウシ、`senjunamako` センジュナマコ、`mikadoumiushi` ミカドウミウシ、`amefurashi` アメフラシ、`shiroumiushi` シロウミウシ、`koiboumiushi` コイボウミウシ、`mizoreumiushi` ミゾレウミウシ、`zougeiro` ゾウゲイロウミウシ、`kurosujiryugu` クロスジリュウグウウミウシ、`aoumiushi2` シロタエイロウミウシ、`mushiumiushi` キヌハダウミウシ、`sakuraumiushi` サクラミノウミウシ、`umiushi-ao2` アオウミウシ（青型）、+`mukademino` ムカデミノウミウシ、+`udefuritsuno` ウデフリツノザヤウミウシ、+`kiiroumiushi` キイロウミウシ、+`nishikiumiushi` ニシキウミウシ、+`meribeumiushi` メリベウミウシ、+`fujitaumiushi` フジタウミウシ、+`otomeumiushi` オトメウミウシ、+`komonumiushi` コモンウミウシ、+`tsunozaya` ツノザヤウミウシ、+`sakuraumiushi2` エムラミノウミウシ、+`kurumi` コノハミドリガイ、+`yamatoumiushi` ヤマトウミウシ、+`hanagasaumiushi` イボウミウシ、+`sarasaumiushi` サラサウミウシ

### C：甲殻類（isopod）（18）

`isopod` ダイオウグソクムシ、`goemonkoshiori` ゴエモンコシオリエビ、`semiebi` セミエビ、`karappa` メガネカラッパ、`tarabagani` タラバガニ、`sanyouchu` 三葉虫、`kegani` ケガニ、`mukadeebi` ムカデエビ、`kelpcrab` ケルプクラブ、+`gazami` ガザミ、+`ishigani` イシガニ、+`takaashigani` タカアシガニ、+`sangogani` サンゴガニ、+`kurenai` カイカムリ、+`yahazu` ソメンヤドカリ、+`nokogirigazami` ノコギリガザミ、+`mokuzugani` モクズガニ、+`sawagani` サワガニ

### C：甲殻類（lobster）（9）

`lobster` イセエビ、`nishikiebi` ニシキエビ、`zouriebi` ゾウリエビ、`goshikiebi` ゴシキエビ、`uchiwaebi` ウチワエビ、`mizuhikigani` ミズヒキガニ、`odorikakureebi` オドリカクレエビ、`calspinylobster` カリフォルニアイセエビ、+`minamitenagaebi` ミナミテナガエビ

### C：クラゲ型（17）

`moonjelly` ミズクラゲ、`atolla` ムラサキカムリクラゲ、`katsuonoeboshi` カツオノエボシ、`akakurage` アカクラゲ、`habukurage` ハブクラゲ、`ginkakurage` ギンカクラゲ、`takokurage` タコクラゲ、`sakasakurage` サカサクラゲ、`owankurage` オワンクラゲ、`yureikurage` ユウレイクラゲ、`katsuonokanmuri` カツオノカンムリ、`clione` クリオネ、`umihotaru` ウミホタル、+`hanagasa` ハナガサクラゲ、+`andonkurage` アンドンクラゲ、+`aominoumiushi` アオミノウミウシ、+`kurageda` ギヤマンクラゲ

### C：哺乳類（14）

`dolphin` ミナミハンドウイルカ、`humpback` ザトウクジラ、`jugon` ジュゴン、`shachi` シャチ、`makkou` マッコウクジラ、`todo` トド、`gomafuazarashi` ゴマフアザラシ、`kitaottosei` キタオットセイ、`rakko` ラッコ、`calsealion` カリフォルニアアシカ、+`hashinaga` ハシナガイルカ、+`hanagondou` ハナゴンドウ、+`minkukujira` ミンククジラ、+`shironagasu` シロナガスクジラ

### C：イカ（7）

`giantsquid` ダイオウイカ、`kouika` コブシメ、`aoriika` アオリイカ、`hanaika` ハナイカ、`himeika` ヒメイカ、+`hotaruika` ホタルイカ、+`sodeika` ソデイカ

### C：タコ（5）

`octopus` マダコ、`wamondako` ワモンダコ、`hyoumondako` ヒョウモンダコ、`mizudako` ミズダコ、+`mimicoctopus` ミミックオクトパス

### C：メンダコ型（2）

`dumbo` メンダコ、`koumoridako` コウモリダコ

### C：ウミガメ（4）

`turtle` アオウミガメ、`akaumigame` アカウミガメ、`taimai` タイマイ、+`osagame` オサガメ

### C：鳥（2）

`kouteipengin` コウテイペンギン、`iwatobipengin` イワトビペンギン

### C：ウミヘビ（1）

`erabuumihebi` エラブウミヘビ

### C：体なし（1）

`tubeworm` ハオリムシ
