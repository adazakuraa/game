"""build-dedicated-proto.py — dedicated-design prototypes (2026-12-15).

Groups (DEFECT-REPORT D-class): jellyfish (akakurage), squid (aoriika),
ammonite, oarfish, hammerhead (cephalofoil), pinniped (calsealion),
cetacean fluke retrofit (hanagondou).

Conventions (measured from shipped GLBs):
- axes: X = body axis (head +X), Y = up, Z = lateral. Real scale (m).
- UV: u = col/W, v = 1 - row/H of the stored atlas image.
- BC kinds (jelly/squid/ammonite): parts 12 = body, 11 = appendages,
  13 = fins, 6 = eyes; _PULSE / _BEND / _FLAP per game FACTORY-SPEC.
- Fish-path kinds (oarfish/hammerhead/sealion): parts 0 body, 1 fins,
  2 dorsal, 3 anal, 4 pectoral, 6 eyes; _FIN.y root->tip, _PIV root.

Pure python (numpy + PIL). Output: dedicated-proto/ in the factory root.
"""
import io
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "dedicated-proto")
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, "refs", "fish")
rng = np.random.default_rng(20261215)


# ---------------------------------------------------------------- mesh accum
class Mesh:
    def __init__(self):
        self.V, self.UV, self.F = [], [], []
        self.FIN, self.PIV, self.BEND, self.PULSE, self.FLAP = [], [], [], [], []

    def add(self, verts, uvs, faces, fin, piv, bend=None, pulse=None, flap=None):
        o = len(self.V)
        n = len(verts)
        self.V.extend(verts); self.UV.extend(uvs)
        self.FIN.extend(fin); self.PIV.extend(piv)
        self.BEND.extend(bend if bend is not None else [0.0] * n)
        self.PULSE.extend(pulse if pulse is not None else [0.0] * n)
        self.FLAP.extend(flap if flap is not None else [0.0] * n)
        self.F.extend([(a + o, b + o, c + o) for a, b, c in faces])

    def arrays(self):
        V = np.array(self.V, np.float64)
        F = np.array(self.F, np.int64)
        N = np.zeros_like(V)
        v0, v1, v2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        fn = np.cross(v1 - v0, v2 - v0)
        for i in range(3):
            np.add.at(N, F[:, i], fn)
        ln = np.linalg.norm(N, axis=1, keepdims=True)
        N = N / np.maximum(ln, 1e-12)
        return (V.astype(np.float32), N.astype(np.float32),
                np.array(self.UV, np.float32), F)


def write_glb(path, mesh, tex_bytes, sid, swim=None, alpha_blend=False):
    V, N, UV, F = mesh.arrays()
    n = len(V)
    FIN = np.array(mesh.FIN, np.float32)
    PIV = np.array(mesh.PIV, np.float32)
    BEND = np.array(mesh.BEND, np.float32)
    PULSE = np.array(mesh.PULSE, np.float32)
    FLAP = np.array(mesh.FLAP, np.float32)
    SWAY = np.zeros(n, np.float32)
    idx = F.astype(np.uint32).ravel()
    blobs, views, accessors = [], [], []

    def add_acc(data, typ, comp, count, minmax=False):
        raw = data.tobytes()
        off = sum(len(b) for b in blobs)
        blobs.append(raw)
        views.append(dict(buffer=0, byteOffset=off, byteLength=len(raw)))
        a = dict(bufferView=len(views) - 1, componentType=comp, count=count, type=typ)
        if minmax:
            arr = data.reshape(count, -1)
            a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        accessors.append(a)
        return len(accessors) - 1

    attrs = {}
    attrs["_FIN"] = add_acc(FIN, "VEC3", 5126, n)
    attrs["_PIV"] = add_acc(PIV, "VEC3", 5126, n)
    attrs["_BEND"] = add_acc(BEND, "SCALAR", 5126, n)
    attrs["_PULSE"] = add_acc(PULSE, "SCALAR", 5126, n)
    attrs["_FLAP"] = add_acc(FLAP, "SCALAR", 5126, n)
    attrs["_SWAY"] = add_acc(SWAY, "SCALAR", 5126, n)
    attrs["POSITION"] = add_acc(V, "VEC3", 5126, n, minmax=True)
    attrs["NORMAL"] = add_acc(N, "VEC3", 5126, n)
    attrs["TEXCOORD_0"] = add_acc(UV, "VEC2", 5126, n)
    a_idx = add_acc(idx, "SCALAR", 5125, len(idx))
    img_off = sum(len(b) for b in blobs)
    blobs.append(tex_bytes)
    views.append(dict(buffer=0, byteOffset=img_off, byteLength=len(tex_bytes)))
    node = {"name": sid, "mesh": 0}
    if swim is not None:
        node["extras"] = {"swim": swim}
    mat = {"doubleSided": True, "name": sid,
           "pbrMetallicRoughness": {"baseColorTexture": {"index": 0},
                                    "metallicFactor": 0, "roughnessFactor": 0.4}}
    if alpha_blend:
        mat["alphaMode"] = "BLEND"
    gltf = {
        "asset": {"generator": "build-dedicated-proto.py (fish-factory)", "version": "2.0"},
        "scene": 0, "scenes": [{"name": "Scene", "nodes": [0]}],
        "nodes": [node],
        "meshes": [{"name": sid + "_body", "primitives": [{
            "attributes": attrs, "indices": a_idx, "material": 0}]}],
        "materials": [mat],
        "textures": [{"sampler": 0, "source": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987}],
        "images": [{"bufferView": len(views) - 1, "mimeType": "image/webp",
                    "name": sid + "_atlas"}],
        "bufferViews": views, "accessors": accessors,
        "buffers": [{"byteLength": sum(len(b) for b in blobs)}],
    }
    js = json.dumps(gltf, ensure_ascii=False).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    binb = b"".join(blobs)
    binb += b"\x00" * ((4 - len(binb) % 4) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(binb), 0x004E4942)); f.write(binb)
    return len(F), os.path.getsize(path)


def webp(im, q=88):
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=q, method=4)
    return buf.getvalue()


# ---------------------------------------------------------------- image utils
def load_img(rel):
    return Image.open(os.path.join(REF, rel)).convert("RGB")


def subject_mask(img):
    a = np.asarray(img).astype(np.int32)
    corner = a[2, 2]
    d = np.abs(a - corner).sum(-1)
    return d > 70


def crop_to_subject(img, margin=10):
    """Crop to the subject bbox (+margin) so the subject fills the frame:
    denser texture, and loft edge samples stay near subject pixels."""
    m = subject_mask(img)
    x0, x1, y0, y1 = mask_bbox(m)
    return img.crop((max(0, x0 - margin), max(0, y0 - margin),
                     min(img.size[0], x1 + margin + 1),
                     min(img.size[1], y1 + margin + 1)))


def mask_bbox(mask):
    ys, xs = np.nonzero(mask)
    return xs.min(), xs.max(), ys.min(), ys.max()


def column_profile(mask):
    """Per-column (top, bottom) rows of the mask; -1 where empty."""
    H, W = mask.shape
    top = np.full(W, -1)
    bot = np.full(W, -1)
    for j in range(W):
        col = np.nonzero(mask[:, j])[0]
        if len(col):
            top[j] = col.min(); bot[j] = col.max()
    # fill gaps by interpolation
    idx = np.arange(W)
    ok = top >= 0
    top = np.interp(idx, idx[ok], top[ok]).astype(float)
    bot = np.interp(idx, idx[ok], bot[ok]).astype(float)
    return top, bot


