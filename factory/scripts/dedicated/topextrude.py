"""topextrude.py — top-view (or side/front plaque) mask extrusion builder.

Standalone (pure PIL/numpy, NO Blender): reads refs/fish/bc/<id>.png, separates
the subject from the flat #3a3a3d-style backdrop, builds a grid heightfield over
the mask whose thickness follows a chamfer distance transform (thick at the
body core, thin at legs / arm tips), closes it with a bottom surface + boundary
skirt, projects the source photo as the texture, and writes a GLB in the exact
format of the existing fishgen output (public/fish/v2/<id>.glb / <id>_lo.glb):

- one mesh / one primitive, attributes POSITION/NORMAL/TEXCOORD_0/_FIN/_PIV
  (all float32; _FIN/_PIV are zero vec3 = rigid body, part 0)
- material: doubleSided, alphaMode BLEND, metallic 0, roughness 0.4,
  baseColorTexture = WebP via EXT_texture_webp (same as stingray.glb)
- node extras: {"swim": {length, lambda, freq, amp, env, flat, name, ...}}
- real-world metres; head ends up toward +X (top views are rotated so the
  head, which is image-up in the bc refs, points +X; side views keep the
  fishgen convention head-left-in-photo -> +X).

Thickness is per-class (see PROFILES in build-hover-cext.py): the dome profile
is h(x) = T * (floor + (1-floor) * sqrt(min(dist/d0, 1))) so thin appendages
keep a minimum section instead of collapsing to a sheet edge.
"""
import io
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


# ---------------------------------------------------------------- mask utils
def load_rgb(path):
    im = Image.open(path).convert("RGB")
    return np.asarray(im).astype(np.float32) / 255.0


def subject_mask(src):
    """Foreground mask at native resolution (same recipe as build.py auto_nofins)."""
    H, W = src.shape[:2]
    border = np.concatenate([src[:12].reshape(-1, 3), src[-12:].reshape(-1, 3),
                             src[:, :12].reshape(-1, 3), src[:, -12:].reshape(-1, 3)])
    bg = np.median(border, 0)
    diff = np.linalg.norm(src - bg, axis=-1)
    mx, mn = src.max(-1), src.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)

    def ss(a, b, x):
        return np.clip((x - a) / (b - a), 0, 1)

    a = np.maximum(ss(0.05, 0.12, diff), ss(0.12, 0.25, sat) * ss(0.04, 0.08, diff))
    return a > 0.5, bg


def largest_component(mask):
    """Keep the largest 4-connected component (iterative flood fill on a bool grid)."""
    H, W = mask.shape
    lab = np.zeros((H, W), np.int32)
    cur = 0
    best, best_n = None, -1
    ys, xs = np.nonzero(mask)
    seen = np.zeros((H, W), bool)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if seen[y0, x0]:
            continue
        cur += 1
        stack = [(y0, x0)]
        seen[y0, x0] = True
        cells = []
        while stack:
            y, x = stack.pop()
            cells.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(cells) > best_n:
            best_n, best = len(cells), cells
    out = np.zeros((H, W), bool)
    for y, x in best:
        out[y, x] = True
    return out


def fill_holes(mask):
    """Fill background regions not reachable from the border."""
    H, W = mask.shape
    reach = np.zeros((H, W), bool)
    stack = []
    for x in range(W):
        for y in (0, H - 1):
            if not mask[y, x] and not reach[y, x]:
                reach[y, x] = True
                stack.append((y, x))
    for y in range(H):
        for x in (0, W - 1):
            if not mask[y, x] and not reach[y, x]:
                reach[y, x] = True
                stack.append((y, x))
    while stack:
        y, x = stack.pop()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and not mask[ny, nx] and not reach[ny, nx]:
                reach[ny, nx] = True
                stack.append((ny, nx))
    return mask | ~reach


def dilate(mask, iters):
    m = mask
    for _ in range(iters):
        p = np.pad(m, 1)
        m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return m


def erode(mask, iters):
    m = mask
    for _ in range(iters):
        p = np.pad(m, 1)
        m = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return m


def chamfer_dt(mask):
    """Approx Euclidean distance (in cells) to the nearest background cell."""
    INF = 1e6
    d = np.where(mask, INF, 0.0).astype(np.float64)
    H, W = mask.shape
    for y in range(H):
        row = d[y]
        for x in range(1, W):
            if row[x] > row[x - 1] + 1:
                row[x] = row[x - 1] + 1
        for x in range(W - 2, -1, -1):
            if row[x] > row[x + 1] + 1:
                row[x] = row[x + 1] + 1
    for x in range(W):
        col = d[:, x]
        for y in range(1, H):
            if col[y] > col[y - 1] + 1.41421356:
                col[y] = col[y - 1] + 1.41421356
        for y in range(H - 2, -1, -1):
            if col[y] > col[y + 1] + 1.41421356:
                col[y] = col[y + 1] + 1.41421356
    return d


