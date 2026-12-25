# 一套一张：上面一行是网页版，下面三行是三种玩家的每个跨页。python3 sheet.py <截图目录> <网页截图目录的前缀> <输出.jpg> <外观>
import sys, glob, re
from PIL import Image, ImageDraw, ImageFont
src, web, out, look = sys.argv[1:5]
NAME = {'survival': '末世', 'paper': '纸本', 'stardust': '星尘', 'cyber': '城市'}[look]; W = 300; F = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 20)
def fit(f):
    i = Image.open(f).convert('RGB'); h = i.height; i = i.crop((0, int(h * .24), i.width, int(h * .82))); return i.resize((W, int(i.height * W / i.width)), Image.LANCZOS)
rows = [('网页', [f'{web}{look}/{n}.jpg' for n in ('pass-5599', 'press-1699', 'tally-3419')])]
for p in ('全有', '没拍', '十二站'):
    L = [f for f in glob.glob(f'{src}/{look}-{p}-390-*.png')]; rows.append((p, sorted(L, key=lambda f: int(re.search(r'-(\d+)\.png$', f)[1]))))
rows = [(n, [fit(f) for f in L]) for n, L in rows]; H = max(i.height for _, L in rows for i in L); cols = max(len(L) for _, L in rows)
o = Image.new('RGB', (cols * (W + 8) + 8, len(rows) * (H + 36)), '#1b1b1f'); d = ImageDraw.Draw(o)
for r, (n, L) in enumerate(rows):
    d.text((10, r * (H + 36) + 6), f'{NAME} · {n}' + ('（只有盖章和清点两个跨页）' if r == 0 else ''), font=F, fill='white')
    for c, i in enumerate(L): o.paste(i, (8 + c * (W + 8), r * (H + 36) + 32))
o.save(out, quality=84)
