# red-12b 做完了什么

支 `dice/red-12b`，起点 `dice/base-11`。每条都先在本机复现，改完跑同一份。没碰任务书里点名不动的文件。

| 条 | 红的原因 | 改了哪几个文件 | 跑了哪份 | 结果 |
|---|---|---|---|---|
| 3 假服务器少 `canTouch`（连同 `dice-run-try`） | 试玩的假服务器落后于合同：整份状态少 `touched`、`next`、`canTouch`，每颗骰子少 `nudges`、`canNudge` | `pages/publishkit/components/run-try/fake.js`、`tests/unit/dice-run-try.test.js` | `tests/unit/dice-run-try.test.js`、`dice-run-editor.test.js`、`contract/dice-run/mock-check.js` | 36、22、53 条全过 |
| 4 宠物的长话 | 规矩改了测试没跟上，没有截字：一个框最多四行，320 宽放不下，最后「我觉得有。」接着作为下一句说 | `tests/playrun/m7-u2/story.test.js` | 同一份 | 9 条全过 |
| 5 放图的骰子少 `tip` | `makeDie` 多了掷出 1 的「磕一下歪倒」（`tip`）和「暗下去」（`dusk`），放图那颗没补 | `run-die-film/engine/film.js`、`run-die-film/test/film.test.js` | `run-die-film/test/` 三份、`tests/playrun/fly-film/film.test.js`、`run-duel/test/d20.test.js` | 全过 |
| 7 两根手指 | 台子的假时钟不等真的取图：机器一忙，5.2 秒的假时间走完图还没到，第一根落空。把图拖慢 1.5 秒，六样全红，和报的一样 | `tests/playrun/guard/hands.test.js` | 同一份；另把图拖慢 1.5 秒再跑一遍 | 78 样，错 0；慢图 6 样，错 0 |
| 8 GET 矩阵 | 现在是代码 57、矩阵 58。多登记的是 `dice-run.js` 的护照战报，代码里已并进 `pages/play/index.js` 的 `_journeyReport` | `tests/unit/get-auth-matrix-contract.test.js`（单独一笔 `45f7db8cc`） | 同一份 | 55 条全过，两边都是 57 |
| 按钮版等待 | 替身页少 `_taleRun` | `tests/unit/playrun-dice-wait.test.js` | 同一份 | 27 条全过 |

## 要知道的

- **第 3 条多了一个动作**：`canNudge` 一下发，试玩的较量画面就会出「花幸运补」那颗钮，所以假服务器也接了 `nudge`，规则照 `rules.js`。400 局逐步对拍把新字段和 `nudge` 都加进去比了。试玩里没有宠物模式，「摸一件」没做，`canTouch` 只照实报。
- **第 4 条的测试改了说法**：原来要一个框里写完；现在要几句连起来一字不差、最多三句、每框最多四行、不出屏，并让真的宠物自己把后半句说出来。
- **第 5 条没在真机上看**，只跑了测试。歪多少、晃多久和代码画的那颗用同一组数。
- **第 7 条怎么分份**：默认按核数开浏览器（最多 4 个），本机 28 秒变 21 秒。会超时的机器用 `PART=1/3`、`2/3`、`3/3` 并着跑，已验三份各 26 样，合起来 78 样不重不漏。

## 第 8 条：归属校验在后端哪一行

- `GET /api/play/player-journey/report`（多登记的那条，端点还在用）：`PlayerRunReportApplication.java:110` 没登录拒绝；`:132` 调 `PlayerRunScope.resolve`，`PlayerRunScope.java:69`、`:71` 按本人取局，`:77` 核对主题和活动；`:165` 没参与过拒绝。
- `GET /api/play/theme/state`（`dice-run.js` 还在读）：`TopicRouteRuntimeServiceImpl.java:3790` 按局号加本人取局，取不到或主题不对回 403。
- `GET /api/play/journey/ending`（`dice-run.js` 还在读）：`ApiPlayJourneyController.java:43` 没登录拒绝；`PlayJourneyStoryServiceImpl.java:164` 按本人取本局。

其余 GET 两边逐个文件比过，条数一致，没有要补的；这次没有重查它们的后端行号。

## 没改的

- `tests/unit/playrun-loop-hidden-contract.test.js` 有两条红：登记的循环动画 `rmDot` 在代码里已经没有了（登记 6 个组件，实有 5 个）。不在这份任务书里，也不是这次改出来的，没动。
- 整套静态门 `ci/xcx-check.sh`：跑了一次，**没过**，九道红。把这次动过的两个产品文件换回起点再跑这九道，输出一字不差，所以都是起点就有的，没动：
  - DS 硬编码、WXML 孤立单位、组件/资源路径、死数据字段、可点击元素没名称（1 处）、页面路线清单过期、UI-GATE-0（11 处）、UI 有效性
  - 动作台账：缺生成物 `generated-source.json`，本机没先跑生成那一步，这道等于没验到