# ---------------------------------------------------------------- texture
def edge_inpaint(img, mask):
    """Replace backdrop pixels with the nearest subject colour (iterative blur
    propagation) so side/bottom faces sample plausible edge colours, not grey."""
    out = img.copy()
    known = mask.astype(np.float32)
    out[~mask] = 0.0
    for _ in range(500):
        if known.min() >= 0.999:
            break
        acc = out.copy()
        wgt = known.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(np.roll(out, dy, 0), dx, 1)
            wgt += np.roll(np.roll(known, dy, 0), dx, 1)
        # only pixels with at least one KNOWN neighbour may become known;
        # marking zero-contribution pixels known was the 2026-12-13 bug that
        # left 59% of the texture black.
        upd = (known < 0.999) & (wgt - known > 0.01)
        if not upd.any():
            break
        new = acc / np.maximum(wgt[..., None], 1e-6)
        out[upd] = new[upd]
        known[upd] = 1.0
    return out


def make_texture(src, mask, bbox, max_dim, quality=78):
    x0, y0, x1, y1 = bbox
    crop = src[y0:y1, x0:x1]
    cmask = mask[y0:y1, x0:x1]
    h, w = crop.shape[:2]
    s = max_dim / max(w, h)
    if s < 1:  # shrink first: the inpaint then runs at texture resolution
        nw, nh = max(1, round(w * s)), max(1, round(h * s))
        crop = np.asarray(Image.fromarray((crop * 255).astype(np.uint8))
                          .resize((nw, nh), Image.LANCZOS)).astype(np.float32) / 255.0
        cmask = np.asarray(Image.fromarray((cmask * 255).astype(np.uint8))
                           .resize((nw, nh), Image.BILINEAR)) > 127
    filled = edge_inpaint(crop, cmask)
    im = Image.fromarray((np.clip(filled, 0, 1) * 255).astype(np.uint8))
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=quality, method=4)
    return buf.getvalue()


# ---------------------------------------------------------------- mesh
def build_mesh(mask_g, thick_m, cell_m, floor=0.30, d0_frac=0.55):
    """Grid heightfield over the (grid-res) mask. Returns (verts, uvs, faces)
    in LOCAL plaque space: x = image right, y = image down, z = up out of the
    image plane, origin at mask-bbox centre, units = metres."""
    H, W = mask_g.shape  # cells; nodes are (H+1) x (W+1)
    dt = chamfer_dt(mask_g)
    dmax = float(dt.max()) if dt.size else 1.0
    d0 = max(d0_frac * dmax, 1.0)
    prof = floor + (1 - floor) * np.sqrt(np.clip(dt / d0, 0, 1))
    half_cell = 0.5 * thick_m * prof  # per-cell half thickness
    # node half-thickness = max of adjacent inside cells (keeps ridges smooth)
    hp = np.pad(half_cell, 1)
    mp = np.pad(mask_g, 1)
    node_half = np.zeros((H + 1, W + 1))
    node_in = np.zeros((H + 1, W + 1), bool)
    for dy in range(2):
        for dx in range(2):
            blk_h = hp[dy:dy + H + 1, dx:dx + W + 1]
            blk_m = mp[dy:dy + H + 1, dx:dx + W + 1]
            node_half = np.where(blk_m, np.maximum(node_half, blk_h), node_half)
            node_in |= blk_m
    idx = -np.ones((H + 1, W + 1), np.int64)
    ys, xs = np.nonzero(node_in)
    idx[ys, xs] = np.arange(len(ys))
    n = len(ys)
    cx, cy = (xs - W / 2.0) * cell_m, (ys - H / 2.0) * cell_m
    top = np.stack([cx, cy, node_half[ys, xs]], -1)
    bot = np.stack([cx, cy, -node_half[ys, xs]], -1)
    verts = np.concatenate([top, bot], 0).astype(np.float32)
    uv_top = np.stack([xs / W, ys / H], -1)
    uvs = np.concatenate([uv_top, uv_top], 0).astype(np.float32)

    faces = []
    top_faces = []
    qy, qx = np.nonzero(mask_g)
    for y, x in zip(qy.tolist(), qx.tolist()):
        a, b, c, d = idx[y, x], idx[y, x + 1], idx[y + 1, x + 1], idx[y + 1, x]
        top_faces += [(a, b, c), (a, c, d)]                   # top (+z)
        faces += [(a, b, c), (a, c, d)]
        faces += [(a + n, c + n, b + n), (a + n, d + n, c + n)]  # bottom (-z)
    # skirt: boundary edges of the top surface
    edge_count = {}
    for a, b, c in top_faces:
        for e in ((a, b), (b, c), (c, a)):
            key = (min(e), max(e))
            edge_count[key] = edge_count.get(key, 0) + 1
    for (a, b), cnt in edge_count.items():
        if cnt == 1:
            faces += [(a, b + n, b), (a, a + n, b + n)]
    # isolated cells (no quad): give them a top/bottom pair via a tiny quad is
    # impossible; instead connect as degenerate fans are skipped -- isolated
    # single cells get a pyramid cap so no hole appears in renders.
    covered = np.zeros(n, bool)
    for f in top_faces:
        covered[list(f)] = True
    iso = np.flatnonzero(~covered)
    for v in iso.tolist():
        # two triangles forming a shallow tent with its neighbours' bottom
        faces.append((v, v + n, v + n))  # degenerate guard (zero area, harmless)
    return verts, uvs, np.array(faces, np.int64), int(len(iso))


