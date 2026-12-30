# 正投影イラストの再レビュー rereview-d（12種）

- 素材: `code-rereview-d.zip`（修正前・修正版の組と manifest.json）。12種・13組（マダラエイは上面と側面）をすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけで、**和名と学名は入っていない**。過去のレビューと `factory/data/target-reconcile.json` から取った。マダラエイの和名と学名の対応は、台帳の注記で未照合とされている。
- 基準: 各種の直近の指摘（[rereview-b.md](rereview-b.md)、[rereview-c.md](rereview-c.md)）。旧版はその時点の修正版にあたる。
- 指摘が残っている、または新しいズレや加工跡があるものを要修正にした。任意の手直しだけなら合格。
- 比率と明るさは画像の画素の簡易計測と目測で、目安。

## 写真の情報源と限界

- **情報源は iNaturalist だけ**（API で観察を取得し、写真をファイルとして開いた）。今回 Wikimedia Commons などは使っていない。
- 取得できたのはオープンライセンスの写真だけ（`static.inaturalist.org` の写真は通信制限で取得できない）。1種につき最大24枚、投稿者1人あたり2枚まで。一部は研究用グレードでない。
- 下の「比較した写真」は、そのうち判定の根拠にしたもの。
- **判定が弱い種: クジャクベラ、ハゲブダイ（雌の写真）、ハコフグ**（理由は各項目）。

## 結果

**合格4種、要修正8種。** カガミチョウチョウウオとオビテンスモドキは修正版が大きく悪化しており、旧版から作り直してほしい。

| No. | ID | 和名 | 学名 | 判定 | 悪化 |
| --- | --- | --- | --- | --- | --- |
| 01 | madaraei | マダラエイ | *Taeniurops meyeni* | 要修正（中） | あり（小） |
| 02 | hoshigonbe | ホシゴンベ | *Paracirrhites forsteri* | 要修正（小） | なし |
| 03 | kagamicho | カガミチョウチョウウオ | *Chaetodon argentatus* | 要修正（中） | **あり（大）** |
| 04 | obitensu | オビテンスモドキ | *Novaculichthys taeniourus* | 要修正（中） | **あり（大）** |
| 05 | yashabera | ヤシャベラ | *Cheilinus fasciatus* | 合格 | なし |
| 06 | hagebudai | ハゲブダイ（雌） | *Chlorurus sordidus* | 合格 | なし |
| 07 | montsukihagi | モンツキハギ | *Acanthurus olivaceus* | 要修正（小） | あり（小） |
| 08 | nisikiteguri | ニシキテグリ | *Synchiropus splendidus* | 要修正（小） | なし |
| 09 | hakofugu | ハコフグ | *Ostracion immaculatum* | 合格 | なし |
| 10 | odorihaze | オドリハゼ | *Lotilia klausewitzi* | 要修正（小〜中） | あり（小） |
| 11 | kinsenhaze | キンセンハゼ | *Koumansetta hectori* | 要修正（小〜中） | あり（小） |
| 12 | kujakubera | クジャクベラ | *Paracheilinus carpenteri* | 合格 | なし |

## 01 madaraei（マダラエイ / *Taeniurops meyeni*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/349732141)、[2](https://www.inaturalist.org/observations/71374659)、[3](https://www.inaturalist.org/observations/241087523)
- 解消した点:
  1. 側面図の円盤後端の垂直な段差が消え、背の線がなめらかに尾へつながった。
  2. 上面図の明るい灰色の太い帯は、目立たなくなった。
- 悪化した点:
  1. 側面図の背の後ろ寄りに、**後ろ向きにとがった小さな突起**（鳥のくちばし状の切れ込み）が新しく出た。実物の円盤の背に、こうした突起は見当たらない。
- 残っている修正点:
  1. 上面図の尾の付け根に、まだ**四角い貼り合わせ跡**がある（水平の灰色の細い帯、段の付いた暗い溝）。尾の地色と斑点で塗り直す。
  2. 側面図の新しい突起を消し、背の線を一続きの曲線にする。
  3. 上面図の毒棘が棘に見えない。尾の付け根より少し後ろに、尾に沿う暗色の細い針を1本置く（側面図の細いぎざぎざの線は棘として読める）。

