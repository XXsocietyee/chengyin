分支：dice/old-client　提交：5e6fb8b8b（头一遍审的是 2984ba0ae）　PR：#754
结论：**可以合**，但要和 #753 一起进，或者排在 #753 后面（见第 2 条）。

**5e6fb8b8b 又验了一遍**：第 1 条照着改了。和 `feat/dice-run` 9f2bfd1b9 试合并没有冲突，`DiceRunWiringTest` 23 条、`DiceRunRuntimeTest` 40 条全过。另外只改了日志里一个逗号。

下面是头一遍（2984ba0ae）的记录。

合并：和 `feat/dice-run` d04a53b98 试合并，没有冲突。

跑过（合并以后，没起数据库）：
- `mvn -pl chengyinhub-admin -am test -Dtest='DiceRun*Test,MatchExtraTest,StepCheckTest,OldTheme*Test,Race{Pair,Contract,Repeat,Seq}Test,TopicRoute*Test'` → 711 条，1 条报错（见第 1 条），18 条它自己标了跳过，别的全过。
- 把那一行在临时目录改对，再加我自己的两条 → `DiceRunWiringTest` 25 条全过。
- `node contract/dice-run/mock-check.js` → 35 条全过。
- `pages/play` 没动，大小不变。

没跑：`*IT` 和真库的（不起数据库）、`RaceFuzzTest`、`RaceSabotageTest`、真机老版本。

### 1. [重要，已改] 新加的测试自己就是红的
- 位置：`chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/DiceRunWiringTest.java:330`
- 触发：跑 `DiceRunWiringTest`，`anOldClientThatNeverRolledWalksTheWholeRunWithoutDice` 报空指针：`ServiceException.getData()` 是 null。
- 为什么：`DR_OFF` 走 `castCoded`（`TopicRouteRuntimeServiceImpl.java:4760`），错误码放在 `detailMessage` 里，不在 `data` 里。
- 应该：改成 `assertEquals("DR_OFF", late.getDetailMessage())`，和 `DiceRunRuntimeTest` 里查错误码的写法一样。改完这条就过了，后面「走完第二站」「只记一行日志」也都对。
- 把握：跑出来的。

### 2. [重要] 单独先进去，网慢的新版本会少了掷骰
- 位置：`TopicRouteRuntimeServiceImpl.java:2151`；`feat/dice-run` 的 `chengyinhub-xcx/pages/play/utils/dice-run.js:14`（`WAIT = 4000`，等不到骰子就先给正文）
- 触发：现在 feat 上的新版小程序，骰子的包 4 秒没下来，正文就先露出来了。玩家没理掷骰的按钮，直接做完第一站。以前服务器拦住他；合了 #754，这一局从此没有骰子，也没有提示。
- 应该：#753 把这个口子堵上了，没分完点正文不露。两个一起进，或者先进 #753。
- 把握：服务器这一半是跑出来的；「4 秒先给正文」看 feat 自己的测试 `tests/playrun/m7-i/page.test.js`「分包来得慢、先给了正文」，两半没有连起来真跑过。

### 逐条查了什么
| 查什么 | 结果 |
|---|---|
| 老版本没掷就到第一站 | 过。四站都能走完，状态里没有掷骰的东西，结局照旧 |
| 掷了开局、没分点，换老手机到站 | 过。按没开掷骰走完四站；之后再掷、再分点都回 `DR_OFF` |
| 断网重发同一次到站 | 过。版本号、状态、动作行数都不变 |
| 分好点的局 | 过。答错照样扣心，到站照样扣体力，不会走到这条新路上 |
| 两台手机同时按 | `RacePairTest`、`RaceRepeatTest` 全过 |
| 是不是本人的局 | 查了。拿别人的局号读，回 `DR_NOT_YOURS`；别人来到站，报错，局一个字没变 |
| 新版本碰上「这一局没有骰子」 | `/api/play/nodes` 还会说有骰子，手机再问一次状态，得到没有，就走普通故事。在 #753 里一起验 |
| 没开掷骰的主题 | `OldTheme*Test` 四份、`aRunWithoutDiceIsByteForByteTheSame` 全过，一字不变 |

### 记后补
- 站号对不上时的那句话还写着「这一局要先掷骰子，请更新小程序再继续」（2156 行）。现在走到这里的都是掷过的，前半句不对了。
