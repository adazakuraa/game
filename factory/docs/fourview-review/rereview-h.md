# 正投影イラストの再レビュー rereview-h（batch-09 の修正版13種）

- 素材: `code-rereview-h.zip`（修正前・修正版の組と manifest.json）。13組はすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけなので、和名と学名は台帳（`factory/data/target-reconcile.json`）と [batch-09.md](batch-09.md) から引いた。オヒョウは台帳の `ids` が空のため、和名で照合した。
- 基準: [batch-09.md](batch-09.md) の指摘。指摘が残っている、または新しいズレや加工跡があるものを要修正にした。任意の手直しだけなら合格。
- 実物写真: iNaturalist のオープンライセンスの観察をダウンロードして目視した（撮影者が重ならないように最大16枚。ダンゴウオ以外は研究用グレード。ダンゴウオは学名 *Eumicrotremus awae* で検索し、グレードを限定しなかった）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号（batch-09 の番号とは別）。
- **写真の情報源は iNaturalist だけ。** 文献や他のサイトでの裏付けはしていない。
- 比率は画像の外形を測ったものと目測で、目安。
- コノシロとハナゴンベの修正版は画像全体が縦に引き伸ばされている（高さ 1344→1482、1232→1322）。

## 写真が少なく判定が弱い種

- **ミナミハタンポ**: 7枚だけ。
- **オオカミウオ**: 11枚。すべて陸上の個体で、うち2枚は頭骨。生きた姿の体色は分からない。
- **ダンゴウオ**: 12枚。小さい個体の正面や斜めが多く、真横でヒレが分かる写真はわずか。
- **ヨツメウオ**: 16枚あるが、体側が分かるのは写真1の1枚だけ（ほかは上からの写真）。台帳では和名と学名の対応が未照合。
- **イトヨ**: 尻ビレ前の小さい棘は、どの写真でも確認できなかった。棘の数の判定は batch-09 の指摘と形態の知識によるもので、写真の裏付けは無い。
- **コノシロ**: 水揚げ・死んだ個体が中心。

## 一覧

| No. | ID | 和名 | 判定 | 悪化 |
| --- | --- | --- | --- | --- |
| 01 | dangouo | ダンゴウオ | 要修正（小） | あり |
| 02 | ookamiuo | オオカミウオ | 要修正（小） | なし |
| 03 | ohyou | オヒョウ | 要修正（小） | あり |
| 04 | kokuhanara | コクハンアラ | 合格 | なし |
| 05 | aochibiki | アオチビキ | 合格 | なし |
| 06 | madaratarumi | マダラタルミ | 合格 | なし |
| 07 | yokosimakurodai | ヨコシマクロダイ | 要修正（中） | あり |
| 08 | hanagonbe | ハナゴンベ | 要修正（小） | あり |
| 09 | hatampo | ミナミハタンポ | 合格 | なし |
| 10 | kotohiki | コトヒキ | 要修正（小） | あり（小） |
| 11 | konoshiro | コノシロ | 要修正（小） | なし |
| 12 | yotsumeuo | ヨツメウオ | 合格 | なし |
| 13 | itoyo | イトヨ | 要修正（小） | なし |

合格5種、要修正8種。

## 01 dangouo（ダンゴウオ / *Lethotremus awae*）

**判定: 要修正（小）**

