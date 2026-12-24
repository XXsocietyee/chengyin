# 拼图：python3 sheet.py 目录 出图 几格 [每行几格]。从点下去到掷骰屏平均挑；毫秒写在格上
import sys, json, glob
from PIL import Image, ImageDraw
d, out, n = sys.argv[1], sys.argv[2], int(sys.argv[3]); per = int(sys.argv[4]) if len(sys.argv) > 4 else n
R = json.load(open(d + '/rows.json'))['rows']; F = sorted(glob.glob(d + '/*.jpg')); N = len(F)
pick = [round(i * (N - 1) / (n - 1)) for i in range(n)]; W, H = 195, 422
im = Image.new('RGB', (W * per, (H + 16) * -(-n // per)), '#fff'); g = ImageDraw.Draw(im)
for k, i in enumerate(pick):
    x, y = k % per * W, k // per * (H + 16); im.paste(Image.open(F[i]).resize((W, H), Image.LANCZOS), (x, y + 16)); g.text((x + 4, y + 2), '%d ms  %s' % (R[i]['ms'], R[i]['tag']), fill='#000')
im.save(out, quality=86)
