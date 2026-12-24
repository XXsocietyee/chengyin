分支：dice/m7-u　提交：434afa866026878dbffb8aff8fc3de5aa620773c　PR：#706（进 dice/story-real 47cfa222e）
结论：**改完再合**。功能没发现错，只差两条旧测试变红。

试合并：没有冲突。合并后 `pages/play` 1878.6 KB。

跑过（都是合并以后）：
- `tests/playrun` 全部 361 条 → 4 条没过，和 story-real 一样
- 4 个旧单测 → 多两条没过，见第 1 条
- 引用到这些文件的旧单测加组件自带的测试 511 个文件 4597 条 → 40 条没过；story-real 自己 38 条，多的两条就是第 1 条
- `6-plain-theme.js` 全过；`16-plain-nodes.js`：没开掷骰的主题样子一样，只在正文那一层多挂了两个手指事件，不做事
- 320×568 四套主题截图看过：没有出屏、没有叠住。红印那一行的框在屏内；印本身我的画法没画出来，没看到
没跑：真机、微信开发者工具、和网页的逐帧对照。

### 1. [重要] 合完有两条旧测试变红
- 位置：`chengyinhub-xcx/pages/play/index.wxml` 251 行附近，正文那一层的开头改成了 `class="chfull__stage {{dice.seals ? ...}}" data-pane=... bindtouchstart=...`
- 触发：`tests/unit/audit-f01-owner-1124.test.js`「L01-043 默认 A」和 `tests/unit/audit-play-cin-veil.test.js`「模板:只在入场期间挂一层底色」，两条都按原来的写法 `<view class="chfull__stage" change:fall=...` 找，现在找不到。
- 应该：`class="chfull__stage"` 保持原样；红印的记号和手指事件挂到别的层上，或放到 `style` 后面。改了以后两条要绿，别改松测试。
- 把握：跑出来的。玩家看不出来。

### 记后补
- 骰子关掉以后，`dice` 里会多写一个 `tall: false`（`playrun/story/host.js` 的 `listen`）。看不出来，但和 #682 合在一起时会让它一条测试变红。