## 02 hoshigonbe（ホシゴンベ / *Paracirrhites forsteri*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/14104342)、[2](https://www.inaturalist.org/observations/421121066)、[3](https://www.inaturalist.org/observations/334843547)
- 解消した点:
  - なし。
- 悪化した点: なし。
- 残っている修正点:
  1. **前回の指摘が反映されていない。** 胸ビレの条の波打ちと、背ビレの棘の軽いゆがみが、旧版と同じまま残る。条と棘をまっすぐにする。
- 補足: 旧版との画素差は全体の約1.4%で、目・頭の斑点・ヒレの縁にわずかな差があるだけ。体高や輪郭は同じ（計測値も同じ）。修正版の取り違えがないか確認してほしい。

## 03 kagamicho（カガミチョウチョウウオ / *Chaetodon argentatus*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/52531406)、[2](https://www.inaturalist.org/observations/52531334)、[3](https://www.inaturalist.org/observations/319106257)
- 解消した点:
  1. 中央の帯の下側の薄い尾が、一部で薄くなった（下の悪化と引き換え）。
- 悪化した点:
  1. 中央の帯の下に**四角い範囲の消し跡**ができた。ざらざらの白い点と縦の継ぎ目があり、拡大しなくても汚れに見える。
  2. うなじの帯の後ろの縁から背ビレの付け根にかけて、**にじんだ加工跡**（うろこの網目が崩れている）が出た。帯の縁もがたついている。
- 残っている修正点:
  1. 修正版は使わず、**旧版から作り直す**。
  2. うなじの帯を、うろこの網目を保ったまま、はっきり分かるくらい太くする（今回もほぼ太くなっていない）。
  3. 中央の帯は体の3分の2ほどの高さで終わらせ、その下は周りと同じ網目にする（消し残りの灰色の尾が腹の近くに残る）。

## 04 obitensu（オビテンスモドキ / *Novaculichthys taeniourus*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/17879236)、[2](https://www.inaturalist.org/observations/2680824)、[3](https://www.inaturalist.org/observations/121041343)
- 解消した点:
  1. 目の周りの線が短くなり、胴のうろこまで伸びる線が無くなった。
- 悪化した点:
  1. 目の後ろ上の胴に、**白っぽくぼけた四角い塊**がある。水玉がつぶれ、はっきりした加工跡。
  2. 頭の背側の輪郭がぼやけ、背景がにじんでいる（目の上あたり）。
  3. 消した線の跡が、淡い筋として頬と後頭部に残る。目の下の縁もぼやけた。
- 残っている修正点:
  1. 修正版は使わず、**旧版から作り直す**。
  2. 線は4〜5本にする（今は7本ほど）。えら蓋の内側で先細りに終わらせ、目の縁から生えるようにつなぐ。

## 05 yashabera（ヤシャベラ / *Cheilinus fasciatus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/200179703)、[2](https://www.inaturalist.org/observations/179225249)、[3](https://www.inaturalist.org/observations/106443919)
- 解消した点:
  1. 体高が約1.13〜1.15倍になった（画素計測。胴の縦幅÷全長が約0.30→0.35、ヒレの付け根を含む値）。指摘の約1.15倍にほぼ届いた。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 胴と一緒に頭と目もわずかに縦に伸びている。気になる程度ではない。

## 06 hagebudai（ハゲブダイ（雌） / *Chlorurus sordidus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/244487067)、[2](https://www.inaturalist.org/observations/419247041)、[3](https://www.inaturalist.org/observations/39581600)
- 解消した点:
  1. 体側の白点が上下2列に間隔をそろえて並び、固まりが無くなった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 同じ大きさの丸が等間隔に並び、やや判で押したように見える。大きさと明るさを少しばらつかせるとよい。
- **写真が少なく判定は弱い。** 取得した24枚の大半は雄の色で、白点のある雌・若い個体は3枚ほど。写真には近縁の *C. spilurus* が含まれる可能性もある。

## 07 montsukihagi（モンツキハギ / *Acanthurus olivaceus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/201014972)、[2](https://www.inaturalist.org/observations/63422639)、[3](https://www.inaturalist.org/observations/211992899)
- 解消した点:
  1. 尾ビレの上下の葉が暗くなった。白い弧は残っている。
- 悪化した点:
  1. 尾ビレ全体の外側に、**黒くぼけた縁取り**が付いた。切り抜いて貼ったように見える。
