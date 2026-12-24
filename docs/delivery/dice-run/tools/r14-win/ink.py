#!/usr/bin/env python3
"""量朝人那一面：数字笔画里面的亮度中间值、那一面底的亮度中间值、两者差。python3 ink.py <pair.js 的输出目录> [...]
图和遮罩是 pair.js --mask 1 --gl gl.js 出的一对；遮罩红＝笔画，绿＝底，只认纯红纯绿、只看画面中间骰子那一块（小程序那张遮罩后面还垫着页面，有别的红东西）。最后一列是笔画里亮暗的四分位差：有亮条压在字上，这个数就大。"""
import sys, glob, re, numpy as np
from PIL import Image
lum = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(float) @ [.299, .587, .114]
for d in sys.argv[1:]:
    rows = {}
    for m in glob.glob(d + '/*-遮罩.png'):
        k = re.match(r'(.+)-(网页|小程序)-停稳后(\d+)毫秒', m.split('/')[-1]); a = np.asarray(Image.open(m).convert('RGB')).astype(int); y = lum(m.replace('-遮罩', '')); h, w = y.shape; c = np.s_[int(h * .45):int(h * .75), int(w * .2):int(w * .8)]; a, y = a[c], y[c]
        ink, bed = y[(a[..., 0] > 250) & (a[..., 1] < 5) & (a[..., 2] < 5)], y[(a[..., 1] > 250) & (a[..., 0] < 5) & (a[..., 2] < 5)]
        if len(ink) < 20 or len(bed) < 20: rows.setdefault((k[1], int(k[3])), {})[k[2]] = '没有遮罩'; continue
        rows.setdefault((k[1], int(k[3])), {})[k[2]] = '%d / %d = %+d（%d）' % (np.median(ink), np.median(bed), np.median(ink) - np.median(bed), np.subtract(*np.percentile(ink, [75, 25])))
    print('## ' + d); print('| 图 | 毫秒 | 网页 字/面=差（字里散开） | 小程序 |\n|---|---|---|---|')
    for (n, t), v in sorted(rows.items()): print(f"| {n} | {t} | {v.get('网页', '')} | {v.get('小程序', '')} |")
