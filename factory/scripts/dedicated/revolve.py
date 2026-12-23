"""revolve.py — non-fish builders (urchins / shells / jellyfish / seahorses / statics).

Pure-python (numpy + PIL): builds a GLB in the exact factory format
(single joined mesh named <id>, WEBP texture, Principled roughness 0.4 /
metallic 0 / BLEND / double-sided, _FIN & _PIV zero vertex attributes,
node extras 'swim'), without Blender. Geometry is built in image space
(x = image right, y = image up, z = depth) with planar UVs taken from the
source photo, so the source view reproduces the approved photo (silhouette,
pattern, colour distribution) and other views stay plausible.

Also contains a small software rasterizer for QA renders
(side = source view / front / top) used by build-hover-crev.py.
"""
import io
import json
import math
import struct

import numpy as np
from PIL import Image

# ---------------------------------------------------------------- images

def load_mask(path):
    """Return (rgb float HxWx3 0..1, alpha float HxW 0..1, mask bool)."""
    img = Image.open(path).convert("RGB")
    src = np.asarray(img).astype(np.float64) / 255.0
    H, W = src.shape[:2]
    border = np.concatenate([src[:12].reshape(-1, 3), src[-12:].reshape(-1, 3),
                             src[:, :12].reshape(-1, 3), src[:, -12:].reshape(-1, 3)])
    bg = np.median(border, 0)
    diff = np.linalg.norm(src - bg, axis=-1)
    mx, mn = src.max(-1), src.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)

    def ss(e0, e1, x):
        t = np.clip((x - e0) / (e1 - e0), 0, 1)
        return t * t * (3 - 2 * t)

    a = np.maximum(ss(0.05, 0.12, diff), ss(0.12, 0.25, sat) * ss(0.04, 0.08, diff))
    m = a > 0.5
    # largest connected component (scipy if present, else bbox fallback)
    try:
        from scipy import ndimage
        lab, n = ndimage.label(m)
        if n > 1:
            sizes = ndimage.sum(m, lab, range(1, n + 1))
            m = lab == (1 + int(np.argmax(sizes)))
        a = np.where(m, np.maximum(a, 0.55), a * 0.4)
    except Exception:
        pass
    return src, a, m


class Canvas:
    """Image-space geometry accumulator. Pixel coords -> model metres."""

    def __init__(self, src, alpha, mask, size_m):
        self.src, self.alpha, self.mask = src, alpha, mask
        H, W = mask.shape
        ys, xs = np.nonzero(mask)
        self.bx0, self.bx1 = int(xs.min()), int(xs.max())
        self.by0, self.by1 = int(ys.min()), int(ys.max())
        self.bw, self.bh = self.bx1 - self.bx0 + 1, self.by1 - self.by0 + 1
        self.s = size_m / max(self.bw, self.bh)          # metres per pixel
        self.cx = (self.bx0 + self.bx1) / 2.0
        self.cy = (self.by0 + self.by1) / 2.0
        self.W, self.H = W, H
        self.verts, self.uvs, self.faces = [], [], []

    def P(self, px, py, z=0.0):
        """pixel (px,py) + depth z (metres) -> model xyz."""
        return ((px - self.cx) * self.s, (self.cy - py) * self.s, z)

    def UV(self, px, py):
        return ((px - self.bx0) / self.bw, 1.0 - (py - self.by0) / self.bh)

    def add(self, verts, uvs, faces):
        o = len(self.verts)
        self.verts.extend(verts)
        self.uvs.extend(uvs)
        self.faces.extend([(a + o, b + o, c + o) for a, b, c in faces])

    def texture(self, maxdim):
        x0 = max(0, self.bx0 - 10); x1 = min(self.W, self.bx1 + 11)
        y0 = max(0, self.by0 - 10); y1 = min(self.H, self.by1 + 11)
        rgb = (self.src[y0:y1, x0:x1] * 255).astype(np.uint8)
        al = (np.clip(self.alpha[y0:y1, x0:x1], 0, 1) * 255).astype(np.uint8)
        im = Image.fromarray(np.dstack([rgb, al]), "RGBA")
        # remap stored crop offset: UV() assumed crop == bbox; adjust by
        # keeping texture = exact bbox crop instead (crisper, no remap math)
        rgb = (self.src[self.by0:self.by1 + 1, self.bx0:self.bx1 + 1] * 255).astype(np.uint8)
        al = (np.clip(self.alpha[self.by0:self.by1 + 1, self.bx0:self.bx1 + 1], 0, 1) * 255).astype(np.uint8)
        im = Image.fromarray(np.dstack([rgb, al]), "RGBA")
        if max(im.size) > maxdim:
            r = maxdim / max(im.size)
            im = im.resize((max(1, round(im.size[0] * r)), max(1, round(im.size[1] * r))), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=88, method=4)
        return buf.getvalue()

    def build_arrays(self):
        V = np.array(self.verts, np.float64)
        F = np.array(self.faces, np.int64)
        # smooth vertex normals
        N = np.zeros_like(V)
        v0, v1, v2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        fn = np.cross(v1 - v0, v2 - v0)
        for i in range(3):
            np.add.at(N, F[:, i], fn)
        ln = np.linalg.norm(N, axis=1, keepdims=True)
        N = N / np.maximum(ln, 1e-12)
        return V.astype(np.float32), N.astype(np.float32), np.array(self.uvs, np.float32), F


