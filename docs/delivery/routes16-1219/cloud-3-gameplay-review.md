# routes16-1219 小程序玩法 diff 行为审查（cloud-3）

- 范围：`git diff origin/master...origin/fix/routes16-1219 -- chengyinhub-xcx/pages/play chengyinhub-xcx/pages/playkit chengyinhub-xcx/utils/wxs`（95 个文件，+1443/−482；审查于 `a2ec3e4e`）
- 方法：逐条读 diff，再回到分支源码核对调用者，涉及服务端语义的回到 Java 核对；每条至少核两遍，没坐实的不列。
- 微信官方文档：本会话网络策略不允许访问 `developers.weixin.qq.com`（DNS 被拦），下面引用的是已知的官方原文与页面地址，未在本次运行里现场抓取。要现场核对，需要把该域名加入会话的网络白名单。
- 证明测试：`chengyinhub-xcx/tests/unit/routes16-cloud3-cross-subpackage-require.test.js`（在本分支 **判红**，在 `origin/master` 判绿）。运行：`cd chengyinhub-xcx && node --test tests/unit/routes16-cloud3-cross-subpackage-require.test.js`

## 汇总

| # | 级别 | 置信度 | 位置 | 一句话 |
|---|---|---|---|---|
| 1 | **P0** | 高 | `pages/play/utils/play-topbar.js:14` | 主游玩分包同步 `require` 了 playkit 分包里的 `compass-ref.js`，游玩页可能在模块求值时直接抛错 |
| 2 | P1（违反合同） | 高（是否违规）/ 中（影响） | `pages/play/components/advanced-game/index.js:88-93` | 新增“联网后自动重发原请求”，与 xcx AGENTS 中“不得新增自动重发”的 UNKNOWN 合同冲突 |
| 3 | P2 | 高 | `pages/play/utils/play-fly.js:281-291` | 纪念卡上的“一次答对”会把**跳过**的站算进去 |
| 4 | P2 | 中 | `pages/playkit/components/playkit-qa/index.js:610` | 直接改 `this.data.typed`，逻辑层和视图层值不同步，可能把玩家看不到的旧答案再交一次 |
| 5 | P2 | 中 | `pages/play/utils/play-location-once.js:151-156` | 首次定位回调没核会话或页面，`_firstFixTried` 整页只置一次 |

---

## 1. P0：pages/play 同步 require pages/playkit（跨分包）

- **位置**：`chengyinhub-xcx/pages/play/utils/play-topbar.js:14`
  `const compassRef = require('../../playkit/utils/compass-ref.js');`（commit 4bf85f5f 引入）
- **背景**：`app.json` 里 `pages/play`（subpackagePlay）和 `pages/playkit`（subpackagePlaykit）是两个普通分包。`play-topbar.js` 由 `pages/play/index.js:425` 在模块顶层 require，`flow-walk.js:17` 也引用它。所以这一行在游玩页注册 `Page()` 之前就会执行。
- **官方规则**：《分包加载 · 使用分包》（/miniprogram/dev/framework/subpackages/basic.html）写的是“packageA 无法 require packageB JS 文件，但可以 require 主包、packageA 内的 JS 文件；使用分包异步化时不受此条限制”。分包异步化（/framework/subpackages/async.html）指的是 `require.async` 或 `require(path, callback)`，不是同步 require。仓库自己也写了这条：`tests/unit/play-package-split-guard.test.js:273`“分包之间不能同步 require”；`play-fly.js` 新增的 `_flyRF()` 注释写的也是“导航弹层(playkit 分包)不能同步 require 本包的 route-fly.js”。
- **场景 → 错误结果**：冷启动直接进游玩页，或从票夹进入时 playkit 分包还没注入（playkit 组件走 componentPlaceholder 异步化，分包注入晚于页面 JS 求值）。这时 `require` 抛出 module is not defined，`pages/play/index.js` 求值中断，`Page()` 没有注册，游玩页白屏或报错。如果 playkit 刚好已经被别处加载过，就可能“偶尔能进”，所以真机复测时时好时坏，不容易发现。开发者工具编译期也会把它当作跨分包引用报错。
- **回归**：`origin/master` 的 `play-topbar.js` 只 require 了 `../../../utils/datetime.js`。
- **现有闸门为什么没拦住**：`play-package-split-guard`、`mainpkg-leaves-contract`、`component-path-resolve-lint` 在本分支都是 27/27 通过，它们没检查“分包 → 另一个分包”的同步 require。
- **证明**：新增测试扫描 `pages/play` 和 `pages/playkit` 下所有字面量同步 `require()`，按路径解析出所属分包。本分支输出 `pages/play/utils/play-topbar.js -> pages/playkit/utils/compass-ref.js` 判红，master 判绿。
- **最小修复**（二选一）：
  1. 把 `compass-ref.js` 放回 `pages/play/utils/`（雷达和页面同包同步用），罗盘卡在 playkit 里通过宿主页面方法拿同一个实例（照 `_flyRF()` 的做法，比如页面提供 `_compassRef()`，卡里 `getCurrentPages()` 取宿主；取不到就退回裸 `wx.startCompass`）。
  2. 放进主包 `utils/`。主包 est 现在是 1942.6KB，上限 1950KB，余量很紧。
  不能各放一份副本：这个模块的意义就是**同一个**计数器（模块级 WeakMap），两份副本又会回到“谁 stop 都掐掉另一个”的老问题。

