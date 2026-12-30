# 正投影イラストのレビュー batch-08

- 素材: `code-batch8.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: 主に iNaturalist の観察（1 種につき撮影者が重ならないように最大 16 枚。研究用グレード。絶滅種とアカマンボウの追加分はグレード指定なし）。ほかに GBIF 経由の画像を一部使った（配信元は iNaturalist の公開データ）。写真はリポジトリに入れず、観察ページのリンクを載せる。「01-1」は「比較セット 01 の写真 1」。
- **写真の情報源は実質 iNaturalist だけ。** Wikimedia Commons は回数制限（429）とサムネイル配信ホストの通信拒否で取得できなかった。
- 陸揚げ・釣獲の写真が多い種がある（水中写真が無い・少ない種）。比率は目測。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。

## 学名の食い違い（画像の修正とは別に確認が必要）

manifest と台帳（`factory/data/target-reconcile.json`）の学名が違う種が 3 つある。**3 つとも台帳が正しい**（iNaturalist の和名で照合）。台帳は直していない。

| No. | 和名 | manifest（誤り） | その学名の和名 | 台帳（正） |
| --- | --- | --- | --- | --- |
| 01 | シコンハタタテハゼ | *Discordipinna griessingeri* | ホムラハゼ | *Nemateleotris helfrichi* |
| 02 | アカモンガラ | *Melichthys vidua* | クロモンガラ | *Odonus niger* |
| 20 | イボダイ | *Pampus punctatissimus* | マナガツオ | *Psenopsis anomala* |

画像も 01・02 は manifest の学名の魚（別種）になっている。20 は 2 種が混ざった姿。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。manifest に本人コメントのある種も無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | shikonhatatatehaze | シコンハタタテハゼ | **要修正（大・別種）** |
| 02 | akamongara | アカモンガラ | **要修正（大・別種）** |
| 03 | mosasaurus | モササウルス | 写真取得不可 |
| 04 | dunkleosteus | ダンクルオステウス | 要修正（小） |
| 05 | whaleshark | ジンベエザメ | 要修正（小） |
| 06 | hohojirozame | ホホジロザメ | 合格 |
| 07 | yogore | ヨゴレ | 合格 |
| 08 | sardine | マイワシ | 要修正（小） |
| 09 | akamanbou | アカマンボウ | 要修正（中） |
| 10 | basyou | バショウカジキ | 要修正（小） |
| 11 | buri | ブリ | 合格 |
| 12 | burimodoki | ブリモドキ | 要修正（中） |
| 13 | kobanzame | コバンザメ | 要修正（中） |
| 14 | shiira | シイラ | 合格 |
| 15 | kihada | キハダ | 合格 |
| 16 | tuna | クロマグロ | 要修正（小） |
| 17 | manbou | マンボウ | 合格 |
| 18 | humpback | ザトウクジラ | 要修正（小） |
| 19 | shachi | シャチ | 合格 |
| 20 | ibodai | イボダイ | **要修正（大）** |
| 21 | sanma | サンマ | 合格 |
| 22 | yokoshimasawara | ヨコシマサワラ | 合格 |
| 23 | ainame | アイナメ | 合格 |
| 24 | hokke | ホッケ | 要修正（小） |

## 01 shikonhatatatehaze（シコンハタタテハゼ / 台帳 *Nemateleotris helfrichi*）

**判定: 要修正（大）。画像は別種（ホムラハゼ *Discordipinna griessingeri*）。**

- 比較した写真: 本来の種 [01-1](https://www.inaturalist.org/observations/151790813)、[01-3](https://www.inaturalist.org/observations/153348453)／画像の種 [01d-1](https://www.inaturalist.org/observations/409624152)
- 根拠:
  - 画像の白い体、頭の赤褐色の点、糸状に伸びる橙の背ビレ、眼状紋のある第2背ビレと尾ビレは、01d-1 のホムラハゼと一致する。
  - シコンハタタテハゼは細長い淡い紫桃色の体で、頭の上と吻が濃い紫、目の周りが黄色い（01-1・01-3）。共通点がほぼ無い。
- 修正点（描き直し）:
  1. 細長い体を淡い紫桃色にし、吻から頭頂を濃い紫、頬を黄色にする。
  2. 第1背ビレは短めの旗状に立て、白地に黒い縁を入れる。
  3. 第2背ビレと尻ビレは体に沿った低く長い帯で、縁は黄色。尾ビレは淡い黄色で丸みのある形。

## 02 akamongara（アカモンガラ / 台帳 *Odonus niger*）

**判定: 要修正（大）。画像は別種（クロモンガラ *Melichthys vidua*）。**

- 比較した写真: 本来の種 [02-1](https://www.inaturalist.org/observations/146432707)、[02-4](https://www.inaturalist.org/observations/261396452)、[02-11](https://www.inaturalist.org/observations/398937272)、[02-12](https://www.inaturalist.org/observations/268674722)／画像の種 [02m-5](https://www.inaturalist.org/observations/209345878)、[02m-10](https://www.inaturalist.org/observations/338895988)
- 根拠:
  - 画像の暗いオリーブ色の体、黄色い口と胸ビレ、黒縁の白い背ビレ・尻ビレ、桃色の尾は 02m-5・02m-10 のクロモンガラそのもの。
  - アカモンガラは青〜赤紫の体で、尾の上下が長く伸びる（02-11・02-12）。口元から目へ青い線が走る（02-1）。
- 修正点（描き直し）:
  1. 全身を濃い青紫〜青にし、頭に口元から目へ向かう青い線を入れる。
  2. 尾ビレを上下が長く尖る三日月形（竪琴形）にする。
  3. 第2背ビレと尻ビレは高い三角形で体と同じ青。口はやや上向き。第1背ビレのトゲは泳ぐときは寝かせる。
- メモ: この画像はクロモンガラの素材としては良い出来（今回は台帳との対応を確認していない）。

## 03 mosasaurus（モササウルス / *Mosasaurus*）

**判定: 写真取得不可（絶滅種で生体写真が無く、全身を比べられる復元・骨格写真も取れなかった）**

- 見た写真: モササウルス科の部分骨格 [03-1](https://www.inaturalist.org/observations/406443889)、歯 [03-2](https://www.inaturalist.org/observations/16417942)、骨片 [03-3](https://www.inaturalist.org/observations/2812571)。全身の形を判定できる材料ではない。
- 参考（合否には入れていない）:
  - 画像の尾は下葉が長く上葉が小さい逆異尾。2025 年の尾ビレの研究（Song & Lindgren, *Paleobiology*。Web 検索の要約で確認、本文は未読）の形と合う。
  - 胸と腰の 2 対のヒレ、長い吻、真横の向きに、明らかな破綻は見当たらない。向こう側のヒレが少しのぞくので、ごくわずかに斜め。
  - 目がとても小さい。本人の目で確認してほしい。

## 04 dunkleosteus（ダンクルオステウス / *Dunkleosteus terrelli*）

**判定: 要修正（小）**

- 比較した写真（頭部の骨格標本・レプリカ）: [04-2](https://www.inaturalist.org/observations/115258178)、[04-6](https://www.inaturalist.org/observations/395495081)、[04-7](https://www.inaturalist.org/observations/320588788)、[04-12](https://www.inaturalist.org/observations/421078912)
- 根拠:
  - 頭と肩を覆う骨板の継ぎ目、頭の横の目は骨格と対応する。
  - 骨格では口の前端に牙のように尖った顎の骨板がはっきり出る（04-2・04-6・04-12）。画像は唇のある普通の魚の口で、この属らしさが無い。
  - 体の後半（背ビレ・尾ビレの形、体の長さ）は化石に残りにくく、写真では判定していない。Engelman の 2023 年の研究は短く太い体を提案している（Web 検索の要約。本文は通信制限で未読）。
  - 真横の向きは妥当。
- 修正点:
  1. 口の前端の上下に、尖った顎の骨板を少し覗かせる（口はわずかに開ける）。
  2. 任意: 胴を少し詰めて太くする。

## 05 whaleshark（ジンベエザメ / *Rhincodon typus*）

**判定: 要修正（小）**

- 比較した写真: [05-5](https://www.inaturalist.org/observations/237814987)、[05-8](https://www.inaturalist.org/observations/8410818)、[05-12](https://www.inaturalist.org/observations/131180750)
- 根拠:
  - 同定は合っている。白い斑点と横じまの格子、第1背ビレの位置、上葉の長い尾、小さな目は 05-8・05-12 と一致する。成魚、真横。
  - **口の線が見えない。** 05-5・05-8 は頭の先端から横へ口の切れ目が走る。画像は尖り気味ののっぺりした頭になっている。
- 修正点:
  1. 吻の先端を平たく幅広い感じにし、前端から目の下あたりまで口の線を入れる。
  2. 任意: 体側の隆起線をもう少しはっきりさせる。

## 06 hohojirozame（ホホジロザメ / *Carcharodon carcharias*）

**判定: 合格**

- 比較した写真: [06-3](https://www.inaturalist.org/observations/123062412)、[06-12](https://www.inaturalist.org/observations/7991617)、[06-14](https://www.inaturalist.org/observations/91050964)
- 根拠: ぎざぎざの境目で分かれる灰色の背と白い腹、黒い目、長いえら孔 5 本、三角の大きな第1背ビレと小さな第2背ビレ、上下がほぼ対称の尾は一致する。目の大きさ、真横の向き、ヒレの開き方も妥当。

## 07 yogore（ヨゴレ / *Carcharhinus longimanus*）

**判定: 合格**

- 比較した写真: [07-4](https://www.inaturalist.org/observations/122617685)、[07-5](https://www.inaturalist.org/observations/296991541)、[07-7](https://www.inaturalist.org/observations/348871366)、[07-15](https://www.inaturalist.org/observations/411432737)
- 根拠: 先が丸く白いまだらの第1背ビレと長い胸ビレ、尾の先の白、ずんぐりした頭は一致する。第2背ビレ・尻ビレの暗色も合う。成魚、真横。
- 任意: 体側の黒い点の集まりは汚れに見えるので消してもよい。

## 08 sardine（マイワシ / *Sardinops melanostictus*）

**判定: 要修正（小）**

- 比較した写真（iNaturalist では *S. sagax* にまとめられている）: [08-11](https://www.inaturalist.org/observations/104693181)、[08-12](https://www.inaturalist.org/observations/50071798)、[08-13](https://www.inaturalist.org/observations/67444621)
- 根拠:
  - 同定は合っている。体側の黒点の列、青緑の背と銀の腹、細長い体、大きめの目は 08-11・08-12 と一致する。成魚、真横。
  - 背ビレがほぼ寝ていて、遠目には無いように見える。08-11 は背の中央に三角の背ビレが立つ。
- 修正点:
  1. 背ビレを低い三角に立てる。
  2. 任意: 腹ビレと尻ビレの輪郭も少し出す。

## 09 akamanbou（アカマンボウ / *Lampris guttatus*）

**判定: 要修正（中）。色は合うが、ヒレが短い。**

- 比較した写真（アカマンボウ属。iNaturalist では複数種に分かれている）: [09b-1](https://www.inaturalist.org/observations/2410374)、[09b-6](https://www.inaturalist.org/observations/380511914)、[09b-12](https://www.inaturalist.org/observations/229647083)、[09b-15](https://www.inaturalist.org/observations/57403562)
- 根拠:
  - 同定は合っている。体高のある楕円の体、青灰色に白い水玉、朱赤のヒレと口、二叉の尾は一致する。目の大きさ、真横の向きは妥当。
  - 写真は胸ビレ・腹ビレ・背ビレ前端がどれも鎌のように長い（09b-1・09b-6・09b-15）。画像は 3 つとも短く、特に腹ビレが半分ほどに見える。
- 修正点:
  1. 腹ビレを細長い鎌形にして、後ろへ体長の 3 分の 1 ほど伸ばす。
  2. 背ビレ前端の突起を高く長くし、後ろへ反らせる。
  3. 胸ビレを少し長くする。

## 10 basyou（バショウカジキ / *Istiophorus platypterus*）

**判定: 要修正（小）。帆が全開で、ふだん泳ぐ姿と違う。**

- 比較した写真: [10-8](https://www.inaturalist.org/observations/194301514)、[10-9](https://www.inaturalist.org/observations/219507390)、[10-10](https://www.inaturalist.org/observations/8149101)、[10-12](https://www.inaturalist.org/observations/298614757)
- 根拠:
  - 同定は合っている。長い吻、青い横帯、帯状の長い腹ビレ、深い二叉の尾は一致する。目の大きさ、真横の向きは妥当。
  - 画像は帆を全部立てている（10-9 の餌を追う姿）。10-12 のように泳ぐときは帆を低くする。
- 修正点:
  1. 帆を半分ほどの高さに寝かせる。
  - 一目で分かる姿を優先するなら全開のままでもよい（本人の判断）。

## 11 buri（ブリ / *Seriola quinqueradiata*）

**判定: 合格**

- 比較した写真: [11-2](https://www.inaturalist.org/observations/363942830)、[11-11](https://www.inaturalist.org/observations/415743238)、[11-14](https://www.inaturalist.org/observations/416508981)
- 根拠: 体側の黄色い帯、黄色い二叉の尾、紡錘形の体、角ばった上あごの後端、胸ビレと腹ビレの位置は一致する。成魚、真横、目の大きさも妥当。

## 12 burimodoki（ブリモドキ / *Naucrates ductor*）

**判定: 要修正（中）**

- 比較した写真: [12-1](https://www.inaturalist.org/observations/42003973)、[12-3](https://www.inaturalist.org/observations/102900901)、[12-6](https://www.inaturalist.org/observations/4535127)、[12-9](https://www.inaturalist.org/observations/191477895)
- 根拠:
  - 同定は合っている。白黒の横じま、黒い尾の白い先端は一致する。
  - しまが細いくさび形で、体の中ほどより下で尖って消える。写真は太い帯が腹まで回り、背ビレ・尻ビレにもつながる（12-1・12-3・12-6）。
  - 本数が多い（画像は尾の付け根まで約 9 本。12-6 は太い帯が 6〜7 本）。
  - 目がやや大きく、若い魚に見える。
- 修正点:
  1. 太い帯 6〜7 本にして、腹の下まで通す。
  2. 目を 2 割ほど小さくする。

## 13 kobanzame（コバンザメ / *Echeneis naucrates*）

**判定: 要修正（中）。体側の黒い帯が無い。**

- 比較した写真: [13-2](https://www.inaturalist.org/observations/86277471)、[13-3](https://www.inaturalist.org/observations/73621493)、[13-6](https://www.inaturalist.org/observations/166751078)、[13-15](https://www.inaturalist.org/observations/95714100)
- 根拠:
  - 頭の上の吸盤、細長い体、胸ビレ・背ビレ・尻ビレの形は一致する。
  - この種は吻から目を通って尾まで、白く縁取られた黒い帯が走る（13-3・13-15）。画像は全身が白に近い灰色で、帯が無い。
  - 下あごが上あごより前に出ていない（13-6・13-15 は突き出る）。
- 修正点:
  1. 地色を灰褐色にし、黒い縦帯とその上下の白い縁を入れる。
  2. 下あごを少し前に出す。

## 14 shiira（シイラ / *Coryphaena hippurus*）

**判定: 合格**

- 比較した写真: [14-3](https://www.inaturalist.org/observations/204280326)、[14-4](https://www.inaturalist.org/observations/102696819)、[14-12](https://www.inaturalist.org/observations/38149738)
- 根拠: 盛り上がった額（成熟した雄。性の指定は無い）、頭から始まる長い背ビレ、青い点のある黄緑の体、深い二叉の尾は一致する。目の大きさ、真横の向きも妥当。

## 15 kihada（キハダ / *Thunnus albacares*）

**判定: 合格**

- 比較した写真: [15-4](https://www.inaturalist.org/observations/287080220)、[15-6](https://www.inaturalist.org/observations/17234469)、[15-12](https://www.inaturalist.org/observations/3513620)
- 根拠: 長い鎌形の黄色い第2背ビレと尻ビレ、黄色い小離鰭、黄色い帯、第2背ビレの下まで届く胸ビレは一致する。成魚、真横、目の大きさも妥当。
- 任意: 小離鰭に細い黒縁を入れる（15-4）。

## 16 tuna（クロマグロ / *Thunnus orientalis*）

**判定: 要修正（小）**

- 比較した写真: [16-3](https://www.inaturalist.org/observations/301758213)、[16-12](https://www.inaturalist.org/observations/180340903)、[16-15](https://www.inaturalist.org/observations/50373871)
- 根拠:
  - 同定は合っている。太い紡錘形の体、濃紺の背、短い胸ビレ、暗い尾は一致する。目の大きさ、真横の向きは妥当。
  - 胸ビレの上の縁から後ろへ細い線が長く伸び、長い胸ビレの輪郭に見える。長い胸ビレはビンナガやキハダとの見間違いになる。
- 修正点:
  1. この線を消し、胸ビレが短いことをはっきりさせる。

## 17 manbou（マンボウ / *Mola mola*）

**判定: 合格**

- 比較した写真: [17-2](https://www.inaturalist.org/observations/252963288)、[17-5](https://www.inaturalist.org/observations/223698837)、[17-6](https://www.inaturalist.org/observations/254706381)
- 根拠: 高い背ビレと尻ビレ、波打つ舵ビレ、丸く小さい胸ビレ、小さなえら孔と口、灰色に白いまだらは一致する。成魚、真横、目の大きさも妥当。

## 18 humpback（ザトウクジラ / *Megaptera novaeangliae*）

**判定: 要修正（小）**

- 比較した写真: [18-5](https://www.inaturalist.org/observations/148355962)、[18-7](https://www.inaturalist.org/observations/192362230)、[18-14](https://www.inaturalist.org/observations/346881925)
- 根拠:
  - 同定は合っている。こぶのある頭、縁が波打つ長い胸ビレ、腹の畝、小さな背ビレは一致する。横から見た尾ビレが薄いのは正しい。
  - 尾の付け根の下に、三角のヒレのようなものが垂れている。写真にはこの位置のヒレは無い（18-7）。
- 修正点:
  1. 尾の下の三角の張り出しを消し、尾ビレは後端の水平な 1 組だけにする。

## 19 shachi（シャチ / *Orcinus orca*）

**判定: 合格**

- 比較した写真: [19-3](https://www.inaturalist.org/observations/131372020)、[19-8](https://www.inaturalist.org/observations/116220392)、[19-10](https://www.inaturalist.org/observations/319074997)
- 根拠: 目の後ろの白斑、背ビレ後ろの灰色の鞍、脇の白斑、丸い櫂形の胸ビレは一致する。背ビレの高さは雌か若い雄の形（性の指定は無い）。真横、目の大きさも妥当。

## 20 ibodai（イボダイ / 台帳 *Psenopsis anomala*）

**判定: 要修正（大）。イボダイとマナガツオが混ざった姿。**

- 比較した写真（*P. anomala*）: [20-4](https://www.inaturalist.org/observations/400697963)、[20-9](https://www.inaturalist.org/observations/419707872)、[20-11](https://www.inaturalist.org/observations/274884328)
- 根拠:
  - えらの上の黒斑はイボダイの特徴（20-9）。
  - 鎌のように伸びる背ビレ・尻ビレ、腹ビレが無いこと、ひし形の体はマナガツオ類の形。イボダイは楕円の体で、背ビレと尻ビレは低く尖らず、腹ビレがある（20-4・20-9）。
- 修正点:
  1. 体を丸みのある楕円にする。
  2. 背ビレと尻ビレを低い一様な帯にし、鎌形の突起をやめる。
  3. 胸ビレの下に小さな腹ビレを付ける。黒斑と丸い頭、大きい目はそのまま。

## 21 sanma（サンマ / *Cololabis saira*）

**判定: 合格**

- 比較した写真: [21-12](https://www.inaturalist.org/observations/407988685)、[21-14](https://www.inaturalist.org/observations/137181459)、[21-15](https://www.inaturalist.org/observations/100987149)
- 根拠: 非常に細長い体、尖った両あごと黄色い下あごの先、後ろに寄った背ビレと尻ビレ、小離鰭、濃紺の背と銀の腹は一致する。成魚、真横、目の大きさも妥当。

## 22 yokoshimasawara（ヨコシマサワラ / *Scomberomorus commerson*）

**判定: 合格**

- 比較した写真: [22-2](https://www.inaturalist.org/observations/155147278)、[22-10](https://www.inaturalist.org/observations/10692949)、[22-15](https://www.inaturalist.org/observations/411946866)
- 根拠: 細長い体、波打つ多数の横じま、低い第2背ビレ、小離鰭、三日月形の尾は一致する。成魚、真横、目の大きさも妥当。
- 任意: 側線は第2背ビレの下で、もう少し急に下げる（22-15）。

## 23 ainame（アイナメ / *Hexagrammos otakii*）

**判定: 合格**

- 比較した写真: [23-4](https://www.inaturalist.org/observations/324309039)、[23-8](https://www.inaturalist.org/observations/324103084)、[23-10](https://www.inaturalist.org/observations/338128453)、[23-13](https://www.inaturalist.org/observations/178562373)
- 根拠: 中ほどがくぼむ長い背ビレ、大きな扇形の胸ビレ、切れ込みの無い尾、褐色のまだら模様は一致する（体色は個体差が大きい）。成魚、真横、目の大きさも妥当。
- 任意: 目の上の小さな皮弁と、複数ある側線を足すと、この種らしくなる。

## 24 hokke（ホッケ / *Pleurogrammus azonus*）

**判定: 要修正（小）**

- 比較した写真: [24-3](https://www.inaturalist.org/observations/188525679)、[24-4](https://www.inaturalist.org/observations/145409373)、[24-9](https://www.inaturalist.org/observations/79621635)
- 根拠:
  - 同定は合っている。細長い体、二叉の尾、長い尻ビレは一致する。緑がかった体色は 24-4 のような若い魚に近い。真横、目の大きさは妥当。
  - 背ビレが後ろ半分しか見えない。24-4・24-9 は頭のすぐ後ろから尾の手前まで続く。
  - 尾の付け根に濃く太い黒帯が 1 本ある。写真には無く、しまのあるキタノホッケに寄って見える。
- 修正点:
  1. 背ビレの前半を足して、頭の後ろから一続きにする。
  2. 尾の付け根の黒帯を消し、周りと同じまだらにする。
  3. 任意: 成魚らしく、緑を弱めて灰褐色に寄せる。

## 集計

| 区分 | 件数 |
| --- | --- |
| 合格 | 10 |
| 要修正 | 13（大 3・中 3・小 7） |
| 写真取得不可 | 1（モササウルス） |
| 対象外 | 0 |