def smooth(a, k=9):
    if k <= 1:
        return a
    ker = np.ones(k) / k
    return np.convolve(np.pad(a, k // 2, mode="edge"), ker, mode="valid")


def band_profile(mask):
    """Per-column (top, bottom) of the LARGEST contiguous mask run
    (the body band; separated fin strands / filaments are excluded)."""
    H, W = mask.shape
    top = np.full(W, -1.0)
    bot = np.full(W, -1.0)
    for j in range(W):
        col = mask[:, j]
        if not col.any():
            continue
        d = np.diff(np.concatenate(([0], col.view(np.int8), [0])))
        starts = np.nonzero(d == 1)[0]
        ends = np.nonzero(d == -1)[0] - 1
        k = np.argmax(ends - starts)
        top[j], bot[j] = starts[k], ends[k]
    idx = np.arange(W)
    ok = top >= 0
    top = np.interp(idx, idx[ok], top[ok])
    bot = np.interp(idx, idx[ok], bot[ok])
    return top, bot


class SideProfile:
    """Side-view silhouette mapped to world coords (head +X).
    frame_img: if given, the coordinate frame (bbox/scale) comes from that
    image while the silhouette comes from img (the *_nofins derivatives are
    pixel-registered with their source, so frames must be shared)."""

    def __init__(self, img, length, head_left=True, frame_img=None, band=False):
        self.img = img
        self.W, self.H = img.size
        self.mask = subject_mask(img)
        fmask = subject_mask(frame_img) if frame_img is not None else self.mask
        self.bx0, self.bx1, self.by0, self.by1 = mask_bbox(fmask)
        if band:
            self.top, self.bot = band_profile(self.mask)
        else:
            self.top, self.bot = column_profile(self.mask)
        self.length = length
        self.scale = length / (self.bx1 - self.bx0)
        self.head_left = head_left

    def s_of_x(self, x):
        """World x -> column fraction 0 (head) .. 1 (tail)."""
        f = (x / self.length) + 0.5  # 0 at tail(-L/2), 1 at head(+L/2)
        return 1.0 - f if self.head_left else f

    def col(self, s):
        return self.bx0 + s * (self.bx1 - self.bx0)

    def height(self):
        return (self.by1 - self.by0) * self.scale

    def y_of_row(self, row):
        """Image row -> world y (bbox centre = 0)."""
        return (self.by0 + (self.by1 - self.by0) / 2 - row) * self.scale

    def top_y(self, s):
        c = int(round(self.col(s)))
        c = min(max(c, 0), self.W - 1)
        return self.y_of_row(self.top[c])

    def bot_y(self, s):
        c = int(round(self.col(s)))
        c = min(max(c, 0), self.W - 1)
        return self.y_of_row(self.bot[c])

    def uv(self, s, y):
        """World (station fraction s, height y) -> atlas uv of the source."""
        u = self.col(s) / self.W
        row = (self.by0 + (self.by1 - self.by0) / 2) - y / self.scale
        v = 1.0 - row / self.H
        return (u, v)


# ---------------------------------------------------------------- primitives
def loft(mesh, stations, sides, part, uv_fn, piv=(0.0, 0.0, 0.0),
         fin_y_mode="zero", cap=True):
    """stations: list of (x, cy, hh, hw, expo). Ring in ZY plane.
    uv_fn(s_frac, ang_frac, x, y, z) -> (u, v)."""
    verts, uvs, faces, fin, pivs = [], [], [], [], []
    ns = len(stations)
    for i, (x, cy, hh, hw, expo) in enumerate(stations):
        e = 2.0 / expo
        for k in range(sides):
            t = 2 * math.pi * k / sides
            c, s = math.cos(t), math.sin(t)
            z = hw * math.copysign(abs(c) ** e, c) if c != 0 else 0.0
            y = cy + hh * math.copysign(abs(s) ** e, s) if s != 0 else cy
            verts.append((x, y, z))
            uvs.append(uv_fn(i / (ns - 1), k / sides, x, y, z))
            fin.append((part, 0.0, 0.0)); pivs.append(piv)
    for i in range(ns - 1):
        for k in range(sides):
            k2 = (k + 1) % sides
            A, B = i * sides + k, i * sides + k2
            C, D = (i + 1) * sides + k, (i + 1) * sides + k2
            faces += [(A, C, B), (B, C, D)]
    if cap:
        # head cap (first station) and tail cap (last station)
        for si, flip in ((0, True), (ns - 1, False)):
            x, cy, hh, hw, expo = stations[si]
            ci = len(verts)
            verts.append((x, cy, 0.0))
            uvs.append(uv_fn(si / (ns - 1), 0.5, x, cy, 0.0))
            fin.append((part, 0.0, 0.0)); pivs.append(piv)
            base = si * sides
            for k in range(sides):
                k2 = (k + 1) % sides
                if flip:
                    faces.append((ci, base + k2, base + k))
                else:
                    faces.append((ci, base + k, base + k2))
    mesh.add(verts, uvs, faces, fin, pivs)


def sheet(mesh, grid_pts, part, uv_fn, piv_fn, bend_max=0.0):
    """grid_pts: list of rows; each row a list of (x,y,z). fin.y = row frac."""
    verts, uvs, faces, fin, pivs, bend = [], [], [], [], [], []
    rows = len(grid_pts); cols = len(grid_pts[0])
    for i, row in enumerate(grid_pts):
        fr = i / (rows - 1) if rows > 1 else 0.0
        for j, p in enumerate(row):
            verts.append(p)
            uvs.append(uv_fn(p, fr, j / (cols - 1)))
            fin.append((part, fr, 0.0))
            pivs.append(piv_fn(p, fr))
            bend.append(bend_max * fr)
    for i in range(rows - 1):
        for j in range(cols - 1):
            A = i * cols + j; B = A + 1; C = A + cols; D = C + 1
            faces += [(A, C, B), (B, C, D)]
    mesh.add(verts, uvs, faces, fin, pivs, bend=bend)


def tube(mesh, pts, radii, sides, uv_fn, part, piv, bend_max=1.2, fin_y=True):
    n = len(pts)
    verts, uvs, faces, fin, pivs, bend = [], [], [], [], [], []
    tangents = []
    for i, p in enumerate(pts):
        if i == 0:
            t = np.array(pts[1]) - np.array(pts[0])
        elif i == n - 1:
            t = np.array(pts[-1]) - np.array(pts[-2])
        else:
            t = np.array(pts[i + 1]) - np.array(pts[i - 1])
        t = t / max(np.linalg.norm(t), 1e-9)
        tangents.append(t)
    ref = np.array([0.0, 0.0, 1.0])
    for i, p in enumerate(pts):
        t = i / (n - 1)
        tan = tangents[i]
        u = np.cross(ref, tan)
        if np.linalg.norm(u) < 1e-6:
            u = np.array([0.0, 1.0, 0.0])
        u = u / np.linalg.norm(u)
        w = np.cross(tan, u)
        for j in range(sides):
            a = 2 * math.pi * j / sides
            off = (u * math.cos(a) + w * math.sin(a)) * radii[i]
            verts.append(tuple(np.array(p) + off))
            uvs.append(uv_fn(t, j / sides))
            fin.append((part, t if fin_y else 0.0, 0.0))
            pivs.append(tuple(piv))
            bend.append(bend_max * t)
    for i in range(n - 1):
        for j in range(sides):
            j2 = (j + 1) % sides
            A, B = i * sides + j, i * sides + j2
            C, D = (i + 1) * sides + j, (i + 1) * sides + j2
            faces += [(A, C, B), (B, C, D)]
    # end cap
    ci = len(verts)
    verts.append(tuple(pts[-1])); uvs.append(uv_fn(1.0, 0.5))
    fin.append((part, 1.0 if fin_y else 0.0, 0.0)); pivs.append(tuple(piv))
    bend.append(bend_max)
    base = (n - 1) * sides
    for j in range(sides):
        faces.append((ci, base + j, base + (j + 1) % sides))
    mesh.add(verts, uvs, faces, fin, pivs, bend=bend)


def ball(mesh, center, r, seg, uv_fn, part, piv=(0.0, 0.0, 0.0), squash_y=1.0):
    verts, uvs, faces, fin, pivs = [], [], [], [], []
    for i in range(seg + 1):
        phi = math.pi * i / seg
        for j in range(seg):
            th = 2 * math.pi * j / seg
            p = (center[0] + r * math.sin(phi) * math.cos(th),
                 center[1] + r * squash_y * math.cos(phi),
                 center[2] + r * math.sin(phi) * math.sin(th))
            verts.append(p)
            uvs.append(uv_fn(p))
            fin.append((part, 0.0, 0.0)); pivs.append(piv)
    for i in range(seg):
        for j in range(seg):
            j2 = (j + 1) % seg
            A, B = i * seg + j, i * seg + j2
            C, D = (i + 1) * seg + j, (i + 1) * seg + j2
            faces += [(A, C, B), (B, C, D)]
    mesh.add(verts, uvs, faces, fin, pivs)


# ---------------------------------------------------------------- jellyfish
def build_jelly(lo=False):
    """akakurage: lathe bell with wall thickness + frill oral arms + tentacles.
    Atlas: left half = bell crop, right-top = oral-arm crop, right-bottom =
    tentacle strip. Parts: 12 bell (_PULSE radial), 11 arms/tentacles (_BEND).
    """
    img = load_img("bc/akakurage.png")
    W, H = img.size
    bell = img.crop((int(W * 0.125), int(H * 0.10), int(W * 0.375), int(H * 0.58)))
    arms = img.crop((int(W * 0.36), int(H * 0.45), int(W * 0.60), int(H * 0.75)))
    tent = img.crop((int(W * 0.55), int(H * 0.15), int(W * 0.60), int(H * 0.95)))
    aw, ah = (512, 256) if lo else (1024, 512)
    atlas = Image.new("RGB", (aw, ah))
    atlas.paste(bell.resize((aw // 2, ah)), (0, 0))
    atlas.paste(arms.resize((aw // 2, ah // 2)), (aw // 2, 0))
    atlas.paste(tent.resize((aw // 2, ah // 2)), (aw // 2, ah // 2))
    tex = webp(atlas, q=80 if lo else 88)

    R, BH = 0.125, 0.115  # bell radius / height (size_m 0.25 = bell diameter)
    m = Mesh()
    seg = 24 if lo else 48
    # lathe profile: (r, y, pulse) outer apex -> rim -> inner rim -> inner top
    prof = [(0.0, BH, 0.0), (0.45, 0.995, 0.15), (0.72, 0.94, 0.35),
            (0.90, 0.83, 0.55), (1.0, 0.66, 0.75), (1.03, 0.47, 0.9),
            (1.0, 0.30, 1.0), (0.94, 0.16, 1.0), (0.86, 0.10, 0.95),
            (0.80, 0.22, 0.9), (0.62, 0.38, 0.8), (0.35, 0.48, 0.7),
            (0.0, 0.52, 0.6)]
    if lo:
        prof = [prof[i] for i in (0, 2, 4, 6, 7, 9, 11, 12)]
    verts, uvs, faces, fin, pivs, pulse = [], [], [], [], [], []
    np_ = len(prof)
    for i, (rf, yf, pu) in enumerate(prof):
        for j in range(seg):
            a = 2 * math.pi * j / seg
            verts.append((R * rf * math.cos(a), BH * yf, R * rf * math.sin(a)))
            uvs.append((0.02 + 0.46 * (j / seg), 0.97 - 0.94 * (i / (np_ - 1))))
            fin.append((12, i / (np_ - 1), 0.0)); pivs.append((0.0, BH * 0.5, 0.0))
            pulse.append(pu * 0.9)
    for i in range(np_ - 1):
        for j in range(seg):
            j2 = (j + 1) % seg
            A, B = i * seg + j, i * seg + j2
            C, D = (i + 1) * seg + j, (i + 1) * seg + j2
            faces += [(A, C, B), (B, C, D)]
    m.add(verts, uvs, faces, fin, pivs, pulse=pulse)

    # oral arms: ruffled ribbons hanging from under the bell
    n_arms = 3 if lo else 5
    arm_len, arm_w = 0.27, 0.034
    rows = 6 if lo else 10
    for k in range(n_arms):
        phi = 2 * math.pi * k / n_arms + 0.4
        dx, dz = math.cos(phi), math.sin(phi)
        tx, tz = -dz, dx
        grid = []
        for i in range(rows + 1):
            t = i / rows
            cx, cy, cz = dx * (0.040 + 0.048 * t), 0.035 - arm_len * t, dz * (0.040 + 0.048 * t)
            row = []
            for e in (-1.0, -0.33, 0.33, 1.0):
                ruffle = 0.006 * math.sin(2 * math.pi * 2.0 * t + (0 if e < 0 else math.pi)) * abs(e)
                row.append((cx + tx * arm_w * e + dx * ruffle,
                            cy, cz + tz * arm_w * e + dz * ruffle))
            grid.append(row)
        sheet(m, grid, 11,
              uv_fn=lambda p, fr, cf: (0.52 + 0.46 * cf, 0.98 - 0.46 * fr),
              piv_fn=lambda p, fr: (0.0, 0.035, 0.0), bend_max=1.2)
    # tentacles: thin tubes from the rim
    n_t = 12 if lo else 28
    sides = 3 if lo else 4
    rings = 5 if lo else 8
    for k in range(n_t):
        a = 2 * math.pi * k / n_t + float(rng.uniform(-0.05, 0.05))
        ln = float(rng.uniform(0.42, 0.68))
        root = (R * 0.97 * math.cos(a), 0.012, R * 0.97 * math.sin(a))
        pts, radii = [], []
        for i in range(rings + 1):
            t = i / rings
            bow = 0.03 * t * t
            pts.append((root[0] + bow * math.cos(a), root[1] - ln * t,
                        root[2] + bow * math.sin(a)))
            radii.append(0.0016 * (1 - t) + 0.0005)
        tube(m, pts, radii, sides,
             uv_fn=lambda t, f: (0.55 + 0.4 * f, 0.97 - 0.9 * t),
             part=11, piv=root, bend_max=1.2)
    swim = {"length": 0.25, "snout": 0.0, "lambda": 0.0, "freq": 0.0, "amp": 0.0,
            "env": [0.0, 0.0, 0.0], "flat": False, "name": "アカクラゲ",
            "photo": [0.0, 0.0, 1.0], "origin": "center",
            "bcKind": "jelly", "parts": [11, 12]}
    name = "akakurage_lo.glb" if lo else "akakurage.glb"
    return write_glb(os.path.join(OUT, name), m, tex, "akakurage", swim,
                     alpha_blend=True)


# ---------------------------------------------------------------- squid
def build_squid(lo=False):
    """aoriika: mantle loft + lateral fin sheets + arms/tentacles.
    Source is a TOP view (head at right). Widths are measured from the
    source silhouette: full width = mantle+fins, mantle = central ~45%.
    Parts: 12 mantle (_PULSE), 11 arms/tentacles (_BEND), 13 fins (_FLAP),
    6 eyes. Atlas = the source image itself."""
    img = load_img("aoriika.png")
    W, H = img.size
    mask = subject_mask(img)
    bx0, bx1, by0, by1 = mask_bbox(mask)
    top_p, bot_p = column_profile(mask)
    tex = webp(img.resize((1024, 512) if lo else (2048, 1024)), q=80 if lo else 88)
    L = 0.35
    scale = L / (bx1 - bx0)
    cy_row = (by0 + by1) / 2

    def col_of_s(s):  # s: 0 tail .. 1 head over the whole animal
        return bx0 + s * (bx1 - bx0)

    def x_of_s(s):
        return (s - 0.5) * L

    def halfw_full(s):
        c = int(round(col_of_s(s)))
        c = min(max(c, 0), W - 1)
        return (bot_p[c] - top_p[c]) / 2 * scale

    def top_uv(x, z):
        col = bx0 + (x / L + 0.5) * (bx1 - bx0)
        row = cy_row - z / scale
        return (col / W, 1.0 - row / H)

    m = Mesh()
    # mantle+head loft over s in [0, 0.70]; arms occupy [0.70, 1.0]
    s_mantle_end = 0.70
    ns = 11 if lo else 17
    stations = []
    for i in range(ns):
        s = s_mantle_end * i / (ns - 1)
        hw = max(0.004, halfw_full(s) * 0.45)
        # height: plump at mid-mantle, from measured width proportions
        hh = hw * float(np.interp(s, [0.0, 0.15, 0.35, 0.55, 0.70],
                                  [0.18, 0.67, 0.95, 0.98, 0.88]))
        if i == 0:
            hh, hw = 0.0015, 0.002
        stations.append((x_of_s(s), 0.0, hh, hw, 2.0))
    loft(m, stations, 10 if lo else 18, 12,
         uv_fn=lambda sf, af, x, y, z: top_uv(x, z))
    for i in range(len(m.V)):
        m.PULSE[i] = 0.25
    head_x = x_of_s(s_mantle_end)
    # fins: sheets from mantle edge to the full silhouette edge
    fin_cols = 5 if lo else 7
    fin_rows = 4
    for sgn in (-1, 1):
        grid = []
        for j in range(fin_rows):
            f = j / (fin_rows - 1)  # 0 root -> 1 edge (becomes _FIN.y)
            row = []
            for i in range(fin_cols):
                s = 0.04 + (0.66 - 0.04) * i / (fin_cols - 1)
                hw_m = max(0.004, halfw_full(s) * 0.45)
                hw_f = halfw_full(s)
                z = sgn * (hw_m * 0.9 + (hw_f - hw_m * 0.9) * f)
                y = 0.003 * math.sin(math.pi * f)
                row.append((x_of_s(s), y, z))
            grid.append(row)
        base = len(m.V)
        sheet(m, grid, 13,
              uv_fn=lambda p, fr, cf: top_uv(p[0], p[2]),
              piv_fn=lambda p, fr: (p[0], 0.0, 0.0), bend_max=0.0)
        for i in range(base, len(m.V)):
            m.FLAP[i] = m.FIN[i][1]
    # eyes at the head sides (sampled from the actual eye pixels)
    for sgn in (-1, 1):
        ball(m, (x_of_s(0.635), -0.002, sgn * halfw_full(0.635) * 0.44),
             0.0125, 6 if lo else 8,
             uv_fn=lambda p: (0.655, 0.60), part=6)
    # arms: 8 tubes; tentacles: 2 longer tubes + clubs
    sides = 4 if lo else 6
    rings = 4 if lo else 6
    arm_len = 0.30 * L * 0.92
    for k in range(8):
        a = 2 * math.pi * k / 8
        oy, oz = 0.013 * math.sin(a), 0.013 * math.cos(a)
        root = (head_x, oy * 0.4, oz * 0.8)
        lk = arm_len * (0.85 + 0.25 * math.sin(k * 2.7))
        pts, radii = [], []
        for i in range(rings + 1):
            t = i / rings
            pts.append((head_x + lk * t, oy * (0.4 + 1.1 * t),
                        oz * (0.8 + 0.9 * t)))
            radii.append(0.0055 * (1 - t) + 0.0012)
        tube(m, pts, radii, sides,
             uv_fn=lambda t, f: (0.80 + 0.15 * t, 0.42 + 0.16 * f),
             part=11, piv=root, bend_max=1.2)
    for sgn in (-1, 1):
        root = (head_x, -0.002, sgn * 0.009)
        tl = 0.40 * L * 0.92
        pts, radii = [], []
        for i in range(rings + 1):
            t = i / rings
            pts.append((head_x + tl * t, -0.002 - 0.004 * t,
                        sgn * (0.009 + 0.013 * t)))
            radii.append(0.0026 * (1 - t) + 0.0010)
        tube(m, pts, radii, sides,
             uv_fn=lambda t, f: (0.80 + 0.15 * t, 0.42 + 0.16 * f),
             part=11, piv=root, bend_max=1.2)
        # club: short tapered segment at the tentacle tip
        tip = pts[-1]
        cpts = [tip, (tip[0] + 0.016, tip[1] - 0.001, tip[2] + sgn * 0.002),
                (tip[0] + 0.028, tip[1] - 0.002, tip[2] + sgn * 0.003)]
        tube(m, cpts, [0.0068, 0.0078, 0.0020], sides,
             uv_fn=lambda t, f: (0.85 + 0.08 * t, 0.42 + 0.16 * f),
             part=11, piv=root, bend_max=1.2)
    swim = {"length": 0.35, "snout": 0.175, "lambda": 0.0, "freq": 0.0,
            "amp": 0.0, "env": [0.0, 0.0, 0.0], "flat": False,
            "name": "アオリイカ", "photo": [0.0, 0.0, 1.0],
            "origin": "center", "bcKind": "squid", "parts": [11, 12, 13]}
    name = "aoriika_lo.glb" if lo else "aoriika.glb"
    return write_glb(os.path.join(OUT, name), m, tex, "aoriika", swim)


# ---------------------------------------------------------------- ammonite
def build_ammonite(lo=False):
    """Planispiral ribbed shell + head/tentacles at the underside aperture.
    Parts: 12 shell, 11 head+tentacles, 6 eyes. Atlas: left = shell strip
    sampled from the source shell, right = head crop."""
    img = load_img("bc/ammonite.png")
    W, H = img.size
    strip = img.crop((int(W * 0.55), int(H * 0.30), int(W * 0.95), int(H * 0.48)))
    head = img.crop((int(W * 0.10), int(H * 0.58), int(W * 0.56), int(H * 0.95)))
    aw, ah = (512, 256) if lo else (1024, 512)
    atlas = Image.new("RGB", (aw, ah))
    atlas.paste(strip.resize((int(aw * 0.65), ah)), (0, 0))
    atlas.paste(head.resize((aw - int(aw * 0.65), ah)), (int(aw * 0.65), 0))
    tex = webp(atlas, q=80 if lo else 88)

    m = Mesh()
    D = 0.45
    turns = 2.3
    th_max = 2 * math.pi * turns
    g = 2.6 ** (1 / (2 * math.pi))  # growth per radian
    a_end, R_end = 0.082, D / 2 - 0.082
    phase = math.radians(-95) - th_max  # aperture ends at the bottom
    rings = 36 if lo else 170
    sides = 6 if lo else 12
    verts, uvs, faces, fin, pivs = [], [], [], [], []
    centers = []
    for i in range(rings + 1):
        t = i / rings
        th = th_max * t
        R = R_end * g ** (th - th_max)
        a = a_end * g ** (th - th_max)
        ang = phase + th
        cx, cy = R * math.cos(ang), R * math.sin(ang)
        centers.append((cx, cy, a, ang))
        rib = 1.0 + 0.055 * math.sin(th * 24.0)
        hr, hz = a * 1.12 * rib, a * 0.80 * rib
        for j in range(sides):
            uvs.append((t * 3.0 % 1.0 * 0.63 + 0.01, j / sides))
            fin.append((12, 0.0, 0.0)); pivs.append((0.0, 0.0, 0.0))
    # verts: section frame = spiral radial dir (cos,sin,0) x lateral (0,0,1)
    verts = []
    for i in range(rings + 1):
        cx, cy, a, ang = centers[i]
        th = th_max * i / rings
        rib = 1.0 + 0.055 * math.sin(th * 24.0)
        hr, hz = a * 1.12 * rib, a * 0.80 * rib
        ex, ey = math.cos(ang), math.sin(ang)
        for j in range(sides):
            b = 2 * math.pi * j / sides
            verts.append((cx + ex * hr * math.sin(b),
                          cy + ey * hr * math.sin(b),
                          hz * math.cos(b)))
    for i in range(rings):
        for j in range(sides):
            j2 = (j + 1) % sides
            A, B = i * sides + j, i * sides + j2
            C, D = (i + 1) * sides + j, (i + 1) * sides + j2
            faces += [(A, C, B), (B, C, D)]
    # aperture cap centre
    cx, cy, a, ang = centers[-1]
    ci = len(verts)
    verts.append((cx, cy, 0.0)); uvs.append((0.80, 0.5))
    fin.append((12, 0.0, 0.0)); pivs.append((0.0, 0.0, 0.0))
    base = rings * sides
    for j in range(sides):
        faces.append((ci, base + j, base + (j + 1) % sides))
    m.add(verts, uvs, faces, fin, pivs)
    # head at the aperture, pointing down-forward
    hx, hy = cx + 0.020, cy - a * 0.45
    ball(m, (hx, hy, 0.0), 0.046, 5 if lo else 9,
         uv_fn=lambda p: (0.68 + 0.28 * (p[0] - hx + 0.05) / 0.1,
                          0.5 + 0.4 * (p[1] - hy) / 0.08),
         part=11, piv=(cx, cy, 0.0))
    for sgn in (-1, 1):
        ball(m, (hx + 0.018, hy + 0.012, sgn * 0.034), 0.0085, 5,
             uv_fn=lambda p: (0.80, 0.55), part=6, piv=(cx, cy, 0.0))
    # tentacles: 10 tubes down/forward with tip curls
    sides_t = 3 if lo else 5
    rings_t = 4 if lo else 7
    for k in range(10):
        f = k / 9 - 0.5
        root = (hx + 0.030, hy - 0.020, f * 0.055)
        ln = float(rng.uniform(0.12, 0.19))
        pts, radii = [], []
        for i in range(rings_t + 1):
            t = i / rings_t
            curl = 0.03 * max(0.0, t - 0.7) / 0.3
            pts.append((root[0] + ln * 0.75 * t,
                        root[1] - ln * 0.72 * t + curl * 0.4,
                        root[2] * (1 + 1.5 * t) + curl * math.sin(k * 2.1)))
            radii.append(0.0070 * (1 - t) + 0.0015)
        tube(m, pts, radii, sides_t,
             uv_fn=lambda t, fr: (0.68 + 0.30 * t, 0.15 + 0.7 * fr),
             part=11, piv=(cx, cy, 0.0), bend_max=1.2)
    # recentre: an expanding spiral's envelope is offset from the origin;
    # shift so the shell (part 12) bbox centre sits at the origin.
    sh = np.array([v for v, f in zip(m.V, m.FIN) if f[0] == 12])
    ctr = (sh.min(0) + sh.max(0)) / 2
    m.V = [(v[0] - ctr[0], v[1] - ctr[1], v[2] - ctr[2]) for v in m.V]
    m.PIV = [(p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2]) for p in m.PIV]
    swim = {"length": 0.45, "snout": 0.0, "lambda": 0.0, "freq": 0.0,
            "amp": 0.0, "env": [0.0, 0.0, 0.0], "flat": False,
            "name": "アンモナイト", "photo": [0.0, 0.0, 1.0],
            "origin": "center", "bcKind": "shell", "parts": [11, 12]}
    name = "ammonite_lo.glb" if lo else "ammonite.glb"
    return write_glb(os.path.join(OUT, name), m, tex, "ammonite", swim)


# ---------------------------------------------------------------- fish-style helpers
def rgba_tex(img, q=88):
    """Source image + subject mask as alpha, webp RGBA, with colours
    edge-extended a few px so loft boundary samples stay plausible."""
    mask = subject_mask(img)
    a = np.asarray(img).astype(np.uint8)
    al = (mask.astype(np.uint8) * 255)
    rgba = np.dstack([a, al])
    im = dilate_rgba(rgba, color_iters=6, alpha_iters=2)
    return webp(im, q=q)


def dilate_rgba(arr, color_iters=6, alpha_iters=2, alpha_full=False):
    """Edge-extend subject colours into the background (so loft surface
    samples that land a few px outside the silhouette stay plausible),
    optionally dilate the alpha mask / force it fully opaque."""
    a = arr.astype(np.float32)
    rgb, al = a[:, :, :3], a[:, :, 3]
    filled = al > 0
    for _ in range(color_iters):
        grow = np.zeros_like(filled)
        grow[1:, :] |= filled[:-1, :]; grow[:-1, :] |= filled[1:, :]
        grow[:, 1:] |= filled[:, :-1]; grow[:, :-1] |= filled[:, 1:]
        new = grow & ~filled
        if not new.any():
            break
        acc = np.zeros_like(rgb); cnt = np.zeros(filled.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(np.roll(rgb * filled[:, :, None], dy, 0), dx, 1)
            m = np.roll(np.roll(filled, dy, 0), dx, 1)
            acc += sh; cnt += m
        rgb[new] = acc[new] / np.maximum(cnt[new], 1)[:, None]
        filled = grow
    if alpha_full:
        al = np.full(al.shape, 255.0, np.float32)
    else:
        d = al > 0
        for _ in range(alpha_iters):
            g = d.copy()
            g[1:, :] |= d[:-1, :]; g[:-1, :] |= d[1:, :]
            g[:, 1:] |= d[:, :-1]; g[:, :-1] |= d[:, 1:]
            d = g
        al = np.where(d, 255.0, 0.0).astype(np.float32)
    out = np.dstack([rgb, al])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def pack_tex(img_left, img_right, q=88, size=(2048, 1024)):
    """Two-image packed atlas: left = body (nofins), right = full image.
    Body UVs map to the left half (u*0.5), fin UVs to the right half
    (0.5 + u*0.5), so geometry and texture are always registered within
    the same source image. The body half is made fully opaque with
    edge-extended colours (loft surfaces are closed; near-boundary
    samples must not punch holes)."""
    hw = size[0] // 2
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    for img, x0, full_opaque in ((img_left, 0, True), (img_right, hw, False)):
        r = img.resize((hw, size[1])).convert("RGBA")
        m = subject_mask(img).astype(np.uint8) * 255
        ma = Image.fromarray(m, "L").resize((hw, size[1]))
        r.putalpha(ma)
        r = dilate_rgba(np.asarray(r), color_iters=20 if full_opaque else 8,
                        alpha_iters=1, alpha_full=full_opaque)
        canvas.alpha_composite(r, (x0, 0))
    return webp(canvas, q=q)


def body_stations(full, body, ns, width_fn, expo=2.0):
    st = []
    for i in range(ns):
        s = i / (ns - 1)
        x = (0.5 - s) * full.length
        t, b = body.top_y(s), body.bot_y(s)
        cy, hh = (t + b) / 2, max(0.0015, (t - b) / 2)
        hw = width_fn(s, hh)
        st.append((x, cy, hh, hw, expo))
    return st


def median_fin_sheets(m, full, body, s_range, part, rows=4, min_h=0.012,
                      above=True, uv_remap=None, uv_profile=None):
    """Fin sheet between the body profile and the full silhouette."""
    cols = []
    s0, s1 = s_range
    n = 26
    for i in range(n):
        s = s0 + (s1 - s0) * i / (n - 1)
        if above:
            base, top = body.top_y(s), full.top_y(s)
            if top - base < min_h:
                continue
            grid_col = (s, base - 0.008, top)
        else:
            base, top = body.bot_y(s), full.bot_y(s)
            if base - top < min_h:
                continue
            grid_col = (s, base + 0.008, top)
        cols.append(grid_col)
    if len(cols) < 2:
        return
    grid = []
    for r in range(rows):
        f = r / (rows - 1)
        row = []
        for (s, base, top) in cols:
            x = (0.5 - s) * full.length
            y = base + (top - base) * f
            row.append((x, y, 0.0))
        grid.append(row)
    if uv_remap is None:
        uv_remap = lambda u, v: (u, v)
    if uv_profile is None:
        uv_profile = full
    sheet(m, grid, part,
          uv_fn=lambda p, fr, cf: uv_remap(*uv_profile.uv((0.5 - p[0] / uv_profile.length), p[1])),
          piv_fn=lambda p, fr: (p[0], grid[0][0][1], 0.0),
          bend_max=0.0)


def plane_fin(m, root, tip_off, chord_root, chord_tip, part, uv_fn, rows=4,
              cols=3):
    """Tapered fin sheet: root line -> tip line, in an arbitrary plane.
    root: (x,y,z) centre of the root; tip_off: offset root->tip centre;
    chord_root/chord_tip: half-chord vectors at root/tip."""
    grid = []
    for i in range(rows):
        f = i / (rows - 1)
        c = tuple(root[k] + tip_off[k] * f for k in range(3))
        ch = tuple(chord_root[k] * (1 - f) + chord_tip[k] * f for k in range(3))
        row = []
        for j in range(cols):
            g = j / (cols - 1) * 2 - 1
            row.append(tuple(c[k] + ch[k] * g for k in range(3)))
        grid.append(row)
    sheet(m, grid, part, uv_fn=uv_fn,
          piv_fn=lambda p, fr: root, bend_max=0.0)


# ---------------------------------------------------------------- hammerhead
def build_hammerhead(lo=False):
    img = load_img("hammerhead.png")
    body_img = load_img("hammerhead_nofins_auto.png")
    full = SideProfile(img, 2.6)
    body = SideProfile(body_img, 2.6)
    tex = pack_tex(body_img, img, q=80 if lo else 88)
    # body -> left half; v pulled 7% toward the centre so the loft's
    # silhouette-edge samples stay inside the subject
    L_UV = lambda u, v: (u * 0.5, 0.5 + (v - 0.5) * 0.93)
    R_UV = lambda u, v: (0.5 + u * 0.5, v)    # fins -> right half
    m = Mesh()
    ns = 18 if lo else 30

    def smoothstep(a, b, x):
        t = min(1.0, max(0.0, (x - a) / (b - a)))
        return t * t * (3 - 2 * t)

    st = []
    for i in range(ns):
        s = i / (ns - 1)
        x = (0.5 - s) * full.length
        t, b = body.top_y(s), body.bot_y(s)
        cy, hh = (t + b) / 2, max(0.002, (t - b) / 2)
        hw = hh * float(np.interp(s, [0.0, 0.2, 0.6, 1.0],
                                  [0.42, 0.46, 0.40, 0.20]))
        # cephalofoil morph: blend factor 1 at the very head
        bf = smoothstep(0.20, 0.045, s)
        hammer_hw = 0.335 * float(np.interp(s, [0.0, 0.05, 0.10, 0.20],
                                            [0.55, 1.0, 0.92, 0.0]))
        hw = hw * (1 - bf) + hammer_hw * bf
        hh = hh * (1 - 0.60 * bf)
        expo = 2.0 * (1 - bf) + 3.6 * bf
        st.append((x, cy, hh, hw, expo))
    loft(m, st, 12 if lo else 20, 0,
         uv_fn=lambda sf, af, x, y, z: L_UV(*body.uv(0.5 - x / body.length, y)))
    # dorsal (2), second dorsal (1), anal (3), tail lobes (1)
    median_fin_sheets(m, full, body, (0.27, 0.55), 2, rows=4, uv_remap=R_UV, uv_profile=body)
    median_fin_sheets(m, full, body, (0.66, 0.78), 1, rows=3, uv_remap=R_UV, uv_profile=body)
    median_fin_sheets(m, full, body, (0.60, 0.74), 3, rows=3, above=False,
                      uv_remap=R_UV, uv_profile=body)
    median_fin_sheets(m, full, body, (0.90, 1.0), 1, rows=3, min_h=0.02,
                      uv_remap=R_UV, uv_profile=body)
    median_fin_sheets(m, full, body, (0.90, 1.0), 1, rows=3, min_h=0.02,
                      above=False, uv_remap=R_UV, uv_profile=body)
    # pectorals (4) with sweep-back, both sides
    s = 0.26
    x = (0.5 - s) * full.length
    t, b = body.top_y(s), body.bot_y(s)
    cy, hh = (t + b) / 2, (t - b) / 2
    for sgn in (-1, 1):
        root = (x, cy - hh * 0.55, sgn * hh * 0.40 * 0.85)
        plane_fin(m, root, (-0.20, -0.24, sgn * 0.11), (0.085, 0.01, 0.0),
                  (0.030, 0.0, 0.0), 4,
                  uv_fn=lambda p, fr, cf: R_UV(*body.uv(0.5 - p[0] / body.length, p[1])),
                  rows=4 if not lo else 3)
    # eyes at the hammer tips (6)
    s = 0.05
    x = (0.5 - s) * full.length
    t, b = body.top_y(s), body.bot_y(s)
    cy = (t + b) / 2
    for sgn in (-1, 1):
        ball(m, (x, cy - 0.012, sgn * 0.335 * 0.90), 0.018, 6,
             uv_fn=lambda p: (0.5 + 0.045 * 0.5, 0.47), part=6)
    swim = {"length": 2.6, "snout": 1.3, "lambda": 1.1, "freq": 0.9,
            "amp": 0.8, "flat": False, "name": "アカシュモクザメ",
            "finSep": ["anal", "dorsal"], "hammer": True}
    name = "hammerhead_lo.glb" if lo else "hammerhead.glb"
    return write_glb(os.path.join(OUT, name), m, tex, "hammerhead", swim)


# ---------------------------------------------------------------- sea lion
def build_sealion(lo=False):
    img = load_img("calsealion.png")
    body_img = load_img("calsealion_nofins_auto.png")
    full = SideProfile(img, 2.0)
    body = SideProfile(body_img, 2.0)
    tex = pack_tex(body_img, img, q=80 if lo else 88)
    L_UV = lambda u, v: (u * 0.5, 0.5 + (v - 0.5) * 0.93)
    R_UV = lambda u, v: (0.5 + u * 0.5, v)
    m = Mesh()
    ns = 16 if lo else 26
    st = body_stations(full, body, ns, lambda s, hh: hh * 0.85)
    loft(m, st, 12 if lo else 20, 0,
         uv_fn=lambda sf, af, x, y, z: L_UV(*body.uv(0.5 - x / body.length, y)))
    # fore flippers (4): long tapered sheets, down/back from the front sides
    s = 0.335
    x = (0.5 - s) * full.length
    t, b = body.top_y(s), body.bot_y(s)
    cy, hh = (t + b) / 2, (t - b) / 2
    for sgn in (-1, 1):
        root = (x, cy - hh * 0.45, sgn * hh * 0.80)
        plane_fin(m, root, (-0.11, -0.50, sgn * 0.07), (0.075, 0.0, 0.0),
                  (0.016, 0.0, 0.0), 4,
                  uv_fn=lambda p, fr, cf: R_UV(*body.uv(0.5 - p[0] / body.length, p[1])),
                  rows=4 if not lo else 3)
    # hind flippers (1): two sheets trailing from the tail, slight fan
    xt = -full.length / 2 + 0.06
    cyt = (body.top_y(0.985) + body.bot_y(0.985)) / 2
    for sgn in (-1, 1):
        root = (xt, cyt, sgn * 0.018)
        plane_fin(m, root, (-0.335, -0.01, sgn * 0.055), (0.0, 0.030, 0.028 * sgn),
                  (0.0, 0.012, 0.010 * sgn), 1,
                  uv_fn=lambda p, fr, cf: R_UV(*body.uv(0.5 - p[0] / body.length, p[1])),
                  rows=3)
    # eyes (6)
    s = 0.10
    x = (0.5 - s) * full.length
    t, b = body.top_y(s), body.bot_y(s)
    cy, hh = (t + b) / 2, (t - b) / 2
    for sgn in (-1, 1):
        ball(m, (x, cy + hh * 0.30, sgn * (hh * 0.85 + 0.003)), 0.019, 6,
             uv_fn=lambda p: (0.5 + 0.115 * 0.5, 0.60), part=6)
    swim = {"length": 2.0, "snout": 1.0, "lambda": 1.0, "freq": 1.0,
            "amp": 0.6, "flat": False, "name": "カリフォルニアアシカ"}
    name = "calsealion_lo.glb" if lo else "calsealion.glb"
    return write_glb(os.path.join(OUT, name), m, tex, "calsealion", swim)


# ---------------------------------------------------------------- oarfish (path loft)
def build_oarfish(lo=False):
    """Ribbon body lofted along its arched centreline (the source pose is a
    strong arch, so column profiles are taken along the path, with section
    frames perpendicular to the path tangent). Dorsal fin + crest sheet
    follows the same path. Parts: 0 body, 2 dorsal, 1 tail fan + pelvic
    filaments, 4 pectorals, 6 eyes."""
    # NOTE: oarfish_nofins_auto.png is a *different composition* from
    # oarfish.png (reframed, filaments removed, crest/fringe kept), so it
    # is used as the single source for atlas + profiles in its own frame.
    img = load_img("oarfish_nofins_auto.png")
    full = SideProfile(img, 5.5)
    body = SideProfile(img, 5.5, band=True)
    tex = rgba_tex(img, q=80 if lo else 88)
    L = 5.5
    m = Mesh()
    ns = 22 if lo else 36
    sides = 7 if lo else 12
    ss = np.linspace(0.015, 0.995, ns)
    xs = (0.5 - ss) * L
    top = np.array([body.top_y(s) for s in ss])
    bot = np.array([body.bot_y(s) for s in ss])
    cys = smooth((top + bot) / 2, 5)
    # path tangent / in-plane normal (pointing away from the arch centre)
    dxs = np.gradient(xs)
    dys = np.gradient(cys)
    tl = np.hypot(dxs, dys)
    tx, ty = dxs / tl, dys / tl
    nx, ny = -ty, tx
    flip = ny < 0
    nx[flip], ny[flip] = -nx[flip], -ny[flip]
    cos_tilt = np.abs(tx)
    hh = np.maximum(0.010, (top - bot) / 2 * cos_tilt)
    # clamp the crest-base stations where the crest fan merges into the
    # body band (hh spikes): cap at 1.45x the median-filtered profile
    med = np.array([np.median(hh[max(0, i - 3):i + 4]) for i in range(ns)])
    hh = np.minimum(hh, 1.45 * med + 0.01)
    hh = smooth(hh, 3)
    hw = np.maximum(0.008, hh * 0.11)
    hw[ss < 0.06] = np.maximum(hw[ss < 0.06], hh[ss < 0.06] * 0.17)
    verts, uvs, faces, fin, pivs = [], [], [], [], []
    for i in range(ns):
        for j in range(sides):
            b = 2 * math.pi * j / sides
            sy, cz = math.sin(b), math.cos(b)
            px = xs[i] + nx[i] * hh[i] * sy
            py = cys[i] + ny[i] * hh[i] * sy
            pz = hw[i] * cz
            verts.append((px, py, pz))
            uvs.append(full.uv(ss[i], py))
            fin.append((0, 0.0, 0.0)); pivs.append((0.0, 0.0, 0.0))
    for i in range(ns - 1):
        for j in range(sides):
            j2 = (j + 1) % sides
            A, B = i * sides + j, i * sides + j2
            C, D = (i + 1) * sides + j, (i + 1) * sides + j2
            faces += [(A, C, B), (B, C, D)]
    for si, flipf in ((0, True), (ns - 1, False)):
        ci = len(verts)
        verts.append((xs[si], cys[si], 0.0)); uvs.append(full.uv(ss[si], cys[si]))
        fin.append((0, 0.0, 0.0)); pivs.append((0.0, 0.0, 0.0))
        base = si * sides
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((ci, base + j2, base + j) if flipf else (ci, base + j, base + j2))
    m.add(verts, uvs, faces, fin, pivs)

    def path_pt(s, out_frac):
        """Point on the centreline at fraction s, pushed out_frac*hh along N."""
        i = int(np.argmin(np.abs(ss - s)))
        return (xs[i] + nx[i] * hh[i] * out_frac,
                cys[i] + ny[i] * hh[i] * out_frac, i)

    # dorsal fringe sheet (part 2): the low continuous fin along the back.
    # Height is capped at 0.6x body depth so the head crest (separate
    # strands, built below as tubes) is not absorbed into the sheet.
    ncol = 20 if lo else 48
    rows = 3 if lo else 4
    cols = []
    for i in range(ncol):
        s = 0.01 + 0.975 * i / (ncol - 1)
        bx, by, ii = path_pt(s, 0.90)
        depth = 2 * hh[ii]
        tyy = min(full.top_y(s), by + 0.62 * depth)
        if tyy - by < 0.012:
            continue
        cols.append((s, bx, by, tyy))
    if len(cols) >= 2:
        grid = []
        for r in range(rows):
            f = r / (rows - 1)
            row = []
            for (s, bx, by, tyy) in cols:
                row.append((bx, by + (tyy - by) * f, 0.0))
            grid.append(row)
        for r in range(rows):
            f = r / (rows - 1)
            for ci_, (s, bx, by, tyy) in enumerate(cols):
                x_top = (0.5 - s) * L
                gx, gy, gz = grid[r][ci_]
                grid[r][ci_] = (bx + (x_top - bx) * f, gy, gz)
        sheet(m, grid, 2,
              uv_fn=lambda p, fr, cf: full.uv(0.5 - p[0] / L, p[1]),
              piv_fn=lambda p, fr: (p[0], p[1], 0.0), bend_max=0.0)
    # head crest: separate strands (tubes) fanning up-back from the head
    n_str = 4 if lo else 11
    for i in range(n_str):
        f = i / (n_str - 1)
        s_r = 0.030 + 0.050 * f
        rx, ry, _ = path_pt(s_r, 0.98)
        ang = math.radians(18 + 50 * f)  # from vertical, leaning back
        ln = 1.30 * (0.72 + 0.5 * math.sin(math.pi * (0.15 + 0.7 * f)))
        pts, radii = [], []
        for j in range(5):
            t = j / 4
            pts.append((rx - math.sin(ang) * ln * t - 0.10 * ln * t * t,
                        ry + math.cos(ang) * ln * t, 0.0))
            radii.append(0.0032 * (1 - t) + 0.0007)
        tube(m, pts, radii, 3 if lo else 4,
             uv_fn=lambda t, fr: (0.30, 0.70),
             part=2, piv=(rx, ry, 0.0), bend_max=0.35)
    # tail fan (part 1)
    cols = []
    for i in range(4):
        s = 0.972 + 0.026 * i / 3
        cols.append((s, full.bot_y(s), full.top_y(s)))
    grid = []
    for r in range(3):
        f = r / 2
        row = []
        for (s, b, t) in cols:
            row.append(((0.5 - s) * L, b + (t - b) * f, 0.0))
        grid.append(row)
    sheet(m, grid, 1,
          uv_fn=lambda p, fr, cf: full.uv(0.5 - p[0] / L, p[1]),
          piv_fn=lambda p, fr: (p[0], 0.0, 0.0), bend_max=0.0)
    # pelvic filaments (part 1): 3 strands with paddle lobes along them
    rx, ry, ii = path_pt(0.125, -0.95)
    for k, (dz, dxo, ln) in enumerate(((-0.014, -0.010, 1.15),
                                       (0.0, 0.015, 1.32),
                                       (0.014, -0.020, 0.98))):
        root = (rx + dxo, ry, dz)
        pts = [root,
               (root[0] + 0.05, root[1] - ln * 0.38, dz * 1.6),
               (root[0] + 0.09, root[1] - ln * 0.72, dz * 2.2),
               (root[0] + 0.11, root[1] - ln, dz * 2.6)]
        tube(m, pts, [0.0028, 0.0023, 0.0019, 0.0015], 3 if lo else 4,
             uv_fn=lambda t, f: (0.30, 0.47),
             part=1, piv=root, bend_max=0.6)
        for t in ((0.55, 1.0) if lo else (0.40, 0.62, 0.82, 1.0)):
            px = root[0] + 0.11 * t
            py = root[1] - ln * t
            ball(m, (px, py, dz * (1 + 1.6 * t)), 0.0135, 4 if lo else 5,
                 uv_fn=lambda p: (0.45, 0.55), part=1, piv=root)
    # pectoral fins (part 4)
    px_, py_, ii = path_pt(0.115, -0.2)
    for sgn in (-1, 1):
        root = (px_, py_, sgn * (hw[ii] + 0.002))
        plane_fin(m, root, (-0.05, -0.055, sgn * 0.030), (0.030, 0.0, 0.0),
                  (0.012, 0.0, 0.0), 4,
                  uv_fn=lambda p, fr, cf: full.uv(0.5 - p[0] / L, p[1]))
    # eyes (part 6)
    ex, ey, ii = path_pt(0.135, 0.28)
    for sgn in (-1, 1):
        ball(m, (ex, ey, sgn * (hw[ii] + 0.004)), 0.042, 5 if lo else 6,
             uv_fn=lambda p: full.uv(0.135, ey), part=6)
    # recentre vertically on the body (the source frame is centred on the
    # whole silhouette incl. the crest, so the body sits low)
    bd = np.array([v for v, f in zip(m.V, m.FIN) if f[0] == 0])
    cyb = (bd[:, 1].min() + bd[:, 1].max()) / 2
    m.V = [(v[0], v[1] - cyb, v[2]) for v in m.V]
    m.PIV = [(p[0], p[1] - cyb, p[2]) for p in m.PIV]
    swim = {"length": 5.5, "snout": 2.75, "lambda": 0.62, "freq": 1.0,
            "amp": 0.9, "flat": False, "name": "リュウグウノツカイ",
            "finSep": ["dorsal"]}
    name = "oarfish_lo.glb" if lo else "oarfish.glb"
    return write_glb(os.path.join(OUT, name), m, tex, "oarfish", swim)


# ---------------------------------------------------------------- whale fluke retrofit
def read_glb(path):
    d = open(path, "rb").read()
    jslen = struct.unpack("<I", d[12:16])[0]
    gltf = json.loads(d[20:20 + jslen])
    off = 20 + jslen
    blen = struct.unpack("<I", d[off:off + 4])[0]
    return gltf, d[off + 8:off + 8 + blen]


def acc_array(gltf, binb, ai):
    a = gltf["accessors"][ai]
    v = gltf["bufferViews"][a["bufferView"]]
    dt = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    arr = np.frombuffer(binb, dtype=np.dtype(dt), count=a["count"] * ncomp,
                        offset=v.get("byteOffset", 0))
    return arr.reshape(a["count"], ncomp) if ncomp > 1 else arr


def write_glb2(path, attrs, idx, tex_bytes, sid, swim, material=None):
    """attrs: name -> float32 array (n, k). Writes a single-primitive GLB."""
    blobs, views, accessors = [], [], []

    def add_acc(data, typ, comp, count, minmax=False):
        raw = data.tobytes()
        off = sum(len(b) for b in blobs)
        blobs.append(raw)
        views.append(dict(buffer=0, byteOffset=off, byteLength=len(raw)))
        a = dict(bufferView=len(views) - 1, componentType=comp, count=count, type=typ)
        if minmax:
            arr = data.reshape(count, -1)
            a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        accessors.append(a)
        return len(accessors) - 1

    out_attrs = {}
    for name, arr in attrs.items():
        k = arr.shape[1] if arr.ndim > 1 else 1
        typ = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}[k]
        out_attrs[name] = add_acc(arr.astype(np.float32), typ, 5126,
                                  len(arr), minmax=(name == "POSITION"))
    a_idx = add_acc(idx.astype(np.uint32), "SCALAR", 5125, len(idx))
    img_off = sum(len(b) for b in blobs)
    blobs.append(tex_bytes)
    views.append(dict(buffer=0, byteOffset=img_off, byteLength=len(tex_bytes)))
    mat = material or {"doubleSided": True, "name": sid,
                       "pbrMetallicRoughness": {
                           "baseColorTexture": {"index": 0},
                           "metallicFactor": 0, "roughnessFactor": 0.4}}
    gltf = {
        "asset": {"generator": "build-dedicated-proto.py (fish-factory)",
                  "version": "2.0"},
        "scene": 0, "scenes": [{"name": "Scene", "nodes": [0]}],
        "nodes": [{"name": sid, "mesh": 0, "extras": {"swim": swim}}],
        "meshes": [{"name": sid + "_body", "primitives": [{
            "attributes": out_attrs, "indices": a_idx, "material": 0}]}],
        "materials": [mat],
        "textures": [{"sampler": 0, "source": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987}],
        "images": [{"bufferView": len(views) - 1, "mimeType": "image/webp",
                    "name": sid + "_atlas"}],
        "bufferViews": views, "accessors": accessors,
        "buffers": [{"byteLength": sum(len(b) for b in blobs)}],
    }
    js = json.dumps(gltf, ensure_ascii=False).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    binb = b"".join(blobs)
    binb += b"\x00" * ((4 - len(binb) % 4) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2,
                            12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(binb), 0x004E4942)); f.write(binb)
    return len(idx) // 3, os.path.getsize(path)


def fluke_retrofit(src_path, out_name):
    """Remove the vertical tail sheet of a cetacean GLB and append a
    horizontal two-lobe fluke (part 1, _PIV at the peduncle)."""
    gltf, binb = read_glb(src_path)
    prim = gltf["meshes"][0]["primitives"][0]
    A = prim["attributes"]
    pos = acc_array(gltf, binb, A["POSITION"]).astype(np.float64)
    uv = acc_array(gltf, binb, A["TEXCOORD_0"]).astype(np.float64)
    fin = acc_array(gltf, binb, A["_FIN"]).astype(np.float64)
    piv = acc_array(gltf, binb, A["_PIV"]).astype(np.float64)
    idx = acc_array(gltf, binb, prim["indices"]).astype(np.int64)
    extra_attrs = {}
    for name, ai in A.items():
        if name not in ("POSITION", "NORMAL", "TEXCOORD_0", "_FIN", "_PIV"):
            extra_attrs[name] = acc_array(gltf, binb, ai).astype(np.float32)
    swim = gltf["nodes"][0].get("extras", {}).get("swim", {})
    L = float(swim.get("length", pos[:, 0].max() - pos[:, 0].min()))
    part = fin[:, 0].astype(int)
    xmin = pos[:, 0].min()
    tail = (part == 1) & (pos[:, 0] < xmin + 0.12 * L)
    ped_x = pos[tail, 0].max()
    old_uv = uv[tail]
    u0, u1 = old_uv[:, 0].min(), old_uv[:, 0].max()
    v0, v1 = old_uv[:, 1].min(), old_uv[:, 1].max()
    keep = ~tail
    body = (part == 0) & (pos[:, 0] > ped_x - 0.18 * L) & (pos[:, 0] < ped_x + 0.02)
    cy = pos[body, 1].mean()
    remap = -np.ones(len(pos), int)
    remap[keep] = np.arange(keep.sum())
    faces = idx.reshape(-1, 3)
    faces = np.array([f for f in faces if keep[f].all()])
    faces = remap[faces]
    pos, uv, fin, piv = pos[keep], uv[keep], fin[keep], piv[keep]
    for k in extra_attrs:
        extra_attrs[k] = extra_attrs[k][keep]
    # fluke: two horizontal lobes
    hs = 0.115 * L
    nsp, nch = 5, 3
    fv, fuv, ffin, fpiv, ff = [], [], [], [], []
    for sgn in (-1, 1):
        base = len(fv)
        for i in range(nsp):
            t = i / (nsp - 1)
            z = sgn * (0.006 * L + hs * t)
            le = ped_x + 0.01 * L - 0.105 * L * t
            chord = 0.105 * L * (1 - 0.52 * t)
            te = le - chord + 0.028 * L * (1 - t) ** 2
            for j in range(nch):
                c = j / (nch - 1)
                x = le + (te - le) * c
                y = cy + 0.014 * L * t
                fv.append((x, y, z))
                fu = u0 + (u1 - u0) * ((x - (ped_x - 0.13 * L)) / (0.14 * L))
                fvv = v0 + (v1 - v0) * (z / (2 * hs) + 0.5)
                fuv.append((min(max(fu, 0.0), 1.0), min(max(fvv, 0.0), 1.0)))
                ffin.append((1.0, t, 0.0)); fpiv.append((ped_x, cy, 0.0))
        for i in range(nsp - 1):
            for j in range(nch - 1):
                Aa = base + i * nch + j; B = Aa + 1
                C = Aa + nch; D = C + 1
                ff += [(Aa, C, B), (B, C, D)]
    pos = np.vstack([pos, np.array(fv)])
    uv = np.vstack([uv, np.array(fuv)])
    fin = np.vstack([fin, np.array(ffin)])
    piv = np.vstack([piv, np.array(fpiv)])
    for k in extra_attrs:
        extra_attrs[k] = np.vstack(
            [extra_attrs[k], np.zeros((len(fv), extra_attrs[k].shape[1]),
                                      np.float32)])
    faces = np.vstack([faces, np.array(ff) + keep.sum()])
    # recompute normals
    V = pos
    F = faces
    N = np.zeros_like(V)
    v0a, v1a, v2a = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(v1a - v0a, v2a - v0a)
    for i in range(3):
        np.add.at(N, F[:, i], fn)
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    # texture bytes from the original
    img = gltf["images"][0]
    iv = gltf["bufferViews"][img["bufferView"]]
    tex = binb[iv.get("byteOffset", 0): iv.get("byteOffset", 0) + iv["byteLength"]]
    attrs = {"POSITION": pos.astype(np.float32), "NORMAL": N.astype(np.float32),
             "TEXCOORD_0": uv.astype(np.float32), "_FIN": fin.astype(np.float32),
             "_PIV": piv.astype(np.float32)}
    attrs.update(extra_attrs)
    mat = gltf["materials"][0] if gltf.get("materials") else None
    return write_glb2(os.path.join(OUT, out_name), attrs,
                      faces.astype(np.uint32).ravel(), tex,
                      out_name.replace("_lo", "").replace(".glb", ""), swim, mat)


def build_hanagondou(lo=False):
    src = os.path.join(ROOT, "public", "fish", "v2",
                       "hanagondou_lo.glb" if lo else "hanagondou.glb")
    return fluke_retrofit(src, "hanagondou_lo.glb" if lo else "hanagondou.glb")


BUILDERS = [("akakurage", build_jelly), ("aoriika", build_squid),
            ("ammonite", build_ammonite), ("oarfish", build_oarfish),
            ("hammerhead", build_hammerhead), ("calsealion", build_sealion),
            ("hanagondou", build_hanagondou)]

if __name__ == "__main__":
    only = sys.argv[1:] or None
    for sid, fn in BUILDERS:
        if only and sid not in only:
            continue
        for lo in (False, True):
            tris, size = fn(lo=lo)
            print(f"{sid}{' lo' if lo else ' hi'}: {tris} tris, {size} B")

