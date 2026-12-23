"""Auto-QA measurement: side-view photo vs render comparison (primary screening).

For each species:
  - extract the fish mask from the source photo (flat background) and from the
    side render (alpha channel), orient both head-left, align by bounding box
  - silhouette IoU, body-depth ratio, per-column profile difference
  - eye: photo iris diameter from the registration circle (re-verified visually
    via the eye-crop sheet) + an automated dark/saturated-blob cross-check;
    model eye diameter/centre come from check_eye_geometry.py (mesh, _FIN tag)
  - tail shape: trailing-edge height, centre-filled (fork) agreement, lobe asymmetry
  - pattern position: per-zone (5x3) mean colour distance and dark-pixel fraction
  - texture detail (reference only): Laplacian variance ratio render/photo
  - mouth position: read from mouth_landmarks.json when present (semi-automatic:
    the operator reads the mouth corner off the head-crop images this script emits)

Usage: python3 measure.py <id> [<id> ...]
Reads : <factory>/refs/fish/<id>.png and <id>_eye.json,
        $QA_DIR/<id>_side.png, $QA_DIR/eye_geometry.json (optional)
Writes: $QA_DIR/overlays/<id>_*.png, $QA_DIR/metrics.json
QA_DIR defaults to <factory>/qa-renders. Species without <id>_eye.json are skipped.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
REFS = os.path.join(HERE, "..", "refs", "fish")
QA_DIR = os.environ.get("QA_DIR") or os.path.join(HERE, "..", "qa-renders")
IDS = sys.argv[1:]


def photo_mask(img):
    a = np.asarray(img.convert("RGB")).astype(int)
    bg = a[0, 0]
    dist = np.abs(a - bg).sum(axis=2)
    m = dist > 60
    m = ndimage.binary_closing(m, iterations=2)
    m = ndimage.binary_opening(m, iterations=1)
    lab, n = ndimage.label(m)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        m = lab == (1 + int(np.argmax(sizes)))
    return m


def render_mask(img):
    a = np.asarray(img.convert("RGBA"))
    return a[:, :, 3] > 128


def bbox(m):
    ys, xs = np.where(m)
    return xs.min(), xs.max(), ys.min(), ys.max()


def pct_bbox(m, lo=0.0005, hi=0.9995):
    """Robust bbox from coordinate percentiles (ignores stray specks / fin-ray tips)."""
    ys, xs = np.where(m)
    x0, x1 = np.quantile(xs, [lo, hi]).astype(int)
    y0, y1 = np.quantile(ys, [lo, hi]).astype(int)
    return x0, x1, y0, y1


def body_core(m):
    """Body core: points deeper than 18% of the max depth inside the mask.
    Thin fins and spines vanish; the trunk remains. Used as the alignment frame."""
    dist = ndimage.distance_transform_edt(m)
    core = m & (dist > 0.18 * dist.max())
    lab, n = ndimage.label(core)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        core = lab == (1 + int(np.argmax(sizes)))
    return core


def rgb_to_lab(rgb):
    rgb = rgb / 255.0
    rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = rgb @ m.T
    xyz = xyz / np.array([0.95047, 1.0, 1.08883])
    xyz = np.where(xyz > 0.008856, xyz ** (1 / 3), 7.787 * xyz + 16 / 116)
    L = 116 * xyz[..., 1] - 16
    A = 500 * (xyz[..., 0] - xyz[..., 1])
    B = 200 * (xyz[..., 1] - xyz[..., 2])
    return np.stack([L, A, B], axis=-1)


def eye_blob_diameter(img, cx, cy, r):
    """Cross-check: diameter of the dark-or-saturated blob around the eye centre."""
    a = np.asarray(img.convert("RGB")).astype(float)
    R = int(r * 1.6)
    x0, x1 = max(0, cx - R), min(a.shape[1], cx + R)
    y0, y1 = max(0, cy - R), min(a.shape[0], cy + R)
    crop = a[y0:y1, x0:x1]
    lum = crop.mean(axis=2)
    sat = (crop.max(axis=2) - crop.min(axis=2)) / (crop.max(axis=2) + 1e-6)
    eyeness = (255 - lum) / 255.0 + sat
    cc = (int(cy - y0), int(cx - x0))
    thr = np.percentile(eyeness, 72)
    m = eyeness > thr
    lab, n = ndimage.label(m)
    if n == 0 or lab[cc] == 0:
        return None
    blob = lab == lab[cc]
    area = blob.sum()
    return float(2 * np.sqrt(area / np.pi))


def measure(sid, eye_geo):
    photo = Image.open(os.path.join(REFS, f"{sid}.png"))
    # QA renders come out head-RIGHT (camera at -Y, head is +X); the source
    # photos are head-left. Flip first, then assert the orientation via the eye.
    render = Image.open(os.path.join(QA_DIR, f"{sid}_side.png")).transpose(Image.FLIP_LEFT_RIGHT)
    pm = photo_mask(photo)
    rm = render_mask(render)
    px0, px1, py0, py1 = bbox(pm)
    rx0, rx1, ry0, ry1 = bbox(rm)
    ptl = px1 - px0 + 1
    rtl = rx1 - rx0 + 1
    res = {"id": sid}
    res["photo_tl_px"] = int(ptl)
    res["depth_ratio_photo"] = round(float((py1 - py0 + 1) / ptl), 4)
    res["depth_ratio_render"] = round(float((ry1 - ry0 + 1) / rtl), 4)

    # Alignment: uniform scale by percentile TL, translation anchored on the EYE
    # (the one landmark registered exactly on both sides: eye.json on the photo,
    # mesh eye centre projected through the render's own bbox). The full bbox and
    # the distance-transform core were both tried as frames and rejected: fin
    # extents differ between a flat photo and a 3D render (v1), and the core of a
    # tapered body is a blob around the deepest section, not a spine (v2).
    eye = json.load(open(os.path.join(REFS, f"{sid}_eye.json")))
    ex0, ex1, ey0, ey1 = pct_bbox(rm)
    etl = ex1 - ex0 + 1
    scale = ptl / etl
    if eye_geo:
        erx = ex0 + eye_geo["eye_center_x_from_snout_ratio"] * etl
        ery = ey0 + eye_geo["eye_center_y_from_top_ratio"] * (ey1 - ey0 + 1)
        assert eye_geo["eye_center_x_from_snout_ratio"] < 0.4, "eye anchor not in the head third: orientation?"
    else:
        erx, ery = ex0, ey0
    rimg = render.resize((int(render.width * scale), int(render.height * scale)), Image.LANCZOS)
    rmask_full = np.zeros_like(pm)
    rcol = np.zeros((pm.shape[0], pm.shape[1], 4), dtype=np.uint8)
    ox, oy = int(eye["x"] - erx * scale), int(eye["y"] - ery * scale)
    sub = np.asarray(rimg)
    submask = sub[:, :, 3] > 128
    H, W = pm.shape
    sx0, sy0 = max(0, -ox), max(0, -oy)
    dx0, dy0 = max(0, ox), max(0, oy)
    sx1, sy1 = min(sub.shape[1], sx0 + (W - dx0)), min(sub.shape[0], sy0 + (H - dy0))
    rmask_full[dy0 : dy0 + (sy1 - sy0), dx0 : dx0 + (sx1 - sx0)] = submask[sy0:sy1, sx0:sx1]
    rcol[dy0 : dy0 + (sy1 - sy0), dx0 : dx0 + (sx1 - sx0)] = sub[sy0:sy1, sx0:sx1]
    inter = (pm & rmask_full).sum()
    union = (pm | rmask_full).sum()
    res["silhouette_iou"] = round(float(inter / union), 4)
    # diagnostic: best IoU over small translations (frame-error check)
    best = 0.0
    step = max(2, int(0.01 * ptl))
    for ddx in range(-int(0.03 * ptl), int(0.03 * ptl) + 1, step):
        for ddy in range(-int(0.03 * ptl), int(0.03 * ptl) + 1, step):
            sh = np.roll(np.roll(rmask_full, ddy, axis=0), ddx, axis=1)
            v = (pm & sh).sum() / max(1, (pm | sh).sum())
            best = max(best, float(v))
    res["silhouette_iou_best_shift"] = round(best, 4)

    # per-column profile difference (normalised by TL)
    def profile(m):
        top = np.where(m.any(axis=0), m.argmax(axis=0), -1)
        bot = np.where(m.any(axis=0), m.shape[0] - 1 - m[::-1].argmax(axis=0), -1)
        return top, bot

    pt, pb = profile(pm)
    rt, rb = profile(rmask_full)
    both = (pt >= 0) & (rt >= 0)
    prof_sel = (np.abs(pt[both] - rt[both]) + np.abs(pb[both] - rb[both])) / 2 / ptl
    prof = np.zeros_like(pt, dtype=float)
    prof[both] = prof_sel
    res["profile_mean_diff"] = round(float(prof_sel.mean()), 4)
    res["profile_max_diff"] = round(float(prof_sel.max()), 4)
    res["profile_max_x_ratio"] = round(float((int(np.argmax(prof)) - px0) / ptl), 3)

    # --- eye (photo side) ---
    eye = json.load(open(os.path.join(REFS, f"{sid}_eye.json")))
    res["eye_photo"] = {
        "center_x_from_snout_ratio": round(float((eye["x"] - px0) / ptl), 4),
        "diameter_ratio_reg": round(float(2 * eye["r"] / ptl), 4),
        "diameter_ratio_blob": None,
    }
    blob = eye_blob_diameter(photo, eye["x"], eye["y"], eye["r"])
    if blob:
        res["eye_photo"]["diameter_ratio_blob"] = round(float(blob / ptl), 4)
    if eye_geo:
        res["eye_model"] = {
            "diameter_ratio": eye_geo["eye_d_vert_ratio"],
            "center_x_from_snout_ratio": eye_geo["eye_center_x_from_snout_ratio"],
            "floating_verts": eye_geo["floating_verts"],
        }

    # --- tail shape (posterior 18% of TL, percentile trailing edge) ---
    def tail_metrics(m):
        _, ex1, _, _ = pct_bbox(m)
        x_start = px0 + int(0.82 * ptl)
        sub = m[:, x_start : ex1 + 1]
        heights = sub.sum(axis=0)
        te = heights[-3:].mean()  # trailing edge height
        midrow = (py0 + py1) // 2
        centre_filled = bool(m[midrow - 2 : midrow + 3, ex1 - 2 : ex1 + 1].mean() > 0.5)
        top_half = m[py0:midrow, x_start : ex1 + 1].sum()
        bot_half = m[midrow : py1 + 1, x_start : ex1 + 1].sum()
        return {
            "trailing_height_ratio": round(float(te / ptl), 4),
            "centre_filled": centre_filled,
            "lobe_asym": round(float(abs(top_half - bot_half) / max(1, top_half + bot_half)), 3),
        }

    res["tail_photo"] = tail_metrics(pm)
    res["tail_render"] = tail_metrics(rmask_full)

    # --- pattern position: 5x3 zones over the bbox, mask-intersection pixels ---
    parr = np.asarray(photo.convert("RGB")).astype(float)
    rarr = rcol[:, :, :3].astype(float)
    both_mask = pm & rmask_full
    zones = []
    for zi in range(3):
        for xi in range(5):
            zx0, zx1 = px0 + (px1 - px0) * xi // 5, px0 + (px1 - px0) * (xi + 1) // 5
            zy0, zy1 = py0 + (py1 - py0) * zi // 3, py0 + (py1 - py0) * (zi + 1) // 3
            zm = both_mask[zy0:zy1, zx0:zx1]
            if zm.sum() < 200:
                zones.append({"zone": f"c{xi}r{zi}", "n": int(zm.sum()), "deltaE": None})
                continue
            pl = rgb_to_lab(parr[zy0:zy1, zx0:zx1][zm])
            rl = rgb_to_lab(rarr[zy0:zy1, zx0:zx1][zm])
            de = float(np.linalg.norm(pl.mean(0) - rl.mean(0)))
            # shading-normalised variant: match the render zone's mean L to the
            # photo's, so the number reflects pattern placement, not QA lighting
            rl2 = rl.copy()
            rl2[:, 0] += pl[:, 0].mean() - rl[:, 0].mean()
            de_n = float(np.linalg.norm(pl.mean(0) - rl2.mean(0)))
            pdark = float((parr[zy0:zy1, zx0:zx1][zm].mean(axis=1) < 90).mean())
            rdark = float((rarr[zy0:zy1, zx0:zx1][zm].mean(axis=1) < 90).mean())
            zones.append(
                {"zone": f"c{xi}r{zi}", "n": int(zm.sum()), "deltaE": round(de, 1), "deltaE_norm": round(de_n, 1), "dark_photo": round(pdark, 3), "dark_render": round(rdark, 3)}
            )
    res["pattern_zones"] = zones

    # --- texture detail (reference): Laplacian variance over the body region ---
    def lap_var(imgarr, m):
        g = imgarr.mean(axis=2)
        lap = ndimage.convolve(g, np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]]))
        return float(lap[m].var())

    res["lap_var_photo"] = round(lap_var(parr, both_mask), 1)
    res["lap_var_render"] = round(lap_var(rarr, both_mask), 1)

    # --- overlay + crops ---
    ov = photo.convert("RGB").copy()
    edge = rmask_full ^ ndimage.binary_erosion(rmask_full)
    oa = np.asarray(ov).copy()
    oa[edge] = [255, 40, 40]
    ov = Image.fromarray(oa)
    crop = ov.crop((max(0, px0 - 20), max(0, py0 - 20), min(W, px1 + 21), min(H, py1 + 21)))
    crop.save(os.path.join(QA_DIR, "overlays", f"{sid}_overlay.png"))
    head = photo.crop((px0, py0, px0 + int(0.35 * ptl), py1 + 1))
    head.save(os.path.join(QA_DIR, "overlays", f"{sid}_head_photo.png"))
    hr = Image.fromarray(rcol).crop((px0, py0, px0 + int(0.35 * ptl), py1 + 1))
    hr.save(os.path.join(QA_DIR, "overlays", f"{sid}_head_render.png"))
    ec = photo.crop((eye["x"] - 3 * eye["r"], eye["y"] - 3 * eye["r"], eye["x"] + 3 * eye["r"], eye["y"] + 3 * eye["r"]))
    d = ImageDraw.Draw(ec)
    d.ellipse([2 * eye["r"], 2 * eye["r"], 4 * eye["r"], 4 * eye["r"]], outline=(255, 0, 0), width=3)
    ec = ec.resize((ec.width * 2, ec.height * 2), Image.NEAREST)
    ec.save(os.path.join(QA_DIR, "overlays", f"{sid}_eye.png"))
    return res


def main():
    eye_geo = {}
    eg_path = os.path.join(QA_DIR, "eye_geometry.json")
    if os.path.exists(eg_path):
        for line in open(eg_path):
            rec = json.loads(line)
            eye_geo[os.path.basename(rec["glb"]).replace(".glb", "")] = rec
    os.makedirs(os.path.join(QA_DIR, "overlays"), exist_ok=True)
    results = []
    for sid in IDS:
        if not os.path.exists(os.path.join(REFS, f"{sid}_eye.json")):
            print("SKIP", sid, "(no _eye.json)", flush=True)
            continue
        results.append(measure(sid, eye_geo.get(sid)))
        print("MEASURED", sid, flush=True)
    with open(os.path.join(QA_DIR, "metrics.json"), "w") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
