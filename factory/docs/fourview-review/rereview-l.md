# 正投影イラストの再レビュー rereview-l（batch-14 の修正版11種）

- 素材: `code-rereview-l.zip`（修正前・修正版の組と manifest.json）。11組はすべて開いて確認し、気になる所は原寸で切り出して見た。
- manifest.json にあるのは番号・種ID・ファイル名だけなので、和名は [batch-14.md](batch-14.md)、学名は台帳（`factory/data/target-reconcile.json`）から引いた。
- 基準: [batch-14.md](batch-14.md) の指摘。指摘が残っている、または新しいズレや加工跡があるものを要修正にした。任意の手直しだけなら合格。
- 実物写真: iNaturalist の観察をダウンロードして目視した（撮影者が重ならないように1種最大16枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は今回の種ごとの通し番号（batch-14 の番号とは別）。
- **写真の情報源は iNaturalist だけ。** GBIF にある博物館などの写真はこの環境のネットワーク設定で取得できず、ウィキメディア・コモンズは回数制限（HTTP 429）だった。文献での裏付けはしていない。
- 大きさや位置は画像上の目測で、目安。

## 写真が少なく判定が弱い種

- **マナガツオ**: iNaturalist の観察は2件だけ（どちらも未確定の needs_id）で、体形が分かる横向きは1枚。マナガツオ属の共通の特徴は、属のほかの種の写真も参考にした。batch-14 で使った GBIF の標本写真は今回は見られていない。
- **キツネダイ**: 4件だけ（水揚げ・保冷箱が2件、水槽が2件）。水中の野生写真は無い。
- **クサビフグ**: 16件あるが、漂着・水揚げの写真だけで水中写真は無い。
- **イトヒキアジ**: 16件のうち成魚は3件ほどで、ほかは幼魚。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | itohikiaji | イトヒキアジ | 要修正（小） | なし |
| 02 | yokoshimatamagashira | ヨコシマタマガシラ | 要修正（小） | **あり**（白い横帯が定規で引いたように見える） |
| 03 | itoyoridai | イトヨリダイ | 要修正（小） | 軽微（足した線と斑が描き足しに見える） |
| 04 | remonchouchouuo | レモンチョウチョウウオ | 合格 | なし |
| 05 | minamigonbe | ミナミゴンベ | 要修正（小） | 軽微（胸ビレの軟条が触手状） |
| 06 | miyakokisensuzu-juv | ミヤコキセンスズメダイ（幼魚） | 要修正（中） | **あり**（青帯がべた塗りで質感が消えた） |
| 07 | hiodoshibera | ヒオドシベラ | 要修正（中） | **あり**（実物と違う黒線が体を横切る） |
| 08 | kitsunedai | キツネダイ | 合格 | ごく軽微（尾の付け根の赤斑が褐色に変わった） |
| 09 | sedakaginpo | セダカギンポ | 合格 | なし |
| 10 | managatsuo | マナガツオ | 要修正（中） | **あり**（ヒレの縁がのこぎり状） |
| 11 | kusabifugu | クサビフグ | **要修正（大）** | **あり（大きく悪化）** |

合格3（04、08、09）、要修正8。

## 01 itohikiaji（イトヒキアジ / *Alectis ciliaris*）

**判定: 要修正（小）**

