# 星尘「有扩展 | 没扩展」并排：python3 duo.py star.js 的输出目录 出图。一对一对，每 200 毫秒
import sys, glob, os
from PIL import Image, ImageDraw
F = sorted(glob.glob(sys.argv[1] + '/*.jpg')); per = 6; w, h = 150, 325; pad = 8
im = Image.new('RGB', ((2 * w + pad) * per, (h + 16) * -(-len(F) // per)), '#fff'); g = ImageDraw.Draw(im)
for k, f in enumerate(F):
    s = Image.open(f); x, y = k % per * (2 * w + pad), k // per * (h + 16)
    for i in (0, 1): im.paste(s.crop((i * 195, 0, i * 195 + 195, 422)).resize((w, h), Image.LANCZOS), (x + i * w, y + 16))
    g.text((x + 2, y + 2), '%d ms   with ext | phone list' % int(os.path.basename(f)[:-4]), fill='#000')
im.save(sys.argv[2], quality=86)
