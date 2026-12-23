"""素材画像の機械QA: 背景の均一さ・魚の占有率・輪郭チェック。使い方: python3 qa.py refs/fish/<id>.png"""
import sys, numpy as np
from PIL import Image
def check(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(float)
    H, W, _ = im.shape
    corners = np.concatenate([im[:40,:40].reshape(-1,3), im[:40,-40:].reshape(-1,3), im[-40:,:40].reshape(-1,3), im[-40:,-40:].reshape(-1,3)])
    bg = corners.mean(0); bgstd = corners.std(0).max()
    diff = np.linalg.norm(im - bg, axis=-1)
    mask = diff > 40
    ys, xs = np.where(mask)
    if len(xs) == 0: return 'FAIL empty'
    occ_w = (xs.max()-xs.min())/W; occ_h = (ys.max()-ys.min())/H
    ok = bgstd < 14 and 0.55 < occ_w < 0.97 and 0.15 < occ_h < 0.9
    return f"{'PASS' if ok else 'FAIL'} bgstd={bgstd:.1f} occ_w={occ_w:.2f} occ_h={occ_h:.2f} size={W}x{H}"
for p in sys.argv[1:]:
    print(p.split('/')[-1], check(p))
