"""python3 flat.py png目录 出图目录：flat-<色>.png → paper-<色>-flat-<指纹>.webp，不超过 180 KB"""
import sys, os, io, hashlib
from PIL import Image
for k in ('default', 'red', 'yellow', 'blue', 'white'):
    im = Image.open(os.path.join(sys.argv[1], 'flat-%s.png' % k)).convert('RGB').resize((1080, 2340))
    for q in range(99, 20, -3):
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, use_sharp_yuv=True)
        if b.tell() <= 178 * 1024: break
    b = b.getvalue(); n = 'paper-%s-flat-%s.webp' % (k, hashlib.sha256(b).hexdigest()[:8]); open(os.path.join(sys.argv[2], n), 'wb').write(b); print(n, len(b), 'q%d' % q)
