# 正投影イラストの再レビュー rereview-o（rereview-f で要修正だった8種の再修正版）

- 素材: `code-rereview-o.zip`（修正前・修正版の組と manifest.json）。8組はすべて開いて確認し、指摘部位は拡大して旧版と比べた。
- manifest.json にあるのは番号・種ID・ファイル名だけなので、和名と学名は [rereview-f.md](rereview-f.md) と台帳（`factory/data/target-reconcile.json`）から引いた。
- 基準: [rereview-f.md](rereview-f.md) の指摘。指摘が残っている、または目立つ新しいズレや加工跡があるものを要修正にした。任意の手直しだけなら合格。
- 実物写真: iNaturalist のオープンライセンスの観察を、1種あたり最大24枚（同じ撮影者は2枚まで）ダウンロードして目視した。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号（過去のレビューの番号とは別）。
- **写真の情報源は iNaturalist だけ。** Wikimedia Commons は取得回数の制限と接続先の制限で1枚も取れなかった。GBIF にある他の画像は主に博物館の標本で、接続先が許可されていないため使っていない。文献での裏付けもしていない。
- 比率や位置は画像上の目測で、目安。座標は修正版画像の元の大きさでの px。

## 写真が少なく判定が弱い種

- **タカベ**: 8枚だけで、群れの遠景が多い。背ビレの形が分かるのは写真1がほぼ唯一。
- **ウミタナゴ**: 枚数は24枚あるが、目の下の帯がはっきり写っているのは写真5・7が中心。
- **イタチウオ**: 岩の隙間の写真が多く、尾の先まで真横で見えるものは少ない。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | itachiuo | イタチウオ | 合格 | なし |
| 02 | isaki | イサキ | 合格 | なし |
| 03 | ishigakidai | イシガキダイ | 合格 | なし |
| 04 | umitanago | ウミタナゴ | 要修正（小） | なし |
| 05 | ira | イラ | 合格 | なし |
| 06 | dekobugaraa | オハグロベラ | 要修正（小） | 軽微（膜が灰色で浮いて見える） |
| 07 | takabe | タカベ | 合格 | なし |
| 08 | soushihagi | ソウシハギ | 合格 | 軽微（尾の付け根に消し跡） |

合格 6（01・02・03・05・07・08）／要修正 2（小 2: 04・06）。

## 01 itachiuo（イタチウオ / *Brotula multibarbata*）

**判定: 合格**

