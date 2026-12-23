分支：dice/wx-keys　提交：7c56ea5fc1e430a76c70806a9c6a25d92604960f　PR：#685
结论：不能合（现在这样合进去，按骰子上半截甩不出去；另外和最新 feat 冲突，照字面收会把支线文字变成 `[object Object]`）。改完第 1、2 条再合
对着：`feat/dice-run` 的 6ee9cebe0（已含 #623、#676）
审完又取了一次：feat 到了 0cbcd3e85，只多了 #680 的后端和合同，没碰小程序；重新试合并，冲突和下面写的一样。这支没有新推送
跑过：改到的和引用这些文件的旧测试共 144 份 → 1629 过、4 红。4 红都不是这支带来的：题目组的 `m5-0/pet`、`m5-0/shell` 在 feat 上单独跑也红；手写缓动 573 处超过 570，feat 是 582，这支还减了 9，剩下的 3 处在 #623 的 q-shell、q-spell；`action-ledger` 有 3 个按钮找不到来源，都是 #623 的 `dice-plain`（onPlainTap、onStoryPic、onDiceBack）。另单独跑按压、减弱动态、Skyline 登记、样式等价 9 份：没有比 feat 多红的，Skyline 登记由红变绿
没跑：开发者工具、真机、Skyline

## 和 #687 的关系：只合这一份就行，#687 关掉
- #685 里整个包着 #687（`git log` 能看到 e295463a8、90744a389 两个提交原样在里面），还有 #676 的最后一个提交。所以两份没有打架，也不用「后一个再并」。
- 先合 #687 再合 #685 也行，但 `run-duel/index.wxml` 同一处冲突要收两遍。
- 两份的真问题（下面第 1 条）是同一处，改在 #685 上。

## 试合并：6 个文件有冲突
| 文件 | 怎么收 |
|---|---|
| run-duel/index.wxml | 留 feat 那行（有 `dz--park`），去掉 `hover-class="…dz--on…"` |
| story-echo/index.js、index.wxml | 两边改法一样，留 feat 的 |
| story-side/index.wxml | 留 feat 的，**并且把 `story-side/model.js` 退回 feat 的**，见第 2 条 |
| run-stage/ph/ | feat 已经整个删掉，跟着删；登记里 `run-stage/ph` 的条目也不要 |
| skyline-webview-equiv-allow.playrun.json | 去掉 `run-win`、`run-stage/ph` 的条目，再照合并后的样式重新登记 |

### 1. [严重] 透明的「掷骰」按钮盖在骰子上，手一按下它就被拆掉，骰子甩不出去
- 位置：chengyinhub-xcx/pages/playrun/components/run-duel/index.wxml 的 `dz__sr`（从底部挪到了最外层，套 `arrowStyle`）；index.wxss:52（62×92 以上，`pointer-events: auto`）；engine/ui.js:44（`sr` 跟着 `hand` 走，不是只有读屏才有）
- 触发：任何玩家，轮到自己掷，手指按在骰子上半截或箭头上往上甩。不开读屏也一样
- 看到：骰子拎在手里不动，没有 `roll`，箭头也没了，等六秒还是这样；要再点一下才掷得出去
- 应该：和合前一样，甩出去就掷
- 为什么：按下 → `onDown` → `grab` → `hand: false` → `sr: false` → 手指正按着的那个节点被 `wx:if` 拆掉，后面的 `touchmove`、`touchend` 到不了最外层
- 复现：`scripts/dice-shot` 打开 run-duel 的「3 样」，走到 2600 毫秒，从骰子中心往上偏一点的地方按下，往上拖 100 多像素松手

| 按在骰子中心往上（像素） | 合前 | #685 | #687 |
|---|---|---|---|
| 60 | roll | 没有掷 | 没有掷 |
| 45 | roll | 没有掷 | 没有掷 |
| 20 | roll | roll | roll |

- 工具的假手指是照节点关系传事件的，所以又用 Chromium 的真触摸单独验了一遍：按下就拆掉那个节点，外层只收到 1 次 `touchstart`，`touchmove`、`touchend` 都是 0；不拆就是 1、4、1。小程序真机没验，但不该赌它不一样
- 改法：按着的时候别拆它（比如 `sr` 只在掷出去以后才收），或者平时 `pointer-events: none`、只有开了读屏才能点
- 测试为什么没红：`run-duel` 的测试直接叫 `onDown`、`onUp`，不经过节点。建议补一条从 `dz__sr` 上按下再拖的
- 把握：跑出来的（浏览器）

### 2. [重要] 照字面收冲突，支线那几段会显示成 `[object Object]`
- 位置：chengyinhub-xcx/pages/playrun/components/story-side/model.js:16，和 feat 的 story-side/index.js:41
- 触发：这支在 `model.js` 里把每段改成 `{k, t}`；feat 在 `index.js` 里又包一层 `ps: m.lines.map((t, k) => ({ k, t }))`。`model.js` 自动合上、不报冲突，`index.wxml` 照 feat 的收，就包了两层
- 看到：`画出来的字： [ '[object Object]', '[object Object]' ]`
- 应该：`model.js` 用 feat 的（一段就是一行字），只在 `index.js` 包一次
- 把握：跑出来的

### 3. [一般] 列表键还有 8 处不过，都是 #623 带进来的题目组件（记后补，不算这支的）
- 位置：q-dot/index.wxml:4；q-shell/index.wxml:14、22、23；q-sorting/index.wxml:8、9；q-story/index.wxml:7、9
- `node scripts/wx-key-scan.js`：feat 10 处 → 合上这支 8 处。PR 正文「没有会取空或重复的键了」现在不成立，`wx-key-empty-q107c` 还是红的

## 查过、没有问题的
- **换了键以后有没有两条一样**：没有。新键都是位次或一直往上加的号：`cvs` 只有一项，换画布时号会变；再掷的星 `s0…`；气泡行、提示、进度点、选项、占位、写过的话都用位次。进度点那两排是两个列表，互不相干。
- **样式登记**：相对 feat 新加的全部在 `pages/playrun/` 下，只有一条例外：`pages/playkit/components/finish-medals/index.wxss` 的 `.ms__card`。它写明了是有意改的旧画面，曲线换成 `--cy-ease-walk`，数值同为 `.2,.9,.25,1.1`，画面不变。没有别的旧画面混进来。
- **五条新缓动**：数值和原来写死的逐个对过，一样。
- **三份 `rf-in-*` 并成一份**：内容本来就一样。
- 删掉的 `run-die`、`run-win` 外壳：没有页面或组件再引用；`scripts/dice-check/fixtures` 等工具里还有提到，检查脚本已经跳过。
- 合上以后 Skyline 登记表那条从红变绿。
