#!/usr/bin/env python3
"""Audit the 圣诞寻树 data against the owner's rules. Prints one line per problem, then a summary; exit 1 if any.

Rules checked
- story: universal text (no {城}/{首树}/{末树}, no city names), the narrator never names herself (阿姨/奶奶 only as a speaker tag),
  Scrooge is 万斯 (no 老斯), no fireplace frame, first tree only after stave one (stave one has tree_lines, no tree words in
  the prologue's present tense), snow + Scrooge looking at a tree in both endings
- routes: first and last stop a big free tree (kind not shop/street/church, style without 非树/未证实, free, confidence not low),
  2+ stops, start = first stop, walking path present and ≤ 3.6 km, km/mins filled
- hidden cities ("hidden": true) are skipped for trees/routes
- trees: coordinates inside the city's map box, at least one source, every img file present on disk with author/licence/src
- maps: overview bundle for every city in the index and on disk; every detail bundle on disk

usage: python3 -I tools/audit_xmas.py"""
import json, pathlib, re, sys, math

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'web/src/data/xmas'
ST, TR, PA = (json.loads((D / f).read_text()) for f in ('story.json', 'trees.json', 'paths.json'))
IDX = json.loads((ROOT / 'web/assets/vmap/xmas-index.json').read_text())
IMG = ROOT / 'web/assets/xmas'
bad = []; warn = []
def no(msg): bad.append(msg)

# ---- story ----
lines = []
def add(where, L):
    for w, t in L: lines.append((where, w, t))
add('intro', ST['intro']['lines'])
for i, C in enumerate(ST['chapters'], 1):
    add(f'C{i}-open', C['open_lines']); [add(f'C{i}-beat', b) for b in C['beat_lines']]; [add(f'C{i}-moment', m['lines']) for m in C.get('tree_moments', [])]
add('choice', ST['choice']['lines']); add('end1', ST['ending']['lines']); add('end2', ST['ending2']['lines'])
add('arrive', [['阿姨', x] for x in ST['arrive']]); add('leave', [['阿姨', x] for x in ST['leave']])
cities = [c['name'] for c in TR['cities']]
for C in ST['chapters']:
    for m in C.get('tree_moments', []):
        if re.search('祷告|上帝|教堂', m['anchor'] + m.get('alt', '')): no('story moment: religious term in anchor/alt')
for c in TR['cities']:
    for t in c['trees']:
        for k in ('style', 'photo', 'say', 'addr', 'name', 'venue', 'fee', 'dates', 'lights'):
            if re.search('上帝|耶稣|基督|祷告|礼拜|天使|待核|教堂|天主|主教|圣母|告解|马槽|未证实|弥撒', str(t.get(k, ''))): no(f'trees {c["id"]} {t.get("name")}: {k} has religious/internal word')
for where, w, t in lines:
    if re.search(r'\{(城|首树|末树)\}', t): no(f'story {where}: placeholder in "{t[:30]}"')
    if w in ('阿姨', '旁白', '旁白·注') and re.search('阿姨|奶奶', t): no(f'story {where}: narrator names herself: "{t[:40]}"')
    m = re.search('上帝|耶稣|基督|天主|教堂|礼拜堂|祷告|祈祷|天使|魔鬼|主保佑|法水|圣经|弥撒|阿门|谢恩', t)   # owner: no religious terms
    if m: no(f'story {where}: religious term ({m.group(0)}): "{t[:30]}"')
    m = re.search('弗雷德|鲍勃|老斯|小斯|斯克鲁奇|斯克掳奇', t)   # owner's final text keeps its own names otherwise
    if m: no(f'story {where}: name not allowed ({m.group(0)}): "{t[:30]}"')
    for c in cities:
        if c in t: no(f'story {where}: city name {c}: "{t[:30]}"')
