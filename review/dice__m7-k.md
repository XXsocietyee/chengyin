分支：dice/m7-k　提交：cf082593e636e92b80feeb528da2029bfe205c5e　PR：#682（进 dice/story-real 47cfa222e）
结论：**改完再合**。功能都对，只差两件：和 `dice/story-real` 有一处冲突，合完有一条测试是红的。

试合并：`pages/play/index.wxml` 171 行附近冲突（`.chfull` 那一个标签），别的文件自动合上。
验的是合好的那一份：类名和 `style="{{playKit.quiz ? ...}}"` 取 story-real 的，再补上这条分支的 `bindtouchstart / bindtouchend`。照抄这条分支的那一行会把 story-real 的改动退回去（`playKit.quiz` 时故事整页又会被盖住）。

跑过（都是合并以后）：
- `tests/playrun/m7-k/*` → 28 过，0 没过
- `tests/playrun/m7-*`、`story-page` → 278 条，3 没过；story-real 自己 2 没过（骰子示范的两条），多出来的一条见第 1 条
- 名字里引用了 `play/index.wxml`、`index.wxss`、`dice-*` 的旧单测 272 个文件 2519 条 → 8 没过，story-real 上也是同样 8 条
- `review/scripts/6-plain-theme.js`，没开掷骰的主题和 story-real 逐条比 → 全过：请求 26 条一样，初始字段不多不少，走完八站到通关每一步一样，分包一次都不取
- `review/scripts/8-back-pet.js`（这次新写的，和 #693 合在一起跑）→ 宠物这几条全过
没跑：真机、微信开发者工具、街景取色。

### 1. [重要] 合完有一条测试变红
- 位置：chengyinhub-xcx/tests/playrun/m7-i/page.test.js「没开掷骰的主题……不取分包」的最后一句；chengyinhub-xcx/pages/play/utils/dice-run.js:54（`Promise.all([... 四个 require.async])`）
- 触发：开了掷骰的那一局，测试规定只向分包取一次，这里取了五次（入口一次，宠物、句子、地的颜色、图的地址各一次）。
- 应该：四样从 `pages/playrun/entry.js` 一起带出来，变回一次；不要去改测试的数。
- 把握：跑出来的。没开掷骰的主题不受影响，一次都不取。

### 2. [重要] 合并冲突
见上面「试合并」。请在最新的 story-real 上重合一次。

### 逐条要求
| 查什么 | 结果 |
|---|---|
| 没开掷骰的主题不变、不取分包 | 对，跑出来的 |
| 进出宠物模式后停在原来那一行 | 对。进出一次，和滚动位置、正文段落有关的字段一个都没写过 |
| 收起 → 宠物模式 → 回来 | 还收着 |
| 睡着 → 宠物模式 → 回来 | 是醒的，没人理又会睡 |
| 快到站 → 宠物模式 → 回来 | 接着闻，那句话不说第二遍 |
| 离开页面 | 不再写页面，定时器一个不留 |
| 掷骰、小游戏时返回 | 宠物模式和里面的小游戏对；恢复球、支线题不对，写在 `review/back.md`，不是这条分支带来的 |

### pages/play 大小（按 `play-chapter-flip-async-1209.test.js` 的算法真的算）
| | KB |
|---|---|
| dice/story-real | 1876.6 |
| 合上这一条 | 1894.8（这条测试的线是 1925，过） |
| 再搬走 dice-bar.js | 1891.3 |
| 再搬走 dice-pet.js | 1886.0 |
| 两个都搬走 | 1882.6 |

PR 里写的 1978.0 已经过时，story-real 瘦过了，**现在不搬也不超线**。要搬就搬这两个，省 12.2 KB，放 `pages/playrun/story/`，跟入口一起取。会引出的事：
- 分包不能直接引 `pages/play` 的文件。`dice-pet.js` 用了 `play-topbar.js` 的 `meters`，`dice-bar.js` 用了 `look-colors.js` 的颜色函数，要由页面传进去。
- `dice-run.js:13` 现在是一打开页面就引，搬走后要等分包到了再建；没到的时候 `_dicePet` 本来就是空的，返回、滚动都判过，不会出错。
- 正好和第 1 条一起做。

### 记后补
- 宠物模式刚点开、组件还没挂上的一瞬间按返回，会问「要不要离开」（dice-pet.js:182-185，`close()` 拿不到组件就不接）。跑出来的，只有第一次、很短。应该照样回故事。
- 收起、捡到的零件只记在手机里，离开主题再进来就忘。

### 上次的问题
- 1（`dice.back` 撞名）：**没改**。dice-cover.js:43 还是写真假（要不要出「接着上次」），dice-bar.js、dice-pet.js 写的是一串样式。出发页还在的时候返回按钮的样式里会多一个 `true`，那一截无效样式会被忽略，玩家看不出来，记后补：改个名。
- 2（和 #623 冲突）：已改，现在是上面这一处新的。

### 审完再取一次（同一天）
这条分支没有新推送。story-real 已经合进 `feat/dice-run`（0cbcd3e85），改和它合又验了一遍：还是 `index.wxml` 同一处冲突；宠物和返回键的脚本、m7-k 的测试结果不变；第 1 条那条测试仍红；旧单测 2519 条没有新的红；`pages/play` 还是 1894.8 KB。这个 PR 的目标分支要改成 `feat/dice-run`。
