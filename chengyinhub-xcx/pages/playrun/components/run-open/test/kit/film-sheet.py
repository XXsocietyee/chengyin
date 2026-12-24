"""film.js 拍的图拼成并排图：每一格左网页、右小程序，角上是从那一步开始过了多少毫秒。
python3 film-sheet.py <拍的目录> <出图.jpg> <每行几对> <每张多宽> <戏~步[:第几张,第几张]> …；超过 200 KB 自己降质量。"""
import io, json, os, sys
from PIL import Image, ImageDraw, ImageFont
src, dst, cols, w = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
F = next((f for f in ('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',) if os.path.exists(f)), None)
font = ImageFont.truetype(F, 13) if F else ImageFont.load_default()
cells, duo = [], False      # duo：有没有网页那一半，没有就只排右边
for a in sys.argv[5:]:
    a, _, pick = a.partition(':'); film, step = a.split('~')
    ms = {}
    for t in 'mw':
        p = f'{src}/{film}~{t}.json'
        if os.path.exists(p): q = json.load(open(p)); ms = {m['i']: m.get('ms', m['i']) for m in (q['marks'] if isinstance(q, dict) else q) if m['s'] == step}
    for i in ([int(x) for x in pick.split(',')] if pick else sorted(ms)):
        duo |= os.path.exists(f'{src}/{film}~{step}~{i:02d}~w.png')
        cells.append((f'{film} {step} {ms.get(i, "")}', *[f'{src}/{film}~{step}~{i:02d}~{t}.png' for t in 'wm']))
W2 = (2 * w if duo else w) + 10; tail = '  网页 | 小程序' if duo else ''
CROP = [int(v) for v in os.environ.get('CROP', '').split(',') if v]      # CROP=左,上,右,下：只看这一块，放大看
load = lambda p: Image.open(p).crop(CROP) if CROP else Image.open(p)
one = [load(p) for c in cells for p in c[1:] if os.path.exists(p)]
h = max(round(w * i.height / i.width) for i in one)
rows = -(-len(cells) // cols)
sheet = Image.new('RGB', (cols * W2, rows * (h + 24)), '#fff'); d = ImageDraw.Draw(sheet)
for n, (name, *ps) in enumerate(cells):
    x, y = n % cols * W2, n // cols * (h + 24)
    d.text((x + 2, y + 4), name + tail, fill='#000', font=font)
    for k, p in enumerate(ps):
        if os.path.exists(p):
            im = load(p).convert('RGB'); sheet.paste(im.resize((w, round(w * im.height / im.width)), Image.LANCZOS), (x + (k * (w + 2) if duo else 0), y + 22))
q = 88
while True:
    b = io.BytesIO(); sheet.save(b, 'JPEG', quality=q, optimize=True)
    if b.tell() <= 200 * 1024 or q <= 40: break
    q -= 6
open(dst, 'wb').write(b.getvalue()); print(dst, sheet.size, b.tell() // 1024, 'KB', 'q', q)
