分支：dice/r6-duel　提交：29c92641d7　PR：#724
结论：改完再合。代码没有查出会出错的，但和 `dice-integ` 有 8 个文件冲突，照现在合不进去
试合并：对 `dice/dice-integ` c25d09484（最新）冲突：run-duel 的 `engine/pet-port.js`、`engine/stage.js`、`index.js`、`index.wxml`、`test/stage.test.js`，run-win 的 `engine/shaders.js`、`engine/timeline.js`、`engine/win.js`

跑过
- 这一支自己：run-duel 69、run-win 20、run-open 22、run-points 25 → 全过
- 新脚本 `review/scripts/dice/duel-stale.js`（真状态机 + 假服务器），这一支和 `dice-integ` 结果一样

没跑：合并以后的测试（冲突没收，没有可跑的一份）、开发者工具、真机

### 1. [重要] 冲突怎么收
- `dice-integ` 里 `docs/delivery/dice-run/briefs/r8-win.md` 第一节已经逐处写了留哪边，照它收就行
- 收的时候这三处最容易丢：
  - `index.js`、`index.wxml`：`dice-integ` 的两种画布（`film`）和这一支的 `body.tall`，两边都要
  - `pet-port.js` 第四个参数：`dice-integ` 传的是到头顶几个身高（`top`），这一支传的是多高（`tall`），是两件事。只留一个，气泡或跳高会错
  - `stage.js` 的 `cam`：`dice-integ` 最新版已经自己改对了方向（在 `flow.js` 那头改的）。**留 `dice-integ` 的，不要再叠这一支的**，两头都改又会反回去

### 上次记的两处：都在，都对
- **掷一半退出重进、收到旧回执**：重进拿到旧的那份，停在「问你」；新的一到就演到完，点数是服务器的 22，没有多发请求。重进后点了再掷，收到旧回执不当成结果；报冲突以后骰子回到手里，再扔能扔出去，最后还是 22
- **交不上不锁**：断网、一直不回、报冲突，各连着三次，每次都回到「等你扔」，每次先重读再掷。「认了」没交上，回到「问你」，还能改成再掷

### 记后补
2. `status/r6-duel-宠物大小.patch` 还是补丁，没打进去；没打以前较量里宠物的大小和网页对不上。`r8-win` 任务书里已经排了。