# ---------------------------------------------------------------- parts

def lathe(cv, profile, seg, uv_mode="planar", fold=0, cap_top=True, cap_bottom=True):
    """profile: list of (px_radius, py) from bottom to top, axis = vertical
    line x = cv.cx. Returns via cv.add. fold: cos(4*theta) radius modulation."""
    rings = []
    for r_px, py in profile:
        ring = []
        for j in range(seg):
            th = 2 * math.pi * j / seg
            rr = r_px * (1 + fold * math.cos(4 * th)) if fold else r_px
            px = cv.cx + rr * math.cos(th)
            z = rr * cv.s * math.sin(th)
            ring.append(cv.P(px, py, z))
        rings.append(ring)
    verts, uvs, faces = [], [], []
    for ring in rings:
        for v in ring:
            verts.append(v)
    for i, (r_px, py) in enumerate(profile):
        for j in range(seg):
            th = 2 * math.pi * j / seg
            px = cv.cx + r_px * math.cos(th)
            uvs.append(cv.UV(px, py))
    n = len(profile)
    for i in range(n - 1):
        for j in range(seg):
            j2 = (j + 1) % seg
            a, b, c, d = i * seg + j, i * seg + j2, (i + 1) * seg + j, (i + 1) * seg + j2
            faces += [(a, c, b), (b, c, d)]
    # caps: fan to axis point at both ends if radius > 0
    for end, flip in ((0, True), (n - 1, False)):
        if end == 0 and not cap_bottom:
            continue
        if end == n - 1 and not cap_top:
            continue
        r_px, py = profile[end]
        if r_px <= 0.01:
            continue
        ci = len(verts)
        verts.append(cv.P(cv.cx, py, 0.0))
        ring_uv = uvs[end * seg:(end + 1) * seg]
        uvs.append(tuple(np.mean(ring_uv, 0)))
        base = end * seg
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((ci, base + j, base + j2) if flip else (ci, base + j2, base + j))
    cv.add(verts, uvs, faces)


def ellipsoid(cv, cpx, cpy, rx_px, ry_px, depth_ratio, nu=36, nv=22, zoff=0.0):
    verts, uvs, faces = [], [], []
    for i in range(nv + 1):
        phi = math.pi * i / nv            # 0 top .. pi bottom (image y down)
        for j in range(nu):
            th = 2 * math.pi * j / nu
            px = cpx + rx_px * math.sin(phi) * math.cos(th)
            py = cpy - ry_px * math.cos(phi)
            z = zoff + depth_ratio * rx_px * cv.s * math.sin(phi) * math.sin(th)
            verts.append(cv.P(px, py, z))
            uvs.append(cv.UV(px, py))
    for i in range(nv):
        for j in range(nu):
            j2 = (j + 1) % nu
            a, b = i * nu + j, i * nu + j2
            c, d = (i + 1) * nu + j, (i + 1) * nu + j2
            faces += [(a, c, b), (b, c, d)]
    cv.add(verts, uvs, faces)


