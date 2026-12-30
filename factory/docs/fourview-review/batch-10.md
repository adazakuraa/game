# 正投影イラストのレビュー batch-10

- 素材: `code-batch10.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の観察（原則として研究用グレード。撮影者が重ならないように 1 種最大 16 枚。AWS の inaturalist-open-data にあるライセンス付き写真）。亜種の 18 はグレード指定なし。写真はリポジトリに入れず、観察ページのリンクを載せる。「01-3」は「比較セット 01 の写真 3」。
- **写真の情報源は iNaturalist だけ。** Wikimedia Commons は取得が制限（HTTP 429、縮小画像のホストは通信設定で拒否）され、1 枚も見ていない。
- 水中写真が少なく、陸揚げ・水槽・採集ケースの写真に頼った種が多い。特に 04・07・09・24 は条件が悪い（07 の *schrenckii* は 8 枚、09 は 8 枚、24 は 13 枚だけ）。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。
- 22・23 は背景が中間の灰色で、他の 22 枚（濃い灰色）と違う。切り抜きの工程が背景色を前提にする場合は確認が必要。

## 学名の食い違い（画像の修正とは別に確認が必要）

台帳（`factory/data/target-reconcile.json`）と manifest の学名が違う種。台帳は直していない。和名は iNaturalist の日本語名で照合した。

| No. | 和名 | manifest | 台帳（正） | 照合結果 |
| --- | --- | --- | --- | --- |
| 07 | チョウザメ | *Acipenser schrenckii* | *Acipenser medirostris* | **台帳が正しい。** *schrenckii* の和名はアムールチョウザメ |
| 12 | ウグイ | *Tribolodon hakonensis* | *Pseudaspius hakonensis* | 同じ魚の属の扱いの違い。修正不要 |
| 22 | ギギ | *Tachysurus tokiensis* | *Tachysurus nudiceps* | **台帳が正しい。** *tokiensis* の和名はギバチ。画像はギギの姿 |

ほかに、iNaturalist は 15 の *Hemibarbus barbus* を *H. labeo* に、16 の *Opsariichthys platypus* を *Zacco platypus* にまとめている（台帳と manifest は一致）。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。manifest に本人コメントのある種も無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | bora | ボラ | 合格 |
| 02 | teppouuo | テッポウウオ | 要修正（小） |
| 03 | himetsubameuo | ヒメツバメウオ | 要修正（中） |
| 04 | ginkagami | ギンカガミ | 要修正（小） |
| 05 | kurohoshimanjuu | クロホシマンジュウダイ | 合格 |
| 06 | maanago | マアナゴ | 合格 |
| 07 | chouzame | チョウザメ | **要修正（大・台帳と別の種）** |
| 08 | amia | アミア | 要修正（中） |
| 09 | elephantnose | エレファントノーズフィッシュ | 要修正（中） |
| 10 | silverarowana | シルバーアロワナ | 合格 |
| 11 | piraruku | ピラルクー | 合格 |
| 12 | ugui | ウグイ | 合格 |
| 13 | gengorobuna | ゲンゴロウブナ | 要修正（小） |
| 14 | koi | コイ | 合格 |
| 15 | nigoi | ニゴイ | 合格 |
| 16 | oikawa | オイカワ | 要修正（中） |
| 17 | nishikigoi-p12 | ニシキゴイ | 合格 |
| 18 | nipponbaratanago | ニッポンバラタナゴ | 合格 |
| 19 | hakuren | ハクレン | 合格 |
| 20 | honmoroko | ホンモロコ | 合格 |
| 21 | dojou | ドジョウ | 要修正（中） |
| 22 | gigi | ギギ | 合格 |
| 23 | namazu | ナマズ | 要修正（小） |
| 24 | denkinamazu | デンキナマズ | 要修正（中） |

## 01 bora（ボラ）

**判定: 合格。**

- 比較した写真: [01-3](https://www.inaturalist.org/observations/8899738)、[01-6](https://www.inaturalist.org/observations/219215519)、[01-16](https://www.inaturalist.org/observations/1808184)
- 根拠: 細長い体、背は青灰色で腹は銀白、体側の細い縦縞、離れた 2 基の背ビレ、二叉した尾ビレ、高い位置の胸ビレと付け根の暗色点が一致する。背ビレを低くした遊泳姿で自然。

## 02 teppouuo（テッポウウオ）

**判定: 要修正（小）。**

- 比較した写真: [02-2](https://www.inaturalist.org/observations/2682803)、[02-8](https://www.inaturalist.org/observations/321013010)、[02-10](https://www.inaturalist.org/observations/310722112)、[02b-1](https://www.inaturalist.org/observations/40273263)、[02b-6](https://www.inaturalist.org/observations/4927332)
- 根拠: 種の体形、後方の背ビレ、黒く縁取られた臀ビレ、黄色い尾ビレは合う。ただし体側の斑が「短・長・短・長」と交互に並び、近縁の *Toxotes chatareus*（02b）の並びに寄っている。*T. jaculatrix* の写真は、長めのくさび形の帯が 4〜5 本。
- 修正点:
  - 体側上部の短い斑（背中央の小さい斑と胸ビレ付け根の小点）を消し、長めのくさび形の帯 4〜5 本と尾柄の 1 斑にする。

## 03 himetsubameuo（ヒメツバメウオ）

**判定: 要修正（中）。**

- 比較した写真: [03-4](https://www.inaturalist.org/observations/17372313)、[03-6](https://www.inaturalist.org/observations/4977478)、[03-11](https://www.inaturalist.org/observations/36628922)、[03-13](https://www.inaturalist.org/observations/263867820)
- 根拠: 銀色のひし形の体と黄色い背ビレ、背ビレ先端の黒は合う。画像は背ビレと臀ビレが長い鎌形に伸び、尾ビレも深く二叉して黒く縁取られる。成魚の写真では突出部は短い三角で、尾ビレは浅いくぼみ、黒い縁は目立たない。
- 修正点:
  - 背ビレと臀ビレの先を今の半分ほどの長さにする。
  - 尾ビレの切れ込みを浅くし、黒い縁を消す。
  - 臀ビレの黄色を背ビレより淡くする（先端の黒は残す）。

## 04 ginkagami（ギンカガミ）

**判定: 要修正（小）。**

- 比較した写真: [04-3](https://www.inaturalist.org/observations/107550007)、[04-6](https://www.inaturalist.org/observations/84555192)、[04-14](https://www.inaturalist.org/observations/298484882)
- 根拠: 上向きの口、腹の薄い張り出し、長い腹ビレの糸、二叉した尾ビレは合う。ただし腹の張りが浅く（体高が尾柄までの体長の 6 割弱。写真は 7 割前後）、背の暗斑が小さい丸の 1〜2 列で単調。
- 修正点:
  - 腹の下縁をもっと深く丸く張り出させる。
  - 背側の暗斑を大小・縦長の混じる 2〜3 列にする。

## 05 kurohoshimanjuu（クロホシマンジュウダイ）

**判定: 合格。**

- 比較した写真: [05-9](https://www.inaturalist.org/observations/71473084)、[05-12](https://www.inaturalist.org/observations/3779669)、[05-15](https://www.inaturalist.org/observations/65669388)
- 根拠: 角張った円盤形の体、急な額、小さい口、全身の黒い丸斑、背ビレ軟条部と臀ビレの丸い張り出し、切形の尾ビレが一致する。任意の手直し: 大型個体（05-15）は斑がもう少し小さく密。背ビレの棘は少し立ててもよい。

## 06 maanago（マアナゴ）

**判定: 合格。**

- 比較した写真: [06-2](https://www.inaturalist.org/observations/150546086)、[06-3](https://www.inaturalist.org/observations/323199915)、[06-4](https://www.inaturalist.org/observations/348234596)
- 根拠: 体側に点列をなす白い側線孔、黒く縁取られた背ビレ・臀ビレ、胸ビレ、灰褐色の背と白い腹が一致する。成魚の姿。

## 07 chouzame（チョウザメ）

**判定: 要修正（大・台帳と別の種）。**

- 比較した写真: [07-1](https://www.inaturalist.org/observations/137126239)、[07-4](https://www.inaturalist.org/observations/258102793)、[07-5](https://www.inaturalist.org/observations/405427295)、[07b-3](https://www.inaturalist.org/observations/23257215)、[07b-11](https://www.inaturalist.org/observations/259500531)、[07b-16](https://www.inaturalist.org/observations/65051137)
- 根拠: **台帳のチョウザメは *Acipenser medirostris*。manifest の *A. schrenckii* はアムールチョウザメ。** 画像の灰褐色で白い細点がある体は *schrenckii* 寄りで、*medirostris* の暗いオリーブ色の背、淡い腹、体側下部の縞がない。4 本のひげ、長い吻、上葉の長い尾ビレは合う。
- 修正点:
  - どちらの種にするかを台帳に合わせる（台帳どおりなら以下）。
  - 体色を暗いオリーブ緑にし、体側下部と腹の中央に淡色と暗色の縦帯を入れる。
  - 背と体側の硬鱗を、丸いこぶではなく先の尖った形で明瞭にする。

## 08 amia（アミア）

**判定: 要修正（中）。**

- 比較した写真: [08-7](https://www.inaturalist.org/observations/110359936)、[08-13](https://www.inaturalist.org/observations/145450298)、[08-15](https://www.inaturalist.org/observations/110424396)
- 根拠: 長い背ビレ、丸い尾ビレ、円筒形の体、尾柄上部の眼状斑は合う。画像は全身が薄い藤色で、黒い不規則な破線が散る。実物はオリーブ褐色〜こげ茶で、網目状・帯状のまだらがある。
- 修正点:
  - 体色をオリーブ褐色にし、背は暗く腹は淡くする。
  - 黒い破線をやめ、網目状のぼんやりしたまだらにする。尾ビレにも暗い帯を入れる。
  - 頬の暗い筋を 2〜3 本にする。眼状斑を残すなら橙色の輪を付ける（雄の姿）。

## 09 elephantnose（エレファントノーズフィッシュ）

**判定: 要修正（中）。**

- 比較した写真: [09-4](https://www.inaturalist.org/observations/300195324)、[09-5](https://www.inaturalist.org/observations/33814664)
- 根拠: 体形、後方で向かい合う背ビレと臀ビレ、細い尾柄、二叉した尾ビレは合う。背ビレと臀ビレの間の **白い 2 本の帯がほぼ無い**。長い突起は細い直線の棒で、目は白紫に光って見える。実物の突起は下あごの先から下向きに曲がる。
- 修正点:
  - 背ビレ〜臀ビレの間に、はっきりした白〜クリーム色の帯を 2 本（間は黒）入れる。
  - 突起を下あごから出る少し太いものにし、先を下へ曲げる。
  - 目を暗い瞳の小さい目にする。

## 10 silverarowana（シルバーアロワナ）

**判定: 合格。**

- 比較した写真: [10-4](https://www.inaturalist.org/observations/312735045)、[10-7](https://www.inaturalist.org/observations/39044145)、[10-12](https://www.inaturalist.org/observations/9282444)
- 根拠: 大きい鱗の銀色の体、上向きの大きい口と前に伸びる 2 本のひげ、後半の長い背ビレと臀ビレ、小さい丸い尾ビレ、長い胸ビレが一致する。

## 11 piraruku（ピラルクー）

**判定: 合格。**

- 比較した写真: [11-3](https://www.inaturalist.org/observations/45992303)、[11-6](https://www.inaturalist.org/observations/61990520)、[11-8](https://www.inaturalist.org/observations/232119193)
- 根拠: 扁平で硬い頭、長い円筒形の体、後方に寄った背ビレと臀ビレ、丸い小さい尾ビレ、大きい鱗、後半の赤い鱗縁が一致する。赤みは個体差の範囲。

## 12 ugui（ウグイ）

**判定: 合格。**

- 比較した写真: [12-9](https://www.inaturalist.org/observations/348293770)、[12-13](https://www.inaturalist.org/observations/410410657)、[12-14](https://www.inaturalist.org/observations/329408128)
- 根拠: 細長い体、尖り気味の吻と下向きの口、細かい鱗、背の褐色と銀白の腹、橙がかる胸ビレ・腹ビレ、二叉した尾ビレが一致する（非繁殖期の姿）。任意の手直し: 体側の黄色い筋は写真より目立つので、暗い縦帯に寄せるとよい。虹彩は青白より銀黄色。

## 13 gengorobuna（ゲンゴロウブナ）

**判定: 要修正（小）。**

- 比較した写真: [13-3](https://www.inaturalist.org/observations/400005080)、[13-5](https://www.inaturalist.org/observations/364611774)、[13-9](https://www.inaturalist.org/observations/399497778)
- 根拠: ひげの無い口、長い基底の背ビレ、二叉した尾ビレ、銀〜黄褐色の体色は合う。体高が尾柄までの体長の約 0.37 で、写真（約 0.41〜0.45）より低く、特徴の高い体形が弱い。
- 修正点:
  - 背ビレ起点の体高を 1〜2 割増やし、頭の後ろを盛り上げる。

## 14 koi（コイ）

**判定: 合格。**

- 比較した写真: [14-2](https://www.inaturalist.org/observations/94217953)、[14-6](https://www.inaturalist.org/observations/260055342)、[14-13](https://www.inaturalist.org/observations/182259386)
- 根拠: 2 対のひげ、下向きの口、大きい網目の鱗、長い背ビレ、黄褐色の体と橙がかる下側のヒレが一致する（野生型）。背ビレは畳み気味だが自然な範囲。

## 15 nigoi（ニゴイ）

**判定: 合格。**

- 比較した写真: [15b-1](https://www.inaturalist.org/observations/357977132)、[15b-2](https://www.inaturalist.org/observations/33585655)、[15b-13](https://www.inaturalist.org/observations/341353673)
- 根拠: 長い吻、短いひげ、細長い体、腹ビレより前から始まる三角の背ビレ、銀灰色の網目、二叉した尾ビレが一致する。比較写真は iNaturalist が同じ名にまとめる *H. labeo*（コウライニゴイを含む）なので、唇の形など両者の細部の差は確認していない。

## 16 oikawa（オイカワ）

**判定: 要修正（中）。**

- 比較した写真: [16-3](https://www.inaturalist.org/observations/91936730)、[16-4](https://www.inaturalist.org/observations/76887884)、[16-8](https://www.inaturalist.org/observations/319493157)、[16-10](https://www.inaturalist.org/observations/249609195)
- 根拠: 体形と二叉した尾ビレは合うが、目が大きく、臀ビレが小さく、淡い横帯があるだけで、未成魚に見える。成魚は臀ビレが大きく長く、雄（16-3、16-4）は青緑の横帯と橙のヒレが出る。
- 修正点:
  - オイカワと分かる成魚の雄にするのを勧める（青緑の横帯、桃〜橙の腹とヒレ、大きく伸びた臀ビレ）。
  - 雌や非繁殖期にする場合は、横帯を消して銀色にし、臀ビレを大きくする。
  - どちらでも目を 1〜2 割小さくする。

## 17 nishikigoi-p12（ニシキゴイ）

**判定: 合格。**

- 比較した写真: [17-6](https://www.inaturalist.org/observations/39966272)、[17-10](https://www.inaturalist.org/observations/255732391)、[17-14](https://www.inaturalist.org/observations/267816603)
- 根拠: コイの体形、口ひげ、白地にはっきりした緋斑（頭と背の段模様）は紅白として妥当。品種の模様は真上の写真 1 枚（17-14）でしか比べていない。

## 18 nipponbaratanago（ニッポンバラタナゴ）

**判定: 合格。**

- 比較した写真: [18k-4](https://www.inaturalist.org/observations/388398941)、[18k-5](https://www.inaturalist.org/observations/382249603)、[18k-9](https://www.inaturalist.org/observations/358871359)
- 根拠: 高い菱形の体、赤い目、婚姻色の雄、背ビレの後ろから始まる青い縦線、黒く縁取られた赤い臀ビレ、白い縁の無い腹ビレが亜種 *kurumeus* の写真と一致する。任意の手直し: 背ビレは黒一色より、鰭条に沿う明暗を入れると写真に近い。

## 19 hakuren（ハクレン）

**判定: 合格。**

- 比較した写真: [19-6](https://www.inaturalist.org/observations/259912809)、[19-12](https://www.inaturalist.org/observations/173588143)、[19-14](https://www.inaturalist.org/observations/152169442)
- 根拠: 口の高さより低い目、上向きの大きい口、細かい鱗の銀色の体、小さい背ビレ、腹の張り、二叉した尾ビレが一致する。

## 20 honmoroko（ホンモロコ）

**判定: 合格。**

- 比較した写真: [20-4](https://www.inaturalist.org/observations/329333520)、[20-5](https://www.inaturalist.org/observations/390410521)、[20-9](https://www.inaturalist.org/observations/338849566)
- 根拠: 細長い体、斜め上向きの口と短いひげ、体側の暗い縦帯、二叉した尾ビレが一致する。任意の手直し: 体側中央の縦帯を 1 本はっきりさせる。

## 21 dojou（ドジョウ）

**判定: 要修正（中）。**

- 比較した写真: [21-6](https://www.inaturalist.org/observations/160472728)、[21-10](https://www.inaturalist.org/observations/27357233)、[21-15](https://www.inaturalist.org/observations/278184576)、[21-16](https://www.inaturalist.org/observations/325884860)
- 根拠: 10 本のひげ、円筒形の体、丸い尾ビレ、細かい斑点は合う。画像は全身が明るい橙黄色で、色変わり（ヒドジョウ）のように見える。尾ビレ付け根の上の黒点も無い。
- 修正点:
  - 背をオリーブ褐色、腹を淡色にする。
  - 尾ビレ付け根の上寄りに小さい黒点を入れる。

## 22 gigi（ギギ）

**判定: 合格。**

- 比較した写真: [22-2](https://www.inaturalist.org/observations/402437087)、[22-12](https://www.inaturalist.org/observations/333562199)、[22-14](https://www.inaturalist.org/observations/338593395)、[22b-3](https://www.inaturalist.org/observations/330970761)
- 根拠: **画像は台帳のギギ（*Tachysurus nudiceps*）の姿で、ギバチではない。** 8 本のひげ、立つ背ビレ、脂ビレ、深く二叉した尾ビレが一致する。ギバチ（22b-3）は尾ビレの切れ込みが浅い。任意の手直し: 淡い黄褐色のまだらを薄く入れる。上あごの長いひげは後ろへ流す。

## 23 namazu（ナマズ）

**判定: 要修正（小）。**

- 比較した写真: [23-2](https://www.inaturalist.org/observations/229464485)、[23-5](https://www.inaturalist.org/observations/343251851)、[23-10](https://www.inaturalist.org/observations/69450470)
- 根拠: 平たい頭、下あごが出る口、長い臀ビレが小さい尾ビレに続く形、暗い背と淡い腹は合う。あごの下に短いひげが 3 本見え、成魚の 2 対（上あご 1 対・下あご 1 対）より多い。背ビレは斑の板が立ったように見える。
- 修正点:
  - 下あごのひげを 1 対にする（側面で 1〜2 本）。
  - 背ビレを体色と同じ色の、小さく丸みのある軟らかいヒレにする。

## 24 denkinamazu（デンキナマズ）

**判定: 要修正（中）。**

- 比較した写真: [24-4](https://www.inaturalist.org/observations/261789390)、[24-9](https://www.inaturalist.org/observations/317980907)、[24-11](https://www.inaturalist.org/observations/188575476)
- 根拠: 太い筒形の体、背ビレが無く後方の脂ビレ、丸い尾ビレ、6 本のひげ、黒い斑は合う。画像は青灰色で、目が白く濁り、えらの辺りに白いめくれがある。尾ビレは淡い一色。
- 修正点:
  - 体色を灰褐〜オリーブにし、腹は淡い桃色にする。
  - 尾ビレと臀ビレの縁を橙赤にし、尾柄に暗い帯と淡い帯を入れる。
  - 目を小さい黒目にし、えらのめくれを消して滑らかにする。

## 件数

- 合格: 13
- 要修正: 11（大 1、中 6、小 4）
- 写真取得不可: 0
- 対象外: 0
