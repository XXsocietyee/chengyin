# -*- coding: utf-8 -*-
"""背包小图:伞、明信片。Blender(bpy)Cycles CPU,几何、材质、画面全部由本脚本生成,不读任何外部素材。
  pip install bpy pillow numpy scipy imagequant
  python make.py umbrella|postcard [--draft] [--out 目录]   渲一件(成品 512,1024 渲完缩小)
  python make.py compare --refs 旧图目录 [--out 目录]         拼对照图(旧图:cake/charm/ticket/tea.png)
"""
import sys, os, math, argparse, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter1d, gaussian_filter1d

TAU = 2 * math.pi
TMP = tempfile.mkdtemp(prefix='petlose-')
rng = np.random.default_rng(20261224)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def fbm(h, w, scale, octaves=4, seed=0, aspect=1.0):
    """平滑噪声,约 -1..1;aspect>1 = 横向拉长"""
    r = np.random.default_rng(seed); out = np.zeros((h, w)); amp = 1
    for o in range(octaves):
        s = scale / 2 ** o
        gh, gw = int(h / s) + 4, int(w / (s * aspect)) + 4
        yy, xx = np.mgrid[0:h, 0:w]
        out += amp * map_coordinates(r.normal(size=(gh, gw)), [yy / s + 1, xx / (s * aspect) + 1], order=3, mode='nearest')
        amp *= .5
    return out / 1.6

def fibres(h, w, n, seed, lmin=20, lmax=90):
    """纸纤维:随机短弧线叠出来的高度图,0..1"""
    r = np.random.default_rng(seed); im = Image.new('L', (w, h), 128); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y, a, L, c = r.uniform(0, w), r.uniform(0, h), r.uniform(0, TAU), r.uniform(lmin, lmax), r.normal(0, .02)
        pts = []
        for _ in range(12):
            pts.append((x, y)); x += math.cos(a) * L / 12; y += math.sin(a) * L / 12; a += c * 6
        d.line(pts, fill=int(r.uniform(60, 200)), width=int(r.integers(1, 4)))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(.9)), float) / 255

def save_img(a, name):
    p = os.path.join(TMP, name); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p); return p

# ───────────────────────── Blender 小工具 ─────────────────────────
def B():
    import bpy; return bpy

def reset():
    bpy = B(); bpy.ops.wm.read_factory_settings(use_empty=True)

def mesh(name, V, F, mat, attrs=None, smooth=True, M=None, midx=None):
    bpy = B(); V = np.asarray(V, np.float32); F = np.asarray(F, np.int32)
    me = bpy.data.meshes.new(name); k = F.shape[1]
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.full(len(F), smooth))
    for m in (mat if isinstance(mat, (list, tuple)) else [mat]): me.materials.append(m)
    if midx is not None: me.polygons.foreach_set('material_index', np.asarray(midx, np.int32))
    for n, a in (attrs or {}).items():
        at = me.attributes.new(n, 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.asarray(a, np.float32).ravel())
    me.validate(); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if M is not None: ob.matrix_world = M
    return ob

def grid_faces(nr, nc, wrap=False):
    i = np.arange(nr - 1)[:, None]; j = np.arange(nc if wrap else nc - 1)[None]; j2 = (j + 1) % nc
    return np.stack(np.broadcast_arrays(i * nc + j, i * nc + j2, (i + 1) * nc + j2, (i + 1) * nc + j), -1).reshape(-1, 4)

def lathe(name, prof, mat, n=96, M=None):
    """prof: [(z, r)],沿 z 旋转;先加密再转"""
    p = np.array(prof, float); p = p if p[0, 0] < p[-1, 0] else p[::-1]; th = np.linspace(0, TAU, n, endpoint=False)
    V = np.stack([p[:, 1:2] * np.cos(th), p[:, 1:2] * np.sin(th), np.repeat(p[:, :1], n, 1)], -1)
    ob = mesh(name, V.reshape(-1, 3), grid_faces(len(p), n, True), mat, {'rest': V.reshape(-1, 3)}, M=M)
    m = ob.modifiers.new('b', 'BEVEL'); m.width = .012; m.segments = 3; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(25)
    return ob

def tube(name, P, rad, mat, n=24, M=None, cap=True):
    """沿折线 P 扫一根管;rest = 掰直后的坐标(木纹、麻绳都按它长)"""
    P = np.asarray(P, float); m = len(P); rad = np.broadcast_to(rad, (m,)).astype(float)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    u = np.cross(T[0], [0, 1, 0]) if abs(T[0][1]) < .9 else np.cross(T[0], [1, 0, 0]); u /= np.linalg.norm(u); U = []
    for t in T:
        u = u - t * (u @ t); u /= np.linalg.norm(u); U.append(u)
    U = np.array(U); W = np.cross(T, U); th = np.linspace(0, TAU, n, endpoint=False)
    c, si = np.cos(th)[None, :, None], np.sin(th)[None, :, None]; R = rad[:, None, None]
    V = P[:, None] + R * (U[:, None] * c + W[:, None] * si)
    rest = np.concatenate([R * c, R * si, np.repeat(s[:, None, None], n, 1)], -1)
    return mesh(name, V.reshape(-1, 3), grid_faces(m, n, True), mat, {'rest': rest.reshape(-1, 3)}, M=M)

class Mat:
    """节点材质的短写法"""
    def __init__(s, name):
        bpy = B(); s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree
        s.bsdf = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED')
    def n(s, typ, ins=None, **props):
        nd = s.t.nodes.new('ShaderNode' + typ)
        for k, v in props.items(): setattr(nd, k, v)
        for k, v in (ins or {}).items(): s.put(nd.inputs[k], v)
        return nd
    def put(s, sock, v):
        if hasattr(v, 'is_output'): s.t.links.new(v, sock)
        else:
            if sock.type == 'RGBA' and len(v) == 3: v = (*v, 1)
            sock.default_value = v
    def set(s, **kw):
        for k, v in kw.items(): s.put(s.bsdf.inputs[k.replace('_', ' ')], v)
        return s
    def attr(s, name): return s.n('Attribute', attribute_name=name).outputs['Vector']
    def map(s, v, scale=(1, 1, 1), loc=(0, 0, 0)): return s.n('Mapping', {'Vector': v, 'Scale': scale, 'Location': loc}).outputs[0]
    def noise(s, v, scale, detail=4, rough=.55, dist=0): return s.n('TexNoise', {'Vector': v, 'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': dist}).outputs[0]
    def math(s, op, a, b=0.0, c=None):
        nd = s.n('Math', operation=op); s.put(nd.inputs[0], a); s.put(nd.inputs[1], b)
        if c is not None: s.put(nd.inputs[2], c)
        return nd.outputs[0]
    def rng(s, v, a, b, c, d): return s.n('MapRange', {'Value': v, 'From Min': a, 'From Max': b, 'To Min': c, 'To Max': d}).outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        nd = s.n('Mix', data_type='RGBA', blend_type=mode); s.put(nd.inputs[0], f); s.put(nd.inputs[6], a); s.put(nd.inputs[7], b); return nd.outputs[2]
    def sep(s, v): return s.n('SeparateXYZ', {0: v}).outputs
    def img(s, path, v, color=True):
        im = B().data.images.load(path); im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
        return s.n('TexImage', {'Vector': v}, image=im, interpolation='Cubic', extension='EXTEND').outputs
    def bump(s, h, dist, strength=1.0, nrm=None):
        i = {'Height': h, 'Distance': dist, 'Strength': strength}
        if nrm is not None: i['Normal'] = nrm
        return s.n('Bump', i).outputs[0]

