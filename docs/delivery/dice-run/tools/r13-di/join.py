"""左网页右小程序拼成一张，再量几块地方的亮度。python3 join.py <原图目录> <放哪儿>"""
import sys, glob, os, re
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); rows = []
SPOT = {'骰子脚边': (105, 670), '远处左': (22, 300), '远处右': (368, 300), '左下': (30, 790), '右下': (360, 790)}   # 390×844 上的点，每处取 28×28 的中间值
for w in sorted(glob.glob(src + '/*-网页-*.png')):
    m = w.replace('-网页-', '-小程序-')
    if not os.path.exists(m): continue
    a, b = [Image.open(p).convert('RGB') for p in (w, m)]; c = Image.new('RGB', (a.width + b.width + 30, a.height), (255, 255, 255)); c.paste(a, (0, 0)); c.paste(b, (a.width + 30, 0))
    n = os.path.basename(w).replace('-网页-', '-').replace('.png', ''); c.save(f'{out}/{n}-左网页右小程序.jpg', quality=88)
    k = a.width / 390; h = a.height / k; q = lambda im, x, y: int(np.median(np.asarray(im.convert('L'))[int((y * h / 844 - 14) * k):int((y * h / 844 + 14) * k), int(max(0, x - 14) * k):int((x + 14) * k)]))
    rows.append(f'| {n} | ' + ' | '.join(f'{q(a, *p)} / {q(b, *p)}' for p in SPOT.values()) + ' |')
t = '| 图（网页 / 小程序） | ' + ' | '.join(SPOT) + ' |\n|---|' + '---|' * len(SPOT) + '\n' + '\n'.join(rows); print(t)
