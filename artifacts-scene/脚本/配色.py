"""一次渲染换五种纸：成色 ÷ 纸的本色 = 落在纸上的光，再乘上新的纸色。光、影子、起伏都不动。"""
import numpy as np, cv2, OpenEXR
def rd(p, want='Combined|'):      # 可以写成 整张.exr,补一块.exr@行@列,…：后渲的小块软着边盖上去
    b, *P = p.split(','); o = rd1(b, want)
    for q in P:
        n, y, x = q.split('@'); c = rd1(n, want); h, w = c.shape[:2]; r = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 40, 0, 1); t = (r(h)[:, None] * (r(w) if w < o.shape[1] else np.ones(w))[None])[..., None].astype('f4'); v = o[int(y):int(y) + h, int(x):int(x) + w]; v[:] = v * (1 - t) + c * t
    return o
def rd1(p, want):
    f = OpenEXR.File(p, separate_channels=True); g = {}
    for q in f.parts:
        for k, v in q.channels.items():
            n = q.name() + '|' + k
            if want in n and k[-1] in 'RGB': g[k[-1]] = v.pixels
    return np.stack([g[c] for c in 'BGR'], -1).astype('f4')
lin = lambda c: (lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4))(np.array(c, 'f4')[::-1] / 255)
def tone(l, w=.22):
    l = np.maximum(l, 0); l = l / (1 + l * w); return np.clip(np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055), 0, 1)
# 纸色（受光处）、纸芯、曝光、暗处抬多少（浅纸之间互相反光，影子本来就浅）、纸的深浅变化留多少
PAL = {'default': None,
    'white': dict(paper=(232, 225, 208), core=(255, 252, 244), ex=1.0, lift=.64, var=.55, warm=.04),
    'red': dict(paper=(228, 217, 194), core=(253, 247, 234), ex=.98, lift=.62, var=.6, warm=.04),
    'yellow': dict(paper=(212, 189, 146), core=(250, 232, 194), ex=.98, lift=.62, var=.75, warm=.04),
    'blue': dict(paper=(198, 162, 113), core=(242, 212, 166), ex=.98, lift=.62, var=.9, warm=.04)}
def recolor(comb, alb, pal, shadow=None):
    q = PAL[pal]
    if q is None: return tone(comb * 1.08)
    L = alb @ np.array([.0722, .7152, .2126], 'f4'); hue0 = np.array([.062, .083, .103], 'f4')
    k = np.clip((L - .17) / (.60 - .17), 0, 1)[..., None]; v = np.clip(L / .086, .2, 2.4)[..., None] ** q['var']
    E = comb / np.maximum(alb, .02); m = np.array([.45, .70, 1.], 'f4'); lum = (E @ np.array([.0722, .7152, .2126], 'f4'))[..., None]; hue = E / np.maximum(lum, 1e-4); hue = 1 + (hue - 1) * q['warm']; ref = REF(lum)
    e = (lum / ref) ** .62; e = e / (1 + .18 * np.maximum(e - .9, 0)); e = q['lift'] + (1 - q['lift']) * e
    a = lin(q['paper']) * (1 + (v - 1) * .5) * (1 - k) + lin(q["core"]) * 1.12 * k; gold = (L < .015)[..., None]
    out = a * e * hue / HUE(hue) * q['ex']; out = out * (1 - gold) + gold * lin((196, 148, 66)) * np.clip(.55 + .6 * comb.mean(-1, keepdims=True) * 6, .55, 1.5); return tone(out, .0)
REF = lambda lum: float(np.percentile(lum[int(len(lum) * .42):int(len(lum) * .60)], 60)); HUE = lambda h: np.median(h[int(len(h) * .42):int(len(h) * .60)], axis=(0, 1)) ** .8
