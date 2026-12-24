# 没给真图时造几张：和真的一样大、一样的格子，每格一个挪了位置的圆，看得出换没换格。再放三张封面
import sys, os
from PIL import Image, ImageDraw
out = sys.argv[1]
os.makedirs(out + '/pet', exist_ok=True); os.makedirs(out + '/assets/sample', exist_ok=True)
NARROW, WIDE = (480, 508), (560, 560)
SHEETS = {'idle': (NARROW, 4), 'poke': (NARROW, 3), 'sad': (NARROW, 2), 'walkf': (NARROW, 2), 'talk': (WIDE, 3), 'sniff': (WIDE, 3), 'walk': (WIDE, 2), 'walkr': (WIDE, 2), 'cheer': (WIDE, 2)}
for n, ((w, h), rows) in SHEETS.items():
    im = Image.new('RGBA', (w * 8, h * rows)); d = ImageDraw.Draw(im)
    for i in range(8 * rows):
        x, y = i % 8 * w + w // 2, i // 8 * h + h // 2 + 40
        d.ellipse((x - 130, y - 160 + i, x + 130, y + 160), fill=(230, 120, 30, 255)); d.ellipse((x - 60 + i * 3, y - 90, x - 20 + i * 3, y - 50), fill=(20, 20, 20, 255))
    im.save(f'{out}/pet/{n}.webp', quality=80)
for i, n in enumerate(('s1', 's2', 's5')):
    im = Image.new('RGB', (600, 800), (60 + 60 * i, 80, 150 - 40 * i)); ImageDraw.Draw(im).rectangle((100, 200, 500, 420), fill=(220, 200 - 50 * i, 90)); im.save(f'{out}/assets/sample/{n}.jpg')
