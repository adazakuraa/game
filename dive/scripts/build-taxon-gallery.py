#!/usr/bin/env python3
"""
分類順の魚の写真一覧（真横のみ）のページを作る。docs/photo-taxon/README.md 参照。
Usage（dive/ で）:
  python3 scripts/build-taxon-gallery.py --species=<dump-species.mts の出力 JSON> --out=<出力先> \
      --new=<撮り直しの写真のフォルダ> [--new=...] [--old=docs/photo-audit/photos] [--redo-ids=<id,id,... のファイル>]
  --old   既存の写真（<id>-side.jpg）。--new にある id はそちらを使う（<id>-side.jpg）。
  --new に無い id が --old にも無ければ、その旨を表示して終了コード 1。
出力: <out>/index.html（静的な HTML。JS は絞り込み・検索・拡大だけ）と <out>/sheet<N>.jpg（20 枚ずつ詰めたシート）。
"""
import argparse, html, json, os, shutil, sys, importlib.util
from PIL import Image
COLS, ROWS, CW, CH = 4, 5, 640, 480  # 1 枚のシートに 4×5=20 枚（元の大きさのまま）

HERE = os.path.dirname(os.path.abspath(__file__))
TAXDIR = os.path.join(HERE, '..', 'docs', 'photo-taxon')

def bgstyle(r):
    k, c, rw = r['pos']
    return 'background-image:url(sheet%d.jpg);background-size:%d%% %d%%;background-position:%.4f%% %.4f%%' % (k, COLS * 100, ROWS * 100, c / (COLS - 1) * 100, rw / (ROWS - 1) * 100)

def memo(key, label):
    return '<details class="memo" data-k="%s" data-l="%s"><summary>メモ</summary><textarea rows="2" placeholder="この分類についてのメモ（追加したい魚・備考など）"></textarea></details>' % (html.escape(key), html.escape(label))