def ribbon(cv, x0_px, top_py, length_px, w0_px, w1_px, nseg=10, sway_px=0.0,
           z0=0.0, frill=0.0, thick=0.0):
    """Vertical hanging ribbon (tentacle / oral arm), planar UV."""
    verts, uvs, faces = [], [], []
    for i in range(nseg + 1):
        t = i / nseg
        py = top_py + length_px * t
        w = (w0_px * (1 - t) + w1_px * t) / 2
        xc = x0_px + sway_px * math.sin(t * math.pi)
        fr = frill * math.sin(t * 9.0) * w
        for k, sgn in enumerate((-1, 1)):
            px = xc + sgn * w + (fr if k else -fr)
            z = z0 + thick * math.sin(t * math.pi) * (1 if k else -1) * 0.3
            verts.append(cv.P(px, py, z))
            uvs.append(cv.UV(px, py))
    for i in range(nseg):
        a, b, c, d = 2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3
        faces += [(a, b, c), (b, d, c)]
    cv.add(verts, uvs, faces)


def pillow(cv, thick_ratio, step=7, top_view=False):
    """Inflated-silhouette ('extrude2d pillow'): front/back grids over the
    mask, depth from the distance transform. top_view: image plane = ground
    (x right, z = image down), depth = up (y)."""
    from scipy import ndimage
    m = ndimage.binary_fill_holes(cv.mask)
    m = ndimage.maximum_filter(m, size=3)
    dist = ndimage.distance_transform_edt(m)
    dmax = dist.max() or 1.0
    ys = list(range(cv.by0, cv.by1 + 1, step))
    xs = list(range(cv.bx0, cv.bx1 + 1, step))
    if ys[-1] != cv.by1: ys.append(cv.by1)
    if xs[-1] != cv.bx1: xs.append(cv.bx1)
    half = thick_ratio * min(cv.bw, cv.bh) * cv.s / 2

    def vert(px, py, side):
        d = math.sqrt(max(dist[py, px], 0.0) / dmax)
        z = side * half * d
        if top_view:
            x, yy, zz = cv.P(px, py, 0.0)
            return (x, z, -yy)
        x, y, _ = cv.P(px, py, 0.0)
        return (x, y, z)

    grids = {}
    for side in (1, -1):
        idx = {}
        verts, uvs, faces = [], [], []
        for iy, py in enumerate(ys):
            for ix, px in enumerate(xs):
                if not m[py, px]:
                    continue
                idx[(ix, iy)] = len(verts)
                verts.append(vert(px, py, side))
                uvs.append(cv.UV(px, py))
        for (ix, iy), a in list(idx.items()):
            if (ix + 1, iy) in idx and (ix, iy + 1) in idx and (ix + 1, iy + 1) in idx:
                b, c, d = idx[(ix + 1, iy)], idx[(ix, iy + 1)], idx[(ix + 1, iy + 1)]
                if side > 0:
                    faces += [(a, b, d), (a, d, c)]
                else:
                    faces += [(a, d, b), (a, c, d)]
        grids[side] = (idx, len(cv.verts))
        cv.add(verts, uvs, faces)
    # stitch the rim: boundary edges of the front grid joined to the back grid
    fidx, foff = grids[1]
    bidx, boff = grids[-1]
    # recompute front faces' grid edges from the index map
    edge_count = {}
    cell_tris = []
    for (ix, iy), a in list(fidx.items()):
        if (ix + 1, iy) in fidx and (ix, iy + 1) in fidx and (ix + 1, iy + 1) in fidx:
            b, c, d = fidx[(ix + 1, iy)], fidx[(ix, iy + 1)], fidx[(ix + 1, iy + 1)]
            cell_tris += [(a, b, d), (a, d, c)]
    for t in cell_tris:
        for e in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            key = (min(e), max(e))
            edge_count[key] = edge_count.get(key, 0) + 1
    inv_f = {v: k for k, v in fidx.items()}
    rim_faces = []
    for (a, b), cnt in edge_count.items():
        if cnt != 1:
            continue
        ga, gb = inv_f[a], inv_f[b]
        if ga not in bidx or gb not in bidx:
            continue
        fa, fb = foff + a, foff + b
        ba, bb = boff + bidx[ga], boff + bidx[gb]
        rim_faces += [(fa, ba, fb), (fb, ba, bb)]
    if rim_faces:
        # verts/uvs already added; append faces with a no-op add
        cv.faces.extend(rim_faces)


