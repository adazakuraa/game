# 正投影イラストのレビュー batch-11

- 素材: `code-batch11.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の観察（1 種につき撮影者が重ならないように最大 16 枚。研究用グレードを優先し、足りない種はグレード指定なし）。画像は iNaturalist の公開データ（AWS の inaturalist-open-data、ライセンス付き写真）を使った。写真はリポジトリに入れず、観察ページのリンクを載せる。「01-2」は「比較セット 01 の写真 2」。
- **写真の情報源は実質 iNaturalist だけ。** 2 つ目の情報源にウィキメディア・コモンズを試したが、回数制限（HTTP 429）でほぼ取得できず、判定には使っていない。
- 水中・水槽の写真が少なく、陸揚げの写真に頼った種: 02 ピラニア、03 ブラックコロソマ（水中は上からが多い）、13 イトウ（全 8 枚）、16 サッカープレコ、22 レッドテールキャットフィッシュ、24 ワカサギ。
- 修正の大きさ: 大＝種の見分けに関わる／中＝はっきり見える違い／小＝部分的な手直し。

## 学名の食い違い（画像の修正とは別に確認が必要）

| No. | 和名 | manifest | 台帳（正、`factory/data/target-reconcile.json`） | 扱い |
| --- | --- | --- | --- | --- |
| 11 | ディスカス | *Symphysodon discus* | *Symphysodon aequifasciatus*（代表種として記載） | 本人確認でヘッケル（*S. discus*）に確定。台帳の記載が古い |
| 15 | キッシンググラミー | *Helostoma temminckii* | *Helostoma temminkii* | 同じ種のつづり違い。画像の判定に影響なし |

台帳は直していない。ディスカスの台帳の修正は、本人の確認後に依頼側が行う。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。manifest に本人コメントのある種も無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | neontetra | ネオンテトラ | 合格 |
| 02 | piranha | ピラニア | 合格 |
| 03 | blackcolossoma | ブラックコロソマ | 要修正（中） |
| 04 | blackghost | ブラックゴースト | 要修正（中） |
| 05 | benizake | ベニザケ | 合格 |
| 06 | nijimasu | ニジマス | 合格 |
| 07 | yamame | ヤマメ | **要修正（大）** |
| 08 | ayu | アユ | 合格 |
| 09 | medaka | メダカ | 合格 |
| 10 | kajika | カジカ | 合格 |
| 11 | discus | ディスカス | 要修正（小） |
| 12 | kawayoshinobori | カワヨシノボリ | 要修正（中） |
| 13 | itou | イトウ | 合格 |
| 14 | oyanirami | オヤニラミ | 要修正（小） |
| 15 | kissinggourami | キッシンググラミー | 合格 |
| 16 | soccerpleco | サッカープレコ | 合格 |
| 17 | sumatra | スマトラ | 合格 |
| 18 | flamingocichlid | フラミンゴシクリッド | 合格 |
| 19 | blackbass | ブラックバス | 合格 |
| 20 | bluegill | ブルーギル | 合格 |
| 21 | heteromorpha | ラスボラ・ヘテロモルバ | 合格 |
| 22 | redtailcatfish | レッドテールキャットフィッシュ | 合格 |
| 23 | redtailblackshark | レッドテールブラックシャーク | 合格 |
| 24 | wakasagi | ワカサギ | 合格 |

## 01 neontetra（ネオンテトラ）

**判定: 合格。**

- 比較した写真: [01-2](https://www.inaturalist.org/observations/286056524)、[01-6](https://www.inaturalist.org/observations/360148464)、[01-9](https://www.inaturalist.org/observations/148960459)、[01-11](https://www.inaturalist.org/observations/337939238)
- 根拠: 吻から脂ビレ下まで伸びる青い縦帯、体の中ほどから尾の付け根までの赤、銀白の腹、透明なヒレ、大きい目が一致する。

## 02 piranha（ピラニア）

**判定: 合格。**

- 比較した写真: [02-5](https://www.inaturalist.org/observations/26554730)、[02-9](https://www.inaturalist.org/observations/240082753)、[02-14](https://www.inaturalist.org/observations/324056274)、[02-16](https://www.inaturalist.org/observations/106683407)
- 根拠: 体高の高い円盤形、鈍い頭と突き出た下あご、銀の粒が散る灰緑の体、赤橙の腹、黒い尾ビレ、脂ビレ、長い臀ビレが 02-16 とよく合う。

## 03 blackcolossoma（ブラックコロソマ）

**判定: 要修正（中）。**

- 比較した写真: [03-1](https://www.inaturalist.org/observations/121241577)、[03-6](https://www.inaturalist.org/observations/248481183)、[03-8](https://www.inaturalist.org/observations/316816456)、[03-11](https://www.inaturalist.org/observations/386125896)
- 根拠: 実物は頭が大きく（体長の 3 割前後）、口も目も大きい。下半分の黒と上半分の色の境目はぼんやりしている。画像は頭がごく小さく、腹が大きく垂れ、境目がぎざぎざの塗り分けになっている。脂ビレ、尾ビレ・臀ビレ・背ビレの黒は合う。
- 修正点:
  - 頭を今の 1.4 倍前後にし、口と目も合わせて大きくする。
  - 腹の張り出しを抑え、背と腹の輪郭をそろった楕円にする。
  - 上下の境目をなだらかなぼかしにする。上半分はオリーブがかった灰色でもよい。

## 04 blackghost（ブラックゴースト）

**判定: 要修正（中）。**

- 比較した写真: [04-1](https://www.inaturalist.org/observations/70447755)、[04-3](https://www.inaturalist.org/observations/351358943)、[04-11](https://www.inaturalist.org/observations/388832260)、[04-16](https://www.inaturalist.org/observations/384801451)
- 根拠: 画像は目の後ろを縦に一周するような白い帯があるが、比較した写真の頭の側面にそのような帯は無い（この種の頭の白は吻から背中線に沿う筋）。尾の白は、実物では太い帯と小さい輪の 2 つ（04-1、04-3）。画像は 3 つある。黒い体と小さい目、尾ビレ状の細い尾は合う。
- 修正点:
  - 縦の白帯を消し、吻先から額の上端に沿う細い白い筋にする。
  - 尾の白い帯を 2 本（付け根側を太く、先端側を細く）にする。
  - 臀ビレの始まりを胸ビレの下あたりまで前に出し、幅を少し広くする。

## 05 benizake（ベニザケ、婚姻色の雄）

**判定: 合格。**

- 比較した写真: [05-8](https://www.inaturalist.org/observations/326650755)、[05-9](https://www.inaturalist.org/observations/908561)、[05-15](https://www.inaturalist.org/observations/190526244)
- 根拠: 真っ赤な胴、オリーブ色の頭、白い下あご、曲がった吻、脂ビレが 05-8 と合う。
- 任意の手直し: 実物の雄は背の盛り上がりと吻の鉤がもっと強い（05-8、05-15）。尾ビレは赤〜くすんだ色の個体が多い。

## 06 nijimasu（ニジマス）

**判定: 合格。**

- 比較した写真: [06-3](https://www.inaturalist.org/observations/346084039)、[06-12](https://www.inaturalist.org/observations/310132164)、[06-14](https://www.inaturalist.org/observations/86780076)
- 根拠: 体側の桃色の帯とえらぶたの赤み、背・背ビレ・尾ビレの細かい黒点、脂ビレが一致する。
- 備考: この 1 枚だけ縦長の画面（1280×1648）。魚の姿には影響しない。

## 07 yamame（ヤマメ）

**判定: 要修正（大）。**

- 比較した写真: [07-3](https://www.inaturalist.org/observations/389625730)、[07-5](https://www.inaturalist.org/observations/62188052)、[07-11](https://www.inaturalist.org/observations/17150765)、[07-16](https://www.inaturalist.org/observations/214517268)
- 根拠: 実物は体側に縦長の大きい楕円の斑紋（パーマーク）が並び、体高がある。画像は斑紋が小さい丸点で、体が細く、稚魚やスモルトの姿に見える。画像は体が傾き（頭が下がり尾が上がる）、真横の正投影になっていない。
- 修正点:
  - 体を水平にし、真横から描く。
  - パーマークを縦長の大きい楕円（体高の 3〜4 割）にする。
  - 成魚の体高にし、側線に沿う薄い桃色を足す。
  - 尾ビレを左右対称に正面から開いた形にする。

## 08 ayu（アユ）

**判定: 合格。**

- 比較した写真: [08-1](https://www.inaturalist.org/observations/233617519)、[08-8](https://www.inaturalist.org/observations/323951768)、[08-12](https://www.inaturalist.org/observations/333915876)
- 根拠: えらぶた後ろの黄色い斑、オリーブの背と銀白の腹、目の後ろまで裂ける口、脂ビレ、黄色みのあるヒレが一致する。

## 09 medaka（メダカ、雄の形）

**判定: 合格。**

- 比較した写真: [09-2](https://www.inaturalist.org/observations/307739435)、[09-3](https://www.inaturalist.org/observations/303319499)、[09-6](https://www.inaturalist.org/observations/410919656)、[09-11](https://www.inaturalist.org/observations/155476725)
- 根拠: 上向きの小さい口、高い位置の大きい目、体の後ろにある背ビレ、長い臀ビレ、角ばった尾ビレが一致する。背ビレの切れ込みと幅広い臀ビレは雄の特徴。

## 10 kajika（カジカ）

**判定: 合格。**

- 比較した写真: [10-1](https://www.inaturalist.org/observations/335332113)、[10-2](https://www.inaturalist.org/observations/406005963)、[10-14](https://www.inaturalist.org/observations/237616417)
- 根拠: 大きい頭、2 つの背ビレ、扇形の大きい胸ビレ、縞のあるヒレ、体側の暗色の横帯が一致する。特に 10-14 とよく合う。

## 11 discus（ディスカス、ヘッケル）

**判定: 要修正（小）。**

**種の確定:** 本人は以前に「ディスカス＝ヘッケルディスカス（*Symphysodon discus*）」と確定している。台帳の *aequifasciatus* は古い記載が残ったもの。画像はヘッケルのままでよい。

- 比較した写真: 対比用 *S. aequifasciatus* [D-1](https://www.inaturalist.org/observations/66442405)、[D-2](https://www.inaturalist.org/observations/253824143)、[D-4](https://www.inaturalist.org/observations/22964960)、[D-12](https://www.inaturalist.org/observations/20655340)／ヘッケルの模様の個体 [11-9](https://www.inaturalist.org/observations/89646383)
- 根拠: 体の中央の太い横帯はヘッケルの特徴で、11-9 の手前の個体と合う（D の写真は帯が同じ太さで並ぶ別種）。丸い体形、ヒレ、赤い目も合う。中央の帯のすぐ後ろの帯が濃く、目を通る帯は途切れ気味。
- 修正点:
  - 中央の帯のすぐ後ろの帯を薄くする。
  - 目を通る帯を、額から目の下まで途切れずはっきりさせる。

## 12 kawayoshinobori（カワヨシノボリ）

**判定: 要修正（中）。**

- 比較した写真: [12-1](https://www.inaturalist.org/observations/383272982)、[12-4](https://www.inaturalist.org/observations/329512853)、[12-8](https://www.inaturalist.org/observations/343618676)、[12-10](https://www.inaturalist.org/observations/330323588)、[12-15](https://www.inaturalist.org/observations/180445077)
- 根拠: 実物は褐色〜オリーブ色で、体側に暗色の斑が並ぶ個体が多い。画像は白っぽい桃橙色で、白化個体や別の品種のように見える。体形、2 つの背ビレ、丸い尾ビレは合う。
- 修正点:
  - 地色を黄褐色〜オリーブ褐色にする。
  - 体側の中央に暗色の斑を 6〜7 個並べ、うろこの縁を暗くする。
  - 尾の付け根の鮮やかな黄色を弱め、暗色の小斑にする。

## 13 itou（イトウ）

**判定: 合格。**

- 比較した写真: [13-1](https://www.inaturalist.org/observations/199214430)、[13-2](https://www.inaturalist.org/observations/109812897)、[13-4](https://www.inaturalist.org/observations/390275787)、[13-5](https://www.inaturalist.org/observations/327101611)
- 根拠: 平たく長い頭、目の後ろまで裂ける大きい口、頭から尾まで密な黒点、長い体、脂ビレが一致する。銀色の体色は 13-4 に近い。

## 14 oyanirami（オヤニラミ）

**判定: 要修正（小）。**

- 比較した写真: [14-1](https://www.inaturalist.org/observations/260145410)、[14-2](https://www.inaturalist.org/observations/416272653)、[14-5](https://www.inaturalist.org/observations/402434960)、[14-13](https://www.inaturalist.org/observations/372207684)
- 根拠: 目から放射状の赤褐色の筋、横帯、とげのある背ビレは合う。実物の眼状斑はえらぶたの後端の上にあるが、画像はえらぶたの外（胴の側）にあり、やや大きい。
- 修正点:
  - 眼状斑を少し小さくして、えらぶたの後端に重ねる。
  - 目の虹彩を赤くする（14-2、14-13）。

## 15 kissinggourami（キッシンググラミー）

**判定: 合格。**

- 比較した写真: [15-3](https://www.inaturalist.org/observations/239368399)、[15-7](https://www.inaturalist.org/observations/186525625)、[15-11](https://www.inaturalist.org/observations/152319783)
- 根拠: 厚く突き出た唇、とがった頭、体高のある楕円の体、基底の長い背ビレと臀ビレが一致する。
- 備考: 画像は観賞用の桃色品種。比較した写真は野生型（緑褐色の縦縞や銀白）で、桃色の色味は写真では確かめていない。

## 16 soccerpleco（サッカープレコ）

**判定: 合格。**

- 比較した写真: [16-7](https://www.inaturalist.org/observations/141477719)、[16-11](https://www.inaturalist.org/observations/394138532)、[16-12](https://www.inaturalist.org/observations/138837976)
- 根拠: 網目状の暗色模様、大きい帆のような背ビレ、骨板の並ぶ体、下向きの吸盤口、脂ビレ、斑のある尾ビレが一致する。

## 17 sumatra（スマトラ）

**判定: 合格。**

- 比較した写真: [17-1](https://www.inaturalist.org/observations/122864910)、[17-4](https://www.inaturalist.org/observations/291995557)、[17-8](https://www.inaturalist.org/observations/343411590)、[17-11](https://www.inaturalist.org/observations/202756303)
- 根拠: 4 本の黒帯（目、胸ビレ上、背ビレから臀ビレ、尾の付け根）の位置、赤い吻とヒレの縁、体高が一致する。

## 18 flamingocichlid（フラミンゴシクリッド）

**判定: 合格。**

- 比較した写真: [18-1](https://www.inaturalist.org/observations/43765877)、[18-6](https://www.inaturalist.org/observations/126803672)、[18-8](https://www.inaturalist.org/observations/31591176)
- 根拠: 全身の橙色、額のこぶ、先のとがった背ビレと臀ビレ、丸い尾ビレが一致する。

## 19 blackbass（ブラックバス）

**判定: 合格。**

- 比較した写真: [19-1](https://www.inaturalist.org/observations/163555742)、[19-6](https://www.inaturalist.org/observations/70045741)、[19-16](https://www.inaturalist.org/observations/322272217)
- 根拠: 体側の黒い縦帯、目の後ろまで届く大きい口、切れ込んだ背ビレ、白い腹が一致する。

## 20 bluegill（ブルーギル、繁殖期の雄の色）

**判定: 合格。**

- 比較した写真: [20-2](https://www.inaturalist.org/observations/274179)、[20-7](https://www.inaturalist.org/observations/70583170)、[20-13](https://www.inaturalist.org/observations/244325598)
- 根拠: えらぶたの黒い突起、背ビレ後部の黒斑、橙の胸、青い頬、体高の高い体、長い胸ビレが一致する。

## 21 heteromorpha（ラスボラ・ヘテロモルバ）

**判定: 合格。**

- 比較した写真: [21-1](https://www.inaturalist.org/observations/202756590)、[21-3](https://www.inaturalist.org/observations/395692481)、[21-9](https://www.inaturalist.org/observations/256347092)、[21-14](https://www.inaturalist.org/observations/146396004)
- 根拠: 背ビレ下から尾の付け根へ細くなる黒いくさび形の斑の位置と形、橙の体、赤いヒレが一致する。

## 22 redtailcatfish（レッドテールキャットフィッシュ）

**判定: 合格。**

- 比較した写真: [22-3](https://www.inaturalist.org/observations/62677743)、[22-7](https://www.inaturalist.org/observations/411395902)、[22-8](https://www.inaturalist.org/observations/121045733)、[22-12](https://www.inaturalist.org/observations/386125688)
- 根拠: 平たい頭と黒点、長いひげ、黒い背、体側の白〜クリームの帯、赤い尾ビレ、橙の縁の背ビレが一致する。

## 23 redtailblackshark（レッドテールブラックシャーク）

**判定: 合格。**

- 比較した写真: [23-3](https://www.inaturalist.org/observations/151099883)、[23-7](https://www.inaturalist.org/observations/303054558)、[23-11](https://www.inaturalist.org/observations/19731289)
- 根拠: 黒一色の体、深く二叉した赤い尾ビレ、とがった背ビレ、下向きの口とひげが一致する。
- 任意の手直し: 胸ビレを他のヒレと同じ黒っぽい色にする。

## 24 wakasagi（ワカサギ）

**判定: 合格。**

- 比較した写真: [24-7](https://www.inaturalist.org/observations/21244457)、[24-11](https://www.inaturalist.org/observations/343612473)、[24-16](https://www.inaturalist.org/observations/27028019)
- 根拠: 細長い体、大きい目、小さい脂ビレ、二叉した尾ビレ、オリーブの背と銀白の体側が一致する。

## まとめ

| 判定 | 件数 | No. |
| --- | --- | --- |
| 合格 | 18 | 01、02、05、06、08、09、10、13、15、16、17、18、19、20、21、22、23、24 |
| 要修正 | 6 | 03、04、07、11、12、14 |
| 写真取得不可 | 0 | — |
| 対象外 | 0 | — |
