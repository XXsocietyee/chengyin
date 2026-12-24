"""纸本：一整张平的厚纸，后面一排折纸城。Blender（bpy）Cycles。镜头、主光的方向和颜色照 scene/paper 7e040e43 的 场景.py。
先 烘纸.mjs、裁纸.py，再 python 平纸.py <输出.exr> pal=default pass=key|rest tex=<烘纸目录> mat=<材质目录> [k=清晰度] [spp=采样]
key 只有主光照在地上，rest 是其余的光、城和后面那面；两张在 成片.py 里合，灯照出多大一片在那里定。
单位：x 右，y 往远，z 上；眼睛 (0,0,9.6) 平视，和 run-ground/lens.js 一份。"""
import sys, math, time, numpy as np, bpy
A = dict(a.split('=') for a in sys.argv[2:]); OUT = sys.argv[1]; PAL = A.get('pal', 'default'); K = float(A.get('k', 1)); T0 = time.time(); DARK = PAL == 'default'; KEYED = A.get('pass', 'rest') == 'key'; DEEP = float(A.get('deep', .014 if DARK else .0065))
S = 1220 / 390; W, H = 1400, 3100; F = 603 * max(.72, 867 / 844) * S; HOR = (200 + (867 - 350) * .1) * S; EYE = 9.6; PT = 32    # 地上一格 = 故事页 32 点，屏正中那一带纤维正好一样大
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def raw(name, V, Q, mat):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [list(map(int, q)) for q in Q]); me.materials.append(mat); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
IM = {}
def paper(name, stand=False, tone=1., bump=.5):
    """底色 = 故事页那张纸；毛面 = 这张纸自己的深浅 + Paper 006 的短纤维（只当凹凸）"""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; L = t.links.new; b = t.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = .15; b.inputs['Roughness'].default_value = .9
    def nd(k, **kw):
        n = t.nodes.new(k)
        for q, v in kw.items(): setattr(n, q, v)
        return n
    g = nd('ShaderNodeTexCoord')
    def tex(f, sx, sy, ox, oy, cs, ext='MIRROR', rot=0.):
        if (f, cs) not in IM: IM[f, cs] = bpy.data.images.load(f, check_existing=False); IM[f, cs].colorspace_settings.name = cs
        mp = nd('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (-math.pi / 2 if stand else 0, 0, rot); mp.inputs['Scale'].default_value = (sx, 1, sy) if stand else (sx, sy, 1); mp.inputs['Location'].default_value = (ox, oy, 0); L(g.outputs['Object'], mp.inputs[0])
        n = nd('ShaderNodeTexImage', image=IM[f, cs], interpolation='Cubic', extension=ext); L(mp.outputs[0], n.inputs[0]); return n.outputs[0]
    def ma(op, x, y):
        n = nd('ShaderNodeMath', operation=op)
        for k, v in enumerate((x, y)):
            if hasattr(v, 'node'): L(v, n.inputs[k])
            else: n.inputs[k].default_value = v
        return n.outputs[0]
    D = A['tex']; u = PT / 1520 * (1 if not stand else .06); v = PT / 1680 * (1 if not stand else .06)      # 四边各裁 40 点（SHEET 边、红线、黄斑都在里面）；再远就对着翻，那儿纤维已经细过一个像素
    far = tex(f'{D}/cut-{PAL}.png', u, v, .5, 0 if stand else -(5 + 1.25) * v, 'sRGB'); col = far
    if not stand:
        nr = tex(f'{D}/foot-{PAL}.png', PT / 384, PT / 416, .5, -6 * PT / 416, 'sRGB', 'EXTEND'); sp = nd('ShaderNodeSeparateXYZ'); L(g.outputs['Object'], sp.inputs[0]); r = nd('ShaderNodeMapRange'); L(sp.outputs[1], r.inputs[0]); r.inputs[1].default_value = 12.5; r.inputs[2].default_value = 16
        mx = nd('ShaderNodeMix', data_type='RGBA'); L(r.outputs[0], mx.inputs[0]); L(nr, mx.inputs[6]); L(far, mx.inputs[7]); col = mx.outputs[2]
    if tone != 1: s = nd('ShaderNodeVectorMath', operation='SCALE'); L(col, s.inputs[0]); s.inputs['Scale'].default_value = tone; col = s.outputs[0]
    L(col, b.inputs['Base Color'])
    six = A['mat'] + '/Paper006_4K-JPG_'; two = lambda f, rep: ma('ADD', tex(six + f, 1 / rep, 1 / rep, 0, 0, 'Non-Color', 'REPEAT', .5), tex(six + f, 1 / rep / 1.31, 1 / rep / 1.31, .37, .2, 'Non-Color', 'REPEAT', 2.4))
    hs = two('Roughness.jpg', 150 if stand else 17); q = .108 if stand else DEEP
    if not stand:      # 近处是真大小的短纤维；远一点那一档细过一个像素就看不见了，换大一号的接上，宠物脚下才有毛面，再远自己变细
        r2 = nd('ShaderNodeMapRange'); L(sp.outputs[1], r2.inputs[0]); r2.inputs[1].default_value = 13; r2.inputs[2].default_value = 30; hs = ma('ADD', ma('MULTIPLY', hs, ma('SUBTRACT', 1., ma('MULTIPLY', r2.outputs[0], .5))), ma('MULTIPLY', two('Roughness.jpg', 52), ma('MULTIPLY', r2.outputs[0], 2.6)))
    bp = nd('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = q; L(hs, bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal']); return m
