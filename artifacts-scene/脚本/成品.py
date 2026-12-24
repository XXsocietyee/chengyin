"""python 成品.py <工作目录> <出图目录> [配色...]：拆三层、调五种配色、故事页的底、湿面遮罩、scene.json。工作目录里要有 fb.exr（远处）、fe.exr（空场）"""
import sys, os, io, json, re; W, O = sys.argv[1:3]; PALS = sys.argv[3:] or ['default']; sys.path[:0] = [W, os.path.dirname(os.path.abspath(__file__))]
from exr import rd; import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as gf; import ground as G
os.makedirs(O, exist_ok=True); lin = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2; lum = lambda c: c @ np.array([.2126, .7152, .0722])
f = lambda x: (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# 小程序 skins/ 里城市的五种：底色、强调、副色、次要的字
SK = {'default': None, 'white': ('#1A2230', '#FF3B4E', '#00C2D1', '#E1E6EC'), 'red': ('#2A2442', '#FF9E7A', '#8FB8FF', '#E4D2D8'), 'blue': ('#1C2128', '#9FD0FF', '#99A2AD', '#C9D0D8'), 'yellow': ('#2A1712', '#FFB347', '#FF6583', '#E9C8B6')}
b = rd(W + '/fb.exr'); e = rd(W + '/fe.exr'); h, w = b.shape[:2]; k = ss(318, 396, (np.arange(h) + .5) / G.PX)[:, None, None]; raw = np.maximum(b * (1 - k) + e * k, 0)
AM, CY = np.array([1, .52, .10]), np.array([.10, .78, 1.]); xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h))
def pal(a, p):
    if p == 'default': return a
    bg, ac, a2, _ = [lin(c) for c in SK[p]]; wa = np.maximum(a[..., 0] - a[..., 2], 0) / .9; co = np.maximum(a[..., 2] - a[..., 0], 0) / .9
    rest = np.maximum(a - wa[..., None] * AM - co[..., None] * CY, 0); g = rest.mean(-1) + .10 * co + .10 * wa; t = bg / bg.mean(); z = .3 if p == 'yellow' else .7; t = t / t.mean() * z + 1 - z; q = lambda c, r: c / max(lum(c), .12) * lum(r) * .92
    return g[..., None] * t * 1.12 + np.minimum(co, 9)[..., None] * q(a2, CY) * .9 + wa[..., None] * q(ac, AM) * .9
def look(a):
    a = a * 1.45; hot = np.minimum(np.maximum(a - .8, 0), 4); a = a + sum(m * np.stack([gf(hot[..., i], s) for i in range(3)], -1) for m, s in ((.035, 14), (.05, 60)))
    a = a * (1 - .30 * np.abs(xx) ** 3 - .32 * np.clip((yy - .72) / .28, 0, 1) ** 1.5 - .35 * np.clip((.17 - yy) / .17, 0, 1))[..., None]; c = np.clip(f(a), 0, 1) ** (1 / 2.2); return np.clip(c + (c - c.mean(-1, keepdims=True)) * .04, 0, 1)
rng = np.random.default_rng(9); sky = 1 - ss(700, 1000, np.arange(h))[:, None]; u8 = lambda c: np.clip(c * 255 + .5 + (rng.uniform(-.5, .5, c.shape[:2]) * sky)[..., None], 0, 255).astype('u1')      # 抖一下，暗处不出色带
def webp(im, cap, q0=95):
    for q in range(q0, 20, -3):
        s = io.BytesIO(); im.save(s, 'WEBP', quality=q, alpha_quality=80, method=6, use_sharp_yuv=True)
        if s.tell() <= cap: return s.getvalue(), q
    return s.getvalue(), q
