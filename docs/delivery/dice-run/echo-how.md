# 掷输是另一段戏，后面有人记得：怎么配

结论：正文换段、输了才有的念头、结局前提到玩家做过的事，现有字段都能配，不用改代码。只有「输了直接给一件背包物品」和「读人物表的信任」配不了。

依据是读代码。测试 `dicerun/regress/DiceEchoTest` 写了，**没跑**（Java 测试只在测试机上跑）。它用《最后一件失物》，从存草稿走到结局，三局：输＋帮、赢＋不帮、输＋不帮。

## 能做到的

| 要什么 | 怎么配 |
|---|---|
| 掷输、掷赢各记一笔 | `journeyRules.diceRun.outcomeTags`：`{"mid":{"ok":"tag.echo_won","no":"tag.echo_lost"}}` |
| 正文换一段 | 两块正文放在骰子后面、下一站前面，各写 `"when":{"op":"HAS_TAG","value":"tag.echo_lost"}` 和 `tag.echo_won` |
| 输了才有的念头 | `journeyRules.thoughts` 加一条，`when` 和 `doneWhen` 都写 `[{"op":"HAS_TAG","value":"tag.echo_lost"}]`。配 `diceRun.thoughtBonus: 1`，结尾那一掷还多 1 点 |
| 帮过谁 | 剧情选择的选项写 `effects`：`{"op":"ADD_TAG","value":"tag.helped"}`，后面的正文用 `HAS_TAG` |
| 信任高低 | 选项写 `{"op":"INC","var":"relation.keeper","value":1}`（要先登记这个键）。高：`{"op":"GTE","var":"relation.keeper","value":1}`；低：外面套 `NOT` |
| 两件事合着说 | `{"op":"AND","conditions":[…]}`，也有 `OR`、`NOT` |

结局章的正文块也认同样的 `when`。

## 写稿、接手机时要留意

- **没认输不算输。** 没过又没认（`final` 是 false）时标签还没打，两段都不下发。手机要等 `final` 变 true 再重新取 `/api/play/nodes`（36 号）。
- **两段之外留一句人人看得到的。** 急停或没掷过的局两个标签都没有，两段都不出。骰子也要放在这句后面，别放在会换的那块后面。
- **「低」别用 `LT`。** 从没动过的信任没有数，`LT` 也不成立；`NOT` 才对。
- **标签名自己核一遍。** 普通正文的 `when` 写错标签，发布时不拦，那段永远不出（`StateKeyRefs.collectChapterBlocks` 只查叙事段）。
- **登记过的标签会进玩家的「代价」清单**，显示登记时的名字。不想露，就在 `journeyRules.attributes` 里把它设成 `visible:false`。
- **结尾那一掷的标签**，没开背包的主题在结局章能读到；开了背包的读不到，因为结局在走完最后一站时已经存定。路上那一掷不受影响。

## 做不到的

| 缺什么 | 改哪 | 多大 |
|---|---|---|
| 输了直接给一件背包物品：`themeRuntimeConfig` 的 `grants[].when` 不收 `HAS_TAG` | `ThemeRuntimeConfig.conditions` 放行 `HAS_TAG` 并查标签名；发放时的求值已经认它 | 约 5 行加测试。物品在下一次到站时给，不是掷完当场给 |
| 正文读人物表的信任（选项的 `trust`） | `JourneyStoryValidator.requireCondition` 收 `trust.<角色>`；`ChapterBlockReadSupport.passes` 求值前把 `state.trust` 放进变量，照 `FactQuery.build` 的写法 | 约 10 行加测试 |
| 开局那一掷的输赢打标签：`outcomeTags` 只有 `mid`、`end` | `DiceRunOdds` 的 `tags`、`tag` 加 `start`，开局那一步调 `diceTags`；合同第 10 节跟着改 | 约 10 行加测试 |

建议这三处都先不改：物品用念头代替（分叉路线也可以让掷输的人多走一站，在那一站给物品），信任用 `relation.*`。
