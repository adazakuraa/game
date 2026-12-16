// 比較用のスイッチ：URL の ?off=taper,fringe のように書くと、その改良を切った「前の版」で表示する。
// 改悪の可能性がある変更は、ここに名前を足して、実機で前後を比べられるようにする。
export const OFF = new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean));
