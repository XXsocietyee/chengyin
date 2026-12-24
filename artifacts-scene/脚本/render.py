"""python render.py 输出.exr --q 顶点间隔像素 --s 缩放 --n 采样 [--things 宠物骰子也在场] [--blur 远处用大光圈] [--grid 只渲格子]"""
import sys, os, json, argparse, time, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, ground as G
A = argparse.ArgumentParser(); A.add_argument('out'); A.add_argument('--q', type=float, default=4); A.add_argument('--s', type=float, default=.25); A.add_argument('--n', type=int, default=48); A.add_argument('--things'); A.add_argument('--blur', action='store_true'); A.add_argument('--grid', action='store_true'); A.add_argument('--crop', type=float, nargs=4); o = A.parse_args()
t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles; L = lambda ob: (S.collection.objects.link(ob), ob)[1]
# ---- 镜头：平视，地平线靠竖直偏移放上去 ----
cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36 * G.F * G.PX / G.OW; cam.shift_y = -(G.OH / 2 - G.HOR * G.PX) / G.OW; cam.clip_end = 20000; cam.clip_start = .1
co = L(bpy.data.objects.new('cam', cam)); co.location = (0, 0, G.EYE); co.rotation_euler = (math.pi / 2, 0, 0); S.camera = co
print('镜头', round(cam.lens, 3), 'mm/36', 'shift_y', round(cam.shift_y, 5))
if o.blur: cam.dof.use_dof = True; cam.dof.focus_distance = 36; cam.dof.aperture_fstop = cam.lens / 1000 / 1.55; cam.dof.aperture_blades = 9; cam.dof.aperture_rotation = .3
else: cam.dof.use_dof = True; cam.dof.focus_distance = 19; cam.dof.aperture_fstop = cam.lens / 1000 / .012
def mat(n):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); return m, t, lambda k, **v: [n := t.nodes.new('ShaderNode' + k), [setattr(n, a, b) for a, b in v.items()]][0]
def emit(n, c, s, tex=None):
    m, t, N = mat(n); e = N('Emission'); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = s; u = N('OutputMaterial'); t.links.new(e.outputs[0], u.inputs[0]); return m
def glow(n, c, s, soft):
    m, t, N = mat(n); K = t.links.new; tc = N('TexCoord'); e = N('Emission'); e.inputs[0].default_value = (*c, 1); u = N('OutputMaterial'); K(e.outputs[0], u.inputs[0])
    def M(op, a, b=0): q = N('Math', operation=op); [K(z, q.inputs[i]) if hasattr(z, 'links') else setattr(q.inputs[i], 'default_value', z) for i, z in enumerate((a, b))]; return q.outputs[0]
    if soft:
        sp = N('SeparateXYZ'); K(tc.outputs['UV'], sp.inputs[0]); g = [M('SINE', M('MULTIPLY', sp.outputs[i], math.pi)) for i in (0, 1)]; k = M('MULTIPLY', M('POWER', g[0], 2), M('POWER', g[1], .8)); K(M('MULTIPLY', k, s * 1.8), e.inputs[1])
    else: nz = N('TexNoise'); K(tc.outputs['Object'], nz.inputs['Vector']); nz.inputs['Scale'].default_value = .9; nz.inputs['Detail'].default_value = 3; K(M('MULTIPLY', M('POWER', nz.outputs[0], 3), s * 7), e.inputs[1])
    return m
def mesh(n, v, f, m):
    me = bpy.data.meshes.new(n); me.from_pydata(v, [], f); me.materials.append(m); return L(bpy.data.objects.new(n, me))
