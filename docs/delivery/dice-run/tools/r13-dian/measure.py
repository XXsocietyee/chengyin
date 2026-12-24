"""量两边的图。python3 measure.py <目录> [分点后2600]
1 对比：墨边对纸、段（图形里面）对纸。墨边取图形那一条里最暗的一成，段取和三个颜色最近的像素，纸取图形上下两条空地的中间值。
2 亮度（0～255，28×28 取中间值，屏幕坐标按 390×844）：骰子脚边、远处左、远处右、地面左下、右下。"""
import sys, glob, re, os
import numpy as np
from PIL import Image
def lum(a):
    a = np.asarray(a, float) / 255.; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); return a @ [.2126, .7152, .0722]
def con(a, b): a, b = lum(a) + .05, lum(b) + .05; return max(a, b) / min(a, b)
SEG = [('红', (178, 58, 46), (14, 108)), ('黄', (148, 102, 10), (132, 258)), ('绿', (29, 122, 69), (284, 378))]
SPOT = [('骰子脚边', 195, 500), ('远处左', 24, 420), ('远处右', 366, 420), ('左下', 24, 826), ('右下', 366, 826)]
print('| 图 | 哪边 | 墨边对纸 红 黄 绿 | 段对纸 红 黄 绿 |\n|---|---|---|---|'); rows = []
for f in sorted(glob.glob(sys.argv[1] + '/*2600毫秒.png')):
    m = re.match(r'(.*)-(网页|小程序)-', os.path.basename(f)); im = np.asarray(Image.open(f).convert('RGB')).astype(float); k = im.shape[1] / 390
    box = lambda x0, y0, x1, y1: im[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)].reshape(-1, 3)
    if '亮纸' in f:
        ink, seg = [], []
        for _, c, (x0, x1) in SEG:
            paper = np.median(np.concatenate([box(x0, 644, x1, 652), box(x0, 724, x1, 732)]), 0); q = box(x0, 656, x1, 716); d = np.abs(q - c).sum(1)
            ink.append(con(np.median(q[np.argsort(q.sum(1))[:max(1, len(q) // 25)]], 0), paper)); seg.append(con(np.median(q[d < 30], 0), paper))
        print(f'| {m[1]} | {m[2]} | ' + ' '.join(f'{v:.1f}' for v in ink) + ' | ' + ' '.join(f'{v:.1f}' for v in seg) + ' |')
    g = im @ [.299, .587, .114]; rows.append((m[1], m[2], [int(np.median(g[int((y - 14) * k):int((y + 14) * k), int((x - 14) * k):int((x + 14) * k)])) for _, x, y in SPOT]))
print('\n| 图 | 哪边 | ' + ' | '.join(s[0] for s in SPOT) + ' |\n|---|---|' + '---|' * 5)
for a, b, v in rows: print(f'| {a} | {b} | ' + ' | '.join(map(str, v)) + ' |')
