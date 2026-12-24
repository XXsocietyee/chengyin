"""烘好的纸裁掉四边 40 点（红边线、黄斑、纸外框都在那里）。大片的颜色统一乘回纸色，只留深浅：8 位的底被灯一照，三个通道各自的零头会变成红绿斑；纤维自己的颜色不动。大块的云斑收掉六成半：铺平了看过去会压成一道一道，像水泥。细纤维加重一点（深纸 1.7 倍，浅纸 1.15 倍），斜着看才还在。python 裁纸.py <烘纸目录> [色,色]"""
import sys, cv2, numpy as np
D = sys.argv[1]; CALM = .65; W = np.array([.0722, .7152, .2126], 'f4')
for p in (sys.argv[2] if len(sys.argv) > 2 else 'default,blue,red,white,yellow').split(','):
    a = cv2.imread(f'{D}/sheet-{p}.png')[120:-120, 120:-120]; n = cv2.imread(f'{D}/near-{p}.png')
    m = a.reshape(-1, 3).mean(0); k = m / (m @ W)
    def even(q, r):
        q = q.astype('f4'); b = cv2.GaussianBlur(q, (0, 0), r); q = np.maximum(b + (q - b) * (1.7 if p == 'default' else 1.15), 0); s = cv2.resize(q, None, fx=1 / 8, fy=1 / 8, interpolation=cv2.INTER_AREA); s = cv2.GaussianBlur(s, (0, 0), r / 8); g = cv2.resize((s @ W)[..., None] * k / s, q.shape[1::-1]); t = cv2.resize(s @ W, q.shape[1::-1])[..., None]; return np.clip(np.round(q * g * (1 - CALM + CALM * float(m @ W) / t) * 257), 0, 65535).astype('u2')
    a, n = even(a, 24), even(n, 64)
    cv2.imwrite(f'{D}/cut-{p}.png', a, [cv2.IMWRITE_PNG_COMPRESSION, 1]); cv2.imwrite(f'{D}/foot-{p}.png', n, [cv2.IMWRITE_PNG_COMPRESSION, 1])
