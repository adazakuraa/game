// 実験の切替：URL に ?labwater=1 を付けると、lab の水の描画（後処理の霧・光の筋・ボケ・エリアごとの水の色）で潜る。
// 既定は従来の描画（PR-1 の段階では見た目を変えない）。ゲーム側の読み込み時に 1 度だけ決める。
// ?labareas=...（lab のエリアを組み込む）は lab の材質を使うので、lab の水の描画を伴う。
// 2026-12-23（本人決定）：既定で有効。従来の描画・世界に戻すときは ?labareas=0（と ?labwater=0）。
const q = typeof location !== 'undefined' ? location.search : '';
export const LABAREAS_OFF: boolean = /[?&]labareas=0(&|$)/.test(q);
export const LABWATER: boolean = !LABAREAS_OFF || /[?&]labwater=1(&|$)/.test(q); // lab のエリアを組み込む間は常に有効（lab の材質が要る）
