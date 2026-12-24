# 拼图：python3 sheet.py 输出.jpg 列数 宽 图...  每张底下写文件名
import sys
from PIL import Image, ImageDraw, ImageFont
out, cols, w, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
f = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 22)
ims = []
for p in files:
    im = Image.open(p).convert('RGB'); ims.append((p.split('/')[-1].rsplit('.', 1)[0], im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)))
h = max(i.height for _, i in ims) + 32; rows = -(-len(ims) // cols)
o = Image.new('RGB', (cols * (w + 8), rows * h), (34, 34, 34)); d = ImageDraw.Draw(o)
for n, (t, i) in enumerate(ims):
    x, y = n % cols * (w + 8), n // cols * h; d.text((x + 6, y + 3), t, (235, 235, 235), f); o.paste(i, (x, y + 30))
o.save(out, quality=86)
