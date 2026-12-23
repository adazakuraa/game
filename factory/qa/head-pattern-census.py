"""頭付近の本来ない色・模様（auto_nofins の輪郭フィット不良）の全数調査。

build.py の auto_nofins を純 numpy で再現し、各種について
  - headcut : 頭部（体前部）でフィットが魚の輪郭より内側へ切れ込む深さ（体高比）
  - intrusion_top / intrusion_bot : 背びれ・しりびれの付け根より外へ
    フィットが入り込む深さ。付け根は素材写真の質感（鱗の細かい凹凸＝局所標準偏差）が
    体幹から外側へたどって持続的に弱くなる行として推定する
を測る。対象はゲームの photo-audit records に載る種（ウミウシ類・削除決定種・
keep_old を除く）のうち、自動下ごしらえ（_nofins_auto）で作られたもの。
使い方: python3 head-pattern-census.py [id ...]  （省略時は全対象）
出力: /tmp/headpat/census.json
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = "/tmp/headpat/census.json"


def ss(e0, e1, x):
    t = np.clip((x - e0) / max(e1 - e0, 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def box_blur(a, r):
    if r <= 0:
        return a
    k = 2 * r + 1
    if a.ndim == 2:
        return ndimage.uniform_filter(a, size=k, mode="nearest")
    return ndimage.uniform_filter(a, size=(k, k, 1), mode="nearest")


def largest_comp(m):
    lab, n = ndimage.label(m)
    if n == 0:
        return m
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    return lab == (int(np.argmax(sizes)) + 1)


def robust_edge(u, e, outward, deg=6, tol=4.0, iters=10):
    w = np.ones_like(e)
    c = None
    for _ in range(iters):
        c = np.polyfit(u, e, deg, w=w + 1e-6)
        f = np.polyval(c, u)
        w = ((e - f) * outward < tol).astype(float)
    return np.polyval(c, u)


def load_rgb(path):
    im = Image.open(path).convert("RGB")
    return np.asarray(im).astype(np.float32) / 255.0


def auto_fit(src):
    """build.py auto_nofins の再現。ft, fb, xs(体の列), M, depth を返す"""
    H, W = src.shape[:2]
    border = np.concatenate([src[:12].reshape(-1, 3), src[-12:].reshape(-1, 3),
                             src[:, :12].reshape(-1, 3), src[:, -12:].reshape(-1, 3)])
    bg = np.median(border, 0)
    diff = np.linalg.norm(src - bg, axis=-1)
    mx, mn = src.max(-1), src.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    a = np.maximum(ss(0.05, 0.12, diff), ss(0.12, 0.25, sat) * ss(0.04, 0.08, diff))
    M = largest_comp(box_blur(a, 2) > 0.5)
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
    w_tip = ss(0.0, 0.05, u)
    ft = w_tip * ft + (1 - w_tip) * top
    fb = w_tip * fb + (1 - w_tip) * bot
    ft = np.maximum(ft, top)
    fb = np.minimum(fb, bot)
    return ft, fb, xs, M, depth


def std_map(src):
    lum = src @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    m = ndimage.uniform_filter(lum, size=13, mode="nearest")
    m2 = ndimage.uniform_filter(lum * lum, size=13, mode="nearest")
    return np.sqrt(np.maximum(m2 - m * m, 0))


def walk_base(std, x, ytop, ybot, direction):
    """体幹（質感最大の行）から外側へたどり、質感が持続的に弱くなる行＝ひれの付け根の行を返す。
    direction=-1: 上方向（背びれ）。+1: 下方向（しりびれ）。付け根が無ければ輪郭の端を返す。"""
    seg = std[ytop: ybot + 1, x]
    if len(seg) < 30:
        return ytop if direction < 0 else ybot, 0.0
    prof = ndimage.uniform_filter1d(seg, size=9, mode="nearest")
    q1, q3 = len(prof) // 4, 3 * len(prof) // 4
    mid = prof[q1:q3]
    core = float(np.max(mid)) if len(mid) else 0.0
    icore = q1 + (int(np.argmax(mid)) if len(mid) else 0)
    thr = max(0.45 * core, 0.015)
    if direction < 0:
        run = 0
        for i in range(icore, -1, -1):
            if prof[i] < thr:
                run += 1
                if run >= 10:
                    return ytop + i + 10, core
            else:
                run = 0
        return ytop, core
    run = 0
    for i in range(icore, len(prof)):
        if prof[i] < thr:
            run += 1
            if run >= 10:
                return ytop + i - 10, core
        else:
            run = 0
    return ybot, core


def analyse(sid, src_path):
    src = load_rgb(src_path)
    ft, fb, xs, M, depth = auto_fit(src)
    if depth <= 0 or len(xs) < 50:
        return dict(id=sid, error="degenerate")
    fish_top = np.array([np.flatnonzero(M[:, x])[0] for x in xs], float)
    fish_bot = np.array([np.flatnonzero(M[:, x])[-1] for x in xs], float)
    n = len(xs)
    u = (xs - xs[0]) / max(xs[-1] - xs[0], 1)
    head = (u >= 0.04) & (u <= 0.25)
    hc = (ft - fish_top) / depth
    res = dict(id=sid, depth=round(depth, 1),
               headcut_max=round(float(hc[head].max()), 3) if head.any() else 0.0,
               headcut_span=round(float((hc[head] > 0.04).mean()), 2) if head.any() else 0.0)
    win = max(31, int(0.15 * n) | 1)
    base_top = ndimage.percentile_filter(fish_top, 85, size=win, mode="nearest")
    base_bot = ndimage.percentile_filter(fish_bot, 15, size=win, mode="nearest")
    protr = {"top": fish_top < base_top - 0.05 * depth,
             "bot": fish_bot > base_bot + 0.05 * depth}
    # フィットが「体縁の目安（ベースライン）」より外（ひれ側）へ出ている深さ。
    # 正常なフィットは体縁に沿うのでベースライン付近か内側にある。
    for name, base, edge, sgn in (("top", base_top, ft, +1), ("bot", base_bot, fb, -1)):
        d = sgn * (base - edge) / depth if name == "top" else sgn * (edge - base) / depth
        cols_i = np.flatnonzero(protr[name])
        if len(cols_i):
            dv = d[cols_i]
            res[f"intr_{name}_max"] = round(float(dv.max()), 3)
            res[f"intr_{name}_frac"] = round(float((dv > 0.03).mean()), 2)
        else:
            res[f"intr_{name}_max"] = 0.0
            res[f"intr_{name}_frac"] = 0.0
        # 冠が実際に読む画素（フィット線上の写真の色）と、体縁のすぐ内側の色の差。
        # ひれと体が同色の種では侵入があっても見た目に出ない。
        Himg = src.shape[0]
        xi = xs.astype(int)
        ei = np.clip(edge, 0, Himg - 1).astype(int)
        inward = (edge + (0.12 * depth if name == "top" else -0.12 * depth))
        ii = np.clip(inward, 0, Himg - 1).astype(int)
        cd = np.linalg.norm(src[ei, xi] - src[ii, xi], axis=-1)
        bad = d > 0.03
        res[f"colormix_{name}"] = round(float(cd[bad].mean()), 3) if bad.any() else 0.0
        res[f"protr_{name}_cols"] = int(len(cols_i))
        res[f"edge_{name}_max"] = round(float(d.max()), 3)
    std = std_map(src)
    mid = std[int(0.3 * src.shape[0]): int(0.7 * src.shape[0])]
    res["core_std_med"] = round(float(np.median(mid)), 4)
    return res


def main():
    recs = json.load(open("/tmp/headpat/records.json"))
    led = {e["game_id"]: e for e in json.load(open(os.path.join(ROOT, "ledger.json")))}
    rj = json.load(open(os.path.join(ROOT, "remake-20261210.json")))
    excl = set(rj.get("keep_old", [])) | set(rj.get("delete_species", []))
    excl.add("madaratarumi-young")
    models = {}
    for r in recs:
        if r["kind"] == "nudi":
            continue
        models.setdefault(r["model"], r["kind"])
    only = sys.argv[1:]
    out = {}
    skipped = dict(handmade=0, noimg=0, noglb=0, excluded=0)
    for mid, kind in sorted(models.items()):
        if only and mid not in only:
            continue
        if mid in excl or (mid in led and led[mid].get("status") == "deleted"):
            skipped["excluded"] += 1
            continue
        e = led.get(mid)
        img = e["img"] if e and e.get("img") else f"refs/fish/{mid}.png"
        src_path = os.path.join(ROOT, img)
        if not os.path.exists(src_path):
            skipped["noimg"] += 1
            continue
        if not os.path.exists(os.path.join(ROOT, "public/fish/v2", mid + ".glb")):
            skipped["noglb"] += 1
            continue
        base = img[:-4] if img.endswith(".png") else img
        if os.path.exists(os.path.join(ROOT, base + "_nofins.png")):
            skipped["handmade"] += 1
            continue
        try:
            r = analyse(mid, src_path)
            r["kind"] = kind
            out[mid] = r
        except Exception as ex:
            out[mid] = dict(id=mid, error=repr(ex))
    json.dump(dict(results=out, skipped=skipped), open(OUT, "w"), ensure_ascii=False, indent=1)
    ok = [r for r in out.values() if "error" not in r]
    print("analysed", len(ok), "errors", len(out) - len(ok), "skipped", skipped)
    rank = sorted(ok, key=lambda r: -(max(r["headcut_max"], r["intr_top_max"], r["intr_bot_max"])))
    for r in rank[:40]:
        print(f"{r['id']:24s} head={r['headcut_max']:.3f}/{r['headcut_span']:.2f} "
              f"top={r['intr_top_max']:.3f}/{r['intr_top_frac']:.2f} "
              f"bot={r['intr_bot_max']:.3f}/{r['intr_bot_frac']:.2f} std={r['core_std_med']:.3f}")


if __name__ == "__main__":
    main()
