// 実験の切替：URL に ?labwater=1 を付けると、lab の水の描画（後処理の霧・光の筋・ボケ・エリアごとの水の色）で潜る。
// 既定は従来の描画（PR-1 の段階では見た目を変えない）。ゲーム側の読み込み時に 1 度だけ決める。
// ?labareas=...（lab のエリアを組み込む）は lab の材質を使うので、lab の水の描画を伴う。
export const LABWATER: boolean = typeof location !== 'undefined' && (/[?&]labwater=1(&|$)/.test(location.search) || /[?&]labareas=[^&]/.test(location.search));
