# python3 sheet.py <shoot.js shots 的出图目录>：拼成并排图和整屏相减图，放在本目录；另打印两边骰子在哪、有多大
import sys, os, json
from PIL import Image, ImageChops
src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
LOOKS, AT = ['stardust', 'paper', 'survival', 'cyber'], ['手里', '飞', '停下']
get = lambda l, k, s: Image.open(f'{src}/{l}-{k}-{s}.png').convert('RGB')
Z = 320
for l in LOOKS:
    sheet = Image.new('RGB', (Z * 2 * 3 + 40, Z), (90, 90, 90))
    for i, k in enumerate(AT):
        a, b = get(l, k, 'WAS'), get(l, k, 'NOW'); W, H = a.size
        A, B = [json.load(open(f'{src}/{l}-{k}-{x}.json')) for x in ('WAS', 'NOW')]
        print(l, k, '骰子中心和半径 改前', A, '改后', B); assert A == B
        x, y = [int(v * 3) - Z // 2 for v in A[:2]]; x, y = max(0, min(W - Z, x)), max(0, min(H - Z, y)); r = (x, y, x + Z, y + Z)
        sheet.paste(a.crop(r), (i * (2 * Z + 20), 0)); sheet.paste(b.crop(r), (i * (2 * Z + 20) + Z, 0))
    sheet.save(f'{here}/{l}.png', optimize=True)
row = Image.new('RGB', (407 * 4, 888))
for i, l in enumerate(LOOKS):
    d = ImageChops.difference(get(l, '停下', 'WAS'), get(l, '停下', 'NOW')).convert('L')
    h = d.histogram(); n = sum(h); print(l, '整屏相减：差超过 24 的点', f'{sum(h[25:]) / n * 100:.2f}%')
    # 每 3×3 取最大的一格，差多少就多亮，放大 3 倍
    from PIL import ImageFilter
    row.paste(d.filter(ImageFilter.MaxFilter(3)).resize((407, 888), Image.NEAREST).point(lambda v: min(255, v * 3)).convert('RGB'), (407 * i, 0))
row.save(f'{here}/diff.png', optimize=True)