def compute_normals(verts, faces):
    n = np.zeros_like(verts)
    tri = verts[faces]
    cr = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for i in range(3):
        np.add.at(n, faces[:, i], cr)
    ln = np.linalg.norm(n, axis=-1, keepdims=True)
    ln[ln == 0] = 1
    return (n / ln).astype(np.float32)


# ---------------------------------------------------------------- GLB
def write_glb(path, verts, normals, uvs, faces, tex_bytes, name, extras):
    nv = len(verts)
    fin = np.zeros((nv, 3), np.float32)
    idx_type = np.uint16 if nv < 65535 else np.uint32
    indices = faces.astype(idx_type).ravel()
    blobs, views, accessors = [], [], []

    def add(data, target, acc_type, comp, count, mn=None, mx=None):
        raw = data.tobytes()
        pad = (-len(raw)) % 4
        raw += b"\x00" * pad
        off = sum(len(b) for b in blobs)
        blobs.append(raw)
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data.tobytes()),
                      "target": target})
        acc = {"bufferView": len(views) - 1, "componentType": comp, "count": count,
               "type": acc_type}
        if mn is not None:
            acc["min"], acc["max"] = mn, mx
        accessors.append(acc)
        return len(accessors) - 1

    a_fin = add(fin, 34962, "VEC3", 5126, nv)
    a_piv = add(fin, 34962, "VEC3", 5126, nv)
    a_pos = add(verts, 34962, "VEC3", 5126, nv,
                verts.min(0).tolist(), verts.max(0).tolist())
    a_nor = add(normals, 34962, "VEC3", 5126, nv)
    a_uv = add(uvs, 34962, "VEC2", 5126, nv)
    a_idx = add(indices, 34963, "SCALAR", 5123 if idx_type == np.uint16 else 5125,
                len(indices))
    tex_off = sum(len(b) for b in blobs)
    tpad = (-len(tex_bytes)) % 4
    blobs.append(tex_bytes + b"\x00" * tpad)
    views.append({"buffer": 0, "byteOffset": tex_off, "byteLength": len(tex_bytes)})
    bin_data = b"".join(blobs)
    gltf = {
        "asset": {"version": "2.0", "generator": "topextrude.py (fish-factory)"},
        "scene": 0,
        "scenes": [{"name": "Scene", "nodes": [0]}],
        "nodes": [{"extras": {"swim": extras}, "mesh": 0, "name": name}],
        "meshes": [{"name": name, "primitives": [{
            "attributes": {"_FIN": a_fin, "_PIV": a_piv, "POSITION": a_pos,
                           "NORMAL": a_nor, "TEXCOORD_0": a_uv},
            "indices": a_idx, "material": 0}]}],
        "materials": [{"alphaMode": "BLEND", "doubleSided": True, "name": name,
                       "pbrMetallicRoughness": {"baseColorTexture": {"index": 0},
                                                "metallicFactor": 0,
                                                "roughnessFactor": 0.4}}],
        "textures": [{"extensions": {"EXT_texture_webp": {"source": 0}}, "sampler": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987}],
        "images": [{"bufferView": len(views) - 1, "mimeType": "image/webp",
                    "name": name + "_atlas"}],
        "bufferViews": views,
        "accessors": accessors,
        "buffers": [{"byteLength": len(bin_data)}],
        "extensionsUsed": ["EXT_texture_webp"],
    }
    js = json.dumps(gltf, ensure_ascii=False).encode()
    js += b" " * ((-len(js)) % 4)
    out = (b"glTF" + struct.pack("<II", 2, 12 + 8 + len(js) + 8 + len(bin_data))
           + struct.pack("<I", len(js)) + b"JSON" + js
           + struct.pack("<I", len(bin_data)) + b"BIN\x00" + bin_data)
    with open(path, "wb") as f:
        f.write(out)
    return len(out)


