# 手作り下ごしらえ：自動下ごしらえから、背ビレ基底線より上・臀ビレ基底線より下を背景色で消す。
# 座標は 1500px 幅に縮小した素材上で読んだ値（S = 素材幅/1500 を掛けて原寸へ）。
import sys, numpy as np
from PIL import Image, ImageDraw
import os
W=os.environ.get('FISH_WORK','.')  # <id>_auto.png と factory/ を置いた作業フォルダ
LINES={
 'shikonhatatatehaze':(
   [(385,432),(400,428),(470,427),(560,424),(620,424),(700,430),(800,440),(900,455),(1000,470),(1100,485),(1200,490)],
   [(668,634),(800,628),(900,622),(1000,612),(1100,607),(1180,626),(1210,626)]),
 'kinsenishimochi':(
   [(505,346),(520,345),(600,352),(680,355),(720,357),(780,375),(860,408),(900,421),(960,432),(990,437)],
   [(745,663),(820,640),(880,610),(950,598),(990,592)]),
 'indokaeruuo':(
   [(355,318),(400,321),(500,325),(600,333),(700,345),(800,357),(900,366),(1000,380),(1100,397),(1180,398)],
   [(690,545),(750,540),(900,536),(1000,530),(1100,527),(1190,529)]),
 'nipponbaratanago':(
   [(560,305),(580,308),(650,317),(750,336),(850,373),(900,398),(975,417),(1045,421)],
   [(752,760),(800,731),(850,691),(900,650),(950,608),(1010,570),(1065,553)]),
 'mizuuo':(
   [(370,470),(450,466),(600,464),(700,467),(850,475),(950,480),(1050,488),(1120,500),(1165,514),(1232,516)],
   [(725,582),(850,578),(1000,573),(1100,566),(1160,560),(1215,566)]),
}
for sid,(top,bot) in LINES.items():
    auto=np.array(Image.open(f'{W}/{sid}_auto.png').convert('RGB'))
    src=np.array(Image.open(f'{W}/factory/refs/fish/{sid}.png').convert('RGB'))
    H,Wd=auto.shape[:2]; S=Wd/1500
    bg=np.median(np.concatenate([src[:12].reshape(-1,3),src[-12:].reshape(-1,3),src[:,:12].reshape(-1,3),src[:,-12:].reshape(-1,3)]),0).astype(np.uint8)
    yy=np.arange(H)[:,None]; kill=np.zeros((H,Wd),bool)
    for line,side in ((top,-1),(bot,1)):
        p=np.array(line,float)*S; x=np.arange(int(p[0,0]),int(p[-1,0])+1)
        y=np.interp(x,p[:,0],p[:,1]); kill[:,x]|=(yy<y[None,:]) if side<0 else (yy>y[None,:])
    out=auto.copy(); out[kill]=bg
    Image.fromarray(out).save(f'{W}/factory/refs/fish/{sid}_nofins.png')
    # 確認用：素材に、体として残す領域の外を紫で塗る
    bodyoff=np.abs(out.astype(int)-bg.astype(int)).sum(2)<6
    fish=np.abs(src.astype(int)-bg.astype(int)).sum(2)>24
    ov=src.copy(); ov[bodyoff&fish]=(ov[bodyoff&fish]*0.4+np.array([200,0,255])*0.6).astype(np.uint8)
    im=Image.fromarray(ov); im.resize((1500,int(H/S))).save(f'{W}/{sid}_ov.png')
    print(sid,S)
