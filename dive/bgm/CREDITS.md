# BGM の楽器の音源の出典

`bgm/samples/` の mp3 は **FluidR3_GM**（Frank Wen 作のサウンドフォント）を、gleitz/midi-js-soundfonts（https://github.com/gleitz/midi-js-soundfonts）が楽器ごとの mp3 にしたものから、使う音程だけ取り出したもの。

- ライセンス：Creative Commons Attribution 3.0（https://creativecommons.org/licenses/by/3.0/us/）。ゲームへの利用（商用を含む）は可、**クレジットの表示が必要**（この文書と、`dive/README.md` に記載）。
- 使っている楽器：steel_drums / acoustic_guitar_nylon / acoustic_guitar_steel / kalimba / pad_2_warm / acoustic_bass / electric_bass_finger / electric_piano_1 / vibraphone / taiko_drum / woodblock、潜水中の曲用に marimba / orchestral_harp / pan_flute / fretless_bass / electric_piano_2 / shakuhachi / koto / music_box / celesta / acoustic_grand_piano / tubular_bells / pad_7_halo / pad_8_sweep / pad_4_choir / accordion / ocarina（合計 約 6MB。曲ごとに使う楽器だけ読み込む）
- 曲の作り（旋律・伴奏・合成音の部分）は `src/core/bgm.ts`（潜水中の曲は `src/core/bgmDive.ts`）。曲は Web Audio で 1 小節ずつ組み立てている。
- 楽器を足すときは、同じサウンドフォントから取り出して `bgm/samples/<楽器>/<MIDI 番号>.mp3`（4 半音おき）に置き、`src/core/bgm.ts` の `MANIFEST` に音程を書く。
