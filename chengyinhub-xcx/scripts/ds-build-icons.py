#!/usr/bin/env python3
# ds-build-icons.py —— 从 design/icons/coolicons/*.svg 生成 components/cy/icon/icons.wxss
# 方案:CSS mask + data URI(仓库先例:roam 底栏 .ab-ic--route),background-color: currentColor 随主题。
# 图标源:coolicons © Kryston Schwarze,CC BY 4.0；category-* 为项目自绘分类图标,mic(录音)为项目自绘。
import glob, os, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))          # chengyinhub-xcx/
SRC = os.path.join(os.path.dirname(ROOT), 'design', 'icons', 'coolicons')   # 仓库根/design(不进小程序包)
DST = os.path.join(ROOT, 'components', 'cy', 'icon', 'icons.wxss')
# 2026-11-09 V3-30 业主「icon 普遍偏右下角…里面没有居中的感觉」:逐枚渲染量了 alpha 外接框,
# 偏离画布中心 ≥1.5% 的改 viewBox 起点(图形一笔不动,只平移取景),不在使用处补偏移。
# 三角形(play)按质心居中;成对方向箭头(back / chevron-right / slide-arrow)贴边对齐是有意的,不动。
OPTICAL_ORIGIN = {
    'calendar': (0, -1),
    'camera': (0, -0.5),
    'category-food': (-1, 0),
    'category-repair': (0, 0.45),
    'category-travel': (0, -0.5),
    'comment': (0, 1.05),
    'gift': (0, -0.5),
    'gps': (0.45, 0.45),
    'heart-filled': (0, 0.5),
    'heart': (0, 0.5),
    'mtab-customers': (0, 0.5),
    'poi-shop': (1, -0.5),
    'tab-club': (0, 0.5),
    'tab-feed': (0, 0.5),
    'turn-right': (0, 0.75),
}
import re
# 非正方源图在 Skyline 上的正方取景(18×14 → viewBox 0 -2 18 18,去掉固有宽高与 preserveAspectRatio)
SKY_SQUARE = {
    'filter-lines': lambda svg: re.sub(r' id="[^"]*"| style="[^"]*"|\n', '', svg.replace('preserveAspectRatio="none" ', '').replace('width="18" height="14" viewBox="0 0 18 14"', 'viewBox="0 -2 18 18"')),
}
# 包体(2026-12-26):= / : 在 data URI 里本就合法,属性引号改单引号,三者都不必百分号转义;解码出的 SVG 只有引号种类不同
def data_uri(svg):
    return urllib.parse.quote(svg.replace('"', "'"), safe="~()*!.'=/:")
rules, names = [], []
for f in sorted(glob.glob(f'{SRC}/*.svg')):
    sem = os.path.basename(f)[:-4]
    svg = open(f).read()
    if sem in OPTICAL_ORIGIN:
        svg = re.sub(r'viewBox="0 0 ', 'viewBox="%s %s ' % OPTICAL_ORIGIN[sem], svg, count=1)
    uri = data_uri(svg)
    # URI 只存一次进 CSS 变量,基类经 var() 双前缀引用 —— icons.wxss 体积减半
    if sem in SKY_SQUARE:
        # 非正方 + 固有宽高的源图:Skyline 不认 mask-size / mask-repeat,按固有比例纵向平铺成几道横条。
        # Skyline 用补成正方的取景(图形不动,只扩 viewBox);WebView 在 @supports(Skyline 整块丢弃)里还原原图,像素不变
        sq = data_uri(SKY_SQUARE[sem](svg))
        rules.append(f'.cyi--{sem} {{ --cyi-m: url("data:image/svg+xml,{sq}"); }}')
        rules.append(f'@supports (display: block) {{ .cyi--{sem} {{ --cyi-m: url("data:image/svg+xml,{uri}"); }} }}')
    else:
        rules.append(f'.cyi--{sem} {{ --cyi-m: url("data:image/svg+xml,{uri}"); }}')
    names.append(sem)
header = ('/* 自动生成,勿手改 —— python3 scripts/ds-build-icons.py\n'
          f' * 源:design/icons/coolicons/(coolicons © Kryston Schwarze, CC BY 4.0; category-* 与 mic 项目自绘)\n'
          f' * 图标 {len(names)} 枚,名字见下面各 .cyi-- 选择器 */\n')
open(DST, 'w').write(header + '\n'.join(rules) + '\n')
print(f'OK {len(names)} icons -> {DST} ({os.path.getsize(DST)} bytes)')
