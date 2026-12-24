"""湿石板的真几何：在镜头里每个像素一个顶点，高低、颜色、湿不湿都算在顶点上。长度单位和 lens.js 一样（眼高 9.6），1 约等于 10 厘米。"""
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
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

# ---- 扫描材质：pavement_01 是 10×10 块完整的方石。按整块取，逐块换石头、转向、翻面，块和块之间在灰缝里接 ----
import os, cv2
MAT = os.environ.get('MAT', 'mat'); STONE = 2.0      # 一块石头 2.0（约 20 厘米）＝ 410 个贴图像素
LX = np.array([19, 418, 833, 1247, 1659, 2067, 2474, 2889, 3302, 3713, 4115], 'f4'); LY = np.array([3, 419, 829, 1233, 1625, 2058, 2469, 2872, 3278, 3693, 4099], 'f4')
def load():
    lin = lambda p: (cv2.imread(f'{MAT}/{p}').astype('f4')[..., ::-1] / 255) ** 2.2
    h = np.load(f'{MAT}/pavement_01_h.npy'); m = cv2.blur((h < cv2.blur(h, (301, 301), borderType=cv2.BORDER_REFLECT) - .06).astype('f4'), (5, 5)) > .5      # 灰缝
    w = cv2.GaussianBlur(m.astype('f4'), (0, 0), 130); h = h - cv2.GaussianBlur(np.where(m, h, 0).astype('f4'), (0, 0), 130) / np.maximum(w, 1e-3)                 # 每块都从自己的灰缝量起
    sharp = lambda a: a * np.clip(a / np.maximum(cv2.GaussianBlur(a, (0, 0), 14), 1e-3), .3, 3) ** .9      # 夜里反差低，把扫描里本来就有的细纹提出来
    P = np.dstack([h, sharp(lin('pavement_01_diff_4k.jpg')), cv2.imread(f'{MAT}/pavement_01_rough_4k.jpg', 0).astype('f4') / 255, cv2.GaussianBlur(h, (0, 0), 9)])   # 高低、颜色、粗糙、水膜的面（细坑被水填平）
    c, r = sharp(lin('stone_tiles_diff_4k.jpg')), cv2.imread(f'{MAT}/stone_tiles_rough_4k.jpg', 0).astype('f4') / 255; sh = np.load(f'{MAT}/stone_tiles_h.npy'); sh = sh - cv2.GaussianBlur(sh, (0, 0), 40); T = np.dstack([c / c.mean((0, 1)), r, sh])
    dt = cv2.distanceTransform((cv2.GaussianBlur(r, (0, 0), 5) < .5).astype('u1'), cv2.DIST_L2, 5); dt[:260] = dt[-260:] = 0; dt[:, :260] = dt[:, -260:] = 0; C = []
    while len(C) < 40 and dt.max() > 150: y, x = np.unravel_index(dt.argmax(), dt.shape); C.append((x, y)); cv2.circle(dt, (int(x), int(y)), 220, 0, -1)
    print('stone_tiles 里能整块取的地方', len(C)); mip = lambda a: [a] + [a := cv2.pyrDown(a) for _ in range(5)]
    return mip(P), mip(T), np.array(C, 'f4')
def fetch(M, x, y, lod):
    out = 0; l0 = np.clip(np.floor(lod), 0, 4)
    for l in range(6):
        w = np.clip(1 - np.abs(lod - l), 0, 1); rows = np.where(w.max(1) > 0)[0]
        if not len(rows): continue
        a, b = rows[0], rows[-1] + 1; r = np.zeros((*x.shape, M[l].shape[2]), 'f4'); k = 2 ** l
        for q in range(0, M[l].shape[2], 4): r[a:b, :, q:q + 4] = cv2.remap(M[l][..., q:q + 4], ((x[a:b] + .5) / k - .5).astype('f4'), ((y[a:b] + .5) / k - .5).astype('f4'), cv2.INTER_CUBIC if l < 2 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP).reshape(b - a, x.shape[1], -1)
        out = out + r * w[..., None]
    return out
RT = np.random.default_rng(31).random((2 ** 16, 6)).astype('f4'); key = lambda i, j: ((i * 7919 + j * 104729) % 65536).astype(int)

