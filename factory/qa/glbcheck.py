import struct, json, os, sys
def info(p):
    with open(p,'rb') as f: data = f.read()
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20+jlen])
    tris = 0; attrs = set()
    for m in j.get('meshes', []):
        for pr in m['primitives']:
            attrs.update(pr['attributes'].keys())
            if pr.get('indices') is not None: tris += j['accessors'][pr['indices']]['count']//3
            else: tris += j['accessors'][pr['attributes']['POSITION']]['count']//3
    return len(data)//1024, tris, '_FIN' in attrs, '_PIV' in attrs
for s in sys.argv[1:]:
    row = [s]
    for lo, kbmax, tmax in [('', 450, 6000), ('_lo', 320, 900)]:
        p = f'public/fish/v2/{s}{lo}.glb'
        if not os.path.exists(p): row.append('MISSING'); continue
        kb, tr, fin, piv = info(p)
        ok = kb <= kbmax and tr <= tmax
        row.append(f"{'OK' if ok else 'OVER'} {kb}KB {tr}tr fin={int(fin)} piv={int(piv)}")
    print(' | '.join(row))
