"""末世「卷进去」的六张底图，全是算出来的，没有外来素材。python3 bake.py（要 numpy、scipy、Pillow）
   crumple.webp  R、G 折面往哪边斜  B 高低       —— 四层折：大、中、细、碎，越大越软
   ridge.webp    棱上那一道细亮线
   shade.webp    R 棱（同上，低清）  G 左上来光的影子  B 凹处的暗
   wet.webp      R 雨水几时洇到这里（255 到不了）  G 往下淌的墨道  B 水渍的边
   tear.webp     左右两半各三个通道：六块纸，各自到撕口还有多远（128 = 撕口，1 格 = 0.4 像素），无损
   fibre.webp    撕口两边的短纤维，一根根画的"""
import numpy as np, os
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree
O = os.path.dirname(os.path.abspath(__file__)); W, H, K = 390, 844, 1.5
w, h = int(W * K), int(H * K); Y, X = np.mgrid[0:h, 0:w].astype('f4') / K
R = np.random.default_rng(11)
def noise(f, r=R, sx=1, sy=1):
    u = X / W * f * sx; v = Y / W * f * sy; g = r.random((int(v.max()) + 3, int(u.max()) + 3)).astype('f4'); i = u.astype(int); j = v.astype(int); a = u - i; b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b)
    return (g[j, i] * (1 - a) + g[j, i + 1] * a) * (1 - b) + (g[j + 1, i] * (1 - a) + g[j + 1, i + 1] * a) * b - .5
def fbm(f, n=4, **k): return sum(noise(f * 2 ** i, **k) * .5 ** i for i in range(n))
def blur(a, r):
    q = max(1, int(round(r * K)))
    for _ in range(2):
        for ax in (0, 1):
            p = np.pad(a, [(q + 1, q) if i == ax else (0, 0) for i in (0, 1)], 'edge').cumsum(ax, dtype='f8'); a = ((p.take(range(2 * q + 1, p.shape[ax]), ax) - p.take(range(0, p.shape[ax] - 2 * q - 1), ax)) / (2 * q + 1)).astype('f4')
    return a
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
# 湿纸：大折里有中折、细折。三样东西让它不像石头：折是顺着一个方向拉长的（石头的面才是四四方方一块块）；面是软的，越大的折越软；有的地方密、有的地方平
def folds(cell, warp, soft, ang, st):
    n = int((W + 80) * (H + 80) / cell ** 2 * 1.3); t = ang + .38 * fbm(2.2, 2); wx, wy = warp * (noise(4) * 2 + noise(11)), warp * (noise(4) * 2 + noise(11)); x, y = X - W / 2 + wx, Y - H / 2 + wy
    u, v = (x * np.cos(t) + y * np.sin(t)) / st, (y * np.cos(t) - x * np.sin(t)) * st ** .5; hw, hh = np.abs(u).max() + 30, np.abs(v).max() + 30
    def f1():
        P = np.stack([R.uniform(-hw, hw, int(n * (4 * hw * hh) / (W * H))), R.uniform(-hh, hh, int(n * (4 * hw * hh) / (W * H)))], 1); d = cKDTree(np.c_[P, R.uniform(0, cell * .5, len(P))]).query(np.c_[u.ravel(), v.ravel(), np.zeros(u.size)], workers=-1)[0]; return (d.reshape(X.shape) ** 2).astype('f4')
    raw = (f1() - f1()) / cell; return raw, blur(raw, soft) if soft else raw
def dens(f, a, b): return a + (b - a) * sm(-.22, .28, fbm(f, 2))
LV = [(118, 7, 6., .95, 1.45, .115, 1.), (56, 4, 2.6, .70, 1.6, .115, dens(4, .45, 1.2)), (27, 2.5, 1.2, 1.15, 1.7, .105, dens(5, .15, 1.35)), (13, 3, .7, .6, 1.6, .07, dens(6, 0., 1.4))]
z = np.zeros_like(X); line = np.zeros_like(X)
for i, (cell, warp, soft, ang, st, k, m) in enumerate(LV):
    raw, q = folds(cell, warp, soft, ang, st); z = z + q * k * m; ry, rx = np.gradient(raw * k * m, 1 / K); l = -(np.gradient(rx, 1 / K, axis=1) + np.gradient(ry, 1 / K, axis=0)); pass
    line = np.maximum(line, sm(.10, .55, l) * [1., .85, .6, .4][i])  # 只有凸的那道棱才亮，一个像素宽
