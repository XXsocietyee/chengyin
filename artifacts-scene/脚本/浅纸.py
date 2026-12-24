"""四种浅纸：用窗格光那张（场景.py win=1）重新乘纸色，影子留住。"""
import os, sys, math, cv2, OpenEXR, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from 配色 import rd, lin, tone
Lw = np.array([.0722, .7152, .2126], 'f4')
# 纸色、纸芯、影子里剩多少光、受光处偏暖多少、影子偏冷多少、最亮 5% 和中间调落在几级（0–255）
PAL = {'white': dict(paper=(236, 235, 230), core=(255, 255, 252), lift=.26, warm=.10, hi=246, mid=211),
    'red': dict(paper=(233, 219, 192), core=(255, 248, 232), lift=.26, warm=.16, hi=236, mid=203),
    'yellow': dict(paper=(216, 192, 146), core=(252, 234, 196), lift=.26, warm=.16, hi=225, mid=179),
    'blue': dict(paper=(203, 168, 120), core=(244, 214, 168), lift=.30, warm=.16, hi=212, mid=167)}
def passes(p):
    f = OpenEXR.File(p, separate_channels=True); g = {k: v.pixels for q in f.parts for k, v in q.channels.items()}; pk = lambda n: next(v for k, v in g.items() if n in k); return pk('Position.X'), pk('Position.Y'), pk('Object Index')
def ruled(X, Y, ix):      # 旧作业纸：淡蓝灰横格、一条红边线，只印在近处那张上；按真实位置印，跟着透视和起伏走
    t = math.radians(-4); u = X * math.cos(t) - Y * math.sin(t); v = X * math.sin(t) + Y * math.cos(t); px = np.maximum(Y, 1) / (1937.6 * X.shape[1] / 1400); on = (np.abs(ix - 2) < .5).astype('f4')
    dv = np.abs((v / .92 + .5) % 1 - .5) * .92; h = np.exp(-(dv / np.maximum(.016, px * Y / 9.6 * .55)) ** 2) * .30; m = np.exp(-((u + 2.25) / np.maximum(.020, px * .8)) ** 2) * .55 * (np.abs(ix - 2) < .5)
    n = cv2.resize(np.random.default_rng(4).normal(1, .28, (X.shape[0] // 3 + 1, X.shape[1] // 3 + 1)).astype('f4'), X.shape[::-1]).clip(.3, 1.4)      # 印得不匀
    return ((1 - (h * on * n)[..., None] * (1 - np.array([.80, .66, .55], 'f4'))) * (1 - (m * n)[..., None] * (1 - np.array([.38, .36, .80], 'f4')))).astype('f4')
def recolor(comb, alb, pal, extra=None, far=None):
    q = PAL[pal]; L = alb @ Lw; k = np.clip((L - .17) / .43, 0, 1)[..., None]; v = np.clip(L / .086, .3, 2.2)[..., None] ** .55; E = comb / np.maximum(alb, .02); lum = np.maximum((E @ Lw)[..., None], 1e-5); H = len(lum)
    hue = E / lum; hue = hue / np.median(hue[H * 40 // 100:H * 60 // 100], axis=(0, 1)); hue = 1 + (hue - 1) * q['warm']; ref = np.percentile(lum[H * 40 // 100:H * 62 // 100], 55)
    r = lum / ref
    if far is not None: r = r + far[..., None] * (r * .40 + cv2.GaussianBlur(r[..., 0], (0, 0), H / 26)[..., None] * .60 - r)      # 天上那张只留一点折痕，不和字抢
    if far is not None: r = r * (1 + far[..., None] * (.84 / np.median(r[far > .9]) - 1))
    k0 = 1 - k * .5 if far is None else (1 - k * .5) * (1 - far[..., None] * .7)
    a = lin(q['paper']) * (1 + (v - 1) * .85) * (1 - k) + lin(q['core']) * 1.05 * k; gold = (L < .015)[..., None]
    if extra is not None: a = a * extra
    lb = cv2.GaussianBlur(r[..., 0], (0, 0), H / 70)[..., None]; r = r * np.clip(r / np.maximum(lb, 1e-4), .2, 1) ** (.55 * k0)      # 只加深贴着撕边那条窄影，大片的明暗不动
    def make(g, st=1, x=None):
        e = q['lift'] + (1 - q['lift']) * r[::st, ::st] ** g; o = a[::st, ::st] * e * hue[::st, ::st]; gd = gold[::st, ::st]; o = o * (1 - gd) + gd * lin((190, 140, 58)) * np.clip(e, .5, 1.3)
        if x is None:
            x = 1.
            for _ in range(10): x *= (q['hi'] / max(np.percentile(tone(o * x, 0) @ Lw, 95) * 255, 1)) ** 2
        t = o @ Lw * x; top = lin([q['hi']] * 3)[0]; s = np.where(t > top * .8, top * .8 + top * .3 * (1 - np.exp(-(t - top * .8) / (top * .3))), t) / np.maximum(t, 1e-6); return tone(o * x * s[..., None], 0), x
    lo, hi = .48, 1.4      # 亮处钉在 hi，调反差让中间调落在 mid：影子自己就深下去
    for _ in range(9):
        g = (lo + hi) / 2; y, _x = make(g, 5); lo, hi = (g, hi) if np.median(y @ Lw) * 255 > q['mid'] else (lo, g)
    return make(g, 1, make(g, 5)[1])[0]
def span(y): l = (y @ Lw)[::3, ::3] * 255; s = np.sort(l.ravel()); n = len(s) // 20; return s[-n:].mean() - s[:n].mean(), np.percentile(l, [5, 50, 95]).round()
def load(p):
    X, Y, ix = passes(p.split(',')[0]); far = ((Y > 90) & (ix < .5)).astype('u1') * 255; k = max(3, X.shape[1] // 200 | 1); far = cv2.GaussianBlur((cv2.medianBlur(far, k) > 127).astype('f4'), (0, 0), X.shape[1] / 70); return rd(p), rd(p, 'Diffuse Color|'), X, Y, ix, far      # 撕边上散着的纤维没编号，去掉
def make(d, pal): c, a, X, Y, ix, far = d; return recolor(c, a, pal, far=far, extra=ruled(X, Y, ix) if pal == 'red' else None)
