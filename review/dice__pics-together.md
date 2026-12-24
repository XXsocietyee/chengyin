四个合在一起：dice/guard a25ca6921、dice/pics-a 0e190587a、dice/pics-b b38c319fd、dice/m5-0-r3 8058c0fe3，合进 dice/questions-integ 9d59661ab
结论：前三个可以一起合；m5-0-r3 改了名再合。合在一起没有多出来的毛病

冲突：`q-shell/index.js`（`_fresh`，要改名）、`src.gen.js`（重新生成）、`cmp-image/six.js`（测试工具）。

| 脚本 | 多少种 | 不对 |
|---|---|---|
| `hurry.js` 错了马上改 | 6708 | 0 |
| `swap.js` 连点不同的题 | 168 | 0，最多两块画布；开关 40 次内存稳住，不剩定时器 |
| `again.js` 重新来过 | 48 | 0 |
| `petwait.js` 宠物不来、不回话、被打断 | 648 | 0 |
| `hands-more.js` 来电、切后台、左边滑进来、左边搭一根 | 48 | 0 |

`sortback.js`：分类整份交错、结果没回来就返回再进，还是多错一次。这是 `questions-integ` 上次那条 A，目标分支自己的，还没改。

## 旧测试
`tests/playrun` 67 份 → 63 份过。红的：
- `feel/kinds`、`m7-e/story-die`、`story-page/page`：目标分支自己也红，同样那几条
- `guard/hands`：多出来的，只是测试按的位置，见 `dice__guard.md`
- `m5-2/wiring`：目标分支红，合好以后绿了

门禁：组件选择器、未定义 token、作用域、条件链都过；`setdata-dead-field`、`a11y-tappable-name` 目标分支自己就红，一条没多。
没跑：真机、开发者工具、`ci/xcx-check.sh` 整套。
