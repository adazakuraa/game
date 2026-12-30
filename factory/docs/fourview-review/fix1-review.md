# 正投影イラストの再レビュー fix1（batch-01 で要修正だった12種）

- 素材: `code-fix1.zip`（修正前・修正版の組と manifest.json）。画像は全て開いて確認した。
- 比較の基準: [batch-01.md](batch-01.md) の修正点と、今回取り直した実物写真。
- 実物写真: iNaturalist の研究用グレードの観察から、種ごとにオープンライセンス（CC）の写真を12枚（投稿者は全て別）取得して目視した。写真はリポジトリに入れず、判断に使った観察ページのリンクを載せる。
- **情報源は iNaturalist だけ**。Wikimedia Commons は回数制限（HTTP 429）、GBIF の他のデータセットの画像ホストはこの環境のネットワーク設定で接続できず、別系統の写真や図鑑とは照合していない。
- 比率の指摘は画像上の目測・画素の簡易計測で、目安。

## 素材についての注意

- manifest の `new` は `<id>-fix1.webp` だが、zip 内の実ファイル名は `NN-<id>-new.webp`。側面図の `side_new` は実ファイル名と一致する。
- 修正版の解像度が修正前と違うものがある（2048×2048 → 1600×1600 が多い。hanabirautsubo は 2320×1088、hoshigonbe とマダラエイ側面は 1920×1280）。テクスチャに使う場合は確認が必要。

## 01 madaraei（マダラエイ / *Taeniurops meyeni*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/140468624)、[2](https://www.inaturalist.org/observations/241087523)、[3](https://www.inaturalist.org/observations/349732141)、[4](https://www.inaturalist.org/observations/266911651)
- 解消した点:
  - 目の周りのピンク斑が消えた。
  - 尾の先が黒く細くなった。
  - 側面図の体がかなり薄くなった（全長に対する厚みが約0.26 → 0.13）。本人コメント「膨らみすぎ／体高が高すぎる」は解消と見る。
- 悪化した点: なし（側面図の尾の下の黒い膜は、この種の尾の下側のヒレと見てよい）。
- 残っている修正点:
  1. **尾がほぼ伸びていない**。円盤の後端から出ている長さは円盤の長さの約6割で、修正前と同じ程度。実物（写真1・2）は円盤と同じか、それ以上。側面図の尾も同様に伸ばす。
  2. 毒棘が、尾の縁の「ぎざぎざの櫛」に見える。付け根寄りから後ろへ伸び、尾に沿う1本の細い針にする。
  3. 側面図には毒棘が無い。上面図と揃える。

## 02 hanahige（ハナヒゲウツボ / *Rhinomuraena quaesita*）

**判定: 要修正（大）**