## 2. P1（违反合同）：advanced-game 断网恢复后自动重发原请求

- **位置**：`chengyinhub-xcx/pages/play/components/advanced-game/index.js:88-93`（新增 `attached` 订阅 `app.networkStatus`，在 offline→online 那一下调用 `resubmitOriginal()`）
- **合同**：`chengyinhub-xcx/AGENTS.md`「主题游戏与现有玩法组件」写明“服务端判定和原权限／UNKNOWN／回执恢复合同继续有效；客户端复用不得新增本地权威判题、**自动重发**或答案泄漏”。原来的 UNKNOWN 状态要玩家自己点“重新提交原请求”或“核对”；现在网络一恢复就自动发。
- **已核对、没问题的部分**：重发带同一个 `idempotencyKey` 和期望 `version`。`resubmitOriginal()` 会先检查 `_unknownRequestContext` 是否还是当前的（收起玩法时 `_requestEpoch` 会加一），所以离开本站后不会再发，不会重复落账。按代码看服务端不会出现双提交。
- **风险**：这是合同层面的行为变化，而且没有任何提示，玩家不知道答案被重发了。网络抖动反复断连时，每次恢复都可能触发。“`readingBack`/`acting` 为真时不发”是唯一的节流。
- **处理建议**：要么撤回自动重发，联网后只把“重新提交”按钮亮起，或者只做只读核对 `resolveUnknown()`；要么由 owner 明确改写 AGENTS 里的这条合同。这是需要 owner 定的决策，不建议 lane 自己决定。

## 3. P2：纪念卡“一次答对”把跳过的站算进去

- **位置**：`chengyinhub-xcx/pages/play/utils/play-fly.js:281-291`（`_noteFirstTry`、`_firstTryCount`），调用点 `pages/play/index.js` `onAdvancedReady`（`this._noteFirstTry(node)`）
- **链路**：`advanced-game.continueBase()` 只看 `canContinue(view)`，也就是 `view.readyForBase`。服务端 `AdvancedGameRuntimeServiceImpl.readyForBase` 在 `STATUS_COMPLETED` 时为真。帮助面板“跳过这一关”（`skip.put("skipped", true)` 之后 `session.setStatus(STATUS_COMPLETED)`，见 `AdvancedGameRuntimeServiceImpl.java:1259-1274`）和传感器站跳过（`SKIP_SENSOR_STATION`，比如罗盘“已经看到它了”）都会让 `readyForBase` 为真，然后触发 `ready`。
- `_noteFirstTry` 只排除 `attempts > 1`、`failureSeq > 0`、`node.usedHints.length`。跳过时 `attempts` 通常是 0；`failureSeq` 只在网络或提交失败时加一，和答错无关；`node.usedHints` 是开局时加载的快照，局中跳过不会更新它。所以跳过的站会写进 `firsts`。
- **错误结果**：结局纪念卡 `right: Math.max(this._right, this._firstTryCount())`（`index.js` buildFinale）显示的“一次答对 N”偏大，跳过的站也算“一次答对”。数据只存在本地，不会和服务端不一致。
- **修复**：`_noteFirstTry` 增加 `if (k.skipped || (kit.state && kit.state.skip && kit.state.skip.skipped)) return;`。更稳妥的做法是只在 `k.passed === true` 时记录（各 kit 视图大多有 `passed`）。

## 4. P2：playkit-qa onInput 直接改 this.data.typed

