"""几张截图按同一高度排成一行。python 并排.py <输出.jpg> <高> 图 图 …"""
import sys
from PIL import Image
o, h, *f = sys.argv[1:]; h = int(h); im = [(lambda i: i.resize((round(i.width * h / i.height), h), Image.LANCZOS))(Image.open(p).convert('RGB')) for p in f]; w = Image.new('RGB', (sum(i.width + 12 for i in im) - 12, h), (120, 120, 120)); x = 0
for i in im: w.paste(i, (x, 0)); x += i.width + 12
w.save(o, quality=88)
