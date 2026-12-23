"""Auto-QA renders: side / front / top / diag with transparent film (alpha = silhouette).

Usage: blender -b --factory-startup -P render_qa.py -- <glb_dir> <out_dir> <id> [<id> ...]
Recipe follows balloon-a25-render.py (Cycles CPU 16 samples, alpha-clip materials,
sun + world background lighting) with two QA changes:
  - film_transparent = True so the alpha channel is the exact silhouette
  - higher resolution for measurement (side/diag 1280x960, front/top 960x960)
Head is +X, side camera at -Y (same convention as the A2/A2.5 benchmark renders).
"""
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
GLB_DIR, OUT, IDS = argv[0], argv[1], argv[2:]
os.makedirs(OUT, exist_ok=True)


def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 16
    sc.cycles.use_denoising = False
    sc.render.film_transparent = True
    sc.world = bpy.data.worlds.new("W")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.25, 0.45, 0.55, 1)
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 1.2
    sd = bpy.data.lights.new("sun", "SUN")
    sd.energy = 2.0
    so = bpy.data.objects.new("sun", sd)
    sc.collection.objects.link(so)
    so.rotation_euler = (0.9, 0.2, -0.6)
    return sc


def alpha_clip_materials():
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nt = mat.node_tree
        princ = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if princ is None or out is None:
            continue
        tex = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
        if tex is None:
            continue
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


def add_cam(sc, loc, target, lens=50):
    cd = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cd)
    sc.collection.objects.link(co)
    co.location = loc
    d = Vector(target) - Vector(loc)
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cd.lens = lens
    cd.clip_start = 0.0005
    cd.clip_end = 100.0
    sc.camera = co
    return co


def render_one(sc, sid):
    path = os.path.join(GLB_DIR, sid + ".glb")
    bpy.ops.import_scene.gltf(filepath=path)
    alpha_clip_materials()
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    V = np.concatenate([np.array([tuple(v.co) for v in o.data.vertices]) for o in meshes])
    mn, mx = V.min(0), V.max(0)
    c = (mn + mx) / 2
    size = float((mx - mn).max())
    dist = size * 1.9
    diag = np.array([0.62, -0.62, 0.5])
    diag = diag / np.linalg.norm(diag) * dist
    views = {
        "side": (c + np.array([0, -dist, 0]), 1280, 960),
        "front": (c + np.array([dist, 0, 0]), 960, 960),
        "top": (c + np.array([0, 0, dist]), 1280, 960),
        "diag": (c + diag, 1280, 960),
    }
    for name, (loc, rx, ry) in views.items():
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        cam = add_cam(sc, tuple(loc), tuple(c))
        sc.render.filepath = os.path.join(OUT, f"{sid}_{name}.png")
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam, do_unlink=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)


if __name__ == "__main__":
    sc = setup_scene()
    for sid in IDS:
        try:
            render_one(sc, sid)
            sc = setup_scene()
            print("QAOK", sid, flush=True)
        except Exception as e:
            import traceback

            traceback.print_exc()
            print("QAFAIL", sid, e, flush=True)