def load_taxon():
    spec = importlib.util.spec_from_file_location('taxonomy', os.path.join(TAXDIR, 'taxonomy.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--species', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--new', action='append', default=[]); ap.add_argument('--old', default=os.path.join(HERE, '..', 'docs', 'photo-audit', 'photos'))
    ap.add_argument('--proc-ids', default='', help='写真風モデルを持たない種（手続き生成）の id をカンマ区切りで')
    a = ap.parse_args()
    T = load_taxon()
    genfam = json.load(open(os.path.join(TAXDIR, 'genus-family.json')))
    sp = json.load(open(a.species))
    proc_ids = set(filter(None, a.proc_ids.split(',')))
    fish = [s for s in sp if s['kind'] in ('fish', 'ray', 'gardenEel') and not (s['cet'] or s['pin'])]
    fish = [s for s in fish if genfam[s['sci'].split()[0]][2] not in T.EXCLUDE_FAMILY]
    fam_pos = {}
    for oi, (grp, order, fams) in enumerate(T.TAXON):
        for fi, (fl, fj) in enumerate(fams): fam_pos[fl] = (oi, fi)
    os.makedirs(a.out, exist_ok=True)
    new_files = {}
    for d in a.new:
        for f in os.listdir(d if not os.path.isdir(os.path.join(d, 'photos')) else os.path.join(d, 'photos')):
            if f.endswith('-side.jpg'):
                new_files[f[:-9]] = os.path.join(d if not os.path.isdir(os.path.join(d, 'photos')) else os.path.join(d, 'photos'), f)
    rows, missing = [], []
    for s in fish:
        g = s['sci'].split()[0]; fl = genfam[g][2]
        oi, fi = fam_pos[fl]
        src = new_files.get(s['id']); fresh = bool(src)
        if not src:
            src = os.path.join(a.old, s['id'] + '-side.jpg')
            if not os.path.exists(src): missing.append(s['id']); continue
        rows.append(dict(s=s, oi=oi, fi=fi, fam=fl, fresh=fresh, proc=s['id'] in proc_ids, src=src))
    if missing: print('写真なし:', missing); 
    rows.sort(key=lambda r: (r['oi'], r['fi'], r['s']['sci'].split()[0], r['s']['sci'], r['s']['id']))
    esc = html.escape
    # 表示順に 20 枚ずつシートへ詰める（近くの種が同じシートに入るので、読み込みが少なくて済む）
    per = COLS * ROWS
    for k in range(0, len(rows), per):
        sheet = Image.new('RGB', (COLS * CW, ROWS * CH), (11, 20, 28))
        for j, r in enumerate(rows[k:k + per]):
            im = Image.open(r['src']).convert('RGB')
            if im.size != (CW, CH): im = im.resize((CW, CH))
            sheet.paste(im, ((j % COLS) * CW, (j // COLS) * CH))
            r['pos'] = (k // per, j % COLS, j // COLS)
        sheet.save(os.path.join(a.out, 'sheet%d.jpg' % (k // per)), quality=80)
    parts, nav = [], []
    cur_o, cur_f = None, None
    counts_o = {}
    for r in rows: counts_o[r['oi']] = counts_o.get(r['oi'], 0) + 1
    for r in rows:
        grp, order, fams = T.TAXON[r['oi']]
        if r['oi'] != cur_o:
            if cur_f is not None: parts.append('</div></section>')
            if cur_o is not None: parts.append('</section>')
            cur_o, cur_f = r['oi'], None
            oid = 'o%d' % r['oi']
            nav.append('<a href="#%s">%s<small>%d</small></a>' % (oid, esc(order), counts_o[r['oi']]))
            parts.append('<section class="ord" id="%s"><h2><span class="grp">%s</span>%s<small>%d 種</small></h2>%s' % (oid, esc(grp), esc(order), counts_o[r['oi']], memo(oid, order)))
        if r['fi'] != cur_f:
            if cur_f is not None: parts.append('</div></section>')
            cur_f = r['fi']
            fj = fams[r['fi']][1]
            nfam = sum(1 for x in rows if x['oi'] == r['oi'] and x['fi'] == r['fi'])
            parts.append('<section class="fam"><h3>%s <i>%s</i><small>%d 種</small></h3>%s<div class="grid">' % (esc(fj), esc(r['fam']), nfam, memo('f%d-%d' % (r['oi'], r['fi']), order + ' > ' + fj)))
        s = r['s']
        badges = ''
        if r['proc']: badges += '<b class="bd proc">手続き生成</b>'
        if r['fresh'] and not r['proc']: badges += '<b class="bd new">撮り直し</b>'
        parts.append(
            '<figure class="c%s%s" data-q="%s" data-id="%s" data-n="%s" data-bg="%s"><div class="im"><div class="ph" role="img" aria-label="%s" style="%s"></div>%s</div>'
            '<figcaption><span class="nm">%s</span><span class="sc">%s</span><span class="jb"><button type="button" data-v="keep">残す</button><button type="button" data-v="hold">保留</button><button type="button" data-v="del">削除</button></span></figcaption></figure>' % (
                ' fresh' if r['fresh'] else '', ' proc' if r['proc'] else '',
                esc((s['name'] + ' ' + s['id'] + ' ' + s['sci']).lower()), esc(s['id']), esc(s['name']), esc(bgstyle(r)), esc(s['name']), esc(bgstyle(r)), badges, esc(s['name']), esc(s['sci'])))
    if cur_f is not None: parts.append('</div></section>')
    if cur_o is not None: parts.append('</section>')
    n_fresh = sum(1 for r in rows if r['fresh'] and not r['proc']); n_proc = sum(1 for r in rows if r['proc'])
    page = TEMPLATE.replace('%%NAV%%', ''.join(nav)).replace('%%BODY%%', '\n'.join(parts)) \
        .replace('%%TOTAL%%', str(len(rows))).replace('%%FRESH%%', str(n_fresh)).replace('%%PROC%%', str(n_proc)) \
        .replace('%%ORDERS%%', str(len(nav)))
    open(os.path.join(a.out, 'index.html'), 'w', encoding='utf-8').write(page)
    print('魚 %d 種（撮り直し %d・手続き生成 %d）、目 %d' % (len(rows), n_fresh, n_proc, len(nav)))
    sys.exit(1 if missing else 0)

TEMPLATE = r'''<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BLUE DEPTHS 魚の写真 分類順（真横）</title>
<meta name="claude:search" content="ダイビングゲーム BLUE DEPTHS に実装されている魚 %%TOTAL%% 種の真横の写真を、目・科・属の分類順に並べた図鑑風の一覧。目ごとのジャンプ、名前・学名・id の検索、撮り直した写真だけの絞り込み、タップで拡大ができ、種ごとに「残す・保留・削除」を付けて絞り込み、分類ごとにメモを書き、全体をテキストでコピーできる。">
<style>
:root{--bg:#0e1a24;--card:#17283a;--line:#2a4058;--tx:#e8f1f8;--sub:#92a8bc;--acc:#4aa8e0;--new:#f2c879}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.5 -apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
header{position:sticky;top:0;z-index:5;background:#0b141cf2;border-bottom:1px solid var(--line);padding:8px 12px 6px}
h1{font-size:15px;margin:0;color:var(--sub);font-weight:600}
h1 b{color:var(--tx)}
.row{display:flex;gap:6px;margin-top:6px;align-items:center}
input[type=search]{flex:1;min-width:0;font:inherit;font-size:16px;color:var(--tx);background:#12212f;border:1px solid var(--line);border-radius:8px;padding:6px 10px}
.chips button{font:inherit;font-size:13px;color:var(--tx);background:#1d3248;border:1px solid var(--line);border-radius:18px;padding:5px 10px;min-height:34px;white-space:nowrap}
.chips button[aria-pressed=true]{background:var(--acc);color:#04111c;border-color:var(--acc);font-weight:700}
.chips{display:flex;gap:4px}
nav{display:flex;gap:6px;overflow-x:auto;padding:6px 0 2px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
header{padding-bottom:4px}
nav a{flex:none;color:var(--tx);text-decoration:none;font-size:13px;background:#162637;border:1px solid var(--line);border-radius:14px;padding:3px 10px;white-space:nowrap}
nav a small{color:var(--sub);margin-left:4px}
main{max-width:1200px;margin:0 auto;padding:6px 10px 70px}
.ord{padding-top:10px;scroll-margin-top:200px}
.ord>h2{font-size:21px;margin:14px 0 2px;padding:6px 0 4px;border-bottom:2px solid var(--acc);display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.ord>h2 .grp{font-size:11px;color:#04111c;background:var(--sub);border-radius:8px;padding:0 7px;font-weight:600}
.ord>h2 small,.fam>h3 small{font-size:12px;color:var(--sub);font-weight:400;margin-left:auto}
.fam>h3{font-size:16px;margin:12px 0 6px;color:#cfe3f3;display:flex;gap:8px;align-items:baseline;border-left:4px solid var(--line);padding-left:8px}
.fam>h3 i{font-size:12px;color:var(--sub);font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
@media(min-width:700px){.grid{grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}}
.c{margin:0;background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden;cursor:zoom-in;content-visibility:auto;contain-intrinsic-size:auto 200px}
.c .im{position:relative}
.ph{width:100%;aspect-ratio:4/3;background-color:#0b141c;background-repeat:no-repeat}
figcaption{padding:4px 8px 6px;line-height:1.3}
.nm{display:block;font-weight:700;font-size:14px}
.sc{display:block;font-size:11px;color:var(--sub);font-style:italic;word-break:break-all}
.bd{position:absolute;left:4px;top:4px;font-size:11px;font-weight:700;border-radius:4px;padding:0 6px;color:#1d1300;background:var(--new)}
.bd.proc{background:#e5a0f0;color:#210a28}
.jb{display:flex;gap:4px;margin-top:5px}
.jb button{flex:1;font:inherit;font-size:13px;font-weight:700;color:var(--tx);background:#1d3248;border:1px solid var(--line);border-radius:8px;min-height:36px;padding:0}
.c[data-s=keep]{border-color:#3fb68b;box-shadow:0 0 0 1px #3fb68b inset}.c[data-s=hold]{border-color:#e0b04a;box-shadow:0 0 0 1px #e0b04a inset}.c[data-s=del]{border-color:#e5624f;box-shadow:0 0 0 1px #e5624f inset;opacity:.75}
.c[data-s=keep] .jb [data-v=keep]{background:#3fb68b;color:#03150e;border-color:#3fb68b}
.c[data-s=hold] .jb [data-v=hold]{background:#e0b04a;color:#201500;border-color:#e0b04a}
.c[data-s=del] .jb [data-v=del]{background:#e5624f;color:#1d0501;border-color:#e5624f}
#ex textarea{width:100%;min-height:50vh;font:inherit;font-size:14px;color:var(--tx);background:#10202e;border:1px solid var(--line);border-radius:8px;padding:8px}
.ord>h2{cursor:pointer;-webkit-user-select:none;user-select:none}
.ord>h2::before{content:'▼';font-size:12px;color:var(--sub);width:14px}
.ord.closed>h2::before{content:'▶'}
.ord.closed>:not(h2){display:none}
.fam.multi>h3{cursor:pointer;-webkit-user-select:none;user-select:none}
.fam.multi>h3::before{content:'▼';font-size:11px;color:var(--sub);width:12px;flex:none}
.fam.multi.closed>h3::before{content:'▶'}
.fam.closed>:not(h3){display:none}
.memo{margin:4px 0 8px}
.memo summary{font-size:13px;color:var(--sub);cursor:pointer;padding:4px 0}
.memo.has summary{color:var(--new);font-weight:700}
.memo.has summary::after{content:' ✎'}
.memo textarea{width:100%;font:inherit;font-size:16px;color:var(--tx);background:#10202e;border:1px solid var(--line);border-radius:8px;padding:6px 8px;resize:vertical}
#ex textarea{min-height:40vh}#ex .bk{margin-top:10px;font-size:12px;color:var(--sub)}#ex .bk textarea{min-height:60px;font-size:12px}
.empty{text-align:center;color:var(--sub);padding:40px 0}
dialog{width:min(96vw,720px);background:#0b141c;color:var(--tx);border:1px solid var(--line);border-radius:12px;padding:10px}
dialog::backdrop{background:#000c}
dialog .ph{border-radius:6px}
dialog .t{font-size:18px;font-weight:700;margin:2px 0 6px}
dialog .t small{font-size:12px;color:var(--sub);font-weight:400;margin-left:8px}
dialog button{font:inherit;color:var(--tx);background:#1d3248;border:1px solid var(--line);border-radius:10px;padding:8px 16px;margin-top:8px;min-height:42px}
.hide{display:none!important}
</style>
</head>
<body>
<header>
  <h1><b>魚の写真 分類順（真横）</b>　<span id="cnt">%%TOTAL%% 種</span></h1>
  <div class="row"><input type="search" id="q" placeholder="和名・学名・id で検索" autocomplete="off"></div>
  <div class="row chips" id="flt">
    <button data-f="all" aria-pressed="true">すべて</button>
    <button data-f="fresh" aria-pressed="false">撮り直し %%FRESH%%</button>
    <button data-f="proc" aria-pressed="false">手続き生成 %%PROC%%</button>
  </div>
  <div class="row chips" id="flt2">
    <button data-f="none" aria-pressed="false">未選択 <span></span></button>
    <button data-f="keep" aria-pressed="false">残す <span></span></button>
    <button data-f="hold" aria-pressed="false">保留 <span></span></button>
    <button data-f="del" aria-pressed="false">削除 <span></span></button>
    <button id="bx" type="button">まとめてコピー</button>
    <button id="oc" type="button">目を全部畳む</button>
  </div>
  <nav id="nav">%%NAV%%</nav>
</header>
<main id="main">
%%BODY%%
<div class="empty hide" id="empty">該当する種はありません</div>
</main>
<dialog id="ex"><div class="t">まとめ（Muse・Claude に渡す用）</div><textarea id="et" readonly></textarea><button id="ec" type="button">コピー</button> <button id="ex2" type="button">閉じる</button><div class="bk">バックアップ（端末を替えるとき用。貼り付けて「復元」）<textarea id="bt"></textarea><button id="br" type="button">復元</button></div></dialog>
<dialog id="dlg"><div class="t" id="dt"></div><div class="ph" id="di" role="img"></div><button id="dc" type="button">閉じる</button></dialog>
<script>
(function(){
  var $=function(i){return document.getElementById(i)},f='all',q='',KEY='blue-depths-taxon-keep-v1',S={};
  try{S=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){S={}}
  function sv(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
  var cards=[].slice.call(document.querySelectorAll('.c')),fams=[].slice.call(document.querySelectorAll('.fam')),ords=[].slice.call(document.querySelectorAll('.ord'));
  function apply(){
    var n=0;
    cards.forEach(function(c){
      var st=S[c.dataset.id]||'';c.dataset.s=st;
      var ok=(f==='all'||f===st||(f==='none'&&!st)||(f==='fresh'&&c.classList.contains('fresh')&&!c.classList.contains('proc'))||(f==='proc'&&c.classList.contains('proc')))&&(!q||c.dataset.q.indexOf(q)>=0);
      c.classList.toggle('hide',!ok);if(ok)n++;
    });
    fams.forEach(function(s){s.classList.toggle('hide',!s.querySelector('.c:not(.hide)'))});
    ords.forEach(function(s){s.classList.toggle('hide',!s.querySelector('.c:not(.hide)'))});
    var cn={none:0,keep:0,hold:0,del:0};cards.forEach(function(c){cn[S[c.dataset.id]||'none']++});
    [].forEach.call($('flt2').querySelectorAll('button[data-f]'),function(b){b.lastElementChild.textContent=cn[b.dataset.f]});
    $('cnt').textContent=n+' 種';$('empty').classList.toggle('hide',n>0);
    document.querySelectorAll('#nav a').forEach(function(a){var t=document.querySelector(a.getAttribute('href'));a.classList.toggle('hide',!t||t.classList.contains('hide'))});
  }
  function pick(e){var b=e.target.closest('button[data-f]');if(!b)return;f=b.dataset.f;
    [].forEach.call(document.querySelectorAll('#flt button,#flt2 button[data-f]'),function(x){x.setAttribute('aria-pressed',x===b)});apply();window.scrollTo(0,0)}
  $('flt').addEventListener('click',pick);$('flt2').addEventListener('click',pick);
  var MK='blue-depths-taxon-memo-v1',M={};
  try{M=JSON.parse(localStorage.getItem(MK))||{}}catch(e){M={}}
  var memos=[].slice.call(document.querySelectorAll('details.memo'));
  function smm(){try{localStorage.setItem(MK,JSON.stringify(M))}catch(e){}}
  function pm(d){var v=M[d.dataset.k]||'';d.querySelector('textarea').value=v;d.classList.toggle('has',!!v.trim());if(v.trim())d.open=true}
  memos.forEach(function(d){pm(d);d.querySelector('textarea').addEventListener('input',function(){var v=this.value;if(v.trim())M[d.dataset.k]=v;else delete M[d.dataset.k];d.classList.toggle('has',!!v.trim());smm()})});
  function summary(){
    var L={keep:[],hold:[],del:[]};cards.forEach(function(c){var v=S[c.dataset.id];if(v)L[v].push(c.dataset.n+' ('+c.dataset.id+')')});
    var none=cards.length-L.keep.length-L.hold.length-L.del.length;
    var t='【BLUE DEPTHS 魚の写真 分類順 チェック結果】\n全 '+cards.length+' 種：残す '+L.keep.length+'／保留 '+L.hold.length+'／削除 '+L.del.length+'／未選択 '+none+'\n';
    t+='\n■ 削除 '+L.del.length+'\n'+(L.del.join('\n')||'（なし）');
    t+='\n\n■ 保留 '+L.hold.length+'\n'+(L.hold.join('\n')||'（なし）');
    t+='\n\n■ 残す '+L.keep.length+'\n'+(L.keep.join('\n')||'（なし）');
    var mm=memos.filter(function(d){return (M[d.dataset.k]||'').trim()});
    t+='\n\n■ メモ（分類ごと） '+mm.length+' 件\n';
    t+=mm.length?mm.map(function(d){return '- '+d.dataset.l+'：'+M[d.dataset.k].trim().replace(/\n+/g,' / ')}).join('\n'):'（なし）';
    return t}
  $('bx').addEventListener('click',function(){$('et').value=summary();$('bt').value=JSON.stringify({s:S,m:M});$('ex').showModal()});
  $('br').addEventListener('click',function(){try{var o=JSON.parse($('bt').value);if(!o||typeof o.s!=='object'||typeof o.m!=='object')throw 0;S=o.s;M=o.m;sv();smm();memos.forEach(pm);apply();$('et').value=summary()}catch(e){$('bt').value='JSON の形式が正しくありません'}});
  $('ec').addEventListener('click',function(){var t=$('et');t.select();try{navigator.clipboard.writeText(t.value)}catch(e){try{document.execCommand('copy')}catch(e2){}}});
  $('ex2').addEventListener('click',function(){$('ex').close()});
  var tm;$('q').addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(function(){q=$('q').value.trim().toLowerCase();apply()},150)});
  $('main').addEventListener('click',function(e){var c=e.target.closest('.c');if(!c)return;
    var jb=e.target.closest('.jb button');
    if(jb){var id=c.dataset.id,v=jb.dataset.v;if(S[id]===v)delete S[id];else S[id]=v;sv();
      if(f==='all'||f==='fresh'||f==='proc'){c.dataset.s=S[id]||'';var cn={none:0,keep:0,hold:0,del:0};cards.forEach(function(x){cn[S[x.dataset.id]||'none']++});[].forEach.call($('flt2').querySelectorAll('button[data-f]'),function(b){b.lastElementChild.textContent=cn[b.dataset.f]})}else apply();return}
    $('dt').textContent=c.dataset.n;var s=document.createElement('small');s.textContent=c.dataset.id+'　'+c.querySelector('.sc').textContent;$('dt').appendChild(s);
    $('di').style.cssText=c.dataset.bg;$('di').setAttribute('aria-label',c.dataset.n);$('dlg').showModal()});
  $('dc').addEventListener('click',function(){$('dlg').close()});
  $('dlg').addEventListener('click',function(e){if(e.target===this)this.close()});
  var FK='blue-depths-taxon-fold-v1',F={};
  try{F=JSON.parse(localStorage.getItem(FK))||{}}catch(e){F={}}
  function fsave(){try{localStorage.setItem(FK,JSON.stringify(F))}catch(e){}}
  function fkey(el){return el.classList.contains('ord')?el.id:el.querySelector('details.memo').dataset.k}
  function fset(el,c){el.classList.toggle('closed',c);if(c)F[fkey(el)]=1;else delete F[fkey(el)]}
  function ocLabel(){var all=ords.every(function(o){return o.classList.contains('closed')});$('oc').textContent=all?'目を全部開く':'目を全部畳む';$('oc').dataset.c=all?'1':''}
  $('oc').addEventListener('click',function(){var c=!$('oc').dataset.c;ords.forEach(function(o){fset(o,c)});fsave();ocLabel()});
  ords.forEach(function(o){var fs=o.querySelectorAll('.fam');if(fs.length>1)[].forEach.call(fs,function(f){f.classList.add('multi');f.querySelector('h3').addEventListener('click',function(){fset(f,!f.classList.contains('closed'));fsave()})})});
  ords.forEach(function(o){o.querySelector('h2').addEventListener('click',function(){fset(o,!o.classList.contains('closed'));fsave();ocLabel()})});
  ords.forEach(function(o){if(F[o.id])o.classList.add('closed');o.querySelectorAll('.fam.multi').forEach(function(f){if(F[fkey(f)])f.classList.add('closed')})});ocLabel();
  document.querySelectorAll('#nav a').forEach(function(a){a.addEventListener('click',function(){var t=document.querySelector(a.getAttribute('href'));if(t){fset(t,false);fsave();ocLabel()}})});
  apply();
})();
</script>
</body>
</html>
'''
main()