if o.grid:
    v, f = [], []; e = emit('g', (1, 1, 1), 1)
    def quad(x, y, a, b): k = len(v); v.extend([(x - a, y - b, 0), (x + a, y - b, 0), (x + a, y + b, 0), (x - a, y + b, 0)]); f.append((k, k + 1, k + 2, k + 3))
    for x, y in ((-2.4139, 38.3401), (0, 13.8579), (5.25, 33.34)): u = y / G.F; quad(x, y, 1.2 * u, 1.2 * u * y / G.EYE)
    mesh('g', v, f, e); mesh('far', [(-9e3, 15000, 0), (9e3, 15000, 0), (9e3, 9, 0), (-9e3, 9, 0)][:0] or [(-9e3, 15000, -.01), (9e3, 15000, -.01), (9e3, 15000, -900), (-9e3, 15000, -900)], [(0, 1, 2, 3)], emit('h', (.2, .2, .2), 1))
else:
    # ---- 地 ----
    P, col, wt, n, m, cn = G.grid(o.q); print('顶点', len(P), round(time.time() - t0, 1), 's')
    a = np.arange((n - 1) * m).reshape(n - 1, m)[:, :-1].ravel(); q = np.stack([a, a + m, a + m + 1, a + 1], -1).astype('i4')
    me = bpy.data.meshes.new('地'); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel()); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype='i4')); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool))
    for nm, d in (('col', col), ('wt', wt), ('cn', cn)): at = me.attributes.new(nm, 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([d, np.ones((len(d), 1), 'f4')], 1).ravel())
    gm, t, N = mat('湿石'); me.materials.append(gm); L(bpy.data.objects.new('地', me)); K = t.links.new; b = N('BsdfPrincipled'); u = N('OutputMaterial'); K(b.outputs[0], u.inputs[0]); I = b.inputs
    c = N('Attribute', attribute_name='col'); w = N('Attribute', attribute_name='wt'); s = N('SeparateColor'); K(w.outputs['Color'], s.inputs[0]); K(c.outputs['Color'], I['Base Color'])
    geo = N('NewGeometry'); cd = N('CameraData')
    def M(op, x, y): n = N('Math', operation=op); [K(z, n.inputs[i]) if hasattr(z, 'links') else setattr(n.inputs[i], 'default_value', z) for i, z in enumerate((x, y))]; return n.outputs[0]
    def mr(x, a0, a1, b0, b1): n = N('MapRange'); K(x, n.inputs[0]); [setattr(n.inputs[i + 1], 'default_value', z) for i, z in enumerate((a0, a1, b0, b1))]; return n.outputs[0]
    wet, film = s.outputs[0], s.outputs[1]
    nz = N('TexNoise'); K(geo.outputs['Position'], nz.inputs['Vector']); nz.inputs['Scale'].default_value = 26; nz.inputs['Detail'].default_value = 5
    bp = N('Bump'); bp.inputs['Distance'].default_value = .004; K(nz.outputs[0], bp.inputs['Height']); K(M('MULTIPLY', M('SUBTRACT', 1, wet), .7), bp.inputs['Strength']); K(bp.outputs[0], I['Normal'])
    I['Specular IOR Level'].default_value = .4; K(M('SUBTRACT', .62, M('MULTIPLY', wet, .3)), I['Roughness'])
    K(M('MAXIMUM', wet, mr(film, 0, 1, .28, 1)), I['Coat Weight']); I['Coat IOR'].default_value = 1.36
    # 水膜厚的地方像镜子，薄的地方发毛
    cr = M('ADD', mr(film, .1, .9, .42, .15), M('MULTIPLY', M('SUBTRACT', nz.outputs[0], .5), .12)); K(M('ADD', M('MULTIPLY', cr, M('SUBTRACT', 1, wet)), M('MULTIPLY', wet, .018)), I['Coat Roughness'])
    rp = N('TexNoise'); K(geo.outputs['Position'], rp.inputs['Vector']); rp.inputs['Scale'].default_value = 1.3; rp.inputs['Detail'].default_value = 2; b2 = N('Bump'); b2.inputs['Distance'].default_value = .012; K(rp.outputs[0], b2.inputs['Height']); b2.inputs['Strength'].default_value = .35; K(b2.outputs[0], I['Coat Normal'])
    ca = N('Attribute', attribute_name='cn'); mv = N('Mix', data_type='VECTOR'); mv.inputs[0].default_value = .30; K(ca.outputs['Color'], mv.inputs[4]); K(geo.outputs['Normal'], mv.inputs[5]); nn = N('VectorMath', operation='NORMALIZE'); K(mv.outputs[1], nn.inputs[0]); K(nn.outputs[0], b2.inputs['Normal'])
    # ---- 灯。青、黄为主，远近高低错开；只摆灯，不摆楼 ----
    CY, AM, WH, RD = (.10, .78, 1.0), (1.0, .50, .09), (1, .83, .62), (1, .10, .07); R = np.random.default_rng(77)
    def clash(x, y, z):   # 宠物的头和气泡周围空出来
        sx, sy = G.W / 2 + x * G.F / y, G.HOR - (z - G.EYE) * G.F / y; return 92 < sx < 228 or 30 < sx < 300 and sy < 240
    def lamp(x, y, z, r, c, s):
        if clash(x, y, z): return
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=(x, y, z)); ob = bpy.context.object; ob.data.materials.append(emit('l', c, s))
    def sign(x, y, z, a, h, c, s, yaw=0, soft=False):
        dx, dy = a / 2 * math.cos(yaw), a / 2 * math.sin(yaw); ob = mesh('s', [(x - dx, y - dy, z), (x + dx, y + dy, z), (x + dx, y + dy, z + h), (x - dx, y - dy, z + h)], [(0, 1, 2, 3)], glow('s', c, s, soft)); uv = ob.data.uv_layers.new(); [setattr(uv.data[i], 'uv', q) for i, q in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]; return ob
    for i in range(9):   # 两排路灯收到远处
        y = 78 * 1.42 ** i
        for sd, off in ((-1, 27), (1, 31)): lamp(sd * off + 5 + R.uniform(-5, 5), y * R.uniform(.88, 1.14), 21 + R.uniform(-4, 3), .55 + y / 900, AM, 9)
    for x, y, z, a, h, c, s in [(18, 74, 5, 1.3, 10, CY, 13), (28, 86, 3, 2.6, 5, AM, 13), (-25, 90, 6, 1.3, 9, CY, 11), (-36, 112, 3, 3.4, 5, AM, 10), (37, 128, 7, 2, 12, CY, 11), (-19, 150, 3, 3, 4, CY, 12), (22, 175, 3, 5, 4, AM, 7), (-44, 150, 12, 2, 9, AM, 9), (14, 260, 3, 6, 5, AM, 13), (-13, 300, 4, 4, 7, CY, 13), (30, 140, 3, 5, 3, AM, 9), (52, 190, 6, 3, 8, CY, 9)]:
        if clash(x, y, z + h / 2): continue
        n = max(1, round(max(a, h) / min(a, h) / .95)); up = h >= a      # 灯牌是一格一格的字，有亮有暗，隔一条缝
        for i in range(n):
            g = s * .21 * R.choice([.12, .55, 1, 1.5], p=[.14, .26, .38, .22]); sign(x if up else x - a / 2 + a / n * (i + .5), y, z + (h / n * i if up else 0), a * R.uniform(.7, 1) if up else a / n * .72, h / n * .7 if up else h, c, g)
    for i in range(30):  # 远处零碎的小灯、车灯
        y = R.uniform(170, 900); x = R.normal(0, .24) * y + 4; z = abs(R.normal(0, .022)) * y + 2; lamp(x, y, z, R.uniform(.25, .6) * y / 200, [CY, AM, AM, WH, RD][R.choice(5, p=[.40, .32, .24, 0, .04])], R.uniform(2, 7))
    # 画面上沿以外的招牌：近处的石头靠它们的反光显出高低。相机看不见
    for x, y, z, a, h, c, s, yw in [(-15, 48, 17, 1.6, 50, (.2, .78, 1), 4.2, .3), (17, 50, 16, 1.5, 54, (1, .62, .28), 1.2, -.3), (25, 56, 20, 1.2, 40, CY, 3, -.3), (-27, 60, 18, 1.2, 44, AM, 2.2, .3), (-2, 62, 34, 22, 40, (.42, .70, 1), .5, 0)]: sign(x, y, z, a * 2.4, h, c, s, yw, True).visible_camera = False
    kl = bpy.data.lights.new('主光', 'AREA'); kl.energy = 2100; kl.size = 16; kl.color = (.62, .80, 1); k = L(bpy.data.objects.new('主光', kl)); k.location = (-24, 6, 38); import mathutils; k.rotation_euler = (mathutils.Vector((0, 20, 0)) - k.location).to_track_quat('-Z', 'Y').to_euler()
    W = bpy.data.worlds.new('天'); S.world = W; W.use_nodes = True; t = W.node_tree; t.nodes.clear(); N2 = lambda k: t.nodes.new('ShaderNode' + k); tc = N2('TexCoord'); sp = N2('SeparateXYZ'); rm = N2('ValToRGB'); bg = N2('Background'); wo = N2('OutputWorld'); t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs[2], rm.inputs[0]); t.links.new(rm.outputs[0], bg.inputs[0]); t.links.new(bg.outputs[0], wo.inputs[0])
    e = rm.color_ramp.elements; e[0].position = 0; e[0].color = (.020, .034, .044, 1); e[1].position = .42; e[1].color = (.0035, .005, .010, 1); x = e.new(.10); x.color = (.010, .017, .025, 1)
    # 真的外滩夜景（shanghai_bund）只进反光和环境光，相机看不见它，画面里就没有楼
    et = N2('TexEnvironment'); hd = os.path.join(G.MAT, 'bund_clip.hdr')
    if not os.path.exists(hd): import cv2; cv2.imwrite(hd, np.minimum(cv2.resize(cv2.imread(os.path.join(G.MAT, 'shanghai_bund_4k.hdr'), -1), (2048, 1024), interpolation=cv2.INTER_AREA), 3))      # 路灯有几万倍亮，截掉，不然远处地上是两团死白
    et.image = bpy.data.images.load(hd); mp = N2('Mapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(-126)); t.links.new(tc.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], et.inputs[0]); hs = N2('HueSaturation'); hs.inputs['Saturation'].default_value = .45; hs.inputs['Value'].default_value = .035; t.links.new(et.outputs[0], hs.inputs['Color'])
    b2 = N2('Background'); t.links.new(hs.outputs[0], b2.inputs[0]); lp = N2('LightPath'); ad = N2('AddShader'); mx = N2('MixShader'); t.links.new(bg.outputs[0], ad.inputs[0]); t.links.new(b2.outputs[0], ad.inputs[1]); t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); t.links.new(ad.outputs[0], mx.inputs[1]); t.links.new(bg.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], wo.inputs[0])
    if o.things:
        d = json.load(open(o.things + '/dice.json')); from PIL import Image
        for i, g in enumerate(d):
            v = np.array(g['v']).reshape(-1, 3); dm, t, N = mat('骰'); b = N('BsdfPrincipled'); b.inputs['Base Color'].default_value = (.01, .012, .016, 1); b.inputs['Roughness'].default_value = .25; u = N('OutputMaterial'); t.links.new(b.outputs[0], u.inputs[0])
            ob = mesh('骰%d' % i, v.tolist(), [(k, k + 1, k + 2) for k in range(0, len(v), 3)], dm); ob.visible_camera = False
            # 二十面体的十二个角、三十条棱：棱是发光的
            c = (v.min(0) + v.max(0)) / 2; dd = v - c; r = np.linalg.norm(dd, axis=1); cand = v[r > r.max() * .93]; vs = []
            for p in cand:
                if all(np.linalg.norm(p - z) > r.max() * .5 for z in vs): vs.append(p)
            vs = np.array(vs); el = np.sort([np.linalg.norm(p - z) for p in vs for z in vs])[len(vs):]; lim = el[0] * 1.25; cu = bpy.data.curves.new('棱', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .03 * r.max() / 1.8
            for p in range(len(vs)):
                for z in range(p):
                    if np.linalg.norm(vs[p] - vs[z]) < lim: sl = cu.splines.new('POLY'); sl.points.add(1); sl.points[0].co = (*(vs[p]), 1); sl.points[1].co = (*(vs[z]), 1)
            print('骰', len(vs), '角', len(cu.splines), '棱'); cu.materials.append(emit('棱光', (.16, .72, .95), (3.2, 5.5)[i])); L(bpy.data.objects.new('棱', cu)).visible_camera = False
        # 宠物：真的那张图立在它站的地方，倒影和影子都从它来
        im = bpy.data.images.load(os.path.abspath(o.things + '/petcard.png')); D = 38.34; u = D / G.F; z = lambda py: G.EYE - (py - G.HOR) * u
        ob = mesh('宠', [(-195 * u, D, z(440)), (195 * u, D, z(440)), (195 * u, D, z(0)), (-195 * u, D, z(0))], [(0, 1, 2, 3)], None) if False else None
        pm, t, N = mat('宠'); tx = N('TexImage'); tx.image = im; em = N('Emission'); em.inputs[1].default_value = .26; tr = N('BsdfTransparent'); mx = N('MixShader'); u2 = N('OutputMaterial'); t.links.new(tx.outputs[0], em.inputs[0]); t.links.new(tx.outputs[1], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], u2.inputs[0])
        ob = mesh('宠', [(-195 * u, D, z(867)), (195 * u, D, z(867)), (195 * u, D, z(0)), (-195 * u, D, z(0))], [(0, 1, 2, 3)], pm); uv = ob.data.uv_layers.new(); [setattr(uv.data[i], 'uv', q) for i, q in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]; ob.visible_camera = False; ob.visible_diffuse = ob.visible_shadow = False
        bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=1, location=(-2.41, D + 1.6, 4.6)); q = bpy.context.object; q.scale = (4.9, 2.6, 4.75); bd, t, N = mat('身'); b = N('BsdfDiffuse'); b.inputs[0].default_value = (.35, .09, .015, 1); u2 = N('OutputMaterial'); t.links.new(b.outputs[0], u2.inputs[0]); q.data.materials.append(bd); q.visible_camera = q.visible_glossy = False
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1, depth=1.6, location=(-2.41, D + 1.3, .84)); q = bpy.context.object; q.scale = (4.5, 1.7, 1); q.data.materials.append(bd); q.visible_camera = q.visible_glossy = False
C.samples = o.n; C.use_adaptive_sampling = True; C.adaptive_threshold = .012; C.use_denoising = False; C.max_bounces = 5; C.sample_clamp_indirect = 6; C.sample_clamp_direct = 0; C.caustics_reflective = False; C.pixel_filter_type = 'BLACKMAN_HARRIS'; C.filter_width = 1.4
R_ = S.render; R_.resolution_x = G.OW; R_.resolution_y = G.OH; R_.resolution_percentage = round(o.s * 100); R_.threads_mode = 'AUTO'
if o.crop: R_.use_border = True; x0, y0, x1, y1 = o.crop; R_.border_min_x, R_.border_max_x, R_.border_min_y, R_.border_max_y = x0, x1, 1 - y1, 1 - y0
S.view_settings.view_transform = 'Raw' if o.grid else 'Standard'
if not o.grid: C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; S.view_layers[0].cycles.denoising_store_passes = True
im = R_.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '16'; im.color_mode = 'RGB'; R_.filepath = os.path.abspath(o.out); bpy.ops.render.render(write_still=True); print('用时', round(time.time() - t0, 1), 's')
