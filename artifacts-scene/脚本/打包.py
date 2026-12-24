"""出成品：远、中、近三层（同一张图切的，叠回去和原图一样），每种配色一套，加故事页底、小图、scene.json。
python 打包.py <空场景.exr> <成品目录> [配色,配色]"""
import sys, os, io, json, cv2, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from 配色 import rd, recolor, PAL
E, O = sys.argv[1:3]; WH = sys.argv[3].split(',') if len(sys.argv) > 3 else list(PAL); os.makedirs(O, exist_ok=True); comb, alb = rd(E), rd(E, 'Diffuse Color|'); LIT = os.environ.get('LIGHT')      # 浅纸那张空场景的 exr
if LIT: import 浅纸; LD = 浅纸.load(LIT)
H, W = comb.shape[:2]; S = 1220 / 390
INK = {'default': (238, 230, 210), 'red': (42, 36, 32), 'yellow': (46, 36, 22), 'blue': (30, 20, 10), 'white': (31, 28, 24)}      # run-ground/themes.js 的 ink
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); Y = np.arange(H, dtype='f4')
MID, NEAR = (int(289 * S), int(315 * S)), (int(610 * S), int(640 * S)); PAD = 60       # 上边在哪一段软着接；下面多留一截，错开不露底
SPLIT = {'far': (None, 0, MID[1] + PAD), 'mid': (MID, MID[0], NEAR[1] + PAD), 'near': (NEAR, NEAR[0], H)}
def enc(im, q, cap):      # 尺寸不缩，只降质量；写明降到多少
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=80, use_sharp_yuv=True)
        if b.tell() <= cap or q <= 30: return b.getvalue(), q
        q -= 2
lum = lambda c: (lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4) @ np.array([.2126, .7152, .0722]))(np.asarray(c, 'f8') / 255)
info = {'canvas': [W, H], 'screen': {'w': 1220, 'h': 2712, 'offset': [90, 0], 'note': '手机一屏在画布里的位置；左右各多 90，底下多 388'}, 'horizon': round(251.7 * S, 1), 'eye': 9.6, 'light': {'from': '左，略偏后', 'azimuth': 14, 'elevation': 25, 'color': [1, .70, .42], 'softness_deg': 5.5}, 'layers': {k: {'x': 0, 'y': y0, 'w': W, 'h': y1 - y0} for k, (_, y0, y1) in SPLIT.items()}, 'parallax': {'far': 3, 'mid': 7, 'near': 12, 'unit': '画布像素，每边最多'}, 'mask': None, 'palettes': {}}
j = O + '/scene.json'; old = json.load(open(j)) if os.path.exists(j) else {}; info['palettes'] = old.get('palettes', {}); rng = np.random.default_rng(1); G = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype('f4'), (0, 0), .8)[..., None]
for p in WH:
    y = 浅纸.make(LD, p) if LIT and p != 'default' else recolor(comb, alb, p); im = np.clip(y + G * .004, 0, 1); rgb = (im[..., ::-1] * 255 + .5).astype('u1'); sfx = '' if p == 'default' else '-' + p; files = {}; q = 92
    while True:      # 三层一起压到 260 KB 以内
        parts = {}
        for k, (ramp, y0, y1) in SPLIT.items():
            c = rgb[y0:y1]
            if ramp: a = (ss(ramp[0], ramp[1], Y[y0:y1])[:, None] * np.ones((1, W)) * 255 + .5).astype('u1'); c = np.dstack([c, a])
            b = io.BytesIO(); Image.fromarray(c).save(b, 'WEBP', quality=q, method=6, alpha_quality=90, use_sharp_yuv=True); parts[k] = b.getvalue()
        if sum(map(len, parts.values())) <= 258 * 1024 or q <= 20: break
        q -= 2
    for k, b in parts.items(): files[k] = k + sfx + '.webp'; open(O + '/' + files[k], 'wb').write(b)
    # 叠回去和整张比
    back = np.zeros((H, W, 3), 'f4')
    for k, (_, y0, y1) in SPLIT.items(): c = np.asarray(Image.open(io.BytesIO(parts[k])).convert('RGBA')).astype('f4'); a = c[..., 3:] / 255; back[y0:y1] = back[y0:y1] * (1 - a) + c[..., :3] * a
    err = np.abs(back - rgb); size = sum(map(len, parts.values()))
    tiny = Image.fromarray(rgb).resize((24, round(24 * H / W)), Image.LANCZOS); tiny.convert('RGB').save(O + f'/tiny{sfx}.jpg', quality=70, optimize=True)
    # 故事页的底：同一个地方，往平均色收，压到正文对比够 4.5
    ink = lum(INK[p]); dark = p == 'default'; flat = cv2.GaussianBlur(im, (0, 0), 90); st = flat * .45 + im.mean((0, 1)) * .25 + im * .30 if dark else im * .34 + cv2.GaussianBlur(im, (0, 0), 25) * .26 + im.mean((0, 1)) * .40; g = 1.
    for _ in range(40):
        s = np.clip(st * g if dark else 1 - (1 - st) * g, 0, 1); L = lum(s[::3, ::3, ::-1] * 255); w = np.percentile(L, 99.95 if dark else .05); cr = (max(ink, w) + .05) / (min(ink, w) + .05)
        if cr >= (6.5 if dark else 5.2): break
        g *= .95
    if dark: s = np.minimum(s, 1)
    b, qs = enc(Image.fromarray((np.clip(s + G * .0060, 0, 1)[..., ::-1] * 255 + .5).astype("u1")), 96, 118 * 1024); open(O + f'/story-{p}.webp', 'wb').write(b); sl = lum(np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))[::2, ::2]); w = sl.max() if dark else np.percentile(sl, .01); cr = (max(ink, w) + .05) / (min(ink, w) + .05)
    info['palettes'][p] = {**files, 'tiny': f'tiny{sfx}.jpg', 'story': f'story-{p}.webp', 'ink': list(INK[p]), 'bytes': {'layers': size, 'story': len(b)}}
    print(p, '三层', round(size / 1024), 'KB 质量', q, '叠回去平均差', round(float(err.mean()), 2), '99.9%', float(np.percentile(err, 99.9)), '| 故事底', round(len(b) / 1024), 'KB 质量', qs, '最差对比', round(float(cr), 2), '| 小图', os.path.getsize(O + f'/tiny{sfx}.jpg'), flush=True)
    json.dump(info, open(j, 'w'), ensure_ascii=False, indent=1)
