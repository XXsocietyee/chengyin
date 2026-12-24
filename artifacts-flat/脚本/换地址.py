"""把 artifacts-flat/ 里的新图写进 scene.js 的地址表（只换远、中、近三个指纹，故事底那个不动），包里垫底的小图一起换。python 换地址.py <成品目录>"""
import sys, glob, os, re, shutil
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); C = R + '/chengyinhub-xcx/pages/playrun/components/scene-pic'; s = open(C + '/scene.js').read(); i = s.index('  paper: {'); j = s.index('  survival: {'); b = s[i:j]
for p in ('default', 'red', 'yellow', 'blue', 'white'):
    f = [glob.glob(f'{sys.argv[1]}/paper-{p}-{n}-*.webp') for n in ('far', 'mid', 'near')]
    if not all(f): continue
    b = re.sub(rf"({p}: \[')\w+ \w+ \w+ ", lambda m: m[1] + ' '.join(q[0][-13:-5] for q in f) + ' ', b); t = f'{sys.argv[1]}/包-paper-{p}.webp'; o = f'{C}/bag/paper-{p}.webp'
    if os.path.exists(t): print(p, '小图', os.path.getsize(o), '→', os.path.getsize(t)); shutil.copyfile(t, o)
open(C + '/scene.js', 'w').write(s[:i] + b + s[j:])