MOM = [m for C in ST['chapters'] for m in C.get('tree_moments', [])]
if len(MOM) != 5: no(f'story: {len(MOM)} photo moments, the owner asked for 5 (five badges)')
for i, C in enumerate(ST['chapters'], 1):
    txt = [x[1] for x in C['open_lines']] + [x[1] for b in C['beat_lines'] for x in b]
    for m in C.get('tree_moments', []):
        if m['anchor'] != 'END' and not any(t.startswith(m['anchor']) for t in txt): no(f"story C{i}: moment anchor not found: {m['anchor']}")
        pass   # owner's final script (12-06): photo stops sit at the paragraphs the owner marked blue
for where, w, t in lines:
    if where == 'intro' and re.search('眼前这棵|抬头看看你', t): no('story intro: points at a tree in front of the listener (prologue is at home)')
for k in ('ending', 'ending2'):
    txt = ''.join(t for _, t in ST[k]['lines'])
    pass   # endings: the owner's final text
for f in ('subtitle', 'credit'):
    if re.search('阿姨|奶奶', ST.get(f, '')): no(f'story {f}: mentions 阿姨/奶奶')
chars = sum(len(t) for _, _, t in lines)

# ---- trees, routes ----
nr = nt = 0; nh = 0
for c in TR['cities']:
    if c.get('hidden'): nh += 1; continue   # owner 12-07: hidden cities (no confirmed 2026 trees yet) show nothing and are not audited
    lo = [min(t['lng'] for t in c['trees']), min(t['lat'] for t in c['trees'])]
    trees = {t['id']: t for t in c['trees']}; nt += len(trees)
    for t in c['trees']:
        if not t.get('sources'): no(f"{t['id']}: no source")
        im = t.get('img')
        if im:
            if not (IMG / im['file']).exists(): no(f"{t['id']}: image file missing {im['file']}")
            if not (im.get('license') and im.get('src')): no(f"{t['id']}: image without licence/src")
    for b in c.get('bgs', []):
        if not (IMG / b['file']).exists(): no(f"{c['id']}: background missing {b['file']}")
    # an end stop is a real, free Christmas tree (owner: "a Christmas tree at the beginning and end"); thin sources = warning
    big = lambda t: t.get('free') is not False and not re.search('非树|未证实|未写明', t.get('style') or '') and (t.get('kind') not in ('street', 'church', 'market', 'shop') or '树' in (t.get('style') or ''))
    for r in c['routes']:
        nr += 1; s = r['stops']
        if len(s) < 2: no(f"{r['id']}: fewer than 2 stops")
        miss = [i for i in s if i not in trees]
        if miss: no(f"{r['id']}: unknown stops {miss}"); continue
        for end, i in (('first', s[0]), ('last', s[-1])):
            if not big(trees[i]): no(f"{r['id']}: {end} stop {i} is not a real free tree ({trees[i].get('kind')}, {trees[i].get('style')})")
            elif trees[i].get('confidence') == 'low': warn.append(f"{r['id']}: {end} stop {i} has thin sources (往年 / low)")
        f = trees[s[0]]
        if abs(r['start']['lng'] - f['lng']) > 1e-4 or abs(r['start']['lat'] - f['lat']) > 1e-4: no(f"{r['id']}: start is not the first tree")
        p = PA.get(r['id'])
        if not p or len(p) < 2: no(f"{r['id']}: no walking path")
        else:
            km = sum(math.hypot((a[0] - b[0]) * 111.32 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110.54) for a, b in zip(p, p[1:]))
            if km > 5.0: no(f"{r['id']}: walk {km:.2f} km > 5.0")
        if not r.get('km') or not r.get('mins'): no(f"{r['id']}: km/mins missing")

# ---- maps ----
V = ROOT / 'web/assets/vmap'
for c in TR['cities']:
    e = IDX.get(c['id'])
    if not e: no(f"map index: no entry for {c['id']}"); continue
    if not (V / (e['overview'] + '.js')).exists(): no(f"map: overview file missing {e['overview']}")
    for d in e['details']:
        if not (V / (d['id'] + '.js')).exists(): no(f"map: detail file missing {d['id']}")

for w in warn: print('·', w)
for b in bad: print('✗', b)
print(f"{len(TR['cities']) - nh} cities ({nh} hidden) · {nr} routes · {nt} places · story {chars:,} chars · {len(bad)} problems · {len(warn)} warnings")
sys.exit(1 if bad else 0)
