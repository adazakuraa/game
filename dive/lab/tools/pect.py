#!/usr/bin/env python3
"""胸びれの作り直し：体の縞や斑点ごと多角形に切り抜いた絵の代わりに、付け根から広がる鰭条と膜の胸びれを、
種ごとの形・長さ・向き・色（pect.txt）で描く。touch.py の後に 1 回だけ掛ける。
板の 3 段目は「新しい胸びれ」の下に「前の胸びれの型」（体に描かれた胸びれを消す時の型。json の fill）を置く。
使い方: pect.py <板のフォルダ> <出力> [id,...]"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))

def table():
    T = {}
    for l in open(os.path.join(HERE, 'pect.txt')):
        q = l.split('#')[0].split()
        if not q: continue
        o = dict(shape=q[1], len=float(q[2]), ang=q[3], col=[float(v) for v in q[4].split(',')], op=float(q[5]))
        for e in q[6:]:
            k, _, v = e.partition('='); o[k] = [float(x) for x in v.split(',')] if v else True
        T[q[0]] = o
    return T

def one(i, o, src, out):
    j = json.load(open(f'{src}/{i}.json')); a = np.array(Image.open(f'{src}/{i}.webp').convert('RGBA')); p = j['plate']; w, h = p['w'], p['h']; assert not j.get('pgen'), i + ' はもう掛けてある'
    k, ky = (p['left'] - p['right']) / w, (p['top'] - p['bottom']) / h; Lp = (j['stations'][0][0] - j['stations'][-1][0]) / k; X = lambda x: (p['left'] - x) / k; Y = lambda y: (p['top'] - y) / ky
    old = None; q = j.get('pect')
    if 'at' in o: hx, hy = o['at']
    else:
        b = a[2 * h:, :q['px'][2], 3] > 150; H0, W0 = b.shape; bw, bh = (q['x0'] - q['x1']) / k, (q['y0'] - q['y1']) / ky; hx, hy = X(q['x0']), Y(q['hy']); old = (b, q['px'])
        ys, xs = np.nonzero(b); f = xs < max(3, W0 * .12); hy = float(Y(q['y0']) + ys[f].mean() / H0 * bh) if f.any() else hy  # 付け根：前の絵の左の縁の中ほど
        dx, dy = xs / W0 * bw, hy - (Y(q['y0']) + ys / H0 * bh)
        if o['ang'] == 'a': o['ang'] = np.degrees(np.arctan2(dy.mean(), max(1, dx.mean())))
        if not o['len']: o['len'] = np.percentile(np.hypot(dx, dy), 99.5) / Lp
    A = np.clip(float(o['ang']), -75, 45); R = o['len'] * Lp; sh = o['shape']; SC = min(2.2, max(1.1, 210 / R))
    sp, base, n = dict(r=(46, .2, 17), t=(36, .15, 16), f=(12, .09, 15))[sh]  # 開き（度・片側）、付け根の幅、条の数
    u = np.linspace(0, 1, 260); t = np.linspace(0, 1, 260); prof = dict(r=lambda u: .78 + .22 * np.sin(np.pi * np.clip(u * .92 + .1, 0, 1)) - .1 * u ** 3, t=lambda u: np.interp(u, [0, .1, .3, .6, .85, 1], [.93, 1, .95, .76, .58, .46]), f=lambda u: np.interp(u, [0, .08, .25, .5, .8, 1], [.97, 1, .84, .6, .4, .3]))[sh](u)
    ang = np.radians(A + sp * (1 - 2 * u)); root = np.stack([np.abs(u - .5) * -0 + 0 * u, (u - .5) * base * R], -1); U, T = np.meshgrid(u, t, indexing='ij')
    bend = dict(r=.1, t=.12, f=.2)[sh]; an = ang[:, None] - bend * T * (1 if A > -40 else .4)  # 条は先でわずかに下へ反る
    r = prof[:, None] * R * T; px = r * np.cos(an); py = root[:, 1][:, None] - r * np.sin(an); px = np.maximum(px, 0)
    y0, y1, x1 = py.min() - 2, py.max() + 2, px.max() + 2; W, H = int(np.ceil(x1 * SC)), int(np.ceil((y1 - y0) * SC)); W = min(W, w)
    yy, xx = np.mgrid[0:H, 0:W]; d, ix = cKDTree(np.stack([px.ravel(), py.ravel()], -1)).query(np.stack([(xx.ravel() + .5) / W * x1, (yy.ravel() + .5) / H * (y1 - y0) + y0], -1)); u1, t1 = U.ravel()[ix].reshape(H, W), T.ravel()[ix].reshape(H, W); d = d.reshape(H, W) * SC
    rr = R * prof[(u1 * 259).astype(int)]; ph = u1 * (n - 1); c1 = np.abs(ph - np.round(ph)); wide = np.radians(2 * sp) * rr * np.maximum(t1, .05) / (n - 1) * SC  # 条の間隔（画素）
    split = np.clip((t1 - .5) / .3, 0, 1); off = .17 * split; c2 = np.abs(c1 - off)  # 条は中ほどから 2 本に分かれる
    ray = np.exp(-(c2 * wide / np.maximum(1.1, .16 * wide)) ** 2) * (1 - .45 * t1); scal = .014 * (.5 - np.cos(ph * 2 * np.pi) * .5); edge = np.clip((1 - scal - .01 - t1) * rr * SC / 1.4 + .5, 0, 1) if sh != 'f' else np.clip((.985 - t1) * rr * SC / 1.4 + .5, 0, 1); on = (d < 1.6) * edge
    side = np.clip(np.minimum(u1, 1 - u1) * wide * (n - 1) / 1.5 + .4, 0, 1); on = on * side
    C = np.array(o['col'], np.float32)[None, None] * np.ones((H, W, 1)); mix = lambda C, c, m: C * (1 - m[..., None]) + np.array(c, np.float32) * m[..., None]
    sm = lambda x, a, b: (lambda v: v * v * (3 - 2 * v))(np.clip((x - a) / (b - a), 0, 1)); solid = 1 - sm(t1, .08, .34); op = o['op'] + (1 - o['op']) * np.maximum(ray * (.34 + .5 * o['op']), solid * (.55 if 'base' not in o else .9) * (1 if o['op'] > .15 else .5))
    if 'base' in o: C = mix(C, o['base'], 1 - sm(t1 + .04 * np.cos(ph * 2 * np.pi), .1, .24))
    if 'tip' in o: m = sm(t1, .84, .92); C = mix(C, o['tip'], m); op = np.maximum(op, m * .85)
    if 'edge' in o: m = 1 - sm(u1, .05, .1); C = mix(C, o['edge'], m); op = np.maximum(op, m)
    lead = (1 - sm(u1, .02, .09)) * (1 - t1 * .5); op = np.maximum(op, lead * (.35 + .5 * o['op'])); C = C * (1 + (.2 if np.mean(o['col']) < 150 else .1) * ray - .1 * (1 - ray) * o['op'] - .08 * t1)[..., None]
    fin = np.concatenate([C.clip(0, 255), np.where(on > .5, 140 + 115 * np.clip(op, 0, 1), on * 200)[..., None]], -1)
    band = np.zeros((H, w, 4), np.uint8); band[:, :W] = fin; rows = [a[:2 * h], band]
    if old is None:  # 部品の無かった種：新しい胸びれの形を、体に描かれた胸びれを消す型にする
        m = np.zeros((h, w), bool); g = on > .5; Yp, Xp = np.nonzero(g); m[np.clip((Yp / SC + y0 + hy).astype(int), 0, h - 1), np.clip((Xp / SC + hx).astype(int), 0, w - 1)] = True; m = ndimage.binary_dilation(m, iterations=3)
        ys, xs = np.nonzero(m); fx, fy = xs.min(), ys.min(); mk = m[fy:ys.max() + 1, fx:xs.max() + 1]
    else: mk, qp = old; fx, fy = qp[0], qp[1]; m = np.zeros((h, w), bool); e = mk[:max(0, h - fy), :max(0, w - fx)]; m[fy:fy + e.shape[0], fx:fx + e.shape[1]] = e
    st = np.array(j['stations']); s = np.argsort(X(st[:, 0])); xs = np.arange(w); ct, cb = np.interp(xs, X(st[s, 0]), Y(st[s, 1])), np.interp(xs, X(st[s, 0]), Y(st[s, 2]))
    if old is not None and j.get('srcfin') and 'cut' not in o:  # 体の外へはみ出した前の胸びれの絵を、ひれの段から消す
        yy = np.mgrid[0:h, 0:w][0]; z = ndimage.binary_dilation(m, np.ones((7, 7))) & ((yy > cb[None]) | (yy < ct[None])); rows[0][h:2 * h][z, 3] = 0
    if 'cut' in o: yy, xx = np.mgrid[0:h, 0:w]; z = ndimage.binary_dilation(m, iterations=9) & (yy > cb[None] - 1); rows[0][h:2 * h][z, 3] = 0
    if 'nofill' in o: j['nofill'] = 1
    if 'grow' in o:  # 体に描かれた付け根の残り（黒い点と白い縁が目のように見えた）まで、周りの色で埋める
        g = int(o['grow'][0]); m2 = ndimage.binary_dilation(m, np.hypot(*np.mgrid[-g:g + 1, -g:g + 1]) <= g); ys, xs = np.nonzero(m2); fx, fy = xs.min(), ys.min(); mk = m2[fy:ys.max() + 1, fx:xs.max() + 1]
    if not j.get('nofill'):
        mb = np.zeros((mk.shape[0], w, 4), np.uint8); mb[:, :mk.shape[1], 3] = mk * 255; rows.append(mb); j['fill'] = [int(fx), int(fy), mk.shape[1], mk.shape[0], H]
    x0, yt = p['left'] - hx * k, p['top'] - (hy + y0) * ky; j['pect'] = dict(x0=round(x0, 6), x1=round(x0 - x1 * k, 6), y0=round(yt, 6), y1=round(yt - (y1 - y0) * ky, 6), hx=round(x0, 6), hy=round(p['top'] - hy * ky, 6), px=[int(hx), max(0, int(hy + y0)), W, H]); j['pgen'] = 1
    if 'cut' in o:
        ys, xs = np.nonzero(rows[0][h:2 * h, :, 3] > 100); j['fins'].update(y1=round(p['top'] - min(h, ys.max() + 2) * ky, 5))
    r = np.concatenate(rows); p['ph'] = len(r) - 2 * h; Image.fromarray(r).save(f'{out}/{i}.webp', quality=90, method=4, exact=True); json.dump(j, open(f'{out}/{i}.json', 'w'), separators=(',', ':'), ensure_ascii=False)

if __name__ == '__main__':
    T = table()
    for i in (sys.argv[3].split(',') if len(sys.argv) > 3 else T): one(i, T[i], sys.argv[1], sys.argv[2])
    print('胸びれ', len(T))
