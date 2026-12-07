/** ホームの「大きな一枚」に浮かべる生き物のシルエット（エリアごとに 2〜4 個）。色は CSS の color。 */
export const SIL: Record<string, { vb: string; body: string }> = {
  fish: { vb: '0 0 50 30', body: '<path d="M2 15C10 5 24 4 34 12L48 4L44 15L48 26L34 18C24 26 10 25 2 15Z"/>' },
  shark: { vb: '0 0 74 32', body: '<path d="M0 20C14 10 30 10 52 15L66 2L61 17L73 30L56 24C38 30 14 28 0 20Z"/><path d="M30 12L38 0L42 13Z"/>' },
  ray: { vb: '0 0 74 42', body: '<path d="M37 4C42 14 58 14 74 12C66 22 54 24 42 24L37 40L32 24C20 24 8 22 0 12C16 14 32 14 37 4Z"/>' },
  turtle: { vb: '0 0 58 32', body: '<ellipse cx="28" cy="15" rx="16" ry="9"/><path d="M42 12L56 8L50 17ZM18 21L6 29L24 25ZM36 21L42 31L30 25ZM14 11L4 9L12 16Z"/>' },
  whale: { vb: '0 0 82 34', body: '<path d="M2 22C10 7 42 5 64 15L80 6L77 19L81 31L62 24C42 32 12 32 2 22Z"/>' },
  jelly: { vb: '0 0 40 40', body: '<path d="M5 18C5 2 35 2 35 18Z"/><path d="M10 18L8 36M17 18L18 38M24 18L22 34M31 18L33 37" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
  crab: { vb: '0 0 42 32', body: '<ellipse cx="21" cy="16" rx="10" ry="6"/><path d="M8 8L14 14M34 8L28 14M6 24L13 19M36 24L29 19M10 30L15 21M32 30L27 21" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="7" r="3.5"/><circle cx="35" cy="7" r="3.5"/>' },
  seahorse: { vb: '0 0 32 38', body: '<path d="M20 3C28 3 30 10 24 14C28 20 26 28 18 32C12 36 6 30 12 28C18 26 16 20 14 16C10 10 14 3 20 3ZM12 6L2 8L12 10Z"/>' },
  squid: { vb: '0 0 48 46', body: '<path d="M24 2C32 8 32 22 28 28L20 28C16 22 16 8 24 2Z"/><path d="M18 28L14 42M22 28L21 44M26 28L27 44M30 28L34 42" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
};
/** エリアごとの顔ぶれ（先頭から 2〜4 個） */
export const AREA_SIL: Record<string, string[]> = {
  lagoon: ['seahorse', 'crab', 'fish'], reef: ['fish', 'turtle', 'fish', 'fish'], rocky: ['crab', 'squid', 'fish'],
  dropoff: ['shark', 'ray', 'fish'], cold: ['whale', 'jelly', 'fish'], ruins: ['ray', 'fish', 'shark'],
  bluehole: ['shark', 'ray', 'fish', 'fish'], cave: ['jelly', 'crab'], kelp: ['seahorse', 'fish', 'fish', 'jelly'],
  estuary: ['crab', 'fish', 'fish'], river: ['fish', 'fish', 'fish'], deep: ['jelly', 'squid', 'fish'],
};
const SPOTS = [
  { x: 16, y: 24, w: 30 }, { x: 56, y: 38, w: 22 }, { x: 30, y: 58, w: 17 }, { x: 70, y: 16, w: 14 },
];
export function silhouetteHtml(areaId: string): string {
  const list = AREA_SIL[areaId] ?? ['fish', 'fish'];
  return list.map((k, i) => {
    const s = SIL[k], p = SPOTS[i];
    return `<svg class="hh-sil" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;animation-delay:${-i * 1.7}s" viewBox="${s.vb}" aria-hidden="true">${s.body}</svg>`;
  }).join('');
}
