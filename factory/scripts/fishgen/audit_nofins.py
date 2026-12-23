"""Audit every refs/fish/<base>_nofins_auto.png against a fresh regeneration
from the current source photo (build.py's auto_nofins). A stale auto means the
species was built from an old silhouette/pattern.

Writes audit-nofins-auto.json at the factory root:
  autos:   base id -> {status: fresh|stale|handmade_skip|src_missing|regen_error, frac, mean_abs, fixed?}
  species: glb species id -> {in_species, base (photo_from or id), auto_status}

With AUDIT_FIX=1, stale autos are regenerated in place (diffs recorded first).
Run: ./tools/blender/blender -b --factory-startup -P scripts/fishgen/audit_nofins.py
"""
import glob
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fishgen as fg  # noqa: E402

_orig_load = fg.load_rgb
import build as B  # noqa: E402  (importing build patches fg.load_rgb; B.auto_nofins uses the original loader)

ROOT = fg.ROOT
REF = fg.REF
TMPDIR = "/tmp/nofins-audit"
os.makedirs(TMPDIR, exist_ok=True)
FIX = os.environ.get("AUDIT_FIX") == "1"
FRAC_TOL = 0.001  # auto_nofins is deterministic: a fresh auto diffs at ~0


def compare(a_path, b_path):
    a = _orig_load(a_path)
    b = _orig_load(b_path)
    if a.shape != b.shape:
        return {"frac": 1.0, "mean_abs": None,
                "shape_mismatch": [list(a.shape), list(b.shape)]}
    d = np.abs(a - b)
    return {"frac": float((d.max(-1) > 0.02).mean()), "mean_abs": float(d.mean())}


OUT_JSON = ROOT + "audit-nofins-auto.json"
LOG = ROOT + "logs/audit-nofins.log"

# resume: bases already audited in a previous (killed) run are in the log
results = {}
if os.path.exists(LOG):
    for line in open(LOG):
        parts = line.split()
        if len(parts) >= 3 and parts[0] == "AUDIT" and parts[2] in (
                "fresh", "stale", "handmade_skip", "src_missing", "regen_error"):
            ent = {"status": parts[2]}
            if len(parts) >= 4:
                try:
                    ent["frac"] = float(parts[3])
                except ValueError:
                    pass
            results[parts[1]] = ent
    if results:
        print("AUDIT resume: %d bases already done" % len(results), flush=True)

autos = sorted(glob.glob(REF + "*_nofins_auto.png"))
for auto in autos:
    if os.path.basename(auto)[:-len("_nofins_auto.png")] in results:
        continue
    base = os.path.basename(auto)[:-len("_nofins_auto.png")]
    src = REF + base + ".png"
    handmade = REF + base + "_nofins.png"
    if os.path.exists(handmade):
        results[base] = {"status": "handmade_skip"}
        print("AUDIT", base, "handmade_skip", flush=True)
        continue
    if not os.path.exists(src):
        results[base] = {"status": "src_missing"}
        print("AUDIT", base, "src_missing", flush=True)
        continue
    tmp = os.path.join(TMPDIR, base + ".png")
    try:
        B.auto_nofins(src, tmp)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        results[base] = {"status": "regen_error", "error": str(e)}
        print("AUDIT", base, "regen_error", e, flush=True)
        continue
    c = compare(auto, tmp)
    stale = c["frac"] > FRAC_TOL
    results[base] = {"status": "stale" if stale else "fresh", **c}
    if stale and FIX:
        B.auto_nofins(src, auto)
        results[base]["fixed"] = True
    print("AUDIT", base, results[base]["status"], c["frac"], flush=True)

# ---- species coverage: which GLB species rely on which auto ----
stems = [os.path.basename(p)[:-4] for p in glob.glob(fg.OUT + "*.glb")]
stemset = set(stems)
hi_ids = []
for s in stems:
    is_lod = False
    for suf in ("_lo3", "_lo2", "_lo"):
        if s.endswith(suf) and s[:-len(suf)] in stemset:
            is_lod = True
            break
    if not is_lod:
        hi_ids.append(s)

species = {}
for sid in sorted(hi_ids):
    cfg = fg.SPECIES.get(sid)
    if cfg is None:
        species[sid] = {"in_species": False}
        continue
    base = cfg.get("photo_from") or sid
    if os.path.exists(REF + base + "_nofins.png"):
        st = "handmade"
    elif base in results:
        st = results[base]["status"]
    else:
        st = "no_auto"
    species[sid] = {"in_species": True, "base": base, "auto_status": st}

with open(ROOT + "audit-nofins-auto.json", "w") as f:
    json.dump({"autos": results, "species": species}, f, indent=1, ensure_ascii=False)

stale = [b for b, r in results.items() if r["status"] == "stale"]
affected = [s for s, v in species.items() if v.get("auto_status") == "stale"]
print("AUDITDONE autos=%d stale=%d species=%d affected=%d" % (len(results), len(stale), len(species), len(affected)), flush=True)
print("STALE_BASES", " ".join(sorted(stale)), flush=True)
print("AFFECTED_SPECIES", " ".join(sorted(affected)), flush=True)
