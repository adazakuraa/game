# 正投影イラストの再レビュー rereview-c（第4便の修正版13種）

- 素材: `code-rereview-c.zip`（修正前・修正版の組と manifest.json）。13組はすべて開いて確認した。
- 基準: [batch-04.md](batch-04.md) の指摘。
- 実物写真: iNaturalist の観察（オープンライセンス）を種ごとに取り直して目視した（投稿者を変えて10〜30枚、必要な種は原寸も確認）。多くは研究用グレード。キンセンハゼはグレードを問わず、さらに80枚を追加で見た。
- **写真の情報源は iNaturalist だけ**。Wikimedia Commons は今回も回数制限（429）で取得できなかった。「複数ソース」は撮影者が複数という意味にとどまる。
- 比率は画像の画素の簡易計測と目測で、目安（実物写真は真横でないものが多い）。
- 判定は「指摘が残っている・新しいズレや加工跡がある」ものを要修正にした。任意の手直しだけなら合格。

## 再確認を頼まれた2点

### キンセンハゼの「糸」

**伸びた部分はある。ただし白い糸ではない。batch-04 の「糸は見当たらない」は誤りだった。**

- 第1背ビレの前の棘が伸び、ヒレの先が細く尖って後ろへ流れる。ヒレと同じ色（黄色い縁に橙〜赤の短い斑、付け根寄りに黒斑）。確認した写真: [a](https://www.inaturalist.org/observations/336555406)（立てて尖った先が見える）、[b](https://www.inaturalist.org/observations/213968711)、[c](https://www.inaturalist.org/observations/52447830)、[d](https://www.inaturalist.org/observations/89903318)。
- 修正前の「白くて長い糸2本」のようなものは、見た写真には無かった。修正版の丸いヒレも実物と違う。
- 文献: 検索の要約では、FishBase の記載が *K. hectori* の第1・2背棘を「糸状で長い」とし、2018年の属の再記載も「長い」としている。近縁の *K. hoesei* は「長いが糸状ではない」。**どちらも元ページは通信制限で開けていない**（[FishBase](https://www.fishbase.se/summary/7242)、[再記載](https://www.mapress.com/zt/article/view/zootaxa.4459.3.3)）。
- 雌雄差は確認できなかった。

### インドカエルウオの学名

***Atrosalarias holomelas* で正しい。**

- GBIF で *A. holomelas* は有効名。和名「インドカエルウオ」は、GBIF が載せる日本産魚類の全種目録で *A. holomelas* に付いている。
- *A. fuscus* の側には和名が無い。検索の要約では、*A. fuscus* は紅海（とインド洋西部）の型、*A. holomelas* は西太平洋の型で、琉球列島も分布に入る（2009年に別種へ格上げ）。
- 台帳（`factory/data/target-reconcile.json`）の学名と一致する。直す所は無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | akahachihaze | アカハチハゼ | 合格 |
| 02 | nejirinbou | ネジリンボウ | 合格 |
| 03 | ryuuguuberaginpo | リュウグウベラギンポ | 合格 |
| 04 | indokaeruuo | インドカエルウオ | 合格 |
| 05 | nijiginpo | オウゴンニジギンポ | 合格 |
| 06 | nisikiteguri | ニシキテグリ | 要修正（小） |
| 07 | itohikiaji-juv | イトヒキアジ（幼魚） | 合格 |
| 08 | monngara | モンガラカワハギ | 合格 |
| 09 | hakofugu | ハコフグ | 要修正（小） |
| 10 | odorihaze | オドリハゼ | 要修正（小〜中） |
| 11 | kinsenhaze | キンセンハゼ | 要修正（小〜中） |
| 12 | kujakubera | クジャクベラ | 要修正（小） |
| 13 | tarekuchibera | タレクチベラ | 合格 |

## 01 akahachihaze（アカハチハゼ / *Valenciennea strigata*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/151702792)、[2](https://www.inaturalist.org/observations/349197645)、[3](https://www.inaturalist.org/observations/117500732)
- 解消した点:
  1. 第2背ビレと尻ビレが透ける膜として見えるようになった。
  2. 第1背ビレが低く立ち、先に細い条が出た。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 第1背ビレの条は短く硬い棘に見える。写真のように細く長くして後ろへ流すとよい。

## 02 nejirinbou（ネジリンボウ / *Stonogobiops xanthorhinica*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/382894005)、[2](https://www.inaturalist.org/observations/251318601)、[3](https://www.inaturalist.org/observations/324596574)
- 解消した点:
  1. 丸い斑点が消え、前縁に沿う弧状の暗い筋が入った。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 写真では筋がヒレのもっと後ろまで続く。後ろ半分の無地の部分にも1〜2本足すとよい。

## 03 ryuuguuberaginpo（リュウグウベラギンポ / *Trichonotus elegans*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/332886472)、[2](https://www.inaturalist.org/observations/253032115)、[3](https://www.inaturalist.org/observations/246587402)
- 解消した点:
  1. 黒い腹ビレが畳まれた。
  2. 背の糸が寝て後ろへ流れた。
  3. 背ビレの膜が高くなり、点が入った。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 畳んだ腹ビレが脇腹の黒い線に見える。腹の縁の下へ少し下げるとよい。

## 04 indokaeruuo（インドカエルウオ / *Atrosalarias holomelas*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/1132922)、[2](https://www.inaturalist.org/observations/246785546)、[3](https://www.inaturalist.org/observations/68480955)
- 解消した点:
  1. 体高が増え（ヒレ込みの画素計測で約25%）、額が高くなった。
  2. 一段明るくなり、尾の後端に赤褐色が入った。形が読みやすい。
- 悪化した点: なし（縦に引き伸ばしたためか目がわずかに縦長だが、目立たない）。
- 残っている修正点: なし。

## 05 nijiginpo（オウゴンニジギンポ / *Meiacanthus atrodorsalis*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/362347837)、[2](https://www.inaturalist.org/observations/10907775)、[3](https://www.inaturalist.org/observations/10566545)
- 解消した点:
  1. 頭が丸く短くなり、口が小さく下寄りになった。
  2. 青白い縁の黒線が、目からうなじまで伸びた。
  3. 背ビレがうなじから始まり、うろこの描写が消えた。
- 悪化した点: なし。
- 残っている修正点: なし。

## 06 nisikiteguri（ニシキテグリ / *Synchiropus splendidus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/20751199)、[2](https://www.inaturalist.org/observations/306194501)、[3](https://www.inaturalist.org/observations/144661946)
- 解消した点:
  1. 第2背ビレが高い丸形になり、青い縁が付いた。
- 悪化した点:
  1. 第2背ビレが頭のすぐ後ろから始まり、長すぎる。写真では手前に第1背ビレがあり、第2背ビレは体の中ほどから始まる。
  2. 体の太い青緑の線がそのままヒレへ続き、背の輪郭（付け根）が分からない。
- 残っている修正点:
  1. 第2背ビレの始まりを後ろへ下げる（体の中ほど）。
  2. 付け根に境目を作り、ヒレの模様は写真のような丸い青斑の列にする。
  3. 任意: 手前に畳んだ第1背ビレを低く足す。

## 07 itohikiaji-juv（イトヒキアジ（幼魚） / *Alectis ciliaris*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/238068987)、[2](https://www.inaturalist.org/observations/105914100)、[3](https://www.inaturalist.org/observations/99400343)
- 解消した点:
  1. 斜めの暗い横帯が5本入った。
  2. 背ビレと尻ビレの糸の付け根側が黒くなった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 黒から白へどの糸も急に切り替わり、塗り分けに見える。境目をぼかし、長い糸の1〜2本は黒を先の方まで伸ばすとよい。

## 08 monngara（モンガラカワハギ / *Balistoides conspicillum*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/50359567)、[2](https://www.inaturalist.org/observations/30544519)、[3](https://www.inaturalist.org/observations/1342647)
- 解消した点:
  1. 別種（ケショウモンガラ）だった画像が、モンガラカワハギに描き直された。
  2. 黒い体、腹の大きな白丸、背の黄地に黒の模様、橙の口、目の前の白帯、黒縁の尾がそろった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 背の黒点が規則的すぎる。写真は不ぞろいの網目。

## 09 hakofugu（ハコフグ / *Ostracion immaculatum*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/392139890)、[2](https://www.inaturalist.org/observations/312832034)、[3](https://www.inaturalist.org/observations/188003107)
- 解消した点:
  1. 腹が平らに近づいた。
  2. 黄色が黄褐色になり、六角形の線が弱まって青い丸点が主になった。
- 悪化した点:
  1. 腹を上げただけで背は変わらず、**体高が約8%低くなった**（画素計測）。指摘は「体高を少し増やす」だった。
- 残っている修正点:
  1. 体高を修正前より1〜2割増やし、背の稜を角ばらせて箱形にする。
  2. 任意: 地色をもう少し濃い褐色にし、青い丸点を目立たせる（今は淡くて模様が沈む）。

## 10 odorihaze（オドリハゼ / *Lotilia klausewitzi*）

**判定: 要修正（小〜中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/10737662)、[2](https://www.inaturalist.org/observations/254793048)、[3](https://www.inaturalist.org/observations/209214283)
- 解消した点:
  1. 第1背ビレが丸くなった。
  2. 胸ビレに黒斑の列が入った。
- 悪化した点:
  1. 第1背ビレの斑が中央へ移らず、元の位置（先端の近く）で**薄い灰色の角丸の跡**になった。斑がほぼ消え、加工跡に見える。
- 残っている修正点:
  1. 先端近くの跡を消し、第1背ビレの中央に丸い斑（赤褐色〜暗色に淡い縁）を入れる。
  2. 胸ビレを写真のように大きく扇形に広げる。斑は大きさと並びを不ぞろいにする（今は小さい丸が機械的に2列）。

## 11 kinsenhaze（キンセンハゼ / *Koumansetta hectori*）

**判定: 要修正（小〜中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/256103517)、[2](https://www.inaturalist.org/observations/52447830)、[3](https://www.inaturalist.org/observations/213968711)、[4](https://www.inaturalist.org/observations/253972990)、[5](https://www.inaturalist.org/observations/194425151)
- 解消した点:
  1. 実物に無い白い糸2本が消えた。
- 悪化した点:
  1. 尾の付け根の黒斑が、**体側の中央の大きな丸（白い輪つき）**になった。実物は付け根の上寄りの小さな黒斑。
  2. 第1背ビレが丸くなり、尖った先が無くなった。
- 残っている修正点（**1と2は batch-04 の指摘の誤りを直すもの**）:
  1. 第1背ビレの前の棘を伸ばし、先を尖らせて後ろへ流す。黄色い縁に橙の短い斑、付け根寄りに黄縁の黒斑。白い糸にはしない。
  2. 尾の付け根の黒斑は上の縁寄りに小さく置く（第2背ビレの眼状斑の半分ほど）。白い輪は付けない。
  3. 尾ビレの付け根に沿って短い白い筋を弧状に並べ、その手前の下側を赤褐色にする。
  4. 任意: 第2背ビレの眼状斑を付け根の近くへ下げる。

## 12 kujakubera（クジャクベラ / *Paracheilinus carpenteri*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/13184293)、[2](https://www.inaturalist.org/observations/217349407)、[3](https://www.inaturalist.org/observations/370553727)
- 解消した点:
  1. 縦線、点、尾の外縁が水色になった。
  2. 背ビレと尻ビレが畳み気味になり、糸が後ろへ流れた。
- 悪化した点:
  1. 長い条2本が背ビレの膜の途中から出て、膜を横切り尾ビレの付け根まで下がっている。乗せた毛のように見える。
- 残っている修正点:
  1. 横切る2本を消すか、背ビレの条の先から後ろ上へ流し、体と尾に重ねない。

## 13 tarekuchibera（タレクチベラ / *Hemigymnus melapterus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/238591126)、[2](https://www.inaturalist.org/observations/340271982)、[3](https://www.inaturalist.org/observations/38177688)
- 解消した点:
  1. 前半が淡く後半が暗緑の2色になった。
  2. 橙の虫食い模様が消え、目の後ろに青緑の縁取りの斑が入った。
  3. 唇が白っぽく厚くなった。
- 悪化した点: なし。
- 残っている修正点: なし。
- 任意: 背の2色の境目が縦の直線で、貼り合わせに少し見える。わずかに斜めにし、唇をもう少し厚くするとよい。

## 集計

| 区分 | 件数 |
| --- | --- |
| 合格 | 8 |
| 要修正 | 5（小〜中 2・小 3） |
| 写真取得不可 | 0 |
