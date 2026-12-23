# M2-d 接到现有的走站、答题、结局
只写：`TopicRouteRuntimeServiceImpl` 里现有方法的接线点（每处只加一两行，调用集中写在一个新的私有方法里）；`PlayJourneyStoryServiceImpl` 的结局出口；建局判断 `journeyConfigured` / `JourneyTemplateProbe` 里「只开了掷骰也要建局」的一处；测试 `chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/DiceRunWiringTest.java`。
M2-b 同时在同一个类里加 `diceRun*` 新方法，你不要动他那一块。`State.diceRun` 字段归 M2-b，规则归 M2-e，配置归 M2-c，先写替身。
**动手前先在 PR 正文列一张接线表：文件、方法、行号、加什么、为什么、没开掷骰时会不会多一次查询或写入。**
做：
- 答错：找出 `recordMistake` 的所有调用方，和「答错但不走它」的玩法，列表对应到合同里的题型（`choice image spell order match sorting estimate`；拍照、罗盘、留言、剧情选择不算）。有掷骰的局调 `DiceRunEngine.wrong`，不走老的扣血；没有的照旧。同一次提交重放不许多扣。
- 到站：`advance` / `advanceLinear` 成功时，在同一次写回里调 `DiceRunEngine.stop`。这一站有没有答错过、是不是跳过离开的、是什么题型，从服务器自己的记录里取，不信手机。重放不许多扣。站号调 M2-b 的 `diceRoad(session, state, run)` 取（没推就先放空壳），不自己数；下一站和走完没有，用 `advance` 之后的状态算成 `DiceRunEngine.Road` 传进去，不许数站数。有分支的路线要有测试。
- 有掷骰的局还没掷开局、没分点就来到站：回 `DR_NEED_UPDATE`，文案请玩家更新小程序。没有掷骰的老局永远不会遇到。
- 老的站末回血、换章休整、力竭，对有掷骰的局都不起作用。
- 结局接口：有掷骰的局，结尾没掷完以前不给结局内容，只回「还没掷」；掷完在原来的返回里多一个 `dice` 字段，内容就是合同里的 `ending`；`replace=true` 时原来的文字段不下发，图照给。没有结局章的主题也要能给两版收尾。
- `echo`：从本局已登记的选择里取玩家选过的那句原文。`card`：编号用现有的完成编号或证书号，没有就用局号后六位；日期用完成时间。
- 完成奖励、奖章、统计发放的时机不变，不因为结尾没掷就卡住。
- 急停打开时，以上全部不起作用。
- `answers` 由你存：每一站答对或选完、到站成功的那一次写回里，把玩家交的那份原样存进 `run.answers`（`{stop,nodeId,kind,payload}`，每站一条，单条超过 2000 字存 null，照片和留言只存有没有）。跳过的 payload=null。只在有掷骰的局里存，不建表。
- `DiceRunEngine.stop` 收 `Road`，传走完这一站以后的；走到终点站那一次不扣体力。
- 合同后来加的，由你接：`echo[].after`（选完以后已经给玩家看过的正文，从这一局冻住的分支里按走过的步取，没走到的不下发）；`words`（排序题答对以后的大词）；到站时 `clean` 要看 `run.missed`；答错、到站以后调一次 `DiceRunExtras.after`（M2-g 写，没到先放同名空壳）。逐项判题全对以后玩家会照现有接口把整份交上来，那一次不再扣、不再算错。
