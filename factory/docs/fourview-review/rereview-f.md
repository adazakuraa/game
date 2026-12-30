# 正投影イラストの再レビュー rereview-f（batch-06 の修正版16種）

- 素材: `code-rereview-f.zip`（修正前・修正版の組と manifest.json）。16組はすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけで、**和名と学名は無い**。和名と学名は台帳（`factory/data/target-reconcile.json`）から引いた。
- 基準: [batch-06.md](batch-06.md) の指摘。
- 実物写真: iNaturalist の研究用グレードの観察（オープンライセンス）を種ごとに取り直して目視した（撮影者が重ならないように最大16枚。タカベは4枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号。
- **写真の情報源は iNaturalist だけ。** 「複数ソース」は撮影者が複数という意味にとどまる。文献や他のサイトでの裏付けは今回していない。
- 比率は目測と画像上の簡易な比較で、目安。
- 判定は「指摘が残っている・新しいズレや加工跡がある」ものを要修正にした。任意の手直しだけなら合格。

## 写真が少なく判定が弱い種

- **タカベ**: 4枚だけ。体の模様と背ビレが分かるのは写真1が中心。
- **ゴンズイ**: 枚数はあるが群れの写真が多く、ヒゲの付き方まで分かるのは数枚。本数は前回の指摘（4対）を基準にした。
- **イタチウオ**: 岩の隙間の写真が多く、尾の先まで見えるものは少ない。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | gonzui | ゴンズイ | 合格 |
| 02 | itachiuo | イタチウオ | 要修正（小） |
| 03 | kue | クエ | 合格 |
| 04 | suzuki | スズキ | 合格 |
| 05 | isaki | イサキ | 要修正（小） |
| 06 | madai | マダイ | 合格 |
| 07 | takanohadai | タカノハダイ | 合格 |
| 08 | ishigakidai | イシガキダイ | 要修正（中） |
| 09 | shirakodai | シラコダイ | 合格 |
| 10 | kagokakidai | カゴカキダイ | 合格 |
| 11 | umitanago | ウミタナゴ | 要修正（小） |
| 12 | ira | イラ | 要修正（小） |
| 13 | dekobugaraa | オハグロベラ | 要修正（小〜中） |
| 14 | takabe | タカベ | 要修正（小） |
| 15 | mejina | メジナ | 合格 |
| 16 | soushihagi | ソウシハギ | 要修正（小） |

## 01 gonzui（ゴンズイ / *Plotosus japonicus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/384543992)、[4](https://www.inaturalist.org/observations/388992019)、[5](https://www.inaturalist.org/observations/408836215)
- 解消した点:
  1. ヒゲが片側4本（鼻1、上顎1、下顎2）になった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 残した鼻のヒゲが、吻の先から水平に出ている。写真1のように吻の上側（鼻孔の位置）から斜め上に出すとよい。

## 02 itachiuo（イタチウオ / *Brotula multibarbata*）

**判定: 要修正（小）**

