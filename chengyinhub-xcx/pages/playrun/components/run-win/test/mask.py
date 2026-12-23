#!/usr/bin/env python3
"""把一个宠物的切图缩成输赢用的小轮廓，写进 engine/mask.js。要 Pillow。
   python3 test/mask.py peng=<放着 idle.webp、sniff.webp… 的目录> douya=<目录> …
   一格 32×32，横 -0.75～0.75、竖 0～1.5 个身高（脚底在最下面），每点四档，三点一个字符。"""
import sys, os
from PIL import Image
CELLS = [('idle', 10), ('sniff', 5), ('sniff', 10), ('sniff', 18), ('poke', 4), ('sad', 8), ('walkf', 0), ('cheer', 0), ('cheer', 3), ('cheer', 5), ('cheer', 7), ('cheer', 10)]
A, N = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', 32
def cell(folder, name, f):
    im = Image.open(os.path.join(folder, name + '.webp')).convert('RGBA'); w = im.width / 8; h = w * 508 / 480; u = 330 / 508 * h
    a = im.crop((round(f % 8 * w), round(f // 8 * h), round(f % 8 * w + w), round(f // 8 * h + h))).split()[3]
    foot = h * (1 - 38 / 508); box = (w / 2 - .75 * u, foot - 1.5 * u, w / 2 + .75 * u, foot)
    q = list(a.transform((N * 8, N * 8), Image.EXTENT, box).resize((N, N), Image.BOX).tobytes()) + [0, 0]
    v = [min(3, round(x / 85)) for x in q]; return ''.join(A[v[i] * 16 + v[i + 1] * 4 + v[i + 2]] for i in range(0, N * N, 3))
out = {}
for arg in sys.argv[1:]:
    pet, folder = arg.split('='); out[pet] = [cell(folder, n, f) for n, f in CELLS]
js = """/* 宠物的小轮廓，光照到它身上、影子投下去都按这个来，光才不会蹭到它外面。test/mask.py 从切图里缩出来的，别手改。
   没有的宠物用两个椭圆代替，差一点但不会错。一格 32×32，每点四档，三点一个字符。 */
const CELLS = [%s];
const PETS = {
%s
};
module.exports = { CELLS, PETS, N: %d };
""" % (', '.join("['%s', %d]" % c for c in CELLS), ',\n'.join("  %s: [\n    '%s'\n  ]" % (p, "',\n    '".join(c)) for p, c in out.items()), N)
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../engine/mask.js'), 'w').write(js)
