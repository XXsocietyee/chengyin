"""python 合成.py <工作目录> <出图目录>：把远处大光圈那张和近处那张接起来，调色，再出 场景-原.jpg 和 垫图（带宠物骰子影子倒影的地）"""
import sys, os; W, O = sys.argv[1:3]; sys.path.insert(0, W)
from exr import rd; import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as gf
f = lambda x: (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); rng = np.random.default_rng(3)
b = rd(W + '/fb.exr'); h, w = b.shape[:2]; y = (np.arange(h) + .5) * 991 / h; k = np.clip((y - 318) / 78, 0, 1); k = (k * k * (3 - 2 * k))[:, None, None]
grain = gf(rng.standard_normal((h, w)), .7)[..., None]; grain /= grain.std(); xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h))
def look(a):
    a = np.maximum(a, 0) * 1.45; hot = np.minimum(np.maximum(a - .8, 0), 4)                      # 镜头里的一点漫光
    a = a + .035 * np.stack([gf(hot[..., i], 14) for i in range(3)], -1) + .05 * np.stack([gf(hot[..., i], 60) for i in range(3)], -1)
    a = a * (1 - .30 * np.abs(xx) ** 3 - .32 * np.clip((yy - .72) / .28, 0, 1) ** 1.5 - .35 * np.clip((.17 - yy) / .17, 0, 1))[..., None]
    c = np.clip(f(a), 0, 1) ** (1 / 2.2); g = c.mean(-1, keepdims=True); c = c + (c - g) * .04
    return Image.fromarray(np.clip((c + grain * .0085 * (1.15 - g)) * 255 + .5, 0, 255).astype('u1'))
for n, e in (('场景-原', 'fe'), ('垫图', 'ft')):
    if os.path.exists(f'{W}/{e}.exr'): im = look(b * (1 - k) + rd(f'{W}/{e}.exr') * k); im.save(f'{W}/{e}.png'); im.crop((90, 0, 1310, 2712)).save(f'{W}/{e}-phone.png'); n == '场景-原' and im.save(f'{O}/场景-原.jpg', quality=93, subsampling=0)
