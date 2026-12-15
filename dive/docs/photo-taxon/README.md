# 魚の写真 分類順一覧（真横のみ）（2026-12-15）

ゲームに実装されている魚 533 種（ペンギン・ウミヘビ・海生哺乳類は除く）の真横の写真を、目 → 科 → 属 → 種の分類順に並べたアーティファクト（https://claude.ai/artifact/N8DZXSxTcJwNHayj6q7fcS ）。

- 写真は `docs/photo-audit/photos/<id>-side.jpg`（12/14 の撮影、build `135440d`）を使い回し、**その後に見た目が変わった 143 種だけ撮り直した**。撮り直しの基準：①目録 `photoManifest.gen.ts` のモデルの版（`v`）が `135440d` から変わった 129 種、②`PHOTO_NO_EYE`・`PHOTO_PECT_FLAT`・トビウオの羽根を畳む表示・マゴチの向き・チンアナゴの曲げの対象 14 種。
- 写真風モデルを持たない（手続き生成の体の）33 種は今回初めて撮った（ページ上は「手続き生成」の印）。
- 分類は GBIF の科（`genus-family.json`）に、`taxonomy.py` の並び（目・科の和名と順序）を当てた。スズキ目の科の順は手で決めた。
- 組み立て：`python3 scripts/build-taxon-gallery.py --species=<json> --out=<dir> --new=<撮り直しの dir> [--new=...] --proc-ids=<id,...>`。種の一覧 JSON は `species.ts` の `SPECIES` から id・name・sci・kind を書き出したもの。撮り直しは `node scripts/audit-photo-shots.cjs --views=side --min=0.15 --k=1.3 --only=<id,...>`、手続き生成の種は `--proc` を付ける。
