# film.js 录下来的格子 → 每套 12 格、落地招呼、四套并排录像。用法：python3 sheet.py 放四个目录的地方 输出目录
import sys, glob, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont
S, OUT = sys.argv[1], sys.argv[2]
NAME = {'star': '星尘', 'cyber': '城市', 'paper': '纸本', 'surv': '末世'}
font = lambda n: ImageFont.truetype(subprocess.run(['fc-match', '-f', '%{file}', ':lang=zh-cn'], capture_output=True, text=True).stdout, n)
def read(l):
    f = sorted(glob.glob(f'{S}/f-{l}/*.jpg')); r = [os.path.basename(x)[:-4].split('-') for x in f]
    return f, r, next(i for i, x in enumerate(r) if x[1] == 'p'), next(i for i, x in enumerate(r) if x[3] == '1')
def sheet(rows, out, w, cols):
    h = round(w * 844 / 390); o = Image.new('RGB', (cols * (w + 6), len(rows) * (h + 26)), 'white'); d = ImageDraw.Draw(o); ft = font(15)
    for y, row in enumerate(rows):
        for x, (f, t) in enumerate(row): o.paste(Image.open(f).resize((w, h), Image.LANCZOS), (x * (w + 6), y * (h + 26) + 24)); d.text((x * (w + 6) + 2, y * (h + 26) + 2), t, fill='black', font=ft)
    o.save(out, quality=84); print(out, o.size, os.path.getsize(out) // 1024, 'KB')
strip = []
for l, n in NAME.items():
    f, r, turn, done = read(l); front = [i for i in range(10, turn)]
    pick = [0, front[len(front) // 4], front[len(front) // 2], turn] + [done - 24, done - 12, done - 6, done - 3] + [done, done + 3, done + 12, done + 24]
    say = lambda i: '票夹' if i < 10 else f'{r[i][2]} 毫秒' if i < done else f'撤掉后 {(i - done) * 33}'
    sheet([[(f[i], say(i)) for i in pick[:6]], [(f[i], say(i)) for i in pick[6:]]], f'{OUT}/12格-{n}.jpg', 230, 6)
    strip.append([(f[min(len(f) - 1, done + round(k / 33.3))], f'{n} {k:+d}' if k else f'{n} 撤掉') for k in range(-300, 700, 100)])
sheet(strip, f'{OUT}/落地招呼.jpg', 170, 10)
n = max(len(read(l)[0]) for l in NAME)
with tempfile.TemporaryDirectory() as t:
    for i in range(n):
        o = Image.new('RGB', (4 * 270, 584))
        for x, l in enumerate(NAME): f = read_cache[l] if 'read_cache' in globals() and l in read_cache else globals().setdefault('read_cache', {}).setdefault(l, read(l)[0]); o.paste(Image.open(f[min(i, len(f) - 1)]).resize((270, 584), Image.LANCZOS), (x * 270, 0))
        o.save(f'{t}/{i:03d}.jpg', quality=92)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', '30', '-i', f'{t}/%03d.jpg', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{OUT}/从票夹到能掷骰.mp4'], check=True)
print(n, os.path.getsize(f'{OUT}/从票夹到能掷骰.mp4') // 1024, 'KB')
