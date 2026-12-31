# 正投影イラストの再レビュー rereview-u（rereview-l の要修正8種の修正版）

- 素材: `code-rereview-u.zip`（修正前・修正版の組と manifest.json）。8組はすべて開いて確認し、気になる所は原寸で切り出し、差分画像で変更箇所も確かめた。「旧版」は今回の zip の修正前の画像を指す。
- 和名・学名は [rereview-l.md](rereview-l.md) から引いた。No. は今回の manifest.json の番号。
- 基準: [rereview-l.md](rereview-l.md) の指摘が解消し、旧版より悪化していなければ合格。指摘が残るか悪化があれば要修正。任意の手直しだけなら合格。
- 実物写真: iNaturalist のオープンライセンス観察写真をダウンロードして目視した（撮影者が重ならないように1種最大20枚。マナガツオは2件だけ）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は今回の種ごとの通し番号（rereview-l の番号とは別）。
- 写真の情報源は iNaturalist だけで、文献での裏付けはしていない。大きさや位置は画像上の目測。

## 写真が少なく判定が弱い種

- **マナガツオ**: 観察は2件だけ（どちらも未確定の needs_id）で、体形が分かる横向きは写真2の1枚。
- **クサビフグ**: 漂着・水揚げの写真だけで、水中写真は見ていない。
- **イトヒキアジ**: 成魚の写真は3件ほどで、ほかは幼魚。
- **ミヤコキセンスズメダイ（幼魚）**: 水中の遠景が多く、背の帯の細部が分かる写真は少ない。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | itohikiaji | イトヒキアジ | 合格 | なし |
| 02 | yokoshimatamagashira | ヨコシマタマガシラ | 要修正（小） | **あり**（縦横の白線が格子に見える） |
| 03 | itoyoridai | イトヨリダイ | 要修正（小） | 軽微（顔の黄色い線が目の後ろまで太くなった） |
| 04 | minamigonbe | ミナミゴンベ | 要修正（小） | なし |
| 05 | miyakokisensuzu-juv | ミヤコキセンスズメダイ（幼魚） | 合格 | なし |
| 06 | hiodoshibera | ヒオドシベラ | 合格 | なし |
| 07 | managatsuo | マナガツオ | 合格 | なし |
| 08 | kusabifugu | クサビフグ | **要修正（大）** | **あり（大きく悪化）** |

合格4（01、05、06、07）、要修正4（02、03、04、08）。

## 01 itohikiaji（イトヒキアジ / *Alectis ciliaris*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/99400343)、[5](https://www.inaturalist.org/observations/37888959)、[7](https://www.inaturalist.org/observations/97465962)、[15](https://www.inaturalist.org/observations/147056853)
- 解消した点: 背ビレ前端の切れ込みから突き出ていた黒い棒と点が消えた。
- 悪化した点: なし。
- 任意: 切れ込みに、ごく薄い糸状の跡が残る（拡大しないと見えない）。

## 02 yokoshimatamagashira（ヨコシマタマガシラ / *Scolopsis lineata*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/142885008)、[8](https://www.inaturalist.org/observations/142354770)、[13](https://www.inaturalist.org/observations/26327599)、[14](https://www.inaturalist.org/observations/323739038)、[17](https://www.inaturalist.org/observations/277162430)、[19](https://www.inaturalist.org/observations/256749467)
- 解消した点: 一番前の白い切れ目がなくなって3本に減り、幅も少し太くなった。斑を上下に分ける白い横線がはっきり通った（写真13・17 の上下2列の斑に近い）。
- 残っている点: 白い縦の切れ目が、まだ等間隔で幅もそろっている。実物（写真1・13・14）は切れ目が広く、斑の大きさと間隔にむらがある。
- 悪化した点: **あり。** 足した横線が定規で引いたようにまっすぐで太さも一定なので、縦の切れ目と直角に交わり、前よりも格子を重ねたように見える。
- 修正点:
  1. 横線を背の輪郭（黄色い線）に沿って少し曲げ、太さにむらを付け、縁を鱗に沿ってぎざつかせる。
  2. 縦の切れ目の幅と傾きを1本ずつ変え、交点が十字にならないようにずらす。斑の角は丸める。

## 03 itoyoridai（イトヨリダイ / *Nemipterus virgatus*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/383860112)、[2](https://www.inaturalist.org/observations/347977227)、[5](https://www.inaturalist.org/observations/191443271)、[19](https://www.inaturalist.org/observations/314749099)
- 解消した点: 赤斑が大きく淡くなり、縁がぼけて自然になった。
- 残っている点: 顔の黄色い線の指摘が未解消。吻先から目の下を通ってえらぶたの中ほどまで、同じ太さの濃い帯が続く。確認した写真（1・2・19）では、黄色が目立つのは吻の短い筋で、ほおは淡いまだら。
- 悪化した点: 軽微。目より後ろの線が旧版より太くなり、描き足し感が増した。
- 修正点: 太い帯は吻先から目の前下までにする。目より後ろは消すか、ごく淡い切れ切れの色にする。

## 04 minamigonbe（ミナミゴンベ / *Cirrhitichthys aprinus*）

**判定: 要修正（小）**

