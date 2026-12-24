#!/usr/bin/env python3
"""ひれの透け具合を素材の写真から測り、板のひれの段・胸びれの段のアルファに入れる（2026-12-24）。

素材は無地の背景で撮った絵なので、透ける膜には背景の色が混ざって写っている。背景の色 B と画素の色 C から、
「これより薄いと色が作れない」最小の不透明度 a を求め（C = a F + (1-a) B、F は 0〜1）、背景の混ざりを引いた色 F に直す。
アルファの決まり：0＝ひれの外、140〜255＝ひれの中（不透明度 0〜1。形の切り抜きは今までどおり 0.5）。json に finop: 1 を付ける。
もう一度掛けない（srcfin.py で板を作り直したら、その後に 1 回だけ）。

使い方: finalpha.py <板のフォルダ> <出力> <素材フォルダ,素材フォルダ,...（先にある方を使う）> [id,id|all]
種ごとの扱いは finclass.json：solid＝透けない（肉質・厚い皮のひれ）、floor＝種ごとの最小の不透明度、
bodyline.json：体の輪郭の直し、cap＝膜の最大の不透明度（色の濃いひれも、わずかに向こうが透ける）
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
CLS = json.load(open(os.path.join(HERE, 'finclass.json')))
LINE = json.load(open(os.path.join(HERE, 'bodyline.json')))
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

def bodyline(i, j):
    """体の輪郭がひれの付け根まで含んでいる所を削る（ひれが厚い肉の塊になり、透けない）。
    bodyline.json：d＝背、a＝腹の線 [吻からの位置, 高さ]（体長の 1/10 が 1。高さは吻端の中心から）、end＝体の終わり（尾びれを含んでいた種）"""
    st = [list(q) for q in j['stations']]; x0, L = st[0][0], st[0][0] - st[-1][0]; ym = (st[0][1] + st[0][2]) / 2; f = LINE.get(i, {})
    s = np.array([(x0 - q[0]) / L for q in st]); t = np.array([q[1] for q in st]); b = np.array([q[2] for q in st])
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
    j['stations'] = [[q[0], round(float(u), 6), round(float(v), 6)] for q, u, v in zip(st, t, b)]

def one(i, src, out, refs):
    j = json.load(open(f'{src}/{i}.json')); a = np.array(Image.open(f'{src}/{i}.webp').convert('RGBA'))
    f = next((f'{r}/{i}.png' for r in refs if os.path.exists(f'{r}/{i}.png')), None)
    if j.get('finop'): return i, 'もう掛けてある'
    if not f or not j.get('srcfin') or j.get('puff') or i in CLS['solid']:
        return i, '不透明のまま'
    bodyline(i, j)
    p = j['plate']; w, h = p['w'], p['h']; B = bgcolor(f); fl = CLS['floor'].get(i, CLS['floor']['_']); L = p['w'] * .8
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
        flp = CLS['pect'].get(i, max(CLS['pect']['_'], fl)); op = np.minimum(cap, shape(flp, np.clip(np.maximum(base * .9, q) * gain, 0, 1)))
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
