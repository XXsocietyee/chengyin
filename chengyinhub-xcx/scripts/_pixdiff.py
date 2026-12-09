#!/usr/bin/env python3
# 原型对齐 2(2026-12-07,dev-only,不进包):HTML 原型截图 vs 微信开发者工具截图的像素差。
#
# 用法:
#   python _pixdiff.py PROTO.png MP.png [--proto-box x,y,w,h] [--mp-box x,y,w,h] [--tol 32] [--out heat.png]
#     [--ignore-top 0] [--ignore-bottom 0]
#   · 原型:Orca 标签页 viewport 1200×960 时手机框 #ph 正好在 (248,58,390,844),不给 --proto-box 就按
#     图宽 18%–50.5% 自动裁(旧 999×702 截图);DevTools 截图默认整张即手机屏。
#   · 两边都缩放到 390×844,逐像素取 RGB 最大通道差 > tol 记为不同;文字抗锯齿忽略:先各自 3×3 模糊再比,
#     并把只在单个孤立像素上的差去掉(开运算)。
#   · 输出:一行 JSON {diff: 百分比, ...};--out 给热力图(左原型 / 中小程序 / 右红色差异)。
#   · --ignore-top/--ignore-bottom:状态栏 / 胶囊(两边是系统绘制)不计,单位为 390 宽下的 px。
import argparse
import json
import sys

from PIL import Image, ImageChops, ImageFilter

W, H = 390, 844


def box(s):
    return tuple(float(v) for v in s.split(',')) if s else None


def load(path, b, auto_proto):
    im = Image.open(path).convert('RGB')
    if b:
        x, y, w, h = b
        im = im.crop((int(x), int(y), int(x + w), int(y + h)))
    elif auto_proto:
        iw, ih = im.size
        if (iw, ih) == (1200, 960):
            im = im.crop((248, 58, 638, 902))
        else:
            x0, x1 = int(iw * .18), int(iw * .505)
            im = im.crop((x0, 0, x1, ih))
    return im.resize((W, H), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('proto')
    ap.add_argument('mp')
    ap.add_argument('--proto-box')
    ap.add_argument('--mp-box')
    ap.add_argument('--tol', type=int, default=32)
    ap.add_argument('--out')
    ap.add_argument('--ignore-top', type=int, default=0)
    ap.add_argument('--ignore-bottom', type=int, default=0)
    a = ap.parse_args()
    p = load(a.proto, box(a.proto_box), True)
    m = load(a.mp, box(a.mp_box), False)
    pb, mb = p.filter(ImageFilter.BoxBlur(1)), m.filter(ImageFilter.BoxBlur(1))
    d = ImageChops.difference(pb, mb)
    r, g, b = d.split()
    mx = ImageChops.lighter(ImageChops.lighter(r, g), b)
    mask = mx.point(lambda v: 255 if v > a.tol else 0)
    # 去掉孤立点(文字抗锯齿 / 半像素错位):最小值滤波再最大值滤波
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    y0, y1 = a.ignore_top, H - a.ignore_bottom
    roi = mask.crop((0, y0, W, y1))
    hist = roi.histogram()
    n = roi.size[0] * roi.size[1]
    bad = n - hist[0]
    pct = round(bad * 100.0 / max(1, n), 2)
    if a.out:
        red = Image.new('RGB', (W, H), (255, 40, 40))
        heat = Image.composite(red, m.point(lambda v: v // 3), mask)
        sheet = Image.new('RGB', (W * 3, H))
        sheet.paste(p, (0, 0))
        sheet.paste(m, (W, 0))
        sheet.paste(heat, (W * 2, 0))
        sheet.save(a.out)
    print(json.dumps({'diff': pct, 'tol': a.tol, 'proto': a.proto, 'mp': a.mp}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
