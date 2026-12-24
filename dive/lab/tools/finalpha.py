#!/usr/bin/env python3
"""ひれの透け具合を素材の写真から測り、板のひれの段・胸びれの段のアルファに入れる（2026-12-24）。

素材は無地の背景で撮った絵なので、透ける膜には背景の色が混ざって写っている。背景の色 B と画素の色 C から、
「これより薄いと色が作れない」最小の不透明度 a を求め（C = a F + (1-a) B、F は 0〜1）、背景の混ざりを引いた色 F に直す。
アルファの決まり：0＝ひれの外、140〜255＝ひれの中（不透明度 0〜1。形の切り抜きは今までどおり 0.5）。json に finop: 1 を付ける。
もう一度掛けない（srcfin.py で板を作り直したら、その後に 1 回だけ）。

使い方: finalpha.py <板のフォルダ> <出力> <素材フォルダ,素材フォルダ,...（先にある方を使う）> [id,id|all]
種ごとの扱いは finclass.json：solid＝透けない（肉質・厚い皮のひれ）、floor＝種ごとの最小の不透明度（無ければ grp＝群の既定）、
bodyline.json：体の輪郭の直し、cap＝膜の最大の不透明度（色の濃いひれも、わずかに向こうが透ける）
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
CLS = json.load(open(os.path.join(HERE, 'finclass.json')))
LINE = json.load(open(os.path.join(HERE, 'bodyline.json')))
CAT = {c['id']: c['grp'] for c in json.load(open(os.path.join(HERE, '..', 'catalog.json')))}
floor = lambda i: CLS['floor'].get(i, CLS['grp'].get(CAT.get(i, '-'), .75))
pfloor = lambda i: CLS['pect'].get(i, CLS['pgrp'].get(CAT.get(i, '-'), CLS['pgrp']['_']))
FLAT = {c['id'] for c in json.load(open(os.path.join(HERE, '..', 'catalog.json'))) if c.get('flat')}
A0, A1 = 140, 255

def lin(c): return np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
def srgb(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)

def bgcolor(f):
    im = np.array(Image.open(f).convert('RGB').resize((400, 260), Image.BOX)).astype(np.float32) / 255
    e = np.concatenate([im[:6].reshape(-1, 3), im[-6:].reshape(-1, 3), im[:, :6].reshape(-1, 3), im[:, -6:].reshape(-1, 3)])
    return np.median(e, 0)

def minop(C, B):
    """C を作れる最小の不透明度。B は 1 色か画素ごと"""
    up = (C - B) / np.maximum(1 - B, .04); dn = (B - C) / np.maximum(B, .04)
    dn = np.clip(dn, 0, 1) ** 2  # 背景よりわずかに暗いだけの所は、膜の陰（黒いひれは残る）
    return np.clip(np.maximum(up, dn).max(-1), 0, 1)

def shape(p, a):
    """素の値を見た目の不透明度へ。背景との差が小さい所ほど透け、骨・模様は濃く残る"""
    return p + (1 - p) * a

def bodymask(j):
    from PIL import ImageDraw
    p = j['plate']; w, h = p['w'], p['h']; st = j['stations']
    X = lambda x: (p['left'] - x) / (p['left'] - p['right']) * w
    Y = lambda y: (p['top'] - y) / (p['top'] - p['bottom']) * h
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).polygon([(X(s[0]), Y(s[1])) for s in st] + [(X(s[0]), Y(s[2])) for s in st[::-1]], fill=255)
    return np.array(im) > 0, (X(st[0][0]), X(st[-1][0]))

def bodyline(i, j, sil=None):
    """体の輪郭がひれの付け根まで含んでいる所を削る（ひれが厚い肉の塊になり、透けない）。
    bodyline.json：d＝背、a＝腹の線 [吻からの位置, 高さ]（体長の 1/10 が 1。高さは吻端の中心から）、end＝体の終わり（尾びれを含んでいた種）"""
    st = [list(q) for q in j['stations']]; x0, L = st[0][0], st[0][0] - st[-1][0]; ym = (st[0][1] + st[0][2]) / 2; f = LINE.get(i, {})
    s = np.array([(x0 - q[0]) / L for q in st]); t = np.array([q[1] for q in st]); b = np.array([q[2] for q in st])
    P = j['plate']; kp = (P['left'] - P['right']) / P['w']  # D・A：板の画素 [x, y] で書いた線
    f = dict(f); f.update({k.lower(): [[(x0 - (P['left'] - x * kp)) / L * 10, (P['top'] - y * kp - ym) / L * 10] for x, y in f[k]] for k in 'DA' if k in f})
    for k, sg in (('d', 1), ('a', -1)):
        if k in f:
            q = np.array(f[k]) / 10; y = np.interp(s, q[:, 0], q[:, 1]) * L + ym; m = (s >= q[0, 0]) & (s <= q[-1, 0])
            e = np.clip((s - q[0, 0]) / .06, 0, 1) if q[0, 0] > .1 else 1  # 始まりはなめらかにつなぐ
            if sg > 0: t = np.where(m, t + (np.minimum(t, y) - t) * e, t)
            else: b = np.where(m, b + (np.maximum(b, y) - b) * e, b)
    if 'end' in f:
        n = int(np.searchsorted(s, f['end'] / 10)); st, t, b, s = st[:n], t[:n], b[:n], s[:n]; j['tail'] = st[-1][0]
    if i not in FLAT:  # 尾柄へ向かって輪郭が再び膨らむ所（背びれ・しりびれの後ろの端）を消す
        k = int(max(np.searchsorted(s, .55), np.argmax(t))); t[k:] = np.minimum.accumulate(t[k:])
        k = int(max(np.searchsorted(s, .55), np.argmin(b))); b[k:] = np.maximum.accumulate(b[k:])
        bad = t - b < .01 * L; m = (t + b) / 2; t = np.where(bad, m + .005 * L, t); b = np.where(bad, m - .005 * L, b)
    if sil is not None and i not in FLAT and 'nonotch' not in f: t, b = notch(j, s, t, b, sil)
    j['stations'] = [[q[0], round(float(u), 6), round(float(v), 6)] for q, u, v in zip(st, t, b)]

def notch(j, s, t, b, sil):
    """背びれ・しりびれと尾びれの間の切れ込みで、体の輪郭が魚の外へ角ばって出ている所を、実際の尾柄までなめらかに絞る（ひれの「区切れ目」に見えていた）"""
    p = j['plate']; w, h = p['w'], p['h']; L = j['stations'][0][0] - j['stations'][-1][0]
    X = lambda q: (p['left'] - q) / (p['left'] - p['right']) * w; Y = lambda y: (p['top'] - y) / (p['top'] - p['bottom']) * h; U = lambda v: p['top'] - v / h * (p['top'] - p['bottom'])
    m = ndimage.binary_opening(sil, iterations=2); n = len(s); rt, rb = np.full(n, np.nan), np.full(n, np.nan)
    xs = np.clip([int(round(X(q[0]))) for q in j['stations']], 0, w - 1); k9 = int(np.searchsorted(s, .985)) - 1; cc = float(Y((t[k9] + b[k9]) / 2))
    col = np.flatnonzero(m[:, xs[k9]]);
    if not len(col): return t, b
    lab = np.split(col, np.flatnonzero(np.diff(col) > 1) + 1); run = min(lab, key=lambda q: abs((q[0] + q[-1]) / 2 - cc)); c = (run[0] + run[-1]) / 2  # 尾柄の芯
    for q in range(n - 1, -1, -1):
        if s[q] < .68: break
        y = int(round(c)); cl = m[:, xs[q]]
        if not cl[y]: break
        u = d = y
        while u > 0 and cl[u - 1]: u -= 1
        while d < h - 1 and cl[d + 1]: d += 1
        rt[q], rb[q] = U(u), U(d + 1)
        if d - u < .3 * h: c = .7 * c + .3 * (u + d) / 2
    def fix(v, r, sg):  # sg=1 背、-1 腹。値は外向きが正
        v, r = v * sg, r * sg; bad = np.flatnonzero((s > .7) & (v > r + .012 * L))
        if not len(bad): return v * sg
        k = bad[0]; o = v.copy(); o[k:] = np.where(np.isnan(r[k:]), v[k:], np.minimum(v[k:], r[k:]))
        e = float(np.nanmin(o[k:min(n, k + 4)])); sa = max(.5, s[k] - max(.12, min(.24, (v[k] - e) / L * 1.6))); a = int(np.searchsorted(s, sa)); g = (v[a] - v[max(0, a - 3)]) / max(1e-6, s[a] - s[max(0, a - 3)]); H = s[k] - s[a]
        f = (s[a:k] - s[a]) / H; g = float(np.clip(g, -3 * L, 0)); ge = min(0., (e - v[a]) / H * .25)
        o[a:k] = np.minimum(v[a:k], (2*f**3 - 3*f**2 + 1) * v[a] + (f**3 - 2*f**2 + f) * H * g + (-2*f**3 + 3*f**2) * e + (f**3 - f**2) * H * ge)
        o[k:] = np.minimum.accumulate(np.minimum(o[k:], e)); return o * sg
    t2, b2 = fix(t, rt, 1), fix(b, rb, -1); bad = t2 - b2 < .02 * L
    return np.where(bad, t, t2), np.where(bad, b, b2)

def cutgap(i, j, a, B):
    """背びれ・しりびれと尾びれのすき間に残った素材の背景（無地の灰色と、角ばった埋め草）をひれの段から抜く"""
    p = j['plate']; w, h = p['w'], p['h']; st = j['stations']; f = a[h:2 * h]; C = f[..., :3].astype(np.float32) / 255; sil = f[..., 3] > 100
    X = lambda q: (p['left'] - q) / (p['left'] - p['right']) * w; xa, xb = X(st[0][0]), X(st[-1][0]); L = xb - xa
    G = np.stack([ndimage.gaussian_filter(C[..., k], 1.2) for k in range(3)], -1); mu = np.stack([ndimage.uniform_filter(C[..., k], 5) for k in range(3)], -1); sq = np.stack([ndimage.uniform_filter(C[..., k] ** 2, 5) for k in range(3)], -1)
    sd = np.sqrt(np.maximum(0, sq - mu ** 2)).max(-1); near = np.abs(G - B).max(-1)
    cand = ((near < .055) & (sd < .022)) | ((sd < .0045) & (near < .45) & (G.max(-1) > .12))
    xx = np.arange(w)[None, :]; cand &= sil & (xx > xa + .74 * L) & (xx < xb + .1 * L)
    cand = ndimage.binary_opening(cand, iterations=1); grow = ndimage.binary_dilation(cand, iterations=2) & (near < .16) & sil; cand = cand | grow
    lab, n = ndimage.label(cand | ~sil); keep = np.zeros(n + 1, bool); keep[np.unique(lab[~sil])] = True; keep[0] = False
    cut = keep[lab] & sil; cut = ndimage.binary_dilation(cut, iterations=1) & sil & ((near < .3) | cut)
    # 切り離された小さな破片も消す
    rest = sil & ~cut; lab, n = ndimage.label(rest)
    if n > 1:
        sz = np.bincount(lab.ravel()); sz[0] = 0; small = (sz < 250) & (np.arange(n + 1) > 0); fr = small[lab] & (xx > xa + .74 * L); cut |= fr
    f[cut, 3] = 0; return int(cut.sum())

def one(i, src, out, refs):
    j = json.load(open(f'{src}/{i}.json')); a = np.array(Image.open(f'{src}/{i}.webp').convert('RGBA'))
    f = next((f'{r}/{i}.png' for r in refs if os.path.exists(f'{r}/{i}.png')), None)
    if j.get('finop'): return i, 'もう掛けてある'
    if not f or not j.get('srcfin') or j.get('puff') or i in CLS['solid']:
        return i, '不透明のまま'
    if i not in FLAT and i not in CLS.get('thread', []) and i not in CLS.get('nogap', []): cutgap(i, j, a, bgcolor(f))
    bodyline(i, j, a[j['plate']['h']:2 * j['plate']['h'], :, 3] > 100)
    p = j['plate']; w, h = p['w'], p['h']; B = bgcolor(f); fl = floor(i); L = p['w'] * .8
    body, (xa, xb) = bodymask(j); L = xb - xa
    C = a[h:2 * h, :, :3].astype(np.float32) / 255; al = a[h:2 * h, :, 3]; m = al > 100
    if i in CLS.get('thread', []):  # 糸のように伸びるひれ：糸に囲まれた無地の背景を抜き、糸を 1 画素ずつ太らせる（遠目で途切れない）
        bgd = ndimage.binary_opening((np.abs(C - B).max(-1) < .05) & m & ~body, iterations=3)
        far = ndimage.distance_transform_edt(~body) > w * .03; m = m & ~(ndimage.binary_dilation(bgd, iterations=3) & (np.abs(C - B).max(-1) < .07) & far)
        g3 = ndimage.binary_dilation(m, iterations=1) & far; ix = ndimage.distance_transform_edt(~m, return_indices=True)[1]; C = np.where((g3 & ~m)[..., None], C[ix[0], ix[1]], C); m = m | g3
    Cs = np.stack([ndimage.gaussian_filter(C[..., k], .7) for k in range(3)], -1)
    q = minop(Cs, B)
    # 膜の透け具合はなだらか、鰭条は細く濃い：ならした値を土台に、骨の分だけ足す
    wt = m & ~body; g = lambda v, s: ndimage.gaussian_filter(np.where(wt, v, 0), s) / np.maximum(ndimage.gaussian_filter(wt.astype(np.float32), s), 1e-3)
    base = g(q, L * .006); q = np.clip(np.maximum(base * .9, q), 0, 1)
    gain = CLS['gain'].get(i, CLS['gain']['_']); cap = max(fl, CLS['cap'].get(i, CLS['cap']['_'])); op = np.minimum(cap, shape(fl, np.clip(q * gain, 0, 1)))
    # 付け根（体の縁から体長の 2.5%）は肉があって透けない。縁へ向かってなめらかに
    d = ndimage.distance_transform_edt(~body) / L; r = np.clip(1 - d / .03, 0, 1); r = r * r * (3 - 2 * r)
    xx = np.arange(w)[None, :]; tail = np.clip((xx - xb) / L / .06, 0, 1)  # 尾柄の先
    op = np.maximum(op, r); op = np.where(body, 1, op)
    F = np.clip((C - (1 - op[..., None]) * B) / np.maximum(op[..., None], .2), 0, 1); F = np.where(m[..., None], F, C)
    a[h:2 * h, :, :3] = F * 255; a[h:2 * h, :, 3] = np.where(m, A0 + (A1 - A0) * op, 0)
    st = round(float(np.median(op[wt & (d > .03)])), 2) if (wt & (d > .03)).any() else 1
    ps = 1
    pc = j.get('pect')
    if pc and p['ph'] and pc['px'][2] > 3:  # 胸びれ：後ろは体（胸びれの周りの体の色をならしたもの）か、体の外なら背景
        X0, Y0, fw, fh = pc['px']; fh = min(fh, p['ph']); P = a[2 * h:2 * h + fh, :fw].copy(); pm = P[..., 3] > 100
        full = np.zeros((h, w), bool); ys, xs = np.nonzero(pm); Y, Xp = np.clip(ys + Y0, 0, h - 1), np.clip(xs + X0, 0, w - 1); full[Y, Xp] = True
        bd = a[:h, :, :3].astype(np.float32) / 255; kn = body & ~ndimage.binary_dilation(full, iterations=4) & ndimage.binary_dilation(full, iterations=max(10, int(fw * .5)))
        s = max(6, fw * .25); wk = ndimage.gaussian_filter(kn.astype(np.float32), s)
        und = np.stack([ndimage.gaussian_filter(np.where(kn, bd[..., k], 0), s) for k in range(3)], -1) / np.maximum(wk, 1e-4)[..., None]
        bk = np.where((body & (wk > 1e-4))[..., None], und, B)
        yy = np.clip(np.arange(fh) + Y0, 0, h - 1); xq = np.clip(np.arange(fw) + X0, 0, w - 1); bk = bk[yy][:, xq]
        Cp = P[..., :3].astype(np.float32) / 255; Cg = np.stack([ndimage.gaussian_filter(Cp[..., k], 1) for k in range(3)], -1)
        q = minop(Cg, bk); mm = pm.astype(np.float32); sg = max(1.5, fw * .03); base = ndimage.gaussian_filter(q * mm, sg) / np.maximum(ndimage.gaussian_filter(mm, sg), 1e-3)
        flp = pfloor(i); op = np.minimum(cap, shape(flp, np.clip(np.maximum(base * .9, q) * gain, 0, 1)))
        rt = np.clip(1 - np.arange(fw) / max(1, fw * .22), 0, 1)[None, :]; op = np.maximum(op, rt)
        F = np.clip((Cp - (1 - op[..., None]) * bk) / np.maximum(op[..., None], .3), 0, 1)
        P[..., :3] = np.where(pm[..., None], F, Cp) * 255; P[..., 3] = np.where(pm, A0 + (A1 - A0) * op, 0); a[2 * h:2 * h + fh, :fw] = P; ps = round(float(np.median(op[pm])), 2) if pm.any() else 1
    j['finop'] = 1
    if out:
        Image.fromarray(a).save(f'{out}/{i}.webp', quality=88, method=4, exact=True); json.dump(j, open(f'{out}/{i}.json', 'w'), separators=(',', ':'))
    return i, st, ps, [round(float(v) * 255) for v in B]

if __name__ == '__main__':
    src, out, refs = sys.argv[1], sys.argv[2], sys.argv[3].split(','); os.makedirs(out, exist_ok=True)
    ids = sys.argv[4] if len(sys.argv) > 4 else 'all'
    ids = [c['id'] for c in json.load(open(os.path.join(HERE, '..', 'catalog.json')))] if ids == 'all' else ids.split(',')
    from concurrent.futures import ProcessPoolExecutor
    from functools import partial
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(partial(one, src=src, out=out, refs=refs), ids): print(*r)
