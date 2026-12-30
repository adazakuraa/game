# 正投影イラストのレビュー batch-12

- 素材: `code-batch12.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: 主に iNaturalist の観察。06 は GBIF 経由。写真はリポジトリに入れず、観察ページのリンクを載せる。「01-2」は「比較セット 01 の写真 2」。「03d」は画像の姿と一致した別種の写真。
- 写真は陸揚げ・市場・水面の個体が多く、水中の真横写真が無い種は比率を目測した。07 は写真が 1 枚だけで、条件が特に悪い。
- Wikimedia Commons は回数制限と通信制限で、復元イラスト 1 点しか取れなかった。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。
- 背景色がそろっていない（02・03・04・17 は中間の灰色、22 は明るい灰色、ほかは濃い灰色）。切り抜きの工程が背景色を前提にする場合は確認が必要。

## 学名の食い違い（画像の修正とは別に確認が必要）

台帳（`factory/data/target-reconcile.json`）と manifest の学名が違う種。台帳は直していない。

| No. | 和名 | manifest | 台帳（正） | 照合結果 |
| --- | --- | --- | --- | --- |
| 06 | リュウグウノツカイ | *Regalecus glesne* | *Regalecus russelii* | **台帳が正しい。** iNaturalist で和名「リュウグウノツカイ」は *russelii*（綴りは *russellii*） |
| 12 | ヒメ | *Aulopus japonicus* | *Hime japonica* | 同じ魚の属の扱いの違い。修正不要 |

22 は iNaturalist では *Aethalodelphis obliquidens*（属の扱いの違い。台帳と manifest は一致）。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。manifest に本人コメントのある種も無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | nutaunagi | ヌタウナギ | 要修正（中） |
| 02 | ondenzame | オンデンザメ | 要修正（中） |
| 03 | rabuka | ラブカ | **要修正（大・別種）** |
| 04 | coelacanth | シーラカンス | 合格 |
| 05 | mizuuo | ミズウオ | 要修正（中） |
| 06 | oarfish | リュウグウノツカイ | 要修正（小） |
| 07 | ginmedai | ギンメダイ | 要修正（小） |
| 08 | kinmedai | キンメダイ | 要修正（中） |
| 09 | makkou | マッコウクジラ | 要修正（中） |
| 10 | okieso | オキエソ | 要修正（中） |
| 11 | kiankou | キアンコウ | 要修正（中） |
| 12 | hime | ヒメ | 要修正（中） |
| 13 | leafyseadragon | リーフィーシードラゴン | 合格 |
| 14 | gar | アリゲーターガー | 合格 |
| 15 | helicoprion | ヘリコプリオン | 写真取得不可 |
| 16 | doryaspis | ドリアスピス | 写真取得不可 |
| 17 | menadoensis | ラティメリア・メナドエンシス | 写真取得不可 |
| 18 | eusthenopteron | ユーステノプテロン | 写真取得不可 |
| 19 | lungfish | オーストラリアハイギョ | 要修正（中） |
| 20 | arandaspis | アランダスピス | 写真取得不可 |
| 21 | leedsichthys | リードシクティス | 写真取得不可 |
| 22 | kamairuka | カマイルカ | 要修正（中） |
| 23 | handoiruka | ハンドウイルカ | 要修正（小） |
| 24 | shiroiruka | シロイルカ | 要修正（小） |

## 01 nutaunagi（ヌタウナギ / *Eptatretus burgeri*）

**判定: 要修正（中）**

- 比較した写真: [01-2](https://www.inaturalist.org/observations/260247960)、[01-3](https://www.inaturalist.org/observations/320978275)、[01-5](https://www.inaturalist.org/observations/328303507)、[01-6](https://www.inaturalist.org/observations/410695328)
- 根拠:
  - 同定の方向は合う。ひも状の体、口先のひげ、褐色の体色、体の後端を囲む低いヒレは一致する。成魚、真横。
  - 白い線が体側の中ほどを通っている。01-2・01-6 の白い線は背の正中（背中の稜線）にある。
  - えら孔とその前の切れ込みを合わせて約9個が並ぶ。*E. burgeri* のえら孔はふつう6対（この数は写真では数え切れず、一般知識による）。
  - 黒くはっきりした目がある。写真では目が目立たない。
  - 尾の周りのヒレが高く張り出す。01-5 は低い膜状。
- 修正点:
  1. 白線を背の稜線へ移し、体側の点線（側線のような線）を消す。
  2. えら孔を6個にし、前の切れ込みを消す。
  3. 目は皮膚の下の淡い点にする。
  4. 尾の周りのヒレを低くする。

## 02 ondenzame（オンデンザメ / *Somniosus pacificus*）

**判定: 要修正（中）**

- 比較した写真: [02-3](https://www.inaturalist.org/observations/60643725)、[02-10](https://www.inaturalist.org/observations/419786986)、[02-13](https://www.inaturalist.org/observations/118355419)、[02-2](https://www.inaturalist.org/observations/208917310)
- 根拠:
  - 同定の方向は合う。太い紡錘形、丸い吻、小さい背ビレ2基と胸ビレ、臀ビレが無いことは一致する。真横。
  - 目が白く濁った円で目立つ。02-10 の目は暗色で小さく見える。
  - 尾ビレの上葉が細長く、縁がぎざぎざに欠けている。02-10・02-3 の尾ビレは幅が広く、縁はなめらか。
- 修正点:
  1. 目を暗い色にする。
  2. 尾ビレの上葉を短めで幅広くし、欠けを消す。

## 03 rabuka（ラブカ / *Chlamydoselachus anguineus*）

**判定: 要修正（大・別種）。画像はエドアブラザメ（*Heptranchias perlo*）の姿**

- 比較した写真: 本来の種 [03-4](https://www.inaturalist.org/observations/32454876)、[03-5](https://www.inaturalist.org/observations/152788173)、[03-6](https://www.inaturalist.org/observations/179439348)、[03-2](https://www.inaturalist.org/observations/329350146)／画像の種 [03d-2](https://www.inaturalist.org/observations/115306221)、[03d-15](https://www.inaturalist.org/observations/267145318)、[03d-18](https://www.inaturalist.org/observations/417653046)、[03d-19](https://www.inaturalist.org/observations/100593301)
- 根拠:
  - 画像の尖った吻、吻より下に開く口、大きい緑の目、左右に分かれた約7本のえら孔、背ビレ1基は、03d の写真のエドアブラザメと一致する（和名は iNaturalist の日本語名で確認）。
  - ラブカは口が頭の前端にあって目のかなり後ろまで裂け（03-4・03-2）、えらのひだがフリル状に大きく張り出して喉でつながる。画像はどれも当てはまらない。
- 修正点:
  1. 作り直す。頭は平たく丸く、口は前端に大きく開き、三叉の白い歯の列を見せる。
  2. えらは6対のフリル状にし、最初の1対を喉の下でつなげる。
  3. 体はウナギ状に細長くする。背ビレは1基で小さく、後方に置く。臀ビレは背ビレより大きく長くする。尾ビレは下葉がほとんど無い細長い形にする。
  4. 体色は暗い茶褐色（03-4・03-5）。

## 04 coelacanth（シーラカンス / *Latimeria chalumnae*）

**判定: 合格**

- 比較した写真: [04-1](https://www.inaturalist.org/observations/141610425)、[04-20](https://www.inaturalist.org/observations/418450408)、[04-10](https://www.inaturalist.org/observations/68294769)
- 根拠:
  - 濃紺の体と不規則な白斑、とげのある第1背ビレ、肉質の柄がある第2背ビレ・臀ビレ・胸ビレ・腹ビレ、中央の小さな尾葉を持つ尾ビレは一致する。
  - 成魚、真横、目の大きさも妥当。
- 任意: 青の鮮やかさを少し抑える（04-1・04-20 は灰色がかった青〜紺）。

## 05 mizuuo（ミズウオ / *Alepisaurus ferox*）

**判定: 要修正（中）**

- 比較した写真: [05-4](https://www.inaturalist.org/observations/18723601)、[05-6](https://www.inaturalist.org/observations/300340821)、[05-10](https://www.inaturalist.org/observations/270299447)、[05-14](https://www.inaturalist.org/observations/342775221)
- 根拠:
  - 同定の方向は合う。細長い銀色の体、長い背ビレ、脂ビレ、長い胸ビレ、深く二叉した尾ビレは一致する。真横。
  - 口が小さく閉じ、牙が見えない。05-4・05-14 は口が目の下の後ろまで裂け、大きな牙が目立つ。
  - 背ビレは前方が尖って一番高く、途中に切れ込みがある。05-6・05-4 は丸みのある帆で、縁はなめらかに続く。
- 修正点:
  1. 口の裂け目を目の後ろまで伸ばし、長い牙を数本見せる。
  2. 背ビレを丸みのある帆にし、切れ込みと尖った角をなくす。
- 任意: 泳ぐときは背ビレを背の溝に畳める種なので（一般知識。写真では未確認）、遊泳姿を重視するなら低めにする。

## 06 oarfish（リュウグウノツカイ / *Regalecus russelii*）

**判定: 要修正（小）**

- 比較した写真: [06-1](https://www.gbif.org/occurrence/6133364113)、[06-11](https://www.gbif.org/occurrence/6179491141)、[06-12](https://www.gbif.org/occurrence/5104709771)、[06-2](https://www.gbif.org/occurrence/6179264489)
- 根拠:
  - 同定は合っている。銀色の帯状の体、暗い斑点、赤く長い背ビレ、頭の冠状の長いヒレ、糸状に長い腹ビレは一致する。真横、目の大きさも妥当。
  - 体が短く太い（画像は胴の長さが体高の約12倍）。06-11・06-1 はもっと細長い。真横の全身写真は無いので比率は目測。
- 修正点:
  1. 胴を1.3〜1.5倍ほど長くする（または体高を下げる）。
- 冠状のヒレの本数と長さは、良い状態の個体の写真が無く判定していない。

## 07 ginmedai（ギンメダイ / *Polymixia japonica*）

**判定: 要修正（小）**

- 比較した写真: [07-1](https://www.inaturalist.org/observations/198683724)
- 根拠:
  - 同定の方向は合う。下あごの2本の白いひげ、銀色の体、背ビレの黒い先、大きい目は、この属の特徴と一致する。真横。
  - 体が細い。07-1 は体高が目立って高く、腹が張る。
  - **比較できた写真は陸揚げの1枚だけ**（尾ビレが切れている）。ひげと尾ビレの黒い先は写真で確かめていない。
- 修正点:
  1. 体高を2割ほど高くする。

## 08 kinmedai（キンメダイ / *Beryx splendens*）

**判定: 要修正（中）**

- 比較した写真: [08-2](https://www.inaturalist.org/observations/234425916)、[08-5](https://www.inaturalist.org/observations/278102982)、[08-9](https://www.inaturalist.org/observations/378452415)
- 根拠:
  - 同定の方向は合う。赤い背と銀の腹、大きな金色の目、深く二叉した赤い尾ビレ、細めの体は一致する。真横。
  - 背ビレが低く長く、尾の付け根の近くまで続く。08-2 は体の中ほどに高い三角の背ビレが立ち、付け根が短い。08-5・08-9 も背ビレは体の中ほどで終わる。
- 修正点:
  1. 背ビレを体の中央に置き、付け根を短くする（後端は臀ビレの前半の上あたり）。
  2. 少し立てた三角形にする（畳む場合も後端の位置はこの範囲）。

## 09 makkou（マッコウクジラ / *Physeter macrocephalus*）

**判定: 要修正（中）**

- 比較した写真: [09-3](https://www.inaturalist.org/observations/148355209)、[09-8](https://www.inaturalist.org/observations/356318634)、[09-18](https://www.inaturalist.org/observations/147856363)
- 根拠:
  - 同定は合っている。箱形の大きな頭、細い下あご、小さい胸ビレ、低い背の隆起とその後ろのこぶ列、しわと傷のある灰黒色は一致する。目の大きさも妥当。
  - 尾ビレが魚のように上下に開いている。クジラの尾ビレは水平で（09-3・09-18）、真横からは薄い板に見える。
- 修正点:
  1. 尾ビレを水平にし、真横から薄く見える形にする（batch-08 のザトウクジラと同じ基準）。

## 10 okieso（オキエソ / *Trachinocephalus trachinus*）

**判定: 要修正（中）**

- 比較した写真: [10-6](https://www.inaturalist.org/observations/57430131)、[10-11](https://www.inaturalist.org/observations/324115919)、[10-18](https://www.inaturalist.org/observations/377078452)
- 根拠:
  - 同定の方向は合う。短い吻、上向きの大きい口、前寄りの目、青と黄の縦じま、脂ビレ、二叉の尾は一致する。真横。
  - えらぶた上端の黒斑が無い（10-11・10-18 にある）。
  - 大きい腹ビレが無い（10-11）。
- 修正点:
  1. えらぶたの上の後端に黒斑を入れる。
  2. 胸の下に長めの腹ビレを足す（着底姿勢なら体に沿わせる）。
- 任意: 背ビレを少し前に寄せる。

## 11 kiankou（キアンコウ / *Lophius litulon*）

**判定: 要修正（中）**

- 比較した写真: [11-1](https://www.inaturalist.org/observations/324115968)、[11-2](https://www.inaturalist.org/observations/257868945)、[11-5](https://www.inaturalist.org/observations/297884892)、[11-13](https://www.inaturalist.org/observations/384417911)
- 根拠:
  - 同定の方向は合う。平たく幅広い頭、頭の縁の枝状の皮弁、目の上の位置、先頭の誘引突起、細い尾部は一致する。真上からの正投影。
  - 胸ビレが左右の半円の円盤になっている。11-1・11-13 は柄のある腕状で斜め後ろに伸び、先が指状で暗い。
  - 口の線が頭の前縁より内側にある。11-5・11-2 は下あごが上あごより前に出て、口が前縁そのものになる。
- 修正点:
  1. 胸ビレを腕状（太い付け根と、斜め後ろに開く扇）にし、縁を暗くする。
  2. 下あごを前に出し、真上から歯の列が前縁に見える形にする。
- 任意: 体色を少し暗い褐色にする。

## 12 hime（ヒメ / *Aulopus japonicus（台帳 *Hime japonica*）*）

**判定: 要修正（中）**

- 比較した写真: [12-1](https://www.inaturalist.org/observations/295067626)、[12-2](https://www.inaturalist.org/observations/294539352)、[12-4](https://www.inaturalist.org/observations/395455726)、[12-7](https://www.inaturalist.org/observations/344382748)
- 根拠:
  - 同定の方向は合う。赤みのある体と褐色の鞍状の斑、大きい目、高い背ビレ、脂ビレ、二叉の尾は一致する。真横。
  - 口が小さく、目の前で終わる。ヒメは口が大きく、上あごが目の下まで届く（12-1・12-4）。
  - 写真は市場の重なった魚と暗い水槽が中心で、ヒレの模様は細かく比べていない。
- 修正点:
  1. 口の裂け目を目の中央の下まで伸ばし、頭を少し大きくする。

## 13 leafyseadragon（リーフィーシードラゴン / *Phycodurus eques*）

**判定: 合格**

- 比較した写真: [13-7](https://www.inaturalist.org/observations/124881483)、[13-12](https://www.inaturalist.org/observations/204923010)、[13-15](https://www.inaturalist.org/observations/306119695)
- 根拠:
  - 長い筒状の吻、頭の小さな葉状突起、葉状の皮弁の位置と暗色の斑、体の白い横線と棘、透明な胸ビレと背ビレは一致する。成魚、真横、目の大きさも妥当。

## 14 gar（アリゲーターガー / *Atractosteus spatula*）

**判定: 合格**

- 比較した写真: [14-1](https://www.inaturalist.org/observations/220482622)、[14-12](https://www.inaturalist.org/observations/396002876)、[14-18](https://www.inaturalist.org/observations/420252559)
- 根拠:
  - 幅のある短めの吻、ひし形の硬い鱗、後方の背ビレと臀ビレ、丸い尾ビレ、ヒレの暗斑は一致する。成魚、真横、目の大きさも妥当。

## 15 helicoprion（ヘリコプリオン / *Helicoprion sp.*）

**判定: 写真取得不可（絶滅種。化石・復元画像も取得できなかった）**

- 根拠:
  - 生体写真は無い。GBIF の化石画像の配信元は通信制限で取れず、Wikimedia Commons は検索結果が0件だった。
- 参考（写真で未確認。一般知識）: 特徴の渦巻き状の歯が、口の中の歯の塊にしか見えない。下あごの中央に渦巻きが分かる形が望ましい。背ビレが1基も無いが、多くの復元には背ビレがある。
- 画像から分かること: ほかの種の写実調と違い、絵画調。

## 16 doryaspis（ドリアスピス / *Doryaspis nathorsti*）

**判定: 写真取得不可（絶滅種。復元・化石画像が取得できなかった）**

- 根拠:
  - 生体写真は無い。Wikimedia Commons に候補はあったが、回数制限と通信制限で1枚も取れなかった。
- 画像から分かること（正投影として）: 尾が右に大きく曲がり、尾ビレが横向きに見える。3Dモデル用には尾をまっすぐにした左右対称の真上図にする。

## 17 menadoensis（ラティメリア・メナドエンシス / *Latimeria menadoensis*）

**判定: 写真取得不可**

- 根拠:
  - iNaturalist の観察は1件だけで、その画像の配信元は通信制限で取れなかった。GBIF の画像は0件。
- 参考（写真で未確認。一般知識）: ヒレの配置は 04 の *L. chalumnae* と同じ型で問題は見当たらない。本種は灰青色より褐色がかるとされる。

## 18 eusthenopteron（ユーステノプテロン / *Eusthenopteron foordi*）

**判定: 写真取得不可（絶滅種。写真は無く、取れたのは復元イラスト1点）**

- 根拠:
  - 参考にした復元: [Wikimedia Commons「Eusthenopteron BW」](https://commons.wikimedia.org/wiki/File:Eusthenopteron_BW.jpg)。背ビレ2基、臀ビレ、対のヒレ、三叉の尾という配置は画像と一致する。写真での合否は判定しない。
- 任意: 復元では尾の中央の葉がもう少し後ろへ突き出る。

## 19 lungfish（オーストラリアハイギョ / *Neoceratodus forsteri*）

**判定: 要修正（中）**

- 比較した写真: [19-8](https://www.inaturalist.org/observations/338154345)、[19-19](https://www.inaturalist.org/observations/102645653)、[19-1](https://www.inaturalist.org/observations/58927042)
- 根拠:
  - 同定の方向は合う。太く長い体、大きな鱗、小さい目、櫂形の胸ビレと腹ビレ、オリーブ褐色は一致する。真横。
  - 背ビレ、尾ビレ、臀ビレが3枚に分かれ、尾ビレは別の扇になっている。19-19・19-8 は背ビレから尾を回って臀ビレまで一続きで、後端は細まる。
- 修正点:
  1. 背ビレ・尾ビレ・臀ビレを一続きの膜にし、後端を細く丸くする。
- 任意: 背の暗いまだら列を弱める。

## 20 arandaspis（アランダスピス / *Arandaspis prionotolepis*）

**判定: 写真取得不可（絶滅種。復元・化石画像が取得できなかった）**

- 根拠:
  - 生体写真は無い。GBIF の画像は0件、Wikimedia Commons は検索結果が0件だった。

## 21 leedsichthys（リードシクティス / *Leedsichthys problematicus*）

**判定: 写真取得不可（絶滅種。復元・化石画像が取得できなかった）**

- 根拠:
  - 生体写真は無い。GBIF の化石画像の配信元は通信制限で取れず、Wikimedia Commons は検索結果が0件だった。
- 画像から分かること: ほかの種の写実調と違い、絵画調。白いひび状の線が傷や描き残しに見える。

## 22 kamairuka（カマイルカ / *Lagenorhynchus obliquidens*）

**判定: 要修正（中）**

- 比較した写真: [22-4](https://www.inaturalist.org/observations/401025932)、[22-11](https://www.inaturalist.org/observations/185240972)、[22-13](https://www.inaturalist.org/observations/178630548)、[22-19](https://www.inaturalist.org/observations/385876642)
- 根拠:
  - 同定の方向は合う。短い口先、暗い唇、前が暗く後ろが淡い鎌形の背ビレ、尾側の淡い帯は一致する。尾ビレが真横で薄いのも正しい。
  - 白い腹が顔から目の周りまで高く広がる。22-4・22-13・22-19 は目の周りが暗く、胸の脇は淡い灰色で、腹の白とは黒い線で区切られる。
  - 口角から胸ビレ、脇の下縁を通る黒い線がほとんど無い。
- 修正点:
  1. 目の周りに暗い斑を入れ、顔と胸の脇を灰色にする。
  2. 腹の白の上縁に黒い線を入れる。
  3. 背の淡い帯（サスペンダー模様）を頭の上まで細く続ける（22-11）。

## 23 handoiruka（ハンドウイルカ / *Tursiops truncatus*）

**判定: 要修正（小）**

- 比較した写真: [23-5](https://www.inaturalist.org/observations/32444678)、[23-6](https://www.inaturalist.org/observations/221873300)、[23-7](https://www.inaturalist.org/observations/7301456)
- 根拠:
  - 同定は合っている。短めの口先、丸い額、鎌形の背ビレ、灰色の背と淡い腹は一致する。目の大きさも妥当。
  - 正投影になっていない。反対側の胸ビレが下に見え、尾ビレが上下2枚に開いている。
- 修正点:
  1. 反対側の胸ビレを消し、尾ビレは水平にして薄く見せる。

## 24 shiroiruka（シロイルカ / *Delphinapterus leucas*）

**判定: 要修正（小）**

- 比較した写真: [24-1](https://www.inaturalist.org/observations/133406933)、[24-2](https://www.inaturalist.org/observations/311051075)、[24-13](https://www.inaturalist.org/observations/1347820)
- 根拠:
  - 同定は合っている。白い体、丸く盛り上がった額、背ビレが無いこと、幅広い胸ビレは一致する。成体、目の大きさも妥当。
  - 尾ビレが上下に開き、斜めから見た形になっている。
- 修正点:
  1. 尾ビレを水平にし、真横から薄く見える形にする。

## 件数

- 合格: 3（04・13・14）
- 要修正: 15（大 1: 03／中 10: 01・02・05・08・09・10・11・12・19・22／小 4: 06・07・23・24）
- 写真取得不可: 6（15・16・17・18・20・21）
- 対象外: 0