- 比較した写真: [4](https://www.inaturalist.org/observations/40301)、[14](https://www.inaturalist.org/observations/276568465)、[15](https://www.inaturalist.org/observations/418509822)
- 解消した点:
  - 尾の先の丸い小片がなくなり、背ビレ・尻ビレ・尾ビレが一続きになった。縁の淡黄色の線もつながった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 写真14・15は尾の先がもう少しとがる。今の丸い先でも大きな違和感はない。

## 02 isaki（イサキ / *Parapristipoma trilineatum*）

**判定: 合格**

- 比較した写真: [3](https://www.inaturalist.org/observations/84564833)、[4](https://www.inaturalist.org/observations/330350046)、[12](https://www.inaturalist.org/observations/47619749)
- 解消した点:
  - 胸ビレの黄色が戻った（写真3・4・12の大きい個体と合う）。
- 悪化した点: なし。体色、目、輪郭は旧版のまま。
- 残っている修正点: なし。
- 任意: 腹ビレと尻ビレの黄色は薄いまま。写真12程度まで少し足してもよい。縦帯はほとんど読めない濃さ（前回と同じ）。

## 03 ishigakidai（イシガキダイ / *Oplegnathus punctatus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/338421139)、[9](https://www.inaturalist.org/observations/151280300)、[23](https://www.inaturalist.org/observations/330908206)
- 解消した点:
  - 背ビレ・尻ビレの波打つ横縞が消え、放射状の条になった。
  - 体と尾の輪郭の毛羽立ちがなくなった。
  - 尾ビレ後半の黒つぶれが消え、斑点が見える。
  - 斑点が少し大きく、はっきりした。
- 悪化した点: なし。
- 残っている修正点: なし。斑点の大きさは個体差が大きく（写真9は細かい）、今の大きさは実物の範囲と判断した。
- 任意: 写真2・23と比べると体がまだ細長く、地の白も広い（前回からの任意点）。

## 04 umitanago（ウミタナゴ / *Ditrema temminckii*）

**判定: 要修正（小）**

- 比較した写真: [5](https://www.inaturalist.org/observations/183047761)、[7](https://www.inaturalist.org/observations/408874262)、[14](https://www.inaturalist.org/observations/310452420)
- 解消した点:
  - 目の下の2本の線が真っ黒から暗褐色になり、先がぼけた。
- 悪化した点: なし。
- 残っている修正点:
  1. **線の向きが逆。** 挿絵は目の下から**後ろ下がり**に頬へ向かうが、写真5・7では目の前〜下の縁から**前下がり**に上唇へ向かう。2本をこの向きにし、上端は目の縁、下端は上唇の後ろにつなげる。
- 任意: 写真5・7には頬の下の方にも暗い点が2つある。小さく足すと本種らしくなる。
- 補足: 前回の指摘「目の下の縁から口の後ろへ自然につなげる」は向きを明記していなかった。今回はその点を上のとおり直す。

## 05 ira（イラ / *Choerodon azurio*）

**判定: 合格**

- 比較した写真: [3](https://www.inaturalist.org/observations/285881773)、[10](https://www.inaturalist.org/observations/36498292)、[15](https://www.inaturalist.org/observations/415171872)
- 解消した点:
  - 黒帯が黒褐色になり、前後の縁と背ビレ側の端がぼけた。鱗もうっすら見える。貼った帯の感じがなくなった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 帯の中心はまだ濃い。写真3・10のようにもう少し薄くしてもよい。

## 06 dekobugaraa（オハグロベラ / *Pteragogus aurigarius*）

**判定: 要修正（小）**

- 比較した写真: [7](https://www.inaturalist.org/observations/117836182)、[16](https://www.inaturalist.org/observations/249827355)、[17](https://www.inaturalist.org/observations/145492497)
- 解消した点:
  - 前の2本が細くなり、膜で後ろの背ビレへつながった。孤立した角には見えなくなった。
- 悪化した点: 軽微。新しい膜が色の抜けた灰色の半透明で、暗い背景では別の部品のように見える。
- 残っている修正点:
  1. 膜に後ろの背ビレと同じ赤〜暗褐色を入れ、色を連続させる（写真7・17）。
  2. 後ろの棘の部分は上の縁がなめらかなまま（前回の指摘が一部未対応）。棘の先を低く並べて見せる（写真16・17）。

## 07 takabe（タカベ / *Labracoglossa argenteiventris*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/148562432)、[2](https://www.inaturalist.org/observations/85877215)、[5](https://www.inaturalist.org/observations/232190639)
- 解消した点:
  - 背ビレが黄色みのある膜として背の色から分かれ、棘の部分が低く立って見える。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 写真1では棘の部分が軟条部より高く、間に段がある。今は全体がほぼ同じ高さ。腹ビレも見えないので、足すとよい（写真1）。

## 08 soushihagi（ソウシハギ / *Aluterus scriptus*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/313353304)、[17](https://www.inaturalist.org/observations/265937378)、[21](https://www.inaturalist.org/observations/303055048)
- 解消した点:
  - 尾の付け根の大きい黒点が、体の他の点に近い大きさになった。
- 悪化した点: 軽微。尾の付け根の右端（およそ x=1300, y=610）の1点が、ざらついた薄いオリーブ色の丸い跡になり、周りにも細かい粒が出た。等倍ではほとんど目立たない。
- 残っている修正点: なし。
- 任意: 上の丸い跡を地の模様でならすか、ほかと同じ黒点にする。
