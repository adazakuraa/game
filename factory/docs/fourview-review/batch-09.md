# 正投影イラストのレビュー batch-09

- 素材: `code-batch9.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の観察（1 種につき撮影者が重ならないように最大 16 枚。研究用グレード。研究用が 6 件未満の種はグレード指定なし）。画像は iNaturalist の公開データ（AWS の inaturalist-open-data、ライセンス付き写真）だけを使った。写真はリポジトリに入れず、観察ページのリンクを載せる。「01-2」は「比較セット 01 の写真 2」。
- **写真の情報源は iNaturalist だけ。** `static.inaturalist.org` はこの環境の通信設定で拒否されるため、全権利保留の写真は見ていない。
- 水中写真が少なく、陸揚げ・水面上の写真に頼った種: 02 オオカミウオ（すべて陸上）、05 オヒョウ、22 コノシロ、23 ヨツメウオ（多くが水面の上から）。01 ダンゴウオは 6 枚、06 ナンキョクカジカは 5 枚しかない。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。

## 学名の食い違い（画像の修正とは別に確認が必要）

manifest と台帳（`factory/data/target-reconcile.json`）の学名が違う種が 4 つある。台帳は直していない。

| No. | 和名 | manifest | 台帳（正） | 照合結果 |
| --- | --- | --- | --- | --- |
| 01 | ダンゴウオ | *Eumicrotremus awae* | *Lethotremus awae* | 同じ魚の属の扱いの違い。iNaturalist は manifest、GBIF は台帳の名を有効名としている。修正不要 |
| 06 | ナンキョクカジカ | *Gobionotothen gibberifrons* | Nototheniidae（科） | 台帳は「種は決められない」としている。今回は manifest の種の写真と比べた |
| 07 | コクハンアラ | *Plectropomus areolatus* | *Plectropomus laevis* | **台帳が正しい。** *areolatus* の和名はオオアオノメアラ（iNaturalist） |
| 09 | マダラタルミ | *Lutjanus rivulatus* | *Macolor niger* | **台帳が正しい。** *rivulatus* の和名はナミフエダイ（iNaturalist） |

07 と 09 は画像も manifest の学名側の魚（別種）になっている。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。manifest に本人コメントのある種も無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | dangouo | ダンゴウオ | 要修正（中） |
| 02 | ookamiuo | オオカミウオ | 要修正（中） |
| 03 | gomafuazarashi | ゴマフアザラシ | 合格 |
| 04 | seiuchi | セイウチ | 合格 |
| 05 | ohyou | オヒョウ | 要修正（中） |
| 06 | nankyokukajika | ナンキョクカジカ | 合格 |
| 07 | kokuhanara | コクハンアラ | **要修正（大・別種）** |
| 08 | aochibiki | アオチビキ | 要修正（小） |
| 09 | madaratarumi | マダラタルミ | **要修正（大・別種）** |
| 10 | yokosimakurodai | ヨコシマクロダイ | 要修正（中） |
| 11 | tengudai | テングダイ | 合格 |
| 12 | tsubameuo | ツバメウオ | 合格 |
| 13 | isomaguro | イソマグロ | 合格 |
| 14 | sumirenaga | スミレナガハナダイ | 合格 |
| 15 | hanagonbe | ハナゴンベ | 要修正（中） |
| 16 | kudagonbe | クダゴンベ | 合格 |
| 17 | sukashitenjiku | スカシテンジクダイ | 合格 |
| 18 | hatampo | ミナミハタンポ | 要修正（小） |
| 19 | kotohiki | コトヒキ | 要修正（中） |
| 20 | kusafugu | クサフグ | 合格 |
| 21 | sabahi | サバヒー | 合格 |
| 22 | konoshiro | コノシロ | 要修正（小） |
| 23 | yotsumeuo | ヨツメウオ | 要修正（小） |
| 24 | itoyo | イトヨ | 要修正（中） |

## 01 dangouo（ダンゴウオ）

**判定: 要修正（中）。**

- 比較した写真: [01-2](https://www.inaturalist.org/observations/222758719)、[01-4](https://www.inaturalist.org/observations/315863274)、[01-5](https://www.inaturalist.org/observations/358237293)
- 根拠: 実物は頭が大きい球形の体で、背の盛り上がりは小さい。画像は体が前後に長く尾柄がくびれ、四角く大きい帆のような背ビレが立ち、目が小さい。
- 修正点:
  - 体を短く高くし、丸い団子形にする（全長の半分以上を頭と胴の球が占める）。
  - 第1背ビレを小さく低い丸いこぶにする。
  - 目を大きめにする。腹の吸盤を少しのぞかせる。
  - 体色の赤は 01-2・01-4 と合うので残す。

## 02 ookamiuo（オオカミウオ）

**判定: 要修正（中）。**

- 比較した写真: [02-3](https://www.inaturalist.org/observations/25199297)、[02-6](https://www.inaturalist.org/observations/8938544)、[02-7](https://www.inaturalist.org/observations/381842593)、[02-10](https://www.inaturalist.org/observations/360113383)（すべて陸上）
- 根拠: 実物は暗褐色に濃淡のまだらや斑点があり、頭は大きく丸く張り出し、唇が厚い。画像は淡い灰紫色で、頭が低く小さく見え、口もおとなしい。長い背ビレ・臀ビレ、大きい胸ビレ、独立した小さい尾ビレは合っている。
- 修正点:
  - 体色を暗い赤褐色〜こげ茶にし、ぼんやりした横帯か斑点を入れる。
  - 頭を大きくし、額を丸く急に立ち上げる。
  - 唇を厚くし、口先に太い犬歯を少し見せる。

## 03 gomafuazarashi（ゴマフアザラシ）

**判定: 合格。**

- 比較した写真: [03-3](https://www.inaturalist.org/observations/29781800)、[03-5](https://www.inaturalist.org/observations/219020916)、[03-11](https://www.inaturalist.org/observations/109000754)、[03-13](https://www.inaturalist.org/observations/190091841)
- 根拠: 銀灰色の地に大小の黒褐色の斑、淡い腹、長いひげ、黒く大きめの目が一致する。畳んだ前肢と後ろへそろえた後肢は泳ぐ姿として自然。

## 04 seiuchi（セイウチ）

**判定: 合格。**

- 比較した写真: [04-2](https://www.inaturalist.org/observations/180695142)、[04-8](https://www.inaturalist.org/observations/125831989)、[04-12](https://www.inaturalist.org/observations/140368923)、[04-14](https://www.inaturalist.org/observations/74038535)
- 根拠: 2 本の牙、ひげの生えた幅広い口元、小さい目、首まわりのしわとこぶ、褐色の体、ひれ状の四肢が一致する。
- 任意の手直し: 実物のひげ（04-2、04-12）は画像より長く淡い色。

## 05 ohyou（オヒョウ、真上）

**判定: 要修正（中）。**

- 比較した写真: [05-3](https://www.inaturalist.org/observations/173101078)、[05-6](https://www.inaturalist.org/observations/279339592)、[05-9](https://www.inaturalist.org/observations/392699460)、[05-12](https://www.inaturalist.org/observations/275373887)、[05-15](https://www.inaturalist.org/observations/393230202)
- 根拠: 実物は右目側を上にすると、口は大きく斜めに裂けて腹側（頭を上にした画像では右）の縁に開き、2 つの目は前後にずれて並ぶ。体は細長いひし形で、背ビレ・臀ビレの中ほどが角張る。尾ビレは中央がくぼむ。画像は目が左右対称に並び、口が吻の先端にあり、ヒレの外形が丸い楕円で、尾ビレの中央が少し突き出る。
- 修正点:
  - 目を左右対称にせず、斜めにずらす。
  - 口を右側の縁に斜めに大きく描く。
  - 背ビレは左側で目の近くから始める。
  - 体を少し細くし、ヒレの最も張る所を角張らせる。
  - 尾ビレの後ろの縁をゆるい三日月形にくぼませる。
  - 右上の縁から飛び出る小さいヒレ（裏側の胸ビレに見える）は消す。
  - 暗い地色に淡い斑点は合っている（05-3、05-9）。

## 06 nankyokukajika（ナンキョクカジカ）

**判定: 合格。** 台帳は種を決めていないので、*G. gibberifrons* として比べた。

- 比較した写真: [06-1](https://www.inaturalist.org/observations/45839265)、[06-2](https://www.inaturalist.org/observations/323569158)、[06-3](https://www.inaturalist.org/observations/154338733)、[06-5](https://www.inaturalist.org/observations/346490194)
- 根拠: 頭の上に出た目、大きい口、斑模様の大きい胸ビレ、2 つの背ビレ、長い臀ビレ、黄褐色の網目模様が一致する。
- 任意の手直し: 目の赤い輪は写真（06-1）より鮮やか。写真は 5 枚だけ。

## 07 kokuhanara（コクハンアラ）

**判定: 要修正（大・別種）。画像はコクハンアラ（*Plectropomus laevis*）ではなく、オオアオノメアラ（*P. areolatus*）に近い姿。**

- 比較した写真: 本来の種 [07-1](https://www.inaturalist.org/observations/147032423)、[07-4](https://www.inaturalist.org/observations/141754660)、[07-8](https://www.inaturalist.org/observations/306889426)／画像に近い種 [07b-4](https://www.inaturalist.org/observations/262803666)、[07b-6](https://www.inaturalist.org/observations/352283821)、[07b-11](https://www.inaturalist.org/observations/124077268)
- 根拠: コクハンアラの代表的な姿は、白い体に太い黒の鞍状斑が 5 本ほど、ヒレが黄色（07-1、07-8）。暗色型は黒っぽい体に細かい青点（07-4）。画像の、青い丸点が全身に密に並ぶ淡い体は、どちらにも当たらない。
- 修正点（黒斑型を推奨。和名の由来の姿）:
  - 白い地に、眼を通る帯と背から腹の中ほどへ下りる黒い鞍状斑を約 5 本入れる。
  - 吻と唇、背ビレ・尾ビレ・臀ビレ・胸ビレ・腹ビレを黄色にする。尾ビレに小さい黒点を散らす。
  - 青点の密な模様と、ヒレの黒い縁取りは消す。
  - 体の輪郭と尾ビレの形は使える。

## 08 aochibiki（アオチビキ）

**判定: 要修正（小）。**

- 比較した写真: [08-1](https://www.inaturalist.org/observations/185845633)、[08-5](https://www.inaturalist.org/observations/78027596)、[08-10](https://www.inaturalist.org/observations/1195241)、[08-16](https://www.inaturalist.org/observations/246588095)
- 根拠: 細長い体、二叉した尾ビレ、大きい口は合う。実物は青緑〜灰緑色で、背ビレの棘の部分を立てて泳ぐ写真では根元寄りに黒い斑が並ぶ（08-5、08-16）。画像は銀灰色で、背ビレの前半が畳まれてほとんど見えない。
- 修正点:
  - 背側を青緑〜灰緑にする。
  - 背ビレの棘の部分を少し立て、後ろ寄りの棘の根元に黒斑を数個入れる。
  - 目の前から鼻孔へ伸びる溝を入れる。

## 09 madaratarumi（マダラタルミ）

**判定: 要修正（大・別種）。画像はナミフエダイ（*Lutjanus rivulatus*）の姿。**

- 比較した写真: 本来の種の成魚 [09-7](https://www.inaturalist.org/observations/405417511)、[09-9](https://www.inaturalist.org/observations/380478600)、[09-13](https://www.inaturalist.org/observations/403484055)／画像の種 [09b-10](https://www.inaturalist.org/observations/339697610)、[09b-15](https://www.inaturalist.org/observations/234312983)
- 根拠: 画像の、頭の青い波線模様、厚い唇、鱗の白点、黄色いヒレは 09b-10 のナミフエダイと一致する。マダラタルミの成魚は黒灰色で、ヒレも暗い。
- 修正点（成魚）:
  - 体を黒灰色〜暗灰褐色にし、鱗にうっすら濃淡のまだらを入れる。
  - ヒレも暗色にする。黄色と青い波線は消す。
  - 体高のある体と、丸く急な額にする。
  - 成魚の写真は 16 枚中 3〜4 枚だけ（残りは白黒の幼魚）。

## 10 yokosimakurodai（ヨコシマクロダイ）

**判定: 要修正（中）。成魚の特徴が弱く、若い魚に寄っている。**

- 比較した写真: [10-4](https://www.inaturalist.org/observations/136504943)、[10-7](https://www.inaturalist.org/observations/279198040)、[10-13](https://www.inaturalist.org/observations/106538269)
- 根拠: 暗い背に白い横線が数本出る姿は実物にもある（10-13）。しかし成魚（10-4、10-7）は銀灰色が基調で、額が丸く張り出し、唇の周りと目の後ろが黄色い。画像は吻がとがり気味で体が小ぶりの楕円、尾ビレと下側のヒレが鮮やかな黄と赤。
- 修正点:
  - 額を丸く盛り上げ、吻を鈍くする。
  - 地色を銀灰色にし、背の帯はぼんやりさせる。
  - 唇と目の後ろに黄色を入れる。
  - 尾ビレは灰〜淡い桃色にして縁を暗くする。
  - 胸ビレの根元の黒は残し、赤は弱める。

## 11 tengudai（テングダイ）

**判定: 合格。**

- 比較した写真: [11-5](https://www.inaturalist.org/observations/218284365)、[11-7](https://www.inaturalist.org/observations/221488459)、[11-9](https://www.inaturalist.org/observations/405102744)、[11-16](https://www.inaturalist.org/observations/143156907)
- 根拠: 斜めの黒帯の本数と位置、高く立つ黄色い背ビレ、黄色い尾ビレ・臀ビレ・胸ビレ、黒い腹ビレ、突き出た吻と厚い唇が一致する。下あごの細かいひげは写真からは確認できなかった。

## 12 tsubameuo（ツバメウオ）

**判定: 合格。**

- 比較した写真: [12-5](https://www.inaturalist.org/observations/345326449)、[12-11](https://www.inaturalist.org/observations/360717166)、[12-14](https://www.inaturalist.org/observations/292157011)
- 根拠: 円盤形の体、目を通る帯と胸の帯、胸ビレの下の大きい黒点（*P. teira* の特徴）、黄色い腹ビレ、縁の暗い背ビレ・臀ビレが一致する。成魚の姿。

## 13 isomaguro（イソマグロ）

**判定: 合格。**

- 比較した写真: [13-3](https://www.inaturalist.org/observations/147653601)、[13-9](https://www.inaturalist.org/observations/134590194)、[13-12](https://www.inaturalist.org/observations/243837894)、[13-14](https://www.inaturalist.org/observations/148376068)
- 根拠: 波打つ側線、第2背ビレと臀ビレの白い先端、小離鰭、三日月形の尾ビレ、大きい目が一致する。第1背ビレを畳んだ姿は泳ぐ写真と合う。
- 任意の手直し: 口を少し開けて歯を見せ、口の裂け目を目の中ほどの下まで伸ばすと、より分かりやすい（13-9）。

## 14 sumirenaga（スミレナガハナダイ、雄）

**判定: 合格。**

- 比較した写真: [14-2](https://www.inaturalist.org/observations/137256296)、[14-3](https://www.inaturalist.org/observations/256230156)、[14-10](https://www.inaturalist.org/observations/37260948)
- 根拠: 赤紫の体、胴の四角い白紫の斑、背ビレ後部の赤い斑、尾ビレ上下端の青と黄、長い青紫の腹ビレが一致する。雄の姿。

## 15 hanagonbe（ハナゴンベ）

**判定: 要修正（中）。**

- 比較した写真: [15-3](https://www.inaturalist.org/observations/3134538)、[15-4](https://www.inaturalist.org/observations/343265694)、[15-15](https://www.inaturalist.org/observations/416864564)
- 根拠: 橙〜桃色の体、鰓蓋の黄色い点、糸状に伸びる尾ビレは合う。実物は体高がかなりあって背が弓なりに盛り上がり、黄色い線が目の周りから額にも放射状に走る。画像は細長いハナダイ形で、黄色い線が目の下の 2 本だけ。
- 修正点:
  - 体高を上げ、背を丸く盛り上げる（体高を体長の半分近くに）。
  - 目の周りから額・頬へ黄色い線と点を増やす。
  - 腹ビレの紫を淡くする。

## 16 kudagonbe（クダゴンベ）

**判定: 合格。**

- 比較した写真: [16-1](https://www.inaturalist.org/observations/21138266)、[16-7](https://www.inaturalist.org/observations/187749777)、[16-16](https://www.inaturalist.org/observations/411614971)
- 根拠: 細長い吻、赤い格子模様、背ビレの棘の先の房、大きい目が一致する。

## 17 sukashitenjiku（スカシテンジクダイ）

**判定: 合格。**

- 比較した写真: [17-4](https://www.inaturalist.org/observations/170656798)、[17-12](https://www.inaturalist.org/observations/152430673)、[17-15](https://www.inaturalist.org/observations/334409292)、[17-16](https://www.inaturalist.org/observations/419749573)
- 根拠: 透けた細長い体、2 つの背ビレ、大きい目、尾の付け根の黒点、頭から体側の光る筋が一致する。
- 任意の手直し: 写真の個体は体高が画像と同じか少し高い。尾ビレの先の黒は写真では小さく、上下の差は確認できなかった。

## 18 hatampo（ミナミハタンポ）

**判定: 要修正（小）。**

- 比較した写真: [18-2](https://www.inaturalist.org/observations/194645626)、[18-4](https://www.inaturalist.org/observations/223795060)、[18-8](https://www.inaturalist.org/observations/298596505)、[18-9](https://www.inaturalist.org/observations/18938312)
- 根拠: 体形、大きい目、背ビレ先端の黒、長い臀ビレ、二叉した尾ビレは合う。比べた写真の臀ビレは淡いか青白い縁取りで、画像のような前端のはっきりした黒斑は見えない。
- 修正点: 臀ビレ前端の黒斑を消し、縁を淡い色にする。ほかは残す。

## 19 kotohiki（コトヒキ）

**判定: 要修正（中）。**

- 比較した写真: [19-5](https://www.inaturalist.org/observations/102402441)、[19-6](https://www.inaturalist.org/observations/168456498)、[19-10](https://www.inaturalist.org/observations/276945091)
- 根拠: 実物の黒い縦帯は、下へたわむ弓形の曲線 3 本。背ビレの棘の部分に大きい黒斑がある（19-6、19-10）。画像の帯はほぼ直線で途中が切れ、背ビレが畳まれて黒斑が無い。尾ビレの黒い筋は合う。
- 修正点:
  - 縦帯を途切れない弓形 3 本にし、一番下の帯は尾ビレ中央へつなげる。
  - 背ビレの棘の部分を立て、大きい黒斑を入れる。
  - 体高を少し高くする。

## 20 kusafugu（クサフグ）

**判定: 合格。**

- 比較した写真: [20-1](https://www.inaturalist.org/observations/384544083)、[20-11](https://www.inaturalist.org/observations/335331832)、[20-14](https://www.inaturalist.org/observations/147600085)
- 根拠: 褐色の背の白い小点、胸ビレの後ろと背ビレの根元の黒斑、白い腹、黄色い尾ビレ、橙の虹彩が一致する。

## 21 sabahi（サバヒー）

**判定: 合格。**

- 比較した写真: [21-1](https://www.inaturalist.org/observations/82050031)、[21-8](https://www.inaturalist.org/observations/76109058)、[21-11](https://www.inaturalist.org/observations/245648497)
- 根拠: 銀色の紡錘形、大きい目、小さい口、体の中ほどの背ビレ 1 つ、後ろ寄りの小さい臀ビレ、大きく二叉した尾ビレが一致する。

## 22 konoshiro（コノシロ）

**判定: 要修正（小）。**

- 比較した写真: [22-1](https://www.inaturalist.org/observations/382902708)、[22-9](https://www.inaturalist.org/observations/229618173)、[22-13](https://www.inaturalist.org/observations/323405864)
- 根拠: 肩の黒斑、体側の点の列、背ビレ最後の糸状の軟条、黄色みのある尾ビレは合う。実物は吻が丸く鈍く、口は小さくて下あごが前に出ない。体も画像より少し高い。
- 修正点: 吻を丸くし、上あごが下あごにかぶさる口にする。体高を 1 割ほど高くする。

## 23 yotsumeuo（ヨツメウオ）

**判定: 要修正（小）。**

- 比較した写真: [23-1](https://www.inaturalist.org/observations/345078410)、[23-5](https://www.inaturalist.org/observations/40199874)、[23-8](https://www.inaturalist.org/observations/113290771)
- 根拠: 頭の上に突き出て上下に分かれた目、細長い体、後ろ寄りの小さい背ビレ、丸い尾ビレは合う。真横がよく分かる 23-1 では、体側に細い暗色の線が何本も並ぶ。画像は太い黒帯 1 本と白線。側面の写真は実質 23-1 の 1 枚。
- 修正点: 太い黒帯を、細い暗色の縦線 4 本前後に置き換える。

## 24 itoyo（イトヨ）

**判定: 要修正（中）。**

- 比較した写真: [24-3](https://www.inaturalist.org/observations/282058441)、[24-8](https://www.inaturalist.org/observations/142742226)
- 根拠: 実物の背の棘は、前の 2 本が大きく、3 本目は小さくて第2背ビレのすぐ前に付く。第2背ビレと臀ビレは基底が長い。画像は大きい棘が 3 本等間隔で前に寄り、第2背ビレとの間が空き、背ビレが短い。腹の下に余分な小さい棘が 2 つある。
- 修正点:
  - 3 本目の棘を小さくして第2背ビレの直前へ移す。
  - 第2背ビレを前へ伸ばして基底を長くする。
  - 腹の余分な棘を消し、臀ビレ直前の小さい 1 本だけにする。
  - 体色（非繁殖期の姿）はそのままでよい。

## まとめ

| 判定 | 件数 | No. |
| --- | --- | --- |
| 合格 | 11 | 03、04、06、11、12、13、14、16、17、20、21 |
| 要修正 | 13 | 01、02、05、07、08、09、10、15、18、19、22、23、24 |
| 写真取得不可 | 0 | — |
| 対象外 | 0 | — |
