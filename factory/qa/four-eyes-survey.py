"""Survey: eye-like dark blobs outside the head region in source images.

For every species with a hi GLB in public/fish/v2 and a source image in
refs/fish, detect near-black connected components inside the fish silhouette.
Components outside the head whose size/shape resemble an eye are candidates
for the "four eyes" defect (a hallucinated ocellus baked into the texture).
Also records extra dark blobs inside the head region (double-eye check).
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.expanduser('~/workspace/fish-factory')
REF = ROOT + '/refs/fish/'
OUTD = '/home/hatch/workspace/fish-factory/foureyes-work'
os.makedirs(OUTD + '/crops', exist_ok=True)

cfg = json.load(open(OUTD + '/species-cfg.json'))
ledger = {e['game_id']: e for e in json.load(open(ROOT + '/ledger.json'))}
remake = json.load(open(ROOT + '/remake-20261210.json'))
keep_old = set()
if isinstance(remake, dict):
    for k, v in remake.items():
        if isinstance(v, dict) and v.get('decision') == 'keep_old':
            keep_old.add(k)
        if isinstance(v, dict):
            for kk, vv in v.items():
                if isinstance(vv, dict) and vv.get('decision') == 'keep_old':
                    keep_old.add(kk)

glbs = sorted(f[:-4] for f in os.listdir(ROOT + '/public/fish/v2')
              if f.endswith('.glb') and not f.endswith('_lo.glb') and not f.endswith('_lo2.glb'))

def box_blur(a, r):
    k = 2 * r + 1
    a = np.pad(a, r, mode='edge')
    c = a.cumsum(0).cumsum(1)
    c = np.pad(c, ((1, 0), (1, 0)), mode='constant')
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)

results = {}
for sid in glbs:
    c = cfg.get(sid, {})
    img_id = c.get('photo_from') or sid
    p = REF + img_id + '.png'
    if not os.path.exists(p):
        results[sid] = dict(skip='no src image')
        continue
    im = np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255.0
    H, W, _ = im.shape
    corners = np.concatenate([im[:40, :40].reshape(-1, 3), im[:40, -40:].reshape(-1, 3),
                              im[-40:, :40].reshape(-1, 3), im[-40:, -40:].reshape(-1, 3)])
    bg = corners.mean(0)
    sil = np.linalg.norm(im - bg, axis=-1) > 0.16
    ys, xs = np.where(sil)
    if len(xs) < 1000:
        results[sid] = dict(skip='silhouette too small')
        continue
    XF, XB = int(xs.min()), int(xs.max())
    L = XB - XF
    # per-column top/bottom
    cols = np.arange(W)
    top = np.full(W, H); bot = np.zeros(W)
    for x in range(XF, XB + 1):
        col = np.where(sil[:, x])[0]
        if len(col):
            top[x] = col.min(); bot[x] = col.max()
    lum = box_blur(im @ np.array([0.3, 0.59, 0.11], np.float32), 3)
    # head band region (mimics fishgen._eyes)
    x1 = XF + 0.2 * L
    region = np.zeros((H, W), bool)
    for x in range(XF, int(x1) + 1):
        d = bot[x] - top[x]
        if d > 0:
            region[int(top[x] + 0.18 * d):int(top[x] + 0.55 * d), x] = True
    region &= sil
    cand = np.where(region, lum, 9.0)
    pk = int(np.argmin(cand)); pey, pex = divmod(pk, W)
    depth_eye = bot[pex] - top[pex]
    d_eye = 0.22 * depth_eye
    dark = (lum < 0.10) & sil
    lab, n = ndimage.label(dark)
    objs = ndimage.find_objects(lab)
    pupil_lab = lab[pey, pex]
    scale = (W / 1920.0) ** 2
    cands, head_extra = [], []
    for i, sl in enumerate(objs):
        if sl is None: continue
        m = lab[sl] == i + 1
        area = int(m.sum())
        if area < 250 * scale: continue
        yh, xh = sl
        bw, bh = xh.stop - xh.start, yh.stop - yh.start
        eq = 2 * np.sqrt(area / np.pi)
        fill = area / (bw * bh)
        aspect = bw / max(bh, 1)
        cy, cx = ndimage.center_of_mass(dark, lab, i + 1)
        frac = (cx - XF) / L
        rec = dict(area=area, eq_diam=round(float(eq), 1), frac=round(float(frac), 3),
                   cx=int(cx), cy=int(cy), bw=int(bw), bh=int(bh),
                   fill=round(float(fill), 2), aspect=round(float(aspect), 2),
                   eq_over_eye=round(float(eq / d_eye), 2) if d_eye > 0 else None)
        if frac > 0.30:
            if 0.02 <= eq / L <= 0.14 and 0.5 <= aspect <= 2.0 and fill >= 0.5:
                cands.append(rec)
        else:
            if (i + 1) != pupil_lab and eq / L >= 0.028 and fill >= 0.45 and 0.4 <= aspect <= 2.4:
                head_extra.append(rec)
    results[sid] = dict(flat=bool(c.get('flat')), eye_fill=bool(c.get('eye_fill')),
                        pupil=[int(pex), int(pey)], d_eye=round(float(d_eye), 1), L=int(L),
                        cands=cands, head_extra=head_extra,
                        status=ledger.get(sid, {}).get('status'), keep_old=sid in keep_old)
    if cands:
        # save a crop around each candidate for visual triage
        img = Image.open(p).convert('RGB')
        for j, r in enumerate(cands):
            m = int(2.2 * r['eq_diam'])
            box = (max(0, r['cx'] - m), max(0, r['cy'] - m), min(W, r['cx'] + m), min(H, r['cy'] + m))
            img.crop(box).save(f"{OUTD}/crops/{sid}_{j}.png")

json.dump(results, open(OUTD + '/survey.json', 'w'), ensure_ascii=False, indent=1)
nc = {s: r for s, r in results.items() if r.get('cands')}
nh = {s: r for s, r in results.items() if r.get('head_extra')}
print('species surveyed:', len(results))
print('with body ocellus candidates:', len(nc))
for s, r in nc.items():
    print(' ', s, [(c['frac'], c['eq_diam'], c['eq_over_eye']) for c in r['cands']], 'flat' if r['flat'] else '')
print('with head extra blobs:', len(nh))
for s, r in nh.items():
    print(' ', s, [(c['frac'], c['eq_diam'], c['eq_over_eye']) for c in r['head_extra']])
