#!/usr/bin/env python3
"""
軽量版（*_lo.glb）の画像を 512 幅に縮める（2026-12-14）。実行時の読み込みは軽量版の画像を最大 512×320 に縮めて使う（photoModels.ts の PHOTO.*.lo）ので、
ファイルの中の 2048×1280 は通信量の無駄（軽量版の約 9 割が画像）。同じ縮小をファイルの側で先にやるだけで、実行時の見た目は変わらない。
形・UV・頂点属性・extras は一切触らない（画像の bufferView だけ差し替える）。本体（hi）は触らない。
使い方: python3 scripts/shrink-lo-glb.py [--dry]    ※再実行しても 512 幅以下はそのまま
"""
import io, json, struct, sys, glob, os
from PIL import Image
MAXW, MAXH, Q = 512, 320, 85
dry = '--dry' in sys.argv
tot0 = tot1 = n = 0
for p in sorted(glob.glob(os.path.join(os.path.dirname(__file__), '..', 'fish', '*_lo.glb'))):
    f = open(p, 'rb').read()
    magic, ver, length = struct.unpack('<III', f[:12])
    o, j, b = 12, None, None
    while o < length:
        cl, ct = struct.unpack('<II', f[o:o + 8]); d = f[o + 8:o + 8 + cl]
        if ct == 0x4E4F534A: j = json.loads(d.decode('utf8').rstrip(' \0'))
        elif ct == 0x004E4942: b = d
        o += 8 + cl
    bvs = j['bufferViews']
    img = j['images'][0]; iv = img['bufferView']
    v = bvs[iv]
    im = Image.open(io.BytesIO(b[v['byteOffset']:v['byteOffset'] + v['byteLength']]))
    if im.width <= MAXW: tot0 += len(f); tot1 += len(f); continue
    h = round(im.height * MAXW / im.width)
    im2 = im.convert('RGBA').resize((MAXW, h), Image.LANCZOS)
    out = io.BytesIO(); im2.save(out, 'WEBP', quality=Q, method=4, exact=True)
    new = out.getvalue()
    # 全 bufferView を順に並べ直す（画像だけ差し替え。4 バイト境界）
    parts, off = [], 0
    order = sorted(range(len(bvs)), key=lambda i: bvs[i]['byteOffset'])
    for i in order:
        w = bvs[i]
        data = new if i == iv else b[w['byteOffset']:w['byteOffset'] + w['byteLength']]
        pad = (-off) % 4; parts.append(b'\0' * pad); off += pad
        w['byteOffset'] = off; w['byteLength'] = len(data); parts.append(data); off += len(data)
    pad = (-off) % 4; parts.append(b'\0' * pad); off += pad
    nb = b''.join(parts)
    j['buffers'][0]['byteLength'] = len(nb)
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode('utf8'); js += b' ' * ((-len(js)) % 4)
    res = struct.pack('<III', magic, ver, 12 + 8 + len(js) + 8 + len(nb)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(nb), 0x004E4942) + nb
    tot0 += len(f); tot1 += len(res); n += 1
    if not dry: open(p, 'wb').write(res)
print(f'{n} 件を縮小。軽量版の合計 {tot0 / 1048576:.1f}MB → {tot1 / 1048576:.1f}MB（{"試算のみ" if dry else "書き込み済み"}）')
