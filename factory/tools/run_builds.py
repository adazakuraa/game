# -*- coding: utf-8 -*-
"""ホスト側ドライバ：plan を 25 種ずつ Blender プロセスで構築し、GLB を集める。
使い方: python3 tools/run_builds.py [hi|lo] [plan.json | id[,id...]]
  省略時は data/build-plan.json の全種。id を指定すると build-plan.json のツヤ値でその種だけを
  構築し直す（完了記録があっても構築する）。失敗が1種でもあれば 0 以外で終わる。
  再開可能（state/done-<lod>.txt で完了分を管理し、途中終了しても続きから）。
環境変数:
  BLENDER_BIN  Blender 実行ファイルのパス（既定: PATH 上の blender、
               無ければ ~/workspace/fish-trial/tools/blender/blender）
出力: public/fish/v2/ に出来た GLB を out/ へ集める。"""
import json
import os
import shutil
import subprocess
import sys
import time

PKG = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
STATE = os.path.join(PKG, "state")
os.makedirs(STATE, exist_ok=True)

lod_name = sys.argv[1] if len(sys.argv) > 1 else "hi"
lod_env = "1" if lod_name == "lo" else None
if lod_name not in ("hi", "lo"):
    sys.exit(f"1つめの引数は hi か lo です: {lod_name}")
default_plan = os.path.join(PKG, "data", "build-plan.json")
target = sys.argv[2] if len(sys.argv) > 2 else default_plan
ids = None
if target.endswith(".json"):
    plan = json.load(open(target))
else:
    ids = [s for s in target.split(",") if s]
    by_id = {p["id"]: p for p in json.load(open(default_plan))}
    unknown = [s for s in ids if s not in by_id]
    if unknown:
        sys.exit(f"build-plan.json に無い id です: {', '.join(unknown)}")
    plan = [by_id[s] for s in ids]

BLENDER = os.environ.get("BLENDER_BIN") or shutil.which("blender") or \
    os.path.expanduser("~/workspace/fish-trial/tools/blender/blender")

done_p = os.path.join(STATE, f"done-{lod_name}.txt")
done = set(l.strip() for l in open(done_p)) if os.path.exists(done_p) else set()
todo = [p for p in plan if ids or p["id"] not in done]
failed = []
print(f"{lod_name}: todo {len(todo)} / {len(plan)}  blender={BLENDER}", flush=True)
OUTDIR = os.path.join(PKG, "out")
os.makedirs(OUTDIR, exist_ok=True)
CH = 25
for i in range(0, len(todo), CH):
    chunk = todo[i:i + CH]
    cp = os.path.join(STATE, f"chunk-{lod_name}-{i//CH}.json")
    json.dump(chunk, open(cp, "w"))
    env = dict(os.environ)
    if lod_env:
        env["FISH_LOD"] = lod_env
    else:
        env.pop("FISH_LOD", None)
    logp = os.path.join(STATE, f"log-{lod_name}-{i//CH}.log")
    t0 = time.time()
    with open(logp, "w") as lf:
        r = subprocess.run([BLENDER, "-b", "--factory-startup", "-P",
                            os.path.join(PKG, "tools", "build_batch.py"), "--", cp],
                           cwd=PKG, env=env, stdout=lf, stderr=subprocess.STDOUT,
                           timeout=3600)
    txt = open(logp).read()
    okids = [l.split()[1] for l in txt.splitlines() if l.startswith("BUILDDONE ")]
    suffix = "_lo.glb" if lod_name == "lo" else ".glb"
    for sid in okids:
        src = os.path.join(PKG, "public/fish/v2", sid + suffix)
        if os.path.exists(src):
            subprocess.run(["cp", src, os.path.join(OUTDIR, sid + suffix)], check=True)
            with open(done_p, "a") as f:
                f.write(sid + "\n")
    failed += [p["id"] for p in chunk if p["id"] not in okids]
    fails = [l for l in txt.splitlines() if l.startswith("BUILDFAIL")]
    print(f"chunk {i//CH}: ok {len(okids)}/{len(chunk)} {time.time()-t0:.0f}s rc={r.returncode}", flush=True)
    for f_ in fails:
        print("  ", f_[:160], flush=True)
if failed:
    sys.exit(f"FAILED {lod_name}: {', '.join(failed)}（ログは state/log-{lod_name}-*.log）")
print("ALLDONE", lod_name, flush=True)
