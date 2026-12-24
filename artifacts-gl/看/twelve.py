# 分段截的拼成 12 格：python3 twelve.py 目录（all.sh 出的「外观-手机」那一层，或 walk.js 的一个目录） 出图
import sys, glob, os, re
from PIL import Image, ImageDraw
d = sys.argv[1]; F = {}
for f in glob.glob(d + '/*.jpg') + glob.glob(d + '/*/*.jpg'): F[int(os.path.basename(f)[:3])] = f
K = sorted(F); W, H = 195, 422; im = Image.new('RGB', (W * 12, H + 16), '#fff'); g = ImageDraw.Draw(im)
for i in range(12):
    k = K[round(i * (len(K) - 1) / 11)]; im.paste(Image.open(F[k]).resize((W, H), Image.LANCZOS), (i * W, 16)); g.text((i * W + 4, 2), '%d ms' % ((k - 1) * 50), fill='#000')
im.save(sys.argv[2], quality=86)
