#!/usr/bin/env python3
"""板（dive/lab/plates/<id>.webp）の「ひれの段」を、素材 PNG の輪郭と色で作り直す。

GLB から焼いた板は、工場の部位分けで落ちた所（尾びれ・背びれの一部、イルカの背の線など）が
穴・切れ端・段になる。素材 PNG には魚の全体が 1 枚で写っているので、板の座標へ位置合わせして
ひれの段へ「魚の全体の輪郭」を入れる。体の中に入る部分は胴（ロフト）に隠れるので、
外に出る所だけが膜として見え、体とひれの間に隙間ができない。

使い方: srcfin.py <素材の refs/fish フォルダ> [id,id,...|all] [--out フォルダ] [--report r.json] [--min 0.85]
bake-plates.mjs で焼いた直後の板に対して 1 回だけ掛ける（掛けた板の json には srcfin: 1 が付く）。
"""
import json, os, sys, argparse
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
HERE = os.path.dirname(os.path.abspath(__file__))
PL = os.path.join(HERE, '..', 'plates')
FACE_LEFT = True  # 板は左向き（+x が左）

def widen(j, a, ex):
    l, t, r, b = ex; p = j['plate']; w, h, ph = p['w'], p['h'], p['ph']; kx = (p['left'] - p['right']) / w; ky = (p['top'] - p['bottom']) / h
    n = np.zeros((2 * (h + t + b) + ph, w + l + r, 4), a.dtype); H = h + t + b
    n[t:t + h, l:l + w] = a[:h]; n[H + t:H + t + h, l:l + w] = a[h:2 * h]
    if ph: n[2 * H:2 * H + ph, :w] = a[2 * h:2 * h + ph]
    p.update(w=w + l + r, h=H, left=p['left'] + l * kx, right=p['right'] - r * kx, top=p['top'] + t * ky, bottom=p['bottom'] - b * ky)
    if j.get('pect') and j['pect'].get('px'): j['pect']['px'][0] += l; j['pect']['px'][1] += t
    return j, n

