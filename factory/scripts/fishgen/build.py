"""Builds the photo fish: fishgen.py, with an automatic stand-in for <id>_nofins.png when Codex has not made
one (the body outline is smooth, fins are bumps sticking out of it).
blender -b --factory-startup -P scripts/fishgen/build.py -- mebaru kasago
FISH_LOD=1 for the far (_lo) versions."""
import hashlib
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fishgen as fg  # noqa: E402


def robust_edge(u, e, outward, deg=6, tol=4.0, iters=10):
    """Fit a smooth body edge e(u) through the silhouette edge, ignoring points that stick OUT (fins):
    outward = -1 for the upper edge (fins make it smaller), +1 for the lower edge."""
    w = np.ones_like(e)
    for _ in range(iters):
        c = np.polyfit(u, e, deg, w=w + 1e-6)
        f = np.polyval(c, u)
        w = ((e - f) * outward < tol).astype(float)
    return np.polyval(c, u)


def auto_nofins(path, out):
    src = _load_rgb(path)
    H, W = src.shape[:2]
    border = np.concatenate([src[:12].reshape(-1, 3), src[-12:].reshape(-1, 3), src[:, :12].reshape(-1, 3),
                             src[:, -12:].reshape(-1, 3)])
    bg = np.median(border, 0)
    diff = np.linalg.norm(src - bg, axis=-1)
    mx, mn = src.max(-1), src.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    a = np.maximum(fg.ss(0.05, 0.12, diff), fg.ss(0.12, 0.25, sat) * fg.ss(0.04, 0.08, diff))
    M = fg.components(fg.box_blur(a, 2) > 0.5)[0]
    cols = np.flatnonzero(M.any(0))
    xs0, xt = int(cols.min()), int(cols.max())
    L = xt - xs0
    hM = M.sum(0).astype(float)
    lo, hi = xs0 + int(0.68 * L), xs0 + int(0.95 * L)
    hs = np.convolve(hM, np.ones(9) / 9, "same")
    xp = lo + int(np.argmin(hs[lo:hi]))
    xs = np.arange(xs0, xp + 1)
    top = np.array([np.flatnonzero(M[:, x])[0] for x in xs], float)
    bot = np.array([np.flatnonzero(M[:, x])[-1] for x in xs], float)
    depth = float(np.percentile(bot - top, 75))
    u = (xs - xs0) / max(xp - xs0, 1)
    tol = max(3.0, 0.02 * depth)
    ft = robust_edge(u, top, -1, tol=tol)
    fb = robust_edge(u, bot, +1, tol=tol)
    # 口先の先端では上下の縁が一点へ収束し、6 次の当てはめでは追い切れずに内側へ
    # 潰れて、体が全長の 1〜1.7% 短くなった（イッテンフエダイ・カンムリ・ミスジ
    # 2026-12-13、DD-1）。先端側 5% は当てはめでなく写真の縁そのものへなだらかに
    # 戻す（ひれの飛び出しはこの範囲にはほぼ無く、あっても下の B &= M と体の
    # マスク側の処理で落ちる）
    w_tip = fg.ss(0.0, 0.05, u)
    ft = w_tip * ft + (1 - w_tip) * top
    fb = w_tip * fb + (1 - w_tip) * bot
    ft = np.maximum(ft, top)
    fb = np.minimum(fb, bot)
    B = np.zeros_like(M)
    yy = np.arange(H)[:, None]
    B[:, xs0:xp + 1] = (yy >= ft[None, :]) & (yy <= fb[None, :])
    B &= M
    print("auto nofins", os.path.basename(out), "snout", xs0, "peduncle", xp, "tail", xt)
    out_img = np.where(B[..., None], src, bg[None, None, :])
    img = bpy.data.images.new("auto", W, H)
    img.pixels.foreach_set(np.concatenate([out_img[::-1], np.ones((H, W, 1), np.float32)], -1).astype(np.float32).ravel())
    img.filepath_raw = out
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


_load_rgb = fg.load_rgb


# --- stale-auto guard --------------------------------------------------------
# An auto stand-in is only valid for the exact source photo it was generated
# from. A source photo that gets replaced (e.g. a remake) silently invalidates
# the auto, and the species then builds with the OLD silhouette and pattern
# (2026-12-12: 32 of the sample-50 species were stale this way).
# Guard: record the source's SHA-256 plus the generator version in a sidecar
# file "<auto>.srchash"; on load, regenerate the auto whenever the recorded
# key does not match the current source. Content-based, never mtime-based
# (an mtime freshness check caused a past incident). Bump AUTO_NOFINS_VERSION
# whenever auto_nofins changes, so old autos are regenerated once.
AUTO_NOFINS_VERSION = "2"  # v2 (2026-12-13, DD-1): 口先の先端 5% を当てはめでなく写真の縁へ戻す（先端の潰れで体が 1〜1.7% 短くなるのを修正）


def _auto_key(src):
    h = hashlib.sha256()
    with open(src, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return AUTO_NOFINS_VERSION + ":" + h.hexdigest()


def _auto_fresh(auto, src):
    try:
        with open(auto + ".srchash") as f:
            return f.read().strip() == _auto_key(src)
    except OSError:
        return False


def _auto_remember(auto, src):
    tmp = auto + ".srchash.tmp"
    with open(tmp, "w") as f:
        f.write(_auto_key(src))
    os.replace(tmp, auto + ".srchash")


def load_or_auto(path):
    """fins-removed photo if Codex made one, else the automatic stand-in"""
    if path.endswith("_nofins.png") and not os.path.exists(path):
        auto = path.replace("_nofins.png", "_nofins_auto.png")
        src = path.replace("_nofins.png", ".png")
        if not os.path.exists(auto):
            auto_nofins(src, auto)
            _auto_remember(auto, src)
        elif os.path.exists(src) and not _auto_fresh(auto, src):
            print("auto nofins STALE, regenerating:", os.path.basename(auto))
            auto_nofins(src, auto)
            _auto_remember(auto, src)
        path = auto
    return _load_rgb(path)


fg.load_rgb = load_or_auto

if __name__ == "__main__":
    ids = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["mebaru", "kasago"]
    for sid in ids:
        try:
            fg.make(sid)
        except Exception as e:
            import traceback
            traceback.print_exc()
            print("FISHFAIL", sid, e)
