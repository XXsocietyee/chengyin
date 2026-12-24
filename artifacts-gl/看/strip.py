# 慢网第一次点，挑 12 格拼成长条：前半从点下去到齐，后半从齐了到真骰子。用法：python3 strip.py 哪一套的走查目录 出图.jpg
import sys, glob, os, json
from PIL import Image
d, out = sys.argv[1:3]
f = {int(os.path.basename(p)[:3]): p for p in glob.glob(d + '/**/*.jpg', recursive=True)}
k = sorted(f); fly = next((i for i in k if '-wx-' in f[i]), k[-1]); pick = []
for a, b, n in ((0, fly - 1, 6), (fly, k[-1], 6)):
    q = [i for i in k if a <= i <= b]; pick += [q[round(j * (len(q) - 1) / (n - 1))] for j in range(n)] if q else []
W, H = 195, 422; o = Image.new('RGB', (W * len(pick), H))
for i, n in enumerate(pick): o.paste(Image.open(f[n]).convert('RGB').resize((W, H)), (i * W, 0))
o.save(out, quality=82); print(out, [(n - 1) * 50 for n in pick])
