# r17 R3A — 计分切换 + 指认限次 + 反应式效果 + 埋点时钟

分支:chengyin `feat/r17-R3A`(自 `origin/integ/r17` b6820bab)。chein-app **没有改动、没有开分支**(原因见「客户端」)。

## 逐项状态

「复现」= 新测试放到未改的 `integ/r17` 代码上跑(只补测试编译 / 注入要的空字段和空方法,行为不动)确实失败。

| # | 项 | 复现 | 状态 |
|---|---|---|---|
| 1 | L09 计分切换 | 是 | FIXED |
| 2 | L09 指认限次 | 是 | FIXED |
| 3 | L11 多槽指认绕过限次 | 是 | FIXED |
| 4 | L09 提示价格 | 是 | FIXED |
| 5 | L13 反应式效果可刷 | 是 | FIXED |
| 6 | L04 时钟偏差无上限 | 是 | FIXED |

### 1 计分切换
- 开局时服务端在冻结快照根层盖 `answerScoringVersion: 1`(首局、线性局、重玩局、带队 / 共享场次)。上线前已开的局没有这个键,免费重答到结束;重进不会补盖。已经走过站、现在才补建状态的线性局也不盖。
- 收不收代价只问一处:`AnswerCostReader.charges(session)`。判题(−15 / 冷却 / PICK 限次)、节点列表 `answerCost`、看答案门槛、提示回包 `scoreCap`、成绩明细、完成明细都用它。
- 答错只数开局时间之后的;开局时间未知 = 一条都不数,SQL 里的「不限时间」分支已去掉。
- 总开关:见「配置」。
- 线上老小程序和 chein-app 上线线只读 `puzzleScoreCap`,现在它等于真能拿到的分(原来一直显示 100)。不收代价时不下发 `answerCost`,新客户端回到原来的本地冷却。
- 顺带发现并修正:
  - **个人任务局(`gameplayRuntime.quests`)会被永久卡住**:这种局答对只记到达、没有解谜分,「看答案」被服务端拒(409),而 L09 仍按「选项数 − 1」限次。现在这种局不收代价。
  - 答对回包 `wrongDeduction` 原来是「次数 × 15」,超过底分保护后与实扣不符;现在是实扣分。

### 2 指认限次
- 机会数只有一个函数:`AccusationTemplateSupport.allowedTries`。判题、会话视图、公开投影、结案结论都用它;1–2 次只对带版本号的快照生效,老快照 `maxTries: 0` 仍不限次。
- 站内玩法局(`game_runtime_session`)开局时从所属路线局 / 共享局抄版本号;没有路线局的单独玩法不带版本号,保持不限次。
- 发布闸(`TopicRoutePublicationCompiler`、`GameplaySupportMatrix`、小程序作者页)与判题一致:指认题可写 0(= 2 次)、1、2;写 3 以上拒;普通问答仍必须免费重答。

### 3 多槽指认
- `submitAccusation` 改用同一个函数;`slots + maxTries 0` 在带版本号的局里第 2 次错即收场。
- `closeHint` 只在「有限次、还能再指、不是重试局」时给。不限次的老快照不再给;失败重试清零次数,但提示不重来。

### 4 提示价格
- 到站免费只送文字 / 图片 / 位置线索。第一层是 ANSWER、LETTER、DIGIT、POOL_TRIM,或被标成部分答案 / 答案级时,没有免费层,后面的层也不顺延。
- 只有带版本号的局有到站免费;老局价格不变。局中关总开关也不涨价。

### 5 反应式效果
- 引擎只对服务端判定的 `KIT_PASS / KIT_FAIL / HINT_REQUEST` 执行效果;客户端能问的六个触发点只写 `memory.*`,老快照里已写的效果也不执行。
- 保存闸拒绝在客户端触发点写效果;发布门新增 `CLIENT_EFFECT`,拦早先已存下的主题。
- `nodeId` 必须在本局路线里或属于本主题,否则返回 `reactiveLine: null`。
- 没有局时只读已上架主题,且优先读发布快照(改了还没发布的台词也读不到)。

