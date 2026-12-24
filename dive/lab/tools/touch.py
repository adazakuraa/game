#!/usr/bin/env python3
"""lab コメント（2026-12-24）の種ごとの手直し。finalpha.py を掛けた板に 1 回だけ掛ける（fan.py の前）。
座標はすべて板の画素（右下が大きい）。色は体の段とひれの段の両方へ同じ座標で塗る。
使い方: touch.py <板のフォルダ> <出力> [id,...]"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
G = ndimage.gaussian_filter
S = {}
def sp(*ids):
    def w(f):
        for i in ids: S[i] = f
        return f
    return w

class Plate:
    def __init__(s, d, i):
        s.id = i; s.j = json.load(open(f'{d}/{i}.json')); a = np.array(Image.open(f'{d}/{i}.webp').convert('RGBA')).astype(np.float32)
        assert not s.j.get('touch') and not s.j.get('fan'), i + ' はもう掛けてある'
        p = s.p = s.j['plate']; s.w, s.h = w, h = p['w'], p['h']; s.b, s.f, s.q = a[:h].copy(), a[h:2 * h].copy(), a[2 * h:].copy()
        s.k = (p['left'] - p['right']) / w; s.yy, s.xx = np.mgrid[0:h, 0:w].astype(np.float32); s.line()
    X = lambda s, x: (s.p['left'] - x) / s.k
    Y = lambda s, y: (s.p['top'] - y) / s.k
    def line(s):
        st = np.array(s.j['stations']); x = s.X(st[:, 0]); o = np.argsort(x); s.sx = x[o]; s.ct = np.interp(np.arange(s.w), x[o], s.Y(st[o, 1])); s.cb = np.interp(np.arange(s.w), x[o], s.Y(st[o, 2]))
    def setline(s, t=None, b=None):
        """体の輪郭（板の画素の列ごとの高さ）を書き戻す"""
        t = s.ct if t is None else t; b = s.cb if b is None else b; g = np.arange(s.w)
        s.j['stations'] = [[q[0], round(float(s.p['top'] - np.interp(s.X(q[0]), g, t) * s.k), 6), round(float(s.p['top'] - np.interp(s.X(q[0]), g, b) * s.k), 6)] for q in s.j['stations']]; s.line()
    def poly(s, P, soft=0):
        m = Image.new('L', (s.w * 2, s.h * 2)); ImageDraw.Draw(m).polygon([(x * 2, y * 2) for x, y in P], fill=255); m = np.array(m.resize((s.w, s.h), 1)).astype(np.float32) / 255
        return G(m, soft) if soft else m
    def curve(s, P, n=80):
        """制御点を通るなめらかな線（Catmull-Rom）"""
        P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
        for k in range(len(P) - 1):
            a, b, c, d = Q[k:k + 4]; t = np.linspace(0, 1, n)[:, None]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        return np.vstack(o)
    def stroke(s, P, wd, soft=1.2):
        """P を通る線。wd＝太さ（数または両端と途中の列）"""
        C = s.curve(P); W = np.interp(np.linspace(0, 1, len(C)), np.linspace(0, 1, np.size(wd)), np.atleast_1d(wd)); d, k = cKDTree(C).query(np.stack([s.xx, s.yy], -1).reshape(-1, 2), distance_upper_bound=float(np.max(W)) + 6)
        k = np.minimum(k, len(C) - 1); return np.clip((W[k] / 2 - d) / soft + .5, 0, 1).reshape(s.h, s.w).astype(np.float32)
    def ell(s, x, y, rx, ry=None, soft=1.5):
        ry = ry or rx; return np.clip((1 - np.hypot((s.xx - x) / rx, (s.yy - y) / ry)) * min(rx, ry) / soft + .5, 0, 1)
    def tex(s, a, sg=12):
        """元の絵の細かい明暗（うろこ・筋）の比。塗り直しても質感を残す"""
        L = a[..., :3].mean(-1) + 8; return np.clip(L / (G(L, sg) + 1), .6, 1.5)[..., None]
    def paint(s, m, col, tex=0., rows='bf'):
        col = np.asarray(col, np.float32)
        for r in rows:
            a = getattr(s, r); c = col * (1 + (s.tex(a) - 1) * tex) if tex else col; a[..., :3] = a[..., :3] * (1 - m[..., None]) + c * m[..., None]
    def fill(s, m, rows='bf', grain=0, frm=None, it=400):
        """型 m の中を、まわりの色からなめらかに埋める。frm＝(dx, dy)：細かい質感を写し取る先"""
        m = m > .3
        for r in rows:
            a = getattr(s, r); ys, xs = np.nonzero(m); y0, y1, x0, x1 = max(0, ys.min() - 30), ys.max() + 30, max(0, xs.min() - 30), xs.max() + 30; M = m[y0:y1, x0:x1]; c = a[y0:y1, x0:x1, :3].copy(); ok = (~M) & (a[y0:y1, x0:x1, 3] > 100)
            sg = 40.
            v = np.zeros_like(c); W = np.zeros(M.shape, np.float32); sg = [3, 6, 12, 25, 50]
            for q in sg:
                w = G(ok.astype(np.float32), q); u = np.stack([G(c[..., k] * ok, q) for k in range(3)], -1); g = np.clip(w * 4, 0, 1) * (1 - W); v += (u / np.maximum(w, 1e-5)[..., None]) * g[..., None]; W += g
            v /= np.maximum(W, 1e-5)[..., None]
            if frm:
                t = np.roll(s.tex(a), (-frm[1], -frm[0]), (0, 1))[y0:y1, x0:x1]; v = v * t
            e = np.clip(G(M.astype(np.float32), 1.2) * 1.6, 0, 1)[..., None]; e = np.where(M[..., None], 1, e); a[y0:y1, x0:x1, :3] = c * (1 - e) + v * e
    def fold(s, side, x0, x1, k, lean=.35, R=150, ke=1.):
        """ひれを畳む：体の輪郭から外の高さを k 倍にし、後ろへ流す。後ろの端 R 画素で元の形へなめらかに戻す"""
        g = np.arange(s.w); line = s.ct if side > 0 else s.cb; d = (line[s.xx.astype(int)] - s.yy) * side; sx = s.xx; w = lambda x: 1 - ss(x, x1 - R, x1)
        for _ in range(8): sx = .5 * sx + .5 * (s.xx - lean * w(sx) * np.maximum(0, d)); l2 = np.interp(sx, g, line); d = (l2 - s.yy) * side
        sy = l2 - side * d / (k + (ke - k) * (1 - w(sx))); ins = (sx >= x0) & (sx <= x1) & (d > -1); src = [ndimage.map_coordinates(s.f[..., c], [sy, sx], order=1, mode='constant') for c in range(4)]
        old = (s.xx >= x0) & (s.xx <= x1) & ((line[s.xx.astype(int)] - s.yy) * side > 0); out = s.f.copy(); out[old, 3] = 0; on = ins & (src[3] > 100)
        for c in range(4): out[..., c] = np.where(on, src[c], out[..., c])
        s.f = out
    def erase(s, P): s.f[s.poly(P) > .4, 3] = 0
    def pect(s, k=None, op=None, col=None, ray=.25, tint=1.):
        """胸びれ：k＝大きさの倍率、col＝膜の色（模様を消す）、op＝膜の不透明度"""
        q = s.j['pect']
        if k:
            for a in ('x0', 'x1'): q[a] = q['hx'] + (q[a] - q['hx']) * k
            for a in ('y0', 'y1'): q[a] = q['hy'] + (q[a] - q['hy']) * k
        a = s.q[:, :q['px'][2]]; on = a[..., 3] > 100
        if col is not None:
            H, W = on.shape; y0 = np.clip((q['hy'] - q['y0']) / (q['y1'] - q['y0']), .05, .95) * H; yy, xx = np.mgrid[0:H, 0:W]; r = .5 + .5 * np.cos(np.arctan2(yy - y0, xx + .12 * W) * 52); r = r ** 3
            a[..., :3] = a[..., :3] * (1 - tint) + np.array(col, np.float32) * (.86 + .2 * r[..., None]) * tint
            if op is not None: a[..., 3] = np.where(on, 140 + 115 * np.clip(op + ray * r + .35 * np.clip(1 - xx / (.18 * W), 0, 1), 0, 1), a[..., 3])
        elif op is not None: a[..., 3] = np.where(on, 140 + (a[..., 3] - 140) * op, a[..., 3])
    def eye(s, x, y, r): s.j['eye'] = dict(x=s.p['left'] - x * s.k, y=s.p['top'] - y * s.k, r=r * s.k)
    def eyepx(s): e = s.j['eye']; return s.X(e['x']), s.Y(e['y']), e['r'] / s.k
    def flat_eye(s, k):
        """目を k 倍に縮める（絵と、膨らみの大きさ）"""
        x, y, r = s.eyepx(); R = 1.5 * r; d = np.hypot(s.xx - x, s.yy - y); t = np.clip(d / R, 1e-4, 1); g = np.where(t < k * .667, t / k, .667 + (t - k * .667) * (1 - .667) / (1 - k * .667)); m = d < R
        for a in (s.b, s.f):
            for c in range(3): v = ndimage.map_coordinates(a[..., c], [y + (s.yy - y) * g / t, x + (s.xx - x) * g / t], order=1); a[..., c] = np.where(m, v, a[..., c])
        s.eye(x, y, r * k)
    def squash(s, k):
        """体高を k 倍（横長に）"""
        for a in ('top', 'bottom'): s.p[a] *= k
        for q in s.j['stations']: q[1] *= k; q[2] *= k
        for o in ('pect', 'fins', 'eye'):
            for a in ('y', 'y0', 'y1', 'hy'):
                if s.j.get(o) and a in s.j[o]: s.j[o][a] *= k
    def rot(s, deg, cx, cy):
        """魚の傾きを直す（正＝尾を上げる）"""
        a = np.radians(deg); c, n = np.cos(a), np.sin(a); X0, Y0 = s.xx - cx, s.yy - cy; sx, sy = cx + X0 * c - Y0 * n, cy + X0 * n + Y0 * c
        for r in 'bf':
            A = getattr(s, r); setattr(s, r, np.stack([ndimage.map_coordinates(A[..., k], [sy, sx], order=1, mode='nearest' if r == 'b' or k < 3 else 'constant') for k in range(4)], -1))
        fw = lambda x, y: (cx + (x - cx) * c + (y - cy) * n, cy - (x - cx) * n + (y - cy) * c)
        st = np.array(s.j['stations']); px = s.X(st[:, 0]); T, B = fw(px, s.Y(st[:, 1])), fw(px, s.Y(st[:, 2])); x0, x1 = max(T[0].min(), B[0].min()), min(T[0].max(), B[0].max()); g = np.linspace(x0, x1, len(st)); f = lambda Q: np.interp(g, *np.array(sorted(zip(*Q))).T)
        s.j['stations'] = [[float(s.p['left'] - u * s.k), float(s.p['top'] - v * s.k), float(s.p['top'] - q * s.k)] for u, v, q in zip(g, f(T), f(B))]; s.j['snout'], s.j['tail'] = s.j['stations'][0][0], s.j['stations'][-1][0]; s.line()
        x, y, r = s.eyepx(); s.eye(*fw(x, y), r); q = s.j['pect']
        if q:
            u, v = fw(s.X(q['hx']), s.Y(q['hy'])); dx, dy = s.p['left'] - u * s.k - q['hx'], s.p['top'] - v * s.k - q['hy']
            for z in ('x0', 'x1', 'hx'): q[z] += dx
            for z in ('y0', 'y1', 'hy'): q[z] += dy
            q['px'][0] = int(round(q['px'][0] - dx / s.k)); q['px'][1] = int(round(q['px'][1] - dy / s.k))
    def bounds(s):
        ys, xs = np.nonzero(s.f[..., 3] > 100); ky = (s.p['top'] - s.p['bottom']) / s.h;  # squash した板は縦の縮尺が違う
        s.j['fins'] = dict(x0=round(s.p['left'] - (xs.min() - 1) * s.k, 5), x1=round(s.p['left'] - (xs.max() + 2) * s.k, 5), y0=round(s.p['top'] - (ys.min() - 1) * ky, 5), y1=round(s.p['top'] - min(s.h, ys.max() + 2) * ky, 5))
    def save(s, d):
        if s.j.get('finop') or s.id in S: s.bounds()
        s.j['touch'] = 1; s.p['ph'] = len(s.q); Image.fromarray(np.concatenate([s.b, s.f, s.q]).clip(0, 255).astype(np.uint8)).save(f'{d}/{s.id}.webp', quality=90, method=4, exact=True); json.dump(s.j, open(f'{d}/{s.id}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
lum = lambda a: a[..., :3] @ np.array([.3, .59, .11], np.float32)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

@sp('ittoudai')
def _(s):
    s.fold(1, 330, 560, .42, .5, 60); s.pect(k=.62, col=(205, 200, 205), op=.08); s.flat_eye(.74); x, y, r = s.eyepx(); s.paint(s.ell(x, y, r * 1.2, soft=8) * .16, (205, 190, 185)); s.j['eyeb'] = .45
@sp('oofueyakkodai')
def _(s): s.fold(1, 385, 850, .5, .45); s.fold(-1, 605, 850, .6, .3, 120); s.fold(-1, 420, 600, .7, .5); s.pect(k=.85, col=(230, 232, 215), op=.06); s.erase([(335, 495), (352, 497), (436, 531), (430, 575), (335, 575)])
@sp('fueyakko')
def _(s): s.fold(1, 405, 885, .5, .45); s.fold(-1, 595, 885, .6, .3, 120); s.fold(-1, 440, 594, .7, .5); s.erase([(603, 570), (760, 582), (760, 705), (560, 705)]); s.pect(k=.8, col=(236, 226, 120), op=.06)
@sp('sumitsuki')
def _(s):
    s.fold(1, 262, 890, .5, .45); s.fold(-1, 535, 890, .55, .3); s.fold(-1, 270, 520, .6, .5); s.pect(col=(236, 226, 110), op=.1)
    # 尾びれ：ぎざぎざに欠けた縁を、なめらかな扇に描き直す（黄色い膜＋外側の細い透ける帯）
    on = s.poly([(850, 326), (880, 310), (915, 288), (956, 262), (964, 285), (970, 330), (973, 385), (970, 440), (963, 488), (950, 522), (912, 492), (893, 474), (874, 452), (850, 432)]); a, d = np.arctan2(s.yy - 382, s.xx - 770), np.hypot(s.xx - 770, s.yy - 382)
    e = np.interp(a, np.linspace(-.6, .63, 9), [222, 210, 202, 203, 203, 203, 204, 212, 220]) - d  # 縁からの距離
    ray = .5 + .5 * np.cos(a * 62); w = ss(s.xx, 885, 912); col = np.array((226, 214, 44), np.float32) * (.86 + .14 * ray)[..., None]; col = col * (1 - .5 * np.exp(-((e - 20) / 3) ** 2))[..., None]; t = 1 - ss(e, 15, 19); col = col * (1 - t[..., None]) + np.array((215, 222, 205)) * t[..., None]
    T = s.xx > 868; s.f[..., :3] = np.where(T[..., None], s.f[..., :3] * (1 - w[..., None]) + col * w[..., None], s.f[..., :3]); op = 1 - t * (.72 - .3 * ray); keep = (((s.xx < 893) & (s.yy < 312)) | ((s.xx < 874) & (s.yy > 452))) & (s.f[..., 3] > 100)
    s.f[..., 3] = np.where(T & ~keep, np.where((on > .5) & (e > 0), 140 + 115 * op, 0), s.f[..., 3])
@sp('yuuzen')
def _(s): s.fold(1, 200, 850, .45, .5, 200); s.fold(-1, 500, 850, .5, .4, 200); s.fold(-1, 300, 498, .6, .5)
@sp('akaharayakko')
def _(s): s.fold(1, 250, 830, .5, .45, 180); s.fold(-1, 465, 822, .55, .35, 180, .72); s.fold(-1, 240, 463, .6, .5)
@sp('akahimeji')
def _(s): s.fold(1, 300, 540, .4, .55, 50); s.squash(.88)
@sp('indohimeji')
def _(s): pass
@sp('nunosarashi')
def _(s): s.erase([(80, 418), (112, 398), (178, 408), (190, 440), (180, 470), (100, 470)]); m = (s.xx > 85) & (s.xx < 175) & (s.yy > s.cb[s.xx.astype(int)] + 2); s.f[m, 3] = 0
@sp('akaei2')
def _(s): s.fold(-1, 255, 440, .62, .45)
@sp('umeiromodoki')
def _(s): s.pect(k=.62, op=.6)
@sp('issentakasago')
def _(s): s.pect(col=(225, 230, 235), op=.03, ray=.18)
@sp('musujikoshoudai')
def _(s):
    s.fill(s.stroke([(196, 236), (202, 262), (206, 300), (212, 330), (206, 350)], 7)); s.fill(s.ell(66, 264, 9, 9))  # えらぶたの縁の筋と、鼻先の穴の筋
    s.fill(s.stroke([(150, 353), (185, 372), (215, 383), (250, 374)], 5))
    dk = (62, 44, 30)
    for P, w in ((((158, 271), (205, 270), (250, 273), (300, 281)), (6, 10, 12, 11)), (((112, 300), (160, 296), (215, 292), (290, 299)), (6, 10, 12, 12)), (((130, 322), (180, 315), (230, 311), (284, 316)), (6, 10, 12, 11)), (((160, 343), (200, 338), (240, 334), (276, 333)), (4, 9, 9, 6)),
                 (((56, 251), (76, 236), (100, 219), (128, 203)), (3, 8, 8, 6)), (((84, 222), (112, 201), (150, 181), (190, 170), (240, 168)), (3, 8, 9, 9, 8)), (((108, 196), (150, 170), (200, 154), (260, 146)), (3, 8, 9, 9)), (((40, 285), (66, 281), (96, 283)), (3, 7, 4))): s.paint(s.stroke(P, w, 2.2) * .86, dk, .6)
    q = s.j['pect']['px']; a = s.q[:, :q[2]]; a[..., :3] = np.array((236, 196, 38)) * np.clip(s.tex(a, 5), .8, 1.15)
    x, y, w, h = q; on = a[..., 3] > 100; M = np.zeros((s.h, s.w), bool); M[y:y + h, x:x + w] = on[:s.h - y]; r = s.b[..., 0] - s.b[..., 2]  # 体に描かれた胸びれも黄色だけに
    m = G((ndimage.binary_erosion(M, iterations=4)).astype(np.float32), 1.5); s.paint(m * (G((r > 70).astype(np.float32), 6) > .3), (236, 196, 38), .5)
@sp('yosujifuedai')
def _(s):
    bl = (s.b[..., 2] > s.b[..., 0] + 6); lab, n = ndimage.label(ndimage.binary_dilation(bl, iterations=2)); s._bl = lab
    m = ndimage.binary_dilation(bl, iterations=4) & (s.yy < np.interp(s.xx, [150, 200, 300, 400, 480, 560, 640, 760], [122, 118, 122, 127, 131, 140, 152, 170])) & (s.xx > 120) & (s.xx < 700)
    s.fill(m, frm=(0, -14))
@sp('kagamicho')
def _(s): x, y, r = s.eyepx(); m = (lum(s.b) < 150) & (s.xx > 135) & (s.xx < 206) & (s.yy > 322) & (s.yy < 446) & (np.hypot(s.xx - x, s.yy - y) > r * 1.12); s.fill(ndimage.binary_dilation(m, iterations=5) & (np.hypot(s.xx - x, s.yy - y) > r * 1.06), frm=(62, 0)); s.pect(col=(226, 222, 205), op=.12)
@sp('sudarecho')
def _(s): m = s.poly([(622, 330), (668, 330), (712, 400), (728, 470), (733, 520), (724, 538), (712, 520), (694, 460), (660, 400)], 7); s.paint(np.clip(m * 1.1, 0, 1), (12, 10, 14), .5)
@sp('segurocho')
def _(s):
    s.fill(s.ell(224, 352, 45, 45)); s.fill(s.poly([(208, 318), (222, 298), (240, 318)], 2)); s.paint(s.ell(224, 350, 34, 34), (225, 238, 240)); s.paint(s.ell(224, 350, 31, 31) , (214, 186, 70)); s.paint(s.ell(224, 350, 25, 25, 3), (26, 34, 44)); s.paint(s.ell(224, 350, 17, 17, 2), (4, 5, 8)); s.paint(s.ell(217, 341, 4, 3, 2) * .7, (190, 215, 225)); s.eye(224, 350, 33); s.pect(k=.62, op=.8)
@sp('kinchakudai2')
def _(s):
    s.fill(s.ell(694, 272, 48, 50)); xr = np.interp(s.yy, [380, 430, 470, 520, 580, 660], [470, 462, 458, 458, 462, 470])
    br = (lum(s.b) > 52) & (s.xx > np.interp(s.yy, [420, 480, 520], [395, 380, 330])) & (s.xx < xr - 6) & (s.yy > 415) & (s.yy < 625); s.fill(ndimage.binary_dilation(br, iterations=2))
    s.paint(s.poly([(322, 500), (352, 486), (392, 470), (400, 430), (456, 430), (452, 520), (456, 640), (322, 640)], 5), (36, 19, 12), .5); s.j['nofill'] = 1; s.pect(k=.8, col=(210, 205, 195), op=.03, ray=.15)
    for r in 'bf':  # 写真：帯は上ほど橙がかった褐色、下は黒褐色。3 本目は太く、背びれの先からしりびれの縁まで続く
        a = getattr(s, r); L = lum(a); dk = 1 - ss(L, 62, 120); up = 1 - ss(s.yy, 200, 520); m = dk * up * (s.xx > 215) * (s.xx < 1000) * .75; c = np.array((176, 96, 22), np.float32) * (.35 + L / 75)[..., None]; a[..., :3] = a[..., :3] * (1 - m[..., None]) + c * m[..., None]
    L = np.interp(s.yy, [30, 90, 200, 330, 450, 560, 640, 700, 760], [470, 500, 560, 592, 600, 620, 650, 680, 720]); R = np.interp(s.yy, [30, 90, 200, 330, 400, 450, 520, 600, 680, 730], [700, 742, 758, 742, 712, 700, 712, 745, 775, 770]); m = ss(s.xx, L - 9, L + 9) * (1 - ss(s.xx, R - 12, R + 12)) * ss(s.yy, 95, 150) * (1 - ss(s.yy, 690, 745))
    g = ss(s.yy, 120, 640)[..., None]; s.paint(m * .93, np.array((186, 104, 20)) * (1 - g) + np.array((30, 17, 12)) * g, .7)
@sp('chouchouuo')
def _(s): s.pect(col=(240, 206, 60), op=.3)
@sp('chouhan')
def _(s): s.rot(5, 420, 380); s.pect(col=(240, 190, 60), op=.12)
@sp('hatatatedai')
def _(s):
    e = np.interp(s.yy, [250, 300, 340, 380, 420, 460, 500, 515], [262, 276, 288, 301, 315, 332, 352, 362]); m = s.poly([(196, 268), (376, 268), (384, 430), (300, 440), (205, 430)], 3); d = 1 - ss(s.xx, e - 2.5, e + 2.5); s.paint(m * d, (22, 14, 12), .0); s.paint(m * (1 - d), (232, 232, 236), .0)
    n = np.random.default_rng(3).normal(0, 1, (s.h, s.w)); n = G(n, 1.4) * 14
    for a in (s.b, s.f): a[..., :3] += (m * n)[..., None] * np.where(d > .5, .35, 1)[..., None]
    s.j['nofill'] = 1; s.pect(k=.9, col=(222, 226, 228), op=.04)
@sp('hanagurocho')
def _(s): s.paint(s.stroke([(236, 236), (262, 196), (298, 158), (338, 124), (372, 102)], (7, 14, 15, 14, 7), 2), (198, 104, 10), .7)
@sp('benigonbe')
def _(s):
    s.erase([(40, 60), (190, 60), (182, 186), (150, 196), (118, 204), (92, 222), (72, 250), (40, 250)]); t = s.ct.copy(); g = np.arange(s.w); a, b = 46, 262
    P = np.array([(a, t[a]), (70, 262), (95, 230), (125, 206), (165, 187), (210, 170), (b, t[b])]); C = s.curve(P); C = C[np.argsort(C[:, 0])]; t[a:b] = np.maximum(t[a:b], np.interp(g[a:b], C[:, 0], C[:, 1])); s.setline(t); m = (s.xx < 262) & (s.yy < t[s.xx.astype(int)] - 1); s.f[m, 3] = 0
    s.fill(s.poly([(100, 224), (128, 205), (176, 184), (196, 196), (176, 206), (150, 212), (120, 222)], 1) * (np.hypot(s.xx - s.eyepx()[0], s.yy - s.eyepx()[1]) > s.eyepx()[2] * 1.75))
    s.pect(k=.64); t = s.ct; P = [(x, t[x] + o) for x, o in ((300, 14), (380, 16), (460, 17), (540, 17), (610, 17), (680, 15), (740, 11), (790, 8))]; s.paint(np.clip(G(s.stroke(P, (18, 26, 30, 30, 30, 28, 22, 10), 8), 3) * .94, 0, 1), (24, 12, 14), .5)
@sp('onihatatate')
def _(s):
    f = s.f; on = f[..., 3] > 100; g = np.arange(s.w)
    top = np.interp(g, [0, 330, 360, 400, 450, 500, 560, 610, 640, 700], [0, 66, 60, 62, 70, 82, 104, 138, 168, 196]); f[(s.yy < top[g][s.xx.astype(int)]) & (s.xx > 330), 3] = 0; 
    m = (s.yy < top[s.xx.astype(int)] + 34) & (s.yy >= top[s.xx.astype(int)]) & (s.xx > 385); yl = np.array((238, 196, 20)); w = m * ss(s.xx, 385, 430) * (lum(f) > 170) * ((f[..., 0] - f[..., 2]) < 90); s.fill(np.zeros_like(s.xx) + (w > .3)); s.paint(w * .9, yl, .5)
    P = s.curve([(232, 122), (262, 84), (318, 46), (392, 24), (470, 20), (548, 34)]); n = len(P); t = np.linspace(0, 1, n); W = 26 * (1 - t) ** .8 + 3; m = np.zeros((s.h, s.w), np.float32); d, k = cKDTree(P).query(np.stack([s.xx, s.yy], -1).reshape(-1, 2)); d = d.reshape(s.h, s.w); k = k.reshape(s.h, s.w); m = d < W[k] / 2
    c = np.array((238, 240, 242)) * (1 - .22 * np.clip(d / (W[k] / 2) - .55, 0, 1)[..., None]) * (.96 + .04 * np.cos(d * 1.5))[..., None]; f[m, :3] = c[m]; f[m, 3] = 255; s.b[m, :3] = c[m]
    w = s.poly([(214, 128), (246, 108), (240, 170), (236, 262), (218, 262), (220, 190)], 2.5); s.paint(w, (236, 238, 240), .35)
@sp('amicho')
def _(s): s.erase([(838, 300), (846, 262), (872, 214), (892, 200), (900, 226), (880, 250), (862, 282)]); s.erase([(842, 376), (866, 388), (902, 428), (890, 450), (872, 436), (856, 402)]); s.pect(col=(236, 214, 70), op=.08)
@sp('fuurai')
def _(s):
    s.fill(s.ell(815, 163, 44, 40)); s.erase([(860, 60), (980, 60), (980, 180), (905, 180), (884, 152), (862, 132)])
    X, Y = s.xx, s.yy; pale = (238, 234, 196)
    for r in 'bf':  # 地色は淡いクリーム、縞は細い灰色。後ろの黄は背びれ・しりびれだけ
        a = getattr(s, r); L = lum(a); sat = a[..., 0] - a[..., 2]; rear = ss(X, 440, 560) * (1 - ss(X, 760, 800)); m = ss(sat, 40, 110) * rear * ss(Y, 95, 150) * (1 - ss(Y, 540, 600)) * (X < 800); a[..., :3] = a[..., :3] * (1 - m[..., None]) + np.array(pale) * m[..., None]
        m = ss(L, 120, 190) * (X > 215) * .5; a[..., :3] = a[..., :3] * (1 - m[..., None]) + a[..., :3] * np.array((1, .985, .86)) * m[..., None]
    for q in range(5): x = 470 + q * 38; s.paint(s.stroke([(x, 238 - q * 25), (x + 34, 176 - q * 14), (x + 86, 128 - q * 4)], 5, 2.5) * .72, (112, 104, 100))
    for q in range(4): x = 520 + q * 44; s.paint(s.stroke([(x, 244 - q * 28), (x + 90, 300 - q * 25), (770 + q * 6, 420 - q * 34)], (5, 5, 3), 2.5) * .7, (112, 104, 100))
    s.paint(s.poly([(742, 60), (800, 70), (884, 110), (900, 170), (886, 250), (860, 320), (836, 330), (846, 250), (840, 170), (800, 110)], 3), (240, 196, 14), .6)
    s.paint(s.stroke([(640, 66), (720, 86), (786, 124), (822, 186), (830, 262), (812, 330), (806, 392), (808, 430), (790, 486), (770, 540)], (8, 28, 36, 36, 32, 28, 26, 26, 24, 8), 3), (12, 10, 10), .4)
    s.paint(s.stroke([(934, 262), (942, 330), (944, 400), (936, 470), (924, 512)], (16, 24, 26, 24, 14), 3), (12, 10, 10), .4); m = (X > 962) & (s.f[..., 3] > 100); s.f[m, 3] = np.minimum(s.f[m, 3], 140 + 115 * .35); s.pect(k=.75, col=(236, 234, 220), op=.04, ray=.15); s.j['nofill'] = 1
@sp('aonomehata')
def _(s):
    x = s.xx; t = ss(x, 60, 520)[..., None]; base = np.array((40, 62, 66)) * (1 - t) + np.array((122, 132, 24)) * t; dn = ss((s.yy - s.ct[x.astype(int)]) / np.maximum(20, (s.cb - s.ct)[x.astype(int)]), .5, 1.05)[..., None]; base = base * (1 - .35 * dn)
    ct, cb = s.ct[x.astype(int)], s.cb[x.astype(int)]; H = np.maximum(20, cb - ct); fin = np.maximum(ss(ct + 6 - s.yy, 0, 26) * (x > 470), ss(s.yy - cb + 4, 0, 18) * (x > 300)); fin = np.maximum(fin, ss(x, 850, 905)); fin = np.clip(fin, 0, 1)[..., None]; base = base * (1 - fin) + np.array((34, 26, 118)) * fin
    for r in 'bf':
        a = getattr(s, r); L = lum(a); loc = G(L, 14) + 6; sp_ = np.clip((a[..., 2] - G(a[..., 2], 9)) / 38, 0, 1) * (L > loc * 1.05); d = np.clip(L / loc, .35, 1.35); c = base * d[..., None]; a[..., :3] = c * (1 - sp_[..., None]) + np.array((104, 168, 226)) * sp_[..., None]
    ex, ey, er = s.eyepx(); s.paint(s.ell(ex, ey, er * 1.05), (58, 54, 40)); s.paint(s.ell(ex, ey, er * .62), (6, 7, 9)); s.paint(s.ell(ex - er * .25, ey - er * .3, 3, 2.4), (170, 185, 190)); q = s.j['pect']['px'][2]; a = s.q[:, :q]; L = lum(a); u = np.clip(np.arange(q) / q * 1.6, 0, 1)[None, :, None]; c = np.array((70, 74, 50)) * (1 - u) + np.array((44, 32, 150)) * u; a[..., :3] = c * np.clip(L / (G(L, 10) + 6), .7, 1.4)[..., None]
@sp('chouchoukoshoudai')
def _(s):
    s.erase([(438, 400), (480, 400), (480, 450), (452, 452), (440, 430)])
    q = s.j['pect']['px']; pm = np.zeros((s.h, s.w), np.float32); x, y, w, h = q; pm[y:y + h, x:x + w] = (s.q[:, :w, 3] > 100)[:s.h - y]; body = s.b.copy(); sil = s.f[..., 3] > 100; M = ndimage.binary_dilation(pm > 0, iterations=5)
    L = lum(s.f); loc = G(L * sil, 11) / np.maximum(G(sil.astype(np.float32), 11), .05); dk = (L < loc * .72) & sil & ~M & (s.xx > 40); lab, n = ndimage.label(ndimage.binary_opening(dk)); sz = np.bincount(lab.ravel()); C = np.array(ndimage.center_of_mass(dk, lab, np.arange(1, n + 1))); C = C[(sz[1:] > 14) & (sz[1:] < 900)]
    rng = np.random.default_rng(5); T = cKDTree(C); add = []  # 点のない所（胸びれの下・顔）にも、同じ間隔で点を置く
    for _ in range(9000):
        yx = rng.uniform((60, 45), (400, 900)); i = tuple(yx.astype(int))
        if sil[i] and s.ct[i[1]] < yx[0] < s.cb[i[1]] and T.query(yx)[0] > 15.5 and all(np.hypot(*(yx - a)) > 15.5 for a in add): add.append(yx)
    C = np.vstack([C] + ([add] if add else [])); d, _ = cKDTree(C).query(np.stack([s.yy + G(rng.normal(0, 1, s.xx.shape), 3) * 9, s.xx + G(rng.normal(0, 1, s.xx.shape), 3) * 9], -1).reshape(-1, 2), k=2); e = ((d[:, 1] - d[:, 0]) / 2).reshape(s.h, s.w)
    v = (s.yy - s.ct[s.xx.astype(int)]) / np.maximum(20, (s.cb - s.ct)[s.xx.astype(int)]); net = 1 - ss(e, 1.5, 3.4); far = ss(d[:, 0].reshape(s.h, s.w), 9.5, 12.5); net = np.maximum(net, far)
    low = ss(v + G(rng.normal(0, 1, s.xx.shape), 12) * 1.2, .62, .84) * ss(s.xx, 190, 300) * (1 - ss(s.xx, 640, 760)); fin = np.clip(np.maximum(ss(-v, .0, .1), ss(v, .98, 1.1)) * (s.xx > 280), 0, 1) * (1 - ss(s.xx, 780, 820))
    hd = 1 - ss(s.xx, 60, 260); cream = np.array((226, 222, 172))[None, None] * (1 - .1 * v.clip(0, 1)[..., None]); cream = cream * (1 - ss(s.xx, 780, 860)[..., None]) + np.array((206, 208, 214)) * ss(s.xx, 780, 860)[..., None]; cream = cream * (1 - fin[..., None]) + np.array((150, 140, 150)) * fin[..., None]
    spot = np.array((34, 26, 26)) * (1 - hd[..., None] * .2) + 0; belly = np.array((92, 78, 90)); t = np.clip(s.tex(s.b, 6), .85, 1.15); c = spot * (1 - net[..., None]) + cream * net[..., None]; c = c * (1 - low[..., None]) + (belly * (1 + .1 * (net[..., None] - .5))) * low[..., None]
    x0, y0, r = s.eyepx(); lip = np.maximum(s.poly([(20, 250), (60, 262), (112, 305), (150, 345), (200, 372), (180, 400), (20, 400)], 9), s.ell(x0, y0, r * 1.25, soft=4))[..., None]
    for a in 'bf': A = getattr(s, a); A[..., :3] = A[..., :3] * lip * np.where(s.ell(x0, y0, r * 1.25)[..., None] > .3, 1, np.array((.86, .8, .84))) + np.clip(c * t, 0, 255) * (1 - lip)
    a = s.q[:, :w]; L = lum(a); a[..., :3] = np.array((58, 46, 54)) * np.clip(L / (G(L, 9) + 8), .7, 1.4)[..., None]; s.j['nofill'] = 1
@sp('hoshigonbe')
def _(s):
    X, Y = s.xx, s.yy; ct, cb = s.ct[X.astype(int)], s.cb[X.astype(int)]; v = (Y - ct) / np.maximum(20, cb - ct); T = np.clip((lum(s.b) + 20) / (G(lum(s.b), 5) + 20), .8, 1.2)
    K = [(-.1, (150, 112, 88)), (.05, (176, 146, 100)), (.17, (224, 212, 130)), (.3, (188, 138, 92)), (.45, (176, 118, 92)), (.58, (222, 170, 84)), (.68, (240, 206, 104)), (.82, (214, 138, 62)), (1.05, (206, 128, 82))]; vs = [k for k, _ in K]
    body = np.stack([np.interp(v, vs, [c[i] for _, c in K]) for i in range(3)], -1); rng = np.random.default_rng(2); body *= (1 + .05 * np.cos(v * 62 + G(rng.normal(0, 1, v.shape), 14) * 14))[..., None]
    head = np.array((196, 168, 184)) * (1 - .12 * v.clip(0, 1))[..., None]; h = 1 - ss(X + 26 * np.sin(v * 3), 235, 330); col = body * (1 - h[..., None]) + head * h[..., None]; C = []  # 頭の黒い点
    for _ in range(4000):
        x, y = rng.uniform(48, 345), rng.uniform(50, 335); g = int(x); f = (y - s.ct[g]) / max(20, s.cb[g] - s.ct[g]); gap = 11 + 7 * (x - 40) / 200
        if .02 < f < .97 and (x < 265 or f < .35) and all(np.hypot(x - a, y - b) > gap for a, b, _ in C): C.append((x, y, 2.4 + 2.2 * (x - 40) / 240 + rng.uniform(-.5, .5)))
    for x, y, r in C:
        if x > 285: r *= .7
        m = s.ell(x, y, r, r, 1.4) * .93; col = col * (1 - m[..., None]) + np.array((58, 26, 34)) * m[..., None]
    ex, ey, er = s.eyepx(); E = s.ell(ex, ey, er * 1.35, soft=3)[..., None]; q = ((v > 0) & (v < 1) & (X < 815)).astype(np.float32); q = G(q, 1.2)[..., None]; fin = np.array((206, 160, 140)) * np.clip((lum(s.f) + 10) / (G(lum(s.f), 9) + 10), .75, 1.25)[..., None]; tl = ss(X, 770, 850)[..., None]
    s.f[..., :3] = (col * T[..., None]) * q * (1 - tl) + fin * (1 - q * (1 - tl)); s.b[..., :3] = col * T[..., None] * (1 - tl) + fin * tl
    for a in (s.b, s.f): m = s.ell(ex, ey, er * 1.25)[..., None]; a[..., :3] = a[..., :3] * (1 - m) + np.array((206, 120, 96)) * m; m = s.ell(ex, ey, er * .95)[..., None]; a[..., :3] = a[..., :3] * (1 - m) + np.array((116, 58, 52)) * m; m = s.ell(ex, ey, er * .62)[..., None]; a[..., :3] = a[..., :3] * (1 - m) + np.array((8, 8, 14)) * m
    s.fold(1, 230, 790, .42, .5, 100); s.pect(col=(222, 160, 118), op=.3); s.j['nofill'] = 1
@sp('hanabirautsubo')
def _(s):
    x, y, r = s.eyepx(); r = max(r, 8.5); s.paint(s.ell(x, y, r * 1.2, soft=2), (30, 20, 16)); s.paint(s.ell(x, y, r, soft=1.2), (214, 196, 150)); s.paint(s.ell(x, y, r * .55, soft=1), (4, 4, 6)); s.eye(x, y, r)
@sp('hanahige')
def _(s):
    """口を閉じた絵の吻は使わず、あご・鼻の飾りの絵を 3 段目に描く（形は src/fish/jaw.ts）"""
    c = 134; s.f[:, :c + 14, 3] = 0; H = 64; q = np.zeros((H, s.w, 4), np.float32); y, x = np.mgrid[0:H, 0:160].astype(np.float32); rng = np.random.default_rng(1); n = G(rng.normal(0, 1, (H, 160)), 2) * 9
    a = np.array((246, 170, 26)) * (1 - x[..., None] / 160) + np.array((250, 206, 34)) * (x[..., None] / 160); v = (y % 32) / 32; a *= (1.08 - .3 * np.where(y < 32, v, 1 - v))[..., None]; a[..., :3] += n[..., None]; q[:, :160, :3] = a
    y, x = np.mgrid[0:H, 0:64].astype(np.float32); r = .5 + .5 * np.cos((x - 32) / (.35 + .65 * (1 - y / H)) * .55); l = np.array((252, 214, 40)) * (1 - .3 * (y / H))[..., None] * (.8 + .22 * r)[..., None]; q[:, 164:228, :3] = l; q[:, :230, 3] = 255
    q[:, 232:296, :3] = np.array((214, 138, 70)); q[:, 232:296, 3] = 255; s.q = q; ex, ey, er = s.eyepx(); s.eye(ex, ey, er * 1.1)
    s.j['jaw'] = dict(x=c, up=50, lo=66, a=[.24, .3], px=dict(jaw=[0, 0, 160, H], leaf=[164, 0, 64, H], **{'in': [232, 0, 64, H]}))
@sp('reefstingray')
def _(s):
    """素材が斜めから撮った絵（裏面が見える）なので、真上から見た左右対称の絵を描き直す。地の質感と青い点の色は素材から"""
    w, h = s.w, s.h; cy = h / 2; rng = np.random.default_rng(11); X, Y = s.xx, s.yy
    xs = [30, 36, 60, 110, 180, 260, 340, 420, 490, 540, 572, 590, 620, 700, 800, 900, 960, 992]; hw = [0, 30, 82, 142, 192, 220, 226, 208, 168, 118, 66, 40, 27, 21, 17, 12, 8, 1]
    from scipy.interpolate import PchipInterpolator
    g = np.arange(w); W = np.where((g >= 30) & (g <= 992), PchipInterpolator(xs, hw)(np.clip(g, 30, 992)), 0); W1 = W[X.astype(int)]; d = np.abs(Y - cy); v = d / np.maximum(1, W1)
    n = G(rng.normal(0, 1, (h, w)), 1.2) * 8 + G(rng.normal(0, 1, (h, w)), 9) * 70 + G(rng.normal(0, 1, (h, w)), 30) * 160; base = np.array((168, 132, 62)) * (1 + n / 255)[..., None]; base *= (1.06 - .22 * ss(v, .55, 1.) - .1 * np.exp(-(d / 60) ** 2) * (X > 200))[..., None]
    P = []; blue = np.array((38, 104, 226))
    for _ in range(30000):
        x, y = rng.uniform(44, 575), rng.uniform(20, h - 20); e = abs(y - cy) / max(1, np.interp(x, xs, hw))
        if e > .93 or (x > 430 and abs(y - cy) < 34) or (120 < x < 215 and 18 < abs(y - cy) < 66): continue
        r = (4.2 + 5.4 * np.exp(-((x - 330) / 170) ** 2)) * (1 - .55 * e ** 3) * rng.uniform(.8, 1.15)
        if all(np.hypot(x - a, y - b) > 2.1 * (r + c) for a, b, c in P): P.append((x, y, r))
    for x, y, r in P: m = s.ell(x, y, r * 1.12, r, 1.6)[..., None]; m2 = s.ell(x, y, r * 1.5, r * 1.4, 3)[..., None] * .35; base = base * (1 - m2) + base * .6 * m2; base = base * (1 - m) + blue * m
    for sg in (1, -1):
        m = s.stroke([(470, cy + sg * 13), (560, cy + sg * 15), (640, cy + sg * 13), (800, cy + sg * 9.5), (960, cy + sg * 4)], (5, 10, 10, 9, 3), 2)[..., None]; base = base * (1 - m) + blue * m
        m = s.ell(196, cy + sg * 44, 24, 15, 5)[..., None]; base = base * (1 - .75 * m) + np.array((58, 42, 24)) * .75 * m; m = s.ell(172, cy + sg * 44, 20, 18, 3)[..., None]; base = base * (1 - m) + np.array((196, 158, 58)) * m; m = s.ell(170, cy + sg * 51, 11, 6.5, 2)[..., None]; base = base * (1 - m) + np.array((12, 12, 14)) * m; m = s.ell(170, cy + sg * 46, 14, 3, 2)[..., None]; base = base * (1 - m) + np.array((150, 116, 40)) * m
    a = 255 * np.clip(W1 - d + .5, 0, 1); s.b[..., :3] = base; s.b[..., 3] = 255; s.f[..., :3] = base; s.f[..., 3] = a; s.j['pect'] = None; s.q = s.q[:0]
    g2 = np.linspace(31, 990, 81); W2 = np.interp(g2, g, W); s.j['stations'] = [[float(s.p['left'] - u * s.k), float(s.p['top'] - (cy - q) * s.k), float(s.p['top'] - (cy + q) * s.k)] for u, q in zip(g2, np.maximum(W2, 1))]; s.j['snout'], s.j['tail'] = s.j['stations'][0][0], s.j['stations'][-1][0]; s.eye(170, cy, 10)
@sp('ayameebisu')
def _(s):
    """体の段に混ざっていた背びれ・しりびれをひれへ移す（輪郭を背の線に直し、ひれの段を魚の全体にする）"""
    on = s.b[..., 3] > 100; f = np.where(on[..., None], s.b, s.f); s.f = f; s.f[..., 3] = np.where((s.f[..., 3] > 100), 255, 0); g = np.arange(s.w)
    s.erase([(0, 150), (125, 196), (125, 215), (60, 262), (0, 290)]); t = np.interp(g, [30, 60, 120, 200, 280, 340, 450, 560, 650, 720, 770, 800], [300, 258, 208, 168, 142, 134, 130, 142, 172, 214, 250, 260]); b = np.interp(g, [30, 120, 220, 330, 460, 580, 660, 720, 770, 800], [322, 384, 418, 440, 424, 420, 392, 352, 338, 336]); s.setline(G(t, 8), G(b, 8)); st = s.j['stations']
    x0, x1 = 30, 790; xs = np.linspace(x0, x1, 81); s.j['stations'] = [[float(s.p['left'] - u * s.k), float(s.p['top'] - np.interp(u, g, G(t, 8)) * s.k), float(s.p['top'] - np.interp(u, g, G(b, 8)) * s.k)] for u in xs]; s.j['snout'], s.j['tail'] = s.j['stations'][0][0], s.j['stations'][-1][0]; s.line()
    s.b = s.f.copy(); s.b[..., 3] = 255; s.f[(s.xx < 285) & (s.yy < s.ct[s.xx.astype(int)] - 1), 3] = 0; s.j['srcfin'] = 1; s.j['finop'] = 1; s.eye(131, 253, 34); s.q[..., 3] = np.where(s.q[..., 3] > 100, 200, 0)
@sp('kirinmino')
def _(s):  # 写真：太い暗赤褐色の帯と細い白い線、白い短い顔、尾は点の入った透ける膜。扇の絵は fan.py（fan.json の art）
    for r in 'bf':
        a = getattr(s, r); L = lum(a); lo = G(L, 14); d = ss(L / np.maximum(lo, 20), 1.22, .98); d = G(np.maximum(d, ndimage.grey_dilation(d, size=(5, 5)) * .9), 1.1); m = ((s.xx < 800) & (s.xx > 40) & (s.yy > 270) & (s.yy < 640)).astype(np.float32); m = G(m, 6)
        face = 1 - ss(s.xx + .35 * (s.yy - 420), 70, 175); c = np.array((96, 40, 30)) * d[..., None] + np.array((236, 222, 208)) * (1 - d[..., None]); fc = np.array((240, 218, 204)) * (1 - .3 * d[..., None]) + np.array((214, 130, 90)) * .3 * d[..., None]; c = c * (1 - face[..., None]) + fc * face[..., None]; c = c * np.clip(L / np.maximum(G(L, 3), 10), .8, 1.2)[..., None]
        ex, ey, er = s.eyepx(); m = m * (1 - s.ell(ex, ey, er * 1.05, soft=5)); a[..., :3] = a[..., :3] * (1 - m[..., None] * .92) + c * m[..., None] * .92

@sp('misujicho')
def _(s):  # 背びれ・しりびれと尾の付け根のすき間に残った、素材の背景の汚れ
    s.erase([(838, 226), (848, 193), (870, 193), (870, 226), (852, 240), (830, 251), (812, 260), (822, 244)]); s.erase([(830, 345), (856, 361), (870, 376), (858, 376), (843, 378), (838, 362)])

if __name__ == '__main__':
    for i in (sys.argv[3].split(',') if len(sys.argv) > 3 else S): p = Plate(sys.argv[1], i); S[i](p); p.save(sys.argv[2]); print(i, end=' ', flush=True)
    print()
