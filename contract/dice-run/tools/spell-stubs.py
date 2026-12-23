# 选字题的残笔：每个字露在缺口外面的那几笔。只在换字体时重跑一次：
#   python3 spell-stubs.py ma-shan-zheng.woff2 spell-stubs.txt.gz      要 fontTools、brotli、shapely
# 缺口就是原型那个椭圆，八个偏向里挑露出约三分之一笔画的那个（原型 q.js 的 build）。
# 每行：字 [T]\tx0,y0,x1,y1\tox,oy\t一圈 x y x y …;下一圈…   单位千分之一个字，y 朝下，0 是字的基线。T：全是英文数字的匾，格子高 1.75 倍
import sys, gzip, math
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.validation import make_valid
OFF = [(-.1, .1), (.1, .1), (.08, -.08), (-.08, -.1), (0, .12), (.12, 0), (-.12, 0), (0, -.1)]
A, B = math.sqrt(.152), math.sqrt(.14)
KEEP = .94  # 比缺口小一圈，毛边由手机自己抠


def contours(rec, n=6):
    out, cur = [], []
    for op, a in rec:
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op == 'qCurveTo':
            pts = list(a)
            if pts[-1] is None:
                pts = pts[:-1]; s = ((pts[-1][0] + pts[0][0]) / 2, (pts[-1][1] + pts[0][1]) / 2); cur = [s]; pts.append(s)
            for i in range(len(pts) - 1):
                c, e = pts[i], pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                s = cur[-1]
                for k in range(1, n + 1):
                    t = k / n; cur.append(tuple((1 - t) ** 2 * s[j] + 2 * t * (1 - t) * c[j] + t * t * e[j] for j in (0, 1)))
        elif op == 'curveTo': raise SystemExit('只认 TrueType 轮廓')
        elif op in ('closePath', 'endPath'):
            if len(cur) > 2: out.append([(x, -y) for x, y in cur])
            cur = []
    return out


def area2(p): return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))


def shape(cs):
    if not cs: return None
    sign = 1 if area2(max(cs, key=lambda c: abs(area2(c)))) > 0 else -1
    ink = unary_union([make_valid(Polygon(c)) for c in cs if area2(c) * sign > 0])
    holes = [make_valid(Polygon(c)) for c in cs if area2(c) * sign < 0]
    return ink.difference(unary_union(holes)) if holes else ink


def polys(g):
    if g.geom_type == 'Polygon': return [g] if g.area > 0 else []
    return [q for p in getattr(g, 'geoms', []) for q in polys(p)]


def stub(g, tall):
    x0, y0, x1, y1 = g.bounds; w, h = 1.0, 1.75 if tall else 1.0
    fs = h * .9 / 1000; gw, gh = (x1 - x0) * fs, (y1 - y0) * fs; k = min(1.25, w * .84 / gw, h * .84 / gh) * fs
    best = None
    for o in OFF:
        c = ((x0 + x1) / 2 + o[0] * w / k, (y0 + y1) / 2 + o[1] * h / k)
        def gap(s): return Polygon([(c[0] + math.cos(t * math.pi / 60) * A * w / k * s, c[1] + math.sin(t * math.pi / 60) * B * h / k * s) for t in range(120)])
        e = abs(g.intersection(gap(1)).area / g.area - .66)
        if best is None or e < best[0] - 1e-9: best = (e, o, gap(KEEP))
    return best[1], g.difference(best[2])


def main(font, out):
    t = TTFont(font); assert t['head'].unitsPerEm == 1000
    cmap, gs, rows = t.getBestCmap(), t.getGlyphSet(), []
    for u in sorted(cmap):
        if chr(u).isspace(): continue
        pen = DecomposingRecordingPen(gs); gs[cmap[u]].draw(pen); g = shape(contours(pen.value))
        if g is None or g.is_empty: continue
        for tall in ((False, True) if 0x21 <= u <= 0x7e else (False,)):
            o, left = stub(g, tall); rings = []
            for p in polys(left.simplify(1.5)):
                if p.area < 60: continue
                for r in [p.exterior] + list(p.interiors): rings.append(' '.join('%d %d' % (round(x), round(y)) for x, y in list(r.coords)[:-1]))
            rows.append('%s%s\t%s\t%s\t%s' % (chr(u), 'T' if tall else '', ','.join('%d' % round(v) for v in g.bounds), '%g,%g' % o, ';'.join(rings)))
    with open(out, 'wb') as f, gzip.GzipFile('', 'wb', 9, f, 0) as z: z.write('\n'.join(rows).encode())
    print(len(rows), '行')


if __name__ == '__main__': main(*sys.argv[1:3])
