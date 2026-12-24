# python3 strip.py <录像目录/名字> <输出.png> <网页从第几帧> <小程序从第几帧> [几帧]：上排网页下排小程序，连着的几帧
import sys
from PIL import Image
d, out, a, b = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
n = int(sys.argv[5]) if len(sys.argv) > 5 else 8
im = Image.new('RGB', (n * 195, 844))
for j, (w, s) in enumerate((('web', a), ('mini', b))):
    for i in range(n):
        im.paste(Image.open(f'{d}/{w}/{s + i:04d}.jpg').convert('RGB').resize((195, 422), Image.LANCZOS), (i * 195, j * 422))
im.quantize(160).save(out, optimize=True)
