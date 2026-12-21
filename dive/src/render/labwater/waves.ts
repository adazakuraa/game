// 水面の波。集光模様（caustics.ts）・水面の見た目（surface.ts）・光の筋（post.ts）が同じ波を使う。
// WildTank の考え方：屈折で光を集める波と、水面に見える波を同じ式にすると、底の光の模様と水面の揺れが一致する。
// 集光模様は 1 枚のタイル（TILE m 四方）で繰り返すので、波数は 2π/TILE の整数倍にする（継ぎ目が出ない）。
export const TILE = 9; // m
const G = 9.81;

export type Wave = { kx: number; kz: number; amp: number; omega: number; phase: number };

// (m, n) は波数ベクトル（2π/TILE 単位）。長いうねりから短い波まで、向きをばらばらに
const SPEC: [number, number, number][] = [
  [2, 1, 0.055],
  [-1, 3, 0.04],
  [3, -2, 0.03],
  [-4, -1, 0.022],
  [1, 5, 0.016],
  [5, 3, 0.012],
  [-6, 4, 0.008],
  [7, -5, 0.006],
];

export const WAVES: Wave[] = SPEC.map(([m, n, amp], i) => {
  const kx = (2 * Math.PI / TILE) * m, kz = (2 * Math.PI / TILE) * n;
  const k = Math.hypot(kx, kz);
  // 深い水の分散関係 ω = √(gk)。周期をタイルに合わせる必要はない（時間は連続）
  return { kx, kz, amp, omega: Math.sqrt(G * k) * 0.85, phase: i * 1.7 };
});

/** GLSL の定数（水面・光の筋のシェーダに埋め込む） */
export function wavesGLSL(): string {
  const f = (v: number) => v.toFixed(5);
  const lines = WAVES.map((w, i) => `  { float ph = dot(p, vec2(${f(w.kx)}, ${f(w.kz)})) - t * ${f(w.omega)} + ${f(w.phase)};
    float c = cos(ph) * ${f(w.amp)} * amp; g += vec2(${f(w.kx)}, ${f(w.kz)}) * c; }`).join('\n');
  return `
// 水面の高さの勾配（∂h/∂x, ∂h/∂z）。amp は全体の強さ（荒れ具合）
vec2 waveGrad(vec2 p, float t, float amp) {
  vec2 g = vec2(0.0);
${lines}
  return g;
}`;
}
