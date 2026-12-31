# 正投影イラストの再レビュー rereview-k（batch-13 の修正版16種）

- 素材: `code-rereview-k.zip`（修正前・修正版の組と manifest.json）。16 組はすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけなので、和名と学名は [batch-13.md](batch-13.md) から引いた。この再レビューの番号は zip の番号で、batch-13 の番号とは違う。
- 基準: batch-13 の指摘。指摘が残っている、または新しいズレや加工跡があるものを要修正にした。任意の手直しだけなら合格。
- 実物写真: iNaturalist の観察の写真をダウンロードして目視した（batch-13 で引いた観察に加え、撮影者が重ならないように 1 種につき最大 20 枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号（batch-13 の番号とは別）。
- **写真の情報源は iNaturalist だけ。** オープンライセンスでない写真（static.inaturalist.org）は、この環境の通信設定で取得できなかった。ほかの情報源は試していない。文献での裏付けもしていない。
- 比率や位置は画像上の目測で、目安。

## 写真が少なく判定が弱い種

- **セミクジラ**: 6 件だけで、全身を横から写した水中写真が無い（海面の頭や尾、骨格が中心）。胸ビレや体形の確認は弱い。
- **タツノオトシゴ**: 4 件だけ。水槽の容器越しや手のひらの上の写真が中心。
- **コオリウオ**: 8 件。陸揚げと海底の斜め上からの写真で、真横はほぼ計測台の 1 枚。
- **シャチブリ**: 2 件だけ。全身は計測台の標本 1 枚。
- **ソコボウズ**: 水中の 2 件だけ。
- **ヒシダイ**: 11 件。陸揚げ・標本が中心。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | semikujira | セミクジラ | 要修正（小） | **あり**（目がこぶに隠れた） |
| 02 | amazonkawairuka | アマゾンカワイルカ | 合格 | なし |
| 03 | tatsunootoshigo | タツノオトシゴ | 合格 | なし |
| 04 | kooriuo | コオリウオ | 合格 | なし |
| 05 | shirozake | サケ | 合格 | なし |
| 06 | suketoudara | スケトウダラ | 要修正（小） | なし |
| 07 | shimofuritanabata | シモフリタナバタウオ | 合格 | なし |
| 08 | manjuishimochi | マンジュウイシモチ | 要修正（中） | **あり**（輪郭のギザギザ、ヒレの筋状の崩れ） |
| 09 | touaka | トウアカクマノミ | 合格 | なし |
| 10 | sejirokuma | セジロクマノミ | 合格 | なし |
| 11 | taabon | ターボン | 合格 | なし |
| 12 | shachiburi | シャチブリ | 要修正（小） | なし |
| 13 | sokobouzu | ソコボウズ | 合格 | ごく軽微（背ビレが体に溶けて見える） |
| 14 | hishidai | ヒシダイ | 要修正（小） | **あり**（離れたとげ、背景の線） |
| 15 | yoroiuo | ヨロイウオ | 合格 | なし |
| 16 | megisu | メギス | 要修正（小） | なし |

合格 10 種、要修正 6 種。

## 01 semikujira（セミクジラ / *Eubalaena japonica*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/150445110)、[2](https://www.inaturalist.org/observations/334330449)、[3](https://www.inaturalist.org/observations/385795835)
- 解消した点:
  - 尾ビレが水平になり、真横では薄い 1 枚に見える（写真3 のとおり水平の尾）。
  - 胸ビレが短く幅広になった。
  - 脇腹の大きなこぶの塊が消え、目の上に寄った。
- 悪化した点: **あり。** 目の上に移したこぶが目にかぶさり、旧版ではっきり見えた瞳が、線のような切れ込みになった。
- 修正点:
  1. こぶを目より少し上へずらし、旧版の瞳のある目を戻す。
- 任意:
  - 尾ビレは小さく細い突起に見える。前後の幅をもう少し広くすると、尾ビレと分かりやすい。

## 02 amazonkawairuka（アマゾンカワイルカ / *Inia geoffrensis*）

**判定: 合格**

