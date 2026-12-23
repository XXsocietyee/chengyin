"""切字体。用法见 README。
  python fonts.py            取原字体、切好、放进 out/
  python fonts.py --check    out/ 里的文件和 assets-manifest.js 的 fonts 对得上
  python fonts.py --compare  整包和分段两种切法的体积
"""
import argparse, hashlib, json, subprocess, sys, tempfile, urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
OUT, CACHE = HERE / 'out', HERE / 'cache'
MANIFEST = HERE.parents[1] / 'chengyinhub-xcx/pages/playrun/skins/assets-manifest.js'
FONTS = {
    'CyMaShan': {
        'url': 'https://raw.githubusercontent.com/google/fonts/main/ofl/mashanzheng/MaShanZheng-Regular.ttf',
        'sha256': '6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb',
        'file': 'fonts-1/ma-shan-zheng.woff2',
    },
    'CyWenKai': {
        'url': 'https://github.com/lxgw/LxgwWenKai/releases/download/v1.522/LXGWWenKai-Regular.ttf',
        'sha256': '39ad71264b588165b469e35e6afb162a378dacd1f95348160240ba9038ac3009',
        'file': 'fonts-1/lxgw-wenkai.woff2',
    },
}
SEG = 500
# 试算分段用的话：样例主题的正文，和玩家可能自己写的
STORY = '今晚是失物招领处的最后一夜。明早八点，搬东西的车就到。你只要做一件事：天亮以前，把架子上的东西送走。阿蓬说它也能帮忙。它挑了最轻的那把伞。'
SAID = ['等她来拿', '外婆，我考上大学了，你种的石榴今年结果了', '对不起，那天我不该挂你电话', '下雨天记得带伞，别老淋着', '谢谢你陪我走到这里', '愿你平安喜乐，岁岁年年']


def common():
    return [c for c in (HERE / 'chars/common-3500.txt').read_text('utf8') if not c.isspace()]


def extra():
    return [chr(i) for i in range(32, 127)] + [c for c in (HERE / 'chars/extra.txt').read_text('utf8') if c != '\n']


def source(name):
    f = FONTS[name]
    p = CACHE / f['url'].rsplit('/', 1)[1]
    if not p.exists():
        CACHE.mkdir(exist_ok=True)
        p.write_bytes(urllib.request.urlopen(f['url'], timeout=120).read())
    if hashlib.sha256(p.read_bytes()).hexdigest() != f['sha256']:
        sys.exit(f'{p} 和登记的 sha256 不一样，删掉重取')
    return p


def cut(job):
    src, chars, out, flavor = job
    o = subset.Options()
    o.flavor, o.hinting, o.layout_features, o.notdef_outline = flavor, False, [], True
    o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # 版权和许可跟着文件走
    font = subset.load_font(str(src), o)
    s = subset.Subsetter(o)
    s.populate(unicodes=[ord(c) for c in chars])
    s.subset(font)
    subset.save_font(font, str(out), o)
    return Path(out).stat().st_size


def describe(path):
    cmap = TTFont(path).getBestCmap()
    return {'chars': len(cmap), 'bytes': path.stat().st_size}, set(cmap)


def build():
    chars = common() + extra()
    jobs = []
    for name, f in FONTS.items():
        out = OUT / f['file']
        out.parent.mkdir(parents=True, exist_ok=True)
        jobs.append((source(name), chars, out, 'woff2'))
    with ProcessPoolExecutor(2) as ex:
        list(ex.map(cut, jobs))
    for name, f in FONTS.items():
        d, have = describe(OUT / f['file'])
        lost = ''.join(c for c in chars if ord(c) not in have)
        print(json.dumps({'name': name, 'file': f['file'], **d, '原字体没有的字': lost}, ensure_ascii=False))


def check():
    js = 'process.stdout.write(JSON.stringify(require(process.argv[1]).fonts || []))'
    listed = json.loads(subprocess.check_output(['node', '-e', js, str(MANIFEST)]))
    bad = []
    if [x['name'] for x in listed] != list(FONTS):
        bad.append('清单里的字体名字不对')
    want = {ord(c) for c in common() + extra()}
    for x in listed:
        have = set()
        for part in x['files']:
            p = OUT / part['file']
            if not p.exists():
                bad.append(f'{p} 不在，先跑 python fonts.py')
                continue
            d, cmap = describe(p)
            have |= cmap
            if d != {k: part[k] for k in d}:
                bad.append(f"{part['file']} 清单写 {part['chars']} 字 {part['bytes']} 字节，实际 {d['chars']} 字 {d['bytes']} 字节")
        if have and x['name'] in FONTS:
            lost = (want & set(TTFont(source(x['name'])).getBestCmap())) - have
            if lost:
                bad.append(f"{x['name']} 漏切 {''.join(map(chr, sorted(lost)))}")
    print('\n'.join(bad) if bad else '字体对得上')
    return not bad


def compare():
    base, com = extra(), common()
    segs = [com[i:i + SEG] for i in range(0, len(com), SEG)]
    where = {c: i for i, s in enumerate(segs) for c in s}
    with tempfile.TemporaryDirectory() as t, ProcessPoolExecutor(4) as ex:
        for name in FONTS:
            src = source(name)
            jobs = [(src, com + base, f'{t}/{name}{fl}', fl) for fl in ('woff2', 'woff')]
            jobs += [(src, s + (base if i == 0 else []), f'{t}/{name}{i}', 'woff2') for i, s in enumerate(segs)]
            whole, woff, *parts = ex.map(cut, jobs)
            print(f'{name} 整包 woff2 {whole}，woff {woff}；分 {len(parts)} 段共 {sum(parts)}：{parts}')
            for text in [STORY, *SAID, STORY + ''.join(SAID)]:
                hit = sorted({where[c] for c in text if c in where} | {0})
                print(f'  {len(hit)} 段 {sum(parts[i] for i in hit)} 字节  {text[:24]}')


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('--check', action='store_true')
    a.add_argument('--compare', action='store_true')
    a = a.parse_args()
    if a.check:
        sys.exit(0 if check() else 1)
    compare() if a.compare else build()