def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))

def metal(name, col, rough=.25, scr=40):
    m = Mat(name); v = m.attr('rest'); a = m.noise(m.map(v, (1, 1, .15)), scr, 5); b = m.noise(v, 6, 4)
    m.set(Base_Color=m.mix(m.rng(b, .5, .8, 0, .6), col, tuple(c * .35 for c in col)), Metallic=1.0,
          Roughness=m.math('ADD', m.rng(a, .3, .7, rough * .7, rough * 1.4), m.rng(b, .5, .8, 0, .2)), Normal=m.bump(a, .004, .5))
    return m.m

def area(loc, tgt, size, power, col=(1, 1, 1), size_y=None, only=None):
    bpy = B(); from mathutils import Vector
    L = bpy.data.lights.new('L', 'AREA'); L.energy = power; L.color = col; L.shape = 'RECTANGLE'; L.size = size; L.size_y = size_y or size
    o = bpy.data.objects.new('L', L); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
    if only is not None: o.light_linking.receiver_collection = only          # 只照这一组物体

def render(path, draft, dist=15, lens=50, fill=.86, world=.1, exposure=0.0):
    """取景:所有顶点投影,长边正好占 fill,居中"""
    bpy = B(); from bpy_extras.object_utils import world_to_camera_view
    sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
    co.location = (0, -dist, 0); co.rotation_euler = (math.pi / 2, 0, 0); cam.lens = lens; cam.sensor_width = 36; sc.camera = co
    px = 512 if draft else 1024
    sc.render.resolution_x = sc.render.resolution_y = px; bpy.context.view_layer.update()
    lo, hi = np.full(2, 1e9), np.full(2, -1e9)
    for o in sc.objects:
        if o.type != 'MESH': continue
        n = len(o.data.vertices); a = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
        M = np.array(o.matrix_world); w = a @ M[:3, :3].T + M[:3, 3]
        q = np.stack([w[:, 0], w[:, 2]], 1) / (w[:, 1:2] + dist) * lens / 36
        lo = np.minimum(lo, q.min(0)); hi = np.maximum(hi, q.max(0))
    k = fill / (hi - lo).max(); cam.lens = lens * k; c = (lo + hi) / 2 * k; cam.shift_x, cam.shift_y = c
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[1].default_value = world
    # 灰棚:上亮下暗、带几道明暗,金属才有东西可反射
    nt = w.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); wv = nt.nodes.new('ShaderNodeTexWave'); wv.bands_direction = 'DIAGONAL'; wv.inputs['Scale'].default_value = .55; wv.inputs['Distortion'].default_value = 1.5
    cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[0].color = .25, (.10, .12, .16, 1); e[1].position, e[1].color = .8, (1.7, 1.8, 2.0, 1)
    nt.links.new(tc.outputs['Generated'], wv.inputs['Vector']); nt.links.new(wv.outputs['Fac'], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = 64 if draft else 320; cy.use_adaptive_sampling = False
    cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; cy.sample_clamp_indirect = 6
    cy.max_bounces = 10; cy.pixel_filter_type = 'BLACKMAN_HARRIS'; cy.filter_width = 1.3
    sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = exposure
    raw = os.path.join(TMP, 'raw.png'); sc.render.filepath = raw; bpy.ops.render.render(write_still=True); finish(raw, path)

def finish(raw, path):
    """1024→512:预乘透明后再缩,边上不带黑白毛边;再量化到 256 色 PNG"""
    im = Image.open(raw).convert('RGBA'); a = np.asarray(im, float) / 255
    if im.size[0] != 512:
        pm = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1)
        pm = np.stack([np.asarray(Image.fromarray(pm[..., i].astype(np.float32), 'F').resize((512, 512), Image.LANCZOS)) for i in range(4)], -1)
        al = np.clip(pm[..., 3:], 0, 1); a = np.concatenate([np.clip(pm[..., :3] / np.maximum(al, 1e-4), 0, 1), al], -1)
    a[a[..., 3] < .012] = 0
    from scipy.ndimage import label
    lb, n = label(a[..., 3] > 0, np.ones((3, 3))); a[lb != np.bincount(lb.ravel())[1:].argmax() + 1] = 0      # 只留主体,去掉游离像素
    im = Image.fromarray((a * 255 + .5).astype(np.uint8)); im.save(path.replace('.png', '.full.png'))
    import imagequant
    for col, dith in ((256, .9), (256, .6), (224, .5), (192, .5), (160, .5), (128, .6)):
        q = imagequant.quantize_pil_image(im, dithering_level=dith, max_colors=col); q.save(path, optimize=True)
        if os.path.getsize(path) <= 60 * 1000: break
    print(path, os.path.getsize(path), 'bytes', col, dith, 'bbox', im.getchannel('A').point(lambda v: 255 * (v > 20)).getbbox())

# ───────────────────────── 伞 ─────────────────────────
def kraft(lines=True):
    """牛皮纸:纤维 + 斑点 + 两条横线"""
    h, w = 1500, 1000; f = fibres(h, w, 9000, 5, 15, 70); n = fbm(h, w, 160, 5, 6)
    a = np.array([.76, .59, .40])[None, None] * (1 + .035 * n[..., None] + .75 * (f[..., None] - .5))
    r = np.random.default_rng(9); im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    for _ in range(260):
        x, y, t = r.uniform(0, w), r.uniform(0, h), r.uniform(0, TAU); L = r.uniform(3, 14); d.line([(x, y), (x + L * math.cos(t), y + L * math.sin(t))], fill=int(r.uniform(60, 170)), width=2)
    a *= 1 - .5 * np.asarray(im, float)[..., None] / 255
    if lines:
        yy, xx = np.mgrid[0:h, 0:w]
        for y0 in (850, 1130):
            y = y0 + 5 * np.sin(xx / 170); ink = ss(17, 11, np.abs(yy - y)) * ss(150, 158, xx) * ss(850, 842, xx) * (.80 + .25 * n)
            a = a * (1 - ink[..., None]) + ink[..., None] * np.array([.17, .10, .07])
    return save_img(a, 'kraft.png'), save_img(f, 'kraft_h.png')

