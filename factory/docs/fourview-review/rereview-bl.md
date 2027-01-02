# 正投影イラストの再レビュー rereview-bl（1種）

- 素材: `code-rereview-bl.zip`（修正前・修正版の組と manifest.json）。原寸の切り出し、差分画像、明るさを持ち上げた拡大、画素値の比較で調べた。「旧版」は今回の zip の修正前の画像を指す。
- 基準: [rereview-bh.md](rereview-bh.md) の指摘（和名・学名もここから引いた）。指摘が解消し、旧版より悪化していなければ合格。
- 実物写真: iNaturalist のオープンライセンス観察写真を、撮影者が重ならないように17枚ダウンロードして目視した。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は今回の通し番号。
- 写真の情報源は iNaturalist だけで、文献での裏付けはしていない。位置は画像上の目測と画素の抽出による（原寸 2288×1088 px）。

## 写真が少なく判定が弱い点

漂着・水揚げなどの陸上の写真だけで、水中写真は無い。死後の色の変化があるので、生きている時の色の判定は弱い。今回の要修正の理由（加工跡）は画像だけで判断できる。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | kusabifugu | クサビフグ | **要修正** | **あり**（背ビレの前後の背景に黒い影、前の付け根の前縁に灰色の粒） |

## 01 kusabifugu（クサビフグ / *Ranzania laevis*）

**判定: 要修正**。前回の指摘の穴は埋まったが、以前（rereview-bd）指摘した背景の影と前縁の粒が戻った。

- 主に比較した写真: [1](https://www.inaturalist.org/observations/25146911)、[2](https://www.inaturalist.org/observations/1472850)、[6](https://www.inaturalist.org/observations/342385320)、[8](https://www.inaturalist.org/observations/236052638)
- ほかに目を通した写真: [3](https://www.inaturalist.org/observations/66719632)、[4](https://www.inaturalist.org/observations/161765551)、[5](https://www.inaturalist.org/observations/362247682)、[7](https://www.inaturalist.org/observations/187858499)、[9](https://www.inaturalist.org/observations/7801860)、[10](https://www.inaturalist.org/observations/106235559)、[11](https://www.inaturalist.org/observations/10829139)、[12](https://www.inaturalist.org/observations/218283489)、[13](https://www.inaturalist.org/observations/202586896)、[14](https://www.inaturalist.org/observations/265070969)、[15](https://www.inaturalist.org/observations/73633271)、[16](https://www.inaturalist.org/observations/10839949)、[17](https://www.inaturalist.org/observations/420249729)

### 解消した点

- 背ビレの下半分の虫食い状の穴は埋まり、軟条が付け根まで続く面になった。
- 背ビレより前の背の縁（x 1500〜1580、y 255〜273）の灰色の粒は、ほぼ消えた。
- 尾の後ろ上部の穴は埋まり、後ろ縁の黒い帯と点の列が上まで続く。
- 尾の後ろ縁と背ビレの面は、写真[1](https://www.inaturalist.org/observations/25146911)・[6](https://www.inaturalist.org/observations/342385320)・[8](https://www.inaturalist.org/observations/236052638)と比べて違和感がない。

### 残っている指摘・悪化した点

前回の3範囲の指摘は解消した。以下は旧版に無く、修正版で出たもの。

1. **背ビレの後ろの背景の影（悪化・最も濃い）**: x 1738〜1761、y 271〜310。背景の明るさ約53が平均約30、濃い所は約9まで落ちる。背ビレと尾の間に、角ばった黒いしみが出る。
2. **背ビレの前の背景の影（悪化）**: x 1569〜1622、y 238〜264。平均約37。階段状の縁を持つ暗い塊が、背の上に乗って見える。
3. **背ビレの前の付け根の前縁の灰色の粒（悪化）**: x 1574〜1629、y 254〜276。旧版では黒い面だった所が、粒の集まりになった。

1と2は等倍の全体表示でも見える。

### 修正点

修正版を土台にして、次の2点だけ直す。

1. 上の1・2の範囲で、**魚の輪郭の外側**の画素を背景色（51,53,54）にする。ぼかしや明るさ合わせは輪郭の外に掛けない。
2. 上の3の範囲は、輪郭の内側に限り、旧版と修正版の暗い方の画素を採る（旧版の黒い面が戻り、修正版で埋めた穴も残る）。

書き出した後、背景の画素が約 51,53,54 のままであることと、前回の3範囲に穴が戻っていないことを確かめる。

### 任意（合否に含めない）

- 吻の上の x 335、y 498 付近の小さな段をならす（旧版から変化なし）。
- 背ビレの前の背景に残る、ごく薄い輪郭線（明るさの差は数段階）を背景色で塗り直す。
- 背ビレと付け根の境目の直線的な暗い線を、数 px ぼかす。
