# 正投影イラストのレビュー batch-14（最終便）

- 素材: `code-batch14.zip`（24 枚と manifest.json）。24 枚とも開いて確認した。
- 比較写真: iNaturalist の観察（撮影者が重ならないように 1 種最大 16 枚。14 は幼魚の観察を別に追加）と、GBIF にある iNaturalist 以外の写真（博物館の標本写真など）の 2 系統。GBIF の写真は標本・陸揚げが中心。ウィキメディア・コモンズは回数制限（HTTP 429）で使えなかった。
- **2 つ目の情報源が無い種: 21 キツネダイ**（GBIF には耳石と乾燥標本しかなく、判定は iNaturalist の 4 枚による）。
- 写真はリポジトリに入れず、観察ページのリンクを載せる。「05-14」は iNaturalist の比較セット 05 の写真 14、「01-g4」は GBIF の写真。
- 修正の大きさ: 大＝種の見分けや成魚かどうかに関わる／中＝はっきり見える違い／小＝部分的な手直し。「任意」は合否に含めない。
- 全画像とも真横（左向き）の正投影として使える。
- manifest の学名は台帳（`factory/data/target-reconcile.json`）と食い違いがなかった。

## 対象外

- 本人判定「側面OK」の種は無い（0 件）。manifest に本人コメントのある種も無い。

## 一覧

| No. | ID | 和名 | 判定 |
| --- | --- | --- | --- |
| 01 | okinawasangoamadai | オキナワサンゴアマダイ | 合格 |
| 02 | itohikiaji | イトヒキアジ | 要修正（小） |
| 03 | yokoshimatamagashira | ヨコシマタマガシラ | **要修正（大）** |
| 04 | itoyoridai | イトヨリダイ | 要修正（小） |
| 05 | oosujihimeji | オオスジヒメジ | 合格 |
| 06 | remonchouchouuo | レモンチョウチョウウオ | 要修正（小） |
| 07 | hakutenkatagi | ハクテンカタギ | 合格 |
| 08 | ougichouchouuo | オウギチョウチョウウオ | 合格 |
| 09 | koganeyakko | コガネヤッコ | 合格 |
| 10 | minamigonbe | ミナミゴンベ | **要修正（大）** |
| 11 | uigonbe | ウイゴンベ | 合格 |
| 12 | migimaki | ミギマキ | 合格 |
| 13 | ginyugoi | ギンユゴイ | 合格 |
| 14 | monsuzu-juv | モンスズメダイ（幼魚） | 合格 |
| 15 | yosujiryukyusuzu | ヨスジリュウキュウスズメダイ | 合格 |
| 16 | senakirurisuzu | セナキルリスズメダイ | 合格 |
| 17 | miyakokisensuzu-juv | ミヤコキセンスズメダイ（幼魚） | 要修正（中） |
| 18 | namisuzu | ナミスズメダイ | 合格 |
| 19 | meganesuzu-juv | メガネスズメダイ（幼魚） | 合格 |
| 20 | hiodoshibera | ヒオドシベラ | 要修正（中） |
| 21 | kitsunedai | キツネダイ | 要修正（小） |
| 22 | sedakaginpo | セダカギンポ | 要修正（中） |
| 23 | managatsuo | マナガツオ | **要修正（大）— 生成画像は別の魚** |
| 24 | kusabifugu | クサビフグ | 要修正（小） |

## 01 okinawasangoamadai（オキナワサンゴアマダイ）

**判定: 合格。**