def matte(rgb, rays=False):
    """無地の背景から魚を抜く。背景は四辺から滑らかな面を当てはめ、差をアルファにして、縁の背景色を引く"""
    im = rgb.astype(np.float32) / 255; h, w = im.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); X = xx / w - .5; Y = yy / h - .5
    B = np.stack([np.ones_like(X), X, Y, X * X, X * Y, Y * Y], -1)
    e = max(6, min(h, w) // 40); m = np.zeros((h, w), bool); m[:e] = m[-e:] = True; m[:, :e] = m[:, -e:] = True
    A, V = B[m], im[m]; ok = np.ones(len(A), bool)
    for _ in range(4):
        c = np.linalg.lstsq(A[ok][::7], V[ok][::7], rcond=None)[0]; d = np.linalg.norm(V - A @ c, axis=1); ok = d < max(0.02, 2.5 * np.median(d))
    bg = B @ c; sd = float(np.median(d)); sm = np.stack([ndimage.gaussian_filter(im[..., k], .8) for k in range(3)], -1)
    # 影・むらを拾わないよう、魚から離れた所の背景をもう一度ならして引く
    far = ndimage.gaussian_filter((np.linalg.norm(sm - bg, axis=-1) > .1).astype(np.float32), 12) < .01
    wt = ndimage.gaussian_filter(far.astype(np.float32), 25)[..., None]
    res = np.stack([ndimage.gaussian_filter((im[..., k] - bg[..., k]) * far, 25) for k in range(3)], -1)
    bg = bg + res / np.maximum(wt, .02) * np.clip(wt * 5, 0, 1)
    d = np.linalg.norm(sm - bg, axis=-1); lo = max(.035, sd * 3); hi = lo + .07
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    # 背景に近い色の体（灰色の背のイルカ・黒い魚）：ならすと背景との差が無地のむらより大きい所も、本体の近くなら魚に入れる
    sm2 = np.stack([ndimage.gaussian_filter(im[..., k], 2) for k in range(3)], -1); d2 = np.linalg.norm(sm2 - bg, axis=-1)
    nb = np.percentile(d2[far & (ndimage.gaussian_filter(far.astype(np.float32), 8) > .99)][::11], 99.5) if far.any() else .02
    weak = d2 > max(.016, nb * 1.6)
    weak = ndimage.binary_opening(weak, iterations=2)
    core = a > .5; grow = ndimage.binary_propagation(core, mask=core | weak)
    near = ndimage.binary_erosion(grow, iterations=2)
    a = np.where(near | (a > .5), np.maximum(a, near.astype(np.float32)), a)
    # 囲まれた抜け（体の中の背景と同じ色の所）を埋める。ひれの裂け目のように無地の背景そのものが大きく見えている穴は残す
    op = a > .4; hole = ndimage.binary_fill_holes(op) & ~op; hl, hn = ndimage.label(hole)
    if hn:
        hz = np.bincount(hl.ravel()); md = ndimage.mean(d2, hl, range(hn + 1)); inside = ndimage.binary_opening(ndimage.binary_fill_holes(op), iterations=max(4, h // 60))
        ov = ndimage.mean(inside.astype(float), hl, range(hn + 1)); fill = (hz < op.sum() * .0002) | ((np.array(ov) > .9) & (np.array(md) > nb * .7)); fill[0] = False
        a = np.where(fill[hl], 1, a)
    # 体の中の細いひび（背景と同じ明るさになる境目）をふさぐ。ひれの棘の間は周りが詰まっていないので残る
    op = a > .5; cl = ndimage.binary_closing(np.pad(op, 12), iterations=8)[12:-12, 12:-12] & ~op
    a = np.where(cl & (ndimage.gaussian_filter(op.astype(np.float32), 10) > .72), 1, a)
    if rays:  # 糸のようなひれの間：太い所の外は、背景との差そのもの（間を埋めない）
        a = np.where(ndimage.binary_dilation(ndimage.binary_opening(a > .5, iterations=max(4, h // 40)), iterations=4) & near, a, np.clip((np.linalg.norm(im - bg, axis=-1) - lo * 1.1) / .09, 0, 1))
    # 本体につながらない小さな点（背景のむら）を除く
    lb, n = ndimage.label(ndimage.binary_dilation(a > .4, iterations=2)); sz = np.bincount(lb.ravel()); sz[0] = 0
    keep = np.zeros_like(sz, bool); keep[1:] = sz[1:] > sz.max() * .004
    a = a * keep[lb]
    f = np.clip((im - (1 - a[..., None]) * bg) / np.maximum(a[..., None], .15), 0, 1)
    return np.dstack([f * 255, a * 255])

def load(i, d=PL):
    j = json.load(open(f'{d}/{i}.json'))
    return j, np.array(Image.open(f'{d}/{i}.webp').convert('RGBA'))

def sil(j, a):
    """今の板の魚の形：輪郭線の内側 ∪ ひれの段"""
    p = j['plate']; w, h = p['w'], p['h']
    X = lambda x: (p['left'] - x) / (p['left'] - p['right']) * w
    Y = lambda y: (p['top'] - y) / (p['top'] - p['bottom']) * h
    im = Image.new('L', (w, h), 0); st = j['stations']
    ImageDraw.Draw(im).polygon([(X(s[0]), Y(s[1])) for s in st] + [(X(s[0]), Y(s[2])) for s in st[::-1]], fill=255)
    body = np.array(im) > 0
    return body, body | (a[h:2 * h, :, 3] > 128)

def place(src, w, h, box):
    """素材の box=(x0,y0,x1,y1)（板の画素）へ src 全体を置く（面積平均に近い縮小）"""
    x0, y0, x1, y1 = box; sh, sw = src.shape[:2]
    ax, ay = sw / (x1 - x0), sh / (y1 - y0)
    pm = src.astype(np.float32); pm[..., :3] *= pm[..., 3:] / 255
    im = [Image.fromarray(pm[..., c]) for c in range(4)]
    out = [np.array(m.transform((w * 2, h * 2), Image.AFFINE, (ax / 2, 0, -x0 * ax, 0, ay / 2, -y0 * ay), Image.BILINEAR).resize((w, h), Image.BOX)) for m in im]
    o = np.stack(out, -1); al = o[..., 3:]; o[..., :3] = np.where(al > 1, o[..., :3] * 255 / np.maximum(al, 1), 0)
    return np.clip(o, 0, 255)

def bbox(m):
    ys, xs = np.where(m); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

def fit(cur, src, lock=False):
    """素材を cur（今の形）へ合わせる。拡大率（縦横共通に近い）と位置を探す"""
    h, w = cur.shape; m = src[..., 3] > 128
    k = 4; c = np.array(Image.fromarray(cur.astype(np.uint8) * 255).resize((w // k, h // k), Image.BOX)) > 127
    sx0, sy0, sx1, sy1 = bbox(m); crop = m[sy0:sy1, sx0:sx1]; ch, cw = crop.shape
    base = Image.fromarray(crop.astype(np.uint8) * 255)
    b = np.array(bbox(cur), float)
    def iou(q):
        x0, y0, x1, y1 = q / k; ax, ay = cw / (x1 - x0), ch / (y1 - y0)
        g = np.array(base.transform((w // k, h // k), Image.AFFINE, (ax, 0, -x0 * ax, 0, ay, -y0 * ay), Image.NEAREST)) > 127
        return (g & c).sum() / max(1, (g | c).sum())
    # 始まり：囲みの箱。さらに横幅だけ・高さだけを信じて縦横比を素材どおりにした箱
    cand = [b.copy()]
    r = ch / cw
    for ay in (0, .5, 1):
        W = b[2] - b[0]; H = W * r; y = b[1] + ay * ((b[3] - b[1]) - H); cand.append(np.array([b[0], y, b[2], y + H]))
        H = b[3] - b[1]; W = H / r; x = b[0] + ay * ((b[2] - b[0]) - W); cand.append(np.array([x, b[1], x + W, b[3]]))
    if lock: cand = cand[1:]
    best = max(cand, key=iou); v = iou(best); step = w * 0.04
    while step > 0.4:
        moved = False
        for dv in ([1, 0, 1, 0], [0, 1, 0, 1], [0, 0, 1, r], [1, r, 0, 0], [0, r, 1, 0]) + (() if lock else ([1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1])):
            for sg in (1, -1):
                q = best + np.array(dv, float) * sg * step
                if q[2] - q[0] < 20 or q[3] - q[1] < 8: continue
                n = iou(q)
                if n > v + 1e-5: best, v, moved = q, n, True
        if not moved: step /= 2
    # 切り抜きの箱 → 素材全体の箱
    fx, fy = (best[2] - best[0]) / cw, (best[3] - best[1]) / ch; sh, sw = m.shape
    return (best[0] - sx0 * fx, best[1] - sy0 * fy, best[0] + (sw - sx0) * fx, best[1] + (sh - sy0) * fy), v, fx / fy

def bleed(rgb, al):
    """透明な所へ周りの色を広げる（縁が黒く抜けないように）。押し引き法"""
    c = rgb.astype(np.float32) * (al[..., None] > 0.5); a = (al > 0.5).astype(np.float32)
    lv = [(c, a)]
    while min(lv[-1][1].shape) > 2:
        cc, aa = lv[-1]; H, W = (aa.shape[0] + 1) // 2, (aa.shape[1] + 1) // 2
        cp = np.pad(cc, ((0, H * 2 - cc.shape[0]), (0, W * 2 - cc.shape[1]), (0, 0))); ap = np.pad(aa, ((0, H * 2 - aa.shape[0]), (0, W * 2 - aa.shape[1])))
        lv.append((cp.reshape(H, 2, W, 2, 3).sum((1, 3)), ap.reshape(H, 2, W, 2).sum((1, 3))))
        s = np.maximum(lv[-1][1], 1); lv[-1] = (lv[-1][0] / s[..., None], (lv[-1][1] > 0).astype(np.float32))
        if not (lv[-1][1] == 0).any(): break
    up = lv[-1][0]
    for cc, aa in lv[-2::-1]:
        u = np.repeat(np.repeat(up, 2, 0), 2, 1)[:cc.shape[0], :cc.shape[1]]
        up = np.where(aa[..., None] > 0, cc, u)
    return up

def rfit(s, v, ok, deg=6, it=25):
    """外れ（ひれのこぶ・切り欠き）に引っ張られない多項式の当てはめ（L1 に近い重み）"""
    w = ok.astype(float); u = s * 2 - 1
    for _ in range(it):
        c = np.polynomial.chebyshev.chebfit(u, v, deg, w=w + 1e-6); f = np.polynomial.chebyshev.chebval(u, c)
        w = ok / np.sqrt(1 + ((v - f) / .006) ** 2)
    return f

def contour(j, al, info):
    """胴の輪郭を引き直す。ひれの無い列は素材の輪郭そのもの、ひれのある列は前後のずれを内挿。
    背びれが胴に入ったこぶ・部位分けの切り欠きは、全体の滑らかな線から外れた所だけ戻す（外へ出た所はひれの膜になる）"""
    p = j['plate']; w, h = p['w'], p['h']; st = np.array(j['stations'], float)
    X2 = lambda x: (p['left'] - x) / (p['left'] - p['right']) * w
    px = X2(st[:, 0]); k = h / (p['top'] - p['bottom']); L = px[-1] - px[0]
    x = np.linspace(px[0], px[-1], 81); t = np.interp(x, px, (p['top'] - st[:, 1]) * k); b = np.interp(x, px, (p['top'] - st[:, 2]) * k)
    op = ndimage.binary_closing(np.pad(ndimage.binary_fill_holes(al > 128), 8), iterations=5)[8:-8, 8:-8]; mid = (t + b) / 2; T = np.full(81, np.nan); B = T.copy()
    for i, q in enumerate(x):
        c = op[:, int(np.clip(round(q), 0, w - 1))]; m = int(np.clip(mid[i], 0, h - 1))
        if not c[m]: continue
        u = np.flatnonzero(~c[:m]); d = np.flatnonzero(~c[m:]); T[i] = u[-1] + 1 if len(u) else 0; B[i] = m + d[0] if len(d) else h
    # 尾柄：素材の輪郭が尾の前でいちばん細くなる所まで胴を延ばす（工場が尾柄を「尾びれ」に入れた種は、そこから薄い膜になっていた）
    cs = np.flatnonzero(op.any(0)); c0, c1 = cs[0], cs[-1]; F = c1 - c0; my = int(np.clip(np.median(mid[-12:]), 0, h - 1)); H = np.full(w, np.nan); Tt, Bb = H.copy(), H.copy()
    y = float(np.interp(c0 + .6 * F, x, mid))
    for q in range(int(c0 + .6 * F), int(c0 + .97 * F)):
        c = op[:, q]; yi = int(np.clip(y, 0, h - 1))
        if not c[yi]:
            z = np.flatnonzero(c)
            if not len(z) or abs(z - yi).min() > .03 * F: break
            yi = int(z[np.argmin(abs(z - yi))])
        u = np.flatnonzero(~c[:yi]); d = np.flatnonzero(~c[yi:]); Tt[q] = u[-1] + 1 if len(u) else 0; Bb[q] = yi + d[0] if len(d) else h; H[q] = Bb[q] - Tt[q]
        if H[q] < .3 * np.max(b - t): y += ((Tt[q] + Bb[q]) / 2 - y) * .3
    if np.isfinite(H).any():
        # 前から見ていって、いちばん細くなった後に開き始めた所で止める（二またの尾の先の細い所を尾柄と取り違えない）
        xp, hm = 0, 1e9
        for q in np.flatnonzero(np.isfinite(H)):
            if H[q] < hm: xp, hm = int(q), H[q]
            elif H[q] > 1.45 * hm and hm < .5 * np.max(b - t): break
        q = xp
        while q + 1 < w and np.isfinite(H[q + 1]) and H[q + 1] < hm * 1.08 and q - xp < .03 * F: q += 1
        xp = q; ext = xp - x[-1]
        if .02 * F < hm < .55 * np.max(b - t) and ext < -.025 * F:  # 胴が尾びれの中まで入っている種：尾柄で切る
            xs2 = np.linspace(x[0], xp, 81); t, b = np.interp(xs2, x, t), np.interp(xs2, x, b); z = xs2 > xp - .12 * F; col2 = xs2.round().astype(int)
            for v, V in ((t, Tt), (b, Bb)): v[z] = np.where(np.isfinite(V[col2[z]]), V[col2[z]], v[z])
            x = xs2; L = x[-1] - x[0]; mid = (t + b) / 2; info['trim'] = round(float(ext / F), 3)
            for i, q in enumerate(x):
                c = op[:, int(np.clip(round(q), 0, w - 1))]; m = int(np.clip(mid[i], 0, h - 1)); T[i] = B[i] = np.nan
                if not c[m]: continue
                u = np.flatnonzero(~c[:m]); d = np.flatnonzero(~c[m:]); T[i] = u[-1] + 1 if len(u) else 0; B[i] = m + d[0] if len(d) else h
        elif .02 * F < hm < .55 * np.max(b - t) and .01 * F < ext < .35 * F:
            i0 = int(80 * .8); xs2 = np.linspace(x[0], xp, 81); tp, bp = np.nanmedian(Tt[xp - 4:xp + 5]), np.nanmedian(Bb[xp - 4:xp + 5])
            t = np.interp(xs2, np.append(x[:i0], xp), np.append(t[:i0], tp)); b = np.interp(xs2, np.append(x[:i0], xp), np.append(b[:i0], bp)); x = xs2; L = x[-1] - x[0]; mid = (t + b) / 2
            for i, q in enumerate(x):
                c = op[:, int(np.clip(round(q), 0, w - 1))]; m = int(np.clip(mid[i], 0, h - 1)); T[i] = B[i] = np.nan
                if not c[m]: continue
                u = np.flatnonzero(~c[:m]); d = np.flatnonzero(~c[m:]); T[i] = u[-1] + 1 if len(u) else 0; B[i] = m + d[0] if len(d) else h
            info['ped'] = round(float(ext / F), 3)
    s = (x - x[0]) / L; res = []; cut = []
    for cur, out, sg in ((t, T, -1), (b, B, 1)):
        d = (out - cur) * sg / L  # 正＝輪郭が今の線より外
        near = ~np.isnan(d) & (d < .03) & (d > -.02)
        if near.sum() > 12: v = cur + sg * L * np.interp(s, s[near], ndimage.median_filter(d[near], 3))
        else: v = cur.copy()
        if near.sum() > 12:
            ok = (s > .04); f = rfit(s, (v * sg) / L, ok) * sg * L
            e = (v - f) * sg / L  # 正＝外へのこぶ
            big = (np.abs(e) > .022) & (s > .1) & (s < .97)
            zone = ndimage.binary_dilation(big, iterations=3)
            k2 = ndimage.gaussian_filter1d(zone.astype(float), 1.5)
            v = v * (1 - k2) + f * k2; cut.append(round(float(np.max(np.abs(e) * big)), 3) if big.any() else 0)
        lim = np.where(np.isnan(out), v, out); lim = ndimage.maximum_filter1d(lim, 5) if sg > 0 else ndimage.minimum_filter1d(lim, 5)  # 1〜2 列の抜けで胴を細らせない
        v = np.minimum(v, lim) if sg > 0 else np.maximum(v, lim)
        g = ndimage.gaussian_filter1d(v, 1.0, mode='nearest'); q = np.clip((s - .03) / .05, 0, 1); v = v * (1 - q) + g * q
        res.append(v)
    t2, b2 = res; bad = b2 - t2 < .01 * L
    t2[bad], b2[bad] = t[bad], b[bad]
    info['cut'] = cut
    j['stations'] = [[round(p['left'] - (p['left'] - p['right']) * a / w, 5), round(p['top'] - c / k, 5), round(p['top'] - d / k, 5)] for a, c, d in zip(x, t2, b2)]

FLAT = None
def o_flat(i):
    global FLAT
    if FLAT is None: FLAT = {c['id'] for c in json.load(open(os.path.join(HERE, '..', 'catalog.json'))) if c.get('flat')}
    return i in FLAT

def slivers(j, al):
    """胴の輪郭のすぐ外に残る、薄い皮のような帯を消す（膜になって黒い縁・点線に見える）。ひれの付け根は高さがあるので残る"""
    p = j['plate']; w, h = p['w'], p['h']; st = np.array(j['stations']); k = h / (p['top'] - p['bottom']); X = (p['left'] - st[:, 0]) / (p['left'] - p['right']) * w
    al = al.copy(); lim = .012 * (X[-1] - X[0])
    cols = np.arange(int(np.ceil(X[0])), int(X[-1])); t = np.interp(cols, X, (p['top'] - st[:, 1]) * k); b = np.interp(cols, X, (p['top'] - st[:, 2]) * k)
    for x, a, c in zip(cols, t, b):
        col = al[:, x] > 60; a, c = int(np.clip(a, 0, h - 1)), int(np.clip(c, 0, h - 1))
        z = np.flatnonzero(~col[:a + 1]); n = a - (z[-1] if len(z) else -1)
        if 0 <= n < lim: al[a - n:a, x] = 0
        z = np.flatnonzero(~col[c:]); n = z[0] if len(z) else h
        if 0 <= n < lim: al[c + 1:c + n + 1, x] = 0
    return al

def _body():
    f = os.path.join(HERE, 'bodyline.txt'); R = {}; P = lambda t: [[float(v) for v in q.split(',')] for q in t.split()]
    for ln in open(f, encoding='utf-8') if os.path.exists(f) else []:
        c = [v.strip() for v in ln.split('|')]
        if ln.startswith('#') or len(c) < 2: continue
        R[c[0]] = d = {}
        for key, v in zip(('top', 'bot', 'pect', 'eye'), c[1:]):
            if v and v != '-': d[key] = 0 if v == '0' else P(v)[0] if key == 'eye' else P(v)
    return R
BODY = _body()

def bodyline(i, j, box, al):
    """手で読んだ胴の線（bodyline.txt。素材の幅・高さの %。背びれ・しりびれの付け根）で、ひれを胴の厚みから外す"""
    c = BODY.get(i)
    if not c: return
    p = j['plate']; st = np.array(j['stations']); kx = p['w'] / (p['left'] - p['right']); ky = p['h'] / (p['top'] - p['bottom'])
    u = ((p['left'] - st[:, 0]) * kx - box[0]) / (box[2] - box[0]) * 100
    for col, key in ((1, 'top'), (2, 'bot')):
        if not c.get(key): continue
        q = np.array(c[key]); g = PchipInterpolator(q[:, 0], q[:, 1], extrapolate=False)(u); y = p['top'] - (box[1] + g / 100 * (box[3] - box[1])) / ky; on = ~np.isnan(g)
        st[on, col] = y[on]
        v = ndimage.gaussian_filter1d(st[:, col], 1.2, mode='nearest'); st[5:, col] = v[5:]
    # 絵の無い所まで胴を広げない（ひれの筋や腹の下の透き間を除いた輪郭の内側に収める）
    A = ndimage.binary_opening(al > 128, iterations=max(2, p['h'] // 60)); hh = A.shape[0]
    for r in st:
        q = np.flatnonzero(A[:, int(np.clip((p['left'] - r[0]) * kx, 0, A.shape[1] - 1))])
        if len(q): r[1] = min(r[1], p['top'] - q[0] / ky); r[2] = max(r[2], p['top'] - (q[-1] + 1) / ky)
    j['stations'] = [[round(float(v), 5) for v in r] for r in st]
    if c.get('eye') and j['eye']:  # 目の登録が絵とずれている種
        ex, ey, er = c['eye']; j['eye'] = dict(x=round(p['left'] - (box[0] + ex / 100 * (box[2] - box[0])) / kx, 5), y=round(p['top'] - (box[1] + ey / 100 * (box[3] - box[1])) / ky, 5), r=round(er / 100 * (box[2] - box[0]) / kx, 5))

def pectrest(j, a, al):
    """輪郭の外へ出た胸びれ（立体の胸びれと二重になる絵）と、その切れ端をひれの段から消す"""
    p = j['plate']; w, h = p['w'], p['h']; q = j['pect']['px']; m = np.zeros((h, w), bool); f = a[2 * h:2 * h + q[3], :q[2], 3] > 60
    y1, x1 = min(h, q[1] + f.shape[0]), min(w, q[0] + f.shape[1]); m[max(0, q[1]):y1, max(0, q[0]):x1] = f[max(0, -q[1]):y1 - q[1], max(0, -q[0]):x1 - q[0]]
    body = ndimage.binary_dilation(sil(j, a * 0)[0], iterations=2); m = ndimage.binary_dilation(m, iterations=4) & ~body
    if not m.any(): return al
    al = np.where(m, 0, al); lb, n = ndimage.label((al > 40) | body); keep = np.unique(lb[body]); near = ndimage.binary_dilation(m, iterations=max(8, w // 40))
    for z in range(1, n + 1):
        if z not in keep and (near & (lb == z)).any() and (lb == z).sum() < .7 * m.sum() + 400: al = np.where(lb == z, 0, al)
    return al

def pectround(a, h, fw, fh):
    """多角形で登録した胸びれの角を丸める"""
    q = a[2 * h:2 * h + fh, :fw, 3].astype(np.float32); pad = 12; g = ndimage.gaussian_filter(np.pad(q, pad), max(1.5, min(fw, fh) * .05))[pad:-pad, pad:-pad] / 255
    a[2 * h:2 * h + fh, :fw, 3] = np.clip((g - .38) / .24, 0, 1) * 255

def setpect(j, a, P):
    """板の画素の多角形 P から、胸びれの段（板の下の段）を作る。色は素材の絵（ひれの段の上の絵）"""
    p = j['plate']; w, h = p['w'], p['h']; X = lambda x: p['left'] + (p['right'] - p['left']) * x / w; Y = lambda y: p['top'] - (p['top'] - p['bottom']) * y / h
    M = Image.new('L', (w * 2, h * 2), 0); ImageDraw.Draw(M).polygon([(x * 2, y * 2) for x, y in P], fill=255); M = np.array(M.resize((w, h), Image.BOX))
    u0, v0, u1, v1 = bbox(M > 0); fw, fh = u1 - u0, v1 - v0; fr = M[:, u0:u0 + max(3, fw // 12)] > 128; yy = np.nonzero(fr.any(1))[0]
    a = np.concatenate([a[:2 * h], np.zeros((fh, w, 4), np.uint8)]); a[2 * h:, :fw, :3] = a[h + v0:h + v1, u0:u1, :3]; a[2 * h:, :fw, 3] = M[v0:v1, u0:u1]
    p['ph'] = int(fh); j['pect'] = dict(x0=float(X(u0)), x1=float(X(u1)), y0=float(Y(v0)), y1=float(Y(v1)), hx=float(X(u0)), hy=float(Y(yy.mean() if len(yy) else (v0 + v1) / 2)), px=[int(u0), int(v0), int(fw), int(fh)])
    return a

def run(i, refs, minv, out, cache=None):
    j, a = load(i); p = j['plate']; w, h = p['w'], p['h']
    src = Image.open(f'{refs}/{i}.png')
    if src.width > 1400: src = src.resize((1400, round(src.height * 1400 / src.width)), Image.LANCZOS)
    s = np.array(src.convert('RGBA'))
    if (s[..., 3] > 250).mean() > .98: s = matte(s[..., :3])
    body, cur = sil(j, a)
    best = None
    for fl in (False,):
        q = s[:, ::-1] if fl else s
        cf = f'{cache}/{i}.box.json' if cache else None
        if cf and os.path.exists(cf): box, v, asp = json.load(open(cf))
        else:
            box, v, asp = fit(cur, q)
            if abs(asp - 1) > .025:  # 縦横比は変わらないはず：工場で落ちた部位に引っ張られた時は、比を固定して合わせ直す
                b2, v2, a2 = fit(cur, q, True)
                if v2 > v - .12: box, v, asp = b2, v2, a2
            if cf: json.dump([[float(z) for z in box], float(v), float(asp)], open(cf, 'w'))
        # 素材の輪郭が板の枠の外へ出る時（工場でひれが落ちていた種）は枠を広げる
        ys, xs = np.where(q[..., 3] > 60); fx, fy = (box[2] - box[0]) / q.shape[1], (box[3] - box[1]) / q.shape[0]
        ex = [max(0, int(np.ceil(z)) + 8) if z > -7 else 0 for z in (-(box[0] + xs.min() * fx), -(box[1] + ys.min() * fy), box[0] + xs.max() * fx - w, box[1] + ys.max() * fy - h)]
        if any(ex) and sum(ex) < w:
            j, a = widen(j, a, ex); p = j['plate']; w, h = p['w'], p['h']; body, cur = sil(j, a); box = [box[0] + ex[0], box[1] + ex[1], box[2] + ex[0], box[3] + ex[1]]
        g = place(q, w, h, box)
        # 色の一致（体の中）：左右の向きの確かめにも使う
        m = body & (a[:h, :, 3] > 200) & (g[..., 3] > 200)
        x, y = a[:h][m][:, :3].astype(float).mean(1), g[m][:, :3].mean(1)
        cc = float(np.corrcoef(x, y)[0, 1]) if m.sum() > 100 else 0
        if best is None or cc + v > best[0]: best = (cc + v, v, cc, asp, fl, g)
    _, v, cc, asp, fl, g = best
    r = dict(id=i, box=[round(float(q), 2) for q in box], iou=round(float(v), 3), cc=round(cc, 3), asp=round(float(asp), 3), flip=fl)
    if out:
        ok = ((v >= minv and cc > .5) or cc > .86 or v > .95) and abs(asp - 1) < 0.045
        r['done'] = bool(ok)
        if ok:
            al = g[..., 3].copy()
            b = a.copy()
            col = bleed(g[..., :3], al / 255)
            if not o_flat(i):
                contour(j, al, r); bodyline(i, j, box, al)
                # 元の線の外（新しい胴の縁になる所）の胴の色も素材から取る。元の板の縁は灰色ににじんでいる
                inn = np.zeros_like(body)  # 胴も素材の絵をそのまま使う（GLB の絵柄を通すよりくっきりし、ひれとの境に段が出ない）
                er = ndimage.binary_erosion(al > 200, iterations=2)
                cb = bleed(g[..., :3], er.astype(float)); kk = ndimage.gaussian_filter((~inn).astype(np.float32), 2)[..., None]
                b[:h, :, :3] = b[:h, :, :3] * (1 - kk) + cb * kk; b[:h, :, 3] = np.where(inn, b[:h, :, 3], np.where(ndimage.binary_dilation((al > 128) | sil(j, b)[0], iterations=6), 255, 0))
                al = slivers(j, np.maximum(al, sil(j, b)[0] * 255.))
            b[h:2 * h, :, :3] = col; b[h:2 * h, :, 3] = al
            pp = BODY.get(i, {}).get('pect')  # 手で読み直した胸びれの形（0 なら胸びれなし）
            if pp: b = setpect(j, b, [(box[0] + x / 100 * (box[2] - box[0]), box[1] + y / 100 * (box[3] - box[1])) for x, y in pp])
            elif pp == 0: j['pect'] = None
            pc = j.get('pect')
            if pc and p['ph'] and pc['px'][2] > 3:  # 胸びれの絵も素材から（形は登録した胸びれの形のまま）
                X0, Y0, fw, fh = pc['px']; fh = min(fh, p['ph']); tmp = np.zeros((fh, fw, 3), np.float32)
                yy = np.clip(np.arange(fh) + Y0, 0, h - 1); xx = np.clip(np.arange(fw) + X0, 0, w - 1); b[2 * h:2 * h + fh, :fw, :3] = col[yy][:, xx]; pectround(b, h, fw, fh)
                if not o_flat(i): b[h:2 * h, :, 3] = pectrest(j, b, al)
            Image.fromarray(b).save(f'{out}/{i}.webp', quality=88, method=4, exact=True)
            ys, xs = np.where(al > 40)
            X = lambda q: p['left'] + (p['right'] - p['left']) * q / w
            Y = lambda q: p['top'] - (p['top'] - p['bottom']) * q / h
            j['fins'] = dict(x0=round(X(xs.min()), 5), x1=round(X(xs.max() + 1), 5), y0=round(Y(ys.min()), 5), y1=round(Y(ys.max() + 1), 5))
            j['srcfin'] = 1
            json.dump(j, open(f'{out}/{i}.json', 'w'), separators=(',', ':'))
    return r

# 工場の板が使えない種（部位分けの失敗・向き違い）は、素材だけから板を起こす（--scratch）
#   eye：素材の幅・高さに対する目の中心と半径（幅に対する割合）。end：胴の終わり（魚の全長に対する割合。無ければ自動）
SCRATCH = json.load(open(os.path.join(HERE, 'scratch.json'))) if os.path.exists(os.path.join(HERE, 'scratch.json')) else {}

def scratch(i, refs, minv, out, cache=None):
    c = SCRATCH[i]; j = json.load(open(f'{PL}/{i}.json')); flat = o_flat(i)
    src = Image.open(f'{refs}/{i}.png').convert('RGB'); W0, H0 = src.size
    if c.get('flip'): src = src.transpose(Image.FLIP_LEFT_RIGHT)
    if c.get('rot'):  # 頭上がりの角度（度）。水平に戻し、手で読んだ座標も一緒に回す
        A = np.radians(c['rot']); bg = tuple(int(v) for v in np.median(np.concatenate([np.array(src)[0], np.array(src)[-1]]), 0)); src = src.rotate(c['rot'], Image.BICUBIC, expand=True, fillcolor=bg); W1, H1 = src.size
        def rp(x, y, s=100): dx, dy = x / s * W0 - W0 / 2, y / s * H0 - H0 / 2; return [(dx * np.cos(A) + dy * np.sin(A) + W1 / 2) / W1 * s, (-dx * np.sin(A) + dy * np.cos(A) + H1 / 2) / H1 * s]
        c = dict(c); c.update({v: [rp(*p) for p in c[v]] for v in ('top', 'bot', 'pect') if c.get(v)}); c.update({v: [[rp(*p) for p in P] for P in c[v]] for v in ('cut', 'fill') if c.get(v)})
        if c.get('eye'): c['eye'] = rp(*c['eye'][:2], 1) + [c['eye'][2] * W0 / W1]
        W0, H0 = W1, H1
    if src.width > 1400: src = src.resize((1400, round(src.height * 1400 / src.width)), Image.LANCZOS)
    q = matte(np.array(src), bool(c.get('rays')))
    for q0 in c.get('fill', []):  # 地の色に近くて抜けてしまう所（黒い背・巻いた頭びれ）
        M = Image.new('L', (q.shape[1], q.shape[0]), 0); ImageDraw.Draw(M).polygon([(x / 100 * q.shape[1], y / 100 * q.shape[0]) for x, y in q0], fill=255); M = np.array(M) > 0
        q[..., 3] = np.where(M, 255, q[..., 3]); q[..., :3] = np.where(M[..., None], np.array(src), q[..., :3])
    x0, y0, x1, y1 = bbox(q[..., 3] > 128)
    k = 940 / (x1 - x0); m = 40; w = 1024; h = int((y1 - y0) * k) + 2 * m
    g = place(q, w, h, (m - x0 * k, m - y0 * k, m - x0 * k + q.shape[1] * k, m - y0 * k + q.shape[0] * k)); al = g[..., 3]
    for q0 in c.get('cut', []):  # 奥の側のひれなど、板に入れない所
        M = Image.new('L', (w, h), 0); ImageDraw.Draw(M).polygon([(m + (x / 100 * q.shape[1] - x0) * k, m + (y / 100 * q.shape[0] - y0) * k) for x, y in q0], fill=255); al = np.where(np.array(M) > 0, 0, al); g[..., 3] = al
    LL = j['snout'] - j['tail']; kx = LL / 940; op = ndimage.binary_fill_holes(al > 128)
    xs = np.arange(m, m + 940); T = np.full(940, np.nan); B = T.copy()
    # 胴：細い物（尾・ひれ・ひげ）を開演算で落とした塊の輪郭
    d = ndimage.distance_transform_edt(op); r = c.get('open', .35) * d.max()
    core = ndimage.distance_transform_edt(~(d > r)) <= r if not flat else op
    end = c.get('end')
    if end is None:
        hh = core[:, m:m + 940].sum(0); pk = int(np.argmax(hh)); z = np.flatnonzero(hh[pk:] < (.1 if flat else .16) * hh.max()); end = (pk + (z[0] if len(z) else 939 - pk)) / 940
    st0 = c.get('start', 0)
    n = 81; X = np.linspace(m + st0 * 940, m + end * 940, n); t = np.zeros(n); b = np.zeros(n); ok = np.zeros(n, bool)
    for a, x in enumerate(X):
        z = np.flatnonzero(core[:, int(np.clip(x, 0, w - 1))])
        if len(z): t[a], b[a], ok[a] = z[0], z[-1] + 1, True
    # 開演算で丸く欠けた吻と尾柄は、素材の輪郭（op）の、中心を通る帯で補う
    cy = np.interp(np.arange(n), np.flatnonzero(ok), ((t + b) / 2)[ok])
    for a, x in enumerate(X):
        col = op[:, int(np.clip(x, 0, w - 1))]; z = np.flatnonzero(col); y = int(cy[a])
        if not len(z): continue
        if not col[y]: y = int(z[np.argmin(abs(z - y))])
        u = np.flatnonzero(~col[:y]); v = np.flatnonzero(~col[y:]); tt = u[-1] + 1 if len(u) else 0; bb = y + v[0] if len(v) else h
        if not ok[a] or a < n * .22 or (a > n * .8 and not flat): t[a], b[a], ok[a] = tt, bb, True
    t = np.interp(np.arange(n), np.flatnonzero(ok), t[ok]); b = np.interp(np.arange(n), np.flatnonzero(ok), b[ok])
    if not flat:
        sm = lambda v: np.where(np.arange(n) < 5, v, ndimage.gaussian_filter1d(ndimage.median_filter(v, 5), 1.6, mode='nearest')); t, b = sm(t), sm(b)
    if c.get('fit'):  # 張り出した胸びれ・腹びれを胴に含めず、薄い膜にする（コチ）
        sx = np.linspace(0, 1, n); gt, gb = rfit(sx, -t / 940, sx > .02, 5, 60) * -940, rfit(sx, b / 940, sx > .02, 5, 60) * 940; kq = np.clip((sx - .1) / .1, 0, 1); t = t * (1 - kq) + np.maximum(t, gt) * kq; b = b * (1 - kq) + np.minimum(b, gb) * kq
    # 手で読んだ胴の線（素材の幅・高さの %）。背びれ・尻びれを胴の厚みに入れない
    for key in ('top', 'bot'):
        if c.get(key):
            q0 = np.array(c[key]); u = ((X - m) / k + x0) / q.shape[1] * 100; g0 = m + (PchipInterpolator(q0[:, 0], q0[:, 1], extrapolate=False)(u) / 100 * q.shape[0] - y0) * k; on = ~np.isnan(g0)
            if key == 'top': t[on] = np.maximum(t[on], g0[on])
            else: b[on] = np.minimum(b[on], g0[on])
    if c.get('top') or c.get('bot'): t, b = (np.where(np.arange(n) < 5, v, ndimage.gaussian_filter1d(v, 1.2, mode='nearest')) for v in (t, b))
    if c.get('smooth'): t, b = (ndimage.gaussian_filter1d(v, c['smooth'], mode='nearest') * np.clip(np.arange(n) / 6, 0, 1) + v * (1 - np.clip(np.arange(n) / 6, 0, 1)) for v in (t, b))
    yc = np.median((t + b) / 2) if flat else (np.max(b) + np.min(t)) / 2
    Xf = lambda x: j['snout'] - (x - m) * kx
    Yf = lambda y: (yc - y) * kx
    j['stations'] = [[round(float(Xf(a)), 5), round(float(Yf(e)), 5), round(float(Yf(f)), 5)] for a, e, f in zip(X, t, b)]
    j['plate'] = dict(w=w, h=h, left=float(Xf(0)), right=float(Xf(w)), top=float(Yf(0)), bottom=float(Yf(h)), ph=0)
    j['pect'] = None; e = c.get('eye'); px = lambda v: m + (v * q.shape[1] - x0) * k; py = lambda v: m + (v * q.shape[0] - y0) * k
    f = f'{refs}/{i}_eye.json'
    if not e and os.path.exists(f): f = json.load(open(f)); e = [f['x'] / W0, f['y'] / H0, f['r'] / W0]
    if e: j['eye'] = dict(x=round(float(Xf(px(e[0]))), 5), y=round(float(Yf(py(e[1]))), 5), r=round(e[2] * q.shape[1] * k * kx, 5))
    elif not flat: j['eye'] = None
    ys, xx = np.where(al > 40); j['fins'] = dict(x0=float(Xf(xx.min())), x1=float(Xf(xx.max() + 1)), y0=float(Yf(ys.min())), y1=float(Yf(ys.max() + 1))); j['srcfin'] = 2
    if not flat and not c.get('puff'): al = slivers(j, al)
    a = np.zeros((2 * h, w, 4), np.uint8); a[:h, :, :3] = bleed(g[..., :3], ndimage.binary_erosion(al > 200, iterations=2).astype(float)); a[:h, :, 3] = np.where(ndimage.binary_dilation(op, iterations=6), 255, 0)
    if flat:  # 胴の線の内側は抜けを作らない（切れ込みから白い腹が見える）
        M = Image.new('L', (w, h), 0); ImageDraw.Draw(M).polygon([(float(x), float(y) - 3) for x, y in zip(X, t)] + [(float(x), float(y) + 3) for x, y in zip(X[::-1], b[::-1])], fill=255); a[:h, :, 3] = np.maximum(a[:h, :, 3], np.array(M))
    a[h:, :, :3] = bleed(g[..., :3], al / 255); a[h:, :, 3] = al
    f = f'{refs}/{i}_pect.json'
    if c.get('puff'):
        a[:h, :, 3] = al; O = al > 128; dd = ndimage.distance_transform_edt(O); R = np.zeros_like(dd)
        for r in np.linspace(1, dd.max(), 40): R[ndimage.distance_transform_edt(dd < r) <= r] = r
        z = np.sqrt(np.maximum(0, R ** 2 - np.maximum(0, R - dd) ** 2)) * np.clip((R / dd.max() - .12) / .2, .15, 1) * c['puff']
        z = ndimage.gaussian_filter(z, 3) * O; gw, gh = 150, round(150 * h / w); X2, Y2 = np.meshgrid(np.linspace(0, w - 1, gw + 1), np.linspace(0, h - 1, gh + 1))
        zz = ndimage.map_coordinates(z, [Y2, X2], order=1); j['puff'] = dict(w=gw, h=gh, max=round(float(zz.max() * kx), 5), z=(zz / zz.max() * 255).round().astype(int).ravel().tolist()); j['pect'] = None
        print('puff', i, 'len/thick', LL, zz.max() * kx * 2)
    reg = [[x / 100, y / 100] for x, y in c['pect']] if c.get('pect') else [[x / W0, y / H0] for x, y in json.load(open(f))['poly']] if 'pect' not in c and os.path.exists(f) else None
    if reg and not flat:  # 登録済みの胸びれの形を切り出して、板の下の段に置く
        a = setpect(j, a, [(px(x), py(y)) for x, y in reg]); a[h:2 * h, :, 3] = pectrest(j, a, a[h:2 * h, :, 3])
    if out: Image.fromarray(a).save(f'{out}/{i}.webp', quality=88, method=4, exact=True); json.dump(j, open(f'{out}/{i}.json', 'w'), separators=(',', ':'))
    return dict(id=i, iou=0, done=True, scratch=True, end=round(float(end), 3))

EYES = {l.split()[0]: l.split()[1:] for l in open(os.path.join(HERE, 'eyefix.txt')) if l.strip() and l[0] != '#'} if os.path.exists(os.path.join(HERE, 'eyefix.txt')) else {}

def one(i, **k):
    r = (scratch if i in SCRATCH else run)(i, **k); f = f"{k.get('out')}/{i}.json"
    if i in EYES and k.get('out') and os.path.exists(f):
        j = json.load(open(f)); P = j['plate']; e = EYES[i]
        if e[0] == '-': j['eye'] = None
        else: x, y, q = (float(v) / 100 for v in e); j['eye'] = dict(x=round(P['left'] - x * (P['left'] - P['right']), 5), y=round(P['top'] - y * (P['top'] - P['bottom']), 5), r=round(q * (P['left'] - P['right']), 5))
        json.dump(j, open(f, 'w'), separators=(',', ':'))
    return r

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('refs'); ap.add_argument('ids', nargs='?', default='all')
    ap.add_argument('--out'); ap.add_argument('--report'); ap.add_argument('--cache'); ap.add_argument('--min', type=float, default=0.85); ap.add_argument('--jobs', type=int, default=4)
    o = ap.parse_args()
    ids = [c['id'] for c in json.load(open(os.path.join(HERE, '..', 'catalog.json')))] if o.ids == 'all' else o.ids.split(',')
    from concurrent.futures import ProcessPoolExecutor
    from functools import partial
    with ProcessPoolExecutor(o.jobs) as ex: R = list(ex.map(partial(one, refs=o.refs, minv=o.min, out=o.out, cache=o.cache), ids))
    if o.report: json.dump(R, open(o.report, 'w'))
    for r in sorted(R, key=lambda r: r['iou']): print(r)
