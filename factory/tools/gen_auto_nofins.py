import os,sys; W=os.environ.get('FISH_WORK','.'); sys.path.insert(0,f'{W}/factory/scripts/fishgen')
import build as b
for sid in sys.argv[sys.argv.index('--')+1:]:
    src=f'{W}/factory/refs/fish/{sid}.png'; out=f'{W}/{sid}_auto.png'
    b.auto_nofins(src,out)
