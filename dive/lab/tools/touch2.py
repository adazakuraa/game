#!/usr/bin/env python3
"""lab コメント（2026-12-25）の種ごとの手直し。touch.py・pect.py・rim.py まで掛け終わった板に 1 回だけ掛ける（json の touch2 で二度掛けを防ぐ）。
手直し前の形を戻す種は、前の回の直しより前の板（git show a977bba~1:dive/lab/plates/<id>.webp|json）を <元の板のフォルダ> に置く。
使い方: touch2.py <板のフォルダ> <出力> <元の板のフォルダ> [id,...]"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from touch import Plate, G, lum, ss

S = {}
def sp(*ids):
    def w(f):
        for i in ids: S[i] = f
        return f
    return w
ORIG = None

class Plate2(Plate):
    def __init__(s, d, i):
        s.id = i; s.j = json.load(open(f'{d}/{i}.json')); a = np.array(Image.open(f'{d}/{i}.webp').convert('RGBA')).astype(np.float32)
        assert not s.j.get('touch2'), i + ' はもう掛けてある'
        p = s.p = s.j['plate']; s.w, s.h = w, h = p['w'], p['h']; s.b, s.f, s.q = a[:h].copy(), a[h:2 * h].copy(), a[2 * h:].copy()
        s.k = (p['left'] - p['right']) / w; s.yy, s.xx = np.mgrid[0:h, 0:w].astype(np.float32); s.line()
    def save(s, d):
        s.bounds(); s.j['touch2'] = 1; s.p['ph'] = len(s.q)
        Image.fromarray(np.concatenate([s.b, s.f, s.q]).clip(0, 255).astype(np.uint8)).save(f'{d}/{s.id}.webp', quality=90, method=4, exact=True)
        json.dump(s.j, open(f'{d}/{s.id}.json', 'w'), separators=(',', ':'), ensure_ascii=False)

    # ---- 形
    def ctcb(s): x = s.xx.astype(int); return s.ct[x], s.cb[x]
    def outside(s, side=0, x0=0, x1=9999, m=0.):
        """体の輪郭の外にある、ひれの画素。side＝1 上、−1 下、0 両方"""
        ct, cb = s.ctcb(); up, dn = s.yy < ct - m, s.yy > cb + m
        return (up if side > 0 else dn if side < 0 else up | dn) & (s.xx >= x0) & (s.xx <= x1) & (s.f[..., 3] > 100)
    def smooth_edge(s, side, x0, x1, sg=4.):
        """ひれの外周をなめらかにする（ぎざぎざ・ちぎれた所を無くす）"""
        ct, cb = s.ctcb(); reg = ((s.yy < ct + 3) if side > 0 else (s.yy > cb - 3)) & (s.xx >= x0) & (s.xx <= x1)
        al = s.f[..., 3]; on = al > 100; sm = G(on.astype(np.float32), sg) > .5
        _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True)
        add = reg & sm & ~on; s.f[add] = s.f[iy, ix][add]; s.f[reg & ~sm & ((s.yy < ct - 1) | (s.yy > cb + 1)), 3] = 0
    def fold2(s, side, x0, x1, k, lean=.25, R=150, sg=4.):
        s.fold(side, x0, x1, k, lean, R); s.smooth_edge(side, x0, x1, sg)
    def topline(s, P, x0=None, x1=None, side=1):
        """体の輪郭を、点 P を通るなめらかな線に直す（外側に出る所は内側の色で埋め、内側に入る所はひれに残す）"""
        C = s.curve(P, 120); C = C[np.argsort(C[:, 0])]; g = np.arange(s.w); a, b = int(x0 or C[0, 0]), int(x1 or C[-1, 0])
        t = (s.ct if side > 0 else s.cb).copy(); new = np.interp(g, C[:, 0], C[:, 1]); w = ss(g, a, a + 24) * (1 - ss(g, b - 24, b)); old = t.copy(); t = t * (1 - w) + new * w
        grow = (s.xx >= a) & (s.xx <= b) & (((s.yy >= t[s.xx.astype(int)] - 1) & (s.yy <= old[s.xx.astype(int)] + 3)) if side > 0 else ((s.yy <= t[s.xx.astype(int)] + 1) & (s.yy >= old[s.xx.astype(int)] - 3)))
        for a_ in (s.b, s.f):
            hole = grow & (a_[..., 3] < 200)
            if hole.any():
                _, (iy, ix) = ndimage.distance_transform_edt(a_[..., 3] < 230, return_indices=True); a_[hole] = a_[iy, ix][hole]
        if side > 0: s.setline(t=t)
        else: s.setline(b=t)
    def cut_outside(s, side, x0, x1):
        """輪郭の外を消す（ひれの無い所の切れ端）"""
        s.f[s.outside(side, x0, x1, 1), 3] = 0
    def scale_fin(s, src, P, k, at):
        """src（元の板の段）の多角形 P のひれを、付け根 at を中心に k 倍して、ひれの段に貼る（形は変えない）"""
        m = s.poly(P) > .5; X = at[0] + (s.xx - at[0]) / k; Y = at[1] + (s.yy - at[1]) / k
        v = np.stack([ndimage.map_coordinates(src[..., c], [Y, X], order=1) for c in range(4)], -1)
        mv = ndimage.map_coordinates(m.astype(np.float32), [Y, X], order=1) > .5
        ct, cb = s.ctcb(); old = m & ((s.yy > cb + 1) | (s.yy < ct - 1)); s.f[old, 3] = 0
        put = mv & (v[..., 3] > 100) & ((s.yy > cb - 3) | (s.yy < ct + 3)); s.f[put] = v[put]

    # ---- 色と透け
    def mix(s, m, col, tex=1., rows='bf'): s.paint(np.clip(m, 0, 1).astype(np.float32), col, tex, rows)
    def alpha(s, m, op):
        """ひれの段の透け（op＝不透明度 0〜1）。m＝型（0〜1）"""
        a = s.f[..., 3]; on = (a > 100) & (m > 0); v = 140 + 115 * op; s.f[..., 3] = np.where(on, a * (1 - m) + v * m, a)
    def clearfin(s, m, col=(215, 222, 225), op=.1, k=.8, ray=.25):
        """模様の無い、透けるひれにする。条のすじ（元の明暗）は薄く残す"""
        m = np.clip(m.astype(np.float32), 0, 1); L = lum(s.f); r = np.clip((L - G(L, 5)) / 40, -1, 1)
        c = np.array(col, np.float32) * (1 + ray * r)[..., None]; s.f[..., :3] = s.f[..., :3] * (1 - m[..., None] * k) + c * m[..., None] * k
        s.alpha(m, op)
    def opaque(s, m): s.f[(m > 0) & (s.f[..., 3] > 100), 3] = 255
    def seam(s, side, x0, x1, w=16, sg=7.):
        """ひれと体の境目の、色と明るさの段をならす（輪郭の上下 w 画素だけ、縦にぼかす）"""
        ct, cb = s.ctcb(); line = ct if side > 0 else cb
        m = np.clip(1 - np.abs(s.yy - line) / w, 0, 1) * ss(s.xx, x0 - 12, x0 + 12) * (1 - ss(s.xx, x1 - 12, x1 + 12))
        for a in (s.f, s.b):
            on = (a[..., 3] > 100).astype(np.float32); W = ndimage.gaussian_filter(on, (sg, 1.2)); v = np.stack([ndimage.gaussian_filter(a[..., c] * on, (sg, 1.2)) for c in range(3)], -1) / np.maximum(W, 1e-3)[..., None]
            k = (np.clip(m * 1.4, 0, 1) * on)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + v * k
        al = s.f[..., 3]; s.f[..., 3] = np.where((al > 100) & (m > 0), al + (255 - al) * np.clip(m * 1.5, 0, 1), al)
    def pectclear(s, op=.04, col=(215, 222, 225), k=None): s.pect(k=k, col=col, op=op, ray=.14)

# ================= 種ごと =================
@sp('yukatahata')
def _(s):
    s.pect(k=.68); s.fold2(-1, 325, 470, .42, .7, 30, 3)
@sp('nunosarashi')
def _(s):
    fin = s.outside(0, 0, 9999, -1) | ((s.xx > 815) & (s.f[..., 3] > 100))
    ct, cb = s.ctcb(); d = np.maximum(ct - s.yy, s.yy - cb); d = np.where(s.xx > 815, s.xx - 815, d); m = G(fin.astype(np.float32), .8)
    root = 1 - ss(d, 3, 14)
    s.f[..., :3] = np.where((m > .3)[..., None], np.array((205, 212, 216), np.float32) * (1 - root[..., None]) + np.array((14, 12, 12)) * root[..., None], s.f[..., :3])
    s.alpha(m * (1 - root), .06); s.opaque(m * (root > .8))
    for r in 'bf':  # 体の黄色い筋を白っぽく
        a = getattr(s, r); y = ss(a[..., 0] - a[..., 2], 45, 110) * ss(a[..., 1], 70, 140) * (~(fin if r == 'f' else np.zeros_like(fin)))
        a[..., :3] = a[..., :3] * (1 - y[..., None] * .75) + np.array((246, 243, 214)) * y[..., None] * .75
    s.pect(col=(200, 208, 212), op=.04, ray=.14); s.j['nofill'] = 1
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; root = 1 - ss(np.arange(q[2]), q[2] * .08, q[2] * .22); a[..., :3] *= (1 - .92 * root)[None, :, None]; a[..., 3] = np.where(a[..., 3] > 100, a[..., 3] + (255 - a[..., 3]) * root[None, :], a[..., 3])
@sp('akaei2')
def _(s):  # 腹びれ：元の形のまま、大きさだけ小さく
    o = ORIG['akaei2']; P = [(258, 332), (300, 328), (405, 332), (425, 360), (425, 500), (380, 500), (300, 400)]
    s.f[(s.poly([(255, 336), (440, 336), (432, 360), (430, 500), (300, 500)]) > .5) & (s.yy > s.ctcb()[1] + 1), 3] = 0
    s.scale_fin(o.f, P, .76, (300, 335))
@sp('kinsenishimochi')
def _(s):
    fin = G((s.outside(0, 0, 9999, 2) | ((s.xx > 800) & (s.f[..., 3] > 100))).astype(np.float32), 2)
    a = s.f[..., 3]; s.f[..., 3] = np.where(a > 100, a * (1 - fin) + (140 + (a - 140) * .28) * fin, a); s.pect(op=.3)
@sp('yosujifuedai')
def _(s):
    ct, cb = s.ctcb(); v = (s.yy - ct) / np.maximum(20, cb - ct); body = (s.xx > 60) & (s.xx < 760) & (s.yy > ct - 2) & (s.yy < cb + 2)
    w = ss(v, .62, .86) * body
    for r in 'bf':
        a = getattr(s, r); L = lum(a); c = np.array((232, 234, 236), np.float32) * np.clip(L / (G(L, 8) + 1), .85, 1.12)[..., None]; a[..., :3] = a[..., :3] * (1 - w[..., None] * .82) + c * w[..., None] * .82
    bl = np.maximum.reduce([(s.b[..., 2] > s.b[..., 0] - 10), (s.f[..., 2] > s.f[..., 0] - 10)]) if False else (s.b[..., 2] > s.b[..., 0] - 4)
    reg = s.poly([(150, 190), (200, 140), (270, 108), (335, 106), (338, 128), (300, 140), (262, 160), (230, 178), (190, 196)], 1) > .5
    m = ndimage.binary_dilation(bl & reg, iterations=4) & reg
    s.fill(m, rows='bf', frm=(-46, 22))
@sp('umeiromodoki')
def _(s):  # 黄色は背の側だけ。境目をはっきりさせ、下の青へ滲んだ緑を青へ戻す
    g = np.arange(s.w); line = np.interp(g, [150, 260, 340, 420, 500, 580, 650, 700, 740, 780], [60, 80, 92, 108, 128, 152, 176, 200, 222, 240]); d = s.yy - line[s.xx.astype(int)]
    for r in 'bf':
        a = getattr(s, r); L = lum(a); tex = np.clip(L / (G(L, 7) + 1), .85, 1.15)[..., None]
        yel = ss(a[..., 1] - a[..., 2], -55, 25) * ss(a[..., :3].max(-1) - a[..., :3].min(-1), 40, 90)  # 黄〜緑（白い腹と青は除く）
        blue = np.array((52, 170, 226), np.float32) * tex
        below = ss(d, -5, 5) * yel * ss(s.xx, 200, 240) * (1 - ss(s.xx, 690, 760)) * (1 - ss(d, 70, 110))
        a[..., :3] = a[..., :3] * (1 - below[..., None]) + blue * below[..., None]
        above = (1 - ss(d, -5, 5)) * ss(s.xx, 330, 420) * (1 - ss(s.xx, 690, 740)) * (s.yy > s.ct[s.xx.astype(int)] - 3)
        yc = np.array((196, 176, 20), np.float32) * np.clip(L / (G(L, 7) + 1), .8, 1.2)[..., None]
        a[..., :3] = a[..., :3] * (1 - above[..., None] * .75) + yc * above[..., None] * .75
@sp('indohimeji')
def _(s):
    s.fold2(1, 270, 500, .34, .9, 45, 3); s.fold2(1, 505, 712, .38, .8, 50, 3)
@sp('benigonbe')
def _(s):  # 頭：手直し前の絵に戻し、目の上の房だけを取った、なめらかな額にする
    o = ORIG['benigonbe']; w = 1 - ss(s.xx, 268, 300)
    for r in 'bf':
        a, b = getattr(s, r), getattr(o, r); keep = (w > 0) & (s.yy < 300) & (b[..., 3] > 100); a[..., :3] = np.where(keep[..., None], a[..., :3] * (1 - w[..., None]) + b[..., :3] * w[..., None], a[..., :3]); a[keep & (a[..., 3] < 100), 3] = 255
    P = [(30, 282), (48, 250), (78, 218), (118, 192), (165, 168), (220, 140), (290, 114), (340, 110)]
    s.topline(P, 30, 330); s.f[(s.xx < 290) & (s.yy < s.ct[s.xx.astype(int)] - 1), 3] = 0
    x, y, r = s.eyepx(); ex = s.ell(x, y, r * 1.55, soft=2)
    for r_ in 'bf':
        a, b = getattr(s, r_), getattr(o, r_); a[..., :3] = a[..., :3] * (1 - ex[..., None]) + b[..., :3] * ex[..., None]
@sp('oofueyakkodai')
def _(s):
    s.fold2(1, 390, 850, .5, .35, 130, 4); s.fold2(-1, 590, 852, .55, .3, 110, 4)
@sp('fueyakko')
def _(s):
    s.fold2(1, 405, 915, .5, .35, 130, 4); s.fold2(-1, 595, 915, .55, .3, 110, 4)
    # 尾びれ：ぎざぎざの縁を捨てて、なめらかな扇に描き直す
    s.f[s.xx > np.interp(s.yy, [130, 180, 250, 300, 350, 420, 470, 540, 610], [868, 900, 918, 906, 892, 900, 916, 914, 884]), 3] = 0
    P = s.curve([(872, 336), (915, 310), (955, 280), (996, 262), (1012, 300), (1018, 372), (1010, 450), (990, 494), (950, 478), (908, 446), (872, 410)], 30)
    m = s.poly([tuple(q) for q in P]); ray = .5 + .5 * np.cos(np.arctan2(s.yy - 374, s.xx - 790) * 66)
    col = np.array((214, 206, 150), np.float32) * (.93 + .1 * ray)[..., None]; w = ss(s.xx, 884, 945)[..., None]; col = np.array((236, 200, 10)) * (1 - w) + col * w
    on = (m > .5) & ~((s.xx < 890) & (s.f[..., 3] > 100)); s.f[..., :3] = np.where(on[..., None], col, s.f[..., :3]); s.f[..., 3] = np.where(on, 255 - w[..., 0] * 80 + w[..., 0] * 20 * ray, s.f[..., 3])
@sp('kagamicho')
def _(s):  # 背びれ・しりびれ：元の絵の色と模様（不透明）に戻す
    o = ORIG['kagamicho']; ct, cb = s.ctcb(); d = np.maximum(ct - s.yy, s.yy - cb); m = ss(d, -26, -6) * (s.xx > 330) * (s.xx < 880) * (o.f[..., 3] > 100)
    for r in 'bf':
        a = getattr(s, r); k = m * (a[..., 3] > 100 if r == 'b' else 1); a[..., :3] = a[..., :3] * (1 - k[..., None]) + o.f[..., :3] * k[..., None]
    out = (m > .5) & ((s.yy < ct - 1) | (s.yy > cb + 1)); s.f[out] = o.f[out]; s.f[out, 3] = 255
@sp('shichisencho')
def _(s):  # 尾びれの灰色の部分は透明に
    m = ss(s.xx, 896, 912); L = lum(s.f); gray = (L > 45) & (np.abs(s.f[..., 0] - s.f[..., 2]) < 40)
    m = G((m * gray).astype(np.float32), 1.0); s.clearfin(m, (196, 204, 206), .02, .7)
@sp('sudarecho')
def _(s):  # 黄色の隣の黒い帯は、体の中ほどより少し上で止める
    y0 = 262; band_l = np.interp(s.yy, [250, 300, 400, 480, 540], [590, 606, 622, 650, 690]); band_r = np.interp(s.yy, [250, 300, 400, 480, 540], [700, 712, 724, 738, 750])
    reg = ss(s.yy + .25 * (s.xx - 650), y0 - 8, y0 + 12) * ss(s.xx, band_l - 26, band_l - 6) * (1 - ss(s.xx, band_r - 6, band_r + 6)) * (1 - ss(s.yy, 545, 565))
    split = band_l + 52
    for r in 'bf':
        a = getattr(s, r); left = np.roll(a, 150, axis=1)[..., :3]  # 左の白地と筋をそのまま写す
        right = np.array((250, 188, 6), np.float32) * np.clip(lum(np.roll(a, -70, axis=1)) / 170, .85, 1.08)[..., None]
        w = ss(s.xx, split - 14, split + 14)[..., None]; c = left * (1 - w) + right * w
        a[..., :3] = a[..., :3] * (1 - reg[..., None]) + c * reg[..., None]
@sp('sumitsuki')
def _(s):  # 顔の黒い帯の両わきの水色の線を消す
    reg = s.poly([(84, 340), (165, 250), (215, 200), (258, 205), (262, 232), (232, 290), (215, 350), (210, 420), (205, 505), (170, 505), (135, 470), (104, 410)], 2)
    for r in 'bf':
        a = getattr(s, r); cyan = (a[..., 2] > a[..., 0] - 25) & (lum(a) > 75) & (reg > .5); m = G(ndimage.binary_dilation(cyan, iterations=3).astype(np.float32), 1.5) * (lum(a) > 45)
        x, y, rr = s.eyepx(); m = m * (1 - s.ell(x, y, rr * 1.05)); c = np.array((214, 214, 36), np.float32) * np.clip(lum(a) / (G(lum(a), 9) + 1), .9, 1.1)[..., None]
        a[..., :3] = a[..., :3] * (1 - m[..., None]) + c * m[..., None]
@sp('segurocho')
def _(s):  # 目：白い輪を無くし、顔の面になじむ暗い虹彩と瞳にする
    x, y, r = 224, 350, 24
    s.fill(s.ell(224, 350, 41, 41), frm=(70, -30))
    s.mix(s.ell(x, y, r * 1.12, soft=4), (150, 140, 84), .3); s.mix(s.ell(x, y, r * .94, soft=2), (84, 66, 22), .2); s.mix(s.ell(x - 1, y, r * .66, soft=1.5), (8, 9, 12), 0); s.mix(s.ell(x - 7, y - 7, 3.2, 2.8, 1.5) * .75, (206, 224, 232), 0)
    s.eye(x, y, r); s.j['eyeb'] = .22
@sp('kinchakudai2')
def _(s):  # 右上の黒→橙のグラデーションを暗く
    w = ss(s.xx, 540, 640) * (1 - ss(s.xx, 800, 850)) + 0; up = 1 - ss(s.yy, 560, 700)
    for r in 'bf':
        a = getattr(s, r); orange = ss(a[..., 0] - a[..., 2], 30, 90); k = (w * up * orange)[..., None]; a[..., :3] = a[..., :3] * (1 - k * np.array((.34, .42, .4)))
@sp('hanagurocho')
def _(s):  # 体の橙の線を少し太く
    for r in 'bf':
        a = getattr(s, r); R, Gr, B = a[..., 0], a[..., 1], a[..., 2]; line = (R > 120) & (R - B > 90) & (R - Gr > 40) & (s.xx > 215) & (s.xx < 840) & (s.yy > 90) & (s.yy < 530)
        line = ndimage.binary_opening(line); big = ndimage.binary_dilation(line, iterations=3) & (a[..., 3] > 100)
        _, (iy, ix) = ndimage.distance_transform_edt(~line, return_indices=True); c = ndimage.gaussian_filter(a[..., :3], (1.5, 1.5, 0))[iy, ix]
        m = (G(big.astype(np.float32), 1.0) * ~line)[..., None]; a[..., :3] = a[..., :3] * (1 - m) + c * m
@sp('yuuzen')
def _(s):
    s.topline([(150, 224), (215, 160), (270, 116), (330, 97), (420, 96), (520, 101), (620, 114), (700, 142), (750, 185), (785, 260), (815, 325), (848, 354)], 200, 848)
    s.seam(1, 250, 800, 20, 4)
@sp('akaharayakko')
def _(s):  # 腹びれ：元の形を小さくして畳む。胸びれは透明
    s.f[(s.poly([(250, 522), (370, 520), (450, 640), (450, 700), (370, 690)]) > .5) & (s.yy > s.ctcb()[1] + 1), 3] = 0
    P = s.curve([(268, 508), (300, 512), (350, 512), (372, 530), (398, 568), (428, 606), (392, 596), (340, 570), (296, 540), (268, 508)], 30); m = s.poly([tuple(q) for q in P])
    ray = .5 + .5 * np.cos(np.arctan2(s.yy - 505, s.xx - 250) * 55); c = np.array((214, 112, 36), np.float32) * (.84 + .24 * ray)[..., None]
    on = (m > .5) & (s.yy > s.ctcb()[1] - 2); s.f[..., :3] = np.where(on[..., None], c, s.f[..., :3]); s.f[..., 3] = np.where(on, 255, s.f[..., 3])
    s.pectclear(.06, (214, 140, 90))
@sp('adeyakko')
def _(s):
    s.topline([(120, 190), (210, 117), (310, 88), (440, 76), (560, 75), (660, 108), (730, 148), (790, 190), (840, 204)], 200, 838)
    s.seam(1, 230, 830, 24, 8); s.seam(-1, 250, 830, 22, 8)
@sp('sazanamiyakko')
def _(s):  # 胸びれの上の暗い斑を、まわりの体色に
    reg = s.poly([(226, 160), (262, 148), (305, 185), (322, 260), (320, 330), (282, 372), (262, 420), (248, 410), (264, 370), (250, 300), (222, 230)], 3)
    for r in 'bf':
        a = getattr(s, r); blue = (a[..., 2] > 130) & (a[..., 2] - a[..., 0] > 60); k = reg * ~ndimage.binary_dilation(blue, iterations=2)
        src = np.roll(a, -112, axis=1)[..., :3]; tone = ndimage.gaussian_filter(np.roll(a, -90, axis=1)[..., :3], (14, 14, 0)); want = np.array((124, 122, 84), np.float32)
        c = src * (want / np.maximum(tone, 20))
        a[..., :3] = a[..., :3] * (1 - k[..., None]) + c * k[..., None]
@sp('sazanamiyakko-juv')
def _(s):  # 模様を少なく太く：尾の付け根を中心にした弧（白と青が交互）に描き直す
    rng = np.random.default_rng(7); n1 = G(rng.normal(0, 1, s.xx.shape), 22) * 260; n2 = G(rng.normal(0, 1, s.xx.shape), 2) * 3
    d = np.hypot(s.xx - 880, (s.yy - 320) * 1.45) + n1 * 1.3 + n2
    base = np.array((14, 20, 48), np.float32) * np.clip(1 + (lum(s.f) - G(lum(s.f), 3)) / 120, .7, 1.4)[..., None]
    col = base.copy()
    for i, R in enumerate(range(197, 1100, 72)):
        wd = 12.5 if i % 2 == 0 else 8.5; m = np.clip((wd / 2 - np.abs(d - R)) / 1.6 + .5, 0, 1)[..., None]
        col = col * (1 - m) + np.array((226, 232, 240) if i % 2 == 0 else (44, 108, 214)) * m
    x, y, r = s.eyepx(); eye = s.ell(x, y, r * 1.35, soft=3)
    ct, cb = s.ctcb(); edge = np.maximum(ct - s.yy, s.yy - cb)
    for r_ in 'bf':
        a = getattr(s, r_); rim = (a[..., 2] - a[..., 0] > 40) & (edge > 8)
        lip = s.poly([(20, 330), (75, 300), (90, 390), (40, 390)], 4)
        k = (1 - eye) * (a[..., 3] > 60) * (1 - lip * .6)
        a[..., :3] = a[..., :3] * (1 - k[..., None]) + col * k[..., None]
    out = s.outside(0, 0, 9999, -2); edge_px = out & (ndimage.distance_transform_edt(s.f[..., 3] > 100) < 6); s.f[edge_px, :3] = s.f[edge_px, :3] * .55 + np.array((60, 120, 220)) * .45
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; a[..., :3] = np.array((60, 80, 120)) * np.clip(lum(a)[..., None] / 90, .7, 1.4); a[..., 3] = np.where(a[..., 3] > 100, 160, a[..., 3]); s.j['nofill'] = 1
@sp('nishikiyakko')
def _(s):  # 胸びれの下と左の白っぽい所を、体の黄色に。少し横長に
    reg = s.poly([(105, 395), (190, 385), (250, 340), (300, 345), (330, 420), (420, 470), (430, 540), (340, 575), (250, 545), (150, 470)], 9)
    for r in 'bf':
        a = getattr(s, r); sat = a[..., :3].max(-1) - a[..., :3].min(-1); pale = 1 - ss(sat, 80, 150); blue = ss(a[..., 2] - a[..., 0], 60, 100)
        k = reg * np.maximum(pale, .0) * (1 - blue); L = lum(a); c = np.array((236, 176, 26), np.float32) * np.clip(L / 150, .55, 1.12)[..., None]
        a[..., :3] = a[..., :3] * (1 - k[..., None]) + c * k[..., None]
    s.pect(op=.25); s.squash(.92)
@sp('moorishidol')
def _(s):  # 背びれ：ぎざぎざの無い帆にして、そのまま長いひも（太め）へつなぐ
    ct = s.ctcb()[0]; X, Y = s.xx, s.yy; s.f[(Y < ct - 2) & (X > 240), 3] = 0; s.f[(X > 560) & (X < 700) & (Y < 260) & (Y < ct - 1), 3] = 0
    P = s.curve([(266, 114), (325, 70), (395, 38), (465, 24), (540, 34), (640, 45), (740, 56), (840, 73), (920, 95), (994, 119)], 60)
    low = s.curve([(992, 126), (920, 110), (840, 90), (740, 75), (650, 70), (592, 80), (636, 120), (664, 180), (660, 240), (662, 288), (634, 294), (622, 240), (590, 180), (545, 140), (485, 118), (380, 106), (266, 120)], 60)
    m = G(s.poly([tuple(q) for q in np.vstack([P, low])]).astype(np.float32), .7)
    up = np.maximum(ct - Y, 0); sx = np.clip(X - up * .55, 240, 640); sy = s.ct[sx.astype(int)] + 10
    base = np.stack([ndimage.map_coordinates(s.b[..., c], [sy, sx], order=1) for c in range(3)], -1)
    ray = .5 + .5 * np.cos(np.arctan2(Y - 300, X - 300) * 90); white = np.array((232, 236, 232), np.float32)
    w = ss(up, 22, 52)[..., None]; col = (base * (1 - w) + white * w) * (.93 + .08 * ray)[..., None]
    col = np.where(((X > 640) & (Y < 95))[..., None], white * (.95 + .05 * ray)[..., None], col)
    on = (m > .15) & ((Y < ct + 1) | (s.f[..., 3] < 100) | ((X > 596) & (Y < 296))); s.f[..., :3] = np.where(on[..., None], col, s.f[..., :3]); s.f[..., 3] = np.where(on, 255 * np.clip(m * 1.3, 0, 1), s.f[..., 3])
    # 後ろ側の櫛のような条を、淡い黄色の膜にならす
    comb = G(s.poly([(505, 104), (560, 112), (625, 140), (660, 185), (668, 290), (620, 298), (606, 262), (592, 215), (560, 165), (515, 120)], 3), 1)
    k = comb * (s.f[..., 3] > 100); c = np.array((230, 232, 190), np.float32) * (.95 + .06 * ray)[..., None]; s.f[..., :3] = s.f[..., :3] * (1 - k[..., None]) + c * k[..., None]
@sp('amamisuzu')
def _(s):  # 目より後ろの黒い部分を、薄い金色に
    w = ss(s.xx, 195, 300)
    for r in 'bf':
        a = getattr(s, r); L = lum(a); dark = 1 - ss(L, 70, 130); k = (w * dark * .4)[..., None]
        gold = np.array((150, 118, 48), np.float32) * np.clip(.55 + L[..., None] / 70, .6, 1.6)
        a[..., :3] = a[..., :3] * (1 - k) + gold * k
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; a[..., :3] = a[..., :3] * .45 + np.array((140, 110, 46)) * .55
@sp('ishigakisuzu')
def _(s):  # 背びれ・しりびれ・腹びれは体の色。背びれ・しりびれの後ろ半分だけ白く。胸びれは小さく透明
    ct, cb = s.ctcb(); g = np.arange(s.w)
    bodyc = np.zeros((s.w, 2, 3), np.float32)
    for k_, line, sg in ((0, s.ct, 1), (1, s.cb, -1)):
        for x in range(s.w):
            ys = np.clip(int(line[x]) + sg * np.arange(14, 44), 0, s.h - 1); bodyc[x, k_] = np.median(s.b[ys, x, :3], 0)
        bodyc[:, k_] = ndimage.gaussian_filter1d(bodyc[:, k_], 14, axis=0)
    X = s.xx.astype(int); L = lum(s.f); tex = np.clip(L / (G(L, 6) + 1), .78, 1.22)[..., None]
    white = np.array((210, 212, 212), np.float32)
    for k_, side, x_white in ((0, 1, 672), (1, -1, 650)):
        d = (ct - s.yy) if side > 0 else (s.yy - cb)
        m = ss(d, -12, 2) * (s.f[..., 3] > 100) * (s.xx > 250) * (s.xx < (840 if side > 0 else 770))
        w = ss(s.xx, x_white - 40, x_white + 40)[..., None]
        if side < 0: w = w * ss(s.xx, 500, 540)[..., None]
        c = bodyc[X, k_] * (1 - w) + white * w
        s.f[..., :3] = s.f[..., :3] * (1 - m[..., None]) + c * tex * m[..., None]
    s.opaque(s.outside(0, 250, 770, -4)); s.seam(1, 280, 740, 18, 6); s.seam(-1, 300, 700, 16, 6)
    s.pectclear(.05, (220, 190, 140), k=.6)
    s.f[(s.xx > 742) & (s.xx < 800) & (s.yy > 236) & (s.yy < s.ct[s.xx.astype(int)] - 2), 3] = 0; s.smooth_edge(1, 690, 790, 4)
@sp('kurosora')
def _(s):  # 顔のまわりの青い点を消す
    reg = s.poly([(60, 330), (180, 285), (335, 300), (345, 400), (290, 445), (150, 440), (85, 400)], 4) > .5
    x, y, r = s.eyepx(); lip = s.poly([(20, 340), (105, 340), (120, 395), (40, 400)], 2) > .5
    for r_ in 'bf':
        a = getattr(s, r_); dot = (a[..., 2] > a[..., 1] + 18) & (a[..., 2] > 60) | ((lum(a) > 60) & (a[..., 2] > a[..., 0] - 6))
        dot = dot & reg & ~lip & (s.ell(x, y, r * .82) < .5)
        dot = G(ndimage.binary_dilation(dot, iterations=3).astype(np.float32), 2.5)[..., None]; L = lum(a); tex = np.clip(1 + (L - G(L, 4)) / 90, .7, 1.5)
        tex = np.where(G(dot[..., 0], 3) > .05, 1 + np.clip(G(np.random.default_rng(3).normal(0, 1, L.shape), 2.2) * .9, -.35, .45), tex)
        a[..., :3] = a[..., :3] * (1 - dot) + np.array((18, 16, 20)) * tex[..., None] * dot
@sp('hanabirakuma')
def _(s):
    s.topline([(28, 232), (50, 190), (82, 150), (125, 119), (170, 92), (215, 74), (290, 62)], 30, 285); s.f[(s.xx < 280) & (s.yy < s.ct[s.xx.astype(int)] - 1), 3] = 0
    fin = G((s.outside(0, 0, 9999, 3) | ((s.xx > 790) & (s.f[..., 3] > 100))).astype(np.float32), 2.5)
    s.f[..., :3] = s.f[..., :3] * (1 - fin[..., None] * .4) + np.array((232, 232, 236)) * fin[..., None] * .4
    s.f[..., 3] *= np.where((s.yy < s.ct[s.xx.astype(int)] - 1) & (s.xx < 330), ss(s.xx, 276, 326), 1); s.alpha(fin * (s.f[..., 3] > 100), .22); s.pect(col=(236, 228, 228), op=.08, ray=.16)
@sp('misuji')
def _(s):  # 黒い帯の縁をまっすぐに
    ct, cb = s.ctcb(); g = s.yy
    def edge(P): return np.interp(g, [p[1] for p in P], [p[0] for p in P])
    ys = lambda a, b: a
    B1L = [(-1, -1)]
    band = lambda L, R: ss(s.xx, edge(L) - 2.5, edge(L) + 2.5) * (1 - ss(s.xx, edge(R) - 2.5, edge(R) + 2.5))
    white1 = band([(288, 100), (250, 200), (208, 300), (178, 400), (170, 500)], [(372, 100), (345, 200), (320, 300), (296, 400), (288, 500)])
    white2 = band([(488, 100), (480, 220), (462, 340), (446, 420), (440, 510)], [(588, 100), (592, 220), (594, 340), (590, 420), (582, 510)])
    black2 = band([(372, 100), (345, 200), (320, 300), (296, 400), (288, 500)], [(488, 100), (480, 220), (462, 340), (446, 420), (440, 510)])
    black3 = band([(588, 100), (592, 220), (594, 340), (590, 420), (582, 510)], [(690, 100), (700, 220), (706, 340), (708, 420), (700, 510)])
    black1 = band([(150, 100), (80, 250), (60, 300), (60, 420), (60, 500)], [(288, 100), (250, 200), (208, 300), (178, 400), (170, 500)])
    x, y, r = s.eyepx(); keep = 1 - np.maximum(s.ell(x, y, r * 1.45, soft=3), 1 - ss(s.xx, 88, 110))
    body = ss(s.yy, ct - 3, ct + 3) * (1 - ss(s.yy, cb - 3, cb + 3))
    for r_ in 'bf':
        a = getattr(s, r_); L = lum(a); wt = np.clip(L / (G(L, 5) + 1), .9, 1.08)
        on = body if r_ == 'b' else np.maximum(body, ((s.f[..., 3] > 100) & (s.yy < ct)).astype(np.float32))
        for m, c, t in ((white1, (240, 244, 246), wt), (white2, (240, 244, 246), wt), (black1, (8, 6, 10), 1), (black2, (8, 6, 10), 1), (black3, (8, 6, 10), 1)):
            k = (m * on * keep)[..., None]; col = np.array(c, np.float32) * (t[..., None] if np.ndim(t) else t); a[..., :3] = a[..., :3] * (1 - k) + col * k
    u = s.xx / 13.; v = s.yy / 10.; sc = np.cos((u + np.floor(v) * .5) * 2 * np.pi) * np.cos(v * 2 * np.pi)
    for r_ in 'bf':
        a = getattr(s, r_); m = body * keep; a[..., :3] = a[..., :3] + (sc * np.where(lum(a) > 120, 9, 5) * m)[..., None]
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; a[..., :3] *= .9
@sp('mitsuboshi')
def _(s): s.squash(1.1)
@sp('rokusen')
def _(s): s.squash(1.1)
@sp('misujicho')
def _(s): s.squash(1.08)
@sp('yashabera')
def _(s): s.squash(1.12)
@sp('rurisuzu')
def _(s):  # 背びれは頭の上まで伸ばさない。背びれ・腹びれ・しりびれを畳む
    s.f[(s.xx < 268) & (s.yy < s.ct[s.xx.astype(int)] - 1), 3] = 0
    s.topline([(30, 262), (55, 220), (92, 192), (150, 162), (230, 143), (290, 138)], 40, 285); s.f[(s.xx < 285) & (s.yy < s.ct[s.xx.astype(int)] - 1), 3] = 0
    s.fold2(1, 268, 785, .34, .55, 130, 3.5); s.f[s.outside(-1, 385, 450, 6), 3] = 0
    s.fold2(-1, 260, 440, .4, .75, 40, 3); s.fold2(-1, 470, 745, .42, .55, 90, 3.5)
    X = s.xx; up = np.interp(X, [650, 700, 740, 775, 800], [170, 186, 198, 218, 240]); dn = np.interp(X, [640, 680, 705, 730, 750], [410, 416, 420, 402, 385])
    s.f[(X > 650) & (X < 800) & (s.yy < up), 3] = 0; s.f[(X > 640) & (X < 750) & (s.yy > dn), 3] = 0; s.smooth_edge(1, 640, 800, 6); s.smooth_edge(-1, 630, 760, 6)
@sp('remonsuzu')
def _(s):  # 顔の青をもっと下まで（下ほど薄く）。ひれは全部透明
    ct, cb = s.ctcb(); v = np.clip((s.yy - ct) / np.maximum(20, cb - ct), 0, 1)
    w = (1 - ss(s.xx + 40 * v, 150, 285)) * (1 - .6 * ss(v, .5, 1.0))
    x, y, r = s.eyepx(); keep = 1 - s.ell(x, y, r * 1.2, soft=3)
    for r_ in 'bf':
        a = getattr(s, r_); L = lum(a); c = np.array((48, 34, 176), np.float32) * np.clip(L / (G(L, 8) + 1), .75, 1.25)[..., None]
        k = (w * keep * ss(v, .2, .55) * (a[..., 3] > 60))[..., None] * .8; a[..., :3] = a[..., :3] * (1 - k) + c * k
    fin = G(s.outside(0, 0, 9999, 2).astype(np.float32), 1.5)
    fin = np.maximum(fin, ss(s.xx, 752, 828) * (s.f[..., 3] > 100))
    s.clearfin(fin, (224, 230, 214), .04, .5); s.pectclear(.03)
@sp('tsubametanabatauo')
def _(s):  # 白いひれ（腹びれ）を消す
    s.f[s.outside(-1, 230, 400, -1), 3] = 0; s.smooth_edge(-1, 230, 400, 3)
@sp('obitensu')
def _(s):  # しりびれの赤みを、体と同じ色味に
    m = G(s.outside(-1, 440, 840, -6).astype(np.float32), 2)
    L = lum(s.f); body = np.array((88, 62, 44), np.float32) * np.clip(L / 72, .55, 2.6)[..., None]
    s.f[..., :3] = s.f[..., :3] * (1 - m[..., None] * .9) + body * m[..., None] * .9
@sp('kanmuri')
def _(s):  # 体の中ほどの白っぽい部分を、同じ色のまま縦の線に。ひれは体の色
    old = s.ell(405, 262, 66, 80, 30)
    for r in 'bf':
        a = getattr(s, r); tone = np.array((34, 66, 80), np.float32); L = lum(a)
        pale = ss(L, 62, 88) * old; k = pale[..., None]; a[..., :3] = a[..., :3] * (1 - k) + tone * np.clip(L / (G(L, 5) + 1), .8, 1.2)[..., None] * k
        cx = np.interp(s.yy, [50, 150, 260, 380], [452, 436, 426, 430]); ct, cb = s.ctcb()
        line = (1 - ss(np.abs(s.xx - cx), 11, 22)) * ss(s.yy, ct + 4, ct + 30) * (1 - ss(s.yy, cb - 30, cb - 4))
        k = line[..., None]; c = np.array((106, 146, 158), np.float32) * np.clip(L / (G(L, 5) + 1), .75, 1.25)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + c * k
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; L = lum(a); a[..., :3] = np.array((34, 62, 76)) * np.clip(L / (G(L, 8) + 6), .7, 1.4)[..., None]; s.j['nofill'] = 1
    fin = G((s.outside(0, 0, 9999, -3) | ((s.xx > 862) & (s.f[..., 3] > 100))).astype(np.float32), 2)
    L = lum(s.f); c = np.array((32, 58, 72), np.float32) * np.clip(L / (G(L, 8) + 3), .75, 1.3)[..., None]; s.f[..., :3] = s.f[..., :3] * (1 - fin[..., None] * .8) + c * fin[..., None] * .8; s.opaque(fin > .5)
@sp('kitsunebera')
def _(s):  # 背びれ・しりびれを畳む。頭の下の黒い模様を薄く
    s.fold2(1, 298, 785, .4, .5, 120, 3.5); s.fold2(-1, 520, 785, .42, .5, 90, 3.5)
    reg = s.poly([(108, 295), (135, 288), (215, 305), (260, 310), (240, 345), (170, 340), (125, 320)], 5)
    for r in 'bf':
        a = getattr(s, r); dark = 1 - ss(lum(a), 80, 160); k = (reg * dark * .55)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + np.array((214, 176, 170)) * k
@sp('nishikibera')
def _(s):  # 腹のへこみを無くす
    P = [(30, 218), (70, 248), (130, 272), (200, 288), (290, 294), (380, 284), (480, 268), (600, 258), (720, 250), (830, 238)]
    s.topline(P, 40, 820, side=-1); s.seam(-1, 60, 480, 12, 5)
@sp('honsomewake')
def _(s):
    s.fold2(1, 270, 745, .34, .5, 110, 3.5); s.fold2(-1, 440, 765, .36, .45, 110, 3.5)
@sp('gitibera')
def _(s):
    ct, cb = s.ctcb(); X, Y = s.xx, s.yy
    x, y, r = s.eyepx()
    top = ss(X, 250, 300) * (1 - ss(X, 560, 660)) * (1 - ss(Y, np.interp(X, [250, 320, 420, 520, 660], [130, 175, 190, 150, 110]) - 14, np.interp(X, [250, 320, 420, 520, 660], [130, 175, 190, 150, 110]) + 14))
    for r_ in 'bf':
        a = getattr(s, r_); L = lum(a); warm = ss(a[..., 0] - a[..., 2], 40, 90)
        o = np.array((236, 112, 8), np.float32) * np.clip(L / (G(L, 10) + 6), .7, 1.25)[..., None]
        k = np.maximum(warm * (Y < 200) * (X < 640), top * .92)[..., None] * (a[..., 3:] > 60); a[..., :3] = a[..., :3] * (1 - k) + o * k
        green = ss(a[..., 1] - a[..., 0], 10, 45) * ss(X, 320, 380); a[..., :3] *= (1 - .3 * green)[..., None]
    # 背びれ・しりびれ：元の形と模様のまま、ちぎれた縁だけをならす
    s.smooth_edge(1, 300, 820, 5.5); s.smooth_edge(-1, 465, 780, 5.5); s.opaque(s.outside(1, 300, 820, -3) | s.outside(-1, 465, 780, -3))
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; L = lum(a); a[..., :3] = np.array((30, 27, 26)) * np.clip(1 + (L - G(L, 4)) / 26, .7, 2.6)[..., None]; a[..., 3] = np.where(a[..., 3] > 100, 222, a[..., 3]); s.j['nofill'] = 1
    reg = s.poly([(312, 250), (380, 210), (470, 200), (500, 250), (440, 340), (350, 320)], 6)  # 体に描かれた黄色い胸びれも黒く
    for r_ in 'bf':
        a = getattr(s, r_); yl = ss(a[..., 0] - a[..., 2], 50, 110) * reg; a[..., :3] = a[..., :3] * (1 - yl[..., None] * .9) + np.array((30, 26, 24)) * yl[..., None] * .9
@sp('koganekyusen')
def _(s):
    # 腹びれ（2 つに見えた）を両方消す
    s.f[s.outside(-1, 180, 450, 1), 3] = 0
    s.fold2(1, 300, 835, .34, .45, 130, 3.5); s.fold2(-1, 470, 828, .36, .45, 120, 3.5); s.seam(1, 320, 820, 18, 7); s.seam(-1, 480, 810, 18, 7)
    tail = ss(s.xx, 838, 872) * (s.f[..., 3] > 100); s.clearfin(G(tail.astype(np.float32), 1), (240, 206, 60), .06, .3, .4); s.pectclear(.04, (240, 214, 90))
@sp('tsuyubera-juv')
def _(s):
    s.f[s.outside(-1, 280, 460, 0), 3] = 0; s.smooth_edge(-1, 280, 460, 3)
    s.fold2(-1, 470, 830, .36, .45, 120, 3.5)
    m = G(s.outside(-1, 470, 830, -6).astype(np.float32), 2); L = lum(s.f); c = np.array((232, 52, 14), np.float32) * np.clip(L / (G(L, 6) + 3), .85, 1.15)[..., None]
    s.f[..., :3] = s.f[..., :3] * (1 - m[..., None]) + c * m[..., None]; s.opaque(m > .5); s.seam(-1, 480, 815, 10, 4)
    s.pectclear(.04, (230, 225, 222))
@sp('hakobera')
def _(s):
    s.fold2(1, 285, 800, .38, .5, 120, 3.5); s.fold2(-1, 500, 820, .4, .45, 110, 3.5); s.pectclear(.04, (200, 190, 215))
@sp('munatenbera')
def _(s):
    tail = G((ss(s.xx, 866, 882) * (s.f[..., 3] > 100)).astype(np.float32), 1.2); s.clearfin(tail, (222, 212, 224), .04, .5)
@sp('yansennishikibera')
def _(s):
    ct, cb = s.ctcb(); X, Y = s.xx, s.yy; x, y, r = s.eyepx()
    head = s.poly([(62, 118), (110, 88), (170, 66), (240, 56), (300, 60), (290, 96), (210, 104), (150, 122), (100, 140), (60, 146)], 5)
    rear = ss(X, 640, 668) * (1 - ss(X, 790, 822))
    for r_ in 'bf':
        a = getattr(s, r_); L = lum(a); blk = np.array((18, 14, 12), np.float32) * np.clip(L / (G(L, 5) + 3), .7, 1.6)[..., None]
        k = (np.maximum(head * (1 - s.ell(x, y, r * 1.3, soft=3)), rear * (Y > ct - 2) * (Y < cb + 2)) * (a[..., 3] > 60))[..., None]; a[..., :3] = a[..., :3] * (1 - k) + blk * k
    tail = ss(X, 850, 905) * (s.f[..., 3] > 100); base = ss(X, 800, 822) * (1 - ss(X, 848, 885))
    for r_ in 'bf':
        a = getattr(s, r_); L = lum(a); yc = np.array((196, 160, 34), np.float32) * np.clip(L / (G(L, 6) + 3), .75, 1.3)[..., None]; k = (base * (a[..., 3] > 60))[..., None]; a[..., :3] = a[..., :3] * (1 - k) + yc * k
    s.fold2(-1, 440, 800, .36, .45, 120, 3.5)
    s.f[(X > 150) & (X < 262) & (Y < ct - 1.5), 3] = 0
@sp('irobudai')
def _(s):
    s.fold2(-1, 520, 790, .4, .45, 100, 3.5)
    rear = G((s.outside(1, 470, 790, -4) & ~(s.ell(410, 82, 66, 58) > .3)).astype(np.float32), 2); s.clearfin(rear, (216, 224, 230), .05, .5)
    s.pectclear(.03)

if __name__ == '__main__':
    src, out, orig = sys.argv[1:4]; ids = sys.argv[4].split(',') if len(sys.argv) > 4 else list(S)
    class O(dict):
        def __missing__(d, i):
            p = Plate2.__new__(Plate2); Plate2.__init__(p, orig, i); d[i] = p; return p
    ORIG = O(); os.makedirs(out, exist_ok=True)
    for i in ids:
        if i not in S: continue
        p = Plate2(src, i); S[i](p); p.save(out); print(i, end=' ', flush=True)
    print()
