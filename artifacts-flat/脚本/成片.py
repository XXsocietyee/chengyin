"""把渲好的 exr 定亮度、切三层。python 成片.py <目录：default.exr …> <烘纸目录> <旧图目录：paper-<色>-<层>-*.webp> <输出目录> [色,色] [--draft 图.png]
<色>-rest.exr 是环境光那遍，<色>-key.exr 是只有主光的地。最暗处定成故事页那张纸的颜色；主光照出一片：中心在宠物和它的骰子脚下，往四面按同一个比例慢慢暗，没有边。
切法和旧的打包脚本一样：三层是同一张图切的，上沿软着接，叠回去还是那一张，所以接缝两边是同一批像素。"""
import sys, os, io, glob, hashlib, json, cv2, numpy as np, OpenEXR
from PIL import Image, ImageFilter
EX, TX, OLD, OUT = sys.argv[1:5]; PALS = sys.argv[5].split(',') if len(sys.argv) > 5 else ['default', 'blue', 'red', 'white', 'yellow']; DRAFT = sys.argv[7] if len(sys.argv) > 7 else ''
S = 1220 / 390; W, H = 1400, 3100; HOR = 787; MID = (HOR + 2712) // 2; BOX = (slice(MID - 96, MID + 96), slice(395, 1005)); DEEP = (slice(2560, 2712), slice(90, 1310)); PET = (slice(1200, 1360), slice(120, 1280))
RAMP = {'mid': (int(289 * S), int(315 * S)), 'near': (int(610 * S), int(640 * S))}; CUT = {'far': (0, 1045), 'mid': (904, 1158), 'near': (1908, 1192)}; CAP = 119000
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); srgb = lambda l: np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055); ss = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1)); LUM = np.array([.2126, .7152, .0722])
def rd(p, want='Combined'):
    g = {k: v.pixels for q in OpenEXR.File(p, separate_channels=True).parts for k, v in ((q.name() + '|' + k, v) for k, v in q.channels.items())}; return np.stack([next(v for k, v in g.items() if want in k and k[-1] == c) for c in 'RGB'], -1).astype('f4')
def shoulder(l, a=.80): return np.where(l > a, a + (1 - a) * (1 - np.exp(-(l - a) / (1 - a))), l)
Z = .3294; CX, CY = 610, 1310      # 390×844 的屏上，一个图像素是 Z 个点；光的中心
def pool(rate=.053, soft=95):
    """光往外暗多少（取过对数）：竖着每 20 点最多暗 rate，中心附近是圆的；往左右慢一些"""
    y, x = np.mgrid[:H, :W].astype('f4'); v = np.hypot((y - CY), (x - CX) * np.where(x < CX, .12, .42)); return np.where(y < CY, .053, rate) / (20 / Z) * (np.sqrt(v * v + soft * soft) - soft)
def big(p, k):
    a = rd(p, k); return cv2.resize(a, (W, H), interpolation=cv2.INTER_CUBIC) if a.shape[0] != H else a