gy, gx = np.gradient(z, 1 / K); sl = np.hypot(gx, gy); lim = .8 * np.tanh(sl / .8) / np.maximum(sl, 1e-6); gx *= lim; gy *= lim
print('高低', z.std(), '斜', sl.mean(), z.min(), z.max())
z = z - blur(z, 60)
enc = lambda a, k: np.clip(a * k + 128, 0, 255).astype('u1')
def save(n, a, q=88): Image.fromarray(np.stack(a, -1)).save(os.path.join(O, n), quality=q, method=6)
def gray(n, a, k, q): Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).resize((int(W * k), int(H * k)), Image.LANCZOS).convert('RGB').save(os.path.join(O, n), quality=q, method=6)
save('crumple.webp', [enc(gx, 105), enc(gy, 105), enc(z, 3.2)], 90)
line = np.clip(line * np.clip(.62 + 1.9 * fbm(9, 3), .12, 1.), 0, 1); gray('ridge.webp', line, 2, 82)
# 影子只留一点点，宽而虚；凹处稍微暗
sh = np.zeros_like(z); lx, ly = -.66, -.75; rise = .42
for i in range(1, 30):
    t = i * 1.3; dx, dy = int(round(lx * t * K)), int(round(ly * t * K)); q = z[np.clip(np.arange(h) + dy, 0, h - 1)][:, np.clip(np.arange(w) + dx, 0, w - 1)]; sh = np.maximum(sh, np.clip((q - z - t * rise) / (3. + t * .2), 0, 1))
ao = np.clip((blur(z, 5) - z) * .13 + (blur(z, 16) - z) * .035, 0, 1)
save('shade.webp', [(line * 255).astype('u1'), ((1 - blur(sh, 1.5)) * 255).astype('u1'), ((1 - ao) * 255).astype('u1')])
# 雨：第一滴落在封面上（0.50, 0.36），后面越来越密；t 是 0～1 的整段时间
drops = [(.45, .40, .13, 108), (.80, .20, .26, 74), (.20, .53, .33, 66), (.66, .60, .38, 78), (.10, .13, .42, 84), (.38, .17, .47, 70), (.93, .47, .50, 80), (.30, .78, .52, 90), (.74, .83, .56, 96), (.05, .69, .58, 74), (.55, .46, .60, 80), (.98, .73, .62, 84), (.50, .95, .64, 100), (.12, .93, .66, 84), (.60, .06, .68, 84), (.05, .35, .60, 74), (.95, .05, .66, 70), (.90, .97, .7, 80), (.80, .71, .48, 72)]
for i in range(70): drops.append((R.random(), R.random(), .30 + .5 * (i / 70) ** .7, R.uniform(5, 20)))
arr = np.full_like(z, 9.); edge = np.zeros_like(z); nn = fbm(7, 5); n2 = fbm(30, 3); fold = blur(np.clip(-z, 0, 20), 2) * 1.1
for (a, b, t0, r) in drops:
    dx, dy = X - a * W, Y - b * H; dd = np.hypot(dx, dy * np.where(dy > 0, .72, 1.05)); rr = dd * (1 + nn * .95 + n2 * .16) - fold * (r / 80); q = np.clip(rr / r, 0, 9)
    t = np.where(q < 1, t0 + (.13 if r == 108 else .30 * (r / 90)) * q ** 1.7, 9.); arr = np.minimum(arr, t); e = np.exp(-((q - .965) / (2.0 / r + .012)) ** 2) + .42 * np.exp(-((q - .70 - nn * .1) / (2.6 / r + .02)) ** 2) + .22 * np.exp(-((q - .42 + nn * .12) / (3 / r + .02)) ** 2); edge = np.maximum(edge, e * np.clip(.7 + 1.5 * n2, .25, 1))
run = np.zeros_like(z); 
for i in range(130): # 墨道：从某处起，被折面带着歪，越往下越细，末端积一滴
    x0 = R.uniform(0, W); y0 = R.uniform(-30, H * .92); L = R.uniform(40, 230) * (1 if R.random() < .7 else 1.6); ww = R.uniform(.7, 2.6); wob = R.uniform(-.06, .06); ph = R.uniform(0, 9); v = (Y - y0) / L; cx = x0 + wob * (Y - y0) + 3.2 * np.sin(Y * .035 + ph) + 1.4 * np.sin(Y * .11 + ph * 3); wd = ww * (1.25 - .75 * np.clip(v, 0, 1)) + 1.1 * np.exp(-((v - .97) * L / 5) ** 2); d = np.abs(X - cx) / wd
    run = np.maximum(run, np.exp(-d ** 2) * (v > 0) * (v < 1) * (.45 + .55 * np.clip(v, 0, 1)) * sm(0, .3, v) * sm(1, .985, v))
