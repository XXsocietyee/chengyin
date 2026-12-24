#!/usr/bin/env python3
"""把 ambientCG 的真纸扫描烘成故事页的五张纸。用法：python3 bake.py 材质目录 出图目录 [颜色 ...]
材质取自分支 scene/mat-paper（CC0）：Paper006 颜色 = 纤维和斑点；Paper004 置换 = 帘纹和云状厚薄；Paper003 颜色、置换 = 折过的棱和面。
三张扫描四边本来就接得上，竖着整张用（4096 → 2520），横着取 1080，所以上下能一直接下去；
加上去的东西（折痕、旧边）也都按 2520 一圈算。要 pillow、numpy。"""
import sys, os, hashlib, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
W, H, CAP = 1080, 2520, 180 * 1024
# base 字栏里的底色；edge 四边往哪个颜色旧；fib 纤维多重；laid 帘纹；crease 折痕；side 边旧多少
PAL = {
    'default': dict(base=(45, 39, 32), edge=(17, 13, 10), fib=8.5, laid=1.2, crease=15, side=.55, light=0),
    'red': dict(ink=(42, 36, 32), base=(219, 206, 182), edge=(168, 142, 104), fib=9, laid=3.0, crease=24, side=.42, light=1),
    'yellow': dict(ink=(46, 36, 22), base=(219, 198, 157), edge=(150, 112, 62), fib=11, laid=1.6, crease=28, side=.5, light=1),
    'blue': dict(ink=(42, 30, 18), base=(221, 189, 142), edge=(142, 102, 58), fib=14, laid=0.8, crease=27, side=.46, light=1),
    'white': dict(ink=(31, 28, 24), base=(214, 213, 209), edge=(166, 160, 148), fib=8, laid=2.0, crease=22, side=.38, light=1),
}


