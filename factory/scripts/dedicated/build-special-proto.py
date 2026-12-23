"""Group A dedicated prototypes (build-a2): 5 cetaceans + plesiosaurus + ichthyosaurus.

Why dedicated: the standard kit turns the horizontal cetacean fluke into a
vertical tail sheet, tears the dorsal fin of kamairuka / handoiruka, and the
ichthyosaurus auto-nofins erased its pale belly (background #808080 is close
to the belly tone) leaving white blotches on throat/belly.

Method (per species):
- hand-painted body image: fin / flipper / fluke polygons (in bbox s,t
  fractions) are filled with the background colour, KEEPING the belly and
  the dark cape (custom low-threshold mask for kamairuka / ichthyosaurus).
- body = loft over the painted profile (width ratios from build-a multi-angle
  audit, registered in fishgen.py).
- fluke = two volumetric lobes (ellip_blade-style loft along +-Z), horizontal.
- pectoral / plesiosaur flippers = volumetric lofts angled down-back.
- dorsal fin = median sheet between painted back line and full silhouette.
- ichthyosaurus: vertical two-lobe tail via median sheets above/below the
  hand-bent peduncle band (spine bends into the LOWER lobe); 4 solid flippers;
  big eye domes.
Output: ~/workspace/lab-reef/build-a2/glb/<id>.glb and <id>_lo.glb
Run: python3 build-a2-proto.py [id ...]
"""
import importlib.util
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location(
    "proto", os.path.join(HERE, "build-dedicated-proto.py"))
P = importlib.util.module_from_spec(spec)
spec.loader.exec_module(P)
# flipper_vol / ellip_blade live in the trial2 builder (framework has no
# volumetric fin helper); it operates on the same framework Mesh.
spec2 = importlib.util.spec_from_file_location(
    "trial2", os.path.join(HERE, "build-trial2-proto.py"))
T = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(T)

OUT = os.path.expanduser("~/workspace/lab-reef/special-body/proto/a2")
GLB = os.path.join(OUT, "glb")
WORK = os.path.join(OUT, "work")
os.makedirs(GLB, exist_ok=True)
os.makedirs(WORK, exist_ok=True)
def half_remap(a, b):
    return lambda uv: (a + (b - a) * uv[0], uv[1])


# NOTE: the dedicated framework's uv() returns v = 1 - row/H, but its
# pack_tex stores the image unflipped, so in standard glTF viewers (and the
# game, cf. fishgen GLBs) the texture appears vertically flipped. All UV
# remaps below therefore flip v back: v' = 1 - v_framework.
R_UV = lambda uv: (0.5 + 0.5 * uv[0], 1.0 - uv[1])
L_UV = lambda uv: (0.5 * uv[0], 1.0 - uv[1])
R_UV2 = lambda u, v: (0.5 + 0.5 * u, 1.0 - v)  # median_fin_sheets takes (u, v) separately


