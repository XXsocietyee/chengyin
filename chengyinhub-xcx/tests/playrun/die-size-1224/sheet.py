# 手里那颗改小、收平以后的对照：python3 sheet.py <canvas-1224/shoot.js shots 出的图目录>。每行一套外观，依次手里、飞、停下；每对左边改前、右边改后，3 倍像素缩到一半
import sys, os, json
from PIL import Image
src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
LOOKS, AT, Z = ['stardust', 'paper', 'survival', 'cyber'], ['手里', '飞', '停下'], 720
get = lambda l, k, s: Image.open(f'{src}/{l}-{k}-{s}.png').convert('RGB')
sheet = Image.new('RGB', (Z * 3 + 40, Z // 2 * 4 + 30), (90, 90, 90))
for j, l in enumerate(LOOKS):
    for i, k in enumerate(AT):
        A, B = [json.load(open(f'{src}/{l}-{k}-{x}.json')) for x in ('WAS', 'NOW')]
        print(l, k, '骰子中心和半径 改前', A, '改后', B)
        if k == '停下': assert A == B, '停下以后要一点不差'
        for n, s in enumerate(('WAS', 'NOW')):
            im = get(l, k, s); W, H = im.size; x, y = [int(v * 3) - Z // 2 for v in A[:2]]; x, y = max(0, min(W - Z, x)), max(0, min(H - Z, y))
            sheet.paste(im.crop((x, y, x + Z, y + Z)).resize((Z // 2, Z // 2), Image.LANCZOS), (i * (Z + 20) + n * Z // 2, j * (Z // 2 + 10)))
sheet.save(f'{here}/before-after.jpg', quality=88)
row = Image.new('RGB', (407 * 4 * 2 // 2, 444 * 1), (90, 90, 90))
for j, l in enumerate(LOOKS):
    for n, s in enumerate(('WAS', 'NOW')): row.paste(get(l, '手里', s).resize((203, 444), Image.LANCZOS), ((j * 2 + n) * 203 + j * 2, 0))
row.save(f'{here}/screen.jpg', quality=88)
