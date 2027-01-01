# 正投影イラストの再レビュー rereview-bh（1種）

- 素材: `code-rereview-bh.zip`（修正前・修正版の組と manifest.json）。原寸の切り出し、差分画像、明るさを持ち上げた拡大、画素値の比較で調べた。「旧版」は今回の zip の修正前の画像を指す。
- 基準: [rereview-bd.md](rereview-bd.md) の指摘（和名・学名もここから引いた）。指摘が解消し、旧版より悪化していなければ合格。
- 実物写真: iNaturalist のオープンライセンス観察写真を、撮影者が重ならないように17枚ダウンロードして目視した。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は今回の通し番号。
- 写真の情報源は iNaturalist だけで、文献での裏付けはしていない。位置は画像上の目測（原寸 2288×1088 px）。

## 写真が少なく判定が弱い点

陸上（漂着・水揚げなど）の写真だけで、水中写真は無い。死後の色の変化があるので、生きている時の色の判定は弱い。今回の要修正の理由（加工跡）は画像だけで判断できる。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | kusabifugu | クサビフグ | **要修正** | **あり**（背ビレ・背の縁・尾の後ろ上部の魚体に、背景色の穴が開いた） |

## 01 kusabifugu（クサビフグ / *Ranzania laevis*）

**判定: 要修正**。前回の指摘の背景の影は消えたが、影を戻す処理が魚の内側にも掛かり、旧版に無い灰色の穴ができた。

- 主に比較した写真: [1](https://www.inaturalist.org/observations/25146911)、[2](https://www.inaturalist.org/observations/1472850)、[4](https://www.inaturalist.org/observations/161765551)、[6](https://www.inaturalist.org/observations/342385320)、[8](https://www.inaturalist.org/observations/236052638)
- ほかに目を通した写真: [3](https://www.inaturalist.org/observations/66719632)、[5](https://www.inaturalist.org/observations/362247682)、[7](https://www.inaturalist.org/observations/187858499)、[9](https://www.inaturalist.org/observations/7801860)、[10](https://www.inaturalist.org/observations/106235559)、[11](https://www.inaturalist.org/observations/10829139)、[12](https://www.inaturalist.org/observations/218283489)、[13](https://www.inaturalist.org/observations/202586896)、[14](https://www.inaturalist.org/observations/265070969)、[15](https://www.inaturalist.org/observations/73633271)、[16](https://www.inaturalist.org/observations/10839949)、[17](https://www.inaturalist.org/observations/420249729)

### 解消した点

- 背ビレの周りの背景の黒いにじみは消えた（x 1550〜1600、y 215〜255 の平均の明るさは 46→52。背景は約53）。
- 背ビレの前の付け根の前縁は黒く締まり、前回指摘した場所の粒は目立たなくなった。
- 吻の上の尖った突起と切れ込みは消えた。

### 残っている指摘・悪化した点

旧版では魚の色だったのに、修正版で背景色（約 51,53,54）になった画素が約2,800ある。背びれや尾が虫食いのように透けて見える。

1. **背ビレの下半分の穴（悪化・最も目立つ）**: x 1580〜1760、y 238〜310。灰色の斑が面で広がり、軟条が途切れる。付け根の境目にも灰色の点の列が出る。
2. **背の縁の灰色の粒の再発（悪化）**: x 1500〜1580、y 255〜273。背ビレより前の背の縁の内側に粒が並ぶ（rereview-bd で解消を確認した箇所）。
3. **尾の後ろ上部の穴の再発（悪化）**: x 1790〜1851、y 285〜423。後ろ縁の黒い帯に灰色の斑ができる（同じく rereview-bd で解消を確認した箇所）。点の列の上のほうにも小さな穴がある。

実物の写真（写真[1](https://www.inaturalist.org/observations/25146911)・[6](https://www.inaturalist.org/observations/342385320)・[8](https://www.inaturalist.org/observations/236052638)）では、背ビレも尾の後ろ縁も穴の無い面で、この斑に当たる模様は見られない。

### 修正点

1. 背景色への置き換えは、**旧版の魚の輪郭の外側だけ**に掛ける。輪郭の内側の画素は置き換えない。色が背景に近いかどうかではなく、輪郭を塗りつぶしたマスクで分ける。
2. すでに開いた穴は、上の3範囲の輪郭の内側を旧版の画素に戻す。背景の影を消した結果と吻の上の直しは残す。
3. 書き出した後、旧版との差分で、輪郭の内側に背景色の画素が増えていないことを確かめる。

### 任意（合否に含めない）

- 吻の上の x 335、y 498 付近に小さな段が残る。頭の上縁の曲線につなげてならす。
- 背ビレの前の背景に、直した範囲の輪郭がごく薄く残る（明るさの差は数段階）。背景色で塗り直す。
- 背ビレと付け根の境目の暗い斜めの線が直線的なので、数 px ぼかす。
