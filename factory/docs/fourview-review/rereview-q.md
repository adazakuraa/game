# 正投影イラストの再レビュー rereview-q（rereview-g で要修正になった7種の再修正版）

- 素材: `code-rereview-q.zip`（修正前・修正版の組と manifest.json）。7組すべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけ。和名・学名と前回の指摘は [rereview-g.md](rereview-g.md) による。
- 基準: rereview-g.md の指摘。「指摘が残っている・新しいズレや加工跡がある」ものを要修正、任意の手直しだけなら合格。
- 「悪化した点」は、旧版と比べて新版で悪くなった所。
- 比率や形は目測と画像の拡大による確認で、目安。

## 写真の情報源と限界

- 写真は **iNaturalist の観察写真**（ライセンス付きでオープンデータ S3 に公開されているもの。撮影者が重ならないように1種最大16枚）。一部は拡大して確認し、残りは縮小の一覧で確認した。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は今回の通し番号で、rereview-g の番号とは別。
- `static.inaturalist.org` はこのセッションのネットワーク設定で取得できないため、そこにしか無い写真（全権利保留など）は見ていない。
- 文献・図鑑での裏付けは基本的にしていない（FishBase は取得できなかった）。

## 写真が少なく判定が弱い種

- **ヨメゴチ（雌）**: 2観察3枚だけで、どれも第1背ビレを畳むか模様の見えない姿。**雌の第1背ビレの形と模様は写真で確かめられていない**。棘の数の指摘は、ネズッポ科の一般的な特徴（第1背ビレは4棘）が根拠。検索で見つかった資料の抜粋には3・4番目の棘の間の眼状斑の記述があったが、原文は確認していない。
- **アカアマダイ**: 16枚あるが、ほぼ水揚げ後の個体。銀白色の斑がはっきり分かる写真は少ない。
- **オニイトマキエイ**: 背面が分かる写真は少ない。

## 一覧（合格 4、要修正 3）

| No. | ID | 和名 | 判定 | 悪化 |
| --- | --- | --- | --- | --- |
| 01 | kitamakura | キタマクラ | 合格 | なし |
| 02 | akaamadai | アカアマダイ | 合格 | なし |
| 03 | yomegochi-female | ヨメゴチ（雌） | 要修正（小） | あり |
| 04 | manta | オニイトマキエイ | 要修正（小） | なし |
| 05 | hanagoi | ハナゴイ | 合格 | なし |
| 06 | kasumichouchouuo | カスミチョウチョウウオ | 合格 | なし |
| 07 | kuroheriitohikibera | クロヘリイトヒキベラ | 要修正（小） | あり |

## 01 kitamakura（キタマクラ / *Canthigaster rivulata*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/373112683)、[写真2](https://www.inaturalist.org/observations/384495255)、[写真13](https://www.inaturalist.org/observations/241684396)、[写真15](https://www.inaturalist.org/observations/165855301)
- 解消した点:
  1. 目の下を通る1本だけの青線が消え、頬の短い波線数本になった（前回の修正点1）。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）波線が周りよりぼやけて太く、拡大すると塗った跡に見える。細くして輪郭を少し締める。写真2・15の模様は細い線が密に並ぶ。
  2. （任意・前回から）下の帯の濃さと太さにむらを付ける。

## 02 akaamadai（アカアマダイ / *Branchiostegus japonicus*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/268725939)、[写真14](https://www.inaturalist.org/observations/384413463)、[観察331188398](https://www.inaturalist.org/observations/331188398)
- 解消した点:
  1. 銀白色の三角斑が目の縁にほぼ接し、縁がぼけて下の質感が見えるようになった。観察331188398にも目に接する銀白色の斑がある。
  2. 胸ビレの後ろ縁と軟条が濃くなり、体から分かれて見える。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）三角斑の下の先がやや細く尖る。少し丸めるとなお自然。

## 03 yomegochi-female（ヨメゴチ（雌） / *Calliurichthys japonicus*）

**判定: 要修正（小）**

