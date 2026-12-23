"""make.js 画好以后叫它：压成 webp，解开来逐张核对数字，量体积，写 manifest.json。要 Pillow 和 numpy。
   pack.py set 目录 套名 每套最多多少KB [--keep] ｜ pack.py manifest 目录 ｜ pack.py sample 目录 套名 存到哪 1,9,17,20"""
import base64, io, json, os, shutil, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

KB, LIMIT_SIDE, LIMIT_MEM = 1024, 2048, 12e6


def lum(img, bg=0.0):
    a = np.asarray(img.convert('RGBA'), np.float32) / 255
    return (a[..., :3] @ np.array([.3, .59, .11], np.float32)) * a[..., 3] + bg * (1 - a[..., 3])


def warp(L, quad, w=64, h=80):
    """正面那个数字框（四个角）拉平。面是平的、又远，用透视变换。"""
    H, W = L.shape
    src = np.array([[0, 0], [w, 0], [w, h], [0, h]], float)
    dst = np.array(quad) * [W, H]
    A, b = [], []
    for (x, y), (u, v) in zip(src, dst):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    m = np.append(np.linalg.solve(np.array(A), np.array(b)), 1).reshape(3, 3)
    gy, gx = np.mgrid[0:h, 0:w] + .5
    p = m @ np.stack([gx.ravel(), gy.ravel(), np.ones(w * h)])
    x, y = np.clip(p[0] / p[2] - .5, 0, W - 1.01), np.clip(p[1] / p[2] - .5, 0, H - 1.01)
    i, j, fx, fy = x.astype(int), y.astype(int), x % 1, y % 1
    return ((L[j, i] * (1 - fx) + L[j, i + 1] * fx) * (1 - fy) + (L[j + 1, i] * (1 - fx) + L[j + 1, i + 1] * fx) * fy).reshape(h, w)


# 只比这一面三角形以内的：外面是棱和隔壁的数
_v, _u = np.mgrid[0:80, 0:64] + .5
_u, _v = _u / 64 * .64 - .32, .4 - _v / 80 * .8
INSIDE = np.maximum(-_v, np.maximum(.866 * _u + .5 * _v, -.866 * _u + .5 * _v)) < .235


def norm(a):
    a = a[INSIDE]
    a = a - a.mean()
    return a / (np.linalg.norm(a) or 1)


def read(L, quad, tpl):
    """看图认数：和二十个数字的样子各比一遍，最像的那个。回 (数, 像多少, 比第二名多多少)"""
    v = norm(warp(L, quad))
    s = [abs(float((v * t).sum())) for t in tpl]   # 有的是亮底黑字，有的是黑底亮字
    o = np.argsort(s)[::-1]
    return int(o[0]) + 1, s[o[0]], s[o[0]] - s[o[1]]


def shrink(job, raw, top):
    """从好到差试，第一个装得下的就用。静止图看得久，质量高一截。"""
    ims = [(s, Image.fromarray(np.fromfile(f"{raw}/{s['name']}.rgba", np.uint8).reshape(s['h'], s['w'], 4), 'RGBA')) for s in job['sheets']]

    def enc(a):
        b = io.BytesIO()
        a[0].save(b, 'webp', quality=a[1], alpha_quality=a[2], method=6)
        return b.getvalue()

    with ThreadPoolExecutor(4) as pool:
        qs, lo, hi, best = list(range(16, 49, 4)), 0, 8, None
        while lo <= hi:   # 质量越高越大，二分着找
            k = (lo + hi) // 2
            q = qs[k]
            r = list(pool.map(enc, [(im, {'face': min(q + 24, 60), 'ground': 60}.get(s['kind'], q), 100 if s['kind'] == 'ground' else 90) for s, im in ims]))
            if sum(map(len, r)) <= top * KB:
                best, lo = (q, r), k + 1
            else:
                hi = k - 1
    q, r = best or (q, r)
    return q, r


