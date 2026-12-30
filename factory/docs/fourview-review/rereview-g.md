# 正投影イラストの再レビュー rereview-g（batch-07 の修正版16種）

- 素材: `code-rereview-g.zip`（修正前・修正版の組と manifest.json）。16組はすべて開いて確認した。
- manifest.json にあるのは番号・種ID・ファイル名だけ。和名と学名は [batch-07.md](batch-07.md) と台帳（`factory/data/target-reconcile.json`）から引いた。
- 基準: batch-07.md の指摘。
- 実物写真: iNaturalist の観察写真（撮影者が重ならないように種ごとに最大16枚。オニイトマキエイは背面を探すために64枚を追加）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号で、batch-07 の番号とは別。
- **写真の情報源は iNaturalist だけ。** Wikimedia Commons は回数制限（429）で取得できなかった。文献などでの裏付けはしていない。
- 比率は目測と画像上の簡易な比較で、目安。
- 判定は「指摘が残っている・新しいズレや加工跡がある」ものを要修正にした。任意の手直しだけなら合格。
- 「悪化した点」は、旧版と比べて新版で悪くなった所。

## 写真が少なく判定が弱い種

- **ヨメゴチ（雌）**: 2観察だけ。どちらも背ビレを畳むか、模様の見えない姿で、**雌の第1背ビレの形と模様は写真で確かめられていない**。ヒレの指摘は、絵としての不自然さが根拠。
- **アカアマダイ**: 10枚あるがすべて水揚げ後の個体。銀白色の斑の形がはっきり分かるのは写真8くらい。
- **オニイトマキエイ**: 背面が分かる写真は少ない。
- **ルリハタ**: 10枚。全身がはっきりした水中写真は数枚。

## 一覧（合格 9、要修正 7）

| No. | ID | 和名 | 判定 | 悪化 |
| --- | --- | --- | --- | --- |
| 01 | kitamakura | キタマクラ | 要修正（小） | あり |
| 02 | akaamadai | アカアマダイ | 要修正（小） | あり |
| 03 | yomegochi-female | ヨメゴチ（雌） | 要修正（小） | なし |
| 04 | nitari | ニタリ | 合格 | あり |
| 05 | hammerhead | アカシュモクザメ | 合格 | なし |
| 06 | madaratobiei | マダラトビエイ | 合格 | なし |
| 07 | manta | オニイトマキエイ | 要修正（中） | あり |
| 08 | kingyohanadai | キンギョハナダイ | 合格 | なし |
| 09 | hanagoi | ハナゴイ | 要修正（小） | あり |
| 10 | barahata | バラハタ | 合格 | あり |
| 11 | rurihata | ルリハタ | 合格 | なし |
| 12 | gt | ロウニンアジ | 合格 | なし |
| 13 | bara-fuedai | バラフエダイ | 合格 | なし |
| 14 | kasumichouchouuo | カスミチョウチョウウオ | 要修正（小） | あり |
| 15 | kuroheriitohikibera | クロヘリイトヒキベラ | 要修正（大） | あり |
| 16 | tengumodoki | テングハギモドキ | 合格 | なし |

## 01 kitamakura（キタマクラ / *Canthigaster rivulata*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/373112683)、[写真2](https://www.inaturalist.org/observations/384495255)、[写真13](https://www.inaturalist.org/observations/165855301)、[写真16](https://www.inaturalist.org/observations/405128401)
- 解消した点:
  1. 下の縦帯が、胸ビレの下から尾の付け根まで続く1本の線になった。写真1の2本の帯の並びと合う。
- 悪化した点:
  1. 目の下から胸ビレの下へ、細い青線が1本だけ足されている。実物の青い模様（写真2・13）は細い線が何本も並ぶもので、1本だけだと描き足した線やひび割れに見える。
- 修正点:
  1. 青線を消すか、吻から頬にかけての短い波線を数本にして体の色になじませる（前回の指摘では任意項目）。
  2. （任意）下の帯の濃さと太さに少しむらを付ける。今は輪郭が均一すぎる。

## 02 akaamadai（アカアマダイ / *Branchiostegus japonicus*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/268725939)、[写真8](https://www.inaturalist.org/observations/331188398)、[写真10](https://www.inaturalist.org/observations/266503888)
- 解消した点:
  1. 目の後ろ下に銀白色の三角斑が入った。写真8にも同じ位置の銀白色の斑がある。
- 悪化した点:
  1. 三角斑が平らで縁が硬く、貼り付けたように見える（旧版に無かった加工跡）。
- 修正点:
  1. 三角斑を目の縁に接させ（今は少しすき間がある）、縁をぼかして鱗や皮膚の質感を通す。
  2. 前回の指摘2（胸ビレが体に溶け込む）は直っていない。胸ビレの後ろ縁と軟条を少し濃くする。

## 03 yomegochi-female（ヨメゴチ（雌） / *Calliurichthys japonicus*）

**判定: 要修正（小）**