- 比較した写真: [6](https://www.inaturalist.org/observations/14004105)、[7](https://www.inaturalist.org/observations/171951063)、[11](https://www.inaturalist.org/observations/2018759)、[13](https://www.inaturalist.org/observations/4723537)、[15](https://www.inaturalist.org/observations/40353838)
- 解消した点: 胸ビレの遊離軟条が少し太くなり、目立つ本数は6本ほどになった。眼状斑は真円が崩れて縁がなじんだ（前回の任意）。
- 残っている点: 軟条は今も、同じような形で下へ伸びて先が後ろへ丸まり、触手のように見える。色も一様な橙褐色で、前回の「丸まりをゆるくする」が反映されていない。実物（写真13ほか）の遊離軟条は、淡い色でまっすぐ気味に下や前へ伸びる。
- 悪化した点: なし。
- 修正点: 軟条の曲がりを浅くし、先端を丸めず下〜斜め後ろへまっすぐ抜く。先の方は淡く半透明にして、ヒレの膜とつなげる。

## 05 miyakokisensuzu-juv（ミヤコキセンスズメダイ（幼魚） / *Chrysiptera brownriggii*）

**判定: 合格**

- 比較した写真: [4](https://www.inaturalist.org/observations/333631326)、[8](https://www.inaturalist.org/observations/259156674)、[12](https://www.inaturalist.org/observations/338699170)、[14](https://www.inaturalist.org/observations/108152251)、[16](https://www.inaturalist.org/observations/146772698)、[17](https://www.inaturalist.org/observations/199557945)
- 解消した点: 青帯に鱗の質感が戻り、下の縁が青い点に散ってなじんだ。背ビレの棘と筋が帯の上に見え、ヒレの上の縁に黄〜橙が残った。
- 悪化した点: なし。
- 任意: 背ビレ上の青は少し白っぽいので、頭の青と濃さをそろえてもよい（写真12・17）。

## 06 hiodoshibera（ヒオドシベラ / *Bodianus anthioides*）

**判定: 合格**

- 比較した写真: [2](https://www.inaturalist.org/observations/20561428)、[6](https://www.inaturalist.org/observations/290861230)、[9](https://www.inaturalist.org/observations/129664577)、[11](https://www.inaturalist.org/observations/189993557)、[19](https://www.inaturalist.org/observations/366617256)、[20](https://www.inaturalist.org/observations/364683361)
- 解消した点: 黒線の前半が消え、背ビレ軟条部の下から始まって尾の付け根の上側を通り、尾ビレ上葉の黒い縁につながる不規則な太い線になった（写真2・6・19）。消した跡は斑点でなじんでいる。
- 悪化した点: なし。
- 任意: 線の前端が四角く切れて見えるので、斑点に散らして始める。境目の帯をもう少し不規則にする。

## 07 managatsuo（マナガツオ / *Pampus punctatissimus*）

**判定: 合格**（写真が少なく、判定は弱い）

- 比較した写真: [1](https://www.inaturalist.org/observations/324830527)、[2](https://www.inaturalist.org/observations/400698225)
- 解消した点: 背ビレ・臀ビレ・尾ビレののこぎり状の縁が滑らかになり、臀ビレ後端の欠けもなくなった。胸ビレが長い鎌形になり、体の中央付近まで届く。
- 悪化した点: なし。
- 任意: 写真2の胸ビレは後ろ上向きで、今の絵は後ろ下向き。1枚だけの比較なので、寝かせて水平寄りにする程度でよい。

## 08 kusabifugu（クサビフグ / *Ranzania laevis*）

**判定: 要修正（大）**

- 比較した写真: [1](https://www.inaturalist.org/observations/25146911)、[2](https://www.inaturalist.org/observations/1472850)、[4](https://www.inaturalist.org/observations/161765551)、[8](https://www.inaturalist.org/observations/236052638)、[12](https://www.inaturalist.org/observations/218283489)、[14](https://www.inaturalist.org/observations/265070969)
- 解消した点: 背側が暗くなり、顔の縞と点の模様は青の下に透けて残る。胸ビレは形が分かる。
- 残っている点・悪化した点: **あり（大きく悪化）。旧版より使えない状態。**
  - 胸ビレのまわりに白い楕円、目の前に丸い白抜けがあり、塗り残しが一目で分かる。
  - 濃紺の下の境目が、吻から尾まで一直線のぼかし帯になっている。
  - 背の輪郭、背ビレの付け根、舵びれの縁に、灰褐色のざらざらした塗り残しとはみ出しがある。舵びれの上端は斜めに塗り残されている。
  - 青が彩度の高い一様な色で、実物（写真8・12・14）の黒紺から銀へ移る明暗が無い。
- 修正点:
  1. この修正版は使わず、旧版から塗り直す。
  2. 胸ビレと目のまわりを丸く抜かない。体には端まで均等に重ね、ヒレと目だけを形どおりに除く。
  3. 色は黒に近い紺にして乗算などで重ね、旧版の明暗と模様を残す。下の境目は背の丸みに沿った曲線にし、幅と濃さにむらを付けて銀色へ移す。
  4. 輪郭の外周まで色を行き渡らせ、舵びれの帯の点は残す。