- 比較した写真: [観察37259012](https://www.inaturalist.org/observations/37259012)、[観察358800895](https://www.inaturalist.org/observations/358800895)（iNaturalist 上の学名は *Callionymus japonicus*）
- 解消した点:
  1. 前へ膨らんだドーム形がなくなった。
  2. 前縁の下が体につながった。
  3. 棘の先が膜から出る形になった。
- 悪化した点:
  1. 棘の先が約10本、同じ大きさの鉤形で並び、ノコギリの歯やトゲのある生き物のように見える。第1背ビレは4棘のはずで、数が合わない。
  2. 第1背ビレの前端が目の出っ張りの後ろに直接つながり、目とヒレの境が分かりにくくなった。
- 修正点:
  1. 鉤形の先を消し、条を4本にして、その先だけを膜から短く出す（前の2本はやや長くてよい）。
  2. 前端の起点を少し後ろ（頭の後ろ、胸ビレの付け根の上寄り）へ下げ、目との間に背の輪郭を少し見せる。
  3. 眼状斑は今のまま残す。

## 04 manta（オニイトマキエイ / *Mobula birostris*）

**判定: 要修正（小）**

- 比較した写真: [観察73816808](https://www.inaturalist.org/observations/73816808)、[観察329383128](https://www.inaturalist.org/observations/329383128)、[写真1](https://www.inaturalist.org/observations/70602048)、[写真6](https://www.inaturalist.org/observations/336224218)、[写真11](https://www.inaturalist.org/observations/183679800)、[写真12](https://www.inaturalist.org/observations/319348703)
- 解消した点:
  1. 尾の付け根の左右に広がる三角が消え、中央の細い稜になった（前回の修正点1）。
- 悪化した点: なし。
- 修正点:
  1. 肩の白斑（前回の修正点2）がほぼ直っていない。明るくなり上端が少し内へ伸びただけで、細い三日月形のまま、光の反射に見える。観察329383128のように、頭のすぐ後ろから左右それぞれ幅の広い三角〜台形の白斑にして内側へ大きく広げ、中央には細めの黒いT字形を残す。前縁は口とほぼ平行、縁は少し不規則にする。
- 任意の手直し:
  1. （任意）尾の付け根の稜に、小さい背ビレと分かる低いふくらみを付ける。

## 05 hanagoi（ハナゴイ / *Pseudanthias pascalus*）

**判定: 合格**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/189068441)、[写真9](https://www.inaturalist.org/observations/112571650)、[写真14](https://www.inaturalist.org/observations/152480700)、[写真16](https://www.inaturalist.org/observations/187749800)
- 解消した点:
  1. 黒い瞳が入った。
  2. 背ビレと尻ビレの橙の帯が消え、橙は尾ビレ両葉の先だけになった（写真16と合う）。
  3. 体の黒点の並びが弱くなった。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）目から胸ビレへ向かう橙の線を少しはっきりさせる（写真9・14）。

## 06 kasumichouchouuo（カスミチョウチョウウオ / *Hemitaurichthys polylepis*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/106786835)、[写真5](https://www.inaturalist.org/observations/281190900)、[写真11](https://www.inaturalist.org/observations/230670893)、[写真13](https://www.inaturalist.org/observations/144037676)
- 解消した点:
  1. 頭の暗色部と黄色の境が、上側でなだらかになった。
  2. 額の角ばった段が目立たなくなり、頭がオリーブ寄りの褐色になった（写真11と合う）。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）鰓蓋の後ろの境はまだやや硬い。
  2. （任意）頭がわずかに白っぽく霞んで見えるので、濃さを少し戻す。

## 07 kuroheriitohikibera（クロヘリイトヒキベラ / *Cirrhilabrus cyanopleura*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/328256876)、[写真3](https://www.inaturalist.org/observations/140500831)、[写真9](https://www.inaturalist.org/observations/415735611)、[写真14](https://www.inaturalist.org/observations/72245151)、[写真15](https://www.inaturalist.org/observations/148662550)
- 解消した点:
  1. 尾ビレが丸い扇形になった。
  2. 胸ビレまわりから体側前部に黄〜橙の斑が入った。
  3. 後半身が橙〜赤紫の網目、腹が白になった。
  4. 背ビレが低くなり、橙〜桃紫に青い縁になった。
  5. 腹ビレの糸が短くなった。
- 悪化した点:
  1. 背ビレの前の部分から棘の先が消え、先端が丸い膜の切り株のようになった。旧版には棘がはっきりあった。
- 修正点:
  1. 背ビレ前部に短い棘の先を並べ、起点を低い尖った形にして背になじませる。色と高さは今のままでよい。
- 任意の手直し:
  1. （任意）肩の濃い青の斑は実物にも近い色があるが（写真9・14・15）、縁が塗りつぶしのようなので、鱗の網目を通す。
  2. （任意）橙と赤の彩度を少し下げる。実物は個体差が大きく、今の色は黄の強い個体（写真15）と青紫の個体の中間。
