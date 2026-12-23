# -*- coding: utf-8 -*-
"""パッケージ版 build.py の auto_nofins で対象種の下ごしらえを /tmp へ再生成する。
工場既存の <id>_nofins_auto.png との一致検証用（TRIAL-LOCAL.md 参照）。"""
import os
import sys

PKG = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
sys.path.insert(0, os.path.join(PKG, "scripts", "fishgen"))
import build as B  # noqa: E402

OUT = "/tmp/nofins-regen"
os.makedirs(OUT, exist_ok=True)
for sid in ["reefstingray", "zebrautsubo", "akaei2"]:
    src = os.path.join(PKG, "refs", "fish", sid + ".png")
    dst = os.path.join(OUT, sid + "_nofins_auto.png")
    B.auto_nofins(src, dst)
    print("REGEN", sid, os.path.getsize(dst), flush=True)
print("REGENDONE", flush=True)