### 6 埋点时钟
- `clientNowAtSend` 的校正封顶 ±24 小时;落库的原始时间不得早于 14 天 + 24 小时前、不得晚于 24 小时 5 分钟后。
- 原始时间不改写,重放仍按幂等键确认。手机快慢超过 24 小时的事件会被拒收(`TIME_WINDOW`)。

## 配置(只写说明,没有提交 SQL)

| sys_config 键 | 缺省 | 含义 |
|---|---|---|
| `play.answer_cost.enabled` | 没有这一行 = 开(只对带版本号的局) | `false / 0 / off / no` = 关:答错代价、冷却、限次、看答案门槛立即停。关着时开的新局不盖版本号,再打开也不补收 |

开关对**指认限次**只影响之后新开的玩法局;已经开着的指认局保持开局时的次数。

## 合同变化(只增或收紧,没有删字段)
- 冻结快照新增 `answerScoringVersion`(服务端内部)。
- `puzzleScoreCap`、提示回包 `scoreCap`:收代价的局里扣掉已答错的部分。
- `answerCost`:不收代价的局不再下发。`answerGate.unlocked`:老局恒为 true。
- 反应式 lint 新增 `CLIENT_EFFECT`;`docs/design/reactive-content-api.md` 已同步。

## 客户端
- 小程序:只改作者页发布检查一行(`pages/publish/utils/publish/gameplay-support-matrix.js`)+ 测试;没有碰 `pages/play/index.js`。
- chein-app:核对了上线线 `origin/ui/batch-team-1222`,它读 `puzzleScoreCap` / `scoreCap`,值由服务端给,不用改。没有 Swift 改动,因此也没有编译。

## 测试

| 范围 | 结果 |
|---|---|
| GitHub CI `selected=backend`,run 51084206595(提交 81b3d30f) | **红**:20792 跑,1 失败,677 跳过。唯一失败 `AdvancedPhotoOrchestrationTest.externalAuthorityEpochChangeKeepsOriginalResultWithoutAnyLocalGrant`(拍照审核);在本车道开工前的 `integ/r17` b6820bab 上同样失败,不在六项范围内,没有改。它让后面的 CI 步骤(隔离启动、迁移 IT 等)没有执行 |
| GitHub CI 首次,run 51081423656(提交 24ba3be3) | 红在编译前的迁移台账自检(`SQL inventory is unsafe`,`sql/` 归别的车道);集成分支合入 SQL 修复后这一步已过 |
| 本地后端全量(不含 `*MyBatisTest`,提交 24ba3be3) | 19842 跑,4 失败:3 条在 b6820bab 上同样失败(上面那条、`PlayTeamSeatAndScopeTest.aLeaderWhoseHandOver…`、`CoopSettlementPayoutTransactionTest.migrationUniqueKey…`),1 条 `CombinedSurefireRuntimeProbeTest` 要求由 surefire 启动,本地用的是直接启动器。后三条在 CI 通过 |
| 新测试放到 b6820bab | 六项都复现(35 例失败,另有 1 例是上面的既有失败) |
| 小程序全量单测(提交 24ba3be3) | 21984 跑,2 失败,都在 b6820bab 上同样失败(`pages/play` 25KB 余量、Skyline 分支登记表);更新到 81b3d30f 后这两个文件与包体守卫、作者页检查共 32 例全过 |
| `skyline-webview-equiv.js --base origin/r16-z25` | PASS |
| `ci/api-existence-gate.js` | A=0 |

集成分支在本车道 CI 期间已合入这六个提交(0c4d91f6),本分支随后快进到 `integ/r17` 81b3d30f,没有改写历史。

