#!/usr/bin/env python3
"""ひれの外周の仕上げ（pect.py の後に 1 回だけ。json の rim:1 で二度掛けを防ぐ）。
使い方: rim.py <入力の板フォルダ> <出力> [id,…]
 1. 素材の輪郭に残った細い黒い縁取り（4 画素まで）を、すぐ内側の色に替える。黒い帯（もっと太いもの）は残す
 2. ひれの縁を薄くして、切り抜いたように見えないようにする（胸びれは広め）"""
import sys, os, json, glob
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1:3]; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None

def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def row(px, pect, finop):
    al = px[..., 3].astype(float); m = al > 100
    if m.sum() < 50: return px
    d = nd.distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1]
    rgb = px[..., :3].astype(float); W = px.shape[1] / 1024
    core = d >= 4.5 * W
    if core.any() and not pect:
        dist, (iy, ix) = nd.distance_transform_edt(~core, return_indices=True)
        inn = nd.gaussian_filter(rgb, (1, 1, 0))[iy, ix]
        L = lambda c: c @ np.array([.3, .59, .11])
        dark = sm(8, 30, L(inn) - L(rgb)) * sm(8.5 * W, 6 * W, dist) * (m & ~core)
        rgb += (inn - rgb) * dark[..., None]
        # 透明な側の色も縁の色で埋める（縮小した時に黒がにじまない）
        _, (jy, jx) = nd.distance_transform_edt(~m, return_indices=True)
        near = ~m; rgb[near] = rgb[jy, jx][near]
    if finop:
        op = np.clip((al - 140) / 115, 0, 1)
        ys, xs = np.nonzero(m); size = np.hypot(np.ptp(ys), np.ptp(xs))
        w = max(3 * W, size * .05) if pect else 2.5 * W
        k = .3 + .7 * sm(0, w, d) if pect else .45 + .55 * sm(0, w, d)
        al = np.where(m, 140 + 115 * op * k, al)
    return np.concatenate([np.clip(rgb, 0, 255), al[..., None]], 2).round().astype(np.uint8)

def one(f):
    i = os.path.basename(f)[:-5]; j = json.load(open(f))
    if j.get('rim'): return i + ' 済'
    p = j['plate']; h, ph = p['h'], p.get('ph', 0)
    im = np.array(Image.open(f'{src}/{i}.webp').convert('RGBA'))
    if im.shape[0] != 2 * h + ph: return i + ' 寸法が違う'
    im[h:2 * h] = row(im[h:2 * h], False, j.get('finop'))
    if ph and not j.get('fan'): im[2 * h:] = pectrow(im[2 * h:], j)
    Image.fromarray(im).save(f'{out}/{i}.webp', quality=90, method=4, exact=True, alpha_quality=95)
    j['rim'] = 1; json.dump(j, open(f'{out}/{i}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    return ''

def pectrow(px, j):
    r = px.copy(); n = j['fill'][4] if j.get('fill') else len(px)  # その下は体の埋め直しに使う型なので触らない
    r[:n] = row(px[:n], True, j.get('finop')); return r

if __name__ == '__main__':
    os.makedirs(out, exist_ok=True)
    F = [f for f in sorted(glob.glob(src + '/*.json')) if not only or os.path.basename(f)[:-5] in only]
    with ProcessPoolExecutor() as ex: R = [r for r in ex.map(one, F) if r]
    print(len(F), '種', R[:20])
