"""python3 tile.py <场景烘好的目录>：写 tile.webp（细纹理，三张灰度）、light.webp（光图）、scene.bin（顶点）。全部程序生成，没有用别人的素材。"""
import sys, json, numpy as np, os
from PIL import Image
from scipy import ndimage as ND
here = os.path.dirname(os.path.abspath(__file__)); bk = sys.argv[1]; N = 1024; rg = np.random.default_rng(5)
fx = np.fft.fftfreq(N)[None] * N; fy = np.fft.fftfreq(N)[:, None] * N
def noise(beta, sx=1, sy=1, lo=1, hi=1e9):
    r = np.hypot(fx * sx, fy * sy); r[0, 0] = 1; a = r ** -beta * (r >= lo) * (r <= hi); a[0, 0] = 0; n = np.fft.ifft2(np.fft.fft2(rg.standard_normal((N, N))) * a).real; return (n - n.mean()) / n.std()
G = lambda a, s: ND.gaussian_filter(a, s, mode='wrap'); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
emb = lambda h, k: (np.roll(h, (2, 2), (0, 1)) - h) * -k   # 光从左上来
# 灰泥墙：抹子印、返潮、起皮露砖
h = noise(1.1, 1, 1.6, 4) * .5 + noise(.4, lo=60, hi=400) * .25; blot = noise(1.9); peel = ss(1.5, 1.62, noise(1.7, lo=2) + noise(.9, lo=20) * .22)
yy, xx = np.mgrid[0:N, 0:N]; row = yy // 32; bx = (xx + (row % 2) * 64) % 128; mort = ((yy % 32) < 4) | (bx < 4); br = .72 + .1 * rg.random((32, 9))[row % 32, ((xx + (row % 2) * 64) // 128) % 8]; brick = G(np.where(mort, 1.0, br), .8) + noise(.5, lo=40) * .03
crk = np.abs(noise(1.4, lo=3)); crk = (1 - ss(.0, .018, crk)) * ss(.6, 1.6, noise(1.6))
wall = 1 + emb(G(h, 1), .10) + blot * .055 - crk * .16 + noise(.3, lo=120) * .02
edge = ND.maximum_filter(peel, 7, mode='wrap') - peel; wall = wall * (1 - peel) + brick * .92 * peel - np.roll(edge, (3, 3), (0, 1)) * .3 * (1 - peel) + emb(G(peel, 1.2), 1.1)
# 石板地：错缝、磨圆的边、积水
g = np.zeros((N, N)); y = 0; tone = np.zeros((N, N)); hs = [128, 160, 112, 144, 176, 128, 176]
for i, hh in enumerate(hs):
    x = int(rg.integers(0, 200)); x0 = x
    while x < x0 + N:
        w = int(rg.integers(190, 330)); w = w if x0 + N - x - w > 150 else x0 + N - x
        X = (np.arange(x, x + w)) % N; Y = np.arange(y, y + hh); dx = np.minimum(np.arange(w), w - 1 - np.arange(w))[None]; dy = np.minimum(np.arange(hh), hh - 1 - np.arange(hh))[:, None]; d = np.minimum(dx, dy) + noise(1, lo=8)[:hh, :w] * 1.6; g[np.ix_(Y, X)] = ss(0, 6, d); tone[np.ix_(Y, X)] = rg.normal(0, .09); x += w
    y += hh
st = noise(1, lo=6) * .06 + noise(.4, lo=80) * .06; stone = (1 + tone + st + emb(G(noise(1.2, lo=8), 1), .06)) * (.55 + .45 * g) + emb(G(g, 1.5), .28)
wet = np.clip(.5 + noise(1.7, lo=1.5) * .3 + (1 - g) * .12 - tone * 1.2, 0, 1)
# 木纹：横向是顺纹
wv = noise(1.2, .06, 1, 2); wd = 1 + .16 * np.sin(wv * 5 + noise(1.3, .1, 1) * 2) * .6 + noise(.7, .03, 1, 12) * .09; wd = np.clip(wd, .3, 1.7)
put = lambda a: (np.clip(a * .5, 0, 1) * 255).astype(np.uint8)
Image.fromarray(np.dstack([put(wall), put(stone), put(wd)])).save(here + '/tile.webp', quality=84, method=6); Image.fromarray(np.dstack([(wet * 255).astype(np.uint8)] * 3)).resize((512, 512)).convert('L').save(here + '/wet.webp', quality=80)
MAT = dict(wall=0, ground=1, stone=2, wood=3, frame=4, glass=5, glow=6, door=7, tile=8, metal=9, bamboo=10); meta = {'mesh': [], 'lm': {}}; buf = b''; 
sets = {1: [['c0', 'c1', 'c2'], ['c3', 'c4', 'c5'], ['sky', 'glow', 'win']], 2: [['scr', 'sky', 'glow'], ['door', 'lamp', 'lamp']]}
hh = {1: 750 + 16, 2: 0}
for w in (1, 2):
    J = json.load(open(f'{bk}/w{w}.json')); A = [[np.load(f'{bk}/w{w}-{n}.npy') for n in s] for s in sets[w]]; use = int(max(c[1] for f in J['F'] for c in f[3]) * 1024) + 3; hh[w] = use; ms = []
    for s, a in zip(sets[w], A):
        for n, q in zip(s, a): meta['lm'][f'{w}{n}'] = float(max(np.percentile(q[q > 0], 99.9), 1e-4))
    F = sorted(J['F'], key=lambda f: min(p[2] for p in f[1])); V = []; 
    for m, v, n, u in F:
        flag = m.startswith('flag'); mz = sum(p[2] for p in v) / 4; mx = sum(p[0] for p in v) / 4; mi = 11 + int(m[4]) if flag else MAT[m] if m != 'wall' else 16 + (1 if abs(n[2]) and abs(mx) < 700 else [0, 1, 2, 3][sum(mz > q for q in (900, 1880, 2700))] if mx < 0 else [2, 0, 3, 1][sum(mz > q for q in (640, 1560, 2520))]); sh = [1, .8, .8, 1.12, .7][[(0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, -1, 0), (0, 1, 0)].index(tuple(n))]
        for j in (0, 1, 2, 0, 2, 3): x, y, z = v[j]; V.append([x, y, z, u[j][0], u[j][1], mi, [0, 1, 1, 2, 2][[(0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, -1, 0), (0, 1, 0)].index(tuple(n))], j])
    V = np.array(V, np.float32); meta['mesh'].append([len(buf) // 32, len(V)]); buf += V.tobytes(); globals()[f'A{w}'] = A
# 五张光图拼进一张 2048×2048：左列两张，右列三张
L = np.zeros((2048, 2048, 3), np.uint8); at = [(0, 0), (0, hh[1]), (1024, 0), (1024, hh[1]), (1024, hh[1] + hh[2])]; meta['off'] = at; k = 0; print('高', hh)
assert hh[1] * 2 <= 2048 and hh[1] + hh[2] * 2 <= 2048
for w in (1, 2):
    for s, a in zip(sets[w], globals()[f'A{w}']):
        X, Y = at[k]; k += 1
        for c in range(3): L[Y:Y + hh[w], X:X + 1024, c] = (np.sqrt(np.clip(a[c][:hh[w]] / meta['lm'][f'{w}{s[c]}'], 0, 1)) * 255).astype(np.uint8)
Image.fromarray(L).save(here + '/light.webp', quality=88, method=6); open(here + '/scene.bin', 'wb').write(buf); json.dump(meta, open(here + '/scene.json', 'w')); print(meta, len(buf)); os.system('ls -la ' + here)
