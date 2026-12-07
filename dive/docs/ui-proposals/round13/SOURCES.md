# 第 13 案で参考にしたスキル（SKILL.md）

ネットで公開されているゲーム UI のスキルを読み、このゲームに合う原則だけを使った（中身はそのまま取り込んでいない）。

| スキル | 出どころ | 使った考え方 |
| --- | --- | --- |
| threejs-game-ui-designer（`references/ui-patterns.md` を含む） | github.com/majidmanzarpour/threejs-game-skills | 管理画面の箱をやめ、ゲームの世界の物で見せる／情報の順位（状態→目的→お知らせ→飾り）／幅の変わらない数字／44px の押す所 |
| game-ui-frontend | github.com/openai/plugins | 画面の真ん中と下の真ん中を空ける／常時の HUD は小さく／動きは状態の変化・ごほうび・危険・はじめての時だけ |
| game-ui-design（`references/patterns.md`・`sharp_edges.md`） | github.com/omer-metin/skills-for-antigravity | 今いらない情報は隠す（Contextual HUD Visibility）／少しずつ見せる（Progressive Disclosure）／色だけで区別しない |
| mobile-games | github.com/sickn33/antigravity-awesome-skills | 大きな押す所、押したら見た目が変わる、向きと安全域 |
| ux-design | github.com/Donchitos/Claude-Code-Game-Studios | 画面ごとに目的・状態・操作を書き出す進め方 |
