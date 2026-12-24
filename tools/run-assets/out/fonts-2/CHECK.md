STATUS: DONE

`cy-hei.woff2`：3851 字，620,808 字节，sha256 `61944e9c4a56466f5aa26082090a7271797265a20637aaadfab43ba53cd4d584`。

## 改过脚本
`heavy.py` 的 `rename()` 加了一个两行的循环。第一次裁出来，CFF 里四个子字体名（FDArray 的 FontName）还叫 `SourceHanSansCN-Heavy-…`，不合「CFF 的名字里没有 Source」；现在改成 `CyHei-Heavy-…`。sha256 和下载地址没动。下面全是改后重裁的成品的数字。

## 逐项
| 项 | 结果 |
|---|---|
| 原字体 sha256 | 和登记的一样，`88c749b0…825c54c` |
| 字数 | 字表去重去空白加 ASCII 32–126 应有 3850；成品 3851 |
| 缺的字 | 0 个，所以没有要到原字体里查的 |
| 多的字 | 1 个：全角空格 U+3000。它在 `extra.txt` 里，按「去空白」算不进应有字数，`heavy.py` 只去换行，所以留着 |
| 「圳淞浔」「国第站共公里」0–9 | 19 个都在，字形不空，都不是缺字方框 |
| 字表里其他字 | 字形为空的只有普通空格 U+0020，没有缺字方框 |
| 文件头 | `wOF2` |
| nameID 1、3、4、6、16 | `CyHei`、`CyHei Heavy`、`CyHei Heavy`、`CyHei-Heavy`、没有 16；都不含 Source |
| CFF 的名字 | fontNames、FullName、FamilyName、四个 FDArray FontName 都不含 Source。CFF 表里只剩版权声明（Notice）那一处 Source |
| nameID 0、13、14 | 都在，和原字体一样。nameID 0 里有 Source，是版权声明原文 |
| 轮廓（RecordingPen） | 抽 20 字「缅物清绩似猛著谤凌冶剿哇狗糙巍湘①舟托乐」，20 个一样；另外 3851 字全比过，不一样的 0 个，字宽不一样的 0 个 |
| 许可文件 | 和 `licenses/SourceHanSans-OFL.txt` 一字不差（`cmp` 也比过） |

## 注意
每次重跑 `heavy.py`，文件里会写进当时的时间（`head.modified`），sha256 会变。实测重跑一次得到 `335dc917…`。登记和上传以这份提交的文件为准，不要重裁。

## 没跑
- 浏览器、小程序、真机上的显示。
- `fonts.py`、`tools/run-assets/test/`、后端和小程序的测试。

## 命令
在 `tools/run-assets/` 里，Python 3.13.18，fonttools 4.69.1，brotli 1.2.1，pillow 13.0.0：
```sh
python3 -m venv /tmp/run-assets && /tmp/run-assets/bin/pip install fonttools==4.69.1 brotli==1.2.1 pillow==13.0.0
/tmp/run-assets/bin/python heavy.py
/tmp/run-assets/bin/python -I check.py .      # check.py 全文在最后，没有单独提交
cmp out/fonts-2/cy-hei-OFL.txt licenses/SourceHanSans-OFL.txt
```

`heavy.py` 的输出：
```
{"name": "CyHei", "file": "fonts-2/cy-hei.woff2", "chars": 3851, "bytes": 620808, "原字体没有的字": ""}
```

`check.py` 的输出：
```
文件头 b'wOF2' 字节 620808 sha256 61944e9c4a56466f5aa26082090a7271797265a20637aaadfab43ba53cd4d584
原字体 sha256 88c749b0a54a0800124ded6544e399302ed224aa49992ea364b88769f825c54c
common-3500 去空白 3500 去重 3500
extra 去空白 70 去重 70
place 去空白 185 去重 185
成品字数 3851 字表应有 3850 字形数 3850
缺 []
多 ['U+3000']
.notdef 笔画指令 21
圳 cid13292 指令 35 好
淞 cid23665 指令 62 好
浔 cid23439 指令 53 好
国 cid13209 指令 42 好
第 cid29813 指令 70 好
站 cid29646 指令 49 好
共 cid10943 指令 38 好
公 cid10934 指令 26 好
里 cid41218 指令 41 好
0 cid00017 指令 12 好
1 cid00018 指令 12 好
2 cid00019 指令 13 好
3 cid00020 指令 18 好
4 cid00021 指令 19 好
5 cid00022 指令 17 好
6 cid00023 指令 17 好
7 cid00024 指令 9 好
8 cid00025 指令 24 好
9 cid00026 指令 17 好
字表里字形为空或等于缺字方框的 ['U+0020']
name 0 (3, 1, 1033) "© 2014-2025 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'." 含 Source
name 1 (3, 1, 1033) 'CyHei' 
name 2 (3, 1, 1033) 'Regular' 
name 3 (3, 1, 1033) 'CyHei Heavy' 
name 4 (3, 1, 1033) 'CyHei Heavy' 
name 5 (3, 1, 1033) 'Version 2.005;addfeatures 5.0.0b21' 
name 6 (3, 1, 1033) 'CyHei-Heavy' 
name 13 (3, 1, 1033) 'This Font Software is licensed under the SIL Open Font License, Version 1.1. This Font Software is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the SIL Open Font License for the specific language, permissions and limitations governing your use of this Font Software.' 
name 14 (3, 1, 1033) 'http://scripts.sil.org/OFL' 
nameID 0 和原字体一样 True
nameID 13 和原字体一样 True
nameID 14 和原字体一样 True
CFF fontNames ['CyHei-Heavy']
CFF ROS ('Adobe', 'Identity', 0)
CFF Notice "Copyright 2014-2025 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'."
CFF FullName 'CyHei Heavy'
CFF FamilyName 'CyHei'
CFF Weight 'Heavy'
CFF FDArray FontName ['CyHei-Heavy-Dingbats', 'CyHei-Heavy-Generic', 'CyHei-Heavy-Ideographs', 'CyHei-Heavy-Proportional']
抽 20 字 缅物清绩似猛著谤凌冶剿哇狗糙巍湘①舟托乐 一样 20 不一样 []
全部 3851 字轮廓不一样的 []
字宽不一样的 []
许可一字不差 True
解压后 CFF 表里含 Source 的字符串 [b"with Reserved Font Name 'Source'.CyHei Heav"]
head.modified 3880937305
```

