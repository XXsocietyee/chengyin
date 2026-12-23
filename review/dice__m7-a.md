分支：dice/m7-a　提交：a7570ddef5fda0f253112870a529b454ef8e248e　PR：#560
结论：**不用再合**（内容已经在 `feat/dice-run` 里，那边还更新；直接合会冲突，合错了会退回旧写法）

跑过：`tests/playrun/m7-a/story-pic.test.js` 24 条 → 全过；`feat/dice-run` 上同名测试也全过。没跑：shots.js、真机、Skyline。

产品代码只剩 draw.js 不一样：这里盖层的底色先跟页面的 `--lk-bg`，`feat/dice-run` 改成只用 skins 的颜色。合并时 draw.js 和两个测试文件冲突，留 `feat/dice-run` 那份。

看过：揭开的进度、揭满后拆盖层、图加载失败、没接滚动位置时直接露出来、减弱动态、离开时断开监听。没有发现会出错的行为。

### 待核实
- 纸本主题的蓝色配色，skins 的底色和页面不同（draw.js 旧注释里写的）。`feat/dice-run` 改成只用 skins 以后，揭开前盖层会不会和页面有色差，要看一眼画面。
