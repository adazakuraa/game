# 正投影イラストのレビュー batch-07

- 素材: `code-batch7.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。manifest に本人の先行判定・コメントは 1 件も無い。
- 比較写真: iNaturalist の観察写真（撮影者が重ならないように 1 種につき最大 12 枚。ヨメゴチは 2 枚だけ）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号、「別名側写真N」は manifest と台帳の学名が違う種で、台帳に無い側の学名の写真。
- **写真の情報源は iNaturalist だけ。** 2 つ目の Wikimedia Commons は回数制限（429）と画像配信ホストの通信拒否で取得できなかった。
- Web 検索は 2 番と 4 番の特徴の確認に使った。検索の要約で、元ページは開いて確かめていない。
- 真横でない水中写真が多いので、比率は目測。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。

## 学名の食い違い（台帳 `factory/data/target-reconcile.json` が正）

4 種で manifest の学名が台帳と違い、いずれも iNaturalist の和名では台帳の学名が正しい。**manifest の学名を作る元の一覧を直す必要がある**（台帳は直していない）。

| No. | 和名 | manifest の学名（その和名） | 台帳の学名 | 画像 |
| --- | --- | --- | --- | --- |
| 12 | ハナゴイ | *Luzonichthys waitei*（ミナミハナダイ） | *Pseudanthias pascalus* | manifest 側の種になっている |
| 14 | ルリハタ | *Grammistes sexlineatus*（ヌノサラシ） | *Aulacocephalus temminckii* | manifest 側の種になっている |
| 21 | クロヘリイトヒキベラ | *Cirrhilabrus katherinae*（ゴシキイトヒキベラ） | *C. cyanopleura* | 台帳の種と合わない |
| 23 | テングハギモドキ | *Naso lopezi*（ナガテングハギモドキ） | *N. hexacanthus* | どちらとも合わない |

## まとめ

| 判定 | 件数 | No. |
| --- | --- | --- |
| 合格 | 8 | 03、05、10、15、17、18、22、24 |
| 要修正 | 16 | 01、02、04、06、07、08、09、11、12、13、14、16、19、20、21、23 |
| 写真取得不可 | 0 | — |
| 対象外（本人判定「側面OK」） | 0 | — |

要修正のうち大は 5 件（06、12、14、21、23）。うち別の種の絵は 4 件（12、14、21、23）。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | kitamakura | キタマクラ | 要修正（小） |
| 02 | akaamadai | アカアマダイ | 要修正（中） |
| 03 | higedai | ヒゲダイ | 合格 |
| 04 | yomegochi-female | ヨメゴチ（雌） | 要修正（中） |
| 05 | shirowani | シロワニ | 合格 |
| 06 | nitari | ニタリ | 要修正（大） |
| 07 | hammerhead | アカシュモクザメ | 要修正（中） |
| 08 | madaratobiei | マダラトビエイ | 要修正（小） |
| 09 | manta | オニイトマキエイ | 要修正（中） |
| 10 | pygmyseahorse | ピグミーシーホース | 合格 |
| 11 | kingyohanadai | キンギョハナダイ | 要修正（小） |
| 12 | hanagoi | ハナゴイ | 要修正（大・別種） |
| 13 | barahata | バラハタ | 要修正（小） |
| 14 | rurihata | ルリハタ | 要修正（大・別種） |
| 15 | kasumiaji | カスミアジ | 合格 |
| 16 | gt | ロウニンアジ | 要修正（中） |
| 17 | umeiro | ウメイロ | 合格 |
| 18 | sennendai | センネンダイ | 合格 |
| 19 | bara-fuedai | バラフエダイ | 要修正（中） |
| 20 | kasumichouchouuo | カスミチョウチョウウオ | 要修正（小） |
| 21 | kuroheriitohikibera | クロヘリイトヒキベラ | 要修正（大・別種） |
| 22 | napoleon | メガネモチノウオ | 合格 |
| 23 | tengumodoki | テングハギモドキ | 要修正（大・別種） |
| 24 | onikamasu | オニカマス | 合格 |

## 01 kitamakura（キタマクラ / *Canthigaster rivulata*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/373112683)、[写真5](https://www.inaturalist.org/observations/369226224)、[写真8](https://www.inaturalist.org/observations/383574418)、[写真2](https://www.inaturalist.org/observations/384495255)
- 根拠:
  - 同定は合っている。尖った口、背ビレ基部の黒斑、褐色の背と白い腹は写真1・2と一致する。成魚。
  - 体側の2本の暗色縦帯のうち、下の帯が途切れてまだら（白い抜けが多い）。写真1・5・8は、下の帯も胸ビレの下から尾の付け根まで1本の線として続く。
  - ヒレ（小さい背ビレ・尻ビレ、すぼめ気味の尾ビレ）、目の大きさ、真横の向きは妥当。
- 修正点:
  1. 下の縦帯を、上の帯とほぼ平行な連続した1本の暗色線にする。
  2. （任意）写真2のように、目のまわりから頬にかけて細い青色の波線を入れる。

## 02 akaamadai（アカアマダイ / *Branchiostegus japonicus*）

**判定: 要修正（中）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/268725939)、[写真6](https://www.inaturalist.org/observations/384413463)、[写真10](https://www.inaturalist.org/observations/266503888)、[写真3](https://www.inaturalist.org/observations/383859095)
- 根拠:
  - 体形、盛り上がった額、大きな目、体側中央の橙黄色の斑、尾ビレの黄色い縦筋と青い下部は写真2・6・10と一致する。成魚。
  - **目の後ろの銀白色の三角形斑が無い。** アカアマダイを近縁種（シロアマダイ・キアマダイ）と分ける目印とされる（[Honda 釣り魚図鑑](https://www.honda.co.jp/fishing/picture-book/shiroamadai/)。検索の要約による）。今回の写真は死後の個体ばかりで、斑の形は写真から確かめきれなかった。
  - 胸ビレが体に溶け込んでほとんど見えない。
- 修正点:
  1. 目の後ろ下の角に、逆三角形の銀白色の斑を入れる。
  2. 胸ビレの輪郭を、透ける膜として分かるように描く。

## 03 higedai（ヒゲダイ / *Hapalogenys sennin*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/219133667)、[写真3](https://www.inaturalist.org/observations/324178582)、[写真4](https://www.inaturalist.org/observations/358871472)
- 根拠:
  - 急に立ち上がる額、厚い唇、下あごの短いひげの房、灰褐色〜銅色の体、暗色のヒレは写真1・3・4と一致する。成魚。
  - 目の大きさは妥当。ほぼ真横。
- 修正点:
  1. （任意）腹ビレが2枚ずれて見えるので、奥の1枚を手前に重ねると正投影らしくなる。

## 04 yomegochi-female（ヨメゴチ（雌） / *Calliurichthys japonicus*）

**判定: 要修正（中）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/358800895)、[写真2](https://www.inaturalist.org/observations/37259012)
- 根拠:
  - **比較の限界:** 写真は2枚だけで、どちらも背ビレを畳んで底にいる姿。雌のヒレの模様は写真で確かめられていない。雌雄の違いは[検索の要約](https://zukan.com/fish/internal515)に頼った（雄は第1背ビレの第1・2棘が糸状に伸びる。白く縁取られた黒い眼状斑は雌雄とも）。
  - 細長く平たい体、尖った口、上寄りの目、砂色の体色は写真1・2と矛盾しない。糸状の棘が無く、眼状斑があるので、雌の指定には合っている。
  - **ヒレが切り紙のように見える。** 第1背ビレは直線で囲まれた板状の多角形で、棘が無い。第2背ビレと尾ビレの縁は三角の鋸歯が並び、根元が体から離れて見える。
- 修正点:
  1. 第1背ビレは、棘（条）と丸みのある膜で描き直す。眼状斑は残す。
  2. 第2背ビレ・尾ビレの縁の鋸歯をならし、根元を体につなげる。
  3. 泳ぐ姿に合わせるなら、第1背ビレは少し寝かせる。

## 05 shirowani（シロワニ / *Carcharias taurus*）

**判定: 合格**

- 比較した写真: [写真9](https://www.inaturalist.org/observations/233284318)、[写真4](https://www.inaturalist.org/observations/18322591)、[写真8](https://www.inaturalist.org/observations/13908588)
- 根拠:
  - 扁平で尖った吻、小さい目、ほぼ同じ大きさの2つの背ビレと尻ビレ、体後半の暗色の小斑、非対称の尾ビレは写真9・4・8と一致する。成魚。
  - 第1背ビレが腹ビレ寄りにある点もシロワニの特徴に合う。真横の向きは妥当。
- 修正点:
  1. （任意）写真4のように、口から細く尖った歯がもう少し突き出して見えるようにする。

## 06 nitari（ニタリ / *Alopias pelagicus*）

**判定: 要修正（大）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/392380861)、[写真10](https://www.inaturalist.org/observations/392756400)、[写真5](https://www.inaturalist.org/observations/266508619)
- 根拠:
  - 小さめの頭、大きな黒い目、青灰色の背と白い腹、幅のある胸ビレの位置は写真と矛盾しない。
  - **尾ビレの上葉が短すぎる。** 画像は吻から尾の付け根までの約半分の長さしかない。写真2・5・10では、上葉は胴（吻〜尾の付け根）と同じくらいか、それ以上ある。ニタリを見分ける一番の特徴。
  - 胸ビレの先が細く尖っている。ニタリは先が丸みを帯びる（写真10）。
- 修正点:
  1. 尾ビレ上葉を、胴と同じ長さまで伸ばす（画角に収まるよう全体を縮める）。
  2. 胸ビレの先を幅広く丸くする。

## 07 hammerhead（アカシュモクザメ / *Sphyrna lewini*）

**判定: 要修正（中）**

- 比較した写真: [写真9](https://www.inaturalist.org/observations/107636912)、[写真10](https://www.inaturalist.org/observations/86278862)、[写真11](https://www.inaturalist.org/observations/225029353)
- 根拠:
  - 高い第1背ビレ、小さい第2背ビレ、灰褐色の背と白い腹、胸ビレ先端の暗色はアカシュモクザメに合う。成魚（若め）。
  - **頭の形が真横の投影になっていない。** ハンマーが吻の前へ櫂のように突き出し、その後ろに目がある。真横から見ると、手前に張り出した翼は薄い塊に見え、目はその先端（塊の中ほど）に付く（写真9）。
  - 奥の胸ビレが腹の下に大きくのぞき、少し斜めから見た形になっている。
- 修正点:
  1. 頭を、前端が丸くまとまった薄い板の側面にして、目をその中ほどに置く。前へ長く突き出させない。
  2. 奥の胸ビレは手前の胸ビレの陰にほぼ隠す。

## 08 madaratobiei（マダラトビエイ / *Aetobatus narinari*）

**判定: 要修正（小）**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/110530674)、[写真9](https://www.inaturalist.org/observations/197278644)、[写真8](https://www.inaturalist.org/observations/247179845)
- 根拠:
  - ひし形の体盤、暗色の地に散る白点、根元に小さい背ビレのある細長い尾は写真5・9と一致する。成魚。真上からの正投影で、左右対称。
  - **頭の先が細い三角に尖っている。** 写真5・8・9の吻は、体盤から突き出た幅のある丸い「くちばし」形。
- 修正点:
  1. 吻を長めで先の丸いへら状にし、頭の両脇の目と噴水孔のふくらみを分かるようにする。

## 09 manta（オニイトマキエイ / *Mobula birostris*）

**判定: 要修正（中）**

- 比較した写真: [写真11](https://www.inaturalist.org/observations/183679800)、[写真12](https://www.inaturalist.org/observations/319348703)、[写真6](https://www.inaturalist.org/observations/336224218)、[写真2](https://www.inaturalist.org/observations/35661833)
- 根拠:
  - 体盤の輪郭、前向きの口、細い尾は写真と合う。真上からの正投影。
  - **背中が一様な黒で、模様が無い。** オニイトマキエイの普通の体色は、頭の後ろの左右に白い肩の斑がある（写真11・12）。全身が黒い個体もいるが、図鑑の代表の姿としては種が伝わりにくい。
  - 頭ビレが小さい角のように短い（写真2）。
  - 尾の付け根の小さい背ビレが見えない。
- 修正点:
  1. 左右の肩に白い斑を入れる（中央は黒で分ける）。
  2. 頭ビレを、巻いた状態でも分かる長さにする。
  3. 尾の付け根に小さい背ビレを描く。

## 10 pygmyseahorse（ピグミーシーホース / *Hippocampus bargibanti*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/93110330)、[写真8](https://www.inaturalist.org/observations/70306560)、[写真10](https://www.inaturalist.org/observations/150019388)
- 根拠:
  - 短い吻、白〜淡桃色の地に大きな赤いこぶ、巻いた尾、背の小さい背ビレは写真1・8・10と一致する。成魚。直立の真横。
- 修正点:
  1. （任意）目をひと回り大きくし、写真1・8のような輪を付ける。

## 11 kingyohanadai（キンギョハナダイ / *Pseudanthias squamipinnis*）

**判定: 要修正（小）**

- 比較した写真: [写真12](https://www.inaturalist.org/observations/111940620)、[写真4](https://www.inaturalist.org/observations/299495654)、[写真6](https://www.inaturalist.org/observations/73564492)、[写真1](https://www.inaturalist.org/observations/285726633)
- 根拠:
  - 橙色の体、目から胸ビレへ走る紫の線、三日月形の尾ビレは写真12・6の雌・若い個体と一致する。成魚。
  - **雌雄の特徴が混ざっている。** 体色は雌だが、背ビレの棘が1本糸状に突き出している。糸状の棘は雄の特徴で、雄の体は赤紫で胸ビレに赤い斑がある（写真1・4）。manifest に雌雄の指定は無い。
- 修正点:
  1. 雌として使うなら、突き出た棘を背ビレの高さにそろえる（雄にするなら体色ごと作り直す）。

## 12 hanagoi（ハナゴイ / *Luzonichthys waitei*）

**判定: 要修正（大・別種）**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/189068441)、[写真10](https://www.inaturalist.org/observations/187749800)、[写真4](https://www.inaturalist.org/observations/224571088)、[別名側写真1](https://www.inaturalist.org/observations/405962574)、[別名側写真6](https://www.inaturalist.org/observations/148572377)、[別名側写真12](https://www.inaturalist.org/observations/337758297)
- 根拠:
  - **画像はハナゴイではない。** manifest の学名 *Luzonichthys waitei* は iNaturalist の和名で「ミナミハナダイ」。台帳のハナゴイは *Pseudanthias pascalus*。
  - 画像は黄色い背、桃紫の腹、2つに分かれた背ビレ、細長い体で、*L. waitei*（別名側の写真）の姿。
  - ハナゴイ（写真4・5・10）は全身がほぼ一様な紫で、背ビレは1つながり、体はやや高い。雄は吻の先が尖る。
- 修正点:
  1. *Pseudanthias pascalus* として描き直す：一様な紫の体、1つながりの背ビレ、深く切れ込んだ尾ビレ。
  2. 今の画像は、ミナミハナダイを扱う予定が無ければ使わない。

## 13 barahata（バラハタ / *Variola louti*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/107870999)、[写真6](https://www.inaturalist.org/observations/57522183)、[写真9](https://www.inaturalist.org/observations/341654142)、[写真10](https://www.inaturalist.org/observations/415489515)
- 根拠:
  - 橙赤色の地に青紫の小点、深い三日月形の尾ビレ、背・尻・尾・腹ビレの黄色い縁は写真2・9と一致する。成魚。目の大きさ、真横は妥当。
  - **胸ビレに黄色い縁が無い。** 写真6・9・10は胸ビレの先が幅広く黄色い。
  - 写真2・6に比べて、体高がやや低い。
- 修正点:
  1. 胸ビレの後ろ縁を黄色にする。
  2. （任意）体高を1割ほど増す。

## 14 rurihata（ルリハタ / *Grammistes sexlineatus*）

**判定: 要修正（大・別種）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/218253442)、[写真6](https://www.inaturalist.org/observations/293319618)、[写真10](https://www.inaturalist.org/observations/287479999)、[別名側写真1](https://www.inaturalist.org/observations/414323373)、[別名側写真9](https://www.inaturalist.org/observations/387516039)、[別名側写真7](https://www.inaturalist.org/observations/413387893)
- 根拠:
  - **画像はルリハタではない。** manifest の学名 *Grammistes sexlineatus* は「ヌノサラシ」。台帳のルリハタは *Aulacocephalus temminckii* で、ヌノサラシは台帳に別の項目がある。
  - 画像は黒地に黄白色の縦じまで、ヌノサラシの模様（別名側の写真1・9）。
  - ルリハタ（写真2・6・10）は瑠璃色の体に、吻から目を通り背の上を尾の付け根まで走る太い黄色の帯が1本。
- 修正点:
  1. *A. temminckii* として描き直す。
  2. 今の画像をヌノサラシに回すなら、別名側の写真9に合わせて、体高を増し、受け口にする。

## 15 kasumiaji（カスミアジ / *Caranx melampygus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/136780823)、[写真9](https://www.inaturalist.org/observations/151204970)、[写真10](https://www.inaturalist.org/observations/24319221)
- 根拠:
  - 黄緑がかった銀色の背に黒と青の小点、青い背ビレ・尻ビレ・尾ビレ、側線後部の稜鱗は写真1・9・10と一致する。成魚。体高、目の大きさ、真横は妥当。

## 16 gt（ロウニンアジ / *Caranx ignobilis*）

**判定: 要修正（中）**

- 比較した写真: [写真7](https://www.inaturalist.org/observations/379312621)、[写真1](https://www.inaturalist.org/observations/8860997)、[写真2](https://www.inaturalist.org/observations/140004261)
- 根拠:
  - 丸く盛り上がる額、長い鎌形の胸ビレ、尾の付け根の稜鱗はロウニンアジに合う。成魚。
  - **全身が黒〜銅色。** 写真1・2・7は銀灰色。黒っぽくなる個体もいるとされるが、今回の写真では確認していない。
  - **第2背ビレの前端の伸びがほとんど無い。** 写真1・7は鎌形にはっきり立つ。
- 修正点:
  1. 体を銀灰色（背は濃いめ、小黒点を散らす）にする。
  2. 第2背ビレの前端を、尻ビレと同じくらいの鎌形にする。

## 17 umeiro（ウメイロ / *Paracaesio xanthura*）

**判定: 合格**

- 比較した写真: [写真8](https://www.inaturalist.org/observations/33355979)、[写真1](https://www.inaturalist.org/observations/4798720)、[写真6](https://www.inaturalist.org/observations/183149225)
- 根拠:
  - 青い体、背の前方から尾へ広がる黄色の帯、黄色い二叉の尾は写真8・1・6と一致する。成魚。背ビレを畳んだ遊泳姿で、体形、目、真横は妥当。

## 18 sennendai（センネンダイ / *Lutjanus sebae*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/70549798)、[写真2](https://www.inaturalist.org/observations/332221889)、[写真5](https://www.inaturalist.org/observations/192448065)
- 根拠:
  - 白地に3本の赤帯（目を通る帯、背ビレ前部から腹の帯、背ビレから尾の下葉へ曲がる帯）の位置は写真1・2・5と一致する。体形、ヒレ、目、真横は妥当。
  - 帯がはっきりした若めの成魚の色。大型の老成魚は帯が薄くなるが、図鑑の姿としてはこのままでよい。

## 19 bara-fuedai（バラフエダイ / *Lutjanus bohar*）

**判定: 要修正（中）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/27670078)、[写真4](https://www.inaturalist.org/observations/106810816)、[写真8](https://www.inaturalist.org/observations/256961407)、[写真1](https://www.inaturalist.org/observations/335179877)
- 根拠:
  - 体形、背ビレ・尻ビレの暗色、長い胸ビレは写真3・8に合う。
  - **背中に白い点が2つある。** この2点は幼魚・若魚の特徴（写真1）で、光の反射にも見える。成魚の写真3・4・8には無い。
  - 目が大きく、鮮やかすぎる黄色。
  - 目の前の、鼻孔から目へ向かう溝（フエダイ類の中で本種の目印）が弱い。
- 修正点:
  1. 背の白点2つを消す。
  2. 目をひと回り小さくし、橙がかった色に抑える。
  3. 目の前の溝を1本入れ、体に赤褐〜紫灰の色味を足す。

## 20 kasumichouchouuo（カスミチョウチョウウオ / *Hemitaurichthys polylepis*）

**判定: 要修正（小）**

- 比較した写真: [写真10](https://www.inaturalist.org/observations/230670893)、[写真5](https://www.inaturalist.org/observations/281190900)、[写真2](https://www.inaturalist.org/observations/106786835)
- 根拠:
  - 白い三角形と、背側・尻側の黄色、白い尾ビレの配置は写真10・5・2と一致する。成魚。体形、目、真横は妥当。
  - 頭と縁が橙色に寄っている。写真の多くは鮮やかなレモン色で、頭は暗い黄褐色。
- 修正点:
  1. 黄色部をレモン色寄りにし、頭を暗い黄褐色にする。
  2. （任意）背ビレの棘の鋸歯状の先を分かるようにする。

## 21 kuroheriitohikibera（クロヘリイトヒキベラ / *Cirrhilabrus katherinae*）

**判定: 要修正（大・別種）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/328256876)、[写真8](https://www.inaturalist.org/observations/375720415)、[写真10](https://www.inaturalist.org/observations/72245151)、[写真11](https://www.inaturalist.org/observations/415735611)、[別名側写真1](https://www.inaturalist.org/observations/221048900)、[別名側写真2](https://www.inaturalist.org/observations/381243275)、[別名側写真3](https://www.inaturalist.org/observations/330192679)
- 根拠:
  - **画像はクロヘリイトヒキベラではない。** manifest の学名 *Cirrhilabrus katherinae* は iNaturalist の和名で「ゴシキイトヒキベラ」。台帳の *C. cyanopleura* が「クロヘリイトヒキベラ」。
  - 画像は赤褐色の背、白い腹、青く縁取った黒い背ビレ・尻ビレで、*C. cyanopleura* の写真のどれとも合わない。
  - *C. cyanopleura*（写真1・10・11）は、体の前半が青緑〜濃紺、後半が紫〜橙で網目状の鱗があり、背ビレは赤い。
  - 画像が *C. katherinae* として正しいかは判断していない（別名側の写真は遠く小さい）。
- 修正点:
  1. *C. cyanopleura* の雄として描き直す。

## 22 napoleon（メガネモチノウオ / *Cheilinus undulatus*）

**判定: 合格**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/66698457)、[写真8](https://www.inaturalist.org/observations/67205866)、[写真10](https://www.inaturalist.org/observations/180606793)、[写真4](https://www.inaturalist.org/observations/38649593)
- 根拠:
  - こぶ状の額、厚い唇、目の前後の2本の黒線、顔の迷路模様、体の縦じま、黄色く縁取った丸い尾ビレは写真4・6・8と一致する。成魚。目の大きさ、真横は妥当。
- 修正点:
  1. （任意）大型の雄にするなら、こぶをもう少し張り出させる（写真8）。

## 23 tengumodoki（テングハギモドキ / *Naso lopezi*）

**判定: 要修正（大・別種）**

- 比較した写真: [写真10](https://www.inaturalist.org/observations/223431870)、[写真12](https://www.inaturalist.org/observations/333072429)、[写真2](https://www.inaturalist.org/observations/317930515)、[別名側写真2](https://www.inaturalist.org/observations/116872413)、[別名側写真7](https://www.inaturalist.org/observations/150767960)、[別名側写真12](https://www.inaturalist.org/observations/251033921)
- 根拠:
  - **画像はテングハギモドキではなく、テングハギ属の体つきでもない。** manifest の学名 *Naso lopezi* は「ナガテングハギモドキ」。台帳のテングハギモドキは *N. hexacanthus*。
  - 画像はどちらとも合わない。尾の付け根に黒い骨質板が3つ、背ビレ前部に長い棘が多数、体高が高い。ニザダイの仲間（*Prionurus*）に近い形に見える。
  - *N. hexacanthus*（写真10・12・2）は紡錘形で、背は青灰色、腹は黄色がかり、尾ビレは青。背ビレ・尻ビレは低くしまがない。尾の付け根の骨質板は2つ。
  - *N. lopezi*（別名側の写真）はさらに細長く、暗色の小点が散る。
- 修正点:
  1. *N. hexacanthus* として描き直す：角の無い頭、前鰓蓋と鰓蓋の縁の暗色線、低い背ビレ、2つの骨質板、青い尾ビレ。

## 24 onikamasu（オニカマス / *Sphyraena barracuda*）

**判定: 合格**

- 比較した写真: [写真9](https://www.inaturalist.org/observations/148569621)、[写真10](https://www.inaturalist.org/observations/145114415)、[写真2](https://www.inaturalist.org/observations/15124078)
- 根拠:
  - 突き出た下あご、離れた2つの背ビレ、背の暗色横帯、下側面の不規則な黒斑、先の白い尾ビレは写真9・10と一致する。成魚。目、真横は妥当。
- 修正点:
  1. （任意）体高を少し増す（写真9の大型魚はもっと太い）。
