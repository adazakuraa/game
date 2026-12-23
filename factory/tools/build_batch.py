# -*- coding: utf-8 -*-
"""Blender 内で複数種を連続構築する。皮膚分類値は種ごとに環境変数で切り替える
（fishgen.make は呼び出し時に FISH_ROUGHNESS / FISH_SPECULAR を読む）。
LOD はプロセス起動時の FISH_LOD で固定。

パッケージ版：工場の絶対パスをやめ、このファイルの場所から scripts/fishgen を探す。"""
import json
import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_PKG = os.path.abspath(os.path.join(_HERE, ".."))
sys.path.insert(0, os.path.join(_PKG, "scripts", "fishgen"))
import build as _b  # noqa: F401  (fg.load_rgb = load_or_auto を有効化)
import fishgen as fg

plan = json.load(open(sys.argv[sys.argv.index("--") + 1]))
for item in plan:
    os.environ["FISH_ROUGHNESS"] = str(item["rough"])
    os.environ["FISH_SPECULAR"] = str(item["spec"])
    try:
        fg.make(item["id"])
        print("BUILDDONE", item["id"], flush=True)
    except Exception as e:
        import traceback
        traceback.print_exc()
        print("BUILDFAIL", item["id"], repr(e)[:200], flush=True)
print("BATCHEND", flush=True)