- 比較した写真: [5](https://www.inaturalist.org/observations/8919272)、[8](https://www.inaturalist.org/observations/133270883)
- 解消した点:
  - 尾ビレが水平になった。
- 悪化した点: なし。
- 任意:
  - 真横の尾ビレが 1 本の針のように細くとがる。付け根に少し厚みを持たせ、先端を丸めると立体化しやすい。

## 03 tatsunootoshigo（タツノオトシゴ / *Hippocampus coronatus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/270350843)、[3](https://www.inaturalist.org/observations/378669323)
- 解消した点:
  - 頭頂に高い柱状の冠が 1 本立った。
  - 房状のとげが消え、低いこぶになった。
- 悪化した点: なし。
- 任意:
  - 目の上の小さな房は少し残っている。

## 04 kooriuo（コオリウオ / *Chaenocephalus aceratus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/145361001)、[2](https://www.inaturalist.org/observations/146802060)、[4](https://www.inaturalist.org/observations/323569164)
- 解消した点:
  - 体色が灰褐色になり、帯が濃くなった。
  - 尾ビレの後ろの縁が直線になった。
  - 胸ビレが大きな扇形になった。
  - 口の裂け目は目の下まで届いている。
- 悪化した点: なし。
- 任意:
  - batch-13 の「頭を大きく深くする」は形が変わっていない。ただし画像の頭長は体長の約 4 割あり、計測台の写真2 より小さくはないので、合格とした。深さを少し足すのは任意。

## 05 shirozake（サケ / *Oncorhynchus keta*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/143245827)、[3](https://www.inaturalist.org/observations/195977411)、[6](https://www.inaturalist.org/observations/329259023)
- 解消した点:
  - 尾ビレの黒点が消えた。
  - 模様が背から腹へ伸びる縦じまになった。
- 悪化した点: なし。
- 任意:
  - 縦じまの間隔と太さがそろいすぎている。写真1・3 のように少しむらを入れるとより自然。

## 06 suketoudara（スケトウダラ / *Gadus chalcogrammus*）

**判定: 要修正（小）**

- 比較した写真: [4](https://www.inaturalist.org/observations/90502585)、[5](https://www.inaturalist.org/observations/91178078)、[14](https://www.inaturalist.org/observations/370809155)
- 解消した点:
  - 模様が大きめの斑の列になった。
  - 地色が灰オリーブになった。
  - 下あごは上あごより少し前に出た（差は小さい）。
- 悪化した点: なし。
- 修正点:
  1. 目が指摘の約 1.2 倍まで大きくなっていない（画像上の目測で約 1.07 倍）。写真4・5 は頭に対する目がもっと大きい。目をさらに 1.1 倍ほど大きくする。
- 任意:
  - 斑が丸くそろっている。一部を横に長くつなげると写真に近づく。

## 07 shimofuritanabata（シモフリタナバタウオ / *Calloplesiops altivelis*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/194696679)、[2](https://www.inaturalist.org/observations/247701611)、[4](https://www.inaturalist.org/observations/351431371)
- 解消した点:
  - 背ビレ・尻ビレの横じまが点の模様になり、青は縁だけになった。
  - 腹ビレに点が入った。
  - 胸ビレが黄色い扇として見える。
  - 地色が黒褐色に寄った。
- 悪化した点: なし。

## 08 manjuishimochi（マンジュウイシモチ / *Sphaeramia nematoptera*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/1831275)、[4](https://www.inaturalist.org/observations/370334919)、[8](https://www.inaturalist.org/observations/58401751)
- 解消した点:
  - 黒帯が細くなった（目測で体長の約 1 割。指摘の 2/3 より細いが、写真1・8 の範囲）。
  - 体高が少し増えた。
- 悪化した点: **あり。** 体の上下の輪郭、第 2 背ビレ、尾の付け根、尾ビレの縁がのこぎり状のギザギザになった。第 2 背ビレ・尻ビレ・尾ビレは条が消えて、横に流れる細かい筋になった。旧版の縁は滑らかで、条も見えた。
- 修正点:
  1. 旧版の輪郭とヒレの質感を保ったまま作り直す（帯を細くする・体高を増やす変更は残す）。
  2. 輪郭を滑らかな線にし、ヒレの条を付け根から先へ放射状に戻す。

## 09 touaka（トウアカクマノミ / *Amphiprion polymnus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/205199076)、[4](https://www.inaturalist.org/observations/337683814)
- 解消した点:
  - 尾ビレの黄色と黒丸が消え、黒地に白い縁取りになった。
  - 中ほどの白帯の鞍形はそのまま。
- 悪化した点: なし。
- 任意:
  - 写真2・4 は尾の上下の白い縁がもっと太い。上下の縁を太くするとより近い。

## 10 sejirokuma（セジロクマノミ / *Amphiprion sandaracinos*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/366265989)、[2](https://www.inaturalist.org/observations/370266033)
- 解消した点:
  - 白線が上唇の先まで届き、少し太くなった。
  - 尾ビレと背ビレが橙黄色になり、近縁種 *A. akallopisos* の特徴が無くなった。
- 悪化した点: なし。

## 11 taabon（ターボン / *Megalops atlanticus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/251498371)、[3](https://www.inaturalist.org/observations/62898831)
- 解消した点:
  - 体高が約 2 割増え、大きな個体（写真3）の体形に近づいた。
- 悪化した点: なし。
- 任意:
  - 口と下あごは旧版とほぼ同じ。元から上向きなので合格とした。

## 12 shachiburi（シャチブリ / *Ateleopus japonicus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/100063521)
- 解消した点:
  - 口の上に丸い吻ができた。
  - 目が黒い瞳のある埋まった目になった。
  - 体色が灰桃〜褐色になり、ヒレは暗色。
- 悪化した点: なし。
- 修正点:
  1. 口がまだ吻の先端近くにあり、下向きになっていない。下あごの先を後ろへ下げ、口を吻の下面に開く形にする（吻が口より前に張り出す）。
- 判定の弱さ: 写真は 2 件だけで水中写真が無く、比較に使えた全身の写真は計測台の標本 1 枚。判定は弱い。

## 13 sokobouzu（ソコボウズ / *Spectrunculus grandis*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/197628070)、[2](https://www.inaturalist.org/observations/202573185)
- 解消した点:
  - 全身が淡い灰白〜ベージュにそろった。
  - 背ビレは胸ビレの後ろの上あたりから縁が見える。
  - のどの下の糸が 2 本に減った。
- 悪化した点: ごく軽微。背ビレと体が同じ色になり、背ビレの境目が旧版より分かりにくい。
- 任意:
  - 背ビレの付け根に薄い境目を入れる。
- 判定の弱さ: 写真は水中の 2 件だけ。どちらも遠めで、背ビレの始まりの位置の確認は弱い。

## 14 hishidai（ヒシダイ / *Antigonia capros*）

**判定: 要修正（小）**

- 比較した写真: [2](https://www.inaturalist.org/observations/181716976)、[4](https://www.inaturalist.org/observations/63793622)、[7](https://www.inaturalist.org/observations/136276781)
- 解消した点:
  - 体高が約 1.2〜1.3 倍になり、ひし形が写真に近づいた。
  - 腹ビレと尻ビレの前にとげが見えるようになった。
- 悪化した点: **あり。** (a) 腹ビレの前のとげが、腹ビレから離れた場所から単独で突き出ている。(b) 背景の上側に、山形の細い暗い線（点線状の弧）が残っている。旧版には無い。
- 修正点:
  1. 前のとげを腹ビレの付け根に寄せ、腹ビレの前縁として一体にする（写真2）。
  2. 背景の弧の線を消し、背景を一色にする。
- 判定の弱さ: 写真は陸揚げ・標本が中心。

## 15 yoroiuo（ヨロイウオ / *Centriscus scutatus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/149938154)、[3](https://www.inaturalist.org/observations/324639479)、[18](https://www.inaturalist.org/observations/9485843)
- 解消した点:
  - 体の後端に、背の線の延長の長いとげが付いた。
  - 尾ビレと第 2 背ビレがとげの付け根の下へずれた。
- 悪化した点: なし。
- 任意:
  - とげは細く半透明。付け根を少し太くし、体と近い色にすると、立体化で消えにくい。
  - ゲーム側で頭を下にする（batch-13 の指摘）。

## 16 megisu（メギス / *Labracinus cyclophthalmus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/148808493)、[3](https://www.inaturalist.org/observations/386831851)
- 解消した点:
  - 白帯 4 本が薄い細帯になった。
  - 尾ビレと体の後半が赤になった。
- 悪化した点: なし。
- 修正点:
  1. 体高が旧版と同じで、指摘の「体高を少し増やす」が直っていない。写真3 は体高（ヒレを除く）が体長の約 1/3、画像は約 1/4。腹を下げて体高を 15〜20% 増やす。
- 任意:
  - 体の後半の赤が均一で濃い。うろこの点を少し残し、色の移り変わりを緩くする。