def flat(name, col, e=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .9; b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = e; return m
# ---- 地：一个平面，到最远处兜上去就是后面那面，没有第二张纸 ----
raw('ground', [(-400, 1, 0), (400, 1, 0), (400, 300, 0), (-400, 300, 0)], [(0, 1, 2, 3)], paper('ground', bump=float(A.get('bump', 1.))))
R, n = 90, 24; a = np.linspace(0, math.pi / 2, n); prof = [(300 + R * math.sin(t), R - R * math.cos(t)) for t in a] + [(390, 400)]
w_ = raw('sky', [(x, y, z) for y, z in prof for x in (-400, 400)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)], paper('sky', True, 1., .12)); [setattr(p, 'use_smooth', True) for p in w_.data.polygons]
# ---- 折纸城：每栋一张纸折的，正面几道竖折一凹一凸，顶上折个尖、折个斜面或者平着 ----
r = np.random.default_rng(int(A.get('seed', 5))); TONES = [paper('city%d' % i, True, t, .25) for i, t in enumerate((1.5, 1.15, .9) if DARK else (.72, .66, .60))]; EDGE = flat('edge', (.10, .080, .058) if DARK else (.75, .68, .56))
LAMP = flat('lamp', (1, .52, .17), 0 if KEYED else float(A.get('lamp', .42 if DARK else 2.2))); HOLE = flat('hole', (.006, .005, .005) if DARK else (.20, .16, .12))
def house(x0, w, d, h, kind, mat, lit):
    n = 2 * int(r.integers(1, 3)); xs = x0 + np.linspace(0, w, n + 1); fold = w / n * .55; ys = d + np.array([fold if i % 2 else 0 for i in range(n + 1)]); back = d + w * .8
    if kind == 'gable': tz = h - np.abs(np.linspace(-1, 1, n + 1)) * w * .36
    elif kind == 'shed': tz = h - np.linspace(0, 1, n + 1) * w * .34 * r.choice([-1, 1]); tz -= tz.max() - h
    elif kind == 'saw': tz = np.array([h - (w / n * .5 if i % 2 else 0) for i in range(n + 1)])
    else: tz = np.full(n + 1, h)
    V, Q = [], []; e = max(.10, d * .0011)
    for x, y, z in zip(xs, ys, tz): V += [(x, y, -.2), (x, y, z), (x, back, z), (x, back, -.2)]
    for i in range(n): p, q = i * 4, i * 4 + 4; Q += [(p, q, q + 1, p + 1), (p + 1, q + 1, q + 2, p + 2)]
    Q += [(0, 1, 2, 3), (n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4)]; raw('h', V, Q, mat)
    V, Q = [], []      # 纸的厚边：顶上一道细的浅线
    for i in range(n): b = len(V); V += [(xs[i], ys[i] - .05, tz[i] - e), (xs[i + 1], ys[i + 1] - .05, tz[i + 1] - e), (xs[i + 1], ys[i + 1] - .05, tz[i + 1] + e * .4), (xs[i], ys[i] - .05, tz[i] + e * .4)]; Q.append((b, b + 1, b + 2, b + 3))
    raw('e', V, Q, EDGE)
    pw = w / n; ww, wh, gz = pw * .20, pw * .32, pw * .62      # 窗：剪出来的小方口，亮的没几个
    for i in range(n):
        z = 1.6
        while z + wh < min(tz[i], tz[i + 1]) - pw * .25:
            for c in (.32, .68):
                if r.random() < .34: continue
                m = LAMP if r.random() < lit else HOLE; f = lambda k: (xs[i] + pw * k, ys[i] + (ys[i + 1] - ys[i]) * k - .06); a_, b_ = f(c - ww / pw / 2), f(c + ww / pw / 2); raw('w', [(*a_, z), (*b_, z), (*b_, z + wh), (*a_, z + wh)], [(0, 1, 2, 3)], m)
            z += gz
