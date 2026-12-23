#!/usr/bin/env python3
"""素材の角度ずれ（体の傾き）を直す。data/source-level.json の角度（プラス＝頭上がり）だけ回して水平にする。

素材 PNG だけを回すと登録と食い違うので、_nofins.png・_pect.json・_eye.json も同じ回転で写す。
_nofins_auto.png は構築時に作り直されるので出力しない。元の素材は書き換えず、出力先のフォルダに書く。
使い方: level_source.py <元の refs/fish> <出力先> [id,id,...]
"""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))

def level(src, out, i, deg):
    im = np.asarray(Image.open(f'{src}/{i}.png').convert('RGB')).astype(np.float32); h, w = im.shape[:2]
    t = math.radians(deg); c, s = math.cos(t), math.sin(t)
    # 頭が左・画像は下向きが +y。頭上がり（尾が下）を直すには、尾を上へ＝画面上で反時計回り
    cx, cy = w / 2, h / 2
    fwd = lambda x, y: (cx + c * (x - cx) + s * (y - cy), cy - s * (x - cx) + c * (y - cy))
    # 魚が枠から出ないだけの余白を足す
    bg = np.median(np.concatenate([im[:12, :12].reshape(-1, 3), im[:12, -12:].reshape(-1, 3), im[-12:, :12].reshape(-1, 3), im[-12:, -12:].reshape(-1, 3)]), 0)
    lb, _ = ndimage.label(np.linalg.norm(im - bg, axis=-1) > 28); z = np.bincount(lb.ravel()); z[0] = 0
    ys, xs = np.nonzero(lb == z.argmax()); X, Y = fwd(xs, ys); m = 40
    l, tp, r, b = (max(0, int(math.ceil(v))) for v in (m - X.min(), m - Y.min(), X.max() + m - w, Y.max() + m - h))
    W, H = w + l + r, h + tp + b
    M = np.array([[c, s], [-s, c]])  # 出力 (y, x) → 入力 (y, x)
    off = np.array([cy, cx]) - M @ np.array([cy + tp, cx + l])
    def rot(a): return np.dstack([ndimage.affine_transform(a[..., k], M, off, (H, W), order=3, mode='nearest') for k in range(3)]).clip(0, 255).round().astype(np.uint8)
    Image.fromarray(rot(im)).save(f'{out}/{i}.png')
    n = f'{src}/{i}_nofins.png'
    if os.path.exists(n): Image.fromarray(rot(np.asarray(Image.open(n).convert('RGB')).astype(np.float32))).save(f'{out}/{i}_nofins.png')
    P = lambda x, y: tuple(round(float(v), 1) for v in np.add(fwd(x, y), (l, tp)))
    f = f'{src}/{i}_pect.json'
    if os.path.exists(f): d = json.load(open(f)); d['poly'] = [list(P(*q)) for q in d['poly']]; json.dump(d, open(f'{out}/{i}_pect.json', 'w'))
    f = f'{src}/{i}_eye.json'
    if os.path.exists(f): d = json.load(open(f)); d['x'], d['y'] = P(d['x'], d['y']); json.dump(d, open(f'{out}/{i}_eye.json', 'w'))
    return i

if __name__ == '__main__':
    T = json.load(open(os.path.join(HERE, '..', 'data', 'source-level.json')))
    ids = sys.argv[3].split(',') if len(sys.argv) > 3 else list(T); os.makedirs(sys.argv[2], exist_ok=True)
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as ex:
        for i in ex.map(level, [sys.argv[1]] * len(ids), [sys.argv[2]] * len(ids), ids, [T[i] for i in ids]): print('ok', i)
