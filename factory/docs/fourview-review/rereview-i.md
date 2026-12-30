# 正投影イラストの再レビュー rereview-i（batch-10 の修正版11種）

- 素材: `code-rereview-i.zip`（修正前・修正版の組と manifest.json）。11組はすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけで、**和名と学名は無い**。和名と学名は台帳（`factory/data/target-reconcile.json`）と [batch-10.md](batch-10.md) から引いた。
- 基準: [batch-10.md](batch-10.md) の指摘。
- 実物写真: iNaturalist の研究用グレードの観察（オープンライセンス）を種ごとに取り直して目視した（撮影者が重ならないように最大20枚。デンキナマズは19枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号。
- **写真の情報源は iNaturalist だけ。** 「複数ソース」は撮影者が複数という意味にとどまる。文献や他のサイトでの裏付けは今回していない。
- 比率は目測と画像上の簡易な計測で、目安。
- 判定は「指摘が残っている・新しいズレや加工跡がある」ものを要修正にした。任意の手直しだけなら合格。

## 写真が少なく判定が弱い種

- **チョウザメ**: 20枚あるが、多くは打ち上げられた死体・乾いた個体。生きた姿の体色と縞が分かるのは写真1・10くらい。
- **オイカワ**: 修正版は雌・非繁殖期の姿。その姿を横から大きく写したのは写真14・15・20くらいで、雌雄や成長段階は写真からの推定。
- **エレファントノーズフィッシュ**: 野生の写真は傷んだ採集個体が多い。帯の位置がはっきり分かるのは写真4・5が中心。
- **ゲンゴロウブナ**: 他のフナ類との見分けは写真だけでは難しく、iNaturalist の同定に頼った。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | teppouuo | テッポウウオ | 合格 | なし |
| 02 | himetsubameuo | ヒメツバメウオ | 要修正（小） | なし |
| 03 | chouzame | チョウザメ | 要修正（中） | なし |
| 04 | amia | アミア | 合格 | なし |
| 05 | elephantnose | エレファントノーズフィッシュ | 要修正（小） | なし |
| 06 | ginkagami | ギンカガミ | 要修正（中） | **あり**（斑が描き足したように見える） |
| 07 | gengorobuna | ゲンゴロウブナ | 合格 | なし |
| 08 | oikawa | オイカワ | 合格 | なし |
| 09 | dojou | ドジョウ | 要修正（小） | **あり**（貼り付けたような黒丸） |
| 10 | namazu | ナマズ | 要修正（小） | **あり**（あごに黒い点が残る） |
| 11 | denkinamazu | デンキナマズ | 要修正（小） | なし |

## 01 teppouuo（テッポウウオ / *Toxotes jaculatrix*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/2682803)、[4](https://www.inaturalist.org/observations/37535553)、[9](https://www.inaturalist.org/observations/310722112)、[10](https://www.inaturalist.org/observations/278576892)
- 解消した点:
  - 背の短い斑と胸ビレ付け根の小点が消え、長めの帯4本と尾柄の1斑になった。帯の並びは写真と合う。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 写真9・10にある目を通る暗い斑が無い。帯の黒が一様なので、背側と下端の濃さに少しむらを付けると自然になる。

## 02 himetsubameuo（ヒメツバメウオ / *Monodactylus argenteus*）

**判定: 要修正（小）**

