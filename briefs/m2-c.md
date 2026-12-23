# M2-c 发布者的配置
只写：`service/support/DiceRunRules.java`（新）；`domain/JourneyRules.java` 加字段 `diceRun`（ObjectNode，null 不输出）；`service/support/JourneyRulesValidator.java`；`service/support/JourneyInitialState.java` 的 `publicRules`；`util/JourneyReviewTexts.java`；发布校验里需要的一处接线；测试 `chengyinhub-admin/src/test/java/com/chengyinhub/business/service/support/DiceRunRulesTest.java` 和相关已有测试旁边的新用例。
**先推 `DiceRunRules` 的字段、`frozen`、`published`、`text`**（别人在等），再做校验。
做：
- 合同第 6 节的每个字段：范围、长度、默认值、去空白、去未知字段。规范化后稳定：同样的输入两次结果一样；再规范化一次不变。没写的可选项不输出。整份规则现有 16 KiB 上限，算一算 3 段支线加 6 个结局的遗憾版够不够，不够就只对带 `diceRun` 的放宽，写清楚。
- 出错的话要让不懂代码的发布者看得懂，说是哪一栏、该填什么。
- 新掷骰和老检定（`checkEnabled`）不能同时开，拦下。
- 需要知道站数、结局代码才能查的（开了掷骰的路线里有绕回走过的站 `allowLoop` 就拦下，说清是哪一站；站号按作者排的站序，不照 id 大小；`staStops`、`luckStops`、`itemStops` 不写、写 null、写 [] 三种意思不同，见合同第 6 节，来回一趟不能丢；`afterStop` 不能是终点站（可能有几个）、站号超出、`bad` 的结局代码对不上），放在现有的发布期校验里查，保存草稿时不拦。
- 支线的题复用现有玩法配置的校验，支持合同里的七种。
- 主题详情只下发 `{"enabled":true,"v":1}`：把所有会下发 journeyRules 的出口都找一遍（搜 `getJourneyRulesJson`、`publicRules`、快照下发），列成表写进 PR，每个出口一条测试，证明线索、支线答案、两版结局漏不出去。编辑器和审核后台照样看得到全文。
- 所有文字进内容审核收集器。
- 复制主题、重开一期：`endingId` 会不会变，站号会不会变，会的话怎么跟着变。
- **没有 `diceRun` 的配置，规范化的输出逐字节不变**，用几份现有测试里的配置做对照测试。
- 合同后来加的配置：`afterChapter` + `afterKey`（章 id 和正文段落的 key，有就优先。段落 key 只在一章里不重复，两个一起认；没写章就只在那一站到下一站之间找；发布时找不到就拦下。测试要有两章同名 key）、`itemStops`、排序题自己的 `word`（1～6 个字，进内容审核，从下发的题面里拿掉）。校验、冻结、审核都要认。
