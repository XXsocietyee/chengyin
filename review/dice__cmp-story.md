分支：dice/cmp-story　提交：eccd19171709d12a168769b75bbb94bd163fc7e4　PR：#624（已全部在 `dice/questions-integ` 里）
结论：可以合
跑过：`m5-6/story.test.js`、`m5-0/shell.test.js`、`m5/contract.test.js` → 全过（在 integ 5334b3605 上）；画布拿不到的脚本 → 换成普通文字，两个选项都在
没跑：对照图没重拍；真机、微信开发者工具

没有发现会卡住或出错的行为。走过的路：一段接一段、走到结局、没交上退回最后一个字、以为没交上其实到了、换主题重开、WebGL 和二维都拿不到、字多到放不下。每条都到得了「演完」。

### 1. [一般] 最后一次选择后面那段结语没进 `said`（记后补）
- 位置：`q-story/index.js` 的 `end()` 读 `receipt.text`；`q-shell/machine.js` 的 `mark()` 没把结局那段放进回执
- 触发：剧情走到底。`said` 里最后一句的 `after` 总是空的。现在故事页没用 `said`，只用 `done.text`，玩家看不出来。
- 证据：走到结局后给组件的 `receipt.text=""`
- 把握：跑出来的

### 2. [一般] 减弱动态时没有任何示范（记后补）
- 位置：`q-story/engine/model.js` 的 `demo()`；`q-choice/engine/model.js` 的 `demo()`、`q-dot/engine/model.js` 的 `demo()` 一样，都是减弱动态就不做
- 应该：RULES 8.3 要给一个不动的样子。选字是这么做的（手指停在该去的地方）。
- 把握：读代码追到的

### 说法核对
- 「成品图整屏宽」「纸本按 400 画」「按钟走不按帧累加」：代码里都是，对。
- 「提示一动笔就收走」：`write()` 里 `lay('')`，对。
