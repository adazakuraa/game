# 正投影イラストのレビュー batch-05

- 素材: `code-batch5.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の研究用グレードの観察のうち、CC ライセンスでオープンデータ配信にある写真（撮影者が重ならないように、1 種につき最大 12 枚。ニシキアナゴは 9 枚）。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は種ごとの通し番号。
- **写真の情報源は iNaturalist だけ。** Wikimedia Commons は回数制限（429）で 1 枚も取得できず、GBIF からもこの環境で取れる別ソースの写真は無かった。
- 真横でない水中写真が多いので、比率は目測。
- manifest に本人の先行判定・コメントがある種は無い。
- 修正の大きさ: 大＝種・成長段階の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。

## 学名の食い違い（画像の修正とは別に確認が必要）

| No. | 和名 | manifest | 台帳 | 照合した結果 |
| --- | --- | --- | --- | --- |
| 12 | コバンアジ | *Trachinotus blochii* | *T. baillonii* | **台帳が正しい。** iNaturalist の和名は *T. baillonii*＝コバンアジ、*T. blochii*＝マルコバン。台帳は変えていない |

14 番（マゴチ）は manifest が *Platycephalus sp. 2*、台帳が *Platycephalus sp.*（種名未確定）で、食い違いではない。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | nishikianago | ニシキアナゴ | 合格 |
| 02 | nisekurosujiginpo | ニセクロスジギンポ | 要修正（小） |
| 03 | nodogurobera | ノドグロベラ | 合格 |
| 04 | hokutobera-fem | ホクトベラ（雌） | 合格 |
| 05 | tsumaguro | ツマグロ | 合格 |
| 06 | stingray | アカエイ | 要修正（小〜中） |
| 07 | gardeneel | チンアナゴ | 要修正（中） |
| 08 | minamiakaeso | ミナミアカエソ | 要修正（中） |
| 09 | okizayori | オキザヨリ | 要修正（中） |
| 10 | kumadorikaeruankou | クマドリカエルアンコウ | 要修正（小〜中） |
| 11 | flounder | ヒラメ | 合格 |
| 12 | kobanaji | コバンアジ | **要修正（大・別種）** |
| 13 | houbou | ホウボウ | 合格 |
| 14 | magochi | マゴチ | 合格（比較写真が少ない） |
| 15 | akakukuri-juv | アカククリの幼魚 | 合格 |
| 16 | teresu | テンス | 合格 |
| 17 | amiaigo | アミアイゴ | 合格 |
| 18 | ogurotoragisu | オグロトラギス | 合格 |
| 19 | shirogisu | シロギス | 合格 |
| 20 | higehagi | ヒゲハギ | 要修正（小） |
| 21 | shimaumisuzume | シマウミスズメ | 要修正（小） |
| 22 | boxfish-juv | ミナミハコフグの幼魚 | 要修正（小） |
| 23 | nekozame | ネコザメ | 要修正（小） |
| 24 | moray | ドクウツボ | 要修正（小） |

## 01 nishikianago（ニシキアナゴ / *Gorgasia preclara*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/117443780)、[写真2](https://www.inaturalist.org/observations/286955046)、[写真8](https://www.inaturalist.org/observations/148411826)
- 根拠:
  - 同定は合っている。橙の地の白い横帯、頭の白い斑、大きめの目は写真1・2・8と一致する。
  - 細長い体、低い背ビレ、真横の向きは妥当。砂から出た全身の姿は写真に無いので、尾の先までの形は確かめられていない。

## 02 nisekurosujiginpo（ニセクロスジギンポ / *Aspidontus taeniatus*）

**判定: 要修正（小）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/281719453)、[写真5](https://www.inaturalist.org/observations/139171901)、[写真11](https://www.inaturalist.org/observations/317522602)
- 根拠:
  - 同定は合っている。目を通って尾まで太くなる黒帯、青白い腹と縁取り、黄色みのある背の前半は写真5・11と一致する。
  - 見分けの要の「下向きの口」が分かりにくい。写真3・5は吻が前に突き出て、口がその下にある。
  - 尾ビレが体の後端に溶けて、ぼさぼさに見える。写真3は扇形の尾ビレが分かれて見える。
- 修正点:
  1. 吻先を少し突き出し、その下面に口の線を入れる。
  2. 尾の付け根を一度絞り、後縁の整った尾ビレ（黒地に青い縁）にする。

## 03 nodogurobera（ノドグロベラ / *Macropharyngodon meleagris*）

**判定: 合格**

- 比較した写真: [写真6](https://www.inaturalist.org/observations/334536413)、[写真8](https://www.inaturalist.org/observations/338352954)
- 根拠:
  - 同定は合っている。淡い地のヒョウ柄、背の付け根の橙の線、斑のある尾ビレは写真6・8と一致する。雌（初期相）の色で、雄は写真3のように緑になる。manifest に性の指定はない。
  - 急な額、体高、小さい口、目の大きさ、畳み気味の背ビレ、真横の向きは妥当。
  - 尻ビレの橙の迷路模様は写真より派手（任意で黒点寄りにする）。

## 04 hokutobera-fem（ホクトベラ（雌） / *Anampses meleagrides*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/237747659)、[写真5](https://www.inaturalist.org/observations/45375209)、[写真9](https://www.inaturalist.org/observations/190716007)
- 根拠:
  - 同定と雌の姿は合っている。黒い体の白点と鮮やかな黄色の尾ビレは写真1・5・9と一致する。
  - 体形、目の大きさ、畳んだ背ビレと尻ビレ、真横の向きは妥当。
  - 吻が白い。写真1は赤みがある（任意）。

## 05 tsumaguro（ツマグロ / *Carcharhinus melanopterus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/335229677)、[写真9](https://www.inaturalist.org/observations/314378204)、[写真10](https://www.inaturalist.org/observations/229528098)
- 根拠:
  - 同定は合っている。第1背ビレの黒い先端と下の白帯、尾ビレ下葉の黒、脇の白い帯は写真1・9・10と一致する。
  - 体形、ヒレの位置、遊泳姿、真横の向きは妥当。
  - 吻がやや尖り、目が小さめ。写真5・9の吻は短く丸い（任意）。

## 06 stingray（アカエイ / *Hemitrygon akajei*）

**判定: 要修正（小〜中）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/287862044)、[写真5](https://www.inaturalist.org/observations/30725269)、[写真8](https://www.inaturalist.org/observations/271630354)、[写真9](https://www.inaturalist.org/observations/406206084)
- 根拠:
  - 同定はおおむね合っている。角の丸いひし形の盤、盤の縁の黄色、尾の棘は写真3・9と合う。
  - 目と噴水孔の周りの黄橙の斑が無い。写真3・9にははっきりある。アカエイの目印。
  - 背の色が赤茶。写真3・5・9・12は灰褐色〜暗いオリーブ色。
  - 尾が短め。写真1・5・8は盤より明らかに長い鞭状。
  - 真上からの正投影は妥当。
- 修正点:
  1. 目の後ろと噴水孔の周りに黄橙の斑を入れる。
  2. 背を灰オリーブ褐色にする。
  3. 尾を盤の長さの 1.3〜1.5 倍ほどに伸ばす（倍率は写真からの目測）。

## 07 gardeneel（チンアナゴ / *Heteroconger hassi*）

**判定: 要修正（中）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/63630642)、[写真5](https://www.inaturalist.org/observations/149634014)、[写真8](https://www.inaturalist.org/observations/122468417)、[写真9](https://www.inaturalist.org/observations/138319852)
- 根拠:
  - 同定は合っている。白地の細かい黒点と黄色い大きな目は写真5・9と一致する。
  - **大きな黒斑がえらの後ろの 1 つしかない。** 写真1・5・8は、えらの後ろ・体の中ほど・その下（肛門の付近）にも黒斑がある。
  - 真横の向きは妥当。
- 修正点:
  1. 大きな黒斑を 2 つ足し、合わせて 3 つにする（中ほどと、後ろ寄りの腹側）。

## 08 minamiakaeso（ミナミアカエソ / *Synodus dermatogenys*）

**判定: 要修正（中）**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/260363396)、[写真6](https://www.inaturalist.org/observations/9199613)、[写真10](https://www.inaturalist.org/observations/397004373)、[写真11](https://www.inaturalist.org/observations/335597734)
- 根拠:
  - 同定はおおむね合っている。脇に並ぶ暗い斑、淡い青紫の帯、まだらの頭と尾は写真10・11と合う。
  - **腹ビレが背ビレより後ろにある。** エソは大きな腹ビレが胸ビレのすぐ後ろ、背ビレの始まりより前にあり、体を支える（写真2）。
  - 背ビレがほとんど無いように見える。写真2は高く立つ。泳ぐ時は畳んでよいが、輪郭は要る。
- 修正点:
  1. 大きめの腹ビレを胸ビレの付け根のすぐ後ろに移し、今の後ろの 1 枚は消す。尻ビレと脂ビレは残す。
  2. 背ビレを、三角の輪郭が分かる程度に半分立てる。

## 09 okizayori（オキザヨリ / *Tylosurus crocodilus*）

**判定: 要修正（中）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/155620459)、[写真5](https://www.inaturalist.org/observations/10243781)、[写真10](https://www.inaturalist.org/observations/339238107)、[写真11](https://www.inaturalist.org/observations/10849674)
- 根拠:
  - えらの暗い縦帯、後ろ寄りの背ビレと尻ビレ、二叉の尾は写真5・11と合う。
  - **くちばしが細い針 1 本に見える。** 写真3・10・11は太くがっしりした上下の顎で、鋭い歯が並ぶ。今の形は細いくちばしの別のダツやサヨリに寄る。
  - 体が細長すぎる。写真2・7・11は胴に太みがある。
  - 尾ビレは下葉が少し長いとよい（写真5）。
- 修正点:
  1. くちばしを太く少し短くし、上下 2 本の顎の合わせ目と歯を描く。
  2. 体高を 2〜3 割増やす。
  3. 尾ビレの下葉を上葉より少し長くする。

## 10 kumadorikaeruankou（クマドリカエルアンコウ / *Antennarius maculatus*）

**判定: 要修正（小〜中）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/28092700)、[写真5](https://www.inaturalist.org/observations/1795174)、[写真9](https://www.inaturalist.org/observations/407372873)、[写真11](https://www.inaturalist.org/observations/251776192)、[写真12](https://www.inaturalist.org/observations/419242398)
- 根拠:
  - 同定は合っている。白い体、目の後ろの三角の斑から背へ続く帯、尾の付け根の帯、長い誘引突起は写真1・12の配置と一致する。
  - 帯が黒っぽい茶色で、藻くずが付いたように汚れている。白い個体の写真1・11・12は赤〜橙の細かい粒の帯。
  - ヒレの縁の橙と、尾ビレの縞が弱い。写真1・11は橙の縁と灰色の横縞がはっきりある。
  - 体形、小さい目、真横の向きは妥当。
- 修正点:
  1. 帯を赤橙にして、藻くずのような汚れを消す。
  2. 背ビレ・尾ビレ・胸ビレの縁を橙にし、尾ビレに暗い横縞を 2〜3 本入れる。

## 11 flounder（ヒラメ / *Paralichthys olivaceus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/406586230)、[写真3](https://www.inaturalist.org/observations/28431021)、[写真7](https://www.inaturalist.org/observations/369753245)、[写真11](https://www.inaturalist.org/observations/330232964)
- 根拠:
  - 同定は合っている。左向きの目（両目が上面にある）、褐色の地の白い細点と暗い斑、菱形ぎみの体、尾ビレの形は写真1・3・7と合う。
  - 真上からの正投影で、背ビレと尻ビレを広げた状態も妥当。
  - 黒い丸斑 3 つがやや濃い（任意で弱める）。

## 12 kobanaji（コバンアジ / *Trachinotus baillonii*）

**判定: 要修正（大）。生成画像はコバンアジではなく、マルコバン（*T. blochii*）の姿。描き直しが必要。**

- 比較した写真（コバンアジ）: [写真1](https://www.inaturalist.org/observations/266818232)、[写真5](https://www.inaturalist.org/observations/150802371)、[写真8](https://www.inaturalist.org/observations/338285326)
- 比較した写真（マルコバン）: [写真3](https://www.inaturalist.org/observations/363330145)、[写真4](https://www.inaturalist.org/observations/317185396)
- 根拠:
  - コバンアジ（写真1・5・8）は体の側線上に小さな黒点が 1〜5 個並び、背ビレ・尻ビレ・尾ビレは黒っぽく非常に長い。体はやや細長い。
  - 画像は黒点が無く、体高があり、ヒレが黄橙で、*T. blochii*（写真3・4）の特徴。
  - manifest の学名が *T. blochii* なので、生成の指定が原因とみられる。
- 修正点:
  1. 学名を *Trachinotus baillonii* にして生成し直す。
  2. 指定: 銀白の体、側線上の小さい黒点 2〜3 個、先の黒い長い鎌形の背ビレと尻ビレ、深く長い二叉の尾。黄色は使わない。

## 13 houbou（ホウボウ / *Chelidonichthys spinosus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/130915781)、[写真5](https://www.inaturalist.org/observations/377091479)、[写真11](https://www.inaturalist.org/observations/323585274)
- 根拠:
  - 同定は合っている。赤い体、大きな頭、胸ビレ下の 3 本の遊離した軟条、緑で青く縁取られた胸ビレは写真1・5・11と一致する。
  - 胸ビレは泳ぐ時の畳んだ状態で、画像と合う。目の大きさ、真横の向きは妥当。
  - 畳んだ胸ビレの青い点はほぼ見えない（任意）。

## 14 magochi（マゴチ / *Platycephalus* sp. 2）

**判定: 合格（比較写真が少ない）**

- 比較した写真: 日本のコチ属 [写真1](https://www.inaturalist.org/observations/417573580)、[写真2](https://www.inaturalist.org/observations/323960151)。形の参考に同属（多くは豪州の別種）[写真1](https://www.inaturalist.org/observations/326591052)、[写真9](https://www.inaturalist.org/observations/335689945)
- 根拠:
  - 「sp. 2」に当たる写真は特定できなかった。比較は属の形までで、種の色柄は確かめ切れていない。
  - 平たく幅広い頭、上を向く小さい目、大きい胸ビレ、後ろへ細くなる体、褐色の細点は写真と合う。
  - 真上からの正投影は妥当。

## 15 akakukuri-juv（アカククリの幼魚 / *Platax pinnatus*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/9805315)、[写真10](https://www.inaturalist.org/observations/134849047)、[写真12](https://www.inaturalist.org/observations/183667421)
- 根拠:
  - 同定と幼魚の姿は合っている。黒い体、橙の縁取り、非常に高い背ビレと尻ビレ、長い腹ビレは写真1・12と一致する。
  - 目の大きさ、真横の向きは妥当。
  - 任意の手直し: 橙の縁が額と尾ビレで途切れぎみ（写真1・10・12は全周がはっきり橙）。胸ビレ下の白い筋は写真に無いので消すとよい。

## 16 teresu（テンス / *Iniistius dea*）

**判定: 合格**

- 比較した写真: [写真8](https://www.inaturalist.org/observations/318298228)（成魚）、[写真3](https://www.inaturalist.org/observations/251861581)、[写真9](https://www.inaturalist.org/observations/400731732)（若魚）
- 根拠:
  - 同定は合っている。切り立った額、高い位置の小さい目、背の黒点 1 つ、青い点の列は写真8と一致する。
  - 成魚らしい体色の写真が少なく、体色の確認は写真8が中心。
  - 体形、真横の向きは妥当。
  - 前の 2 棘が目からやや後ろに始まる。写真3・9（若魚）は目の上あたりから立つ（任意）。

## 17 amiaigo（アミアイゴ / *Siganus spinus*）

**判定: 合格**

- 比較した写真: [写真11](https://www.inaturalist.org/observations/343215962)、[写真12](https://www.inaturalist.org/observations/293111224)、[写真4](https://www.inaturalist.org/observations/384506017)
- 根拠:
  - 同定は合っている。全身の虫食い模様、尾の付け根の横縞は写真11・12と一致する。
  - 体形、目の大きさ、寝かせた背ビレ、真横の向きは妥当。

## 18 ogurotoragisu（オグロトラギス / *Parapercis pacifica*）

**判定: 合格**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/338853003)、[写真4](https://www.inaturalist.org/observations/334695648)、[写真9](https://www.inaturalist.org/observations/248744862)
- 根拠:
  - 同定は合っている。白っぽい体の黒点、尾ビレの大きな黒斑は写真1・4・9と一致する。
  - 体形、目の大きさ、前にある腹ビレ、真横の向きは妥当。
  - 体の下半分の暗い輪状の斑の列が弱い（任意。写真9）。

## 19 shirogisu（シロギス / *Sillago japonica*）

**判定: 合格**

- 比較した写真: [写真2](https://www.inaturalist.org/observations/396416598)、[写真7](https://www.inaturalist.org/observations/277213647)、[写真9](https://www.inaturalist.org/observations/156407787)
- 根拠:
  - 同定は合っている。淡い砂色の細長い体、尖った吻、2 つの背ビレは写真7・9と一致する。
  - 目の大きさ、低く畳んだ背ビレ、真横の向きは妥当。

## 20 higehagi（ヒゲハギ / *Chaetodermis penicilligerus*）

**判定: 要修正（小）**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/138617011)、[写真11](https://www.inaturalist.org/observations/320654755)、[写真12](https://www.inaturalist.org/observations/266417210)
- 根拠:
  - 同定は合っている。菱形の体、縦に走る暗い線、皮弁、点のある尾ビレは写真4・12と一致する。
  - 皮弁が顔の上と腹に偏り、背中と尾の付け根がほぼ滑らか。写真4・11・12は体の輪郭全体に皮弁がある。
  - 背の棘がつるりとした角に見える。写真4は皮弁が付く。
- 修正点:
  1. 背の輪郭と棘にも皮弁を足す。

## 21 shimaumisuzume（シマウミスズメ / *Lactoria fornasini*）

**判定: 要修正（小）**

- 比較した写真: [写真4](https://www.inaturalist.org/observations/17300916)、[写真6](https://www.inaturalist.org/observations/237616444)、[写真11](https://www.inaturalist.org/observations/7291897)
- 根拠:
  - 同定は合っている。目の上の角、背の中央の棘、後ろ下の棘、六角の模様と青い線は写真6・11と一致する。
  - 背の棘が後ろ寄りで、背ビレに近い。写真6は背の中ほどに立つ。
  - 目の大きさ、ヒレ、真横の向きは妥当。
- 修正点:
  1. 背の棘を背の中ほどへ移し、根元を少し小さくする。

## 22 boxfish-juv（ミナミハコフグの幼魚 / *Ostracion cubicus*）

**判定: 要修正（小）**

- 比較した写真: [写真8](https://www.inaturalist.org/observations/10556043)、[写真6](https://www.inaturalist.org/observations/106668031)、[写真12](https://www.inaturalist.org/observations/259519679)
- 根拠:
  - 同定と幼魚の姿は合っている。鮮黄の体の黒い丸点は写真8・12と一致する。
  - 体が卵形に丸い。写真8・12は背と腹が平らで、角のある箱形。
  - 目の大きさ、ヒレ、真横の向きは妥当。
- 修正点:
  1. 背と腹を平らにし、角を出してサイコロ形にする。全長に対する体高も少し増やす。
- 学名の綴りは iNaturalist では *Ostracion cubicum*（同じ種）。

## 23 nekozame（ネコザメ / *Heterodontus japonicus*）

**判定: 要修正（小）**

- 比較した写真: [写真1](https://www.inaturalist.org/observations/219133634)、[写真4](https://www.inaturalist.org/observations/119057654)、[写真10](https://www.inaturalist.org/observations/406451387)
- 根拠:
  - 同定は合っている。褐色の横帯、背ビレ 2 枚の前の棘、大きい胸ビレ、尻ビレは写真4・10と一致する。
  - 頭が低くなだらか。写真1・10は目の上の隆起が盛り上がり、吻が太く丸い。
  - 真横の向きは妥当。
- 修正点:
  1. 目の上に隆起を付け、頭を高く、吻先を太く丸くする。

## 24 moray（ドクウツボ / *Gymnothorax javanicus*）

**判定: 要修正（小）**

- 比較した写真: [写真3](https://www.inaturalist.org/observations/71375900)、[写真8](https://www.inaturalist.org/observations/267515382)、[写真11](https://www.inaturalist.org/observations/284526662)
- 根拠:
  - 同定は合っている。褐色の地の細かい黒斑、えら穴の黒斑は写真8・11と一致する。
  - 目の虹彩が赤い。写真3・6・11は青白〜灰色。
  - 背ビレのひだが輪郭に出ておらず、頭がうなじまで低い。写真3・8は頭が太く、うなじが盛り上がる。
  - 真横の向きは妥当。
- 修正点:
  1. 虹彩を青灰色にする。
  2. うなじを盛り上げ、そこから尾まで続く背ビレのひだを立てる。
  3. 任意: 吻先に短い管状の鼻孔を付ける。

## 集計

| 区分 | 件数 |
| --- | --- |
| 合格 | 12 |
| 要修正 | 12（大 1・中 3・小〜中 2・小 6） |
| 写真取得不可 | 0 |
| 対象外 | 0 |