- 比較した写真: [4](https://www.inaturalist.org/observations/40301)、[10](https://www.inaturalist.org/observations/107746015)、[13](https://www.inaturalist.org/observations/418509822)
- 解消した点:
  1. 後半身が尾へ向けて細くなった。
  2. ヒレの縁が細い淡黄色になった。
  3. 頭の橙色の点が消えた。
- 悪化した点:
  1. 尾の先が、背ビレ・尻ビレから切れ込みで分かれた丸い小片になった。貼り足したように見える。
- 残っている修正点:
  1. 背ビレと尻ビレを尾ビレまで切れ目なく続け、先へなめらかにすぼめる（写真10・13）。縁の細い線も一続きにする。

## 03 kue（クエ / *Epinephelus bruneus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/343780532)、[3](https://www.inaturalist.org/observations/326030086)、[10](https://www.inaturalist.org/observations/219133573)
- 解消した点:
  1. 体高が約2割増えた（背ビレの付け根から腹まで）。寸詰まり感はなく、実物の範囲。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 全体を縦に伸ばしたためか、目がわずかに縦長。丸に戻すとよい。

## 04 suzuki（スズキ / *Lateolabrax japonicus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/396087975)、[7](https://www.inaturalist.org/observations/151196750)、[11](https://www.inaturalist.org/observations/109448346)
- 解消した点:
  1. 上顎が目の中央〜後ろ寄りの下まで届いた。
  2. 目が黒い瞳と銀色の虹彩になった。
  3. 体高が約1割増えた。
- 悪化した点:
  1. 下顎の下の縁に、拡大すると分かる細かいギザギザが出た。等倍では目立たない。
- 残っている修正点: なし。
- 任意: 下顎の縁のギザギザをならす。

## 05 isaki（イサキ / *Parapristipoma trilineatum*）

**判定: 要修正（小）**

- 比較した写真: [4](https://www.inaturalist.org/observations/84564833)、[5](https://www.inaturalist.org/observations/330350046)、[10](https://www.inaturalist.org/observations/47619749)
- 解消した点:
  1. 縦帯がうっすら残る程度になり、背がオリーブ褐色になった。
  2. 目が少し小さくなった。
- 悪化した点:
  1. 胸ビレの黄色がほぼ抜けて灰色になった。尻ビレと腹ビレの黄色も弱くなった。写真4・5・10の大きい個体は胸ビレがはっきり黄色い。
- 残っている修正点:
  1. 胸ビレの黄色を旧版の程度に戻す。腹ビレと尻ビレにも薄い黄色を残す。
- 任意: 縦帯はほとんど読めない濃さ。ゲームで見分けたい場合はもう少し残してよい（本人の判断）。

## 06 madai（マダイ / *Pagrus major*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/244659963)、[7](https://www.inaturalist.org/observations/328763226)、[14](https://www.inaturalist.org/observations/273740967)
- 解消した点:
  1. 二叉の尾ビレの内側の縁に黒い縁取りが付いた。下葉の下側と先の白は残っている。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 黒い縁が均一で濃く、輪郭線に見える。少し細く薄くし、内側へぼかすとよい。

## 07 takanohadai（タカノハダイ / *Goniistius zonatus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/382903227)、[3](https://www.inaturalist.org/observations/392139699)、[8](https://www.inaturalist.org/observations/247441008)
- 解消した点:
  1. 背ビレの棘の部分が立った。
  2. 胸ビレの下側の条の先が膜から突き出た。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 胸ビレの突き出た条は短く、ぎざぎざに見える。写真2のように下側の数本をもう少し太く長くするとよい。

## 08 ishigakidai（イシガキダイ / *Oplegnathus punctatus*）

**判定: 要修正（中）**

- 比較した写真: [2](https://www.inaturalist.org/observations/338421139)、[10](https://www.inaturalist.org/observations/239401960)、[14](https://www.inaturalist.org/observations/28845970)
- 解消した点:
  1. 地色が青白から灰褐色になった。
- 悪化した点:
  1. 背ビレ・尻ビレの軟条部に、波打つ横縞の加工跡が出た（旧版は自然な条）。
  2. 体と尾の輪郭が毛羽立ったようにギザギザになった。
  3. 尾ビレの後ろ半分が黒くつぶれた。
- 残っている修正点:
  1. 旧版の形とヒレの質感を元にして色を直し直す（波打ちと輪郭の荒れを消す）。
  2. 斑点は大きさがほとんど変わっていない。写真2・10のように大きく密にし、地の白を網目状に細くする。
- 任意: 体高と背ビレの軟条部の前の高さは少し増えたが、まだ写真2より細長い。

## 09 shirakodai（シラコダイ / *Chaetodon nippon*）

**判定: 合格**

- 比較した写真: [4](https://www.inaturalist.org/observations/394912401)、[8](https://www.inaturalist.org/observations/406001345)、[16](https://www.inaturalist.org/observations/378404219)
- 解消した点:
  1. 尾ビレの黒い帯が消え、黄色から半透明の後縁になった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 写真16は尾の後縁が暗い。今の灰色の後縁は実物の幅の中。

## 10 kagokakidai（カゴカキダイ / *Microcanthus strigatus*）

**判定: 合格**

- 比較した写真: [3](https://www.inaturalist.org/observations/341080948)、[5](https://www.inaturalist.org/observations/296963249)、[16](https://www.inaturalist.org/observations/337782260)
- 解消した点:
  1. 地色が黄色になり、背ビレ・腹ビレ・尻ビレ・尾ビレにも黄色が入った。縞の位置は保たれている。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 黄色がやや一様で鮮やか。写真13・16のように体の中ほどを少し白っぽくしてもよい。

## 11 umitanago（ウミタナゴ / *Ditrema temminckii*）

**判定: 要修正（小）**

- 比較した写真: [7](https://www.inaturalist.org/observations/183047761)、[8](https://www.inaturalist.org/observations/408874368)、[10](https://www.inaturalist.org/observations/412968194)
- 解消した点:
  1. 橙色の縞が薄くなり、地が銀〜オリーブになった。
  2. 側線に沿った暗い弧が入った。
- 悪化した点:
  1. 目の下の2本の線が、真っ黒で太さのそろった直線になった。上から描いたように見える。
- 残っている修正点:
  1. 2本の線を暗褐色にして先をぼかし、目の下の縁から口の後ろへ自然につなげる（写真7・8）。

## 12 ira（イラ / *Choerodon azurio*）

**判定: 要修正（小）**

- 比較した写真: [3](https://www.inaturalist.org/observations/285881773)、[9](https://www.inaturalist.org/observations/34849080)、[15](https://www.inaturalist.org/observations/84555178)
- 解消した点:
  1. 胸ビレの付け根から背ビレへ向かう斜めの黒帯がはっきりした。白はその後ろに沿う。
  2. 背ビレが低く立って見える。
- 悪化した点:
  1. 黒帯がむらのない真っ黒で、貼った帯のように見える。鱗の質感がほぼ消え、背ビレの中で急に途切れる。
- 残っている修正点:
  1. 帯を黒褐色にし、鱗が透けるようにする。前後の縁と背ビレ側の端をぼかす（写真3・15）。

## 13 dekobugaraa（オハグロベラ / *Pteragogus aurigarius*）

**判定: 要修正（小〜中）**

- 比較した写真: [3](https://www.inaturalist.org/observations/33580799)、[7](https://www.inaturalist.org/observations/117836182)、[16](https://www.inaturalist.org/observations/398468280)
- 解消した点:
  1. 背ビレの前の棘が伸びた。
- 悪化した点:
  1. 伸びた2本が太い角のように孤立して立ち、後ろの背ビレとつながっていない。貼り足したように見える。
- 残っている修正点:
  1. 2本を細い糸状にし、膜で後ろの背ビレへ続ける。
  2. 後ろの棘の部分も低く立て、前の糸がその延長に見えるようにする（写真7・16）。

## 14 takabe（タカベ / *Labracoglossa argenteiventris*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/148562432)、[2](https://www.inaturalist.org/observations/85877215)、[4](https://www.inaturalist.org/observations/232190639)
- 解消した点:
  1. 黄色い帯より上の背が青緑になった。
  2. 尻ビレが黄色になった。
- 悪化した点:
  1. 背ビレの後半（軟条部）が青緑に沈み、旧版より見えにくくなった。
- 残っている修正点:
  1. 背ビレの棘の部分を低く立てて見せる（前回の指摘が未対応。写真1）。
  2. 背ビレは背の色に埋もれないよう、黄色みのある膜として輪郭を出す。

## 15 mejina（メジナ / *Girella punctata*）

**判定: 合格**

- 比較した写真: [10](https://www.inaturalist.org/observations/413067955)、[11](https://www.inaturalist.org/observations/374536092)、[14](https://www.inaturalist.org/observations/419957977)
- 解消した点:
  1. 胸ビレが1枚のまとまった形になった。
  2. 体色が青みのある灰色になった。
- 悪化した点: なし。
- 残っている修正点: なし。

## 16 soushihagi（ソウシハギ / *Aluterus scriptus*）

**判定: 要修正（小）**

- 比較した写真: [2](https://www.inaturalist.org/observations/313353304)、[9](https://www.inaturalist.org/observations/340692937)、[16](https://www.inaturalist.org/observations/265937378)
- 解消した点:
  1. 体の中央の黒い塊が消えた。
- 悪化した点: なし。
- 残っている修正点:
  1. 尾の付け根の大きい黒点が旧版のまま（前回の指摘の半分が未対応）。体の他の点と近い大きさにそろえる。

## 集計

| 区分 | 件数 |
| --- | --- |
| 合格 | 8 |
| 要修正 | 8（中 1・小〜中 1・小 6） |
| 写真取得不可 | 0 |

優先して直すもの: 08（加工跡が出て旧版より悪化）、13（背ビレの棘）。
