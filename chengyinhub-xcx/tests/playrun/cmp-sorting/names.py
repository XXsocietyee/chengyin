#!/usr/bin/env python3
"""names.js 拍完以后量和拼：python3 names.py <raw 目录> <words 目录>（要 numpy、Pillow）
每个类名在图上量：字的框（宽、中心，页面像素）、最亮的笔画和身后底色的亮度。左网页右小程序拼成长图。"""
import sys, os, json, numpy as np
from PIL import Image, ImageDraw, ImageFont
RAW, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
CN = {'stardust': '星尘', 'paper': '纸本', 'survival': '末世', 'cyber': '城市'}; T = ['划着', '划完', '分完']
F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 22)
load = lambda tag, t, s: Image.open(f'{RAW}/{tag}-{t}-{s}.png').convert('RGB')
def measure(tag, t, s, W, n, kinds):
    im = np.asarray(load(tag, t, s)).astype(float); lum = im @ [.299, .587, .114]; g = json.load(open(f'{RAW}/{tag}-{s}.json'))[t]
    k = 2 * W / 390 if s == 'p' else 2; w = 390 if s == 'p' else W; px, y, pitch = g['名']; top = g['纸'][0]; out = []
    for side, i in [(0, 0)] + [(1, i) for i in range(kinds - 1)]:
        cy = top + y + i * pitch; x0 = 42 if side == 0 else w - 42 - n * px; X0, X1, Y0, Y1 = [int(round(v * k)) for v in (x0 - 10, x0 + n * px + 10, cy - px / 2 - 1, cy + px / 2 + 1)]
        a = lum[Y0:Y1, X0:X1]; bg = np.median(a); d = np.abs(a - bg); ink = d > d.max() * .55; core = np.argsort(d[ink])[-max(20, ink.sum() // 5):]; v = a[ink][core].mean()
        c = np.where(ink.sum(0) >= 2)[0]; r = np.where(ink.sum(1) >= 2)[0]
        out.append(dict(w=(c[-1] - c[0] + 1) / k, cx=(X0 + (c[0] + c[-1] + 1) / 2) / k, cy=(Y0 + (r[0] + r[-1] + 1) / 2) / k - top, ink=v, bg=bg, px=px, line=y + i * pitch))
    return out, w
rows = {}
for size, W, H in (('390', 390, 844), ('320', 320, 693)):
    for look in CN:
        for kinds in (2, 3, 4):
            cells = []
            for n in range(2, 7):
                tag = f'{look}-{size}-{kinds}-{n}'
                if not os.path.exists(f'{RAW}/{tag}-m.json'): continue
                for t in T:
                    p, wp = measure(tag, t, 'p', W, n, kinds); m, wm = measure(tag, t, 'm', W, n, kinds); rows[(size, look, kinds, n, t)] = (p, m, wp, wm)
                    pair = []
                    for s in 'pm':
                        im = load(tag, t, s); g = json.load(open(f'{RAW}/{tag}-{s}.json'))[t]; k = 2 * W / 390 if s == 'p' else 2; y = int((g['纸'][0] - 14) * k); pair.append(im.crop((0, y, W * 2, y + int((g['纸'][2] + 62) * k))))
                    cells.append((f'{n} 个字 {t}', pair))
            if not cells: continue
            z = 640 / (W * 2); h = max(int(q.height * z) for _, P in cells for q in P); sh = Image.new('RGB', (3 * 1300, (h + 34) * ((len(cells) + 2) // 3)), '#777'); d = ImageDraw.Draw(sh)
            for i, (name, P) in enumerate(cells):
                x, y = (i % 3) * 1300, (i // 3) * (h + 34); d.text((x + 6, y + 2), f'{name} · 左网页 右小程序', font=F, fill='white')
                for j, q in enumerate(P): sh.paste(q.resize((640, int(q.height * z)), Image.LANCZOS), (x + j * 646, y + 32))
            f = f'{OUT}/{CN[look]}-{size}-{kinds}类.jpg'; q = 88
            while True:
                sh.save(f, quality=q)
                if os.path.getsize(f) <= 480_000: break
                q -= 5
        # 整屏一张：两类、5 个字
        tag = f'{look}-{size}-2-5'
        if os.path.exists(f'{RAW}/{tag}-m.json'):
            ims = [load(tag, t, s) for t in T for s in 'pm']; h = max(i.height for i in ims); sh = Image.new('RGB', (sum(i.width + 8 for i in ims), h), '#777'); x = 0
            for i in ims: sh.paste(i, (x, 0)); x += i.width + 8
            sh = sh.resize((int(sh.width * .6), int(h * .6)), Image.LANCZOS); f = f'{OUT}/{CN[look]}-{size}-整屏.jpg'; q = 88
            while True:
                sh.save(f, quality=q)
                if os.path.getsize(f) <= 480_000: break
                q -= 5
# 汇总：每套主题、每种宽、几个字，差得最多的
for size in ('390', '320'):
    for look in CN:
        for n in range(2, 7):
            R = [(p, m, wp, wm, t, k) for (a, b, k, c, t), (P, M, wp, wm) in rows.items() if (a, b, c) == (size, look, n) for p, m in zip(P, M)]
            if not R: continue
            z = 1 if size == '390' else 320 / 390; far = lambda f: max((f(*r) for r in R), key=abs)
            still = [r for r in R if r[4] != '分完']; lum = lambda r: f"{np.mean([q[0]['ink'] for q in r]):.0f}/{np.mean([q[1]['ink'] for q in r]):.0f} 底 {np.mean([q[0]['bg'] for q in r]):.0f}/{np.mean([q[1]['bg'] for q in r]):.0f}"
            print(size, CN[look], f"{n}字 字号 {R[0][0]['px'] * z:.1f}/{R[0][1]['px']} 字宽差≤{far(lambda p, m, *_: m['w'] - p['w'] * z):+.1f} 横差≤{far(lambda p, m, a, b, *_: (m['cx'] - b / 2) - (p['cx'] - a / 2)*z):+.1f} 高低差≤{far(lambda p, m, *_: (m['cy'] - m['line']) - (p['cy'] - p['line']) * z):+.1f} 亮 {lum(still)}；分完 {lum([r for r in R if r[4] == '分完'])}；单个最多差 {far(lambda p, m, *_: m['ink'] - p['ink']):+.0f}")