- 比較した写真: [5](https://www.inaturalist.org/observations/314387853)、[10](https://www.inaturalist.org/observations/36628922)、[15](https://www.inaturalist.org/observations/268184767)、[16](https://www.inaturalist.org/observations/240858100)
- 解消した点:
  - 背ビレと臀ビレの先が短くなった（元の約7割。指摘の「半分ほど」までではないが、突出は目立たなくなった）。
  - 尾ビレの黒い縁がほぼ消えた。
  - 臀ビレの黄色が淡くなり、先の黒は残った。
- 悪化した点: なし。
- 修正点:
  1. 尾ビレの切れ込みが旧版とほとんど変わらず深い（叉の奥が尾の長さの約半分）。写真5・15・16のように、浅いくぼみにする。
- 任意: 写真15・16は背ビレの先の黒が大きくはっきりしている。修正版は細い縁だけなので、先端の黒を少し広げる。

## 03 chouzame（チョウザメ / *Acipenser medirostris*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/282660184)、[10](https://www.inaturalist.org/observations/259500531)、[15](https://www.inaturalist.org/observations/65051137)、[19](https://www.inaturalist.org/observations/294483364)
- 解消した点:
  - 体色が暗いオリーブ緑になった。
- 悪化した点: なし。
- 修正点:
  1. 体側下部と腹の中央の、淡色と暗色の縦帯が入っていない。写真1・10のように、体側の硬鱗の下に淡い帯と暗い帯を通す。
  2. 背の硬鱗が旧版と同じ丸いこぶのまま（輪郭も変わっていない）。写真10・19のように、先の尖った淡色の硬鱗にする。

## 04 amia（アミア / *Amia calva*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/26874920)、[9](https://www.inaturalist.org/observations/308274179)、[13](https://www.inaturalist.org/observations/145450298)、[15](https://www.inaturalist.org/observations/110424396)
- 解消した点:
  - 体色がオリーブ褐色になり、背が暗く腹が淡い。
  - 黒い破線が、褐色の網目状のまだらになった。尾ビレにも暗い模様が入った。
  - 眼状斑に橙色の輪が付いた。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 頬の模様が渦巻き状に見える。写真2のような後ろへ流れる暗い筋2〜3本にするとよい。眼状斑の橙の輪は縁が整いすぎているので、少しぼかす。

## 05 elephantnose（エレファントノーズフィッシュ / *Gnathonemus petersii*）

**判定: 要修正（小）**

- 比較した写真: [4](https://www.inaturalist.org/observations/300195324)、[5](https://www.inaturalist.org/observations/33814664)
- 解消した点:
  - 白い帯が2本入った。
  - 突起が下へ曲がった。
  - 目が暗い小さい目になった。
- 悪化した点: なし。
- 修正点:
  1. 2本目の帯が後ろすぎる（背ビレの付け根の後端、尾柄の始まり）。写真4・5では2本が近く、2本目は背ビレと臀ビレの付け根の中ほどより前を通る。2本目を前へ寄せ、間の黒を狭くする。
- 任意: 帯の縁がまっすぐで白が一様なので、写真のように少し不規則にする。

## 06 ginkagami（ギンカガミ / *Mene maculata*）

**判定: 要修正（中）**

- 比較した写真: [3](https://www.inaturalist.org/observations/107550007)、[4](https://www.inaturalist.org/observations/323698605)、[8](https://www.inaturalist.org/observations/84555192)、[13](https://www.inaturalist.org/observations/298484882)
- 解消した点:
  - 背側の斑が増え、大小の混じる複数列になった。
- 悪化した点: **あり。** 斑が多すぎて濃く、くっきりした丸が並ぶため、描き足した水玉模様に見える（旧版は控えめでなじんでいた）。
- 修正点:
  1. 腹の下縁が深くなっていない（旧版と輪郭がほぼ同じ。体高は尾柄までの体長の約0.55で、写真3・13は約0.75〜0.8）。腹をもっと深く丸く張り出させる。
  2. 斑を減らして淡くし、2〜3列に。写真8のように縦長の斑を混ぜ、縁をぼかして地の色になじませる。

## 07 gengorobuna（ゲンゴロウブナ / *Carassius cuvieri*）

**判定: 合格**

- 比較した写真: [3](https://www.inaturalist.org/observations/400005080)、[9](https://www.inaturalist.org/observations/399497778)
- 解消した点:
  - 体高が1.5割ほど増え、頭の後ろが盛り上がった。写真3・9の体形に近い。ウロコやヒレの引き伸ばしの跡は目立たない。
- 悪化した点: なし。
- 残っている修正点: なし。

## 08 oikawa（オイカワ / *Zacco platypus*）

**判定: 合格**

- 比較した写真: [8](https://www.inaturalist.org/observations/415405373)、[14](https://www.inaturalist.org/observations/330575134)、[20](https://www.inaturalist.org/observations/406228287)
- 解消した点:
  - 横帯が消えて銀色になった（雌・非繁殖期の姿）。
  - 臀ビレが大きくなった。
  - 目が約2割小さくなった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 背ビレが低く寝ているので、写真14・20のように少し立てる（旧版から同じ）。体側中央のウロコの質感がやや薄い。雄の婚姻色にする案は採られていないが、batch-10 で選択肢として認めた形。

## 09 dojou（ドジョウ / *Misgurnus anguillicaudatus*）

**判定: 要修正（小）**

- 比較した写真: [9](https://www.inaturalist.org/observations/27357233)、[15](https://www.inaturalist.org/observations/325884860)
- 解消した点:
  - 背がオリーブ褐色、腹が淡色になり、色変わりのような橙黄色は解消した。
  - 尾ビレ付け根の上寄りに黒点が入った。
- 悪化した点: **あり。** 黒点が真っ黒な正円で縁が硬く、背の輪郭にかかっていて、貼り付けた点に見える。
- 修正点:
  1. 黒点を少し小さく淡くし、縁をぼかして不規則にする。輪郭から少し内側（写真15の位置）に置き、ウロコやまだらの質感が透けるようにする。

## 10 namazu（ナマズ / *Silurus asotus*）

**判定: 要修正（小）**

- 比較した写真: [2](https://www.inaturalist.org/observations/229464485)、[5](https://www.inaturalist.org/observations/343251851)、[9](https://www.inaturalist.org/observations/69450470)
- 解消した点:
  - あごの下のひげが2本（左右1対）になった。
  - 背ビレが体色と同じ色の、小さく丸い軟らかいヒレになった。
- 悪化した点: **あり。** 消した3本目のひげの付け根あたり（下あごの下の縁）に、小さい黒い点が残っている。
- 修正点:
  1. あごの下の黒い点を消す。

## 11 denkinamazu（デンキナマズ / *Malapterurus electricus*）

**判定: 要修正（小）**

- 比較した写真: [3](https://www.inaturalist.org/observations/261789390)、[9](https://www.inaturalist.org/observations/317980907)、[11](https://www.inaturalist.org/observations/188575476)、[13](https://www.inaturalist.org/observations/199667633)
- 解消した点:
  - 体色が灰褐色、腹が淡い桃色になった。
  - 尾ビレと臀ビレの縁が橙赤になり、尾柄に暗い帯と淡い帯が入った。
  - 目が小さい黒目になり、えらのめくれが消えた。
- 悪化した点: なし。
- 修正点:
  1. 尾ビレと臀ビレの内側が青灰色の一色のまま。写真3・11の尾ビレは内側が暗褐色〜黒で、外側だけが橙赤。内側に幅の広い暗色部（黒い斑も）を入れ、青みを抜く。
- 任意: 尾柄の帯は縦にきれいに並びすぎているので、縁を少し崩す。
