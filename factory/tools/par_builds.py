import json,os,subprocess,sys
# par_builds.py <factory> <plan.json> <hi|lo> <tag> [workers]
LOGS=os.path.abspath(os.environ.get('FISH_LOGS','logs')); os.makedirs(LOGS,exist_ok=True)
F,plan,lod,tag=sys.argv[1:5]; N=int(sys.argv[5]) if len(sys.argv)>5 else 4
F=os.path.abspath(F); P=json.load(open(plan)); env=dict(os.environ); env.pop('FISH_LOD',None)
if lod=='lo': env['FISH_LOD']='1'
chunks=[P[i:i+10] for i in range(0,len(P),10)]
from concurrent.futures import ThreadPoolExecutor
def run(k):
    cp=f'{LOGS}/{tag}-{k}.json'; json.dump(chunks[k],open(cp,'w'))
    with open(cp[:-4]+'log','w') as lf:
        subprocess.run(['/opt/blender/blender-4.5.0-linux-x64/blender','-b','--factory-startup','-P',F+'/tools/build_batch.py','--',cp],cwd=F,env=env,stdout=lf,stderr=subprocess.STDOUT,timeout=3600)
    t=open(cp[:-4]+'log').read()
    print(k,len(chunks),t.count('\nBUILDDONE '),len(chunks[k]),[l[:150] for l in t.splitlines() if l.startswith('BUILDFAIL')],flush=True)
with ThreadPoolExecutor(N) as ex: list(ex.map(run,range(len(chunks))))
print('ALLDONE')
