"""(123) P-0: 写真の輪郭と 3 か所の平均色を docs/ref/photo-outline-123.json に書き出す（写真を消す前の参照データ）。
usage: python3 -I scripts/photo-ref-123.py   （dive/ で実行）
背・体側・腹 = 体の長さの 25〜75% の列で、不透明な行を上下 3 等分した各帯の平均色（sRGB と CIE Lab）。"""
import json, re, sys
import numpy as np
from PIL import Image

def lab(rgb):
    c = np.array(rgb, float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = np.array([[.4124564, .3575761, .1804375], [.2126729, .7151522, .0721750], [.0193339, .1191920, .9503041]]) @ c
    xyz = xyz / np.array([.95047, 1.0, 1.08883])
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])]

src = open('src/life/photoProfiles.ts').read()
m = re.search(r'= (\{.*\});', src, re.S)
prof = json.loads(m.group(1))
out = {'_doc': 'prof=[top,bottom,coreTop,coreBottom]×40列（尾→頭、画像の高さを 1、上が大）。aspect=幅/高さ。colors=背・体側・腹の平均色（rgb と Lab）。', 'species': {}}
for sid, p in prof.items():
    im = np.array(Image.open(f'src/assets/fish/{sid}.webp').convert('RGBA'), float)
    h, w = im.shape[:2]
    cols = {'back': [], 'side': [], 'belly': []}
    for x in range(int(w * .25), int(w * .75)):
        ys = np.nonzero(im[:, x, 3] > 200)[0]
        if len(ys) < 3: continue
        t = np.array_split(ys, 3)
        for k, band in zip(('back', 'side', 'belly'), t):
            cols[k].append(im[band, x, :3])
    colors = {}
    for k, v in cols.items():
        rgb = np.concatenate(v).mean(0)
        colors[k] = {'rgb': [round(float(c)) for c in rgb], 'lab': [round(float(c), 1) for c in lab(rgb)]}
    out['species'][sid] = {'aspect': p['aspect'], 'size': [w, h], 'prof': p['prof'], 'colors': colors}
json.dump(out, open('docs/ref/photo-outline-123.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', len(out['species']), 'species')
