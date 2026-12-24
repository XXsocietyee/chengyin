"""出给人看的图：现在的 / 新的并排、两张一比一局部、最亮一种、五种一览。
python 成片.py <带影子的.exr> <气泡那支的截图目录> <骰子那支的截图目录> <现在的截图.png> <输出目录>
宠物、气泡、字取自气泡那支，两颗骰子取自骰子那支；影子和骰子落地的光是渲出来的。"""
import sys, os, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from 配色 import rd, recolor, PAL
B, Db, Dc, NOW, O = sys.argv[1:6]; P = B.split(','); comb, alb = rd(P[0]), rd(P[0], 'Diffuse Color|')      # 可以写成 整张.exr,补一条.exr@起始行
for q in P[1:]:
    f, y0 = q.split('@'); y0 = int(y0); c2, a2 = rd(f), rd(f, 'Diffuse Color|'); n = len(c2); t = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 60, 0, 1)[:, None, None]; comb[y0:y0 + n] = comb[y0:y0 + n] * (1 - t) + c2 * t; alb[y0:y0 + n] = alb[y0:y0 + n] * (1 - t) + a2 * t
G = cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, comb.shape[:2]).astype('f4'), (0, 0), .8)[..., None]; k = 1220 / 780
save = lambda n, y: cv2.imencode('.jpg', (np.clip(y, 0, 1) * 255 + .5).astype('u1'), [1, 95])[1].tofile(O + '/' + n)
def png(p): u = cv2.imread(p, -1).astype('f4') / 255; assert u.shape == (2712, 1220, 4), (p, u.shape); return u
yy, xx = np.mgrid[:2712, :1220] / (1220 / 390); R = 47; cx, cy = np.clip(xx, R, 390 - R), np.clip(yy, R, 867 - R); IN = (np.hypot(xx - cx, yy - cy) < R - 5).astype('f4')      # 截图外框的圆角不要
over = lambda b, u: b * (1 - u[..., 3:]) + u[..., :3] * u[..., 3:]
def dice(u, x0, y0, x1, y1):      # 只要骰子本身，它自带的那团假影子不要
    m = np.zeros(u.shape[:2], 'f4'); a = u[..., 3]; box = np.zeros_like(m); box[y0:y1, x0:x1] = 1; s = ((a > .985) & (box > 0)).astype('u1'); n, l, st, _ = cv2.connectedComponentsWithStats(s); s = (l == 1 + st[1:, 4].argmax()).astype('u1'); h, _ = cv2.findContours(s, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); hull = cv2.convexHull(max(h, key=len)); m8 = np.zeros(s.shape, 'u1'); cv2.fillConvexPoly(m8, hull, 255); m = cv2.GaussianBlur(cv2.erode(m8, np.ones((3, 3), 'u1')).astype('f4') / 255, (0, 0), .8); r = u.copy(); r[..., 3] = m; return r
FOE = np.array([(245, 108), (625, 95), (875, 385), (875, 400), (725, 775), (705, 785), (340, 804), (320, 798), (95, 490), (95, 470), (232, 122)]) / 2.6 + (740, 1040)      # 远骰子的轮廓（五种配色一样），和手挨着，不能按连通抠
def foe(u): m = np.zeros(u.shape[:2], 'u1'); cv2.fillConvexPoly(m, np.round(FOE * 16).astype('i4'), 255, cv2.LINE_AA, 4); r = u.copy(); r[..., 3] = cv2.erode(m, np.ones((2, 2), 'u1')).astype('f4') / 255; return r
LIT = os.environ.get('LIGHT')      # 浅纸那张带影子的 exr
if LIT: import 浅纸; LD = 浅纸.load(LIT)
def screen(p):
    s = np.clip((浅纸.make(LD, p) if LIT and p != 'default' else recolor(comb, alb, p)) + G * .005, 0, 1)[:2712, 90:1310]; b, c, t = png(f'{Db}/obj-{p}.png'), png(f'{Dc}/obj-{p}.png'), png(f'{Db}/txt-{p}.png')
    for u in (b, c, t): u[..., 3] *= IN
    pet = b.copy(); pet[int(870 * k):, :, 3] = 0; arrow = png(f'{Dc}/obj-t90.png'); q = np.zeros_like(arrow[..., 3]); q[1430:1630, 525:705] = 1; arrow[..., 3] *= q
    for u in (pet, foe(c), arrow, dice(c, int(240 * k), int(1100 * k), int(540 * k), int(1390 * k)), t): s = over(s, u)
    return s
if __name__ == '__main__':
    f = {p: screen(p) for p in PAL}; sm = lambda y, w: cv2.resize(y, (w, round(w * 2712 / 1220)), interpolation=cv2.INTER_AREA); now = cv2.imread(NOW).astype('f4') / 255; d = f['default']
    save('并排.jpg', np.hstack([cv2.resize(now, (780, 1734), interpolation=cv2.INTER_AREA), np.full((1734, 24, 3), .5, 'f4'), sm(d, 780)])); save('局部-近.jpg', d[1690:2590, 160:1060]); save('局部-远.jpg', d[380:1280, 320:1220]); save('最亮一种.jpg', f['white']); save('五种.jpg', np.hstack([sm(f[p], 480) for p in f]))
