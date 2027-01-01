// 川と河口のつなぎ目の断面（両方のエリアが同じ形を使う）。dx＝流路の中心からの横の距離、widen＝川幅の倍率
export const MOUTH_HALF = 17;
export const MOUTH_DEPTH = 3.4;
export function mouthBed(dx: number, widen = 1): number {
  const w = MOUTH_HALF * widen, q = Math.abs(dx) / w;
  if (q < 1) return -MOUTH_DEPTH * Math.pow(1 - q * q, 0.55);
  const t = Math.min(1, (Math.abs(dx) - w) / 2.5);
  return 1.5 * t * t * (3 - 2 * t);
}
