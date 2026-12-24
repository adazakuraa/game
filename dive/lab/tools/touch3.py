#!/usr/bin/env python3
"""コメントの無かった種の見直し（2026-12-24 の依頼）。touch2.py まで掛け終わった板に 1 回だけ掛ける（json の touch3 で二度掛けを防ぐ）。
使い方: touch3.py <板のフォルダ> <出力> [id,...]"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from touch import Plate, G, lum, ss

S = {}
def sp(*ids):
    def w(f):
        for i in ids: S[i] = f
        return f
    return w

class Plate3(Plate):
    def ctcb(s): x = s.xx.astype(int); return s.ct[x], s.cb[x]
    def __init__(s, d, i):
        s.id = i; s.j = json.load(open(f'{d}/{i}.json')); a = np.array(Image.open(f'{d}/{i}.webp').convert('RGBA')).astype(np.float32)
        assert not s.j.get('touch3'), i + ' はもう掛けてある'
        p = s.p = s.j['plate']; s.w, s.h = w, h = p['w'], p['h']; s.b, s.f, s.q = a[:h].copy(), a[h:2 * h].copy(), a[2 * h:].copy()
        s.k = (p['left'] - p['right']) / w; s.yy, s.xx = np.mgrid[0:h, 0:w].astype(np.float32); s.line()
    def save(s, d):
        s.bounds(); s.j['touch3'] = 1; s.p['ph'] = len(s.q)
        Image.fromarray(np.concatenate([s.b, s.f, s.q]).clip(0, 255).astype(np.uint8)).save(f'{d}/{s.id}.webp', quality=90, method=4, exact=True)
        json.dump(s.j, open(f'{d}/{s.id}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    def thicken(s, m, r, col=None, mix=0.):
        """型 m の中の細い条を太らせる（1 画素より細い条は、遠目には点々になって消える）。col へ mix だけ寄せる"""
        on = (s.f[..., 3] > 100) & (m > .5)
        _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True)
        grow = ndimage.binary_dilation(on, iterations=r) & (m > .5)
        c = s.f[iy, ix, :3]
        if col is not None: c = c * (1 - mix) + np.array(col, np.float32) * mix
        s.f[..., :3] = np.where(grow[..., None], c, s.f[..., :3]); s.f[..., 3] = np.where(grow, 255, s.f[..., 3])
    def blade(s, P, col, op=.75):
        """櫂のような肉質のひれ（多角形 P。付け根は P の最初と最後の点のあいだ）"""
        C = s.curve(P, 40); m = s.poly([tuple(q) for q in C], .8)
        cx, cy = (P[0][0] + P[-1][0]) / 2, (P[0][1] + P[-1][1]) / 2
        ray = .5 + .5 * np.cos(np.arctan2(s.yy - cy, s.xx - cx) * 60); tex = .9 + .16 * ray + np.clip((lum(s.b) - G(lum(s.b), 6)) / 200, -.08, .08)
        c = np.array(col, np.float32) * tex[..., None]
        on = m > .15; s.f[..., :3] = np.where(on[..., None], c, s.f[..., :3]); s.f[..., 3] = np.where(on, 140 + 115 * op, s.f[..., 3])

# ================= 種ごと =================
@sp('higedai', 'ishigakidai', 'knifejaw', 'suzuki')
def _(s):  # 胸びれが黒く塗りつぶされて穴に見える → 透ける胸びれに
    s.pect(col=(176, 172, 160), op=.14, ray=.2)
@sp('redtailblackshark')
def _(s):
    s.pect(col=(70, 72, 80), op=.3, ray=.18)
    # ひれの段に残った胸びれの輪郭（離れた黒い弧）を消す
    s.f[(s.poly([(226, 320), (392, 320), (392, 440), (226, 440)]) > .5) & (s.yy > s.ctcb()[1] + 1), 3] = 0
@sp('itohikiaji-juv')
def _(s):  # 糸状の条：黒く細い線 → 少し太い銀白の糸
    ct, cb = s.ctcb(); m = ((s.yy < ct - 6) | (s.yy > cb + 6) | (s.xx > 250)).astype(np.float32)
    s.thicken(m, 1, (196, 204, 208), .8)
@sp('oarfish')
def _(s):  # 腹びれの糸が点々に見える → 糸を太らせて、つながった 1 本に
    ct, cb = s.ctcb(); s.thicken(((s.yy > cb + 3) & (s.xx < 330)).astype(np.float32), 2, (226, 120, 128), .35)
@sp('ryuuguuberaginpo')
def _(s):  # 胸びれが白い大きな円盤に見える → 小さく透けさせる
    s.pect(k=.8, col=(214, 214, 200), op=.12, ray=.2)
    q = s.j['pect']
    for a in ('y0', 'y1', 'hy'): q[a] += .007  # 体の下に離れないように上げる
@sp('lungfish')
def _(s):  # オーストラリアハイギョの胸びれ・腹びれは、糸ではなく櫂のような肉質のひれ
    cb = s.ctcb()[1]; s.f[(s.yy > cb + 2) & (s.f[..., 3] > 0), 3] = 0
    col = np.median(s.b[..., :3][(s.b[..., 3] > 200) & (s.yy > s.ctcb()[0] + 40) & (s.xx < 700)], 0) * .9
    s.blade([(172, 112), (196, 150), (236, 188), (300, 212), (270, 170), (236, 128), (214, 106)], col)
    s.blade([(598, 118), (622, 156), (660, 190), (722, 210), (694, 170), (662, 132), (640, 112)], col)
@sp('houbou')
def _(s):  # 胸びれ（翼）の付け根が体の下縁より下にあって離れて見える → 付け根を体へ上げる。第 1 背びれの後ろの黒い四角も消す
    q = s.j['pect']
    for a in ('y0', 'y1', 'hy'): q[a] += .021
    reg = s.poly([(268, 82), (306, 82), (306, 152), (268, 152)]) > .5
    for a in (s.f, s.b):
        dark = reg & (lum(a) < 70) & (s.yy < s.ctcb()[0] - 1); a[dark, 3] = 0

if __name__ == '__main__':
    d, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    for i in (sys.argv[3].split(',') if len(sys.argv) > 3 else S):
        s = Plate3(d, i); S[i](s); s.save(out); print(i)