- 残っている修正点:
  1. 黒い縁取りを消し、輪郭を旧版のように細くはっきりさせる。
  2. 尾ビレの中ほどがまだ明るい（画素の明るさは胴の後半が約40、尾の中ほどが約83。旧版は約102）。付け根の黄褐色の部分も含め、後半身と同じ暗さへなじませる。

## 08 nisikiteguri（ニシキテグリ / *Synchiropus splendidus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/45539171)、[2](https://www.inaturalist.org/observations/306194501)、[3](https://www.inaturalist.org/observations/20751199)
- 解消した点:
  1. 第2背ビレが体の中ほどから始まる長さになった。
  2. 手前に低い第1背ビレが足された。
- 悪化した点: なし。
- 残っている修正点:
  1. 第2背ビレの前半で、胴の太い青緑の線がそのままヒレへ続いている（前回の指摘2が未反映）。付け根で線を切り、ヒレの中は細い線と丸い青斑にする。
- 補足: 小さな指摘で、付け根の折れ目は見えるため、現状のまま採用する判断もできる。

## 09 hakofugu（ハコフグ / *Ostracion immaculatum*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/392139890)、[2](https://www.inaturalist.org/observations/167479681)、[3](https://www.inaturalist.org/observations/248491012)
- 解消した点:
  1. 体高が旧版の約1.24倍になった（画素計測）。前回8%低くなった分を差し引くと、元の版の約1.14倍で、指摘の1〜2割増に収まる。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 背の稜は丸いまま。もう少し角ばらせると箱形らしくなる。地色を濃くして青点を目立たせるのも任意。
- **写真の判定は弱め。** 投稿写真には幼魚・遠景が多く、他のハコフグ類の誤同定らしいものも混じる。

## 10 odorihaze（オドリハゼ / *Lotilia klausewitzi*）

**判定: 要修正（小〜中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/405564251)、[2](https://www.inaturalist.org/observations/3177663)、[3](https://www.inaturalist.org/observations/10737662)
- 解消した点:
  1. 第1背ビレの薄い灰色の角丸の跡が消え、上寄りの中央に暗い斑が入った。
- 悪化した点:
  1. 胸ビレの付け根に大きな黒点が2つ足され、白斑や胴に重なって貼ったように見える。
- 残っている修正点:
  1. 第1背ビレの斑が、ぼんやりした灰褐色の染みに見える。写真1のように、**中心が暗く橙褐色で、周りを白い輪で囲んだ丸い斑**にする。
  2. 胸ビレが大きくなっていない。扇形に大きく広げ、黒斑は外縁寄りに不ぞろいに並べる。付け根の2点は消す。

## 11 kinsenhaze（キンセンハゼ / *Koumansetta hectori*）

**判定: 要修正（小〜中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/253032112)、[2](https://www.inaturalist.org/observations/363336885)、[3](https://www.inaturalist.org/observations/256103517)
- 解消した点:
  1. 尾の付け根の大きな白輪つきの丸が、上の縁寄りの小さな黒斑になった。
  2. 第1背ビレに尖った先が戻った。
- 悪化した点:
  1. 第1背ビレの先が、**不透明な橙黄色の角**を後から乗せたように見える。膜や条とつながらず、縁が硬い。
- 残っている修正点:
  1. 前の棘は膜の続きとして細く伸ばし、先を後ろへ流す。黄色い縁に橙の短い斑を入れ、半透明にする。
  2. 尾ビレの付け根の白い弧状の筋と、手前下側の赤褐色が入っていない（前回の指摘3が未反映）。
- 任意（前回から）: 第2背ビレの眼状斑を付け根の近くへ下げる。

## 12 kujakubera（クジャクベラ / *Paracheilinus carpenteri*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/148906088)、[2](https://www.inaturalist.org/observations/13184293)、[3](https://www.inaturalist.org/observations/386751868)
- 解消した点:
  1. 体と尾を横切る長い条が無くなり、4本の糸がヒレの条の先から後ろ上へ流れるようになった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 写真1枚目では糸がもう少し前寄りから立つ。
- **写真が少なく判定は弱い。** 取得できたのは13枚で、多くは雌・若い個体。糸を持つ雄らしいものは3枚だけで、別の種の可能性も残る。
