"""把渲好的 EXR 调色，叠上从现在那一屏取的宠物、骰子、字（截图.mjs 出的透明图），做并排和局部。
python 成片.py <带替身的.exr> <空场景.exr> <截图目录> <输出目录>"""
import sys, cv2, numpy as np, OpenEXR
def rd(p):
    c = OpenEXR.File(p).channels(); k = [x for x in c if x in ('RGB', 'RGBA')]; return (c[k[0]].pixels if k else np.stack([c[q].pixels for q in 'RGB'], -1))[..., :3].astype('f4')[..., ::-1]
def tone(l, ex=1.08):
    l = np.maximum(l, 0) * ex; l = l / (1 + l * .22); y = np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055); return np.clip(y, 0, 1)
def grade(p):
    y = tone(rd(p)); h, w = y.shape[:2]; r = np.random.default_rng(1).normal(0, 1, (h, w)).astype('f4'); r = cv2.GaussianBlur(r, (0, 0), .7) * 1.6       # 一点胶片颗粒，亮部少
    return np.clip(y + r[..., None] * .0085 * (1 - y.mean(-1, keepdims=True)), 0, 1)
def layer(p):
    u = cv2.imread(p, -1).astype('f4') / 255; h, w = u.shape[:2]; k = w / 390; m = np.ones((h, w), 'f4'); R = 47; yy, xx = np.mgrid[:h, :w] / k      # 截图外框的圆角不要
    cx, cy = np.clip(xx, R, 390 - R), np.clip(yy, R, 867 - R); m[np.hypot(xx - cx, yy - cy) > R - 2.5] = 0; m = np.where((xx < 60) & (yy > 14) & (yy < 40), np.where(np.hypot(xx - cx, yy - cy) > R - 2.5, 0, m), m); u[..., 3] *= m; return u
def over(b, u, sh=None):
    a = u[..., 3:]; c = u[..., :3] * (sh if sh is not None else 1); return b * (1 - a) + c * a
B, E, D, O = sys.argv[1:5]; save = lambda n, y, q=95: cv2.imencode('.jpg', (np.clip(y, 0, 1) * 255 + .5).astype('u1'), [1, q, 6, 1] if 0 else [1, q])[1].tofile(O + '/' + n)
s = grade(B); assert s.shape[:2] == (3100, 1400); ph = s[:2712, 90:1310]; ui = layer(D + '/ui3.png'); full = over(ph, ui); np.save(D + '/full.npy', full)
save('场景-原.jpg', grade(E), 94); new = cv2.resize(full, (780, 1734), interpolation=cv2.INTER_AREA); old = cv2.imread(D + '/now.png').astype('f4') / 255
save('并排.jpg', np.hstack([old, np.ones((1734, 24, 3), 'f4') * .5, new]), 94)
save('局部-近.jpg', full[1690:2590, 160:1060]); save('局部-远.jpg', full[640:1540, 320:1220])
