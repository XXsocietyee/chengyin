"""走进画·通用一路：场景。单位和坐标同 dream-c-any.js：x 右 y 下 z 往里，票框 320×480 在 z=0，票前 660 是眼睛。
交给 Blender 时 X=x Y=z Z=-y，除以 100。白模，不带任何封面。"""
import bpy, math, random
S = .01; G = 720; D = 1200; CK = (660 + D) / 660; CW, CH = 160 * CK, 240 * CK; WX = 780
P = lambda x, y, z: (x * S, z * S, -y * S)
boxes = []; flags = []   # (名, 材料, x0,y0,z0,x1,y1,z1)
def box(m, x0, y0, z0, x1, y1, z1, n=''):
    boxes.append((n, m, min(x0, x1), min(y0, y1), min(z0, z1), max(x0, x1), max(y0, y1), max(z0, z1)))
def cbox(m, x, y, z, w, h, d, n=''): box(m, x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, n)
def stool(x, z, k=1):
    w, h = 62 * k, 78 * k; box('wood', x - w / 2, G - h, z - 21, x + w / 2, G - h + 8, z + 21)
    for a in (-1, 1): box('wood', x + a * (w / 2 - 9) - 4, G - h + 8, z - 17, x + a * (w / 2 - 9) + 4, G, z + 17)
    box('wood', x - w / 2 + 12, G - 34 * k, z - 3, x + w / 2 - 12, G - 26 * k, z + 3)
def window(side, z0, z1, y0, y1, lit=0):
    """墙上的窗：side -1 左墙 1 右墙。框凸出墙，里面玻璃"""
    X = side * WX; o = lambda d: X - side * d
    box('glass' if not lit else 'glow', o(1.5), y0, z0, o(-4), y1, z1)
    f = 9
    for a, b, c, d in ((z0 - f, z1 + f, y0 - f, y0), (z0 - f, z1 + f, y1, y1 + f), (z0 - f, z0, y0, y1), (z1, z1 + f, y0, y1)): box('frame', o(10), c, a, X, d, b)
    m = (z0 + z1) / 2; box('frame', o(7), y0, m - 3.5, X, y1, m + 3.5); box('frame', o(6), y0 + (y1 - y0) * .3 - 3, z0, X, y0 + (y1 - y0) * .3 + 3, z1)
    box('stone', o(26), y1 + f, z0 - 20, X, y1 + f + 11, z1 + 20)
def door(side, z0, z1):
    X = side * WX; o = lambda d: X - side * d; y0 = G - 440
    box('door', o(2), y0, z0, X, G, z1); m = (z0 + z1) / 2
    for a, b in ((z0 - 13, z0), (z1, z1 + 13), (m - 3, m + 3)): box('frame', o(11), y0, a, X, G, b)
    box('frame', o(11), y0 - 13, z0 - 13, X, y0, z1 + 13)
    for a, b in ((z0 + 14, m - 14), (m + 14, z1 - 14)): box('frame', o(5), y0 + 210, a, X, G - 24, b); box('frame', o(5), y0 + 24, a, X, y0 + 180, b)
    box('tile', o(105), y0 - 60, z0 - 45, X, y0 - 46, z1 + 45); box('stone', o(60), G - 22, z0 - 24, X, G, z1 + 24)
def street(zend, far=True):
    box('ground', -WX, G, -40, WX, G + 40, zend)
    # 两边的楼，高低不齐
    for s, L in ((-1, ((-40, 900, -1500), (900, 1880, -1050), (1880, 2700, -1700), (2700, 3700, -900))), (1, ((-40, 640, -1100), (640, 1560, -1650), (1560, 2520, -800), (2520, 3700, -1400)))):
        for a, b, t in L:
            if a >= zend: continue
            b = min(b, zend); box('wall', s * WX, t, a, s * (WX + 60), G, b); box('stone', s * (WX - 12), G - 150, a, s * WX, G, b); box('stone', s * (WX - 34), t - 26, a, s * (WX + 60), t, b)
    W = [(-1, 230, 400, -330, -110), (-1, 560, 730, -330, -110), (-1, 1040, 1200, -300, -90), (-1, 1420, 1600, 130, 390), (-1, 1450, 1610, -420, -190), (-1, 2060, 2230, -350, -120), (-1, 2420, 2580, 90, 330), (-1, 2860, 3040, -260, -40),
         (1, 150, 320, -300, -80), (1, 800, 980, 110, 370), (1, 830, 1000, -380, -160), (1, 1240, 1410, -380, -160), (1, 1750, 1910, -240, -40), (1, 2060, 2260, 120, 370), (1, 2720, 2900, -330, -110), (1, 3060, 3230, 110, 340)]
    for i, (s, a, b, c, d) in enumerate(W):
        if b < zend: window(s, a, b, c, d, i in (1, 3, 5, 9, 10, 12, 13))
    for s, a, b in ((-1, 850, 1010), (1, 1420, 1580), (-1, 2700, 2860), (1, 2380, 2540)):
        if b < zend: door(s, a, b)
    # 落水管、空调、电表箱
    for s, z in ((-1, 800), (1, 610), (-1, 1850), (1, 1660), (1, 2680)):
        if z < zend: box('metal', s * WX, -900, z, s * (WX - 14), G - 30, z + 14)
    for s, z, y in ((1, 480, -40), (-1, 1290, 0), (1, 2000, 60 - 250), (-1, 2320, -60)):
        if z < zend: box('metal', s * WX, y, z, s * (WX - 62), y + 84, z + 116); box('metal', s * WX, y + 86, z + 8, s * (WX - 58), y + 92, z + 108)
