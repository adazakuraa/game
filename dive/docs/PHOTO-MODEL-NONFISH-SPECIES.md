# 魚以外の写真風 GLB：ゲーム側の種の一覧（2026-12-13）

目録（`photoManifest.gen.ts`）に載っている種のうち、`def.kind` が `fish` 以外のもの。工場側の数（161 種）とのすり合わせ用。
合計 **147 種**（ゲーム側の数え方：`kind` が `fish` 以外）。

- `kind: 'fish'` の種（サメ・哺乳類・ペンギン・ウミヘビ・ハナタツ類など）は、魚の経路で動くので数えない。ただし、吻端の無いハナタツ（`hanatatsu`）・タツノオトシゴ類は `fish` 扱いの魚だが、工場側では「魚以外」に数えている可能性がある。
- 差（161−148＝13）の候補：`fish` 扱いの `hanatatsu`・`tatsunootoshigo`（2）、サメ・ギンザメ類・ウミヘビ・ペンギンなど工場が B/C 類と数えた種。**工場の一覧を `id` で突き合わせてほしい**（このファイルにない id・このファイルだけにある id を教えてほしい）。

| kind | 種数 | id |
| --- | --- | --- |
| (図鑑なし) | 1 | anboina |
| dumbo | 2 | dumbo, koumoridako |
| inv | 60 | akahitode, akashimashirahige, akaumi, ammonite, aohitode, bafununi, baikanamako, botanebi, dobugai, futabasuzukiryu, gangaze, hikaribo, himeshako, hokkokuakaebi, honekuihanamushi, horagai, hoshidakara, ibarakanzashi, isoginchakumoebi, itomakihitode, janome, jyuzuberi, kakurekumanomiebi, keyari, kihitode, kitamurasakiuni, komonyadokari, kotobukiebi, kumohitode, kuroawabi, kuronamako, kushikurage, magaki, mahitode, manamako, manjuhitode, monhanashako, murasakiuni, nisekuronamako, onihitode, ooguchiboya, ooikari, oosanshouuo, otohimeebi, oumugai, paipuuni, rappauni, sarasaebi, sazae, shiomaneki, shirouri, teppouebi, tezurumozuru, togemomiji, torafu, umishida, umiusagi, umiyuri, yamatoshijimi, yatsudehitode |
| isopod | 17 | gazami, goemonkoshiori, ishigani, isopod, karappa, kegani, kurenai, mokuzugani, mukadeebi, nokogirigazami, sangogani, sanyouchu, sawagani, semiebi, takaashigani, tarabagani, yahazu |
| jelly | 15 | akakurage, aominoumiushi, atolla, clione, ginkakurage, habukurage, hanagasa, katsuonoeboshi, katsuonokanmuri, moonjelly, owankurage, sakasakurage, takokurage, umihotaru, yureikurage |
| lobster | 9 | calspinylobster, goshikiebi, lobster, minamitenagaebi, mizuhikigani, nishikiebi, odorikakureebi, uchiwaebi, zouriebi |
| none | 1 | tubeworm |
| nudi | 22 | amefurashi, aoumiushi2, fujitaumiushi, hanagasaumiushi, kiiroumiushi, koiboumiushi, komonumiushi, kurosujiryugu, kurumi, mizoreumiushi, mukademino, mushiumiushi, nishikiumiushi, otomeumiushi, sakuraumiushi, sarasaumiushi, senjunamako, shiroumiushi, tsunozaya, udefuritsuno, umiushi-ao2, zougeiro |
| octopus | 5 | hyoumondako, mimicoctopus, mizudako, octopus, wamondako |
| ray | 4 | madaraei, magarei, shinonomesakatazame, stingray |
| squid | 7 | aoriika, giantsquid, hanaika, himeika, hotaruika, kouika, sodeika |
| turtle | 4 | akaumigame, osagame, taimai, turtle |
