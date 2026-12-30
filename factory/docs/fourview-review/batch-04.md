# 正投影イラストのレビュー batch-04

- 素材: `code-batch4.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の研究用グレードの観察（撮影者が重ならないように、1 種につき最大 12 枚。クジャクベラは 10 枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号。
- **写真の情報源は iNaturalist だけ。** 2 つ目として Wikimedia Commons を試したが、回数制限（429）とサムネイル配信ホストの通信拒否で 1 枚も取得できなかった。
- Web 検索は 5・14・21・22 番で使った。各項に書いた内容は検索の要約で、元ページは開いて確かめていない。
- 真横でない水中写真が多いので、比率は目測。
- 修正の大きさ: 大＝種・成長段階の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。

## 学名の食い違い（画像の修正とは別に確認が必要）

manifest と台帳（`factory/data/target-reconcile.json`）の学名が違う種がある。台帳は直していない。

| No. | 和名 | manifest | 台帳 | 照合した結果 |
| --- | --- | --- | --- | --- |
| 13 | モンガラカワハギ | *Balistes vetula* | *Balistoides conspicillum* | **台帳が正しい。** *B. vetula* は iNaturalist の和名で「ケショウモンガラ」。画像も *B. vetula* になっている |
| 14 | ナメモンガラ | *Xanthichthys mento* | *X. lineopunctatus* | **manifest が正しい可能性が高い。** iNaturalist の和名は *X. mento*＝ナメモンガラ、*X. lineopunctatus*＝スジナメモンガラ（検索の要約も同じ） |
| 06 | インドカエルウオ | *Atrosalarias fuscus* | *A. holomelas* | iNaturalist の和名「インドカエルウオ」は *A. holomelas*。台帳が正しい |
| 21 | オドリハゼ | *Lotilia klausewitzi* | *L. graciliosa* | **manifest が正しい可能性が高い。** iNaturalist の和名は *L. klausewitzi*＝オドリハゼ。[記載論文の抜粋](https://publication.plazi.org/GgServer/html/03E57B22457FFFBFFF75B1FDC719CBCB)の検索要約では、*L. graciliosa* は紅海周辺、西太平洋は *L. klausewitzi* |

3 番は綴りの違いだけ（manifest *xanthorhinicus*／台帳 *xanthorhinica*）。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | majiriaigo | マジリアイゴ | 合格 |
| 02 | akahachihaze | アカハチハゼ | 要修正（小） |
| 03 | nejirinbou | ネジリンボウ | 要修正（小〜中） |
| 04 | hatatatehaze | ハタタテハゼ | 合格 |
| 05 | ryuuguuberaginpo | リュウグウベラギンポ | 要修正（小） |
| 06 | indokaeruuo | インドカエルウオ | 要修正（小） |
| 07 | nijiginpo | オウゴンニジギンポ | 要修正（中） |
| 08 | futairo | フタイロカエルウオ | 合格 |
| 09 | nisikiteguri | ニシキテグリ | 要修正（小） |
| 10 | itohikiaji-juv | イトヒキアジ（幼魚） | 要修正（中） |
| 11 | gomamongara | ゴマモンガラ | 合格 |
| 12 | murasame | ムラサメモンガラ | 合格 |
| 13 | monngara | モンガラカワハギ | **要修正（大・別種）** |
| 14 | namemongara | ナメモンガラ | 合格 |
| 15 | tengukawahagi | テングカワハギ | 合格 |
| 16 | nokogirihagi | ノコギリハギ | 合格 |
| 17 | sazanamifugu | サザナミフグ | 合格 |
| 18 | shimakinchaku | シマキンチャクフグ | 合格 |
| 19 | hakofugu | ハコフグ | 要修正（小） |
| 20 | akaobibera | アカオビベラ | 合格 |
| 21 | odorihaze | オドリハゼ | 要修正（小〜中） |
| 22 | kinsenhaze | キンセンハゼ | 要修正（小） |
| 23 | kujakubera | クジャクベラ | 要修正（小） |
| 24 | tarekuchibera | タレクチベラ | **要修正（大）** |

## 01 majiriaigo（マジリアイゴ / *Siganus puellus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/147325571)、[写真5](https://www.inaturalist.org/observations/387138208)、[写真7](https://www.inaturalist.org/observations/263342843)
- 根拠:
  - 同定は合っている。目を通る褐色の帯、目の上の黒点のある斑、黄色い体の青い虫食い線、二叉の黄色い尾は写真1・5と一致する。成魚。
  - 体形、目の大きさ、寝かせ気味の背ビレ、真横の向きは妥当。
  - 体の上半分が点の列になっている。写真1・5は上まで波線（任意の手直し）。

## 02 akahachihaze（アカハチハゼ / *Valenciennea strigata*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/151702792)、[写真7](https://www.inaturalist.org/observations/401210120)、[写真11](https://www.inaturalist.org/observations/117500732)
- 根拠:
  - 同定は合っている。黄色い頭、頬の黒く縁取られた青い線と小点は写真2・7・11と一致する。成魚。目の大きさ、真横の向きは妥当。
  - 背ビレと尻ビレが体に貼り付いて、ほとんど見えない。写真2・7は第2背ビレと尻ビレがはっきり見え、写真2・11は第1背ビレの糸状の条もある。
- 修正点:
  1. 第2背ビレと尻ビレを、透ける膜として体から少し立てる。
  2. 第1背ビレを低めに立て、細い糸状の条を付ける。

## 03 nejirinbou（ネジリンボウ / *Stonogobiops xanthorhinicus*）

**判定: 要修正（小〜中）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/417180499)、[写真5](https://www.inaturalist.org/observations/382894005)、[写真8](https://www.inaturalist.org/observations/324596574)
- 根拠:
  - 同定は合っている。黄色い頭、白い体の斜めの黒帯 4 本は写真1・12と一致する。尖って高い第1背ビレもこの種の形。
  - 第1背ビレの模様が黒い縁と丸い斑点になっている。写真1・5・8は、白地に暗い筋が何本も平行に走る。
  - 胸ビレが体に溶けて見えにくい（任意）。泳ぐ姿としての向き、目の大きさは妥当。
- 修正点:
  1. 第1背ビレの丸い斑点をやめ、前縁に沿って弧を描く暗い筋を 3〜4 本入れる。

## 04 hatatatehaze（ハタタテハゼ / *Nemateleotris magnifica*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/13205926)、[写真9](https://www.inaturalist.org/observations/241264380)、[写真11](https://www.inaturalist.org/observations/283557043)、[写真3](https://www.inaturalist.org/observations/92199875)
- 根拠:
  - 同定は合っている。黄色い顔、白い前半、赤橙の後半、高く伸びた第1背ビレ、白い腹ビレは一致する。成魚。
  - 体形、目の大きさ、真横の向きは妥当。
  - 写真1・9・11は尾の側が黒ずんだ赤褐色まで暗くなる。画像は明るい赤橙のまま（写真3は近い）。任意で尾ビレと後端を暗くする。

## 05 ryuuguuberaginpo（リュウグウベラギンポ / *Trichonotus elegans*）

**判定: 要修正（小）。ヒレが求愛の広げ方で、泳ぐ姿と合わない。**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/305929323)、[写真10](https://www.inaturalist.org/observations/332886472)、[写真3](https://www.inaturalist.org/observations/253032115)、[写真4](https://www.inaturalist.org/observations/197284902)
- 参考: [marinelifephotography](https://www.marinelifephotography.com/fishes/sandperches/trichonotus-elegans.htm)（求愛中の雄は黒い腹ビレを広げる）。[FishBase](https://www.fishbase.org/summary/23560)（雄は背ビレの糸が長い）。どちらも検索の要約による
- 根拠:
  - 同定は合っている。非常に細長い体、尖った吻、青白い点の列、尾の形は写真2〜4と一致する。糸の長い雄の姿（manifest に性の指定はない）。
  - 黒い扇形の腹ビレを大きく広げ、背の糸を高く立てている。写真2・10は糸を背に沿って後ろへ流し、腹ビレは畳んでいる。
  - 背ビレの本体が細い。写真2は点のある膜が背全体に見える。
- 修正点:
  1. 黒い腹ビレを畳む。
  2. 背の糸を寝かせて後ろへ流す。
  3. 背ビレの膜を少し高くし、点を入れる。

## 06 indokaeruuo（インドカエルウオ / *Atrosalarias holomelas*）

**判定: 要修正（小）**

- 比較した写真（*A. holomelas*）: [写真10](https://www.inaturalist.org/observations/246785546)、[写真8](https://www.inaturalist.org/observations/1132922)、[写真9](https://www.inaturalist.org/observations/68480955)
- 根拠:
  - 同定は合っている。黒褐色の一様な体、赤みのある胸ビレは写真8・10と一致する。黄色い個体（写真1など）は若い型で、黒は成魚の色。
  - 体が細長い。写真8・10は体高があり、額が急に立ち上がり、背ビレも高い。
  - 全体がごく暗く、ゲーム内では形が読みにくいおそれがある。
- 修正点:
  1. 体高を 2〜3 割増やし、額を丸く高くする。
  2. 任意: 暗褐色を一段明るくし、尾ビレの後端に赤褐色を入れる（写真9）。

## 07 nijiginpo（オウゴンニジギンポ / *Meiacanthus atrodorsalis*）

**判定: 要修正（中）。色分けは合うが、頭がギンポの形でない。**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/362347837)、[写真1](https://www.inaturalist.org/observations/10566545)、[写真3](https://www.inaturalist.org/observations/10907775)、[写真11](https://www.inaturalist.org/observations/223692770)
- 根拠:
  - 色の配置（前が灰青、後ろが黄、背の黒線、糸状に伸びる二叉の尾）はこの種と合う。
  - 吻が尖り、口が大きく前に開き、目の輪が黄色く大きい。写真2・3は丸く短い頭で、口は小さく下寄り。
  - 目を通る線が目の上の短い印だけ。写真1〜3は、青白く縁取られた黒線が目から斜め後ろ上へ伸びる。
  - 背ビレの始まりが後ろすぎる。写真2は頭のすぐ後ろから始まる。うろこが目立つ（ギンポ類にうろこは無い）。
- 修正点:
  1. 頭を丸く短くし、口を小さく下寄りにする。
  2. 目を通る黒線を、うなじまで伸ばす。
  3. 背ビレを目の後ろあたりから始め、うろこの描写をやめる。

## 08 futairo（フタイロカエルウオ / *Ecsenius bicolor*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/10735215)、[写真4](https://www.inaturalist.org/observations/181702803)、[写真5](https://www.inaturalist.org/observations/192610073)
- 根拠:
  - 同定は合っている。前半の紺、後半の橙、境目の位置、丸い頭は写真2・4・5と一致する。成魚。
  - 体形、目の大きさ、背ビレの状態、真横の向きは妥当。

## 09 nisikiteguri（ニシキテグリ / *Synchiropus splendidus*）

**判定: 要修正（小）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/20751199)、[写真12](https://www.inaturalist.org/observations/306194501)、[写真10](https://www.inaturalist.org/observations/45539171)
- 根拠:
  - 同定は合っている。橙の地に青緑の迷路模様、頬の黄色い点、青い縁の丸いヒレは写真3・12と一致する。
  - 第2背ビレが低くぎざぎざ。写真3・12は丸く高い帆のように立つ。
  - 吻が少し尖って頭が低い。写真10は短く高い頭で、目が上に出る（任意）。
- 修正点:
  1. 第2背ビレを高い丸形にし、斑点と青い縁を入れる。

## 10 itohikiaji-juv（イトヒキアジ（幼魚） / *Alectis ciliaris*）

**判定: 要修正（中）**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/238068987)、[写真2](https://www.inaturalist.org/observations/248099551)、[写真12](https://www.inaturalist.org/observations/56165619)、[写真10](https://www.inaturalist.org/observations/105914100)
- 根拠:
  - 同定と幼魚の姿は合っている。ひし形の銀色の体、背ビレと尻ビレの長い糸は写真4・12と一致する。
  - 体の暗い横帯が無い。写真2・4・10・12の幼魚はどれも 4〜6 本の帯がはっきりある。
  - 糸が全部白い。写真1・4・11は黒い部分がある。
- 修正点:
  1. 体に斜めの暗い横帯を 5 本ほど入れる。
  2. 糸の付け根側を黒くする。

## 11 gomamongara（ゴマモンガラ / *Balistoides viridescens*）

**判定: 合格**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/271196448)、[写真12](https://www.inaturalist.org/observations/136780838)
- 根拠:
  - 同定は合っている。黄橙の頬、目から胸ビレへの暗い帯、口の上の暗い線、網目の体、黒い縁の尾は写真6・12と一致する。成魚。
  - 体形、目の大きさ、ヒレの状態、真横の向きは妥当。

## 12 murasame（ムラサメモンガラ / *Rhinecanthus aculeatus*）

**判定: 合格**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/135595382)、[写真1](https://www.inaturalist.org/observations/416287159)、[写真6](https://www.inaturalist.org/observations/87958093)
- 根拠:
  - 同定は合っている。目をまたぐ青線、口から胸ビレへの橙の線、腹の斜めの青白い線、尾の付け根の黒い線は写真5とほぼ一致する。成魚。
  - 体形、目の大きさ、畳んだ第1背ビレ、真横の向きは妥当。

## 13 monngara（モンガラカワハギ / *Balistoides conspicillum*）

**判定: 要修正（大）。生成画像はモンガラカワハギではなく、別種のケショウモンガラ（*Balistes vetula*）。描き直しが必要。**

- 比較した写真（モンガラカワハギ）: [写真1](https://www.inaturalist.org/observations/50359567)、[写真4](https://www.inaturalist.org/observations/30544519)、[写真11](https://www.inaturalist.org/observations/265818771)
- 比較した写真（*B. vetula*）: [写真4](https://www.inaturalist.org/observations/253954583)、[写真10](https://www.inaturalist.org/observations/341394294)
- 根拠:
  - モンガラカワハギ（写真1・4・11）は黒い体で、腹に大きな白丸が並び、背に黄色と黒の網目、口の周りは橙か黄、目の前に白い帯がある。
  - 画像は黄緑と紫の体に青い線、糸状に伸びる尾で、これは *B. vetula*（写真4・10）の特徴。
  - manifest の学名が *B. vetula* になっているので、生成の指定自体が原因とみられる。
- 修正点:
  1. 学名を *Balistoides conspicillum* にして生成し直す。
  2. 指定: 黒い体、下半分に大きな白丸、背に黄地の黒い網目、橙の口、目の前の白帯、黒縁の白〜黄の丸い尾。

## 14 namemongara（ナメモンガラ / *Xanthichthys mento*）

**判定: 合格**

- 比較した写真: [写真7](https://www.inaturalist.org/observations/37245342)、[写真1](https://www.inaturalist.org/observations/330188183)、[写真11](https://www.inaturalist.org/observations/50777)
- 根拠:
  - 画像は *X. mento*。頬の青い縦じま、網目の体、赤い尾と内側の青白い縁、黄緑の背ビレと尻ビレは写真7・1と一致する。尾が赤いので雄の姿。
  - 体形、目の大きさ、畳んだ第1背ビレ、真横の向きは妥当。
  - 台帳の *X. lineopunctatus*（[写真1](https://www.inaturalist.org/observations/166789340)、[写真4](https://www.inaturalist.org/observations/298484937)）は体に横の暗い線がある別の種。冒頭の表のとおり、台帳の学名を確認してほしい。

## 15 tengukawahagi（テングカワハギ / *Oxymonacanthus longirostris*）

**判定: 合格**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/206600072)、[写真8](https://www.inaturalist.org/observations/51676708)、[写真2](https://www.inaturalist.org/observations/18976035)
- 根拠:
  - 同定は合っている。青緑の地の橙の斑点の列、長い管状の吻、尾の黒点、腹の黒地に白点の膜は写真4・8と一致する。成魚。
  - 体形、目の大きさ、真横の向きは妥当。
  - 第1背ビレの棘を立てている。多くの写真では寝かせている（任意）。

## 16 nokogirihagi（ノコギリハギ / *Paraluteres prionurus*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/10700761)、[写真1](https://www.inaturalist.org/observations/8991034)、[写真4](https://www.inaturalist.org/observations/179483903)
- 根拠:
  - 同定は合っている。擬態相手のシマキンチャクフグと違って背ビレと尻ビレの付け根が長く、体高がある。黒い鞍 4 つと黄緑の尾は写真2と一致する。
  - 目の大きさ、真横の向きは妥当。
  - 目の上の第1背ビレの棘は描かれていない。畳んだ状態なら許容（任意で寝かせた棘を足す）。

## 17 sazanamifugu（サザナミフグ / *Arothron hispidus*）

**判定: 合格**

- 比較した写真: [写真8](https://www.inaturalist.org/observations/403416961)、[写真3](https://www.inaturalist.org/observations/251225428)、[写真9](https://www.inaturalist.org/observations/245532323)
- 根拠:
  - 同定は合っている。白点の体、目と胸ビレ付け根を囲む同心の白線、腹の筋は写真3・8と一致する。
  - ふくらんでいない遊泳姿で、体形、目の大きさ、真横の向きは妥当。

## 18 shimakinchaku（シマキンチャクフグ / *Canthigaster valentini*）

**判定: 合格**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/197429894)、[写真12](https://www.inaturalist.org/observations/280739993)、[写真10](https://www.inaturalist.org/observations/141754877)
- 根拠:
  - 同定は合っている。鞍状の暗い帯（中の 2 本が腹まで下りる）、橙褐色の斑点、目の周りの放射状の線、橙黄の尾、短い背ビレは写真6・12と一致する。
  - 体形、目の大きさ、真横の向きは妥当。

## 19 hakofugu（ハコフグ / *Ostracion immaculatum*）

**判定: 要修正（小）**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/392139890)、[写真1](https://www.inaturalist.org/observations/167479681)、[写真8](https://www.inaturalist.org/observations/261205648)
- 根拠:
  - 同定はおおむね合っている。黄色い体の青い斑点、厚い唇、丸い尾は写真1・4と同じ系統。
  - 体が魚形に丸く細長い。写真4・8は腹が平らで角ばった箱形。
  - 黄色が鮮やかで、六角形の線が全身に目立つ。写真4・11は褐色寄りの地に青白い丸点が主。
- 修正点:
  1. 腹を平らに、体高を少し増やして箱形にする。
  2. 黄色を黄褐色に落とし、六角形の線を弱めて青い丸点を主にする。

## 20 akaobibera（アカオビベラ / *Stethojulis bandanensis*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/137722429)、[写真4](https://www.inaturalist.org/observations/99190484)、[写真10](https://www.inaturalist.org/observations/155885720)
- 根拠:
  - 同定は合っている。青い線の走り方、胸ビレ上の赤い斑、橙黄の腹は写真1・4と一致する。雄（終相）の姿で、manifest に性の指定はない。雌や若い個体（写真8・11）は別の色。
  - 体形、目の大きさ、畳んだ背ビレ、真横の向きは妥当。
  - 尾ビレが小さく閉じている。写真1・4はもう少し扇形（任意）。

## 21 odorihaze（オドリハゼ / *Lotilia klausewitzi*）

**判定: 要修正（小〜中）**

- 比較した写真（太平洋の個体）: [写真5](https://www.inaturalist.org/observations/405564251)、[写真2](https://www.inaturalist.org/observations/254793048)、[写真8](https://www.inaturalist.org/observations/3177663)
- 参考: [記載論文の抜粋](https://publication.plazi.org/GgServer/html/03E57B22457FFFBFFF75B1FDC719CBCB)（検索の要約: 第1背ビレ中央の斑は淡く小さく、縁取りは無いか不明瞭。はっきりした眼状斑は紅海の *L. graciliosa*。尾ビレの黒点列はオドリハゼ）
- 根拠:
  - 同定は合っている。黒い体、吻から背の白帯、背と尾の付け根の白斑、尾の黒点は写真5と一致する。
  - 胸ビレが無地。写真5・8は透けるヒレに黒い短い斑が列になり、よく目立つ。
  - 第1背ビレが尖ったぎざぎざで、斑が先端の近くに薄くあるだけ。写真5は丸い形で、中央に橙の縁の斑がある（写真2にも斑が見える）。論文の要約より写真のほうが斑がはっきりしている。
- 修正点:
  1. 胸ビレに黒い斑の列を入れ、扇形に広げる。
  2. 第1背ビレを丸くし、斑を中央に移す。濃い眼状斑にはせず、薄い縁にとどめる。

## 22 kinsenhaze（キンセンハゼ / *Koumansetta hectori*）

**判定: 要修正（小）**

- 比較した写真: [写真7](https://www.inaturalist.org/observations/256103517)、[写真11](https://www.inaturalist.org/observations/52447830)、[写真2](https://www.inaturalist.org/observations/363336885)
- 根拠:
  - 同定は合っている。暗い地の 3 本の黄線、第2背ビレの黄色い縁の眼状斑、第1背ビレの黒点は写真7・11と一致する。成魚。
  - 尾の付け根の黒斑がごく小さい。写真7・11は大きめの黒斑と白い縁がある。
  - 第1背ビレから白い糸が 2 本伸びている。写真 12 枚では見当たらない。文献の検索でもこの種の糸は確認できなかった。
- 修正点:
  1. 尾の付け根の黒斑を大きくする。
  2. 白い糸 2 本を消す。

## 23 kujakubera（クジャクベラ / *Paracheilinus carpenteri*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/13184293)、[写真2](https://www.inaturalist.org/observations/217349407)、[写真8](https://www.inaturalist.org/observations/370553727)
- 根拠:
  - 同定は合っている。背ビレの糸、背の付け根の黒地の青点、体の縦線は写真1の雄と一致する。雄の姿。
  - 体の線と尻ビレの飾りが紫。写真1・8は水色。尾は写真1が黒地に水色の縁で、画像は黄と桃色。
  - 全部のヒレを広げ切った誇示の姿。写真2・8の泳ぐ姿はヒレを畳み気味。
- 修正点:
  1. 縦線と点を水色にし、尾の外縁も水色にする。
  2. 背ビレと尻ビレを半分ほど畳み、糸を後ろへ流す。
- 台帳の状態は `no-model`。モデル化するかは台帳の扱いに従う。

## 24 tarekuchibera（タレクチベラ / *Hemigymnus melapterus*）

**判定: 要修正（大）。画像はタレクチベラに見えない。**

- 比較した写真: [写真8](https://www.inaturalist.org/observations/238591126)、[写真10](https://www.inaturalist.org/observations/107810196)、[写真1](https://www.inaturalist.org/observations/298081775)、[写真5](https://www.inaturalist.org/observations/340271982)
- 根拠:
  - タレクチベラは頭と胸が淡く、胸ビレより後ろが暗い、くっきりした 2 色（写真1・5・8）。大人は淡い前半が黄緑で、目の周りに青緑の輪と線がある（写真8・10）。唇が厚い。
  - 画像は全身が一様な緑で、顔に橙の虫食い模様が密にある。2 色の境目が無く、唇も厚くない。どの種かは特定できなかった。
- 修正点:
  1. 前半を淡い黄緑〜白、後半を暗い緑黒にして、胸ビレのすぐ後ろで斜めに分ける。
  2. 橙の虫食い模様を消し、目の周りに青緑の斑と短い線を入れる。
  3. 唇を厚く白っぽくする。

## 集計

| 区分 | 件数 |
| --- | --- |
| 合格 | 11 |
| 要修正 | 13（大 2・中 2・小〜中 2・小 7） |
| 写真取得不可 | 0 |
| 対象外 | 0 |