- 比較した写真: [5](https://www.inaturalist.org/observations/37888959)、[7](https://www.inaturalist.org/observations/97465962)、[15](https://www.inaturalist.org/observations/147056853)
- 解消した点: 浮いていた長い針のような線の大部分が消えた。
- 残っている点: 背ビレ前端の切れ込みに、線の根元が短い黒い棒（先に点）として突き出たまま残っている（原寸で横 1500〜1620、縦 290〜310 px 付近）。
- 悪化した点: なし。
- 修正点: 残った棒と点を消し、背ビレの後ろ側の輪郭を滑らかにする。

## 02 yokoshimatamagashira（ヨコシマタマガシラ / *Scolopsis lineata*）

**判定: 要修正（小）**（batch-14 の「大」から改善）

- 比較した写真: [1](https://www.inaturalist.org/observations/142885008)、[12](https://www.inaturalist.org/observations/256749467)、[14](https://www.inaturalist.org/observations/258443861)、[15](https://www.inaturalist.org/observations/258436673)
- 解消した点: 背の暗色帯が白い切れ目で四角い斑に分かれ、黄色がかなり弱まり、目が小さくなって、成魚に近づいた。
- 残っている点:
  - 白い切れ目が、細くまっすぐで等間隔の4本になっていて、格子を重ねたように見える。実物（写真1・14）は切れ目がもっと広く、斑の大きさと間隔にむらがある。
  - 斑を上下に分ける横の白い線が、淡い黄緑の筋が薄く残るだけで弱い（写真12・14 では白〜青白の線がはっきり通る）。
- 悪化した点: **あり。** 白い横帯の縁が直線的で、旧版には無かった描き足しの跡に見える。
- 修正点:
  1. 白い切れ目を2〜3本に減らして太くし、間隔と形にむらを入れ、縁を鱗に沿って少しぎざつかせる。
  2. 斑の列の中ほどに、白い横線を1本通す。

## 03 itoyoridai（イトヨリダイ / *Nemipterus virgatus*）

**判定: 要修正（小）**

- 比較した写真: [2](https://www.inaturalist.org/observations/347977227)、[5](https://www.inaturalist.org/observations/256498493)、[11](https://www.inaturalist.org/observations/217670114)、[15](https://www.inaturalist.org/observations/294663011)
- 解消した点: 臀ビレの黄色い線、吻の黄色い線、側線の始まりの赤斑が入った。
- 残っている点:
  - 顔の黄色い線が、細く均一な1本でえらぶたの後ろの端まで伸びている。確認した写真（5・15）では、吻先から目の手前までの短く太めの帯が目立つ。
  - 赤斑が濃く小さい粒で、縁が硬く、付いた汚れのように見える（写真2・11 は淡くにじんだ斑）。
- 悪化した点: 軽微。上の2点は旧版には無い描き足し感。
- 修正点: 顔の線は吻先から目の前下までを太めにし、その後ろは薄れて消えるようにする。赤斑は少し大きく淡くして、縁をぼかす。

## 04 remonchouchouuo（レモンチョウチョウウオ / *Chaetodon semeion*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/53815337)、[3](https://www.inaturalist.org/observations/111122892)、[6](https://www.inaturalist.org/observations/411681232)、[16](https://www.inaturalist.org/observations/285953560)
- 解消した点: 背ビレ軟条部から後ろへ伸びる黄色い糸が入った。長さと向きは写真1・3の範囲に収まる。
- 悪化した点: なし。
- 任意: 糸の付け根の下にある細い暗い隙間をなじませる。額の青を濃く広くする（写真6。batch-14 の任意）。

## 05 minamigonbe（ミナミゴンベ / *Cirrhitichthys aprinus*）

**判定: 要修正（小）**（batch-14 の「大」から改善）

- 比較した写真: [4](https://www.inaturalist.org/observations/50253778)、[7](https://www.inaturalist.org/observations/171951063)、[14](https://www.inaturalist.org/observations/4723537)、[16](https://www.inaturalist.org/observations/40353838)
- 解消した点: えらぶた上部の白く縁どられた黒い眼状斑（写真16）、背ビレ軟条部の黒点（写真7）、下側に軟条が出た大きな胸ビレが入り、ミナミゴンベと分かる姿になった。横じまの白線にも曲がりが増えた。
- 残っている点: 胸ビレの下側の軟条が、細く同じ形で下へ丸まった8本ほどの触手のように見える。実物（写真7・14）の遊離軟条は太く、本数が少なく、岩に突っ張るようにまっすぐ気味に伸びる。
- 悪化した点: 軽微（上の形の不自然さ）。
- 修正点: 下側の軟条を太く5〜6本にし、長さに差をつけ、丸まりをゆるくする。
- 任意: 眼状斑を真円から少し崩し、縁をなじませる。

## 06 miyakokisensuzu-juv（ミヤコキセンスズメダイ（幼魚） / *Chrysiptera brownriggii*）

**判定: 要修正（中）**

- 比較した写真: [5](https://www.inaturalist.org/observations/333631326)、[6](https://www.inaturalist.org/observations/146772698)、[7](https://www.inaturalist.org/observations/108152251)、[14](https://www.inaturalist.org/observations/334075313)
- 解消した点: 吻から眼状斑まで太い青帯が通り（写真5・7・14）、尾の付け根の上の点が黒くなった。
- 残っている点: 青帯が均一なべた塗りで、鱗もヒレの筋も無く、上下の縁が硬い。背ビレの前半がまるごと青い板になり、ヒレに見えない。
- 悪化した点: **あり。** 旧版にあった背の質感と背ビレの筋が、帯の範囲で消えた。
- 修正点:
  1. 帯の中に鱗の凹凸と明暗を残し、下の縁を青い点へ少し散らしてなじませる。
  2. 背ビレの筋と棘が帯の上に見えるようにする。帯は背ビレの付け根に沿わせ、ヒレの上の縁には黄〜橙を残す（写真5）。

## 07 hiodoshibera（ヒオドシベラ / *Bodianus anthioides*）

**判定: 要修正（中）**

- 比較した写真: [2](https://www.inaturalist.org/observations/20561428)、[6](https://www.inaturalist.org/observations/290861230)、[8](https://www.inaturalist.org/observations/176502937)、[11](https://www.inaturalist.org/observations/39069482)
- 解消した点: 色の境目の暗色帯、黒褐色の斑、尾ビレ上下葉の黒い縁が入った。
- 残っている点・悪化した点: **あり。** 体の真ん中の高さに、境目の帯から尾の付け根までつながる黒いジグザグ線が1本引かれている。実物（写真2・6・11）の黒線は体の後半から始まり、境目の帯にはつながらず、後ろで尾ビレ上葉の方へ斜めに上がる。今の形は別の模様に見える。
- 修正点:
  1. 中央の横線の前半を消し、背ビレ軟条部の下あたりから始めて、尾の付け根の上側を通り尾ビレ上葉の黒い縁へつなぐ太めの不規則な線にする。
- 任意: 境目の帯が太さの均一な直線なので、少し不規則にする。

## 08 kitsunedai（キツネダイ / *Bodianus oxycephalus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/271168401)、[2](https://www.inaturalist.org/observations/351709392)、[3](https://www.inaturalist.org/observations/334198164)、[4](https://www.inaturalist.org/observations/344181935)
- 解消した点: 尾ビレの黒い筋が消え、ヒレの筋も自然につながっている。
- 悪化した点: ごく軽微。尾の付け根の中央にあった赤斑が、くすんだ褐色の薄い跡に変わった。
- 任意: その斑を、まわりと同じ赤に戻すか消す。体側の赤い細い縦線を少し強める（写真2。batch-14 の任意）。

## 09 sedakaginpo（セダカギンポ / *Exallias brevis*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/389615638)、[8](https://www.inaturalist.org/observations/142496097)、[9](https://www.inaturalist.org/observations/97194606)、[14](https://www.inaturalist.org/observations/330997089)
- 解消した点: 棒状だった尾が短い扇形になり、尾の付け根が短くなって、全長が詰まった。斑の模様のつながりも自然。
- 悪化した点: なし。
- 任意: 体高をもう少し高くする（写真8・9）。

## 10 managatsuo（マナガツオ / *Pampus punctatissimus*）

**判定: 要修正（中）**（batch-14 の「大・別の魚」から大きく改善）

- 比較した写真: [1](https://www.inaturalist.org/observations/324830527)、[2](https://www.inaturalist.org/observations/400698225)。属の参考（別の種を含む）: [属4](https://www.inaturalist.org/observations/352148556)、[属10](https://www.inaturalist.org/observations/104938739)
- 解消した点: 黒斑と腹ビレが無くなり、高い体、銀灰色、小さい口、鎌形の背ビレと臀ビレ、深く二又の尾ビレになって、マナガツオ属の魚に見える。
- 残っている点: 胸ビレが短いまま（体の中ほどに届かない）。写真2や属の写真では、長くとがった胸ビレが体の中央付近まで伸びる。batch-14 の修正点が未対応。
- 悪化した点: **あり。** 背ビレ・臀ビレ・尾ビレの後ろの縁が、のこぎり状にぎざぎざで、切り抜きの失敗のように見える。臀ビレの後端と尾の付け根の間にも欠けたような切れ込みがある。
- 修正点:
  1. ヒレの縁を滑らかにする。
  2. 胸ビレを長い鎌形にして、体の中央付近まで伸ばす。
- 任意: 体の輪郭をもう少し角のあるひし形にする（写真2）。

## 11 kusabifugu（クサビフグ / *Ranzania laevis*）

**判定: 要修正（大）**

- 比較した写真: [2](https://www.inaturalist.org/observations/1472850)、[8](https://www.inaturalist.org/observations/236052638)、[12](https://www.inaturalist.org/observations/218283489)、[14](https://www.inaturalist.org/observations/265070969)
- 解消した点: 背側が暗くなり、腹との色分けは付いた。
- 悪化した点: **あり（大きく悪化）。旧版より使えない状態。**
  - 背の輪郭、背ビレ、胸ビレ、舵びれの縁に、灰色のざらざらした塗り残しが一面に出ている。
  - 胸ビレがほぼ消え、斑点の抜け殻のようになった。
  - 濃紺が均一なべた塗りで質感と模様が消え、下の境目が吻から尾まで一直線。
- 修正点:
  1. この修正版は使わず、旧版から塗り直す。
  2. 元の明暗と質感を残したまま色だけを濃紺寄りに変え（乗算などの重ね方）、境目は体の丸みに沿った不規則なぼかしにする。
  3. 胸ビレ・背ビレ・目は塗りの範囲から外すか、形が残る濃さにする。輪郭の外周まで色を行き渡らせる。
