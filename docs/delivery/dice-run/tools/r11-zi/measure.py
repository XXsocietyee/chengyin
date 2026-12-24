"""量掷出 20 的数字和它那一面差几倍（WCAG 的算法，(亮+.05)/(暗+.05)）。取最不利的：数字里最暗的一成，对那一面最亮的一成。遮罩由 gl.js 出，边上抗锯齿的那一圈不算。"""
import sys, glob, os, re, collections
import numpy as np
from PIL import Image
def lum(a):
    a = a / 255.; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); return a @ [.2126, .7152, .0722]
R = collections.defaultdict(dict)
for m in glob.glob(sys.argv[1] + '/*-遮罩.png'):
    k = re.match(r'(.*)-(网页|小程序)-停稳后(\d+)毫秒', os.path.basename(m)); im = np.asarray(Image.open(m.replace('-遮罩', '')).convert('RGB')).astype(float); q = np.asarray(Image.open(m).convert('RGB')).astype(int)
    d = (q[..., 0] > 250) & (q[..., 1] < 5) & (q[..., 2] < 5); p = (q[..., 1] > 250) & (q[..., 0] < 5) & (q[..., 2] < 5); L = lum(im)
    R[k[1], k[2]][int(k[3])] = (np.percentile(L[d], 10) + .05) / (np.percentile(L[p], 90) + .05) if d.sum() > 40 and p.sum() > 40 else 0
T = [0, 300, 600, 900, 1200, 1800]; lo = 99
print('| 主题-配色 | 哪边 | ' + ' | '.join(map(str, T)) + ' |\n|---|---|' + '---|' * 6)
for (n, s), v in sorted(R.items()):
    lo = min([lo] + list(v.values())); print(f'| {n[3:]} | {s} | ' + ' | '.join(f'{v[t]:.1f}' if t in v else '没拍' for t in T) + ' |')
print('\n最低', round(lo, 1), '共', sum(map(len, R.values())), '帧')