- 比較した写真: [1](https://www.inaturalist.org/observations/135349661)、[2](https://www.inaturalist.org/observations/9926533)、[3](https://www.inaturalist.org/observations/32460005)、[4](https://www.inaturalist.org/observations/256388171)
- 解消した点:
  - 下あご先端のひげが付いた。
  - 吻が前に少し伸びた。
  - 胴が細くなった（全長に対する太さが修正前の約8割）。
  - 胸ビレが付いた。
- 悪化した点:
  - 胸ビレが大きすぎ、頭から離れた丸い扇に見える。写真3の胸ビレは小さな黄色い点のよう。
- 残っている修正点:
  1. **鼻の葉状の飾りが、まだ上あごの先端より後ろから立っている**。先端には別の棒が前に突き出ている。実物（写真1・4）は、細く伸びた上あごの一番先に飾りが付く。前の棒をなくし、その位置に飾りを移す。本人コメント「鼻は上の口の完全に先端に」は未解消。
  2. 胴をさらに細くする（目標の6〜7割に届いていない）。
  3. 黄色い背ビレの始まりが修正前とほぼ同じ位置。目の少し後ろまで前に出す。
  4. 胸ビレを今の半分以下にする。

## 03 hanabirautsubo（ハナビラウツボ / *Gymnothorax meleagris*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/302944400)、[2](https://www.inaturalist.org/observations/119350400)、[3](https://www.inaturalist.org/observations/102294404)、[4](https://www.inaturalist.org/observations/171184112)
- 解消した点:
  - 胴が細長くなった（全長が体高の約6倍 → 約10倍）。指摘の目安に収まる。
  - 口の白さは抑えられたまま。
- 悪化した点:
  - 尾の先の白い縁がほとんど消え、尖った先になった。同定の手がかりなので戻す。
  - 白点が小さく黄色っぽくなった。実物は白くはっきりした点。
- 残っている修正点:
  1. 尾の先を少し丸め、白い縁をはっきり入れる。
  2. 白点を修正前の大きさ（胴の太さに対する比）と白さに寄せる。

## 04 ittoudai（ウケグチイットウダイ / *Neoniphon sammara*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/415404449)、[2](https://www.inaturalist.org/observations/138861153)、[3](https://www.inaturalist.org/observations/37602182)
- 解消した点:
  - 第1背ビレが倒れ、棘の先が低く並ぶ形になった。
  - 腹ビレが腹に沿って後ろ向きに畳まれた。
- 悪化した点: なし。
- 残っている修正点: なし（任意: 第1背ビレ前部の黒斑が小さくなったので、もう少し見せてもよい）。

## 05 musujikoshoudai（ムスジコショウダイ / *Plectorhinchus vittatus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/255823061)、[2](https://www.inaturalist.org/observations/237840196)、[3](https://www.inaturalist.org/observations/341651277)
- 解消した点: 腹ビレが腹に沿って畳まれた（黄色い細い筋として見える）。
- 悪化した点: なし。
- 残っている修正点: なし。batch-01 の任意項目（体高と腹側の黒じま）は変わっていない。

## 06 lionfish（ハナミノカサゴ / *Pterois volitans*）

**判定: 要修正（中）**

- 比較した写真: [1](https://www.inaturalist.org/observations/334595625)、[2](https://www.inaturalist.org/observations/8899736)、[3](https://www.inaturalist.org/observations/62505811)、[4](https://www.inaturalist.org/observations/24923359)
- 解消した点:
  - 赤橙とピンクが抑えられ、えび茶と白に近づいた。
  - 胸ビレの条の先が膜から少し離れた。
- 悪化した点:
  - **口の下と頬の皮弁がほとんど消えた**（修正前は房状の皮弁がはっきりあった。写真2にも大きな皮弁がある）。
  - 胸ビレ下側の条の先が、短い鉤が並んだ櫛のような形になった。
- 残っている修正点:
  1. 口の下と頬の皮弁を修正前の大きさで戻す（色は今の落ち着いた色に合わせる）。
  2. 胸ビレの条をもっと長くする。上側の条は尾の付け根あたりまで、細い帯模様の条として放射状に伸ばす。下側の鉤状の先は、なめらかに伸びる条にする。
  3. 胸ビレの膜の付け根に残るピンク寄りの色を少し抑える（小）。本人の参考画像は素材に無いので、色の一致は本人確認が必要。

## 07 benigonbe（ベニゴンベ / *Neocirrhites armatus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/147042192)、[2](https://www.inaturalist.org/observations/133250268)、[3](https://www.inaturalist.org/observations/388330297)
- 解消した点:
  - 腹ビレが腹に沿って畳まれた。
  - 尻ビレが後ろに流れ、下への張り出しがほぼ無くなった。
- 悪化した点: なし。
- 残っている修正点: なし。

## 08 hoshigonbe（ホシゴンベ / *Paracirrhites forsteri*）

**判定: 要修正（小）**

- 比較した写真: [1](https://www.inaturalist.org/observations/421121066)、[2](https://www.inaturalist.org/observations/14104342)、[3](https://www.inaturalist.org/observations/405411612)、[4](https://www.inaturalist.org/observations/334843547)
- 解消した点:
  - ベラ類のような体つきから、ゴンベの姿になった。
  - 背ビレに切れ込みと棘先の房が付いた。
  - 胸ビレ下部の遊離軟条が付いた。
  - 尻ビレが短くなった。
  - 黒が後ろ上側から尾の付け根へ向かう帯になった。配色は写真3の型に近い。
- 悪化した点:
  - 体が修正前より細長くなった（全長が体高の約3.8倍。写真2は約3倍。目測）。
- 残っている修正点:
  1. 全長を保ったまま体高を2割ほど増やす。特に頭から背の中ほどを厚くする。
  2. （任意）背ビレの棘の部分と軟条の部分の切れ込みを浅くする。今は2枚の背ビレに見える。

## 09 kagamicho（カガミチョウチョウウオ / *Chaetodon argentatus*）

**判定: 要修正（大）**

- 比較した写真: [1](https://www.inaturalist.org/observations/52531406)、[2](https://www.inaturalist.org/observations/319106257)、[3](https://www.inaturalist.org/observations/152383611)
- 解消した点:
  - うなじから胸ビレの付け根へ向かう黒帯が足された。
  - 中央の帯が体の下側で薄れるようになった。
  - 尾の黒帯が中ほどに移り、後ろの縁が淡くなった。
- 悪化した点:
  - **目を通る黒帯が消えた**。実物（写真1・2）には目の帯があり、今回の修正でいちばん大きな誤りになった。batch-01 の指摘は「目の帯とは分けて帯を足す」で、目の帯を残すことが前提。
- 残っている修正点:
  1. 目の帯を戻す（額から目の上部にかかる短めの黒帯。足したうなじの帯とは白地で分ける）。
  2. （小）うなじの帯を少し太くする。写真1では他の帯に近い太さ。
  3. （小）中央の帯の薄い尾を短くし、体の中ほどで終わらせる。

## 10 shichisencho（シチセンチョウチョウウオ / *Chaetodon punctatofasciatus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/148437437)、[2](https://www.inaturalist.org/observations/183181115)、[3](https://www.inaturalist.org/observations/412416804)
- 解消した点:
  - 太い焦げ茶の帯が消え、黒縁の細い黄橙の目の帯になった。
  - うなじに独立した黒斑が付いた。本人コメント「顔周りの模様が違う」は解消と見る。
- 悪化した点: なし。
- 残っている修正点: なし。

## 11 sumitsuki（スミツキトノサマダイ / *Chaetodon plebeius*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/334536403)、[2](https://www.inaturalist.org/observations/318661904)、[3](https://www.inaturalist.org/observations/205787997)
- 解消した点: 背ビレの棘が倒れ、輪郭がなめらかになった。
- 悪化した点: なし。
- 残っている修正点: なし。

## 12 hanagurocho（ハナグロチョウチョウウオ / *Chaetodon ornatissimus*）

**判定: 合格**

- 比較した写真: [1](https://www.inaturalist.org/observations/25260946)、[2](https://www.inaturalist.org/observations/381880098)、[3](https://www.inaturalist.org/observations/201526013)
- 解消した点: 尾の後ろの縁の手前に黒帯が足され、一番外は淡い縁になった。
- 悪化した点: なし。
- 残っている修正点: なし。

## まとめ

| 区分 | 件数 | 種 |
| --- | --- | --- |
| 合格 | 6 | ittoudai、musujikoshoudai、benigonbe、shichisencho、sumitsuki、hanagurocho |
| 要修正 | 6 | hanahige・kagamicho（大）、madaraei・lionfish（中）、hanabirautsubo・hoshigonbe（小） |

- 本人の「畳んで」指定の4種（ittoudai、musujikoshoudai、benigonbe、sumitsuki）は全て解消。
- 修正で別の部分が失われた例がある（kagamicho の目の帯、lionfish の皮弁、hanabirautsubo の尾の白縁）。次の修正では「直す点」と一緒に「残す特徴」も指示に書くと防ぎやすい。