- 比較した写真: [01-2](https://www.inaturalist.org/observations/159881647)、[01-3](https://www.inaturalist.org/observations/375103712)、[01-5](https://www.inaturalist.org/observations/40344840)、[01-g4](https://www.gbif.org/occurrence/1843519979)、[01-g5](https://www.gbif.org/occurrence/1843560830)
- 根拠: 細長い体、背側の灰褐色と白い腹、頭頂の青緑、長い背ビレと臀ビレの青い縁、湾入した尾ビレと上下の暗色部が一致する（尾の暗色は 01-g5 が近い）。真横。

## 02 itohikiaji（イトヒキアジ）

**判定: 要修正（小）。**

- 比較した写真: [02-5](https://www.inaturalist.org/observations/37888959)、[02-7](https://www.inaturalist.org/observations/97465962)、[02-15](https://www.inaturalist.org/observations/147056853)、[02-g4](https://www.gbif.org/occurrence/1318378584)
- 根拠: 成魚の角張って丸い頭、高い体、鎌形の胸ビレ、深く切れ込んだ尾ビレは一致する。背ビレ前端の横に、体とつながっていない細い針のような線が水平に浮いていて、生成の崩れに見える。幼魚（02-g4）の長い糸は成魚では短くなるので、糸が無いこと自体は問題ない。
- 修正点: 浮いている線を消す（残すなら背ビレ軟条の先端から後方へつながる短い糸にする）。

## 03 yokoshimatamagashira（ヨコシマタマガシラ）

**判定: 要修正（大）。**

- 比較した写真: [03-1](https://www.inaturalist.org/observations/142885008)、[03-14](https://www.inaturalist.org/observations/258443861)、[03-15](https://www.inaturalist.org/observations/258436673)、[03-4](https://www.inaturalist.org/observations/155885718)、[03-10](https://www.inaturalist.org/observations/383092540)
- 根拠: 黒と黄の縦じまと大きい目は若い個体の模様（03-4、03-10）。成魚（03-1、03-14、03-15）は背側の暗色帯が白い横の切れ目で四角い斑に分かれ、黄色はほとんど目立たない。種の取り違えではないが、成魚の姿になっていない。
- 修正点: 成魚の模様にする：背側を灰褐色〜黒の斑の列にして白い横の切れ目を2〜3本入れ、黄色をほぼ消す。腹は銀白のまま。目を一回り小さくする。

## 04 itoyoridai（イトヨリダイ）

**判定: 要修正（小）。**

- 比較した写真: [04-1](https://www.inaturalist.org/observations/383860112)、[04-2](https://www.inaturalist.org/observations/347977227)、[04-g4](https://www.gbif.org/occurrence/656959228)、[04-g7](https://www.gbif.org/occurrence/1843546015)
- 根拠: 桃色の体、黄色の縦線、背ビレの黄色い縁、尾ビレ上葉の黄色い糸は一致する。実物は臀ビレにも黄色の線があり、吻から目の下に黄色い線が走り、えらぶたの上端の後ろに小さな赤い斑がある（04-1、04-g4）。画像にはいずれも無い。
- 修正点: 臀ビレに黄色の線、吻から目へ黄色い線、側線の始まりに小さな赤斑を加える。

## 05 oosujihimeji（オオスジヒメジ）

**判定: 合格。**

- 比較した写真: [05-14](https://www.inaturalist.org/observations/342713941)、[05-12](https://www.inaturalist.org/observations/336218843)、[05-3](https://www.inaturalist.org/observations/393816157)、[05-4](https://www.inaturalist.org/observations/201022698)
- 根拠: 吻から目を通り第2背ビレの下まで伸びる黒い帯、その上の黄色、尾の付け根の黒い丸、2本の白いひげが一致する。泳ぐときに第1背ビレを畳む姿も自然。
- 任意：尾ビレの濃い青を、実物（05-14）の淡い青灰色に寄せる。

## 06 remonchouchouuo（レモンチョウチョウウオ）

**判定: 要修正（小）。**

- 比較した写真: [06-1](https://www.inaturalist.org/observations/53815337)、[06-3](https://www.inaturalist.org/observations/111122892)、[06-5](https://www.inaturalist.org/observations/148266570)、[06-g1](https://www.gbif.org/occurrence/2236023269)
- 根拠: 黄色の体、点の列、目を通る黒い帯、青灰色の額、背ビレと臀ビレの黒い弧は一致する。成魚は背ビレ軟条部から後ろへ1本の糸が伸びる（06-1、06-3、06-g1）が、画像には無い。
- 修正点: 背ビレ後部に黄色の糸を足す。任意：額の青を水中写真（06-3、06-4）のように濃く広くする。

## 07 hakutenkatagi（ハクテンカタギ）

**判定: 合格。**

- 比較した写真: [07-2](https://www.inaturalist.org/observations/151585442)、[07-11](https://www.inaturalist.org/observations/2963910)、[07-g2](https://www.gbif.org/occurrence/2236033401)、[07-g4](https://www.gbif.org/occurrence/2633374336)
- 根拠: 頭の黒と黄の帯、白っぽい体の前部、淡い斑の並ぶ黒い体、尾ビレの黒と黄の帯、臀ビレ後端の橙の斑が一致する。
- 任意：腹ビレは黒（07-11、07-g2）なので、下側に黒い腹ビレを少し見せる。

## 08 ougichouchouuo（オウギチョウチョウウオ）

**判定: 合格。**

- 比較した写真: [08-5](https://www.inaturalist.org/observations/199400684)、[08-4](https://www.inaturalist.org/observations/220544464)、[08-g6](https://www.gbif.org/occurrence/2250625632)、[08-g7](https://www.gbif.org/occurrence/1321788744)
- 根拠: 青白い体の曲がった黒帯、黄色の縁取り、頭の黒帯、尾ビレの黒線、背の前部の橙の点（08-g6、08-g7 にある）が一致する。

## 09 koganeyakko（コガネヤッコ）

**判定: 合格。**

- 比較した写真: [09-1](https://www.inaturalist.org/observations/140046723)、[09-10](https://www.inaturalist.org/observations/116726119)、[09-g1](https://www.gbif.org/occurrence/2625854044)、[09-g6](https://www.gbif.org/occurrence/2633409452)
- 根拠: 全身の黄色、青い目の輪、えらぶたの青い線、背・尾・臀ビレの青い縁が一致する。

## 10 minamigonbe（ミナミゴンベ）

**判定: 要修正（大）。**

- 比較した写真: [10-16](https://www.inaturalist.org/observations/40353838)、[10-14](https://www.inaturalist.org/observations/4723537)、[10-7](https://www.inaturalist.org/observations/171951063)、[10-g1](https://www.gbif.org/occurrence/1319175334)、[10-g2](https://www.gbif.org/occurrence/1320162685)
- 根拠: えらぶた上部の目立つ暗色斑（10-16 では白く縁どられた眼状斑）が無く、小さな点だけ。実物の赤褐色の模様は太くまだらな鞍状の斑だが、画像は細い白線で区切った横じま。ゴンベ類の特徴の、下側の太い遊離軟条をもつ大きな胸ビレが無い（10-g2）。背ビレ軟条部の黒い点（10-g1）も弱い。別の種にも見える状態で、ミナミゴンベとは同定しにくい。
- 修正点: えらぶた上部に大きい眼状斑を置く。横じまを太くまだらな斑にする。胸ビレを大きくし、下側の太い軟条を腹の下へ伸ばす。背ビレ軟条部に黒点を加え、体高を少し高くする。

## 11 uigonbe（ウイゴンベ）

**判定: 合格。**

- 比較した写真: [11-10](https://www.inaturalist.org/observations/408799132)、[11-9](https://www.inaturalist.org/observations/149770748)、[11-g1](https://www.gbif.org/occurrence/1676021496)、[11-g4](https://www.gbif.org/occurrence/1264845227)
- 根拠: 橙赤の体、糸状に伸びる三日月形の尾ビレ、背ビレ前部の棘の先の房、緑に光る目が一致する。
- 任意：背ビレの房を小さくし、胸ビレをやや長くする（11-9）。

## 12 migimaki（ミギマキ）

**判定: 合格。**

- 比較した写真: [12-8](https://www.inaturalist.org/observations/324703743)、[12-10](https://www.inaturalist.org/observations/406001325)、[12-13](https://www.inaturalist.org/observations/225237017)、[12-g2](https://www.gbif.org/occurrence/1843540974)
- 根拠: 斜めの黒帯と白い点、赤い唇、尾ビレの上が黄緑で下が黒、黒い腹ビレ（12-g2）、こぶ状に高い背の前部が一致する。

## 13 ginyugoi（ギンユゴイ）

**判定: 合格。**

- 比較した写真: [13-2](https://www.inaturalist.org/observations/4718392)、[13-4](https://www.inaturalist.org/observations/328895283)、[13-g1](https://www.gbif.org/occurrence/2596648857)、[13-g7](https://www.gbif.org/occurrence/2632909580)
- 根拠: 銀色の体、尾ビレの黒白のしま、背ビレ軟条部の先の黒、大きい目が一致する。

## 14 monsuzu-juv（モンスズメダイ（幼魚））

**判定: 合格。**

- 比較した写真: [14j-1](https://www.inaturalist.org/observations/381874580)、[14j-7](https://www.inaturalist.org/observations/146547858)、[14j-9](https://www.inaturalist.org/observations/377665287)、[14j-10](https://www.inaturalist.org/observations/328345881)
- 根拠: manifest の指定どおり幼魚の姿。青灰色の体、えらの2本の黒い線、長く伸びた黄色の尾ビレ両葉、背ビレ後部の黄色、臀ビレの黒斑が一致する。
- 任意：臀ビレの先の黄色は、写真（14j-7、14j-9）では目立たないので弱める。

## 15 yosujiryukyusuzu（ヨスジリュウキュウスズメダイ）

**判定: 合格。**

- 比較した写真: [15-1](https://www.inaturalist.org/observations/24815426)、[15-6](https://www.inaturalist.org/observations/148493279)、[15-9](https://www.inaturalist.org/observations/322156717)、[15-g1](https://www.gbif.org/occurrence/1936807013)
- 根拠: 白地に3本の黒帯と尾ビレの黒斑、黒い腹ビレ、尾ビレの青白い縁、高い体が一致する。

## 16 senakirurisuzu（セナキルリスズメダイ）

**判定: 合格。**

- 比較した写真: [16-1](https://www.inaturalist.org/observations/417612824)、[16-6](https://www.inaturalist.org/observations/336340909)、[16-13](https://www.inaturalist.org/observations/325350562)、[16-g4](https://www.gbif.org/occurrence/1318590208)
- 根拠: 吻から背と背ビレを覆う黄色、黄色の尾ビレ、濃い青の体と下側のヒレが一致する。

## 17 miyakokisensuzu-juv（ミヤコキセンスズメダイ（幼魚））

**判定: 要修正（中）。**

- 比較した写真: [17-7](https://www.inaturalist.org/observations/108152251)、[17-12](https://www.inaturalist.org/observations/334075313)、[17-g1](https://www.gbif.org/occurrence/2235791748)、[17-g2](https://www.gbif.org/occurrence/2235910293)
- 根拠: 黄色の幼魚で眼状斑がある点は合う。実物は吻から背ビレ後部の眼状斑まで、太く鮮やかな青い帯が背を覆う（17-g1、17-g2、17-7）。画像は細い線2本で体の中ほどで消える。尾の付け根の上の斑は実物では黒だが、画像は小さな水色の点。
- 修正点: 背に太い青の帯を眼状斑まで通し、眼状斑を帯の後端（背ビレの基部寄り）に置く。尾の付け根の上の点を黒斑にする。

## 18 namisuzu（ナミスズメダイ）

**判定: 合格。**

- 比較した写真: [18-12](https://www.inaturalist.org/observations/411580257)、[18-13](https://www.inaturalist.org/observations/8135651)、[18-g1](https://www.gbif.org/occurrence/1852133505)、[18-g2](https://www.gbif.org/occurrence/1675814209)
- 根拠: 高い体、灰色の体と黄色い腹、黄色の腹ビレ、背・臀・尾ビレの黒い縁、胸ビレの付け根の黒点が一致する。
- 任意：目の周りの鮮やかな青を弱める。

## 19 meganesuzu-juv（メガネスズメダイ（幼魚））

**判定: 合格。**

- 比較した写真: [19-4](https://www.inaturalist.org/observations/66274491)、[19-6](https://www.inaturalist.org/observations/10042398)、[19-15](https://www.inaturalist.org/observations/255917669)、[19-g2](https://www.gbif.org/occurrence/1319632908)
- 根拠: manifest の指定どおり幼魚の姿。橙の背と青い線、背ビレの眼状斑、白い尾の付け根、灰褐色の体が一致する。

## 20 hiodoshibera（ヒオドシベラ）

**判定: 要修正（中）。**

- 比較した写真: [20-2](https://www.inaturalist.org/observations/20561428)、[20-6](https://www.inaturalist.org/observations/290861230)、[20-14](https://www.inaturalist.org/observations/39069482)、[20-g2](https://www.gbif.org/occurrence/6063007809)
- 根拠: 前半が橙褐色で後半が白地に斑、二又の長い尾ビレ、背ビレ前部の黒斑は合う。成魚は色の境目が黒っぽい帯で、尾ビレの上下の縁と体の後半中央に黒い線が走る（20-2、20-6、20-14）。画像は境目の帯が無く、後半の線はぼやけた薄茶の斑で、尾ビレの縁も黒くない。斑の色は赤より黒褐色が多い。
- 修正点: 色の境目に暗色の帯を入れる。尾ビレ上下葉の縁と尾の付け根に続くジグザグの黒線を描き、斑を黒褐色寄りにする。

## 21 kitsunedai（キツネダイ）

**判定: 要修正（小）。**

- 比較した写真: [21-2](https://www.inaturalist.org/observations/351709392)、[21-3](https://www.inaturalist.org/observations/334198164)、[21-4](https://www.inaturalist.org/observations/344181935)
- 根拠: 長くとがった吻、淡い体に赤斑の列、黄緑のヒレ、背ビレの黒斑は水槽の生体（21-3、21-4）と一致する。尾ビレ上葉の細い黒い筋は、確認できた写真には無く、生成の崩れに見える。水揚げ個体（21-2）には赤い細い縦線があるが、画像ではごく薄い。**比較写真が4枚と少なく、水中写真は無い。**
- 修正点: 尾ビレの黒い筋を消す。任意：体側の赤い細い縦線を少し強める。

## 22 sedakaginpo（セダカギンポ）

**判定: 要修正（中）。**

- 比較した写真: [22-1](https://www.inaturalist.org/observations/389615638)、[22-g1](https://www.gbif.org/occurrence/2236057769)、[22-g2](https://www.gbif.org/occurrence/1317796811)、[22-13](https://www.inaturalist.org/observations/92080488)
- 根拠: 網目状の褐色の斑点、目の上の皮弁、切れ込みのある高い背ビレは合う。体が実物より細長く、尾の付け根が長く細いうえ、尾ビレが細長い棒状になっている。実物は体高が高く、尾の付け根は短く、尾ビレは扇形に広がる（22-g1、22-g2）。
- 修正点: 体高を高くして全長を詰め、尾ビレを短く扇形にする。胸ビレも扇形で大きめにする。

## 23 managatsuo（マナガツオ）

**判定: 要修正（大）— 生成画像は別の魚。**

- 比較した写真: [23-g3](https://www.gbif.org/occurrence/3441426083)、[23-g4](https://www.gbif.org/occurrence/3442471091)、[23-g5](https://www.gbif.org/occurrence/3442477077)、[23g-2](https://www.gbif.org/occurrence/2432800598)、[23-1](https://www.inaturalist.org/observations/390228008)、[23-2](https://www.inaturalist.org/observations/400698225)
- 根拠: えらの後ろの大きな黒い丸斑は、マナガツオ属には無い（23-g3、23-g4、23-g5、23g-2）。胸ビレが短く橙色（実物は長く灰色）、背ビレと臀ビレの鎌形の張り出しが短く、尾ビレの下葉が伸びていない。**マナガツオ *Pampus punctatissimus* とは認められない。** どの種の絵かは特定できない（黒斑だけならイボダイを思わせるが、体形とヒレは合わない）。
- 修正点: 作り直す：黒斑なし、腹ビレなし、ひし形の高い体、銀灰色、長い灰色の胸ビレ、先が長く伸びる鎌形の背ビレと臀ビレ、下葉が長い深い二又の尾ビレ、小さい口。

## 24 kusabifugu（クサビフグ）

**判定: 要修正（小）。**

- 比較した写真: [24-1](https://www.inaturalist.org/observations/25146911)、[24-2](https://www.inaturalist.org/observations/1472850)、[24-6](https://www.inaturalist.org/observations/342385320)、[24-g1](https://www.gbif.org/occurrence/3400910396)、[24-g5](https://www.gbif.org/occurrence/1843540203)
- 根拠: 長い樽形の体、切り落とした後端の波形の舵びれ、後ろ寄りのとがった背ビレと臀ビレ、頭の細い線と点列は一致する。新鮮な個体は背側が濃い紺色で腹が銀白（24-2、24-6、24-g1）だが、画像は背まで淡い灰青色。**比較は漂着・水揚げの写真だけで、水中写真は無い。**
- 修正点: 背側を濃紺にして、銀白の腹との塗り分けをはっきりさせる。

## まとめ

| 判定 | 件数 | No. |
| --- | --- | --- |
| 合格 | 13 | 01、05、07、08、09、11、12、13、14、15、16、18、19 |
| 要修正 | 11 | 02、03、04、06、10、17、20、21、22、23、24 |
| 写真取得不可 | 0 | — |
| 対象外 | 0 | — |