新增 / 改写的测试:
- 1:`ApiPlayProgressCompletionTruthTest`(老局、无个人局、起点未知、个人任务局、总开关、实扣分)、`R17R3AScoringViewTest`(两端字段、看答案门槛、提示最高分)、`AnswerCostReaderTest`、`TopicRouteRuntimeServiceImplTest`(盖章三例)、`PersonalGameplayRuntimeServiceTest`(重玩)、`GameSessionRuntimeServiceImplTest`(场次)
- 2:`AccusationTriesPolicyTest`、`AccusationRuntimeReceiptTest`、`AdvancedGameRelaxTest`、`GameplaySupportMatrixTest`、`gameplay-support-matrix-ui.test.js`
- 3:`DeductionFinaleR17Test`(三例)、`AccusationRuntimeReceiptTest.slottedAccusationFailsAfterTwoTriesAndRetryGivesNoCloseHint`
- 4:`PlayHelpLadderV2Test.answerAndLetterLevelsAreNeverGivenAway`、`R17R3AScoringViewTest`(两例)
- 5:`ReactiveLineServiceImplTest`(50 次、服务端触发点、别的主题的站、草稿)、`ReactiveRulesValidatorTest`、`ReactiveLintTest`
- 6:`ApiAnalyticsControllerTest`(伪造时钟、差几小时、封顶)

按新规则改的旧断言:`PlayHelpFrozenNodeConfigTest`(无版本号的局第一层按标价)、`GameplayTemplateSlotRuntimeTest`(首局快照多一个版本号)。

## 已知边界
1. **不收 D1 代价的新局**:没有个人状态的老式线性主题(没有局可以盖章)、个人任务局、组队共享局。前者要收需先给它们建局;后两者没有解谜分可扣。要不要扩大请业主定。
2. 局打完后再切总开关,重看成绩明细会按当前开关重算答错扣分,可能与当时落库的分差一个扣分;落库分不变。
3. 局中关掉再打开总开关,关着期间的答错会计入。
4. 需要 MySQL 的 `*MyBatisTest` 本地没有跑,由 CI 覆盖;独立的迁移 IT 步骤因上面的既有失败没有执行。

## Self-check 1–9

| # | 结论 | 证据 |
|---|---|---|
| 1 业主决定 | PASS | 未碰剧情文本、音乐、支付、页面;D1=C 对新局照收 |
| 2 新行为默认关 | N/A(任务指定) | 任务要求没有这一行 = 对新局开;上线时已开的局不受影响 |
| 3 老客户端 | FIXED | 老局免费重答;`puzzleScoreCap` 与判题一致;机会用完仍带 `answerWrong` 让老小程序亮揭示 |
| 4 写接口 | PASS | 没有新写接口;`nodeId` 归属已校验;显示价 = 扣费价(同一判断) |
| 5 两端一致 | PASS | 两端读同一批服务端字段;没有新价格 |
| 6 Skyline | PASS | 没有 wxml / wxss 改动;`skyline-webview-equiv.js --base origin/r16-z25` PASS |
| 7 包体 / 棘轮 | PASS | 没有调任何上限;`package-graph-shipped` 通过 |
| 8 网络边界 | PASS | 开关 / 局 / 站点读失败都按「不收、不锁、不给台词」处理,没有新离线缓存 |
| 9 测试 | PASS | 见上 |

没有动:`sql/`、`ci/`、组队暂停、赠送、第二条路线折扣、`pages/play/index.js`。没有部署,没有碰生产。

## 中文总结

六项都是真问题,都已修好并有测试。新开的局按 D1 收代价,上线前已开的局免费重答到底,`play.answer_cost.enabled=false` 随时可关。指认(含多槽)在新局里固定 1–2 次,发布检查与判题一致。答案和首字提示不再白送,进行中的局不变价。客户端反复触发不能再刷计数 / 好感 / 标签,草稿台词读不到。埋点时钟最多校正 24 小时。后端 CI 还有 1 条既有的拍照审核用例失败,需要它的车道处理。
