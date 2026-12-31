# 正投影イラストの再レビュー rereview-m（batch-12 の修正版15種）

- 素材: `code-rereview-m.zip`（修正前・修正版の組と manifest.json）。15組はすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけなので、和名と学名は [batch-12.md](batch-12.md) から引いた。
- 基準: [batch-12.md](batch-12.md) の指摘。指摘が残っている、または新しいズレや加工跡があるものを要修正にした。任意の手直しだけなら合格。
- 実物写真: iNaturalist のオープンライセンスの観察を、1種あたり最大24枚（同じ撮影者は2枚まで）ダウンロードして目視した。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号（batch-12 の番号とは別）。
- **写真の情報源は iNaturalist だけ。** ほかのサイトや文献での裏付けはしていない。「一般知識」と書いた点は写真では確かめていない。
- 比率や位置は画像上の目測で、目安。座標は修正版画像の元の大きさでの px。

## 写真が少なく判定が弱い種

- **ギンメダイ**: 写真は1枚だけ（尾ビレが切れた個体で、研究用グレードでもない）。ひげや尾ビレは比較できていない。
- **ヒメ**: 7枚あるが、市場の重なった魚、暗い水槽、仔魚が中心で、真横の全身写真は無い。口の大きさの判定は弱い。
- **ヌタウナギ**: 9枚あるが、丸まった個体や群れが中心。尾の先の形ははっきり確認できない。
- **ラブカ**: 9枚のうち生きた姿に近いのは頭の接写だけで、全身は標本。
- **オンデンザメ**: 13枚あるが、漂着して傷んだ個体が多く、尾の形が分かる写真は少ない。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | nutaunagi | ヌタウナギ | 合格 | 軽微（尾の先が鋭くとがった） |
| 02 | ondenzame | オンデンザメ | 要修正（小） | なし |
| 03 | rabuka | ラブカ | 要修正（中） | 全体は大きく改善。**えらのひだが過剰** |
| 04 | mizuuo | ミズウオ | 要修正（小） | **あり**（櫛のような歯） |
| 05 | oarfish | リュウグウノツカイ | 合格 | なし（画像の横幅が変わった） |
| 06 | ginmedai | ギンメダイ | 要修正（小） | **あり**（腹の輪郭がぎざぎざ） |
| 07 | kinmedai | キンメダイ | 要修正（小） | 軽微（背ビレの縁が欠けたように見える） |
| 08 | makkou | マッコウクジラ | 合格 | 軽微（尾の先が針のように細い） |
| 09 | okieso | オキエソ | 要修正（小） | **あり**（貼り付けたような黒丸） |
| 10 | kiankou | キアンコウ | 要修正（小） | なし |
| 11 | hime | ヒメ | 合格 | なし |
| 12 | lungfish | オーストラリアハイギョ | 合格 | なし |
| 13 | kamairuka | カマイルカ | 要修正（中） | **あり**（描き足したような黒線） |
| 14 | handoiruka | ハンドウイルカ | 合格 | なし |
| 15 | shiroiruka | シロイルカ | 合格 | なし |

合格 7（01・05・08・11・12・14・15）／要修正 8（中 2: 03・13／小 6: 02・04・06・07・09・10）。

## 01 nutaunagi（ヌタウナギ / *Eptatretus burgeri*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/402939234)、[3](https://www.inaturalist.org/observations/320978275)、[5](https://www.inaturalist.org/observations/328303507)、[9](https://www.inaturalist.org/observations/410695328)
- 解消した点:
  - 白線が背の稜線に移り、体側の点線が消えた（写真3・9の背の線と合う）。
  - えら孔が6個になり、前の切れ込みが消えた。
  - 目が淡い点になった。
  - 尾の周りのヒレが低くなった。
- 悪化した点: 軽微。ヒレを削った結果、尾の先が細く鋭くとがった。本種の尾は丸みのある櫂形（一般知識。写真では確かめきれない）。
- 任意: 尾の先を少し丸くする。背の白線の始まり（頭の後ろ）が太く唐突なので、細く入り始める形にする。

## 02 ondenzame（オンデンザメ / *Somniosus pacificus*）

**判定: 要修正（小）**

