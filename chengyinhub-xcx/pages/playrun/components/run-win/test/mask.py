#!/usr/bin/env python3
"""把一个宠物的切图缩成输赢用的小轮廓，写进 engine/mask.js。要 Pillow。
   python3 test/mask.py peng=<放着 idle.webp、sniff.webp… 的目录> douya=<目录> …
   一格 32×32，横 -0.75～0.75、竖 -0.1～1.4 个身高（脚尖比站的那条线低一点），每点四档，连着一样的并成一个字符（前两位是档，后四位是几个减一）；一个宠物的几格用 - 连起来再压（zlib），用到时由 core/inflate.js 解开。"""
import base64, os, sys, zlib
from PIL import Image
CELLS = [(n, f) for n, l in (('idle', (10, 28)), ('sniff', (2, 5, 10, 14, 18)), ('poke', (4, 12)), ('sad', (1, 4, 8, 12)), ('walkf', (0, 3, 6, 9)), ('cheer', (0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13))) for f in l]   # 动得快的动作多留几格，不然轮廓和画出来的对不上
A, N = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', 32
def cell(folder, name, f):
    im = Image.open(os.path.join(folder, name + '.webp')).convert('RGBA'); w = im.width / 8; h = w * 508 / 480; u = 330 / 508 * h
    a = im.crop((round(f % 8 * w), round(f // 8 * h), round(f % 8 * w + w), round(f // 8 * h + h))).split()[3]
    foot = h * (1 - 38 / 508); box = (w / 2 - .75 * u, foot - 1.4 * u, w / 2 + .75 * u, foot + .1 * u)
    q = list(a.transform((N * 8, N * 8), Image.EXTENT, box).resize((N, N), Image.BOX).tobytes())
    v = [min(3, round(x / 85)) for x in q]; o, i = '', 0
    while i < len(v):
        j = i
        while j < len(v) and v[j] == v[i] and j - i < 16: j += 1
        o += A[v[i] * 16 + j - i - 1]; i = j
    return o
def tint(folder):
    im = Image.open(os.path.join(folder, 'idle.webp')).convert('RGBA'); w = im.width // 8; q = im.crop((w * 2, 0, w * 3, w * 508 // 480)); px = [p for p in (q.getpixel((x, y)) for x in range(0, q.width, 2) for y in range(0, q.height, 2)) if p[3] > 240]
    return [round(sum(p[i] for p in px) / len(px)) for i in range(3)]
def pack(cells):
    z = zlib.compressobj(9, zlib.DEFLATED, -15, 9); return base64.b64encode(z.compress('-'.join(cells).encode()) + z.flush()).decode().rstrip('=')
out, tints = {}, {}
for arg in sys.argv[1:]:
    pet, folder = arg.split('='); out[pet] = [cell(folder, n, f) for n, f in CELLS]; tints[pet] = tint(folder)
js = """/* 宠物的小轮廓，光照到它身上、影子投下去都按这个来，光才不会蹭到它外面。test/mask.py 从切图里缩出来的，别手改。
   没有的宠物用两个椭圆代替，差一点但不会错。一格 32×32，每点四档，连着一样的并成一个字符；整串压过，用到哪个宠物才解哪个，解一次。 */
const { inflate } = require('../../../core/inflate.js');
const CELLS = [%s];
const ZIP = {
%s
};
const PETS = {};
Object.keys(ZIP).forEach(k => { let v; Object.defineProperty(PETS, k, { enumerable: true, get: () => v || (v = inflate(ZIP[k]).split('-')) }); });
/* 它身上的颜色，平均下来 */
const TINT = { %s }; /* ds-ok 从切图量的 */
module.exports = { CELLS, PETS, TINT, N: %d };
""" % (', '.join("['%s', %d]" % c for c in CELLS), ',\n'.join("  %s: '%s'" % (p, pack(c)) for p, c in out.items()), ', '.join('%s: %s' % q for q in tints.items()), N)
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../engine/mask.js'), 'w').write(js)