def custom_mask(img, thr):
    """Subject mask with a low threshold for species whose body tone is close
    to the background (kamairuka cape, ichthyosaurus belly). Soft colour
    gradients split the animal into several components (cape / belly / fin),
    so keep the UNION of all sizable components that do not touch the image
    border (background gradient slabs touch the border)."""
    a = np.asarray(img).astype(np.int32)
    corner = a[2, 2]
    d = np.abs(a - corner).sum(-1)
    m = d > thr
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    if n == 0:
        return d > 70
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    border_ids = set(np.unique(np.concatenate(
        [lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    keep = [i + 1 for i, sz in enumerate(sizes)
            if sz >= 2000 and (i + 1) not in border_ids]
    m = np.isin(lab, keep)
    m = ndimage.binary_closing(m, iterations=2)
    m = ndimage.binary_fill_holes(m)
    return m


def paint_body(full_img, prof, polys):
    """Fill (s,t) polygons with the corner background colour."""
    img = full_img.copy()
    dr = ImageDraw.Draw(img)
    bg = full_img.getpixel((2, 2))[:3]
    W = prof.bx1 - prof.bx0
    H = prof.by1 - prof.by0
    for poly in polys:
        pts = [(prof.bx0 + s * W, prof.by0 + t * H) for s, t in poly]
        dr.polygon(pts, fill=bg)
    return img


def smooth_profile(st, k=25):
    st.top = P.smooth(st.top, k)
    st.bot = P.smooth(st.bot, k)
    return st


# ---------------------------------------------------------------- species data
# paint polygons in (s, t): s = 0 head .. 1 tail along bbox, t = 0 top .. 1 bottom
CET_FLUKE = dict(thick=(0.013, 0.0025))

SPECIES = {
    "shachi": dict(
        name="シャチ", L=7.0, width=0.68, thr=40,
        swim=dict(lam=1.0, freq=0.6, amp=0.3),
        paint=[
            [(0.435, 0.0), (0.565, 0.0), (0.565, 0.37), (0.435, 0.37)],          # dorsal fin
            [(0.215, 0.70), (0.35, 0.70), (0.35, 1.0), (0.215, 1.0)],           # pectoral
            [(0.86, 0.0), (1.0, 0.0), (1.0, 0.795), (0.86, 0.615)],             # fluke above band
            [(0.86, 0.775), (1.0, 0.80), (1.0, 1.0), (0.86, 1.0)],              # fluke below band
        ],
        dorsal=(0.445, 0.555),
        pect=dict(s=0.28, dir=(-0.42, -0.42), len=0.135, ch=(0.075, 0.025), th=0.012),
        fluke=dict(half=0.115, ch=(0.070, 0.008), dirx=-0.40, th=(0.013, 0.0025)),
        eye=(0.115, 0.20, 0.004),
    ),
    "humpback": dict(
        name="ザトウクジラ", L=13.0, width=0.65, thr=45,
        swim=dict(lam=1.0, freq=0.45, amp=0.25),
        paint=[
            [(0.57, 0.0), (0.64, 0.0), (0.64, 0.08), (0.57, 0.08)],             # dorsal hump+fin
            [(0.33, 0.47), (0.49, 0.47), (0.49, 1.0), (0.33, 1.0)],             # pectoral (long white blade)
            [(0.865, 0.0), (1.0, 0.0), (1.0, 0.37), (0.865, 0.235)],            # fluke above band
            [(0.865, 0.42), (1.0, 0.60), (1.0, 1.0), (0.865, 1.0)],             # fluke below band
        ],
        dorsal=None, ridge=(0.575, 0.64, 0.010),
        pect=dict(s=0.355, dir=(-0.25, -0.50), len=0.30, ch=(0.052, 0.010), th=0.008),
        fluke=dict(half=0.165, ch=(0.080, 0.010), dirx=-0.42, th=(0.014, 0.0025)),
        eye=(0.222, -0.55, 0.003),
    ),
    "plesiosaurus": dict(
        name="プレシオサウルス", L=3.5, width=0.72, thr=70, head_boost=(0.60, 0.14, 0.20),
        swim=dict(lam=1.0, freq=0.5, amp=0.3),
        paint=[
            [(0.435, 0.53), (0.50, 0.58), (0.575, 0.615), (0.65, 0.66),
             (0.715, 0.70), (0.715, 1.0), (0.435, 1.0)],
            [(0.775, 0.66), (0.85, 0.625), (0.90, 0.61), (0.965, 0.565),
             (0.965, 1.0), (0.775, 1.0)],
        ],
        dorsal=None,
        flippers=[
            dict(s=0.53, dir=(-0.30, -0.30), len=0.205, ch=(0.100, 0.028), th=0.015, yf=0.35),
            dict(s=0.79, dir=(-0.40, -0.26), len=0.185, ch=(0.092, 0.026), th=0.014, yf=0.35),
        ],
        eye=(0.067, 0.10, 0.008),
    ),
    "makkou": dict(
        name="マッコウクジラ", L=15.0, width=0.65, thr=45,
        swim=dict(lam=1.0, freq=0.45, amp=0.28),
        paint=[
            [(0.345, 0.56), (0.455, 0.56), (0.455, 1.0), (0.345, 1.0)],         # pectoral (small, at belly)
            [(0.86, 0.0), (1.0, 0.0), (1.0, 0.42), (0.86, 0.34)],               # fluke above band
            [(0.86, 0.55), (1.0, 0.63), (1.0, 1.0), (0.86, 1.0)],               # fluke below band
        ],
        dorsal=None, ridge=(0.58, 0.84, 0.012),
        pect=dict(s=0.385, dir=(-0.30, -0.55), len=0.055, ch=(0.042, 0.014), th=0.009),
        fluke=dict(half=0.105, ch=(0.075, 0.010), dirx=-0.38, th=(0.013, 0.0025)),
        eye=(0.262, -0.35, 0.0022),
    ),
}


def cy_of(prof, s):
    return (prof.top_y(s) + prof.bot_y(s)) / 2.0


def hh_of(prof, s):
    return (prof.top_y(s) - prof.bot_y(s)) / 2.0

def width_fn_for(cfg):
    base = cfg["width"]
    hb = cfg.get("head_boost")

    def wf(s, hh):
        r = base
        if hb:
            c, w, a = hb
            r = base + a * float(np.exp(-(((s - c) / w) ** 2)))
        return hh * r

    return wf


def add_flipper(m, full, body, spec, side, L, wf, part=4, lo=False):
    s = spec["s"]
    x = (0.5 - s) * L
    cy = cy_of(body, s)
    hh = hh_of(body, s)
    hw = wf(s, hh)
    yf = spec.get("yf", 0.42)
    root = (x, cy - hh * yf, side * hw * 0.88)
    dx, dy = spec["dir"]
    dirv = (dx, dy, side * 1.0)
    uv = lambda pt: R_UV(full.uv(min(max(full.s_of_x(pt[0]), 0.02), 0.998), pt[1]))
    T.flipper_vol(m, root, dirv, spec["len"] * L, spec["ch"][0] * L,
                  spec["ch"][1] * L, spec["th"] * L, max(spec["th"] * L * 0.25, 0.002),
                  uv, part, nst=4 if lo else 5, sides=7 if lo else 10, piv=root)


def add_fluke(m, full, body, spec, side, L, lo=False):
    x_tip = -L / 2
    y_ped = cy_of(body, 0.96)
    root = (x_tip + 0.015 * L, y_ped, side * 0.002 * L)
    dirv = (spec["dirx"], 0.03, side * 1.0)
    # The blade projects outside the source silhouette (past the tail tip and
    # sideways), where the atlas alpha is 0. Sample instead a stretched patch
    # of the peduncle / fluke-base region (always inside the silhouette):
    # blade parameter t01 (0=root, 1=tip) maps to s in [0.965, 0.915].
    d = np.array(dirv, dtype=float)
    d = d / np.linalg.norm(d)
    rootv = np.array(root, dtype=float)
    blen = spec["half"] * L

    def uv(pt):
        t01 = float(np.dot(np.array(pt, dtype=float) - rootv, d)) / blen
        t01 = min(max(t01, 0.0), 1.0)
        return R_UV(full.uv(0.965 - 0.05 * t01, pt[1]))

    T.flipper_vol(m, root, dirv, spec["half"] * L, spec["ch"][0] * L,
                  spec["ch"][1] * L, spec["th"][0] * L, spec["th"][1] * L,
                  uv, 1, nst=4 if lo else 5, sides=7 if lo else 10,
                  piv=(x_tip + 0.03 * L, y_ped, 0.0))


def add_ridge(m, full, body, s0, s1, hmax, L):
    ss = np.linspace(s0, s1, 14)
    base, tip = [], []
    for s in ss:
        x = (0.5 - s) * L
        yt = body.top_y(s)
        h = hmax * L * float(np.sin(np.pi * (s - s0) / (s1 - s0))) ** 0.8
        base.append((x, yt - 0.004, 0.0))
        tip.append((x, yt + h, 0.0))
    grid = [base, tip]
    uvf = lambda pt, fr, cf: R_UV(full.uv(full.s_of_x(pt[0]), pt[1]))
    pivf = lambda pt, fr: (pt[0], body.top_y(full.s_of_x(pt[0])), 0.0)
    P.sheet(m, grid, 2, uvf, pivf)


def fix_atlas_alpha(atlas_bytes, full_img, thr):
    """Repair the atlas right half: where the colour-distance mask bites into
    a fin whose colour is close to the background (kamairuka's dark fin
    rear), pack_tex leaves alpha=0 / black pixels that show as tears in the
    fin sheets. Fill each mask column between its first and last subject
    pixel, restore alpha there, and inpaint colour from the nearest
    coloured pixel."""
    import io as _io
    im = Image.open(_io.BytesIO(atlas_bytes)).convert("RGBA")
    W, H = im.size
    hw = W // 2
    arr = np.asarray(im).copy()
    right = arr[:, hw:]
    m = custom_mask(full_img, thr)
    filled = m.copy()
    for c in range(m.shape[1]):
        rows = np.where(m[:, c])[0]
        if len(rows):
            filled[rows.min():rows.max() + 1, c] = True
    mf = np.asarray(Image.fromarray((filled * 255).astype(np.uint8), "L")
                    .resize((hw, H), Image.NEAREST)) > 127
    alpha = right[:, :, 3].copy()
    need = mf & (alpha == 0)
    if need.any():
        have = alpha > 0
        idx = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True)
        src_r, src_c = idx[0][need], idx[1][need]
        right[need, 0] = right[src_r, src_c, 0]
        right[need, 1] = right[src_r, src_c, 1]
        right[need, 2] = right[src_r, src_c, 2]
        right[need, 3] = 255
    arr[:, hw:] = right
    out = _io.BytesIO()
    Image.fromarray(arr, "RGBA").save(out, "WEBP", quality=92)
    return out.getvalue()


def build(sid, lo):
    cfg = SPECIES[sid]
    L = cfg["L"]
    full_img = P.load_img(sid + ".png")
    thr = cfg["thr"]
    orig_mask = P.subject_mask
    P.subject_mask = lambda img: custom_mask(img, thr)
    try:
        full = P.SideProfile(full_img, L)
        body_img = paint_body(full_img, full, cfg["paint"])
        body_img.save(os.path.join(WORK, sid + "_body.png"))
        body = P.SideProfile(body_img, L, frame_img=full_img, band=False)
        smooth_profile(body, 25)
        atlas = P.pack_tex(body_img, full_img, q=85 if lo else 92)
        atlas = fix_atlas_alpha(atlas, full_img, thr)
    finally:
        P.subject_mask = orig_mask
    with open(os.path.join(WORK, sid + ("_atlas_lo.jpg" if lo else "_atlas.jpg")), "wb") as f:
        f.write(atlas)

    ns, sides = (16, 9) if lo else (34, 18)
    m = P.Mesh()
    wf = width_fn_for(cfg)
    sts = P.body_stations(full, body, ns, wf, expo=2.3)

    def loft_uv(sf, tf, x, y, z):
        # inset the sample 10% toward the profile centre line: the loft's
        # edge rows otherwise sample the silhouette boundary pixels, whose
        # dark/light outline shows up as spots on thin parts (peduncle top)
        s = min(max(full.s_of_x(x), 0.015), 0.985)
        cy = 0.5 * (body.top_y(s) + body.bot_y(s))
        return L_UV(full.uv(s, cy + (y - cy) * 0.90))

    P.loft(m, sts, sides, 0, loft_uv)
    if cfg.get("dorsal"):
        P.median_fin_sheets(m, full, body, cfg["dorsal"], 2,
                            rows=3 if lo else 4,
                            above=True, uv_remap=R_UV2)
    if cfg.get("ridge"):
        s0, s1, h = cfg["ridge"]
        add_ridge(m, full, body, s0, s1, h, L)
    if cfg.get("pect"):
        for side in (1, -1):
            add_flipper(m, full, body, cfg["pect"], side, L, wf, lo=lo)
    if cfg.get("flippers"):
        for fs in cfg["flippers"]:
            for side in (1, -1):
                add_flipper(m, full, body, fs, side, L, wf, lo=lo)
    if cfg.get("fluke"):
        for side in (1, -1):
            add_fluke(m, full, body, cfg["fluke"], side, L, lo=lo)
    if cfg.get("tail_sheets"):
        a0, a1, b0, b1 = cfg["tail_sheets"]
        P.median_fin_sheets(m, full, body, (a0, a1), 1,
                            rows=3 if lo else 4,
                            above=True, uv_remap=R_UV2)
        P.median_fin_sheets(m, full, body, (b0, b1), 1,
                            rows=3 if lo else 4,
                            above=False, uv_remap=R_UV2)
    if cfg.get("eye"):
        es, ef, er = cfg["eye"]
        ex = (0.5 - es) * L
        ey = cy_of(body, es) + hh_of(body, es) * ef
        ez = wf(es, hh_of(body, es)) * 0.96
        for side in (1, -1):
            uv = lambda pt, s_=side: R_UV(full.uv(es, pt[1]))
            P.ball(m, (ex, ey, side * ez), er * L, 5 if lo else 7, uv, part=6)
    sw = cfg["swim"]
    swim = {"length": L, "snout": 1.0, "lambda": sw["lam"], "freq": sw["freq"],
            "amp": sw["amp"], "flat": False, "name": cfg["name"]}
    out = os.path.join(GLB, sid + ("_lo.glb" if lo else ".glb"))
    tris, nbytes = P.write_glb(out, m, atlas, sid, swim)
    kb = nbytes / 1024
    print(f"{sid} {'lo' if lo else 'hi'}: tris={tris} size={kb:.0f}KB -> {out}")
    return tris, kb


def main():
    ids = sys.argv[1:] or list(SPECIES)
    stats = {}
    for sid in ids:
        for lo in (False, True):
            t, kb = build(sid, lo)
            stats[sid + ("_lo" if lo else "")] = dict(tris=t, kb=round(kb, 1))
    with open(os.path.join(OUT, "final-stats.json"), "w") as f:
        json.dump(stats, f, indent=1, ensure_ascii=False)


if __name__ == "__main__":
    main()
