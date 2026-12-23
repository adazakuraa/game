"""Eye geometry QA on a published GLB.

Checks (from the mesh itself, using the factory _FIN attribute; _FIN.x==6 = eye):
  - eye vertices are tagged and form exactly 2 clusters (left/right) -> not one merged band
  - floating vertices: eye verts higher than the body surface at the same X by >1.5mm
    (the 'standing plate' that made the two eyes read as one cylinder) -> must be 0
  - eye vertical diameter and longitudinal diameter, eye centre X, all normalised by total length
  - midline bridge: eye verts with |Z| (lateral) < 15% of head half-width at eye X
    (eye geometry crossing the centre plane) -> reported

Usage: python3 check_eye_geometry.py <glb> [<glb> ...]
Output: JSON lines.
"""
import json
import struct
import sys

import numpy as np


def load_glb(path):
    data = open(path, "rb").read()
    jlen = struct.unpack("<I", data[12:16])[0]
    js = json.loads(data[20 : 20 + jlen])
    off = 20 + jlen
    blen = struct.unpack("<I", data[off : off + 4])[0]
    return js, data[off + 8 : off + 8 + blen]


def accessor(js, bb, idx):
    acc = js["accessors"][idx]
    bv = js["bufferViews"][acc["bufferView"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[acc["componentType"]]
    arr = np.frombuffer(bb, dtype=dt, count=acc["count"] * n, offset=start)
    return arr.reshape(acc["count"], n) if n > 1 else arr


def check(path):
    js, bb = load_glb(path)
    prim = js["meshes"][0]["primitives"][0]
    pos = accessor(js, bb, prim["attributes"]["POSITION"]).astype(float)
    fin = accessor(js, bb, prim["attributes"]["_FIN"]).astype(float)
    # glTF: X forward (head +X), Y up, Z lateral
    eye = pos[fin[:, 0] == 6.0]
    body = pos[fin[:, 0] != 6.0]
    total_len = pos[:, 0].max() - pos[:, 0].min()
    out = {"glb": path, "total_len_m": round(float(total_len), 4), "eye_verts": int(len(eye))}
    if len(eye) == 0:
        out["error"] = "no eye-tagged vertices"
        return out
    # two clusters by lateral sign
    left = eye[eye[:, 2] > 0]
    right = eye[eye[:, 2] < 0]
    out["clusters"] = {"z_pos": int(len(left)), "z_neg": int(len(right)), "z_zero": int(len(eye) - len(left) - len(right))}
    # floating vertices (plate standing above the head surface)
    floating = 0
    for v in eye:
        near = body[np.abs(body[:, 0] - v[0]) < 0.003]
        if len(near) and v[1] > near[:, 1].max() + 0.0015:
            floating += 1
    out["floating_verts"] = floating
    # diameters (use the larger cluster as one eye)
    one = left if len(left) >= len(right) else right
    out["eye_d_vert_ratio"] = round(float((one[:, 1].max() - one[:, 1].min()) / total_len), 4)
    out["eye_d_long_ratio"] = round(float((one[:, 0].max() - one[:, 0].min()) / total_len), 4)
    ec = one.mean(0)
    out["eye_center_x_from_snout_ratio"] = round(float((pos[:, 0].max() - ec[0]) / total_len), 4)
    out["eye_center_y_from_top_ratio"] = round(float((pos[:, 1].max() - ec[1]) / (pos[:, 1].max() - pos[:, 1].min())), 4)
    # head half-width at eye X (body only), and eye verts crossing near the midline
    near = body[np.abs(body[:, 0] - ec[0]) < 0.01]
    half_w = float(np.abs(near[:, 2]).max()) if len(near) else 0.0
    out["head_halfwidth_at_eye_m"] = round(half_w, 4)
    out["eye_verts_near_midline"] = int((np.abs(eye[:, 2]) < 0.15 * half_w).sum()) if half_w else -1
    # eye protrusion: max |Z| of eye verts vs body half-width at same X
    out["eye_max_absz_ratio_of_halfwidth"] = round(float(np.abs(one[:, 2]).max() / half_w), 3) if half_w else None
    return out


if __name__ == "__main__":
    for p in sys.argv[1:]:
        print(json.dumps(check(p), ensure_ascii=False))
