"""QA renders for sample-50 GLBs: side / front / top / flap (pect rotated) / rootzoom.
Usage: blender -b --factory-startup -P scripts/fishgen/qa_render.py -- <id> [<id> ...]
Output: qa-renders/<id>_{side,front,top,flap,rootzoom}.png
Materials are re-wired to emulate the game: alpha >= 0.5 opaque, else transparent
(alphaTest cutout), so BLEND ghosting does not pollute the QA.
The flap views rotate pectoral-fin vertices (_FIN part 4) around their _PIV hinge
by weight x 0.55 rad around the longitudinal (X) axis, approximating the game shader.
NOTE: _PIV values in the GLB are raw factory-space values (the exporter does not
axis-convert custom attributes), so they are used as-is in Blender space."""
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(ROOT, "qa-renders")
os.makedirs(OUT, exist_ok=True)


def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 24
    sc.cycles.use_denoising = False
    sc.world = bpy.data.worlds.new("W")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.25, 0.45, 0.55, 1)
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 1.2
    sd = bpy.data.lights.new("sun", "SUN")
    sd.energy = 2.0
    so = bpy.data.objects.new("sun", sd)
    sc.collection.objects.link(so)
    so.rotation_euler = (0.9, 0.2, -0.6)
    sc.render.resolution_x = 640
    sc.render.resolution_y = 480
    return sc


def alpha_clip_materials():
    """Re-wire every material: Principled color as-is, alpha stepped at 0.5 via Mix shader."""
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nt = mat.node_tree
        princ = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if princ is None or out is None:
            continue
        tex = None
        for n in nt.nodes:
            if n.type == "TEX_IMAGE":
                tex = n
        if tex is None:
            continue
        # disconnect alpha from principled
        for link in list(princ.inputs["Alpha"].links):
            nt.links.remove(link)
        princ.inputs["Alpha"].default_value = 1.0
        gt = nt.nodes.new("ShaderNodeMath")
        gt.operation = "GREATER_THAN"
        gt.inputs[1].default_value = 0.5
        nt.links.new(tex.outputs["Alpha"], gt.inputs[0])
        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(gt.outputs[0], mix.inputs[0])
        nt.links.new(transp.outputs[0], mix.inputs[1])
        nt.links.new(princ.outputs[0], mix.inputs[2])
        for link in list(out.inputs["Surface"].links):
            nt.links.remove(link)
        nt.links.new(mix.outputs[0], out.inputs["Surface"])


def add_cam(sc, loc, target):
    cd = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cd)
    sc.collection.objects.link(co)
    co.location = loc
    d = Vector(target) - Vector(loc)
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cd.lens = 50
    cd.clip_start = 0.0005   # tiny species (3-7cm): the default 0.1m near clip erased them entirely
    cd.clip_end = 100.0
    sc.camera = co
    return co


def get_attrs(ob):
    me = ob.data
    n = len(me.vertices)
    V = np.empty(n * 3, np.float32)
    me.vertices.foreach_get("co", V)
    V = V.reshape(n, 3)
    F = P = None
    if "_FIN" in me.attributes:
        F = np.empty(n * 3, np.float32)
        me.attributes["_FIN"].data.foreach_get("vector", F)
        F = F.reshape(n, 3)
    if "_PIV" in me.attributes:
        P = np.empty(n * 3, np.float32)
        me.attributes["_PIV"].data.foreach_get("vector", P)
        P = P.reshape(n, 3)
    return V, F, P


def flap_pect(ob, angle=0.55):
    """Rotate pect verts around the longitudinal X axis through their _PIV (as-is)."""
    V, F, P = get_attrs(ob)
    if F is None or P is None:
        return None
    m = (F[:, 0] == 4) & (F[:, 1] > 0)
    if not m.any():
        return None
    piv = P[m][0]
    rel = V[m] - piv
    a = angle * np.clip(F[m, 1], 0, 1)
    ca, sa = np.cos(a), np.sin(a)
    yr = rel[:, 1] * ca - rel[:, 2] * sa
    zr = rel[:, 1] * sa + rel[:, 2] * ca
    V[m, 1] = piv[1] + yr
    V[m, 2] = piv[2] + zr
    ob.data.vertices.foreach_set("co", V.reshape(-1))
    ob.data.update()
    return piv


def render_one(sc, sid):
    path = os.path.join(ROOT, "public", "fish", "v2", sid + ".glb")
    bpy.ops.import_scene.gltf(filepath=path)
    alpha_clip_materials()
    ob = [o for o in bpy.data.objects if o.type == "MESH"][0]
    V, F, P = get_attrs(ob)
    mn, mx = V.min(0), V.max(0)
    c = (mn + mx) / 2
    size = float((mx - mn).max())
    dist = size * 1.9
    views = {
        "side": (c + np.array([0, -dist, 0]), 640, 480),
        "front": (c + np.array([dist, 0, 0]), 480, 480),
        "top": (c + np.array([0, 0, dist]), 640, 480),
    }
    for name, (loc, rx, ry) in views.items():
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        cam = add_cam(sc, tuple(loc), tuple(c))
        sc.render.filepath = os.path.join(OUT, f"{sid}_{name}.png")
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam, do_unlink=True)
    piv = flap_pect(ob)
    if piv is not None:
        sc.render.resolution_x, sc.render.resolution_y = 640, 480
        cam = add_cam(sc, tuple(c + np.array([0, -dist, 0])), tuple(c))
        sc.render.filepath = os.path.join(OUT, f"{sid}_flap.png")
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam, do_unlink=True)
        # zoom on the fin root (near-side pivot: the one with +Y in factory space)
        V2, F2, P2 = get_attrs(ob)
        m = F2[:, 0] == 4
        pivs = np.unique(P2[m].round(4), axis=0) if m.any() else np.array([piv])
        root = pivs[np.argmax(pivs[:, 1])]  # near side (+Y) root
        fin_ext = float((V2[m].max(0) - V2[m].min(0)).max()) if m.any() else size * 0.2
        zd = max(fin_ext * 2.2, size * 0.25)
        sc.render.resolution_x, sc.render.resolution_y = 560, 420
        cam = add_cam(sc, tuple(root + np.array([0, -zd, 0])), tuple(root))
        sc.render.filepath = os.path.join(OUT, f"{sid}_rootzoom.png")
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam, do_unlink=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)


if __name__ == "__main__":
    ids = sys.argv[sys.argv.index("--") + 1:]
    sc = setup_scene()
    for sid in ids:
        try:
            render_one(sc, sid)
            sc = setup_scene()
            print("QAOK", sid, flush=True)
        except Exception as e:
            import traceback

            traceback.print_exc()
            print("QAFAIL", sid, e, flush=True)
