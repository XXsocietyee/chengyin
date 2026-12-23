# 排序开场那一截大字要用的字形轮廓（合同第 9 节 sort.first）。只在换字体时重跑一次：
#   python3 word-outlines.py kai=LXGWWenKai-Regular.ttf song=NotoSerifSC-Black.otf line=NotoSansSC-Thin.otf out/     要 fontTools、shapely
# 三种字体都是 SIL OFL 1.1（霞鹜文楷、思源宋体、思源黑体）。收 GB2312 的汉字和英文、数字、标点。
# 每行：字\tx0,y0,x1,y1,字宽\t一圈 x y x y …;下一圈…   单位千分之一个字，y 朝下，0 是字的基线，洞反着绕
import sys, os, gzip, multiprocessing
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from shapely.validation import make_valid


def contours(rec, k, n=4):
    out, cur = [], []
    mixed = lambda ps, t: tuple(sum(b * p[j] for b, p in zip(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3) if len(ps) == 4 else ((1 - t) ** 2, 2 * t * (1 - t), t * t), ps)) for j in (0, 1))
    for op, a in rec:
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op == 'curveTo': s = cur[-1]; cur += [mixed((s,) + tuple(a), i / n) for i in range(1, n + 1)]
        elif op == 'qCurveTo':
            pts = list(a)
            if pts[-1] is None:
                pts = pts[:-1]; s = ((pts[-1][0] + pts[0][0]) / 2, (pts[-1][1] + pts[0][1]) / 2); cur = [s]; pts.append(s)
            for i in range(len(pts) - 1):
                c, e = pts[i], pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                s = cur[-1]; cur += [mixed((s, c, e), j / n) for j in range(1, n + 1)]
        elif op in ('closePath', 'endPath'):
            if len(cur) > 2: out.append([(x * k, -y * k) for x, y in cur])
            cur = []
    return out


def area2(p): return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))


def shape(cs):
    if not cs: return None
    cs = sorted(cs, key=lambda c: -abs(area2(c))); sign = 1 if area2(cs[0]) > 0 else -1; out = Polygon()
    for c in cs: out = out.union(make_valid(Polygon(c))) if area2(c) * sign > 0 else out.difference(make_valid(Polygon(c)))   # 从大到小：框里的字（回、国）不能跟着洞一起挖掉
    return out


def polys(g):
    if g.geom_type == 'Polygon': return [g] if g.area > 0 else []
    return [q for p in getattr(g, 'geoms', []) for q in polys(p)]


def chars():
    han = [bytes((h, l)).decode('gb2312', 'ignore') for h in range(0xb0, 0xf8) for l in range(0xa1, 0xff)]
    return sorted(set([chr(c) for c in range(0x21, 0x7f)] + ['’', '·'] + [c for c in han if c]))


def part(job):
    font, some = job
    t = TTFont(font); k = 1000 / t['head'].unitsPerEm; cmap, gs, rows = t.getBestCmap(), t.getGlyphSet(), []
    for ch in some:
        g = cmap.get(ord(ch))
        if not g: continue
        pen = DecomposingRecordingPen(gs); gs[g].draw(pen); s = shape(contours(pen.value, k))
        if s is None or s.is_empty: continue
        rings = []
        for p in polys(s.simplify(5)):
            if p.area < 60: continue
            p = orient(p, 1)
            for r in [p.exterior] + list(p.interiors): rings.append(' '.join('%d %d' % (round(x), round(y)) for x, y in list(r.coords)[:-1]))
        rows.append('%s\t%s,%d\t%s' % (ch, ','.join('%d' % round(v) for v in s.bounds), round(gs[g].width * k), ';'.join(rings)))
    return rows


if __name__ == '__main__':
    all, out = chars(), sys.argv[-1]
    with multiprocessing.Pool() as pool:
        for name, font in (a.split('=') for a in sys.argv[1:-1]):
            rows = sum(pool.map(part, [(font, all[i:i + 200]) for i in range(0, len(all), 200)], 1), [])
            path = os.path.join(out, 'word-%s.txt.gz' % name)
            with open(path, 'wb') as f, gzip.GzipFile('', 'wb', 9, f, 0) as z: z.write('\n'.join(rows).encode())
            print(name, len(rows), '行', os.path.getsize(path) // 1024, 'KB', flush=True)
