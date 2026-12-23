"""Test the stale-auto guard in build.py's load_or_auto, entirely in /tmp.

Cases:
  1. no auto yet          -> auto + sidecar are created
  2. source unchanged     -> auto is NOT regenerated (bytes identical)
  3. source replaced      -> auto IS regenerated from the new source
  4. sidecar deleted      -> auto is regenerated once and sidecar recreated
Run: ./tools/blender/blender -b --factory-startup -P scripts/fishgen/test_auto_guard.py
"""
import hashlib
import os
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fishgen as fg  # noqa: E402
import build as B  # noqa: E402

REF = fg.REF
D = "/tmp/autotest"
shutil.rmtree(D, ignore_errors=True)
os.makedirs(D)
SRC_A = REF + "mebaru.png"
SRC_B = REF + "kasago.png"
assert os.path.exists(SRC_A) and os.path.exists(SRC_B), "test sources missing"

src = os.path.join(D, "fish.png")
nofins = os.path.join(D, "fish_nofins.png")
auto = os.path.join(D, "fish_nofins_auto.png")
sidecar = auto + ".srchash"


def digest(p):
    with open(p, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


shutil.copy2(SRC_A, src)
B.load_or_auto(nofins)
assert os.path.exists(auto), "case1: auto not created"
assert os.path.exists(sidecar), "case1: sidecar not created"
h1 = digest(auto)
print("TEST case1 ok (auto+sidecar created)")

B.load_or_auto(nofins)
assert digest(auto) == h1, "case2: auto regenerated despite unchanged source"
print("TEST case2 ok (no regeneration)")

shutil.copy2(SRC_B, src)
B.load_or_auto(nofins)
h3 = digest(auto)
assert h3 != h1, "case3: auto not regenerated after source replacement"
print("TEST case3 ok (stale detected, regenerated)")

os.remove(sidecar)
B.load_or_auto(nofins)
assert os.path.exists(sidecar), "case4: sidecar not recreated"
assert digest(auto) == h3, "case4: regenerated auto differs (same source)"
print("TEST case4 ok (legacy auto migrated)")

print("TESTDONE all passed")
