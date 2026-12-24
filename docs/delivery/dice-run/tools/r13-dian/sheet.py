"""左网页右小程序拼一张。python3 sheet.py <目录> <出到哪> [名字开头] ；--crop x,y,w,h（屏幕上的像素）只取一块放大"""
import sys, glob, os, re
from PIL import Image
a = [x for x in sys.argv[1:] if not x.startswith('--')]; crop = next((x[7:] for x in sys.argv if x.startswith('--crop=')), None); one = '--row' in sys.argv
os.makedirs(a[1], exist_ok=True); rows = {}
for w in sorted(glob.glob(a[0] + '/' + (a[2] if len(a) > 2 else '') + '*-网页-*.png')):
    m = w.replace('-网页-', '-小程序-')
    if not os.path.exists(m): continue
    q = [Image.open(f).convert('RGB') for f in (w, m)]; k = q[0].width / (320 if '320' in w else 430 if '430' in w else 390)
    if crop: x, y, cw, ch = [float(v) * k for v in crop.split(',')]; q = [i.crop((int(x), int(y), int(x + cw), int(y + ch))) for i in q]
    g = int(8 * k); o = Image.new('RGB', (q[0].width * 2 + g, q[0].height), (255, 0, 90)); o.paste(q[0], (0, 0)); o.paste(q[1], (q[0].width + g, 0))
    n = os.path.basename(w).replace('-网页-', '-左网页右小程序-'); o.save(os.path.join(a[1], n if '--png' in sys.argv else n[:-4] + '.jpg'), quality=88)
    key = re.sub(r'-网页-.*', '', os.path.basename(w)); rows.setdefault(key, []).append((float(re.search(r'([-\d.]+)毫秒', w)[1]), o))
if one:
    for k, l in rows.items():
        l = [i for _, i in sorted(l, key=lambda t: t[0])]; o = Image.new('RGB', (sum(i.width for i in l) + 20 * (len(l) - 1), l[0].height), (30, 30, 30)); x = 0
        for i in l: o.paste(i, (x, 0)); x += i.width + 20
        o.save(os.path.join(a[1], k + '-连续.jpg'), quality=86)
