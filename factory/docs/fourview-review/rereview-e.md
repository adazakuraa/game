# 正投影イラストの再レビュー rereview-e（第5便・第8便の修正版25種）

- 素材: `code-rereview-e.zip`（修正前・修正版の組と manifest.json）。25組すべてを開き、必要な箇所は拡大して確認した。
- 基準: [batch-05.md](batch-05.md)・[batch-08.md](batch-08.md) の指摘。
- manifest には種IDと画像名だけがある。和名・学名は `factory/data/target-reconcile.json` と前回レビューから取った。
- 実物写真: iNaturalist のオープンライセンス写真を種ごとに撮影者を変えて最大12枚ダウンロードし、開いて見比べた（研究用グレードを優先。足りない種はグレード指定なし）。写真はリポジトリに入れず、主に使った観察へのリンクを載せる。「写真N」はその種の通し番号。
- **写真の情報源は iNaturalist だけ。** Wikimedia Commons は回数制限（429）で取得できなかった。
- 比率は画面上の簡易計測と目測で、目安。
- 「悪化」は、旧版より新版が悪くなった点。

## まとめ

- 合格 15 種、要修正 10 種。
- 悪化がある種: 03 チンアナゴ、07 コバンアジ、08 ヒゲハギ、10 ミナミハコフグ（幼魚）、12 ドクウツボ、15 ダンクルオステウス、16 ジンベエザメ、21 コバンザメ。
- 別種だったシコンハタタテハゼ・アカモンガラ・コバンアジは、正しい種に直っている。
- 旧版と新版で画像の大きさが違う組がある（02・03・05・07・12・13・24・25）。後の工程が大きさをそろえる前提なら確認する。

## 写真が少ない・判定が弱い種

- ネコザメ（nekozame）: 真横の写真が少ない。
- シコンハタタテハゼ（shikonhatatatehaze）: 写真は4枚だけ。判定は弱め。
- ダンクルオステウス（dunkleosteus）: 絶滅種。比べたのは頭の骨格標本・レプリカだけで、胴と尾は判定していない。
- マイワシ（sardine）: iNaturalist は *Sardinops* 属（*S. sagax* など）で取得。鮮明な側面は写真11が中心。
- アカマンボウ（akamanbou）: *Lampris* 属で取得したので近縁種が混ざる。水中写真は無く、陸揚げの写真。
- ザトウクジラ（humpback）: 尾を真横から写した写真は少ない。
- イボダイ（ibodai）: 市場・陸揚げの写真が中心で、ヒレを広げた鮮明な側面が少ない。判定はやや弱め。
- ホッケ（hokke）: 陸揚げ・水槽の写真が中心。

## 一覧

| No. | ID | 和名 | 判定 | 悪化 |
| --- | --- | --- | --- | --- |
| 01 | nisekurosujiginpo | ニセクロスジギンポ | 要修正（小） | なし |
| 02 | stingray | アカエイ | 合格 | なし |
| 03 | gardeneel | チンアナゴ | 要修正（小） | あり |
| 04 | minamiakaeso | ミナミアカエソ | 合格 | なし |
| 05 | okizayori | オキザヨリ | 要修正（小） | なし |
| 06 | kumadorikaeruankou | クマドリカエルアンコウ | 合格 | なし |
| 07 | kobanaji | コバンアジ | 合格 | 軽微 |
| 08 | higehagi | ヒゲハギ | 要修正（小） | あり |
| 09 | shimaumisuzume | シマウミスズメ | 合格 | なし |
| 10 | boxfish-juv | ミナミハコフグ（幼魚） | 要修正（小） | あり |
| 11 | nekozame | ネコザメ | 合格 | なし |
| 12 | moray | ドクウツボ | 要修正（小） | あり |
| 13 | shikonhatatatehaze | シコンハタタテハゼ | 合格 | なし |
| 14 | akamongara | アカモンガラ | 合格 | なし |
| 15 | dunkleosteus | ダンクルオステウス | 要修正（小） | あり |
| 16 | whaleshark | ジンベエザメ | 要修正（小〜中） | あり |
| 17 | sardine | マイワシ | 合格 | なし |
| 18 | akamanbou | アカマンボウ | 合格 | なし |
| 19 | basyou | バショウカジキ | 合格 | なし |
| 20 | burimodoki | ブリモドキ | 要修正（小） | なし |
| 21 | kobanzame | コバンザメ | 要修正（小） | 軽微 |
| 22 | tuna | クロマグロ | 合格 | なし |
| 23 | humpback | ザトウクジラ | 合格 | なし |
| 24 | ibodai | イボダイ | 合格 | なし |
| 25 | hokke | ホッケ | 合格 | なし |