save('wet.webp', [np.clip(arr * 255, 0, 255).astype('u1'), (run * 255).astype('u1'), (np.clip(edge, 0, 1) * 255).astype('u1')], 90)
# 六块纸：撕口的走向只留大弯和中等的缺口，细的那层交给纤维。距离要原样存（有损压缩会把它压成一格一格的）
seeds = [(.16, .10), (.80, .07), (-.02, .50), (1.04, .42), (.20, .97), (.84, .93)]; wx = X + 46 * fbm(3, 3) + 13 * noise(18) + 5 * noise(40); wy = Y + 46 * fbm(3, 3) + 13 * noise(18) + 5 * noise(40)
ds = np.stack([np.hypot(wx - a * W, (wy - b * H) * .86) - o for (a, b), o in zip(seeds, [0, 0, 26, 18, 0, 0])]); 
# 「开始游戏」四个字那一块归左下那片纸：裂口往右绕开「戏」字，从按钮右头过去
ds[4] -= 130 * np.exp(-((X / W - .54) / .15) ** 4 - ((Y / H - .925) / .06) ** 4); srt = []
for i in range(6): srt.append((lambda q: q / np.maximum(blur(np.hypot(*np.gradient(blur(q, 6), 1 / K)), 6), .25))((np.min(np.delete(ds, i, 0), 0) - ds[i]) * .5))
enc2 = lambda a: Image.fromarray(np.clip(blur(a, .7) * 2.5 + 128, 0, 255).astype('u1')).resize((W, H), Image.BILINEAR); L = np.stack([enc2(srt[i]) for i in range(3)], -1); Q = np.stack([enc2(srt[i]) for i in range(3, 6)], -1)
Image.fromarray(np.concatenate([L, Q], 1)).save(os.path.join(O, 'tear.webp'), lossless=True, method=6)
# 撕口的短纤维：一根根真的画出来，跨在撕口两边，长短、粗细、弯度都不一样；两头细
seam = np.max(np.stack(srt), 0); k = 2.5; S = 2; im = Image.new('L', (int(W * k * S), int(H * k * S))); dr = ImageDraw.Draw(im); gy2, gx2 = np.gradient(blur(seam, 1.5)); py, px = np.nonzero((np.abs(seam) < .55) & (np.hypot(gy2, gx2) > .25 / K)); pick = R.integers(0, len(py), int(len(py) * 3.4)); clump = noise(60)
for j in pick:
    a, b = py[j], px[j]; n = np.arctan2(gy2[a, b], gx2[a, b]) + R.normal(0, .75); l = R.gamma(1.7, .62) * (1 + 1.3 * clump[a, b]); long = R.random() < .05; l = min(max(l * R.uniform(2, 4.5) if long else l, .5), 8); bend = R.normal(0, .35); x, y = b / K, a / K; pts = [(x, y)]; pt2 = [(x, y)]
    for s in range(4): pts.append((pts[-1][0] + np.cos(n + bend * s) * l / 4, pts[-1][1] + np.sin(n + bend * s) * l / 4)); pt2.append((pt2[-1][0] - np.cos(n - bend * s) * l / 4, pt2[-1][1] - np.sin(n - bend * s) * l / 4))
    v = 1. if long else R.uniform(.45, .85)
    for q in (pts, pt2):
        for s in range(4): dr.line([tuple(c * k * S for c in q[s]), tuple(c * k * S for c in q[s + 1])], fill=int(255 * v * (1 - s * .09)), width=[2, 2, 2, 1][s])
im.resize((int(W * k), int(H * k)), Image.LANCZOS).convert('RGB').save(os.path.join(O, 'fibre.webp'), quality=90, method=6)
if os.environ.get('SEE'):
    n = np.stack([-gx, -gy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); l = np.array([-.55, -.6, .58]); l /= np.linalg.norm(l); s = .45 + .5 * ((n * l).sum(-1) - .58) + .3 * line - .1 * ao
    G = lambda a: np.repeat((np.clip(a, 0, 1) * 255).astype('u1')[..., None], 3, -1)
    Image.fromarray(np.concatenate([G(s), G(line), np.stack([np.clip(arr, 0, 1) * 255, run * 255, np.clip(edge, 0, 1) * 255], -1).astype('u1'), G(np.argmin(ds, 0) / 5)], 1)).save(os.environ['SEE'])
