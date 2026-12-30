# 正投影イラストのレビュー batch-06

- 素材: `code-batch6.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の研究用グレードの観察（撮影者が重ならないように、1 種につき最大 12 枚。タカベは 4 枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号。水中写真のほか、水槽・釣り上げた個体の写真も含む。
- **写真の情報源は iNaturalist だけ。** Wikimedia Commons はタカベで試したが、回数制限（429）で取得できなかった。
- Web 検索は、1・8・10・14・17・19 番の確認に使った。引用した内容は検索の要約で、元ページは開いて確かめていない。10・14・17 番は検索で裏付けが取れず、写真の見た目だけで判定した。
- 真横でない写真が多いので、比率は目測。
- 修正の大きさ: 大＝種・成長段階の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。
- manifest の本人コメント（prior）は 24 種とも空。

## 学名の食い違い（画像の修正とは別に確認が必要）

manifest と台帳（`factory/data/target-reconcile.json`）の学名が違う種がある。台帳は直していない。

| No. | 和名 | manifest | 台帳 | 照合した結果 |
| --- | --- | --- | --- | --- |
| 01 | ゴンズイ | *Plotosus lineatus* | *P. japonicus* | **台帳が正しい。** iNaturalist の和名は *P. japonicus*＝ゴンズイ、*P. lineatus*＝ミナミゴンズイ。画像の模様はどちらにも当てはまる |
| 21 | タカベ | *Labracoglossa argentiventris* | *L. argenteiventris* | 綴りの違いだけ。iNaturalist は台帳の綴り |

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | gonzui | ゴンズイ | 要修正（小） |
| 02 | matsukasa | マツカサウオ | 合格 |
| 03 | matoudai | マトウダイ | 合格 |
| 04 | itachiuo | イタチウオ | 要修正（中） |
| 05 | kue | クエ | 要修正（小） |
| 06 | suzuki | スズキ | 要修正（小） |
| 07 | kihassoku | キハッソク | 合格 |
| 08 | isaki | イサキ | 要修正（中） |
| 09 | madai | マダイ | 要修正（小） |
| 10 | takanohadai | タカノハダイ | 要修正（小） |
| 11 | ishigakidai | イシガキダイ | 要修正（中） |
| 12 | knifejaw | イシダイ | 合格 |
| 13 | kasago | カサゴ | 合格 |
| 14 | shirakodai | シラコダイ | 要修正（小） |
| 15 | kagokakidai | カゴカキダイ | **要修正（大）** |
| 16 | oyabicha | オヤビッチャ | 合格 |
| 17 | umitanago | ウミタナゴ | 要修正（小） |
| 18 | ira | イラ | 要修正（中） |
| 19 | dekobugaraa | オハグロベラ | 要修正（小） |
| 20 | kobudai | コブダイ | 合格 |
| 21 | takabe | タカベ | 要修正（小） |
| 22 | mejina | メジナ | 要修正（小） |
| 23 | kinubari | キヌバリ | 合格 |
| 24 | soushihagi | ソウシハギ | 要修正（小） |

## 01 gonzui（ゴンズイ / *Plotosus lineatus*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/116075679)、[写真4](https://www.inaturalist.org/observations/10737668)、[写真5](https://www.inaturalist.org/observations/13757872)、[写真8](https://www.inaturalist.org/observations/9293250)、[写真12](https://www.inaturalist.org/observations/4946855)
- 参考（*P. japonicus*）: [写真1](https://www.inaturalist.org/observations/384543992)、[写真4](https://www.inaturalist.org/observations/344901696)、[写真5](https://www.inaturalist.org/observations/388992019)
- 根拠:
  - 体の2本の白い縦帯、第2背ビレ・尾ビレ・尻ビレがつながる後半身、第1背ビレの棘は写真4・5・12と一致する。
  - 台帳の学名 *P. japonicus* の写真（下の「参考」）でも、体形と2本の帯は同じに見える。成魚、真横、目の大きさは妥当。
  - ヒゲが多い。ゴンズイのヒゲは4対で、片側は4本。画像は上に3本、下に7本前後で、合わせて10本ほどある。写真5・8で見えるヒゲはこれより少ない。
  - 胸ビレは体に貼り付いている。写真5・8は斜め下に開いている（任意の手直し）。
- 修正点:
  1. ヒゲを片側4本（鼻1、上顎1、下顎2）にする。奥側を見せる場合でも、合計8本まで。

## 02 matsukasa（マツカサウオ / *Monocentris japonica*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/421218568)、[写真7](https://www.inaturalist.org/observations/123518682)、[写真9](https://www.inaturalist.org/observations/11035414)
- 根拠:
  - 黄色い体に大きな鱗の黒い網目、下顎の黒い部分、丸い頭、透明な第2背ビレ・尻ビレ・尾ビレは写真1・9と一致する。成魚。体形、目の大きさ、真横の向きは妥当。
  - 第1背ビレの太い棘は低く畳まれている。写真1は立てている。泳ぐ姿として畳んだ状態は許容（3Dで立てる動きを付けるなら任意で描き足す）。

## 03 matoudai（マトウダイ / *Zeus faber*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/251442716)、[写真5](https://www.inaturalist.org/observations/37741872)、[写真11](https://www.inaturalist.org/observations/322637914)
- 根拠:
  - 白い縁のある大きな黒斑、長く伸びる背ビレの糸状部、大きな受け口、長い腹ビレ、扇形の尾ビレは写真5・11と一致する。
  - 胸ビレの小さく丸い付け根は、拡大すると写真5にも同じ形がある。成魚。真横、目の大きさは妥当。

## 04 itachiuo（イタチウオ / *Brotula multibarbata*）

**判定: 要修正（中）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/103341524)、[写真4](https://www.inaturalist.org/observations/118150201)、[写真5](https://www.inaturalist.org/observations/40301)、[写真6](https://www.inaturalist.org/observations/253311664)、[写真11](https://www.inaturalist.org/observations/107746015)、[写真12](https://www.inaturalist.org/observations/140011828)
- 根拠:
  - 同定は合っている。褐色の体、吻と下顎のヒゲ、喉の糸状の腹ビレは写真1・5と一致する。成魚。
  - 後半身の形が違う。画像は尾の端まで体高が落ちず、丸い櫂（かい）の形。写真5・11・12は尾に向かって細くなり、尾の先は小さくすぼまる。
  - ヒレの縁が鮮やかな黄色の太めの線になっている。写真4・6・12の縁は白っぽい細い線。
  - 頭の後ろの橙色の丸い点は、写真に無い。
- 修正点:
  1. 後半身を尾に向けて細くし、尾の先を小さく丸くする。
  2. ヒレの縁を白〜ごく薄い黄色の細い線にする。
  3. 頭の橙色の点を消す。

## 05 kue（クエ / *Epinephelus bruneus*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/343780532)、[写真4](https://www.inaturalist.org/observations/324178570)、[写真5](https://www.inaturalist.org/observations/368563363)、[写真10](https://www.inaturalist.org/observations/219133573)
- 根拠:
  - 同定は合っている。褐色の地に淡い斜めの帯と斑、下顎が出る大きな口、丸みのある尾ビレは写真2・5・10と一致する。成魚の姿。目、真横の向きは妥当。
  - 体が細長い。画像は全長が体高の約4.3倍。写真4・10の成魚は約3.2〜3.5倍（目測）。
  - 淡い帯が細く、点が多い。写真2・5は帯の幅がもう少し広い（任意）。
- 修正点:
  1. 体高を2割ほど増やす。とくに背ビレの前半の下を高くする。

## 06 suzuki（スズキ / *Lateolabrax japonicus*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/396087975)、[写真8](https://www.inaturalist.org/observations/315012950)、[写真11](https://www.inaturalist.org/observations/109448346)
- 根拠:
  - 銀色の体、暗い背、二叉の尾ビレ、2つに分かれた背ビレは写真2・11と一致する。成魚の姿。真横の向きは妥当。
  - 口が小さい。画像の上顎の後ろ端は目の前縁の下あたりで終わる。写真2・11は目の中央〜後ろ寄りの下まで届く。
  - 虹彩が青く、死んだ魚の目のように見える。写真2・8・11の目は黒い瞳に銀〜黄色の虹彩。
  - 体はやや細い（全長が体高の約5倍。写真11は約4.6倍、目測）。第1背ビレはほぼ畳まれ、泳ぐ姿としては許容。
- 修正点:
  1. 上顎を目の後ろ寄りの下まで伸ばす。
  2. 目を黒い瞳と銀色の虹彩にする。
  3. 体高を1割ほど増やす（任意）。

## 07 kihassoku（キハッソク / *Diploprion bifasciatum*）

**判定: 合格**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/266885665)、[写真7](https://www.inaturalist.org/observations/8018380)、[写真8](https://www.inaturalist.org/observations/39878947)
- 根拠:
  - 黄色い体、目を通る黒い帯、体の中央の太い黒帯、大きな斜めの口、丸い第2背ビレ・尻ビレ・尾ビレは写真3・8と一致する。成魚。体形、目、真横の向きは妥当。
  - 棘のある第1背ビレは畳まれている。写真7も泳ぐときは低い。

## 08 isaki（イサキ / *Parapristipoma trilineatum*）

**判定: 要修正（中）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/84564833)、[写真6](https://www.inaturalist.org/observations/330350046)、[写真10](https://www.inaturalist.org/observations/405102750)
- 根拠:
  - 同定は合っている。体形、二叉の暗い尾ビレ、黄色みのある胸ビレは写真2・6と一致する。真横の向きは妥当。
  - はっきりした3本の褐色の縦帯は、若い魚の模様。[Honda の釣り図鑑](https://www.honda.co.jp/fishing/picture-book/isaki/)の検索要約でも、縞は幼魚の特徴。写真2・6の大きい個体は縞がほとんど見えず、暗いオリーブ色の背と銀色の腹。
  - 成魚の指定（manifest に段階の指定なし）として、模様が若すぎる。目もやや大きい。
  - ゲームで見分けやすくするためにあえて縞を残す場合は、この指摘は採らなくてよい（本人の判断）。
- 修正点:
  1. 縦帯を薄くし、背は暗いオリーブ褐色にする。帯はうっすら残る程度にする。
  2. 目をわずかに小さくする。

## 09 madai（マダイ / *Pagrus major*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/383618498)、[写真2](https://www.inaturalist.org/observations/244659963)、[写真4](https://www.inaturalist.org/observations/310615830)、[写真5](https://www.inaturalist.org/observations/199270597)、[写真8](https://www.inaturalist.org/observations/329501519)、[写真12](https://www.inaturalist.org/observations/344614705)
- 根拠:
  - 淡い赤色の体、背の青い小点、目の上の青い線、二叉の尾ビレ、立った背ビレは写真1・4・8と一致する。成魚。体形、目、真横の向きは妥当。
  - 尾ビレの後ろの縁に黒い縁取りが無い。写真2・5は二叉の内側の縁が黒い。下葉の先の白は画像にもある。
- 修正点:
  1. 尾ビレの後縁（二叉の内側）に細い黒の縁取りを付ける。下葉の下の縁は白のままにする。

## 10 takanohadai（タカノハダイ / *Goniistius zonatus*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/382903227)、[写真4](https://www.inaturalist.org/observations/123541709)、[写真5](https://www.inaturalist.org/observations/392139699)
- 根拠:
  - 同定は合っている。斜めの褐色の帯、えら蓋の黒斑、尾ビレの多数の白点は写真2・4・5と一致する。成魚。目、真横の向きは妥当。
  - 胸ビレが丸い扇形だけになっている。写真2は下側の条が太く、膜から長く突き出る。
  - 背ビレの棘の部分が低く寝ている。写真5は高く立っていて、前の方の棘が長い。
- 修正点:
  1. 胸ビレの下側に、太くて膜より長く伸びる条を数本付ける。
  2. 背ビレの棘の部分をもう少し立てる。

## 11 ishigakidai（イシガキダイ / *Oplegnathus punctatus*）

**判定: 要修正（中）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/338421139)、[写真4](https://www.inaturalist.org/observations/36462656)、[写真9](https://www.inaturalist.org/observations/202249243)、[写真10](https://www.inaturalist.org/observations/239401960)
- 根拠:
  - 同定は合っている。全身の黒い斑点、くちばし状の口元、後ろが角張った背ビレと尻ビレは写真2・4と一致する。成魚。目、真横の向きは妥当。
  - 斑点が小さくまばらで、地が青白すぎる。写真2・10は大きい斑が密に並ぶ豹柄で、地の白は網目のように細い。写真4・9の大きい個体は点が細かいが、全体は灰褐色で暗い。
  - 体がやや細長い（全長が体高の約2.5倍。写真2は約2.1倍、目測）。背ビレの軟条部も低い。
- 修正点:
  1. 斑点を大きく密にし、地を青白から灰白〜灰褐色にする。
  2. 体高を1割ほど増やし、背ビレの軟条部の前を高くする。

## 12 knifejaw（イシダイ / *Oplegnathus fasciatus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/169149662)、[写真4](https://www.inaturalist.org/observations/140940453)、[写真7](https://www.inaturalist.org/observations/256693913)、[写真12](https://www.inaturalist.org/observations/344876911)
- 根拠:
  - 目を通る帯を含む7本の黒帯、くちばし状の口、黒い胸ビレと腹ビレ、角張った背ビレと尻ビレは写真4・7・12と一致する。縞のはっきりした若い成魚の姿（老成した雄は写真1のように黒くなる）。体形、目、真横の向きは妥当。

## 13 kasago（カサゴ / *Sebastiscus marmoratus*）

**判定: 合格**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/382612632)、[写真4](https://www.inaturalist.org/observations/89053576)、[写真5](https://www.inaturalist.org/observations/384772778)、[写真10](https://www.inaturalist.org/observations/358575756)
- 根拠:
  - 赤褐色のまだら、白い小点、頭の小さな皮弁、高い背ビレの棘、大きな胸ビレ、丸い尾ビレは写真4・5と一致する。成魚。体形、大きな目、真横の向きは妥当。

## 14 shirakodai（シラコダイ / *Chaetodon nippon*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/358877053)、[写真3](https://www.inaturalist.org/observations/324178547)、[写真9](https://www.inaturalist.org/observations/406001345)
- 根拠:
  - 同定は合っている。クリーム色の体、灰色の顔、後ろの暗褐色の幅広い帯、背ビレと尻ビレの白い縁は写真1・3・9と一致する。成魚。体形、目、真横の向きは妥当。
  - 尾ビレの後ろに、はっきりした黒い帯が描かれている。写真1・3・9の尾ビレは黄色で、後ろは透明（背景が透ける）。黒い帯は確認できない。
- 修正点:
  1. 尾ビレの黒い帯を消し、黄色から透明な後縁にする。

## 15 kagokakidai（カゴカキダイ / *Microcanthus strigatus*）

**判定: 要修正（大）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/271024665)、[写真3](https://www.inaturalist.org/observations/193970561)、[写真4](https://www.inaturalist.org/observations/341080948)、[写真7](https://www.inaturalist.org/observations/416664540)、[写真8](https://www.inaturalist.org/observations/398342698)、[写真9](https://www.inaturalist.org/observations/382142409)、[写真10](https://www.inaturalist.org/observations/147895110)、[写真11](https://www.inaturalist.org/observations/338683766)
- 根拠:
  - 体形、斜め〜縦に走る黒い縞の並び、とがった吻は写真2・3と一致する。目、真横の向きは妥当。
  - **体色が違う。** 画像は白〜銀色の地。写真2・3・4・7・8・9・11は黄色の地に黒い縞。白く見えるのは写真10（夜に強い光で撮った釣果）くらい。
  - 尾ビレが灰色。写真3・9は透けた淡い黄色。
- 修正点:
  1. 地色を黄色にする（背と腹の下がとくに黄色）。
  2. 背ビレの棘の部分、腹ビレ、尻ビレ、尾ビレにも黄色を入れる。縞の位置は今のままでよい。

## 16 oyabicha（オヤビッチャ / *Abudefduf vaigiensis*）

**判定: 合格**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/206269349)、[写真5](https://www.inaturalist.org/observations/282497513)、[写真8](https://www.inaturalist.org/observations/99599448)、[写真10](https://www.inaturalist.org/observations/102900898)
- 根拠:
  - 5本の暗い横帯、背の黄色、胸ビレの付け根の黒点、深い二叉の尾ビレは写真4・8・10と一致する。成魚。体形、目、真横の向き、開き気味のヒレは妥当。

## 17 umitanago（ウミタナゴ / *Ditrema temminckii*）

**判定: 要修正（小）**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/251851998)、[写真7](https://www.inaturalist.org/observations/183047761)、[写真8](https://www.inaturalist.org/observations/408874368)、[写真9](https://www.inaturalist.org/observations/271185086)、[写真10](https://www.inaturalist.org/observations/412968194)
- 根拠:
  - 同定は合っている。高い体、長く続く背ビレ、二叉の尾ビレ、小さな口は写真7・9と一致する。成魚。体形、目、真横の向きは妥当。
  - 顔の模様が無い。写真7・8は、目の下から口の後ろにかけて短い黒い線や点がある。
  - 体側の橙色の縞が強すぎる。写真6・7の縦の線は細くて地味で、写真8・9・10はほぼ銀色。
  - ウミタナゴと亜種のマタナゴは、この画像だけでは区別できない（区別の根拠になる資料は確認できなかった）。
- 修正点:
  1. 目の下〜口の後ろに、短い黒い線を2本ほど入れる。
  2. 橙色の縞を薄くし、地を銀〜オリーブにする。側線に沿った暗い弧を少し見せる。

## 18 ira（イラ / *Choerodon azurio*）

**判定: 要修正（中）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/285881773)、[写真3](https://www.inaturalist.org/observations/373609752)、[写真5](https://www.inaturalist.org/observations/327804674)、[写真8](https://www.inaturalist.org/observations/316430473)、[写真9](https://www.inaturalist.org/observations/34849080)
- 根拠:
  - 同定は合っている。丸く高い額、目立つ歯の口元、赤褐色の体、青い縁の尾ビレは写真2・3と一致する。成魚（大きい個体）の姿。目、真横の向きは妥当。
  - **イラの一番の目印の斜めの黒帯が弱い。** 画像はぼんやりした暗色と、大きく明るい白斑になっている。写真2・3・5・8・9は、胸ビレの付け根から背ビレの中ほどへ向かう、はっきりした黒い斜めの帯があり、白はそのすぐ後ろの細い帯。
  - 背ビレがほぼ見えない（写真2・8は低く立っていて見える）。
- 修正点:
  1. 胸ビレの付け根から背の背ビレ中央まで、輪郭のはっきりした黒い斜め帯を描く。
  2. 白はその後ろに沿う細めの帯にする。
  3. 背ビレを低く立てて見せる。

## 19 dekobugaraa（オハグロベラ / *Pteragogus aurigarius*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/1754907)、[写真3](https://www.inaturalist.org/observations/33580799)、[写真7](https://www.inaturalist.org/observations/117836182)、[写真11](https://www.inaturalist.org/observations/168244190)
- 根拠:
  - 同定は合っている。緑黒の地に黄緑の網目、顔の黄色い迷路状の線、赤い虹彩は写真1・11と一致する。雄の色彩。体形、目、真横の向きは妥当。
  - 背ビレの前の2本の棘が伸びていない。写真3・7は前端の棘が糸のように長い。雄は背ビレの棘が伸びる（[鹿児島大学の報告](https://www.museum.kagoshima-u.ac.jp/ichthy/INHFJ_2022_017_039.pdf)の検索要約）。
  - manifest に雌雄の指定は無い。雌の褐色型にする必要は無い。
- 修正点:
  1. 背ビレの第1・第2棘を、後ろの棘より長く伸ばす。

## 20 kobudai（コブダイ / *Semicossyphus reticulatus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/268008674)、[写真5](https://www.inaturalist.org/observations/220547184)、[写真8](https://www.inaturalist.org/observations/335037734)、[写真10](https://www.inaturalist.org/observations/287862622)
- 根拠:
  - 大きく張り出した額のこぶと下顎、厚い唇、赤紫〜灰色の体、直線的な尾ビレは写真5・8・10と一致する。成魚の雄の姿。小さい目、真横の向きは妥当。
  - 写真1・10のように青灰色に背が黄色い個体もいるが、画像の赤みのある色も写真5にある。
- 学名: iNaturalist の現在の扱いは *Bodianus reticulatus*。台帳と manifest は *Semicossyphus reticulatus* で一致しているので、直す必要は無い。

## 21 takabe（タカベ / *Labracoglossa argentiventris*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/148562432)、[写真2](https://www.inaturalist.org/observations/85877215)、[写真4](https://www.inaturalist.org/observations/232190639)
- 根拠:
  - 同定は合っている。紡錘形の体、黄色い縦帯、二叉の黄色い尾ビレ、小さな口は写真1・4と一致する。成魚の姿。目、真横の向きは妥当。
  - 黄色い帯が頭のてっぺんと背の輪郭に乗っている。写真1は、背の一番上が青緑で、黄色い帯はその下を通る。
  - 背ビレの棘の部分と腹ビレが見えない。写真1は背ビレの棘が低く見える。尻ビレは写真1では黄色（画像は白）。
  - 写真は4枚だけで、体の模様が分かるのは写真1・4が中心。
- 修正点:
  1. 黄色い帯より上の背を青緑にする。
  2. 背ビレの棘の部分を低く見せ、尻ビレを黄色にする。

## 22 mejina（メジナ / *Girella punctata*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/315221516)、[写真3](https://www.inaturalist.org/observations/69132010)、[写真6](https://www.inaturalist.org/observations/297573063)、[写真9](https://www.inaturalist.org/observations/374536092)、[写真12](https://www.inaturalist.org/observations/317007705)
- 根拠:
  - 同定は合っている。高い体、丸い頭と小さな口、鱗ごとの暗点、えら蓋の縁が黒くないことは写真1・9と一致する（クロメジナではない）。成魚。目、真横の向きは妥当。
  - 胸ビレが壊れている。細い暗色の切れ端が2枚、交差したように見える。写真1・3・9は1枚の扇形〜へら形。
  - 体色が茶色寄り。水中の写真1・6・9・12は青灰〜オリーブ灰。
- 修正点:
  1. 胸ビレを1枚のまとまった形に描き直す。
  2. 体色を青みのある灰色に寄せる。

## 23 kinubari（キヌバリ / *Pterogobius elapoides*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/32519200)、[写真3](https://www.inaturalist.org/observations/264635424)、[写真5](https://www.inaturalist.org/observations/281472982)
- 根拠:
  - 淡い桃色の体、黄色く縁取られた黒い横帯6本、目を通る帯と頭の斜めの線、2つの背ビレは写真3・5と一致する。成魚。体形、目、真横の向きは妥当。
  - 第2背ビレの付け根の黒い斑が、写真より丸く大きい（任意の手直し。写真3は帯の先がそのまま細く伸びる程度）。
  - 横帯の数は地域で違う可能性があるが、今回は写真の個体と同じ本数であることだけを確認した。

## 24 soushihagi（ソウシハギ / *Aluterus scriptus*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/195190508)、[写真3](https://www.inaturalist.org/observations/313353304)、[写真4](https://www.inaturalist.org/observations/334905496)、[写真10](https://www.inaturalist.org/observations/340692937)、[写真12](https://www.inaturalist.org/observations/268027047)
- 根拠:
  - 同定は合っている。長く突き出た吻、細い第1背ビレの棘、青い虫食い線と黒点、大きな扇形の尾ビレは写真3・10・12と一致する。成魚。体形、目、真横の向きは妥当。
  - 体の中央に大きな黒い塊があり、尾の付け根の黒点も大きすぎる。写真3・10の黒点は小さく、全身にほぼ均等。（写真2のように大きな黒斑が出た個体もあるが、淡い地の一時的な模様に見える。）
- 修正点:
  1. 中央の黒い塊を消し、黒点を小さく均等にする。

## まとめ

| 区分 | 件数 |
| --- | --- |
| 合格 | 8 |
| 要修正 | 16（大 1・中 4・小 11） |
| 写真取得不可 | 0 |
| 対象外 | 0 |

優先して直すもの: 15（体色）、18（斜めの黒帯）、04（後半身の形）、11（斑点）、08（縞。本人の判断次第）。
