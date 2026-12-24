"""纸本：一桌手工纸。Blender（bpy）Cycles 离线渲。纸的形状是几何，纸面的颗粒、帘纹、揉皱取自 CC0 扫描（MAT 目录，见 来源.md）。
python 场景.py <输出前缀> mat=<材质目录> [k=清晰度比例] [spp=采样] [obj=0|1 摆不摆替身] [grid=1 只渲核对格子]
单位：1 = 桌上 1 厘米左右。x 右，y 往远，z 上；相机 (0,0,9.6) 平视，和 run-ground/lens.js 一份。"""
import os, sys, math, time, numpy as np, bpy, cv2
A = dict(a.split('=') for a in sys.argv[2:]); OUT = sys.argv[1]
K = float(A.get('k', 1)); SPP = int(A.get('spp', 64)); OBJ = int(A.get('obj', 0)); GRID = int(A.get('grid', 0)); WIN = int(A.get('win', 0))   # win=1：四种浅纸用的光，窗格直边软影（default 用 0）
AZ = float(A.get('az', 14)); EL = float(A.get('el', 25)); SEED = int(A.get('seed', 7)); T0 = time.time()
# ---- 镜头：390×867 的屏换成 1220×2712，再左右各留 90、底下留 388 ----
S = 1220 / 390; W, H = 1400, 3100; F = 603 * max(.72, 867 / 844) * S; HOR = (200 + (867 - 350) * .1) * S; CX = W / 2; EYE = 9.6
dy = lambda y: EYE * F / np.maximum(y - HOR, .5)          # 图上这一行离多远
yd = lambda d: HOR + EYE * F / d
PET, DIE, FOE = (-2.526, 38.34), (0., 13.398), (5.507, 33.34)
rng = np.random.default_rng(SEED)
# ---- 噪声 ----
_g = np.random.default_rng(3).uniform(0, 2 * np.pi, (512, 512)); GX, GY = np.cos(_g).astype('f4'), np.sin(_g).astype('f4')
def N(x, y, s=0):
    x = np.asarray(x, 'f8') + s * 17.31; y = np.asarray(y, 'f8') + s * 9.77; i = np.floor(x).astype('i8'); j = np.floor(y).astype('i8'); fx = (x - i).astype('f4'); fy = (y - j).astype('f4')
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    def c(a, b): p, q = (i + a) & 511, (j + b) & 511; return GX[p, q] * (fx - a) + GY[p, q] * (fy - b)
    a, b = c(0, 0), c(0, 1); return ((a + (c(1, 0) - a) * u) * (1 - v) + (b + (c(1, 1) - b) * u) * v) * 1.5
def fbm(x, y, n, s=0, g=.5):
    r = 0; a = 1
    for k in range(n): r = r + a * N(x * 2.03 ** k, y * 2.03 ** k, s + k * 3); a *= g
    return r
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# ---- 扫描材质（scene/mat-paper 那支取出来的目录）----
MAT = A['mat']
def img(n):
    q = MAT + '/' + n
    if not os.path.exists(q): return None
    if n.endswith('.exr'): import OpenEXR; a = np.nan_to_num(next(v for k, v in OpenEXR.File(q).channels().items() if k != 'A').pixels.astype('f4'))
    else: a = cv2.imread(q, -1).astype('f4')
    a = a.mean(-1) if a.ndim == 3 else a; a = a - np.median(a); return np.clip(a / (np.percentile(np.abs(a), 84) + 1e-9), -4, 4)