def stairs():
    n = 10
    for i in range(n): box('stone', -330, 240 + (G - 240) * (i + 1) / (n + 1) - 0, 20 + i * 48, 330, G, 20 + (i + 1) * 48)
    box('stone', -330, 240, -60, 330, G, 20)
def cloth_rig():
    for s in (-1, 1): cbox('bamboo', s * (CW + 34), -20, D + 6, 13, 1480, 13); 
    cbox('bamboo', 0, -CH - 16, D + 6, CW * 2 + 130, 11, 11)
def stools():
    r = random.Random(4)
    for z in (800, 930):
        for x in (-330, -215, -95, 40, 150, 270, 360): 
            if r.random() < .8: stool(x + r.uniform(-14, 14), z + r.uniform(-18, 18))
HX, HY, HZ, K = 0, 350, 2700, .36   # 尽头那扇窗的中心
def roof(y, z, n, x0=-WX, x1=WX):
    """瓦顶：一排一排往后往上退"""
    for i in range(n): box('tile', x0, y - 26 * (i + 1), z - 150 + 44 * i, x1, y - 26 * i, z - 150 + 44 * i + 52)
def house():
    w, hh = 160 * K, 240 * K; z = HZ; t = 20
    for a in ((-WX, t, HX - w, G), (HX + w, t, WX, G), (HX - w, t, HX + w, HY - hh), (HX - w, HY + hh, HX + w, G)): box('wall', a[0], a[1], z, a[2], a[3], z + 40)
    f = 13
    for a in ((-w - f, -hh - f, w + f, -hh), (-w - f, hh, w + f, hh + f), (-w - f, -hh, -w, hh), (w, -hh, w + f, hh)): box('frame', HX + a[0], HY + a[1], z - 14, HX + a[2], HY + a[3], z + 30)
    box('stone', -w - 34, HY + hh + f, z - 34, w + 34, HY + hh + f + 12, z); roof(t, z, 9); box('stone', -WX, G - 110, z - 14, WX, G, z)
    # 旁边一扇旧木门、两扇小窗、窗下一条长凳
    for x0, x1 in ((-560, -330),):
        box('door', x0, G - 400, z - 3, x1, G, z); m = (x0 + x1) / 2
        for a, b in ((x0 - 14, x0), (x1, x1 + 14), (m - 3, m + 3)): box('frame', a, G - 414, z - 13, b, G, z)
        box('frame', x0 - 14, G - 414, z - 13, x1 + 14, G - 400, z); box('stone', x0 - 24, G - 20, z - 60, x1 + 24, G, z)
    for x0, x1, m in ((330, 500, 'glow'),):
        box(m, x0, 250, z - 2, x1, 470, z); q = (x0 + x1) / 2
        for a in ((x0 - 10, 240, x1 + 10, 250), (x0 - 10, 470, x1 + 10, 480), (x0 - 10, 250, x0, 470), (x1, 250, x1 + 10, 470), (q - 3, 250, q + 3, 470), (x0, 318, x1, 324)): box('frame', a[0], a[1], z - 11, a[2], a[3], z)
    box('wood', 60, G - 80, z - 90, 300, G - 70, z - 50)
    for x in (80, 270): box('wood', x, G - 70, z - 86, x + 10, G, z - 54)
GZ, GX, GY = 1450, 180, 280       # 夜里那道墙：门洞半宽半高
def gate():
    cy = G - 16 - GY; f = 22
    for a in ((-WX, -150, -GX - f, G), (GX + f, -150, WX, G), (-GX - f, -150, GX + f, cy - GY - f)): box('wall', a[0], a[1], GZ, a[2], a[3], GZ + 60)
    for s in (-1, 1): box('frame', s * GX, cy - GY - f, GZ - 16, s * (GX + f), G, GZ + 20)
    box('frame', -GX - f - 26, cy - GY - f, GZ - 18, GX + f + 26, cy - GY, GZ + 20); box('stone', -GX - 60, G - 16, GZ - 60, GX + 60, G, GZ + 60)
    roof(-150, GZ + 20, 7); box('tile', -GX - 120, cy - GY - 92, GZ - 120, GX + 120, cy - GY - 74, GZ)
    for s in (-1, 1): box('frame', s * (GX + 70), cy - GY - 74, GZ - 100, s * (GX + 82), cy - GY - 62, GZ); 
    for s in (-1, 1): box('stone', s * (WX), G - 130, GZ - 14, s * (GX + f), G, GZ)

def laundry(zend):
    """横在巷子上空的晾衣绳：布的颜色运行时从封面里取。flags: (z, y, x0, x1, 高, 第几种颜色)"""
    r = random.Random(11)
    for z, y in ((560, -640), (1500, -560), (1980, -480), (2560, -420)):
        if z > zend: continue
        box('metal', -WX, y - 3, z - 1, WX, y, z + 1); x = -WX + 90
        while x < WX - 170:
            w = r.uniform(90, 190); hh = r.uniform(130, 260)
            if r.random() < .78: flags.append((z, y, x, min(WX - 40, x + w), hh, r.randrange(5)))
            x += w + r.uniform(8, 60)