`check.py`：
```python
import hashlib, random, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen

R = Path(sys.argv[1])
P, SRC = R / 'out/fonts-2/cy-hei.woff2', R / 'cache/SourceHanSansCN-Heavy.otf'
raw = P.read_bytes()
new, old = TTFont(P), TTFont(SRC)
cn, co = new.getBestCmap(), old.getBestCmap()
gn, go = new.getGlyphSet(), old.getGlyphSet()

def rec(gs, name):
    p = RecordingPen(); gs[name].draw(p); return p.value

print('文件头', raw[:4], '字节', len(raw), 'sha256', hashlib.sha256(raw).hexdigest())
print('原字体 sha256', hashlib.sha256(SRC.read_bytes()).hexdigest())
want = {chr(i) for i in range(32, 127)}
for f in ('common-3500', 'extra', 'place'):
    t = [c for c in (R / f'chars/{f}.txt').read_text('utf8') if not c.isspace()]
    print(f, '去空白', len(t), '去重', len(set(t)))
    want |= set(t)
have = set(map(chr, cn))
print('成品字数', len(have), '字表应有', len(want), '字形数', len(new.getGlyphOrder()))
print('缺', [(c, f'U+{ord(c):04X}', '原字体有' if ord(c) in co else '原字体没有') for c in sorted(want - have)])
print('多', [f'U+{ord(c):04X}' for c in sorted(have - want)])
nd = rec(gn, '.notdef')
print('.notdef 笔画指令', len(nd))
for c in '圳淞浔国第站共公里0123456789':
    g = cn.get(ord(c)); v = rec(gn, g) if g else []
    print(c, g, '指令', len(v), '好' if g and g != '.notdef' and v and v != nd else '坏')
print('字表里字形为空或等于缺字方框的', [f'U+{ord(c):04X}' for c in sorted(want & have) if not rec(gn, cn[ord(c)]) or rec(gn, cn[ord(c)]) == nd or cn[ord(c)] == '.notdef'])
for n in new['name'].names:
    print('name', n.nameID, (n.platformID, n.platEncID, n.langID), repr(str(n)), '含 Source' if 'source' in str(n).lower() else '')
for i in (0, 13, 14):
    a, b = new['name'].getDebugName(i), old['name'].getDebugName(i)
    print('nameID', i, '和原字体一样', a is not None and a == b)
cff = new['CFF '].cff; top = cff.topDictIndex[0]
print('CFF fontNames', cff.fontNames)
for k, v in top.rawDict.items():
    if isinstance(v, str) or k == 'ROS': print('CFF', k, repr(v))
print('CFF FDArray FontName', [getattr(d, 'FontName', None) for d in getattr(top, 'FDArray', [])])
pick = random.Random(20261223).sample(sorted(c for c in want & have if ord(c) in co and not c.isspace()), 20)
same = [c for c in pick if rec(gn, cn[ord(c)]) == rec(go, co[ord(c)])]
print('抽 20 字', ''.join(pick), '一样', len(same), '不一样', [c for c in pick if c not in same])
dif = [c for c in have if rec(gn, cn[ord(c)]) != rec(go, co[ord(c)])]
print('全部', len(have), '字轮廓不一样的', dif)
print('字宽不一样的', [c for c in have if new['hmtx'][cn[ord(c)]][0] != old['hmtx'][co[ord(c)]][0]])
print('许可一字不差', (P.parent / 'cy-hei-OFL.txt').read_bytes() == (R / 'licenses/SourceHanSans-OFL.txt').read_bytes())
import re
blob = new.reader['CFF ']
print('解压后 CFF 表里含 Source 的字符串', [blob[max(0, m.start()-25):m.end()+12] for m in re.finditer(rb'Source', blob)])
print('head.modified', new['head'].modified)
```