- 比較した写真: [2](https://www.inaturalist.org/observations/222758719)、[9](https://www.inaturalist.org/observations/358237293)、[11](https://www.inaturalist.org/observations/306668072)
- 解消した点: 体が丸い団子形になった。帆のような第1背ビレが低いこぶになった。目が大きくなった。腹の下に吸盤がのぞく。
- 悪化した点:
  1. 旧版にあった尾柄の手前の第2背ビレと臀ビレが、両方とも消えた。
- 残っている修正点:
  1. 尾柄のすぐ手前の背側と腹側に、小さい第2背ビレと臀ビレを戻す（写真9）。

## 02 ookamiuo（オオカミウオ / *Anarhichas orientalis*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/378652901)、[3](https://www.inaturalist.org/observations/25199297)、[10](https://www.inaturalist.org/observations/360113383)
- 解消した点: 暗い赤褐色になった。額が丸く盛り上がった。口先に歯が見える。
- 悪化した点: なし。
- 残っている修正点:
  1. 横帯や斑点が無く、一様な細かい霜降りのまま。ぼんやりした暗い横帯か、淡い斑点の列を入れる（写真1・10）。
- 任意: 赤みを少し抑えてこげ茶に寄せる。唇をもう少し厚くする。

## 03 ohyou（オヒョウ / *Hippoglossus stenolepis*、真上）

**判定: 要修正（小）**

- 比較した写真: [6](https://www.inaturalist.org/observations/279339592)、[8](https://www.inaturalist.org/observations/98554641)、[15](https://www.inaturalist.org/observations/393230202)
- 解消した点: 2つの目が前後にずれた。口が右の縁に斜めに開いた。背ビレが目の近くから始まる。ヒレの張り出しが角張り、尾ビレの後ろが三日月形にくぼんだ。右上の余分なヒレが消えた。
- 悪化した点:
  1. 口が、吻の右側に貼り付けた太い帯のように見える。縁の明るい線が浮いている。
  2. 2つの目が小さいまま左の縁に詰まり、背ビレの付け根とほぼ接している。
- 残っている修正点:
  1. 口を頭の地肌になじませ、明るい縁取りを弱めて、下あごの切れ込みとして描く。
  2. 目を一回り大きくし、頭の内側へ少し寄せる。
- 任意: 背ビレ前半の鋸のようなぎざぎざを弱める。

## 04 kokuhanara（コクハンアラ / *Plectropomus laevis*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/147032423)、[2](https://www.inaturalist.org/observations/1337892)、[9](https://www.inaturalist.org/observations/306889426)
- 解消した点: 黒斑型になった。白い地に眼を通る帯と黒い鞍状斑、黄色い吻・唇・ヒレ、尾ビレの黒点がそろい、青点と黒い縁取りが消えた。
- 悪化した点: なし。
- 任意: 背ビレの前半（棘の部分）が畳まれてほとんど見えないので、少し立てる。

## 05 aochibiki（アオチビキ / *Aprion virescens*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/185845633)、[5](https://www.inaturalist.org/observations/78027596)、[16](https://www.inaturalist.org/observations/246588095)
- 解消した点: 背が灰緑色になった。背ビレの棘が立ち、根元に黒斑が並ぶ。目の前の溝が入った。
- 悪化した点: なし。
- 任意: 黒斑の形が不ぞろいで点描に見えるので、後ろ寄りの棘の根元に丸くそろえる。

## 06 madaratarumi（マダラタルミ / *Macolor niger*）

**判定: 合格**

- 比較した写真: [7](https://www.inaturalist.org/observations/405417511)、[380478600](https://www.inaturalist.org/observations/380478600)、[403484055](https://www.inaturalist.org/observations/403484055)
- 解消した点: 成魚の黒灰色になり、ヒレも暗色。黄色と青い波線が消えた。胸ビレが長く黒い。体高も少し増えた。
- 悪化した点: なし。
- 任意: 成魚の写真は少ない（多くは白黒の幼魚）。腹側の銀灰色をもう少し暗くしてもよい。

## 07 yokosimakurodai（ヨコシマクロダイ / *Monotaxis grandoculis*）

**判定: 要修正（中）**

- 比較した写真: [3](https://www.inaturalist.org/observations/136504943)、[5](https://www.inaturalist.org/observations/279198040)、[15](https://www.inaturalist.org/observations/134700443)
- 解消した点: 額が丸くなった。地色が銀灰色に寄り、唇が黄色くなった。尾ビレとヒレの鮮やかな黄と赤が弱まった。胸ビレの根元の黒は残った。
- 悪化した点:
  1. 旧版にあった目の後ろ上方の黄色が消え、黄色は目の上だけになった。実物で目立つのは目の後ろから鰓蓋にかけての黄緑色（写真5）。
- 残っている修正点:
  1. 白い横帯がまだはっきりしていて、若い魚の印象が残る。地色になじむ程度まで薄くする。
  2. 目の後ろから鰓蓋の上部に黄色を入れる。
  3. 尾ビレの縁を暗くする（写真5）。
  4. 吻をもう少し鈍くする。

## 08 hanagonbe（ハナゴンベ / *Serranocirrhitus latus*）

**判定: 要修正（小）**

- 比較した写真: [3](https://www.inaturalist.org/observations/3134538)、[6](https://www.inaturalist.org/observations/343265694)、[15](https://www.inaturalist.org/observations/416864564)
- 解消した点: 体高が約7%増え、背が丸くなった。額の黄色い線が増えた。腹ビレが淡い紫になった。
- 悪化した点:
  1. 鰓蓋の黄色い点の上に、斜めの細いまっすぐな線が加わり、引っかき傷のように見える。
- 残っている修正点:
  1. この直線を消すか、目から放射状に出る短く太さのある線にする（写真3・15）。

## 09 hatampo（ミナミハタンポ / *Pempheris schwenkii*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/194645626)、[3](https://www.inaturalist.org/observations/223795060)、[7](https://www.inaturalist.org/observations/18938312)
- 解消した点: 臀ビレ前端の黒斑が消え、淡い縁になった。背ビレ先端の黒は残っている。
- 悪化した点: なし。

## 10 kotohiki（コトヒキ / *Terapon jarbua*）

**判定: 要修正（小）**

- 比較した写真: [4](https://www.inaturalist.org/observations/102402441)、[8](https://www.inaturalist.org/observations/168456498)、[11](https://www.inaturalist.org/observations/276945091)
- 解消した点: 縦帯3本が途切れない弓形になり、一番下が尾ビレ中央へつながった。背ビレの棘が立ち、黒斑が入った。
- 悪化した点:
  1. 上2本の帯の後ろ寄りに段差のような波打ちがあり、弧が崩れている（中央の帯で特に目立つ）。
- 残っている修正点:
  1. 帯をなめらかな一つの弧にする（写真4・8）。
- 任意: 背ビレの黒斑を一回り大きくする（写真8）。

## 11 konoshiro（コノシロ / *Konosirus punctatus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/382902708)、[9](https://www.inaturalist.org/observations/229618173)、[13](https://www.inaturalist.org/observations/323405864)
- 解消した点: 体高が約1割高くなった。
- 悪化した点: なし。
- 残っている修正点:
  1. 頭は旧版を縦に伸ばしただけで、吻と口の形が変わっていない。吻の先を丸くし、上あごが下あごにかぶさる形にする（写真1）。

## 12 yotsumeuo（ヨツメウオ / *Anableps anableps*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/345078410)、[5](https://www.inaturalist.org/observations/40199874)、[8](https://www.inaturalist.org/observations/113290771)
- 解消した点: 太い黒帯が、細い暗色の縦線数本になった。
- 悪化した点: なし。

## 13 itoyo（イトヨ / *Gasterosteus aculeatus*）

**判定: 要修正（小）**

- 比較した写真: [6](https://www.inaturalist.org/observations/38762876)、[8](https://www.inaturalist.org/observations/142742226)、[13](https://www.inaturalist.org/observations/18548080)
- 解消した点: 3本目の棘が小さくなり、第2背ビレの直前に付いた。第2背ビレの基底が長くなった。
- 悪化した点: なし。
- 残っている修正点:
  1. 腹の下の棘がまだ2本ある。前側の長く斜めの1本（腹ビレと臀ビレの中ほど）を消し、臀ビレ直前の小さい1本だけにする。
