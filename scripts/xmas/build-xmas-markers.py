#!/usr/bin/env python3
"""圣诞寻树 route-picker map markers (Tencent <map> needs image icons; numbers are baked in).

Writes chengyinhub-xcx/subpackageJourney/images/xmas-markers/:
  n-<c>-<k>.png  numbered tree on route colour c (k = 1..8), 56 px → shown at 28 px
  s-<c>.png      route start letter A–F on colour c, 64 px → 32 px
  d-<c>.png      small tree dot on colour c (whole-city view), 28 px → 14 px
  d-dim.png      a tree that is not on the selected route
Colours = the prototype's XROUTE_COL; the navy (#0B1230) ring + cream halo keeps them legible on the black map.
usage: python3 scripts/xmas/build-xmas-markers.py"""
import pathlib
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'chengyinhub-xcx/subpackageJourney/images/xmas-markers'
COLS = ['#7CC8FF', '#FF8FB1', '#B9A2FF', '#7FE3C4']  # a city has at most 4 routes (test-guarded)
NAVY, CREAM = '#0B1230', '#F7F1E3'
FONT = ImageFont.truetype('/System/Library/Fonts/SFNSRounded.ttf', 30)
FONT_BIG = ImageFont.truetype('/System/Library/Fonts/SFNSRounded.ttf', 34)


def disc(size, fill, ring, halo, text=None, font=None):
    s = 4  # supersample
    im = Image.new('RGBA', (size * s, size * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([0, 0, size * s - 1, size * s - 1], fill=halo)
    d.ellipse([ring * s, ring * s, (size - ring) * s - 1, (size - ring) * s - 1], fill=NAVY)
    inner = ring + max(2, ring)
    d.ellipse([inner * s, inner * s, (size - inner) * s - 1, (size - inner) * s - 1], fill=fill)
    im = im.resize((size, size), Image.LANCZOS)
    if text:
        d = ImageDraw.Draw(im)
        d.text((size / 2, size / 2 + 1), text, fill=NAVY, font=font, anchor='mm')
    return im.quantize(colors=48, method=Image.FASTOCTREE, dither=Image.NONE)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob('*.png'):
        f.unlink()
    for c, col in enumerate(COLS):
        for k in range(1, 9):
            disc(56, col, 3, CREAM, str(k), FONT).save(OUT / f'n-{c}-{k}.png', optimize=True)
        disc(64, col, 3, CREAM, 'ABCDEF'[c], FONT_BIG).save(OUT / f's-{c}.png', optimize=True)
        disc(28, col, 2, CREAM).save(OUT / f'd-{c}.png', optimize=True)
    disc(28, '#5A607A', 2, '#9AA0B5').save(OUT / 'd-dim.png', optimize=True)
    print(sum(f.stat().st_size for f in OUT.glob('*.png')), 'bytes in', len(list(OUT.glob('*.png'))), 'files')


main()
