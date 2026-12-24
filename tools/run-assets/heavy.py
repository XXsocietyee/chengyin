"""护照的特黑字：思源黑体 Heavy，裁到用得到的字。环境同 README「装」。
  python heavy.py    取原字体（核对 sha256），裁好放进 out/fonts-2/，旁边带许可
护照还没挂上，所以不进 assets-manifest.js：进了清单，每一局开头都会去下。
"""
import hashlib, json, sys, tempfile, urllib.request
from pathlib import Path

from fontTools.ttLib import TTFont

from fonts import CACHE, HERE, OUT, common, cut, describe, extra

BASE = 'https://raw.githubusercontent.com/adobe-fonts/source-han-sans/release/'
SHA = '88c749b0a54a0800124ded6544e399302ed224aa49992ea364b88769f825c54c'
NAME = 'CyHei'
FILE = OUT / 'fonts-2/cy-hei.woff2'


def chars():
    return common() + extra() + [c for c in (HERE / 'chars/place.txt').read_text('utf8') if not c.isspace()]


def rename(src, out):
    """许可保留了 Source 这个名字，裁过的不能再叫它。版权和许可两条留着。"""
    font = TTFont(src)
    for n in list(font['name'].names):
        if n.nameID in (1, 2, 3, 4, 6, 16, 17, 25):
            font['name'].removeNames(n.nameID, n.platformID, n.platEncID, n.langID)
    for i, s in {1: NAME, 2: 'Regular', 3: f'{NAME} Heavy', 4: f'{NAME} Heavy', 6: f'{NAME}-Heavy'}.items():
        font['name'].setName(s, i, 3, 1, 0x409)
    cff = font['CFF '].cff
    cff.fontNames[0] = f'{NAME}-Heavy'
    top = cff.topDictIndex[0]
    top.FullName, top.FamilyName = f'{NAME} Heavy', NAME
    for fd in top.FDArray:  # 子字体也各有名字，一样不能带 Source
        fd.FontName = fd.FontName.replace('SourceHanSansCN', NAME)
    font.flavor = 'woff2'
    font.save(out)


def main():
    src = CACHE / 'SourceHanSansCN-Heavy.otf'
    if not src.exists():
        CACHE.mkdir(exist_ok=True)
        src.write_bytes(urllib.request.urlopen(BASE + 'SubsetOTF/CN/SourceHanSansCN-Heavy.otf', timeout=120).read())
    if hashlib.sha256(src.read_bytes()).hexdigest() != SHA:
        sys.exit(f'{src} 和登记的 sha256 不一样，删掉重取')
    FILE.parent.mkdir(parents=True, exist_ok=True)
    want = chars()
    with tempfile.TemporaryDirectory() as t:
        cut((src, want, f'{t}/a.otf', None))
        rename(f'{t}/a.otf', FILE)
    (FILE.parent / 'cy-hei-OFL.txt').write_bytes((HERE / 'licenses/SourceHanSans-OFL.txt').read_bytes())
    d, have = describe(FILE)
    left = [str(n) for n in TTFont(FILE)['name'].names if n.nameID in (1, 3, 4, 6, 16) and 'Source' in str(n)]
    if left:
        sys.exit(f'保留的名字还在：{left}')
    print(json.dumps({'name': NAME, 'file': 'fonts-2/cy-hei.woff2', **d, '原字体没有的字': ''.join(c for c in want if ord(c) not in have)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
