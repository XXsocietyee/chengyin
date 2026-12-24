"""湿石板的真几何：在镜头里每个像素一个顶点，高低、颜色、湿不湿都算在顶点上。长度单位和 lens.js 一样（眼高 9.6），1 约等于 10 厘米。"""
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
W, H = 390, 867; F = 603 * max(.72, H / 844); HOR = 200 + (H - 350) * .1; EYE = 9.6
PX = 1220 / 390; OW, OH = 1400, 3100; PADX = (OW / PX - W) / 2
rng = np.random.default_rng(1224)
_n = [rng.standard_normal((512, 512)).astype('f4') for _ in range(6)]
def noise(x, y, f, k=0):
    a = _n[k % 6]; return map_coordinates(a, [(y * f + k * 37.3) % 512, (x * f + k * 91.7) % 512], order=3 if f < 3 else 1, mode='grid-wrap', prefilter=False).astype('f4') * 1.6
def fbm(x, y, f, o=4, k=0, g=.5):
    s = 0; a = 1; c, d = np.cos(.6), np.sin(.6)
    for i in range(o): s = s + a * noise(x, y, f, k + i); x, y = c * x - d * y, d * x + c * y; f *= 2.03; a *= g
    return s
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def paving(x, y, th=np.radians(-17), ch=2.3, bw=4.0):
    """错缝石板。返回：石头编号、到边的距离、石头里的坐标"""
    c, s = np.cos(th), np.sin(th); u, v = c * x - s * y + 2000, s * x + c * y + 2000
    u = u + .035 * noise(x, y, .9, 1); v = v + .035 * noise(x, y, .9, 2)
    N = int(4000 / ch) + 40; M = int(4000 / bw) + 60
    cv = np.concatenate([[0], np.cumsum(ch * rng.choice([.78, 1, 1, 1.22], N))]); j = np.clip(np.searchsorted(cv, v) - 1, 0, N - 1)
    ws = bw * rng.uniform(.62, 1.4, (N, M)); cu = np.cumsum(ws, 1) - rng.uniform(0, bw, (N, 1)) - bw; BIG = 1e4
    flat = (cu + np.arange(N)[:, None] * BIG).ravel(); i = np.clip(np.searchsorted(flat, u + j * BIG) - 1, 0, flat.size - 2)
    a, b = flat[i] - j * BIG, flat[i + 1] - j * BIG; v0, v1 = cv[j], cv[j + 1]
    hx, hy = (b - a) / 2, (v1 - v0) / 2; px, py = u - (a + b) / 2, v - (v0 + v1) / 2; r = .16
    qx, qy = np.abs(px) - hx + r, np.abs(py) - hy + r
    e = r - (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0))
    return i, e.astype('f4'), px.astype('f4'), py.astype('f4')

T = 6.0; _p = rng.uniform(0, T, (int(T * T / .00055), 2)); _tree = cKDTree(_p, boxsize=T)
_k = rng.random(len(_p)); _c = np.where(_k < .20, .045, np.where(_k < .55, .17, np.where(_k < .9, .30, .52))) * rng.uniform(.75, 1.25, len(_p))
_warm = rng.normal(0, 1, len(_p)); _hh = rng.normal(0, 1, len(_p))
def crystals(x, y):
    d, i = _tree.query(np.stack([x % T, y % T], -1), k=1, workers=-1); return _c[i].astype('f4'), _warm[i].astype('f4'), _hh[i].astype('f4')