for j, (d, lo, hi, wa, wb) in enumerate([(150, 5.5, 13.5, 6.5, 11), (190, 11, 17.5, 8, 13), (240, 14, 21, 10, 17)]):
    x = -d * .43
    while x < d * .43:
        w = r.uniform(wa, wb); u = abs(x + w / 2) / (d * .36); h = r.uniform(lo, hi) * (.72 + .28 * min(1, u)); house(x, w, d + (r.uniform(-15, 12) if j == 0 else r.uniform(0, 8)), h, str(r.choice(['gable', 'shed', 'flat', 'saw', 'gable'])), TONES[j], [.16, .10, .05][j]); x += w + (r.uniform(0, 1.2) if r.random() < .7 else r.uniform(2, 6))
# ---- 光：主光左边来、略偏后 14 度、高 25 度、暖橙，和旧图一份 ----
from mathutils import Vector
def lamp(name, kind, e, col, v, loc=(0, 0, 0), **kw):
    l = bpy.data.lights.new(name, kind); l.energy = e; l.color = col; [setattr(l, k, x) for k, x in kw.items()]; o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = Vector(v).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
az, el = math.radians(14), math.radians(25); ray = lambda a, e: (math.cos(a) * math.cos(e), -math.sin(a) * math.cos(e), -math.sin(e)); COL = (1, .70, .42) if DARK else (1, .93, .84)      # 浅纸要和故事页那张一个颜色，灯只留一点暖
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, .97, .93, 1); bg.inputs[1].default_value = 0 if KEYED else .5 if DARK else .8; w.light_settings.distance = 48
if KEYED:
    G = bpy.data.collections.new('g'); G.objects.link(bpy.data.objects['ground']); K1 = lamp('key', 'SUN', 3, COL, ray(az, el), angle=math.radians(5)); K1.light_linking.receiver_collection = G; K1.light_linking.blocker_collection = G      # 楼的影子由贴地那一圈来管
else: lamp('low', 'SUN', 1.5 if DARK else .5, (1, .84, .68), ray(-math.radians(24), math.radians(17)), angle=math.radians(14))      # 很弱的一盏，从左前擦过来：暗处也看得见毛面，楼的折面分得开
# ---- 相机和出图 ----
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (0, 0, EYE); co.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = F / W * 36; cam.shift_y = -(H / 2 - HOR) / W; cam.clip_end = 1e5
q = sc.render; q.engine = 'CYCLES'; q.resolution_x, q.resolution_y = W, H; q.resolution_percentage = int(100 * K); q.threads_mode = 'FIXED'; q.threads = int(A.get('th', 4)); q.film_transparent = False; cr = [float(v) for v in A['crop'].split(',')] if 'crop' in A else None; q.use_border = q.use_crop_to_border = bool(cr)
if cr: q.border_min_x, q.border_max_x, q.border_min_y, q.border_max_y = cr[0] / W, cr[2] / W, 1 - cr[3] / H, 1 - cr[1] / H
c = sc.cycles; c.samples = int(A.get('spp', 48)); c.use_adaptive_sampling = False; c.max_bounces = 0 if KEYED else 3; c.diffuse_bounces = 0 if KEYED else 2; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.pixel_filter_type = 'BLACKMAN_HARRIS'; c.filter_width = 1.3
sc.view_layers[0].use_pass_ambient_occlusion = not KEYED; q.image_settings.media_type = 'MULTI_LAYER_IMAGE'; q.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; q.image_settings.color_depth = '16'; q.filepath = OUT; print('建好', round(time.time() - T0), flush=True); bpy.ops.render.render(write_still=True); print(PAL, '渲完', round(time.time() - T0), '秒', flush=True)
