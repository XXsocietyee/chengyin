# side.js 和网页 enter-shot.mjs 的同一毫秒上下并排，长边不过 2000。用法：python3 side.py 网页目录 小程序目录 出图.jpg '[0,300,…]' [一行几格]
import sys, json, os, subprocess
from PIL import Image, ImageDraw, ImageFont
web, mini, out, at = sys.argv[1], sys.argv[2], sys.argv[3], json.loads(sys.argv[4]); cols = int(sys.argv[5]) if len(sys.argv) > 5 else 8
ft = ImageFont.truetype(subprocess.run(['fc-match', '-f', '%{file}', ':lang=zh-cn'], capture_output=True, text=True).stdout, 15)
w = min(240, 2000 // cols - 6); h = round(w * 844 / 390); rows = -(-len(at) // cols); k = min(1, (1990 / (rows * 2 * (h + 24)))); w = int(w * k); h = round(w * 844 / 390)
o = Image.new('RGB', (cols * (w + 6), rows * 2 * (h + 24)), 'white'); d = ImageDraw.Draw(o)
near = lambda p, t: min((f for f in os.listdir(p) if f[:5].isdigit()), key=lambda f: abs(int(f[:5]) - t))
for i, t in enumerate(at):
    for j, (n, p) in enumerate((('网页', web), ('小程序', mini))):
        x, y = i % cols * (w + 6), (i // cols * 2 + j) * (h + 24); d.text((x + 2, y + 2), f'{n} {t}', fill='black', font=ft); o.paste(Image.open(f'{p}/{near(p, t)}').convert('RGB').resize((w, h), Image.LANCZOS), (x, y + 22))
o.save(out, quality=84); print(out, o.size)
