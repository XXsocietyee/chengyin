# q-sharp：七种题的画和字按屏幕真实的倍数画，停住的答案用系统的字
业主真机上提的，必做：3 倍屏的手机上，题里的字和画发糊。反应和流畅排在前面，两样冲突时先保流畅。
先读 规矩.md 和 story-手机共同.md。从 origin/dice/q-last 的头（956e1a98）切 dice/q-sharp，并进 origin/dice/sharp。只往 dice/q-sharp 推。
dice/q-still（停住不许晃）、dice/q-face（毛笔字、排版）、dice/q-small（提示、刮板）、dice/q-stuck（分类的裂口）、dice/q-quick（按下就有反应）同时在改这七种题，不等它们、也不并它们，冲突由「并-丙」那一支解。所以只改和倍数、盖字有关的那几行，不顺手整理、不挪函数、不改名；PR 里写一张表：动了哪个文件的哪个函数，合的时候这一处该听谁的。

统一的倍数在 dice/sharp：utils/canvas-scale.js，掷骰分包里从 pages/playrun/core/canvas.js 取。
- stillScale(宽, 高)：停住的画面、图片、写进贴图里的字。moveScale(宽, 高)：在动的画布。
- pace(降了叫谁)：在动的画布每画一格叫 frame(毫秒)，停下叫 rest()；降了就按 moveScale 重设大小再画一格。

## 一、倍数
- 写死 2 倍上限的换掉：q-choice/index.js、q-image/index.js、q-match/index.js、q-story/index.js、q-sorting/draw.js（它自己另写的 1365 一起删）。换好从 tests/playrun/sharp/left.json 里划掉。
- 检查认不出、但一样是 2 倍的：q-spell/draw.js、q-order/layout.js、q-choice/engine/draw.js、q-match/engine/type.js、q-sorting/layout.js 里的 `D = 2`；q-kit/entry.js、q-kit/pack.js、q-order/draw.js、q-table/index.js 里没给时按 2。
- 这个 D 同时管两件事：贴图多大，和着色器里纸边、笔画、裂缝的长度单位。拆成两个：单位留 2 不动，贴图用 stillScale。直接把 2 改成 3，纸边和笔画全会变样（q-kit/mat.js 里也写着粗细按 2 倍）。
- 画布在动用 moveScale 加 pace。停稳以后按 stillScale 重画一格再停帧；换的那一格位置、粗细、颜色不许跳。
- 选图的图片：原图够不够 3 倍查一遍，不够的列出来，不放大充数。
- 每张贴图、每块画布多大、一共占多少显存，改前改后写出来。整屏的画布和贴图合计不超过改前的 2.5 倍，超过就只给有字的那几张加倍。

## 二、停住的答案用系统的字
选项、名字、词停稳以后，由普通文字盖上去，画布里同一处不再画字；手一碰就换回画布。q-dot 和 q-choice 已经有这种做法，照它们的。
- 选择两种、选字的字块、排序的名字、连线的词、分类的类名和每样东西、剧情的选项：停稳就盖。
- 选字匾上的字、排序右边的大字：只在答对站定以后盖。写到一半的剧情留在画布。
- 同字、同大小、同位置、同颜色，换的那一下看不出来：把换之前和换之后两格叠着比，字的边差不超过半个像素。
- 末世磨损的字、城市发光的字，系统的字做不出原样：盖上去和画布比，差得出来就留在画布走 stillScale，写明是哪几处。
- 读屏已经有的文字不重复念。

## 证明
- 屏幕倍数设成 3，四套外观 × 七种题，停住的那一格，同一处切 600×460 真实像素：改前、改后、旁边放系统写的同一个字。逐张看过，放 docs/dice-audit/q-sharp/，不超过 4 MB。
- 倍数设成 2 再跑一遍，和改前逐像素比，形状和粗细不许变。
- 处理器降到四分之一速度，每种题拖一遍，最长一格多少毫秒，改前改后。写明是浏览器量的，真机由 phone 组量。
- 测试：单位和贴图倍数分开（倍数从 2 换到 3，着色器收到的单位不变）；降档以后画面还在原处；盖字以后画布里不再有同一个字。
- 跑 tests/playrun 整套、相关 tests/unit、ci/xcx-check.sh。包变大多少写出来。开草稿 PR 到 feat/dice-run，不派整套 20 片（看 规矩.md 最后一条）。