def surface(x, y, d):
    i, e, px, py = paving(x, y); R = np.random.default_rng(5).random((i.max() + 2, 8)).astype('f4'); r = R[i]
    a = r[:, 0] * 6.283; lx, ly = np.cos(a) * px - np.sin(a) * py + r[:, 1] * 97, np.sin(a) * px + np.cos(a) * py + r[:, 2] * 97
    far = np.clip(16 / d, 0, 1)
    # 崩边：边上的距离被中等大小的噪声啃掉
    chew = .05 * np.maximum(0, fbm(x, y, 2.2, 4, 0) - .35) + .012 * fbm(x, y, 9, 2, 3); big = .22 * ss(.95, 1.5, fbm(x, y, .75, 3, 4))
    ee = e - .045 - chew - big * ss(.5, .0, e)
    wear = .5 + r[:, 3]; dome = -.05 * np.exp(-np.maximum(ee, 0) / .16) * wear
    calm = ss(13.6, 11.2, y)      # 近骰子往下，字压着的那一片：细起伏压浅，石面闷
    top = dome + (r[:, 4] - .5) * .055 + (r[:, 5] - .5) * .02 * px + (r[:, 6] - .5) * .026 * py
    top += .013 * fbm(lx, ly, .8, 3, 1) * (1 - .35 * calm) + .0042 * fbm(lx, ly, 3.1, 3, 2) * wear * (1 - .75 * calm)
    cc, cw, ch = crystals(lx, ly); fine = fbm(lx, ly, 14, 2, 5)
    top += (.0016 * ch + .0009 * fine) * far * (1 - .7 * calm) - .02 * (1 - .7 * calm) * ss(1.15, 1.9, fbm(lx, ly, 5.5, 2, 3)) * far        # 晶粒、麻点
    sand = -.15 + .03 * fbm(x, y, 3, 3, 2) + .012 * fbm(x, y, 16, 2, 4) * far
    k = ss(-.055, .05, ee); h = sand + (top - sand) * k
    low = .05 * noise(x, y, .075, 3) + .024 * noise(x, y, .21, 1)
    for (cx, cy, rx, ry, q) in [(3.4, 17.5, 2.6, 4.5, -.115), (-5.4, 24.5, 4.2, 5, -.105), (-3.2, 10.6, 2.3, 2.4, .07), (9, 52, 9, 10, -.07), (-14, 66, 10, 12, -.07), (0, 13.9, 2.6, 2.4, .035), (-2.4, 38.3, 6, 3.5, .03), (5.2, 33.3, 3, 2.5, .03)]:
        low += q * np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    h = h + low
    wl = -.092 + .010 * noise(x, y, .5, 2)                                                    # 水面几乎是平的
    wet = ss(-.002, .012, wl - h); hh = np.where(wl > h, wl, h); hh = hh + .006 * np.exp(-np.abs(wl - h) / .008) * (wl < h)     # 边上有一点水的弯面
    tint = (.62 + .7 * r[:, 7]) ; dirt = 1 - .5 * np.exp(-np.maximum(ee, 0) / .11); blot = 1 + .22 * fbm(x, y, .33, 4, 0)
    al = cc * far ** .5 + .2 * (1 - far ** .5); al = .68 * al * tint * dirt * np.clip(blot, .5, 1.6)
    al = al * k + (.045 + .02 * fine * far) * (1 - k); w = (r[:, 2] - .5) * .22 + .035 * cw * far
    col = np.stack([al * (1 + w), al * 1.0, al * (1.05 - w)], -1)
    depth = np.clip((wl - h) / .12, 0, 1); col *= (1 - .55 * wet * (.4 + .6 * depth))[:, None]
    # 水膜：石面有的地方存着一层亮水，有的地方快干了
    film = ss(-.75, .8, fbm(x, y, .28, 4, 5) + .5 * fbm(lx, ly, 1.6, 2, 1) - .9 * (top + .03) / .05 * .25 + .62)
    film = film * (1 - .92 * calm * ss(.0, .10, ee))      # 只留缝边的反光
    return hh, np.clip(col, .004, .8), wet, film * k, calm * ss(.0, .10, ee)

def grid(q):
    st = q / PX; xs = np.arange(-PADX - 22, W + PADX + 22, st); ys = np.arange(HOR + 5.2, OH / PX + 26, st)
    D = np.concatenate([[6000, 3000, 1800], EYE * F / (ys - HOR)]); X = (xs - W / 2)[None] / F * D[:, None]; Y = np.repeat(D[:, None], len(xs), 1)
    x, y = X.ravel(), Y.ravel(); out = [surface(x[a:a + 600000], y[a:a + 600000], y[a:a + 600000]) for a in range(0, 1)] if False else [surface(x, y, y)]
    h, col, wet, film, k = out[0]; n, m = X.shape; h = h * np.clip(500 / y, 0, 1)
    return np.stack([x, y, h], -1).astype('f4'), col.astype('f4'), np.stack([wet, film, k], -1).astype('f4'), n, m
