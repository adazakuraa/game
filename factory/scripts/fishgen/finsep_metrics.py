"""Prominence metrics for fin separation targets (fin-parts-spec.md).
For each species: load refs/fish/<id>.png and the fins-removed photo
(<id>_nofins.png if present, else <id>_nofins_auto.png), build masks the same
way as qa.py / build.py (background = corner colour, diff > 40), split the
fin mask into connected components, classify each like fishgen's
_median_kind (above the body outline = dorsal, below + rear centroid = anal,
past the body's rear end = caudal), and measure per class:
  - h: tallest fin height in a column / body depth in that column (max)
  - a: fin area / body area (summed over components of the class)
Usage: python3 finsep_metrics.py <id> [<id> ...]  -> JSON on stdout
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

REF = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "refs", "fish")


def mask_of(path):
    im = np.asarray(Image.open(path).convert("RGB")).astype(float)
    corners = np.concatenate([im[:40, :40].reshape(-1, 3), im[:40, -40:].reshape(-1, 3),
                              im[-40:, :40].reshape(-1, 3), im[-40:, -40:].reshape(-1, 3)])
    bg = corners.mean(0)
    return np.linalg.norm(im - bg, axis=-1) > 40


def analyze(sid):
    src = os.path.join(REF, sid + ".png")
    nf = os.path.join(REF, sid + "_nofins.png")
    if not os.path.exists(nf):
        nf = os.path.join(REF, sid + "_nofins_auto.png")
    if not os.path.exists(src) or not os.path.exists(nf):
        return {"id": sid, "error": "missing src or nofins"}
    fish = mask_of(src)
    body = mask_of(nf)
    if fish.shape != body.shape:
        return {"id": sid, "error": "shape mismatch"}
    cols = np.flatnonzero(body.any(0))
    if len(cols) < 10:
        return {"id": sid, "error": "body too small"}
    XF, XB = int(cols.min()), int(cols.max())
    W = fish.shape[1]
    top = np.full(W, -1)
    bot = np.full(W, -1)
    for x in range(XF, XB + 1):
        ys = np.flatnonzero(body[:, x])
        if len(ys):
            top[x], bot[x] = ys[0], ys[-1]
    ok = top >= 0
    xi = np.arange(W)
    top = np.interp(xi, xi[ok], top[ok])
    bot = np.interp(xi, xi[ok], bot[ok])
    # representative body depth: 75th percentile over body columns (per-column
    # depth degenerates to a few px near the snout / tail tip and explodes ratios)
    depth_ref = float(np.percentile(bot[ok] - top[ok], 75))
    body_area = float(body.sum())
    fin = fish & ~ndimage.binary_dilation(body, iterations=2)
    # zone-level split (v2): classify fin pixels by position vs the body
    # outline first, then label components per zone. A dorsal run fused with
    # the caudal fin in one mask component is still counted as dorsal for
    # its in-front-of-XB part; pixels past the body's rear end are caudal.
    yy, xx = np.mgrid[0:fin.shape[0], 0:fin.shape[1]]
    front = fin & (xx <= XB + 2)
    zones = {"dorsal": front & (yy < top[xx]),
             "anal": front & (yy > bot[xx])}
    agg = {"dorsal": {"h": 0.0, "a": 0.0}, "anal": {"h": 0.0, "a": 0.0}}
    for kind, zm in zones.items():
        lab, n = ndimage.label(zm)
        for i in range(1, n + 1):
            ys, xs = np.nonzero(lab == i)
            if len(xs) < 0.003 * fish.sum():
                continue
            if kind == "anal" and (float(xs.mean()) - XF) / max(XB - XF, 1) <= 0.45:
                continue  # pelvic zone, not anal
            hmax = 0.0
            for x in np.unique(xs):
                col = ys[xs == x]
                h = (top[x] - col.min()) if kind == "dorsal" else (col.max() - bot[x])
                hmax = max(hmax, h / depth_ref)
            agg[kind]["h"] = max(agg[kind]["h"], float(hmax))
            agg[kind]["a"] += len(xs) / body_area
    return {"id": sid,
            "dorsal_h": round(agg["dorsal"]["h"], 3), "dorsal_a": round(agg["dorsal"]["a"], 4),
            "anal_h": round(agg["anal"]["h"], 3), "anal_a": round(agg["anal"]["a"], 4),
            "body_px": int(body_area)}


if __name__ == "__main__":
    out = []
    for sid in sys.argv[1:]:
        try:
            out.append(analyze(sid))
        except Exception as e:
            out.append({"id": sid, "error": str(e)})
    print(json.dumps(out, ensure_ascii=False, indent=1))
