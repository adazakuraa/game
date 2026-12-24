#!/usr/bin/env python3
"""ミノカサゴの仲間：大きく開く胸びれ・腹びれの扇と、背びれの棘を、写真から 1 本ずつ切り出して板の 3 段目に並べる（2026-12-24）。
finalpha.py を掛けた板に 1 回だけ掛ける。fan.json（座標は板の画素。手で読んだ値）：
top/bot＝体の輪郭、clean＝胸びれに隠れていない体の行 [x, 上, 下]（隠れた所はここの縞を鏡写しに延ばす）、hole＝隠れた所、
erase＝ひれの段から消す所、spines＝棘 [付け根, 中, 先]、fans＝扇（条ごとの base/mid/tip、gap＝条の間の膜が届く割合）。
形（開きの角度など）は src/fish/fan.ts が json の fan を読んで作る。
使い方: fan.py <板のフォルダ> <出力> [id,...]"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fan.json')))
H, CW, SW, PAD = 200, 24, 28, 4

def quad(b, m, t, k):
    """b→m→t を通る 2 次曲線（m は中ほど）"""
    b, m, t = (np.asarray(v, float) for v in (b, m, t)); c = 2 * m - (b + t) / 2; k = np.asarray(k)[..., None]
    return (1 - k) ** 2 * b + 2 * k * (1 - k) * c + k * k * t

def main(src, out, ids):
    for i in ids:
        c = D[i]; j = json.load(open(f'{src}/{i}.json')); a = np.array(Image.open(f'{src}/{i}.webp').convert('RGBA')); p = j['plate']; w, h = p['w'], p['h']
        assert not j.get('fan'), i + ' はもう掛けてある'
        kx = (p['left'] - p['right']) / w; ky = (p['top'] - p['bottom']) / h; f32 = a.astype(np.float32)
        body, fin = f32[:h].copy(), f32[h:2 * h].copy()
        def poly(P): M = Image.new('L', (w, h), 0); ImageDraw.Draw(M).polygon([tuple(q) for q in P], fill=255); return np.array(M) > 0
        smp = lambda im, x, y: np.stack([ndimage.map_coordinates(im[..., k], [y, x], order=1, mode='nearest') for k in range(im.shape[2])], -1)
        band = np.zeros((H, w, 4), np.float32); X = 0; fans = []
        for f in c['fans']:
            if 'use' in f: g = dict(fans[f['use']]); g.update({k: f[k] for k in ('R', 'ang', 'tilt', 'curl', 'pleat', 'back')}); g['root'] = f['root']
            else:
                n = len(f['base']); W = (n - 1) * CW; t = (np.arange(H) + .5) / H; u = (np.arange(W + 2 * PAD) - PAD + .5) / CW; u = np.clip(u, 0, n - 1 - 1e-4); k = u.astype(int); r = u - k
                C = np.stack([quad(f['base'][q], f['mid'][q], f['tip'][q], t) for q in range(n)])  # 条, t, xy
                gap = np.array(f['gap'])[k][None, :]; T = t[:, None]; free = np.clip((T - gap + .06) / .06, 0, 1); near = np.where(r < .5, 0, 1)
                fw = f['fw'] * (1 - .55 * np.clip((T - gap) / (1 - gap), 0, 1)); q = np.abs(r - near)[None, :]
                rs = r[None, :] * (1 - free) + (near + (r - near) * .3)[None, :] * free  # 離れた条では、条の芯の色だけを使う
                P = C[k].transpose(1, 0, 2) * (1 - rs[..., None]) + C[k + 1].transpose(1, 0, 2) * rs[..., None]
                col = smp(body[..., :3], P[..., 0], P[..., 1])
                edge = gap + (1 - gap) * np.clip((2 * q - (1 - 2 * f['fw'])) / (2 * f['fw']), 0, 1) ** .7  # 膜の縁は条の間でくぼむ
                vis = (T < gap + .05 * (2 * q) ** 2) | (q < fw)
                ray = np.exp(-(q / .16) ** 2); op = np.clip(f['op'] + (1 - f['op']) * np.maximum(ray, 1 - T / .25), 0, 1)
                if f.get('art') == 'zebra':  # キリンミノ：淡い膜に赤褐色の斑が同心の帯に並び、条は付け根ほど暗い
                    rng = np.random.default_rng(4); ph = np.repeat(rng.uniform(-.25, .25, n), 1)[k + near][None, :]; tt = T ** .85 * 4.6 + ph; sp3 = np.clip(np.cos(tt * 2 * np.pi) * 1.6 - .1, 0, 1) * np.clip(T / .22, 0, 1); core = np.clip(1 - np.abs(rs * 2 - 1) * 1.15, 0, 1) ** .5  # 斑は条と条の間の膜にも広がる
                    col = np.array((236, 214, 198), np.float32) * (1 - .1 * core[..., None]); sm = (sp3 * (.35 + .65 * (1 - core)))[..., None]; col = col * (1 - sm) + np.array((150, 62, 42)) * sm
                    rm = (np.exp(-(q / .13) ** 2) * np.clip(1.25 - T * .7, .0, 1))[..., None]; rc = np.array((92, 44, 36)) * (.4 + .6 * sp3[..., None]) + np.array((170, 120, 104)) * .6 * (1 - sp3[..., None]); col = col * (1 - rm) + rc * rm; bs = np.clip(1 - T / .2, 0, 1)[..., None] * .75; col = col * (1 - bs) + np.array((96, 44, 34)) * bs
                    fr = free[..., None]; tipc = np.where((np.cos(tt * 2 * np.pi * 1.6) > -.1)[..., None], np.array((74, 34, 30)), np.array((240, 236, 232))); col = col * (1 - fr) + tipc * fr
                band[:, X:X + W + 2 * PAD, :3] = col; band[:, X:X + W + 2 * PAD, 3] = np.where(vis, 140 + 115 * op, 0)
                g = dict(px=[X + PAD, 0, W, H], n=n, root=f.get('root') or [f['base'][0], f['base'][-1]], **{k2: f[k2] for k2 in ('R', 'ang', 'tilt', 'curl', 'pleat')}, back=f.get('back', 0)); X += W + 2 * PAD + 6
            fans.append(g)
        sp = []; S = int(SW * 1.0)
        for P in c['spines']:
            t = (np.arange(H) + .5) / H; C = quad(*P, t); d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = np.stack([-d[:, 1], d[:, 0]], -1)
            o = np.arange(S) - (S - 1) / 2; Q = C[:, None] + N[:, None] * o[None, :, None]; al = smp(fin[..., 3:], Q[..., 0], Q[..., 1])[..., 0]; col = smp(body[..., :3], Q[..., 0], Q[..., 1])
            on = al > 110; mid = (S - 1) / 2; lo, hi = np.zeros(H), np.zeros(H)
            for y in range(H):
                z = np.flatnonzero(on[y]); 
                if len(z): 
                    s0 = z[np.argmin(abs(z - mid))]; e0 = s0
                    while s0 > 0 and on[y, s0 - 1]: s0 -= 1
                    while e0 < S - 1 and on[y, e0 + 1]: e0 += 1
                    lo[y], hi[y] = s0 - mid, e0 - mid + 1
            m0 = ndimage.gaussian_filter1d(ndimage.median_filter((lo + hi) / 2, 9), 3); wd = ndimage.gaussian_filter1d(ndimage.median_filter((hi - lo) / 2, 9), 2)
            root = np.median(wd[60:140]); wd = np.where(t < .3, np.minimum(wd, root * 1.25), wd); m0 = m0 * np.clip(t / .3, 0, 1)  # 付け根は膜がつながって太く測れる
            # 色は棘の幅いっぱいに広げて置く（段の横いっぱい＝棘の左右の縁）
            q = np.linspace(-.86, .86, S)[None, :] * np.maximum(wd, .8)[:, None] + m0[:, None]; Q = C[:, None] + N[:, None] * q[..., None]
            band[:, X:X + S, :3] = smp(body[..., :3], Q[..., 0], Q[..., 1]); band[:, X:X + S, 3] = 255
            ks = np.linspace(0, H - 1, 11).astype(int); L = C + N * m0[:, None]
            sp.append(dict(px=[X, 0, S, H], p=[[round(float(L[k, 0]), 1), round(float(L[k, 1]), 1), round(float(max(.5, wd[k])), 1)] for k in ks])); X += S + 4
        assert X <= w, (i, X)
        # 胸びれに隠れた体：隠れていない行の縞を鏡写しに延ばす
        cl = np.array(c['clean'], float); xs = np.arange(w); ya = np.interp(xs, cl[:, 0], cl[:, 1]); yb = np.interp(xs, cl[:, 0], cl[:, 2]); hole = poly(c['hole']); yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        A, B = ya[None, :], yb[None, :]; sp2 = np.maximum(6, B - A); ph = np.abs((yy - A) % (2 * sp2)); my = A + np.where(ph > sp2, 2 * sp2 - ph, ph); fill = smp(body[..., :3], xx, my)
        ins = (yy >= A) & (yy <= B); m = ndimage.gaussian_filter((hole & ~ins).astype(np.float32), 2.5)[..., None]; body[..., :3] = body[..., :3] * (1 - m) + fill * m
        bodyA = np.interp(xs, *zip(*c['top'])), np.interp(xs, *zip(*c['bot'])); body[..., 3] = np.where((yy > bodyA[0] - 6) & (yy < bodyA[1] + 6), 255, body[..., 3])
        for P in c['erase']: fin[poly(P), 3] = 0
        inb = (yy > bodyA[0] + 3) & (yy < bodyA[1] - 3) & (xx >= c['top'][0][0]) & (xx <= c['top'][-1][0]);  # 尾びれの上まで体の色を塗らない
        fin[inb] = body[inb]  # 体の中のひれの段は体と同じ絵
        st = np.unique(np.concatenate([np.linspace(c['top'][0][0], c['top'][-1][0], 81)])); f = lambda k: PchipInterpolator(*np.array(c[k], float).T)(st)
        j['stations'] = [[round(p['left'] - x * kx, 6), round(p['top'] - u * ky, 6), round(p['top'] - v * ky, 6)] for x, u, v in zip(st, f('top'), f('bot'))]
        j['snout'], j['tail'] = j['stations'][0][0], j['stations'][-1][0]; j['pect'] = None; p['ph'] = H; j['fan'] = dict(fans=fans, spines=sp)
        r = np.concatenate([body, fin, band]).clip(0, 255).astype(np.uint8); Image.fromarray(r).save(f'{out}/{i}.webp', quality=90, method=4, exact=True); json.dump(j, open(f'{out}/{i}.json', 'w'), separators=(',', ':')); print(i, r.shape, X)

if __name__ == '__main__': main(sys.argv[1], sys.argv[2], sys.argv[3].split(',') if len(sys.argv) > 3 else list(D))