first = lambda *n: next((a for a in map(img, n) if a is not None))
CRUM = cv2.GaussianBlur(first('Paper003_4K-PNG_Displacement.png', 'Paper003_4K-JPG_Displacement.jpg', 'Paper003_4K-JPG_Color.jpg'), (0, 0), 3, borderType=cv2.BORDER_REFLECT); PLAS = cv2.GaussianBlur(img('white_plaster_02_disp_4k.exr'), (0, 0), 1.5)
def scan(a, x, y, size, rot, ox=0.):
    c, q = math.cos(rot), math.sin(rot); k = 4096 / size; u = ((x * c - y * q) * k + ox * 997) % 4096; v = ((x * q + y * c) * k + ox * 531) % 4096
    return cv2.remap(a, u.astype('f4'), v.astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
def scan2(a, x, y, size, j):   # 同一张转两个角度、两个大小，用大块噪声混，看不出重复
    m = ss(-.18, .18, N(x * .11, y * .11, j)); return scan(a, x, y, size, .4 + j * 1.3, j) * (1 - m) + scan(a, x, y, size * 1.37, 2.1 + j * .9, j + 5) * m
# ---- 纤维：短、细、乱，先画成两张不重复的高度图（近处细、远处粗），再按世界坐标取 ----
class Fib:
    def __init__(s, x0, x1, y0, y1, ppu, n, L, seed, th=1):
        r = np.random.default_rng(seed); s.o = (x0, y0, ppu); w, h = int((x1 - x0) * ppu), int((y1 - y0) * ppu); s.m = np.zeros((h, w), 'u1'); tmp = np.zeros_like(s.m)
        for part in range(3):
            tmp[:] = 0; P = []
            for _ in range(n // 3):
                l = min(L * 3, r.exponential(L) + L * .35) * ppu; a = r.uniform(0, 2 * np.pi); b = r.normal(0, 1.1); t = np.linspace(0, 1, 7); an = a + b * t + .5 * np.sin(t * 5 + a); st = l / 6
                p = np.stack([np.cumsum(np.cos(an)), np.cumsum(np.sin(an))], 1) * st + [r.uniform(0, w), r.uniform(0, h)]; P.append(np.round(p * 16).astype('i4'))
            for q in range(4): cv2.polylines(tmp, P[q::4], False, int(90 + 50 * q), th, cv2.LINE_AA, 4)
            s.m = np.maximum(s.m, tmp) if part else tmp.copy()
        s.m = s.m.astype('f4') / 255
    def __call__(s, x, y):
        x0, y0, p = s.o; return cv2.remap(s.m, ((x - x0) * p).astype('f4'), ((y - y0) * p).astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
NEAR = Fib(-7.5, 7.5, 7.5, 20, 190, 26000, .17, 1); MID = Fib(-24, 24, 7, 60, 60, 60000, .3, 2)
def fibres(x, y):
    x, y = np.atleast_2d(x), np.atleast_2d(y); k = ss(15, 19, y); return NEAR(x, y) * (1 - k) + MID(x, y) * k
# ---- 每张纸：撕口从左到右的 y（390 宽的屏上量），厚，颜色 ----
SH = [  # 左 y，中 y，右 y，厚，深浅，卷起来多高
    (1090, 1090, 1090, .1, .80, 0), (872, 886, 864, .17, .95, .10), (596, 566, 528, .20, 1.10, .16), (441, 452, 470, .17, .86, .10), (376, 381, 390, .20, 1.22, .10),
    (362, 346, 326, .26, 1.0, .75), (323, 317, 309, .5, 1.25, .9)]
def edge(i, sx, fine=True):
    a, b, c = SH[i][:3]; u = (sx / S - 28.8) / 390; y = (a * (u - .5) * (u - 1) * 2 - 4 * b * u * (u - 1) + 2 * c * u * (u - .5)); d = dy(np.maximum(y, 255) * S)
    if i == 0: return d
    X = (sx - CX) / F * d; j = i * 11.3; q = 1 + d * .012
    q2 = .22 + d * .028; d = d + (N(X * .33, j) * .8 + N(X * .9, j + 4) * .30) * q2
    if fine: d = d + (N(X * 2.6, j + 1) * .10 + N(X * 6.5, j + 2) * .04 + N(X * 17, j + 3) * .025 + N(X * 45, j + 5) * .012) * q
    return d
CR = [[(r.uniform(0, np.pi), r.uniform(-9, 9), r.uniform(.25, 1) * r.choice([-1, 1]), r.uniform(9, 24), r.uniform(-5, 5)) for _ in range(5)] for r in [np.random.default_rng(100 + i) for i in range(len(SH))]]
CR[1] = CR[1][:1]   # 骰子和字脚下只留一道折痕
CLEAN = [(DIE, 2.3), (FOE, 3.2), (PET, 5.)]
def clean(x, y): return np.max([np.exp(-(((x - c[0]) / r) ** 2 + ((y - c[1]) / r) ** 2) ** 1.5) for c, r in CLEAN], 0)
def sheet(i, x, y, s, sm=None):
    """这张纸上 (x,y) 的高和颜色；s 离撕口多远"""
    sm = s if sm is None else sm   # 离「不带毛刺的撕口」多远：卷边、厚薄用它，毛刺才不会一条条拖进纸面
    T, tone, curl = SH[i][3:]; q = np.maximum(1, y / 26); j = i * 7.7; cl = 1 - .93 * clean(x, y)
    z = curl * np.exp(-sm / (1.5 * q)) * (.75 + .5 * N(x * .2 / q, j))
    # 大起伏、折痕
    z = z + cl * (.07 * q * N(x * .13 / q + j, y * .13 / q) + .003 * q * fbm(x * .6 / q, y * .6 / q + j, 2)); wear = 0; z = z + .9 * (1 + .22 * N(x / 40, j)) * (np.maximum(y - 47, 0) / 50) ** 1.6   # 远处慢慢兜起来，接上立着的纸，不露一条直的地平线
    c0y = SHC[i]
    for k, (a, c, am, ln, off) in enumerate(CR[i]):
        w = N(x * 2.3, y * 2.3, k) * .004; dd = (np.cos(a) * x + np.sin(a) * (y - c0y) / (1 + .02 * c0y)) / q - c * .7 + w; al = (-np.sin(a) * x + np.cos(a) * (y - c0y)) / q - off
        en = np.exp(-(al / ln) ** 4); z = z + cl * en * am * q * .013 * np.exp(-np.abs(dd) / .085) ; wear = np.maximum(wear, en * abs(am) * np.exp(-np.abs(dd) / (.012 + .02 * np.clip(N(al * 1.5, dd * 0 + k, 8) + .3, 0, 1))) * cl)
    # 纸浆的疙瘩、帘纹（抄纸的竹帘压出来的细横纹）、纤维
    fb = fibres(x, y); near = ss(46, 14, y); lump = fbm(x * 3.1, y * 3.1 + j, 4, 5, .62); laid = np.sin((y + x * .06 * (i % 3 - 1) + .06 * N(x * .7, y * .7)) * 2 * np.pi / .17) * ss(24, 14, y) * (.35 if i % 2 else .8)
    fuzz = fbm(x * 21, y * 21, 3, 9, .65)
    z = z + (lump * .0008 + fuzz * .0006) + fb * .0026 + cl * .0045 * q ** .8 * (.35 + .65 * ss(-.25, .35, N(x * .13, y * .13, i + 70))) * scan2(CRUM, x, y, 30, i + 1) + .0007 * scan2(PLAS, x, y, 13, i + 3)
    # 撕口：上面一层皮先断，露出里面浅的一层，往外越来越薄
    w = np.maximum(.05, .17 + .20 * N(x * .8, j + 3) + .10 * N(x * 2.6, y * 2.6 + j)) * (.62 + y * .024); w = w + .030 * N(x * 9, y * 9) + .016 * N(x * 28, y * 28); t = np.clip(s / w, 0, 1); core = 1 - ss(-.02, .03, s - w) if i else 0 * x
    pr = np.where(s < w, .34 + .50 * t ** .8, 1.) if i else 1 + 0 * x
    z = z + T * pr * np.exp(-sm / (4.5 * q)) - T * .12 * np.exp(-((s - w - .03) / .05) ** 2) * 0
    z = z + core * (.009 * fbm(x * 14, y * 14, 3, 21, .7) + .006 * fb)
    # 颜色
    mot = 1 + .30 * fbm(x * .35, y * .35 + j, 4, 31, .6) + .05 * lump; dark = np.array([[.092, .076, .060], [.104, .086, .067], [.134, .104, .075]][[0, 0, 1, 0, 2, 0, 2][i]]) * tone
    c = dark * mot[..., None]
    f = np.clip(fb - .30, 0, 1)[..., None] * .34 * (.25 + .75 * (N(x * 1.7, y * 1.7, 40) > -.1))[..., None]; c = c + f * np.array([.60, .47, .32]) * .55
    df = np.clip(fibres(-x + 1.3, y + .7) - .45, 0, 1)[..., None]; c = c * (1 - .7 * df)
    st = 0                                           # 水渍：里面淡一点，边上一圈深的，边不圆
    for (sx0, sy0, r0) in STAIN.get(i, []):
        e = np.hypot((x - sx0), (y - sy0) * .8) - r0 * (1 + .20 * N(x * .5 / r0 * 2, y * .5 / r0 * 2, 50 + i) + .02 * N(x * 3, y * 3, 51)); st = st + .15 * np.exp(-(e / .10) ** 2) + .10 * np.exp(np.minimum(e, 0) / .35) * (e < 0); st = st - .15 * ss(.10, -.25, e)
    c = c * np.clip(1 - st, .3, 1.2)[..., None] if np.ndim(st) else c
    we = np.clip(wear * (.30 + .5 * N(x * 9, y * 9, 60)) * (.6 + N(x * .9, y * .9, 61)) , 0, .45)[..., None]; c = c * (1 - we) + we * np.array([.40, .32, .23])
    cc = np.array([.86, .77, .62]) * (1 + .16 * fbm(x * 6, y * 6, 3, 70))[..., None] * (.90 + .1 * t)[..., None]; c = c * (1 - core[..., None]) + cc * core[..., None]
    return z, np.clip(c, .012, .85), core
STAIN = {1: [(-3.4, 14.3, 1.7), (4.6, 11.6, 1.25)], 2: [(5.5, 21, 2.3)], 3: [(-9, 29, 3)], 4: [(12, 46, 5)]}
SHC = [float(np.mean(edge(i, np.array([CX])))) + 3 for i in range(len(SH))]
# ---- 建网格 ----
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def grid(name, P, C, mat, core=None):
    h, w = P.shape[:2]; me = bpy.data.meshes.new(name); idx = np.arange(h * w, dtype='i4').reshape(h, w); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    return raw(name, P.reshape(-1, 3), q, mat, C.reshape(-1, 3))
def raw(name, V, Q, mat, C=None, smooth=True):
    me = bpy.data.meshes.new(name); n = Q.shape[1]; me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype('f4').ravel()); me.loops.add(Q.size); me.loops.foreach_set('vertex_index', Q.astype('i4').ravel()); me.polygons.add(len(Q)); me.polygons.foreach_set('loop_start', np.arange(0, Q.size, n, dtype='i4'))
    me.polygons.foreach_set('use_smooth', np.full(len(Q), smooth)); me.update()
    if C is not None: a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f4').ravel())
    me.materials.append(mat); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
TEX = {}; _l = cv2.imread(MAT + '/Paper006_4K-JPG_Color.jpg').astype('f4') @ np.array([.0722, .7152, .2126], 'f4'); LM, LS = float(_l.mean()), float(_l.std())
def paper(name, ribs, rot, stand=False, rep=17., bump=.55):
    """顶点颜色 × 真纸的颗粒。ribs：Paper 004（带帘纹）占多少，其余是 Paper 006（短纤维）"""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; L = t.links.new; b = t.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = .30; b.inputs['Sheen Weight'].default_value = .16; b.inputs['Sheen Roughness'].default_value = .5
    nd = lambda k, **kw: (lambda n: ([setattr(n, q, v) for q, v in kw.items()], n)[1])(t.nodes.new(k)); g = nd('ShaderNodeTexCoord')
    def tex(f, r, sz, off):
        mp = nd('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.pi / 2 if stand else 0, 0, r); mp.inputs['Scale'].default_value = (1 / sz,) * 3; mp.inputs['Location'].default_value = (off, off * .7, 0); L(g.outputs['Object'], mp.inputs[0])
        if f not in TEX: TEX[f] = bpy.data.images.load(MAT + '/' + f); TEX[f].colorspace_settings.name = 'Non-Color'
        n = nd('ShaderNodeTexImage', image=TEX[f], interpolation='Cubic'); L(mp.outputs[0], n.inputs[0]); return n.outputs[0]
    def math_(op, x, y): n = nd('ShaderNodeMath', operation=op); [L(v, n.inputs[k]) if hasattr(v, 'node') else setattr(n.inputs[k], 'default_value', v) for k, v in enumerate((x, y))]; return n.outputs[0]
    def norm(v, mean, sd): return math_('DIVIDE', math_('SUBTRACT', v, mean / 255), sd / 255)
    def mix(f, x, y): return math_('ADD', math_('MULTIPLY', x, math_('SUBTRACT', 1., f)), math_('MULTIPLY', y, f))
    nz = nd('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .22 * 17 / rep; L(g.outputs['Object'], nz.inputs['Vector']); rm = nd('ShaderNodeMapRange'); L(nz.outputs[0], rm.inputs[0]); rm.inputs[1].default_value = .44; rm.inputs[2].default_value = .56
    f6 = mix(rm.outputs[0], norm(tex('Paper006_4K-JPG_Roughness.jpg', rot, rep, 0.), 111.9, 10.6), norm(tex('Paper006_4K-JPG_Roughness.jpg', rot + 1.9, rep * 1.31, .37), 111.9, 10.6))
    v = mix(ribs, f6, norm(tex('Paper004_4K-JPG_Roughness.jpg', rot * .3, rep * 1.15, .2), 148.9, 8.1)) if ribs else f6
    c6 = mix(rm.outputs[0], norm(tex('Paper006_4K-JPG_Color.jpg', rot, rep, 0.), LM, LS), norm(tex('Paper006_4K-JPG_Color.jpg', rot + 1.9, rep * 1.31, .37), LM, LS)); v2 = math_('ADD', math_('MULTIPLY', c6, .30), math_('MULTIPLY', v, .035 + .08 * ribs))
    vc = nd('ShaderNodeVertexColor', layer_name='Col'); sc_ = nd('ShaderNodeVectorMath', operation='SCALE'); L(vc.outputs[0], sc_.inputs[0]); k = math_('MAXIMUM', math_('ADD', 1., v2), .35); L(k, sc_.inputs['Scale']); L(sc_.outputs[0], b.inputs['Base Color'])
    L(math_('SUBTRACT', .80, math_('MULTIPLY', v, .05)), b.inputs['Roughness']); bp = nd('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .0008 * rep / 17; L(v, bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal']); return m
def mat(name, bump=0, scale=60, sheen=.25, rough=.86, col=None, metal=0, trans=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Specular IOR Level'].default_value = .28; b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .5
    if col is None: v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; t.links.new(v.outputs[0], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*col, 1)
    if bump:
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 3; g = t.nodes.new('ShaderNodeTexCoord'); t.links.new(g.outputs['Object'], n.inputs['Vector']); p = t.nodes.new('ShaderNodeBump'); p.inputs['Strength'].default_value = bump; p.inputs['Distance'].default_value = .008; t.links.new(n.outputs[0], p.inputs['Height']); t.links.new(p.outputs[0], b.inputs['Normal'])
    return m
PAPER = [paper('p%d' % i, [0, .15, .75, .1, .6][i % 5], .5 + i * 1.7) for i in range(len(SH))]; FAR = [paper('q%d' % i, .3, .4 + i, True, 110., .12) for i in range(5)]; FIBM = mat('fibre', 0, col=(.78, .69, .55), sheen=.1, rough=.7); GOLD = mat('gold', .4, 30, 0, .30, (.86, .57, .22), 1)
if not GRID:
    step = 1.15 / min(1, K * 1.05); sx = np.arange(-70, W + 70, step)
    for i in range(1, len(SH)) if 0 else range(0, len(SH)):
        e0, es = edge(i, sx), edge(i, sx, False); y0 = yd(es); up = yd(edge(i + 1, sx, False) * 1.22 + 1.6) if i + 1 < len(SH) else np.full_like(sx, yd(136.)); n = int(max(24, (y0 - up).max() / step)); v = np.linspace(0, 1, n)[:, None] ** 1.0
        base = dy(y0 + (up - y0) * v); s0 = base - es; D = base + (e0 - es) * np.exp(-s0 / (.45 * (1 + es * .02))); X = (sx - CX) / F * D; s = np.maximum(D - e0, 0) * .93
        z, C, core = sheet(i, X, D, s, s0 * .93); grid('s%d' % i, np.stack([X, D, z], -1), C, PAPER[i]).pass_index = i + 1
        # 撕口上翘出来的真纤维
        if i:
            dens = min(130, 1100 / es.mean()); wid = (sx[-1] - sx[0]) / F * es.mean(); m = int(wid * dens * 5 * min(1, K * 2)); r = np.random.default_rng(200 + i); px = r.uniform(-60, W + 60, m); ed = edge(i, px); q = 1 + ed * .02; o = r.beta(1, 1.6, m) * .10 * q; rd = ed + o; rx = (px - CX) / F * rd
            rz, _, _ = sheet(i, rx[None], rd[None], o[None] * .93, np.maximum(rd - edge(i, px, False), 0)[None] * .93); rz = rz[0]; L = np.minimum(r.exponential(.018, m) + .018, .10) * q; an = r.normal(-np.pi / 2, .95, m); bend = r.normal(0, 2.4, m); lift = r.normal(.02, .24, m)
            t = np.linspace(0, 1, 6)[None]; aa = an[:, None] + bend[:, None] * t; dx = np.cumsum(np.cos(aa), 1) / 6 * L[:, None]; dyy = np.cumsum(np.sin(aa), 1) / 6 * L[:, None]; P = np.stack([rx[:, None] + dx, rd[:, None] + dyy, rz[:, None] - .004 + lift[:, None] * L[:, None] * t - .25 * L[:, None] * t ** 2], -1)
            cu = bpy.data.hair_curves.new('f%d' % i); cu.add_curves([6] * m); cu.points.foreach_set('position', P.astype('f4').ravel()); R = (np.maximum(.0011, .22 / F * rd) * r.uniform(.6, 1.4, m))[:, None] * np.linspace(1, .45, 6)[None]; cu.points.foreach_set('radius', R.astype('f4').ravel()); cu.materials.append(FIBM); sc.collection.objects.link(bpy.data.objects.new('f%d' % i, cu))
        # 金箔屑：真的小薄片，贴着纸，略翘
        r = np.random.default_rng(300 + i); lo, hi = float(es.min()), float(edge(min(i + 1, len(SH) - 1), sx, False).max()); m = 170 if i < 5 else 60; V, Q = [], []
        for _ in range(m):
            d0 = dy(r.uniform(yd(np.array(hi)), yd(np.array(lo)))) if hi > lo else lo; x0 = r.uniform(-1, 1) * d0 * .37; eps = float(d0 - np.interp(x0 / d0 * F + CX, sx, es)); 
            if eps < .7 or clean(np.array(x0), np.array(d0)) > .4: continue
            k = 9; a = np.sort(r.uniform(0, 2 * np.pi, k)); R = np.minimum(r.lognormal(-4.0, .75), .05) * (1 + d0 * .03) * r.uniform(.35, 1.3, k); px, py = x0 + R * np.cos(a), d0 + R * np.sin(a); zc = sheet(i, np.array([[x0]]), np.array([[d0]]), np.array([[eps]]))[0][0, 0]; tl = r.normal(0, .16, 2); b = len(V) * 1
            V += [(px[u], py[u], zc + .010 + (px[u] - x0) * tl[0] + (py[u] - d0) * tl[1]) for u in range(k)]; Q.append([b + u for u in range(k)])
        if Q: raw('g%d' % i, np.array(V), np.array(Q), GOLD, smooth=False)
    # ---- 远处：立着的几层撕过的厚纸，一层比一层远，最后一张当天 ----
    for i, (D, yl, ym, yr, am, tone) in enumerate([(130, 276, 258, 234, 7, 1.05), (185, 222, 246, 268, 8, 1.25), (290, 219, 214, 205, 6, .8)]):
        u = (sx / S - 28.8) / 390; top = yl * (1 - u) + yr * u + (ym - (yl + yr) / 2) * .4 * np.sin(np.clip(u, 0, 1) * np.pi) + am * N(u * 1.4, i * 5.1) * .45 + 1.6 * N(u * 7, i + .4); jag = 1.0 * N(u * 26, i) + .9 * N(u * 80, i) + .5 * N(u * 210, i); n = int(330 * K + 60); v = np.linspace(0, 1, n)[:, None]; y = top + ((300 if i == 0 else 272) - top) * v; y = y + jag * np.exp(-(y - top) / 2.5); top = top + jag; sd = y - top; x = (sx - CX) / F * D + 0 * v; zz = EYE + (HOR - y * S) / F * D
        g = D / 40; w = np.maximum(.25, [2.4, 2.0, 1.7, 1.2, 1.0][i] + 4.2 * N(u * 7, i + 9) + 1.6 * N(u * 60, i + 3)) + 1.2 * N(u * 70, y / 3); core = 1 - ss(-.3, .3, sd - w); rel = g * (.10 * fbm(x / 50, zz / 50, 2, 80 + i) + .006 * scan2(CRUM, x + i * 40., zz, 170, i + 2) + .02 * fbm(x / 4, zz / 4, 3, 85)) + np.where(sd < w, -.5 * (1 - sd / w), 0) * g * .25
        for k in range(5): r = np.random.default_rng(400 + i * 9 + k); a = r.uniform(.2, 2.9); dd = (np.cos(a) * x + np.sin(a) * zz) / D * 5 - r.uniform(-1, 1); rel = rel - g * .22 * r.uniform(.4, 1) * np.exp(-np.abs(dd) / .16)
        c = np.array([.125, .100, .076]) * tone * (1 + .3 * fbm(x / 20, zz / 20, 4, 90 + i))[..., None]; c = c * (1 - core[..., None]) + core[..., None] * np.array([.72, .61, .47]) * [.95, .85, .75, .65, .55][i]; lean = (zz - zz[-1:]) * .10
        cove = (24 if i == 0 else 18) * (1 + .25 * N(x / 38, i * 3.3)) * v ** 2.6   # 底下兜过来，接到桌面
        grid('b%d' % i, np.stack([x, D + rel + lean - cove, zz], -1), np.clip(c, .01, .8), FAR[i])
    D = 420; xs = np.linspace(-190, 190, int(900 * K) + 80); zs = np.linspace(-20, 230, int(700 * K) + 80)[:, None]; x = xs + 0 * zs; z = zs + 0 * xs; rel = 1.6 * fbm(x / 95, z / 95, 2, 95) + .05 * scan2(CRUM, x, z + 60, 420, 3) + .10 * fbm(x / 9, z / 9, 4, 96, .5)
    for k in range(9): r = np.random.default_rng(500 + k); a = r.uniform(0, np.pi); dd = (np.cos(a) * x + np.sin(a) * (z - 90)) / 60 - r.uniform(-1.6, 1.6) + .05 * N(x / 30, z / 30, k); rel = rel + 1.6 * r.choice([-1, 1]) * np.exp(-np.abs(dd) / .22)
    grid('sky', np.stack([x, D - rel, z], -1), np.array([.075, .062, .050]) * (1 + .3 * fbm(x / 40, z / 40, 4, 97))[..., None], FAR[4])
    r = np.random.default_rng(600); V, Q = [], []
    for _ in range(110):
        x0, z0 = r.uniform(-150, 150), r.uniform(28, 170); R = r.lognormal(-1.0, .6) * r.uniform(.4, 1.3, 8); a = np.sort(r.uniform(0, 6.283, 8)); b = len(V); tl = r.normal(0, .5, 2); V += [(x0 + R[u] * np.cos(a[u]), D - 24 + R[u] * (tl[0] * np.cos(a[u]) + tl[1] * np.sin(a[u])), z0 + R[u] * np.sin(a[u])) for u in range(8)]; Q.append([b + u for u in range(8)])
    raw('gs', np.array(V), np.array(Q), GOLD, smooth=False)
# ---- 光 ----
def aim(o, v):
    from mathutils import Vector; o.rotation_euler = Vector(v).to_track_quat('-Z', 'Y').to_euler()
def lamp(name, kind, e, col, loc=(0, 0, 0), v=(0, 0, -1), **kw):
    l = bpy.data.lights.new(name, kind); l.energy = e; l.color = col
    for k, x in kw.items(): setattr(l, k, x)
    o = bpy.data.objects.new(name, l); o.location = loc; aim(o, v); sc.collection.objects.link(o); return o
az, el = math.radians(AZ), math.radians(EL); dirv = (math.cos(az) * math.cos(el), -math.sin(az) * math.cos(el), -math.sin(el))   # 从左边来，az>0 略从后面
key = lamp('key', 'SUN', float(A.get('key', 6.1)), (1, .70, .42), v=dirv, angle=math.radians(2.6 if WIN else 5.5)); key.lightgroup = 'main'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.60, .72, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = float(A.get('fill', .26)); en = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); en.image = bpy.data.images.load(MAT + '/studio_small_06_2k.hdr'); hs = w.node_tree.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .18; w.node_tree.links.new(en.outputs[0], hs.inputs['Color']); w.node_tree.links.new(hs.outputs[0], w.node_tree.nodes['Background'].inputs[0]); w.lightgroup = 'main'
fl = lamp('fill', 'AREA', float(A.get('soft', 5200)), (1, .80, .60), (-26, 34, 20), (.75, -.35, -.55), size=9); fl.lightgroup = 'main'
bk = lamp('back', 'AREA', float(A.get('back', 120000)), (1, .66, .38), (-105, 95, 34), (.86, .5, -.02), size=30); bk.lightgroup = 'main'
# 挡板：近处和右上压暗，光只扫过中间
BL = mat('black', 0, col=(.01, .01, .01), sheen=0)
def board(pts):
    raw('board', np.array(pts, 'f8'), np.arange(len(pts))[None], BL, smooth=False).visible_camera = False
if not GRID:
    X0 = -30; tn = math.tan(el) / math.cos(az); sh = lambda x, d: ((X0, d + (x - X0) * math.tan(az), (x - X0) * tn))
    lo = lambda d, x: sh(x, d)   # 地上 (x,d) 正好在影子边
    a, b, c, e = lo(-6, 30), lo(10.4, 9), lo(12.6, -1), lo(14.2, -9); board([(X0, -40, -2), (X0, -40, a[2]), a, b, c, (X0, e[1], .3), (X0, e[1], -2)])
    if WIN:
        def bar(p): board([lo(d, x) for d, x in p])
        XF = -170; yf = 70 - XF * math.tan(az); board([(XF, yf, -2), (XF, yf, 260), (XF, 1500, 260), (XF, 1500, -2)])      # 远处立着的纸不吃直射光，只留贴着照的那盏
        bar([(5, 5.2), (5, 7.6), (90, 7.6), (90, 5.2)]); bar([(21.5, -40), (24.5, -40), (24.5, 40), (21.5, 40)]); bar([(50, -40), (56, -40), (56, 40), (50, 40)])      # 窗棂：一竖两横
    else:
        f1, f2, f3 = lo(58, -30), lo(84, 16), lo(135, 60); board([(X0, f1[1], -2), f1, f2, f3, (X0, 600, 60), (X0, 600, -2)])
# ---- 替身：只留影子和反光，不露脸 ----
def ghost(o): o.visible_camera = False
if OBJ:
    OR = mat('fur', 0, col=(.55, .16, .025), sheen=.5); DK = mat('die', 0, col=(.05, .04, .025), sheen=0, rough=.4)
    def ball(x, y, z, a, b, c, m, ry=0): bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=(x, y, z)); o = bpy.context.object; o.scale = (a, b, c); o.rotation_euler = (0, ry, 0); o.data.materials.append(m); ghost(o); return o
    px, pd = PET; k = pd / (F / S)            # 屏上一点在宠物那儿有多长
    ball(px, pd + 1.2, 80 * k, 50 * k, 2.6, 74 * k, OR); ball(px, pd + 1.2, 145 * k, 40 * k, 2.4, 45 * k, OR)
    for q in (-1, 1): ball(px + q * 27 * k, pd + 1.1, 9 * k, 22 * k, 1.5, 9 * k, OR); ball(px + q * 88 * k, pd + .8, 72 * k, 58 * k, 1.5, 24 * k, OR, q * .62)
    ball(DIE[0] - .05, DIE[1] + 1.0, 1.42, 1.34, 1.32, 1.33, DK); fo = ball(FOE[0], FOE[1] + .5, 2.25, 2.35, 2.35, 2.25, DK)
    gm = DK.copy(); fo.data.materials[0] = gm; b_ = gm.node_tree.nodes['Principled BSDF']; b_.inputs['Emission Color'].default_value = (1, .55, .17, 1); b_.inputs['Emission Strength'].default_value = float(A.get('glow', 2.6))   # 远骰子自己发光，光照在真的起伏上
if GRID:
    m = bpy.data.materials.new('e'); m.use_nodes = True; t = m.node_tree; e = t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
    raw('p', np.array([[-900, 1, 0], [900, 1, 0], [900, 4e5, 0], [-9e5, 4e5, 0], ]), np.array([[0, 1, 2, 3]]), BL)
    for x, d in (PET, DIE, FOE):
        r = d * 3 / (F / S) ; a = np.linspace(0, 6.283, 24, endpoint=False); raw('m', np.c_[x + r * np.cos(a), d + r * np.sin(a) * d / EYE, a * 0 + .001], np.arange(24)[None], m)
# ---- 相机和出图 ----
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (0, 0, EYE); co.rotation_euler = (math.pi / 2, 0, 0)
cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = F / W * 36; cam.shift_y = -(H / 2 - HOR) / W; cam.clip_end = 1e6
if not GRID: cam.dof.use_dof = True; cam.dof.focus_distance = float(A.get('focus', 17)); cam.dof.aperture_fstop = cam.lens / 1000 / (2 * float(A.get('lens', .022))) * 1
r = sc.render; r.engine = 'CYCLES'; cr = [float(v) for v in A['crop'].split(',')] if 'crop' in A else None; r.use_border = r.use_crop_to_border = bool(cr)
if cr: r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = cr[0] / W, cr[2] / W, 1 - cr[3] / H, 1 - cr[1] / H
r.resolution_x, r.resolution_y = W, H; r.resolution_percentage = int(100 * K); r.threads_mode = 'FIXED'; r.threads = 4; c = sc.cycles; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .012; c.max_bounces = 5; c.diffuse_bounces = 4; c.use_denoising = bool(int(A.get('dn', 1))); c.denoiser = 'OPENIMAGEDENOISE'; c.use_light_tree = False
vl = sc.view_layers[0]
for n in ('main', 'glow'): vl.lightgroups.add(name=n) if hasattr(vl.lightgroups, 'add') else None
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view as wc
from mathutils import Vector
if GRID:
    for n, (x, d) in (('宠物', PET), ('近骰', DIE), ('远骰', FOE)): v = wc(sc, co, Vector((x, d, 0))); print(n, '屏上', round((v.x * W - 90) / S, 2), round((1 - v.y) * H / S, 2))
    v = wc(sc, co, Vector((0, 1e6, EYE))); print('地平线', (1 - v.y) * H / S)
vl.use_pass_diffuse_color = True; vl.use_pass_position = vl.use_pass_object_index = bool(WIN); r.image_settings.media_type = 'MULTI_LAYER_IMAGE'; r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; r.image_settings.color_depth = '16'; r.filepath = OUT; print('建好', round(time.time() - T0), '秒', flush=True)
bpy.ops.render.render(write_still=True); print('渲完', round(time.time() - T0), '秒', flush=True)
