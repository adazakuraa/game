#!/usr/bin/env python3
"""Measure tilt of fish source images in refs/fish.

Mask: pixels whose color differs from the background (median of the four
corner patches) by > 28 (Euclidean in RGB). Largest connected component wins.
Axis measures (image coords, x right, y down; head is at LEFT):
  - reg_angle: weighted linear regression of per-column mask centroid y
    over columns spanning 12%..88% of the mask's x-extent, weighted by
    column pixel count. Positive angle = tail lower than head = head-up
    (nose-up) tilt.
  - pca_angle: principal-axis angle of the whole mask, same sign convention.
Primary reported angle = reg_angle.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

REF = Path(__file__).resolve().parent.parent / "refs" / "fish"


def load_mask(path: Path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    scale = 640 / w
    if scale < 1:
        im = im.resize((640, max(1, int(h * scale))), Image.BILINEAR)
    a = np.asarray(im).astype(np.float32)
    H, W = a.shape[:2]
    cs = 12
    corners = np.concatenate([
        a[:cs, :cs].reshape(-1, 3), a[:cs, -cs:].reshape(-1, 3),
        a[-cs:, :cs].reshape(-1, 3), a[-cs:, -cs:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
    mask = dist > 28
    lab, n = ndimage.label(mask)
    if n == 0:
        return None
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    mask = lab == (int(np.argmax(sizes)) + 1)
    # drop tiny specks far from main body already handled by CC; fill holes
    mask = ndimage.binary_fill_holes(mask)
    return mask


def measure(mask):
    ys, xs = np.nonzero(mask)
    if len(xs) < 200:
        return None
    x0, x1 = xs.min(), xs.max()
    span = x1 - x0
    # column centroid regression over 12%..88% of extent
    cols = []
    for x in range(int(x0 + 0.12 * span), int(x0 + 0.88 * span) + 1):
        col = mask[:, x]
        yy = np.nonzero(col)[0]
        if len(yy) >= 3:
            cols.append((x, yy.mean(), len(yy)))
    cols = np.array(cols, dtype=np.float64)
    X, Y, Wt = cols[:, 0], cols[:, 1], cols[:, 2]
    xm = np.average(X, weights=Wt); ym = np.average(Y, weights=Wt)
    slope = np.sum(Wt * (X - xm) * (Y - ym)) / np.sum(Wt * (X - xm) ** 2)
    reg = math.degrees(math.atan(slope))
    # PCA
    cx, cy = xs.mean(), ys.mean()
    cov = np.cov(np.stack([xs - cx, ys - cy]))
    evals, evecs = np.linalg.eigh(cov)
    v = evecs[:, int(np.argmax(evals))]
    if v[0] < 0:
        v = -v
    pca = math.degrees(math.atan2(v[1], v[0]))
    return dict(reg=reg, pca=pca, npix=int(len(xs)),
                aspect=float(span / max(1, ys.max() - ys.min())))


def main():
    names = sys.argv[1:]
    out = {}
    for name in names:
        m = load_mask(REF / f"{name}.png")
        out[name] = measure(m) if m is not None else None
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
