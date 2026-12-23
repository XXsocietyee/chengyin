# r3-b 开局、分点、恢复球、反馈：和网页做到一样

分支 `dice/r3-b`，从 `dice/dice-integ` 拉，草稿 PR 目标也是 `dice/dice-integ`。
只写 `components/{run-open,run-points,run-ball,run-feel}/`、`core/haptic.js` 的对照表（代码不改）、`docs/delivery/dice-run/{compare,shots/r3-b,status}/`。骰子、输赢、较量（`run-die`、`run-win`、`run-duel`）有人在改，只引用，不要碰；宠物和地面用底座里真的 `run-ground`、`run-pet`，也不要改。

业主的原话意思：小程序和网页要做到一样，现在差得还多。**这一份的目标就是找出这四个画面和网页的每一处不同，改到没有。**

## 要做的
1. **搭一个真的画面**：真地面、真宠物、真骰子，加这四个组件，在无头浏览器里和网页走同一步、同一时刻截图。上一轮的图里宠物是色块、骰子是圆，这一轮不许再用占位。
2. **先列不同，再改**。一步一步对，每一步都比：位置、大小、颜色、字体字重、行距、圆角、阴影、出场先后、每段多少毫秒、缓动、宠物的姿势和台词、震动、气泡的位置。
   - 开局：两行大字逐字出现和退下；赢了把线索纸条推过来（几步、停在哪、舍不得那一下）；纸条到手、「收进背包」；收进背包时往下掉、接上格子；没过时把纸条收回去；「我分你 N 点」光点飞过来、数字一点点涨。
   - 分点：三个数字、一排格子、两个把手、示范、拖动时的手感和震动、「出发」按钮；数字和图标的样子。
   - 恢复球：四套主题各自的球、心和闪电、填充的样子、拖尾、撞墙、撞满那一下、最后数字恢复、气泡、按住来回晃、摇一摇。
   - 反馈：掉一颗心、剩最后一颗、得一颗星、心回来、二十道光；四套主题各自的样子。这几种放在真题面上看，题面用 `components/q-choice`。
   - 每一步都要连续截图（每 80～120 毫秒一张），和网页同样连着截的并排，不能只比一张静止的。
3. **改到看不出不同**，改不掉的写清原因和差多少，放在状态文件最前面。不要自己决定「差不多就行」。
4. 对照表补齐（`scripts/dice-check` 第 15 条里这四个和震动都要过）：开局缺 open.js 13；恢复球缺 ball.js 30、31、40、42；震动还没有对照表。按现在的原型重新核一遍行号。
5. 合并组要求补的：`run-open` 有 `setData` 传变量的改成明写字段；`run-ball`、`run-feel` 的位移动画在减少动态效果时要停（查 wxss 里有没有 `.xx--still` 或减弱规则）；`run-open/index.wxss` 写死的颜色改成皮肤变量，真要写死的行尾加 `/* ds-ok: 原因 */`。查法：`node chengyinhub-xcx/scripts/setdata-dead-field-lint.js`、`node chengyinhub-xcx/tests/lint/ui-integrity.js --warn-as-error`、`node --test chengyinhub-xcx/tests/unit/reduced-motion-coverage-contract.test.js`。底座本来就红、不是这四个目录的，写进报告，不要去改。
6. **默认跑在故事页（Skyline）里**，普通页面（WebView）只是退路：四个组件的 wxml、wxss、手势逐项对照微信官方 Skyline 支持文档，不支持的写法换掉，两边都要能用。云端测不了 Skyline，查了什么、没验什么分开写。
7. 「球 6 秒没撞到就往最近的空格偏」、体力是黄色、切后台能停住、断网分好的不丢，这些都不许改没。

## 交什么
- 并排图：左边网页、右边小程序，四套主题都有；连续截图每段一张；五个宠物各一张；宽 320、390、430 各一张。每张不超过 200 KB，放 `docs/delivery/dice-run/shots/r3-b/`，文件名写清是哪一步。
- 一张表：每一处不同、改没改掉、证据是哪张图。
- 截图你自己逐张看，看出不同先改再交。
- 做成一块推一次。
- 不许自己建定时任务或「复查 PR」的任务，做完就停。

## 合并组整套检查查出来的，这一轮改掉
- 减少动态时还会动的：`run-ball` 的 `.rb--sa`、`.rb--sb`，`run-feel` 的 `.rf__row--hp/luck/sta`、`.rf__i--beat`、`.rf__i--pop`，`run-open` 的 `.ro__tr`。在 wxss 里给每条写 `.xx--still .那个类 { animation: none }`（只在 wxml 里不加类，检查器看不见，也要补）。
- 能点但没登记按压反馈的：`run-open`、`run-points`。按钮加 `hover-class`，整屏手势层写条件式 `hover-class`。
- 写死的曲线：`run-open/index.wxss` 第 7 行，换成 `style/tokens.wxss` 里的 `--cy-ease-*` 变量；换完动作要和网页一样，找不到一样的曲线就写清差多少。
- 自查：`node --test chengyinhub-xcx/tests/unit/reduced-motion-coverage-contract.test.js chengyinhub-xcx/tests/unit/press-feedback-coverage-contract.test.js chengyinhub-xcx/tests/unit/motion-property-ratchet.test.js`。

## 两端说好一起改的（网页的小毛病，不照抄）
- 纸本主题贴纸翻过来的背面，网页写死 `#a8322a`，绿星、黄闪电翻面也是红的。改成「本色加 34% 黑」（心是这样算出来的话和原来几乎同色），App 已经这样改。
