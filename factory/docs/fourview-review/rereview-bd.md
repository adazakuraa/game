# 正投影イラストの再レビュー rereview-bd（1種）

- 素材: `code-rereview-bd.zip`（修正前・修正版の組と manifest.json）。原寸の切り出し、差分画像、明るさを持ち上げた拡大で比べた。「旧版」は今回の zip の修正前の画像を指す。
- 基準: [rereview-ax.md](rereview-ax.md) の指摘（和名・学名もここから引いた）。指摘が解消し、旧版より悪化していなければ合格。
- 実物写真: iNaturalist のオープンライセンス観察写真を、撮影者が重ならないように17枚ダウンロードして目視した。写真はリポジトリに入れず、観察ページのリンクを載せる。「写真N」は今回の通し番号。
- 写真の情報源は iNaturalist だけで、文献での裏付けはしていない。位置は画像上の目測（原寸 2288×1088 px）。

## 写真が少なく判定が弱い点

漂着・水揚げなどの陸上の写真だけで、水中写真は無い。死後の色の変化があるので、生きている時の色の判定は弱い。下の加工跡の指摘は画像だけで判断できる。

## 一覧

| No. | ID | 和名 | 判定 | 旧版より悪化した点 |
| --- | --- | --- | --- | --- |
| 01 | kusabifugu | クサビフグ | **要修正** | **あり**（背ビレの付け根の前後の背景に、ぼけた黒い影が出た） |

## 01 kusabifugu（クサビフグ / *Ranzania laevis*）

**判定: 要修正**。前回の主な指摘はほぼ直ったが、背ビレの周りの背景に新しい影が付いた。

- 主に比較した写真: [1](https://www.inaturalist.org/observations/25146911)、[2](https://www.inaturalist.org/observations/1472850)、[6](https://www.inaturalist.org/observations/342385320)、[8](https://www.inaturalist.org/observations/236052638)
- ほかに目を通した写真: [3](https://www.inaturalist.org/observations/66719632)、[4](https://www.inaturalist.org/observations/161765551)、[5](https://www.inaturalist.org/observations/362247682)、[7](https://www.inaturalist.org/observations/187858499)、[9](https://www.inaturalist.org/observations/7801860)、[10](https://www.inaturalist.org/observations/106235559)、[11](https://www.inaturalist.org/observations/10829139)、[12](https://www.inaturalist.org/observations/218283489)、[13](https://www.inaturalist.org/observations/202586896)、[14](https://www.inaturalist.org/observations/265070969)、[15](https://www.inaturalist.org/observations/73633271)、[16](https://www.inaturalist.org/observations/10839949)、[17](https://www.inaturalist.org/observations/420249729)

### 解消した点

- 尾の後ろ上部の灰色の穴は埋まり、後ろ縁の点の列も上まで黒く戻った。
- 背の縁の内側の灰色の粒は、背ビレより前の大部分と後ろの付け根で消えた。
- 背ビレの付け根の白灰色の三角は暗くなり、軟条は残っている。紺の帯は戻っていない。
- 頭の上縁の段と欠けは、吻の上を除いて滑らかな曲線になった。写真1・2・6の輪郭に近い。

### 残っている指摘・悪化した点

1. **背ビレの周りの背景の影（悪化・最も目立つ）**: 前側は x 1550〜1640、y 200〜265、後ろ側は x 1740〜1795、y 255〜305。背景（明るさ約52）が約37〜44まで暗くなり、ぼけた黒いにじみとして等倍の全体表示でも見える。旧版には無い。ぼかしや明るさ合わせが魚の外まで掛かったものと見える。
2. **背ビレの前の付け根の灰色の粒（少し残る）**: x 1575〜1640、y 255〜285。数は減ったが、暗い前縁の中に点々が残る。
3. **吻の上の小さな欠け（小）**: x 330〜350、y 488〜495 付近に、左へ尖った細い突起と切れ込みがある。

### 修正点

1. 背ビレの付け根の加工は魚のマスクの内側だけに適用し、マスクの外の画素は元の背景色（約 51,53,54）に戻す。
2. x 1575〜1640、y 255〜285 の灰色の粒を、周りの暗い色で埋める。
3. 吻の上の突起と切れ込みを、頭の上縁の曲線につなげてならす。

### 任意（合否に含めない）

- 背ビレと付け根の境目の暗い斜めの線が直線的なので、数 px ぼかす。
- 吻先の左の薄い点を消す（前回の横線は薄くなり、ほぼ気にならない）。
