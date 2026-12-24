"""总览图：每套一行，照播放的叠法画（先地面后骰子）。overview.py 图目录 存到哪.jpg"""
import json, sys
from PIL import Image

BG = {'stardust': (6, 7, 14), 'paper': (222, 206, 168), 'survival': (208, 220, 231), 'cyber': (26, 31, 40)}


def draw(out, dst, size=112):
    m = json.load(open(out + '/manifest.json'))
    c, names = m['cell'], sorted(m['sets'], key=lambda s: (list(BG).index(s.split('-')[0]), s))
    cols = [('loop', 0), ('loop', 5), ('land', '17', 7), ('land', '17', -1), ('face', '17'), ('face-ok', '17'), ('face-no', '9'), ('face-ok', '20'), ('face-luck3', '2'), ('face-wait', '0'), ('face-wait', '3'), ('face-wait', '5')]
    img = Image.new('RGB', (size * len(cols), size * len(names)))
    for y, n in enumerate(names):
        s, g, cache = m['sets'][n], m['sets'][n]['ground'], {}

        def cut(f, i, k):
            a = cache.setdefault(f, Image.open(f'{out}/{n}/{f}').convert('RGBA'))
            return a.crop((i % k * c, i // k * c, i % k * c + c, i // k * c + c))
        for x, q in enumerate(cols):
            if q[0] == 'loop':
                f, i, k, gr, al = s['loop']['sheets'][0], q[1], s['loop']['cols'], 'roll', g['loop'][q[1]]
            elif q[0] == 'land':
                l = s['land'][q[1]]
                i = q[2] % l['frames']
                f, k, gr, al = l['sheets'][0], l['cols'], 'roll', g['land'][i]
            else:
                e = s[q[0]][q[1]]
                f, i, k, al = e['sheet'], e['index'], e['cols'], 1
                gr = 'crit' if q == ('face-ok', '20') else 'luck' if 'luck' in q[0] else 'wait' if 'wait' in q[0] else q[0]
            t = Image.new('RGBA', (c, c), BG[n.split('-')[0]] + (255,))
            floor = cut(g['sheet'], g['index'][gr], g['cols'])
            floor.putalpha(floor.getchannel('A').point(lambda v: round(v * al)))
            t.alpha_composite(floor)
            t.alpha_composite(cut(f, i, k))
            img.paste(t.convert('RGB').resize((size, size), Image.LANCZOS), (x * size, y * size))
    for q in range(88, 40, -4):
        img.save(dst, quality=q)
        if __import__('os').path.getsize(dst) <= 295 * 1024:
            break


if __name__ == '__main__':
    draw(sys.argv[1], sys.argv[2])
