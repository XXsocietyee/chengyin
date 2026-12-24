# 合上到票夹停稳：票以外的地方平均多亮、相邻两格跳多少、连着几格一点没动。python3 lum.py 目录…
import sys, os, glob
from PIL import Image, ImageChops
import numpy as np
for d in sys.argv[1:]:
    fs = sorted(glob.glob(d + '/*.png')); r = []; was = None; still = 0; runs = []; prev = None
    for f in fs:
        im = Image.open(f).convert('RGB'); a = np.asarray(im.convert('L'), float); h, w = a.shape; t = int(os.path.basename(f)[:-4])
        m = np.ones(a.shape, bool); m[int(h * .24):, int(w * .11):int(w * .89)] = False   # 票从底下升上来走过的那一竖条都不算
        r.append((t, a[m].mean()))
        if was is not None and ImageChops.difference(im, was).getbbox() is None: still += t - prev
        else:
            if still >= 200: runs.append((prev - still, prev))
            still = 0
        was = im; prev = t
    j = max(((abs(r[i][1] - r[i - 1][1]), r[i][0]) for i in range(1, len(r))), default=(0, 0))
    print(os.path.basename(d), '最暗 %.1f@%d' % min((v, t) for t, v in r), '头 %.1f 尾 %.1f' % (r[0][1], r[-1][1]), '最大跳 %.1f@%d' % j, '停住', runs or '没有')
    print('  ', ' '.join('%d:%.0f' % q for q in r[::max(1, len(r) // 36)]))