def surface(x, y, d):
    P, T, C = load(); c, s = np.cos(np.radians(-17)), np.sin(np.radians(-17)); u, v = (c * x - s * y) / STONE + 4000, (s * x + c * y) / STONE + 4000
    u = u + .014 * noise(x, y, .5, 1); v = v + .014 * noise(x, y, .5, 2); lod = np.clip(np.log2(np.maximum(1e-3, 410 / STONE * d / (F * PX) * np.clip(np.sqrt(d / EYE) * .8, 1, 6))), 0, 5)
    J = np.floor(v); off = lambda j: .5 * (j % 2) + .16 * (RT[key(j * 0 + 3, j), 0] - .5)
    def one(i, j):
        r = RT[key(i, j)]; a, b = u - off(j) - i, v - j; k = (r[..., 1] * 4).astype(int); fl = r[..., 2] > .5; a0 = np.where(fl, 1 - a, a)
        p = np.choose(k, [a0, b, 1 - a0, 1 - b]); q = np.choose(k, [b, 1 - a0, 1 - b, a0]); ci, cj = (r[..., 3] * 10).astype(int), (r[..., 4] * 10).astype(int)
        t = fetch(P, LX[ci] + p * (LX[ci + 1] - LX[ci]), LY[cj] + q * (LY[cj + 1] - LY[cj]), lod)
        # 四块里有一块的面换成 stone_tiles 的石头（颜色和光滑），两种混着用
        w = (r[..., 5] < .26)[..., None] * ss(.10, .2, t[..., :1]); cc = C[(r[..., 5] * 997 % 1 * len(C)).astype(int)]; z = fetch(T, cc[..., 0] + (p - .5) * 340, cc[..., 1] + (q - .5) * 340, lod)
        t[..., 1:4] = t[..., 1:4] * (1 - w) + w * z[..., :3] * np.array([.150, .165, .165]); t[..., 4:5] = t[..., 4:5] * (1 - w) + w * (z[..., 3:4] * .9 + .38); t[..., :1] = t[..., :1] * (1 - w) + w * (t[..., 5:] + z[..., 4:] * 1.2); t[..., 1:4] *= (.72 + .56 * r[..., :1]); up = (r[..., 4] - .5) * .07 * ss(.05, .2, t[..., 0]); t[..., 0] += up; t[..., 5] += up; return t
    I = np.floor(u - off(J)); a, b = u - off(J) - I, v - J; g = .045; wa = .5 * (1 - ss(0, g, np.minimum(a, 1 - a))); wb = .5 * (1 - ss(0, g, np.minimum(b, 1 - b))); j2 = J + np.where(b < .5, -1, 1)
    t = one(I, J) * ((1 - wa) * (1 - wb))[..., None] + one(I + np.where(a < .5, -1, 1), J) * (wa * (1 - wb))[..., None] + one(np.floor(u - off(j2)), j2) * wb[..., None]
    far = np.clip(16 / d, 0, 1); k = ss(.05, .16, t[..., 0]); h = np.clip(t[..., 0], -.2, .75) * .36 - .10; h = h + .006 * fbm(x, y, 9, 3, 2) * far * (1 - k)
    low = .05 * noise(x, y, .075, 3) + .022 * noise(x, y, .21, 1)
    for (cx, cy, rx, ry, q) in [(3.6, 18, 2.6, 4.2, -.105), (-5.4, 24.5, 4.2, 5, -.10), (9, 52, 9, 10, -.07), (-14, 66, 10, 12, -.07), (0, 13.9, 2.6, 2.4, .03), (-2.4, 38.3, 6, 3.5, .03), (5.2, 33.3, 3, 2.5, .03)]: low += q * np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    hs = np.maximum(np.clip(t[..., 5], -.2, .75) * .36 - .10 + low, -.100 + .008 * noise(x, y, .5, 2)); h = h + low; wl = -.100 + .008 * noise(x, y, .5, 2); wet = ss(-.002, .010, wl - h); hh = np.maximum(wl, h) + .005 * np.exp(-np.abs(wl - h) / .008) * (wl < h)
    blot = np.clip(1 + .20 * fbm(x, y, .33, 4, 0), .55, 1.5); col = t[..., 1:4] * np.array([.46, .53, .62]) * blot[..., None]; col = np.where((k < 1)[..., None], col * (.5 + .5 * k[..., None]), col)
    depth = np.clip((wl - h) / .12, 0, 1); col = col * (1 - .55 * wet * (.4 + .6 * depth))[..., None]
    quiet = 1.1 * np.exp(-((x / 2.6) ** 4 + ((y - 9.9) / 1.9) ** 4)); col = col * (1 - .22 * quiet)[..., None]      # 字底下那一块闷一点、暗一点
    film = ss(-.8, .9, fbm(x, y, .28, 4, 5) * .8 - .15 + .9 * (1 - k) + .8 * np.exp(-((t[..., 0] - t[..., 5]) / .02 - 1.2) ** 2) - quiet - 5.5 * (t[..., 4] - .9) - 1.6 * (np.clip(t[..., 0], 0, .8) - .35))
    return hh, np.clip(col, .003, .8), wet, film, k, hs

def grid(q):
    st = q / PX; xs = np.arange(-PADX - 22, W + PADX + 22, st); ys = np.arange(HOR + 5.2, OH / PX + 26, st)
    D = np.concatenate([[6000, 3000, 1800], EYE * F / (ys - HOR)]); X = (xs - W / 2)[None] / F * D[:, None]; Y = np.repeat(D[:, None], len(xs), 1)
    x, y = X.astype('f4'), Y.astype('f4'); h, col, wet, film, k, hs = surface(x, y, y); n, m = X.shape; gx = np.gradient(hs, axis=1) / np.gradient(x, axis=1); gy = (np.gradient(hs, axis=0) - gx * np.gradient(x, axis=0)) / np.gradient(y, axis=0); cn = np.stack([-gx, -gy, np.ones_like(gx)], -1); cn /= np.linalg.norm(cn, axis=-1, keepdims=True); h = h * np.clip(500 / y, 0, 1)
    return np.stack([x, y, h], -1).reshape(-1, 3).astype('f4'), col.reshape(-1, 3).astype('f4'), np.stack([wet, film, k], -1).reshape(-1, 3).astype('f4'), n, m, cn.reshape(-1, 3).astype('f4')
