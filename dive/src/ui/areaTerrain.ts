/**
 * エリア選択（フィルムのコマ）の地形のシルエット。上の大きな絵（`areaHero.ts` の `AREA_HERO`）と同じ形を使う：
 * 海底・遠景・天井の polygon（% 座標）を、コマの全体（0〜100）に置き直して描く。形を二重に持たないので、ずれない。
 * 名前の文字は白でコマの下端に出るので、暗いシルエットの上に重なっても読める。
 */
import { AREA_HERO } from './areaHero';

const INK = '#020e1a';

/** `polygon(0 55%,25% 48%,…)` を点の列にして、高さ h % の箱（上端 top %）の中の座標を全体の % に直した points 文字列にする */
function toPoints(poly: string, top: number, h: number): string {
  const m = /polygon\((.*)\)/.exec(poly);
  if (!m) return '';
  return m[1].split(',').map(s => {
    const [x, y] = s.trim().split(/\s+/).map(v => parseFloat(v));
    return `${x},${(top + y * h / 100).toFixed(1)}`;
  }).join(' ');
}

export function areaTerrainSvg(id: string): string {
  const a = AREA_HERO[id];
  if (!a) return '';
  const shape = (poly: string, top: number, h: number, op: number): string =>
    `<polygon points="${toPoints(poly, top, h)}" style="fill:${INK};fill-opacity:${op}"/>`;
  let s = '';
  if (a.far) s += shape(a.far.poly, 100 - a.far.h, a.far.h, 0.3);
  s += shape(a.floor.poly, 100 - a.floor.h, a.floor.h, 0.6);
  if (a.ceil) s += shape(a.ceil.poly, 0, a.ceil.h, id === 'cold' ? 0.3 : 0.6);
  return `<svg class="ter" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
}
