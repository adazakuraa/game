# 正投影イラストのレビュー batch-13

- 素材: `code-batch13.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の観察（1 種につき撮影者が重ならないように最大 16 枚。研究用グレードを優先）。写真はリポジトリに入れず、観察ページのリンクを載せる。「01-2」は「比較セット 01 の写真 2」。91・93 は見分けの参考に見た近縁種（91＝*Champsocephalus gunnari*、93＝*Amphiprion akallopisos*）。
- **写真の情報源は iNaturalist だけ。** 2 つ目の情報源のウィキメディア・コモンズは回数制限（HTTP 429）、GBIF の他機関の画像はこの環境の通信設定で、どちらも取得できなかった。
- 写真が少ない種: 01 セミクジラ（全身の水中写真なし）、05 タツノオトシゴ（4 件）、19 シャチブリ（2 件、水中なし）、20 ソコボウズ（2 件）。22 ヒシダイは陸揚げ・標本が中心。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。
- 本人コメントのある種は無い。

## 台帳との照合（画像の修正とは別）

- 16 キリンミノは、対象種の台帳 `factory/data/target-reconcile.json` に無い（`ledger.json` にはある）。画像は判定したが、対象かどうかは本人の確認が必要。台帳は直していない。
- 18 ターボンは、台帳の注記どおり一般的な表記が「ターポン」。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | semikujira | セミクジラ | 要修正（中） |
| 02 | amazonkawairuka | アマゾンカワイルカ | 要修正（小） |
| 03 | plesiosaurus | プレシオサウルス | 写真取得不可 |
| 04 | ichthyosaurus | イクチオサウルス | 写真取得不可 |
| 05 | tatsunootoshigo | タツノオトシゴ | 要修正（中） |
| 06 | kooriuo | コオリウオ | 要修正（中） |
| 07 | shirozake | サケ | 要修正（小） |
| 08 | suketoudara | スケトウダラ | 要修正（小） |
| 09 | shimofuritanabata | シモフリタナバタウオ | 要修正（中） |
| 10 | manjuishimochi | マンジュウイシモチ | 要修正（小） |
| 11 | murehatatate | ムレハタタテダイ | 合格 |
| 12 | yarikatagi | ヤリカタギ | 合格 |
| 13 | somewakeyakko | ソメワケヤッコ | 合格 |
| 14 | touaka | トウアカクマノミ | 要修正（大） |
| 15 | sejirokuma | セジロクマノミ | 要修正（大・別種の姿） |
| 16 | kirinmino | キリンミノ | 合格 |
| 17 | hirenagasuzu | ヒレナガスズメダイ（幼魚） | 合格 |
| 18 | taabon | ターボン | 要修正（小） |
| 19 | shachiburi | シャチブリ | 要修正（大） |
| 20 | sokobouzu | ソコボウズ | 要修正（中） |
| 21 | kibirematsukasa | キビレマツカサ | 合格 |
| 22 | hishidai | ヒシダイ | 要修正（中） |
| 23 | yoroiuo | ヨロイウオ | 要修正（大） |
| 24 | megisu | メギス | 要修正（中） |

## 01 semikujira（セミクジラ / *Eubalaena japonica*）

**判定: 要修正（中）**

- 比較した写真: [01-1](https://www.inaturalist.org/observations/150445110)、[01-3](https://www.inaturalist.org/observations/385795835)、[01-6](https://www.inaturalist.org/observations/334330449)
- 根拠:
  - 黒い体、背ビレが無いこと、頭のこぶ（ケロシティ）、太い胴は合う。
  - 真横の画像なのに尾ビレが上下 2 葉に大きく開き、魚の尾のように縦に見える。クジラの尾ビレは水平（01-3）。
  - 胸ビレは細長く先がとがる。骨格（01-6）の胸ビレは短く幅が広い。
  - 目の後ろの脇腹に大きなこぶの塊がある。海面写真（01-1）でこぶが並ぶのは頭の上面。
  - 全身を横から写した水中写真は取得できず、体形と口の線の確認は弱い。
- 修正点:
  1. 尾ビレを水平にし、真横では薄い 1 枚に見せる。
  2. 胸ビレを短く幅広の台形にする。
  3. 脇腹の大きなこぶの塊を消すか、目の上の頭部に寄せる。
  4. 口の線の弓なりをもう少し強くする（写真での裏付けは弱い）。

## 02 amazonkawairuka（アマゾンカワイルカ / *Inia geoffrensis*）

**判定: 要修正（小）**

- 比較した写真: [02-5](https://www.inaturalist.org/observations/304137418)、[02-6](https://www.inaturalist.org/observations/40335490)、[02-14](https://www.inaturalist.org/observations/315973288)、[02-16](https://www.inaturalist.org/observations/46539711)
- 根拠:
  - 細長い口、盛り上がった額、小さい目、低く長い背ビレ、大きい胸ビレ、灰色とピンクのまだらは合う。
  - 尾ビレが上下に分かれて縦向きに見える。イルカの尾ビレは水平。
- 修正点:
  1. 尾ビレを水平にし、真横では薄く見せる。

## 03 plesiosaurus（プレシオサウルス / *Plesiosaurus dolichodeirus*）

**判定: 写真取得不可**（絶滅した生き物で、生体の写真が存在しない。化石・骨格の写真もこの環境では取得できず、合否は付けない）

- 参考（画像を見ただけの所見で、資料との比較ではない）: 画像は小さい頭、長い首、4 枚の大きいヒレ、短い尾という首長竜の形。向こう側の 2 枚のヒレがずれて見えるので、立体化の素材としては真横からずれている。首と胴の長さの比などは化石の図と未照合。

## 04 ichthyosaurus（イクチオサウルス / *Ichthyosaurus communis*）

**判定: 写真取得不可**（絶滅した生き物で、生体の写真が存在しない。化石・骨格の写真もこの環境では取得できず、合否は付けない）

- 参考（画像を見ただけの所見で、資料との比較ではない）: 画像は細長い吻、大きい目、背ビレ、下の葉が大きい三日月形の尾という魚竜の形。向こう側のヒレは隠れていて、真横になっている。体の比率は化石の図と未照合。

## 05 tatsunootoshigo（タツノオトシゴ / *Hippocampus coronatus*）

**判定: 要修正（中）**

- 比較した写真: [05-1](https://www.inaturalist.org/observations/378669323)、[05-4](https://www.inaturalist.org/observations/270350843)、[05-2](https://www.inaturalist.org/observations/133338354)
- 根拠:
  - 直立姿勢、巻いた尾、長めの吻、体の節は合う。
  - この種の目印は頭の上の高い一本の冠（05-1、05-4）。画像は低い土台に細い枝状の突起が数本あるだけで、冠が目立たない。
  - 背中と目の上に房状のとげが多く、写真の低いこぶ状の突起より派手。別種のタツノオトシゴに寄って見える。
  - 写真は 4 件だけ。
- 修正点:
  1. 頭頂に、高く太い柱状の冠を 1 本立てる（やや後ろ向き）。
  2. 体と目の上の房状のとげを減らし、低いこぶにする。

## 06 kooriuo（コオリウオ / *Chaenocephalus aceratus*）

**判定: 要修正（中）**

- 比較した写真: [06-2](https://www.inaturalist.org/observations/146802060)、[06-3](https://www.inaturalist.org/observations/267874408)、[06-5](https://www.inaturalist.org/observations/323569164)、[06-6](https://www.inaturalist.org/observations/145361001)、[06-7](https://www.inaturalist.org/observations/35893298)
- 根拠:
  - へら状の長い吻、高い第 1 背ビレ、長い第 2 背ビレと尻ビレは合う。
  - 実物は灰褐色〜オリーブで暗色の太い帯があり、頭が大きく口が深く裂ける（06-5、06-6）。画像は銀青色の細身で、口の裂け目が浅い。
  - 実物の尾ビレの後ろの縁はほぼ直線（06-2、06-6）。画像は二叉。
  - 銀色の体は、参考に見た近縁の Champsocephalus gunnari（91-2、91-4）に寄る。
- 修正点:
  1. 体色を灰褐色にし、帯を濃くする。
  2. 頭を大きく深くし、口の裂け目を目の下まで伸ばす。
  3. 尾ビレを切れ込みの無い形にする。
  4. 胸ビレを大きな扇形にする。

## 07 shirozake（サケ / *Oncorhynchus keta*）

**判定: 要修正（小）**

- 比較した写真: [07-1](https://www.inaturalist.org/observations/195977411)、[07-6](https://www.inaturalist.org/observations/191658749)、[07-12](https://www.inaturalist.org/observations/4515625)、[07-13](https://www.inaturalist.org/observations/143245827)
- 根拠:
  - 体形、吻、産卵期の黄褐色に赤紫の模様は合う（成魚の婚姻色）。
  - 尾ビレに黒い斑点がはっきり並ぶ。サケ（シロザケ）は尾に目立つ黒点が無いのが他のサケ類との違い（07-13）。
  - 赤紫の模様が横一直線の帯に近い。写真は縦じま（雲状の横帯）がはっきりしている（07-1、07-6、07-13）。
- 修正点:
  1. 尾ビレの黒点を消す。
  2. 模様を、背側から腹側へ伸びる不規則な縦じまにする。

## 08 suketoudara（スケトウダラ / *Gadus chalcogrammus*）

**判定: 要修正（小）**

- 比較した写真: [08-4](https://www.inaturalist.org/observations/88552354)、[08-5](https://www.inaturalist.org/observations/104329431)、[08-9](https://www.inaturalist.org/observations/91178078)、[08-14](https://www.inaturalist.org/observations/90502585)、[08-16](https://www.inaturalist.org/observations/30912155)
- 根拠:
  - 背ビレ 3 基、尻ビレ 2 基、細長い体は合う。成魚の姿。
  - スケトウダラは下あごが上あごより前に出る（08-16）。画像は上あごの先が同じか前に出ている。
  - 目が小さめ。実物は頭に対して大きい（08-5、08-14）。
  - 模様が全身の細かい迷路状で、実物の不規則な暗色の斑や帯（08-9、08-14）より細かく均一。
- 修正点:
  1. 下あごを少し前に出す。
  2. 目を 1.2 倍ほど大きくする。
  3. 模様を大きめの斑が 2〜3 列に並ぶ形にし、地色を灰オリーブ寄りにする。

## 09 shimofuritanabata（シモフリタナバタウオ / *Calloplesiops altivelis*）

**判定: 要修正（中）**

- 比較した写真: [09-1](https://www.inaturalist.org/observations/247701611)、[09-4](https://www.inaturalist.org/observations/194696679)、[09-5](https://www.inaturalist.org/observations/260618589)、[09-11](https://www.inaturalist.org/observations/351431371)
- 根拠:
  - 卵形の体、大きい尾ビレ、長い腹ビレ、背ビレ後部の付け根の眼状斑、白点は合い、同定できる。
  - 背ビレと尻ビレが青い横じま。写真では背ビレ・尻ビレも体と同じ点の模様（09-1、09-4）。
  - 腹ビレに点が無い。写真の腹ビレは点が散る（09-4）。
  - 胸ビレが体に溶けて、独立した扇として見えない（09-4、09-11）。
  - 地色が赤茶で明るい。多くの写真は黒褐色。
- 修正点:
  1. 背ビレ・尻ビレの横じまをやめて白〜青の点にし、青は縁だけにする。
  2. 腹ビレに点を入れる。
  3. 胸ビレを淡い黄色の条がある半透明の扇にする。
  4. 地色を黒褐色に寄せる。

## 10 manjuishimochi（マンジュウイシモチ / *Sphaeramia nematoptera*）

**判定: 要修正（小）**

- 比較した写真: [10-3](https://www.inaturalist.org/observations/1831275)、[10-7](https://www.inaturalist.org/observations/255756400)、[10-12](https://www.inaturalist.org/observations/202941217)、[10-13](https://www.inaturalist.org/observations/370334919)
- 根拠:
  - 黄色い頭、橙赤の目、黒帯、後半の赤茶の斑点、伸びる第 2 背ビレは合う。
  - 黒帯の幅が広すぎる（体長の約 1/4。写真はもっと細い：10-3、10-7）。
  - 体がやや細長い。写真は体高が高く丸い（10-7、10-12）。
- 修正点:
  1. 黒帯を今の 2/3 ほどの幅にする。
  2. 体高を 1 割ほど増やす。

## 11 murehatatate（ムレハタタテダイ / *Heniochus diphreutes*）

**判定: 合格。**

- 比較した写真: [11-3](https://www.inaturalist.org/observations/333690073)、[11-5](https://www.inaturalist.org/observations/204362288)、[11-7](https://www.inaturalist.org/observations/71545738)、[11-14](https://www.inaturalist.org/observations/127923229)
- 根拠:
  - 短い吻、白く長い背ビレの糸、2 本の黒帯、後ろの帯が尻ビレの後端の角まで届く点（近縁のハタタテダイとの違い）、黄色い背ビレ後部と尾ビレが合う。真横・成魚。

## 12 yarikatagi（ヤリカタギ / *Chaetodon trifascialis*）

**判定: 合格。**

- 比較した写真: [12-2](https://www.inaturalist.org/observations/187981289)、[12-8](https://www.inaturalist.org/observations/137132381)、[12-12](https://www.inaturalist.org/observations/384506040)
- 根拠:
  - 細長い卵形、「く」の字の細い横線、白い縁のある黒い眼帯、黒い尾ビレと黄色い縁、橙の背縁が 12-8 とよく合う。

## 13 somewakeyakko（ソメワケヤッコ / *Centropyge bicolor*）

**判定: 合格。**

- 比較した写真: [13-4](https://www.inaturalist.org/observations/317882910)、[13-7](https://www.inaturalist.org/observations/409967508)、[13-10](https://www.inaturalist.org/observations/149842635)、[13-14](https://www.inaturalist.org/observations/341212472)
- 根拠:
  - 前半の黄、後半の濃青、目の上の青黒い鞍、黄色い尾ビレ・胸ビレ・腹ビレ、境目の位置が合う。背ビレのとげが立っている程度の違いは問題ない。

## 14 touaka（トウアカクマノミ / *Amphiprion polymnus*）

**判定: 要修正（大）**

- 比較した写真: [14-2](https://www.inaturalist.org/observations/11064710)、[14-8](https://www.inaturalist.org/observations/241761445)、[14-13](https://www.inaturalist.org/observations/205199076)、[14-16](https://www.inaturalist.org/observations/337683814)
- 根拠:
  - 頭の白帯、体の中ほどの斜めの白帯、黒褐色の体、橙の吻は合う。
  - 尾ビレが黄色で中央に黒い丸がある。どの写真にもこの模様は無い。写真の尾は黒く、外側が白く縁取られる（14-2、14-8、14-13、14-16）。
- 修正点:
  1. 尾ビレを黒地に白い縁取りにする（黄色と黒丸を消す）。
  2. 中ほどの白帯は、背ビレに入り込む鞍形を保つ。

## 15 sejirokuma（セジロクマノミ / *Amphiprion sandaracinos*）

**判定: 要修正（大・別種の姿）**

- 比較した写真: [15-8](https://www.inaturalist.org/observations/366265989)、[15-11](https://www.inaturalist.org/observations/370266033)、[15-16](https://www.inaturalist.org/observations/92708145)、[93-4](https://www.inaturalist.org/observations/332415243)、[93-10](https://www.inaturalist.org/observations/246481938)
- 根拠:
  - セジロクマノミ（A. sandaracinos）は白い線が上唇から背を通って尾の付け根まで続き、尾も橙〜黄色（15-8、15-16）。
  - 画像は白線が額で止まって唇に届かず、尾が青白い。これは近縁の A. akallopisos の特徴（93-4、93-10）。画像は別種の姿になっている。
- 修正点:
  1. 白線を上唇の先端まで伸ばし、少し太くする。
  2. 尾ビレを橙黄色にする（青白い色をやめる）。
  3. 背ビレの灰青色も橙黄色寄りにする。

## 16 kirinmino（キリンミノ / *Dendrochirus zebra*）

**判定: 合格。**

- 比較した写真: [16-4](https://www.inaturalist.org/observations/264922910)、[16-5](https://www.inaturalist.org/observations/99199213)、[16-12](https://www.inaturalist.org/observations/53826851)、[16-16](https://www.inaturalist.org/observations/190715003)
- 根拠:
  - 縞のある背ビレのとげと先の皮弁、扇形の胸ビレ、点のある透明な背ビレ後部・尻ビレ・尾ビレ、尾の付け根の白い帯、目の上の突起が合う。胸ビレを体に沿って広げた形も写真にある。

## 17 hirenagasuzu（ヒレナガスズメダイ（幼魚） / *Neoglyphidodon nigroris*）

**判定: 合格。**

- 比較した写真: [17-1](https://www.inaturalist.org/observations/10618849)、[17-3](https://www.inaturalist.org/observations/66274497)、[17-6](https://www.inaturalist.org/observations/259320739)、[17-15](https://www.inaturalist.org/observations/41379097)
- 根拠:
  - 指定どおり幼魚の姿。鮮やかな黄色に黒い縦帯 2 本（帯の位置も一致）、伸びた尾ビレの上下の葉、大きい目が合う。

## 18 taabon（ターボン / *Megalops atlanticus*）

**判定: 要修正（小）**

- 比較した写真: [18-4](https://www.inaturalist.org/observations/91800256)、[18-5](https://www.inaturalist.org/observations/34636394)、[18-7](https://www.inaturalist.org/observations/251498371)、[18-8](https://www.inaturalist.org/observations/62898831)
- 根拠:
  - 上向きの口、大きい鱗と目、背ビレから伸びる糸、鎌形の尻ビレ、深く二叉した尾ビレは合い、同定は正しい。
  - 体が細く、若魚の体形に近い。大きな個体は体高が高い（18-4、18-8）。
- 修正点:
  1. 体高を 2 割ほど増やす。
  2. 下あごをもう少し突き出し、口を上向きにする。

## 19 shachiburi（シャチブリ / *Ateleopus japonicus*）

**判定: 要修正（大）**

- 比較した写真: [19-1](https://www.inaturalist.org/observations/100063521)、[19-2](https://www.inaturalist.org/observations/395473937)
- 根拠:
  - 長く先細る尾、尾とつながる尻ビレ、糸状の腹ビレは合う。
  - シャチブリは口より前に張り出す、丸くて半透明ぎみの吻がある（19-1）。画像は口が先端にあり、この吻が無い。
  - 目が白く飛び出し、死んだ標本のように見える。
  - 体色が濃い黒紫一色。19-1 は灰桃〜褐色。
  - 写真は 2 件だけで、水中写真は無い（19-1 は計測台の標本）。
- 修正点:
  1. 口の上に丸く張り出すゼラチン質の吻を作り、口を下向きにする。
  2. 目は黒い瞳のある、埋まった目にする。
  3. 体色を桃色がかった灰褐色にし、ヒレを暗色にする。

## 20 sokobouzu（ソコボウズ / *Spectrunculus grandis*）

**判定: 要修正（中）**

- 比較した写真: [20-1](https://www.inaturalist.org/observations/197628070)、[20-2](https://www.inaturalist.org/observations/202573185)
- 根拠:
  - 丸い頭、小さい目、尾とつながる背ビレ・尻ビレは合う。
  - 水中写真は全身がほぼ一様な白〜淡いベージュ（20-1、20-2）。画像は頭だけ白く、胴が褐色。
  - 背ビレが体の中ほどから目立ち始める。20-1 では頭のすぐ後ろから始まる。
  - のどの下の白い糸が多く、ひげのかたまりに見える。
- 修正点:
  1. 全身を淡い灰白〜ベージュにそろえる。
  2. 背ビレを胸ビレの上あたりから始める。
  3. 腹ビレの糸は左右 1 組に見える程度に減らす。

## 21 kibirematsukasa（キビレマツカサ / *Myripristis chryseres*）

**判定: 合格。**

- 比較した写真: [21-1](https://www.inaturalist.org/observations/81094423)、[21-4](https://www.inaturalist.org/observations/330198640)、[21-7](https://www.inaturalist.org/observations/244176219)
- 根拠:
  - 橙赤の体、黄色い背ビレ後部・尻ビレ・尾ビレ・腹ビレと白い前縁、えらの黒い帯、大きい目が 21-4 とよく合う。

## 22 hishidai（ヒシダイ / *Antigonia capros*）

**判定: 要修正（中）**

- 比較した写真: [22-3](https://www.inaturalist.org/observations/63793622)、[22-6](https://www.inaturalist.org/observations/181716976)、[22-9](https://www.inaturalist.org/observations/236036376)、[22-11](https://www.inaturalist.org/observations/102530012)
- 根拠:
  - ひし形の体、突き出た小さい口、大きい目、桃赤色、長い背ビレ・尻ビレは合う。
  - 体高が足りない。写真はヒレを除いた体高が体長と同じかやや大きい（22-6、22-11）。画像は体長の約 8 割。
  - 写真は陸揚げ・標本が中心。
- 修正点:
  1. 体高を 1.2〜1.3 倍にする（背の頂点を高く、腹も深く）。
  2. 腹ビレと尻ビレの前に硬いとげを見せる。

## 23 yoroiuo（ヨロイウオ / *Centriscus scutatus*）

**判定: 要修正（大）**

- 比較した写真: [23-3](https://www.inaturalist.org/observations/413675357)、[23-6](https://www.inaturalist.org/observations/324639479)、[23-8](https://www.inaturalist.org/observations/149938154)、[23-11](https://www.inaturalist.org/observations/216112818)
- 根拠:
  - 薄い刀のような体、長い管状の吻、体側の褐色の線は合う。
  - 後端に長いとげ（背ビレの第 1 棘）が無い。写真ではどの個体も体の後ろへ長く鋭いとげが伸びる（23-6、23-8）。画像は尾ビレで終わっている。ヨロイウオの見た目で一番の特徴なので必須。
- 修正点:
  1. 体の後端に、体の線の延長として長いとげを足す。
  2. 尾ビレと第 2 背ビレは、とげの付け根の下側へずらす。
  3. 写真は頭を下にした立ち泳ぎ。画像は水平のままでよいが、ゲーム側で頭を下にする。

## 24 megisu（メギス / *Labracinus cyclophthalmus*）

**判定: 要修正（中）**

- 比較した写真: [24-1](https://www.inaturalist.org/observations/335170721)、[24-2](https://www.inaturalist.org/observations/386831851)、[24-5](https://www.inaturalist.org/observations/393378471)、[24-16](https://www.inaturalist.org/observations/148808493)
- 根拠:
  - 細長い体、長い背ビレ、丸い尾ビレ、赤い体と暗点の列、頭の青い線は合う。
  - 後半に太い白帯が 4 本あり、尾の付け根から尾ビレが白〜藤色。写真にこの配色は無い。帯があっても体全体に並ぶ淡い細帯（24-1、24-2）。尾ビレは赤〜暗赤色。
- 修正点:
  1. 白帯 4 本をやめ、全身に淡い細帯を薄く並べるか、無地の赤にする。
  2. 尾ビレと体の後半を赤にする。
  3. 体高を少し増やす（24-2）。

## まとめ

| 判定 | 件数 | No. |
| --- | --- | --- |
| 合格 | 6 | 11、12、13、16、17、21 |
| 要修正 | 16 | 01、02、05、06、07、08、09、10、14、15、18、19、20、22、23、24 |
| 写真取得不可 | 2 | 03、04 |
| 対象外 | 0 | — |

要修正の内訳: 大 4（14、15、19、23）、中 7（01、05、06、09、20、22、24）、小 5（02、07、08、10、18）。