- **位置**：`chengyinhub-xcx/pages/playkit/components/playkit-qa/index.js:610`（`this.data.typed = typed;`，只在按钮状态变化时才 setData）
- **官方**：Page / Component 的 `setData` 文档写的是“直接修改 this.data 而不调用 this.setData 是无法改变页面的状态的，还会造成数据不一致”（/miniprogram/dev/reference/api/Page.html#Page-prototype-setData）。
- **场景**：文字题答错一次后，`setData({ typed: 'abc' })`，视图里的值也是 'abc'。玩家全选删空，逻辑层 `typed` 变成 ''，视图层仍是 'abc'，按钮变灰。之后页面任意一次回写 kit，`_syncProps(fresh=false)` 会算出 `typed: (this.data.typed || this._submittedText)`，也就是 'abc'；同时 `ctaDisabled` 因为 `_submittedText` 非空变成 false。`setData({typed:'abc'})` 和视图层旧值相同，所以输入框不会更新，**框里是空的，提交按钮却亮着**。玩家点提交时 `onSubmitText` 交的是 `this.data.typed`，也就是看不见的 'abc'：同一个错答案再交一次，白白消耗次数并触发冷却。master 上每次按键都会 setData，视图和数据一致，没有这个问题。
- **置信度说明**：结论依赖视图层按绑定值做 diff（exparser 和 glass-easel 都是这样）；没有在真机上复现。
- **修复**：保留“按键不回推 value”的修法，同时把 `_syncProps` 和 `settle` 里的 `typed:` 写入改成以逻辑层 `this.data.typed` 为准，不再回退到 `_submittedText`。或者在那几处写入前先 `setData({ typed: '\u200b' })` 再写目标值，强制视图刷新（不推荐）。最小改法是 `_syncProps` 里 `typed` 的回退去掉 `this._submittedText`，并让 `ctaDisabled` 只看 `this.data.typed`。

## 5. P2：首次定位（_firstFixTried）回调没核会话或页面

- **位置**：`chengyinhub-xcx/pages/play/utils/play-location-once.js:151-156`
- **问题**：`go()` 里没有检查 `key !== this._sessionKey()` 或 `this._playDisposed`。同文件 `_freshStartFix` 是检查的。高精度定位最长等 8 秒，期间玩家返回或换局，回调仍会写 `this._loc` 并执行 `resume()`（也就是 `startGame` 或开站）。`_firstFixTried` 整页只置一次，同一页面实例换局后，第一次读数之前不会再预取一次（会退回到“答完才提示还没到起点”的老问题）。
- **修复**：照 `_freshStartFix` 的写法：先记下 `key`，回调里 `if (key !== this._sessionKey() || this._playDisposed) return;`；把 `_firstFixTried` 改成按 `_sessionKey()` 记录。

---

## 核过但不成立或不列的项（避免重复劳动）

- **章完成屏 `_chapterEndFirst` 的顺序**：`showChapterGate` 和 `_beginChapterLeg` 两条入口都会先放 endOnly，点击后由 `continueChapterGate` 调 `_chapterEndThen`（骑行 → 路线卡 → `_revealChapterAfterLeg` → `showChapterGate`，第二次进入时 `seen[key]` 已置位）。`chapterFull` 在 `openChapterFull` 里同一次 setData 置真，cy-chapter-flip 能渲染出来。安卓返回落在 `openLeaveConfirm`，不会卡死。没发现顺序错误。
- **`_queueSkip`**：在 `onUnload` 里清掉；回调核对 kit type 和 sessionId；最多 20×250ms。复发时 `_noteKitMine` 会记两次，只影响本地展示，不列。
- **`openHelpPanel` 递归**：`loadHelpLadder` 同步把 `helpPanel.nodeId` 写成 `c.nodeId`，最多递归一次，不会死循环。
- **estimate `failureSeq` 观察器**：新视图的 `failureSeq` 一律是 0，“同值也跑”不会在回包时误报“没交上”。
- **compass-ref 计数**：卡的失败路径（`_startFail` → `_noFrame` → `_failed` → `_abort` → `_stopCompass`）会减回计数，没有泄漏。唯一的问题是第 1 条的跨包。
- **story-lines.wxs `data-u` 卸图**：`_imgFar` 按路径和 url 双重核对，越界写已经堵住。`st.req` 在被拒后可能卡在同一个 want 值，但章节重铺时条目的 `far` 会重置，最坏情况只是不卸图（内存），不会显示错误。
- **map-popup / xmas-finale 移到 playkit**：`index.json` 已配 `componentPlaceholder`；playkit 里没有反向同步 require pages/play。
- **页面 `_offNet`**：`networkStatus.subscribe` 返回退订函数，`onUnload` 会调用。
- **包体积**：`pages/play` est 1892.4KB，`pages/playkit` 1220.8KB，都在 1950KB 上限内；主包 1942.6KB，余量 7KB（第 1 条修复方案 2 要注意）。