## 01 nisekurosujiginpo（ニセクロスジギンポ / *Aspidontus taeniatus*）

**判定: 要修正（小）**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/139171901)、[写真8](https://www.inaturalist.org/observations/118119077)、[写真11](https://www.inaturalist.org/observations/317522602)
- 根拠:
  1. 尾の付け根が締まり、後縁のそろった黒い尾ビレ（青い縁）になった。写真3・8と合う。
  2. 吻の下に口の線が入った。ただし口は吻の先端から始まり、吻は下あごより前に出ていない。写真5のような「下向きの口」にはまだ見えない（頭の輪郭は旧版とほぼ同じ）。
- 悪化: なし。
- 修正点:
  1. 吻先を少し前へ突き出し、口の線の始まりを先端より後ろの下面に下げる。

## 02 stingray（アカエイ / *Hemitrygon akajei*）

**判定: 合格**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/287862044)、[写真4](https://www.inaturalist.org/observations/69139659)、[写真9](https://www.inaturalist.org/observations/406206084)
- 根拠:
  1. 目と噴水孔の周りの黄橙の斑が入り、背が灰オリーブ褐色になった。写真3・9・11と合う。
  2. 尾は盤の長さの約1.5倍（画面上の簡易計測）になり、写真1・5・8の長い鞭状と合う。
- 悪化: なし。
- 修正点: なし。

## 03 gardeneel（チンアナゴ / *Heteroconger hassi*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/63630642)、[写真5](https://www.inaturalist.org/observations/149634014)、[写真8](https://www.inaturalist.org/observations/138319852)
- 根拠:
  1. 大きな黒斑が3つになり、位置（えらの後ろ・中ほど・後ろ寄りの腹側）は写真1・5と合う。
  2. 足した2つは輪郭がなめらかで中が一様な真っ黒の丸。元の斑や写真8の斑にある不規則な縁や濃淡が無く、上から貼ったように見える。大きさも、えら後ろの元の斑より大きい。
- 悪化: あり。足した2斑の貼り付け感。
- 修正点:
  1. 2つの斑を一回り小さくし、縁を不規則にする。周りの小斑点と少しなじませる。

## 04 minamiakaeso（ミナミアカエソ / *Synodus dermatogenys*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/260363396)、[写真10](https://www.inaturalist.org/observations/335597734)、[写真12](https://www.inaturalist.org/observations/137844125)
- 根拠:
  1. 大きな腹ビレが胸ビレのすぐ後ろに移り、後ろの腹ビレは消えた。尻ビレと脂ビレは残る。写真2の体を支える位置と合う。
  2. 背ビレが三角に立った。
- 悪化: なし。
- 修正点:
  1. 任意: 新しい腹ビレは無地の半透明でやや浮いて見える。付け根に体色を少し回し、薄い帯を入れるとなじむ。

## 05 okizayori（オキザヨリ / *Tylosurus crocodilus*）

**判定: 要修正（小）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/155620459)、[写真5](https://www.inaturalist.org/observations/10243781)、[写真10](https://www.inaturalist.org/observations/339238107)
- 根拠:
  1. くちばしが太くなり、上下の合わせ目が入った。体高は約3割増え、尾ビレの下葉はやや長い。
  2. 歯が同じ大きさの細かい櫛の目で、ファスナーのように見える。写真3・10は大きさがふぞろいで間のあいた鋭い針状の歯。
  3. くちばしの先が丸くつぶれている。写真3・10は尖る。
- 悪化: なし（旧版の針状より大きく改善）。
- 修正点:
  1. 歯をまばらで長短のある尖った歯にする。
  2. くちばしの先を尖らせる。

## 06 kumadorikaeruankou（クマドリカエルアンコウ / *Antennarius maculatus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/28092700)、[写真3](https://www.inaturalist.org/observations/256598695)、[写真10](https://www.inaturalist.org/observations/251776192)
- 根拠:
  1. 帯が赤橙の粒になり、藻くずの汚れが消えた。ヒレの縁の橙と尾ビレの横縞が入った。写真1・3・10と合う。
- 悪化: なし。
- 修正点:
  1. 任意: 写真1・3の尾の縞は灰黒色で幅広い。今の細い赤茶の線を太く灰色寄りにするとよい。

## 07 kobanaji（コバンアジ / *Trachinotus baillonii*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/266818232)、[写真7](https://www.inaturalist.org/observations/336213561)、[写真8](https://www.inaturalist.org/observations/338285326)
- 根拠:
  1. マルコバンの姿から描き直され、コバンアジになった。側線上の黒点、黒く長い背ビレ・尻ビレの先、深い二叉の尾、黄色なしは写真1・7・8と合う。
  2. 黒点ははっきりした2個と、ごく薄い点。写真と矛盾しない。
- 悪化: 軽微。胸ビレが体に溶けてほとんど見えない（旧版は輪郭があった）。目が平らな黒丸で、旧版より作り物らしい。
- 修正点:
  1. 任意: 胸ビレの輪郭を出す。目に虹彩の濃淡を足す。

## 08 higehagi（ヒゲハギ / *Chaetodermis penicilligerus*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/27025996)、[写真5](https://www.inaturalist.org/observations/319337717)、[写真12](https://www.inaturalist.org/observations/266417210)
- 根拠:
  1. 背中と尾の付け根に皮弁が足され、輪郭全体に皮弁がある姿になった。写真1・12と合う。
  2. 足した皮弁は似た形の房が並び、第2背ビレの前半の膜に重なって付け根を隠している。
  3. 背の棘は旧版のまま、つるりとしている。
- 悪化: あり。房が背ビレの膜に貼り付いたように重なる。
- 修正点:
  1. 第2背ビレの膜に重なる房を消し、体の輪郭で止める。
  2. 房の大きさと向きをばらす。
  3. 背の棘にも小さな皮弁を付ける。

## 09 shimaumisuzume（シマウミスズメ / *Lactoria fornasini*）

**判定: 合格**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/237616444)、[写真8](https://www.inaturalist.org/observations/58131524)、[写真11](https://www.inaturalist.org/observations/7291897)
- 根拠:
  1. 背の棘が前へ移り、根元が細くなった。背の中ほどに立ち、写真6・8・11と合う。
- 悪化: なし。
- 修正点: なし。

## 10 boxfish-juv（ミナミハコフグ（幼魚） / *Ostracion cubicus*）

**判定: 要修正（小）**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/106668031)、[写真8](https://www.inaturalist.org/observations/10556043)、[写真9](https://www.inaturalist.org/observations/139103113)
- 根拠:
  1. 卵形から箱形になった。黒い丸点と鮮黄は維持され、写真6・8と合う。
  2. 背の輪郭が定規で引いたような一直線で、画像を切り落としたように見える。写真8・10・12の背は平らでも、わずかに反り、角は丸い。
- 悪化: あり。背の直線が不自然。
- 修正点:
  1. 背と腹の線にごく弱い起伏を付け、前後の角をもう少し丸める。

## 11 nekozame（ネコザメ / *Heterodontus japonicus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/219133634)、[写真4](https://www.inaturalist.org/observations/119057654)、[写真10](https://www.inaturalist.org/observations/406451387)
- 根拠:
  1. 頭が高くなり、吻が太く丸くなった。写真1・10の頭の形に近づいた。
- 悪化: なし。
- 修正点:
  1. 任意: 盛り上がりが額全体の丸みに見える。目の真上の稜として少し角を立てるとよい。

## 12 moray（ドクウツボ / *Gymnothorax javanicus*）

**判定: 要修正（小）**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/370237132)、[写真7](https://www.inaturalist.org/observations/267515382)、[写真10](https://www.inaturalist.org/observations/284526662)
- 根拠:
  1. 虹彩が青灰色になり、うなじが盛り上がり、吻先の管状の鼻孔が付いた。
  2. 盛り上がりが一か所のこぶで、直後に背が急に落ちて折れ目になる。
  3. 背ビレのひだは細い明るい縁取りだけで、立っているようには見えない。
- 悪化: あり。こぶと直後のくびれが不自然な輪郭になった。
- 修正点:
  1. こぶの後ろをなだらかにつなぐ。
  2. うなじから尾まで、高さのある背ビレのひだを付ける。

## 13 shikonhatatatehaze（シコンハタタテハゼ / *Nemateleotris helfrichi*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/151790813)、[写真3](https://www.inaturalist.org/observations/153348453)、[写真4](https://www.inaturalist.org/observations/413119596)
- 根拠:
  1. 別種（ホムラハゼ）から描き直され、正しい種になった。淡い紫桃の体、紫の頭頂、黄色い顔、白と黒の第1背ビレ、黄色い縁の低い第2背ビレ・尻ビレは写真1・3・4と合う。
- 悪化: なし。
- 修正点:
  1. 任意: 第1背ビレの先が欠けたように切れている。尖らせるとよい。

## 14 akamongara（アカモンガラ / *Odonus niger*）

**判定: 合格**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/254856416)、[写真9](https://www.inaturalist.org/observations/398937272)、[写真10](https://www.inaturalist.org/observations/268674722)
- 根拠:
  1. 別種（クロモンガラ）から描き直され、正しい種になった。青紫の体、口元から目への青い線、三日月形の尾、高い第2背ビレ・尻ビレ、寝かせた第1背ビレは写真3・10と合う。
- 悪化: なし。
- 修正点:
  1. 任意: 尾の上下の先を写真3・9のようにもう少し長く伸ばす。

## 15 dunkleosteus（ダンクルオステウス / *Dunkleosteus terrelli*）

**判定: 要修正（小）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/115258178)、[写真7](https://www.inaturalist.org/observations/380472802)、[写真11](https://www.inaturalist.org/observations/421078912)
- 根拠:
  1. 口が少し開き、前端に尖ったものが出た。
  2. 尖りは象牙色の独立した牙2本で、哺乳類の犬歯のように見える。骨格（写真2・7・11）は顎の骨板そのものの先が尖り、後ろへ刃が続く。色も頭の骨板と同じ系統。
- 悪化: あり。貼り付けたような白い牙になった。
- 修正点:
  1. 白い牙をやめ、上下の顎の骨板の先を尖らせて、頭より少し明るい骨の色にする。後ろへ短い刃の縁を続ける。

## 16 whaleshark（ジンベエザメ / *Rhincodon typus*）

**判定: 要修正（小〜中）**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/237814987)、[写真7](https://www.inaturalist.org/observations/8410818)、[写真9](https://www.inaturalist.org/observations/134590116)
- 根拠:
  1. 口の線が入った。
  2. 線が第1えら穴の直前まで長く伸びている。写真5・7の口の端はもっと前にあり、目はその後ろにある。
  3. 画像の目らしい小さな点は吻の先の方にあり、口の端との前後関係が写真と逆になった。
- 悪化: あり。長い切れ込みで、目と口の位置関係の崩れが目立つ。
- 修正点:
  1. 口の線を今の半分ほどに縮め、吻の先端は幅広く平たくする。
  2. 口の端のすぐ後ろに、はっきりした小さい目を置く。吻先の点は鼻孔として弱める。

## 17 sardine（マイワシ / *Sardinops melanostictus*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/19324494)、[写真11](https://www.inaturalist.org/observations/104693181)、[写真12](https://www.inaturalist.org/observations/67444621)
- 根拠:
  1. 背ビレが低い三角に立ち、腹ビレと尻ビレの輪郭が出た。写真11と合う。
- 悪化: なし。
- 修正点: なし。

## 18 akamanbou（アカマンボウ / *Lampris guttatus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/2410374)、[写真3](https://www.inaturalist.org/observations/176885823)、[写真4](https://www.inaturalist.org/observations/380511914)
- 根拠:
  1. 腹ビレと背ビレ前端が後ろへ反る長い鎌形になり、胸ビレも少し伸びた。写真1・4と合う。
- 悪化: なし。
- 修正点: なし。

## 19 basyou（バショウカジキ / *Istiophorus platypterus*）

**判定: 合格**

- 比較した写真: [写真7](https://www.inaturalist.org/observations/194301514)、[写真8](https://www.inaturalist.org/observations/219507390)、[写真9](https://www.inaturalist.org/observations/102696842)
- 根拠:
  1. 帆が半分ほどの高さになった。写真9の泳ぐ姿と合う。ほかの部分は維持。
- 悪化: なし。
- 修正点: なし。

## 20 burimodoki（ブリモドキ / *Naucrates ductor*）

**判定: 要修正（小）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/102900901)、[写真5](https://www.inaturalist.org/observations/4535127)、[写真9](https://www.inaturalist.org/observations/191477895)
- 根拠:
  1. しまが太くなって腹まで届き、目が小さくなった。写真3・5と合う。
  2. 本数は旧版と同じ（頭を含め約9本）で、尾の付け根側に細いしまが残る。写真の太い帯は6〜7本。
- 悪化: なし。
- 修正点:
  1. 後ろの細いしまをまとめ、太い帯を6〜7本にする。

## 21 kobanzame（コバンザメ / *Echeneis naucrates*）

**判定: 要修正（小）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/73621493)、[写真6](https://www.inaturalist.org/observations/166751078)、[写真10](https://www.inaturalist.org/observations/98241924)
- 根拠:
  1. 地色が灰褐色になり、黒い縦帯が入った。下あごは少し前に出た。
  2. 白い縁取りが帯の上側にしかない。写真3・10は上下の両側にある。
  3. 上の白線は太さと明るさが一様で、描き足した線に見える。
- 悪化: 軽微。白線の描き足し感。
- 修正点:
  1. 帯の下側にも白い縁を入れる。
  2. 上の白線は少し弱め、前後で太さを変える。

## 22 tuna（クロマグロ / *Thunnus orientalis*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/303416081)、[写真3](https://www.inaturalist.org/observations/301758213)、[写真12](https://www.inaturalist.org/observations/50373871)
- 根拠:
  1. 胸ビレから後ろへ伸びていた線が消え、短い胸ビレがはっきりした。写真1・3と合う。
- 悪化: なし。
- 修正点: なし。

## 23 humpback（ザトウクジラ / *Megaptera novaeangliae*）

**判定: 合格**

- 比較した写真: [写真5](https://www.inaturalist.org/observations/148355962)、[写真7](https://www.inaturalist.org/observations/192362230)、[写真12](https://www.inaturalist.org/observations/272633668)
- 根拠:
  1. 尾の下の三角の張り出しが消え、尾ビレは後端の水平な1組だけになった。写真7・12と合う。
- 悪化: なし。
- 修正点: なし。

## 24 ibodai（イボダイ / *Psenopsis anomala*）

**判定: 合格**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/410699377)、[写真4](https://www.inaturalist.org/observations/400697963)、[写真9](https://www.inaturalist.org/observations/419707872)
- 根拠:
  1. 体が楕円になり、背ビレ・尻ビレは低い帯、腹ビレが付いた。黒斑は維持。写真4・9と合う。
- 悪化: なし。
- 修正点: なし。

## 25 hokke（ホッケ / *Pleurogrammus azonus*）

**判定: 合格**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/145409373)、[写真9](https://www.inaturalist.org/observations/79621635)、[写真12](https://www.inaturalist.org/observations/819475)
- 根拠:
  1. 背ビレが頭の後ろから一続きになり、尾の付け根の黒帯が消え、緑が弱まった。写真4・9・12と合う。
- 悪化: なし。
- 修正点: なし。
