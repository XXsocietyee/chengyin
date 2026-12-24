分支：dice/r7-back　提交：c653e891c5（接着 dice-integ 0aac0a240 往后长）　PR：#729
结论：改完再合。第 1 条不改，较量这一屏一打开就报错，骰子出不来。只改一行
试合并：对 `dice/dice-integ` 0aac0a240 没有冲突。对 `dice/back-guard` 只有 stage.js 开头引用那几行冲突。对 `dice/r7-jia` 有 3 个文件冲突，还有一处不报冲突但会坏，见 `dice__r7-jia.md`

跑过
- 合并以后，骰子十个目录、总控、故事页共 50 份测试 → 501 过、4 红。4 红都在 `story-page/page.test.js`，`dice-integ` 自己也红同样 4 条，是假环境旧了；把 `dice-integ` 合进最新 `feat/dice-run`，201 条全过
- 合上 `back-guard`（按返回的入口在那一支）后，故事页、总控、底座 → 211 过
- 新脚本在 `review/scripts/dice/`：`duel-first`、`duel-win`、`page-back`、`page-back2`、`act-back`；旧脚本 `drag`

没跑：开发者工具、真机、Skyline、真的侧滑和安卓返回键、真机显存。下面的毫秒都是电脑上量的，不能当手机的数

### 1. [严重] 一打开就报错，骰子出不来
- 位置：run-duel/index.js:68（`_open` 里马上叫 `_later`）、:142（`this._timers.push`）、:43（`_timers` 到 `attached` 才建）
- 触发：总控用 `wx:if` 建它，建出来时 `show` 就是真。属性初值的 observers 比 `attached` 早，这时 `_timers` 还没有
- 看到：`TypeError: Cannot read properties of undefined (reading 'push')`。报错以前 `_opening` 已经是真，等到 `attached` 再叫 `_open` 会直接退出，所以后面也不会自己好
- 应该：和合前一样，能打开。合前这里不会同步用到 `_timers`
- 复现一：`node scripts/dice-shot/shot.js pages/playrun/components/run-duel --look stardust --scene "3 样" --at 0,2600 --out /tmp/x` → 0 张图、报错 1 条；`dice-integ` 出 2 张
- 复现二：`KIT=<这份> QROOT=<这份> node review/scripts/dice/duel-first.js` → 同一个报错
- 先后顺序的依据：同目录的 run-feel、gk-mark 都写着「属性初值的 observer 比 attached 早」并做了防备，另有一条写明实测过的测试 `participation-detail-observer-before-attached`。真机我没跑
- 改法：`_later` 里先 `this._timers = this._timers || []`，`attached` 里也别再清空。我在自己的副本里这样改，`duel-first` 能走到 `wait`，`drag.js` 三个高度都掷得出去
- 测试为什么没红：`test/shell.js` 先空着装好、再把 `show` 置真；故事页的假环境也不按这个先后。补一条「装的时候 show 就是真」
- 把握：两套假环境都跑出来的

## 记后补
2. **只做了较量这一屏。** run-open、run-points、run-ball 里没有接 `data.back`，状态文件也写着 PARTIAL。现在靠 `back-guard` 的整层淡出兜着，能回去，但不是倒着收；分点拨到哪、球撞了几下，回来从头来。服务器上的点数和血不受影响。
3. **这一支单独合进去，玩家还按不出来。** `dice-integ` 里没人传 `data.back`，要等 `dice/back-guard`。三条路在那一支才汇到一处：左上角和 `cy-back-guard`（侧滑、安卓返回键）都叫 `openLeaveConfirm`。
4. **「收之前把这一掷问出去」会被总控挡掉。** `flow.quit()` 补发 `roll`，可 `back-guard` 的 `flow.js` 在 `s.back` 时除了 `keep` 都不收。`act-back.js` → 总控问服务器 `null`。只在「上一次没交上、正在等重读、又扔了一把、马上按返回」时碰到；没有掷出点数，回来再掷就行，不占便宜也不丢。

## 查过、没有问题的（第 1 条修好以后的样子）
真故事页 + 真总控 + 真组件（合上 `back-guard`）。这份假环境不给画布，走的是平面骰子；立体的另用组件测试查：

| 按返回的时刻 | 结果 |
|---|---|
| 开局等你扔、掷完那一刻、分点 | 回故事，再点接着来；掷过的直接到分点，还是那个点数 |
| 路上等你扔 | 回故事，没发请求，再点能掷 |
| 路上刚扔出去 | 服务器的 6 点留着，再点是「问你」，没有掷第二次 |
| 问你 | 再点还是问你，幸运 4 颗没少 |
| 点了再掷、还没扔 | 幸运还是 4 颗，再点还是问你 |
| 恢复球 | 血还是 0，没多发请求，不自己再开；走到下一站再弹 |

- 每次连按三下：没离开主题，也没弹「要不要离开」。
- 正文没有重铺，也没写过滚动位置：这一段里没有任何一次改 `chapterParas` 或滚动。
- 按下到开始收，代码这一段 0.4～3.5 毫秒。
- 进出十次：同时没还的画布最多 1 块，最后 0 块；显卡对象和定时器剩 0；内存多 1.5 MB（含第一次装载）。run-duel 自己是 1 块，加上底下的地面 1 块，一共 2 块。
- 较量 11 个时刻 × 立体、平面、减弱动态的自带测试都过；画布不回话、晚到、不走，1.5 秒后出平面的。