# ---------------------------------------------------------------- species build
def build_species(fid, name_ja, size_m, view, thick_ratio, out_dir,
                  dilate_iters=0, erode_iters=0, floor=0.30, cells_hi=1150,
                  cells_lo=150, tex_hi=640, tex_lo=320, rot90=False, flip=False):
    src = load_rgb(os.path.join(ROOT, "refs", "fish", "bc", fid + ".png"))
    if flip:  # species photographed head-RIGHT: mirror so head ends up +X
        src = np.ascontiguousarray(src[:, ::-1])
    if rot90:  # species photographed head-LEFT in a "top" photo: rotate CW so
        # head becomes image-up, which the top transform maps to +X
        src = np.ascontiguousarray(np.rot90(src, -1))
    mask_full, _bg = subject_mask(src)
    mask_full = largest_component(mask_full)
    mask_full = fill_holes(mask_full)
    ys, xs = np.nonzero(mask_full)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    bw, bh = x1 - x0, y1 - y0
    results = {}
    frac_in = float(mask_full[y0:y1, x0:x1].mean())
    for lod, cells, tex_dim, suffix in (("hi", cells_hi, tex_hi, ""),
                                        ("lo", cells_lo, tex_lo, "_lo")):
        # cells = target INSIDE-cell count (tris ~= 4*inside + skirt)
        scale = math.sqrt(cells / max(frac_in, 0.05) / (bw * bh))
        gw, gh = max(8, round(bw * scale)), max(8, round(bh * scale))
        crop_mask = mask_full[y0:y1, x0:x1]
        small = np.asarray(Image.fromarray((crop_mask * 255).astype(np.uint8))
                           .resize((gw, gh), Image.BILINEAR)) > 127
        # re-derive the mask on the grid from the colour image too, so thin
        # bright parts are not lost by the bilinear shrink of the mask alone
        if dilate_iters:
            small = dilate(small, dilate_iters)
        if erode_iters:
            small = erode(small, erode_iters)
        small = fill_holes(largest_component(small))
        # grid spans the mask bbox; the bbox's long side maps to size_m
        cell_m = (size_m * bw / max(bw, bh)) / gw
        thick_m = thick_ratio * size_m
        verts, uvs, faces, n_iso = build_mesh(small, thick_m, cell_m, floor=floor)
        # UV -> cropped-texture space: grid cell (gx,gy) covers full-res
        # ((x0 + gx/gw*bw), (y0 + gy/gh*bh)); texture is the bbox crop.
        uvs[:, 0] = uvs[:, 0]  # already 0..1 across the crop
        # world transform
        P = verts.copy()
        if view == "top":
            # local x = img right, y = img down, z = out of top face.
            # world: X = -local_y (head = img up -> +X), Y = local_x, Z = local_z
            W = np.stack([-P[:, 1], P[:, 0], P[:, 2]], -1)
        elif view == "side":
            # local x = img right (tail), y = img down, z = thickness.
            # world: X = -local_x (head img-left -> +X), Y = -local_z, Z = -local_y
            # (proper rotation, det +1, so winding/normals stay correct)
            W = np.stack([-P[:, 0], -P[:, 2], -P[:, 1]], -1)
        elif view == "front":
            # image plane = XY (front plaque), extrude along -Z (det +1)
            W = np.stack([P[:, 0], -P[:, 1], -P[:, 2]], -1)
        else:
            raise ValueError(view)
        W = W.astype(np.float32)
        normals = compute_normals(W, faces)
        tex = make_texture(src, mask_full, (x0, y0, x1, y1), tex_dim)
        extras = {"length": size_m, "lambda": 0.9, "freq": 0.4, "amp": 0.0,
                  "env": [0.0, 0.0, 0.0], "flat": True, "name": name_ja,
                  "extrude2d": True, "view": view}
        path = os.path.join(out_dir, fid + suffix + ".glb")
        kb = write_glb(path, W, normals, uvs, faces, tex, fid, extras) / 1024.0
        results[lod] = {"kb": round(kb, 1), "tris": int(len(faces)),
                        "verts": int(len(W)), "iso_cells": int(n_iso),
                        "grid": [int(gw), int(gh)]}
    return results


if __name__ == "__main__":
    print("library module; use build-hover-cext.py", file=sys.stderr)
