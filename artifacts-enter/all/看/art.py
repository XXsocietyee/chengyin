# 把网页那份宠物大图缩成小程序线上那一档（八列，窄格 360×381、宽格 420×420），再放三张封面
import sys, os, glob
from PIL import Image
art, out = sys.argv[1], sys.argv[2]
os.makedirs(out + '/pet/peng', exist_ok=True)
for f in glob.glob(art + '/pet/*.webp'):
    im = Image.open(f).convert('RGBA'); n = os.path.basename(f)[:-5]; wide = im.width == 4480
    for tier, k in (('stage', .75), ('small', .5)):
        im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(f'{out}/pet/peng/{n}@{tier}.webp', quality=88)
for i, n in enumerate(('s1', 's2', 's5'), 1):
    Image.open(f'{art}/assets/sample/{n}.jpg').convert('RGB').save(f'{out}/cover{i}.jpg', quality=90)
