"""把渲好的 exr 定亮度、切三层。python 成片.py <目录：default.exr …> <烘纸目录> <旧图目录：paper-<色>-<层>-*.webp> <输出目录> [色,色] [--draft 图.png]
亮度只有一个旋钮：屏上地面正中那一块（390×867 的屏里左右居中一半、上下居中十分之一）的平均色 = 故事页那张纸的平均色（往亮里靠 4～5，仍在 8 以内）。
切法和旧的打包脚本一样：三层是同一张图切的，上沿软着接，叠回去还是那一张，所以接缝两边是同一批像素。"""
import sys, os, io, glob, hashlib, json, cv2, numpy as np, OpenEXR
from PIL import Image, ImageFilter
EX, TX, OLD, OUT = sys.argv[1:5]; PALS = sys.argv[5].split(',') if len(sys.argv) > 5 else ['default', 'blue', 'red', 'white', 'yellow']; DRAFT = sys.argv[7] if len(sys.argv) > 7 else ''
S = 1220 / 390; W, H = 1400, 3100; HOR = 787; MID = (HOR + 2712) // 2; BOX = (slice(MID - 96, MID + 96), slice(395, 1005)); PET = (slice(1200, 1360), slice(120, 1280))
RAMP = {'mid': (int(289 * S), int(315 * S)), 'near': (int(610 * S), int(640 * S))}; CUT = {'far': (0, 1045), 'mid': (904, 1158), 'near': (1908, 1192)}; CAP = 119 * 1024
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); srgb = lambda l: np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055); ss = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1)); LUM = np.array([.2126, .7152, .0722])
def rd(p):
    g = {k: v.pixels for q in OpenEXR.File(p, separate_channels=True).parts for k, v in ((q.name() + '|' + k, v) for k, v in q.channels.items())}; return np.stack([next(v for k, v in g.items() if 'Combined' in k and k[-1] == c) for c in 'RGB'], -1).astype('f4')
def shoulder(l, a=.80): return np.where(l > a, a + (1 - a) * (1 - np.exp(-(l - a) / (1 - a))), l)
def grade(p):
    l = rd(f'{EX}/{p}.exr'); l = cv2.resize(l, (W, H), interpolation=cv2.INTER_CUBIC) if l.shape[0] != H else l; st = np.asarray(Image.open(f'{TX}/story-{p}.png').convert('RGB'), 'f4').mean((0, 1)); want = st + (4 if p == 'default' else 5); g = lin(want / 255) / l[BOX].mean((0, 1))
    for _ in range(12): g = g * lin(want / 255) / lin((srgb(shoulder(l[BOX] * g)) * 255).mean((0, 1)) / 255)
    y = srgb(shoulder(l * g)); n = cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, (H, W)).astype('f4'), (0, 0), .8)[..., None] * .004; return np.clip(y + n, 0, 1), st
def paste(fs):
    c = Image.new('RGB', (W, H))
    for f, n in zip(fs, CUT): i = Image.open(f).convert('RGBA'); assert i.size == (W, CUT[n][1]), (f, i.size); c.paste(i, (0, CUT[n][0]), i)
    return c
rep = {}; os.makedirs(OUT, exist_ok=True)
for p in PALS:
    y, st = grade(p); rgb = (y * 255 + .5).astype('u1')
    if DRAFT: Image.fromarray(rgb).save(DRAFT)
    fs = []
    for n, (y0, h) in CUT.items():
        c = rgb[y0:y0 + h]
        if n in RAMP: a, b = RAMP[n]; c = np.dstack([c, (ss((np.arange(y0, y0 + h) - a) / (b - a))[:, None] * np.ones((1, W)) * 255 + .5).astype('u1')])
        for q in range(94, 20, -2):
            b = io.BytesIO(); Image.fromarray(c).save(b, 'WEBP', quality=q, method=6, alpha_quality=90, use_sharp_yuv=True)
            if b.tell() <= CAP: break
        [os.remove(f) for f in glob.glob(f'{OUT}/paper-{p}-{n}-*.webp')]; f = f'{OUT}/paper-{p}-{n}-{hashlib.sha256(b.getvalue()).hexdigest()[:8]}.webp'; open(f, 'wb').write(b.getvalue()); fs.append((f, q))
    back = paste([f for f, _ in fs]); B = np.asarray(back).astype('f4'); O = np.asarray(paste([glob.glob(f'{OLD}/paper-{p}-{n}-*.webp')[0] for n in CUT])).astype('f4'); err = np.abs(B - rgb); seam = [round(float(err[a - 4:b + 4].mean()), 2) for a, b in RAMP.values()]
    rows = B[:, 395:1005].mean((1, 2)); hp = np.abs(np.diff(rows)); r = {'层': {os.path.basename(f): [os.path.getsize(f), q] for f, q in fs}, '地正中': B[BOX].mean((0, 1)).round(1).tolist(), '故事页': st.round(1).tolist(), '差': np.abs(B[BOX].mean((0, 1)) - st).round(1).tolist(), '宠物那带 新/旧': [round(float((q[PET] @ LUM).mean()), 1) for q in (B, O)], '叠回去平均差 整张/两条接缝': [round(float(err.mean()), 2)] + seam, '相邻两行最大跳 中近接缝/全地面': [round(float(hp[1900:2010].max()), 2), round(float(hp[1000:3090].max()), 2)]}; rep[p] = r; print(p, json.dumps(r, ensure_ascii=False), flush=True)
    back.resize((24, 53), Image.BOX).filter(ImageFilter.GaussianBlur(1.1)).save(f'{OUT}/包-paper-{p}.webp', quality=88, method=6)
json.dump(rep, open(f'{OUT}/量.json' if len(PALS) == 5 else f'{EX}/rep-{PALS[0]}.json', 'w'), ensure_ascii=False, indent=1)
