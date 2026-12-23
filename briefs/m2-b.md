# M2-b 接口和写入
只写：`TopicRouteEngine.State` 加一个字段 `diceRun`（ObjectNode，为空不序列化，老局的 state_json 一个字节都不变）；`ITopicRouteRuntimeService` / `TopicRouteRuntimeServiceImpl` 里新增 `diceRun*` 方法（集中放一处，不改旧方法）；`ApiPlayCheckController` 新增合同第 1 节的 9 个接口；新测试 `chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/DiceRunRuntimeTest.java`、`…/web/controller/api/ApiPlayDiceRunTest.java`。
先读懂现有的 `roll / reroll / settle / rest / commitCheck / commitJourneyAction / requireCheckSession / persistStateCas / genericPlayer`，沿用同一种「先登记动作、唯一键挡重复、按版本号写回」的办法。规则全部交给 M2-e 的 `DiceRunEngine`，这里不写第二份。
要点：
- 动作号由服务器拼：`dr:start`、`dr:points`、`dr:roll:mid`、`dr:reroll:mid`、`dr:accept:mid`、`dr:heal:<what>:<seq>`、`dr:deed:<stop>`、`dr:side:<seq>`。重复的请求回**当前**整份状态，不重掷、不多扣。
- 两台手机同时掷：后到的那个撞上唯一键，回先到的结果；撞上版本号，回 `DR_CONFLICT`。两种都要有测试。
- 别人的局、不存在的局都回 `DR_NOT_YOURS`。先查归属，再查别的。
- 「走完没有」只看现有走站引擎：走到任何一个终点站，本局变成 COMPLETED，就是走完；不许数站数。`DiceRunEngine.Road`（stops、now、over）每次从 `TopicRouteEngine.State` 现算。站号是这一站在全部站里的固定序号，和现有站点列表同一个顺序。有分支、骰子那一站被绕过、几个终点站，各写一个测试。
- **站号照合同第 3 节**：`dr:start` 写回时把作者排的站序存进 `run.order`，放一个方法 `diceRoad(session, state, run)`，别人都调它。测试：分支路线站 id 大小和作者顺序相反；玩到一半删掉前面一站。
- 走到终点站本局会变成 COMPLETED，结尾那一掷仍要能掷：掷骰接口接受 RUNNING 和 COMPLETED，别的状态回 `DR_ENDED`。写回时不许把 COMPLETED 改回 RUNNING，也不许再发一次完成奖励。
- `start`：没有局就照现有办法建局，建局时冻结。查清楚建局时快照怎么冻、`journeyRules.diceRun` 有没有跟着进去、只开了掷骰（没开检定和属性）的线性主题会不会建局；不会的话写清楚要改哪里，由 M2-d 改。
- `deed`：这一站的题有没有没看过的提示，调 M2-f 的 `DiceRunHints.available`，不信手机。
- 组队局、通用个人局：`enabled=false`。查清双人票、四人票是各开一局还是共用一局，写进 PR。
- `state` 只读，绝不建局（出发页会调它问「有没有一局没走完」）；`road` 里的 `nodeId`、`chapterId` 从快照和走站状态取，`answers` 从 `run.answers` 取（M2-d 存）。
- 急停参数 `play.diceRun.bypass`，用现有的系统参数服务读，读不到当关。
- 合同第 2 节的文字字段（`say clue miss side ending`）按时机下发：没到时候的不出现，也不暗示。`{pet}` 换成名字。支线的题要去掉答案，复用现有玩法的安全下发和判题；判题类型太多做不完就先做 `story`、`choice`、`spell`，其余写进 PARTIAL。
- 现有的 COMPLETED 之后的读接口、老的检定接口、返回形状不许变。
- 合同后来加了三个接口：`check`、`hint`、`item`，接口和登记动作由你写，规则调 M2-g 的 `DiceRunExtras.apply`（还没有就先写同名空壳，合并时丢掉）。动作编号用 `dr:check:<stop>:<seq>`、`dr:hint:<seq>`、`dr:item:<do>:<stop>`，天然挡重复。
- `start` 没传 `pet`：读会员选过的那只，再没有就是 `peng`。会员表的读法由 pets5 组提供，先留一个方法，默认回 null。
- 双人票、四人票每人各开各的一局。