def load(d, name, x0):
    im = Image.open(os.path.join(d, name))
    a = np.asarray(im).astype('f4')
    if a.ndim == 3: a = a @ np.array([.3, .59, .11], 'f4')
    if a.max() > 255: a /= 257
    a = np.asarray(Image.fromarray(np.pad(a, ((64, 64), (0, 0)), 'wrap')).resize((H, H + 2 * 64 * H // 4096), Image.LANCZOS))
    p = (a.shape[0] - H) // 2
    return a[p:p + H, x0:x0 + W]


def near(d, name, x0, y0, mix=220):
    """不缩，按原大取一块：纤维一根根看得见。这块自己接不上，下沿 mix 行和上沿外面那几行叠着过渡，接成一圈"""
    im = Image.open(os.path.join(d, name)).crop((x0, y0 - mix, x0 + W, y0 + H)); a = np.asarray(im).astype('f4')
    if a.ndim == 3: a = a @ np.array([.3, .59, .11], 'f4')
    t = np.linspace(0, 1, mix)[:, None]; b = a[mix:].copy(); b[-mix:] = (b[-mix:] * np.sqrt(1 - t) + a[:mix] * np.sqrt(t) + a.mean() * (1 - np.sqrt(1 - t) - np.sqrt(t))); return b


def blur(a, s):  # 竖着绕一圈，横着照边
    n = int(s * 3) | 1; k = np.exp(-.5 * ((np.arange(-n, n + 1)) / s) ** 2); k /= k.sum()
    def ax(v, mode):
        p = np.pad(v, ((n, n), (0, 0)), mode); L = p.shape[0]
        f = np.fft.irfft(np.fft.rfft(p, axis=0) * np.fft.rfft(np.r_[k, np.zeros(L - k.size)])[:, None], n=L, axis=0)
        return f[2 * n:2 * n + v.shape[0]]
    return ax(ax(a, 'wrap').T, 'reflect').T


def unit(a, lo=1, hi=99):
    a = a - np.median(a); q = np.percentile(np.abs(a), hi); return np.clip(a / q, -1.6, 1.6)


def bake(d, out, key):
    P = PAL[key]
    fib = near(d, 'P6-JPG_Color.jpg', 900, 700); fib = fib - blur(fib, 30); fib = unit(blur(fib, .8)) + .35 * unit(blur(fib, 2.6))
    laid = load(d, 'P4-PNG_Displacement.png', 300); cloud = unit(blur(laid, 30) - blur(laid, 160)); laid = unit(laid - blur(laid, 12))
    c3 = load(d, 'P3-JPG_Color.jpg', 420); d3 = blur(load(d, 'P3-PNG_Displacement.png', 420), 2.2)
    ridge = np.clip(unit(c3 - blur(c3, 14)), 0, 1.6)                                    # 折过的棱：扫描里本来就亮
    gy = np.roll(d3, -2, 0) - np.roll(d3, 2, 0); gx = np.zeros_like(d3); gx[:, 2:-2] = d3[:, 4:] - d3[:, :-4]
    face = unit(gx * .75 + gy * .65)                                                     # 折面朝光、背光（光从左上来）
    y, x = np.mgrid[0:H, 0:W].astype('f4')
    # 叠过两道、对折过一道：真的一张信折起来就这几处。线不直，跟着扫描的起伏走
    wob = (blur(c3, 40) - c3.mean()) * .5
    fold = np.zeros_like(x)
    for at, s in ((H * .235, 1.), (H * .735, -.8)):
        t = y + wob - at - 5 * np.sin(x / W * 5 + at); worn = .55 + .45 * np.clip(unit(blur(c3, 9)) + .5, 0, 1)
        fold += s * (np.exp(-((t - 2.2) / 2.0) ** 2) - 1.1 * np.exp(-((t + 1.6) / 2.2) ** 2)) * worn + s * .32 * np.sign(t) * np.exp(-np.abs(t) / 60) * -1
    # 旧边：两侧越靠边越旧，毛着进去，不是一道直渐变
    e = np.minimum(x, W - 1 - x); rag = 1 + .5 * unit(blur(c3, 34)) + .22 * unit(blur(fib, 5))
    old = np.clip(np.exp(-e / (62 * np.clip(rag, .35, 2))) + .55 * np.exp(-e / (13 * np.clip(rag, .4, 2))), 0, 1) * P['side']
    k = 1 if P['light'] else .8
    v = P['fib'] * fib + P['laid'] * laid + 2.4 * k * cloud + P['crease'] * (.42 * face + .30 * ridge * (1 if P['light'] else .8) + .9 * fold)
    base, edge = np.array(P['base'], 'f4'), np.array(P['edge'], 'f4')
    m = v[..., None] / float(base @ [.3, .59, .11])                                      # 明暗按比例走，颜色不跟着偏
    rgb = base * (1 + m)
    rgb = rgb * (1 - old[..., None]) + edge * (1 + m * .8) * old[..., None]
    if P['light']:  # 字栏里再暗也要读得清：抹到一个字大小还暗过这条线的地方提亮，纹理留着
        lin = lambda c: np.where(c <= 10.3, c / 3294.6, ((np.clip(c, 0, 255) / 255 + .055) / 1.055) ** 2.4); lum = lambda c: lin(c) @ np.array([.2126, .7152, .0722])
        soft = np.stack([blur(rgb[..., i], 5) for i in range(3)], -1); ink = np.array(P['ink'], 'f4') * .95 + soft * .05
        need = (lum(ink) + .05) * 8.2 - .05; up = np.clip((need / np.maximum(lum(soft), .01)) ** (1 / 2.3), 1, 1.35)
        inside = np.clip((e - 60) / 24, 0, 1); rgb = rgb * (1 + (blur(up, 4) - 1) * inside)[..., None]
    if key == 'default':  # 乌金笺：稀稀几粒金
        r = np.random.default_rng(7)
        for _ in range(110):
            cx, cy, s = r.uniform(0, W), r.uniform(6, H - 6), .8 + r.random() ** 4 * 3.4; x0, y0 = int(cx), int(cy); q = int(s) + 2
            ys, xs = np.mgrid[max(0, y0 - q):min(H, y0 + q), max(0, x0 - q):min(W, x0 + q)]; a = np.clip(s + .5 - np.hypot(xs - cx, (ys - cy) * r.uniform(.7, 1.6)), 0, 1)[..., None] * r.uniform(.25, .6)
            rgb[ys, xs] = rgb[ys, xs] * (1 - a) + np.array([196, 158, 82]) * a
    im = Image.fromarray(np.clip(rgb + .5, 0, 255).astype('u1'))
    tmp = os.path.join(out, 'tmp-%s.webp' % key)
    for q in range(90, 20, -2):
        im.save(tmp, 'WEBP', quality=q, method=6, use_sharp_yuv=True)
        if os.path.getsize(tmp) <= CAP - 2048: break
    h = hashlib.sha256(open(tmp, 'rb').read()).hexdigest()[:8]; name = 'paper-%s-sheet-%s.webp' % (key, h); os.replace(tmp, os.path.join(out, name))
    print(name, im.size, os.path.getsize(os.path.join(out, name)), 'q%d' % q, 'mean', np.asarray(im)[:, 150:-150].mean((0, 1)).round(1).tolist())


if __name__ == '__main__':
    for key in sys.argv[3:] or PAL: bake(sys.argv[1], sys.argv[2], key)