CLOTH = ('#95a2b7', '#5b677d', '#aebacd', '#282f3b')        # 伞布:干、湿、线头和锁边、纹路缝里
def umbrella(out, draft):
    import bpy; from mathutils import Matrix, Vector
    reset()
    # 摆法:尖头朝左下,柄朝右上并朝镜头探出来(俯看柄端)
    el, dep = math.radians(49), math.radians(24)
    ax = Vector((math.cos(el) * math.cos(dep), -math.sin(dep), math.sin(el) * math.cos(dep)))
    hk = Vector((-math.sin(el), -.42, math.cos(el))); hk = (hk - ax * hk.dot(ax)).normalized(); by = ax.cross(hk)
    M = Matrix((hk, by, ax)).transposed().to_4x4(); M.translation = -(M.to_3x3() @ Vector((0, 0, 2.9)))
    inv = M.to_3x3().inverted(); view = inv @ Vector((0, -1, 0)); thv = math.atan2(view.y, view.x)     # 正对镜头的角度
    H = 4.5; NT, NZ = (1000, 800) if draft else (1600, 1300)
    th = np.linspace(0, TAU, NT, endpoint=False)[None]; t = np.linspace(0, 1, NZ)[:, None]
    ST = .66                                                                                             # 扣带位置
    R = .15 + .67 * t ** .72 + .06 * ss(.8, 1, t) - .165 * np.exp(-((t - ST) / .05) ** 2)
    r0 = np.random.default_rng(3)
    wob = sum(r0.normal(0, .05) * np.sin(k * th + r0.uniform(0, TAU) + r0.uniform(-4, 4) * t) for k in (1, 2, 3, 5))
    ph = 8 * (th + 1.5 * t ** 1.3) / TAU + wob; f = ph - np.floor(ph); kf = np.floor(ph).astype(int) % 8
    lip = .93
    saw = np.where(f < lip, (f / lip) ** 1.25, 1 - ss(lip, 1, f)); amp = .30 * ss(0, .35, t) * (.8 + .35 * r0.random(8)[kf]) * (1 - .35 * np.exp(-((t - ST) / .06) ** 2))
    over = np.where(f < lip, ss(.55, lip, f), 1 - ss(lip, 1, f)) * .13 * ss(.05, .3, t)
    wr = np.zeros_like(f)
    for _ in range(26):                                                                                  # 顺着拉力的长褶
        k = int(r0.integers(7, 30)); wr += r0.normal(0, 1) / k ** .5 * np.sin(k * (th + 1.5 * t ** 1.3) + r0.uniform(-9, 9) * t + r0.uniform(0, TAU) + 1.2 * np.sin(5 * t + r0.uniform(0, 6)))
    near = np.exp(-np.abs(t - ST) / .13); wr *= (.006 + .012 * near) * ss(0, .2, t)
    for _ in range(14):                                                                                  # 斜的碎皱
        a, b = r0.integers(-6, 7), r0.uniform(18, 50); wr += .0035 * r0.normal() * np.sin(a * th + b * t + 2.5 * np.sin(3 * th + r0.uniform(0, 6)) + r0.uniform(0, 6)) * ss(.05, .3, t)
    rr = R * (1 + amp * (saw - .55)) + wr; tt = th + over
    z = t * H + ss(.72, 1, t) * (.30 * (f - .5) + .05 * np.sin(3 * th + 1))
    P = np.stack([rr * np.cos(tt), rr * np.sin(tt), np.broadcast_to(z, rr.shape)], -1)
    uv = np.stack([np.broadcast_to(th * .55, rr.shape), np.broadcast_to(t * H, rr.shape), f], -1)
    rim = P[-1]; inner = []                                                                              # 伞口往里收
    for s, dz in ((.96, .012), (.90, -.01), (.8, -.12), (.6, -.6), (.15, -.9)):
        q = rim.copy(); q[:, :2] *= s; q[:, 2] += dz; inner.append(q)
    V = np.concatenate([P, np.array(inner)]); UV = np.concatenate([uv, np.repeat(uv[-1:], 5, 0)])
    F = grid_faces(len(V), NT, True)

    c = Mat('cloth'); v = c.attr('uvw'); x, y, lp = c.sep(v); fr = 21.0                                   # 布:斜纹 + 湿斑
    warp = c.math('SINE', c.math('MULTIPLY', x, TAU * fr)); weft = c.math('SINE', c.math('MULTIPLY', y, TAU * fr))
    tw = c.math('SINE', c.math('MULTIPLY', c.math('ADD', x, y), TAU * fr * .5))
    weave = c.math('ADD', c.math('MULTIPLY', c.math('MULTIPLY', warp, weft), .8), c.math('MULTIPLY', tw, .2))
    obj = c.n('TexCoord').outputs['Object']; wet = c.rng(c.noise(obj, 1.6, 5, .6), .42, .60, 0, 1); slub = c.noise(c.map(v, (3, 60, 1)), 1, 3)
    base = c.mix(wet, lin(CLOTH[0]), lin(CLOTH[1])); base = c.mix(c.rng(weave, -.8, .8, .40, 0), base, lin(CLOTH[3])); base = c.mix(c.rng(slub, .5, .8, 0, .35), base, lin(CLOTH[2]))
    hem = c.rng(lp, .865, .885, 0, 1); base = c.mix(c.math('MULTIPLY', hem, .35), base, lin(CLOTH[2]))
    c.set(Base_Color=base, Roughness=c.rng(wet, 0, 1, .78, .43), Sheen_Weight=.55, Sheen_Roughness=.35, Sheen_Tint=(.75, .85, 1, 1), Specular_IOR_Level=.5,
          Normal=c.bump(c.math('ADD', weave, c.math('MULTIPLY', slub, 1.4)), .007, .5))
    mesh('canopy', V.reshape(-1, 3), F, c.m, {'uvw': UV.reshape(-1, 3)}, M=M)

    steel = metal('steel', (.78, .79, .81), .16); brass = metal('brass', (.62, .42, .18), .27)
    # 尖头、帽、杆、箍
    lathe('cap', [(.34, .0), (.34, .205), (.20, .212), (.02, .19), (-.10, .165), (-.16, .13), (-.16, .0)], steel, M=M)
    lathe('tip', [(-.1, .0), (-.1, .082), (-.30, .078), (-.32, .098), (-.37, .098), (-.39, .074), (-.86, .052), (-.93, .046), (-.965, .03), (-.975, .0)], steel, M=M)
    lathe('shaft', [(3.4, 0), (3.4, .075), (5.2, .075), (5.2, 0)], steel, M=M)
    lathe('collar', [(5.04, 0), (5.04, .15), (5.07, .20), (5.12, .205), (5.14, .185), (5.17, .185), (5.19, .215), (5.30, .222), (5.33, .20), (5.33, 0)], brass, M=M)
    for k in range(8):                                                                                   # 伞骨头
        j = int(NT * (k + .4) / 8); p = rim[j]; d = np.array([p[0], p[1], 0]); d /= np.linalg.norm(d)
        a = p * [.93, .93, 1] - [0, 0, .25]; b = p * [.90, .90, 1] + [0, 0, .13]
        tube('rib', np.linspace(a, b, 12), .024, steel, 12, M); L = np.linspace(-1, 1, 14)
        tube('ribtip', b + np.outer(L * .045, [0, 0, 1]), .045 * np.sqrt(np.clip(1 - L ** 2, 1e-4, 1)), steel, 16, M)

    # 弯木柄:木纹按掰直后的坐标长
    rh = .20; Rb = .60; s1 = np.linspace(5.30, 6.15, 60); an = np.linspace(0, math.radians(188), 160)[1:]
    path = [(0, 0, q) for q in s1] + [(Rb - Rb * math.cos(q), 0, 6.15 + Rb * math.sin(q)) for q in an]
    e = np.array(path[-1]); d = e - np.array(path[-2]); d /= np.linalg.norm(d); path += [tuple(e + d * q) for q in np.linspace(.01, .42, 60)]
    path = np.array(path); sl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); L = sl[-1]
    rad = rh * (1 + .10 * ss(L - .9, L - .15, sl) + .03 * np.sin(sl * 2.1)); q = np.clip((sl - (L - .16)) / .16, 0, 1); rad = rad * np.sqrt(np.clip(1 - q ** 2.6, 1e-5, 1))
    w = Mat('wood'); v = w.attr('rest'); warpn = w.n('TexNoise', {'Vector': w.map(v, (1.6, 1.6, .55)), 'Scale': 1.5, 'Detail': 3}).outputs['Color']
    p2 = w.n('VectorMath', operation='ADD'); w.put(p2.inputs[0], w.map(v, (1, 1, .07), (.33, .12, 0)))
    sc_ = w.n('VectorMath', operation='SCALE'); w.put(sc_.inputs[0], warpn); sc_.inputs['Scale'].default_value = .16; w.put(p2.inputs[1], sc_.outputs[0])
    ring = w.n('TexWave', {'Vector': p2.outputs[0], 'Scale': 4.6, 'Distortion': 1.6, 'Detail': 3, 'Detail Scale': 1.5}, wave_type='RINGS', rings_direction='Z', wave_profile='SAW').outputs['Fac']
    fine = w.noise(w.map(v, (26, 26, 1.1)), 1.5, 5, .65); pore = w.rng(w.noise(w.map(v, (48, 48, 3.2)), 1.2, 2), .60, .70, 0, 1); big = w.noise(v, 2.2, 4)
    col = w.mix(w.math('POWER', ring, 1.6), lin('#a8683a'), lin('#4a2411')); col = w.mix(w.rng(fine, .35, .7, 0, .6), col, lin('#c08a55')); col = w.mix(w.math('MULTIPLY', pore, .75), col, lin('#241008'))
    col = w.mix(w.rng(big, .5, .72, 0, .55), col, lin('#3c1e10'))
    w.set(Base_Color=col, Roughness=w.math('ADD', w.rng(fine, .3, .7, .42, .60), w.math('MULTIPLY', pore, .2)), Specular_IOR_Level=.4, Coat_Weight=.12, Coat_Roughness=.28,
          Normal=w.bump(w.math('SUBTRACT', w.math('MULTIPLY', fine, .6), pore), .010, .6))
    tube('handle', path, rad, w.m, 72, M)

    # 扣带:贴着布绕一圈,尾巴压一层,一粒金属扣
    row = int(ST * (NZ - 1)); rs = np.zeros(NT)
    idx = (np.mod(tt[row], TAU) / TAU * NT).astype(int); np.maximum.at(rs, idx, rr[row]); rs = maximum_filter1d(rs, NT // 40, mode='wrap')
    hull = gaussian_filter1d(maximum_filter1d(rs, NT // 12, mode='wrap'), NT / 60, mode='wrap') * .985
    b = Mat('band'); v = b.attr('uvw'); x, y, _ = b.sep(v); rib = b.math('SINE', b.math('MULTIPLY', x, TAU * 14)); edge = b.rng(b.math('ABSOLUTE', y), .115, .125, 0, 1)
    b.set(Base_Color=b.mix(b.rng(rib, -1, 1, 0, .8), b.mix(edge, lin('#4d5768'), lin('#7c879b')), lin('#2a303c')), Roughness=.5, Sheen_Weight=.3, Normal=b.bump(rib, .012, .7))
    def band(a0, a1, lift, hw, point=False):
        n = 700; A = np.linspace(a0, a1, n); r = np.interp(np.mod(A, TAU), np.linspace(0, TAU, NT, endpoint=False), hull, period=TAU) + lift
        prof = [(-1, 0), (-1, .7), (-.93, 1), (.93, 1), (1, .7), (1, 0)]; V = []; U = []
        for a, q in zip(A, r):
            h = hw * (math.sqrt(max(1 - max(0, (a - (a1 - .16)) / .16) ** 2, .002)) if point else 1)
            for yy, k in prof: V.append(((q + k * .028) * math.cos(a), (q + k * .028) * math.sin(a), ST * H + yy * h + .035 * math.sin(a - thv))); U.append((a * .6, yy * hw, 0))
        mesh('band', V, grid_faces(n, 6), b.m, {'uvw': U}, smooth=False, M=M)
    band(0, TAU, .0, .135); band(thv - 1.1, thv + .42, .032, .135, True)
    a = thv + .17; rb = np.interp(a % TAU, np.linspace(0, TAU, NT, endpoint=False), hull, period=TAU) + .055
    X = Vector((math.cos(a), math.sin(a), 0)); fr3 = Matrix((X.cross(Vector((0, 0, 1))), Vector((0, 0, 1)), X)).transposed().to_4x4(); fr3.translation = X * rb + Vector((0, 0, ST * H + .035 * math.sin(.17)))
    lathe('snap', [(0, 0), (0, .088), (.018, .092), (.036, .08), (.036, .062), (.028, .056), (.040, .034), (.045, 0)], steel, 64, M @ fr3)

    # 水珠:贴布面的扁水滴
    g = Mat('water'); g.set(Base_Color=(1, 1, 1), Roughness=.0, IOR=1.333, Transmission_Weight=1.0)
    du = np.roll(P, -1, 1) - np.roll(P, 1, 1); dv = np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
    down = np.array(inv @ Vector((0, 0, -1))); vv = np.array(view); placed = []
    lat, lon = np.meshgrid(np.linspace(0, math.pi, 22), np.linspace(0, TAU, 32, endpoint=False), indexing='ij'); r1 = np.random.default_rng(12)
    sizes = [.10, .092, .085, .08, .078, .072, .07, .066, .062, .06, .056, .054, .05, .05] + list(r1.uniform(.022, .045, 60))
    for s in sizes:
        for _ in range(400):
            i, j = int(r1.uniform(.10, .98) * NZ), int(r1.integers(NT)); p, nn = P[i, j], N[i, j]
            if nn @ vv < .30 or f[i, j] > .86 or f[i, j] < .1 or abs(t[i, 0] - ST) < .05: continue
            if any(np.linalg.norm(p - o) < (s + so) * 1.35 for o, so in placed): continue
            placed.append((p, s)); g1 = down - nn * (down @ nn); g1 /= np.linalg.norm(g1); g2 = np.cross(nn, g1); k = np.cos(lat); st = 1 + (.35 if s > .06 else .12) * (np.sin(lat) * np.cos(lon) > 0) * np.sin(lat) * np.cos(lon)
            W = p + s * (np.sin(lat) * np.cos(lon) * st)[..., None] * g1 + s * (np.sin(lat) * np.sin(lon))[..., None] * g2 + s * (.62 * k)[..., None] * nn
            mesh('drop', W.reshape(-1, 3), grid_faces(22, 32, True), g.m, M=M); break

    # 失物签:牛皮纸,只有两条横线和一个孔;麻绳系在柄上
    TW, TH = .98, 1.50; n = 260 if draft else 420; ys = np.linspace(0, -TH, int(n * TH / TW)); xs = np.linspace(-TW / 2, TW / 2, n); X, Y = np.meshgrid(xs, ys); hy = -.20
    ok = (np.abs(X) + 0 * Y <= TW / 2) & ((np.abs(X) - (TW / 2 - .24)) - (-Y) < 0) & (np.hypot(X, Y - hy) > .062)
    Fq = grid_faces(len(ys), n); Fq = Fq[ok.ravel()[Fq].all(1)]
    Z = .10 * (Y / TH) ** 2 + .05 * X * Y + .012 * np.sin(5 * X + 3 * Y) + .10 * np.clip(-Y - TH + .35, 0, 1) * (X > 0) * X
    cimg, himg = kraft(); k = Mat('kraft'); v = k.attr('rest'); uv_ = k.map(v, (1 / TW, 1 / TH, 1), (.5, 1, 0)); C = k.img(cimg, uv_)[0]; Hh = k.img(himg, uv_, False)[0]
    x, y, _ = k.sep(v); ringd = k.n('VectorMath', operation='DISTANCE'); k.put(ringd.inputs[0], v); ringd.inputs[1].default_value = (0, hy, 0)
    C = k.mix(k.math('MULTIPLY', k.math('LESS_THAN', ringd.outputs['Value'], .145), .8), C, lin('#7a3b22'))
    k.set(Base_Color=C, Roughness=.82, Specular_IOR_Level=.25, Normal=k.bump(Hh, .012, .8), Subsurface_Weight=0.0)
    # 签垂在柄下偏右,面朝镜头略侧
    anchor = M @ Vector((0, 0, 5.52)); sw = math.radians(13); yaw = math.radians(-17); pit = math.radians(-12)
    Tm = Matrix.Translation(anchor + Vector((.56, -.42, -.50))) @ Matrix.Rotation(sw, 4, 'Y').inverted() @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pit, 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    rest = np.stack([X, Y, 0 * X], -1).reshape(-1, 3); used = np.unique(Fq); re = np.full(X.size, -1); re[used] = np.arange(len(used))
    tag = mesh('tag', np.stack([X, Y, Z], -1).reshape(-1, 3)[used], re[Fq][:, ::-1], k.m, {'rest': rest[used]}, M=Tm); so = tag.modifiers.new('s', 'SOLIDIFY'); so.thickness = .034; so.offset = 0
    tw_ = Mat('twine'); v = tw_.attr('rest'); fz = tw_.noise(tw_.map(v, (60, 60, 8)), 1, 3); tw_.set(Base_Color=tw_.mix(tw_.rng(fz, .3, .7, 0, 1), lin('#d9c49a'), lin('#8a6d43')), Roughness=.9, Normal=tw_.bump(fz, .01, .8))
    def twine(P, r=.022):
        P = np.asarray(P, float); d = np.linalg.norm(np.diff(P, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(d)]); m = max(int(s[-1] / .012), 20); q = np.linspace(0, s[-1], m)
        from scipy.interpolate import CubicSpline
        C = CubicSpline(s, P)(q); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); U = np.cross(T, [.31, .52, .79]); U /= np.linalg.norm(U, axis=1, keepdims=True); W = np.cross(T, U)
        for o in (0, math.pi): a = q / .15 * TAU + o; tube('tw', C + .62 * r * (np.cos(a)[:, None] * U + np.sin(a)[:, None] * W), r * .72, tw_.m, 10)
    A = np.linspace(0, TAU * 2.4, 90); twine([tuple(M @ Vector(((rh + .028) * math.cos(a), (rh + .028) * math.sin(a), 5.46 + .052 * a / TAU))) for a in A])
    front = M @ (Vector((view.x, view.y, 0)).normalized() * (rh + .05) + Vector((0, 0, 5.52)))
    hole = Tm @ Vector((0, hy, 0)); up = Tm @ Vector((0, hy + .14, .05)); bk = Tm @ Vector((0, hy + .12, -.05))
    twine([front, front.lerp(up, .5) + Vector((.05, -.02, -.03)), up, Tm @ Vector((0, hy + .03, .035)), hole, Tm @ Vector((0, hy + .03, -.035)), bk, front.lerp(bk, .5) + Vector((-.05, .03, .01)), front])
    kn = [front + Vector((.055 * math.sin(2 * a), .05 * math.cos(3 * a) - .02, .055 * math.sin(3 * a))) for a in np.linspace(0, TAU, 40)]; twine(kn, .024)

    area((-5, -9, 8), (0, 0, 0), 5, 620, (1, .95, .88))                       # 柔主光
    area((-12, -1.5, 2.8), (-.5, 0, 0), 1.0, 420, (1, .97, .92), 9)                       # 金属和木柄上的窄高光
    # 轮廓光分两组打:黑布要足,木柄、铜箍和纸签收着,免得在浅底上像白边
    cloth, soft = bpy.data.collections.new('cloth'), bpy.data.collections.new('soft')
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH': (soft if o.name.split('.')[0] in ('handle', 'tag', 'tw', 'collar', 'shaft') else cloth).objects.link(o)
    for grp, k in ((cloth, 1.0), (soft, .28)):
        area((5.5, 5, -6), (-.3, 0, -.3), 1.6, 1500 * k, (.70, .82, 1), 9, grp)     # 右下
        area((6.5, 6, 2), (.3, 0, 0), 2, 900 * k, (.72, .84, 1), 8, grp)            # 右后
        area((-6, 4.5, 6), (-.3, 0, 0), 2.2, 1300 * k, (.80, .88, 1), 8, grp)       # 左后
    area((-5, 10, 5.5), (-.5, 0, 0), 5, 2400, (.78, .87, 1), 5, cloth)              # 正后偏左上的掠射光,把左上那片布的外沿勾出来
    area((8, -7, -3), (0, 0, 0), 4, 120, (.75, .85, 1))                          # 冷补光
    render(out, draft, world=.22, exposure=.15)

# ───────────────────────── 明信片 ─────────────────────────
CW, CH, PPU = 6.0, 4.15, 400          # 卡面尺寸、每单位像素
SX, SY, SW, SH = 2.12, 1.13, .92, 1.12  # 邮票中心与大小

def postmark(X, Y, seed=4):
    """半圈邮戳:双圈 + 几道波纹,没有字;返回墨量 0..1"""
    cx, cy = SX - .62, SY - .26; d = np.hypot(X - cx, Y - cy); a = np.arctan2(Y - cy, X - cx)
    k = ss(.026, .014, np.abs(d - .62)) + .9 * ss(.018, .008, np.abs(d - .42))
    k *= ss(-2.0, -1.5, a) * ss(2.75, 2.2, a)                                  # 左边没盖上
    for y0 in (-.12, 0, .12): k = np.maximum(k, ss(.022, .012, np.abs(Y - cy - y0)) * ss(.30, .27, np.abs(X - cx)) * .9)
    return np.clip(k, 0, 1)

def card_art():
    h, w = int(CH * PPU), int(CW * PPU); yy, xx = np.mgrid[0:h, 0:w]; X = (xx + .5) / PPU - CW / 2; Y = CH / 2 - (yy + .5) / PPU
    m = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    n1 = fbm(h, w, 420, 5, 1); n2 = fbm(h, w, 90, 4, 2); fb = fibres(h, w, 26000, 3)
    hz = -.22                                                                    # 岸线
    t = ss(hz, 1.9, Y)[..., None]; sky = m('#6f93a6') * (1 - t) + m('#284268') * t; a = sky.copy()
    cl = ss(.1, 1.1, fbm(h, w, 260, 4, 11, 5)) * ss(0, .9, Y); a = a * (1 - .22 * cl[..., None]) + .22 * cl[..., None] * m('#8fa6b0')
    far = .42 + .16 * np.sin(X * 1.1 + .6) + .07 * np.sin(X * 2.7); k = ss(-.006, .006, hz + far - Y)[..., None]; a = a * (1 - k) + k * m('#3a5670')
    r = np.random.default_rng(8); x = -3.0; top = np.full(w, -9.)                # 对岸屋顶:方块和坡顶
    while x < 3:
        bw, bh = r.uniform(.22, .55), r.uniform(.13, .36); s = (X[0] >= x) & (X[0] < x + bw); u = (X[0][s] - x) / bw
        top[s] = np.maximum(top[s], bh + (.13 * (1 - np.abs(2 * u - 1)) if r.random() < .6 else 0)); x += bw * r.uniform(.8, 1.05)
    k = ss(-.004, .004, hz + top[None] - Y)[..., None]; a = a * (1 - k) + k * m('#16263d')
    wt = ss(hz, -1.9, Y)[..., None]; water = m('#466880') * (1 - wt) + m('#13243f') * wt; k = (Y < hz)[..., None]; a = np.where(k, water, a)
    rip = fbm(h, w, 34, 3, 21, 9); dep = np.clip(hz - Y, 0, 2); a += np.where(k, (.055 * ss(.2, 1.2, rip) - .045 * ss(-.2, -1.2, rip))[..., None], 0)
    k = ((Y < hz) * ss(.42, .0, dep + .04 * rip) * .6)[..., None]; a = a * (1 - k) + k * m('#16263d')     # 岸的倒影
    k = ss(.02, .012, np.abs(Y - hz))[..., None]; a = a * (1 - k) + k * m('#0d1829')
    warm = m('#ffc261')
    for lx, ly, z in ((-.95, .52, 1.0), (.55, .40, .80)):                        # 两盏灯:近的大、远的小
        d = np.hypot(X - lx, Y - ly) / z; gl = np.exp(-(d / .30) ** 2) * .6 + .60 * np.exp(-d / .50); gl *= np.where(Y < hz, .35, 1); a = 1 - (1 - a) * (1 - gl[..., None] * warm)
        post = ss(.030 * z, .022 * z, np.abs(X - lx)) * (Y < ly - .1 * z) * (Y > hz); post = np.maximum(post, ss(.10 * z, .09 * z, np.abs(X - lx)) * ss(.02, .012, np.abs(Y - hz - .03))); a = a * (1 - post[..., None]) + post[..., None] * m('#0b1424')
        capk = (np.abs(X - lx) < (.20 - ((Y - ly) / z - .15) * .9) * z) & (Y > ly + .15 * z) & (Y < ly + .28 * z); a[capk] = m('#0b1424')
        k = ss(.185, .172, d)[..., None]; a = a * (1 - k) + k * m('#fff6cf')
        for i in range(24):                                                      # 水里的倒影:一道道扁梭形
            q = i / 23; y0 = hz - .07 - 1.42 * z * q ** 1.12; wd = (.17 + .32 * q) * z * r.uniform(.65, 1.15); x0 = lx + r.normal(0, .02 + .07 * q); hh = .022 + .016 * q
            e = ((X - x0) / wd) ** 2 + ((Y - y0 - .012 * np.sin(X * 14 + i)) / hh) ** 2; k = (ss(1.15, .75, e) * (1 - .55 * q))[..., None]; a = a * (1 - k) + k * (m('#ffd98a') * (1 - q) + m('#f0a24c') * q)
        k = np.exp(-((X - lx) / ((.18 + .3 * dep) * z)) ** 2) * (Y < hz) * .28 * np.exp(-dep / 1.1); a = 1 - (1 - a) * (1 - k[..., None] * warm)
    # 旧印刷:褪色、网点感
    g = r.normal(0, 1, (h, w)); a = a * .93 + .04 * m('#d8b98a') + .012 * gaussian_filter(g, 1.2)[..., None] * 2 + .09 * (fb - .5)[..., None]
    paper = m('#e2cfa6') * (1 + .035 * n1[..., None] + .02 * n2[..., None] + .50 * (fb - .5)[..., None])
    bx = np.minimum(CW / 2 - .22 - np.abs(X), CH / 2 - .22 - np.abs(Y)) + .003 * n2; k = ss(-.004, .006, bx)[..., None]; a = paper * (1 - k) + a * k
    ink = postmark(X, Y) * ss(-1.1, .2, n2 + .4) * .92; a = a * (1 - ink[..., None]) + ink[..., None] * m('#0b0d16')
    # 旧痕:边上发黄、磕白、两道折痕、几点霉斑
    ed = np.minimum(CW / 2 - np.abs(X), CH / 2 - np.abs(Y)); cr = np.hypot(np.maximum(np.abs(X) - CW / 2 + .5, 0), np.maximum(np.abs(Y) - CH / 2 + .5, 0))
    k = ss(.24, .0, ed + .06 * n1) * .62; a *= 1 - k[..., None] * (1 - m('#b98a4e')); k = ss(.022, .0, ed + .022 * n2 - .03 * ss(.3, .6, cr))[..., None] * .6; a = a * (1 - k) + k * m('#efe2c4')
    cre = np.abs((X - 2.45) * .66 - (Y + 1.35) * .75 + .012 * n2); k = (ss(.014, .003, cre) * .20 + .10 * ss(.09, 0, cre)) * ss(-.6, .3, n2 + .3); a = a * (1 - k[..., None]) + k[..., None] * m('#e8dabb')
    for _ in range(26):
        x0, y0, rr = r.uniform(-2.9, 2.9), r.uniform(-2, 2), r.uniform(.008, .03); k = ss(rr, rr * .3, np.hypot(X - x0, Y - y0)) * .4; a = a * (1 - k[..., None]) + k[..., None] * m('#8a5a2c')
    height = .5 + .55 * (fb - .5) + .10 * n2 - .5 * ss(.03, .0, cre)
    # 背面:发黄的纸 + 横线
    back = paper * m('#f2e4c8'); lk = np.zeros((h, w))
    for i in range(14): lk = np.maximum(lk, ss(.022, .012, np.abs(Y + 1.75 - .27 * i)) * (np.abs(X) < 2.94))
    back = back * (1 - .75 * lk[..., None]) + .75 * lk[..., None] * m('#6b5a4c')
    return save_img(a, 'front.png'), save_img(height, 'h.png'), save_img(back, 'back.png'), save_img(paper * m('#fff4dc'), 'core.png')

def stamp_art():
    """邮票:砖红底,月亮、山、小船,几何形"""
    P = 700; h, w = int(SH * P), int(SW * P); yy, xx = np.mgrid[0:h, 0:w]; X = (xx + .5) / P - SW / 2; Y = SH / 2 - (yy + .5) / P; m = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    f = fibres(h, w, 3500, 15, 10, 40); a = np.ones((h, w, 3)) * m('#eadfc4'); ins = (np.abs(X) < SW / 2 - .10) & (np.abs(Y) < SH / 2 - .10); a[ins] = m('#b5442f')
    a[ins & (np.hypot(X - .10, Y - .17) < .15)] = m('#f3d9a0'); a[ins & (Y < -.05 + .16 * np.cos((X + .15) * 6))] = m('#7f2a22'); a[ins & (Y < -.16)] = m('#d98a5a')
    for y0 in (-.24, -.31, -.38): a[ins & (np.abs(Y - y0 - .012 * np.sin(X * 30)) < .009)] = m('#7f2a22')
    a = (gaussian_filter(a, (1, 1, 0)) * .92 + .05) * (1 + .40 * (f - .5) + .05 * fbm(h, w, 120, 4, 31))[..., None]; k = postmark(X + SX, Y + SY) * .93; a = a * (1 - k[..., None]) + k[..., None] * m('#0b0d16')
    return save_img(a, 'stamp.png')

def bend(p):
    """卡片的翘:整体微弓、右上角抬起、左下角卷起露背面。p: (...,3) 平放坐标"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    q = np.stack([x, y, z + .035 * x ** 2 - .02 * y ** 2 + .30 * ss(1.6, 4.2, x * .75 + y * .8) ** 1 + .02 * np.sin(1.7 * x + y)], -1)
    n = np.array([-.70, -.714]); s = x * n[0] + y * n[1]; s0 = 2.60; rad = .27; amax = 2.55; u = np.maximum(s - s0, 0)      # 圆柱卷
    al = np.minimum(u / rad, amax); rest = u - al * rad; zz = z
    ds = (rad - zz) * np.sin(al) + rest * np.cos(al) - u; dz = rad - (rad - zz) * np.cos(al) + rest * np.sin(al) - zz
    q[..., 0] += ds * n[0]; q[..., 1] += ds * n[1]; q[..., 2] += dz; return q

def postcard(out, draft):
    import bpy; from mathutils import Matrix
    reset(); fp, hp, bp, cp = card_art(); sp = stamp_art()
    nx, ny = (420, 300) if draft else (840, 600); T = .055; rc = .26
    v = np.linspace(-1, 1, ny); y = v * CH / 2; iy = np.maximum(np.abs(y) - (CH / 2 - rc), 0); lim = CW / 2 - rc + np.sqrt(np.maximum(rc ** 2 - iy ** 2, 0)); r = np.random.default_rng(2)
    jag = lambda n, s: gaussian_filter1d(r.normal(size=n), s) * s ** .5 * .0028
    X = np.linspace(-1, 1, nx)[None] * lim[:, None]; e = np.linspace(-1, 1, nx)[None]; X = X + ss(.9, 1, e) * jag(ny, 3)[:, None] + ss(-.9, -1, e) * jag(ny, 3)[:, None]
    Y = np.broadcast_to(y[:, None], X.shape) + ss(.9, 1, v)[:, None] * jag(nx, 3)[None] + ss(-.9, -1, v)[:, None] * jag(nx, 3)[None]
    rest = np.stack([X, Y, 0 * X], -1); up, dn = rest.copy(), rest.copy(); dn[..., 2] = -T
    F = grid_faces(ny, nx); N = nx * ny; i = np.arange(N).reshape(ny, nx); loop = np.concatenate([i[0], i[1:, -1], i[-1, -2::-1], i[-2:0:-1, 0]]); l2 = np.roll(loop, -1)
    # 侧边单独一圈(中间略鼓,纸芯色)
    ed = rest.reshape(-1, 3)[loop]; nm = np.roll(ed, -1, 0) - np.roll(ed, 1, 0); nm = np.stack([nm[:, 1], -nm[:, 0], 0 * nm[:, 0]], 1); nm /= np.linalg.norm(nm, axis=1, keepdims=True) + 1e-9
    k = len(loop); mid = np.concatenate([ed + nm * o + [0, 0, -T * q] for q, o in ((0, 0), (.25, .012), (.75, .012), (1, 0))]); 
    V = np.concatenate([up.reshape(-1, 3), dn.reshape(-1, 3), mid]); FS = []
    for q in range(3): a0 = 2 * N + q * k; j = np.arange(k); j2 = (j + 1) % k; FS.append(np.stack([a0 + j, a0 + k + j, a0 + k + j2, a0 + j2], 1))
    FS = np.concatenate(FS); FA = np.concatenate([F, F[:, ::-1] + N, FS]); mi = np.r_[np.zeros(len(F)), np.ones(len(F)), np.full(len(FS), 2)]
    def paper(name, img, flip=False, gloss=.5):
        m = Mat(name); at = m.attr('rest'); uv = m.map(at, (1 / CW, 1 / CH, 1), (.5, .5, 0)); C = m.img(img, uv)[0]; H = m.img(hp, uv, False)[0]; fn = m.noise(at, 30, 4)
        m.set(Base_Color=C, Roughness=m.rng(fn, .3, .7, gloss - .06, gloss + .12), Specular_IOR_Level=.35, Normal=m.bump(m.math('ADD', H, m.math('MULTIPLY', fn, .25)), .022, .85)); return m.m
    edge = Mat('edge'); at = edge.attr('rest'); ly = edge.noise(edge.map(at, (4, 4, 160)), 1, 3); edge.set(Base_Color=edge.mix(edge.rng(ly, .35, .65, 0, 1), lin('#d8c092'), lin('#8f7044')), Roughness=.9, Normal=edge.bump(ly, .012))
    M = Matrix.Rotation(math.radians(-11), 4, 'Y') @ Matrix.Rotation(math.radians(24), 4, 'Z') @ Matrix.Rotation(math.radians(-27), 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    mesh('card', bend(V), FA, [paper('front', fp, gloss=.46), paper('back', bp, gloss=.75), edge.m], {'rest': V}, M=M, midx=mi)
    # 邮票:真的一片薄纸贴在上面,齿孔是真的缺口
    n = 220 if draft else 420; xs = np.linspace(-SW / 2, SW / 2, n); ys = np.linspace(-SH / 2, SH / 2, int(n * SH / SW)); X, Y = np.meshgrid(xs, ys); px, py = SW / 9, SH / 11
    hx = np.abs((X + SW / 2) / px - np.round((X + SW / 2) / px)) * px; hy = np.abs((Y + SH / 2) / py - np.round((Y + SH / 2) / py)) * py
    ok = (np.hypot(hx, SH / 2 - np.abs(Y)) > .032) & (np.hypot(hy, SW / 2 - np.abs(X)) > .032); Fq = grid_faces(len(ys), n); Fq = Fq[ok.ravel()[Fq].all(1)]; used = np.unique(Fq); re = np.full(X.size, -1); re[used] = np.arange(len(used))
    ro = math.radians(-2.5); Z = .016 + .05 * ss(.45, .95, (-X / SW - Y / SH)); W = np.stack([SX + X * math.cos(ro) - Y * math.sin(ro), SY + X * math.sin(ro) + Y * math.cos(ro), Z], -1)
    s = Mat('stamp'); at = s.attr('rest'); uv = s.map(at, (1 / SW, 1 / SH, 1), (.5, .5, 0)); fn = s.noise(at, 60, 3); s.set(Base_Color=s.img(sp, uv)[0], Roughness=.6, Normal=s.bump(fn, .008, .6))
    st = mesh('stamp', bend(W).reshape(-1, 3)[used], re[Fq], s.m, {'rest': np.stack([X, Y, 0 * X], -1).reshape(-1, 3)[used]}, M=M); so = st.modifiers.new('s', 'SOLIDIFY'); so.thickness = .016; so.offset = 1
    area((-5, -9, 8), (0, 0, 0), 5, 1250, (1, .95, .88))
    area((6, 5, 4), (.5, 0, 0), 2, 700, (.75, .86, 1), 7)
    area((-6, 5, 3), (-.5, 0, 0), 2, 500, (.85, .9, 1), 7)
    area((7, -8, -4), (0, 0, 0), 5, 180, (.8, .88, 1))
    render(out, draft, dist=13, world=.35, exposure=.1)

# ───────────────────────── 对照图 ─────────────────────────
def compare(out, refs):
    its = [Image.open(os.path.join(out, n + '.png')).convert('RGBA') for n in ('umbrella', 'postcard')]; old = [Image.open(os.path.join(refs, n + '.png')).convert('RGBA') for n in ('cake', 'charm', 'ticket', 'tea')]
    al = its + old; W = 24 + 536 * 2 + 280 * 2 + 640; Hh = 560; S = Image.new('RGB', (W, Hh * 4))
    for r, bg in enumerate(('#0c0c12', '#f0e8d6', '#23251c', '#0d1220')):
        p = Image.new('RGB', (W, Hh), bg)
        def put(im, x, y, s): j = im if s == 512 else im.convert('RGBa').resize((s, s), Image.LANCZOS).convert('RGBA'); p.paste(j, (x, y), j)
        for i, im in enumerate(its): put(im, 24 + 536 * i, 24, 512)
        for i, im in enumerate(old): put(im, 1096 + 280 * (i % 2), 24 + 264 * (i // 2), 248)
        for i, im in enumerate(al): put(im, 1664 + 104 * i, 120, 96); put(im, 1688 + 104 * i, 300, 48)
        S.paste(p, (0, Hh * r))
    S.save(os.path.join(out, 'compare.png'), optimize=True)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('what', choices=['umbrella', 'postcard', 'compare']); ap.add_argument('--draft', action='store_true'); ap.add_argument('--out', default='.'); ap.add_argument('--refs', default='.'); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    if a.what == 'compare': compare(a.out, a.refs)
    else: globals()[a.what](os.path.join(os.path.abspath(a.out), a.what + '.png'), a.draft)
