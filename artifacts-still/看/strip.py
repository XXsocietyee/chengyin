# 把一段连拍拼成一张：python3 strip.py 出图.jpg 每格宽 一行几格 目录 [目录…]。目录后面可写 :从-到:隔几格
import sys, os, glob
from PIL import Image, ImageDraw
out, W, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); rows = []
for a in sys.argv[4:]:
    p = a.split(':'); fs = sorted(glob.glob(p[0] + '/*.png'))
    if len(p) > 1 and p[1]: lo, hi = map(int, p[1].split('-')); fs = [f for f in fs if lo <= int(os.path.basename(f)[:-4]) <= hi]
    if len(p) > 2: fs = fs[::int(p[2])]
    for i in range(0, len(fs), N): rows.append(fs[i:i + N])
h = round(W * 844 / 390); im = Image.new('RGB', (N * (W + 3), len(rows) * (h + 15)), '#333'); d = ImageDraw.Draw(im)
for y, r in enumerate(rows):
    for x, f in enumerate(r):
        im.paste(Image.open(f).convert('RGB').resize((W, h), Image.LANCZOS), (x * (W + 3), y * (h + 15) + 13)); d.text((x * (W + 3) + 2, y * (h + 15)), os.path.basename(f)[:-4], fill='white')
im.save(out, quality=85); print(out, im.size)
