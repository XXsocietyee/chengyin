# take：宠物挖到的零件进背包（交付）

支 `dice/take`，起点 `dice/base-11`。没改表，没写迁移，没动 `pages/`，没开 PR。

## 接口

`POST /api/play/check/run/take`，自己的参数只有 `stop`，回整份一局状态。

背包里那一件：

```jsonc
{"stop":4,"from":"part","id":"rope","part":true,"in":"bag","name":"麻绳","stat":null,"d":0}
// 六格满了：in 是 "wait"，再多一个 "pending":true
```

装进背包走现有的 `item`：`do=take&stop=4&from=part`。

| 情况 | 回什么 |
|---|---|
| 重发、连点、两台手机，走过这一站以后重发 | 200，还是那一件 |
| 不是现在这一站，路已经走完，还没分点 | `DR_ORDER` |
| 这一站没配零件，安静的站，主题没配宠物模式，站号不对 | `DR_BAD_REQUEST` |
| 别人的局 | `DR_NOT_YOURS` |
| 局作废、票失效 | `DR_ENDED` |
| 丢、用零件 | `DR_ORDER` |
| 没开掷骰 | `DR_OFF` |

出错时什么都不改。

## 怎么做的

- 规则在 `DiceRunExtras.take`。是哪件只读这一局冻住的 `petStops[站].part`，和 `leg` 里给手机看的是同一件；手机传的名字、图、代号在控制器就没有接。
- 归属校验没有另写，和别的动作同一处：`diceRunAct` 开头调 `diceSession`，查的那一行是 `TopicRouteRuntimeServiceImpl.java:4925`。
- 并发照旧：动作编号 `dr:take:<站>` 靠动作表的唯一键，写回靠版本号。
- 护照里「漏掉的」不受影响：零件和问话送的东西可能同一个代号（比如 `key`），拿到零件不算拿到那一件。
- 动作清单、接口登记：现有的登记里没有列掷骰这一组接口，登记类的测试也没有要求加，所以没有新增登记；`ApiPlayDiceRunTest` 的接口表加了一行。

## 测试

任务书列的十一种情况都有（正常、重发、并发两次、满格、丢不掉、用不了、别人的局、别的站、没配零件、局已结束、老数据），在 `DiceRunRuntimeTest`、`DiceRunExtrasTest` 和共用考题里。`race/` 加了一个有零件的主题、「背包剩一格」「背包满了」两处，随机跑里也会挖。

| 命令 | 结果 |
|---|---|
| `node contract/dice-run/check.js` | 136 条全过 |
| `node contract/dice-run/mock-check.js` | 53 条全过 |
| `RACE_GAMES=2000 RACE_MYSQL=no bash contract/dice-run/race/run.sh` | 过。356 对并发全对；2000 局和 `rules.js` 全对上，其中 take 成功 859 次，走到过待领取 |
| `mvn -pl chengyinhub-admin test`（分两趟） | 2644 个测试类都跑到。第一趟 1641 类：47 个用例报错，在 18 个类里，全是连不上 MySQL。第二趟其余 1003 类：6776 个用例，0 失败 |
| 小程序 `tests/unit` | 23256 条，9 条没过，起点版本上是同样这 9 条 |
| 小程序别的 node 测试（含新加的 `tests/playrun/take`） | 2831 条，4 条没过，见下 |
| 小程序要浏览器的测试 | 87 条全过 |

`chengyinhub-system` 自己没有测试，它的测试都在 `chengyinhub-admin`。

说明：
- Java 分两趟，是因为默认的 512 MB 内存在中途用完，进程卡住。第一趟停在那里，剩下的类把内存加到 2.5 GB 跑完。
- 这里没有 MySQL：那 47 个用例没有验证，`race/` 的真库部分也没跑，只在 H2 上验过。
- `tests/unit` 第一次跑时有一批因为缺生成的清单没过；用 `node ci/prepare-mini-artifacts.js` 生成以后，把没过的文件在两边各重跑一遍，剩 9 条，一字不差。
- 那 4 条：`film.test.js`、`m7-u2/story.test.js`、`mem/leave.test.js` 在起点上同样不过。`screens-stay-survival.test.js` 时好时坏：这一支上前两次没过、后三次过；起点上四次里没过一次。
- 9 条里有一条和掷骰有关：试玩用的 `pages/publishkit/components/run-try/fake.js` 缺 `touched`、`next`、`canTouch`。起点就缺，在 `pages/` 里，没动。

## 宠物组接的时候

- `pages/playrun/core/contract.js` 的动作表要加 `take`；做成没有看 `items` 里有没有 `from=part` 且 `stop` 对得上的那件。
- `pages/playrun/components/panel-items` 现在把每一件都写成能丢（`canDiscard: true`），零件要按 `part` 关掉，不然玩家点了会被拒绝。
- 零件没有 `img`，照 `id` 用自己的图。

## 要知道的

- 零件丢不掉，六格会越占越满。一条路上配了六件以上零件，背包可能全是零件，之后的零件和别的东西只能一直待领取。不挡走路和结局，但作者配的时候要留意。
- 当时没发 `take`、已经走过这一站的，不能补拿。断网重发要在到站以前送到。
- `race/run.sh` 会优先用 `origin/dice/m2-contract` 上的 `rules.js`。那一份没有 `take`，本机取过那一支的人跑会对不上，要等那一支更新。这里没取那一支，用的是本支自己的。