def grade(p):
    rest, key = big(f'{EX}/{p}-rest.exr', 'Combined'), np.maximum(big(f'{EX}/{p}-key.exr', 'Combined'), 0); ao = big(f'{EX}/{p}-rest.exr', 'Ambient Occlusion').mean(-1)
    st = np.asarray(Image.open(f'{TX}/story-{p}.png').convert('RGB'), 'f4').mean((0, 1)); low = (slice(2100, 3000), slice(200, 1200)); rest = rest * (lin(st / 255) / rest[low].mean((0, 1))); 
    def rows(q):      # 纸面本身一行一行平均多亮（远近凹凸不一样，会差一点），除掉它，暗下去的快慢才只由灯定
        v = (q[:, 200:1200] @ LUM).mean(1).astype('f4'); v[:960] = v[960:1000].mean(); return cv2.GaussianBlur(np.repeat(v[:, None], 3, 1), (0, 0), 40, borderType=cv2.BORDER_REPLICATE)[:, :1]
    on = np.clip((key @ LUM) / (rows(key) * .6), 0, 1)[..., None]      # 这个像素有几成是地：楼脚的边是软的
    if p != 'default': key = key * (rest[low].mean((0, 1)) / key[low].mean((0, 1))); rest = rest * (1 - .55 * on)      # 浅纸的地有一半多是那盏侧灯给的，哪儿都擦得出毛面；颜色还是故事页那张纸
    ao = cv2.GaussianBlur(ao, (0, 0), 10, sigmaY=3); ao = np.clip(ao / np.median(ao[1300:2000]), .5, 1); touch = on * ao[..., None] ** 1.6 + (1 - on) * (1 if p == 'default' else .74)      # 楼脚下贴着地的那圈影子，只落在地上；浅纸的城和天压暗一档，灯不照那边
    K, R = rows(key), rows(rest)
    f0, u = float(st @ LUM), pool(); old = np.asarray(paste([glob.glob(f'{OLD}/paper-{p}-{n}-*.webp')[0] for n in CUT])).astype('f4'); need = float((old[PET] @ LUM).mean()) + dict(default=7, blue=9, yellow=9).get(p, 1.5); need = need if p == 'default' else max(need, f0 + 7); pk = max(need, f0) + 12
    fix = np.ones((H, W), 'f4')
    for _ in range(9):      # 中心多亮：让宠物站的那一带平均不低于旧图
        c0 = pk if p == 'default' else 120; T0 = 33 + 2 * np.log1p(np.exp((c0 * np.exp(-u) - 33) / 2)); mask = (T0 - 33) / (c0 - 33); T = f0 + (pk - f0) * mask      # 五色同一盏灯、同一个形状，只差中心和最暗处隔多远
        m = np.maximum(lin(T * fix / 255) - R, 0) / K; y = srgb(shoulder((rest + key * m[..., None]) * touch, .86)) * 255; got = float((y[PET] @ LUM).mean()); pk += (need - got) * 1.1; g = np.zeros((H, W), 'f4'); g[960:] = 1; a, b = [cv2.GaussianBlur((q * g).astype('f4'), (0, 0), 60) for q in (T, y @ LUM)]; fix[960:] *= (a / np.maximum(b, 1e-3))[960:]; fix[:960] = fix[960]      # 大块的云斑和毛面会让一片一片偏一点，照量出来的补回去
        if abs(got - need) < .2 and _ > 2: break
    n = cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, (H, W)).astype('f4'), (0, 0), .8)[..., None]; print(p, '中心', round(pk, 1), '最暗', round(f0, 1)); return np.clip(y / 255 + n * .004, 0, 1), st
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
    rows = B[:, 395:1005].mean((1, 2)); hp = np.abs(np.diff(rows)); r = {'层': {os.path.basename(f): [os.path.getsize(f), q] for f, q in fs}, '最暗那块': B[DEEP].mean((0, 1)).round(1).tolist(), '地正中': B[BOX].mean((0, 1)).round(1).tolist(), '故事页': st.round(1).tolist(), '最暗差': np.abs(B[DEEP].mean((0, 1)) - st).round(1).tolist(), '正中差': np.abs(B[BOX].mean((0, 1)) - st).round(1).tolist(), '宠物那带 新/旧': [round(float((q[PET] @ LUM).mean()), 1) for q in (B, O)], '叠回去平均差 整张/两条接缝': [round(float(err.mean()), 2)] + seam, '相邻两行最大跳 中近接缝/全地面': [round(float(hp[1900:2010].max()), 2), round(float(hp[1000:3090].max()), 2)]}; rep[p] = r; print(p, json.dumps(r, ensure_ascii=False), flush=True)
    back.resize((24, 53), Image.BOX).filter(ImageFilter.GaussianBlur(1.1)).save(f'{OUT}/包-paper-{p}.webp', quality=88, method=6)
json.dump(rep, open(f'{OUT}/量.json' if len(PALS) == 5 else f'{EX}/rep-{PALS[0]}.json', 'w'), ensure_ascii=False, indent=1)
