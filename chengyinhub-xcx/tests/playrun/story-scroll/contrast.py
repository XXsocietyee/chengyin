# 故事底上字的对比。底图按 390×844 贴好，正文那一片（顶栏以下、宠物以上，左右各 24 以内）切成 12×12 的格子，取最差的一格。
# 用法：python3 contrast.py <20 张底图的目录，套-色.webp>。压的那一层取自 scene.js，字色取自 look-colors.js。末世·白的底还没换，不在里面。
import json, os, subprocess, sys
import numpy as np
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')
JS = """const c=require('./pages/play/utils/look-colors.js'),S=require('./pages/playrun/components/scene-pic/scene.js'),o=[];
for(const l of Object.keys(S.SETS))for(const p of Object.keys(S.SETS[l].pals))if(S.hasStory(l,p))o.push([l,p,c.colorsFor({style:l.toUpperCase(),palette:p.toUpperCase(),dice:true}).ink,S.shadeOf(l,p)]);console.log(JSON.stringify(o))"""
rows = json.loads(subprocess.check_output(['node', '-e', JS], cwd=R))
f = lambda v: np.where(v <= .03928, v / 12.92, ((v + .055) / 1.055) ** 2.4)
L = lambda a: (f(np.asarray(a) / 255.) * [.2126, .7152, .0722]).sum(-1)
def cr(a, b): a, b = L(a), L(b); return float(((np.maximum(a, b) + .05) / (np.minimum(a, b) + .05)).min())
print('| 外观 | 压的那层 | 正文 原来 → 现在 | 站名、按钮 原来 → 现在 | 已完成 原来 → 现在 |\n|---|---|---|---|---|')
bad = 0
for l, p, ink, s in rows:
    z = 3.0357; i = Image.open(f'{sys.argv[1]}/{l}-{p}.webp').convert('RGB').resize((round(1400 / z), round(3100 / z)), Image.LANCZOS); x = round((1400 / z - 390) / 2)
    a = np.asarray(i, float)[10:854, x:x + 390][150:700, 24:366]; h, w = a.shape[0] // 12 * 12, a.shape[1] // 12 * 12; b = a[:h, :w].reshape(h // 12, 12, w // 12, 12, 3).mean((1, 3)).reshape(-1, 3)
    q = b * (1 - s[3]) + np.array(s[:3]) * s[3] if s else b; c = np.array([int(ink[k:k + 2], 16) for k in (1, 3, 5)], float); al = 1 if l == 'paper' else .86
    on = lambda bg, o: cr(o * c + (1 - o) * bg, bg); v = [on(q, al), on(q, 1), on(q, al)]; bad += min(v) < 7
    print(f"| {l} {p} | {'rgba(' + ','.join(map(str, s)) + ')' if s else '不用'} | {on(b, al):.2f} → {v[0]:.2f} | {on(b, 1):.2f} → {v[1]:.2f} | {on(b, .5):.2f} → {v[2]:.2f} |")
sys.exit(1 if bad else 0)
