"""python3 bake.py <1|2> <出图目录> [采样] ：把场景烘成光图。1 = 第一次走进去，2 = 天黑以后（多一道墙和门）。要 pip install bpy numpy pillow scipy。
每盏灯单独烘一张灰度：布分成 2×3 块各一张，运行时拿封面那六块的平均色去乘，墙上地上就是这张封面照出来的光。"""
import sys, os, json, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from scipy import ndimage as ND
from scene import *
wd, out, spp = int(sys.argv[1]), sys.argv[2], int(sys.argv[3] if len(sys.argv) > 3 else 96); os.makedirs(out, exist_ok=True)
zend = 2740 if wd == 1 else GZ + 40
street(zend); stairs(); laundry(zend)
if wd == 1: cloth_rig(); stools(); house()
else: gate(); stool(-300, 830); stool(270, 900)
MATS = ['wall', 'ground', 'stone', 'wood', 'frame', 'glass', 'glow', 'door', 'tile', 'metal', 'bamboo', 'flag']
ALB = dict(wall=.5, ground=.16, stone=.35, wood=.3, frame=.2, glass=.06, glow=.3, door=.2, tile=.12, metal=.4, bamboo=.4, flag=.5)
F = []   # 每个面：四角（顺时针 从左上）、法线、材料、密度
def quad(m, a, b, c, d, n, k=1): F.append((m, [a, b, c, d], n, k))
for nm, m, x0, y0, z0, x1, y1, z1 in boxes:
    big = m in ('wall', 'ground')
    y0 = max(y0, -1150) if m == 'wall' else y0
    if y1 <= y0: continue
    quad(m, (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (0, 0, -1))
    if x1 < WX - .01 or m != 'wall': 
        if x1 <= WX: quad(m, (x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0), (1, 0, 0))
    if x0 > -WX + .01 or m != 'wall':
        if x0 >= -WX: quad(m, (x0, y0, z1), (x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (-1, 0, 0))
    if y0 > -330: quad(m, (x0, y0, z1), (x1, y0, z1), (x1, y0, z0), (x0, y0, z0), (0, -1, 0))
    if y1 < 340: quad(m, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1), (0, 1, 0))
for z, y, a, b, hh, c in flags: quad('flag%d' % c, (a, y, z), (b, y, z), (b, y + hh, z), (a, y + hh, z), (0, 0, -1), .5)
# 装进一张光图：大面 1 格 = den 单位
W = 1024; H = 1024; den = float(os.environ.get('DEN', 8.2 if wd == 1 else 6.4)); q = []
for i, (m, v, n, k) in enumerate(F):
    v = np.array(v, float); w = np.linalg.norm(v[1] - v[0]); h = np.linalg.norm(v[3] - v[0]); q.append((i, max(2, min(W - 4, round(w / den * k))), max(2, round(h / den * k))))
q.sort(key=lambda t: -t[2]); x = y = sh = 0; R = {}
for i, w, h in q:
    if x + w + 2 > W: x = 0; y += sh; sh = 0
    if y + h + 2 > H: sys.exit('装不下 ' + str(len(q)))
    R[i] = (x + 1, y + 1, w, h); x += w + 2; sh = max(sh, h + 2)
print('面', len(F), '用到高', y + sh, flush=True); H = 1024
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
V = [P(*p) for f in F for p in f[1]]; me = bpy.data.meshes.new('m'); me.from_pydata(V, [], [(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3) for i in range(len(F))]); uv = me.uv_layers.new(name='lm'); LU = []
for i in range(len(F)):
    a, b, w, h = R[i]; c = [(a / W, b / H), ((a + w) / W, b / H), ((a + w) / W, (b + h) / H), (a / W, (b + h) / H)]; LU.append(c)
    for j in range(4): uv.data[i * 4 + j].uv = (c[j][0], 1 - c[j][1])
ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
im = bpy.data.images.new('lm', W, H, float_buffer=True, alpha=False); names = []
def mk(n):
    m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree.nodes; N['Principled BSDF'].inputs['Base Color'].default_value = (*[ALB[n.rstrip('01234')]] * 3, 1); N['Principled BSDF'].inputs['Roughness'].default_value = 1; N['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    t = N.new('ShaderNodeTexImage'); t.image = im; N.active = t; me.materials.append(m); names.append(n); return m
mm = {n: mk(n) for n in sorted({f[0] for f in F})}
# 法线朝镜头这边
nn = [f[2] for f in F]; me.update(); 
for i, p in enumerate(me.polygons):
    p.material_index = names.index(F[i][0]); t = nn[i]; w = (t[0], t[2], -t[1])
    if sum(a * b for a, b in zip(p.normal, w)) < 0: p.flip()
def fix():
    for i, p in enumerate(me.polygons):
        for li in p.loop_indices: j = me.loops[li].vertex_index - i * 4; uv.data[li].uv = (LU[i][j][0], 1 - LU[i][j][1])
fix(); me.update()
def emit(n, x0, y0, x1, y1, z, back=0, sx=1):
    m2 = bpy.data.meshes.new(n); m2.from_pydata([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new(n, m2); sc.collection.objects.link(o); m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; e = N.new('ShaderNodeEmission'); g = N.new('ShaderNodeNewGeometry'); mt = N.new('ShaderNodeMath'); mt.operation = 'MULTIPLY_ADD'
    front = m2.polygons[0].normal[1] < 0  # 朝镜头
    a, b = ((back - 1), 1) if front else ((1 - back), back); mt.inputs[1].default_value = a; mt.inputs[2].default_value = b; L.new(g.outputs['Backfacing'], mt.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L.new(mt.outputs[0], mu.inputs[0]); L.new(mu.outputs[0], e.inputs[1]); L.new(e.outputs[0], N['Material Output'].inputs[0]); mu.inputs[1].default_value = 0; m2.materials.append(m); return o, mu.inputs[1]
wl = bpy.data.worlds.new('w'); wl.use_nodes = True; sc.world = wl; bg = wl.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0
cells = []
for r in range(3):
    for c in range(2): cells.append(emit(f'c{r}{c}', -CW + CW * c, -CH + CH * 2 / 3 * r, -CW + CW * (c + 1), -CH + CH * 2 / 3 * (r + 1), D, .4))
ch = {}
glows = [m for n, m in mm.items() if n == 'glow']
def glow(v):
    for m in glows: b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = v
if wd == 1:
    win = emit('win', -160 * K, HY - 240 * K, 160 * K, HY + 240 * K, HZ + 2)
    for i, c in enumerate(cells): ch[f'c{i}'] = [(c[1], 3)]
    ch['sky'] = 'sky'; ch['glow'] = 'glow'; ch['win'] = [(win[1], 12)]
else:
    cy = G - 16 - GY; dr = emit('door', -GX, cy - GY, GX, cy + GY, GZ + 4); lp = emit('lamp', -GX - 74, cy - GY - 40, -GX - 38, cy - GY + 8, GZ - 70, 1); 
    ch['scr'] = [(c[1], 3) for c in cells]; ch['sky'] = 'sky'; ch['door'] = [(dr[1], 5)]; ch['lamp'] = [(lp[1], 40)]; ch['glow'] = 'glow'
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.max_bounces = 3; sc.cycles.diffuse_bounces = 3; sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False; sc.render.bake.margin = 0; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
bpy.context.view_layer.objects.active = ob; ob.select_set(True); only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else list(ch); T = {}
for n in only:
    v = ch[n]; hide = wd == 2 and n != 'scr'
    for o, _ in cells: o.hide_render = hide
    bg.inputs[1].default_value = 1 if v == 'sky' else 0; glow(6 if v == 'glow' else 0)
    if isinstance(v, list):
        for s, e in v: s.default_value = e
    bpy.ops.object.bake(type='DIFFUSE'); a = np.array(im.pixels[:], np.float32).reshape(H, W, 4)[::-1, :, 0]
    if isinstance(v, list):
        for s, e in v: s.default_value = 0
    # 每个面自己糊一点点去噪，再往外扩一圈，免得接缝漏黑
    b = np.zeros_like(a)
    for x, y, w, h in R.values():
        p = a[y:y + h, x:x + w]; p = ND.median_filter(p, 3, mode='nearest') if min(w, h) > 4 else p; p = ND.gaussian_filter(p, .9, mode='nearest') if min(w, h) > 4 else np.full_like(p, p.mean()) if max(w, h) < 5 else p; b[y - 1:y + h + 1, x - 1:x + w + 1] = np.pad(p, 1, mode='edge')
    np.save(f'{out}/w{wd}-{n}.npy', b); print(wd, n, float(b.max()), float(np.percentile(b, 99)), flush=True)
json.dump(dict(F=[(f[0], f[1], f[2], LU[i]) for i, f in enumerate(F)], ch=list(ch)), open(f'{out}/w{wd}.json', 'w'))
