"""组长 13:10 要的检查：竖着三列（左、中、右）的亮度，相邻 20 css 像素差不超过 6%。量的是三层叠好的地（没有宠物、骰子、影子），390×844 的屏；一格 = 20 点高、50 点宽的平均。
python 曲线.py <成品目录> <输出.png> <色> …"""
import sys, glob, numpy as np
from PIL import Image, ImageDraw, ImageFont
D, OUT, *P = sys.argv[1:]; Z = .3294; HOR = 249.4; L = np.array([.2126, .7152, .0722]); W, H = 620, 460; o = Image.new('RGB', (W * len(P), H), 'white'); d = ImageDraw.Draw(o); f = ImageFont.load_default(15); COL = [(42, 120, 214), (20, 20, 20), (205, 90, 40)]
for k, p in enumerate(P):
    c = Image.new('RGB', (1400, 3100))
    for n, y in (('far', 0), ('mid', 904), ('near', 1908)): i = Image.open(glob.glob(f'{D}/paper-{p}-{n}-*')[0]).convert('RGBA'); c.paste(i, (0, y), i)
    a = np.asarray(c, 'f4') @ L; at = lambda v: int(787.4 + (v - HOR) / Z); X = lambda v: k * W + 50 + (v - 310) / 534 * (W - 70); Y = lambda v: H - 40 - v / 255 * (H - 80); d.text((k * W + 50, 8), f'{p}   L / M / R', fill=(0, 0, 0), font=f)
    for g in range(0, 256, 50): d.line([(X(310), Y(g)), (X(844), Y(g))], fill=(225, 225, 225)); d.text((k * W + 14, Y(g) - 8), str(g), fill=(110, 110, 110), font=f)
    for g in range(340, 845, 100): d.text((X(g) - 10, H - 34), str(g), fill=(110, 110, 110), font=f)
    ys = list(range(310, 844, 20)); worst = []
    for q, x in enumerate((50, 195, 340)):
        xi = int(700 + (x - 195) / Z); v = [float(a[at(t) - 30:at(t) + 30, xi - 75:xi + 75].mean()) for t in ys]; r = [abs(n / m - 1) * 100 for m, n in zip(v, v[1:])]; j = int(np.argmax(r)); worst.append((round(r[j], 1), ys[j])); d.line([(X(t), Y(n)) for t, n in zip(ys, v)], fill=COL[q], width=3)
    print(p, '左中右 相邻 20 点最大变化 %（在屏上多高）', worst, '过' if max(w for w, _ in worst) <= 6 else '不过')
o.save(OUT)