- 比較した写真: [観察37259012](https://www.inaturalist.org/observations/37259012)、[観察358800895](https://www.inaturalist.org/observations/358800895)
- 解消した点:
  1. 第1背ビレが、直線の板から、条のある丸い膜になった。眼状斑は残っている。
  2. 第2背ビレ・尾ビレの縁の尖った三角の鋸歯が、丸い波形になった。
- 悪化した点: なし。
- 修正点:
  1. 第1背ビレが前へ大きく膨らんだドーム形で、貝殻かヘルメットのように見える。棘の先が膜から少し出る形にし、前縁の膨らみを抑える。
  2. 前縁の下が体から浮いている。根元を前端まで体につなげる。
  3. （任意）尾ビレの付け根を少し太くして、体とのつながりをはっきりさせる。

## 04 nitari（ニタリ / *Alopias pelagicus*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/392380861)、[写真10](https://www.inaturalist.org/observations/392756400)、[写真14](https://www.inaturalist.org/observations/341521407)
- 解消した点:
  1. 尾ビレ上葉が胴（吻〜尾の付け根）とほぼ同じ長さになった。
  2. 胸ビレが幅広く、先の丸い形になった。
- 悪化した点:
  1. 全体を縮めたため、魚の描かれる画素数が減った。背景を8倍に強調すると、上下にごく薄い横の破線がある（等倍ではほぼ見えない）。
- 任意の手直し:
  1. （任意）上葉の先半分が糸のように細い。少し幅を持たせ、先端に小さい切れ込みのある小葉を付ける（写真2）。
  2. （任意）切り抜きに使うなら、背景の薄い横線を消す。

## 05 hammerhead（アカシュモクザメ / *Sphyrna lewini*）

**判定: 合格**

- 比較した写真: [写真9](https://www.inaturalist.org/observations/107636912)、[写真10](https://www.inaturalist.org/observations/86278862)
- 解消した点:
  1. 前へ櫂のように突き出していた頭が短くまとまり、目が側面の中ほどに来た。
  2. 奥の胸ビレがほぼ手前の胸ビレと体の陰に隠れた。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）腹の下に残る奥の胸ビレの小さい黒い端を消す。
  2. （任意）頭の前端をもう少し丸くする。

## 06 madaratobiei（マダラトビエイ / *Aetobatus narinari*）

**判定: 合格**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/110530674)、[写真5](https://www.inaturalist.org/observations/247179845)
- 解消した点:
  1. 吻が尖った三角から、先の丸いへら状になった。
  2. 頭の両脇の目のふくらみと噴水孔が分かる。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）写真4に比べると吻がやや短い。

## 07 manta（オニイトマキエイ / *Mobula birostris*）

**判定: 要修正（中）**

- 比較した写真: [観察73816808](https://www.inaturalist.org/observations/73816808)、[観察329383128](https://www.inaturalist.org/observations/329383128)、[観察314731867](https://www.inaturalist.org/observations/314731867)
- 解消した点:
  1. 肩に白い模様が入り、頭ビレが少し長くなった。
- 悪化した点:
  1. 尾の付け根に、左右へ平たく広がる三角のひれ状のものができた。真上から見た小さい背ビレではなく、裾か2枚目の腹ビレに見える。旧版のほうが自然。
- 修正点:
  1. 尾の付け根の三角を消し、中央に細い稜として立つ小さい背ビレを1枚描く。
  2. 肩の白斑が細い三日月形で、光の反射に見える。観察73816808・329383128のように、頭のすぐ後ろから始まる幅の広い白斑にし、前縁を口とほぼ平行にして、中央に黒いT字形を残す。

## 08 kingyohanadai（キンギョハナダイ / *Pseudanthias squamipinnis*）

**判定: 合格**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/200441041)、[写真6](https://www.inaturalist.org/observations/261373953)
- 解消した点:
  1. 糸状に突き出た棘が消え、雌の姿にそろった。消した跡は見えない。
- 悪化した点: なし。
- 修正点: なし。

## 09 hanagoi（ハナゴイ / *Pseudanthias pascalus*）

**判定: 要修正（小）**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/189068441)、[写真9](https://www.inaturalist.org/observations/152480700)、[写真10](https://www.inaturalist.org/observations/483381)、[写真12](https://www.inaturalist.org/observations/187749800)、[写真15](https://www.inaturalist.org/observations/394898245)
- 解消した点:
  1. 別種（ミナミハナダイ）の絵から、ハナゴイの紫の体に描き直された。
  2. 背ビレが1つながりで、尾ビレは深く切れ込み、吻は尖る。
- 悪化した点:
  1. 目が青緑一色で、黒い瞳が無い。旧版には瞳があった。写真4・9・12の目は瞳が黒い。
- 修正点:
  1. 黒い瞳を入れる。
  2. 背ビレと尻ビレの縁を通る鮮やかな橙の帯を消すか、ごく淡くする。今回見た写真に、この帯は見当たらない。橙は尾ビレ両葉の先端に少し（写真10・12）。
  3. （任意）体の黒い点の並びを弱める。

## 10 barahata（バラハタ / *Variola louti*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/107870999)、[写真8](https://www.inaturalist.org/observations/341654142)、[写真9](https://www.inaturalist.org/observations/415489515)
- 解消した点:
  1. 胸ビレの後ろ縁が黄色くなった。
  2. 体高が1割増した。
- 悪化した点:
  1. 体高は画像全体を縦に1.1倍に引き伸ばして作っている（1792×1344→1792×1478）。縦を戻すと旧版との差は胸ビレだけ。目、斑点、各ヒレも縦に伸びている。見た目の違和感は小さい。
- 任意の手直し:
  1. （任意）目と斑点を丸く戻す。画像の寸法を旧版にそろえる必要がある工程なら、直してから使う。

## 11 rurihata（ルリハタ / *Aulacocephalus temminckii*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/218253442)、[写真3](https://www.inaturalist.org/observations/200680924)、[写真6](https://www.inaturalist.org/observations/293319618)、[写真9](https://www.inaturalist.org/observations/214154550)
- 解消した点:
  1. 別種（ヌノサラシ）の絵から、ルリハタに描き直された。瑠璃色の体、吻から目を通り背の上を尾の付け根まで走る黄色の帯、上あご沿いの枝分かれが写真と合う。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）背ビレの棘の部分が体に埋もれている。棘の輪郭を分かるようにする（写真2）。

## 12 gt（ロウニンアジ / *Caranx ignobilis*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/8860997)、[写真2](https://www.inaturalist.org/observations/140004261)、[写真9](https://www.inaturalist.org/observations/379312621)
- 解消した点:
  1. 黒〜銅色から銀灰色になり、小黒点が入った。
  2. 第2背ビレの前端が鎌形に立った。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）黒点の大きさをそろえ、背側にも薄く散らす（写真2）。

## 13 bara-fuedai（バラフエダイ / *Lutjanus bohar*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/27670078)、[写真3](https://www.inaturalist.org/observations/106810816)、[写真5](https://www.inaturalist.org/observations/240733080)、[写真14](https://www.inaturalist.org/observations/178394419)
- 解消した点:
  1. 背の白点2つが消えた。
  2. 目が小さくなり、橙色に抑えられた。
  3. 目の前に溝が入り、体が赤褐〜紫灰になった。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）目の前の溝が細い線で、拡大するとひびのように見える。幅のある浅いくぼみにする。

## 14 kasumichouchouuo（カスミチョウチョウウオ / *Hemitaurichthys polylepis*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/106786835)、[写真9](https://www.inaturalist.org/observations/230670893)
- 解消した点:
  1. 黄色がレモン色になり、頭が暗い色になった。背ビレの棘の先が分かる。
- 悪化した点:
  1. 頭の褐色部が、硬い輪郭の塗り分けになった。額の角ばった段が旧版より目立つ。
- 修正点:
  1. 褐色と黄色の境を、写真2・9のようになだらかにつなぐ。
  2. 額の段を消し、褐色を少しオリーブ寄りにする。

## 15 kuroheriitohikibera（クロヘリイトヒキベラ / *Cirrhilabrus cyanopleura*）

**判定: 要修正（大）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/134721588)、[写真3](https://www.inaturalist.org/observations/13181187)、[写真6](https://www.inaturalist.org/observations/216005799)、[写真13](https://www.inaturalist.org/observations/65215368)
- 解消した点:
  1. ゴシキイトヒキベラの絵から描き直され、体の前半が青緑、後半に網目状の鱗が出た。
- 悪化した点:
  1. 尾ビレが上下の先が糸状に伸びる三日月形になった。実物は丸い〜まっすぐな尾で、旧版の丸い尾のほうが近い。
- 修正点:
  1. 尾ビレを丸い扇形（または後縁がまっすぐ）にする（写真1・3・6）。
  2. 胸ビレのまわりから体側前部に黄〜橙の大きな斑を入れる（写真1・6。写真3のように淡い個体もいる）。
  3. 後半身の網目は黄〜橙〜赤紫、腹は白〜水色にする。今は全体が紫。
  4. 背ビレを低くし、真っ赤な帆のような形をやめて、橙〜桃紫に青い縁にする。
  5. 腹ビレの長い糸を短くする。
  6. 前回（batch-07）の「背ビレは赤い」という書き方は大ざっぱだった。上の項目に差し替える。

## 16 tengumodoki（テングハギモドキ / *Naso hexacanthus*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/317930515)、[写真8](https://www.inaturalist.org/observations/333072429)、[写真10](https://www.inaturalist.org/observations/366299147)
- 解消した点:
  1. 別の姿の絵から描き直された。角の無い頭、紡錘形の体、低い背ビレ・尻ビレ、鰓蓋まわりの2本の暗色線、青い尾ビレ、尾の付け根の骨質板2つが写真と合う。
- 悪化した点: なし。
- 任意の手直し:
  1. （任意）骨質板が穴か裂け目のように見える。後ろの1枚は尾ビレの根元にかかっているので、尾の付け根の上に小さい黒褐色の板として2枚寄せる。
  2. （任意）体側の薄い縦すじを弱める。

## 補足（判定外）

- マダラトビエイ: iNaturalist では *Aetobatus narinari* と *A. ocellatus* の両方に和名「マダラトビエイ」が付いている。台帳は *A. narinari*。日本の個体群がどちらかは今回調べていない。台帳は変えていない。
