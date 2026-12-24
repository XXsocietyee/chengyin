"""叠上骰子和宠物的整屏截图，新旧比亮度（0–255，按 Rec.709）。python 比亮度.py <旧图目录> <新图目录>，图名 duel-<色>.png，780×1688"""
import sys, json, numpy as np
from PIL import Image
Z = {'宠物身上': (460, 780, 200, 430), '宠物脚边左': (740, 830, 20, 110), '宠物那带地面右': (640, 700, 690, 775), '远骰子': (700, 830, 520, 660), '远骰子跟前的地': (870, 930, 560, 760), '玩家骰子': (940, 1100, 310, 470), '气泡': (300, 396, 180, 515), '屏上地面正中': (1010, 1110, 40, 260)}
L = lambda p: np.asarray(Image.open(p).convert('RGB'), 'f4') @ np.array([.2126, .7152, .0722], 'f4'); out = {}
for p in ('default', 'blue', 'red', 'white', 'yellow'):
    a, b = [L(f'{d}/duel-{p}.png') for d in sys.argv[1:3]]; out[p] = {k: [round(float(q[y0:y1, x0:x1].mean()), 1) for q in (a, b)] for k, (y0, y1, x0, x1) in Z.items()}; print(p, '旧→新 ', '  '.join(f'{k} {v[0]}→{v[1]}' for k, v in out[p].items()))
