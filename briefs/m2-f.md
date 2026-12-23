# M2-f 小游戏送的提示，接到现有提示
只写：现有看提示那条链里的接线点（从 `ApiPlayPuzzleHintTest`、`NodeHintUnlockCommand`、`PuzzleHintResult`、`PlayPuzzleCommandApplication` 找起，每处只加一两行）；一个新的纯函数类 `service/support/DiceRunHints.java`；测试 `chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/DiceRunHintsTest.java`。`TopicRouteRuntimeServiceImpl` 归 M2-b 和 M2-d，你不改；要他们调的写成一个静态方法，把调用的那一行写进 PR。
做：
- 给 M2-b 用：`static boolean available(JsonNode 冻结的这一站配置, 已经看过几条)`，回答这一站的题有没有还没看过的提示。
- 合同里 `gifts` 有 `{"stop":n,"k":"hint"}` 的站，玩家看这一站的下一条提示时免费一次：不扣积分、不扣幸运、不扣分、不用等冷却。用过一次就没了，用过的记号写进本局状态，和提示登记同一次写入。同一个请求重放不许多送。
- 提示的内容照旧只在玩家点开时下发。`state` 里只告诉他「有一条」。
- 每一种现在能看提示的题都查一遍，列表写进 PR。
- 没有掷骰的局，看提示的一切不变，不多查一次库。
- 先读 `common.md` 的规矩。
- 再加一样：合同的 `hint`（用 1 点幸运换这一站下一条提示）。它和小游戏送的是同一种免单，都记在 `run.passes`。规则已在 `rules.js` 的 `hint` 和 `look`，Java 由 M2-g 写；你负责：什么叫「还有没看过的提示」、看提示时用掉免单、调一次 `look`（老局不调）。
- 现有的「扣分看提示」不变，两种玩家自己选。标了 `costUnit=LUCK` 的老配置照旧。