def pack(out, name, top, keep):
    d, raw = os.path.join(out, name), os.path.join(out, name, '.raw')
    job = json.load(open(raw + '/job.json'))
    c, cols = job['cell'], job['cols']
    tpl = []
    for g in job['glyphs']:
        a = np.frombuffer(base64.b64decode(g['d']), np.uint8).reshape(g['h'], g['w']).astype(np.float32)
        a = a.reshape(80, 2, 64, 2).mean((1, 3))
        tpl.append(norm(np.clip((a - 127.5) / 12 + .5, 0, 1)))
    man = {'loop': {'sheets': ['loop.webp'], 'frames': job['LOOP'], 'cols': cols}, 'land': {}, 'face': {}}
    size, mem, bad, worst, seen = {}, {}, [], [9, 9, ''], 0
    q, files = shrink(job, raw, top)
    if sum(map(len, files)) > top * KB:
        bad.append(f'压到最低还是超过 {top} KB')
    for s, data in zip(job['sheets'], files):
        f = f"{d}/{s['name']}.webp"
        open(f, 'wb').write(data)
        size[s['name']], mem[s['name']] = os.path.getsize(f), s['w'] * s['h'] * 4
        if max(s['w'], s['h']) > LIMIT_SIDE or mem[s['name']] > LIMIT_MEM:
            bad.append(f"{s['name']} 太大 {s['w']}x{s['h']}")
        back = Image.open(f).convert('RGBA')
        L = lum(back)
        cell = lambda i: L[i // cols * c:i // cols * c + c, i % cols * c:i % cols * c + c]
        # 四边必须全透明
        A = np.asarray(back)[..., 3]
        rows = s['h'] // c
        edge = max(int(A[[r * c for r in range(rows)] + [r * c + c - 1 for r in range(rows)]].max()), int(A[:, [k * c for k in range(s['w'] // c)] + [k * c + c - 1 for k in range(s['w'] // c)]].max()))
        if edge > 3:
            bad.append(f"{s['name']} 碰到格子边 {edge}")
        jobs = []
        if s['kind'] == 'land':
            n = s['n']
            man['land'][str(n)] = {'sheets': [s['name'] + '.webp'], 'frames': job['LAND'], 'cols': cols}
            jobs = [(job['LAND'] - 1, n)]
        elif s['kind'] == 'ground':
            man['ground'] = {'sheet': 'ground.webp', 'cols': cols, 'index': {n: i for i, n in enumerate(s['names'])}, 'loop': s['loop'], 'land': s['land']}
        elif s['kind'] == 'face':
            v = s['variant']
            for i, (n, luck) in enumerate(s['cells']):
                key = 'face' + (f'-luck{luck}' if v == 'luck' else f'-{v}' if v else '')
                man.setdefault(key, {})[str(luck if v == 'wait' else n)] = {'sheet': s['name'] + '.webp', 'index': i, 'cols': cols}
                if v != 'wait':
                    jobs.append((i, n))
        for i, n in jobs:
            seen += 1
            got, sc, gap = read(cell(i), job['quad'][n - 1], tpl)
            if got != n or s['front'][i] != n:
                bad.append(f"{s['name']} 第 {i} 格该是 {n}，看图是 {got}，算出来是 {s['front'][i]}")
            if gap < worst[1]:
                worst = [round(sc, 3), round(gap, 3), f"{s['name']}#{i}"]
    for z in job['seams'][:20]:
        if z['join'] > .002 or z['end'] > .002:
            bad.append(f"{z['n']} 接缝不对 {z}")
    if abs(job['seams'][20]['wrap'] - job['seams'][20]['loop']) > .02:
        bad.append('循环首尾接不上')
    grp = lambda t, p: sum(v for k, v in t.items() if k.startswith(p))
    rep = {'q': q, 'bytes': sum(size.values()), 'loop': size['loop'], 'land': grp(size, 'land'), 'landMax': max(v for k, v in size.items() if k.startswith('land')), 'face': grp(size, 'face'),
           'memMax': max(mem.values()), 'memAll': sum(mem.values()), 'memPlay': mem['loop'] + mem['land-1'] + mem['face'] + mem['ground'], 'checked': seen, 'worst': worst, 'bad': bad}
    json.dump({'cell': c, 'fps': job['fps'], **job['fit'], 'set': man, 'report': rep}, open(d + '/set.json', 'w'), ensure_ascii=False)
    if not keep:
        shutil.rmtree(raw)
    print(f"{name}: 质量 {q}，{rep['bytes'] / KB:.0f} KB（滚 {rep['loop'] / KB:.0f}，落 {rep['land'] / KB:.0f}，静止 {rep['face'] / KB:.0f}）核对 {seen} 张，最险 {worst}", *bad, sep='\n  ')
    return 1 if bad else 0


def manifest(out):
    sets, reps, head = {}, {}, None
    for n in sorted(os.listdir(out)):
        f = f'{out}/{n}/set.json'
        if not os.path.exists(f):
            continue
        j = json.load(open(f))
        h = {k: j[k] for k in ('cell', 'fps', 'fill', 'cy')}
        if head and head != h:
            sys.exit('各套的格子、帧率或骰子大小不一样，请全部重出')
        head = h
        sets[n], reps[n] = j['set'], j['report']
    json.dump({**head, 'sets': sets}, open(out + '/manifest.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(reps, open(out + '/report.json', 'w'), ensure_ascii=False, indent=1)
    bad = [n for n in reps if reps[n]['bad']]
    print(f"{len(sets)} 套，共 {sum(r['bytes'] for r in reps.values()) / KB / KB:.1f} MB，最大一套 {max(r['bytes'] for r in reps.values()) / KB:.0f} KB，核对 {sum(r['checked'] for r in reps.values())} 张，没过的：{bad or '无'}")
    return 1 if bad else 0


def sample(out, name, dst, nums):
    """从出好的一套里挑几个点数当样例"""
    m = json.load(open(out + '/manifest.json'))
    s = m['sets'][name]
    s['land'] = {n: s['land'][n] for n in nums}
    shutil.rmtree(dst, ignore_errors=True)
    os.makedirs(f'{dst}/{name}')
    files = set(s['loop']['sheets'] + [s['ground']['sheet']] + [f for v in s['land'].values() for f in v['sheets']] + [c['sheet'] for k, v in s.items() if k.startswith('face') for c in v.values()])
    for f in files:
        shutil.copy(f'{out}/{name}/{f}', f'{dst}/{name}/{f}')
    json.dump({**m, 'sets': {name: s}}, open(dst + '/manifest.json', 'w'), separators=(',', ':'))
    print(f"样例 {sum(os.path.getsize(f'{dst}/{name}/{f}') for f in files) / KB:.0f} KB")
    return 0


if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'sample':
        sys.exit(sample(a[2], a[3], a[4], a[5].split(',')))
    sys.exit(pack(a[2], a[3], int(a[4]), '--keep' in a) if a[1] == 'set' else manifest(a[2]))