- 比較した写真: [3](https://www.inaturalist.org/observations/60643725)、[10](https://www.inaturalist.org/observations/419786986)
- 解消した点:
  - 目が暗い色になった。
  - 尾ビレ上葉の深い欠けが、浅い段差だけになった（サメの尾にある欠刻として自然な範囲。一般知識）。
- 悪化した点: なし。
- 修正点:
  1. 尾ビレの上葉の長さと幅が旧版と変わっていない。写真10は尾ビレが短く幅広いので、上葉を少し短くして幅を出す。
- 任意: 欠刻からヒレの内側へ伸びる細い線を消す。

## 03 rabuka（ラブカ / *Chlamydoselachus anguineus*）

**判定: 要修正（中）**

- 比較した写真: [2](https://www.inaturalist.org/observations/329350146)、[4](https://www.inaturalist.org/observations/32454876)、[5](https://www.inaturalist.org/observations/152788173)、[8](https://www.inaturalist.org/observations/209235374)
- 解消した点:
  - 別種（エドアブラザメ）の姿ではなくなり、ラブカと分かる形になった。
  - 口が頭の前端で大きく開き、白い歯が見える。
  - 体色が暗い茶褐色になった。
  - えらにフリル状のひだが付き、喉の下まで回っている。
- 悪化した点: 全体としては大きく改善。ただし新しい問題として、えらのひだが大きすぎる。
- 修正点:
  1. えらのひだが何重にも重なった襟飾りのようで、喉の下に大きくはみ出す。写真4・5では、縁がひだになった細いえら蓋が6枚、間隔をおいて並ぶ程度で、体の輪郭からほとんど出ない。6枚を数えられる形にして、張り出しを抑える。
  2. 歯が単純な三角形の1列に見える。写真2は、三叉の白い歯が何列も並ぶ。
  3. 臀ビレが小さいまま。写真4・5・8は付け根が長く丸い大きな臀ビレで、背ビレよりずっと大きく、尾ビレの近くまで続く。
- 任意: 吻の先の下にある小さい突起を消す。

## 04 mizuuo（ミズウオ / *Alepisaurus ferox*）

**判定: 要修正（小）**

- 比較した写真: [4](https://www.inaturalist.org/observations/18723601)、[14](https://www.inaturalist.org/observations/230760704)、[15](https://www.inaturalist.org/observations/342775221)、[16](https://www.inaturalist.org/observations/117396347)
- 解消した点:
  - 背ビレが切れ込みの無い丸みのある帆になった。
  - 口が開いて歯が見えるようになった。
- 悪化した点: **あり。** 同じくらいの長さの歯が櫛の歯のように並び、貼り付けたように見える。
- 修正点:
  1. 小さい歯の列をやめ、大きく目立つ牙を数本（上あごの中ほどと下あご）にして、残りはごく小さくする（写真4・14・15・16）。
  2. 開いている部分は目の下あたりで終わる。口の裂け目を目の後ろまではっきり見せる。

## 05 oarfish（リュウグウノツカイ / *Regalecus russelii*）

**判定: 合格**

- 比較した写真: [4](https://www.inaturalist.org/observations/328791479)、[14](https://www.inaturalist.org/observations/330493417)、[18](https://www.inaturalist.org/observations/290265688)
- 解消した点:
  - 胴が約1.35倍に伸び、細長い帯状になった。頭と冠状のヒレは旧版のままで、継ぎ目は見当たらない。
- 悪化した点: なし。ただし**画像の大きさが 2288×1088 から 3064×1088 に変わった**。切り抜きや板の工程が寸法を前提にする場合は確認が必要。
- 任意: 斑点が丸くそろっている。写真2・18のように、斜めに伸びた短い筋を少し混ぜるとより自然。

## 06 ginmedai（ギンメダイ / *Polymixia japonica*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/198683724)
- 解消した点:
  - 体高が約2割増え、腹が張った形になった（写真1の体形に近い）。
- 悪化した点: **あり。** 腹を広げた跡で、下の輪郭が階段状のぎざぎざになっている。
- 修正点:
  1. 腹の下の輪郭を滑らかな線にする。目立つのは x 700〜830・y 750〜790 と、x 1160・y 775 付近の段。
  2. 腹ビレの縁のぎざぎざ（x 1060〜1160・y 790〜840）も直す。

## 07 kinmedai（キンメダイ / *Beryx splendens*）

**判定: 要修正（小）**

- 比較した写真: [3](https://www.inaturalist.org/observations/234425916)、[9](https://www.inaturalist.org/observations/278102982)
- 解消した点:
  - 体の中ほどに三角の高い部分ができた。
- 悪化した点: 軽微。足した三角部分の上の縁が欠けたようにぎざぎざで、色がやや茶色い。
- 修正点:
  1. 前に三角を足しただけで、後ろの低いヒレが旧版と同じ位置まで続いている（指摘の残り）。後ろの低い部分を消し、臀ビレの前半の上で終わらせる。
  2. 三角部分をもう少し高くし、縁と色を整える（写真3）。

## 08 makkou（マッコウクジラ / *Physeter macrocephalus*）

**判定: 合格**

- 比較した写真: [3](https://www.inaturalist.org/observations/148355209)、[17](https://www.inaturalist.org/observations/147856363)、[20](https://www.inaturalist.org/observations/336224894)
- 解消した点:
  - 尾ビレが水平になり、真横から薄い板に見える。
- 悪化した点: 軽微。尾柄がそのまま細くなって針のように終わり、尾ビレの付け根が分かりにくい。
- 任意: 尾柄の高さを尾ビレの手前まで保ち、尾ビレに少し厚みを持たせる（写真17）。

## 09 okieso（オキエソ / *Trachinocephalus trachinus*）

**判定: 要修正（小）**

- 比較した写真: [3](https://www.inaturalist.org/observations/207482699)、[7](https://www.inaturalist.org/observations/350834760)、[12](https://www.inaturalist.org/observations/324115975)、[15](https://www.inaturalist.org/observations/57430131)
- 解消した点:
  - えらぶた上端の後ろに黒斑が入り、位置はおおむね合う（写真12）。
  - 胸の下に体に沿った長い腹ビレが入った。
- 悪化した点: **あり。** 黒斑が均一な正円で縁も硬く、シールを貼ったように見える。
- 修正点:
  1. 黒斑を小さめにして形を少し崩し、縁をぼかして下の鱗の模様を透かす（写真12・15）。
- 任意: 腹ビレが細い刃のような1枚に見える。写真3・7は幅のある扇形で淡い色。

## 10 kiankou（キアンコウ / *Lophius litulon*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/324115968)、[5](https://www.inaturalist.org/observations/297884892)、[6](https://www.inaturalist.org/observations/313864309)、[18](https://www.inaturalist.org/observations/384417911)
- 解消した点:
  - 胸ビレが、太い付け根から斜め後ろに開く腕状になり、縁が暗くなった。
  - 口が開き、歯の列が見えるようになった。
- 悪化した点: なし。
- 修正点:
  1. 下あごが前に出た形になっていない（指摘の残り）。前縁の盛り上がりは旧版と同じ吻の形で、そこから誘引突起が生えているため、口は前縁より内側のまま。下あごを一番前の弧にして歯の列を前縁に出し（写真5・1）、誘引突起の付け根は口より後ろ（上あご側）に移す。
- 任意: 体色を少し暗い褐色にする（batch-12 の任意のまま）。

## 11 hime（ヒメ / *Aulopus japonicus（台帳 Hime japonica）*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/395455726)、[7](https://www.inaturalist.org/observations/344382748)
- 解消した点:
  - 口がわずかに開き、上あごの後端が目の中央の下あたりまで伸びた。
- 悪化した点: なし。
- 任意: batch-12 で挙げた「頭を少し大きくする」は変わっていない。目立つほどではないので任意にした。

## 12 lungfish（オーストラリアハイギョ / *Neoceratodus forsteri*）

**判定: 合格**

- 比較した写真: [7](https://www.inaturalist.org/observations/338154345)、[17](https://www.inaturalist.org/observations/337418706)、[20](https://www.inaturalist.org/observations/260473429)、[21](https://www.inaturalist.org/observations/334719217)
- 解消した点:
  - 背ビレ・尾ビレ・臀ビレが一続きになり、後端が細くなった。継ぎ目は目立たない。
- 悪化した点: なし。
- 任意: 後端がやや尖っている。写真21のように少し丸くしてもよい。

## 13 kamairuka（カマイルカ / *Lagenorhynchus obliquidens（iNaturalist は Aethalodelphis obliquidens）*）

**判定: 要修正（中）**

- 比較した写真: [5](https://www.inaturalist.org/observations/91552579)、[11](https://www.inaturalist.org/observations/185240972)、[18](https://www.inaturalist.org/observations/401025901)、[19](https://www.inaturalist.org/observations/385876642)
- 解消した点:
  - 目の周りに暗い斑が入った。
  - 口角から胸ビレへの黒い線が入った。
- 悪化した点: **あり。** 黒線が太さも濃さも均一な1本線で、白い地の上に描き足したように見える。
- 修正点:
  1. 顔の下半分から胸の脇が白いまま（指摘の残り）。目の周りから胸の脇を灰色の面にして、その下の境目が黒線、線より下が白い腹になるようにする（写真18・19・5）。
  2. 黒線は灰色の面の縁として、太さに強弱を付けてなじませる。
  3. 背の淡い帯（サスペンダー模様）は頭の上でほとんど分からない。背の暗い地の中に淡い筋として続ける（写真11）。

## 14 handoiruka（ハンドウイルカ / *Tursiops truncatus*）

**判定: 合格**

- 比較した写真: [7](https://www.inaturalist.org/observations/32444678)、[15](https://www.inaturalist.org/observations/84337058)、[18](https://www.inaturalist.org/observations/276803992)
- 解消した点:
  - 反対側の胸ビレが消えた。
  - 尾ビレが水平で薄く見える形になった。
- 悪化した点: なし。

## 15 shiroiruka（シロイルカ / *Delphinapterus leucas*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/133406933)、[19](https://www.inaturalist.org/observations/295351607)、[22](https://www.inaturalist.org/observations/125132379)
- 解消した点:
  - 尾ビレが水平で薄く見える形になった。
- 悪化した点: なし。
