# M2-g 追加的规则：逐项判题、道具、变化记录、计数
只写：新的纯函数类 `chengyinhub-system/.../service/support/DiceRunExtras.java`、`DiceRunJudge.java`；测试 `chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/DiceRunExtrasTest.java`、`DiceRunJudgeTest.java`。
从 `dice/m2-e` 分支切出来（引擎在那里）。`DiceRunEngine` 的数一个都不改；考题里引擎还没认的动作（check hint look item）和字段（items passes swaps judge log tally）由你补齐。引擎非改不可的，只加一行转给你，写明原因。
做：
- 照合同第 2、3、9 节和 `rules.js`：`core` 外面那一层就是 `DiceRunExtras`，四种判题就是 `DiceRunJudge`。
- `DiceRunJudge` 再写一层：从这一局**冻住的题**里取答案（连线、分类、排序、选字，看 `NodeJourneySnapshot`、`GameplayTaskEngine`、`HangmanGameplay` 现在怎么判），变成 `rules.js` 要的 `answer`。选字有几个答案都算对的，取和玩家写的差得最少的那个。快照里没有的老题，回 `DR_BAD_REQUEST`，不读实时。支线的题（stop=0）从 `diceRun.side.question` 取。
- 答案、没判对的项、整份归类，任何回应、日志、错误信息里都不出现。写一个测试证明。
- `log` 的字和 `items` 的名字照 `rules.js`；站名取前 6 个字，宠物名换成这一局的。
- 给 M2-b 一个入口：`static boolean apply(DiceRunRules c, ObjectNode run, String op, JsonNode args, DiceRunJudge.Answers answers)`，返回有没有改动；出错抛 `DiceRunEngine.Refusal`。
- 开工第一件事：`dice/m2-e` 最新一次提交是组长直接改的（分支路线、`Road`），**没编译也没跑测试**。先编译、跑 `DiceRunEngineTest`，坏了就在你的分支上修好，写进 PR。
- 判题进度每站一份（`judges`，键是站号，支线是 0），`judge` 是刚刚判的那一题；错过的站记进 `run.missed`，支线记 0，引擎的 `side` 会看它。
- 共用考题全部走一遍，一条不许跳。
完成：考题全过，写清跑了哪条命令。
