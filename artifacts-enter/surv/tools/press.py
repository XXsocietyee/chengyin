"""python3 press.py 原图目录（网页 6cf2ad97 的 proto/run/site/assets/in/survival） 输出目录
把六张底图压小，文件名带内容短哈希，写清单.json。要 Pillow。线上只加不改：内容变了名字就变"""
import sys, os, io, json, hashlib
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
# 名字：缩到几成、质量（0 是无损）、用在哪、哪一半要
T = {'crumple': (.6, 65, '折痕：红绿是朝哪边斜，蓝是高低', '前半、后半、盖布'), 'shade': (.25, 50, '折痕的影子和凹处', '前半'), 'wet': (.55, 10, '雨水几时洇到、墨道、水渍的边；三个通道拆成灰的，左右并排', '前半、后半、盖布'),
     'tear': (.34, 0, '六块纸各自到撕口多远', '前半'), 'ridge': (.75, 50, '折痕棱上的亮线', '前半'), 'fibre': (.5, 50, '撕口的短纤维', '前半')}
L = []
for n, (k, q, use, half) in T.items():
    im = Image.open(f'{src}/{n}.webp').convert('RGB'); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); b = io.BytesIO(); w, h = im.size
    if n == 'wet': t = Image.new('L', (w * 3, h)); [t.paste(c, (i * w, 0)) for i, c in enumerate(im.split())]; im = t.convert('RGB')
    im.save(b, 'webp', method=6, **({'quality': q} if q else {'lossless': True, 'quality': 100})); b = b.getvalue(); f = f'{n}-{hashlib.sha256(b).hexdigest()[:8]}.webp'
    open(f'{out}/{f}', 'wb').write(b); L.append({'名字': n, '文件': f, '字节': len(b), '原来字节': os.path.getsize(f'{src}/{n}.webp'), '宽': im.width, '高': im.height, '用在哪': use, '谁要': half})
json.dump({'线上目录': 'upload/finale-enter/', '合计字节': sum(x['字节'] for x in L), '文件': L}, open(f'{out}/清单.json', 'w'), ensure_ascii=False, indent=1); print(json.dumps({x['名字']: x['文件'] for x in L}), sum(x['字节'] for x in L))
