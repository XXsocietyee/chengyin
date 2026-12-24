"""末世「卷进去」的四张底图，全是算出来的，没有外来素材。python3 bake.py（要 numpy、Pillow），十来秒
   crumple.webp  R、G 折面往哪边斜  B 高低       —— 两套 Voronoi 距离平方相减：正好是一块块平面，棱是硬的
   shade.webp    R 折痕磨白  G 左上来光的影子  B 凹处的暗
   wet.webp      R 雨水几时洇到这里（255 到不了）  G 往下淌的墨道  B 水渍的边
   tear.webp     左右两半各三个通道：六块纸，各自到撕口还有多远（128 = 撕口，1 格 = 0.4 像素）"""
import numpy as np, os
from PIL import Image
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
def f1(n, x, y, wt, c0):
    P = np.stack([R.uniform(-40, W + 40, n), R.uniform(-40, H + 40, n)], 1); z = R.uniform(-wt, wt, n); d = np.full(X.shape, 1e9, 'f4')
    r = int((c0 * 3.2 + 30) * K)
    for (a, b), c in zip(P, z): i, j = int(a * K), int(b * K); q = np.s_[max(0, j - r):max(0, j + r), max(0, i - r):max(0, i + r)]; np.minimum(d[q], (x[q] - a) ** 2 + (y[q] - b) ** 2 + c, out=d[q])
    return d
def facets(cell, warp):
    n = int((W + 80) * (H + 80) / cell ** 2); x = X + warp * (noise(4) * 2 + noise(11)); y = Y + warp * (noise(4) * 2 + noise(11))
    return (f1(n, x, y, cell ** 2 * .3, cell) - f1(n, x, y, cell ** 2 * .3, cell)) / cell
A, B, C, D = facets(128, 9) * .20, facets(60, 5) * .19, facets(27, 3) * .13, facets(13, 1.5) * .06
z = A + B * np.clip(.8 + 1.4 * noise(5), .2, 1.3) + C * np.clip(.6 + 2 * noise(8), .05, 1.2) + D * np.clip(.2 + 2 * noise(6), 0, 1)
gy, gx = np.gradient(z, 1 / K); sl = np.hypot(gx, gy); lim = 1.15 * np.tanh(sl / 1.15) / np.maximum(sl, 1e-6); gx *= lim; gy *= lim
print('高低', z.std(), '斜', sl.mean(), z.min(), z.max())
z = z - blur(z, 60)
enc = lambda a, k: np.clip(a * k + 128, 0, 255).astype('u1')
def save(n, a, q=88): Image.fromarray(np.stack(a, -1)).save(os.path.join(O, n), quality=q, method=6)
save('crumple.webp', [enc(gx, 105), enc(gy, 105), enc(z, 3.2)], 92)
# 折痕：斜度突变的地方；凸棱磨得最白
lap = -(np.gradient(gx, 1 / K, axis=1) + np.gradient(gy, 1 / K, axis=0)); lap = blur(lap, .5)
cr = np.clip(sm(.05, .42, lap) + .35 * sm(.08, .5, -lap), 0, 1) * np.clip(.65 + 1.3 * fbm(24, 3), .1, 1)
# 影子：朝左上走，被挡住就暗；挡得越远越虚
sh = np.zeros_like(z); lx, ly = -.66, -.75; rise = .62
for i in range(1, 46):
    t = i * 1.15; dx, dy = int(round(lx * t * K)), int(round(ly * t * K)); q = z[np.clip(np.arange(h) + dy, 0, h - 1)][:, np.clip(np.arange(w) + dx, 0, w - 1)]; sh = np.maximum(sh, np.clip((q - z - t * rise) / (1.2 + t * .10), 0, 1))
ao = np.clip((blur(z, 7) - z) * .11 + (blur(z, 20) - z) * .035, 0, 1)
save('shade.webp', [(cr * 255).astype('u1'), ((1 - blur(sh, .5)) * 255).astype('u1'), ((1 - ao) * 255).astype('u1')])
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
# 六块纸
seeds = [(.16, .10), (.80, .07), (-.02, .50), (1.04, .42), (.20, .97), (.84, .93)]; wx = X + 46 * fbm(3, 3) + 13 * noise(18) + 6 * noise(40) + 2.6 * noise(110); wy = Y + 46 * fbm(3, 3) + 13 * noise(18) + 6 * noise(40) + 2.6 * noise(110)
ds = np.stack([np.hypot(wx - a * W, (wy - b * H) * .86) - o for (a, b), o in zip(seeds, [0, 0, 26, 18, 0, 0])]); srt = []
for i in range(6): srt.append((lambda q: q / np.maximum(blur(np.hypot(*np.gradient(blur(q, 6), 1 / K)), 6), .25))((np.min(np.delete(ds, i, 0), 0) - ds[i]) * .5))
enc2 = lambda a: np.clip(a * 2.5 + 128, 0, 255).astype('u1'); L = np.stack([enc2(srt[i]) for i in range(3)], -1); Q = np.stack([enc2(srt[i]) for i in range(3, 6)], -1)
Image.fromarray(np.concatenate([L, Q], 1)).save(os.path.join(O, 'tear.webp'), quality=94, method=6)
if os.environ.get('SEE'):
    n = np.stack([-gx, -gy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); l = np.array([-.55, -.6, .58]); l /= np.linalg.norm(l); s = np.clip((n * l).sum(-1), 0, 1) * (1 - sh * .8) * (1 - ao * .5)
    G = lambda a: np.repeat((np.clip(a, 0, 1) * 255).astype('u1')[..., None], 3, -1)
    Image.fromarray(np.concatenate([G(s), G(cr), np.stack([np.clip(arr, 0, 1) * 255, run * 255, np.clip(edge, 0, 1) * 255], -1).astype('u1'), G(np.argmin(ds, 0) / 5)], 1)).save(os.environ['SEE'])