HOR = G.HOR * G.PX; CUT = {'far': (0, 1010), 'mid': (830, 2262), 'near': (2090, 3100)}; RAMP = {'mid': (835, 985), 'near': (2095, 2245)}; CAP = {'far': 32e3, 'mid': 146e3, 'near': 80e3}; rep = {}
def write(n, d): open(f'{O}/{n}', 'wb').write(d); rep[n] = len(d)
for p in PALS:
    c = look(pal(raw, p)); full = u8(c); sx = '' if p == 'default' else '-' + p; st = None
    for n, (y0, y1) in CUT.items():
        im = Image.fromarray(full[y0:y1])
        if n in RAMP: r0, r1 = RAMP[n]; al = ss(r0, r1, np.arange(y0, y1) + .5); im.putalpha(Image.fromarray(np.repeat((al * 255 + .5).astype('u1')[:, None], w, 1)))
        d, q = webp(im, CAP[n]); write(f'{n}{sx}.webp', d); print(p, n, 'q', q, len(d)); L = Image.new('RGBA', (w, h)); L.paste(Image.open(io.BytesIO(d)).convert('RGBA'), (0, y0)); st = L if st is None else Image.alpha_composite(st, L)
    s = np.asarray(st.convert('RGB')).astype('f4'); er = np.abs(s - full).mean(-1); print(p, '叠起来和整张比：平均差', er.mean().round(2), '99% 在', np.percentile(er, 99)); st.convert('RGB').save(f'{W}/叠{sx}.png')
    # 故事页的底：同一个地方，压暗、灯收住，次要的字也有 4.5 倍
    mu = lin(SK[p][3]) if SK[p] else lin('#BEBEBF'); lim = (lum(mu) + .05) / 4.6 - .05; l = c ** 2.2; Y = lum(l); s = l * .42; Ys = Y * .42; T = lim * .7; s = s * np.where(Ys > T * .5, (T * .5 + T * .5 * np.tanh((Ys - T * .5) / (T * .5))) / np.maximum(Ys, 1e-6), 1)[..., None]
    kk = ss(700, 1250, np.arange(h))[:, None, None]; s = np.clip(np.stack([gf(s[..., i], 16) for i in range(3)], -1) * (1 - kk) + np.stack([gf(s[..., i], 1.6) for i in range(3)], -1) * kk, 0, 1) ** (1 / 2.2); d, q = webp(Image.fromarray(u8(s)), 118e3, 90); write(f'story-{p}.webp', d); t = (np.asarray(Image.open(io.BytesIO(d)).convert('RGB')) / 255.) ** 2.2; print(p, 'story q', q, len(d), '最亮处对次要字的对比', ((lum(mu) + .05) / (np.percentile(lum(t), 99.99) + .05)).round(2))
    t = Image.fromarray(full).resize((24, round(24 * h / w)), Image.LANCZOS); s = io.BytesIO(); t.save(s, 'JPEG', quality=70, optimize=True); write(f'tiny{sx}.jpg', s.getvalue())
if 'default' in PALS:
    # 湿面：算地的时候就知道哪儿有水、哪儿有水膜
    P, _, wt, n, m, *_ = G.grid(2); wt = wt.reshape(n, m, 3)[3:]; wet, film, calm = wt[..., 0], wt[..., 1], wt[..., 2]; v = np.clip(np.maximum(wet, .28 + .62 * film) * (1 - .8 * calm), 0, 1); import cv2
    ys = G.HOR + 5.2 + np.arange(n - 3) * 2 / G.PX; xs = -G.PADX - 22 + np.arange(m) * 2 / G.PX; my = ((np.arange(h) + .5) / G.PX - ys[0]) / (2 / G.PX); mx = ((np.arange(w) + .5) / G.PX - G.PADX - xs[0]) / (2 / G.PX)
    M = cv2.remap(v.astype('f4'), np.repeat(mx[None], h, 0).astype('f4'), np.repeat(my[:, None], w, 1).astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); M = gf(M, 1.2) * ss(HOR, HOR + 60, np.arange(h))[:, None]; g = Image.fromarray((np.clip(M, 0, 1) * 255).astype('u1')).resize((w // 4, h // 4), Image.LANCZOS); d, q = webp(g, 15e3, 90); write('mask.webp', d); print('mask q', q, len(d))
    json.dump({'canvas': [w, h], 'phone': {'x': 90, 'y': 0, 'w': 1220, 'h': 2712}, 'horizon': round(HOR, 1), 'eye': G.EYE, 'layers': [{'name': n, 'x': 0, 'y': a, 'w': w, 'h': b_ - a, 'shift': s} for (n, (a, b_)), s in zip(CUT.items(), (4, 8, 12))], 'mask': {'file': 'mask.webp', 'scale': .25}, 'light': {'from': 'left', 'azimuth': -120, 'elevation': 54, 'color': '#A8D3FF', 'note': 'azimuth 从正前方往右为正；主光在左上、比画面中间更靠近镜头；右边有一点黄的副光'}}, open(O + '/scene.json', 'w'), ensure_ascii=False, indent=1)
print('合计', {p: sum(v for n, v in rep.items() if (n.split('.')[0].endswith('-' + p) or p == 'default' and '-' not in n)) for p in PALS})
