"""Light real-time fish from two side photos.
(Species are listed in SPECIES.
 Run it through build.py, which stands in for a missing <id>_nofins.png.)
blender -b --factory-startup -P fishgen.py -- <species id> [<species id> ...]

Inputs per species (refs/fish/):  <id>.png         side view, fins spread, flat dark backdrop, head LEFT
                                  <id>_nofins.png  the same photo with every fin removed (Codex edit)
- body outline   = mask of the fins-removed photo; loft of 56 stations x 40 ring vertices, no subdivision
- median fins    = (fish mask - body mask) components -> flat sheets in the mid plane, empty cells culled;
                   their shape comes from the photo's alpha
- pectoral fin   = where the two photos differ inside the body -> a sheet on each flank, hinged at its base
- eyes           = darkest blob in the head -> low-poly sphere textured with the photographed eye
- one 1024x640 WebP atlas (body skin 400 rows on top, fins packed in the 240 rows below)
- per-vertex _FIN (part, weight, 0) / _PIV (hinge) + node extras 'swim' for the viewer's vertex shader
Writes public/fish/v2/<id>.glb and prints stats as JSON."""
import bpy
import bmesh
import json
import math
import os
import sys
from collections import deque
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")).replace("\\", "/") + "/"
REF = ROOT + "refs/fish/"
OUT = ROOT + "public/fish/v2/"  # 2026-11-27：新しく作る glb の置き場所。正式版の水槽が読む public/fish/ の glb は上書きしない（MANUAL.md の「置き場所」）
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)), "logs"), exist_ok=True)
AW, AH, FIN_ROWS = 1024, 640, 240
# far LOD: coarse body loft, coarse fin sheets, tiny eyes. FISH_LOD=1 -> _lo, 2 -> _lo2 (lighter), 3 -> _lo3 (lightest; trial)
LOD_LEVEL = int(os.environ.get("FISH_LOD") or 0)
LOD = LOD_LEVEL >= 1
# level: (body stations, body rings, fin cells along the body, eye u, eye v)
LOD_PARAMS = {0: (56, 40, 22, 12, 8), 1: (20, 14, 9, 6, 4), 2: (13, 10, 6, 5, 3), 3: (9, 8, 4, 4, 3)}[LOD_LEVEL]
LOD_SUFFIX = {0: "", 1: "_lo", 2: "_lo2", 3: "_lo3"}[LOD_LEVEL]
BODY_V0 = FIN_ROWS / AH
# ひれの四角どうし・アトラスの縁・体の所との間。狭いと、遠くで使う小さな mipmap で隣のひれの縁がにじみ、板の端に縦の線が出る
PAD = 16

# 新しい魚の決まり（scripts/fishgen/MANUAL.md。2026-11-26 ノドグロで決めた。手本の魚はノドグロ）。新しい魚の行には必ず **NEW_FISH を付ける。
# どれも、付けていない今の写真の魚（アジ・メバルなど）は変えない。1 つずつの理由は MANUAL.md の「ノドグロで起きた失敗」：
#   atlas=2           テクスチャ 2048×1280（1024×640 ではひれを半分に縮めて詰め、粗く見えた）
#   pect_img="auto"   胸びれの色を、胸びれだけの写真 refs/fish/<id>_pect.png から（横の写真の胸びれは膜の下のウロコが写る。無ければ使わない）
#   clean_fin_base    ひれと体の間のすき間を埋めた所を、背景の灰色でなくまわりの色で
#   body_clip         （魚ごと）体の形を元の写真の魚の形から何画素はみ出してよいか（ふつう 3。ディスカスは腹びれとしりびれの間のお腹が欠けないように大きく）
#   belly_clip        （魚ごと。tight_body の魚）お腹の側は元の写真の魚の形で切る（腹びれとしりびれの間の背景がお腹の縁に帯で貼られた。フエヤッコダイ）
#   fit_trim=d        （魚ごと。tight_body の魚）当てはめた輪郭がひれを消した写真の背中より外へ出た所（背景との差 d 未満で外とつながる所）を外す（背中の黒いしみ。フエヤッコダイ。イシダイ 2026-12-02：やわらかい背びれの下の背中が、消した背びれの所の背景まで体に入り、背中に明るい灰色の帯。尾の付け根の上下の背景も入らないよう tail_lim=0.002）
#   fin_wrap          （魚ごと）背びれ・尾びれ・しりびれが 1 枚につながる魚（ウナギ・アナゴ）。背びれ・しりびれを尾の付け根の手前で止めない
#   box・box_end      （魚ごと）箱の体：口先から box_end までの断面を角の丸い四角（超楕円の指数 box。ハコフグ 4）に
#   ray               （魚ごと）エイ：flat と一緒に。glb に円盤の半幅（rayHalf）を書き、サイトが円盤の縁を波打たせる
#   flat_eyes         （魚ごと）平たい魚の 2 つの目を写真の画素 [(x, y, r), …] で決める（アカエイ 2026-12-02：暗い所を探すと目の後ろの噴水孔を目にした）
#   fin_reach         （魚ごと）pelvic_reach を体に付いたひれにも（列ごとに上の端とお腹の縁の間が胸びれだけなら埋める。ミノカサゴのしりびれの前の穴 2026-12-03）
#   pelvic_reach      （魚ごと）付け根が胸びれの下に隠れた腹びれを、体のお腹の縁まで伸ばす（アイナメ 2026-12-02：腹びれが体から浮いた）
#   fin_close  （魚ごと。画素）膜が背景の灰色に近くひれの形が抜ける魚で、ひれの形を体の縁ごと閉じる（マダラ 2026-12-02 ひれの穴・付け根の四角い切れ込み）
#   fin_loose_box（魚ごと。画像の画素 [x0, y0, x1, y1]）loose_mask のゆるい判定（背景との差 4.5/255 超）をこの箱の中だけ魚の形に足す。
#              loose_mask 全体では背景の明るさのむらまで拾う魚で、背景に近い色の大きなひれ（バショウカジキの帆 2026-12-15）だけを復元する
#   caudal_cut（魚ごと。画像の画素 [x, y] の折れ線）尾びれが尾の先を上下から包む魚で、背びれ・しりびれと尾びれを分ける線（ポリプテルス 2026-12-03）
#   fin_edge_cols     （魚ごと。画素）背びれ・しりびれの外の縁を列ごとの高さをならした線で切る（長く低いひれの縁の段々。ニホンウナギ）
#   head_wide         （魚ごと。dict(k=, end=)）頭の幅を k 倍に（口先から体長の end の割合まで。上下に平たく横に広い頭。ナマズ 2026-12-03）
#   pect_own          （魚ごと。dict(y=, angle=, scale=, dx=, src_base=)）胸びれの形を胸びれだけの画像から取り、体の高さの y の割合の所に付け直す（横の画像の胸びれが垂れていた。ニホンウナギ 2026-12-03）
#   fin_src_col       （魚ごと。solid_fins の魚）縦のひれの色を背景を引かずに画像のまま（付け根を横切る暗い帯がさびた点になった。エンゼルフィッシュ 2026-12-03）
#   fin_rim_trim（魚ごと。画素）ひれの外の縁の白いふちを削る（ウツボ 2026-12-02 尾の先が白い）
#   fin_band_trim（魚ごと。画素）体の輪郭からのはみ出しが この値未満の列では、輪郭の外の帯だけを縦のひれの形から落とす
#              （背の暗い縁が背びれとつながった細い帯が残り、板が頭の後ろで段になった。イトウ 2026-12-20）
#   anal_full  （魚ごと）anal_cut で分けたしりびれの後ろの端を fin_side で止めない（出目金 2026-12-03）
#   tail_grad  （魚ごと。True）尾への厚みの漸減：厚みプロファイルの包絡線で、尾端の厚みが 0 へ潰れず
#              尾へなだらかに細くなる（最後の 5% で 20% まで絞る）。サンプル50種第2版の基準（2026-12-12）。
#              元はラッパー（build-rollout*.py 等）の実行時パッチだったものを 2026-12-14 に本体 HW へ統合
#   fin_sep    （魚ごと。"dorsal"・"anal"・"dorsal+anal" またはリスト）目立つ縦のひれを部位 1 から独立させる
#              （背びれ＝部位 2、しりびれ＝部位 3）。付け根 0 → 先端 1 の重みと、頂点ごとの付け根の軸（_PIV）を
#              持たせ、サイトが体の前後軸まわりに横へ揺らせるようにする（fin-parts-spec.md。2026-12-12）
#   fin_taper  （魚ごと。体長の割合）背びれ・しりびれの前の端を低い所からなめらかに高くする（マアナゴ 2026-12-02 ひれの端がぶつ切り）
#   long_body         （魚ごと）体に沿った輪・ひれの格子を何倍に増やすか（ウナギの仲間 2.5。体のうねりが折れ線にならない）
#   tri_k             （魚ごと。dict(st=, ring=, subdiv=, fin=)。値は LOD ごとの (hi, lo) タプルでもよい）三角形数の上限（hi 6000・lo 900）に収めるため、ロフトとひれの解像度をこの魚だけ落とす（DD-4 2026-12-13。_tri_k 参照）
#   no_pect           （魚ごと）胸びれの無い魚（ウツボ）。胸びれを探さず、胸びれの写真も使わない
#   pect_swallow      （魚ごと）胸びれの輪郭がほとんどを覆うひれの部品は、輪郭の外の残りも捨てる（トビウオの翼の上の縁が背中の板に）
#   fin_rows          （魚ごと）アトラスでひれに使う行（ふつう 240 / 640）。体より大きなひれの魚で増やす（グッピー）
#   fit_trim_x=[x0, x1]（魚ごと）fit_trim で外すのを画像のこの列の間だけに（オトシンクルス：口先の吸盤の上のすき間だけ。全体だと胸びれの付け根の下の陰まで外れて胸びれが垂れた）
#   tail_lim          （魚ごと）尾の付け根の 3D の輪郭を、ひれを消した写真の輪郭から体長のこの割合まで外へ（ふつう 0.01。ホンソメワケベラ）
#   fin_open          （魚ごと）小さいひれ（あぶらびれなど）の部品から r 画素より細い所を切り落とす（あぶらびれが背中に沿う細い帯とつながった。ペンギンテトラ）
#   photo_from        （魚ごと）形は別の魚（この id）の画像から取り、色と模様だけこの魚の画像から（同じ輪郭で描き直した色違い。ニシキアナゴ）
#   snout_round       （魚ごと）口先を、目の前の高さのまま丸いドームで閉じる（値は曲線の指数。2 で楕円、大きいほどずんぐり。チンアナゴ）
#   snout_mid・snout_top（魚ごと。snout_round と一緒に）口先の先端を唇の高さ（上から snout_mid の割合）に置き、上のドームを snout_top 倍長く（チンアナゴ）
#   head_taper        （魚ごと）上から見た口先のすぼまりを、体長の 8% でなく、目の中心の後ろ head_taper × 目の半径までの楕円に（体の長い魚の頭が刃のように薄くなった）
#   sec               （魚ごと）断面の指数 (下, 上)。ふつう (0.45, 0.7)。丸い断面の魚は (0.5, 0.45)（背中に尾根が立たない）
#   crown             （魚ごと）目の上の頭の輪郭を何画素上げるか（目が背中の輪郭に接する写真。左右の目玉が頭の上でつながった）
#   fold_head         （魚ごと）口先から体長のこの割合まで、頭の上の面を横の面から折り返して写真を読む（写真の輪郭の外に出た頭の上が無地になった）
#   pect_solid        （魚ごと）体の外へ出た胸びれの、膜が背景に近くて抜けた穴を埋める（コイ 2026-11-29）
#                     "all" にすると輪郭の縁につながる欠けも埋める（Codex の輪郭の中を全部胸びれに。アカヒレ 2026-12-03）
#   pect_img_solid    （魚ごと）胸びれだけの画像の、背景に近い透明な膜も胸びれに（骨の筋だけ入って筋が波打った。グローライトテトラ 2026-12-03）
#   wrap_uv           （魚ごと）体の絵を、真横からの投影でなく断面の周りの道のりに沿って、写真の体の上の縁から下の縁まで左右それぞれ均等に貼る（筒の体の背中・お腹にも模様。チンアナゴ）
#   eye_seg・eye_cap  （魚ごと）目玉の分け方 (u, v) と、目玉の表を接平面からふくらむ球の一部にする移り幅（頭が細く丸い魚で、斜めから目玉の前が隠れた）
#   eel_fins          （魚ごと）dict(dorsal=, anal=)：背びれ・しりびれを、体の背と腹の輪郭に沿った低い帯として作り直す（始まる所・両端をすぼめる。チンアナゴ）
#   drop_thin         （魚ごと）どこも r 画素より細いひれの部品を捨てる（ひれを消した写真の背中が少し低く、体の皮の細い帯がひれの板になった。エスパエ）
#   crafted_tail      尾びれと体を形でつなぐ（尾の付け根の輪郭は元の画像から、幅だけ 0 へ、面の向き、根元の重なり、同じ画像の画素。ふたを作らない）
#   gill_rim_skin     えらぶたのまわりを黒くしない（縁の後ろの陰を付けない・縁の帯は真横を向けてえらぶたの写真の色。読み込み側）
#   eye_fill          体の絵の目の所を虹彩の模様で（目玉を動かしても体の目がのぞかない）
#   mouth_no_cut      口のまわりを抜かない（抜くと口先の正面に穴が開いた。読み込み側）
#   tight_clip        tight_body の魚で、元の写真の魚の形も列ごとに埋めてから体を切る（暗い背中で背中のすじに段ができた）
#   pect_cone         （魚ごと）胸びれの板を、付け根からの距離ごとに扇が届く所の体のいちばん厚い所より外に（体に沿って曲がった板は、大きな扇を動かすと体にめり込んだ。ミノカサゴ 2026-12-03）
#   pect_attach       胸びれの付け根を体の表面から 0.4mm（小さい魚は体長 × 0.0015）に置く（付け根の真ん中の幅で止めない。体から浮いて見えた）
#   snout_keep        （NEW_FISH に入れない。魚ごと）読み込みで口先の上の体をつぶさない（つぶすと正面に V 字の穴・上あごの先にかたまり）
#   jaw_single        下あごを体の 1 枚だけにする（板を重ねない。組み立ての魚と同じ。読み込み側）
#   mouth_tip_keep    （NEW_FISH には入れない。魚ごと）上あごの先を抜かず、読み込むとき口先の頂点を小さな弧へ寄せて丸める（マアジ）
#   eye_dome=0.4      目玉を、縁が頭の表面のすぐ内側に沿うドームに（前の平たい円盤は側面が黒く見えた。目は形を回さず写真をずらす）
#   eye_back_hide     目玉の裏の半分（頭の中）に印を付け、サイトで描かない（ボラ 2026-11-29：口を開くと向こう側の目玉の裏が口の中に見えた）
NEW_FISH = dict(atlas=2, pect_img="auto", clean_fin_base=True, crafted_tail=True, gill_rim_skin=True, eye_fill=True, mouth_no_cut=True, eye_dome=0.4, fin_side=True, fold_full=True, pect_root_side=True, fin_edge_smooth=True, fin_no_white=True, pack_skyline=True, jaw_single=True, pect_attach=True, tight_clip=True, eye_back_hide=True)

# length (m), half-thickness / half-depth ratio, swim: wavelength (body lengths), tail-beat Hz,
# amplitude scale, envelope A(s) = c0 + c1 s + c2 s^2 (s = 0 snout .. 1 tail)
SPECIES = {
    "isaki":   dict(name="イサキ", length=0.35, width=0.38, swim=dict(lam=0.95, freq=1.8, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # ヒレの穴修正3 2026-12-15: 尾びれ付け根の白い抜け（軽度）。solid_fins+solid_close=5+fin_close=8 で充填
    # 小さいイサキ（28cm まで）：縞のある幼魚の画像から
    "isaki_young": dict(name="イサキ（幼魚）", length=0.25, width=0.48, swim=dict(lam=0.95, freq=1.8, amp=0.75, env=[0.02, -0.08, 0.16])),
    "tachiuo": dict(name="タチウオ", length=1.00, width=0.22, fin_rows=6, swim=dict(lam=0.55, freq=1.1, amp=0.5, env=[0.04, 0.0, 0.04])),
    "suzuki":  dict(name="シーバス", length=0.60, width=0.4, swim=dict(lam=0.95, freq=1.4, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.3, end=0.45)),
    "kamasu":  dict(name="カマス", length=0.35, width=0.85, swim=dict(lam=1.0, freq=2.0, amp=0.7, env=[0.015, -0.07, 0.16])),
    "buri":    dict(name="ブリ", length=0.80, width=0.62, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15])),
    # 2026-11-27 MANUAL.md で作り直し（public/fish/v2/。前の glb は public/fish/aji.glb のまま。前の行は NEW_FISH なし）
    "aji":     dict(name="アジ", length=0.25, width=0.50, **NEW_FISH, mouth_tip_keep=True, swim=dict(lam=1.0, freq=2.4, amp=0.75, env=[0.015, -0.07, 0.16])),
    "saba":    dict(name="サバ", length=0.35, width=0.72, swim=dict(lam=1.0, freq=2.2, amp=0.72, env=[0.01, -0.06, 0.15])),
    "mebaru":  dict(name="メバル", length=0.22, width=0.48, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4), tri_k=dict(ring=(1.0, 0.872), subdiv=(300, 32))),
    # ノドグロ：組み立ての魚（src/fish/specs/nodoguro.ts）の写真をそのまま使い、メバルの作りを写して作り直した（2026-11-26 使う人「古い海水魚とまったく同じ状態に」）
    # atlas=2：テクスチャ 2048×1280（ひれが粗く見えた）。pect_img：胸びれの色を胸びれだけの画像から（横の画像は膜の下のウロコが写る）
    # 新しい魚の手本（MANUAL.md）。新しい魚はこの行を写し、name・length・width・swim をその魚に替える
    # pack_skyline=False：手本のノドグロはテクスチャを前のまま（2026-11-27 下あごを 1 枚にするために作り直したとき。並べ方を変えると絵が変わる）
    "nodoguro": dict(name="ノドグロ", length=0.25, width=0.38, **{**NEW_FISH, "pack_skyline": False}, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.4), tri_k=dict(ring=(1.0, 0.799), subdiv=(300, 32))),
    # 試作（2026-12-05、Muse の画像生成で素材を作る検証）：フウライチョウチョウウオ。ひれなし画像は build.py の自動代替を使う
    "fuurai": dict(name="フウライチョウチョウウオ", length=0.20, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.926, 0.629), subdiv=(300, 32))),
    "mejina": dict(name="メジナ", length=0.35, width=0.5, **NEW_FISH, profile_peaks=True, tip_plates=True, tail_lim=0.06, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で hi 6082・lo 1208 が三角形上限（6000・900）超え。輪を hi 38・lo 10 に、lo の細分上限を 32 にして体だけ削減（ひれ・棘板は不変。輪の点数は偶数にする：奇数だと腹側の輪郭が痩せる）
    "nizadai": dict(name="ニザダイ", length=0.4, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.77), subdiv=(300, 32))),
    "haokoze": dict(name="ハオコゼ", length=0.08, width=0.48, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.35, end=0.45)),
    "oyabicha": dict(name="オヤビッチャ", length=0.15, width=0.3, **NEW_FISH, profile_peaks=True, tip_plates=True, img_q=80, plate_bleed=40, tri_k=dict(ring=(0.9, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で hi 6506・lo 1064 が三角形上限超え。輪を hi 36・lo 10 にして体だけ削減（輪の点数は偶数にする：奇数だと腹側の輪郭が痩せる）
    "takanohadai": dict(name="タカノハダイ", length=0.35, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "soushihagi": dict(name="ソウシハギ", length=0.7, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "yaeyamaginpo": dict(name="ヤエヤマギンポ", length=0.12, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.716), subdiv=(300, 32))),
    "kingyohanadai": dict(name="キンギョハナダイ", length=0.1, width=0.38, **NEW_FISH, tip_plates=True, tri_k=dict(ring=(1.0, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 1138 が三角形上限 900 超え（hi 5400 は上限内）。lo の輪を 10 にして体だけ削減
    "hanagoi": dict(name="ハナゴイ", length=0.12, width=0.38, **NEW_FISH, tri_k=dict(ring=(1.0, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 2026-12-14 頭付近の模様修正（手作り _nofins で付け根補正・再構築）に伴う予算調整
    "kasumiaji": dict(name="カスミアジ", length=0.8, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "gt": dict(loose_mask=True, solid_fins=True, fin_close=8, name="ロウニンアジ", length=1.4, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # ヒレの穴修正2 2026-12-15: 背びれ・尻びれの暗灰色膜が背景に近くマスクから脱落し断片のみだった。loose_mask+solid_fins+fin_close=8 で復元
    "onikamasu": dict(name="オニカマス", length=1.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "mikazukitsubame": dict(name="ナンヨウツバメウオ", length=0.45, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.933, 0.682), subdiv=(300, 32))),
    "tsumuburi": dict(name="ツムブリ", length=0.9, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "houraieso": dict(name="ホウライエソ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "onikinme": dict(name="オニキンメ", length=0.16, width=0.48, **NEW_FISH, fin_cluster=14, tip_plates=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.3, end=0.45)),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 1218 が三角形上限 900 超え（hi 5656 は上限内）。lo の輪を 10 に、細分上限を 32 にして体だけ削減（輪の点数は偶数にする：奇数だと腹側の輪郭が痩せる）
    "demenigisu": dict(name="デメニギス", length=0.15, width=0.48, **NEW_FISH, skin_gain=1.8, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "hadakaiwashi": dict(name="ハダカイワシ", length=0.08, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True),
    "sodara": dict(name="ソコダラ", length=0.5, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "akebono": dict(name="アケボノチョウチョウウオ", length=0.15, width=0.25, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "amimecho": dict(name="アミメチョウチョウウオ", length=0.13, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.812), subdiv=(300, 32))),
    "kagamicho": dict(name="カガミチョウチョウウオ", length=0.15, width=0.25, **NEW_FISH, tri_k=dict(ring=(1, 0.6), fin=(1, 0.75)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 予算調整（2026-12-21、build-fix-foureyes）：目が4つ監査の再構築で三角形数/容量が上限超過のため
    "hanagurocho": dict(name="ハナグロチョウチョウウオ", length=0.18, width=0.25, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "sudarecho": dict(name="スダレチョウチョウウオ", length=0.18, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.90, 0.63), subdiv=(300, 32))),
    "segurocho": dict(name="セグロチョウチョウウオ", length=0.2, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.838), subdiv=(300, 32))),
    "tsukicho": dict(name="ツキチョウチョウウオ", length=0.18, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.81), subdiv=(300, 32))),
    "mikadocho": dict(name="ミカドチョウチョウウオ", length=0.14, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.614), subdiv=(300, 32))),
    "kurakakecho": dict(name="クラカケチョウチョウウオ", length=0.15, width=0.25, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "tsunohatatate": dict(name="ツノハタタテダイ", length=0.18, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.812, 0.5), subdiv=(300, 32))),
    "kinchakudai": dict(name="キンチャクダイ", length=0.2, width=0.25, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "shitenyakko": dict(name="シテンヤッコ", length=0.2, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.904, 0.642), subdiv=(300, 32))),
    "koganeyakko": dict(name="ヘラルドコガネヤッコ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "montsukihagi": dict(name="モンツキハギ", length=0.3, width=0.3, **NEW_FISH, tri_k=dict(ring=(1.0, 0.857)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 998 が三角形上限 900 超え（hi 5376 は上限内）。lo の輪を 12 にして体だけ削減
    "sazanamihagi": dict(name="サザナミハギ", length=0.22, width=0.3, **NEW_FISH, img_q=80, tri_k=dict(ring=(1.0, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 1112 が三角形上限 900 超え（hi 5400 は上限内）。lo の輪を 10 にして体だけ削減
    "tengumodoki": dict(name="テングハギモドキ", length=0.55, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "namidakurohagi": dict(name="ナミダクロハギ", length=0.2, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "gomahagi": dict(name="ゴマハギ", length=0.18, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "sangoaigo": dict(name="サンゴアイゴ", length=0.25, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tri_k=dict(ring=(1, 0.86), fin=(1, 1.16)), img_q=78),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k/img_q を調整
    "kumadori": dict(name="クマドリ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.927, 0.755), subdiv=(300, 32))),
    "tsumajiro": dict(name="ツマジロモンガラ", length=0.22, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.597), subdiv=(300, 32))),
    "gitibera": dict(name="ギチベラ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.736), subdiv=(300, 32)), img_q=85),  # 2026-12-20 グループE前半：承認画像（雄）に素材差し替え。旧 _pect.json は画素座標が新素材と合わないため build-e1/backup-refs へ退避し自動判定で構築。width=0.38 は斜め・正面寄り写真（深い体・やや幅のある頭部）と矛盾しないため既存値を維持
    "hokutobera": dict(name="セイテンベラ", length=0.22, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "tuna": dict(name="クロマグロ", length=2.0, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "akakamasu": dict(name="アカカマス", length=0.35, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "ubemehamata": dict(name="ムツ", length=0.6, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4)),
    "mizorecho": dict(name="ミゾレチョウチョウウオ", length=0.13, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "shichisencho": dict(name="シチセンチョウチョウウオ", length=0.12, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.846, 0.571), subdiv=(300, 32)), img_q=84),
    "amicho": dict(name="アミチョウチョウウオ", length=0.15, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.882), subdiv=(300, 32))),
    "gomacho": dict(name="ゴマチョウチョウウオ", length=0.11, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.93, 0.635), subdiv=(300, 32))),
    "ittencho": dict(solid_fins=True, solid_close=5, name="イッテンチョウチョウウオ", length=0.17, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.931, 0.535), subdiv=(300, 32))),  # ヒレの穴修正2 2026-12-15: 尾びれの白点状の穴。solid_fins+solid_close=5（loose_mask は尾の後ろの背景の塊を拾うため不可）
    "nisefuurai": dict(name="ニセフウライチョウチョウウオ", length=0.28, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.937, 0.765), subdiv=(300, 32))),
    "onihatatate": dict(name="オニハタタテダイ", length=0.22, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "minamihatatate": dict(name="ミナミハタタテダイ", length=0.16, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.919, 0.605), subdiv=(300, 32))),
    "akakukuri": dict(name="アカククリ", length=0.35, width=0.35, **NEW_FISH, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # tri_k（four-eyes 2026-12-14）：現行 fishgen では lo 1122 が三角形上限 900 超え（hi 5824 は上限内）。lo の輪を落として体だけ削減
    "tsubameuo": dict(name="ツバメウオ", length=0.5, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kitsunebera": dict(name="キツネベラ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.953, 0.789), subdiv=(300, 32))),
    "takibera": dict(name="タキベラ", length=0.5, width=0.45, **NEW_FISH, profile_peaks=True, tip_plates=True, tri_k=dict(ring=(1.0, 0.857)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 920 が三角形上限 900 超え（hi 5590 は上限内）。lo の輪を 12 にして体だけ削減
    "kyusen": dict(name="キュウセン", length=0.25, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "hoshisasanoha": dict(name="ホシササノハベラ", length=0.2, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "honbera": dict(name="ホンベラ", length=0.15, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "kobudai": dict(name="コブダイ", length=0.9, width=0.7, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kugibera": dict(name="クギベラ", length=0.25, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 2026-12-20 グループE後半：承認画像（雌）に素材差し替え。旧 _nofins_auto/_pect.json は画素座標が合わないため build-e2/backup-refs へ退避し自動判定で構築。width 0.4→0.35 は複数角度の実物写真照合による：正面寄り写真で吻が細い筒状・体も強く側扁して細いため
    "shirotasuki": dict(name="シロタスキベラ", length=0.35, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "obitensu": dict(name="オビテンスモドキ", length=0.25, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, img_q=85),
    "nisemochi": dict(name="ニセモチノウオ", length=0.07, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "hohosuji": dict(name="ホホスジモチノウオ", length=0.4, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "hibudai": dict(name="ヒブダイ", length=0.6, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "hagebudai": dict(name="ハゲブダイ", length=0.35, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 2026-12-20 グループE後半：承認画像（雌・傾き補正済み）に素材差し替え。旧素材向け手作り _nofins.png と _pect.json は build-e2/backup-refs へ退避し自動判定で構築。width=0.45 はブダイ類の正面寄り写真（鈍く幅のある頭部）と矛盾しないため既存値を維持
    "kanmonhata": dict(name="カンモンハタ", length=0.25, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.4), tri_k=dict(ring=(1, 0.85), fin=(1, 1.18))),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "yukatahata": dict(name="ユカタハタ", length=0.35, width=0.48, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.4), tri_k=dict(ring=(1.0, 0.864), subdiv=(300, 32)), img_q=85),
    "sujiara": dict(name="スジアラ", length=0.7, width=0.52, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.789), subdiv=(300, 32))),
    "yamihata": dict(name="ヤミハタ", length=0.2, width=0.45, **NEW_FISH, profile_peaks=True, tip_plates=True, tri_k=dict(ring=(0.86, 0.714), fin=(1.18, 1)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4)),  # tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 1068 が三角形上限 900 超え（hi 5984 は上限内）。lo の輪を 10 にして体だけ削減（輪 11 では再構築時のステーション数が 33 に増え 929 で超過したため、縦方向の細分はそのままに輪で落とす）  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "mahata": dict(name="マハタ", length=0.8, width=0.7, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kue": dict(name="クエ", length=1.2, width=0.7, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "onikasago": dict(name="オニカサゴ", length=0.25, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.714), subdiv=(300, 27))),
    "yomehimeji": dict(name="ヨメヒメジ", length=0.2, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "marukuchi": dict(name="マルクチヒメジ", length=0.4, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "okinahimeji": dict(name="オキナヒメジ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "himeji": dict(name="ヒメジ", length=0.18, width=0.525, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "otomebera": dict(name="オトメベラ", length=0.22, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=82),  # 2026-12-21：承認画像（本人の実物写真参照で再生成、2240x1120）に素材差し替え。自動下ごしらえは背ビレ膜のほぼ全体と尻ビレ膜の上半分が体に残った（fin_sep の分離が背ビレ12頂点・尻ビレ12/18頂点の縁の帯のみ）ため、手作り _nofins（背ビレ・尻ビレの基底線で分離。生成は build-otomebera/work/make_nofins_otomebera.py）で構築し、分離は背ビレ38+12頂点・尻ビレ26+12頂点になった。旧 _pect.json は旧素材（1920x1280）の画素座標で新素材と合わないため build-otomebera/backup-refs へ退避し、新素材に合わせた _pect.json を新規作成（手作り _nofins では胸びれの自動判定が差分なしで未検出になるため。ittoudai と同型）
    "kamasubera": dict(name="カマスベラ", length=0.4, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "akahimeji": dict(name="アカヒメジ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "futasujihimeji": dict(name="フタスジヒメジ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "hamafuefuki": dict(name="ハマフエフキ", length=0.6, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "ittenfuedai": dict(name="イッテンフエダイ", length=0.45, width=0.38, tri_k=dict(ring=(1.0, 0.857), subdiv=(300, 27)), **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（DD-4 2026-12-13）：lo 1228 が三角形上限 900 超え（hi 5694 は上限内なので hi は変えない）。lo の輪を 12 に、細分上限を 27 にして収める
    "yokosimakurodai": dict(name="ヨコシマクロダイ", length=0.45, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.786), subdiv=(300, 32), fin=(1.12, 1)), img_q=80),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k/img_q を調整
    "koroda": dict(name="コロダイ", length=0.55, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.822), subdiv=(300, 32)), img_q=82),
    "musujikoshoudai": dict(name="ムスジコショウダイ", length=0.5, width=0.42, **NEW_FISH, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch3欠陥修正 2026-12-13）：tail_lobes=True は元 batch3fix-extra.json。背びれ後端が尾の付け根で切れて黒い楔が入り、付け根に細い断片が立ったのを、後端ピースを背びれ側へつなぎ直して解消。tri_k は rollout-batch3-info の _extra_cfg 由来（欠陥修正ビルドの実効値を SPECIES に集約）。atlas=1 も同由来だが NEW_FISH の atlas=2 と重複するため辞書の後で上書き（下記）
    "kinmemodoki": dict(name="キンメモドキ", length=0.07, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "rokusen": dict(name="ロクセンスズメダイ", length=0.15, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "kuroyurihaze": dict(name="クロユリハゼ", length=0.1, width=0.3, **NEW_FISH, fin_close=12, solid_fins=True, solid_close=5, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：半透明の尾びれ膜が背景に近くマスクから脱落し、板に穴が開いた。fin_close=12＋solid_fins＋solid_close=5 で膜を充填（ミズウオ・マダラの先例系）
    "matsukasa": dict(name="マツカサウオ", length=0.15, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.826, 0.543), subdiv=(300, 32)), img_q=75),
    "kurodai": dict(name="クロダイ", length=0.4, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "takabe": dict(name="タカベ", length=0.2, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch3欠陥修正 2026-12-13）：tail_lobes=True は元 batch3fix-extra.json。尾びれ付け根・分岐の内角に出た黒点を、尾びれ板の付け根の足し方を尾びれ自身の近傍だけに絞って解消（tail_lim=0.16 は実測でほぼ無変化だったため不採用）
    "shirogisu": dict(name="シロギス", length=0.2, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "giganmeaji": dict(name="ギンガメアジ", length=0.7, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "buri": dict(name="ブリ", length=1.0, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "sawara": dict(name="サワラ", length=0.9, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kinmedai": dict(name="キンメダイ", length=0.4, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "muneeso": dict(name="ムネエソ", length=0.07, width=0.25, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "mizuuo": dict(name="ミズウオ", length=1.5, width=0.27, loose_mask=True, solid_fins=True, fin_close=8, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # fix2 2026-12-12: 臀びれ膜が魚マスクから脱落していた（loose_mask で復元、背びれ帆の穴は solid_fins+fin_close）
    "hiuchidai": dict(name="オレンジラフィー", length=0.45, width=0.48, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "amamisuzu": dict(name="アマミスズメダイ", length=0.12, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.883, 0.544), subdiv=(300, 32), fin=(1.1, 1))),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離後の再構築で三角形数が上限超過のため tri_k を調整
    "kurosora": dict(name="クロソラスズメダイ", length=0.12, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.82, 0.786), subdiv=(300, 32))),  # 予算調整（2026-12-21、build-fix-foureyes）：目が4つ監査の再構築で三角形数/容量が上限超過のため
    "shikokusuzu": dict(name="シコクスズメダイ", length=0.08, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 27))),
    "nagasakisuzu": dict(name="ナガサキスズメダイ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "ishigakisuzu": dict(name="イシガキスズメダイ", length=0.09, width=0.32, **NEW_FISH, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13）：tail_lobes=True は元 batch2fix-extra.json。尾びれ上葉の分割ピースを背びれ側へつなぎ直し、黒い楔状断片と尾柄の継ぎ目線を解消。tri_k は rollout-batch2-info の _extra_cfg 由来（欠陥修正ビルドの実効値を SPECIES に集約）
    "sedakasuzu": dict(name="セダカスズメダイ", length=0.12, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "remonsuzu": dict(name="レモンスズメダイ", length=0.07, width=0.5, **NEW_FISH, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 恒久化（batch3欠陥修正 2026-12-13）：tail_lobes=True は元 batch3fix-extra.json。背びれ後端の小ピースが尾びれ扱いで黒い縦バーになり、しりびれ後端にも黒い楔が出たのを、ピースを背びれ側へつなぎ直して解消（尾部ズームの黒画素 1,016 → 0）。tri_k は rollout-batch3-info の _extra_cfg 由来
    "akanehanagoi": dict(name="アカネハナゴイ", length=0.09, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "sumirenaga": dict(name="スミレナガハナダイ", length=0.15, width=0.38, **NEW_FISH, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch3欠陥修正 2026-12-13）：tail_lobes=True は元 batch3fix-extra.json。背びれ後端の先が尾の付け根で切り離されて黒い縦スリットになったのを、後端ごと背びれの部品へ戻して解消。tri_k は rollout-batch3-info の _extra_cfg 由来
    "kerama": dict(name="ケラマハナダイ", length=0.1, width=0.38, **NEW_FISH, tail_lim=0.16, tip_plates=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13）：tail_lim=0.16＋tip_plates=True は元 batch2fix-extra.json。tail_lim で尾柄の筒の輪郭を実物へ寄せて黒スリットを解消し、tip_plates で面積しきい値で落ちた腹びれ糸状部を板として復元。tri_k は rollout-batch2-info の _extra_cfg 由来（欠陥修正ビルドの実効値を SPECIES に集約）
    "takasago": dict(name="タカサゴ", length=0.25, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "nisekurohoshi": dict(name="ニセクロホシフエダイ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1, 0.737), fin=(1, 1.16))),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "madaratarumi": dict(name="マダラタルミ", length=0.6, width=0.6, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tri_k=dict(ring=(0.921, 0.8), fin=(1, 1.3))),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離後の再構築で三角形数が上限超過のため tri_k を調整
    "maaji": dict(name="マアジ", length=0.25, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "kurosuzu": dict(name="クロスズメダイ", length=0.12, width=0.3, **NEW_FISH, body_inset=3, tri_k=dict(ring=(0.92, 0.75), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13）：body_inset=3 は元 batch2fix-extra.json（手作り nofins で各ひれを切り離した上での体側の調整）。tri_k は rollout-batch2-info の _extra_cfg 由来（欠陥修正ビルドの実効値を SPECIES に集約）
    "sorasuzu": dict(name="ソラスズメダイ", length=0.07, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "nettaisuzu": dict(name="ネッタイスズメダイ", length=0.07, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "yosuji": dict(name="フタスジリュウキュウスズメダイ", length=0.07, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.786), subdiv=(300, 32))),
    "hanabirakuma": dict(name="ハナビラクマノミ", length=0.09, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "sazanamiyakko": dict(name="サザナミヤッコ", length=0.3, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.848), subdiv=(300, 32)), img_q=79),
    "sazanamiyakko-juv": dict(name="サザナミヤッコ（幼魚）", length=0.08, width=0.28, solid_fins=True, fin_close=8, fin_loose_box=[1360, 180, 1520, 540], **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.82), subdiv=(300, 32)), img_q=79),  # 2026-12-20 試作バッチ：成魚エントリの借用（幼魚の同心円模様の承認画像から）。ring (1.0, 0.848)→(0.95, 0.82) は接続修正後に hi が 6140 三角形で上限 6000 を超えたための軽量化（hi 側の輪を 38 点に）。背びれ・尻びれ後端の小片が本体から離れて浮いた件（build-trial2 で修正）：原因は後端の帯（輪郭の外の体の画素）が筒にも板にも入らず、帯自体も淡色膜が魚マスクから縞状に脱落していたこと。手作り _nofins で帯をひれ側へ回し、fin_loose_box（背びれ後端の帯の範囲だけゆるい判定。バショウカジキの前例）で帯を復元。crafted_tail=False は、尾びれ扱いの後端部品（帯・しりびれ後端）が「体の後ろ端より後ろは全部入れる」で互いを吸収して巨大な重複部品になり、二重除去で帯を持つ部品が落ちて先端が再び浮いたため（吸収を止めると帯は輪郭まで橋渡しされて 1 枚につながる）。二重部品の除去拡張（内包側を落とす）もこの種がきっかけ
    "ruriyakko": dict(name="ルリヤッコ", length=0.09, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.943, 0.684), subdiv=(300, 32))),
    "renten": dict(name="レンテンヤッコ", length=0.12, width=0.3, **NEW_FISH, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 27)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 恒久化（batch3欠陥修正 2026-12-13）：手作り nofins（refs/fish/renten_nofins.png。batch3fix/make_hand_nofins3.py で未被覆成分を体の形から外したもの）と併用が必須。背びれ後端が胴の輪郭に埋まって届かず、付け根に細い縦の断片が立ったのを、後端をひれの板にして解消（未被覆 1.57% → 0.60%）。tri_k は rollout-batch3-info の _extra_cfg 由来
    "tenguhagi": dict(name="テングハギ", length=0.5, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "hifukiaigo": dict(name="ヒフキアイゴ", length=0.2, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.934, 0.592), subdiv=(300, 32))),
    "nishikibera": dict(name="ニシキベラ", length=0.15, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kanmuri": dict(name="カンムリベラ", length=0.5, width=0.42, **NEW_FISH, tri_k=dict(ring=(1.0, 0.857), subdiv=(300, 48)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（恒久化。batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：手作り nofins で背びれ・しりびれ・尾をひれ板として復元した後の予算調整。lo の輪を 12 に、lo の細分上限を 48 にして体だけ削減
    "irobudai": dict(name="イロブダイ", length=0.4, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 2026-12-20 グループE後半：承認画像（幼魚）に素材差し替え（ID は指定どおり irobudai を共用）。旧 _pect.json は build-e2/backup-refs へ退避し自動判定で構築。length/width は既存値を維持（幼魚の斜め写真でも体は丸みがあり側扁は中程度）
    "barahata": dict(name="バラハタ", length=0.6, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4), tri_k=dict(ring=(0.948, 0.578), subdiv=(300, 32)), img_q=77),
    "aonomehata": dict(name="アオノメハタ", length=0.4, width=0.48, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 27))),  # 2026-12-21 素材差し替え（本人の実物写真から再生成・承認済み 2080x992）で再構築。旧 _eye.json/_pect.json は旧素材（1920x1280）の画素座標で合わないため新素材で実測し直した（eye=(360,484,r44)、pect 輪郭も新規。旧ファイルは lab-reef/build-aonomehata/backup-refs へ保全）。背ビレ側の誤判定（強候補 retained 0.547）は新素材でも再現した：自動下ごしらえの当てはめが背ビレ全体を体の輪郭内に取り込み、背ビレが体の厚みのドーム状に出て fin_sep も効かなかった。手作り _nofins（背ビレ基底線で分離。生成は lab-reef/build-aonomehata/work/make_nofins_aonomehata.py）で背ビレ全体をヒレ側へ分離し、部位2（finSep=dorsal）として構築される。頭側（強候補 0.3801）は重ね画像と部位構成で額のヒレ部品がないことを確認済み
    "megane-gonbe": dict(name="メガネゴンベ", length=0.12, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 27))),
    "hoshigonbe": dict(name="ホシゴンベ", length=0.18, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "nokogiridai": dict(name="ノコギリダイ", length=0.25, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "issentakasago": dict(name="イッセンタカサゴ", length=0.22, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "asiakoshoudai": dict(name="アジアコショウダイ", length=0.6, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.821), subdiv=(300, 32)), img_q=79),
    "ittoudai": dict(name="ウケグチイットウダイ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=74),  # 2026-12-21：承認画像（本人の実物写真参照で再生成）に素材差し替え。旧 _pect.json は画素座標が新素材と合わないため build-ittoudai/backup-refs へ退避し、新素材に合わせた _pect.json を新規作成（自動判定では胸びれ未検出だった）。自動下ごしらえは背ビレ棘部の下半分と尻ビレ基底帯が体に残ったため、手作り _nofins（背ビレ・尻ビレの基底線で分離。生成は build-ittoudai/work/make_nofins_ittoudai.py）で構築。img_q は hi 596KB の予算超過（450KB）の軽量化
    "kinsenishimochi": dict(name="キンセンイシモチ", length=0.09, width=0.508, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.923, 0.6), subdiv=(300, 32))),
    "sukashitenjiku": dict(name="スカシテンジクダイ", length=0.06, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "hatampo": dict(name="ミナミハタンポ", length=0.18, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "monngara": dict(name="モンガラカワハギ", length=0.4, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.857))),
    "gomamongara": dict(name="ゴマモンガラ", length=0.6, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "murasame": dict(name="ムラサメモンガラ", length=0.22, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.705), subdiv=(300, 32))),
    "tengukawahagi": dict(name="テングカワハギ", length=0.1, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "onidaruma": dict(name="オニダルマオコゼ", length=0.3, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.913, 0.638), subdiv=(300, 32)), img_q=57),
    "amiaigo": dict(name="アミアイゴ", length=0.2, width=0.3, **NEW_FISH, img_q=85, tri_k=dict(st=(0.9, 0.8), ring=(0.9, 0.714), subdiv=(300, 32), fin=(1.25, 1.5)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：体後半の欠落・尾の遊離は再構築で解消（未被覆 22.10% → 1.56%）。超過していた予算は tri_k＋img_q=85 で収めた
    "okizayori": dict(name="オキザヨリ", length=1.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "ojisan": dict(name="オジサン", length=0.25, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "housuzi": dict(name="ホウライヒメジ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.914), subdiv=(300, 32))),
    "minamiakaeso": dict(name="ミナミアカエソ", length=0.25, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "ogurotoragisu": dict(name="オグロトラギス", length=0.22, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "hatatatehaze": dict(name="ハタタテハゼ", length=0.07, width=0.32, **NEW_FISH, tail_lim=0.05, tail_overlap=24, tip_plates=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13）：tail_lim=0.05＋tail_overlap=24＋tip_plates=True は元 batch2fix-extra.json。手作り nofins で背びれ糸状部を復元した上で、尾柄の黒スリットを解消（尾部ズームの黒画素 2,395 → 15）。tri_k は rollout-batch2-info の _extra_cfg 由来（欠陥修正ビルドの実効値を SPECIES に集約）
    "hanahaze": dict(name="ハナハゼ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "yashahaze": dict(name="ヤシャハゼ", length=0.05, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.635), subdiv=(300, 32))),
    "ira": dict(name="イラ", length=0.4, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "boxfish": dict(name="ミナミハコフグ", length=0.2, width=0.9, box=4, box_end=0.74, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),  # box（ハコフグと同じ箱の断面。2026-12-12 個別対応：箱の指定が無く丸い断面になっていた）
    "clownfish": dict(name="カクレクマノミ", length=0.1, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=2.4, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.828), subdiv=(300, 32))),
    "bluetang": dict(name="ナンヨウハギ", length=0.25, width=0.35, **NEW_FISH, tri_k=dict(ring=(1.0, 0.857)), swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),  # tri_k（恒久化。batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：尾柄の接合部すき間は再構築で解消。予算調整として lo の輪を 12 にして体だけ削減
    "moorishidol": dict(name="ツノダシ", length=0.2, width=0.25, **NEW_FISH, tri_k=dict(ring=(0.88, 0.6), subdiv=(300, 32)), swim=dict(lam=0.95, freq=1.5, amp=0.7, env=[0.02, -0.08, 0.16])),  # tri_k（フォルム修正 2026-12-15）：手作り _nofins で背びれ櫛・臀びれを胴から分離して再構築したところ hi 6452・lo 1472 が三角形上限（6000・900）超え。輪を落として体だけ削減。crafted_tail=False：背びれ糸と尾びれが 1 部品になり尾びれの板に透明な縦帯が出たため、尾びれ全体の足し込みを止めた
    "butterfly": dict(name="トゲチョウチョウウオ", length=0.18, width=0.27, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.804), subdiv=(300, 32))),
    "parrotfish": dict(name="ナンヨウブダイ", length=0.65, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.5, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "chromis": dict(name="デバスズメダイ", length=0.08, width=0.32, **NEW_FISH, swim=dict(lam=0.95, freq=2.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.75), subdiv=(300, 32))),
    "lionfish": dict(name="ハナミノカサゴ", length=0.3, width=0.35, **NEW_FISH, swim=dict(lam=0.95, freq=1.2, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4)),
    "knifejaw": dict(name="イシダイ", length=0.45, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.773), subdiv=(300, 32), fin=(1.12, 1)), img_q=78),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "sardine": dict(name="マイワシ", length=0.2, width=0.28, **{**NEW_FISH, "eye_dome": 0.15}, swim=dict(lam=0.95, freq=3.0, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, pect_tilt=0.7, fin_root_k=0.35),  # 2026-12-22 バッチB: eye_dome 0.4→0.15（目が頭の輪郭から飛び出していた）、pect_tilt で胸ビレを外下へ開く、fin_root_k で背ビレ付け根を細く（上面の白い菱形対策）
    "garibaldi": dict(name="ガリバルディ", length=0.3, width=0.36, **NEW_FISH, tri_k=dict(st=(1.15, 1.0), ring=(0.9, 0.786), subdiv=(160, 32)), swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（恒久化。batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：手作り nofins で背びれ・しりびれ・腹びれをひれ板として切り離した後の予算調整。rollout-batch2-info の _extra_cfg 側の旧 tri_k も同値へ更新済み
    "sheephead": dict(name="カリフォルニアシープヘッド", length=0.7, width=0.6, solid_fins=True, solid_close=5, **NEW_FISH, swim=dict(lam=0.95, freq=1.5, amp=0.7, env=[0.02, -0.08, 0.16])),  # ヒレの穴修正3 2026-12-15: 尾びれ・尻びれの小さい白い穴。solid_fins+solid_close=5 で充填
    "torafugu": dict(name="トラフグ", length=0.5, width=0.85, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "rurisuzu": dict(name="ルリスズメダイ", length=0.07, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=2.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.739, 0.5), subdiv=(300, 32)), img_q=82),
    "misuji": dict(name="ミスジリュウキュウスズメダイ", length=0.07, width=0.5, tri_k=dict(ring=(0.85, 0.714), subdiv=(300, 32)), **NEW_FISH, swim=dict(lam=0.95, freq=2.6, amp=0.7, env=[0.02, -0.08, 0.16])),  # tri_k（DD-4 2026-12-13）：hi 6782・lo 1678 が三角形上限（6000・900）超え。体が深く輪郭の細分でステーションが増える魚。輪を hi 34・lo 10 に、lo の細分上限を 32 にして収める
    "mitsuboshi": dict(name="ミツボシクロスズメダイ", length=0.09, width=0.36, **NEW_FISH, swim=dict(lam=0.95, freq=2.4, amp=0.7, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.72, 0.562), subdiv=(300, 32))),  # tri_k（merge-audit4 2026-12-21）：背ビレ側修正の再構築で hi 6358三角形と上限超過のため ring hi 0.789→0.72 に強化
    "hamakumanomi": dict(name="ハマクマノミ", length=0.11, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=2.2, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.857), subdiv=(300, 32))),
    "kumanomi": dict(name="クマノミ", length=0.12, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=2.2, amp=0.7, env=[0.02, -0.08, 0.16])),
    "chouhan": dict(name="チョウハン", length=0.18, width=0.27, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.93, 0.714), subdiv=(300, 27))),
    "chouchouuo": dict(name="チョウチョウウオ", length=0.18, width=0.25, **NEW_FISH, tri_k=dict(st=(0.9, 0.85), ring=(0.9, 0.714), subdiv=(300, 32)), swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16])),  # tri_k（恒久化。batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：細い尾柄の接合は再構築で解消。予算調整としてステーションと輪を落として体だけ削減
    "fueyakko": dict(name="フエヤッコダイ", length=0.18, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16])),
    "hatatatedai": dict(name="ハタタテダイ", length=0.22, width=0.28, **NEW_FISH, tri_k=dict(ring=(0.9, 0.75), fin=(1.35, 1.5), subdiv=(300, 36)), swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（恒久化。batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：手作り nofins で背びれ・しりびれ・尾をひれ板として切り離した後の予算調整。rollout-batch2-info の _extra_cfg 側の旧 tri_k も同値へ更新済み
    "tatejima": dict(name="タテジマキンチャクダイ", length=0.32, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.3, amp=0.7, env=[0.02, -0.08, 0.16])),
    "nishikiyakko": dict(name="ニシキヤッコ", length=0.22, width=0.28, **NEW_FISH, swim=dict(lam=0.95, freq=1.3, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.757), subdiv=(300, 32)), img_q=79),
    "hirenaga": dict(name="ヒレナガハギ", length=0.3, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.878, 0.67), subdiv=(300, 32)), img_q=84),
    "kiirohagi": dict(name="キイロハギ", length=0.18, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.5, amp=0.7, env=[0.02, -0.08, 0.16])),
    "nijihagi": dict(name="ニジハギ", length=0.3, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=85, tri_k=dict(ring=(1.0, 0.94), subdiv=(300, 32))),
    "shimahagi": dict(name="シマハギ", length=0.2, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.759), subdiv=(300, 32))),
    "honsomewake": dict(name="ホンソメワケベラ", length=0.09, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=2.4, amp=0.7, env=[0.02, -0.08, 0.16])),
    "yamabuki": dict(name="ヤマブキベラ", length=0.22, width=0.38, **NEW_FISH, tail_overlap=24, swim=dict(lam=0.95, freq=2.0, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.857))),  # 恒久化（batch3欠陥修正 2026-12-13）：tail_lobes=True＋tail_overlap=24 は元 batch3fix-extra.json。背びれ・しりびれ後端ピースの板が尾びれ前縁に重なって太い黒バーになったのを、尾びれ板の足し方を絞り付け根の重なりを増やして解消（尾部ズームの黒画素 1,125 → 151。残りは板の前縁の細い継ぎ目線のみ）
    "aobudai": dict(name="アオブダイ", length=0.6, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.5, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # fix2 2026-12-12: 尾のテクスチャ誤割り当ては共通修正で解消。尾の後ろの薄い黒い板は 2026-12-13 に共通修正（_trim_tail_slab：ひれ消し写真に残った尾びれを尾柄で切り、尾びれの板に任せる）で解消
    "nijihata": dict(name="ニジハタ", length=0.25, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.92, 0.754), fin=(1.1, 1.35)), img_q=80),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k/img_q を調整
    "yosujifuedai": dict(name="ヨスジフエダイ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.763), subdiv=(300, 32)), img_q=85),
    "umeiromodoki": dict(name="ウメイロモドキ", length=0.28, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=2.0, amp=0.7, env=[0.02, -0.08, 0.16])),
    "akamatsukasa": dict(name="アカマツカサ", length=0.25, width=0.38, **NEW_FISH, img_q=85, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 36)), swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（恒久化。batch2欠陥修正 2026-12-13、元 batch2fix-extra.json）：体と尾の接合部のすき間は再構築で解消。予算超過分は輪を hi 38・lo 10 に、lo の細分上限を 36 にして体だけ削減
    "harisenbon": dict(name="ハリセンボン", length=0.3, width=0.8, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.7, env=[0.02, -0.08, 0.16])),
    # pack_skyline=False：テクスチャは前のまま（2026-11-27 下あご 1 枚・胸びれをくっつけるために作り直したとき）
    "kuromutsu": dict(name="クロムツ", length=0.40, width=0.5, tight_body=True, solid_fins=True, solid_close=5, **{**NEW_FISH, "pack_skyline": False}, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    # 組み立ての魚（maiwashi3d）から MANUAL.md で作り直し（2026-11-27）。泳ぎはカタクチイワシの仲間
    "maiwashi": dict(name="マイワシ", length=0.20, width=0.65, tight_body=True, **NEW_FISH, snout_keep=True, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16])),
    "kibinago": dict(name="キビナゴ", length=0.09, width=0.75, tight_body=True, **NEW_FISH, snout_keep=True, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16])),
    "mahaze": dict(name="マハゼ", length=0.16, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.685), subdiv=(300, 32))),
    "shirogisu": dict(name="シロギス", length=0.20, width=0.7, **NEW_FISH, snout_keep=True, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "kawahagi": dict(name="カワハギ", length=0.22, width=0.28, **NEW_FISH, snout_keep=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.85), subdiv=(300, 32)), img_q=82),
    "ishidai": dict(name="イシダイ", length=0.30, width=0.42, tight_body=True, solid_fins=True, solid_close=5, fit_trim=0.03, tail_lim=0.002, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "kijihata": dict(name="キジハタ", length=0.30, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "ainame": dict(name="アイナメ", length=0.30, width=0.38, **NEW_FISH, pelvic_reach=True, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.896), subdiv=(300, 32)), img_q=84, fold_head=0.28),  # 2026-12-22 素材差し替え（本人の実物写真から再生成・承認済み 2240x1504）で再構築。旧 _eye.json/_pect.json は旧素材の画素座標で合わないため新素材で実測し直した（eye=(268,746,r50)、pect 輪郭も新規。旧ファイルは lab-reef/ainame-regen/backup-refs へ保全）。自動下ごしらえは背ビレ軟条部と臀ビレの大半を体に取り込んだため、手作り _nofins（背・臀ビレの基底線で分離。生成は lab-reef/ainame-regen/work/make_nofins_ainame.py）で構築。fold_head=0.28：頭が幅広く、頭の上の面が写真の輪郭端の画素の引き伸ばしになり灰緑の横帯が出たため、頭の上の面は横の面から折り返して読む（ハコフグの box と同じ機序）。2026-12-22 追記：本人の決定で目の大きさを実物比へ修正。素材の目（直径100px＝全長の4.9%）を局所編集で直径61px（3.0%）・中心 (240,746)（吻端から6.5%）へ縮小し、eye=(240,746,r30) で再構築した（詳細は lab-reef/ainame-regen/build-report.md の追記）
    "torafugu": dict(name="トラフグ", length=0.35, width=0.85, **NEW_FISH, snout_keep=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "katsuo": dict(name="カツオ", length=0.50, width=0.70, finlets=True, **NEW_FISH, swim=dict(lam=1.2, freq=1.6, amp=0.6, env=[0.005, -0.04, 0.14])),
    # カクレクマノミ・キイロハギ（2026-12-02 使う人「口がギザギザ、まっすぐか曲線にして」）：snout_keep。口先の上の体を唇の線までつぶすと、
    # 上あごの前の端より前が縦にまっすぐ切れ、口先が段になった
    "kakurekumanomi": dict(name="カクレクマノミ", length=0.08, width=0.5, snout_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=2.0, amp=0.7, env=[0.02, -0.08, 0.16])),
    # アイゴ（2026-12-02 使う人「ヒレがボロボロすぎる」）：明るい灰色の背景の画像 A では、透けたひれの膜が背景に近く、ひれの形から欠けた。
    # 画像 A の魚のまま背景だけ暗くした（BG=dark gen_lightbg.sh。前の画像は refs/fish/old/aigo_lightbg_A/）。solid_close は外した
    "aigo": dict(name="アイゴ", length=0.30, width=0.3, solid_fins=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "shiroguchi": dict(name="シログチ", length=0.35, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "akahata": dict(name="アカハタ", length=0.30, width=0.5, **NEW_FISH, tri_k=dict(st=(1.0, 0.9), ring=(1.0, 0.714)), swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.3, end=0.4)),  # 2026-12-14 頭付近の模様修正（手作り _nofins で付け根補正・再構築）に伴う予算調整
    "budai": dict(name="ブダイ", length=0.40, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "managatsuo": dict(name="マナガツオ", length=0.30, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "azumanishiki": dict(name="東錦", length=0.15, width=0.6, snout_keep=True, fin_rows=360, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "gonzui": dict(name="ゴンズイ", length=0.13, width=0.55, fin_wrap=True, **NEW_FISH, swim=dict(lam=0.7, freq=2.2, amp=0.9, env=[0.05, 0.0, 0.14]), head_wide=dict(k=1.3, end=0.45)),
    "shiira": dict(name="シイラ", length=0.6, width=0.33, fin_rows=320, mouth_tip_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.2, amp=0.72, env=[0.01, -0.06, 0.15]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.96, 0.90), subdiv=(300, 28))),  # 恒久化（batch3欠陥修正 2026-12-13）：tail_lobes=True は元 batch3fix-extra.json。尾びれが複数ピースに割れ、各ピースへ尾全体が足されて板が二重になり下葉と上葉付け根が黒化した（fix2 のヒメフエダイと同型）を、各ピースの近傍だけを足す形にして解消。atlas=1 は rollout-batch3-info の _extra_cfg 由来だが NEW_FISH の atlas=2 と重複するため辞書の後で上書き（下記）
    "shubunkin": dict(name="朱文金", length=0.18, width=0.5, snout_keep=True, fin_rows=320, solid_fins=True, solid_close=3, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "miyuki": dict(name="幹之（みゆき）メダカ", length=0.035, width=0.6, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "gar": dict(name="アリゲーターガー", length=0.55, width=0.8, snout_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "garra": dict(name="ドクターフィッシュ", length=0.09, width=0.6, fin_rim_trim=2, **NEW_FISH, pect_swallow=True, mouth_tip_keep=True, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    # タイリクバラタナゴ（2026-12-03 使う人が本物の画像を見せて「本物はこんな感じの配色。若干強めにして良いけど」「形自体は完璧」）：形は前の画像
    # （baratanago_base）から、色は Codex が同じ輪郭で本物の配色に描き直した baratanago.png から（前の画像・glb は refs/fish/old/baratanago_color1/）
    "baratanago": dict(photo_from="baratanago_base", name="タイリクバラタナゴ", length=0.06, width=0.4, fin_rim_trim=2, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "herabuna": dict(name="ヘラブナ", length=0.35, width=0.45, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "kagokakidai": dict(name="カゴカキダイ", length=0.14, width=0.33, tight_body=True, solid_fins=True, solid_close=3, body_clip=40, mouth_tip_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "umazurahagi": dict(name="ウマヅラハギ", length=0.28, width=0.28, snout_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "matoudai": dict(name="マトウダイ", length=0.35, width=0.24, fin_rows=360, tri_k=dict(st=(0.6, 0.55), ring=(0.65, 0.55), subdiv=(300, 32), fin=(1.8, 1.6)), img_q=74, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),  # tri_k/img_q（2026-12-20）：初回構築が hi 9226三角形/583KB・lo 2196三角形/344KB と大幅超過のため体・ひれとも軽量化（hi は 6376→上限内へ追加調整）。tail_lobes は旧素材向け登録で新素材では尾びれが裂けたため外し、solid_fins 系は腹びれ縁の穴の充填。crafted_tail=False（build-trial2 2026-12-20）：尾びれ部品が「体の後ろ端より後ろは全部入れる」で背びれ糸状部を吸収し、糸状部の板と二重になって後端が黒く出たため吸収を止めた（サザナミヤッコ幼魚と同じ機序）。糸状部は背びれ後半の板と付け根で接する。正面形監査（2026-12-20）：実物は厚み数cm・幅÷体高0.12〜0.24と全魚中最も薄いため width=0.24 に修正
    "kinki": dict(name="キンキ（キチジ）", length=0.28, width=0.55, **NEW_FISH, pect_swallow=True, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "itoyori": dict(name="イトヨリダイ", length=0.3, width=0.45, mouth_tip_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "amadai": dict(name="アマダイ", length=0.35, width=0.5, **NEW_FISH, mouth_tip_keep=True, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "ikanago": dict(name="イカナゴ", length=0.12, width=0.6, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16])),
    "urumeiwashi": dict(name="ウルメイワシ", length=0.22, width=0.65, tight_body=True, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16])),
    "suketoudara": dict(name="スケトウダラ", length=0.45, width=0.5, mouth_tip_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "oranda": dict(name="オランダシシガシラ", length=0.16, width=0.6, snout_keep=True, fin_rows=360, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "bluegill": dict(name="ブルーギル", length=0.18, width=0.33, **NEW_FISH, solid_fins=True, solid_close=3, body_clip=40, mouth_tip_keep=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.65), subdiv=(300, 32), fin=(1.3, 1.3)), img_q=74),  # 2026-12-20 グループB：承認画像から構築。fin_sep/tail_grad/pect_base_clamp はサンプル基準の適用 # 手作り _nofins（2026-12-20、build-b/work/make_nofins.py）：オヤニラミと同型（額の薄板＋背・臀ビレの体一体化、hi 6174三角形/573KB）のため額復元＋基底線分離。tri_k/img_q は予算超過の軽量化。正面形監査（2026-12-20）：実物は幅÷体高0.25〜0.33と極端に側扁。0.40では厚すぎたため width=0.33 に修正
    "itou": dict(name="イトウ", length=0.6, width=0.78, **NEW_FISH, pect_swallow=True, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, loose_mask=True, solid_fins=True, fin_close=8, fin_band_trim=48, no_pect=True),  # 2026-12-20 グループB：承認画像から構築。width=0.55 は大型サケ科の太い体に合わせ既存値を維持（アデヤッコ基準0.38より太い） 手作り _nofins で背の帯を体へ復元する案は尾柄の黒矩形と頭の段が悪化したため不採用（2026-12-20、自動下ごしらえのまま） loose_mask/solid_fins/fin_close（2026-12-20）：尾柄の黒・灰矩形ブロック対策（淡色膜の脱落充填、gt/isaki の前例）。crafted_tail=False・sep_zoff・tail_lobes は効果なしで不採用。正面形監査（2026-12-20）：実物はサケ科では例外的に円筒形で幅÷体高0.75〜0.9、頭頂平坦。0.55では薄すぎたため width のみ0.78 に修正（尾柄ブロックの件とは別の正面形修正。head_wide 等の他パラメータは触っていない） 尾柄ブロックと頭の段の恒久対策（2026-12-20夜。詳細 build-fix-itou/report.md）：真因は fin_rim_trim の色の塗り直し（_recol）が尾柄の銀色のウロコを「白いふち」と誤判定し、ぼかした埋め色へ置き換えていたこと（loose_mask 等は無関係だった）。そのため fin_rim_trim を除去。背の細い帯（背びれとつながった誤判定）は新設の fin_band_trim=48 で形から落とした。胸びれの自動判定が頭の上の暗い部分を拾い、頭にひれの板が付いていたため no_pect とした（本物の胸びれは体に張り付いて写っており、体の絵のまま残る）
    "magoi": dict(name="コイ（真鯉）", length=0.55, width=0.55, **NEW_FISH, pect_swallow=True, pect_solid=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "kusafugu": dict(name="クサフグ", length=0.13, width=0.85, snout_keep=True, body_open=5, loose_mask=True, solid_fins=True, fin_close=8, tri_k=dict(ring=(1.0, 0.93)), **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # ヒレの穴修正3 2026-12-15: 背の暗色部（白点の間）が背景に近くマスクから脱落し背が断片化。loose_mask+solid_fins+fin_close=8 で復元。tri_k は lo が 906 三角形で上限 900 を超えたための予算是正（lo の輪だけ削減）
    "shirozake": dict(name="シロザケ", length=0.65, width=0.5, **NEW_FISH, solid_fins=True, mouth_tip_keep=True, pect_solid=True, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "shishamo": dict(name="シシャモ", length=0.14, width=0.6, **NEW_FISH, mouth_tip_keep=True, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16])),
    # 2026-12-03 使う人「この謎のヒレの残骸いらない」「尾びれがぶつ切れになってる」：ひれを消した画像の尾の付け根の背中が本物より低く、
    # 背中に沿った体の皮の細い帯がひれの切れ端になり、尾びれは付け根の縦の線で切れて、付け根の上の広がり（x 1370〜1396）がどの部品にも入らなかった。
    # caudal_cut で付け根の上と下の広がり（x 1335 から後ろ）を尾びれに入れ、前に残る細い帯は drop_thin で捨てる
    "hatahata": dict(name="ハタハタ", length=0.18, width=0.5, **NEW_FISH, pect_swallow=True, caudal_cut=[[1335, 370], [1335, 425], [1396, 430], [1396, 470], [1335, 480], [1335, 700]], drop_thin=9, tail_lim=0.02, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "konoshiro": dict(name="コノシロ", length=0.22, width=0.3, **NEW_FISH, mouth_tip_keep=True, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "nishin": dict(name="ニシン", length=0.28, width=0.3, **NEW_FISH, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "madara": dict(name="マダラ", length=0.7, width=0.45, **NEW_FISH, solid_fins=True, solid_close=11, fin_close=10, mouth_tip_keep=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "bora": dict(name="ボラ", length=0.45, width=0.42, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "hakofugu": dict(name="ハコフグ", length=0.22, width=0.85, box=4, box_end=0.74, snout_keep=True, **NEW_FISH, swim=dict(lam=0.9, freq=1.6, amp=0.4, env=[0.0, 0.0, 0.035]), tri_k=dict(ring=(0.85, 0.55), subdiv=(300, 32)), img_q=68),  # tri_k/img_q（2026-12-20）：初回 hi 6430三角形/610KB・lo 1208三角形/435KB と予算超過（蜂の巣模様で圧縮が効かない）の軽量化  # 2026-12-20 グループE後半：承認画像で初構築（従来は素材なし）。box=4/box_end=0.74/width=0.85 は既存登録どおり。実物の正面写真（同属幼魚の正面像で断面が平らな上面・垂直な側面・平らな腹の四角形）で照合済み
    "akaei": dict(name="アカエイ", length=0.7, width=0.12, flat=True, ray=True, flat_eyes=[(184, 381, 12), (183.5, 547.5, 12)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "makogarei": dict(name="マコガレイ", length=0.35, width=0.16, flat=True, fin_rows=320, no_pect=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.75, freq=1.0, amp=0.55, env=[0.025, -0.03, 0.105])),
    "hirame": dict(name="ヒラメ", length=0.55, width=0.16, flat=True, fin_rows=320, no_pect=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.75, freq=1.0, amp=0.55, env=[0.025, -0.03, 0.105])),
    "maanago": dict(fin_wrap=True, fin_taper=0.15, name="マアナゴ", length=0.5, width=0.85, long_body=2.5, **NEW_FISH, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075]), tri_k=dict(st=(0.75, 0.72), ring=(0.8, 0.8)), img_q=80),  # 2026-12-20 グループC：承認画像に差し替え。width=0.85 は正面の生体写真で円筒断面と確認し維持。tri_k/img_q は初回 hi 8248三角形/470KB・lo 1110三角形の予算超過の軽量化（lo は 950→910 と僅かに残ったため lo 側を再微減）
    "chinanago": dict(fin_wrap=True, pect_swallow=True, snout_keep=True, snout_round=2.0, snout_mid=0.62, snout_top=1.8, head_taper=1.5, sec=(0.5, 0.45), crown=7, wrap_uv=True, eye_seg=(32, 16), eye_cap=0.4, eel_fins=dict(dorsal=0.09, anal=0.5), name="チンアナゴ", length=0.35, width=0.95, long_body=3.0, **{**NEW_FISH, "eye_dome": 0.22}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),
    # ニシキアナゴ（2026-11-29）：形はチンアナゴの画像から（photo_from）、色と模様は Codex が同じ輪郭で描き直した帯模様の画像（gen_recolor.sh）
    "nishikianago": dict(fin_wrap=True, pect_swallow=True, snout_keep=True, snout_round=2.0, snout_mid=0.62, snout_top=1.8, head_taper=1.5, sec=(0.5, 0.45), crown=7, wrap_uv=True, eye_seg=(32, 16), eye_cap=0.4, eel_fins=dict(dorsal=0.09, anal=0.5), name="ニシキアナゴ", length=0.35, width=0.95, long_body=3.0, **{**NEW_FISH, "eye_dome": 0.22}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075]), tri_k=dict(st=(0.5, 0.62), ring=(0.8, 0.85)), img_q=72),  # 2026-12-20 グループC：承認画像（本種自身の全身側面図）に差し替え、旧登録の photo_from="chinanago"（チンアナゴの輪郭流用）は承認画像自身の輪郭を使うため外した。width=0.95 は斜め・上面寄りの生体写真で真円に近い円筒断面と確認し維持
    # ゲーミングチンアナゴ（2026-11-29。ネタ枠）：形はチンアナゴ、色は Codex が同じ輪郭で虹色に描き直した写真。サイトで虹色が流れて光る（photo-fish.ts の uGaming）
    "gamingchinanago": dict(photo_from="chinanago", fin_wrap=True, pect_swallow=True, snout_keep=True, snout_round=2.0, snout_mid=0.62, snout_top=1.8, head_taper=1.5, sec=(0.5, 0.45), crown=7, wrap_uv=True, eye_seg=(32, 16), eye_cap=0.4, eel_fins=dict(dorsal=0.09, anal=0.5), name="ゲーミングチンアナゴ", length=0.35, width=0.95, long_body=3.0, **{**NEW_FISH, "eye_dome": 0.22}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),
    # ニホンウナギ（2026-12-03 使う人「上も下もヒレの切り取りが汚い」）：背びれ・しりびれの縁が長い段々 → fin_edge_cols（列ごとの高さをならした線で切る）。
    # eel_fins（チンアナゴ）は尾の先がどのひれにも入らなくなったのでやめた。えらぶたは head_rig.py の NO_GILL_COVER（マアナゴと同じ）
    # （2026-12-03 使う人「胸ヒレはもう少し水平に。胸鰭の後ろ側が上がり過ぎ」）pect_own の angle 8 → -8：画像の上で 8° 上向きでも、模型では扇が開いて後ろ側が約 30° 上がった
    "unagi": dict(fin_wrap=True, fin_rim_trim=2, fin_taper=0.1, fin_edge_cols=41, pect_own=dict(y=0.5, angle=-8), name="ニホンウナギ", length=0.6, width=0.85, long_body=2.5, **NEW_FISH, tri_k=dict(st=(0.72, 0.78), ring=(0.9, 0.85)), swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # 予算調整（2026-12-21、build-fix-foureyes）：目が4つ監査の再構築で三角形数/容量が上限超過のため
    "utsubo": dict(fin_wrap=True, fin_rim_trim=4, name="ウツボ", length=0.7, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),
    "comet": dict(name="コメット", length=0.18, width=0.5, snout_keep=True, fin_rows=320, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "sayori": dict(name="サヨリ", length=0.3, width=0.6, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "tsubameuo": dict(name="ナンヨウツバメウオ", length=0.4, width=0.3, body_clip=40, fin_rows=360, solid_fins=True, loose_mask=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "hatchet": dict(name="マーブルハチェット", length=0.035, width=0.3, pect_swallow=True, fin_open=6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "apisto": dict(name="アピストグラマ・カカトゥオイデス", length=0.07, width=0.4, fin_rows=320, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "pearlgourami": dict(name="パールグラミー", length=0.11, width=0.35, solid_fins=True, fin_rows=320, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "houbou": dict(name="ホウボウ", length=0.35, width=0.52, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, pect_tilt=1.50, tri_k=dict(ring=(0.892, 0.787), subdiv=(300, 32))),  # pect_tilt 恒久登録（フォルム修正第2便 2026-12-15）：従来は build-fix2.py / build-sample50.py の実行時注入のみで、通常 build.py の再構築で欠落し胸びれ扇が垂直に垂れていた
    "kobudai": dict(name="コブダイ", length=0.7, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    # トビウオ（2026-12-02 使う人「胸鰭を別にcodexに作らせて装着して…腹びれも実は2つに分かれていて羽のように広がる」）：wings（build_wings）
    "tobiuo": dict(name="トビウオ", length=0.3, width=0.3, fin_rows=360, pect_swallow=True, wings=dict(pelvic_x=(0.4, 0.8), pect_dihedral=0.12, pelvic_dihedral=-0.05), **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "mandarin": dict(name="ニシキテグリ", length=0.06, width=0.7, solid_fins=True, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "polypterus": dict(name="ポリプテルス・エンドリケリー", length=0.4, width=0.7, caudal_cut=[[1450, 300], [1447, 355], [1437, 390], [1420, 410], [1420, 640]], fin_rim_trim=2, fin_close=10, **NEW_FISH, swim=dict(lam=0.7, freq=2.2, amp=0.9, env=[0.05, 0.0, 0.14])),
    "asianarowana": dict(name="アジアアロワナ（紅龍）", length=0.6, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "bristlenose": dict(name="ブッシープレコ", length=0.12, width=1.15, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "swordtail": dict(name="ソードテール", length=0.1, width=0.45, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "congotetra": dict(name="コンゴテトラ", length=0.08, width=0.4, fin_open=6, fin_rows=320, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "demekin": dict(name="出目金", length=0.12, width=0.6, fin_rim_trim=2, pect_img_solid=True, snout_keep=True, fin_rows=320, **{**NEW_FISH, "eye_dome": 1.2}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "ranchu": dict(name="ランチュウ", length=0.12, width=0.7, snout_keep=True, anal_cut=[[1130, 497], [1152, 522], [1170, 547], [1177, 590], [1177, 630], [1165, 670], [1145, 695]], **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "ryukin": dict(name="琉金", length=0.15, width=0.55, snout_keep=True, fin_rows=360, anal_cut=[[897, 522], [930, 610], [965, 670], [1000, 700], [1015, 710]], **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "harisenbon": dict(name="ハリセンボン", length=0.25, width=0.7, body_open=5, snout_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    # ミノカサゴ（2026-12-03 使う人「胸鰭の付け方がおかしい。ヒレのここら辺が付け根」「ここに穴が開いてる」）：pect_own の src_base、fin_reach
    "minokasago": dict(name="ミノカサゴ", length=0.3, width=0.33, fin_rows=360, pect_own=dict(y="keep", angle="keep", src_base=[190, 505]), fin_reach=True, pect_cone=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4), tri_k=dict(ring=(0.5, 0.5), subdiv=(300, 32))),
    "tsunodashi": dict(name="ツノダシ", length=0.18, width=0.3, tight_body=True, solid_fins=True, sec=(0.9, 0.9), fin_rows=360, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    # anal_cut/anal_full は旧素材画像の画素座標に結び付いた登録だったため、承認済みの新素材（2026-12-20 試作バッチ）では
    # 座標が体表の鱗の上にかかり無効。新素材では尻びれと尾びれが尾柄で明瞭に分かれているため切り分け自体が不要となり登録を外した
    "silverarowana": dict(name="シルバーアロワナ", length=0.8, width=0.4, fin_rim_trim=2, fit_trim=0.03, tail_lim=0.002, tri_k=dict(ring=(1.0, 0.75), subdiv=(300, 32)), **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),  # tri_k（2026-12-20）：初回構築で lo 994 三角形が上限 900 超えのため体の輪だけ削減
    "angelfish": dict(name="エンゼルフィッシュ", length=0.14, width=0.3, fin_rows=360, tight_body=True, solid_fins=True, fin_rim_trim=2, fin_close=30, fin_src_col=True, sec=(0.9, 0.9), **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "betta": dict(name="ベタ（ハーフムーン）", length=0.06, width=0.45, fin_rows=400, fin_rim_trim=2, caudal_cut=[[1118, 60], [1140, 120], [1160, 160], [1150, 200], [1128, 240], [1100, 285], [1075, 320], [1055, 360], [1052, 420], [1050, 500], [1075, 600], [1100, 690], [1105, 760], [1105, 820], [1112, 940]], **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "guppy": dict(name="グッピー", length=0.05, width=0.45, fin_rows=360, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "kamuruchi": dict(name="カムルチー（ライギョ）", length=0.6, width=0.7, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "shimadojou": dict(name="シマドジョウ", length=0.1, width=0.6, body_open=6, **NEW_FISH, swim=dict(lam=0.7, freq=2.2, amp=0.9, env=[0.05, 0.0, 0.14])),
    "kamatsuka": dict(name="カマツカ", length=0.17, width=0.48, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "donko": dict(name="ドンコ", length=0.16, width=0.75, fin_rim_trim=2, solid_fins=True, loose_mask=True, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "kawamutsu": dict(name="カワムツ", length=0.13, width=0.355, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    # ウグイ（2026-12-03 使う人が本物の画像を見せて「ウグイはこんな色」）：形は前の画像（ugui_base）から、色は recolor_fish.sh で描き直した画像から
    # photo_from="ugui_base" だったが ugui_base.png が工場内に現存しない（2026-12-14 確認）。
    # ugui.png は ugui_base を同じ輪郭で描き直した色違いなので、形も ugui.png から取る
    "ugui": dict(name="ウグイ", length=0.25, width=0.36, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.553), subdiv=(300, 32)), img_q=82),
    "amago": dict(name="アマゴ", length=0.2, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "suzumedai": dict(name="スズメダイ", length=0.1, width=0.4, solid_fins=True, solid_close=3, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "nenbutsu": dict(name="ネンブツダイ", length=0.1, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "kyusen": dict(name="キュウセン", length=0.22, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "mahata": dict(name="マハタ", length=0.5, width=0.5, **NEW_FISH, solid_fins=True, solid_close=5, loose_mask=True, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "akanehanagoi": dict(name="アカネハナゴイ", length=0.09, width=0.4, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "royalgramma": dict(name="ロイヤルグラマ", length=0.07, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "honsomewake": dict(name="ホンソメワケベラ", length=0.1, width=0.5, tail_lim=0.035, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "somewake": dict(name="ソメワケヤッコ", length=0.12, width=0.35, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "neonrainbow": dict(name="ネオンドワーフレインボー", length=0.055, width=0.4, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "discus_pigeon": dict(name="ディスカス（ピジョンブラッド）", length=0.15, width=0.3, body_clip=40, fin_rim_trim=2, tail_lim=0.002, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "otocinclus": dict(name="オトシンクルス", length=0.04, width=0.7, tight_body=True, solid_fins=True, fin_rim_trim=2, fit_trim=0.03, fit_trim_x=[0, 120], **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "cherrybarb": dict(name="チェリーバルブ", length=0.045, width=0.45, fin_rim_trim=2, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "akahire": dict(name="アカヒレ", length=0.035, width=0.5, fin_rim_trim=2, pect_solid="all", snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "penguintetra": dict(name="ペンギンテトラ", length=0.055, width=0.45, tight_body=True, solid_fins=True, fin_open=6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "youkihi": dict(name="楊貴妃メダカ", length=0.035, width=0.6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "koi_ogon": dict(name="錦鯉（黄金）", length=0.55, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "koi_showa": dict(name="錦鯉（昭和三色）", length=0.55, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "wakasagi": dict(name="ワカサギ", length=0.11, width=0.6, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 2026-12-20 グループB：承認画像から構築。width=0.6 は体高の低い細長い体で断面が丸いため既存値を維持
    "oyanirami": dict(name="オヤニラミ", length=0.12, width=0.40, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.85, 0.6), subdiv=(300, 32), fin=(1.4, 1.4)), img_q=72),  # 2026-12-20 グループB：承認画像から構築 # 手作り _nofins（2026-12-20、build-b/work/make_nofins.py）：自動下ごしらえが額をヒレ扱い（頭の薄板）し背・臀ビレ全体を体に入れた（厚み化・hi 6712三角形/632KB）ため、額を復元し背・臀ビレ基底線で分離。tri_k/img_q は予算超過の軽量化。正面形監査（2026-12-20）：実物は幅÷体高0.30〜0.40の高体高側扁。0.45は上限超えのため width=0.40 に修正
    "iwana": dict(name="イワナ", length=0.28, width=0.42, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "hokke": dict(name="ホッケ", length=0.35, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "ishigakidai": dict(name="イシガキダイ", length=0.4, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.88, 0.714), subdiv=(300, 27))),
    # クエ（2026-12-02 使う人「体の柄だけおかしいからこの画像のを参考にして柄だけ変えて、色合いとかは、今のままで」）：形は前の画像（kue_base）から、
    # 柄は Codex が同じ輪郭で描き直した kue.png から（gen_recolor.sh に見本の画像 refs/fish/kue_pattern_ref.png を渡した。前の画像は refs/fish/old/kue_pattern1/）
    "kue": dict(photo_from="kue_base", name="クエ", length=0.6, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "shimaaji": dict(name="シマアジ", length=0.4, width=0.45, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "napoleon": dict(name="メガネモチノウオ", length=0.75, width=0.48, **NEW_FISH, tri_k=dict(ring=(1.0, 0.8), subdiv=(300, 27)), swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch3欠陥修正 2026-12-13）：手作り nofins（refs/fish/napoleon_nofins.png。batch3fix/make_hand_nofins3.py）と併用が必須。背びれ・しりびれの後端が胴の輪郭に埋まって届かず、糸状の先だけが浮いた断片になっていたのを、後端をひれの板にして解消（未被覆 2.17% → 0.54%）。tail_lobes=True で板同士の重なりによる糸状部の黒化も解消。tri_k は lo が 1,044 三角形と上限超過したための体だけ削減（hi は不変）。atlas=1 は rollout-batch3-info 由来だが NEW_FISH の atlas=2 と重複するため辞書の後で上書き（下記）
    "mongara": dict(name="モンガラカワハギ", length=0.3, width=0.4, **NEW_FISH, solid_fins=True, loose_mask=True, sec=(0.7, 0.7), horn=dict(line=[[533, 10], [505, 195]]), fin_close=20, fin_border=22, tight_body=True, solid_close=5, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "hatatate": dict(name="ハタタテハゼ", length=0.07, width=0.5, **NEW_FISH, solid_fins=True, loose_mask=True, tight_body=True, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "debasuzume": dict(name="デバスズメダイ", length=0.07, width=0.4, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "fueyakko": dict(name="フエヤッコダイ", length=0.18, width=0.28, tight_body=True, belly_clip=True, fit_trim=0.022, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.926, 0.5), subdiv=(300, 32))),
    "togecho": dict(name="トゲチョウチョウウオ", length=0.18, width=0.3, **NEW_FISH, solid_fins=True, solid_close=3, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "abeny": dict(name="アベニーパファー", length=0.025, width=0.6, snout_keep=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "electricyellow": dict(name="エレクトリックイエロー", length=0.09, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "germanram": dict(name="ジャーマン・ブルー・ラム", length=0.06, width=0.4, **NEW_FISH, solid_fins=True, solid_close=3, body_clip=40, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "oscar": dict(name="オスカー", length=0.25, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "clownloach": dict(name="クラウンローチ", length=0.12, width=0.5, **NEW_FISH, solid_fins=True, loose_mask=True, tight_body=True, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "sterbai": dict(name="コリドラス・ステルバイ", length=0.055, width=0.6, **NEW_FISH, solid_fins=True, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "sumatra": dict(name="スマトラ", length=0.06, width=0.4, **NEW_FISH, solid_fins=True, solid_close=3, body_clip=40, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 32)), img_q=80),  # 2026-12-20 グループB：承認画像から構築 # tri_k/img_q（2026-12-20）：初回 lo 1036三角形・hi 486KB 超過の軽量化
    "zebradanio": dict(name="ゼブラダニオ", length=0.045, width=0.5, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "espei": dict(name="ラスボラ・エスパエ", length=0.035, width=0.4, **NEW_FISH, drop_thin=10, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "dwarfgourami": dict(name="ドワーフグラミー", length=0.06, width=0.35, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "blackmolly": dict(name="ブラックモーリー", length=0.065, width=0.45, fin_rim_trim=2, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "glowlight": dict(name="グローライトテトラ", length=0.035, width=0.45, fin_rim_trim=2, pect_solid="all", snout_keep=True, pect_img_solid=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "koi_kohaku": dict(name="錦鯉（紅白）", length=0.5, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "nijimasu": dict(name="ニジマス", length=0.3, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=76),  # 2026-12-20 グループB：承認画像から構築。width=0.5 はマス類の丸い断面に合わせ既存値を維持 # img_q（2026-12-20）：初回 hi 514KB・lo 370KB 超過の軽量化（小黒点で圧縮が効かない）
    "kinmedai": dict(name="キンメダイ", length=0.35, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),
    "sanma": dict(name="サンマ", length=0.3, width=0.6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 2026-12-20 グループC：承認画像を配置。width は複数角度の実物写真で楕円断面（やや側扁寄りの中間型）と確認し 0.5→0.60。fin_sep/tail_grad/pect_base_clamp はサンプル基準の適用
    "kuromaguro": dict(name="クロマグロ", length=0.9, width=0.6, solid_fins=True, loose_mask=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "kanpachi": dict(name="カンパチ", length=0.55, width=0.45, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "rurisuzume": dict(name="ルリスズメダイ", length=0.07, width=0.4, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    # タテジマキンチャクダイ（2026-12-02 使う人「背びれの切れ端が独立してる」）：tail_lobes。背びれの後ろの端が尾の付け根より後ろまで伸び、
    # 付け根で切った端が尾びれの板の 1 枚になって、背びれと縦のすき間で離れていた
    "tatejima": dict(name="タテジマキンチャクダイ", length=0.30, width=0.35, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "kiirohagi": dict(name="キイロハギ", length=0.18, width=0.28, snout_keep=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.604), subdiv=(300, 32))),
    "nanyouhagi": dict(name="ナンヨウハギ", length=0.25, width=0.35, tight_body=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "piranha": dict(name="ピラニア・ナッテリー", length=0.25, width=0.45, solid_fins=True, loose_mask=True, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "plush_blue": dict(name="ぬいぐるみのディスカス・青", length=0.175, width=0.45, solid_fins=True, **{**NEW_FISH, "pect_img": None, "fin_no_white": False}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "plush_turq": dict(name="ぬいぐるみのディスカス・赤", length=0.19, width=0.45, solid_fins=True, **{**NEW_FISH, "pect_img": None, "fin_no_white": False}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "plush_tetra": dict(name="ぬいぐるみのカージナルテトラ", length=0.072, width=0.8, solid_fins=True, **{**NEW_FISH, "pect_img": None, "fin_no_white": False}, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "oikawa_female": dict(name="オイカワ（メス）", length=0.11, width=0.5, tight_body=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "oikawa_male": dict(name="オイカワ（オス・婚姻色）", length=0.14, width=0.5, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "discus_turq": dict(name="ディスカス（レッドターコイズ）", length=0.15, width=0.3, body_clip=40, fin_rim_trim=2, anal_cut=[[1125, 510], [1132, 532], [1150, 545], [1170, 560], [1190, 578], [1203, 598], [1215, 620], [1220, 660], [1220, 800]], anal_full=True, snout_keep=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "discus_red": dict(name="ディスカス（レッドメロン）", length=0.15, width=0.3, body_clip=40, fin_rim_trim=2, anal_cut=[[1080, 500], [1090, 525], [1115, 545], [1142, 570], [1170, 590], [1188, 605], [1205, 640], [1205, 820]], anal_full=True, snout_keep=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "discus_blue": dict(name="ディスカス（ブルーダイヤモンド）", length=0.15, width=0.3, body_clip=40, fin_rim_trim=2, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "discus": dict(name="ディスカス（ヘッケル）", length=0.15, width=0.25, body_clip=40, fin_rim_trim=2, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 32)), img_q=72, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),  # 2026-12-20 試作バッチ：discus_blue の借用（ヘッケルディスカスの承認画像から）。tri_k/img_q は初回構築の予算超過（hi 533KB・lo 944三角形/390KB）の軽量化。正面形監査（2026-12-20）：実物は幅÷体高0.1〜0.2の極端な側扁（写真推定）。工場の最薄クラス下限域として width=0.25 に修正
    "cardinal": dict(name="カージナルテトラ", length=0.04, width=0.6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "platy": dict(name="プラティ", length=0.05, width=0.65, fin_rim_trim=2, fin_rows=320, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "ramynose": dict(name="ラミーノーズテトラ", length=0.045, width=0.6, solid_fins=True, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "neontetra": dict(name="ネオンテトラ", length=0.035, width=0.6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "yamame": dict(name="ヤマメ", length=0.20, width=0.48, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=84),  # 2026-12-20 グループB：承認画像（陸封型・パーマーク明瞭）に素材差し替え。旧素材向け yamame_pect.json は画素座標が新素材と合わないため build-b/backup-refs へ退避し自動判定で構築 # img_q（2026-12-20）：承認画像での再構築で hi 462KB 超過の軽量化。正面形監査（2026-12-20）：実物の幅÷体高は同属推定で0.45〜0.55。0.42は下限未満のため width=0.48 に修正
    # ヤリタナゴ（2026-12-03 使う人が本物の画像を見せて「ヤリタナゴの色はこんな感じ」）：形は前の画像（yaritanago_base）から、色は recolor_fish.sh で描き直した画像から
    # （2026-12-03 使う人「この突起（下あごの先）とヤリタナゴの胸鰭が若干下めになってるからあとちょっとだけ上げて」「胸鰭の動きもおかしい。普通の魚みたいに動くように」）
    # snout_keep：口先の上の体を唇の線の 0.6mm 下へつぶすと（flattenAhead）、9cm の魚では下あごの先から下へ刃のような突起になった。
    # pect_own：横の画像の胸びれの付け根がお腹の丸み（体の高さの 82%）にあり、胸びれが体の横へ開かずお腹の下で振り子のように振れた
    "yaritanago": dict(photo_from="yaritanago_base", name="ヤリタナゴ", length=0.09, width=0.45, body_open=4, snout_keep=True, pect_own=dict(y=0.7, angle=-20), **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "motsugo": dict(name="モツゴ", length=0.08, width=0.6, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16])),
    "medaka": dict(solid_fins=True, solid_close=5, name="メダカ（ヒメダカ）", length=0.035, width=0.3, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.823), subdiv=(300, 32))),  # ヒレの穴修正2 2026-12-15: 尾びれ・尻びれの白点状の穴。solid_fins+solid_close=5
    "ayu": dict(name="鮎", length=0.16, width=0.3, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "pandacory": dict(name="コリドラス・パンダ", length=0.05, width=0.7, body_open=8, solid_fins=True, solid_close=5, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "dojou": dict(name="ドジョウ", length=0.12, width=0.33, body_open=8, **NEW_FISH, swim=dict(lam=0.7, freq=2.2, amp=0.9, env=[0.05, 0.0, 0.14]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "namazu": dict(name="ナマズ", length=0.50, width=0.8, body_open=6, fin_rim_trim=2, snout_keep=True, head_wide=dict(k=1.4, end=0.5), **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "blackbass": dict(name="ブラックバス", length=0.35, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=76),  # 2026-12-20 グループB：承認画像から構築。width=0.5 は大きな頭と太い体に合わせ既存値を維持 # img_q（2026-12-20）：初回 hi 553KB・lo 392KB 超過の軽量化
    "yoshinobori": dict(name="ヨシノボリ", length=0.07, width=0.8, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16])),
    "wakin": dict(name="金魚（和金）", length=0.18, width=0.45, **NEW_FISH, snout_keep=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "ginbuna": dict(name="ギンブナ", length=0.20, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    # 錦鯉（2026-12-02 使う人「尾びれに謎の黒いものがついてる」）：tight_clip を外す。列ごとに埋めた魚の形で体を切ると、尾の付け根の上で体が
    # 尾びれの前の縁より上の背景まで角のように出て（15 画素）、背景の暗い色が尾の付け根の上に黒いかけらとして付いた
    "nishikigoi": dict(name="ネンブツダイ", length=0.10, width=0.36, tight_body=True, **{**NEW_FISH, "tight_clip": False}, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "kasago":  dict(name="カサゴ", length=0.22, width=0.5, swim=dict(lam=0.9, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), eye_fill=True, eye_dome=0.4, eye_back_hide=True),  # 2026-12-21 A2.5サンプル見比べ：旧エントリで eye_fill/eye_dome が無く、目玉が体のUV（非線形）を読んで潰れ＋体の写真の目と二重に見えた。NEW_FISH の目まわりの3キーだけを追加（他キーは影響範囲が広いので入れない）
    "sawara":  dict(name="サワラ", length=0.80, width=0.62, swim=dict(lam=1.05, freq=1.5, amp=0.7, env=[0.01, -0.06, 0.15])),
    "hiramasa": dict(name="ヒラマサ", length=0.90, width=0.58, pect_up=0.019, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15])),
    "magochi": dict(name="マゴチ", length=0.45, width=1.25, solid_fins=True, swim=dict(lam=0.85, freq=1.3, amp=0.65, env=[0.03, -0.06, 0.14]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "kurodai": dict(name="クロダイ", length=0.40, width=0.42, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "madai":   dict(name="マダイ", length=0.45, width=0.38, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1, 0.8), fin=(1, 1.3))),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "kihada":  dict(name="キハダ", length=1.00, width=0.70, solid_fins=True, loose_mask=True, finlets=True, swim=dict(lam=1.2, freq=1.6, amp=0.6, env=[0.005, -0.04, 0.14])),
    "onagagure": dict(name="尾長グレ", length=0.45, width=0.42, tail_thin=0.85, tail_overlap=8, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "kuchibuto": dict(tight_body=True, name="口太グレ", length=0.40, width=0.42, tail_thin=0.85, tail_overlap=8, solid_fins=True, loose_mask=True, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    "shibudai": dict(name="シブダイ", length=0.40, width=0.45, tail_overlap=8, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),
    # 2026-11-28 MANUAL.md で作り直し（public/fish/v2/。前の glb は public/fish/katakuchi.glb（組み立ての魚から書き出したもの）のまま）
    "katakuchi": dict(name="カタクチイワシ", length=0.13, width=0.75, tight_body=True, **NEW_FISH, snout_keep=True, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16])),
    "kue": dict(name="クエ", length=1.2, width=0.7, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tri_k=dict(ring=(1, 0.87), fin=(1, 1.16))),  # 上書き: キット同梱の kue（photo_from=kue_base）を無効化  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離後の再構築で三角形数が上限超過のため tri_k を調整
    "tsubameuo": dict(name="ツバメウオ", length=0.5, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.769), subdiv=(300, 32))),  # 上書き: キット同梱エントリとの重複を無効化
    "kyusen": dict(name="キュウセン", length=0.25, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.803), subdiv=(300, 32))),  # 上書き: キット同梱エントリとの重複を無効化
    "kobudai": dict(name="コブダイ", length=0.9, width=0.52, **NEW_FISH, profile_peaks=True, tip_plates=True, tail_lim=0.04, img_q=80, tri_k=dict(ring=(0.95, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 上書き: キット同梱エントリとの重複を無効化。tri_k（SF-1 2026-12-13）：seamfix 再構築で hi 6084・lo 1044 が三角形上限超え。輪を hi 38・lo 10 にして体だけ削減（輪の点数は偶数にする：奇数だと腹側の輪郭が痩せる）
    "mahata": dict(name="マハタ", length=0.8, width=0.52, **NEW_FISH, profile_peaks=True, tip_plates=True, tri_k=dict(ring=(1.0, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.3, end=0.4)),  # 上書き: キット同梱エントリとの重複を無効化。tri_k（SF-1 2026-12-13）：seamfix 再構築で lo 1082 が三角形上限 900 超え（hi 5372 は上限内）。lo の輪を 10 にして体だけ削減（輪 11＝奇数だと腹側の輪郭が痩せて未被覆が増えるため、輪の点数は偶数にする）
    "kurodai": dict(name="クロダイ", length=0.4, width=0.38, solid_fins=True, fin_close=8, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=84, tri_k=dict(ring=(1, 0.92), fin=(1, 1.1))),  # 上書き: キット同梱エントリとの重複を無効化。fix2 2026-12-12: 腹びれ plate アルファの穴を solid_fins で閉じる  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離後の再構築で三角形数が上限超過のため tri_k を調整
    "shirogisu": dict(name="シロギス", length=0.2, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 上書き: キット同梱エントリとの重複を無効化
    "sawara": dict(name="サワラ", length=0.9, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # 上書き: キット同梱エントリとの重複を無効化
    "kinmedai": dict(name="キンメダイ", length=0.4, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # 上書き: キット同梱エントリとの重複を無効化
    "akanehanagoi": dict(name="アカネハナゴイ", length=0.09, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.894), subdiv=(300, 32))),  # 上書き: キット同梱エントリとの重複を無効化
    "torafugu": dict(name="トラフグ", length=0.5, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 上書き: キット同梱エントリとの重複を無効化
    "tatejima": dict(name="タテジマキンチャクダイ", length=0.32, width=0.3, img_q=80, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 上書き: キット同梱エントリとの重複を無効化。img_q=80（フォルム修正第2便 2026-12-15）：手作り nofins 再構築で hi 466KB が上限 450KB 超過のため
    "honsomewake": dict(name="ホンソメワケベラ", length=0.09, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 上書き: キット同梱エントリとの重複を無効化
    "harisenbon": dict(name="ハリセンボン", length=0.3, width=0.8, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 上書き: キット同梱エントリとの重複を無効化
    "nejirinbou": dict(name="ネジリンボウ", length=0.06, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.776), subdiv=(300, 32))),
    "datehaze": dict(name="ダテハゼ", length=0.09, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "yanodatehaze": dict(name="ヤノダテハゼ", length=0.1, width=0.621, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "akahachihaze": dict(name="アカハチハゼ", length=0.14, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "itohikihaze": dict(name="イトヒキハゼ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.92, 0.786), subdiv=(300, 32))),
    "kaeruuo": dict(name="カエルウオ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "futairo": dict(name="フタイロカエルウオ", length=0.08, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "hikarikinme": dict(name="ヒカリキンメダイ", length=0.2, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "teresu": dict(name="テンス", length=0.3, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.872), subdiv=(300, 32))),
    "kanpachi": dict(name="カンパチ", length=1.0, width=0.6, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "isomaguro": dict(name="イソマグロ", length=1.2, width=0.65, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kihada": dict(name="キハダ", length=1.6, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "mebachi": dict(name="メバチ", length=1.6, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "katakuchi": dict(name="カタクチイワシ", length=0.12, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "masaba": dict(name="マサバ", length=0.4, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "hirenagakanpachi": dict(name="ヒレナガカンパチ", length=1.0, width=0.45, **NEW_FISH, tri_k=dict(ring=(1.0, 0.857), subdiv=(300, 32)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # 恒久化（batch2欠陥修正 2026-12-13）：crafted_tail=False は辞書の後で上書き（下記）。tri_k は rollout-batch2-info の _extra_cfg 由来（欠陥修正ビルドの実効値を SPECIES に集約）
    "yokoeso": dict(name="ヨコエソ", length=0.12, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "shinkaikusauo": dict(name="シンカイクサウオ", length=0.25, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "noro": dict(name="ノロゲンゲ", length=0.3, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "ginmedai": dict(name="ギンメダイ", length=0.3, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "medai": dict(name="メダイ", length=0.7, width=0.62, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "mehikari": dict(loose_mask=True, solid_fins=True, fin_close=8, name="アオメエソ", length=0.15, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # ヒレの穴修正2 2026-12-15: 背びれ膜が背景に近く脱落、尾びれに穴。loose_mask+solid_fins+fin_close=8 で復元
    "kinmemodoki2": dict(name="キンメモドキ（深場）", length=0.08, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "sarasagonbe": dict(name="サラサゴンベ", length=0.07, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.872, 0.5), subdiv=(300, 32)), img_q=81),
    "isogonbe": dict(name="イソゴンベ", length=0.12, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),
    "kinchakuhagi": dict(name="ミヤコテングハギ", length=0.4, width=0.45, fin_close=8, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 2026-12-21：素材の傾き（体軸+11.0°）を水平化して差し替え（旧素材は pre-level-20261221-kinchakuhagi.png、_pect.json は同一回転で座標変換）。水平化後の再構築で尾びれに四角い黒い切れ込みが出たが fin_close=8 で解消（マダラの先例。詳細 build-kinchakuhagi/report.md）
    "nannyoukinme": dict(name="ナンヨウキンメ", length=0.25, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "aobudai2": dict(name="ナガブダイ", length=0.6, width=0.52, **NEW_FISH, tri_k=dict(ring=(0.95, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # fix2 2026-12-12: aobudai と同じ尾の後ろの薄い黒い板 → 2026-12-13 に _trim_tail_slab の共通修正で解消  # 2026-12-14 頭付近の模様修正（手作り _nofins で付け根補正・再構築）に伴う予算調整
    "sujihagi": dict(name="スジクロハギ", length=0.3, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "hanagonbe": dict(name="ハナゴンベ", length=0.1, width=0.38, tri_k=dict(ring=(0.95, 0.857), subdiv=(300, 27)), **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # tri_k（DD-4 2026-12-13）：hi 6128・lo 1138 が三角形上限（6000・900）超え。輪を hi 38・lo 12 に、lo の細分上限を 27 にして収める
    "nijiginpo": dict(name="オウゴンニジギンポ", length=0.08, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "sujiyakko": dict(name="タテジマヤッコ", length=0.22, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "yuuzen": dict(name="ユウゼン", length=0.15, width=0.3, img_q=55, tri_k=dict(ring=(0.95, 0.857), subdiv=(300, 27)), **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # tri_k（DD-4 2026-12-13）：hi 6166・lo 1100 が三角形上限（6000・900）超え。輪を hi 38・lo 12 に、lo の細分上限を 27 にして収める。img_q=55（2026-12-13、DD-2）：細かい斑点模様でテクスチャが 421KB あり GLB が 600KB になった。q55 で hi 443KB / lo 268KB に収まる（q88 比 PSNR 31.8dB、見た目の差はごくわずか）
    "renten2": dict(name="ニシキヤッコ（幼魚）", length=0.06, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "kurohoshi": dict(name="クロホシイシモチ", length=0.08, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "suzumedai": dict(name="スズメダイ", length=0.12, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    # 2026-12-12 新規A承認62種のうち未登録52種（widthは画像目視＋実物体形から推定、swimは近縁・近体形種から借用）
    "aburabouzu": dict(name="アブラボウズ", length=1.5, width=0.48, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: suzuki（大型で体高・厚みとも大きい）
    "aburahaya": dict(name="アブラハヤ", length=0.1, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kawamutsu（標準的な小形コイ科）
    "adeyakko": dict(name="アデヤッコ", length=0.35, width=0.378, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=76, tri_k=dict(ring=(1.0, 0.852), subdiv=(300, 32))),  # swim借用: tatejima（キンチャクダイ科・体高が高く薄い）
    "akaei2": dict(name="ホウセキキントキ", length=0.35, width=0.45, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16])),  # swim借用: mebaru（標準的な体形のキントキダイ科）
    "akahochibi": dict(name="オオスジイシモチ", length=0.09, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kurohoshi（テンジクダイ科）
    "akame": dict(name="アカメ", length=0.7, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.875), subdiv=(300, 32)), img_q=81),  # swim借用: suzuki（大型スズキ型）
    "akamongara": dict(name="アカモンガラ", length=0.3, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: tatejima（モンガラカワハギ科・側扁）。バッチ4欠陥修正 2026-12-15：尾びれ上下の糸状伸長部に黒い横帯（尾びれピースへの base_fill 多重化、shiira と同型）。tail_lobes で足す範囲をピース近傍に絞る
    "akasasanoha": dict(name="アカササノハベラ", length=0.2, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.821), subdiv=(300, 32))),  # swim借用: mebaru（標準的なベラ科）
    "akebonohaze": dict(name="アケボノハゼ", length=0.08, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.806), subdiv=(300, 32))),  # swim借用: nijiginpo（細長いハゼ科）
    "amimehagi": dict(name="アミメハギ", length=0.06, width=0.28, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 32))),  # swim借用: kawahagi（カワハギ科・薄い）
    "aobasuzu": dict(name="アオバスズメダイ", length=0.09, width=0.32, **NEW_FISH, swim=dict(lam=0.95, freq=2.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.857))),  # swim借用: chromis（小形スズメダイ科）。バッチ4欠陥修正 2026-12-15：背びれ後端の黒い帯（後端ピースが尾びれ扱い、sumirenaga と同型）。tail_lobes で背びれ側へつなぎ直す
    "aobudai-sleep": dict(name="ブダイ（寝袋）", length=0.5, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: aobudai2（ブダイ科・厚みあり）
    "aochibiki": dict(name="アオチビキ", length=0.9, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kasumiaji（流線型のフエダイ科）
    "ayameebisu": dict(name="アヤメエビス", length=0.2, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 27))),  # swim借用: mebaru（標準的なイットウダイ科）
    "azahata": dict(name="アザハタ", length=0.5, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.828, 0.714), subdiv=(300, 27), fin=(1.1, 1))),  # swim借用: akahata（ハタ科）。バッチ4欠陥（尾柄の黒い縦スリット）は 2026-12-15 に tail_overlap/tail_lim/tail_thin/tail_lobes を試したがいずれも無効（体の後端ロフトの段差リングが原因と特定）。未修正のまま残存。batch4-resume-report.md 参照  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "bara-fuedai": dict(name="バラフエダイ", length=0.7, width=0.45, **NEW_FISH, img_q=88, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 32))),  # swim借用: madai（フエダイ科）。2026-12-14 頭付近の模様修正: 手作り _nofins で背びれ付け根と頭の輪郭を補正し再構築。体が戻って上限超え（6050三角形・451.7KB）のため ring と img_q で調整
    "basyou": dict(name="バショウカジキ", length=2.6, width=0.48, solid_fins=True, fin_close=8, fin_loose_box=[740, 130, 1560, 590], **NEW_FISH, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: buri（カジキ類・断面は丸く高速遊泳）。ヒレの穴修正 2026-12-15: 帆の膜が背景に近くマスクから縞状に脱落し大きな穴。solid_fins+fin_close=8+fin_loose_box（帆の範囲だけゆるい判定）で復元。loose_mask 全体は背景のむらを拾うため不可
    "blacksmith": dict(name="ブラックスミス", length=0.2, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.855, 0.714), subdiv=(300, 27), fin=(1.12, 1)), img_q=80),  # swim借用: kurosuzu（スズメダイ科）  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k/img_q を調整
    "blueholeanthias": dict(name="フタイロハナゴイ", length=0.1, width=0.38, **NEW_FISH, tri_k=dict(ring=(1.0, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: hanagoi（ハナダイ科）  # 2026-12-14 頭付近の模様修正（手作り _nofins で付け根補正・再構築）に伴う予算調整。バッチ4欠陥修正 2026-12-15：尾びれ上葉の黒い帯（尾びれピースへの base_fill 多重化）。tail_lobes で足す範囲をピース近傍に絞る
    "coelacanth": dict(name="シーラカンス", length=1.8, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),  # swim借用: gt（太く丸い大型魚・緩慢な遊泳）
    "dainangin": dict(name="ダイナンギンポ", length=0.25, width=0.45, **NEW_FISH, swim=dict(lam=0.7, freq=2.2, amp=0.9, env=[0.05, 0.0, 0.14])),  # swim借用: dojou（ウナギ状に細長く波打つ）
    "daitoukaji": dict(name="ヨコスジカジカ", length=0.3, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 32))),  # swim借用: haokoze（カジカ科・頭部が太い底生魚）
    "dangouo": dict(name="ダンゴウオ", length=0.03, width=0.58, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.714), subdiv=(300, 27))),  # swim借用: haokoze（球形に近いダンゴウオ科）
    "dekobugaraa": dict(name="オハグロベラ", length=0.15, width=0.36, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 27))),  # swim借用: mebaru（標準的なベラ科）
    "dokutsubeni": dict(name="オキナワベニハゼ", length=0.03, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.887), subdiv=(300, 32))),  # swim借用: nijiginpo（小形ハゼ科）
    "dunkleosteus": dict(name="ダンクルオステウス", length=6.0, width=0.52, pect_solid="all", loose_mask=True, solid_fins=True, fin_close=8, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: gt（装甲で太い大型魚）。fix2 2026-12-12: 胸びれ膜の淡色斑でのアルファ脱落を pect_solid+solid_fins で解消。ヒレの穴修正 2026-12-15: 胸びれの灰色膜が背景に近く輪郭内でも形が抜けたため loose_mask 追加＋pect_solid="all"
    "ezomebaru": dict(name="エゾメバル", length=0.2, width=0.48, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 32))),  # swim借用: mebaru（メバル属）
    "fuusenuo": dict(name="フウセンウオ", length=0.08, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # swim借用: haokoze（球形のフウセンウオ科）
    "gengorobuna": dict(name="ゲンゴロウブナ", length=0.35, width=0.38, loose_mask=True, solid_fins=True, fin_close=8, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: madai（体高の高いフナ・側扁） # ヒレの穴修正3 2026-12-15: 背びれの条間の膜が背景に近くマスクから脱落し上部がちぎれ断片化。loose_mask+solid_fins+fin_close=8 で復元（gt の先例）
    "giantkelpfish": dict(name="ジャイアントケルプフィッシュ", length=0.4, width=0.28, **NEW_FISH, swim=dict(lam=0.7, freq=2.2, amp=0.9, env=[0.05, 0.0, 0.14]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: dojou（刃状に側扁し波打つ）
    "giantseabass": dict(name="ジャイアントシーバス", length=2.0, width=0.55, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.857))),  # swim借用: suzuki（大型で厚みが大きい）
    "gigi": dict(loose_mask=True, solid_fins=True, fin_close=8, name="ギギ", length=0.25, width=0.53, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.35, end=0.45)),  # swim借用: mebaru（ナマズ類・断面が丸い）。バッチ4欠陥修正 2026-12-15：尾びれ膜に複数の穴（膜が背景に近くマスクから脱落、isoginpo と同型）。loose_mask+solid_fins+fin_close=8 で復元。あわせて脂びれ・尻びれを横切る黒い帯（ピースへの base_fill 多重化）を tail_lobes で解消
    "ginzake": dict(name="ギンザケ", length=0.6, width=0.45, **NEW_FISH, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: buri（サケ科・流線型）
    "gisukajika": dict(name="ギスカジカ", length=0.3, width=0.62, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # swim借用: haokoze（カジカ科・頭部が太い底生魚）
    "gomaaigo": dict(name="ゴマアイゴ", length=0.35, width=0.35, **NEW_FISH, img_q=80, tri_k=dict(st=(1.0, 0.8), ring=(0.95, 0.714)), swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),  # swim借用: aigo（アイゴ科・側扁）  # 2026-12-14 頭付近の模様修正（手作り _nofins で付け根補正・再構築）に伴う予算調整
    "hebiginpo": dict(name="ヘビギンポ", length=0.05, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: yaeyamaginpo（ギンポ科）
    "higehagi": dict(name="ヒゲハギ", length=0.25, width=0.27, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.714), subdiv=(300, 27))),  # swim借用: kawahagi（カワハギ科・薄い）
    "hiiragi": dict(name="ヒイラギ", length=0.12, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # swim借用: fuurai（ヒイラギ科・体高が高く薄い）
    "himefuedai": dict(name="ヒメフエダイ", length=0.4, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.854, 0.617), subdiv=(300, 32)), img_q=83),  # swim借用: madai（フエダイ科）
    "hoteiuo": dict(name="ホテイウオ", length=0.3, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 27))),  # swim借用: haokoze（球形のダンゴウオ科）
    "hounenneso": dict(name="ホウネンエソ", length=0.06, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 32))),  # swim借用: fuurai（斧形で極端に薄いムネエソ科）
    "isoginpo": dict(loose_mask=True, solid_fins=True, fin_close=8, name="イソギンポ", length=0.07, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # swim借用: yaeyamaginpo（ギンポ科）  # ヒレの穴修正2 2026-12-15: 背びれ・尻びれ・尾びれの半透明膜が灰色背景に近くほぼ脱落。loose_mask+solid_fins+fin_close=8 で復元
    "isokasago": dict(name="イソカサゴ", length=0.1, width=0.52, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.901, 0.839), subdiv=(300, 32)), img_q=68),  # swim借用: haokoze（フサカサゴ科・太い底生魚）
    "itohikibera": dict(name="イトヒキベラ", length=0.12, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # swim借用: nijiginpo（細長いベラ科）
    "kajika": dict(name="カジカ", length=0.12, width=0.535, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # swim借用: haokoze（カジカ科・頭部が太い底生魚）
    "karafutomasu": dict(name="カラフトマス", length=0.55, width=0.45, **NEW_FISH, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: buri（サケ科・流線型）
    "kasagoaka": dict(name="ウッカリカサゴ", length=0.3, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.714), subdiv=(300, 27))),  # swim借用: akahata（カサゴ類）
    "kawayoshinobori": dict(name="カワヨシノボリ", length=0.05, width=0.41, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),  # swim借用: nijiginpo（ハゼ科・やや丸い）
    "kelpbass": dict(name="ケルプバス", length=0.5, width=0.44, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.714), subdiv=(300, 27))),  # swim借用: isaki（標準的なスズキ型）
    "kelpgreenling": dict(name="ペインテッドグリーンリング", length=0.2, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.696), subdiv=(300, 32)), img_q=70),  # swim借用: mebaru（アイナメ科）
    "kelprockfish": dict(name="ケルプロックフィッシュ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.653), subdiv=(300, 32)), img_q=81),  # swim借用: mebaru（メバル属）
    "kelpsurfperch": dict(name="ブラックパーチ", length=0.3, width=0.33, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.714), subdiv=(300, 32))),  # swim借用: madai（体高の高いウミタナゴ科・側扁）
    "gomafuedai": dict(name="ゴマフエダイ", length=0.3, width=0.4, **NEW_FISH, img_q=84, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32))),  # swim借用: madai（フエダイ科・標準的なフエダイ型）
    "himetsubameuo": dict(name="ヒメツバメウオ", length=0.2, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: tatejima（ヒメツバメウオ科・体高が高く薄い円盤状）
    "hirenagasuzu": dict(name="ヒレナガスズメダイ", length=0.12, width=0.34, **NEW_FISH, swim=dict(lam=0.95, freq=2.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: chromis（スズメダイ科幼魚・体高やや高め）
    "hoshikaiwari": dict(name="ホシカイワリ", length=0.8, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kasumiaji（アジ科・流線型で断面は丸みあり）
    "ikegatsuo": dict(name="イケカツオ", length=0.6, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15])),  # swim借用: buri（サバ科・流線型の高速遊泳魚）
    "ishigakidai2": dict(name="コショウダイ", length=0.5, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.91, 0.669), subdiv=(300, 32)), img_q=84),  # swim借用: madai（イサキ科コショウダイ・厚みのある標準型）
    "kappore": dict(name="カッポレ", length=0.8, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kasumiaji（アジ科・体高が高く側扁気味）
    # --- BC trial 2026-12-12 (Muse) ---
    "whitetip": dict(name="ネムリブカ", length=1.5, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "stingray": dict(name="アカエイ", length=0.9, width=0.12, flat=True, ray=True, long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "reefstingray": dict(name="ルリホシエイ", length=1.2, width=0.12, flat=True, ray=True, flat_eyes=[(202, 518, 26), (202, 678, 26)], long_body=1.6, no_pect=True, fin_rows=320, tri_k=dict(ring=(0.94, 0.85), subdiv=(300, 32), fin=(1.2, 1.2)), img_q=78, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),  # 2026-12-20 試作バッチ：stingray の作り方に合わせ真上図から。flat_eyes は承認画像（1792x1344）の実測。tri_k/img_q は初回構築の hi 6114三角形/497KB 超過の軽量化
    "manta": dict(name="オニイトマキエイ", length=4.2, width=0.12, flat=True, ray=True, flat_eyes=[(380, 961, 14), (380, 585, 14)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "yakkoei": dict(name="ヤッコエイ", length=0.4, width=0.12, flat=True, ray=True, flat_eyes=[(444, 622, 12), (440, 441, 12)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "madaratobiei": dict(name="マダラトビエイ", length=1.8, width=0.12, flat=True, ray=True, flat_eyes=[(348, 825, 13), (376, 664, 13)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "gangiei": dict(name="ガンギエイ", length=0.9, width=0.12, flat=True, ray=True, flat_eyes=[(483, 700, 12), (481, 566, 12)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "madaraei": dict(name="マダラエイ", length=1.8, width=0.12, flat=True, ray=True, flat_eyes=[(330, 733, 13), (346, 529, 13)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "ushibanatobiei": dict(name="ウシバナトビエイ", length=1.5, width=0.12, flat=True, ray=True, flat_eyes=[(177, 843, 12), (179, 564, 12)], long_body=1.6, no_pect=True, fin_rows=320, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),
    "moray": dict(fin_wrap=True, fin_rim_trim=4, eel_fins=dict(dorsal=0.10, anal=0.47), name="ドクウツボ", length=1.3, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # 2026-12-22 バッチB：素材を後半伸長に編集（全長/体高比 5.5→9.6、fix-batchB/extend_moray.py）＋目の登録を実測 (127,588) に修正（旧値は頭の輪郭外で目ドームが浮く球になっていた）。eel_fins で背ビレ（鰓孔より前から）〜尾〜臀ビレの連続皮褶を再現
    "hanabirautsubo": dict(fin_wrap=True, fin_rim_trim=4, name="ハナビラウツボ", length=0.9, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12
    "torautsubo": dict(fin_wrap=True, fin_rim_trim=4, name="トラウツボ", length=0.9, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12
    "zebrautsubo": dict(fin_wrap=True, fin_rim_trim=4, name="ゼブラウツボ", length=1.0, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12
    "hanahige": dict(fin_wrap=True, fin_rim_trim=4, name="ハナヒゲウツボ", length=0.9, width=0.35, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12
    "ookamiuo": dict(fin_wrap=True, fin_rim_trim=4, name="オオカミウオ", length=1.0, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12
    "akanamada": dict(fin_wrap=True, fin_rim_trim=4, name="アカナマダ", length=0.5, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12
    "oarfish": dict(solid_fins=True, fin_close=8, fin_loose_box=[180, 120, 700, 560], tri_k=dict(st=(0.7, 0.75), fin=(2.6, 4.0)), fin_wrap=True, fin_rim_trim=4, name="リュウグウノツカイ", length=5.5, width=0.3, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075]), img_q=78),  # BC B3 2026-12-12  # ヒレの穴修正2 2026-12-15: 背びれ冠部の断片化。loose_mask 全体は悪化したため fin_loose_box（冠部のみ）+solid_fins+fin_close=8。tri_k/img_q は従来の予算超過（477KB）是正
    "sakegashira": dict(fin_wrap=True, fin_rim_trim=4, name="サケガシラ", length=1.8, width=0.35, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075]), img_q=85),  # BC B3 2026-12-12
    "gardeneel": dict(fin_wrap=True, pect_swallow=True, snout_keep=True, snout_round=2.0, snout_mid=0.62, snout_top=1.8, head_taper=1.5, sec=(0.5, 0.45), crown=7, wrap_uv=True, eye_seg=(32, 16), eye_cap=0.4, eel_fins=dict(dorsal=0.09, anal=0.5), name="チンアナゴ", length=0.38, width=0.95, long_body=3.0, **{**NEW_FISH, "eye_dome": 0.22}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12 chinanago pattern
    "nutaunagi": dict(name="ヌタウナギ", length=0.4, width=0.85, long_body=2.5, no_pect=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),  # BC B3 2026-12-12 no fin_wrap (finless)
    "flounder": dict(name="ヒラメ", length=0.55, width=0.16, flat=True, flat_eyes=[[222, 557, 39], [205, 656, 35]], fin_rows=320, no_pect=True, img_q=76, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.75, freq=1.0, amp=0.55, env=[0.025, -0.03, 0.105])),  # 予算調整（2026-12-21、build-fix-foureyes）：目が4つ監査の再構築で三角形数/容量が上限超過のため
    "magarei": dict(name="マガレイ", length=0.3, width=0.16, flat=True, fin_rows=320, no_pect=True, flat_eyes=[(217, 581, 11), (221, 668, 11)], **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.75, freq=1.0, amp=0.55, env=[0.025, -0.03, 0.105])),  # BC B1 2026-12-12
    # 2026-12-12 新規A残り75種のうち未登録61種（widthは実物体形から推定、swimは近縁・近体形種から借用）
    "kemushikajika": dict(name="ケムシカジカ", length=0.35, width=0.52, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.35, end=0.45), tri_k=dict(ring=(0.88, 0.629), subdiv=(300, 32), fin=(1.15, 1)), img_q=62),  # swim借用: kajika（カジカ科・底生で頭部が大きく厚みがある）  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "kichiji": dict(name="キチジ", length=0.3, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4), img_q=81),  # swim借用: mebaru（メバル属に近い体形）
    "kimiokoze": dict(name="キミオコゼ", length=0.2, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.45), tri_k=dict(ring=(0.549, 0.5), subdiv=(300, 32))),  # swim借用: kasagoaka（オコゼ類・丸く厚い）
    "kinchakudai2": dict(name="タキゲンロクダイ", length=0.14, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.71), subdiv=(300, 32))),  # swim借用: tatejima（キンチャクダイ科・体高が高く薄い）
    "kirinmino": dict(name="キリンミノ", length=0.2, width=0.35, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.4), tri_k=dict(ring=(0.595, 0.46), subdiv=(300, 28)), img_q=62),  # swim借用: minokasago（ミノカサゴ類）
    "kobanaji": dict(name="コバンアジ", length=0.4, width=0.35, loose_mask=True, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kasumiaji（アジ科・側扁） # ヒレの穴修正3 2026-12-15: 尾びれ上葉の白点状の穴。solid_fins+solid_close=5+fin_close=8 で充填し、先端の縁の欠けは loose_mask 追加で復元
    "kobanzame": dict(name="コバンザメ", length=0.6, width=0.35, **NEW_FISH, swim=dict(lam=0.95, freq=1.4, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: suzuki（円筒形に近い流線型）
    "kodai": dict(name="ヘダイ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.629), subdiv=(300, 32))),  # swim借用: madai（タイ科・標準体形）
    "koi": dict(name="コイ", length=0.6, width=0.42, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: nishikigoi（コイ科・厚みがある）
    "kokuhanara": dict(name="コクハンアラ", length=1.0, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4), tri_k=dict(ring=(1.0, 0.72), subdiv=(300, 32))),  # swim借用: mahata（ハタ科・大型で厚い）
    "komai": dict(name="コマイ", length=0.3, width=0.36, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: madara（タラ科）
    "kotohiki": dict(name="コトヒキ", length=0.22, width=0.42, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1, 0.88), fin=(1, 1.15))),  # swim借用: isaki（イサキ科・標準体形）  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離後の再構築で三角形数が上限超過のため tri_k を調整
    "kudagonbe": dict(name="クダゴンベ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.787, 0.527), subdiv=(300, 32)), img_q=71),  # swim借用: kajika（小型底生魚）
    "kujakubera": dict(name="クジャクベラ", length=0.08, width=0.33, solid_fins=True, fin_close=6, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.81, 0.532), subdiv=(300, 32), fin=(0.6, 0.8)), img_q=84),  # swim借用: kyusen（ベラ科・薄い） # 2026-12-20 グループE前半：承認画像（終相雄）に素材差し替え。旧 _pect.json は build-e1/backup-refs へ退避し自動判定で構築。width=0.33 は斜め写真（細身のフラッシャーラス）と矛盾しないため既存値を維持 # solid_fins/fin_close（2026-12-20）：初回構築で背ビレのフィラメント間膜が脱落して板状に割れ、尾の左に浮く断片と尾ビレの白穴が出たため、gt のヒレ穴修正の先例で膜を復元。白穴は解消したが、浮く断片2本と背ビレ膜の分割は残存（loose_mask+fin_close=8 は顎下に暗色アーティファクトが出て悪化したため不採用）。終相雄の極端に長い背ビレフィラメントが標準のヒレ分離の限界を超えていると推定し「個別対応が必要」として build-e1/report.md に経緯を記録
    # 欠陥修正（2026-12-20、build-fix-kujakubera）：(1) 浮く断片2本の実体＝尾柄上方を横切る背ビレフィラメントの細片2本（実測 398px＋350px。面積閾値 0.3% 未満で単独では部品にならない）が、crafted_tail の「体の後ろ端（XB-18px）より後ろの魚画素は全部尾びれの板に入れる」に吸収され、尾びれ板の孤立パッチ（8三角形、テクスチャの大半が透明で線2本だけ見えた）になっていた。crafted_tail=False で吸収を止めて解消（マトウダイ・サザナミヤッコ幼魚と同じ機序）。(2) 背ビレ膜の分割・隙間＝自動下ごしらえの輪郭フィットが軟条背ビレを横切り中央部（x 943-1106）が体側に残り、板側のマスクは外接範囲の 5.7% しかない疎なフィラメント主体で、60px 格子のセル落ちが穴・段差になっていた。手作り _nofins（refs/fish/kujakubera_nofins.png、背ビレ基底線で分離。生成スクリプトは lab-reef/build-fix-kujakubera/work/make_nofins_kujakubera.py）で背ビレ全体（棘条部＋軟条部＋フィラメント）を 1 枚の板にし、tri_k fin=(0.6, 0.8) で格子を細かくしてフィラメント間の切れ込みを再現。修正後 hi 4450三角形/302KB・lo 472三角形/165KB、部品は本体＋背ビレ＋尾ビレ＋目×2 の 5 個で浮き断片なし
    "kumasasa": dict(name="クマササハナムロ", length=0.3, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: takasago（ハナムロ類・紡錘形）
    "kurohoshimanjuu": dict(name="クロホシマンジュウダイ", length=0.25, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.822, 0.5), subdiv=(300, 32)), img_q=72),  # swim借用: tatejima（円盤状で薄い）
    "kuromaguro2": dict(name="ナメダンゴ", length=0.06, width=0.58, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.45), tri_k=dict(ring=(1.0, 0.698), subdiv=(300, 32))),  # swim借用: kajika（ダンゴウオ類・丸い）
    "kurosoi": dict(name="クロソイ", length=0.4, width=0.5, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.3, end=0.4), tri_k=dict(ring=(0.906, 0.587), subdiv=(300, 32)), img_q=78),  # swim借用: mebaru（メバル属）
    "kyuriuo": dict(name="キュウリウオ", length=0.2, width=0.3, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: ayu（細長い）
    "makajiki": dict(name="マカジキ", length=2.5, width=0.42, **NEW_FISH, swim=dict(lam=1.1, freq=1.4, amp=0.7, env=[0.01, -0.06, 0.15]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: karafutomasu（高速回遊魚）
    "manbou": dict(name="マンボウ", length=2.2, width=0.3, loose_mask=True, tri_k=dict(ring=(1.0, 0.62), subdiv=(300, 32)), img_q=80, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: tatejima（円盤状で薄い・低速）。tri_k/img_q（2026-12-20）：承認画像での再構築で hi 464KB・lo 1288三角形が超過のため軽量化。loose_mask/solid_fins 系は舵びれ（尾びれ相当）の淡色膜が明背景に近く脱落し大きな穴になったための充填（gt の前例）。sep_zoff（2026-12-20）：背・しりびれの板が舵びれの板と同一平面で重なり付け根に黒矩形 2 つが出たため、分離板全体を厚み方向へ ±1.2mm ずらして解消
    "manjuishimochi": dict(name="マンジュウイシモチ", length=0.07, width=0.461, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.783, 0.5), subdiv=(300, 32)), img_q=76),  # swim借用: kurohoshi（テンジクダイ科）
    "minamiisuzumi": dict(name="ミナミイスズミ", length=0.4, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.882), subdiv=(300, 32))),  # swim借用: mejina（イスズミ科・側扁）
    "minamikurodai": dict(name="ミナミクロダイ", length=0.3, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.725), subdiv=(300, 32)), img_q=72),  # swim借用: kurodai（タイ科）
    "misujicho": dict(name="ミスジチョウチョウウオ", length=0.13, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.716), subdiv=(300, 32))),  # swim借用: fuurai（チョウチョウウオ科・薄い）
    "murehatatate": dict(name="ムレハタタテダイ", length=0.18, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.933, 0.688), subdiv=(300, 32))),  # swim借用: tatejima（体高が高く薄い）
    "nagahanadai": dict(name="ナガハナダイ", length=0.12, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kingyohanadai（ハナダイ類）
    "nagazueeso": dict(name="ナガヅエエソ", length=0.25, width=0.3, **NEW_FISH, swim=dict(lam=0.85, freq=1.3, amp=0.65, env=[0.03, -0.06, 0.14]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.731), subdiv=(300, 32))),  # swim借用: magochi（底生の細長い体形）
    "nameyakko": dict(name="ナメラヤッコ", length=0.1, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.89, 0.535), subdiv=(300, 32))),  # swim借用: tatejima（ヤッコ類・薄い）
    "nezumigochi": dict(name="ネズミゴチ", length=0.15, width=0.33, **NEW_FISH, swim=dict(lam=0.85, freq=1.3, amp=0.65, env=[0.03, -0.06, 0.14]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=83),  # swim借用: magochi（コチ類・扁平な頭部）
    "nezusuzu": dict(name="ネズスズメダイ", length=0.1, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=2.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.863, 0.585), subdiv=(300, 32))),  # swim借用: chromis（スズメダイ科）
    "nigoi": dict(name="ニゴイ", length=0.4, width=0.42, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kawamutsu（コイ科）
    "nipponbaratanago": dict(name="ニッポンバラタナゴ", length=0.05, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.767), subdiv=(300, 32))),  # swim借用: kawamutsu（コイ科・体高やや高く薄い）
    "nisikiteguri": dict(name="ニシキテグリ", length=0.06, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.949, 0.626), subdiv=(300, 32)), img_q=81),  # swim借用: kajika（底生小型魚）
    "offshoreflying": dict(name="ハマトビウオ", length=0.4, width=0.3, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.708), subdiv=(300, 32))),  # swim借用: tobiuo（トビウオ類・円筒形）
    "oikawa": dict(name="オイカワ", length=0.13, width=0.446, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.751), subdiv=(300, 32)), img_q=79),  # swim借用: kawamutsu（コイ科）
    "ookamiuo2": dict(name="ムスジガジ", length=0.15, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.2, end=0.4)),  # swim借用: kajika（細長い底生魚）
    "opaleye": dict(solid_fins=True, solid_close=5, name="オパールアイ", length=0.4, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.716), subdiv=(300, 32))),  # swim借用: mejina（側扁）  # ヒレの穴修正2 2026-12-15: 背びれ・尾びれの小さい穴（体の白点2つは素材の模様で正常）。solid_fins+solid_close=5。eye.json の目位置修正は維持
    "reefdragonet": dict(name="コウワンテグリ", length=0.08, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, img_q=83),  # swim借用: kajika（底生小型魚）
    "rockyfilefish": dict(name="ヨソギ", length=0.2, width=0.28, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.852), subdiv=(300, 32))),  # swim借用: kawahagi（カワハギ科・薄い）
    "sakuramasu": dict(name="サクラマス", length=0.5, width=0.42, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: yamame（サケ科）
    "sappa": dict(name="サッパ", length=0.15, width=0.3, **NEW_FISH, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: nishin（ニシン科・薄い）
    "sejirokuma": dict(name="セジロクマノミ", length=0.1, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=2.4, amp=0.7, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.727), subdiv=(300, 32))),  # swim借用: clownfish（クマノミ類）
    "senasuji": dict(name="セナスジベラ", length=0.18, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kyusen（ベラ科）
    "senorita": dict(name="セニョリータ", length=0.18, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: kyusen（ベラ科）
    "shiira2": dict(name="ツバメコノシロ", length=0.35, width=0.36, **NEW_FISH, swim=dict(lam=1.0, freq=3.0, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # swim借用: konoshiro（コノシロに近い体形）
    "shimaisaki": dict(name="シマイサキ", length=0.2, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.646), subdiv=(300, 32)), img_q=84),  # swim借用: isaki（イサキ科・体高やや高め）
    "shimasuzu": dict(name="シマスズメダイ", length=0.18, width=0.34, **NEW_FISH, swim=dict(lam=0.95, freq=2.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.843), subdiv=(300, 32)), img_q=85),  # swim借用: chromis（スズメダイ科）
    "shimofuritanabata": dict(name="シモフリタナバタウオ", length=0.06, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.843), subdiv=(300, 32)), img_q=79),  # swim借用: kajika（小型底生魚）
    "shirakodai": dict(name="シラコダイ", length=0.15, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.852, 0.558), subdiv=(300, 32))),  # swim借用: fuurai（チョウチョウウオ科・薄い）
    "shirikiruri": dict(name="シリキルリスズメダイ", length=0.06, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=2.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.798, 0.597), subdiv=(300, 32)), img_q=82),  # swim借用: chromis（スズメダイ科）
    "somewakeyakko": dict(name="ソメワケヤッコ", length=0.1, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.737), subdiv=(300, 32))),  # swim借用: tatejima（ヤッコ類・薄い）
    "sumitsuki": dict(name="スミツキトノサマダイ", length=0.12, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.832, 0.649), subdiv=(300, 32))),  # swim借用: fuurai（チョウチョウウオ科・薄い）
    "tengudai": dict(name="テングダイ", length=0.5, width=0.33, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.916, 0.636), subdiv=(300, 32)), img_q=78),  # swim借用: mejina（体高が高く側扁）
    "teppouuo": dict(name="テッポウウオ", length=0.2, width=0.36, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.75, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: isaki（標準体形）
    "tobihaze": dict(name="トビハゼ", length=0.08, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.785), subdiv=(300, 32))),  # swim借用: mahaze（ハゼ科）
    "touaka": dict(name="トウアカクマノミ", length=0.11, width=0.38, **NEW_FISH, swim=dict(lam=0.95, freq=2.4, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.769), subdiv=(300, 32))),  # swim借用: clownfish（クマノミ類）
    "umitanago": dict(name="ウミタナゴ", length=0.22, width=0.33, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),  # swim借用: madai（ウミタナゴ科・側扁）
    "usumebaru": dict(name="ウスメバル", length=0.25, width=0.48, **NEW_FISH, swim=dict(lam=0.95, freq=1.8, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4)),  # swim借用: mebaru（メバル属）
    "yaitohata": dict(name="ヤイトハタ", length=1.2, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, head_wide=dict(k=1.25, end=0.4), tri_k=dict(ring=(0.9, 1), fin=(1.12, 1))),  # swim借用: mahata（ハタ科・大型で厚い）  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "yarikatagi": dict(name="ヤリカタギ", length=0.12, width=0.27, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.853, 0.549), subdiv=(300, 32))),  # swim借用: fuurai（チョウチョウウオ科・薄い）
    # --- B5 sharks prep 2026-12-12 (Muse) ---
    "whaleshark": dict(name="ジンベエザメ", length=9.0, width=0.62, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "hammerhead": dict(name="アカシュモクザメ", length=2.6, width=0.55, head_wide=dict(k=1.8, end=0.16), **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "ootenjiku": dict(name="オオテンジクザメ", length=2.6, width=0.6, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "yogore": dict(name="ヨゴレ", length=2.5, width=0.55, loose_mask=True, solid_fins=True, fin_close=8, pect_solid="all", **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # ヒレの穴修正3 2026-12-15: 胸びれの暗色膜が背景に近く輪郭内の36%がマスク外で、白い斑状の抜けになった（先端の白斑模様そのものは素材由来で正常）。loose_mask+solid_fins+fin_close=8+pect_solid="all" で復元（ダンクルオステウス・ネコザメの先例）
    "silvertip": dict(name="ツマジロ", length=2.2, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "mitsukurizame": dict(name="ミツクリザメ", length=3.0, width=0.5, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "rabuka": dict(name="ラブカ", length=1.6, width=0.45, long_body=2.0, fin_wrap=True, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12])),
    "ginzame": dict(name="ギンザメ", length=0.9, width=0.48, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "oose": dict(name="オオセ", length=1.0, width=0.6, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "tsumaguro": dict(name="ツマグロ", length=1.4, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "torafuzame": dict(name="トラフザメ", length=2.0, width=0.58, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "nitari": dict(name="ニタリ", length=3.0, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "ubazame": dict(name="ウバザメ", length=8.0, width=0.62, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "yoroizame": dict(name="ヨロイザメ", length=1.3, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "dochizame": dict(name="ドチザメ", length=1.0, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "nekozame": dict(loose_mask=True, solid_fins=True, fin_close=8, pect_solid="all", pect_tilt=0.85, name="ネコザメ", length=0.9, width=0.58, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # ヒレの穴修正2 2026-12-15: 胸びれ縁の黒い裂け（既知残存欠陥と同一。胸びれ輪郭の47%が通常マスク外）。loose_mask+solid_fins+fin_close=8+pect_solid=all で復元。2026-12-22 バッチB: pect_tilt=0.85 で胸ビレを垂れ下がりから斜め下へ開く櫂形に（正面で脚状だった）
    "itachizame": dict(name="イタチザメ", length=4.0, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "aozame": dict(name="アオザメ", length=2.8, width=0.58, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "hohojirozame": dict(name="ホホジロザメ", length=4.0, width=0.85, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # 2026-12-20 試作バッチ：aozame の借用。solid_fins 系は初回 QA で尾びれ付け根に大きな穴（明背景に近い膜の脱落）を確認したための充填（isaki の前例）。正面形監査（2026-12-20）：多角度写真照合で実物は幅÷体高≒0.85〜1.0の丸い紡錘形と判明し、0.55では正面が薄すぎたため width=0.85 に修正（正面比の実測 0.56→0.86）
    "seiuchi": dict(name="セイウチ", length=3.0, width=0.8, **NEW_FISH, swim=dict(lam=1.0, freq=0.6, amp=0.4, env=[0.02, -0.02, 0.08])),  # 2026-12-20 試作バッチ：標準方式での試作（鰭脚類は専用設計の可能性を QA で判定）
    "mosasaurus": dict(name="モササウルス", length=12.0, width=0.5, **NEW_FISH, swim=dict(lam=1.0, freq=0.5, amp=0.5, env=[0.01, -0.03, 0.1])),  # 2026-12-20 試作バッチ：標準方式での試作（四肢の扱いを QA で判定）。solid_fins 系は尾ビレ下葉の膜脱落（白い欠け）の充填
    "shirowani": dict(name="シロワニ", length=2.6, width=0.58, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "megalodon": dict(name="メガロドン", length=16.0, width=0.6, loose_mask=True, solid_fins=True, fin_close=8, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # ヒレの穴修正 2026-12-15: 背びれの暗灰色が背景に近くマスクからほぼ脱落（黒い断片のみ残存）。loose_mask+solid_fins+fin_close=8 で復元（ミズウオ・ハクレンの先例系）
    "oomejirozame": dict(name="オオメジロザメ", length=2.4, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "yoshikiri": dict(name="ヨシキリザメ", length=3.0, width=0.48, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "kagurazame": dict(name="カグラザメ", length=1.1, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "ondenzame": dict(name="オンデンザメ", length=4.0, width=0.58, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "darumazame": dict(name="ダルマザメ", length=0.5, width=0.55, **NEW_FISH, swim=dict(lam=1.1, freq=0.9, amp=0.8, env=[0.01, -0.04, 0.12])),
    # ---- Phase 12 追加種（2026-12-13、画像承認済み・ユーザー指示で構築） ----
    "akaharayakko": dict(name="アカハラヤッコ", length=0.12, width=0.3, fin_sep="dorsal+anal", **NEW_FISH, img_q=85, tri_k=dict(st=(1.0, 0.85), ring=(0.95, 0.714)), swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),  # 2026-12-14 頭付近の模様修正（手作り _nofins で付け根補正・再構築）に伴う予算調整
    "akakukuri-juv": dict(name="アカククリの幼魚", length=0.15, width=0.22, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.908, 0.764), subdiv=(300, 32))),
    "akamanbou": dict(name="アカマンボウ", length=1.5, width=0.35, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.787), subdiv=(300, 32))),
    "akoudai": dict(name="アコウダイ", length=0.5, width=0.48, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.929, 0.76), subdiv=(300, 32)), img_q=77),
    "amia": dict(name="アミア", length=0.7, width=0.45, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True),
    "atsumoriuo": dict(name="アツモリウオ", length=0.25, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.865, 0.674), subdiv=(300, 32)), img_q=68),
    "benigonbe": dict(name="ベニゴンベ", length=0.09, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "benizake": dict(name="ベニザケ", length=0.6, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "blackcolossoma": dict(name="ブラックコロソマ", length=0.9, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "blackghost": dict(name="ブラックゴースト", length=0.45, width=0.3, fin_sep="anal", **NEW_FISH, swim=dict(lam=0.7, freq=1.2, amp=0.3, env=[0.02, -0.08, 0.16])),
    "boxfish-juv": dict(name="ミナミハコフグの幼魚", length=0.03, width=0.9, box=4, box_end=0.74, **NEW_FISH, tri_k=dict(st=(1, 0.6), ring=(0.95, 0.3), fin=(1, 2.2), subdiv=(300, 32)), img_q=82, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16])),  # 予算調整（2026-12-21、build-fix-foureyes）：目が4つ監査の再構築で三角形数/容量が上限超過のため
    "burimodoki": dict(name="ブリモドキ", length=0.5, width=0.42, **NEW_FISH, swim=dict(lam=1.0, freq=1.6, amp=0.65, env=[0.02, -0.08, 0.16])),
    "chouchoukoshoudai": dict(name="チョウチョウコショウダイ", length=0.7, width=0.48, fin_sep="anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.951, 0.704), subdiv=(300, 32)), img_q=84),
    "chouchoukoshoudai-juv": dict(name="チョウチョウコショウダイの幼魚", length=0.15, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.757, 0.532), subdiv=(300, 32), fin=(1.12, 1)), img_q=80),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離後の再構築で三角形数が上限超過のため tri_k を調整
    "chouzame": dict(name="チョウザメ", length=1.5, width=0.5, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "denkinamazu": dict(name="デンキナマズ", length=0.6, width=0.6, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "elephantnose": dict(name="エレファントノーズフィッシュ", length=0.25, width=0.35, fin_sep="anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.96, 0.681), subdiv=(300, 32))),  # tri_k（merge-audit4 2026-12-21）：背ビレ側＋目修正の統合再構築で hi 6162三角形と上限超過のため ring hi 1.0→0.96 に強化
    "entsuyui-juv": dict(name="エンツユイの幼魚", length=0.25, width=0.35, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.894), subdiv=(300, 32))),
    "futasujitamagashira": dict(name="フタスジタマガシラ", length=0.25, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.888), subdiv=(300, 32))),
    "ginkagami": dict(name="ギンカガミ", length=0.25, width=0.22, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16])),
    "hakuren": dict(name="ハクレン", length=1.0, width=0.42, solid_fins=True, fin_close=8, loose_mask=True, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # phase12fix: 背びれ膜が条だけに溶解したため fix2 の mizuuo と同じ処方
    "hamo": dict(name="ハモ", length=1.3, width=0.5, long_body=2.5, fin_wrap=True, **NEW_FISH, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),
    "hanahige-juv": dict(name="ハナヒゲウツボの幼魚", length=0.5, width=0.35, long_body=2.0, no_pect=True, **NEW_FISH, swim=dict(lam=0.62, freq=0.8, amp=0.35, env=[0.05, -0.01, 0.075]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "honmoroko": dict(name="ホンモロコ", length=0.12, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "indohimeji": dict(name="インドヒメジ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "indokaeruuo": dict(name="インドカエルウオ", length=0.13, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.873, 1.0), subdiv=(300, 32))),
    "itachiuo": dict(name="イタチウオ", length=0.8, width=0.5, long_body=1.8, **NEW_FISH, swim=dict(lam=0.7, freq=1.0, amp=0.7, env=[0.05, -0.01, 0.075]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, img_q=78),
    "itohikiaji-juv": dict(name="イトヒキアジの幼魚", length=0.25, width=0.2, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(st=(1.0, 0.65), ring=(1.0, 0.55), subdiv=(300, 32), fin=(0.55, 2.2))),  # 2026-12-20 グループC：承認画像に差し替え（旧 _pect.json は旧画像の画素座標のため backup-refs へ退避）。fin は糸状鰭の線を残すため細かく、subdiv の lo 上限は lo 三角形（初回 1169）の削減width は正面寄り・上面寄りの生体写真で極端な側扁と確認し 0.3→0.20。手作り _nofins（build-c/work/make_nofins_itohiki.py）必須：承認画像は体が左端約25%で糸状鰭が右端まで伸び、自動下ごしらえの尾柄判定が鰭ゾーンに入って体が全幅に引き伸ばされた（黒い楔状の欠陥）。tri_k は lo 三角形の軽量化
    "itoyo": dict(name="イトヨ", length=0.08, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.871, 0.596), subdiv=(300, 32)), img_q=74),
    "kasumichouchouuo": dict(name="カスミチョウチョウウオ", length=0.18, width=0.28, fin_sep="dorsal", **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.668, 0.5), subdiv=(300, 32))),
    "kihassoku": dict(name="キハッソク", length=0.25, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.94, 0.5), subdiv=(300, 32))),  # tri_k ring 1.0->0.94（フォルム修正第2便 2026-12-15）：手作り nofins で再構築すると hi 6144 三角形で上限 6000 超過のため
    "kinubari": dict(name="キヌバリ", length=0.12, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.922, 0.612), subdiv=(300, 32))),
    "kooriuo": dict(name="コオリウオ", length=0.55, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "kumadorikaeruankou": dict(name="クマドリカエルアンコウ", length=0.13, width=0.75, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.551), subdiv=(300, 32)), img_q=85),
    "kuroheriitohikibera": dict(name="クロヘリイトヒキベラ", length=0.12, width=0.32, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.595), subdiv=(300, 32))),
    "leafyseadragon": dict(name="リーフィーシードラゴン", length=0.35, width=0.4, img_q=74, **NEW_FISH, swim=dict(lam=0.9, freq=0.5, amp=0.12, env=[0.0, 0.0, 0.05])),  # img_q（2026-12-20）：承認画像での再構築で hi 472KB・lo 326KB が容量超過のためテクスチャのみ軽量化
    "madaratarumi-young": dict(name="マダラタルミの若魚", length=0.35, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.751), subdiv=(300, 32))),
    "majiriaigo": dict(name="マジリアイゴ", length=0.3, width=0.3, fin_sep="anal", **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.95, 0.667), subdiv=(300, 32)), img_q=84),  # tri_k（merge-audit4 2026-12-21）：背ビレ側修正の再構築で hi 6176三角形と上限超過のため ring hi 1.0→0.95 に強化
    "meganeagoamadai": dict(name="メガネアゴアマダイ", length=0.04, width=0.6, **NEW_FISH, swim=dict(lam=0.9, freq=0.5, amp=0.12, env=[0.0, 0.0, 0.05])),
    "meganeuo": dict(name="メガネウオ", length=0.09, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.644), subdiv=(300, 32))),
    "moyoumongaradooshi": dict(fin_wrap=True, fin_rim_trim=4, name="モヨウモンガラドオシ", length=1.8, width=0.6, no_pect=True, long_body=2.5, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.62, freq=1.0, amp=0.9, env=[0.05, -0.01, 0.075])),
    "nishikifuuraiuo": dict(name="ニシキフウライウオ", length=0.12, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.944, 0.648), subdiv=(300, 32)), img_q=76),
    "nishikigoi-p12": dict(name="ニシキゴイ", length=0.6, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "nokogirihagi": dict(name="ノコギリハギ", length=0.11, width=0.3, fin_close=8, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # phase12fix: 尾びれマスクが途切れて棘状になったため
    "nunosarashi": dict(name="ヌノサラシ", length=0.3, width=0.45, **NEW_FISH, img_q=85, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.704), subdiv=(300, 32))),
    "oofueyakkodai": dict(name="オオフエヤッコダイ", length=0.22, width=0.28, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.934, 0.596), subdiv=(300, 32))),
    "pike": dict(name="パイク", length=1.0, width=0.35, **NEW_FISH, swim=dict(lam=0.9, freq=1.0, amp=0.6, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=78),
    "piranha": dict(name="ピラニア", length=0.3, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.801), subdiv=(300, 32)), img_q=75),
    "piraruku": dict(name="ピラルクー", length=2.5, width=0.5, **{**NEW_FISH, "eye_dome": 0.3}, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=82),  # 2026-12-22 バッチB: 手作り _nofins で背ビレ・臀ビレを体から分離（自動は両ヒレを体に取り込んでいた）ため fin_sep を dorsal+anal に。eye_dome 0.4→0.3（上面で目がこぶ状に突出した）
    "pleco": dict(name="プレコ", length=0.3, width=0.5, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.736), subdiv=(300, 32))),
    # --- 2026-12-20 グループB（承認画像から新規登録） ---
    "soccerpleco": dict(name="サッカープレコ", length=0.35, width=0.85, head_wide=dict(k=1.45, end=0.35), fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, img_q=66),  # pleco の借用（同属の帆状背びれ・扁平な頭）。width=0.5 は低く扁平な体形のためアデヤッコ基準0.38より大きく、head_wide は横に広い頭用 # img_q（2026-12-20）：初回 hi 623KB・lo 479KB と容量超過（斑点模様で圧縮が効かない）の軽量化。正面形監査（2026-12-20）：実物は背腹扁平で頭部が最大幅（幅÷体高1.5〜1.9）。正面が縦レンズ状だったため width=0.85・head_wide k=1.45 に修正
    "redtailblackshark": dict(name="レッドテールブラックシャーク", length=0.15, width=0.58, solid_fins=True, solid_close=3, **NEW_FISH, swim=dict(lam=1.0, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # コイ科シャークミノー。swim は sumatra 系を速めに。solid_fins は黒いヒレ膜の脱落防止。正面形監査（2026-12-20）：実物は僅かに側扁の魚雷型で幅÷体高0.55〜0.7。0.42では薄すぎたため width=0.58 に修正
    "heteromorpha": dict(name="ラスボラ・ヘテロモルバ", length=0.045, width=0.38, **NEW_FISH, swim=dict(lam=1.0, freq=2.4, amp=0.72, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=76),  # espei（同属ラスボラ）の借用。width はアデヤッコ基準0.38 # img_q（2026-12-20）：初回 hi 510KB・lo 365KB 超過の軽量化
    "redtailcatfish": dict(name="レッドテールキャットフィッシュ", length=1.0, width=0.75, body_open=6, fin_rim_trim=2, snout_keep=True, head_wide=dict(k=1.5, end=0.4), **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.6, env=[0.02, -0.07, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # namazu の借用（上下に平たく横に広い頭・口ヒゲは body_open で体から除く）。width=0.65 は太く丸い体のため。正面形監査（2026-12-20）：実物は頭部が幅÷体高1.1〜1.4の横広扁平、胴後部は円形寄り。width=0.75・head_wide k=1.5 に修正
    "flamingocichlid": dict(name="フラミンゴシクリッド", length=0.28, width=0.42, fin_rows=320, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # oscar（大型シクリッド）の借用。fin_rows は長基底の背・臀ビレ用
    "kissinggourami": dict(name="キッシンググラミー", length=0.20, width=0.35, solid_fins=True, fin_rows=320, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # pearlgourami の借用。width=0.35 は側扁した体形のため。solid_fins は淡色ヒレ膜の脱落防止
    # --- 2026-12-20 グループC承認分（承認画像から新規登録。width は複数角度の実物写真と照合して決定） ---
    "hime": dict(name="ヒメ", length=0.2, width=0.6, **NEW_FISH, swim=dict(lam=0.9, freq=1.6, amp=0.6, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Aulopus japonicus。正面・斜めの生体写真で亜円筒形〜弱い側扁のため width=0.60（アデヤッコ基準0.38より太い）。頭は深いが広くないため head_wide なし
    "okieso": dict(name="オキエソ", length=0.3, width=0.7, head_wide=dict(k=1.4, end=0.28), **NEW_FISH, swim=dict(lam=0.85, freq=1.3, amp=0.65, env=[0.03, -0.06, 0.14]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Trachinocephalus myops。体は亜円筒形 width=0.70。真正面の生体写真で頭だけ縦扁で体幅の約1.3〜1.5倍に広いため head_wide 必須
    "kiankou": dict(name="キアンコウ", length=1.0, width=0.2, flat=True, flat_eyes=[(253, 915, 13), (256, 1105, 13)], fin_rows=320, no_pect=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03]), tri_k=dict(ring=(1.0, 0.9)), img_q=68),  # Lophius litulon。承認画像は真上の上面図のため頭を左へ回転して配置し、エイ・カレイと同じ flat 方式で構築。width=0.20 は正面寄り斜めの生体写真で頭の厚みが頭幅の約0.15〜0.25と確認した値（ray は付けない：胸ビレは円盤の波打ちでなく独立した扇）。flat_eyes は回転後画像（1184x2000）の実測。tri_k/img_q は初回 hi 616KB・lo 958三角形/444KB の予算超過の軽量化
    "akaamadai": dict(name="アカアマダイ", length=0.35, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=2.0, amp=0.7, env=[0.02, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.82))),  # Branchiostegus japonicus。斜め生体写真で標準的な側扁のため width はアデヤッコ基準0.38。swim は amadai 借用
    "higedai": dict(name="ヒゲダイ", length=0.35, width=0.34, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.8)), img_q=72),  # Hapalogenys sennin。斜め正面の生体写真で体高の高い側扁・頭は体より狭いため width=0.34
    "ibodai": dict(name="イボダイ", length=0.25, width=0.3, **NEW_FISH, swim=dict(lam=0.95, freq=1.6, amp=0.7, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Psenopsis anomala。水槽斜め写真（背景個体が上面から見え刃物のように薄い）で強い側扁のため width=0.30
    "nankyokukajika": dict(name="ナンキョクカジカ", length=0.35, width=0.6, head_wide=dict(k=1.45, end=0.3), **NEW_FISH, swim=dict(lam=0.85, freq=1.3, amp=0.65, env=[0.03, -0.06, 0.14]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=85),  # Gobionotothen gibberifrons。ほぼ正面の生体写真で頭が縦扁で体幹より明らかに広く体の最幅部のため width=0.60（体幹・円形寄り）＋head_wide 強め
    "ohyou": dict(name="オヒョウ", length=1.2, width=0.18, flat=True, flat_eyes=[(176, 547, 14), (164, 647, 14)], fin_rows=320, no_pect=True, **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.75, freq=1.0, amp=0.55, env=[0.025, -0.03, 0.105]), img_q=85),  # Hippoglossus stenolepis。hirame の flat 方式。width=0.18 は上面・遊泳斜めの生体写真でカレイ類の中では中央部に実のある厚みと確認しヒラメ先例0.16より僅かに厚く。flat_eyes は承認画像（1920x1280）の実測
    "yokoshimasawara": dict(name="ヨコシマサワラ", length=1.0, width=0.55, **NEW_FISH, swim=dict(lam=1.0, freq=2.0, amp=0.65, env=[0.015, -0.07, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Scomberomorus commerson。紡錘形で断面は縦長楕円・中程度の側扁（正面写真で確認）のため width=0.55
    # --- 2026-12-20 グループE後半（承認画像から新規登録。width は全種で複数角度の実物写真と照合して決定） ---
    "yashabera": dict(name="ヤシャベラ", length=0.35, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.92, 0.62), subdiv=(300, 32)), img_q=70),  # tri_k/img_q（2026-12-20）：初回 hi 555KB・lo 1044三角形/394KB と予算超過（帯模様で圧縮が効かない）の軽量化  # Cheilinus fasciatus。正面写真で顔が縦に高く狭く体も強く側扁するため width=0.30（アデヤッコ基準0.38より薄い）
    "obibudai-male": dict(name="オビブダイ（雄）", length=0.35, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Scarus schlegeli 終相雄。form-new のため ID を分離（-male）。水中写真（側面・斜め）で標準的なブダイの厚みのため width=0.42
    "amimebudai-juv": dict(name="アミメブダイ（幼魚）", length=0.12, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.88, 0.6), subdiv=(300, 32)), img_q=78),  # tri_k/img_q（2026-12-20）：初回 hi 6172三角形/483KB・lo 1186三角形と予算超過の軽量化  # Scarus ghobban 幼魚。form-new のため ID を分離（-juv、sazanamiyakko-juv の先例）。幼魚は丸みがあるため width=0.40
    "oomonhagebudai": dict(name="オオモンハゲブダイ", length=0.28, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Chlorurus bowersi 終相雄。正面寄り写真で頭部が鈍く幅があるため width=0.45（hagebudai と同値）
    "yomegochi-female": dict(name="ヨメゴチ（雌）", length=0.2, width=0.95, head_wide=dict(k=1.45, end=0.28), solid_fins=True, **NEW_FISH, swim=dict(lam=0.85, freq=1.3, amp=0.65, env=[0.03, -0.06, 0.14]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=80),  # img_q（2026-12-20）：初回 hi 472KB・lo 324KB と容量のみ超過の軽量化  # Calliurichthys japonicus 雌。form-new のため ID を分離（-female）。上面写真で頭部が幅広く平たい三角形・体は縦扁するため width=0.95＋head_wide（magochi の width=1.25 の先例系。swim も magochi 系を借用）。solid_fins は半透明の大きな尾びれ・胸びれの膜脱落防止
    "kinsenhaze": dict(name="キンセンハゼ", length=0.05, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=78),  # img_q（2026-12-20）：hi 451,712バイトと 450KB 境界のため余裕を持たせる軽量化（88 では不変だったため 78）  # Koumansetta hectori。斜め・上面寄り写真で細長い円筒に近い体のため width=0.32（ハゼ類の既存値 0.3 系）
    "odorihaze": dict(name="オドリハゼ", length=0.055, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.6), subdiv=(300, 32))),  # tri_k（2026-12-20）：初回 lo 954三角形と上限超過（hi は不変、lo の輪だけ削減）  # Lotilia klausewitzi。上面・斜め写真で頭部が丸く体は円筒に近いがキンセンハゼより丸みがあるため width=0.38
    "namemongara": dict(name="ナメモンガラ", length=0.25, width=0.34, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Rhinecanthus verrucosus。正面寄り写真で菱形の体が強く側扁して薄いため width=0.34（モンガラ類の既存値 0.38〜0.42 より薄い）
    # --- 2026-12-20 グループE前半（承認画像から新規登録。width は全種で複数角度の実物写真（正面・上面・斜め、水中生体優先）と照合して決定。照合写真は lab-reef/build-e1/work/angle-refs/ に保存） ---
    "hokutobera-fem": dict(name="ホクトベラ（雌）", length=0.22, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Anampses meleagrides 雌。form-new のため ID を分離（-fem。既存 hokutobera はセイテンベラの登録で別種のため共用しない）。斜め・上面寄り写真でベラ科標準の側扁（丸みはあるが厚くはない）と確認し width=0.36
    "tarekuchibera": dict(name="タレクチベラ", length=0.5, width=0.45, head_wide=dict(k=1.2, end=0.35), **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.85), subdiv=(300, 32))),  # Hemigymnus melapterus。正面寄り写真で体が深く厚みがあり頭部も幅広く唇が厚いため width=0.45＋head_wide # tri_k（2026-12-20）：初回 lo 914 三角形と上限900超過のため lo の輪だけ削減
    "nisekurosujiginpo": dict(name="ニセクロスジギンポ", length=0.11, width=0.28, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Aspidontus taeniatus。正面写真（正面から撮られた生体像）で頭部・体とも刃状に強く側扁して非常に薄いことを確認し width=0.28（アデヤッコ基準0.38より薄い）。swim は yaeyamaginpo（同ギンポ科）の借用系
    "akaobibera": dict(name="アカオビベラ", length=0.15, width=0.32, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Stethojulis bandanensis 雌（初期相）。斜め写真で細長い紡錘形で側扁が強いため width=0.32
    "nodogurobera": dict(name="ノドグロベラ", length=0.15, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=70),  # Macropharyngodon meleagris 雄。既存 nodoguro（アカムツ）とは別種のため ID を分離。斜め写真で小型ながら丸くふっくらした体と確認し width=0.42（基準より厚い） # img_q（2026-12-20）：初回 hi 497KB・lo 358KB と容量超過（密な斑紋で圧縮が効かない）の軽量化
    "yansennishikibera": dict(name="ヤンセンニシキベラ", length=0.2, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Thalassoma jansenii。斜め・上面寄り写真でニシキベラ属標準の紡錘形・中程度の側扁と確認し width=0.36
    "hakobera": dict(name="ハコベラ", length=0.17, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=80),  # Thalassoma quinquevittatum 初期相。同属ヤンセンニシキベラと同体形のため width=0.36 # img_q（2026-12-20）：初回 hi 459KB と容量超過の軽量化
    "munatenbera": dict(name="ムナテンベラ", length=0.15, width=0.36, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=74),  # Halichoeres melanochir。斜め写真でモチノウオ属標準の側扁と確認し width=0.36 # img_q（2026-12-20）：初回 hi 477KB・lo 323KB と容量超過の軽量化
    "koganekyusen": dict(name="コガネキュウセン", length=0.12, width=0.34, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Halichoeres chrysus。上面・斜め写真で同属の中でも細身と確認し width=0.34
    "tsuyubera-juv": dict(name="ツユベラ（幼魚）", length=0.08, width=0.33, **NEW_FISH, swim=dict(lam=1.0, freq=1.6, amp=0.65, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Coris gaimard 幼魚。form-new のため ID を分離（-juv、sazanamiyakko-juv の先例。成魚 tsuyubera は上書きしない）。斜め写真で幼魚は細身のため width=0.33（成魚0.35より薄い）。swim は成魚 tsuyubera の借用
    "pygmyseahorse": dict(name="ピグミーシーホース", length=0.024, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=0.5, amp=0.12, env=[0.0, 0.0, 0.05])),
    "rokusenfuedai": dict(name="ロクセンフエダイ", length=0.35, width=0.4, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.9, 0.714), subdiv=(300, 32), fin=(1.12, 1)), img_q=81),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "rurihata": dict(name="ルリハタ", length=0.35, width=0.42, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.833, 0.749), subdiv=(300, 32), fin=(1.12, 1))),  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で三角形数・容量が上限超過のため tri_k を調整
    "ryuuguuberaginpo": dict(name="リュウグウベラギンポ", length=0.2, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.857))),
    "sabahi": dict(name="サバヒー", length=1.0, width=0.38, **NEW_FISH, swim=dict(lam=1.0, freq=1.6, amp=0.65, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "sarasahata": dict(name="サラサハタ", length=0.7, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.80, 0.535), subdiv=(300, 32)), img_q=85),  # tri_k（merge-audit4 2026-12-21）：背ビレ側修正＋目修正を統合した現行下ごしらえで再構築すると hi 6403 三角形と上限超過のため ring hi 0.866→0.80 に強化
    "sennendai": dict(name="センネンダイ", length=0.9, width=0.45, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(0.939, 0.65), subdiv=(300, 32))),
    "shikonhatatatehaze": dict(name="シコンハタタテハゼ", length=0.07, width=0.3, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.778), subdiv=(300, 32))),
    "shimaumisuzume": dict(name="シマウミスズメ", length=0.18, width=0.85, box=4, box_end=0.74, **NEW_FISH, tri_k=dict(st=(1, 0.75), ring=(0.9, 0.5), fin=(1, 0.6), subdiv=(300, 32)), img_q=78, swim=dict(lam=0.9, freq=1.6, amp=0.4, env=[0.0, 0.0, 0.035])),  # 予算調整（2026-12-21、build-fix-foureyes）：目が4つ監査の再構築で三角形数/容量が上限超過のため
    "shinonomesakatazame": dict(name="シノノメサカタザメ", length=2.0, width=1.15, long_body=1.6, no_pect=True, fin_rows=320, **NEW_FISH, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),  # phase12fix3: 承認画像が側面図のため ray(flat) 方式は使えない。通常魚として構築。fix2(width 0.42)では正面が薄い縦葉・上面が線になったため、扁平な円盤体形に寄せて width=1.15（深さ比）へ拡大。円盤自体は腹側の翼状プレートで近似
    "tsubametanabatauo": dict(name="ツバメタナバタウオ", length=0.07, width=0.38, fin_sep="dorsal+anal", **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True),
    "tsuyubera": dict(name="ツユベラ", length=0.35, width=0.35, **NEW_FISH, swim=dict(lam=1.0, freq=1.6, amp=0.65, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "umeiro": dict(name="ウメイロ", length=0.6, width=0.4, **NEW_FISH, swim=dict(lam=1.0, freq=1.6, amp=0.65, env=[0.02, -0.08, 0.16]), fin_sep="anal", tail_grad=True, pect_base_clamp=True),
    "umitengu": dict(name="ウミテング", length=0.08, width=0.3, **NEW_FISH, swim=dict(lam=0.9, freq=0.6, amp=0.2, env=[0.0, 0.0, 0.05]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, img_q=81),
    "wanitokagegisu": dict(name="ワニトカゲギス", length=0.28, width=0.3, long_body=1.6, **NEW_FISH, swim=dict(lam=0.7, freq=1.0, amp=0.7, env=[0.05, -0.01, 0.075]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),
    "yokozunaiwashi": dict(name="ヨコヅナイワシ", length=2.5, width=0.45, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    "yotsumeuo": dict(name="ヨツメウオ", length=0.25, width=0.38, **NEW_FISH, swim=dict(lam=0.9, freq=0.9, amp=0.38, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),
    # --- グループA 16種（2026-12-20、承認画像は lab-reef/gen/a/。width は多角度写真・記載で正面形を確認して決定。照合記録は lab-reef/build-a/report.md） ---
    "gisu": dict(name="ギス", length=0.5, width=0.8, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Pterothrissus gissu。学術記載（Hata et al. 2017, Nature of Kagoshima 44）に「体は前後方向に長い円筒形」と明記され、FishPix の深海生体写真でも断面が丸いため width=0.8（アデヤッコ基準0.38でなく円筒形のガーと同水準）
    "kamairuka": dict(name="カマイルカ", length=2.3, width=0.72, **NEW_FISH, swim=dict(lam=1.0, freq=0.8, amp=0.3, env=[0.02, -0.02, 0.08]), tail_grad=True, pect_base_clamp=True),  # Lagenorhynchus obliquidens。斜め・上面の生体写真で紡錘形・断面は縦長の楕円（幅は体高の約0.7）と確認し width=0.72。哺乳類のため swim は緩やか（seiuchi/mosasaurus の先例）
    "shiroiruka": dict(name="シロイルカ", length=4.0, width=0.85, **NEW_FISH, swim=dict(lam=1.0, freq=0.6, amp=0.3, env=[0.02, -0.02, 0.08]), tail_grad=True, pect_base_clamp=True),  # Delphinapterus leucas。生体写真でイルカ類では例外的にずんぐりした丸い断面（幅÷体高 約0.85）と確認
    "semikujira": dict(name="セミクジラ", length=15.0, width=0.9, **NEW_FISH, swim=dict(lam=1.0, freq=0.4, amp=0.25, env=[0.02, -0.02, 0.08]), tail_grad=True, pect_base_clamp=True),  # Eubalaena japonica。正面寄りの生体写真で頭部・胴とも非常に太く丸い断面（幅÷体高 約0.9）。背びれは無く素材側面図どおり
    "handoiruka": dict(name="ハンドウイルカ", length=3.0, width=0.7, **NEW_FISH, swim=dict(lam=1.0, freq=0.8, amp=0.3, env=[0.02, -0.02, 0.08]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.93))),  # tri_k（2026-12-20 build-a）：lo 942三角形と上限900超過の軽量化  # Tursiops truncatus。斜め・跳躍写真で紡錘形・断面は幅が体高の約0.7の楕円と確認
    "amazonkawairuka": dict(name="アマゾンカワイルカ", length=2.4, width=0.72, **NEW_FISH, swim=dict(lam=1.0, freq=0.7, amp=0.3, env=[0.02, -0.02, 0.08]), tail_grad=True, pect_base_clamp=True),  # Inia geoffrensis。正面の生体写真で丸い断面（幅÷体高 約0.7〜0.75）と確認。背びれは低い隆起のみで素材どおり
    "plesiosaurus": dict(name="プレシオサウルス", length=3.5, width=0.65, **NEW_FISH, swim=dict(lam=1.0, freq=0.5, amp=0.3, env=[0.02, -0.02, 0.08]), tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.85))),  # tri_k（2026-12-20 build-a）：初回 lo 1014三角形と上限900超過（四肢ぶん部品が多い）の軽量化  # Plesiosaurus dolichodeirus。復元図の上面・斜めで胴は樽型（幅÷体高 約0.65）と確認。四肢は標準方式では中央面の板になる見込み（QAで判定）
    "ichthyosaurus": dict(name="イクチオサウルス", length=2.0, width=0.72, **NEW_FISH, swim=dict(lam=0.95, freq=0.8, amp=0.35, env=[0.02, -0.04, 0.1]), tail_grad=True, pect_base_clamp=True),  # Ichthyosaurus communis。復元図でイルカ型の紡錘形（幅÷体高 約0.7）。素材の背景は明るいグレー（#7f7f7f）で #3a3a3d ではない（切り抜きは境界中央値ベースのため適応する想定。QAで確認）
    "menadoensis": dict(name="ラティメリア・メナドエンシス", length=1.8, width=0.55, **NEW_FISH, swim=dict(lam=0.9, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True, tri_k=dict(ring=(1.0, 0.786), subdiv=(300, 32)), img_q=66),  # Latimeria menadoensis。img_q（2026-12-20 build-a）：初回 hi 563KB・lo 416KB と容量超過（白斑模様で圧縮が効かない）の軽量化既存 coelacanth（L. chalumnae）とは別種のため ID を分離し、作りは coelacanth を借用。正面近接写真で太く丸い体と広い頭を確認し width は coelacanth と同じ0.55
    "helicoprion": dict(name="ヘリコプリオン", length=3.5, width=0.6, **NEW_FISH, swim=dict(lam=0.95, freq=1.0, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Helicoprion davisii。復元彫刻・復元図でサメ型の体（幅÷体高 約0.6）。下顎の歯の渦巻きが素材の口元に小さく写るため、QAで潰れ・脱落を確認する
    "doryaspis": dict(name="ドリアスピス", length=0.4, width=0.22, flat=True, ray=True, flat_eyes=[(568, 486, 9), (530, 681, 9)], long_body=1.6, no_pect=True, fin_rows=320, tri_k=dict(ring=(0.85, 0.95), fin=(0.85, 1.0)), **{**NEW_FISH, "pect_img": None}, swim=dict(lam=0.9, freq=0.8, amp=0.3, env=[0.0, 0.0, 0.03])),  # tri_k（2026-12-20 build-a）：初回 hi 6514三角形と上限6000超過の軽量化（reefstingray の先例）  # Doryaspis nathorsti。承認画像は真上の上面図（頭左・十字形）のため akaei/reefstingray と同じ flat/ray 方式。width=0.22 は化石頭甲の厚み（頭幅に対して薄いがカレイ類より実がある）から。flat_eyes は承認画像（2176x1168）の実測（頭甲側縁の小さい黒点2つ）
    "eusthenopteron": dict(name="ユーステノプテロン", length=1.2, width=0.6, **NEW_FISH, swim=dict(lam=0.9, freq=1.0, amp=0.5, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Eusthenopteron foordi。復元図・化石写真で円筒に近い太い体（幅÷体高 約0.6）と確認
    "lungfish": dict(name="オーストラリアハイギョ", length=1.2, width=0.72, **NEW_FISH, swim=dict(lam=0.6, freq=1.0, amp=0.6, env=[0.04, 0.0, 0.06]), fin_sep="dorsal", tail_grad=True, pect_base_clamp=True),  # Neoceratodus forsteri。上面の生体写真で細長いが断面は丸く幅がある（幅÷体高 約0.7）ことを確認。背・臀の鰭褶は尾まで連続する
    "arandaspis": dict(name="アランダスピス", length=0.15, width=0.5, **NEW_FISH, swim=dict(lam=0.8, freq=1.2, amp=0.5, env=[0.02, -0.08, 0.16]), tail_grad=True, pect_base_clamp=True, img_q=76),  # img_q（2026-12-20 build-a）：初回 hi 475KB・lo 336KB と容量超過の軽量化  # Arandaspis prionotolepis。復元図の正面像で頭甲の断面は幅が深さの約0.55〜0.65の楕円。体は対鰭を持たず尾のみのため fin_sep は付けない
    "leedsichthys": dict(name="リードシクティス", length=9.0, width=0.42, **NEW_FISH, swim=dict(lam=0.95, freq=0.7, amp=0.4, env=[0.02, -0.08, 0.16]), fin_sep="dorsal+anal", tail_grad=True, pect_base_clamp=True),  # Leedsichthys problematicus。復元図で深い体高と中程度の側扁（幅÷体高 約0.4）の大型濾過食魚と確認し width=0.42（アデヤッコ基準0.38に近い）
}

# 恒久化（batch2欠陥修正 2026-12-13、元 batch2fix-extra.json の crafted_tail=False）:
# ヒレナガカンパチは _trim_tail_fork が後方に長く伸びる背・しりびれローブを叉尾と誤判定し、
# 体を切断して後半身が1枚のひれ板になっていた。crafted_tail を無効化して両トリムを止める
# （手作り nofins でローブを体から切り離すことと併用が必須。単独ではローブが筒に吸収され黒い板になる）。
# dict() 呼び出しでは **NEW_FISH（crafted_tail=True を含む）と同名キーワードを併記できないため、辞書の後で上書きする。
SPECIES["hirenagakanpachi"]["crafted_tail"] = False

# 欠陥修正（2026-12-20、build-fix-kujakubera）: クジャクベラの crafted_tail=False も同理由で辞書の後で上書きする
# （詳細は kujakubera エントリ行のコメント参照。尾柄上方を横切る背ビレフィラメント細片の尾びれ板への吸収を止める）。
SPECIES["kujakubera"]["crafted_tail"] = False

# 輪郭監査の欠陥修正（2026-12-21、build-fix-silhouette）: crafted_tail の後部輪郭ブレンド
# （体の後ろ 8%→4% で輪郭を魚の中央帯へ寄せる）は、背・臀びれ後端ローブが尾柄と背景の
# 切り欠きで隔てられた魚では、ローブが筒からも板からも外れて後部に凹みになる。
# ローブは下ごしらえの体の形に含まれているため、ブレンドを止めて筒の輪郭どおりにする。
# 対象種は監査で同型の凹みを確認したものだけ（種ごとに追記する）。
SPECIES["amicho"]["crafted_tail"] = False
# 同型の凹み（後部ローブの欠け）を写真座標の重ね比較で確認した種（2026-12-21、build-fix-silhouette）。
# チョウチョウウオ・ヤッコ類が中心。修正後に重ね比較で欠けの解消を各種確認する。
for _sid in ("butterfly", "chouchouuo", "fuurai", "nisefuurai", "hanagurocho", "kurakakecho",
             "mizorecho", "nameyakko", "kinchakudai", "ruriyakko", "sazanamiyakko",
             "namidakurohagi", "hoshigonbe", "gomafuedai", "kichiji", "kurosoi",
             "madaratarumi", "nodoguro", "sedakasuzu", "shirikiruri", "yarikatagi",
             "flamingocichlid",
             # 写真座標スクリーニング（欠け成分の深さ）で同型と確認した追加分
             "fueyakko", "kumanomi", "megane-gonbe", "misujicho", "tsunohatatate",
             "sumitsuki", "himefuedai", "kue"):
    SPECIES[_sid]["crafted_tail"] = False

# kinchakudai は上記の再構築で hi が 469KB と予算（450KB）を超過したため img_q で軽量化する。
# あわせて lo が 1044 三角形・322KB と予算（900・320KB）超過のため lo の輪も絞る。
SPECIES["kinchakudai"]["img_q"] = 82
SPECIES["kinchakudai"]["tri_k"] = {"ring": (1.0, 0.8)}
# hanagurocho も lo が 964 三角形と予算（900）超過のため lo の輪を絞る（hi は変更なし）。
SPECIES["hanagurocho"]["tri_k"] = {"ring": (1.0, 0.85)}
# 予算対応の続行分（2026-12-21、build-fix-silhouette 完走時）: 上記一連の再構築で lo が
# 三角形予算（900）を超過した種の lo の輪を絞る（hi は変更なし）。
# sedakasuzu 1070、flamingocichlid 904、kumanomi 906（いずれも KB は予算内）。
SPECIES["sedakasuzu"]["tri_k"] = {"ring": (1.0, 0.8)}
SPECIES["flamingocichlid"]["tri_k"] = {"ring": (1.0, 0.85)}
SPECIES["kumanomi"]["tri_k"] = {"ring": (1.0, 0.85)}

# 尾先の欠け（2026-12-21、build-fix-silhouette）: アナゴ類は尾の先端が写真より短く切れていた。
# crafted_tail の両トリム（slab/fork）が細い尾先を切り落としている疑いが強いため、止めて検証する。
for _sid in ("nishikianago", "gardeneel"):
    SPECIES[_sid]["crafted_tail"] = False

# 恒久化（batch3欠陥修正 2026-12-13）: ムスジコショウダイ・シイラ・メガネモチノウオ（napoleon）の
# atlas=1（rollout-batch3-info の _extra_cfg 由来。欠陥修正ビルドの実効値）。NEW_FISH が atlas=2 を
# 含むためエントリ行に併記できず、hirenagakanpachi と同じく辞書の後で上書きする。
SPECIES["musujikoshoudai"]["atlas"] = 1
SPECIES["shiira"]["atlas"] = 1
SPECIES["napoleon"]["atlas"] = 1

# 軽量化（適用漏れ修正イテレーション2 2026-12-15）: atlas=1（rollout バッチの
# _extra_cfg と同じ理由で、**NEW_FISH と併記できないため辞書の後で上書きする。
SPECIES["kimiokoze"]["atlas"] = 1
SPECIES["minokasago"]["atlas"] = 1


# 恒久化（サンプル基準の適用漏れ修正 2026-12-14、leak-fix）:
# atlas=1（rollout バッチの _extra_cfg 由来の実効値）。**NEW_FISH と同名キーを
# dict() 呼び出しに併記できないため、既存の恒久化と同じく辞書の後で上書きする。
SPECIES["aigo"]["atlas"] = 1
SPECIES["amimehagi"]["atlas"] = 1
SPECIES["aonomehata"]["atlas"] = 1
SPECIES["ayameebisu"]["atlas"] = 1
SPECIES["azahata"]["atlas"] = 1
SPECIES["coelacanth"]["atlas"] = 1
SPECIES["daitoukaji"]["atlas"] = 1
SPECIES["dangouo"]["atlas"] = 1
SPECIES["ezomebaru"]["atlas"] = 1
SPECIES["giantkelpfish"]["atlas"] = 1
SPECIES["giantseabass"]["atlas"] = 1
SPECIES["ginzake"]["atlas"] = 1
SPECIES["gisukajika"]["atlas"] = 1
SPECIES["gomamongara"]["atlas"] = 1
SPECIES["haokoze"]["atlas"] = 1
SPECIES["higehagi"]["atlas"] = 1
SPECIES["hounenneso"]["atlas"] = 1
SPECIES["irobudai"]["atlas"] = 1
SPECIES["ishigakidai"]["atlas"] = 1
SPECIES["isoginpo"]["atlas"] = 1
SPECIES["isogonbe"]["atlas"] = 1
SPECIES["kajika"]["atlas"] = 1
SPECIES["kasagoaka"]["atlas"] = 1
SPECIES["kelpbass"]["atlas"] = 1
SPECIES["kelpsurfperch"]["atlas"] = 1
SPECIES["kumadori"]["atlas"] = 1
SPECIES["nagasakisuzu"]["atlas"] = 1
SPECIES["nisekurohoshi"]["atlas"] = 1
SPECIES["nokogiridai"]["atlas"] = 1
SPECIES["onikasago"]["atlas"] = 1
SPECIES["onikinme"]["atlas"] = 1
SPECIES["yaeyamaginpo"]["atlas"] = 1
# four-eyes 修正（2026-12-15）：eye.json で目位置を直して再構築した種のうち、予算（hi 450KB/6000・lo 320KB/900）を
# 超えた種だけ tri_k / img_q で収める。目の修正自体は refs/fish/<id>_eye.json 側にあるので、ここは容量調整のみ。
SPECIES["akanamada"]["tri_k"] = dict(st=(0.70, 0.8))
SPECIES["hanabirautsubo"]["tri_k"] = dict(st=(0.72, 0.8))
SPECIES["hanabirautsubo"]["img_q"] = 80
SPECIES["moray"]["tri_k"] = dict(st=(0.72, 0.8))
SPECIES["moray"]["img_q"] = 78
SPECIES["ookamiuo"]["tri_k"] = dict(st=(0.70, 0.72))
SPECIES["ookamiuo"]["img_q"] = 80
SPECIES["lionfish"]["tri_k"] = dict(ring=(0.7, 0.6), subdiv=(90, 40), fin=(2.6, 7.0))
SPECIES["lionfish"]["img_q"] = 68
SPECIES["kanmonhata"]["tri_k"] = dict(ring=(0.92, 0.65), fin=(1.0, 1.6), st=(1.0, 0.7))  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で lo 1040 が上限 900 超過のため fin の lo を粗く／（merge-audit4 2026-12-21 追記）：頭側＋背ビレ側の統合再構築で hi 6314三角形・468.9KB と上限超過のため ring hi 1.0→0.92 に強化
SPECIES["kanmonhata"]["img_q"] = 68  # merge-audit4 2026-12-21：hi 容量超過のため 72→68
SPECIES["higehagi"]["tri_k"] = dict(ring=(0.78, 0.714), subdiv=(300, 27))  # 予算調整（2026-12-21、build-fix-headfin 仕上げ）：hi 6003三角形と上限を僅かに超過のため hi の輪を 0.82→0.78 に強化
SPECIES["meganeagoamadai"]["tri_k"] = dict(ring=(1.0, 0.9))
SPECIES["rabuka"]["tri_k"] = dict(st=(0.85, 0.85))
SPECIES["sheephead"]["tri_k"] = dict(ring=(1.0, 0.7))
SPECIES["yaitohata"]["tri_k"] = dict(ring=(0.85, 0.8), fin=(1.25, 1.0))  # 予算調整（2026-12-21、build-fix-dorsalfin）：背ビレ分離で hi 6276 が上限 6000 超過のため fin の hi を粗く
SPECIES["yaitohata"]["img_q"] = 75
SPECIES["amimecho"]["img_q"] = 82
# 予算調整（2026-12-21、build-fix-headfin 仕上げ）：頭側ラインの最終収録分で予算（hi 6000三角形/450KB・lo 900三角形/320KB）を
# 超過した種を tri_k / img_q で収める。対象は頭側ラインで再構築した種のみ（各種の実測値は build-fix-headfin/report.md 参照）。
SPECIES["akamatsukasa"]["tri_k"] = dict(ring=(0.79, 0.714), subdiv=(300, 36), fin=(1.55, 1.0))  # hi 6970三角形・452.5KB 超過のため（旧 ring 0.95・img_q 85 から強化。第1段 ring 0.88・fin 1.25 で 6405、第2段 ring 0.82・fin 1.45 で 6045 と僅かに残り、第3段で ring 0.79・fin 1.55 へ）
SPECIES["akamatsukasa"]["img_q"] = 76
SPECIES["gardeneel"]["tri_k"] = dict(st=(0.5, 0.62), ring=(0.8, 0.85))  # hi 11328三角形・lo 1272三角形 超過のため（long_body=3.0。同型の nishikianago の実績値を採用）
SPECIES["gardeneel"]["img_q"] = 72
SPECIES["gomahagi"]["tri_k"] = dict(ring=(0.9, 0.65), subdiv=(300, 28), fin=(1.15, 1.1))  # hi 6208三角形・523.1KB、lo 1256三角形・356.4KB 超過のため（tri_k 新規）
SPECIES["gomahagi"]["img_q"] = 74
SPECIES["hounenneso"]["tri_k"] = dict(ring=(0.88, 0.714), subdiv=(300, 32))  # hi 6124三角形 超過のため（旧 ring 0.95 から強化）
SPECIES["shinonomesakatazame"]["tri_k"] = dict(ring=(0.85, 0.714), subdiv=(300, 32))  # hi 6608三角形 超過のため（tri_k 新規）
SPECIES["torautsubo"]["tri_k"] = dict(st=(0.75, 0.7), ring=(0.85, 0.8))  # hi 8180三角形・517.9KB、lo 1070三角形 超過のため（tri_k 新規。long_body=2.5、maanago の先例に倣う）
SPECIES["torautsubo"]["img_q"] = 78
SPECIES["utsubo"]["tri_k"] = dict(st=(0.75, 0.7), ring=(0.85, 0.8))  # hi 8174三角形・524.0KB、lo 1070三角形 超過のため（tri_k 新規。long_body=2.5、torautsubo と同型）
SPECIES["utsubo"]["img_q"] = 78
SPECIES["yamihata"]["tri_k"] = dict(ring=(0.86, 0.64), subdiv=(300, 26), fin=(1.18, 1.0))  # lo 1010三角形 超過のため（lo の輪を絞り細分上限も付ける。hi 側は旧設定を維持）
SPECIES["yokosimakurodai"]["tri_k"] = dict(ring=(0.84, 0.786), subdiv=(300, 32), fin=(1.25, 1.0))  # hi 6348三角形・463.6KB 超過のため（旧 ring 0.9・fin 1.12・img_q 80 から強化）
SPECIES["yokosimakurodai"]["img_q"] = 76
SPECIES["usumebaru"]["tri_k"] = dict(ring=(1.0, 0.66), subdiv=(300, 28))  # hi 460.1KB（容量のみ）、lo 950三角形 超過のため（tri_k 新規）
SPECIES["usumebaru"]["img_q"] = 76
SPECIES["medai"]["tri_k"] = dict(ring=(1.0, 0.68), subdiv=(300, 28))  # lo 972三角形 超過のため（tri_k 新規。hi は変更なし）
SPECIES["tengukawahagi"]["tri_k"] = dict(ring=(1.0, 0.68), subdiv=(300, 28))  # lo 930三角形 超過のため（tri_k 新規。hi は変更なし）
SPECIES["nisemochi"]["tri_k"] = dict(ring=(1.0, 0.85))  # 予算調整（2026-12-21、merge-audit4）：背ビレ側修正の再構築で lo 982三角形と上限 900 超過のため tri_k 新規（hi は変更なし）
# 魚以外の暫定経路（hover 登録）で作られていた魚種を SPECIES 本体へ登録
# （元は species_hover_* の登録が条件付きマージで隠れたり、build-hover 経由でしか
# 有効にならなかった。実効 cfg をそのまま移し、fin_sep / tail_grad 等を加えた）。
SPECIES.update({
    "angler": {'name': 'チョウチンアンコウ', 'length': 0.3, 'width': 0.55, 'sec': (0.5, 0.45), 'head_wide': {'k': 1.25, 'end': 0.45}, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.8, 'freq': 0.8, 'amp': 0.4, 'env': [0.02, -0.05, 0.1]}, 'fin_sep': 'dorsal', 'tail_grad': True, 'pect_base_clamp': True},
    "aoyagara": {'name': 'アオヤガラ', 'length': 0.8, 'width': 0.28, 'long_body': 1.6, 'head_taper': 1.5, 'img_q': 75, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.62, 'freq': 1.0, 'amp': 0.9, 'env': [0.05, -0.01, 0.075]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "hekoayu": {'name': 'ヘコアユ', 'length': 0.14, 'width': 0.28, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'anal', 'tail_grad': True, 'pect_base_clamp': True},
    "herayagara": {'name': 'ヘラヤガラ', 'length': 0.6, 'width': 0.3, 'long_body': 1.6, 'head_taper': 1.5, 'img_q': 75, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.62, 'freq': 1.0, 'amp': 0.9, 'env': [0.05, -0.01, 0.075]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "higanfugu": {'name': 'ヒガンフグ', 'length': 0.3, 'width': 0.5, 'sec': (0.5, 0.45), 'snout_keep': True, 'body_open': 5, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "hitozurahari": {'name': 'ヒトヅラハリセンボン', 'length': 0.35, 'width': 0.55, 'sec': (0.5, 0.45), 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "ishigakifugu": {'name': 'イシガキフグ', 'length': 0.45, 'width': 0.58, 'sec': (0.5, 0.45), 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "ishiyouji": {'name': 'イシヨウジ', 'length': 0.2, 'width': 0.3, 'long_body': 1.6, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.62, 'freq': 1.0, 'amp': 0.9, 'env': [0.05, -0.01, 0.075]}, 'fin_sep': 'dorsal', 'tail_grad': True, 'pect_base_clamp': True},
    "kaeruanko": {'name': 'オオモンカエルアンコウ', 'length': 0.3, 'width': 0.52, 'sec': (0.5, 0.45), 'head_wide': {'k': 1.2, 'end': 0.4}, 'img_q': 60, 'tri_k': {'ring': (1.0, 0.75)}, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "kitamakura": {'name': 'キタマクラ', 'length': 0.13, 'width': 0.48, 'sec': (0.5, 0.45), 'snout_keep': True, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "kokutenfugu": {'name': 'コクテンフグ', 'length': 0.25, 'width': 0.55, 'sec': (0.5, 0.45), 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "kurogutsu": {'name': 'クロアンコウ', 'length': 0.3, 'width': 0.55, 'sec': (0.5, 0.45), 'head_wide': {'k': 1.2, 'end': 0.45}, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.8, 'freq': 0.8, 'amp': 0.4, 'env': [0.02, -0.05, 0.1]}, 'fin_sep': 'anal', 'tail_grad': True, 'pect_base_clamp': True},
    "lagoonpipefish": {'name': 'オイランヨウジ', 'length': 0.18, 'width': 0.3, 'long_body': 1.6, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.62, 'freq': 1.0, 'amp': 0.9, 'env': [0.05, -0.01, 0.075]}, 'fin_sep': 'dorsal', 'tail_grad': True, 'pect_base_clamp': True},
    "moyoufugu": {'name': 'モヨウフグ', 'length': 0.5, 'width': 0.55, 'sec': (0.5, 0.45), 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "sazanamifugu": {'name': 'サザナミフグ', 'length': 0.4, 'width': 0.55, 'sec': (0.5, 0.45), 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "shimakinchaku": {'name': 'シマキンチャクフグ', 'length': 0.09, 'width': 0.48, 'sec': (0.5, 0.45), 'snout_keep': True, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.9, 'freq': 1.2, 'amp': 0.5, 'env': [0.02, -0.08, 0.16]}, 'fin_sep': 'dorsal+anal', 'tail_grad': True, 'pect_base_clamp': True},
    "youjiuo": {'name': 'ヨウジウオ', 'length': 0.25, 'width': 0.3, 'long_body': 1.6, 'atlas': 2, 'pect_img': 'auto', 'clean_fin_base': True, 'crafted_tail': True, 'gill_rim_skin': True, 'eye_fill': True, 'mouth_no_cut': True, 'eye_dome': 0.4, 'fin_side': True, 'fold_full': True, 'pect_root_side': True, 'fin_edge_smooth': True, 'fin_no_white': True, 'pack_skyline': True, 'jaw_single': True, 'pect_attach': True, 'tight_clip': True, 'eye_back_hide': True, 'swim': {'lam': 0.62, 'freq': 1.0, 'amp': 0.9, 'env': [0.05, -0.01, 0.075]}, 'fin_sep': 'dorsal', 'tail_grad': True, 'pect_base_clamp': True},
})


# ---------------- image helpers ----------------

# ============================================================================
# loft2（風船感改善 A2、2026-12-21。設計の正本は lab-reef/balloon-design-phase2/3）
# 厚みを「その列の半体高 × width」から切り離し、体長基準の独立プロファイルにする。
#   halfW(x) = 0.5 * T * L_body * p(x) * t_scale相当（T は種の実効値）
#   x は吻端 0 〜 尾ビレ付け根 1（工場座標 X = x * X_cb、X は尾ビレ先端まで 1）。
#   p(x) は目印点 7 点の PCHIP 補間。クランプ c_min=0.10 / c_max=1.0（F6・F10 の頭部は 1.4）。
# 断面は第 3 回の拡張式 F(v) = 1 - (1 - f(φ(v)))^k（v_c で最大幅の高さを独立化）。
# 種の登録行に loft2=dict(type=..., lab=True/False, keel=..., vc=..., T=...) を付けた種だけ有効。
# loft2 が無い種は従来方式のまま（構築結果は変わらない）。
# A2.5（2026-12-21。解剖相談 第4回の確定事項を反映）：
#   ・P6（尾ビレ付け根）は P5（尾柄）と同等か少し厚い（目安 P5×1.0〜1.15。下尾骨と鰭条の
#     根元が扇形に広がるため）。型表の P6 を全型でこの規則に直し、移行・キールでも保証する。
#     F7 だけは P6 が尾端そのもの（付け根の継ぎ目が無い）ので規則の対象外とし、下限のみ置く。
#   ・尾の継ぎ目は、胴側を 0 へ潰すのでなく、尾ビレ部品の根元に胴の P6 と同じ厚みを付け、
#     ヒレ長の 27% で膜の厚み（0.2mm）まで減らして連続させる（_loft2_caudal_root）。
#   ・lab 移行の尾側（P4 以降）は、型プロファイルを種の P3 で比例させた値で頭打ちにする。
#     lab 側は k×hh の素の幅に TOP_PROF 包絡（前 1/3 で最大、尾柄へ一様に細る）を重ねて
#     尾の太さを抑えているが、移行データ（k と maxW のみ）には包絡が含まれず、k が尾側で
#     上がる群（AJ・CH 等）では尾が胴より太くなった（ブリ・ツバメウオで実測）。包絡の
#     移植（種ごとの swimKind が要る）は全種展開時の課題とし、A2.5 では型の形で代用する。
#   ・maxW は lab と同じ「安全弁のクランプ」のまま使う（A2 で疑った core の頭打ちは
#     core を持つ種だけの話で、基準セットの移行種には無いことを lab の body.ts で確認）。
# ============================================================================
LOFT2_FORM_S = [0.0, 0.1, 0.25, 0.45, 0.65, 0.85, 1.0]  # lab shapes.ts の FORM_S

LOFT2_TYPES = {
    # prof: 目印点 7 点 (x, p)。sec: p=腹側の縁の鋭さ, q=背側, vc=最大幅の高さ(-1腹〜+1背),
    # kup/kdn=側面の平らさ（背側／腹側）。head: x<P2 の上書き（P2 前後 ±0.05 で smoothstep）。
    # xcb: X_cb の型既定値（方法 3）。
    "F1": dict(T=0.17, xcb=0.84,
               prof=[(0, 0.12), (0.10, 0.55), (0.24, 0.92), (0.38, 1.0), (0.65, 0.70), (0.90, 0.22), (1, 0.24)],
               sec=dict(p=0.50, q=0.55, vc=0.00, kup=1.0, kdn=1.0), head=dict(k=1.3)),
    "F2": dict(T=0.15, xcb=0.82,
               prof=[(0, 0.15), (0.12, 0.55), (0.30, 0.95), (0.38, 1.0), (0.65, 0.62), (0.85, 0.28), (1, 0.30)],
               sec=dict(p=0.55, q=0.70, vc=0.10, kup=1.15, kdn=1.15), head=dict(k=1.6)),
    "F3": dict(T=0.11, xcb=0.85,
               prof=[(0, 0.12), (0.17, 0.60), (0.32, 0.95), (0.40, 1.0), (0.65, 0.55), (0.88, 0.30), (1, 0.32)],
               sec=dict(p=0.85, q=0.95, vc=0.10, kup=1.3, kdn=1.3), head=dict(k=2.0)),
    "F4": dict(T=0.10, xcb=0.85,
               prof=[(0, 0.12), (0.10, 0.60), (0.22, 0.95), (0.40, 1.0), (0.65, 0.70), (0.88, 0.30), (1, 0.32)],
               sec=dict(p=0.90, q=0.75, vc=0.10, kup=1.15, kdn=1.15), head=dict(k=1.6)),
    "F5": dict(T=0.20, xcb=0.82,
               prof=[(0, 0.25), (0.12, 0.75), (0.30, 1.0), (0.33, 1.0), (0.65, 0.55), (0.85, 0.25), (1, 0.27)],
               sec=dict(p=0.50, q=0.60, vc=0.00, kup=1.3, kdn=1.3), head=dict(k=1.6)),
    "F6": dict(T=0.16, xcb=0.85,
               prof=[(0, 0.35), (0.10, 0.85), (0.22, 1.0), (0.24, 1.0), (0.60, 0.65), (0.88, 0.35), (1, 0.37)],
               sec=dict(p=0.35, q=0.55, vc=-0.20, kup=1.0, kdn=2.2), head=dict(vc=-0.30, q=0.45)),
    "F7": dict(T=0.06, xcb=1.00,
               prof=[(0, 0.30), (0.05, 0.70), (0.12, 0.95), (0.25, 1.0), (0.60, 0.75), (0.90, 0.35), (1, 0.10)],
               sec=dict(p=0.50, q=0.50, vc=0.00, kup=1.0, kdn=1.0), head=dict()),
    "F8": dict(T=0.38, xcb=0.85,
               prof=[(0, 0.30), (0.15, 0.85), (0.30, 1.0), (0.40, 1.0), (0.65, 0.75), (0.88, 0.30), (1, 0.32)],
               sec=dict(p=0.45, q=0.50, vc=0.00, kup=1.0, kdn=1.0), head=dict()),
    "F9": dict(T=0.37, xcb=0.85,   # A2.5：T を設計範囲（0.27〜0.38）内で 0.32→0.37（A2 実測の逆算。ハコフグ th/ht 0.796→約0.92）
               prof=[(0, 0.35), (0.15, 0.90), (0.30, 1.0), (0.45, 1.0), (0.75, 0.85), (0.85, 0.30), (1, 0.32)],
               sec=None, head=dict()),  # 断面は既存の角丸四角（box 指定）をそのまま使う
    "F10": dict(T=0.16, xcb=0.78,
                prof=[(0, 0.10), (0.08, 0.55), (0.25, 0.95), (0.38, 1.0), (0.65, 0.60), (0.92, 0.25), (1, 0.27)],
                sec=dict(p=0.40, q=0.60, vc=-0.10, kup=1.0, kdn=1.6), head=dict(vc=-0.20, p=0.35)),
    "F11": dict(T=0.06, xcb=0.90,
                prof=[(0, 0.30), (0.12, 0.80), (0.25, 1.0), (0.45, 1.0), (0.70, 0.85), (0.92, 0.40), (1, 0.43)],
                sec=dict(p=0.90, q=0.90, vc=0.00, kup=1.0, kdn=2.5), head=dict()),  # 当面は上面図方式の種に有効化しない
    "F12": dict(T=0.06, xcb=0.95,
                prof=[(0, 0.20), (0.30, 0.70), (0.38, 0.90), (0.50, 1.0), (0.70, 0.80), (0.92, 0.35), (1, 0.37)],
                sec=dict(p=0.50, q=0.50, vc=0.00, kup=1.0, kdn=1.0), head=dict()),
}

# lab（dive/lab/src/fish/shapes.ts）の 7 点係数 k（半幅 ÷ 半体高、FORM_S の位置）と
# maxW（半幅 ÷ 体長の上限）の移行元データ。formOf（種上書き → グループ → 既定）の解決結果。
# grp が '-'（既定フォーム流用）の種は「lab 係数なし」として型既定値を使う（A2 の扱い）。
LOFT2_LAB_FORM = {
    "tuna": dict(k=[0.9, 0.85, 0.8, 0.78, 0.76, 0.8, 0.95], maxw=0.06),      # SB（マグロ）
    "buri": dict(k=[0.75, 0.5, 0.38, 0.34, 0.36, 0.75, 1.2], maxw=0.09),     # AJ（アジ）
    "madai": dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.10),     # TA（フエダイ・イサキ）
    "adeyakko": dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # CH（チョウチョウウオ・ヤッコ）
    "tsubameuo": dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # CH
    "sardine": dict(k=[0.75, 0.55, 0.45, 0.42, 0.4, 0.5, 0.7], maxw=0.07),   # IW（イワシ）
    "kasago": dict(k=[1.0, 1.05, 0.92, 0.75, 0.62, 0.6, 0.7], maxw=0.14),    # KS（カサゴ）
    "magochi": dict(k=[1.4, 1.7, 1.6, 1.4, 1.2, 1.0, 0.9], maxw=0.09),       # 種上書き（コチ）
    "namazu": dict(k=[1.6, 1.5, 1.2, 0.9, 0.65, 0.5, 0.5], maxw=0.10),       # 種上書き（ナマズ）
    "okizayori": dict(k=[0.9, 0.95, 0.9, 0.9, 0.88, 0.9, 0.95], maxw=0.034),  # 種上書き（オキザヨリ）
}

# A2 基準セット（16 種。ヒラメは上面図方式のため対象外）。loft2 の有効化はこの登録だけ。
_LOFT2_BENCH = {
    "tuna": dict(type="F1", lab=True, keel=True),
    "buri": dict(type="F1", lab=True),
    "madai": dict(type="F2", lab=True),
    "adeyakko": dict(type="F3", lab=True, hw_head=dict(end=0.18, k=1.0)),  # 2026-12-22 バッチA：上面で頭が針状に尖るのを楕円の下限で丸める
    "tsubameuo": dict(type="F3", lab=True),
    "sardine": dict(type="F4", prof=[(0, 0.14), (0.10, 0.62), (0.22, 0.97), (0.40, 1.0), (0.65, 0.80), (0.88, 0.45), (1, 0.47)], T=0.115, sec=dict(p=0.68)),  # 2026-12-22 バッチB 種prof：上面で薄すぎた（体幅≒体長の6%）ため後半を厚く。幅は T で決まる（0.5*T*L_body*p）。sec p で腹の竜骨状の尖りを丸める
    "kasago": dict(type="F5", lab=True),
    "magochi": dict(type="F6", lab=True),
    "namazu": dict(type="F6", lab=True),
    "gardeneel": dict(type="F7", T=0.072),   # A2.5 種例外：型既定 0.06 では前方比率が設計点に不足
    "moray": dict(type="F7", T=0.095),       # A2.5 種例外：ウツボは太く型既定が合わない（F7 の型分割は全種展開時に検討）
    "kumadorikaeruankou": dict(type="F8", T=0.49),  # A2.5 種例外：球形の強い種。A2 実測からの逆算値
    "hakofugu": dict(type="F9", prof=[(0, 0.35), (0.15, 0.90), (0.30, 1.0), (0.45, 1.0), (0.75, 0.85), (0.85, 0.48), (1, 0.49)], T=0.37),  # 2026-12-22 形サンプル修正：型既定 prof の尾柄点（0.85で0.30）では上面で後部が細い茎状に見えるため、種profで尾柄を保持（胴の太さは A2.5 どおり不変）
    "hohojirozame": dict(type="F10"),
    "okizayori": dict(type="F12", lab=True),
    "gar": dict(type="F12", T=0.17, hw_head=dict(end=0.30, k=1.12)),         # A2.5 種例外：F12 既定 0.06 は細長魚の想定で、頑丈なガーには細すぎた（A2 で悪化）。2026-12-22 バッチA：吻を上面で幅広く平たいワニ状に（hw_head）
}
for _sid, _l2 in _LOFT2_BENCH.items():
    SPECIES[_sid]["loft2"] = _l2

# ============================================================================
# 全種展開（A2.5 ロールアウト、2026-12-21）：lab shapes.ts の formOf 解決値の転記。
# 基準16種（_LOFT2_BENCH）と既存 LOFT2_LAB_FORM 10種は上書きしない。
# grp が '-'（既定フォーム）の種は「lab 係数なし」として型既定値を使う（A2 の扱い）。
# ============================================================================
LOFT2_LAB_FORM.update({
    'ainame': dict(k=[1.0, 1.05, 0.92, 0.75, 0.62, 0.6, 0.7], maxw=0.14),  # グループ KS
    'akaei2': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'akahachihaze': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'akaharayakko': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'akahimeji': dict(k=[0.95, 0.85, 0.75, 0.68, 0.62, 0.65, 0.8], maxw=0.09),  # グループ SN
    'akakukuri-juv': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'akamanbou': dict(k=[0.6, 0.4, 0.3, 0.28, 0.27, 0.35, 0.6], maxw=0.1),  # 種上書き
    'akamongara': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'akaobibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'akoudai': dict(k=[1.0, 1.05, 0.92, 0.75, 0.62, 0.6, 0.7], maxw=0.14),  # グループ KS
    'amamisuzu': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'amia': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'amiaigo': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'amicho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'amimebudai-juv': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'angler': dict(k=[0.8, 0.95, 0.95, 0.9, 0.8, 0.62, 0.55], maxw=0.2),  # 種上書き
    'aobudai': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'aochibiki': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'aonomehata': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'ayu': dict(k=[0.85, 0.7, 0.6, 0.56, 0.52, 0.6, 0.75], maxw=0.09),  # グループ SK
    'bara-fuedai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'barahata': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'basyou': dict(k=[0.6, 0.55, 0.5, 0.48, 0.5, 0.7, 1.1], maxw=0.041),  # 種上書き
    'benigonbe': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.1),  # グループ HN
    'benizake': dict(k=[0.85, 0.7, 0.6, 0.56, 0.52, 0.6, 0.75], maxw=0.09),  # グループ SK
    'blackcolossoma': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'blackghost': dict(k=[0.7, 0.55, 0.42, 0.36, 0.32, 0.3, 0.35], maxw=0.028),  # 種上書き
    'bluetang': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'bora': dict(k=[0.9, 0.85, 0.8, 0.78, 0.76, 0.8, 0.95], maxw=0.06),  # グループ TM
    'boxfish-juv': dict(k=[1.0, 1.05, 1.05, 1.05, 1.0, 0.85, 0.75], maxw=0.2),  # 種上書き
    'burimodoki': dict(k=[0.75, 0.5, 0.38, 0.34, 0.36, 0.75, 1.2], maxw=0.09),  # グループ AJ
    'chouchoukoshoudai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'chouchouuo': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'chouhan': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'chouzame': dict(k=[1.5, 1.25, 1.05, 0.9, 0.85, 0.8, 0.8], maxw=0.08),  # 種上書き
    'clownfish': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'coelacanth': dict(k=[0.9, 0.85, 0.72, 0.62, 0.55, 0.55, 0.6], maxw=0.11),  # 種上書き
    'dangouo': dict(k=[1.0, 1.05, 1.05, 1.0, 0.9, 0.75, 0.7], maxw=0.22),  # 種上書き
    'dekobugaraa': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'denkinamazu': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'dojou': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'elephantnose': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'fueyakko': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'futairo': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'fuurai': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'gengorobuna': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'gigi': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'ginkagami': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'ginmedai': dict(k=[0.55, 0.5, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # 種上書き
    'gitibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'gomamongara': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'gonzui': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'gt': dict(k=[0.8, 0.55, 0.42, 0.38, 0.4, 0.8, 1.3], maxw=0.1),  # 種上書き
    'hadakaiwashi': dict(k=[0.8, 0.65, 0.55, 0.5, 0.45, 0.45, 0.55], maxw=0.08),  # グループ SH
    'hagebudai': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'hakobera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'hakuren': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'hammerhead': dict(k=[1.6, 1.3, 1.0, 0.85, 0.75, 0.75, 0.9], maxw=0.22),  # 種上書き
    'hanabirakuma': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'hanabirautsubo': dict(k=[0.9, 0.95, 0.85, 0.75, 0.6, 0.45, 0.35], maxw=0.05),  # 種上書き
    'hanagoi': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'hanagonbe': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'hanagurocho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'hatampo': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'hatatatedai': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'hatatatehaze': dict(k=[0.85, 0.75, 0.62, 0.55, 0.5, 0.48, 0.5], maxw=0.055),  # 種上書き
    'heteromorpha': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'hifukiaigo': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'higedai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'higehagi': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'himetsubameuo': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'hirenaga': dict(k=[0.75, 0.45, 0.3, 0.26, 0.24, 0.35, 0.6], maxw=0.08),  # 種上書き
    'hokke': dict(k=[1.0, 1.05, 0.92, 0.75, 0.62, 0.6, 0.7], maxw=0.14),  # グループ KS
    'hokutobera-fem': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'honmoroko': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'honsomewake': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'hoshigonbe': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.1),  # グループ HN
    'houbou': dict(k=[0.95, 1.0, 0.9, 0.8, 0.7, 0.65, 0.7], maxw=0.07),  # 種上書き
    'hounenneso': dict(k=[0.8, 0.65, 0.55, 0.5, 0.45, 0.45, 0.55], maxw=0.08),  # グループ SH
    'indohimeji': dict(k=[0.95, 0.85, 0.75, 0.68, 0.62, 0.65, 0.8], maxw=0.09),  # グループ SN
    'indokaeruuo': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'ira': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'irobudai': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'isaki': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'ishigakidai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'ishigakisuzu': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'isomaguro': dict(k=[0.8, 0.75, 0.7, 0.68, 0.7, 0.95, 1.5], maxw=0.12),  # グループ SB
    'issentakasago': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'itachiuo': dict(k=[0.85, 0.75, 0.62, 0.55, 0.5, 0.45, 0.45], maxw=0.04),  # 種上書き
    'itohikiaji-juv': dict(k=[0.75, 0.5, 0.38, 0.34, 0.36, 0.75, 1.2], maxw=0.09),  # グループ AJ
    'itou': dict(k=[0.85, 0.7, 0.6, 0.56, 0.52, 0.6, 0.75], maxw=0.09),  # グループ SK
    'itoyo': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'ittoudai': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'kagamicho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'kagokakidai': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'kajika': dict(k=[1.3, 1.3, 1.1, 0.85, 0.65, 0.55, 0.6], maxw=0.11),  # 種上書き
    'kanmonhata': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'kanmuri': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'kasumiaji': dict(k=[0.75, 0.5, 0.38, 0.34, 0.36, 0.75, 1.2], maxw=0.09),  # グループ AJ
    'kasumichouchouuo': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'kawayoshinobori': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'kihada': dict(k=[0.8, 0.75, 0.7, 0.68, 0.7, 0.95, 1.5], maxw=0.12),  # グループ SB
    'kihassoku': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'kiirohagi': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'kinchakudai2': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'kinchakuhagi': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'kingyohanadai': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.1),  # グループ HN
    'kinmedai': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'kinmemodoki2': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'kinsenhaze': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'kinsenishimochi': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'kinubari': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'kirinmino': dict(k=[1.0, 1.05, 0.92, 0.75, 0.62, 0.6, 0.7], maxw=0.14),  # グループ KS
    'kitsunebera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'knifejaw': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'kobanaji': dict(k=[0.75, 0.5, 0.38, 0.34, 0.36, 0.75, 1.2], maxw=0.09),  # グループ AJ
    'kobanzame': dict(k=[1.3, 1.25, 1.0, 0.8, 0.7, 0.65, 0.7], maxw=0.07),  # 種上書き
    'kobudai': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'koganekyusen': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'koi': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'kokuhanara': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'konoshiro': dict(k=[0.75, 0.55, 0.45, 0.42, 0.4, 0.5, 0.7], maxw=0.07),  # グループ IW
    'kooriuo': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'kotohiki': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'kudagonbe': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.1),  # グループ HN
    'kue': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'kugibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'kujakubera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'kuroheriitohikibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'kurohoshimanjuu': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'kurosora': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'lionfish': dict(k=[0.95, 0.85, 0.7, 0.62, 0.55, 0.6, 0.7], maxw=0.08),  # 種上書き
    'maanago': dict(k=[1.0, 1.0, 0.95, 0.85, 0.7, 0.5, 0.35], maxw=0.03),  # 種上書き
    'madaratarumi': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'majiriaigo': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'matsukasa': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'medaka': dict(k=[0.9, 0.95, 0.9, 0.9, 0.88, 0.9, 0.95], maxw=0.03),  # グループ DT
    'mejina': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'mikadocho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'minamiakaeso': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'misuji': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'misujicho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'mitsuboshi': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'mizuuo': dict(k=[0.8, 0.65, 0.55, 0.5, 0.45, 0.45, 0.55], maxw=0.08),  # グループ SH
    'monngara': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'montsukihagi': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'moorishidol': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'munatenbera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'murasame': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'musujikoshoudai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'namemongara': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'namidakurohagi': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'napoleon': dict(k=[0.9, 0.75, 0.62, 0.55, 0.5, 0.55, 0.75], maxw=0.12),  # 種上書き
    'nejirinbou': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'nekozame': dict(k=[1.1, 1.15, 1.1, 0.95, 0.8, 0.7, 0.75], maxw=0.1),  # 種上書き
    'nigoi': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'nijiginpo': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'nijimasu': dict(k=[0.85, 0.7, 0.6, 0.56, 0.52, 0.6, 0.75], maxw=0.09),  # グループ SK
    'nipponbaratanago': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'nisefuurai': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'nisekurosujiginpo': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'nisemochi': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'nishikibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'nishikigoi-p12': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'nishikiyakko': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'nisikiteguri': dict(k=[1.0, 1.0, 0.9, 0.8, 0.7, 0.65, 0.7], maxw=0.12),  # 種上書き
    'nitari': dict(k=[0.8, 0.95, 0.95, 0.85, 0.75, 0.75, 0.85], maxw=0.09),  # 種上書き
    'nodogurobera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'nokogirihagi': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'noro': dict(k=[0.9, 0.85, 0.75, 0.6, 0.45, 0.35, 0.3], maxw=0.05),  # 種上書き
    'nunosarashi': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'nutaunagi': dict(k=[1.0, 1.0, 0.95, 0.85, 0.7, 0.5, 0.3], maxw=0.04),  # 種上書き
    'oarfish': dict(k=[0.4, 0.3, 0.22, 0.2, 0.2, 0.18, 0.18], maxw=0.012),  # 種上書き
    'obibudai-male': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'obitensu': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'odorihaze': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'ogurotoragisu': dict(k=[0.95, 0.85, 0.75, 0.68, 0.62, 0.65, 0.8], maxw=0.09),  # グループ SN
    'okieso': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'ondenzame': dict(k=[1.0, 1.05, 1.0, 0.95, 0.85, 0.8, 0.8], maxw=0.1),  # 種上書き
    'onidaruma': dict(k=[1.0, 1.1, 1.0, 0.85, 0.7, 0.65, 0.7], maxw=0.18),  # 種上書き
    'onihatatate': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'onikamasu': dict(k=[0.9, 0.85, 0.8, 0.78, 0.76, 0.8, 0.95], maxw=0.06),  # グループ TM
    'oofueyakkodai': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'ookamiuo': dict(k=[1.0, 0.95, 0.85, 0.7, 0.55, 0.45, 0.4], maxw=0.07),  # 種上書き
    'oomonhagebudai': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'otomebera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'oyabicha': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'piranha': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'piraruku': dict(k=[1.1, 1.0, 0.85, 0.7, 0.6, 0.55, 0.6], maxw=0.08),  # 種上書き
    'rabuka': dict(k=[1.2, 1.1, 0.95, 0.8, 0.65, 0.55, 0.5], maxw=0.05),  # 種上書き
    'redtailblackshark': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'remonsuzu': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'renten': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'rokusen': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'rurihata': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'rurisuzu': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'ryuuguuberaginpo': dict(k=[0.8, 0.7, 0.62, 0.58, 0.55, 0.5, 0.5], maxw=0.025),  # 種上書き
    'sabahi': dict(k=[0.75, 0.55, 0.45, 0.42, 0.4, 0.5, 0.7], maxw=0.07),  # グループ IW
    'sangoaigo': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'sarasagonbe': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.1),  # グループ HN
    'sarasahata': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'sazanamiyakko': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'sazanamiyakko-juv': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'segurocho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'sennendai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'shichisencho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'shiira': dict(k=[0.9, 0.85, 0.8, 0.78, 0.76, 0.8, 0.95], maxw=0.06),  # グループ TM
    'shikonhatatatehaze': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'shimahagi': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'shinkaikusauo': dict(k=[1.0, 1.0, 0.9, 0.75, 0.55, 0.4, 0.3], maxw=0.09),  # 種上書き
    'shirakodai': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'shirogisu': dict(k=[0.95, 0.85, 0.75, 0.68, 0.62, 0.65, 0.8], maxw=0.09),  # グループ SN
    'shirowani': dict(k=[0.85, 1.0, 1.0, 0.9, 0.8, 0.8, 0.9], maxw=0.1),  # 種上書き
    'sorasuzu': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'soushihagi': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'sudarecho': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'sukashitenjiku': dict(k=[0.85, 0.62, 0.5, 0.45, 0.42, 0.5, 0.7], maxw=0.11),  # グループ ME
    'sumatra': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'sumirenaga': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'sumitsuki': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'suzuki': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'takabe': dict(k=[0.75, 0.5, 0.38, 0.34, 0.36, 0.75, 1.2], maxw=0.09),  # グループ AJ
    'takanohadai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'tarekuchibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'tatejima': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
    'tengudai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'tenguhagi': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'tengukawahagi': dict(k=[0.65, 0.42, 0.3, 0.26, 0.25, 0.35, 0.55], maxw=0.09),  # グループ KW
    'tengumodoki': dict(k=[0.7, 0.45, 0.3, 0.25, 0.23, 0.35, 0.6], maxw=0.08),  # グループ NZ
    'teppouuo': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'teresu': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'tsubametanabatauo': dict(k=[0.8, 0.55, 0.42, 0.38, 0.34, 0.45, 0.65], maxw=0.11),  # グループ SZ
    'tsumaguro': dict(k=[0.8, 0.95, 0.95, 0.85, 0.75, 0.75, 0.9], maxw=0.09),  # 種上書き
    'tsuyubera-juv': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'ugui': dict(k=[1.05, 1.0, 0.85, 0.72, 0.6, 0.55, 0.6], maxw=0.1),  # グループ KO
    'umeiro': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'umeiromodoki': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'umitanago': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'wanitokagegisu': dict(k=[0.8, 0.65, 0.55, 0.5, 0.45, 0.45, 0.55], maxw=0.08),  # グループ SH
    'whaleshark': dict(k=[1.9, 1.6, 1.25, 1.1, 0.9, 0.85, 1.0], maxw=0.12),  # 種上書き
    'yamame': dict(k=[0.85, 0.7, 0.6, 0.56, 0.52, 0.6, 0.75], maxw=0.09),  # グループ SK
    'yansennishikibera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'yashabera': dict(k=[0.85, 0.68, 0.55, 0.5, 0.47, 0.55, 0.75], maxw=0.1),  # グループ BE
    'yokoshimasawara': dict(k=[0.8, 0.75, 0.7, 0.68, 0.7, 0.95, 1.5], maxw=0.12),  # グループ SB
    'yokosimakurodai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'yomegochi-female': dict(k=[1.0, 1.05, 0.92, 0.75, 0.62, 0.6, 0.7], maxw=0.14),  # グループ KS
    'yosujifuedai': dict(k=[0.8, 0.58, 0.45, 0.4, 0.38, 0.5, 0.75], maxw=0.1),  # グループ TA
    'yotsumeuo': dict(k=[1.0, 1.0, 0.9, 0.82, 0.75, 0.72, 0.8], maxw=0.1),  # グループ HZ
    'yukatahata': dict(k=[0.9, 0.78, 0.66, 0.58, 0.52, 0.6, 0.8], maxw=0.12),  # グループ HA
    'yuuzen': dict(k=[0.7, 0.42, 0.26, 0.22, 0.2, 0.27, 0.4], maxw=0.07),  # グループ CH
})

_LOFT2_ROLLOUT = {
    'ainame': dict(type='F2', lab=True),
    'akaamadai': dict(type='F2'),
    'akaei2': dict(type='F2', lab=True),
    'akahachihaze': dict(type='F6', lab=True),
    'akaharayakko': dict(type='F3', lab=True),
    'akahimeji': dict(type='F2', lab=True),
    'akakukuri-juv': dict(type='F3', lab=True),
    'akamanbou': dict(type='F3', lab=True),
    'akamongara': dict(type='F3', lab=True),
    'akaobibera': dict(type='F2', lab=True),
    'akoudai': dict(type='F5', lab=True),
    'amamisuzu': dict(type='F2', lab=True),
    'amia': dict(type='F2', lab=True),
    'amiaigo': dict(type='F3', lab=True),
    'amicho': dict(type='F3', lab=True),
    'amimebudai-juv': dict(type='F2', lab=True),
    'angler': dict(type='F8', prof=[(0, 0.30), (0.15, 0.85), (0.30, 1.0), (0.45, 1.0), (0.65, 0.78), (0.85, 0.55), (1, 0.56)], T=0.40, maxw=0.22, hw_head=dict(end=0.30, k=0.80)),  # 2026-12-22 バッチA：レモン断面の解消（T増＋頭部の楕円の下限で上面形をほぼ球形へ）。2026-12-22 形サンプル修正：lab移行＋尾側キャップでは後半の幅が落ち（実測で後半が頭部の丸い塊＋細い刃状になり、前から見ると顔だけ円形に張り出す）、種profへ切替えて後半（x=0.65で0.78、0.85で0.55）を保持
    'aobudai': dict(type='F2', lab=True),
    'aochibiki': dict(type='F2', lab=True),
    'aonomehata': dict(type='F2', lab=True),
    'arandaspis': dict(type='F6'),
    'ayu': dict(type='F1', lab=True),
    'bara-fuedai': dict(type='F2', lab=True),
    'barahata': dict(type='F2', lab=True),
    'basyou': dict(type='F1', lab=True),
    'benigonbe': dict(type='F2', lab=True),
    'benizake': dict(type='F1', lab=True),
    'blackbass': dict(type='F2'),
    'blackcolossoma': dict(type='F3', lab=True),
    'blackghost': dict(type='F7', lab=True),
    'bluegill': dict(type='F3'),
    'bluetang': dict(type='F3', lab=True),
    'bora': dict(type='F1', lab=True),
    'boxfish-juv': dict(type='F9', lab=True),
    'burimodoki': dict(type='F1', lab=True, keel=True),
    'chouchoukoshoudai': dict(type='F2', lab=True),
    'chouchouuo': dict(type='F3', lab=True),
    'chouhan': dict(type='F3', lab=True),
    'chouzame': dict(type='F1', lab=True),
    'clownfish': dict(type='F2', lab=True),
    'coelacanth': dict(type='F2', lab=True),
    'dangouo': dict(type='F8', lab=True),
    'dekobugaraa': dict(type='F2', lab=True),
    'denkinamazu': dict(type='F6', lab=True, T=0.20, maxw=0.13, hw_head=dict(end=0.16, k=0.85)),  # 2026-12-22 バッチA：前半身を太い円筒へ（T・maxw 増）、頭は幅広で平たく
    'discus': dict(type='F3'),
    'dojou': dict(type='F7', lab=True),
    'dunkleosteus': dict(type='F5'),
    'elephantnose': dict(type='F2', lab=True),
    'eusthenopteron': dict(type='F1'),
    'flamingocichlid': dict(type='F2'),
    'fueyakko': dict(type='F3', lab=True),
    'futairo': dict(type='F6', lab=True),
    'fuurai': dict(type='F3', lab=True),
    'gengorobuna': dict(type='F2', lab=True),
    'gigi': dict(type='F6', lab=True),
    'ginkagami': dict(type='F3', lab=True),
    'ginmedai': dict(type='F3', lab=True),
    'gisu': dict(type='F1'),
    'gitibera': dict(type='F2', lab=True),
    'gomamongara': dict(type='F3', lab=True),
    'gonzui': dict(type='F6', lab=True),
    'gt': dict(type='F1', lab=True, keel=True),
    'hadakaiwashi': dict(type='F2', lab=True),
    'hagebudai': dict(type='F2', lab=True),
    'hakobera': dict(type='F2', lab=True),
    'hakuren': dict(type='F2', lab=True),
    'hammerhead': dict(type='F10', lab=True),
    'hanabirakuma': dict(type='F2', lab=True),
    'hanabirautsubo': dict(type='F7', lab=True),
    'hanagoi': dict(type='F2', lab=True),
    'hanagonbe': dict(type='F2', lab=True),
    'hanagurocho': dict(type='F3', lab=True),
    'hanahige': dict(type='F7'),
    'hatampo': dict(type='F2', lab=True),
    'hatatatedai': dict(type='F3', lab=True),
    'hatatatehaze': dict(type='F4', lab=True),
    'helicoprion': dict(type='F10'),
    'heteromorpha': dict(type='F2', lab=True),
    'hifukiaigo': dict(type='F3', lab=True),
    'higedai': dict(type='F2', lab=True),
    'higehagi': dict(type='F3', lab=True),
    'hime': dict(type='F6'),
    'himetsubameuo': dict(type='F3', lab=True),
    'hirenaga': dict(type='F3', lab=True),
    'hokke': dict(type='F2', lab=True),
    'hokutobera-fem': dict(type='F2', lab=True),
    'honmoroko': dict(type='F2', lab=True),
    'honsomewake': dict(type='F2', lab=True),
    'hoshigonbe': dict(type='F2', lab=True),
    'houbou': dict(type='F5', lab=True, hw_head=dict(end=0.32, k=1.05), maxw=0.125),  # 2026-12-22 バッチA：頭を上面で幅広く（骨板の箱形の頭の下限）。2026-12-22 形サンプル修正：lab maxw=0.07（半幅÷体長）が全域に効き、体幅が実測で全長比0.04m級の棒状になっていた（実物の頭幅は体長比で約2倍）。種maxw上書きで頭幅を確保
    'hounenneso': dict(type='F3', lab=True),
    'ibodai': dict(type='F3'),
    'indohimeji': dict(type='F2', lab=True),
    'indokaeruuo': dict(type='F6', lab=True),
    'ira': dict(type='F2', lab=True),
    'irobudai': dict(type='F2', lab=True),
    'isaki': dict(type='F2', lab=True),
    'ishigakidai': dict(type='F2', lab=True),
    'ishigakisuzu': dict(type='F2', lab=True),
    'isomaguro': dict(type='F1', lab=True, keel=True),
    'issentakasago': dict(type='F1', lab=True),
    'itachiuo': dict(type='F7', lab=True),
    'itohikiaji-juv': dict(type='F3', lab=True, keel=True),
    'itou': dict(type='F1', lab=True),
    'itoyo': dict(type='F4', lab=True),
    'ittoudai': dict(type='F2', lab=True),
    'kagamicho': dict(type='F3', lab=True),
    'kagokakidai': dict(type='F2', lab=True),
    'kajika': dict(type='F6', lab=True),
    'kanmonhata': dict(type='F2', lab=True),
    'kanmuri': dict(type='F2', lab=True),
    'kasumiaji': dict(type='F1', lab=True, keel=True),
    'kasumichouchouuo': dict(type='F3', lab=True),
    'kawayoshinobori': dict(type='F6', lab=True),
    'kihada': dict(type='F1', lab=True, keel=True),
    'kihassoku': dict(type='F2', lab=True),
    'kiirohagi': dict(type='F3', lab=True),
    'kinchakudai2': dict(type='F3', lab=True),
    'kinchakuhagi': dict(type='F3', lab=True),
    'kingyohanadai': dict(type='F2', lab=True),
    'kinmedai': dict(type='F3', lab=True),
    'kinmemodoki2': dict(type='F2', lab=True),
    'kinsenhaze': dict(type='F6', lab=True),
    'kinsenishimochi': dict(type='F2', lab=True),
    'kinubari': dict(type='F6', lab=True),
    'kirinmino': dict(type='F5', lab=True),
    'kissinggourami': dict(type='F3'),
    'kitamakura': dict(type='F8'),
    'kitsunebera': dict(type='F2', lab=True),
    'knifejaw': dict(type='F2', lab=True),
    'kobanaji': dict(type='F3', lab=True, keel=True),
    'kobanzame': dict(type='F1', lab=True),
    'kobudai': dict(type='F2', lab=True),
    'koganekyusen': dict(type='F2', lab=True),
    'koi': dict(type='F2', lab=True),
    'kokuhanara': dict(type='F2', lab=True),
    'konoshiro': dict(type='F4', lab=True),
    'kooriuo': dict(type='F6', lab=True),
    'kotohiki': dict(type='F2', lab=True),
    'kudagonbe': dict(type='F2', lab=True),
    'kue': dict(type='F2', lab=True),
    'kugibera': dict(type='F2', lab=True),
    'kujakubera': dict(type='F2', lab=True),
    'kuroheriitohikibera': dict(type='F2', lab=True),
    'kurohoshimanjuu': dict(type='F3', lab=True),
    'kurosora': dict(type='F2', lab=True),
    'kusafugu': dict(type='F8'),
    'leedsichthys': dict(type='F1'),
    'lionfish': dict(type='F5', lab=True),
    'lungfish': dict(type='F7'),
    'maanago': dict(type='F7', lab=True),
    'madaratarumi': dict(type='F2', lab=True),
    'majiriaigo': dict(type='F3', lab=True),
    'manbou': dict(type='F3'),
    'matoudai': dict(type='F3'),
    'matsukasa': dict(type='F2', lab=True),
    'medaka': dict(type='F4', lab=True),
    'mejina': dict(type='F2', lab=True),
    'menadoensis': dict(type='F2'),
    'mikadocho': dict(type='F3', lab=True),
    'minamiakaeso': dict(type='F6', lab=True),
    'misuji': dict(type='F2', lab=True),
    'misujicho': dict(type='F3', lab=True),
    'mitsuboshi': dict(type='F2', lab=True),
    'mizuuo': dict(type='F1', lab=True),
    'monngara': dict(type='F3', lab=True),
    'montsukihagi': dict(type='F3', lab=True),
    'moorishidol': dict(type='F3', lab=True),
    'munatenbera': dict(type='F2', lab=True),
    'murasame': dict(type='F3', lab=True),
    'musujikoshoudai': dict(type='F2', lab=True),
    'namemongara': dict(type='F3', lab=True),
    'namidakurohagi': dict(type='F3', lab=True),
    'nankyokukajika': dict(type='F2'),
    'napoleon': dict(type='F2', lab=True),
    'nejirinbou': dict(type='F6', lab=True),
    'nekozame': dict(type='F10', prof=[(0, 0.38), (0.08, 0.78), (0.25, 0.97), (0.38, 1.0), (0.65, 0.76), (0.92, 0.48), (1, 0.50)], T=0.25, bumps=[dict(x0=0.07, x1=0.30, v0=0.30, v1=0.85, amt=0.18)]),  # 2026-12-22 バッチB 種prof：lab移行＋尾側キャップで吻が尖り後半が鉛筆状に細くなったため直接指定。bumps は眼上隆起（猫の耳）の近似（頭の上側だけの稜線として控えめに）
    'neontetra': dict(type='F2'),
    'nigoi': dict(type='F2', lab=True),
    'nijiginpo': dict(type='F6', lab=True),
    'nijimasu': dict(type='F1', lab=True),
    'nipponbaratanago': dict(type='F2', lab=True),
    'nisefuurai': dict(type='F3', lab=True),
    'nisekurosujiginpo': dict(type='F6', lab=True),
    'nisemochi': dict(type='F2', lab=True),
    'nishikianago': dict(type='F7'),
    'nishikibera': dict(type='F2', lab=True),
    'nishikigoi-p12': dict(type='F2', lab=True),
    'nishikiyakko': dict(type='F3', lab=True),
    'nisikiteguri': dict(type='F6', lab=True),
    'nitari': dict(type='F10', lab=True),
    'nodogurobera': dict(type='F2', lab=True),
    'nokogirihagi': dict(type='F3', lab=True),
    'noro': dict(type='F7', lab=True),
    'nunosarashi': dict(type='F2', lab=True),
    'nutaunagi': dict(type='F7', lab=True),
    'oarfish': dict(type='F4', lab=True),
    'obibudai-male': dict(type='F2', lab=True),
    'obitensu': dict(type='F2', lab=True),
    'odorihaze': dict(type='F6', lab=True),
    'ogurotoragisu': dict(type='F6', lab=True),
    'oikawa': dict(type='F2'),
    'okieso': dict(type='F6', lab=True),
    'ondenzame': dict(type='F10', lab=True),
    'onidaruma': dict(type='F5', lab=True),
    'onihatatate': dict(type='F3', lab=True),
    'onikamasu': dict(type='F1', lab=True),
    'oofueyakkodai': dict(type='F3', lab=True),
    'ookamiuo': dict(type='F6', lab=True),
    'oomonhagebudai': dict(type='F2', lab=True),
    'otomebera': dict(type='F2', lab=True),
    'oyabicha': dict(type='F2', lab=True),
    'oyanirami': dict(type='F2'),
    'piranha': dict(type='F3', lab=True),
    'piraruku': dict(type='F1', prof=[(0, 0.22), (0.10, 0.72), (0.24, 0.95), (0.38, 1.0), (0.65, 0.88), (0.90, 0.60), (1, 0.62)], T=0.14),  # 2026-12-22 バッチB 種prof：lab移行＋尾側キャップで後半が棒状に細くなったため直接指定。T=0.175 では th/ht 0.77 と太すぎたため 0.14 に（幅は 0.5*T*L_body*p で決まる）
    'rabuka': dict(type='F10', lab=True),
    'redtailblackshark': dict(type='F2', lab=True),
    'redtailcatfish': dict(type='F6'),
    'remonsuzu': dict(type='F2', lab=True),
    'renten': dict(type='F3', lab=True),
    'rokusen': dict(type='F2', lab=True),
    'rurihata': dict(type='F2', lab=True),
    'rurisuzu': dict(type='F2', lab=True),
    'ryuuguuberaginpo': dict(type='F6', lab=True),
    'sabahi': dict(type='F1', lab=True),
    'sangoaigo': dict(type='F3', lab=True),
    'sanma': dict(type='F4'),
    'sarasagonbe': dict(type='F2', lab=True),
    'sarasahata': dict(type='F2', lab=True),
    'sazanamifugu': dict(type='F8'),
    'sazanamiyakko': dict(type='F3', lab=True),
    'sazanamiyakko-juv': dict(type='F3', lab=True),
    'segurocho': dict(type='F3', lab=True),
    'sennendai': dict(type='F2', lab=True),
    'shichisencho': dict(type='F3', lab=True),
    'shiira': dict(type='F1', lab=True),
    'shikonhatatatehaze': dict(type='F4', lab=True),
    'shimahagi': dict(type='F3', lab=True),
    'shimakinchaku': dict(type='F8'),
    'shimaumisuzume': dict(type='F9'),
    'shinkaikusauo': dict(type='F8', lab=True),
    'shirakodai': dict(type='F3', lab=True),
    'shirogisu': dict(type='F2', lab=True),
    'shirowani': dict(type='F10', lab=True),
    'silverarowana': dict(type='F4'),
    'soccerpleco': dict(type='F6'),
    'sorasuzu': dict(type='F2', lab=True),
    'soushihagi': dict(type='F3', lab=True),
    'sudarecho': dict(type='F3', lab=True),
    'sukashitenjiku': dict(type='F2', lab=True),
    'sumatra': dict(type='F2', lab=True),
    'sumirenaga': dict(type='F2', lab=True),
    'sumitsuki': dict(type='F3', lab=True),
    'suzuki': dict(type='F2', lab=True),
    'takabe': dict(type='F1', lab=True),
    'takanohadai': dict(type='F2', lab=True),
    'tarekuchibera': dict(type='F2', lab=True),
    'tatejima': dict(type='F3', lab=True),
    'tengudai': dict(type='F3', lab=True),
    'tenguhagi': dict(type='F3', lab=True),
    'tengukawahagi': dict(type='F3', lab=True),
    'tengumodoki': dict(type='F3', lab=True),
    'teppouuo': dict(type='F3', lab=True),
    'teresu': dict(type='F2', lab=True),
    'tsubametanabatauo': dict(type='F2', lab=True),
    'tsumaguro': dict(type='F10', lab=True),
    'tsuyubera-juv': dict(type='F2', lab=True),
    'ugui': dict(type='F2', lab=True),
    'umeiro': dict(type='F2', lab=True),
    'umeiromodoki': dict(type='F1', lab=True),
    'umitanago': dict(type='F2', lab=True),
    'wakasagi': dict(type='F4'),
    'wanitokagegisu': dict(type='F4', lab=True),
    'whaleshark': dict(type='F10', lab=True),
    'yamame': dict(type='F1', lab=True),
    'yansennishikibera': dict(type='F2', lab=True),
    'yashabera': dict(type='F2', lab=True),
    'yogore': dict(type='F10'),
    'yokoshimasawara': dict(type='F1', lab=True, keel=True),
    'yokosimakurodai': dict(type='F2', lab=True),
    'yomegochi-female': dict(type='F6', lab=True),
    'yosujifuedai': dict(type='F2', lab=True),
    'yotsumeuo': dict(type='F2', lab=True),
    'yukatahata': dict(type='F2', lab=True),
    'yuuzen': dict(type='F3', lab=True),
    'zebrautsubo': dict(type='F7'),
}
for _sid, _l2 in _LOFT2_ROLLOUT.items():
    SPECIES[_sid]["loft2"] = _l2

# 上面写真（全種展開で取得した実物の上面写真。ファイルがある種だけ有効になる）
# ただし photo-decisions.json で discarded になった種は使わない（2026-12-22 ピラルクー色ずれ対応：
# 破棄済み写真がフォルダに戻っても構築へ混入しないよう、記録側の判定を正とする）
import glob as _glob
_dec_path = os.path.join(ROOT, "photo-decisions.json")  # パッケージ化に伴い相対化（旧: lab-reef/rollout-a25 の絶対パス）
_discarded = set()
try:
    _dec = json.load(open(_dec_path, encoding="utf-8"))
    _discarded = {k for k, v in _dec.items() if isinstance(v, dict) and v.get("status") == "discarded"}
except Exception as e:
    print("TOPVIEW decisions load skip", e, flush=True)
for _p in _glob.glob(os.path.join(os.environ.get("FISH_TOPVIEW_DIR") or os.path.join(ROOT, "top-photos"), "*_top.png")):  # パッケージ化に伴い相対化
    _sid = os.path.basename(_p)[:-len("_top.png")]
    if _sid in _discarded:
        print("TOPVIEW skip discarded", _sid, flush=True)
        continue
    if _sid in SPECIES:
        SPECIES[_sid]["topview"] = _p


def _pchip_end(h0, h1, d0, d1):
    m = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
    if np.sign(m) != np.sign(d0):
        return 0.0
    if np.sign(d0) != np.sign(d1) and abs(m) > abs(3 * d0):
        return 3 * d0
    return m


def _pchip_eval(xs, ys, xq):
    """PCHIP（Fritsch–Carlson の単調 3 次補間。scipy が無い環境用に自前実装）"""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float); xq = np.asarray(xq, float)
    n = len(xs)
    h = np.diff(xs); d = np.diff(ys) / h
    m = np.zeros(n)
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1 = 2 * h[i] + h[i - 1]; w2 = h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    m[0] = _pchip_end(h[0], h[1], d[0], d[1])
    m[-1] = _pchip_end(h[-1], h[-2], d[-1], d[-2])
    idx = np.clip(np.searchsorted(xs, xq) - 1, 0, n - 2)
    hh = h[idx]; tt = (xq - xs[idx]) / hh
    t2 = tt * tt; t3 = t2 * tt
    return ((2 * t3 - 3 * t2 + 1) * ys[idx] + (t3 - 2 * t2 + tt) * hh * m[idx]
            + (-2 * t3 + 3 * t2) * ys[idx + 1] + (t3 - t2) * hh * m[idx + 1])


def load_rgb(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    a = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1, :, :3].copy()   # top row first
    bpy.data.images.remove(img)
    return a


def box_blur(a, r):
    out = a.astype(np.float32)
    for axis in (0, 1):
        pad = [(0, 0)] * out.ndim
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(out, pad, mode="edge"), axis=axis, dtype=np.float64)
        n = out.shape[axis]
        out = ((np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, np.arange(n), axis=axis))
               / (2 * r + 1)).astype(np.float32)
    return out


def dilate(m, r):
    return box_blur(m.astype(np.float32), r) > 1e-3


def erode(m, r):
    return box_blur(m.astype(np.float32), r) > 0.999


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def to_lin(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def bilinear(a, x, y):
    h, w = a.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64)
    fx = x - x0; fy = y - y0
    if a.ndim == 3:
        fx = fx[..., None]; fy = fy[..., None]
    return ((a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy)
            + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy)


def components(mask, step=2):
    """Connected components (4-neighbour) on a downsampled mask. Returns list of full-res boolean masks,
    largest first."""
    m = mask[::step, ::step]
    h, w = m.shape
    lab = np.zeros((h, w), np.int32)
    flat = m.ravel()
    labf = lab.ravel()
    n = 0
    sizes = []
    for start in np.flatnonzero(flat):
        if labf[start]:
            continue
        n += 1
        q = deque([start]); labf[start] = n; cnt = 0
        while q:
            p = q.popleft(); cnt += 1
            y, x = divmod(p, w)
            for nb in ((p - w) if y > 0 else -1, (p + w) if y < h - 1 else -1, (p - 1) if x > 0 else -1,
                       (p + 1) if x < w - 1 else -1):
                if nb >= 0 and flat[nb] and not labf[nb]:
                    labf[nb] = n; q.append(nb)
        sizes.append(cnt)
    order = np.argsort(sizes)[::-1]
    out = []
    for k in order:
        small = lab == (k + 1)
        full = np.repeat(np.repeat(small, step, 0), step, 1)[:mask.shape[0], :mask.shape[1]] & mask
        out.append(full)
    return out


def align(ref, img):
    """Match size and integer translation of the edited photo to the original (phase correlation)."""
    H, W = ref.shape[:2]
    out = np.zeros_like(ref)
    h, w = min(H, img.shape[0]), min(W, img.shape[1])
    out[:h, :w] = img[:h, :w]
    if h < H:
        out[h:] = out[h - 1:h]
    if w < W:
        out[:, w:] = out[:, w - 1:w]
    la = ref @ np.array([0.3, 0.59, 0.11], np.float32); lb = out @ np.array([0.3, 0.59, 0.11], np.float32)
    la = la - la.mean(); lb = lb - lb.mean()
    Fc = np.fft.fft2(la) * np.conj(np.fft.fft2(lb))
    r = np.fft.ifft2(Fc / (np.abs(Fc) + 1e-9)).real
    dy, dx = np.unravel_index(np.argmax(r), r.shape)
    dy = dy - H if dy > H // 2 else dy
    dx = dx - W if dx > W // 2 else dx
    if abs(dy) <= 12 and abs(dx) <= 12 and (dy or dx):
        out = np.roll(np.roll(out, dy, 0), dx, 1)
    print("align shift", dy, dx)
    return out


def enclosed(m):
    """m に囲まれた穴（m の外で、m の入る箱の縁から m を通らずに行けない所）"""
    ys, xs = np.nonzero(m)
    if not len(ys):
        return np.zeros_like(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    sub = m[y0:y1, x0:x1]
    out = np.zeros_like(sub)
    out[0, :] = ~sub[0, :]
    out[-1, :] = ~sub[-1, :]
    out[:, 0] |= ~sub[:, 0]
    out[:, -1] |= ~sub[:, -1]
    while True:
        grown = out.copy()
        grown[1:] |= out[:-1]
        grown[:-1] |= out[1:]
        grown[:, 1:] |= out[:, :-1]
        grown[:, :-1] |= out[:, 1:]
        grown &= ~sub
        if (grown == out).all():
            break
        out = grown
    h = np.zeros_like(m)
    h[y0:y1, x0:x1] = ~sub & ~out
    return h


def poly_mask(poly, shape):
    """多角形（画素の (x, y)）の中の画素"""
    H, W = shape
    p = np.asarray(poly, float)
    m = np.zeros(shape, bool)
    q = np.roll(p, -1, 0)
    for y in range(max(0, int(p[:, 1].min())), min(H, int(p[:, 1].max()) + 1)):
        yc = y + 0.5
        cross = (p[:, 1] <= yc) != (q[:, 1] <= yc)
        if not cross.any():
            continue
        a, b = p[cross], q[cross]
        xs = np.sort(a[:, 0] + (yc - a[:, 1]) * (b[:, 0] - a[:, 0]) / (b[:, 1] - a[:, 1]))
        for x0, x1 in zip(xs[0::2], xs[1::2]):
            m[y, max(0, int(np.ceil(x0 - 0.5))):min(W, int(np.floor(x1 - 0.5)) + 1)] = True
    return m


# ---------------- analysis ----------------

class Fish:
    def __init__(self, sid):
        self.sid = sid
        self.cfg = SPECIES[sid]
        # crafted_tail：尾びれと体を、組み立ての魚（src/fish/crafted.ts）と同じく 3D の形でつなぐ（ノドグロ。使う人「尾びれの本体との接続が根本的に駄目」
        # 「codex で生成した画像は尾っぽと本体はシームレスに繋がってる。3D モデルの問題」「画像を切っちゃったらおかしい」。2026-11-26）。
        # 元の写真では尾の付け根と尾びれがつながっているので、形を合わせ、絵は切らずに同じ写真を貼る：
        #   1. 尾の付け根の体の輪郭は、元の写真の輪郭から取る（ひれを消した写真は、Codex が付け根を丸く・細く描き直していて、尾びれの板の付け根と
        #      高さが合わず段になった。_profile）
        #   2. 体は高さを保ったまま、幅だけ尾びれの始まる所（XB）で 0 まで薄くし、尾びれの板の面へすぼめる（tail_thin=1）
        #   3. 付け根の面の向きを、尾びれの膜の向き（真横）へなだらかにそろえる（光の当たり方の段を消す。build_body）
        #   4. 尾びれの板は体の中まで全長の 1.2% 入れる（tail_overlap。体の中の所も抜かない：bake）
        #   5. 体の絵の尾の付け根は、尾びれの板と同じ元の写真の同じ画素を貼る（ひれを消した写真の色から、なだらかに移す。bake）
        if self.cfg.get("crafted_tail"):
            self.cfg = dict(self.cfg, tail_thin=1.0)
        # photo_from（魚ごと。ニシキアナゴ 2026-11-29 使う人「今の3Dモデルをそのまま流用していい」）：形（輪郭・ひれ・目の所）は元の魚の写真
        # （refs/fish/<photo_from>.png・_nofins.png）から取り、色と模様だけをこの魚の写真（Codex が同じ輪郭で描き直したもの。gen_recolor.sh）から取る。
        # 写真の色の違い（帯模様の白い所が背景に近いなど）で形が変わらない
        pf = self.cfg.get("photo_from")
        self.src = load_rgb(REF + (pf or sid) + ".png")
        self.nof = load_rgb(REF + (pf or sid) + "_nofins.png")
        self.nof = align(self.src, self.nof)
        self._own = align(self.src, load_rgb(REF + sid + ".png")) if pf else None
        H, W = self.src.shape[:2]
        self.H, self.W = H, W
        border = np.concatenate([self.src[:12].reshape(-1, 3), self.src[-12:].reshape(-1, 3),
                                 self.src[:, :12].reshape(-1, 3), self.src[:, -12:].reshape(-1, 3)])
        self.bg = np.median(border, 0)
        self.fish = self._mask(self.src)
        if self.cfg.get("fin_loose_box"):
            # fin_loose_box：loose_mask の判定を箱の中だけに限定して魚の形へ足す（上の説明参照）。
            # 箱の中でも既存の魚の形につながる部分だけを残し、背景のむらのかたまりは入れない
            x0, y0, x1, y1 = [int(v) for v in self.cfg["fin_loose_box"]]
            loose = np.linalg.norm(box_blur(self.src, 2) - self.bg, axis=-1) > 4.5 / 255
            box = np.zeros(self.fish.shape, bool)
            box[max(0, y0):y1 + 1, max(0, x0):x1 + 1] = True
            cand = self.fish | (erode(dilate(loose, 3), 3) & box)
            self.fish = components(cand)[0]
            self.fish = self.fish | enclosed(self.fish)
            print("fin_loose_box", [x0, y0, x1, y1], int(self.fish.sum()))
        # tight_body（体の黒いグレ）：ゆるい切り抜きは魚の形だけ。体の形（ひれを消した写真）に使うと、消し残りのうっすらした
        # ひれまで体になり、体とひれの境目がぎざぎざになる。体は普通に切り抜いて、中の穴（背景の色に近い黒いうろこ）を埋める
        self.body = self._mask(self.nof, loose=not self.cfg.get("tight_body"))
        # body must lie inside the fish silhouette
        if self.cfg.get("tight_body") and self.cfg.get("tight_clip"):
            # tight_clip：元の写真の魚の形も列ごとに埋めてから切る。暗い背中が暗い背景と見なされて元の写真の形がへこんでいると、
            # ひれを消した写真で埋めた背中をまた削り、背中のすじに段とこぶができた（マイワシ 2026-11-28）
            self.body &= dilate(self.fish | self._mask(self.src, loose=False), 3)
            if self.cfg.get("belly_clip"):
                # belly_clip（魚ごと）：体の真ん中の高さより下（お腹の側）は、元の写真の魚の形（列ごとに埋めない）で切る。列ごとに埋めると、
                # 腹びれとしりびれの間の背景までお腹になり、お腹の縁に背景の暗い色が帯になって貼られた（フエヤッコダイ 2026-11-28。
                # 頭の上の黒い所が背景に近く tight_body が要る魚）
                cols = self.body.any(0)
                ys = np.arange(self.H)[:, None]
                top = np.where(cols, np.argmax(self.body, 0), 0)
                bot = np.where(cols, self.H - 1 - np.argmax(self.body[::-1], 0), 0)
                lower = ys > (0.5 * (top + bot))[None, :]
                self.body &= ~lower | dilate(self.fish, 3)
            if self.cfg.get("fit_trim"):
                # fit_trim（魚ごと。tight_body の魚）：輪郭を当てはめた曲線が、ひれを消した写真の本当の背中より外へはみ出した所
                # （背景と同じ色で、外の背景からつながっている所）を体から外す。体の絵はひれを消した画像から取るので、はみ出した所に
                # 背景の暗い色が貼られ、背中に黒いしみができた（フエヤッコダイ 2026-11-28：頭の上の黒い所の後ろで曲線が背中より上へ）。
                # 頭の上の黒い所（背景との差 0.025〜0.09）は残るよう、背景との差 0.022 より小さい所だけ
                d = np.linalg.norm(box_blur(self.nof, 2) - self.bg, axis=-1)
                notbg = d >= float(self.cfg["fit_trim"])
                keep = notbg | enclosed(notbg)
                if self.cfg.get("fit_trim_x"):
                    # fit_trim_x=[x0, x1]（魚ごと。画像の画素の列）：外すのはこの列の間だけ。オトシンクルス 2026-12-03：口先の吸盤と
                    # 上の口先の間の暗いすき間だけ外したい。体全体に効かせると、胸びれの付け根の下のお腹の陰まで外れて、胸びれが下へ垂れた
                    x0, x1 = self.cfg["fit_trim_x"]
                    cols = np.zeros(self.W, bool)
                    cols[int(x0):int(x1) + 1] = True
                    keep |= ~cols[None, :]
                self.body &= keep
        else:
            # body_clip（魚ごと。画素）：体の形を元の写真の魚の形から何画素はみ出してよいか（ふつう 3）。ディスカス 2026-11-28：
            # 腹びれとしりびれの間は元の写真では背景で、ひれを消した写真の丸いお腹がそこで切られ、お腹に欠けた所ができた
            # （使う人「ディスカス全部腹の辺りに欠けてる部分があっておかしい」）。そこの体の絵は、ひれを消した写真の色
            self.body &= dilate(self.fish, int(self.cfg.get("body_clip", 3)))
        comps = components(self.body)
        # 体の中の小さな穴（背景の色に近いつやなど）は埋める（尾長グレの背中のつや）
        self.body = comps[0] | enclosed(comps[0])
        if self.cfg.get("body_open"):
            # body_open（魚ごと）：体の形から細い出っぱり（あごの下のひげ）を取る（r 画素縮めて戻す）。ナマズ 2026-11-28：ひげが体として
            # 三角のかたまりになって下へ出た。ひげは体の絵としては残る
            r = int(self.cfg["body_open"])
            self.body = components(dilate(erode(self.body, r), r))[0]
        # 体の中は魚（背景に近いつやで魚の形に穴があいても、透けないように）
        self.fish = self.fish | self.body
        if self.cfg.get("crafted_tail"):
            # no_slab_trim（魚ごと。マンジュウイシモチ 2026-12-15）：手作りマスクで尻びれを
            # 体から分離すると尾柄の高さが下がり、slab 判定（後端が尾柄の1.45倍）が誤作動して
            # 体が尾柄の途中で切れ、尻びれと尾びれが1つの部品に融合した。この魚の後端は
            # 尾柄の肉そのもので板状の残存ではないので、slab 切りだけを止める（fork 切りは従来どおり）
            if not self.cfg.get("no_slab_trim"):
                self._trim_tail_slab()
            self._trim_tail_fork()
        self._profile()
        self._fins()
        if self._own is not None:
            # photo_from：形を決め終えたので、色はこの魚の画像から（体の絵は体の内側から外へ広げるので、ひれを消した画像の代わりにも同じ画像）
            self.src = self._own
            self.nof = self._own.copy()
            if os.path.exists(REF + sid + "_nofins.png"):
                # この魚のひれを消した画像があれば、体の絵はそこから（クエ 2026-12-02：柄だけ描き直した画像をそのまま使うと、
                # 胸びれが体の絵に描き込まれた。ニシキアナゴは胸びれが小さく目立たなかった）
                self.nof = align(self.src, load_rgb(REF + sid + "_nofins.png"))
        if self.cfg.get("eel_fins"):
            self._eel_fins()
        self._eyes()

    def _topview_data(self):
        """上面写真（cfg["topview"]：実物を上から撮った写真、頭は左）の読み込みと輪郭の抽出。
        写真の背景色（サイドカー JSON の bg、無ければ四隅の中央値）からの距離で魚の形を取り、
        列ごとの輪郭の中心と半幅を返す。失敗したら False（上面は従来どおり側面から）。
        全種展開（A2.5 ロールアウト）で bake の背側バンドにだけ使う。"""
        tv = getattr(self, "_tv", None)
        if tv is not None:
            return tv
        path = self.cfg.get("topview")
        if not path or not os.path.exists(path):
            self._tv = False
            return False
        try:
            img = load_rgb(path)
            meta = {}
            mp = path[:-4] + ".json" if path.endswith(".png") else path + ".json"
            if os.path.exists(mp):
                meta = json.load(open(mp, encoding="utf-8"))
            if meta.get("flip"):
                img = img[:, ::-1].copy()
            if meta.get("vflip"):
                # vflip（2026-12-21）：写真の上下（魚の左右）を入れ替える。bake の符号付き
                # サンプリングで実物と左右が逆だった種に、サイドカーで指定する
                img = img[::-1].copy()
            if meta.get("bg"):
                bg = np.array(meta["bg"], float) / 255.0
            else:
                bg = np.median(np.concatenate([img[:12].reshape(-1, 3), img[-12:].reshape(-1, 3),
                                               img[:, :12].reshape(-1, 3), img[:, -12:].reshape(-1, 3)]), 0)
            diff = np.linalg.norm(img - bg, axis=-1)
            mx, mn = img.max(-1), img.min(-1)
            sat = (mx - mn) / np.maximum(mx, 1e-4)
            a = np.maximum(ss(0.05, 0.12, diff), ss(0.12, 0.25, sat) * ss(0.04, 0.08, diff))
            m0 = box_blur(a, 2) > 0.5
            m = components(m0)[0]
            m = m | enclosed(m)
            cols = np.flatnonzero(m.any(0))
            if len(cols) < 20:
                raise ValueError("topview mask too small")
            x0, x1 = int(cols.min()), int(cols.max())
            xs = np.arange(x0, x1 + 1)
            has = m.any(0)[xs]
            top = np.interp(xs, xs[has], [np.flatnonzero(m[:, x])[0] for x in xs[has]])
            bot = np.interp(xs, xs[has], [np.flatnonzero(m[:, x])[-1] for x in xs[has]])
            kk = 7
            ker = np.ones(2 * kk + 1) / (2 * kk + 1)
            top = np.convolve(np.pad(top, kk, mode="edge"), ker, "valid")
            bot = np.convolve(np.pad(bot, kk, mode="edge"), ker, "valid")
            timg = to_lin(img)
            # 明るさの正規化：上面写真は撮影条件（濡れた死魚・日陰等）で側面の素材写真と
            # 明るさがずれることがある。模様は写真のまま、平均の明るさだけ素材写真の
            # 背中の縁の色へ合わせる（素材画像が色の正という工場の原則）
            try:
                xsq = np.linspace(self.XF + 2, self.XB - 2, 60)
                edge = bilinear(self.skin, xsq, self.TOP(xsq) + 3)
                lum_e = float(np.mean(0.2126 * edge[..., 0] + 0.7152 * edge[..., 1] + 0.0722 * edge[..., 2]))
                lum_t = float(np.mean((0.2126 * timg[..., 0] + 0.7152 * timg[..., 1] + 0.0722 * timg[..., 2])[m]))
                sc = float(np.clip(lum_e / max(lum_t, 1e-6), 0.7, 1.6))
                timg = np.clip(timg * sc, 0, 1)
                print("TOPVIEW", self.sid, "lum scale", round(sc, 3), flush=True)
            except Exception as e:
                print("TOPVIEW lum skip", self.sid, e, flush=True)
            self._tv = dict(img=timg, xs=xs.astype(float), cen=(top + bot) / 2,
                            half=np.maximum((bot - top) / 2, 1.0))
            print("TOPVIEW", self.sid, "mask", x0, x1, flush=True)
        except Exception as e:
            print("TOPVIEW FAIL", self.sid, e, flush=True)
            self._tv = False
        return self._tv

    def _eel_fins(self):
        """eel_fins（魚ごと。チンアナゴ 2026-11-29）：背びれ・しりびれを、体の背と腹の輪郭に沿った低い帯として作り直す。
        使う人「背びれはエラふきんからある。あと背びれがぶつ切りすぎる両端が」「腹びれはいらない」：写真のひれは薄すぎて途中からしか取れず、
        前と後ろの端が切り落としたように四角かった。しりびれは胸びれのすぐ後ろのお腹の下から始まり、腹びれに見えた（本物は肛門から）。
        dorsal・anal：始まる所（体の口先 0〜尾の先 1）。高さは写真のひれの高さ（列ごと、なめらかに）で、写真にひれが写っていない所は近くの高さ。
        両端は、ひれの長さの ramp（前）と 12%（後ろ。尾の先で 0）でなめらかにすぼめる。写真にひれが写っていない所の絵は、写真のひれのある列の
        骨の模様を高さに合わせて縦に伸び縮みして写す（列は ±period 画素の折り返しでくり返す）。新しいひれより外の写真のひれは背景の色にして消す"""
        e = self.cfg["eel_fins"]
        L = self.XB - self.XF
        xs = np.arange(self.W)
        top, bot = self.TOP(xs.astype(float)), self.BOT(xs.astype(float))
        yy = np.arange(self.H)[:, None]
        allfin = np.zeros(self.fish.shape, bool)
        for c in self.median:
            allfin |= c
        out = []
        src = self.src.copy()
        bgc = self.bg.astype(np.float32)
        for side, start in (("up", e.get("dorsal")), ("down", e.get("anal"))):
            if start is None:
                continue
            # 写真のひれの高さ（列ごと）
            if side == "up":
                above = allfin & (yy < top[None, :])
                hcol = np.where(above.any(0), top - np.argmax(above, 0), 0.0)
            else:
                below = allfin & (yy > bot[None, :])
                last = self.H - 1 - np.argmax(below[::-1], 0)
                hcol = np.where(below.any(0), last - bot, 0.0)
            x0 = self.XF + start * L
            x1 = self.XB
            inside = (xs >= x0) & (xs <= x1)
            good = inside & (hcol >= max(3.0, 0.5 * float(np.percentile(hcol[inside & (hcol > 0)], 70)) if (inside & (hcol > 0)).any() else 3.0))
            if not good.any():
                continue
            gx = np.flatnonzero(good)
            # なめらかな高さ（よい列の高さをならして、外はいちばん近いよい列の値）
            hs = np.interp(xs, gx, box_blur(hcol[gx].astype(np.float32)[:, None], 15)[:, 0])
            u = np.clip((xs - x0) / max(1.0, x1 - x0), 0, 1)
            ramp = float(e.get("ramp", 0.06))
            prof = ss(0.0, ramp, u) * (1 - ss(0.88, 1.0, u)) * inside
            H = hs * prof
            base = top if side == "up" else bot
            sgn = -1.0 if side == "up" else 1.0
            # 新しいひれの形：輪郭から外へ H まで（体の中へ 2 画素重ねる）
            d = (yy - base[None, :]) * sgn
            m = (d <= H[None, :]) & (d >= -2) & (H[None, :] >= 0.8)
            # 絵：写真にひれのある列（よい列）はそのまま。ほかは、いちばん近いよい列から折り返しでくり返した列の、同じ高さの割合の所
            period = int(e.get("period", 40))
            near = gx[np.clip(np.searchsorted(gx, xs), 0, len(gx) - 1)]
            k = np.abs(xs - near)
            donor = np.where(good, xs, near + np.where(xs < near, 1, -1) * (k % period))
            donor = np.clip(donor, gx.min(), gx.max())
            need = m & ~good[None, :] & (d > 0)
            ys, xx = np.nonzero(need)
            t = d[ys, xx] / np.maximum(H[xx], 1e-3)
            dx = donor[xx]
            dy = base[dx] + sgn * t * hcol[dx]
            src[ys, xx] = bilinear(self.src, dx.astype(np.float64), dy)
            # 新しいひれより外の、写真のひれ（ぶつ切りの端・腹びれに見えた所）は背景の色に
            old = allfin & (d > 0) & ~m
            src[old] = bgc
            out.append(m & ~(self.body & (d < -1)))
            print("eel_fins", side, int(x0), int(x1), "h", round(float(np.median(hs[inside])), 1), "repainted", int(need.sum()), "erased", int(old.sum()))
        self.src = src
        self.median = [c for c in out if c.any()]
        self.fish = (self.fish & ~allfin) | self.body
        for c in self.median:
            self.fish |= c

    def _mask(self, img, loose=True):
        diff = np.linalg.norm(img - self.bg, axis=-1)
        mx, mn = img.max(-1), img.min(-1)
        sat = (mx - mn) / np.maximum(mx, 1e-4)
        a = np.maximum(ss(0.05, 0.12, diff), ss(0.12, 0.25, sat) * ss(0.04, 0.08, diff))
        m = box_blur(a, 2) > 0.5
        # 1〜2 画素幅の細い構造（糸状の背びれ延長・背びれの棘）は 5×5 のぼかしで薄まって 0.5 を割り、マスクから消えた
        # （キンギョハナダイの糸状延長・マハタの棘 2026-12-13）。背景との差がほぼ最大の画素は、本体の近く（3 画素以内）に
        # あるものだけ細くても残す（離れたノイズは components の最大成分で落ちる）
        m |= (a >= 0.97) & dilate(m, 3)
        if self.cfg.get("tight_body") and not loose:
            # 体の輪郭（いちばん上と下の画素）は正しく取れるので、列ごとに上から下までを体にする（背中の黒い所の穴が、
            # 輪郭につながっていても埋まる）
            # 背中の黒い所が輪郭まで届いて抜けた列は、上の端が体の中へ下がる。上と下の端を、下がった（上がった）所を外れとして
            # 除きながら、なめらかな曲線に当てはめる
            m = components(m)[0]
            cols = np.flatnonzero(m.any(0))
            x0, x1 = int(cols.min()), int(cols.max())
            xs = np.arange(x0, x1 + 1)
            top = np.array([np.flatnonzero(m[:, x])[0] if m[:, x].any() else np.nan for x in xs], float)
            bot = np.array([np.flatnonzero(m[:, x])[-1] if m[:, x].any() else np.nan for x in xs], float)
            u = (xs - x0) / max(1, x1 - x0)

            def fit(e, inward):
                ok = ~np.isnan(e)
                w = ok.astype(float)
                e0 = np.where(ok, e, 0)
                for _ in range(14):
                    c = np.polyfit(u, e0, 9, w=w + 1e-9)
                    f = np.polyval(c, u)
                    w = (ok & ((e0 - f) * inward < 2.5)).astype(float)
                return np.polyval(c, u)

            ft = fit(top, 1)
            fb = fit(bot, -1)
            yy = np.arange(m.shape[0])[:, None]
            out = np.zeros_like(m)
            out[:, x0:x1 + 1] = (yy >= ft[None, :] - 0.5) & (yy <= fb[None, :] + 0.5)
            return out | m
        if self.cfg.get("loose_mask") and loose:
            # 背景の色に近い黒っぽいひれ（キハダの尾びれ・小離鰭の黒い縁）：5 画素ぼかして、背景との差が 4.5/255 より大きい所も魚に
            # （Codex の写真の背景は無地で、ぼかすと差は 2/255 もない）
            loose = np.linalg.norm(box_blur(img, 2) - self.bg, axis=-1) > 4.5 / 255
            m |= erode(dilate(loose, 3), 3)
            m = components(m)[0]
            return m | enclosed(m)
        return components(m)[0]

    def _trim_tail_slab(self):
        # ひれを消した写真で尾びれ（全部・付け根・叉の両葉）が体として残っている魚（アオブダイ・キンメダイ等）：
        # 体の輪郭は尾柄でいちばん細くなったあと、残った尾びれの高さまで再び高くなり、体の後ろの端まで続く。
        # そのままでは体の筒が三日月尾・叉尾の切り欠きを横切る壁になり、体の絵の後ろの端は元の写真の
        # 尾柄の上下の背景を読むので、尾の後ろに薄い黒い板が出た（2026-12-13）。
        # 尾柄（後ろ 4 割でいちばん細い所）で体を切り、後ろは尾びれの板に任せる（自動のひれ消し
        # auto_nofins が尾柄で切るのと同じ考え方）。判定は体の高さの形だけ：
        #   ・後ろの端の高さが尾柄の 1.45 倍以上
        #   ・尾柄から体の後ろの端までが全長の 4% 以上（端の数列だけ細くなる魚を巻き込まない）
        #   ・切り欠きでなく板であること（尾柄より後ろの最後の 1/4 の平均も 1.3 倍以上）
        cols = np.flatnonzero(self.body.any(0))
        if len(cols) < 100:
            return
        xs = np.arange(int(cols.min()), int(cols.max()) + 1)
        # 体の画素が無い列（自動ひれ消しの小さな欠け。サバ科の細い体など）が間にあると
        # flatnonzero が空になって落ちた（イワシ 2026-12-14）。欠けた列は前後から補間する
        has = self.body.any(0)[xs]
        top = np.interp(xs, xs[has], [np.flatnonzero(self.body[:, x])[0] for x in xs[has]])
        bot = np.interp(xs, xs[has], [np.flatnonzero(self.body[:, x])[-1] for x in xs[has]])
        k = 7
        ker = np.ones(2 * k + 1) / (2 * k + 1)
        top = np.convolve(np.pad(top, k, mode="edge"), ker, "valid")
        bot = np.convolve(np.pad(bot, k, mode="edge"), ker, "valid")
        h = bot - top
        n = len(xs)
        fc = np.flatnonzero(self.fish.any(0))
        Lp = float(fc.max() - fc.min())
        i0 = int(0.6 * n)
        imin = i0 + int(np.argmin(h[i0:]))
        hmin = float(h[imin])
        if hmin <= 0:
            return
        hend = float(np.mean(h[-3:]))
        span = float(xs[-1] - xs[imin])
        tail_mean = float(np.mean(h[imin + int(0.75 * (n - imin)):]))
        if hend >= 1.45 * hmin and span >= 0.04 * Lp and tail_mean >= 1.3 * hmin:
            cut = int(xs[imin] + round(0.01 * Lp))
            if cut < xs[-1]:
                self.body[:, cut + 1:] = False
                print("tail_slab_trim", self.sid, "XB", int(xs[-1]), "->", cut,
                      "hmin", round(hmin), "hend", round(hend), flush=True)

    def _trim_tail_fork(self):
        # ひれ消し写真に叉尾・三日月尾が体として残り、しかも体の高さが後ろへ単調に細くなる魚
        # （キンギョハナダイ等、展開バッチ1 QA 2026-12-13）：_trim_tail_slab の「尾柄の後ろで
        # 再び高くなる」条件には当たらず、体の筒が叉の切り欠きを横切る壁になって尾が板状に
        # 潰れ、叉の形が消えた。切り欠きのある列では、魚の輪郭の高さ（span）に対して魚の
        # 画素数（count）が大きく欠ける。そこで体の列ごとに充填率 count/span を見て、
        # 低いまま体の後ろ端まで続く区間の手前（＝尾柄）で体を切り、後ろは尾びれの板に任せる。
        # 判定（尾柄が実質 solid な魚を巻き込まないよう二重条件）：
        #   ・平滑した充填率が 0.80 未満のまま後ろ端まで続く区間が魚の全長の 4% 以上
        #   ・その区間の平均充填率が 0.55 以下（深い切り欠きであること）
        #   ・切り位置は体の後ろ半分の中にあること
        cols = np.flatnonzero(self.body.any(0))
        if len(cols) < 100:
            return
        x0, x1 = int(cols.min()), int(cols.max())
        fc = np.flatnonzero(self.fish.any(0))
        Lp = float(fc.max() - fc.min())
        xs = np.arange(x0, x1 + 1)
        cnt = self.fish.sum(0)[xs].astype(float)
        top = np.array([np.flatnonzero(self.fish[:, x])[0] for x in xs], float)
        bot = np.array([np.flatnonzero(self.fish[:, x])[-1] for x in xs], float)
        span = np.maximum(bot - top + 1, 1)
        r = cnt / span
        k = 7
        ker = np.ones(2 * k + 1) / (2 * k + 1)
        rs = np.convolve(np.pad(r, k, mode="edge"), ker, "valid")
        i = len(xs) - 1
        while i >= 0 and rs[i] < 0.80:
            i -= 1
        run = len(xs) - 1 - i
        if i >= int(0.5 * len(xs)) and run >= 0.04 * Lp and float(np.mean(rs[i + 1:])) <= 0.55:
            cut = int(xs[i + 1] + round(0.005 * Lp))
            if cut < x1:
                self.body[:, cut + 1:] = False
                print("tail_fork_trim", self.sid, "XB", x1, "->", cut,
                      "run", run, "rmean", round(float(np.mean(rs[i + 1:])), 2), flush=True)

    def _profile(self):
        cols = np.flatnonzero(self.body.any(0))
        self.XF, self.XB = float(cols.min()), float(cols.max())
        xs = np.arange(int(self.XF), int(self.XB) + 1)
        # 体の画素が無い列が間にあると落ちる（_trim_tail_slab と同じ。イワシ 2026-12-14）。前後から補間
        has = self.body.any(0)[xs]
        top = np.interp(xs, xs[has], [np.flatnonzero(self.body[:, x])[0] for x in xs[has]])
        bot = np.interp(xs, xs[has], [np.flatnonzero(self.body[:, x])[-1] for x in xs[has]])
        top_r, bot_r = top.copy(), bot.copy()
        k = 7
        ker = np.ones(2 * k + 1) / (2 * k + 1)
        pt = np.pad(top, k, mode="edge"); pb = np.pad(bot, k, mode="edge")
        top = np.convolve(pt, ker, "valid"); bot = np.convolve(pb, ker, "valid")
        if self.cfg.get("profile_peaks"):
            # profile_peaks（魚ごと）：背びれ・しりびれの棘が体の形（ひれを消した写真）に入っている魚は、k=7 の平滑で
            # 棘の先が大きく削れて写真より棘が小さくなった（マハタ・ヤミハタ・コブダイ・オヤビッチャ 2026-12-13）。
            # 軽い平滑（k=2）の輪郭より外へ出る所は軽い平滑の方へ寄せる（1〜2 画素幅のノイズはどちらの平滑でも残らない）
            k2 = 2
            ker2p = np.ones(2 * k2 + 1) / (2 * k2 + 1)
            t2 = np.convolve(np.pad(top_r, k2, mode="edge"), ker2p, "valid")
            b2 = np.convolve(np.pad(bot_r, k2, mode="edge"), ker2p, "valid")
            top = np.minimum(top, t2)
            bot = np.maximum(bot, b2)
        # body_inset（明るい背景で撮った魚）：体のふちの画素には背景の明るい色が混ざって、ふちと尾の付け根の切り口が白い線に光る。
        # 体の形をふちから少し内側で作る
        ins = float(self.cfg.get("body_inset", 0))
        if ins:
            top = top + ins
            bot = bot - ins
            self.XB -= ins
        bot = np.maximum(bot, top + 2)
        if self.cfg.get("crafted_tail"):
            # 尾の付け根の輪郭は元の写真の魚の形から（体の真ん中の行から上下へ続く所。離れた背びれ・しりびれの先は入れない）。
            # 体の後ろの端から全長の 8% 前から 4% 前までで、ひれを消した写真の輪郭からなだらかに移す
            fc0 = np.flatnonzero(self.fish.any(0))
            Lp0 = float(fc0.max() - fc0.min())
            w = ss(self.XB - 0.08 * Lp0, self.XB - 0.04 * Lp0, xs.astype(float))
            ft, fb = top.copy(), bot.copy()
            for i, x in enumerate(xs):
                if w[i] <= 0:
                    continue
                col = self.fish[:, x]
                mid = int(round((top[i] + bot[i]) / 2))
                if not col[mid]:
                    continue
                # 真ん中から上下へたどる時、膜の抜けなどの小さいすき間（体長の 1.2% まで）は飛び越える。すき間で止まると
                # 輪郭が尾柄だけの高さに潰れ、体の形（ひれを消した写真）に入っている背びれ・しりびれの付け根が
                # 体の筒からもひれの板からも外れて穴になった（コブダイ・ヤミハタ 2026-12-13）。
                # 離れたひれの先（すき間が大きい所）は今までどおり入れない
                G = max(6, int(round(0.012 * Lp0)))
                up = mid
                gap = 0
                y = mid - 1
                while y >= 0:
                    if col[y]:
                        up = y; gap = 0
                    else:
                        gap += 1
                        if gap > G:
                            break
                    y -= 1
                dn = mid
                gap = 0
                y = mid + 1
                while y < self.H:
                    if col[y]:
                        dn = y; gap = 0
                    else:
                        gap += 1
                        if gap > G:
                            break
                    y += 1
                ft[i], fb[i] = up, dn
            k2 = 3
            ker2 = np.ones(2 * k2 + 1) / (2 * k2 + 1)
            ft = np.convolve(np.pad(ft, k2, mode="edge"), ker2, "valid")
            fb = np.convolve(np.pad(fb, k2, mode="edge"), ker2, "valid")
            if self.cfg.get("fin_side"):
                # 元の写真の輪郭が、ひれを消した写真の輪郭より体長の 1% 以上外へ出る所は、そこまでに止める（背びれ・しりびれの後ろの端が
                # 尾の付け根につながっている魚で、その端まで体に入り、尾の付け根の上にとげが立った。和金 2026-11-28。NEW_FISH の魚だけ）
                # tail_lim（魚ごと）：ひれを消した写真の尾の付け根が本物より細い魚は、もっと外まで元の写真の輪郭を使う
                # （ホンソメワケベラ 2026-11-29：尾の付け根の下の角に欠け。差は体長の約 3%）
                lim = float(self.cfg.get("tail_lim", 0.01)) * Lp0
                ft = np.maximum(ft, top - lim)
                fb = np.minimum(fb, bot + lim)
            top = top * (1 - w) + ft * w
            bot = bot * (1 - w) + fb * w
        ej0 = REF + self.sid + "_eye.json"
        if os.path.exists(ej0):
            E0 = json.load(open(ej0, encoding="utf-8"))
            self._eye_ref = (float(E0["x"]), float(E0["r"]))
        cr = float(self.cfg.get("crown", 0))
        if cr and getattr(self, "_eye_ref", None):
            # crown（魚ごと。チンアナゴ 2026-11-29）：目の上の頭の輪郭を cr 画素上げる（写真では目の上の縁が背中の輪郭にほとんど接し、
            # 目玉の上の縁が頭のてっぺんの細い所に沿って左右の目がつながった。Codex に描かせた本物の横顔は、目の上に目の 2 割ほどの額がある）
            ex, er = self._eye_ref
            xf = xs.astype(float)
            bump = ss(self.XF, ex - er, xf) * (1 - ss(ex + 3 * er, ex + 9 * er, xf))
            top = top - cr * bump
        sr = float(self.cfg.get("snout_round", 0))
        if sr:
            # snout_round（魚ごと。チンアナゴ 2026-11-29 使う人「顔の部分から先端の辺りをもう少し丸みを持たせた可愛い感じに」）：口先を丸いドームに。
            # 写真の口先は目の前から細くなって前の面が平らに終わり、くちばしのようにとがって見えた。目の前（目の縁の少し前）の高さを保ったまま、
            # 口先へ |q|^sr + |h|^sr = 1 の曲線で閉じる（sr = 2 で楕円、大きいほどずんぐり丸い）。真ん中の高さは写真のまま（唇の線とそろう）。
            # 写真の輪郭より外へ出た所の色は、体の色を外へ広げた skin から（layers）
            hh = (bot - top) / 2
            cm = (bot + top) / 2
            ej = REF + self.sid + "_eye.json"
            if os.path.exists(ej):
                E = json.load(open(ej, encoding="utf-8"))
                Rr = max(4.0, float(E["x"]) - 1.2 * float(E["r"]) - self.XF)
            else:
                Rr = 2.0 * float(np.median(hh[: max(3, len(hh) // 20)]))
            d = xs - self.XF
            smid = self.cfg.get("snout_mid")
            if smid is None:
                H0 = float(np.interp(self.XF + Rr, xs, hh))
                q = np.clip((Rr - d) / Rr, 0, 1)
                dome = H0 * np.clip(1 - q ** sr, 0, 1) ** (1 / sr)
                m = d < Rr
                top = np.where(m, cm - dome, top)
                bot = np.where(m, cm + np.maximum(dome, 1.0), bot)
            else:
                # snout_mid・snout_top（魚ごと。チンアナゴ 2026-11-29 使う人「顔エリア全体をもっと本物レベルに」）：口先の先端を体の真ん中でなく
                # 唇の線の高さ（上から snout_mid の割合）に置き、上のドームは目の前の縁より snout_top 倍長く（額から口先へなだらかに下る）、
                # 下のドームは目の前の縁から。Codex に描かせた本物の横顔は、口先が唇の高さで丸くとがり、上の輪郭が長く下る弾丸の形だった
                # （真ん中の高さで閉じた楕円は、前の面が縦に平らで、あごの角が出た）
                Rt = Rr * float(self.cfg.get("snout_top", 1.0))
                ym = float(np.interp(self.XF + Rr, xs, top + float(smid) * (bot - top)))
                Ht = ym - float(np.interp(self.XF + Rt, xs, top))
                Hb = float(np.interp(self.XF + Rr, xs, bot)) - ym
                qt = np.clip((Rt - d) / Rt, 0, 1)
                qb = np.clip((Rr - d) / Rr, 0, 1)
                top = np.where(d < Rt, ym - Ht * np.clip(1 - qt ** sr, 0, 1) ** (1 / sr), top)
                bot = np.where(d < Rr, ym + np.maximum(Hb * np.clip(1 - qb ** sr, 0, 1) ** (1 / sr), 1.0), bot)
                H0 = (Ht + Hb) / 2
            print("snout_round", round(Rr, 1), round(H0, 1))
        self._xs, self._top, self._bot = xs.astype(float), top, bot
        fc = np.flatnonzero(self.fish.any(0))
        self.snout_px, self.tail_px = float(fc.min()), float(fc.max())
        self.S = self.cfg["length"] / (self.tail_px - self.snout_px)
        self.X0 = (self.snout_px + self.tail_px) / 2
        self.Z0 = float(np.mean((top + bot) / 2))
        self.width = self.cfg["width"]
        self.flat = bool(self.cfg.get("flat"))

    def TOP(self, x):
        return np.interp(x, self._xs, self._top)

    def BOT(self, x):
        return np.interp(x, self._xs, self._bot)

    def HW(self, x):
        if self.cfg.get("loft2"):
            return self._HW2(x)
        hw = self._HW_raw(x)
        if not self.cfg.get("tail_grad"):
            return hw
        # tail_grad（魚ごと。2026-12-12 サンプル50種第2版で導入し、2026-12-14 に
        # ラッパー build-rollout*.py / build-sample50.py の実行時パッチから本体へ統合）：
        # crafted_tail の魚は tail_thin=1 で尾端の厚みが 0 へ潰れる（「太い体＋厚み 0 の
        # 尾びれ板」になる）。厚みプロファイルの包絡線を取り、ピークから尾側へは
        # 1 ステップ 0.992 倍までしか落ちないようにして max(実値, 包絡線) を u∈[0.5,0.7]
        # でなじませる。最後の 5% は尾びれ板へ向けて 20% まで絞る（0 にはしない）。
        env = getattr(self, "_tg_env", None)
        if env is None:
            gx = np.linspace(self.XF, self.XB, 240)
            gh = np.asarray(self._HW_raw(gx), float).copy()
            ipk = int(np.argmax(gh))
            for i in range(ipk + 1, 240):
                floor = gh[i - 1] * 0.992
                if gh[i] < floor:
                    gh[i] = floor
            env = (gx, gh)
            self._tg_env = env
        gx, gh = env
        xa = np.asarray(x, float)
        u = (xa - self.XF) / max(self.XB - self.XF, 1e-9)
        target = np.interp(xa, gx, gh)
        b = ss(0.5, 0.7, u)
        out = hw * (1 - b) + np.maximum(hw, target) * b
        pinch = 1 - 0.8 * ss(0.95, 1.0, u) * b
        return out * pinch

    def _HW_raw(self, x):
        d = (self.BOT(x) - self.TOP(x)) / 2
        u = (np.asarray(x, float) - self.XF) / (self.XB - self.XF)
        # round the snout and the peduncle a little thinner than the depth would say
        # head_taper（魚ごと。チンアナゴ 2026-11-29 使う人「顔エリア全体をもっと本物レベルに」）：口先を細くする所を、体長の 8% でなく
        # 口先から目の中心の後ろ head_taper × 目の半径まで（体の長い魚では体長の 8% が頭全体より長く、頭が上から見て刃のように薄く、
        # 目玉が頭の幅より外へ飛び出した。Codex に描かせた本物の頭は、目の所でもう体と同じ太さで、口先へ丸くすぼまる）
        ht = self.cfg.get("head_taper")
        end = 0.08
        if ht and getattr(self, "_eye_ref", None):
            ex, er = self._eye_ref
            end = max(0.005, (ex + float(ht) * er - self.XF) / (self.XB - self.XF))
        taper = ss(0.0, end, u) * 0.7 + 0.3
        if ht and getattr(self, "_eye_ref", None):
            # 上から見た口先を、細い先端へすぼめず、口先で丸く閉じる楕円に（幅は目の後ろの深さで決め、口先の深さでは割らない。
            # 深さも口先へ細くなるので、掛けると先がとがった）
            xe = self.XF + end * (self.XB - self.XF)
            de = (self.BOT(xe) - self.TOP(xe)) / 2
            qq = np.clip(1 - u / end, 0, 1)
            ell = np.sqrt(np.clip(1 - qq ** 2, 0, 1))
            return np.where(u < end, np.maximum(de * self.width * ell, 0.8), np.maximum(d * self.width * (1 - 0.35 * ss(0.8, 1.0, u)), 0.8))
        taper = taper * (1 - 0.35 * ss(0.8, 1.0, u))
        hwd = self.cfg.get("head_wide")
        if hwd:
            # head_wide（魚ごと。dict(k=, end=)）：頭の幅を深さの width 倍のさらに k 倍に（口先から end（体長の割合）の 6 割までそのまま、end で 1 倍へ）。
            # ナマズ 2026-12-03 使う人「顔の辺りの3Dモデルがおかしい」：本物の頭は上下に平たく横に広いのに、体と同じ割合の幅で、
            # 前から見て丸く、上から見て細かった
            e = float(hwd.get("end", 0.25))
            taper = taper * (1 + (float(hwd.get("k", 1.5)) - 1) * (1 - ss(0.6 * e, e, u)))
        # tail_thin（尾の付け根の太い魚。グレ）：体の後ろの端を、本物より薄く尾びれの板へ向かってすぼめる。
        # 太いまま切ると、切り口の面に光が当たって白く光り、尾びれとのつなぎ目に見える
        thin = float(self.cfg.get("tail_thin", 0))
        if thin:
            taper = taper * (1 - thin * ss(0.86, 1.0, u))
        return np.maximum(d * self.width * taper, 0.8)

    # --- loft2（風船感改善 A2）：厚みの独立化と断面の拡張 -------------------
    def _loft2_setup(self):
        st = getattr(self, "_l2", None)
        if st is not None:
            return st
        cfg2 = self.cfg["loft2"]
        ftype = cfg2["type"]
        T2 = LOFT2_TYPES[ftype]
        span = self.tail_px - self.snout_px
        p5x = float(T2["prof"][5][0])

        def method1():
            return (self.XB - self.snout_px) / span

        def method2():
            # 尾柄最小点（体の後ろ半分の高さの最小）から X_cb = X_P5 / x_P5(型)
            xs = self._xs; h = (self._bot - self._top).astype(float)
            k = 15; ker = np.ones(k) / k
            hs = np.convolve(np.pad(h, k // 2, mode="edge"), ker, "valid")
            lo = self.XF + 0.55 * (self.XB - self.XF)
            m = xs >= lo
            if not m.any():
                return None
            i = int(np.argmin(np.where(m, hs, np.inf)))
            return ((xs[i] - self.snout_px) / span) / p5x

        if ftype == "F7":
            xcb, how = 1.0, "F7固定"
        else:
            xcb, how = None, None
            for mi in ([2, 1] if ftype == "F10" else [1, 2]):
                v = method1() if mi == 1 else method2()
                if v is not None and 0.70 <= v <= 0.97:
                    xcb, how = float(v), "方法%d" % mi
                    break
            if xcb is None:
                xcb, how = float(T2["xcb"]), "方法3(型既定)"
        Lbody = xcb * float(self.cfg["length"])
        lab = LOFT2_LAB_FORM.get(self.sid) if cfg2.get("lab") else None
        if lab:
            # 移行手順（第 3 回）：各点で k × 半体高 ＝ 絶対半厚とし、0.5*L_body で割って
            # 種の T・p(x) を得る（最大で割って p(x)、型 T_type との比が t_scale）
            ks = np.asarray(lab["k"], float)
            # A2.5：最後の点（s=1）は胴マスク後端の 1 列で半体高を測るため、輪郭の収束で
            # ほぼ 0 になり kp の末尾が潰れる（マダイ実測：halfH(1.0) は halfH(0.85) の 3%）。
            # 最後の点だけ s=0.97 の半体高で代用する
            s_smp = [min(s, 0.97) for s in LOFT2_FORM_S]
            halfH = np.array([(float(self.BOT(np.array([self.snout_px + s * xcb * span]))[0])
                               - float(self.TOP(np.array([self.snout_px + s * xcb * span]))[0])) / 2 * self.S
                              for s in s_smp])
            q = 2 * ks * halfH / Lbody
            Tsp = float(q.max())
            kx = np.asarray(LOFT2_FORM_S, float); kp = q / Tsp
            maxw = lab.get("maxw"); src = "lab移行"
        else:
            # 種 prof 上書き（2026-12-22 バッチB）：lab 移行の尾側キャップ等で型の形に
            # 引きずられ、種の実形（ネコザメの尾側の太さ、ピラルクーの後半の厚み等）と
            # 合わない種は、loft2=dict(prof=[(x,p)...], T=, maxw=) で直接指定できる
            prof = cfg2.get("prof") or T2["prof"]
            kx = np.array([p[0] for p in prof], float)
            kp = np.array([p[1] for p in prof], float)
            Tsp = float(T2["T"]); maxw = cfg2.get("maxw")
            src = "種prof" if cfg2.get("prof") else "型既定"
        if lab:
            # A2.5：移行の尾側（P4 以降）を、型プロファイルを種の P3 で比例させた値で頭打ちに
            # する。lab の k は尾側で上がる群（AJ・CH 等）があり、工場の半体高では尾が胴より
            # 太いプロファイルになる（ブリ kp[5]=1.0、ツバメウオも P5 が最大、を実測）。
            # lab 側は TOP_PROF 包絡で尾を抑えているが移行データに含まれないため、型の形で
            # 代用する。頭打ち後は (T, kp) を一緒に割って P3 の絶対厚みを保つ（最大は P3 へ移る）
            tkp = np.array([p[1] for p in T2["prof"]], float)
            if cfg2.get("keel"):
                tkp[5] = max(tkp[5], 0.35)
            scale3 = kp[3] / tkp[3] if tkp[3] > 0 else 1.0
            kp = kp.copy()
            for i in range(4, 7):
                kp[i] = min(kp[i], tkp[i] * scale3)
            _m = float(kp.max())
            if _m > 1e-9 and abs(_m - 1.0) > 1e-9:
                Tsp = Tsp * _m; kp = kp / _m
        if cfg2.get("maxw"):
            maxw = float(cfg2["maxw"]); src += "+maxw例外"  # 種ごとの maxw 上書き（2026-12-22 バッチA：デンキナマズの太さ確保）
        if cfg2.get("keel"):
            kp = kp.copy(); kp[5] = max(kp[5], 0.35)  # 尾柄キール：P5 の p を上げる（設計第 2 回 ※。A2 では型既定側だけだったのを移行側にも適用）
        # A2.5（解剖相談 第4回）：P6（尾ビレ付け根）は P5（尾柄）と同等か少し厚い。
        # 型表は規則どおりに修正済み。移行・キールで崩れた場合もここで保証する。
        # F7 は P6 が尾端そのもの（付け根の継ぎ目が無い）ので下限だけ置く
        kp = kp.copy()
        if ftype == "F7":
            kp[-1] = max(kp[-1], 0.10)
        else:
            kp[-1] = max(kp[-1], kp[-2] * 1.02)
        if cfg2.get("T"):
            Tsp = float(cfg2["T"]); src += "+T例外"  # 種ごとの T 例外（A2.5：ガー・ウツボ等）
        tscale = Tsp / float(T2["T"])
        st = dict(xcb=float(xcb), xcb_how=how, Lbody_m=float(Lbody), span_px=float(span),
                  T=float(Tsp), t_scale=float(tscale), kx=kx, kp=kp, maxw=maxw,
                  p2x=float(T2["prof"][2][0]),
                  cmax_head=1.4 if ftype in ("F6", "F10") else 1.0,
                  keel=bool(cfg2.get("keel")), ftype=ftype, src=src)
        self._l2 = st
        print("LOFT2", self.sid, ftype, "Xcb", round(st["xcb"], 3), how,
              "T", round(Tsp, 3), "t_scale", round(tscale, 2), src, flush=True)
        return st

    def _HW2(self, x):
        st = self._loft2_setup()
        xa = np.asarray(x, float)
        xd = np.clip((xa - self.snout_px) / st["span_px"] / st["xcb"], 0.0, 1.0)
        hw_m = 0.5 * st["T"] * st["Lbody_m"] * _pchip_eval(st["kx"], st["kp"], xd)
        if st["maxw"]:
            hw_m = np.minimum(hw_m, st["maxw"] * st["Lbody_m"])
        halfH_m = (self.BOT(xa) - self.TOP(xa)) / 2 * self.S
        cmax = np.where(xd < st["p2x"], st["cmax_head"], 1.0)
        if st["keel"]:
            cmax = np.where((xd >= 0.82) & (xd <= 0.98), np.maximum(cmax, 1.5), cmax)
        hw_m = np.clip(hw_m, 0.10 * halfH_m, cmax * halfH_m)
        hh = self.cfg["loft2"].get("hw_head")
        if hh:
            # hw_head（種ごと。dict(end=, k=)。2026-12-22 バッチA）：上面で頭が矢じり状に
            # 尖る問題への対処。幅プロファイルは半体高に比例する設計のため、口先へ行くほど
            # 半体高が 0 へ収束する側面輪郭に引きずられ、幅広で平たい頭（ナマズ・ガー・
            # ホウボウ等）でも先端が針になる。従来方式の head_taper（楕円で丸く閉じる）と
            # 同じ考えで、頭部域（xd<end）では「end 地点の幅 × 楕円の下限」を保証し、
            # 先端へ丸く閉じる。end 地点の幅は上の同じ計算（プロファイル＋maxw＋cmax
            # クランプ）を end で評価したもの。指定の無い種は従来どおり（影響なし）。
            end = float(hh["end"]); k = float(hh.get("k", 1.0))
            xe = np.array([self.snout_px + end * st["xcb"] * st["span_px"]])
            hw_e = 0.5 * st["T"] * st["Lbody_m"] * float(_pchip_eval(st["kx"], st["kp"], np.array([end]))[0])
            if st["maxw"]:
                hw_e = min(hw_e, st["maxw"] * st["Lbody_m"])
            hH_e = (float(self.BOT(xe)[0]) - float(self.TOP(xe)[0])) / 2 * self.S
            cm_e = st["cmax_head"] if end < st["p2x"] else 1.0
            hw_e = float(np.clip(hw_e, 0.10 * hH_e, cm_e * hH_e))
            qq = np.clip(1 - xd / end, 0, 1)
            ell = np.sqrt(np.clip(1 - qq ** 2, 0, 1))
            hw_m = np.where(xd < end, np.maximum(hw_m, k * hw_e * ell), hw_m)
        if st["ftype"] == "F11":
            hw_m = hw_m / (0.5 * (1 + 0.6))  # 無眼側 s_blind=0.6 と合わせて全厚を T に合わせる
        hw = hw_m / self.S
        # A2.5：従来の tail_thin（尾の付け根で幅 0 へ落とす係数）は loft2 では使わない。
        # A2 ではこの係数が設計プロファイルを体の最後の 14% で 0 へ潰し、「尾ビレの所で
        # 急に薄くなる」主因だった（アデヤッコ等、実測で低下率が設計の 10 倍超）。
        # 尾の継ぎ目は、プロファイル側で P6 ≈ P5 を保証し（解剖相談 第4回）、尾ビレ部品の
        # 根元の厚み付け（_loft2_caudal_root）で連続させる
        return np.maximum(hw, 0.5)

    def _fin_ranges(self, st):
        """背ビレ・しりビレ部品の x 範囲（設計座標）。断面の付け根の稜線（q/p +0.2）用"""
        out = getattr(self, "_finrng", None)
        if out is not None:
            return out
        d_r, a_r = [], []
        for c in self.median:
            cols = np.flatnonzero(c.any(0))
            if not len(cols):
                continue
            c0, c1 = int(cols.min()), int(cols.max())
            ys, xs = np.nonzero(c[:, c0:c1 + 1])
            px = (xs + c0).astype(float)
            above = float(np.mean(ys < self.TOP(px) - 2))
            below = float(np.mean(ys > self.BOT(px) + 2))
            xd0 = (c0 - self.snout_px) / st["span_px"] / st["xcb"]
            xd1 = (c1 - self.snout_px) / st["span_px"] / st["xcb"]
            if above > 0.5:
                d_r.append((xd0, xd1))
            elif below > 0.5:
                a_r.append((xd0, xd1))

        def union(rs):
            if not rs:
                return (2.0, -1.0)  # 空（どこにも一致しない）
            return (max(0.0, min(r[0] for r in rs)), min(1.0, max(r[1] for r in rs)))
        out = union(d_r) + union(a_r)
        self._finrng = out
        return out

    def _section2(self, x, t):
        st = self._loft2_setup()
        T2 = LOFT2_TYPES[st["ftype"]]
        sec = dict(T2["sec"]); head = dict(T2.get("head", {}))
        # 種 sec/head 上書き（2026-12-22 バッチB）：断面の鋭さ等が種で合わない場合に
        # loft2=dict(sec=dict(p=...), head=dict(...)) で部分上書きできる
        if self.cfg["loft2"].get("sec"):
            sec.update(self.cfg["loft2"]["sec"])
        if self.cfg["loft2"].get("head"):
            head.update(self.cfg["loft2"]["head"])
        top, bot, hw = self.TOP(x), self.BOT(x), self.HW(x)
        xd = np.clip((x - self.snout_px) / st["span_px"] / st["xcb"], 0.0, 1.0)
        hb = 1.0 - ss(st["p2x"] - 0.05, st["p2x"] + 0.05, xd)  # 頭部側で 1

        def blend(name, hname=None):
            b = float(sec[name]); h = float(head.get(hname or name, b))
            return b + (h - b) * hb
        p = blend("p"); q = blend("q"); vc = blend("vc")
        kup = blend("kup", "k"); kdn = blend("kdn", "k")
        if st["ftype"] == "F7":
            g = 0.5 + 0.3 * ss(0.5, 1.0, xd)  # 尾側で p・q を 0.80 へ漸増
            p = np.where(xd > 0.5, g, p); q = np.where(xd > 0.5, g, q)
        d0, d1, a0, a1 = self._fin_ranges(st)
        q = q + 0.2 * ((xd >= d0) & (xd <= d1))
        p = p + 0.2 * ((xd >= a0) & (xd <= a1))
        if "vc" in self.cfg["loft2"]:
            vc = np.full(np.shape(xd), float(self.cfg["loft2"]["vc"]))  # F2〜F4 の vc 試行用上書き
        v = np.cos(t)
        us = (p - q) / (p + q)
        u = np.where(v <= vc,
                     -1.0 + (v + 1.0) * (us + 1.0) / np.maximum(vc + 1.0, 1e-6),
                     us + (v - vc) * (1.0 - us) / np.maximum(1.0 - vc, 1e-6))
        u = np.clip(u, -1.0, 1.0)
        norm = (1 + us) ** p * (1 - us) ** q
        f = np.clip((1 + u) ** p * (1 - u) ** q / norm, 0.0, 1.0)
        k = np.where(v >= vc, kup, kdn)
        F = 1.0 - (1.0 - f) ** k
        yp = bot + (top - bot) * (1 + v) / 2
        side = np.sign(np.sin(t)) * hw * F
        bx = float(self.cfg.get("box", 0))
        if bx:
            # box（loft2 対応 2026-12-21）：従来の section() は box の超楕円断面を適用して
            # いたが _section2 には無く、ハコフグ・シマウミスズメが丸い風船断面になって
            # 甲羅の稜線が消えた（Claude 独立レビュー指摘）。従来と同じ式で断面係数 F を
            # 超楕円へ寄せる（厚みは loft2 の p(x) のまま）
            u = (np.asarray(x, float) - self.XF) / max(self.XB - self.XF, 1e-6)
            e = float(self.cfg.get("box_end", 0.8))
            n = 2 + (bx - 2) * (1 - ss(e - 0.06, e + 0.04, u))
            sq = np.clip(1 - np.abs(v) ** n, 0, 1) ** (1 / n)
            fade = ss(e - 0.06, e + 0.04, u)
            F = np.where(u < e + 0.04, sq * (1 - fade) + F * fade, F)
            side = np.sign(np.sin(t)) * hw * F
        if st["ftype"] == "F11":
            side = np.where(np.sin(t) < 0, side * 0.6, side)  # 無眼側を薄く（s_blind=0.6）
        # 種 bumps（2026-12-22 バッチB）：目印点プロファイルでは出ない種固有の隆起
        # （ネコザメの眼上隆起など）を、x 範囲×断面 v 範囲の窓で横方向の張り出しに
        # 乗せて近似する。loft2=dict(bumps=[dict(x0=, x1=, v0=, v1=, amt=), ...])
        for b in (self.cfg["loft2"].get("bumps") or []):
            wx = ss(b["x0"], b["x0"] + 0.03, xd) * (1 - ss(b["x1"] - 0.03, b["x1"], xd))
            wv = ss(b["v0"], b["v0"] + 0.12, v) * (1 - ss(b["v1"] - 0.12, b["v1"], v))
            side = side * (1 + float(b["amt"]) * wx * wv)
        return yp, side

    def section(self, x, t):
        x = np.asarray(x, float); t = np.asarray(t, float)
        _l2 = self.cfg.get("loft2")
        if _l2 and not self.flat and LOFT2_TYPES[_l2["type"]].get("sec"):
            return self._section2(x, t)
        top, bot, hw = self.TOP(x), self.BOT(x), self.HW(x)
        # sec（魚ごと）：断面の形 (下の指数, 上の指数)。0.5 で楕円、上の指数が大きいと背中が尾根にとがる。チンアナゴ 2026-11-29：
        # 前から見た本物の頭は卵形（背中が丸く、あごの下が少しすぼまる）で、ふつうの (0.45, 0.7) では船のへさきのような尾根が立った
        p, q = (0.5, 0.5) if self.flat else tuple(self.cfg.get("sec", (0.45, 0.7)))
        v = np.cos(t)
        vs = (p - q) / (p + q)
        norm = (1 + vs) ** p * (1 - vs) ** q
        shape = np.clip(1 + v, 0, 2) ** p * np.clip(1 - v, 0, 2) ** q / norm
        bx = float(self.cfg.get("box", 0))
        if bx:
            # box（魚ごと。ハコフグ 2026-11-29）：箱の体。断面を角の丸い四角（超楕円 |v|^n + |w|^n = 1、n = box）にする。
            # 箱は体の前から box_end（口先 0〜尾 1）までで、その後ろの尾柄はふつうの丸い断面へなだらかに戻す
            u = (x - self.XF) / (self.XB - self.XF)
            e = float(self.cfg.get("box_end", 0.8))
            n = 2 + (bx - 2) * (1 - ss(e - 0.06, e + 0.04, u))
            sq = np.clip(1 - np.abs(v) ** n, 0, 1) ** (1 / n)
            shape = np.where(u < e + 0.04, sq * (1 - ss(e - 0.06, e + 0.04, u)) + shape * ss(e - 0.06, e + 0.04, u), shape)
        yp = bot + (top - bot) * (1 + v) / 2
        return yp, np.sign(np.sin(t)) * hw * shape

    def surface_y(self, x, y):
        top, bot = self.TOP(x), self.BOT(x)
        v = np.clip(2 * (y - bot) / (top - bot) - 1, -1, 1)
        _, side = self.section(x, np.arccos(v))
        return np.abs(side) * self.S

    def to_m(self, x, y):
        return (self.X0 - np.asarray(x, float)) * self.S, (self.Z0 - np.asarray(y, float)) * self.S

    def _is_caudal(self, c):
        """尾びれの部品か：体の後ろの端より後ろへ出ている。tail_lobes の魚は、さらに付け根の真ん中の高さを通る部品だけ"""
        if np.flatnonzero(c.any(0)).max() <= self.XB + 2:
            return False
        if not self.cfg.get("tail_lobes"):
            return True
        yc = int(round(0.5 * (float(self.TOP(np.array([self.XB]))[0]) + float(self.BOT(np.array([self.XB]))[0]))))
        x0, x1 = int(min(self.W - 1, self.XB + 3)), int(min(self.W, self.XB + 12))
        return bool(c[max(0, yc - 3):yc + 4, x0:x1].any())

    def _fins(self):
        fin = self.fish & ~dilate(self.body, 2)
        area = self.fish.sum()
        # 体の輪郭のすぐ外の細い帯（輪郭の暗いふち）は、ひれではない。尾の付け根や喉で輪郭が急に曲がる所では、
        # ひれの板の上に縦の線として残るので、体の近くの細い所（6 画素より細い）は外す
        near = dilate(self.body, 8)
        thin = near & ~dilate(erode(fin, 3), 3)
        if self.cfg.get("fin_wrap"):
            # fin_wrap（ウナギの仲間）：尾の先の近く（体長の 8%）は細い所も外さない。ウツボ 2026-12-02 使う人「尻尾の先の方がヒレと上手く
            # 繋がってなくて不自然…終端がぶつぎり」：背びれ・しりびれが尾の先へ細くなる所で切れ、とがった先がどの部品にも入らず、
            # 体の先の切り口が見えた。外さなければ、背びれ・尾の先・しりびれが 1 枚につながる
            thin &= (np.arange(self.W) < self.XB - 0.08 * (self.XB - self.XF))[None, :]
        fin = fin & ~thin
        if self.cfg.get("fin_cluster"):
            # fin_cluster（魚ごと。画素）：膜のない骨だけのひれ（オニキンメの背びれの棘の列など）は、骨ごとに別成分になって
            # 面積のしきい値で全部落ちた。r 画素ふくらませて近くの成分同士を 1 つの部品にまとめてから判定する
            r = int(self.cfg["fin_cluster"])
            groups = [fin & c for c in components(dilate(fin, r))]
            self.median = [c for c in groups if c.sum() > 0.003 * area]
            print("fin_cluster", r, [int(c.sum()) for c in self.median])
        else:
            self.median = [c for c in components(fin) if c.sum() > 0.003 * area]
        # 尾の付け根の上を細く伝って、後ろの背びれ（しりびれ）と尾びれが 1 枚につながることがある（アジ）。1 枚のままだと、
        # 背びれが尾びれと見なされて畳めないので、尾びれの付け根（体の後ろの端）で切り分ける
        cut = np.abs(np.arange(self.W) - self.XB) <= 2
        if self.cfg.get("caudal_cut"):
            # caudal_cut（魚ごと。画像の画素 [x, y] の折れ線、上から下へ）：尾びれが細くなる尾の先を上下から包む魚（ポリプテルス 2026-12-03）。
            # 付け根の縦の線で切ると、背びれ側は下の fin_side で体長の 3% 手前で止まり、その間の体の上下の膜がどの部品にも入らず、
            # 尾びれの前にすき間が開いた。切る所を縦の線で前にずらすと、いちばん後ろの小離鰭の途中で切れ、後ろ半分が尾びれの切れ端になった。
            # 行ごとに線より前を背びれ・しりびれ、後ろを尾びれにする（線は小離鰭の後ろの縁に沿わせ、体の下は尾びれの前の端）。fin_side では止めない
            P = np.asarray(sorted(self.cfg["caudal_cut"], key=lambda q: q[1]), float)
            xcc = np.interp(np.arange(self.H), P[:, 1], P[:, 0])
            cut = np.abs(np.arange(self.W)[None, :] - xcc[:, None]) <= 1
        else:
            cut = cut[None, :]
        split = []
        for c in self.median:
            xs = np.flatnonzero(c.any(0))
            # fin_wrap（ウナギの仲間）：背びれ・尾びれ・しりびれは 1 枚のまま（尾の付け根で切ると、切れ目のすき間が尾の先に開いた）
            if xs.min() < self.XB - 0.1 * (self.XB - self.XF) and xs.max() > self.XB + 2 and not self.cfg.get("fin_wrap"):
                print("split fin at tail base", int(xs.min()), int(xs.max()))
                parts = [p for p in components(c & ~cut) if p.sum() > 0.003 * area]
                ymid_xb = 0.5 * (float(self.TOP(np.array([self.XB]))[0]) + float(self.BOT(np.array([self.XB]))[0]))
                if self.cfg.get("anal_cut") and np.nonzero(c)[0].mean() > ymid_xb:
                    # anal_cut（魚ごと。画像の画素 [x, y] の折れ線、上から下へ）：しりびれが尾びれの下の端の手前に重なってつながる魚（琉金・ランチュウ
                    # 2026-12-02 使う人「尻びれと尾びれが根本的に切り抜きミスってる」）。尾の付け根の縦の線で切ると、尾びれの下の端がしりびれの板に入り、
                    # しりびれの後ろも尾びれの前も縦にまっすぐ切れた。しりびれの後ろの縁に沿った線で分ける（行ごとに線より前がしりびれ。
                    # 線の上・下の端より外の行は端の点の x）。お腹側の部品（重心が尾の付け根の真ん中より下）だけ。背びれは tail_lobes のまま
                    P = np.asarray(sorted(self.cfg["anal_cut"], key=lambda q: q[1]), float)
                    xc = np.interp(np.arange(self.H), P[:, 1], P[:, 0])
                    left = np.arange(self.W)[None, :] < xc[:, None]
                    parts = [p for p in components(c & left) + components(c & ~left) if p.sum() > 0.003 * area]
                    print("anal_cut", [(int(np.flatnonzero(p.any(0)).min()), int(np.flatnonzero(p.any(0)).max())) for p in parts])
                    if self.cfg.get("anal_full"):
                        # anal_full（魚ごと）：anal_cut で分けたしりびれの後ろの端を、下の fin_side の「尾の付け根の 3% 手前で止める」で切らない
                        # （出目金 2026-12-03：しりびれの丸い後ろの縁が尾の付け根の少し前で縦にまっすぐ切れた。分け目は anal_cut の線で決まっている）
                        split += parts
                        continue
                elif self.cfg.get("tail_lobes"):
                    # 背びれ・しりびれの後ろの端が尾の付け根より後ろまで伸びる魚（ディスカス 2026-11-28）：付け根で切ると、その端が尾びれと別の
                    # 「尾の付け根より後ろの部品」になり、どれも尾びれの板として作られた（アトラスに尾びれが 3 枚）。尾びれは付け根の真ん中の高さを
                    # 通る部品だけにして、ほかの端は切れ目の向こうの背びれ・しりびれにつなぎ直す
                    right = [p for p in parts if np.flatnonzero(p.any(0)).max() > self.XB + 2]
                    left = [p for p in parts if np.flatnonzero(p.any(0)).max() <= self.XB + 2]
                    caud = [p for p in right if self._is_caudal(p)]
                    if not caud:
                        # 尾びれを含まない部品（尾の付け根の後ろまで伸びた背びれだけ）は切らない
                        left, right = [c], []
                    for lobe in [p for p in right if not any(p is q for q in caud)]:
                        # 前の部分の後ろの端は、体のすぐ外の細い所を外す処理で付け根の近くが削れていることがあるので、12 画素まで離れていてもつなぐ
                        touch = [k for k, p in enumerate(left) if (dilate(p, 12) & dilate(lobe, 12)).any()]
                        if touch:
                            k = touch[0]
                            # 間を埋める所に尾びれを入れない（元の部品は尾びれも含む。入れると、しりびれの板に尾びれの四角いかけらが付いた）
                            tailm = dilate(np.any(np.stack(caud), 0), 2)
                            near_cut = (np.abs(np.arange(self.W) - self.XB) <= 6)[None, :]
                            left[k] = left[k] | lobe | (c & ~tailm & near_cut & dilate(left[k], 12) & dilate(lobe, 12))
                        else:
                            left.append(lobe)
                    parts = caud + left
                if self.cfg.get("fin_side") and not self.cfg.get("fin_wrap") and not self.cfg.get("caudal_cut"):
                    # （fin_wrap（魚ごと。ウナギの仲間）：背びれ・尾びれ・しりびれが 1 枚につながる魚は止めない。止めると尾の先の丸い板との間にすき間が開いた）
                    # 尾びれでない方（背びれ・しりびれ）の後ろの端は、尾の付け根から体長の 3% 手前で止める（尾の付け根の上に
                    # 細く伸びた残りが、とげのように立った。和金 2026-11-28。NEW_FISH の魚だけ）
                    stop = np.arange(self.W)[None, :] > self.XB - 0.03 * (self.XB - self.XF)
                    # 止めるのは細く伸びた残りだけにする：太い後葉（タキベラ・オヤビッチャの背びれ・しりびれの後ろの端）まで
                    # まっすぐ切ると、切れ目と尾びれの板の間に三角形のない縦の裂け目が開いた（2026-12-13）。
                    # 開く処理（3 画素しぼめて戻す）で残る太い所は止め線の先でも残す
                    def _stop_cut(p):
                        if np.flatnonzero(p.any(0)).max() > self.XB + 2:
                            return p
                        thick = dilate(erode(p, 3), 3) & p
                        return (p & ~stop) | (p & stop & thick)
                    parts = [_stop_cut(p) for p in parts]
                    parts = [p for p in parts if p.sum() > 0.003 * area]
                split += parts
            else:
                split.append(c)
        self.median = split
        if self.cfg.get("drop_thin"):
            # drop_thin（魚ごと）：どこも r 画素より細い部品（ひれでなく、ひれを消した写真の体の縁が少し内側にずれて残った体の皮の細い帯）は
            # ひれにしない。ラスボラ・エスパエ 2026-11-28：尾の付け根の背中に沿って細い帯が背びれのような板になった
            r = int(self.cfg["drop_thin"])
            for c in self.median:
                print("fin part", int(np.flatnonzero(c.any(0)).min()), int(np.flatnonzero(c.any(0)).max()), "thick>" + str(r), bool(erode(c, r).any()))
            self.median = [c for c in self.median if erode(c, r).any()]
        if self.cfg.get("fin_open"):
            # fin_open（魚ごと）：小さいひれ（あぶらびれなど。魚の 1.6% より小さい尾びれでない部品）から、r 画素より細い所を切り落として
            # いちばん大きなかたまりだけ残す。ペンギンテトラ 2026-11-29：あぶらびれが背中に沿った細い帯とつながり、尾の付け根の上まで薄い板が伸びた
            r = int(self.cfg["fin_open"])
            out = []
            for c in self.median:
                if not self._is_caudal(c) and c.sum() < 0.016 * area:
                    o = c & dilate(erode(c, r), r + 1)
                    cs = sorted(components(o), key=lambda p: -p.sum())
                    if cs and cs[0].sum() > 0.001 * area:
                        print("fin_open", int(c.sum()), "->", int(cs[0].sum()))
                        c = cs[0]
                out.append(c)
            self.median = out
        if self.cfg.get("fin_close"):
            # fin_close（魚ごと。画素）：膜が背景の灰色に近く、ひれの形に大きな抜けがある魚（マダラ 2026-12-02 使う人「ヒレに穴が開いてる箇所いくつか」）。
            # 抜けが付け根（体の縁）まで届くと、付け根を列ごとに埋める処理（下）が抜けた列を飛ばし、付け根に四角い切れ込みができた。
            # ひれの形を体の縁ごと r 画素ふくらませて縮めて閉じ、ひれと体に囲まれた抜けも埋める（ほかのひれの所には広げない）
            r = int(self.cfg["fin_close"])
            bd = dilate(self.body, 3)
            out = []
            for k, c in enumerate(self.median):
                others = np.zeros_like(c)
                for j, o in enumerate(self.median):
                    if j != k:
                        others |= dilate(o, 2)
                near_c = dilate(c, r)
                c2 = c | (erode(dilate(c | (bd & near_c), r), r) & ~self.body & ~others)
                c2 |= enclosed(c2 | bd) & near_c & ~self.body & ~others
                # 画像の端から r 画素の所には足さない（ふくらませて縮めると画像の端まで埋まる。モンガラカワハギ 2026-12-03：尾びれの後ろの端と
                # 画像の右の端の間の背景が尾びれに入り、尾の先に灰色の四角いかけら）
                inner = np.zeros_like(c); inner[r:-r, r:-r] = True
                c2 = c | (c2 & inner)
                print("fin_close", int(c.sum()), "->", int(c2.sum()))
                out.append(c2)
            self.median = out
        if self.cfg.get("fin_border"):
            # fin_border（魚ごと。画素）：画像の端からこの画素の所はひれに入れない（尾びれの先が画像の端の近くまである魚で、端の背景の
            # 明るさのむらがひれの形に入り、尾の先に灰色の四角いかけらが付いた。モンガラカワハギ 2026-12-03）
            b = int(self.cfg["fin_border"])
            inner = np.zeros(self.fish.shape, bool); inner[b:-b, b:-b] = True
            self.median = [p for c in self.median for p in components(c & inner) if p.sum() > 0.003 * self.fish.sum()]
        self.horn_mask = None
        if self.cfg.get("horn"):
            # horn（魚ごと。dict(line=[[x, y], [x, y]])。モンガラカワハギ 2026-12-03 使う人「角は一本の角です。これは動かないように」）：
            # 画像の第 1 背びれは大きなとげの後ろに小さなとげが 2 本並ぶ。line（とげの先 → 付け根の後ろ、画像の画素）より後ろを切り捨てて
            # 大きなとげ 1 本にし、立てる・畳む・はためくのない硬い板にする（_FIN の重みを -1。サイトはこの板にひれの動きを付けない）
            P = np.asarray(sorted(self.cfg["horn"]["line"], key=lambda q: q[1]), float)
            xl = np.interp(np.arange(self.H), P[:, 1], P[:, 0])
            y0, y1 = int(P[0, 1]), int(P[-1, 1])
            for k, c in enumerate(self.median):
                ys, xs = np.nonzero(c)
                if not ((ys >= y0) & (ys <= y1) & (np.abs(xs - xl[ys]) < 8)).any():
                    continue
                keep = c & (np.arange(self.W)[None, :] <= xl[:, None])
                # とげの先から画像の上の端まで、1〜2 画素の細い筋が付いていた（切り抜きの残り）。細い所を落とす
                keep = keep & dilate(erode(keep, 2), 3)
                cs = sorted(components(keep), key=lambda p: -p.sum())
                print("horn", int(c.sum()), "->", int(cs[0].sum()))
                self.median[k] = cs[0]
                self.horn_mask = cs[0]
                break
        # 付け根の近く（体から体長の 1.5% まで）で、骨の間の膜が抜けて体の側へ開いた切れ目やくぼみ（ブリの後ろの背びれ、
        # メバルの背びれの棘とやわらかい所の間）は、ひれの形に入れる（d 画素ふくらませて縮める。layers で不透明にする）
        d = self.base_fill = max(2, int(round(0.015 * (self.tail_px - self.snout_px))))
        near_body = dilate(self.body, d) & ~self.body
        # crafted_tail の「体の後ろの端より後ろは全部尾びれの板に入れる」は、本物の尾びれの部品にだけ効かせるための基準。
        # 尾の付け根より後ろへ少しでも出た部品は _is_caudal が True になるので、背びれの後ろの端のような小さな部品にも
        # 尾全体が足され、尾びれの板が二重にできて黒くなった（ヒメフエダイ 2026-12-12。尾びれの黒化の根本原因）
        _caud_max = max((int(c.sum()) for c in self.median if self._is_caudal(c)), default=0)
        filled = []
        for c0 in self.median:
            c = c0
            # 尾びれ（体の後ろの端より後ろへ出ている）は、尾の付け根との間のくぼみを埋めない。
            # tail_overlap（尾の付け根の太い魚）：尾びれの板を体の後ろの端に重ねる（体の切り口と板の間の数画素のすき間から、
            # 向こうが細い線に透けて見えた）。体の後ろの端から tail_overlap 画素まで、魚の形の中を板に入れる
            if self._is_caudal(c):
                ov = int(self.cfg.get("tail_overlap", 0))
                if self.cfg.get("crafted_tail"):
                    ov = max(ov, int(round(0.012 * (self.tail_px - self.snout_px))))
                if ov:
                    xs = np.arange(self.W)[None, :]
                    c = c | (self.fish & (xs >= self.XB - ov) & (xs <= self.XB + 2 * ov) & dilate(c | self.body, 2))
                if self.cfg.get("crafted_tail") and (self.cfg.get("tail_lobes") or int(c.sum()) >= 0.25 * _caud_max):
                    # 体の後ろの端より後ろ（板を体の中へ入れる所から）の写真の魚の形は、全部尾びれの板に入れる。体のすぐ外の細い帯を外す処理（上）で、
                    # 尾びれが広がり始める上下の角が板から欠け、体の輪郭と尾びれの縁の間に小さな切れ込みが見えた（ノドグロ。使う人「ここだけ直せば完璧」）
                    # ただし本物の尾びれ（尾びれと見なされる部品の最大のものの 1/4 以上）だけ。tail_lobes の魚は _is_caudal の
                    # 真ん中の高さの検査で背びれ・しりびれの端が除かれているので、全部の尾びれ部品に効かせてよい
                    xs = np.arange(self.W)[None, :]
                    add = self.fish & (xs >= self.XB - ov)
                    if self.cfg.get("tail_lobes"):
                        # 背びれ・しりびれの後ろの端（つなぎ直した所）は尾びれの板に入れない。尾びれのすぐそば（6 画素）だけを足し、
                        # ほかのひれの所を外したあとの小さな穴・切れ込みはふさぐ（階段形の切れ込みに、絵のにじみが筋になって見えた）
                        add = add & dilate(c, 6)
                        for o in self.median:
                            if o is not c0:
                                add = add & ~o
                        c = c | add
                        c = erode(dilate(c, 3), 3) & ~sum((o for o in self.median if o is not c0), np.zeros_like(c0)).astype(bool)
                        c = c | enclosed(c)
                    c = c | add
                if self.cfg.get("fin_wrap"):
                    # fin_wrap（ウナギの仲間）：背びれ・尾びれ・しりびれが 1 枚で、尾びれと見なされて付け根を埋めていなかった
                    # （マアナゴ 2026-12-02 使う人「ヒレが体と隙間が大量にある」：背びれ・しりびれと体の間に、体の長さいっぱいの黒い線）
                    cols = (c & near_body).any(0)
                    c = c | (erode(dilate(c | self.body, d), d) & near_body & cols[None, :])
                filled.append(c)
                continue
            cols = (c & near_body).any(0)
            c = c | (erode(dilate(c | self.body, d), d) & near_body & cols[None, :])
            if self.cfg.get("fin_side"):
                # 付け根を埋める所は、ひれのある側（背中側かお腹側）だけ。上の埋め方は同じ列の逆側の縁のくぼみも拾い、
                # 背びれの板がお腹の下まで伸びて（四角います目が体の高さいっぱい）、お腹の縁に背びれの切れ端ができた（クロムツ 2026-11-27）
                yy = np.arange(self.H)[:, None]
                xc = np.clip(np.arange(self.W), self.XF, self.XB)
                mid = 0.5 * (self.TOP(xc) + self.BOT(xc))[None, :]
                ys = np.nonzero(c)[0]
                xs = np.nonzero(c)[1]
                up = ys.mean() < float(np.mean(mid[0, np.clip(xs, 0, self.W - 1)]))
                c = c & ((yy < mid) if up else (yy > mid))
                if not self.cfg.get("fin_cluster"):
                    c = max(components(c), key=lambda p: p.sum())
                # fin_cluster の魚は部品が骨ごとに離れているのが普通なので、いちばん大きいかたまりだけ残すと骨の大半が消える（オニキンメ 2026-12-13）
            filled.append(c)
        self.median = filled
        if self.cfg.get("fin_rim_trim"):
            # fin_rim_trim（魚ごと。画素）：ひれの外の縁の白いふち（画像の白い線）を外す。ウツボ 2026-12-02 使う人「先の方は尻尾が白いのも不自然」：
            # 背びれ・しりびれの白いふちが尾の先で集まり、先が白く見えた。
            # 形：魚の外形から r 画素の帯を外す（外形はなめらかなので縁もなめらか。白い画素で切ると、骨の筋に沿ってのこぎりの歯になった）
            # 色：体のそばで残る白い画素（尾の先の付け根を埋めた所）は、まわりのひれの色で塗る（make_plate）
            r = int(self.cfg["fin_rim_trim"])
            # 外形は、魚の形に囲まれた抜け（膜の斑点が背景の色に近く抜けた画素）を埋めてから測る。ポリプテルス 2026-12-03：
            # 暗い背景で小離鰭の黒い斑点が抜け、そのまわりも縁として削られて、板に四角い穴が開いた
            cut = dilate(~(self.fish | enclosed(self.fish)), r) & ~dilate(self.body, 1)
            out = []
            for c in self.median:
                cs = components(c & ~cut)
                out.append(max(cs, key=lambda p: p.sum()) if cs else c)
            self.median = out
            kept = np.any(np.stack(self.median), 0)
            lum = self.src.mean(-1)
            sat_ = (self.src.max(-1) - self.src.min(-1)) / np.maximum(self.src.max(-1), 1e-4)
            white = dilate((lum > 0.55) & (sat_ < 0.2), 1)
            near = dilate(np.any(np.stack(filled), 0), 3) & ~erode(self.body, 1)
            self._rim = near & ~kept & ~self.body          # 透明度 0・色を埋める
            self._recol = near & white & ~self._rim        # 色だけ埋める
            self._white = white                             # 尾の付け根で元の画像を読むとき、白い画素は読まない（bake の crafted_tail）
            print("fin_rim_trim", int(self._rim.sum()), int(self._recol.sum()))
            self.fish = (self.fish & ~np.any(np.stack(filled), 0)) | kept
        if self.cfg.get("fin_taper"):
            # fin_taper（魚ごと。体長の割合）：背びれ・しりびれの前の端を、低い所からなめらかに高くする。マアナゴ 2026-12-02 使う人
            # 「上と下のヒレの終端がぶつ切りになってる」：画像のひれが前の端から全部の高さで始まり、四角く切れて見えた。
            # 前の端から ramp の間、輪郭から外へ出す高さを、その先のふつうの高さ × なめらかな 0→1 までに削る（付け根は残す）
            ramp = float(self.cfg["fin_taper"]) * (self.XB - self.XF)
            xs = np.arange(self.W)
            xc = np.clip(xs, self.XF, self.XB).astype(float)
            top, bot = self.TOP(xc), self.BOT(xc)
            yy = np.arange(self.H)[:, None]
            mid = 0.5 * (top + bot)[None, :]
            out = []
            for c in self.median:
                for up in (True, False):
                    part = c & ((yy < mid) if up else (yy > mid))
                    cols = np.flatnonzero(part.any(0))
                    if len(cols) < 3 * ramp:
                        continue
                    x0 = int(cols.min())
                    if up:
                        h = top - np.argmax(part, 0)
                    else:
                        h = (self.H - 1 - np.argmax(part[::-1], 0)) - bot
                    far = (xs >= x0 + ramp) & (xs <= x0 + 3 * ramp) & part.any(0)
                    hf = float(np.percentile(h[far], 50)) if far.any() else 0.0
                    allowed = np.where(xs < x0 + ramp, hf * ss(0.0, 1.0, (xs - x0) / ramp), np.inf)
                    d = (top[None, :] - yy) if up else (yy - bot[None, :])
                    cut = part & (d > allowed[None, :]) & (d > 0)
                    print("fin_taper", "up" if up else "down", x0, round(hf, 1), int(cut.sum()))
                    c = c & ~cut
                out.append(c)
            self.median = out
        # 輪郭の内側への橋渡し（2026-12-13 展開バッチ1 QA）：ひれを消した写真の体の縁がひれを横切る魚（深い体の
        # チョウチョウウオ等）では、体の形は当てはめた曲線で切られ、体の筒はそのなめらかな輪郭（上下の線）で作られる。
        # 体の形のうち輪郭の外へ出た画素は筒の側面に写らず、ひれの板にも入っていないので、ひれの付け根に帯状の
        # すき間が開き、外の切れ端が浮いた断片・フックに見えた（カガミチョウチョウウオのしりびれ後端等）。
        # 列ごとに、輪郭の外の体の画素のうち、ひれの部品と輪郭の縁の間にあるものを、その部品へ入れてつなぐ。
        # 輪郭より内側は bake で抜かれるので、板が体の中へ伸びても表には出ない
        yy_b = np.arange(self.H)[:, None]
        xc_b = np.clip(np.arange(self.W), self.XF, self.XB)
        top_b = self.TOP(xc_b)[None, :]
        bot_b = self.BOT(xc_b)[None, :]
        in_x = ((np.arange(self.W) >= self.XF) & (np.arange(self.W) <= self.XB))[None, :]
        bridged = []
        for c in self.median:
            has = c.any(0)
            topmost = np.where(has, np.argmax(c, 0), self.H + 1)
            botmost = np.where(has, self.H - 1 - np.argmax(c[::-1], 0), -1)
            up = self.body & in_x & (yy_b < top_b) & (yy_b >= botmost[None, :]) & has[None, :]
            dn = self.body & in_x & (yy_b > bot_b) & (yy_b <= topmost[None, :]) & has[None, :]
            c2 = c | up | dn
            if (c2 & ~c).any():
                print("fin_bridge", self.sid, int((c2 & ~c).sum()))
            bridged.append(c2)
        self.median = bridged
        # pectoral: the photos differ inside the body where the fin was painted out
        # compare low frequencies only: the edit also redraws scale detail everywhere
        d = np.abs(box_blur(self.src, 6) - box_blur(self.nof, 6)).sum(-1)
        inner = erode(self.body, 6)
        dv = d[inner]
        thr = max(0.06, float(np.percentile(dv, 97)) * 0.35) if dv.size else 0.06
        cand = (box_blur(d, 3) > thr) & inner
        comps = [c for c in components(cand) if c.sum() > 0.003 * area]
        self.pect = None
        self.pect_base = None
        body_area = self.body.sum()
        # no_pect（魚ごと）：胸びれの無い魚（ウツボ 2026-11-29）。写真の違いから胸びれを探さない（体の模様を胸びれとまちがえた）
        for c in ([] if self.flat or self.cfg.get("no_pect") else comps):        # a flatfish's small pectoral stays painted on the skin
            ys, xs = np.nonzero(c)
            u = (xs.mean() - self.XF) / (self.XB - self.XF)
            # (and are not a long strip along the flank, where the edit only redrew a stripe or the lateral line)
            strip = (xs.max() - xs.min()) > 4 * (ys.max() - ys.min())
            if u < 0.55 and c.sum() < 0.2 * body_area and not strip:   # pectorals sit behind the head, and are not huge
                # fill small holes so the fin is one solid sheet
                self.pect = (erode(dilate(c, 12), 12) | c) & erode(self.body, 2)
                break
        # Codex に聞いた胸びれの輪郭（refs/fish/<id>_pect.json、写真の画素）があれば、その形で切り抜く（写真の違いから取った形は、
        # 周りの体の皮ごとでこぼこになる）。体の外へ出た所も胸びれにして、縦のひれからは外す
        pj = REF + self.sid + "_pect.json"
        if os.path.exists(pj) and not self.cfg.get("no_pect"):
            yy, xx = np.mgrid[0:self.H, 0:self.W]
            xc = np.clip(xx, self.XF, self.XB)
            in_outline = (yy >= self.TOP(xc)) & (yy <= self.BOT(xc)) & (xx >= self.XF) & (xx <= self.XB)
            # 体の輪郭の中はそのまま（魚の写る所は、体の暗い斑点で穴が開いている）、外は魚の写る所だけ
            pm = erode(poly_mask(json.load(open(pj))["poly"], self.fish.shape), 1) & (in_outline | self.fish)
            if self.cfg.get("pect_solid"):
                # pect_solid（魚ごと。コイ 2026-11-29）：体の外へ出た胸びれの、膜が背景に近くて「魚の写る所」から抜けた穴を埋める
                # （明るい灰色の背景で暗い灰色の透けた膜。穴の所は、サイトで膜が筋だけ残った房に見えた）。色は胸びれだけの画像から取るので、
                # 輪郭に囲まれた穴は胸びれにしてよい。輪郭の縁につながる欠けはそのまま
                pp = erode(poly_mask(json.load(open(pj))["poly"], self.fish.shape), 1)
                edge = dilate(~pp, 1)
                for h in components(pp & ~pm):
                    if not (h & edge).any():
                        pm = pm | h
                if self.cfg.get("pect_solid") == "all":
                    # pect_solid="all"（魚ごと。アカヒレ 2026-12-03）：輪郭の縁につながる欠けも埋めて、Codex の輪郭の中を全部胸びれに。
                    # 暗い背景で透明な膜の胸びれは、骨の先の間の膜が下の縁から抜け、サイトで外側が筋だけの房になった。
                    # 輪郭が骨の先に合っている（_pectcheck.png）魚だけに使う
                    pm = pm | pp
            self.pect = pm
            self.pect_base = json.load(open(pj)).get("base")
            # 胸びれを抜くと、重なっていたひれ（カサゴの腹びれ）が切れ切れになるので、分け直して小さなかけらは捨てる
            # （かけらは体の下に細い板として残り、縦の線に見えた）
            if self.cfg.get("pect_swallow"):
                # pect_swallow（魚ごと）：胸びれの輪郭がほとんどを覆うひれの部品は、残りも胸びれの一部として捨てる。トビウオ 2026-11-29：
                # 背中の上へ伸びた翼の胸びれの上の縁が、輪郭の外に帯として残り、背中に立つ板になった
                self.median = [c for c in self.median if (c & pm).sum() < 0.5 * c.sum()]
            self.median = [p for c in self.median for p in components(c & ~dilate(pm, 3))]
            self.median = [c for c in self.median if c.sum() > 0.003 * area]
            if self.cfg.get("pelvic_reach") or self.cfg.get("fin_reach"):
                # pelvic_reach（魚ごと。アイナメ 2026-12-02 使う人「腹びれが浮いてる」）：腹びれの付け根が胸びれの下に隠れて写っている魚。
                # 見えている所だけで板にすると、体のお腹の縁と板の上の端の間に、胸びれのあった分のすき間ができて浮いて見えた。
                # 体より下に離れて始まるひれの部品は、上の端から体のお腹の縁まで、間が胸びれ（の近く）だけの列を板に足す（色はそこに写っている胸びれ）
                pmd = dilate(pm, 4)
                self.pelvic_add = np.zeros(self.fish.shape, bool)
                out = []
                for c in self.median:
                    ys, xs = np.nonzero(c)
                    # fin_reach（魚ごと）：体に付いたひれでも、列ごとに上の端と体のお腹の縁の間が胸びれだけなら埋める（ミノカサゴ 2026-12-03
                    # 使う人「ここに穴が開いてる」：画像では胸びれの骨の先がしりびれの付け根の前に重なり、そこが体にもひれにも入らず穴になった）
                    if not self.cfg.get("fin_reach") and ys.min() < float(self.BOT(float(xs.mean()))) - 2:
                        out.append(c); continue
                    c2 = c.copy(); n = 0
                    for x in np.unique(xs):
                        yt = int(ys[xs == x].min()); yb = int(float(self.BOT(float(x)))) - 2
                        if yt > yb and pmd[yb:yt, x].all():
                            c2[yb:yt, x] = True; n += 1
                            # 足した所の色は、その列の腹びれの膜を、足した高さだけ上へずらして写す。前は上の端の少し内側の 1 画素を縦にのばしていて、
                            # そこに写った胸びれ・体の茶色が縦の筋になった（使う人「腹びれの上の方に体の色が混じってる」2026-12-02）
                            hh = yt - yb
                            rows = np.clip(np.arange(yb, yt) + hh + 6, 0, c.shape[0] - 1)
                            ok = c[rows, x]
                            fb = int(min(yt + 6, c.shape[0] - 1))
                            self.src[yb:yt, x] = np.where(ok[:, None], self.src[rows, x], self.src[fb, x])
                    if self.cfg.get("fin_reach"):
                        # 胸びれの骨の先が重なっていた所が、ひれと体に囲まれた穴として残った（ミノカサゴのしりびれの前）→ 囲まれた所も埋める
                        hole = enclosed(c2 | dilate(self.body, 3)) & dilate(c2, 12) & ~self.body
                        if hole.any():
                            c2 = c2 | hole; n += 1
                            print("fin_reach hole", int(hole.sum()))
                    if n:
                        c2 = erode(dilate(c2, 2), 2) | c2
                        self.pelvic_add |= c2 & ~c
                    print("pelvic_reach", n, "columns")
                    out.append(c2)
                self.median = out
        po = self.cfg.get("pect_own")
        if po and self.pect is not None:
            self._pect_own(po)
        # 小離鰭（マグロ類の、後ろの背びれ・しりびれから尾の付け根までの小さなひれの列）：1 つずつは小さく、上で捨てられるので、
        # 上と下でまとめて 1 枚ずつのひれにする（finlets）。すき間は写真のまま透かす（付け根を埋めると帯に見える）
        self.finlets = []
        if self.cfg.get("finlets"):
            mid = lambda x: 0.5 * (self.TOP(x) + self.BOT(x))
            groups = {1: np.zeros(self.fish.shape, bool), -1: np.zeros(self.fish.shape, bool)}
            for c in components(fin):
                n = c.sum()
                if not (0.0001 * area < n <= 0.003 * area):
                    continue
                ys, xs = np.nonzero(c)
                cx = xs.mean()
                if not (self.XF + 0.55 * (self.XB - self.XF) < cx < self.XB):
                    continue
                if not (c & dilate(self.body, 6)).any():
                    continue
                groups[1 if ys.mean() < mid(cx) else -1] |= c
            for g in groups.values():
                if g.sum() > 0:
                    self.median.append(g)
                    self.finlets.append(g)
            print("finlets", [int(g.sum()) for g in self.finlets])
        # 落とされた小部品の橋渡し（2026-12-13）：ひれの膜が細く切れて別成分になり、面積のしきい値（0.3%）で落とされた
        # 実在のひれ片（タキベラの背びれ前部の棘の列など）は、近くのひれ部品へ、間の魚の画素ごとつないで戻す。
        # 体の縁の細い帯（落とすのが目的のもの）は体のすぐ近くにあるので、大半が体から離れた部品だけを対象にする
        if self.median:
            kept = np.any(np.stack(self.median), 0)
            orph = self.fish & ~kept
            if self.pect is not None:
                orph &= ~dilate(self.pect, 3)
            near_body = dilate(self.body, 4)
            maxd = max(6, int(round(0.012 * (self.XB - self.XF))))
            for dcomp in components(orph):
                if dcomp.sum() < 0.0004 * area:
                    continue
                if (dcomp & near_body).sum() > 0.5 * dcomp.sum():
                    continue
                best, bestov = None, 0
                dd = dilate(dcomp, maxd)
                for k, c in enumerate(self.median):
                    ov = int((dd & dilate(c, maxd)).sum())
                    if ov > bestov:
                        best, bestov = k, ov
                if best is None:
                    continue
                bridge = dd & dilate(self.median[best], maxd) & self.fish
                self.median[best] = self.median[best] | dcomp | bridge
                print("fin_rejoin", self.sid, int(dcomp.sum()), "->", best)
        if self.cfg.get("tip_plates"):
            # tip_plates（魚ごと）：平滑した輪郭の外へ出たまま、どの部品にも入らない魚の部分を薄い板として別部品にする
            # （2026-12-13）。対象は (a) 体の形（ひれを消した写真）に入ったままの棘の先など体の画素が大半の片
            # （マハタ・ヤミハタ・コブダイの背びれ棘。筒の輪では届かない）、(b) 体から遠くまで伸びるひれの片
            # （キンギョハナダイの糸状延長。体の縁の細い帯は体から遠くへ伸びないので巻き込まない）。
            # 口先の近くは顔の造形なので触らない
            yy, xx = np.mgrid[0:self.H, 0:self.W]
            xc = np.clip(xx, self.XF, self.XB)
            inprof = (yy >= self.TOP(xc)) & (yy <= self.BOT(xc)) & (xx >= self.XF) & (xx <= self.XB)
            cov = inprof.copy()
            for c in self.median:
                cov |= c
            if self.pect is not None:
                cov |= dilate(self.pect, 2)
            Lp = self.XB - self.XF
            far = ~dilate(self.body, max(6, int(round(0.015 * Lp))))
            anchored = dilate(self.body, 6)
            for dcomp in components(self.fish & ~cov):
                if dcomp.sum() < 0.0005 * area:
                    continue
                if np.flatnonzero(dcomp.any(0)).min() < self.XF + 0.06 * Lp:
                    continue
                bodyish = (dcomp & self.body).sum() >= 0.6 * dcomp.sum()
                # ひれ側の条件：体に付いていて、(a) 体から遠くまで伸びる（糸状延長）か (b) 厚みがある（背びれの上の帯）。
                # 体の縁の細い帯はどちらにも当たらない
                finny = (dcomp & anchored).any() and ((dcomp & far).any() or erode(dcomp, 3).any())
                if not (bodyish or finny):
                    continue
                self.median.append(dcomp)
                print("tip_plate", self.sid, int(dcomp.sum()))
        # 二重の部品の除去（防御策。2026-12-12 ヒメフエダイの尾びれ黒化）：ほかの部品と重なりが大きい方の面積の 9 割以上に
        # なる部品は、同じ板が二重にできているだけなので落とす（板が二重になると、上の板が黒く出た）
        # 2026-12-20 拡張（サザナミヤッコ幼魚）：小さい部品が大きい部品にほぼ内包されている場合（重なりが小さい方の
        # 9 割以上）も二重の板（内包側の面積では板が 2 枚重なり、尾びれに黒い四角が出た。大きい方基準では
        # 89.7% でしきい値をわずかに外れた）。落とすのは内包される小さい方で、大きい方（帯までつながった全体）を
        # 残す（逆にすると背びれ後端の帯が消えて先端が浮く）
        _dd = []
        for c in self.median:
            dup = False
            for k in list(_dd):
                if int((c & k).sum()) >= 0.9 * min(int(c.sum()), int(k.sum())):
                    if int(k.sum()) <= int(c.sum()):
                        # 2026-12-20 build-a: _dd.remove(k) は要素が numpy 配列だと == 比較で
                        # ValueError（truth value ambiguous）になり構築が落ちた（handoiruka）。
                        # list.remove でなく同一性で取り除く
                        _dd = [x for x in _dd if x is not k]
                        print("drop duplicate fin part", int(k.sum()))
                    else:
                        dup = True
                        print("drop duplicate fin part", int(c.sum()))
                    break
            if not dup:
                _dd.append(c)
        self.median = _dd
        print("pect thr", round(thr, 3), "found", self.pect is not None,
              int(self.pect.sum()) if self.pect is not None else 0, "body", int(body_area))

    def _pect_own(self, po):
        """pect_own（魚ごと。dict(y=, angle=, scale=, dx=)）：胸びれの形を、横の画像の胸びれでなく胸びれだけの画像（refs/fish/<id>_pect.png）
        から取り、横の画像の上の決めた所に付け直す。ニホンウナギ 2026-12-03 使う人「胸鰭が下気味」「胸鰭だけ別に作って付けて欲しい」：
        横の画像の胸びれは体の下の方から下へ垂れていて、お腹の下にはみ出し、後ろから見ると細い棒が下がって見えた。
        付け根の真ん中：横の画像の今の付け根の x（+ dx 画素）で、体の上の縁から高さの y の割合の所。向き：後ろへ、上へ angle 度。
        長さ：横の画像の胸びれ（付け根の真ん中からいちばん遠い先まで）の scale 倍。色は paste_pect が同じ対応で胸びれだけの画像から貼る"""
        img = bpy.data.images.load(REF + self.sid + "_pect.png", check_existing=False)
        w, h = img.size
        a = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1].copy()
        bpy.data.images.remove(img)
        rgb = a[..., :3]
        border = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
        pbg = np.median(border, 0)
        if pbg.max() > 0.2:
            sm = components(box_blur(ss(0.04, 0.10, np.linalg.norm(rgb - pbg, axis=-1)), 2) > 0.5)[0]
        else:
            sm = components(box_blur(ss(0.03, 0.10, rgb.max(-1)), 2) > 0.5)[0]
        sm = sm | enclosed(sm)
        ys, xs = np.nonzero(sm)
        sb = np.array([xs.min(), ys[xs < xs.min() + 0.04 * (xs.max() - xs.min())].mean()], np.float64)
        # src_base=[x, y]：胸びれだけの画像の付け根（骨が集まる所）を手で。ミノカサゴ 2026-12-03 使う人「胸鰭の付け方がおかしい。ヒレのここら辺が付け根」：
        # 下の骨が付け根より前（左）へ垂れた胸びれでは、いちばん左の列（垂れた骨の先）を付け根と取り違え、本当の付け根の絵が背中の近くに浮いた
        if po.get("src_base"):
            sb = np.array(po["src_base"], np.float64)
        P = np.stack([xs, ys], -1).astype(np.float64)
        dd = P - sb
        st = P[np.argmax((dd * dd).sum(-1))]
        Ls = float(np.linalg.norm(st - sb)); us = (st - sb) / Ls
        ns = np.array([-us[1], us[0]])
        # 横の画像の胸びれの長さと付け根
        if self.pect_base:
            db = np.mean(np.array(self.pect_base, np.float64), 0)
        else:
            ys, xs = np.nonzero(self.pect)
            db = np.array([xs.min(), ys[xs < xs.min() + 0.04 * (xs.max() - xs.min())].mean()], np.float64)
        ys, xs = np.nonzero(self.pect)
        Lt = float(np.sqrt(((np.stack([xs, ys], -1) - db) ** 2).sum(-1).max())) * float(po.get("scale", 1.0))
        bx = float(db[0] + po.get("dx", 0.0))
        tp, bt = float(self.TOP(bx)), float(self.BOT(bx))
        # y・angle を "keep" にすると、横の画像の胸びれの付け根の高さ・向き（付け根の真ん中 → いちばん遠い先）のまま。ミノカサゴ 2026-12-03：
        # 骨が指のように分かれた胸びれは、横の画像と胸びれだけの画像で骨の位置が合わず、骨の間に胸びれだけの画像の背景（黒）が貼られた
        B = np.array([bx, db[1] if po.get("y") == "keep" else tp + float(po.get("y", 0.5)) * (bt - tp)])
        if po.get("angle") == "keep":
            P2 = np.stack([xs, ys], -1).astype(np.float64)
            dt = P2[np.argmax(((P2 - db) ** 2).sum(-1))] - db
            ut = dt / np.linalg.norm(dt)
        else:
            ang = math.radians(float(po.get("angle", 10.0)))
            ut = np.array([math.cos(ang), -math.sin(ang)])      # 頭は左：後ろは +x、上は -y
        nt = np.array([-ut[1], ut[0]])
        R = int(Lt * 1.3) + 4
        y0, y1 = max(0, int(B[1]) - R), min(self.H, int(B[1]) + R)
        x0, x1 = max(0, int(B[0]) - R), min(self.W, int(B[0]) + R)
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float64)
        d0, d1 = xx - B[0], yy - B[1]
        r = d0 * ut[0] + d1 * ut[1]; t = d0 * nt[0] + d1 * nt[1]
        k = Ls / Lt
        qx = np.rint(sb[0] + (r * us[0] + t * ns[0]) * k).astype(int)
        qy = np.rint(sb[1] + (r * us[1] + t * ns[1]) * k).astype(int)
        ok = (qx >= 0) & (qx < w) & (qy >= 0) & (qy < h)
        pm = np.zeros(self.fish.shape, bool)
        pm[y0:y1, x0:x1] = ok & sm[np.clip(qy, 0, h - 1), np.clip(qx, 0, w - 1)]
        pm = components(pm)[0]
        print("pect_own base", np.round(B, 1), "len", round(Lt, 1), "px", int(pm.sum()), "(was", int(self.pect.sum()), ")")
        self.pect = pm
        self.pect_base = [[B[0], B[1] - 1.0], [B[0], B[1] + 1.0]]

    def _eyes(self):
        lum = box_blur(self.src @ np.array([0.3, 0.59, 0.11], np.float32), 3)
        x1 = self.XF + 0.2 * (self.XB - self.XF)
        h, w = lum.shape
        yy, xx = np.mgrid[0:h, 0:w]
        region = erode(self.body, 4) & (xx < x1)
        if not self.flat:
            # eyes sit in the middle band of the head, below the dark back and above the jaw
            tp = self.TOP(np.clip(xx, self.XF, self.XB)); bt = self.BOT(np.clip(xx, self.XF, self.XB))
            region &= (yy > tp + 0.18 * (bt - tp)) & (yy < tp + 0.55 * (bt - tp))
        self.eyes = []
        cand = np.where(region, lum, 9.0)
        for _ in range(2 if self.flat else 1):
            k = int(np.argmin(cand))
            ey, ex = divmod(k, w)
            depth = self.BOT(ex) - self.TOP(ex)
            r = float(np.clip(depth * (0.07 if self.flat else 0.11), 6, 80))
            # Codex に聞いた目（refs/fish/<id>_eye.json、写真の画素の中心と半径）があれば、それを使う（いちばん暗い所は瞳で、
            # 目は瞳より大きく、瞳が真ん中にあるとは限らない。タチウオは黒目のまわりの金色が広く、目玉がずれて小さく見えた）
            ej = REF + self.sid + "_eye.json"
            if os.path.exists(ej) and not self.flat:
                e = json.load(open(ej))
                ex, ey, r = int(round(e["x"])), int(round(e["y"])), float(e["r"])
            self.eyes.append((float(ex), float(ey), r))
            cand[max(0, ey - int(3 * r)):ey + int(3 * r), max(0, ex - int(3 * r)):ex + int(3 * r)] = 9.0
        if self.cfg.get("flat_eyes"):
            # flat_eyes（魚ごと。アカエイ 2026-12-02）：平たい魚の 2 つの目を写真の画素 (x, y, r) で決める
            # （いちばん暗い所を 2 つ探すと、目のすぐ後ろの噴水孔（目より暗い）を目にした）
            self.eyes = [(float(x), float(y), float(r)) for x, y, r in self.cfg["flat_eyes"]]

    # ---------- texture layers ----------
    def layers(self):
        inside = erode(self.body, 3)
        img = to_lin(self.nof)
        lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        img = np.clip(lum[..., None] + (img - lum[..., None]) * 1.1, 0, 1) ** 1.04
        if self.cfg.get("skin_gain"):
            # skin_gain（魚ごと）：暗色種は写真の体色が暗すぎて、ゲーム側の照明では鱗模様が潰れて黒一色に見えた
            # （デメニギス 2026-12-13）。線形のまま倍率を掛けて模様の比率を保ったまま持ち上げる
            img = np.clip(img * float(self.cfg["skin_gain"]), 0, 1)
        filled = img * inside[..., None]
        wgt = inside.astype(np.float32)
        for r in (2, 4, 8, 16, 32, 64):
            fb = box_blur(filled, r); wb = box_blur(wgt, r)
            need = wgt < 0.5
            filled = np.where(need[..., None], fb / np.maximum(wb, 1e-4)[..., None], filled)
            wgt = np.where(need, (wb > 1e-3).astype(np.float32), wgt)
        self.skin = filled.astype(np.float32)
        if self.cfg.get("eye_fill"):
            self.fill_eyes()
        self.skin_blur = box_blur(self.skin, 10)
        self.inside = inside.astype(np.float32)
        if self.cfg.get("fin_band_trim"):
            # fin_band_trim（魚ごと。画素）：体の輪郭から少しだけはみ出した細い帯を、縦のひれの形から落とす。
            # 板の絵（この後の finm）と形（build_fins）の両方に効くよう、ここで形を落とす。
            # イトウ 2026-12-20：背の暗い縁が背びれと 1 つの部品につながり、輪郭からはみ出した帯の板が頭の後ろで
            # 段になって見えた。本物のひれは列ごとのはみ出しが大きいので、はみ出しが この値未満の列だけ帯を落とす
            hmin = int(self.cfg["fin_band_trim"])
            yy, xx = np.mgrid[0:self.H, 0:self.W]
            xc = np.clip(xx, self.XF, self.XB)
            top, bot = self.TOP(xc), self.BOT(xc)

            def _smooth_cols(v, r=40):
                # 列ごとの高さを前後 r 列で平均する（帯の高さは列ごとにばらつくので、そのまま比べると残った列が歯のように立った）
                cs = np.concatenate([[0.0], np.cumsum(v)])
                idx = np.arange(len(v))
                lo = np.clip(idx - r, 0, len(v)); hi = np.clip(idx + r + 1, 0, len(v))
                return (cs[hi] - cs[lo]) / (hi - lo)
            out = []
            for c in self.median:
                if self._is_caudal(c):
                    # 尾びれの部品は落とさない（尾柄の肩は輪郭から少し出るのが正しく、落とすと付け根の上に欠けが出た）
                    out.append(c)
                    continue
                above = c & (yy < top)
                below = c & (yy > bot)
                ha = _smooth_cols(above.sum(0).astype(np.float32))
                hb = _smooth_cols(below.sum(0).astype(np.float32))
                band = (above & (ha < hmin)[None, :]) | (below & (hb < hmin)[None, :])
                c2 = c & ~band
                out.append(c2 if c2.any() else c)
            self.median = out
        # fin plate: un-premultiplied colour over the backdrop, alpha from the fin masks
        src = to_lin(self.src)
        diff = np.linalg.norm(self.src - self.bg, axis=-1)
        mx, mn = self.src.max(-1), self.src.min(-1)
        sat = (mx - mn) / np.maximum(mx, 1e-4)
        a_bg = np.maximum(np.clip((diff - 0.03) / 0.18, 0, 1), np.clip((sat - 0.1) / 0.15, 0, 1) * ss(0.05, 0.1, diff))
        finm = np.zeros(self.fish.shape, np.float32)
        holes = np.zeros(self.fish.shape, bool)
        for c in self.median:
            finm = np.maximum(finm, box_blur(dilate(c, 2).astype(np.float32), 1))
            # 囲まれた穴と、縁のすき間で外へつながった小さな穴（暗い斑点。4 画素ふくらませて 5 画素縮めて埋まる所）
            holes |= enclosed(c) | (erode(dilate(c, 4), 5) & ~c)
        alpha = finm * a_bg
        rim = getattr(self, "_rim", None)
        if rim is not None:
            # fin_rim_trim：削った白いふちは、形の外へ広げた透明度にも入れない（縁に白っぽいにじみが残った。ウツボ 2026-12-02）
            alpha = np.where(rim, 0.0, alpha)
        # ひれに囲まれた穴は埋める
        alpha = np.maximum(alpha, box_blur(holes.astype(np.float32), 1) * 0.9)
        # 膜に模様があって透けないひれ（マゴチ）は、縁の 2 画素より内側を不透明に（黒い斑点が背景の色に近く、透けて穴に見える）
        solid = np.zeros(self.fish.shape, np.float32)
        if self.cfg.get("solid_fins"):
            for c in self.median + ([self.pect] if self.pect is not None else []):
                # 形の穴が縁のすき間で外へつながっていることがあるので、閉じてから（8 画素ふくらませて 10 画素縮める）。
                # 小離鰭の列は閉じない（ひれの間のすき間が埋まって帯になる）
                if any(c is f for f in self.finlets):
                    solid = np.maximum(solid, box_blur(erode(c, 2).astype(np.float32), 1))
                    continue
                # 黒っぽいひれ（キハダの尾びれ）は大きな斑の穴が開くので、solid_close 画素ふくらませて閉じる（省けば 8）
                r = self.cfg.get("solid_close", 8)
                closed = erode(dilate(c, r), r + 2)
                solid = np.maximum(solid, box_blur((closed | enclosed(closed) | erode(c, 2)).astype(np.float32), 1))
            alpha = np.maximum(alpha, solid * 0.95)
        # 縦のひれの付け根の近く（体から体長の 1.5% まで）は不透明に。付け根の膜が薄くて背景が透ける所（ブリの後ろの背びれ、
        # メバルの背びれ）は、体とひれの間に穴や縦の切れ目が開いて見えた
        # （骨の間の膜が抜けた切れ目は、_fins でひれの形に入れてある）
        d = self.base_fill
        base = np.zeros(self.fish.shape, bool)
        for c in self.median:
            base |= c & dilate(self.body, d)
        if getattr(self, "pelvic_add", None) is not None:
            # pelvic_reach で伸ばした腹びれの上の所は、付け根の帯として不透明にしない（写真の色のまま不透明に貼られ、透けた腹びれの上に
            # 茶色の帯が見えた。使う人「腹びれの上の方に体の色が混じってる」2026-12-02）。腹びれのほかの所と同じ透け方にする
            base &= ~self.pelvic_add
        base_w = box_blur(base.astype(np.float32), max(1, d // 4))
        alpha = np.maximum(alpha, base_w * 0.95)
        solid = np.maximum(solid, base_w)
        if self.pect is not None:
            # 体の上は不透明に近く、体の外へ出た所（マゴチの大きな胸びれなど）は縦のひれと同じく写真の透け具合
            # 体の上かどうかは、体の写真の色ではなく体の輪郭の上下で（体の暗い斑点を背景と見て、ひれに穴が開くので）
            yy, xx = np.mgrid[0:self.H, 0:self.W]
            xc = np.clip(xx, self.XF, self.XB)
            in_outline = (yy >= self.TOP(xc)) & (yy <= self.BOT(xc)) & (xx >= self.XF) & (xx <= self.XB)
            on_body = self.pect & in_outline
            alpha = np.maximum(alpha, box_blur(on_body.astype(np.float32), 2) * 0.92)
            # pect_solid：体の外の膜の透け具合も、背景との差（膜が背景に近いと透明になる）でなく、ほぼ不透明に（色は胸びれだけの写真）
            a_off = np.maximum(a_bg, 0.9) if self.cfg.get("pect_solid") else a_bg
            alpha = np.maximum(alpha, box_blur((self.pect & ~in_outline).astype(np.float32), 1) * a_off)
            self._pect_on_body = on_body
        bgl = to_lin(self.bg)
        col = (src - bgl * (1 - a_bg[..., None])) / np.maximum(a_bg[..., None], 0.05)
        # 不透明にした所と埋めた穴は、背景を引かずに写真の色のまま（暗い斑点で背景を引くと、色が明るく跳ね上がる）
        solid = np.maximum(solid, box_blur(holes.astype(np.float32), 1))
        col = col * (1 - solid[..., None]) + src * solid[..., None]
        # 明るい灰色の背景（#lightbg）の写真だけ（暗い背景のノドグロでは、膜の色を骨の色へ寄せると膜が赤くまだらになり、尾の付け根のウロコが消えた）
        light_bg = float(np.mean(self.bg)) > 0.35
        if self.cfg.get("fin_no_white") and light_bg:
            # ひれの白っぽい所（クロムツ 2026-11-27 使う人「ヒレの白っぽい場所が多い」）。明るい灰色の背景（#lightbg）の写真で、透けた膜に
            # 背景の灰色が混ざって明るく写り、solid_fins でそのまま不透明に貼っていた。
            # 1. 膜（背景との差が小さい所）：背景の色を引くと、背景より少し明るい膜はもっと白くなる。膜の色は、まわりの骨（背景との差が大きく、
            #    確かな色）の色をしみ出させた色へ、背景に近いほど強く寄せる（暗い背景で撮った写真の膜のように、骨の色の透けた膜になる）
            outb = ~dilate(self.body, 2)
            finpx = np.zeros(self.fish.shape, bool)
            for c in self.median:
                finpx |= c
            # ひれに囲まれた膜の穴（背景の色のまま埋めた所）も入れる（尾びれの真ん中に白い筋として残った。クロムツ）
            finpx |= holes
            finpx &= outb
            # 尾びれの付け根（体の後ろの端から全長の 2.5% まで）は、尾の付け根の銀色のウロコが写っている。そこを確かな色として膜へ広げると、
            # 尾びれの真ん中に白い筋が出た（クロムツ）。付け根の近くは触らず、色を取る所にもしない
            xs_ = np.arange(self.W)[None, :]
            tail_band = (xs_ > self.XB - 0.02 * (self.XB - self.XF)) & (xs_ < self.XB + 0.025 * (self.XB - self.XF))
            finpx &= ~tail_band
            sure = (finpx & (a_bg > 0.8)).astype(np.float32)
            fc = col * sure[..., None]
            fw = sure.copy()
            for rr in (2, 4, 8, 16):
                bc = box_blur(fc, rr); bw = box_blur(fw, rr)
                need = finpx & (fw < 0.5) & (bw > 1e-3)
                fc = np.where(need[..., None], bc / np.maximum(bw, 1e-4)[..., None], fc)
                fw = np.where(need, 1.0, fw)
            ray = box_blur(fc, 3) / np.maximum(box_blur(fw, 3), 1e-4)[..., None]
            t = (1 - np.clip((a_bg - 0.15) / 0.6, 0, 1)) * finpx
            # 尾びれの付け根の帯の外は、帯の端から全長の 3.5% かけてだんだん効かせる（急に効くと、付け根のウロコと骨の色の所の間に
            # まっすぐな縦の境目ができた。体も背景に近い灰色のイシダイ 2026-11-28）
            Lf = self.XB - self.XF
            tail_w = np.where(xs_ > self.XB, ss(self.XB + 0.025 * Lf, self.XB + 0.06 * Lf, xs_.astype(np.float32)), 1.0)
            t = t * tail_w
            # 写真の膜の細かい明暗（筋）は少し残す
            Ls = src @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            Lb = box_blur(Ls, 3)
            detail = np.clip(Ls / np.maximum(Lb, 1e-4), 0.7, 1.3)[..., None]
            col = col * (1 - t[..., None]) + ray * detail * t[..., None]
            # 2. それでも明るく色の薄い所（膜の照り返し）：ひれごとに、明るさを 7 割の所までに抑え、ひれのふつうの色へ寄せる
            lw = np.array([0.2126, 0.7152, 0.0722], np.float32)
            for c in self.median:
                # 尾びれの付け根の帯（上の 1 と同じ）のウロコも抑えない（尾の付け根に暗い縦の帯ができた。イシダイ 2026-11-28）
                cc = (c | (holes & dilate(c, 6))) & outb & ~tail_band
                if cc.sum() < 50:
                    continue
                L = col @ lw
                cap = float(np.percentile(L[cc], 70))
                med = np.median(col[cc], 0)
                over = np.clip((L / max(cap, 1e-4) - 1) * 2, 0, 1) * cc
                k = np.where(L > cap, cap / np.maximum(L, 1e-4), 1.0)[..., None]
                new = col * k * (1 - 0.5 * over[..., None]) + med * 0.5 * over[..., None]
                # 尾びれの付け根の帯の外も、だんだん効かせる（tail_w。イシダイ：帯のすぐ外のウロコの光りが抑えられ、まっすぐな境目になった）
                col = np.where(cc[..., None], col + (new - col) * np.broadcast_to(tail_w, cc.shape)[..., None], col)
        # clean_fin_base：付け根の近くで不透明にした所（ひれと体の間のすき間・くぼみを埋めた所）のうち、写真では背景の所は、
        # 背景の暗い灰色のままにせず、まわりのひれ・体の色で埋める（ノドグロ。背びれの棘とやわらかい所の間や、背びれ・しりびれの後ろの端と
        # 尾の付け根の間に、灰色のかたまりが見えた。使う人「ヒレと体の間の灰色の部分の切り抜き忘れ」。2026-11-26）
        if self.cfg.get("clean_fin_base"):
            # clean_fin_base_max（魚ごと）：埋める所を背景との差がこれより小さい所（本当のすき間）だけに。エンゼルフィッシュ 2026-12-03
            # 使う人「各ヒレと体の接続部分あたりの色が伸びていておかしい」：付け根の透けた膜（0.3〜0.7）まで、まわり（ほとんど体の銀色の
            # ウロコ）をぼかした色で埋め、付け根に沿って色の伸びた帯ができた。膜の所は写真の色のまま（不透明にした所は src）
            bad = (base_w > 0.02) & (a_bg < float(self.cfg.get("clean_fin_base_max", 0.7))) & ~holes
            good = (a_bg > 0.85) & (self.fish | self.body) & ~bad
            if self.cfg.get("fin_no_white") and light_bg:
                # 付け根を埋める色は、ひれの画素だけから（体の銀白色のウロコを拾い、しりびれの付け根に白い筋が出た。クロムツ）。
                # 付け根の帯のうち、写真では体の縁（お腹の白いウロコ）が写っている所も、ひれの色で埋める
                finpx = np.zeros(self.fish.shape, bool)
                for c in self.median:
                    finpx |= c
                bad |= (base_w > 0.02) & dilate(self.body, 3) & ~holes
                good = (a_bg > 0.85) & finpx & ~dilate(self.body, 3) & ~bad
            fc = col * good[..., None]
            fw = good.astype(np.float32)
            for r in (2, 4, 8, 16, 32):
                need = bad & (fw < 0.5)
                if not need.any():
                    break
                bc = box_blur(fc, r); bw = box_blur(fw, r)
                ok = need & (bw > 1e-3)
                fc = np.where(ok[..., None], bc / np.maximum(bw, 1e-4)[..., None], fc)
                fw = np.where(ok, 1.0, fw)
            col = np.where(bad[..., None], fc, col)
        if self.pect is not None:
            pm = box_blur(self._pect_on_body.astype(np.float32), 2)[..., None]
            col = col * (1 - pm) + src * pm            # over the body the photo needs no un-premultiply
        if self.cfg.get("fin_edge_smooth"):
            # 縦のひれ（背びれ・しりびれ・腹びれ・尾びれ）の縁をなめらかに。透明度は写真の 1 画素ずつの背景との差で決まり、骨の先のほつれや
            # 背景に近い色の所で、縁が階段のようにぎざぎざ・ぼろぼろになった（クロムツ 2026-11-27 使う人「ひれがボロボロ」。組み立ての魚は
            # 骨の先の点をつないだ形で切るので縁がなめらかだった）。切り抜く所（透明度 0.5 以上）を 5×5 画素でならし、ならした値を
            # 透明度にする（サイトは透明度 0.5 で切るので、縁が画素の階段でなくなめらかな線になり、3 画素より細いほつれは落ちる）
            finreg = np.zeros(self.fish.shape, bool)
            for c in self.median:
                finreg |= dilate(c, 4)
            finreg &= ~erode(self.body, 2)
            if self.pect is not None:
                finreg &= ~dilate(self.pect, 2)
            m0 = alpha >= 0.5
            # 骨の先の間の小さなすき間（8 画素まで）を閉じて、縁を骨の先をつないだ線にする（組み立ての魚の切り方と同じ考え。尾びれの後ろの縁が
            # 骨の先の並びでのこぎりの歯のようになった）。とげの間の大きなくぼみ（第一背びれ）は閉じない
            # ひれごとに、閉じる幅を選ぶ：大きく（12 画素まで）閉じても増える面積が小さい（ひれの 4% まで）ひれは大きく、増えすぎる
            # （とげの間の深いくぼみがある第一背びれ）ひれは小さく（8 画素まで）閉じる。尾びれの後ろの縁の骨の先のでこぼこ（6 テクセルほど）が、
            # 8 画素までではのこぎり目に残った
            mc = m0.copy()
            for c in self.median:
                reg = dilate(c, 8) & finreg
                own = m0 & reg
                n0 = max(1, int(own.sum()))
                chosen = None
                for rr in (6, 4):
                    add = erode(dilate(own, rr), rr) & reg & ~m0
                    print("fin_edge_smooth", int(np.flatnonzero(c.any(0)).mean()), rr, round(add.sum() / n0, 4))
                    if add.sum() <= 0.04 * n0 or rr == 4:
                        chosen = add
                        break
                mc |= chosen
                if self.cfg.get("solid_fins"):
                    # 透けないひれ（solid_fins）は、ひれの中に囲まれた穴も埋める（黒い膜が暗い背景に近く、膜に穴が開いた。コリドラス 2026-11-28）
                    mc |= enclosed(mc & reg) & reg
            sm = box_blur(mc.astype(np.float32), 2)
            new_in = finreg & (sm >= 0.5) & ~m0
            if new_in.any():
                # ならして・閉じて新しく入った画素の色は、まわりのひれの色（背景の灰色のままにしない）
                inside = (finreg & m0).astype(np.float32)
                fc = col * inside[..., None]
                fw = inside.copy()
                for rr in (2, 4, 8):
                    need = new_in & (fw < 0.5)
                    if not need.any():
                        break
                    cb = box_blur(fc, rr); wb = box_blur(fw, rr)
                    ok = need & (wb > 1e-3)
                    fc = np.where(ok[..., None], cb / np.maximum(wb, 1e-4)[..., None], fc)
                    fw = np.where(ok, 1.0, fw)
                col = np.where(new_in[..., None], fc, col)
            alpha = np.where(finreg, sm * 0.95, alpha)
            if self.cfg.get("fin_edge_cols"):
                # fin_edge_cols（魚ごと。画素）：背びれ・しりびれの外の縁を、列ごとの高さ（体の輪郭から縁まで）を前後この幅でならした線で切り直す。
                # ニホンウナギ 2026-12-03 使う人「上も下もヒレの切り取りが汚い」：長く低いひれは縁がほぼ水平で、5×5 のならしでは画素の段が
                # 長い段々（階段）のまま残った。縁の画素は、ならした線との距離で透明度 0〜1 にする（サイトは 0.5 で切るので画素より細かい線になる）。
                # 尾の先（体の後ろの端から全長の 3%）は触らない（背びれ・尾びれ・しりびれが 1 枚につながる所）
                w = int(self.cfg["fin_edge_cols"])
                xsf = np.arange(self.W, dtype=float)
                tb, bb = self.TOP(xsf), self.BOT(xsf)
                yy = np.arange(self.H, dtype=float)[:, None]
                Lb = self.XB - self.XF
                okc = (xsf > self.XF) & (xsf < self.XB - 0.03 * Lb)
                fa = finreg & (alpha >= 0.5)
                newa = alpha.copy()
                touched = np.zeros(alpha.shape, bool)
                for up in (True, False):
                    reg = fa & ((yy < tb[None, :]) if up else (yy > bb[None, :]))
                    has = reg.any(0) & okc
                    if has.sum() < 2 * w:
                        continue
                    edge = np.where(has, np.argmax(reg, 0) if up else self.H - 1 - np.argmax(reg[::-1], 0), 0).astype(float)
                    h = np.where(has, (tb - edge) if up else (edge - bb), 0.0)
                    ker = np.ones(w)
                    num = np.convolve(h * has, ker, "same"); den = np.convolve(has.astype(float), ker, "same")
                    hs = np.where(has, num / np.maximum(den, 1e-6), 0.0)
                    e2 = (tb - hs) if up else (bb + hs)
                    dist = ((yy - e2[None, :]) if up else (e2[None, :] - yy))   # 縁の内側が正
                    # 体の側へ 3 画素重ねる（付け根の線が画素の段になって、体との間にすき間が見えないように）
                    side = ((yy < tb[None, :] + 3) if up else (yy > bb[None, :] - 3)) & has[None, :]
                    edge_a = np.clip(0.5 + dist, 0.0, 1.0) * 0.95
                    a2 = np.where(dist >= 0.5, np.maximum(alpha, 0.6), edge_a)
                    newa = np.where(side, a2, newa)
                    touched |= side
                gained = touched & (newa >= 0.5) & ~(alpha >= 0.5)
                if gained.any():
                    # 新しくひれに入った画素の色は、まわりのひれの色
                    inside = (finreg & (alpha >= 0.5)).astype(np.float32)
                    fc = col * inside[..., None]
                    fw = inside.copy()
                    for rr in (2, 4, 8):
                        need = gained & (fw < 0.5)
                        if not need.any():
                            break
                        cb = box_blur(fc, rr); wb = box_blur(fw, rr)
                        ok = need & (wb > 1e-3)
                        fc = np.where(ok[..., None], cb / np.maximum(wb, 1e-4)[..., None], fc)
                        fw = np.where(ok, 1.0, fw)
                    col = np.where(gained[..., None], fc, col)
                    self.median = [c | (gained & dilate(c, 6)) for c in self.median]
                print("fin_edge_cols", w, int(gained.sum()), int((touched & (alpha >= 0.5) & (newa < 0.5)).sum()))
                alpha = newa
            # 透明度で埋めた穴（膜の白っぽい所。背景の色に近く、ひれの形から抜けていた）も、ひれの形に入れる。ひれの板は形の画素が無い
            # ます目を作らないので、テクスチャを埋めても板に本物の穴が開いていた（クロムツの第一背びれ）
            aa = alpha >= 0.5
            self.median = [c | (aa & erode(dilate(c, 6), 6)) for c in self.median]
            if self.cfg.get("solid_fins"):
                # 透けないひれ（solid_fins）は、ひれの形の中に囲まれた穴も形に入れる（形の穴は板の穴になり、透明度では埋まらない。コリドラス 2026-11-28）
                self.median = [c | enclosed(c) for c in self.median]
            if self.cfg.get("fin_border"):
                # fin_border：透明度で足した所にも、画像の端の背景のむらが入る（上の fin_border と同じ）
                b = int(self.cfg["fin_border"])
                inner = np.zeros(self.fish.shape, bool); inner[b:-b, b:-b] = True
                self.median = [c & inner for c in self.median]
        if rim is not None:
            # （透明度はならす前に 0 にした。ここでまた 0 にすると、ならした縁が画素の階段になった）
            # 削った帯の色は、ひれの内側の色をしみ出させた色（テクスチャの補間で縁に白が混ざらない）
            rim = rim | self._recol
            ins_r = (np.any(np.stack(self.median), 0) & ~rim).astype(np.float32)
            fc = col * ins_r[..., None]
            fw = ins_r.copy()
            for rr in (2, 4, 8, 16):
                cb = box_blur(fc, rr); wb = box_blur(fw, rr)
                ok = rim & (fw < 0.5) & (wb > 1e-3)
                fc = np.where(ok[..., None], cb / np.maximum(wb, 1e-4)[..., None], fc)
                fw = np.where(ok, 1.0, fw)
            col = np.where(rim[..., None], fc, col)
        if self.cfg.get("fin_src_col"):
            # fin_src_col（魚ごと。solid_fins の魚）：縦のひれの色を、背景を引かずに画像の色のまま（不透明に貼るひれなので）。エンゼルフィッシュ
            # 2026-12-03 使う人「各ヒレと体の接続部分あたりの色が伸びていておかしい」：付け根を横切る黒い帯が暗い背景に近く、背景を引く計算で
            # さびた色の点になり、付け根を埋める直し（clean_fin_base）がそこをまわりの体の銀色をぼかした色で塗って、付け根に沿って色の伸びた帯ができた
            fany = np.zeros(self.fish.shape, bool)
            for c in self.median:
                fany |= dilate(c, 3)
            if self.pect is not None:
                fany &= ~dilate(self.pect, 2)
            col = np.where(fany[..., None], src, col)
        if self.cfg.get("plate_bleed"):
            # plate_bleed（魚ごと）: 輪郭の外側へ体の色をしみ出させる（色だけ。透明度は変えない）。
            # fix2 2026-12-12 にアオブダイの「尾の後ろの黒い板」対策として試したが、その板は plate を
            # 読んでおらず無変化だったため、現在は使用種なし（板の発生源は体の後端生成側で未特定）
            r = int(self.cfg["plate_bleed"])
            inside = (alpha >= 0.5).astype(np.float32)
            fc = col * inside[..., None]
            fw = inside.copy()
            zone = dilate(alpha >= 0.5, r) & (alpha < 0.5)
            for rr in (2, 4, 8, 16, 32):
                need = zone & (fw < 0.5)
                if not need.any():
                    break
                cb = box_blur(fc, rr); wb = box_blur(fw, rr)
                ok = need & (wb > 1e-3)
                fc = np.where(ok[..., None], cb / np.maximum(wb, 1e-4)[..., None], fc)
                fw = np.where(ok, 1.0, fw)
            col = np.where(zone[..., None], fc, col)
        self.plate = np.concatenate([np.clip(col, 0, 1), alpha[..., None]], -1).astype(np.float32)
        # 胸びれだけの画像を貼る前の板。胸びれ以外のひれはこちらを読む（pelvic_reach で胸びれの下へ伸ばした腹びれの上の所に、
        # 貼った胸びれの絵（オレンジの筋）が出た。アイナメ 2026-12-02 使う人「腹びれの上の方に体の色が混じってる」）
        self.plate_nopect = self.plate.copy()
        if self.pect is not None and self.cfg.get("pect_img"):
            # "auto"：refs/fish/<id>_pect.png（scripts/fishgen/pect_guide.py → scripts/crafted/gen_pect.sh で作る）。無ければ横の写真の胸びれのまま
            pi = self.sid + "_pect.png" if self.cfg["pect_img"] == "auto" else self.cfg["pect_img"]
            if os.path.exists(REF + pi):
                self.paste_pect(REF + pi)
            else:
                print("WARNING pect_img: refs/fish/" + pi + " が無い（胸びれは横の写真のまま。ウロコが写る）")


    def fill_eyes(self):
        """eye_fill：体の絵の目の所（目玉の下に隠れる円）を、写真の虹彩の色で塗る（組み立ての魚のチェックリストの 6「目に瞳が 2 つ見えない」）。
        目玉を大きく回すと、そばに体の絵の目の縁が三日月形にのぞいた（ノドグロ。使う人「体の方の目のテクスチャが見えちゃう」。2026-11-26）。
        色は、その点と同じ向きの、写真の虹彩の輪（目の円の半径の 0.8 倍）の色（虹彩の模様が外へ続いて見える）。円の外 1.06 倍までなだらかに元の色へ"""
        src = to_lin(self.src)
        for ex, ey, r in self.eyes:
            x0, x1 = int(max(0, ex - 1.1 * r)), int(min(self.W - 1, ex + 1.1 * r))
            y0, y1 = int(max(0, ey - 1.1 * r)), int(min(self.H - 1, ey + 1.1 * r))
            yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1].astype(np.float64)
            dx, dy = xx - ex, yy - ey
            dd = np.maximum(np.hypot(dx, dy), 1e-6)
            d = dd / r
            c = bilinear(src, ex + dx / dd * 0.8 * r, ey + dy / dd * 0.8 * r)
            k = (1.0 - ss(1.0, 1.06, d)).astype(np.float32)[..., None]
            sk = self.skin[y0:y1 + 1, x0:x1 + 1]
            self.skin[y0:y1 + 1, x0:x1 + 1] = sk * (1 - k) + c * k

    def paste_pect(self, path):
        """胸びれの色を、胸びれだけを黒い背景で撮った写真（SPECIES の pect_img）から取る（形と透け具合は今のまま）。
        横の写真の胸びれは膜が透けていて、下の体のウロコごと切り抜かれる（ノドグロ。使う人「ウロコとかも映ってる」。2026-11-26）。
        どちらの胸びれも「付け根の真ん中 → いちばん遠い先」の向きを軸に、軸に沿った位置 r（0〜1）と、その位置の幅の中の割合 s で対応させる
        （付け根の辺どうし・上の縁どうし・下の縁どうしが重なる）"""
        img = bpy.data.images.load(path, check_existing=False)
        w, h = img.size
        a = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1].copy()
        bpy.data.images.remove(img)
        rgb = a[..., :3]
        border = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
        pbg = np.median(border, 0)
        if pbg.max() > 0.2:
            # 明るい灰色の背景で撮った胸びれ（gen_pect.sh の PECT_BG=light。暗いひれ）：背景の色との違いで切り抜く。明るさで切ると、
            # 絵全体が胸びれになり、胸びれが小さく貼られてまわりが背景の灰色になった（クロムツ 2026-11-27）
            sm = components(box_blur(ss(0.04, 0.10, np.linalg.norm(rgb - pbg, axis=-1)), 2) > 0.5)[0]
        else:
            sm = components(box_blur(ss(0.03, 0.10, rgb.max(-1)), 2) > 0.5)[0]
        if self.cfg.get("pect_img_solid"):
            # pect_img_solid（魚ごと。グローライトテトラ 2026-12-03）：胸びれだけの画像の透明な膜が明るい灰色の背景とほぼ同じで、
            # 骨の筋だけが胸びれに入り、膜の所は近くの筋の色をしみ出させて読んだ（サイトで骨の筋が波打ち、横に流れた縞）。
            # 行ごと・列ごとに端から端までを埋めた形の重なりを胸びれに（膜はそこに写っている色のまま）
            rows = np.zeros_like(sm); cols = np.zeros_like(sm)
            for y in np.nonzero(sm.any(1))[0]:
                xx = np.nonzero(sm[y])[0]; rows[y, xx.min():xx.max() + 1] = True
            for x in np.nonzero(sm.any(0))[0]:
                yy = np.nonzero(sm[:, x])[0]; cols[yy.min():yy.max() + 1, x] = True
            sm = rows & cols

        def frame(mask, base_mid, K=9):
            ys, xs = np.nonzero(mask)
            P = np.stack([xs, ys], -1).astype(np.float64)
            d = P - base_mid
            tip = P[np.argmax((d * d).sum(-1))]
            u = (tip - base_mid) / np.linalg.norm(tip - base_mid)
            n = np.array([-u[1], u[0]])
            L = float(np.linalg.norm(tip - base_mid))
            r = (d @ u) / L
            t = d @ n
            B = 256
            bi = np.clip((r * B).astype(int), 0, B - 1)
            lo = np.full(B, np.inf); hi = np.full(B, -np.inf)
            np.minimum.at(lo, bi, t); np.maximum.at(hi, bi, t)
            ok = np.isfinite(lo)
            idx = np.arange(B)
            lo = np.interp(idx, idx[ok], lo[ok]); hi = np.interp(idx, idx[ok], hi[ok])
            k = np.ones(K) / K
            lo = np.convolve(np.pad(lo, K // 2, mode="edge"), k, "valid"); hi = np.convolve(np.pad(hi, K // 2, mode="edge"), k, "valid")
            return base_mid, u, n, L, lo, hi

        # 付け根の真ん中：横の写真は Codex に聞いた付け根の線、胸びれだけの写真はいちばん前（付け根の側）の 4% の所
        if self.pect_base:
            db = np.mean(np.array(self.pect_base, np.float64), 0)
        else:
            ys, xs = np.nonzero(self.pect)
            db = np.array([xs.min(), ys[xs < xs.min() + 0.04 * (xs.max() - xs.min())].mean()], np.float64)
        ys, xs = np.nonzero(sm)
        sb = np.array([xs.min(), ys[xs < xs.min() + 0.04 * (xs.max() - xs.min())].mean()], np.float64)
        if (self.cfg.get("pect_own") or {}).get("src_base"):
            sb = np.array(self.cfg["pect_own"]["src_base"], np.float64)     # 形と同じ付け根（_pect_own の src_base）
        D = frame(self.pect, db)
        # pect_img_solid：透明な膜の縁が背景に近く、胸びれだけの画像の幅（上下の縁）が位置ごとにがたつき、骨の筋がジグザグに折れた。強くならす
        S = frame(sm, sb, 33 if self.cfg.get("pect_img_solid") else 9)
        # 横の写真の胸びれ（縁の 3 画素外まで）の画素ごとに、胸びれだけの写真の色を取る
        tgt = dilate(self.pect, 3)
        ys, xs = np.nonzero(tgt)
        d = np.stack([xs, ys], -1).astype(np.float64) - D[0]
        r = np.clip((d @ D[1]) / D[3], 0.0, 0.995)
        t = d @ D[2]
        bi = np.clip((r * 256).astype(int), 0, 255)
        sfrac = np.clip((t - D[4][bi]) / np.maximum(D[5][bi] - D[4][bi], 1.0), 0.03, 0.97)
        ts = S[4][bi] + sfrac * (S[5][bi] - S[4][bi])
        q = S[0] + np.outer(np.maximum(r, 0.01) * S[3], S[1]) + np.outer(ts, S[2])
        # pect_own（ミノカサゴ 2026-12-03）：暗い背景の胸びれだけの画像でも、骨の先の細くとがった所で黒い背景を読み、体の上に短い黒い線が出た。
        # 明るい背景と同じく、胸びれの外を近くの胸びれの色で埋めてから読む
        if pbg.max() > 0.2 or self.cfg.get("pect_own"):
            # 明るい背景の胸びれの写真：付け根がとがっていて、付け根のすぐ外（r が 0 の近く）を読むと背景の灰色を拾い、胸びれの付け根に
            # 明るい灰色のかけらが見えた（クロムツ 2026-11-27）。胸びれの画素だけの重み付きで読む（背景の色を混ぜない）
            # 胸びれの外は、近くの胸びれの色をしみ出させた絵にしてから読む（体の色を埋めるのと同じ、重み付きのぼかしの重ね）
            core = erode(sm, 2)
            filled = to_lin(rgb) * core[..., None]
            w = core.astype(np.float32)
            for rr in (2, 4, 8, 16, 32, 64):
                fb = box_blur(filled, rr); wb = box_blur(w, rr)
                need = w < 0.5
                filled = np.where(need[..., None], fb / np.maximum(wb, 1e-4)[..., None], filled)
                w = np.where(need, (wb > 1e-3).astype(np.float32), w)
            c = bilinear(filled.astype(np.float32), q[:, 0], q[:, 1])
        else:
            c = bilinear(to_lin(rgb), q[:, 0], q[:, 1])
        if self.cfg.get("pect_root_side"):
            # 付け根の肉（胸びれの長さの 15% まで）は、横の写真の付け根の色へなだらかに。胸びれだけの写真は付け根の肉を白っぽく描くことがあり、
            # 胸びれの付け根に明るい灰色の四角いかけらが見えた（クロムツ 2026-11-27。ノドグロは付け根が赤く、体の色に溶けて見えなかった）
            wr = ss(0.03, 0.15, r)[:, None]
            if self.cfg.get("fin_no_white") and pbg.max() > 0.2:
                # 付け根の肉は、横の写真の付け根（白っぽいベージュ）でなく、胸びれだけの写真の付け根から少し先（長さの 20%）の色へ（クロムツ）
                q2 = S[0] + np.outer(np.maximum(r, 0.2) * S[3], S[1]) + np.outer(ts, S[2])
                c2 = bilinear(filled.astype(np.float32), q2[:, 0], q2[:, 1]) if pbg.max() > 0.2 else bilinear(to_lin(rgb), q2[:, 0], q2[:, 1])
                c = c2 * (1 - wr) + c * wr
            else:
                c = to_lin(self.src)[ys, xs] * (1 - wr) + c * wr
        self.plate[ys, xs, :3] = np.clip(c, 0, 1)


# ---------------- geometry ----------------

def set_attr(me, name, values):
    at = me.attributes.get(name) or me.attributes.new(name, "FLOAT_VECTOR", "POINT")
    at.data.foreach_set("vector", np.ascontiguousarray(values, np.float32).ravel())


def mesh_from(name, verts, faces, uvs):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    uvl = me.uv_layers.new(name="UVMap")
    flat = np.array([c for f in uvs for c in f], np.float32)
    uvl.data.foreach_set("uv", flat.ravel())
    for p in me.polygons:
        p.use_smooth = True
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def body_v(vm):
    return BODY_V0 + (1.0 - BODY_V0) * vm


def _tri_k(F, key):
    """tri_k（魚ごと。dict。DD-4 2026-12-13）：三角形数の上限（hi 6000・lo 900）に収めるため、この魚だけ
    ロフトとひれの解像度を落とす。値は LOD ごとの (hi, lo) タプルでも単独の数でもよい。
      st     体のステーション数の倍率（LOD_PARAMS[0] に掛ける）
      ring   体の輪の点数の倍率（LOD_PARAMS[1] に掛ける）
      subdiv 輪郭への細分で増やしてよいステーション数の上限（絶対数。細分の優先は中点のずれの大きい区間）
      fin    ひれのます目の倍率（LOD_PARAMS[2] 由来の cell に掛ける。大きいほど粗い）"""
    tk = F.cfg.get("tri_k") or {}
    if key not in tk:
        return None
    v = tk[key]
    if isinstance(v, (tuple, list)):
        return v[min(LOD_LEVEL, len(v) - 1)]
    return v


def build_body(F, n_st=None, n_ring=None):
    if n_st is None and _tri_k(F, "st") is not None:
        n_st = max(8, int(round(LOD_PARAMS[0] * float(_tri_k(F, "st")))))
    if n_ring is None and _tri_k(F, "ring") is not None:
        n_ring = max(8, int(round(LOD_PARAMS[1] * float(_tri_k(F, "ring")))))
    n_st = n_st or LOD_PARAMS[0]
    n_ring = n_ring or LOD_PARAMS[1]
    u = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n_st))          # denser at both ends
    lb = float(F.cfg.get("long_body", 0))
    if lb:
        # long_body（魚ごと。ウナギの仲間 2026-11-29）：細長い体は体に波が 1.5 個ほど乗るので、輪を体長に沿って lb 倍に増やし、
        # 真ん中も同じ間隔に（両端だけ詰めると、真ん中でうねりが折れ線になった）。輪の周りの点は体が細いので 0.7 倍
        n_st = int(round(n_st * lb))
        n_ring = max(10, int(round(n_ring * 0.7)) // 2 * 2)
        lin = np.linspace(0, 1, n_st)
        u = 0.75 * lin + 0.25 * (0.5 - 0.5 * np.cos(np.pi * lin))
    xs = F.XF + 0.5 + (F.XB - F.XF - 1.0) * u
    # 輪郭（TOP/BOT）が急に段差になる所（尾柄で尾を切った後の叉の付け根など）では、ステーション間の弦が輪郭から離れて
    # 体と尾びれの間に三角形のない穴が開いた（キンギョハナダイ・モンツキハギ・サザナミハギ 2026-12-13）。
    # 中点での弦のずれが大きい区間だけを再帰的に細分して輪郭へ寄せる（滑らかな所はステーション数を増やさない）
    tol = max(2.5, 0.0045 * (F.XB - F.XF))
    cap = 300
    if _tri_k(F, "subdiv") is not None:
        cap = min(cap, int(_tri_k(F, "subdiv")))
    for _ in range(9):
        if len(xs) >= cap:
            break
        tops = F.TOP(xs.astype(float)); bots = F.BOT(xs.astype(float))
        mid = 0.5 * (xs[:-1] + xs[1:])
        dev = np.maximum(np.abs(F.TOP(mid) - 0.5 * (tops[:-1] + tops[1:])),
                         np.abs(F.BOT(mid) - 0.5 * (bots[:-1] + bots[1:])))
        # 細分は体の後ろ半分だけ（頭の丸みは元のコサイン間隔で足りる。頂点数と容量の増加を尾の段差の所に絞る）
        bad = np.flatnonzero((dev > tol) & (mid > F.XF + 0.45 * (F.XB - F.XF)))
        if not len(bad):
            break
        if len(bad) > cap - len(xs):
            # tri_k の subdiv で上限が付いた魚：上限の残りに収まる分だけ、ずれの大きい区間から細分する
            bad = bad[np.argsort(-dev[bad])[:cap - len(xs)]]
        xs = np.sort(np.concatenate([xs, mid[bad]]))
    n_st = len(xs)   # 面のループと後ろのふたの位置は、細分後のステーション数で数える
    ts = 2 * np.pi * np.arange(n_ring) / n_ring
    XX, TT = np.meshgrid(xs, ts, indexing="ij")
    yp, side = F.section(XX, TT)
    X, Z = F.to_m(XX, yp)
    verts = np.stack([X, side * F.S, Z], -1).reshape(-1, 3)
    yf = (F.TOP(xs[0]) + F.BOT(xs[0])) / 2
    yb = (F.TOP(xs[-1]) + F.BOT(xs[-1])) / 2
    Xf, Zf = F.to_m(xs[0] - 1.0, yf)
    Xb, Zb = F.to_m(xs[-1] + 1.0, yb)
    verts = np.vstack([verts, [[Xf, 0, Zf], [Xb, 0, Zb]]])
    i_f, i_b = len(verts) - 2, len(verts) - 1
    uo = (xs - F.XF) / (F.XB - F.XF)
    faces, uvs = [], []
    vm = lambda k: 2.0 * min(k / n_ring, 1 - k / n_ring)
    for i in range(n_st - 1):
        for k in range(n_ring):
            k2 = (k + 1) % n_ring
            a, b = i * n_ring + k, i * n_ring + k2
            faces.append((a, b, (i + 1) * n_ring + k2, (i + 1) * n_ring + k))
            v0, v1 = body_v(vm(k)), body_v(vm(k + 1))
            uvs.append(((uo[i], v0), (uo[i], v1), (uo[i + 1], v1), (uo[i + 1], v0)))
    o = (n_st - 1) * n_ring
    for k in range(n_ring):
        k2 = (k + 1) % n_ring
        v0, v1, vc = body_v(vm(k)), body_v(vm(k + 1)), body_v(0.5)
        faces.append((i_f, k2, k)); uvs.append(((0, vc), (uo[0], v1), (uo[0], v0)))
        # crafted_tail：体は幅 0 で尾びれの板へ入るので、後ろのふたは作らない（面積のない細い三角形が、面の向きをそろえた所で
        # 1 本の白い縦線に光った）
        if not F.cfg.get("crafted_tail"):
            faces.append((i_b, o + k, o + k2)); uvs.append(((1, vc), (uo[-1], v0), (uo[-1], v1)))
    ob = mesh_from(F.sid + "_body", verts, faces, uvs)
    n = len(verts)
    if F.cfg.get("crafted_tail"):
        # 尾の付け根の面の向きを、尾びれの膜の向き（真横）へなだらかにそろえる（組み立ての魚 crafted.ts と同じ：全長 0.72 → 体の後ろの端）。
        # 体は付け根で幅 0 へすぼまるので面が後ろを向き、尾びれの膜と光の当たり方が変わって、つなぎ目が明るさの段になる
        me = ob.data
        nrm = np.array([v.normal[:] for v in me.vertices], np.float64)
        u_v = np.concatenate([np.repeat(uo, n_ring), [0.0, 1.0]])
        kk = ss(0.85, 1.0, u_v)
        nrm[:, 0] *= 1 - kk
        nrm[:, 2] *= 1 - 0.6 * kk
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
        me.normals_split_custom_set_from_vertices([tuple(v) for v in nrm])
    set_attr(ob.data, "_FIN", np.zeros((n, 3)))
    set_attr(ob.data, "_PIV", np.zeros((n, 3)))
    return ob


def body_uv_of(F, xp, yp):
    u = (xp - F.XF) / (F.XB - F.XF)
    top, bot = F.TOP(xp), F.BOT(xp)
    t = np.arccos(np.clip(2 * (yp - bot) / (top - bot) - 1, -1, 1))
    return u, body_v(t / np.pi)


def build_eyes(F):
    out = []
    for (ex, ey, r) in F.eyes:
        X, Z = F.to_m(ex, ey)
        R = r * F.S
        ys = float(F.surface_y(ex, ey))
        bm = bmesh.new()
        dome = F.cfg.get("eye_dome")
        # 平たい魚（flat）：目は目のある側だけ（裏の目の無い側には目玉を作らない。2026-11-29 使う人「裏側の模様が同じっておかしいでしょ明らかに」）
        # （Blender の +Y は glb の −Z になる。写真をそのままの向き（頭が左）で見る面は glb の −Z（+X が頭、−Z から見ると頭が左）なので、
        # 目のある側は side +1。はじめ side −1（glb の +Z）にして、表が写真の左右反転になり、ヒラメが右に目のある形になっていた。
        # 2026-11-29 使う人「ヒラメ系の裏表が逆だよギャラリーのデフォルトの角度が」）
        for side in ((1,) if F.flat else (1, -1)):
            # eye_seg（魚ごと。チンアナゴ 2026-11-29）：目玉の分け方を細かく（12×8 の粗い目玉は、平たいドームの面が頭の曲がった表面の弦になり、
            # 斜め前から目玉の前の側が頭の皮に隠れた）。遠い版（LOD）はそのまま
            es = F.cfg.get("eye_seg") if LOD_LEVEL == 0 else None
            g = bmesh.ops.create_uvsphere(bm, u_segments=es[0] if es else LOD_PARAMS[3], v_segments=es[1] if es else LOD_PARAMS[4], radius=1.0)
            for v in g["verts"]:
                lx, ly, lz = v.co
                if dome:
                    # eye_dome（組み立ての魚 crafted.ts の buildEye と同じ）：縁は頭の表面のすぐ内側（全長の 0.06%）に沿い、真ん中は半径の dome 倍
                    # 外へふくらむ。裏の半分は頭の中へ。前は横だけ半分につぶした平たい円盤で、斜め・後ろから円盤の側面が黒く見え、目を回すと
                    # 円盤の縁が動いて体の絵の目がのぞいた（ノドグロ。使う人「眼が球じゃないのが問題なんじゃない？」。2026-11-26）
                    px, py = ex - lx * R / F.S, ey - lz * R / F.S
                    # 2026-12-22 円柱化の修正（サンプル12種で確認）：目の円盤が体の輪郭の外（頭の上下の縁より外）へ
                    # はみ出すと、surface_y が 0 になって縁の頂点が頭の真ん中の面（横位置 0）まで落ち、しかも高さは
                    # はみ出したままなので、目の絵を貼った細い板が頭の上に立ち、左右の目が 1 本の円柱のようにつながって
                    # 見えた。サンプル点を輪郭の内側へ寄せ、頂点の位置（前後・上下）も寄せた点から決めることで、
                    # 縁は頭の縁の線の上に乗り、はみ出し分は頭の表面に沿って潰れる。円盤が輪郭の内側に収まる魚は無変更
                    px = float(np.clip(px, F.XF, F.XB))
                    tp, bt = float(F.TOP(px)), float(F.BOT(px))
                    over = max(tp + 1.0 - py, py - (bt - 1.0), 0.0)
                    py = float(np.clip(py, tp + 1.0, bt - 1.0))
                    if over > 0.0:
                        # 縁の線（横位置 0 の 1 点）へ寄せるだけだと、帯が頭の稜線の上に残って左右がつながって見えた。
                        # はみ出し量だけ輪郭の内側へ押し込み、帯が頭の斜面の上に乗るようにする（上限は半径の 3 割）
                        push = min(over, 0.3 * r)
                        py += push if py - tp < bt - py else -push
                    surf = float(F.surface_y(px, py))
                    lat = surf - 0.0006 * F.cfg["length"] + (dome * R * ly if ly >= 0 else 0.3 * R * ly)
                    if ly < 0:
                        # 裏の半分は、反対側の表面（−surf）より外へ出さない（縁では surf≈0 なので真ん中を越えなくなる）
                        lat = max(lat, -surf + 0.0006 * F.cfg["length"])
                    cap = F.cfg.get("eye_cap")
                    if cap and ly >= 0:
                        # eye_cap（魚ごと。チンアナゴ 2026-11-29）：目玉の表は、頭の表面に沿わせず、目の中心の接平面からふくらむ球の一部に
                        # （縁だけ皮に付け、縁から ly = cap までで移る）。頭が細く丸い魚では、表面に沿わせた目玉が頭の丸みと一緒に曲がり、
                        # 斜め前・上から見ると目玉の前と上の側が横向きになって見えなくなり、縦の線で切れて見えた。Codex に描かせた本物の目は、
                        # 頭の丸みから外へ出た丸い目玉で、まわりの皮がくぼみになって受けている
                        # 表は半径 1.4R の球（目の中心で頭の表面から dome × R 出る）。平らな接平面からふくらませると、頭が丸く逃げる上と前で
                        # 目玉の横の壁が高くなり、正面・上から箱のように出っぱった
                        Rs = 1.4 * R
                        rho = R * min(1.0, float(np.hypot(lx, lz)))
                        base = surf - 0.0006 * F.cfg["length"]
                        top_ = ys + dome * R - (Rs - np.sqrt(Rs * Rs - rho * rho))
                        k = ss(0.0, float(cap), ly)
                        lat = base + max(top_ - base, 0.0) * k
                    vx, vz = F.to_m(px, py)
                    v.co = (float(vx), side * lat, float(vz))
                else:
                    v.co = (X + lx * R, side * (ys - 0.25 * R + ly * R * 0.5), Z + lz * R)
        me = bpy.data.meshes.new(F.sid + "_eye"); bm.to_mesh(me); bm.free()
        co = np.array([v.co[:] for v in me.vertices])
        xp = ex - (co[:, 0] - X) / F.S * 0.9
        yp = ey - (co[:, 2] - Z) / F.S * 0.9
        u, v = body_uv_of(F, xp, yp)
        loops = np.zeros(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", loops)
        uvl = me.uv_layers.new(name="UVMap")
        uvl.data.foreach_set("uv", np.stack([u[loops], v[loops]], -1).ravel())
        # eye_fill：体の絵の目の所は虹彩の模様で塗るので、目玉は体の絵を読まず、写真の目をそのまま入れた自分のます目を読む（make で UV を付け直す。
        # 前は目玉も塗った所を読み、glb だけで見ると金属の円盤になった。サイトは目玉を頭の写真で描くので見えていなかった）
        F.eye_loops = getattr(F, "eye_loops", []) + [(me, xp[loops], yp[loops])]
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new(F.sid + "_eye", me)
        bpy.context.scene.collection.objects.link(ob)
        n = len(co)
        fin = np.tile([6.0, 1.0, 0.0], (n, 1))
        if F.cfg.get("eye_back_hide"):
            # eye_back_hide（2026-11-29 ボラ）：頭の中へ入った目玉の裏の半分に印（_FIN の 3 つ目 = 1）。サイト（photo-fish.ts）はそこを描かない。
            # 目が口の近くにあり頭の細い魚で、口を開くと、頭の中ごしに向こう側の目玉の裏が、口の中に下がる銀色のしずくに見えた
            # （外からは頭の皮に隠れて見えない所。えらを開いたときも同じ）
            # 裏の半分は、頭の表面のすぐ内側（縁）より、さらに頭の中へ入った頂点（並び順に頼らず、できた形から決める）
            px, py = ex - (co[:, 0] - X) / F.S, ey - (co[:, 2] - Z) / F.S
            surf = np.array([float(F.surface_y(np.clip(a, F.XF, F.XB), b)) for a, b in zip(px, py)])
            # 目玉全体は 0.5（印のある魚。サイトは内向きの面も描かない）、裏の半分は 1
            fin[:, 2] = 0.5
            fin[np.abs(co[:, 1]) < surf - 0.0006 * F.cfg["length"] - 0.02 * R, 2] = 1.0
        set_attr(me, "_FIN", fin)
        set_attr(me, "_PIV", np.zeros((n, 3)))
        out.append(ob)
    return out


def sheet(F, mask, name, cell, place, rows=2):
    """Grid over the mask's bbox, cells without fin pixels removed. place(xp, yp) -> (X, Y, Z) metres.
    rows: the fewest rows (a long low fin needs several, or it cannot fold ray by ray)"""
    ys, xs = np.nonzero(mask)
    x0, x1, y0, y1 = xs.min() - 2, xs.max() + 2, ys.min() - 2, ys.max() + 2
    nx = int(np.clip(round((x1 - x0) / cell), 2, 40)); ny = int(np.clip(round((y1 - y0) / cell), rows, 24))
    gx = np.linspace(x0, x1, nx + 1); gy = np.linspace(y0, y1, ny + 1)
    cov = dilate(mask, 3)
    keep = np.zeros((ny, nx), bool)
    for j in range(ny):
        for i in range(nx):
            keep[j, i] = cov[int(gy[j]):int(gy[j + 1]) + 1, int(gx[i]):int(gx[i + 1]) + 1].any()
    used = {}
    verts, faces, pix = [], [], []

    def vid(i, j):
        if (i, j) not in used:
            used[(i, j)] = len(verts)
            verts.append(place(gx[i], gy[j])); pix.append((gx[i], gy[j]))
        return used[(i, j)]
    for j in range(ny):
        for i in range(nx):
            if keep[j, i]:
                faces.append((vid(i, j), vid(i, j + 1), vid(i + 1, j + 1), vid(i + 1, j)))
    return np.array(verts), faces, np.array(pix), (x0, y0, x1, y1)


def build_wings(F, cell, pelvic_root):
    """wings（魚ごと。トビウオ 2026-12-02 使う人「胸鰭を別にcodexに作らせて装着して。上から見るとこう。胸鰭も羽みたいに広がるけど、
    腹びれも実は2つに分かれていて羽のように広がる。腹鰭の位置はいまのところでいい」）：
    胸びれと腹びれを、横の写真の板（体の横に立つ 1 枚・お腹の下の真ん中の 1 枚）でなく、左右に広げた羽にする。
    形と絵は Codex に描かせた真上から見た画像（refs/fish/<id>_top.png と、ひれを消した <id>_top_nofins.png。scripts/crafted/gen_top.sh）の、
    体の横へ張り出したひれ（2 つの画像の差）から取る。片側（大きい方）を左右に使う。前の大きな部品が胸びれ、後ろが腹びれ。
    大きさは真上の画像の体の長さを横の写真の体の長さに合わせて写す。付け根は、胸びれは横の写真の胸びれの付け根、
    腹びれは横の写真の腹びれ（縦のひれの部品から外した物）の付け根。羽は付け根から外へ、上へ dihedral（rad）だけ上がる。
    部位 5（シェーダーの腹びれの動き：体の前後の軸のまわりに上下へ開き閉じ）。重み weight で動く量を小さく"""
    cfg = F.cfg["wings"]
    top = load_rgb(REF + F.sid + "_top.png")
    nof = align(top, load_rgb(REF + F.sid + "_top_nofins.png"))
    border = np.concatenate([top[:12].reshape(-1, 3), top[-12:].reshape(-1, 3), top[:, :12].reshape(-1, 3), top[:, -12:].reshape(-1, 3)])
    bg = np.median(border, 0)

    def mask(img):
        diff = np.linalg.norm(img - bg, axis=-1)
        return box_blur(ss(0.05, 0.12, diff), 2) > 0.5
    fish_t = components(mask(top))[0]
    body_t = components(mask(nof))[0]
    # 体の縁に残る細い帯で前後のひれがつながらないよう、体から少し離して分ける（離した分は付け根で体の幅に足す）
    fins_t = fish_t & ~dilate(body_t, 8)
    by, bx = np.nonzero(body_t)
    mid_v = float(np.median(by))
    tx0, tx1 = bx.min(), bx.max()
    # 真上の画像の 1 画素 = 横の写真の何画素（体の長さ：口先から尾の付け根まで）
    s = (F.XB - F.XF) / max(1, tx1 - tx0)
    lat = []
    for c in components(fins_t):
        ys, xs = np.nonzero(c)
        if c.sum() < 0.002 * fins_t.size:
            continue
        # 体の横へ張り出した部品（真ん中の線から体の幅より外まで出る）。尾びれ・背びれは真ん中の線に沿う
        half = 0.5 * body_t[:, int(np.median(xs))].sum()
        if np.abs(ys - mid_v).max() < 2.0 * half:
            continue
        if np.mean(xs) > tx1:
            continue   # 尾びれ
        lat.append(dict(m=c, up=float(np.mean(ys)) < mid_v, x=float(np.mean(xs)), n=int(c.sum())))
    # 胸びれと腹びれが分かれている側（部品が多い側。同じなら胸びれの大きい側）
    sides = {u: sorted([d for d in lat if d["up"] == u], key=lambda d: d["x"]) for u in (True, False)}
    mine = max(sides.values(), key=lambda L: (min(len(L), 2), L[0]["n"] if L else 0))
    print("wings", [(round(d["x"]), d["n"], d["up"]) for d in lat])
    pect_m = mine[0]["m"]
    pelv_m = mine[1]["m"] if len(mine) > 1 else None
    # 絵：真上の画像の色から背景を引いた色と、背景との差の透け具合（透けた膜）
    srcl = to_lin(top)
    bgl = to_lin(bg)
    diff = np.linalg.norm(top - bg, axis=-1)
    a = np.clip((diff - 0.03) / 0.18, float(cfg.get("alpha_min", 0.45)), 1.0)
    col = (srcl - bgl * (1 - a[..., None])) / np.maximum(a[..., None], 0.05)
    out = []
    mpp = F.S   # 横の写真の 1 画素 = メートル
    for key, m, (xb, yb), wt in (("wing_p", pect_m, F._wing_pect_root, cfg.get("pect_weight", 0.3)),
                                 ("wing_v", pelv_m, pelvic_root, cfg.get("pelvic_weight", 0.4))):
        if m is None or yb is None:
            continue
        # 付け根：体に接する所の真ん中（真上の画像）
        root = m & dilate(body_t, 12)   # ひれは体から 8 画素離して切り分けたので、それより広く
        assert root.any(), key + "：真上の画像で体に接する所がない"
        ry, rx = np.nonzero(root)
        ur, vr = float(np.mean(rx)), float(np.mean(ry))
        img = np.concatenate([np.clip(col, 0, 1), (a * box_blur(dilate(m, 1).astype(np.float32), 1))[..., None]], -1).astype(np.float32)
        w_base = float(F.surface_y(np.clip(xb, F.XF, F.XB), yb))
        Xb, Zb = F.to_m(xb, yb)
        dih = float(cfg.get("pect_dihedral" if key == "wing_p" else "pelvic_dihedral", 0.1))
        for side in (1, -1):
            def place(u, v, side=side, xb=xb, Xb=Xb, Zb=Zb, w_base=w_base, ur=ur, vr=vr, dih=dih):
                X = Xb - (u - ur) * s * mpp
                d = abs(v - vr) * s * mpp
                return (X, side * (w_base + 0.0004 + d * math.cos(dih)), Zb + d * math.sin(dih))
            verts, faces, pix, rect = sheet(F, m, f"{F.sid}_{key}", cell / s, place)
            piv = np.array([Xb, side * w_base, Zb])
            out.append(dict(verts=verts, faces=faces, pix=pix, rect=rect, part=5, kind=key, mask=m, img=img,
                            weight=np.full(len(verts), wt), piv=piv))
    return out


def _median_kind(F, m):
    """縦のひれの部品（median の 1 枚）が背びれ・しりびれ・腹びれ・尾びれのどれか（fin_sep の振り分け用）。
    ひれは体の輪郭の外にあるので、輪郭の上側にある割合・下側にある割合で見る。腹びれは体の前の下、
    しりびれは体の後ろの下（重心の前後位置で分ける）。"""
    if F._is_caudal(m):
        return "caudal"
    ys, xs = np.nonzero(m)
    xc = np.clip(xs, F.XF, F.XB)
    above = float(np.mean(ys < F.TOP(xc)))
    below = float(np.mean(ys > F.BOT(xc)))
    if above > 0.6:
        return "dorsal"
    if below > 0.6:
        u = (float(xs.mean()) - F.XF) / max(F.XB - F.XF, 1)
        return "anal" if u > 0.45 else "pelvic"
    return "other"


def _fin_sep_data(F, m, pix, kind):
    """分離した縦のひれの、頂点ごとの重み（付け根 0 → 先端 1）と付け根の軸（_PIV、頂点ごと）。
    軸は、その頂点と同じ列の付け根の点（体の真ん中の面・付け根の高さ）。体の前後軸まわりの回転で
    ひれが横へ揺れる（背びれ・しりびれの自然な動き）。座標は胸びれの _PIV と同じ作りの空間（m）。
    付け根・先端は列ごとにひれの形から取り、ひれの無い列は前後の列から補間する。"""
    H, W = m.shape
    cols = np.flatnonzero(m.any(0))
    base = np.full(W, np.nan)
    tip = np.full(W, np.nan)
    for x in cols:
        ys = np.flatnonzero(m[:, x])
        if kind == "dorsal":
            base[x], tip[x] = ys[-1], ys[0]
        else:  # anal
            base[x], tip[x] = ys[0], ys[-1]
    ok = np.isfinite(base)
    xi = np.arange(W)
    base = np.interp(xi, xi[ok], base[ok])
    tip = np.interp(xi, xi[ok], tip[ok])
    px = np.clip(np.round(pix[:, 0]).astype(int), 0, W - 1)
    bv, tv = base[px], tip[px]
    h = np.maximum(np.abs(bv - tv), 1.0)
    w = np.clip(np.abs(pix[:, 1] - bv) / h, 0, 1)
    Xv = F.to_m(pix[:, 0], pix[:, 1])[0]
    Zb = F.to_m(px.astype(float), bv)[1]
    piv = np.stack([np.asarray(Xv, float), np.zeros(len(px)), np.asarray(Zb, float)], -1)
    return w, piv


def _loft2_caudal_root(F, parts):
    """loft2（A2.5）の尾ビレ根元の厚み付け：尾ビレ部品を 2 層にし、根元の厚みを胴の
    P6 の全厚（2×HW(x=1)）に一致させ、ヒレ長の 27% で膜の厚み 0.2mm まで減らす。
    胴と尾ビレの厚みの段差を無くすための処理（解剖相談 第4回）。loft2 の種だけに効く。
    2 層化で輪郭の縁には壁の面を足す。UV・_FIN は元の板と同じ（pix を複製する）。"""
    from collections import Counter
    st = F._loft2_setup()
    px1 = np.array([F.snout_px + st["xcb"] * st["span_px"]])
    t_root = 2.0 * float(F.HW(px1)[0]) * F.S
    if t_root <= 0.0004:
        return
    for p in parts:
        if p.get("part") != 1 or "mask" not in p:
            continue
        if _median_kind(F, p["mask"]) != "caudal":
            continue
        V = np.asarray(p["verts"], float)
        X = V[:, 0]
        Lf = float(X.max() - X.min())
        if Lf <= 1e-6 or not len(p["faces"]):
            continue
        s = (X.max() - X) / Lf   # 0 = 付け根（胴側）、1 = ヒレ先端
        t = 0.0002 + (t_root - 0.0002) * (1.0 - ss(0.0, 0.27, s))
        Vp = V.copy(); Vp[:, 1] += t / 2
        Vm = V.copy(); Vm[:, 1] -= t / 2
        n = len(V)
        faces = [tuple(f) for f in p["faces"]]
        faces_m = [tuple(v + n for v in reversed(f)) for f in faces]
        ec = Counter()
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]):
                ec[tuple(sorted((a, b)))] += 1
        walls = [(a, b, b + n, a + n) for (a, b), c in ec.items() if c == 1]
        p["verts"] = np.vstack([Vp, Vm])
        p["faces"] = faces + faces_m + walls
        p["pix"] = np.vstack([p["pix"], p["pix"]])
        print("loft2 caudal root", F.sid, p["kind"], "t_root_mm", round(t_root * 1000, 2),
              "extra_tris", 2 * len(faces) + 2 * len(walls), flush=True)


def _loft2_fin_roots(F, parts):
    """loft2 の全ヒレ付け根の厚み付け（2026-12-21 本人指示＋Claude 独立レビュー）：
    尾ビレ以外のヒレも「厚みのない板を刺した」作りで、付け根が浮いたり埋もれたり
    して見えた。尾ビレ（_loft2_caudal_root）と同じ方式で板を 2 層化し、付け根の
    厚みをその列の体の全厚の 45% に寄せ、付け根から 95 パーセンタイル距離の 35%
    で膜の厚み（0.2mm）まで減らす。付け根からの距離は写真画素で測る（体の輪郭を
    6 画素膨らませた内側＝付け根）。wings の羽（真上画像の部品）は対象外。
    対象は loft2 の種だけ（make から呼ばれる）。"""
    from collections import Counter
    body_d = dilate(F.body, 6)
    for p in parts:
        if p.get("part") in (6,) or "pix" not in p or "img" in p:
            continue
        if not len(p.get("faces", [])):
            continue
        if p.get("part") == 1 and "mask" in p and _median_kind(F, p["mask"]) == "caudal":
            continue  # 尾ビレは _loft2_caudal_root で処理済み
        V = np.asarray(p["verts"], float)
        pix = np.asarray(p["pix"], float)
        n = len(V)
        if n == 0 or len(pix) != n:
            continue
        xi = np.clip(np.round(pix[:, 0]).astype(int), 0, F.W - 1)
        yi = np.clip(np.round(pix[:, 1]).astype(int), 0, F.H - 1)
        root = body_d[yi, xi]
        if root.sum() < 3 or root.all():
            continue
        rp = pix[root]
        if len(rp) > 400:
            rp = rp[::len(rp) // 400 + 1]
        d = np.sqrt(((pix[:, None, :] - rp[None, :, :]) ** 2).sum(-1)).min(1)
        dmax = float(np.percentile(d, 95))
        if dmax <= 1e-6:
            continue
        s = d / dmax
        xc = np.clip(pix[:, 0], F.XF, F.XB)
        # fin_root_k（魚ごと。2026-12-22 バッチB）：付け根の厚みの倍率。小さい魚では
        # 45% だと付け根が太すぎて上面でヒレが菱形に見えた（マイワシの背ビレ）
        tloc = 0.45 * float(F.cfg.get("fin_root_k", 1.0)) * 2.0 * F.HW(xc) * F.S
        # 縦のひれ（背びれ・しりびれ・腹びれ等の正中面のひれ）は付け根の厚みに上限を付ける
        # （2026-12-22 黒線修正の続き）：付け根は体の稜線（幅ほぼ 0）の上に乗るため、体の
        # 全厚の 45% では板の側面が稜線の両側へ帯状にはみ出し、下端が体側の黒い線になる
        # （増え方の調整だけでは消えなかった。カサゴ実測）。上限 2.5mm なら正面から見た
        # 紙の縁にはならず、線も出ない。体の側面に付く胸びれ等は対象外（従来どおり）。
        _mk = None
        if p.get("part") in (2, 3):
            _mk = "median"
        elif p.get("part") == 1 and "mask" in p and _median_kind(F, p["mask"]) in ("dorsal", "anal"):
            _mk = "median"
        if _mk:
            tloc = np.minimum(tloc, 0.0025)
        # 厚みの増え方（2026-12-22 黒線修正）：以前は付け根（s=0）で最大だったため、厚くした
        # 板の側面が体の表面から帯状にはみ出し、その下端が体側に黒い線として出た（カサゴで
        # 目から尾まで。切り分け：この処理を無効化すると線が消えることを実測）。体表面を
        # 横切る所（s が小さい間）は膜の厚さのままにし、最大厚は表面から少し入った所
        # （s=0.07）で付け、そこから先は今までどおり s=0.35 で膜まで減らす。
        t = 0.0002 + (np.maximum(tloc, 0.0002) - 0.0002) * ss(0.0, 0.07, s) * (1.0 - ss(0.10, 0.35, s))
        # 板の法線（面法線の平均）。取れなければ横方向
        faces = [tuple(f) for f in p["faces"]]
        nrm = np.zeros(3)
        for f in faces[:400]:
            pts = V[list(f)]
            if len(pts) >= 3:
                nrm += np.cross(pts[1] - pts[0], pts[2] - pts[0])
        ln = float(np.linalg.norm(nrm))
        nrm = nrm / ln if ln > 1e-12 else np.array([0.0, 1.0, 0.0])
        off = nrm[None, :] * (t / 2)[:, None]
        Vp = V + off; Vm = V - off
        faces_m = [tuple(v + n for v in reversed(f)) for f in faces]
        ec = Counter()
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]):
                ec[tuple(sorted((a, b)))] += 1
        walls = [(a, b, b + n, a + n) for (a, b), c in ec.items() if c == 1]
        p["verts"] = np.vstack([Vp, Vm])
        p["faces"] = faces + faces_m + walls
        p["pix"] = np.vstack([p["pix"], p["pix"]])
        for key in ("weight", "piv_arr"):
            if key in p and len(p[key]) == n:
                p[key] = np.vstack([p[key], p[key]]) if np.asarray(p[key]).ndim > 1 else np.concatenate([p[key], p[key]])
        print("loft2 fin root", F.sid, p["kind"], "part", p.get("part"),
              "root_mm", round(float(np.max(t)) * 1000, 2), "extra_tris", 2 * len(faces) + 2 * len(walls), flush=True)


def build_fins(F):
    """Returns list of (object, rect_px, kind) ; UVs filled in later by the packer."""
    parts = []
    cell = max(F.XB - F.XF, 1) / (LOD_PARAMS[2] * max(1.0, float(F.cfg.get("long_body", 0))))
    if _tri_k(F, "fin") is not None:
        cell *= float(_tri_k(F, "fin"))
    wings = F.cfg.get("wings")
    pelvic_root = (None, None)
    median = list(F.median)
    if wings:
        # 横の写真の腹びれ（お腹の下の縦のひれの部品で、真ん中が wings の pelvic_x（体の前 0〜後ろ 1）の中）は羽にするので、縦のひれから外す
        lo, hi = wings.get("pelvic_x", (0.35, 0.7))
        keep = []
        for m in median:
            ys, xs = np.nonzero(m)
            u = (float(np.mean(xs)) - F.XF) / max(1, F.XB - F.XF)
            mid = 0.5 * (F.TOP(np.clip(np.mean(xs), F.XF, F.XB)) + F.BOT(np.clip(np.mean(xs), F.XF, F.XB)))
            if lo < u < hi and np.mean(ys) > mid and pelvic_root[0] is None:
                # 付け根：体に接する所の前の半分（腹びれは前の端で体に付き、後ろへ伸びる）
                att = m & dilate(F.body, 4)
                ay, ax = np.nonzero(att if att.any() else m)
                front = ax <= ax.min() + 0.5 * (ax.max() - ax.min())
                pelvic_root = (float(np.mean(ax[front])), float(np.mean(ay[front])))
                continue
            keep.append(m)
        median = keep
        print("wings pelvic root", pelvic_root)
    for k, m in enumerate(median):
        verts, faces, pix, rect = sheet(F, m, f"{F.sid}_fin{k}", cell,
                                        lambda x, y: (*F.to_m(x, y)[:1], 0.0, F.to_m(x, y)[1]),
                                        F.cfg.get("fin_rows", 2) if not LOD else 2)
        part = dict(verts=verts, faces=faces, pix=pix, rect=rect, part=1, kind="median%d" % k, mask=m)
        hm = getattr(F, "horn_mask", None)
        if hm is not None and (m & hm).sum() > 0.5 * hm.sum():
            # horn：動かない硬いとげ（重み -1 が印。photo-fish.ts の addFlutterWeights がこの板にひれの動きを付けない）
            part["weight"] = -np.ones(len(verts))
        sep = F.cfg.get("fin_sep")
        if sep and "weight" not in part:
            # fin_sep（魚ごと。2026-12-12）：目立つ背びれ・しりびれを部位 1 から独立させ（背びれ＝2、しりびれ＝3）、
            # 付け根の軸と重みを持たせる。指定の無い魚・ひれは今までどおり部位 1（サイトの今の読み込みでも
            # 部位 2・3 は「ふつうのひれ」として読まれるので、壊れない）
            want = sep if isinstance(sep, (list, tuple)) else str(sep).replace("+", ",").split(",")
            want = {s.strip() for s in want if s.strip()}
            mk = _median_kind(F, m)
            if mk == "caudal":
                # 尾びれと 1 枚につながった背びれ・しりびれ（付け根の切り分けや fin_rejoin の橋渡しで
                # 尾柄より後ろへ少しだけ出た物）は _is_caudal で尾びれ扱いになり、分離から漏れた
                # （ハゲブダイ・ブダイ・ハナゴイ・ヒレナガカンパチ 2026-12-14）。部品の大半が尾柄より
                # 前にあり、輪郭の上・下どちらかへはっきり寄っていれば、本来のひれとして分離する。
                # 本物の尾びれは重心が尾柄より後ろにあるので、ここには入らない
                ys2, xs2 = np.nonzero(m)
                if xs2.size and float(np.mean(xs2 <= F.XB)) > 0.5 and float(xs2.mean()) < F.XB:
                    xc2 = np.clip(xs2, F.XF, F.XB)
                    ab2 = float(np.mean(ys2 < F.TOP(xc2)))
                    be2 = float(np.mean(ys2 > F.BOT(xc2)))
                    if ab2 > 0.6:
                        mk = "dorsal"
                    elif be2 > 0.6 and (float(xs2.mean()) - F.XF) / max(F.XB - F.XF, 1) > 0.45:
                        mk = "anal"
                    if mk != "caudal":
                        print("fin_sep caudal-fallback", F.sid, mk, "verts-part", len(verts))
            if mk in ("dorsal", "anal") and mk in want:
                w, piv_arr = _fin_sep_data(F, m, pix, mk)
                part["part"] = 2 if mk == "dorsal" else 3
                part["kind"] = "%s%d" % (mk, k)
                part["weight"] = w
                part["piv_arr"] = piv_arr
                part["sep"] = mk
                print("fin_sep", F.sid, mk, "verts", len(verts))
        parts.append(part)
    # 縦のひれの板同士の重なり除去（個別修正 2026-12-15。クロヘリイトヒキベラの尾柄下の黒い帯）：
    # 隣り合う縦のひれ（尾びれ・しりびれ・背びれ）は部品ごとに独立にます目化され、各板は自分の
    # マスクを 3px 膨らませた範囲＋bbox 余白 2px までセルを残す。そのため、写真でひれ同士が
    # ほぼ接している所（尾柄まわり）では、隣の板が z=0 の同じ平面に重なって入り込む。同一平面で
    # 重なった板は影のレイが至近距離で互いを遮り、レンダラー（Cycles QA）で黒い帯になる
    # （どちらか片方の板を消すと消えることを実測で確認）。重なりはひれ同士の「隙間」の上空で
    # 起きる（どちらの生マスクの上でもない）ので、マスク内外では判定できない。板の面は写真画素
    # 空間では軸平行な矩形なので、矩形同士の重なりで判定し、負けた側の面を落とす。負けの基準は
    # 「面の重心が自分の生マスクからどれだけ離れているか」（膨張半径の小さい方＝自分のひれに
    # 近い方を残す）。同点なら分離した部位（2・3）を部位 1 より優先し、それも同点なら後ろの部品を落とす。
    # 対処は面を落とすのではなく、負けた側の面の頂点を厚み方向へ 0.35mm ずらして同一平面を
    # 解消する（落とすと尾びれの角など実物の輪郭に矩形の欠けが出た。クロヘリイトヒキベラ実測）。
    # ずらす量は側面の輪郭には出ず、正面・上面でも 12cm の魚に 0.35mm は見えない。負けの基準は
    # 「面の矩形が自分の生マスクに覆われる割合」（小さい＝隙間へ伸びた余白セル側をずらす）、
    # 互角なら重心とマスクの距離、それも同点なら分離した部位（2・3）を部位 1 より優先し、
    # 最後は後ろの部品をずらす。頂点は隣の面と共有されるので、境目は 1 セル幅の緩い段差になる。
    # ひれが離れている魚では矩形が重ならず何も起きない。
    if len(parts) > 1:
        def _face_rect(_p, _f):
            _xs = [_p["pix"][_v][0] for _v in _f]
            _ys = [_p["pix"][_v][1] for _v in _f]
            return (min(_xs), min(_ys), max(_xs), max(_ys))

        def _own_cov(_m, _r):
            _hit = _tot = 0
            for _fx in (0.25, 0.5, 0.75):
                for _fy in (0.25, 0.5, 0.75):
                    _sx = int(round(_r[0] + (_r[2] - _r[0]) * _fx))
                    _sy = int(round(_r[1] + (_r[3] - _r[1]) * _fy))
                    if 0 <= _sy < _m.shape[0] and 0 <= _sx < _m.shape[1]:
                        _tot += 1
                        _hit += 1 if _m[_sy, _sx] else 0
            return _hit / _tot if _tot else 0.0

        def _rank_map(_m):
            _rm = np.full(_m.shape, 999, dtype=np.int32)
            for _r in (64, 32, 16, 8, 4, 2):
                _rm[dilate(_m, _r)] = _r
            _rm[_m] = 0
            return _rm

        def _own_rank(_rmap, _p, _f):
            _cx = int(round(float(np.mean([_p["pix"][_v][0] for _v in _f]))))
            _cy = int(round(float(np.mean([_p["pix"][_v][1] for _v in _f]))))
            if not (0 <= _cy < _rmap.shape[0] and 0 <= _cx < _rmap.shape[1]):
                return 999
            return int(_rmap[_cy, _cx])

        _rmaps = [_rank_map(_p["mask"]) for _p in parts]
        _rects = [[_face_rect(_p, _f) for _f in _p["faces"]] for _p in parts]
        _ranks = [[_own_rank(_rmaps[_i], _p, _f) for _f in _p["faces"]] for _i, _p in enumerate(parts)]
        _covs = [[_own_cov(_p["mask"], _r) for _r in _rects[_i]] for _i, _p in enumerate(parts)]
        _shift = [set() for _ in parts]   # part index -> vertex indices to offset in +Y (thickness)
        _done = [set() for _ in parts]    # part index -> face indices already judged as loser
        for _i in range(len(parts)):
            for _j in range(_i + 1, len(parts)):
                for _a, _ra in enumerate(_rects[_i]):
                    if _a in _done[_i]:
                        continue
                    for _b, _rb in enumerate(_rects[_j]):
                        if _b in _done[_j]:
                            continue
                        if _ra[0] < _rb[2] and _rb[0] < _ra[2] and _ra[1] < _rb[3] and _rb[1] < _ra[3]:
                            _ca, _cb = _covs[_i][_a], _covs[_j][_b]
                            _ka, _kb = _ranks[_i][_a], _ranks[_j][_b]
                            if abs(_ca - _cb) > 0.01:
                                _loser = (_i, _a) if _ca < _cb else (_j, _b)
                            elif _ka != _kb:
                                _loser = (_i, _a) if _ka > _kb else (_j, _b)
                            else:
                                _sa = 0 if parts[_i]["part"] in (2, 3) else 1
                                _sb = 0 if parts[_j]["part"] in (2, 3) else 1
                                _loser = (_j, _b) if _sb >= _sa else (_i, _a)
                            _lp, _lf = _loser
                            _done[_lp].add(_lf)
                            for _v in parts[_lp]["faces"][_lf]:
                                _shift[_lp].add(_v)
                            if _lp == _i:
                                break
        for _i, _p in enumerate(parts):
            if _shift[_i]:
                _vv = np.asarray(_p["verts"], dtype=np.float64).copy()
                _idx = np.array(sorted(_shift[_i]), dtype=int)
                _vv[_idx, 1] += 0.00035
                _p["verts"] = _vv
                print("fin sheet de-overlap", F.sid, _p["kind"], "shifted verts", len(_idx))
    zoff = float(F.cfg.get("sep_zoff", 0) or 0)
    if zoff:
        # sep_zoff（魚ごと。マンボウ 2026-12-20）：分離した背びれ・しりびれの板が尾びれ（マンボウでは舵びれ）の
        # 板と同一平面で重なる所が、上の de-overlap の 0.35mm ずらしでは解消せず、QA レンダーで付け根に
        # 小さい黒矩形 2 つになった（同一平面で重なった板同士が至近距離で光を遮る。部位を片方ずつ消すと
        # 消え、板全体を 1.2mm ずらすと消えることを実測で確認）。背びれ（部位 2）を +、しりびれ（部位 3）を
        # − へ、板全体を厚み方向へ sep_zoff だけずらして平面を分ける。側面の輪郭には出ない。
        for _p in parts:
            if _p["part"] in (2, 3):
                _vv = np.asarray(_p["verts"], dtype=np.float64).copy()
                _vv[:, 1] += zoff if _p["part"] == 2 else -zoff
                _p["verts"] = _vv
                print("sep_zoff", F.sid, _p["kind"], zoff)
    if wings and F.pect is not None:
        ys, xs = np.nonzero(F.pect)
        xa = xs.min(); xlen = max(xs.max() - xa, 1)
        F._wing_pect_root = tuple(np.mean(F.pect_base, 0)) if F.pect_base else (xa, ys[xs < xa + 0.12 * xlen].mean())
        return parts + build_wings(F, cell, pelvic_root)
    if F.pect is not None:
        ys, xs = np.nonzero(F.pect)
        xa = xs.min(); xlen = max(xs.max() - xa, 1)
        x_base, y_base = xa, ys[xs < xa + 0.12 * xlen].mean()
        if F.pect_base:
            # Codex に聞いた付け根の線（いちばん前の所は、お腹の下へ張り出した先のこともある。マゴチ）
            x_base, y_base = np.mean(F.pect_base, 0)
        # 付け根の体の幅より内へは寄せない（体の表面に沿わせると、お腹の下へ出た所が体の真ん中へ巻き込む。マゴチの大きな胸びれ）
        # 胸びれの板を置く所だけを上へずらす（pect_up：体長に対する割合。絵は写真の同じ所から切り抜く）
        up = F.cfg.get("pect_up", 0.0) * (F.tail_px - F.snout_px)
        y_base = y_base - up
        if F.cfg.get("pect_base_clamp"):
            # pect_base_clamp（魚ごと。2026-12-12 サンプル50種QA）：付け根の点が体の輪郭の外（腹の縁より下など）にあると
            # surface_y が 0 になり、付け根の軸（_PIV）が体の真ん中の面に落ちて左右の胸びれが区別できなくなる
            # （ホウボウ：付け根が体の下端より 79px 下。ヤシャハゼ：ちょうど下端）。付け根の y を体の内側（上下 12% を残す）へ寄せる
            _xc = np.clip(x_base, F.XF, F.XB)
            _tt = float(F.TOP(np.array([_xc]))[0]); _bb2 = float(F.BOT(np.array([_xc]))[0])
            y_base = min(max(y_base, _tt + 0.12 * (_bb2 - _tt)), _bb2 - 0.12 * (_bb2 - _tt))
        w_base = float(F.surface_y(np.clip(x_base, F.XF, F.XB), y_base))
        cone = None
        if F.cfg.get("pect_cone"):
            # pect_cone（魚ごと。ミノカサゴ 2026-12-03 使う人「胸鰭が体にめり込んでる」）：胸びれの板は、点ごとにその場所の体の表面の少し外に
            # 置くので、体に沿って曲がった板になる。体の横を広く覆う大きな扇では、サイトで扇を開く・下げる・ねじると、点が体の厚い所の上へ
            # 動いても深さは元のままで、体に入った。付け根からの距離ごとに、扇が回って届く向き（扇の向きの範囲 ± 15°。25° では閉じた扇の後ろ側が体から 1cm 浮いた）の体のいちばん
            # 厚い所より外に置く（距離とともに減らない。付け根から外へ少し開いた扇になる）
            fy, fx = np.nonzero(F.pect)
            fa = np.arctan2(fy - y_base, fx - x_base)
            a_lo, a_hi = fa.min() - 0.26, fa.max() + 0.26
            by, bx = np.nonzero(F.body[::3, ::3]); by = by * 3; bx = bx * 3
            ab = np.arctan2(by - y_base, bx - x_base); rb = np.hypot(bx - x_base, by - y_base)
            sel = (ab > a_lo) & (ab < a_hi)
            sw = np.array([float(F.surface_y(np.clip(x, F.XF, F.XB), y)) for x, y in zip(bx[sel], by[sel])])
            rmax = float(np.hypot(fx - x_base, fy - y_base).max()) * 1.05
            bins = np.linspace(0, rmax, 48)
            prof = np.full(len(bins), w_base)
            np.maximum.at(prof, np.clip(np.searchsorted(bins, rb[sel]), 0, len(bins) - 1), sw)
            cone = (bins, np.maximum.accumulate(prof))
            print("pect_cone w_base", round(w_base * 100, 2), "cm  max", round(float(cone[1][-1]) * 100, 2), "cm")
        for side in (1, -1):
            def place(x, y, side=side):
                y = y - up
                X, Z = F.to_m(x, y)
                rr = np.clip((x - xa) / xlen, 0, 1)
                if F.cfg.get("pect_attach"):
                    # 付け根をその場所の体の表面から 0.4mm に置く（付け根の真ん中の体の幅で止めると、体が細くなる付け根の下の方で
                    # 4mm ほど浮き、胸びれが体から離れて見えた。ノドグロ・マアジ 2026-11-27 使う人「胸鰭が体と離れてるからくっつけて」）。
                    # 体の真ん中へ巻き込まないよう、付け根の真ん中の幅の半分より内へは寄せない
                    w = np.maximum(F.surface_y(np.clip(x, F.XF, F.XB), y), 0.5 * w_base)
                    # 浮かせる幅は体長に合わせる（体長 27cm 以上は 0.4mm のまま。みゆきメダカ 2026-12-02 使う人「胸鰭が体から離れてる」：
                    # 体長 3.5cm の魚では 0.4mm が体の幅の 1 割ほどになり、上や前から見ると付け根と体の間にすき間が見えた）
                    Y = side * (w + min(0.0004, 0.0015 * F.cfg["length"]) + 0.03 * F.cfg["length"] * rr ** 1.3)
                    if cone is not None:
                        # 付け根からの距離の、扇が届く所の体のいちばん厚い所＋1mm より内へは置かない
                        wc = np.interp(np.hypot(x - x_base, y - y_base), cone[0], cone[1]) + 0.001 + 0.03 * F.cfg["length"] * rr ** 1.3
                        Y = side * np.maximum(side * Y, wc)
                else:
                    w = np.maximum(F.surface_y(np.clip(x, F.XF, F.XB), y), w_base)
                    Y = side * (w + 0.0015 + 0.03 * F.cfg["length"] * rr ** 1.3)
                tilt = F.cfg.get("pect_tilt")
                if tilt:
                    # pect_tilt（魚ごと。rad。2026-12-12 ホウボウ）：胸びれの板を付け根の前後軸のまわりに倒し、
                    # 扇が水平に開く前提の形にする（ホウボウの胸びれは縦に羽ばたかず、海底と平行に半円の扇に開く）
                    _Zp = F.to_m(x_base, y_base)[1]
                    _w0 = side * w_base
                    _dy, _dz = Y - _w0, Z - _Zp
                    _a = side * float(tilt)
                    Y = _w0 + _dy * np.cos(_a) - _dz * np.sin(_a)
                    Z = _Zp + _dy * np.sin(_a) + _dz * np.cos(_a)
                return (X, Y, Z)
            verts, faces, pix, rect = sheet(F, F.pect, f"{F.sid}_pect", cell * 0.7, place)
            rr = np.clip((pix[:, 0] - xa) / xlen, 0, 1)
            Xp, Zp = F.to_m(x_base, y_base)
            piv = np.array([Xp, side * w_base, Zp])
            parts.append(dict(verts=verts, faces=faces, pix=pix, rect=rect, part=4, kind="pect", mask=F.pect,
                              weight=np.clip(rr / 0.25, 0, 1) ** 1.5, piv=piv))
    return parts


def pack(rects, skyline=False):
    """ひれのます目の並べ方。ふだんは高さ順に 1 段ずつ左から詰める（shelf）。skyline（NEW_FISH の pack_skyline）は、置いた所の
    下の端の線（スカイライン）を持ち、いちばん上に置ける所へ置く（背の高い尾びれの段の下の、短いひれの下の空きも使う）。
    マアジ 2026-11-27：長い胸びれのます目が段に入りきらず、ひれ全部が 0.757 倍に縮んだ（3 の合格は 0.8 以上）"""
    keys = list(rects)

    def sky(k):
        order = sorted(keys, key=lambda t: -(rects[t][3] - rects[t][1]))
        top = np.full(AW, float(PAD))
        place = {}
        used = 0.0
        for t in order:
            w = (rects[t][2] - rects[t][0]) * k + 1; h = (rects[t][3] - rects[t][1]) * k + 1
            if w > AW - 2 * PAD:
                return None, 1e9
            wi = min(AW, int(np.ceil(w + PAD)))
            best = None
            for x in range(PAD, int(AW - PAD - w) + 1, 2):
                y = top[x:x + wi].max()
                if best is None or y < best[1]:
                    best = (x, y)
            x, y = best
            place[t] = (float(x), float(y))
            top[x:x + wi] = y + h + PAD
            used = max(used, y + h + PAD)
        return place, used

    def shelf(k):
        order = sorted(keys, key=lambda t: -(rects[t][3] - rects[t][1]))
        x = y = float(PAD); sh = 0.0
        place = {}
        for t in order:
            w = (rects[t][2] - rects[t][0]) * k + 1; h = (rects[t][3] - rects[t][1]) * k + 1
            if w > AW - 2 * PAD:
                return None, 1e9
            if x + w > AW - PAD:
                x, y, sh = float(PAD), y + sh + PAD, 0.0
            place[t] = (x, y); x += w + PAD; sh = max(sh, h)
        return place, y + sh + PAD
    fit = sky if skyline else shelf
    lo, hi = 0.02, 3.0
    for _ in range(40):
        k = (lo + hi) / 2
        _, used = fit(k)
        lo, hi = (k, hi) if used <= FIN_ROWS else (lo, k)
    place, _ = fit(lo)
    return lo, place


def bake(F, fin_parts, k, place, eye_tiles=None):
    atlas = np.zeros((AH, AW, 4), np.float32)          # row 0 = V 0 (bottom)
    rows = np.arange(FIN_ROWS, AH)
    vm = ((rows + 0.5) / AH - BODY_V0) / (1 - BODY_V0)
    U = (np.arange(AW) + 0.5) / AW
    uu, vv = np.meshgrid(U, vm)
    xp = F.XF + uu * (F.XB - F.XF)
    t = vv * np.pi
    yp, side = F.section(xp, t)
    hw = np.abs(side)
    # how squarely each texel faces the camera that took the photo (projection stretch)
    dYt, dZt = np.gradient(hw, axis=0), np.gradient(-yp, axis=0)
    dx = (F.XB - F.XF) / AW
    dYx, dZx = np.gradient(hw, axis=1) / dx, np.gradient(-yp, axis=1) / dx
    nx = dYt * dZx - dZt * dYx; ny = dZt; nz = -dYt
    facing = np.abs(ny) / np.maximum(np.sqrt(nx * nx + ny * ny + nz * nz), 1e-9)
    p_in = bilinear(F.inside, xp, yp)
    w = (ss(0.15, 0.45, facing) * ss(0.2, 0.9, p_in))[..., None]
    # 明るい灰色の背景（#lightbg）の写真で fin_no_white の魚は、背中・お腹の真ん中（輪郭のちょうど上）を、輪郭から 3 画素内側で読む（12 画素にすると、引き伸ばした筋になって悪くなった）。
    # 輪郭の画素には背景の灰色が混ざり、幅の広い魚（トラフグ）では背中の真ん中に灰色のすじが通った（2026-11-28）。暗い背景のノドグロは変わらない
    ysmp = yp
    if F.cfg.get("fin_no_white") and float(np.mean(F.bg)) > 0.35:
        ysmp = np.clip(yp, F.TOP(xp) + 3, F.BOT(xp) - 3)
    ysmp0, w0 = ysmp, w
    if F.cfg.get("box") or F.cfg.get("fold_head"):
        # fold_head（魚ごと。チンアナゴ 2026-11-29）：箱でない魚の頭（口先 0〜fold_head）でも同じ折り返しで読む（丸くした口先と額の上の面が
        # 写真の輪郭の外になり、模様のない無地のぼかしになった）
        # box の魚（ハコフグ 2026-11-29）：箱の平らな上の面と下の面は横の写真にほとんど写らず、輪郭の 1 画素の色が横へ伸びて
        # 頭の上に横じまが出た。上下の面は、横の面の角（写真を正面から見る所が終わる所）で折り返して、角から内へ同じ道のりの
        # 写真を読む（横の面の板と点の模様が、角をまたいで上の面へ続く）
        ds = np.sqrt(np.gradient(yp, axis=0) ** 2 + np.gradient(hw, axis=0) ** 2)
        s = np.cumsum(ds, axis=0)
        cols = np.arange(AW)
        e = float(F.cfg.get("box_end", 0.8)) if F.cfg.get("box") else float(F.cfg["fold_head"])
        ok = facing > 0.5
        ti = np.argmax(ok, axis=0)                              # 上の角の行
        bi = ok.shape[0] - 1 - np.argmax(ok[::-1], axis=0)      # 下の角の行
        rr = np.arange(ok.shape[0])[:, None]
        y_t, s_t = yp[ti, cols], s[ti, cols]
        y_b, s_b = yp[bi, cols], s[bi, cols]
        if F.cfg.get("fold_head") and not F.cfg.get("box"):
            # 丸い断面では、写真を正面から見る所の終わる行が列ごとに 1 行ずつ跳び、折り返した模様の境がぎざぎざの階段になった。列に沿ってならす
            kk2 = np.ones(15) / 15
            sm = lambda a: np.convolve(np.pad(a, 7, mode="edge"), kk2, "valid")
            y_t, s_t, y_b, s_b = sm(y_t), sm(s_t), sm(y_b), sm(s_b)
        up = (rr < ti) & (uu < e + 0.02)
        dn = (rr > bi) & (uu < e + 0.02)
        if F.cfg.get("fold_head") and not F.cfg.get("box"):
            up = (rr < ti) & (uu < e + 0.04)
        if F.cfg.get("fold_head") and not F.cfg.get("box"):
            # 丸い頭（チンアナゴ）では、のどは白っぽくて模様が少ない。下の面まで折り返すと、あごの下にぎざぎざの模様が出た。上の面だけ
            dn = np.zeros_like(dn)
        dd = s_t - s
        yu = np.where(up, y_t + dd, np.where(dn, y_b - (s - s_b), ysmp))
        # 角のすぐ下に目がある列は、目の後ろ（目 2.9 つ分後ろ）の列の写真を、同じ角からの道のりで読み、なだらかに混ぜる（はじめは目まで
        # 読み、頭の上に目の写真が 2 つの円盤になって出た。目の手前で折り返しをくり返すと、細かい縞のバーコードになった）
        xc0 = xp[0]
        wE = np.zeros(AW); C2 = cols.copy()
        for ex, ey, r in F.eyes:
            kk = 1 - ss(1.2 * r, 1.7 * r, np.abs(xc0 - ex))
            sh = int(round(2.9 * r / ((F.XB - F.XF) / AW)))
            C2 = np.where(kk > wE, np.clip(cols + sh, 0, AW - 1), C2)
            wE = np.maximum(wE, kk)
        eye_x2 = np.broadcast_to(xc0[C2], yp.shape)
        eye_y2 = np.clip(y_t[C2] + dd, F.TOP(eye_x2) + 3, F.BOT(eye_x2) - 3)
        eye_k = (wE[None, :] * up)[..., None]
        ysmp = np.clip(yu, F.TOP(xp) + 3, F.BOT(xp) - 3)
        w = np.where((up | dn)[..., None], ss(0.2, 0.9, bilinear(F.inside, xp, ysmp))[..., None], w)
    col = bilinear(F.skin, xp, ysmp) * w + bilinear(F.skin_blur, xp, ysmp) * (1 - w)
    if (F.cfg.get("box") or F.cfg.get("fold_head")) and len(F.eyes):
        col2 = bilinear(F.skin, eye_x2, eye_y2)
        col = col * (1 - eye_k) + col2 * eye_k
    if F.cfg.get("fold_head") and not F.cfg.get("box"):
        # 折り返して読む所の後ろの端を、ふつうの読み方へなだらかに移す（そのまま切ると、上から見て背中に四角い模様の境が出た）
        col0 = bilinear(F.skin, xp, ysmp0) * w0 + bilinear(F.skin_blur, xp, ysmp0) * (1 - w0)
        kf = (1 - ss(float(F.cfg["fold_head"]) - 0.01, float(F.cfg["fold_head"]) + 0.04, uu))[..., None]
        col = col0 + (col - col0) * kf
    if F.cfg.get("wrap_uv"):
        # wrap_uv（魚ごと。チンアナゴ 2026-11-29 使う人「背中や腹にも模様がある状態にして欲しい。3Dモデルが筒状だから、1枚の画像を均等に左右に分けて
        # 貼ればうまく行くんじゃない？変に引き延ばしたりしなければ」）：真横からの投影でなく、断面の周りの道のりに沿って、写真の体の上の縁から
        # 下の縁までを左右それぞれに均等に貼る（背中の真ん中 = 写真の上の縁、お腹の真ん中 = 下の縁）。投影では背中とお腹に写真の数画素が
        # 広く伸び、ぼかしに置きかえていたので、背中とお腹が模様のない帯になった。尾の付け根は尾びれの板と同じ投影へ戻す
        ds = np.sqrt(np.gradient(yp, axis=0) ** 2 + np.gradient(hw, axis=0) ** 2)
        s = np.cumsum(ds, axis=0)
        s = s - s[:1]
        frac = s / np.maximum(s[-1:], 1e-6)
        xc = xp[0]
        pt = np.empty(AW); pb = np.empty(AW)
        for i, x in enumerate(xc):
            xi = int(np.clip(round(x), 0, F.W - 1))
            m = np.flatnonzero(F.body[:, xi])
            if len(m) > 4:
                pt[i], pb[i] = m[0] + 2, m[-1] - 2
            else:
                pt[i], pb[i] = F.TOP(x) + 2, F.BOT(x) - 2
        k5 = np.ones(9) / 9
        pt = np.convolve(np.pad(pt, 4, mode="edge"), k5, "valid")
        pb = np.convolve(np.pad(pb, 4, mode="edge"), k5, "valid")
        yw = pt[None, :] + frac * (pb - pt)[None, :]
        # 写真の目は体の上の縁の近くにあり、周りに沿って貼ると目の色が頭の上に帯になって巻き付いた。周りに沿って読む写真は、目の所を
        # 目の 2.9 つ分後ろの皮で埋める（目は目玉の形が覆うので、体の絵に目は要らない）
        skw = F.skin.copy()
        yy, xx = np.mgrid[0:F.H, 0:F.W]
        for ex, ey, r in F.eyes:
            d = np.hypot(xx - ex, yy - ey)
            m = (1 - ss(1.15 * r, 1.45 * r, d))[..., None]
            sh = int(round(2.9 * r))
            shifted = np.roll(F.skin, -sh, axis=1)
            skw = skw * (1 - m) + shifted * m
        colw = bilinear(skw, xp, yw)
        kt2 = ss(0.85, 0.95, uu)[..., None]
        col = colw * (1 - kt2) + col * kt2
    if F.cfg.get("crafted_tail"):
        # 尾の付け根（体の後ろの 1 割）は、尾びれの板と同じ元の写真の同じ画素へなだらかに移す（crafted_tail の 5。ひれを消した写真は
        # Codex が描き直していて、尾の付け根の色が元の写真と違う）。輪郭のいちばん端の 2 画素は背景が混ざるので内側を読む
        src_lin = to_lin(F.src)
        kt = ss(0.88, 0.97, uu)[..., None]
        ys = np.clip(yp, F.TOP(xp) + 2, F.BOT(xp) - 2)
        if getattr(F, "_white", None) is not None:
            # fin_rim_trim（ウツボ 2026-12-02）：尾の先では体が細く、元の画像のひれの白いふちの画素を読んで、体の先が白くなった。白い所は読まない
            kt = kt * (1 - bilinear(F._white.astype(np.float32), xp, ys))[..., None]
        col = col * (1 - kt) + bilinear(src_lin, xp, ys) * kt
    tv = F._topview_data()
    if tv:
        # 上面写真の反映（全種展開 2026-12-21 本人指示）：背側の面は、側面写真の輪郭の端の画素を
        # 引き伸ばして読むため、背中の模様・色が実物と違っていた。実物を上から撮った写真から、
        # 体の長さ方向の位置（全体の割合）と、背中の中心からの横位置（その列の半幅に対する比）で
        # 読み直す。重みは面の上向き具合（断面の法線の上向き成分）で決め、横向きの面（側面）は
        # 従来どおり側面写真が正。写真の列の輪郭（中心・半幅）は列ごとに補間する
        frac = (xp - F.snout_px) / max(F.tail_px - F.snout_px, 1e-6)
        tx = tv["xs"][0] + frac * (tv["xs"][-1] - tv["xs"][0])
        cen = np.interp(tx, tv["xs"], tv["cen"])
        half = np.interp(tx, tv["xs"], tv["half"])
        # 符号付きサンプリング（2026-12-21 Claude 独立レビュー）：以前は |side| で写真の
        # 片側だけを両側へ鏡像コピーしていたため、上面の模様が中心線で完全左右対称になり
        # 継ぎ目が見えた。体の左右と写真の上下を対応させ、写真の両側をそれぞれ読む
        across_s = np.clip(side / np.maximum(F.HW(xp), 1e-6), -1, 1)
        across = np.abs(across_s)
        ty = cen - across_s * half * 0.97
        dside = np.gradient(side, axis=0)
        dyp = np.gradient(yp, axis=0)
        mid = (F.TOP(xp) + F.BOT(xp)) / 2
        ny_, nz_ = dyp, -dside
        flip = (ny_ * side + nz_ * (yp - mid)) < 0
        ny_ = np.where(flip, -ny_, ny_); nz_ = np.where(flip, -nz_, nz_)
        up = -nz_ / np.maximum(np.sqrt(ny_ * ny_ + nz_ * nz_), 1e-9)
        wgt = (ss(0.05, 0.45, up) * (1 - ss(0.97, 1.0, across)))[..., None]
        col = col * (1 - wgt) + bilinear(tv["img"], tx, ty) * wgt
    atlas[FIN_ROWS:, :, :3] = lin_to_srgb(col)
    atlas[FIN_ROWS:, :, 3] = 1.0
    # 背中の真ん中の線（体の輪の上の端）は、体の所の端の行（FIN_ROWS）をちょうど読む。その外はひれとの間の PAD で透明なので、
    # 読む色が半分透けて背中の真ん中が細く抜け、背びれと体の間のすき間に見えた。端の行を PAD の半分まで伸ばす
    atlas[FIN_ROWS - PAD // 2:FIN_ROWS] = atlas[FIN_ROWS]
    # 縦のひれの板は、体の輪郭の中（3 画素より内）を透明に。ひれの付け根と体の輪郭の間は「ひれに囲まれた穴」として体の色で
    # 埋まっていて、体の中に隠れるはずが、ひれの前後の端では体の下にのぞき、縦の線に見えた
    yy, xx = np.mgrid[0:F.H, 0:F.W]
    xc = np.clip(xx, F.XF, F.XB)
    inside = erode((yy >= F.TOP(xc)) & (yy <= F.BOT(xc)) & (xx >= F.XF) & (xx <= F.XB), 3)
    for p in fin_parts:
        key = p["kind"]
        x0, y0, x1, y1 = p["rect"]
        ox, oy = place[key]
        pw = int(math.ceil((x1 - x0) * k)); ph = int(math.ceil((y1 - y0) * k))
        PX, PY = np.meshgrid(np.arange(int(ox), min(AW, int(ox) + pw + 1)), np.arange(int(oy), min(FIN_ROWS, int(oy) + ph + 1)))
        sx = x0 + (PX + 0.5 - ox) / k; sy = y0 + (PY + 0.5 - oy) / k
        # 自分の画像を持つ板（wings の羽：真上から見た画像の画素）は、その画像から読む
        c = bilinear(p["img"] if "img" in p else (F.plate if p["part"] == 4 else F.plate_nopect), sx, sy)
        # そのひれの所だけ（写真のひれは全部 1 枚にあるので、四角の中のほかのひれ、尾びれの横のしりびれや腹びれの前の胸びれが、
        # 板の端のます目に細い縦の帯として出る）
        # crafted_tail の尾びれは、体の中へ入れた根元を抜かない（体の後ろの端で体の幅が 0 になる所まで、板が続く）
        tail_root = F.cfg.get("crafted_tail") and p["part"] == 1 and F._is_caudal(p["mask"])
        own = dilate(p["mask"], 2) & (~inside if p["part"] == 1 and not tail_root and "img" not in p else True)
        c[..., 3] *= np.clip(bilinear(box_blur(own.astype(np.float32), 1)[..., None], sx, sy)[..., 0], 0, 1)
        rr = FIN_ROWS - 1 - PY
        atlas[rr, PX, :3] = lin_to_srgb(c[..., :3])
        atlas[rr, PX, 3] = c[..., 3]
    # 目玉のます目（eye_fill）：写真の目をそのまま（不透明）
    src_lin = to_lin(F.src) if eye_tiles else None
    for key, (x0, y0, x1, y1) in (eye_tiles or {}).items():
        ox, oy = place[key]
        pw = int(math.ceil((x1 - x0) * k)); ph = int(math.ceil((y1 - y0) * k))
        PX, PY = np.meshgrid(np.arange(int(ox), min(AW, int(ox) + pw + 1)), np.arange(int(oy), min(FIN_ROWS, int(oy) + ph + 1)))
        sx = x0 + (PX + 0.5 - ox) / k; sy = y0 + (PY + 0.5 - oy) / k
        rr = FIN_ROWS - 1 - PY
        atlas[rr, PX, :3] = lin_to_srgb(bilinear(src_lin, sx, sy))
        atlas[rr, PX, 3] = 1.0
    img = bpy.data.images.new(F.sid + "_atlas", AW, AH, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(atlas, np.float32).ravel())
    img.filepath_raw = ROOT + "scripts/fishgen/logs/" + F.sid + "_atlas.png"
    img.file_format = "PNG"
    img.save()
    return img


def set_atlas(sid):
    """テクスチャの大きさ（SPECIES の atlas：省けば 1 = 1024×640。2 なら 2048×1280 で、体もひれも縦横 2 倍の画素。
    組み立ての魚から作り直したノドグロは、ひれが粗く見えた（使う人「ヒレ自体も前の方が美しかった」）。2026-11-26）"""
    global AW, AH, FIN_ROWS, BODY_V0, PAD
    k = int(SPECIES[sid].get("atlas", 1))
    # fin_rows（魚ごと）：ひれのます目に使う行（1 倍のとき。ふつう 240）。体より大きな尾びれの魚（グッピー 2026-11-29）は、
    # 240 行ではひれを半分ほどに縮めて詰め（pack_scale 0.55）、ひれが粗くなった。ひれの行を増やして体の行を減らす
    AW, AH, FIN_ROWS = 1024 * k, 640 * k, int(SPECIES[sid].get("fin_rows", 240)) * k
    BODY_V0 = FIN_ROWS / AH
    PAD = 16 * k


def make(sid):
    bpy.ops.wm.read_homefile(use_empty=True)
    set_atlas(sid)
    F = Fish(sid)
    F.layers()
    body = build_body(F)
    eyes = build_eyes(F)
    fins = build_fins(F)
    if F.cfg.get("loft2"):
        _loft2_caudal_root(F, fins)   # A2.5：尾ビレ根元の厚み付け（loft2 の種だけ）
        _loft2_fin_roots(F, fins)     # 2026-12-21：全ヒレの付け根の厚み付け（loft2 の種だけ）
    rects = {}
    for p in fins:
        rects[p["kind"]] = p["rect"]
    eye_tiles = []
    if F.cfg.get("eye_fill"):
        for i, (ex, ey, r) in enumerate(F.eyes):
            key = "eye%d" % i
            rects[key] = (ex - 1.05 * r, ey - 1.05 * r, ex + 1.05 * r, ey + 1.05 * r)
            eye_tiles.append(key)
    k, place = pack(rects, bool(F.cfg.get("pack_skyline")))
    # 目が 2 つの魚（ヒラメ・カレイ 2026-11-29）：それぞれの目玉を自分のます目へ（前は 2 つ目も eye0 のます目を読み、金属の円盤に見えた）
    for ei, (me, xp, yp) in enumerate(getattr(F, "eye_loops", []) if eye_tiles else []):
        key = "eye%d" % min(ei, len(eye_tiles) - 1)
        x0, y0 = rects[key][:2]
        ox, oy = place[key]
        uv = np.stack([(ox + (xp - x0) * k) / AW, (FIN_ROWS - (oy + (yp - y0) * k)) / AH], -1)
        me.uv_layers["UVMap"].data.foreach_set("uv", uv.astype(np.float32).ravel())
    fin_objs = []
    for p in fins:
        x0, y0 = p["rect"][:2]
        ox, oy = place[p["kind"]]
        uv_pt = np.stack([(ox + (p["pix"][:, 0] - x0) * k) / AW, (FIN_ROWS - (oy + (p["pix"][:, 1] - y0) * k)) / AH], -1)
        uvs = [tuple(tuple(uv_pt[i]) for i in f) for f in p["faces"]]
        ob = mesh_from(F.sid + "_" + p["kind"], p["verts"], p["faces"], uvs)
        n = len(p["verts"])
        fin = np.zeros((n, 3)); fin[:, 0] = p["part"]
        fin[:, 1] = p.get("weight", np.ones(n))
        # fin_sep のひれは頂点ごとに付け根の軸が違う（piv_arr）。ほかは 1 点を全頂点に写す
        piv = np.asarray(p["piv_arr"], float) if "piv_arr" in p else np.tile(p.get("piv", np.zeros(3)), (n, 1))
        set_attr(ob.data, "_FIN", fin)
        set_attr(ob.data, "_PIV", piv)
        fin_objs.append(ob)
    img = bake(F, fins, k, place, {t: rects[t] for t in eye_tiles})
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in [body] + eyes + fin_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    me = body.data
    mat = bpy.data.materials.new(sid)
    mat.use_nodes = True
    Nn, L = mat.node_tree.nodes, mat.node_tree.links
    b = next(n for n in Nn if n.type == "BSDF_PRINCIPLED")
    tn = Nn.new("ShaderNodeTexImage"); tn.image = img
    L.new(tn.outputs["Color"], b.inputs["Base Color"]); L.new(tn.outputs["Alpha"], b.inputs["Alpha"])
    # 材質は環境変数で差し替え可能（A2.5 のツヤ調整版の試作専用。未指定なら従来どおり
    # Roughness 0.4 / Specular 既定で、通常の構築結果は変わらない）
    b.inputs["Roughness"].default_value = float(os.environ.get("FISH_ROUGHNESS", "0.4"))
    if os.environ.get("FISH_SPECULAR"):
        b.inputs["Specular IOR Level"].default_value = float(os.environ["FISH_SPECULAR"])
    b.inputs["Metallic"].default_value = 0.0
    mat.use_backface_culling = False
    me.materials.clear(); me.materials.append(mat)
    body.name = sid
    sw = F.cfg["swim"]
    snout = float(F.to_m(F.snout_px, 0)[0])
    body["swim"] = {"snout": snout, "length": F.cfg["length"], "lambda": sw["lam"], "freq": sw["freq"], "amp": sw["amp"],
                    "env": sw["env"], "flat": F.flat, "name": F.cfg["name"],
                    # 写真の画素と模型の対応：模型 x = (x0 − 画素 x) / k、模型 y = (z0 − 画素 y) / k
                    "photo": [round(F.X0, 2), round(F.Z0, 2), round(1 / F.S, 3)]}
    sep_kinds = sorted({p["sep"] for p in fins if p.get("sep")})
    if sep_kinds:
        # fin_sep で独立させたひれの印（部位 2・3 と _PIV が本体。サイト側の判別の補助。fin-parts-spec.md）
        body["swim"]["finSep"] = sep_kinds
    if F.cfg.get("eye_dome") and F.eyes:
        # 目を動かすとき、目玉の形は回さず、目の写真を読む所を回した分だけずらす印（photo-fish.ts の eyeSlide。半径（模型）、アトラスでずらす幅 0）
        body["swim"]["eyeSlide"] = [round(F.eyes[0][2] * F.S, 5), 0, 0]
    if F.cfg.get("mouth_no_cut"):
        # 口のまわりを抜かない印（photo-fish.ts の mouthNoCut）
        body["swim"]["mouthNoCut"] = True
        if F.cfg.get("snout_keep"):
            # 口先の上の体をつぶさない印（photo-fish.ts の snoutKeep。キビナゴ・マイワシ 2026-11-28）
            body["swim"]["snoutKeep"] = True
        if F.cfg.get("jaw_single"):
            # 下あごを 1 枚にする印（photo-fish.ts の jawSingle）：下あごの板（部位 8。体を写して外へ浮かせ、縁に厚みの帯）を作らず、
            # 唇の線で切り分けた体の下側だけを下あごとして回す（組み立ての魚と同じ）。2026-11-27 マアジ：使う人「下の顎の3Dがかなり複雑…
            # 二重の構造になってる…一枚の湾曲した板だけでいいはず。今の組み立ての鮎の下あごみたいに1枚で」
            body["swim"]["jawSingle"] = True
        if F.cfg.get("mouth_tip_keep"):
            # 上あごの先を切らない印（photo-fish.ts の mouthTipKeep）：口先を抜かず、読み込むとき上あごの側の口先の頂点を小さな弧へ寄せて丸める。
            # マアジ 2026-11-27：口を開くと上あごの先が階段に切れ、前に細いかけらが残った（使う人「先端を切り取ってた。それを直してほしい」）
            body["swim"]["mouthTipKeep"] = True
    if F.cfg.get("gill_rim_skin"):
        # えらぶたの縁を、黒でなく手前のえらぶたの表面の色で描く印（photo-fish.ts の gillRimSkin）
        body["swim"]["gillRimSkin"] = True
    if F.cfg.get("eye_back_hide"):
        # 見る人と反対側のえらぶたを描かない印（photo-fish.ts の hideFar。マダラ 2026-11-29：口を開くと、頭の中ごしに向こう側のえらぶたの縁の帯が白い線に見えた）
        body["swim"]["hideFar"] = True
    if F.cfg.get("crafted_tail"):
        # 尾びれと体を形でつないだ印（photo-fish.ts は、尾びれの付け根の透けた所を前へ埋める直しをしない）
        body["swim"]["tailJoin"] = True
    if F.cfg.get("fin_edge_smooth"):
        # ひれの縁をならし膜のすき間を埋めた印（photo-fish.ts の finSmooth。読み込むときの尾びれの膜の直しをしない）
        body["swim"]["finSmooth"] = True
    if F.flat:
        # 平たい魚の裏（目の無い側＝模型の −Z）は白い（photo-fish.ts の uBlind。写真には裏が無いので、読み込むときに白く塗る）
        body["swim"]["blindSide"] = True
    if F.cfg.get("ray"):
        # エイ（ray。2026-11-29）：円盤の半幅（m。模型の y）。サイトの uRay.y（縁ほど大きく波打つ）
        body["swim"]["rayHalf"] = round(float(np.max(F._bot - F._top)) / 2 * F.S, 4)
        # 円盤の後ろの端（口先 0〜尾 1。半幅が最大の 25% まで細くなる所）。そこより後ろ（長い尾）は波打たせない
        hw = (F._bot - F._top) / 2
        k = int(np.argmax(hw)); after = np.flatnonzero(hw[k:] < 0.25 * hw[k])
        xe = F._xs[k + (after[0] if len(after) else len(hw) - 1 - k)]
        body["swim"]["rayEnd"] = round(float((xe - F.snout_px) / (F.tail_px - F.snout_px)), 3)
    if F.cfg.get("fold_full"):
        # 背びれ・しりびれを体に寝るまで畳める印（photo-fish.ts の foldFull。fold を 1 へ近づけると骨を 1.52 rad まで倒す）
        body["swim"]["foldFull"] = True
    me.calc_loop_triangles()
    stats = dict(id=sid, tris=len(me.loop_triangles), verts=len(me.vertices), fins=len(F.median), photo=list(body["swim"]["photo"]),
                 pect=F.pect is not None, eyes=len(F.eyes), pack_scale=round(k, 3))
    for o in bpy.context.selected_objects:
        o.select_set(False)
    body.select_set(True)
    # the light fixed version (_lo3) uses the full glb's texture in the game, so it is exported without the image
    # (FISH_LOD_TEX=1 keeps it: for a fish whose full glb was made elsewhere with a different atlas, e.g. suzuki)
    image_format = "NONE" if LOD_LEVEL == 3 and os.environ.get("FISH_LOD_TEX") != "1" else "WEBP"
    kw = dict(filepath=OUT + sid + LOD_SUFFIX + ".glb", export_format="GLB", use_selection=True, export_animations=False,
              export_skins=False, export_yup=True, export_apply=False, export_image_format=image_format,
              export_image_quality=int(F.cfg.get("img_q", 88)), export_texcoords=True, export_normals=True, export_tangents=False,
              export_attributes=True, export_extras=True, export_materials="EXPORT")
    bpy.ops.export_scene.gltf(**kw)
    stats["glb_kb"] = round(os.path.getsize(OUT + sid + LOD_SUFFIX + ".glb") / 1024)
    if LOD:
        print("FISHSTATS " + json.dumps(stats, ensure_ascii=False))
        return
    print("FISHSTATS " + json.dumps(stats, ensure_ascii=False))
    # debug overlay of the analysis
    dbg = F.src.copy()
    dbg[F.body & ~erode(F.body, 2)] = (0, 1, 1)
    for m in F.median:
        dbg[m & ~erode(m, 2)] = (1, 0, 1)
    if F.pect is not None:
        dbg[F.pect & ~erode(F.pect, 2)] = (1, 1, 0)
    for (ex, ey, r) in F.eyes:
        yy, xx = np.ogrid[0:F.H, 0:F.W]
        ring = np.abs(np.hypot(xx - ex, yy - ey) - r) < 1.5
        dbg[ring] = (0, 1, 0)
    im = bpy.data.images.new(sid + "_dbg", F.W, F.H)
    im.pixels.foreach_set(np.concatenate([dbg[::-1], np.ones((F.H, F.W, 1), np.float32)], -1).ravel())
    im.filepath_raw = ROOT + "scripts/fishgen/logs/" + sid + "_analysis.png"
    im.file_format = "PNG"
    im.save()


# ============================================================================
# ぼやけ修正（2026-12-23、listwide-fix12）：atlas=1 のままベイク時に素材写真を
# 約1/2へ縮小していた種のうち、素材が 1500px 以上ある種は atlas=2 へ上げる。
# 背腹バンドの UV 引き伸ばし（A6）は構造変更のため今回は対象外。
# 容量は増えるが、2026-12-21 の本人判断（風船感改善では容量引き上げ可）に沿う。
# ============================================================================
SPECIES["aonomehata"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["buri"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["coelacanth"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["dangouo"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["gomamongara"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["higehagi"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["hounenneso"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["irobudai"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["isaki"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["ishigakidai"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["kajika"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["kihada"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["madai"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["magochi"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["musujikoshoudai"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["napoleon"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["shiira"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2
SPECIES["suzuki"]["atlas"] = 2  # 2026-12-23 ぼやけ修正：atlas 1→2


SPECIES["wanitokagegisu"]["loose_mask"] = True  # 2026-12-23 listwide-fix12：背ビレ（と臀ビレ）の膜が背景に近く素材マスクから脱落していたため、loose_mask で拾う（構築後にレンダーで確認）


if __name__ == "__main__":
    ids = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(SPECIES)
    for sid in ids:
        try:
            make(sid)
        except Exception as e:
            import traceback
            traceback.print_exc()
            print("FISHFAIL", sid, e)