def spiral_shell(cv, cx_px, cy_px, turns=2.6, growth=0.11, tube0=0.42,
                 depth_ratio=0.55, spire=0.0, nseg=90, ring=12, dirn=1,
                 start_ang=math.pi * 0.9, canal=None, end_ang=None):
    """Log-spiral tube in the image plane. Radius grows exp; tube radius is
    tube0 * (local spiral radius). spire: depth offset of inner whorls.
    canal: (len_px, dirx, diry, r0_frac, r1_frac) tapered tube from aperture."""
    verts, uvs, faces = [], [], []
    th_max = turns * 2 * math.pi
    if end_ang is not None:
        start_ang = end_ang - dirn * th_max
    Rmax = min(cv.bw, cv.bh) / 2.0 * 0.94
    a = Rmax * math.exp(-growth * th_max) / 1.0
    centres = []
    for i in range(nseg + 1):
        th = th_max * i / nseg
        r = a * math.exp(growth * th)
        ang = start_ang + dirn * th
        px = cx_px + r * math.cos(ang)
        py = cy_px - r * math.sin(ang)
        tr = max(tube0 * r, 1.5)
        zc = spire * (1 - r / Rmax) * Rmax * cv.s
        centres.append((px, py, tr, zc, ang))
    # umbilicus plug: flattened disc filling the coil centre so the spiral
    # funnel does not read as a hole
    i1 = min(range(len(centres)), key=lambda i: abs(i / nseg * th_max - 2 * math.pi))
    plug_r = (a * math.exp(growth * 2 * math.pi)) * (1 + tube0) * 0.98
    pnu = 12 if ring <= 7 else 20
    ellipsoid(cv, cx_px, cy_px, plug_r, plug_r, 0.16, nu=pnu, nv=max(5, pnu // 2),
              zoff=centres[i1][3])
    for i, (px, py, tr, zc, ang) in enumerate(centres):
        rad = np.array([math.cos(ang), -math.sin(ang)])
        for j in range(ring):
            ph = 2 * math.pi * j / ring
            qx, qy = px + rad[0] * math.cos(ph) * tr, py + rad[1] * math.cos(ph) * tr
            z_m = zc + math.sin(ph) * tr * depth_ratio * cv.s
            verts.append(cv.P(qx, qy, z_m))
            uvs.append(cv.UV(qx, qy))
    for i in range(nseg):
        for j in range(ring):
            j2 = (j + 1) % ring
            A, B = i * ring + j, i * ring + j2
            C, D = (i + 1) * ring + j, (i + 1) * ring + j2
            faces += [(A, C, B), (B, C, D)]
    # cap inner end
    ci = len(verts); verts.append(cv.P(centres[0][0], centres[0][1], centres[0][3])); uvs.append(cv.UV(centres[0][0], centres[0][1]))
    for j in range(ring):
        faces.append((ci, (j + 1) % ring, j))
    # cap aperture end (operculum / opening disc, slightly inset)
    apx, apy, aptr, apzc, apang = centres[-1]
    ci = len(verts)
    verts.append(cv.P(apx, apy, apzc)); uvs.append(cv.UV(apx, apy))
    base = nseg * ring
    for j in range(ring):
        faces.append((ci, base + j, base + (j + 1) % ring))
    cv.add(verts, uvs, faces)
    if canal:
        ln, dx, dy, r0f, r1f = canal
        px, py, tr, zc, ang = centres[-1]
        rad = np.array([math.cos(ang), -math.sin(ang)])
        ax, ay = px + rad[0] * tr * 0.4, py + rad[1] * tr * 0.4
        verts, uvs, faces = [], [], []
        n2 = 8
        dl = math.hypot(dx, dy) or 1.0
        perpx, perpy = -dy / dl, dx / dl
        for i in range(n2 + 1):
            t = i / n2
            qx, qy = ax + dx * ln * t, ay + dy * ln * t
            rr = tr * (r0f * (1 - t) + r1f * t)
            for j in range(ring):
                ph = 2 * math.pi * j / ring
                verts.append(cv.P(qx + perpx * math.cos(ph) * rr, qy + perpy * math.cos(ph) * rr,
                                  zc + math.sin(ph) * rr * depth_ratio * cv.s))
                uvs.append(cv.UV(qx, qy))
        for i in range(n2):
            for j in range(ring):
                j2 = (j + 1) % ring
                A, B = i * ring + j, i * ring + j2
                C, D = (i + 1) * ring + j, (i + 1) * ring + j2
                faces += [(A, C, B), (B, C, D)]
        cv.add(verts, uvs, faces)
    return centres[-1]  # aperture centre (px, py, tube_r, z_m, ang)


# ---------------------------------------------------------------- GLB out

def write_glb(path, cv, tex_bytes, sid, name_ja, size_m, swim_extra=None):
    V, N, UV, F = cv.build_arrays()
    n = len(V)
    zeros = np.zeros((n, 3), np.float32)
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

    a_fin = add_acc(zeros, "VEC3", 5126, n)
    a_piv = add_acc(zeros, "VEC3", 5126, n)
    a_pos = add_acc(V, "VEC3", 5126, n, minmax=True)
    a_nrm = add_acc(N, "VEC3", 5126, n)
    a_uv = add_acc(UV, "VEC2", 5126, n)
    a_idx = add_acc(idx, "SCALAR", 5125, len(idx))
    img_off = sum(len(b) for b in blobs)
    blobs.append(tex_bytes)
    views.append(dict(buffer=0, byteOffset=img_off, byteLength=len(tex_bytes)))
    swim = {"snout": 0.0, "length": size_m, "lambda": 0.0, "freq": 0.0,
            "amp": 0.0, "env": [0.0, 0.0, 0.0], "flat": False,
            "name": name_ja, "photo": [0.0, 0.0, 1.0]}
    if swim_extra:
        swim.update(swim_extra)
    gltf = {
        "asset": {"generator": "revolve.py (fish-factory)", "version": "2.0"},
        "scene": 0, "scenes": [{"name": "Scene", "nodes": [0]}],
        "nodes": [{"name": sid, "mesh": 0, "extras": {"swim": swim}}],
        "meshes": [{"name": sid + "_body", "primitives": [{
            "attributes": {"_FIN": a_fin, "_PIV": a_piv, "POSITION": a_pos,
                           "NORMAL": a_nrm, "TEXCOORD_0": a_uv},
            "indices": a_idx, "material": 0}]}],
        "materials": [{"alphaMode": "BLEND", "doubleSided": True, "name": sid,
                       "pbrMetallicRoughness": {"baseColorTexture": {"index": 0},
                                                "metallicFactor": 0,
                                                "roughnessFactor": 0.4}}],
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
    tris = len(F)
    return tris


def read_glb_arrays(path):
    d = open(path, "rb").read()
    ln = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + ln])
    boff = 20 + ln + 8
    prim = j["meshes"][0]["primitives"][0]

    def acc(ai):
        a = j["accessors"][ai]
        bv = j["bufferViews"][a["bufferView"]]
        comp = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        arr = np.frombuffer(d, comp, a["count"] * ncomp,
                            boff + bv.get("byteOffset", 0)).reshape(a["count"], ncomp)
        return arr

    V = acc(prim["attributes"]["POSITION"])
    UV = acc(prim["attributes"]["TEXCOORD_0"]) if "TEXCOORD_0" in prim["attributes"] else None
    I = acc(prim["indices"]).ravel().reshape(-1, 3)
    img = None
    if j.get("images"):
        bv = j["bufferViews"][j["images"][0]["bufferView"]]
        raw = d[boff + bv.get("byteOffset", 0): boff + bv.get("byteOffset", 0) + bv["byteLength"]]
        img = Image.open(io.BytesIO(raw)).convert("RGBA")
    return V, UV, I, img


