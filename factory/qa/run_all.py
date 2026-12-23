#!/usr/bin/env python3
import json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import measure_tilt as mt

REF = mt.REF
files = sorted(p.stem for p in REF.glob("*.png"))
plain = [f for f in files
         if "_nofins" not in f
         and not f.startswith("media-generation-")
         and "_user-photo" not in f
         and not f.startswith("pre-regen-")
         and f != "minokasago_pect"]
print(f"targets: {len(plain)}", flush=True)
results = {}
for i, name in enumerate(plain):
    try:
        m = mt.load_mask(REF / f"{name}.png")
        r = mt.measure(m) if m is not None else None
    except Exception as e:
        r = {"error": str(e)}
    results[name] = r
    if (i + 1) % 100 == 0:
        print(f"{i+1}/{len(plain)}", flush=True)
out = Path(__file__).parent / "tilt-results.json"
out.write_text(json.dumps(results, indent=1))
print("done", out)
