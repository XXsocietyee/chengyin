#!/usr/bin/env python3
"""一次性素材准备:把仓内真实主题封面裁成票卡图位比例并压小,生成入场码点阵。
产物(src/covers/*.jpg、src/qr.txt)已入库,build.mjs 不依赖本脚本。
用法: pip install pillow segno && python3 src/prep-assets.py   (在 design/prototypes/motion-1205 下执行)"""
import pathlib
from PIL import Image
import segno

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE.parents[3] / 'assets' / 'covers' / 'official-20-topics'
PICKS = ['9913201-vanished-her', '9914601-one-cat-three-owners', '9913801-sapphire',
         '9913701-mansion-tales', '9914701-band-reunion']
W, H = 720, 758  # 票卡图位 523rpx x 550rpx

for name in PICKS:
    im = Image.open(SRC / (name + '.jpg')).convert('RGB')
    r = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    im = im.crop((x, y, x + W, y + H))
    short = name.split('-', 1)[1]
    im.save(HERE / 'covers' / (short + '.jpg'), quality=78, optimize=True, progressive=True)
    im.resize((48, 51), Image.LANCZOS).save(HERE / 'covers' / (short + '.bg.jpg'), quality=60, optimize=True)

qr = segno.make('CHEIN PROTOTYPE - NOT A TICKET', error='h', micro=False)
(HERE / 'qr.txt').write_text('\n'.join(''.join('1' if c else '0' for c in row) for row in qr.matrix) + '\n')