# ---------------------------------------------------------------- QA render

def render_view(V, UV, I, tex, view, W=520, H=380):
    """Software rasterizer. view: 'side'(from +z) / 'front'(from +x) / 'top'(from +y)."""
    if view == "side":
        P = V[:, [0, 1]]; dep = V[:, 2]; nrm_i = 2
    elif view == "front":
        P = V[:, [2, 1]]; dep = V[:, 0]; nrm_i = 0
    else:
        P = V[:, [0, 2]]; dep = V[:, 1]; nrm_i = 1
    mn, mx = P.min(0), P.max(0)
    ext = max((mx - mn).max(), 1e-6)
    sc = min(W, H) * 0.92 / ext
    cx = (P[:, 0] - (mn[0] + mx[0]) / 2) * sc + W / 2
    cy = H / 2 - (P[:, 1] - (mn[1] + mx[1]) / 2) * sc
    if view == "top":
        cy = (P[:, 1] - (mn[1] + mx[1]) / 2) * sc + H / 2
    S = np.stack([cx, cy], 1)
    # normals for simple shading: recompute face normals
    v0, v1, v2 = V[I[:, 0]], V[I[:, 1]], V[I[:, 2]]
    FN = np.cross(v1 - v0, v2 - v0)
    L = np.array([0.3, 0.5, 0.8]); L = L / np.linalg.norm(L)
    shade = 0.55 + 0.45 * np.abs(FN @ L / np.maximum(np.linalg.norm(FN, axis=1), 1e-9))
    texa = np.asarray(tex).astype(np.float64) / 255.0
    TH, TW = texa.shape[:2]
    canvas = np.zeros((H, W, 3), np.float64) + np.array([0.16, 0.27, 0.33])
    zbuf = np.full((H, W), -1e18)
    D = dep
    for ti in range(len(I)):
        tri = I[ti]
        pts = S[tri]
        x0, x1 = max(int(pts[:, 0].min()), 0), min(int(pts[:, 0].max()) + 1, W)
        y0, y1 = max(int(pts[:, 1].min()), 0), min(int(pts[:, 1].max()) + 1, H)
        if x1 <= x0 or y1 <= y0:
            continue
        (ax, ay), (bx, by), (cx2, cy2) = pts
        den = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2)
        if abs(den) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        w0 = ((by - cy2) * (gx - cx2) + (cx2 - bx) * (gy - cy2)) / den
        w1 = ((cy2 - ay) * (gx - cx2) + (ax - cx2) * (gy - cy2)) / den
        w2 = 1 - w0 - w1
        inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not inside.any():
            continue
        zz = w0 * D[tri[0]] + w1 * D[tri[1]] + w2 * D[tri[2]]
        sub = zbuf[y0:y1, x0:x1]
        upd = inside & (zz > sub)
        if not upd.any():
            continue
        if UV is not None:
            uv = UV[tri]
            u = w0 * uv[0, 0] + w1 * uv[1, 0] + w2 * uv[2, 0]
            v = w0 * uv[0, 1] + w1 * uv[1, 1] + w2 * uv[2, 1]
            tx = np.clip((u * TW).astype(int), 0, TW - 1)
            ty = np.clip(((1 - v) * TH).astype(int), 0, TH - 1)
            samp = texa[ty, tx]
            upd &= samp[..., 3] > 0.45
            col = np.clip(samp[..., :3] * shade[ti], 0, 1)
            csub = canvas[y0:y1, x0:x1]
            csub[upd] = col[upd]
            canvas[y0:y1, x0:x1] = csub
        else:
            csub = canvas[y0:y1, x0:x1]
            csub[upd] = shade[ti]
            canvas[y0:y1, x0:x1] = csub
        sub[upd] = zz[upd]
        zbuf[y0:y1, x0:x1] = sub
    from PIL import Image as _Im
    return _Im.fromarray((canvas * 255).astype(np.uint8))
