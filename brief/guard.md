# guard：题开着的时候，手机自己的手势不捣乱；选图坏掉的墨迹散快一点

分支 `dice/guard`，草稿 PR 标题前加 `[guard]`。先读 `brief/00-共同.md`。基线是最新的 `origin/dice/questions-integ`。

## 1. 题开着的时候
十个题组件（`pages/playrun/components/q-*`，不含 q-kit）和外壳 `q-shell` 都查，小程序的 webview 和 Skyline 两种渲染都算。
1. **长按不弹菜单**：图片、文字、画布长按都不出「保存图片」「复制」、不选中文字。`<image>` 不许有 `show-menu-by-longpress`，`<text>` 不许有 `user-select`、`selectable`。长按期间题照常在手里。
2. **双指不缩放、不串手**：第二根手指落下，正在拖的那一下按「被打断」收回原位，不算交；松掉一根再点还能玩。`q-kit/touch.js` 的 `edge()` 是公用入口，能在那里做就只在那里做一次。
3. **下拉不露底**：手在题里上下拖，故事页不跟着滚、不回弹、不露出底下。外壳根上已有 `catchtouchmove="noop"`，查 Skyline 里还作数不作数，题面太长要滚的那一块（`is-roll`）和回复那一块照样能滚。
4. **宠物不接手势**：它盖在题上的地方，手穿过去；只有答错以后气泡能点、题答完能点它的时候才接。
5. 每一条写测试，放 `tests/playrun/guard/`，用假触点走一遍，先证明旧代码会错（本来就对的写明「本来就对」）。

## 2. 选图答错以后
圈坏掉的墨迹比网页散得慢：放手后 2600 毫秒网页已经干净，小程序第二张上还有。网页在分支 `proto/dice-run` 的 `proto/kinds/image/kind.js`。找到哪个数不一样，改成网页的；放手后 600、1200、1800、2200、2600 毫秒各取一格并排，四套主题，图放 `tests/playrun/guard/shots/`，每张不超过 400 KB。

## 规矩
画面、文字、时刻和网页一样的地方不许变。改了 q-shell 或题组件的 wxml、wxss、js 以后跑 `node tests/playrun/m5-0/gen.js`。动到的题测试全过。真机没试就写没试。第 1 条做完推第一版。
