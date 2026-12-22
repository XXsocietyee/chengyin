# 城市定向 · 玩家反馈闭环 / 监控评审（cloud-6 feedback-loop）

> 只读评审。基线：`origin/r16-z25` @ `84a0ff43`（下个版本）；对照 `origin/master` @ `8026a0c9`（线上）。没改代码，没碰生产。
> 行号对应 r16-z25，带 **[LIVE]** 的同样影响 master（已用 `git show origin/master:` 核对过）。

## 执行摘要（10 行）

1. 今天的「carol 章末卡死」只能靠玩家截图发现，原因很简单：**卡住不算错误**。真实根因（`555a1157`，只在 r16-z25）是故事流在未完成的树站截断后**什么可点的都没有**，不是点了没反应。现有遥测只在抛异常或玩家主动点击时才产生信号，所以什么都没发。**线上 master 仍然是这个状态 [LIVE]**。
2. 客户端错误只写进微信实时日志（`utils/client-error.js`），每次启动最多 10 条，没有后端落库、没有计数、也没有告警。线上 release 版本里，它是唯一的运行时信号。
3. 埋点队列 `p3_analytics_queue_v1` 有一个**整批毒丸**问题：只要一条事件被服务端拒（版本不在白名单、手机时钟快 5 分钟以上、在队列里放了超过 14 天），整批都会失败，而且会一直失败。队列满到 100 条后，之后的新事件全部静默丢弃。**[LIVE]**
4. 章节层面没有任何事件：进章、章末屏出现、点了「继续」、点了没反应，一个都没有。`continueChapterGate` 有两处直接 `return`，玩家怎么点都没有一点痕迹（`pages/play/index.js:5032/5035`）。**[LIVE]**
5. 服务端白名单里有 `play_start` / `route_finish`，但客户端从来不发（客户端白名单里也没有），所以「开局 → 完局」这条主漏斗现在是空的。
6. 后端已经有完局问题反馈接口（`/api/play/feedback/submit`、`play_run_feedback` 表），但小程序里**一个调用方都没有**，后台也没有读的页面。玩家写下来的问题没有地方去。
7. 游玩中唯一的上报口是提示面板里的「这一站有问题」。它只覆盖站，不覆盖章末、过场和结局；分类里也没有「卡住 / 点了没反应」。
8. 服务端其实已经有足够的数据，不用新建表就能发现卡死：`topic_route_session`（status / update_time）、`topic_route_action`、`photo_check_intent`（UNKNOWN / IN_FLIGHT）。通知渠道也已经有了：`AlarmService` 推送钉钉 / 企微 webhook。**唯一缺的是巡检任务**，`AuditBacklogMonitorTask` 可以直接照抄。
9. 建议最小改动：新增 6 个事件（chapter_* / tap_dead / kit_fail / verdict_wait）、5 条告警规则（3 条可以只靠服务端数据）、一页运营看板（复用 `biz_event_log` 加若依后台 `business/analytics`）。
10. 参照 Sentry「Rage/Dead Click」+ Duolingo「Report a problem」+ Steam 的退款原因：哑点击要自动采集，玩家可以在任何一屏举报，退款时必须选原因，这些都要回流到内容版本。

---

## 第二轮复核补正（同一日 05:08 UTC 再次触发，对照代码逐条核对）

上一轮的结论大体都站得住。下面是更正、补充的证据，以及新发现的问题。上面 P0–P2 和 Schema 的编号不变。

### C1 更正：通知渠道已经有了，P0-3 比原先估计的更省事 [LIVE]
- **位置**：`chengyinhub-system/.../service/impl/AlarmService.java:18-48,104,109`（钉钉 / 企微 webhook，带 10 分钟节流，另有失败兜底 webhook，没配置时退回写 error 日志）；`AuditBacklogMonitorTask.java:60` 已经在调用 `alarmThrottled`。Quartz 失败、HTTP 5xx、5xx 率和照片识别失败也都接了同一个 `AlarmService`（`QuartzFailureAlarmConfig`、`RuntimeFailureAlarmFilter`、`MetricsProbeTask:50-54`、`PhotoCheckVisionService:121-184`）。
- **影响**：上一轮写的「需要新接通知渠道」是错的。P0-3 只需要写一个巡检任务，工作量降到约 **0.5–1 天**。剩下唯一的前提是生产上已经配好 `alarm.webhook`，这一点要问用户，本次没有生产权限，无法核实。

### C2 新增 P0：今天的根因是「故事流画到底，却没有可点的东西」，章末哑点埋点抓不到这种情况 [LIVE]
- **位置**：`chengyinhub-xcx/pages/play/index.js:4333-4352`（故事流在第一个未完成站 `break`；只有 kit、`_isStoryGame` 站和这次修复新加的 carol 分支 `:4351` 会放入口卡，**其他情况直接截断，后面什么都不放**）。`555a1157` 和 `7378f8a1`（章末「轻点 · 去下一站」）都**不在 origin/master 上**（已用 `git merge-base --is-ancestor` 核对）。
- **为什么要紧**：P0-2 的 `chapter_continue_tap` / `tap_dead` 只能抓到「点了没反应」，而今天的玩家**根本没有东西可点**。非 carol 路线只要遇到「站有坐标、kit 没内联」，走的还是同一个 `break` 分支，同类问题还会再出现。
- **修法**：在故事流组装完成后加一个**渲染不变量**。条件是：非只读，本章还没结束，并且最后一项不属于 `kit / game / journeyCheck / stop / chapterEnd` 这些可操作的类型。满足时发一次 `flow_dead_end`（字段：`topicId, runId, chapterId, nodeId, lastKind, look`；按 runId+chapterId 去重），同时写一条 `reportClientError('dead_end', …)`。这一步只记录，不改变任何行为。再配一条单测：用 `sql/draft_20261212_xmas_routes_popular.sql` 里第 2 章的数据，断言修复前会触发、修复后不会触发。
- **告警**：R2 增加 `flow_dead_end`，**只要出现 1 次就告警**（这条不变量正常情况下应该恒为 0）。
- **工作量**：0.5 天。**置信度**：高（根因来自 `555a1157` 的提交说明，截断代码已逐行核对）。

### C3 新增 P1：`client_perf` 的属性全部被清空，体验版真机自报的数据是空的
- **位置**：`chengyinhub-xcx/pages/playkit/utils/perf-probe.js:77-84`（指标平铺在顶层，没有包进 `properties`）；`utils/analytics.js:207-216`（`sanitizePropertiesJson` 只读 `payload.properties` 或 `propertiesJson`）。
- **结果**：`lagMax / sdMs / lay / kit / errs` 全部序列化成 `{}`，服务端只收到 `bizType=play_perf` 和 `bizId`。体验版里「卡顿」和「本地错误」这两类信号，实际一条都没有到达后端。
- **修法**：改成 `analytics.track('client_perf', { bizType, bizId, properties: {…} })`，并补一条契约单测。`errs` 是自由文本，应改成错误计数，或者只保留错误码。
- **工作量**：0.2 天。**置信度**：高。

### C4 新增 P1：kit 分包加载失败 3 次后照样标记「已就绪」，而且没有任何记录 [LIVE]
- **位置**：`chengyinhub-xcx/utils/play-boot.js:38-43`（`loadKit` 重试 3 次后调用 `done()`，把 `kitReady` 设为 true）。
- **为什么要紧**：这正是「kit 失败循环」最可能的源头。分包没加载下来，界面却显示可以玩，后面的点击全都没有效果。
- **修法**：最后一次失败时，先发 `kit_fail{code:'subpkg_load', attempt:3}`，再调用 `reportClientError`。后续是否改成显示「重试」按钮另开工单处理，本次只建议先能看见。
- **工作量**：0.2 天。**置信度**：高。

### C5 新增 P1：客服工单表同样是孤儿：只能写入，后台读不到，小程序也没有调用方 [LIVE]
- **位置**：`chengyinhub-admin/.../api/ApiSupportController.java:21,28`（`POST /api/support/ticket`，类型包括 consult / refund / complaint / report）；`CmsSupportTicketMapper.xml:7` 里只有 insert；`git grep "api/support" -- chengyinhub-xcx chengyinhub-ui` 零命中。暂停站上「如需退款请联系平台客服」只是一行文字，没有按钮（`pages/play/index.wxml:1903`）。
- **修法**：和 P1-1 合并处理。游玩页菜单里的「遇到问题」做两件事：直接提交 `support/ticket`（type=consult，附上 topicId / chapterId / nodeId），再用 `open-type="contact"` 进入客服会话。若依后台加一页工单列表，提供「处理中 / 关闭」两个按钮（状态 0/1/2 在建表时已经定义好了）。
- **工作量**：1 天。**置信度**：高。

### C6 补充：R4（判定卡住）可以先只靠服务端实现，不必等新版本
- **位置**：`chengyinhub-admin/sql/migration_photo_check_intent_20261023.sql:5`（状态 PREPARED / IN_FLIGHT / UNKNOWN / RESULT_READY / APPLIED，带 `updated_at`）；`game_runtime_session` 有 `(status, deadline_at)` 索引（`migration_20260822_advanced_game_runtime.sql`）。目前没有任何任务扫描这两张表。
- **修法**：把巡检合并进 P0-3 的同一个任务：`photo_check_intent` 中 `state IN ('IN_FLIGHT','UNKNOWN')` 且 `updated_at` 早于 2 分钟前的记录、`game_runtime_session` 中 `status=0` 且 `deadline_at` 早于当前时间的记录，计数后告警。R4 因此变为「服务端为主，`verdict_wait` 为辅」。
- **置信度**：中高（表结构已核对；`UNKNOWN` 是否本来就会长期停留，需要先看一下生产上的分布，由用户执行）。

### C7 小更正
- P0-1 的「永久卡死」需要区分两种情况。**时钟偏差超过 5 分钟**时，每一条事件都会被拒，所以真的是全部失明。**白名单版本差**时，只有含新事件名的那一批会被反复拒收，后面的批次仍然能送达（`drain` 的 `attempted` 会跳过已经试过的事件），但同批里另外最多 49 条正常事件会和它一起永远滞留。修法不变。
- 全仓都**没有使用** `wx.reportEvent`、`wx.reportMonitor`、`wx.reportPerformance`。`pages/roam/index.js` 里的 `_reportEvent` 是页面自己的方法，不是微信 API。
- `onHide`（`pages/play/index.js:1342`）不发任何事件。建议补一条 `play_hide{chapterId, nodeId, msOnScreen}`，R1 可以用它区分「切到后台」和「停在页面上不动」。

### 更新后的告警清单（替换上面 R1–R5 的优先级）
1. **R1 节点停滞**（服务端，可以先上线）
2. **R2' 故事流死胡同 `flow_dead_end` 出现即告警**加章末哑点（客户端，跟下个版本）
3. **R3 动作失败循环**（服务端，可以先上线）
4. **R4 判定卡住**：`photo_check_intent` / `game_runtime_session` 超时（服务端，可以先上线）
5. **R5 管道失明**：高峰时段 30 分钟内没有 `stage_enter`，或者 `wx.reportMonitor` 的错误计数超过基线 3 倍

---

## P0

### P0-1 埋点队列整批毒丸，会在用户无感的情况下永久卡死 [LIVE]
- **位置**：`chengyinhub-admin/.../api/ApiAnalyticsController.java:233-283`（`validateBatch` 碰到任何一条不合法就让整批返回 error）；时间窗 `:41-42`（`MAX_EVENT_AGE_MILLIS` 14 天，`MAX_FUTURE_SKEW_MILLIS` 5 分钟）；客户端 `chengyinhub-xcx/utils/analytics.js:239`（`occurredAt` 用的是手机本地时钟）、`:296-340`（失败的那批留在队列里，下次再发同一批）、`:359`（`queue.length >= MAX_QUEUE` 时 `track` 直接返回 false）。
- **为什么要紧**：有三种常见情况会让一个玩家的埋点**永久**断掉，而且没人看得到：① 手机时钟比服务器快 5 分钟以上；② 小程序新版本先上线、后端 jar 还没发（AGENTS 写的是「攒着和后端 jar 一起部署」，两边总会有时间差），新事件名不在服务端白名单里；③ 有事件在队列里放了超过 14 天。每次失败只返回一个 `code≠200`，客户端什么都不记。所有漏斗和下面提到的新告警都依赖这条管道。
- **修法**：服务端逐条校验：不合法的事件计入 `rejected[]` 并返回原因码，合法的照常落库，`accepted` 数等于真正入库的条数。客户端把被拒的事件按 key 出队（不再重试），再上报一条 `analytics_reject` 计数（只带原因码）。`occurredAt` 再附一个 `clientNowAtSend`，服务端按差值修正时钟偏移，不再整条拒收。
- **工作量**：后端 0.5 天，客户端 0.5 天，加单测。**置信度**：高（机制是读代码确认的）；实际有多少用户受影响需要到库里数 `biz_event_log` 每人最后一条事件的时间分布。

### P0-2 章末 / 过场没有任何事件，卡死对后台完全不可见 [LIVE]
- **位置**：`pages/play/index.js:5031-5036`（`continueChapterGate`：`if (this._chapterReadCursor) return;`、`if (this._leadHolds(...)) return;`，静默返回）；`:4971`（`showChapterGate` 有多个提前 return）；`:9749` / `:10695`（`_openFinale` 被 `_xmasFinale` 接管，`pages/play/utils/xmas-play.js:207`）。客户端白名单 `utils/analytics.js:12-109` 里没有任何 chapter 级事件。
- **为什么要紧**：今天出事的正是这个位置。玩家停在章末，反复点「继续」都没有效果，客户端和服务端都没有留下一条记录。实时日志也抓不到，因为它没抛异常。
- **修法**：增加 `chapter_end_shown`、`chapter_continue_tap`（带 `blocked` 原因码：`read_cursor` / `lead_hold` / `gate_end_only` / `none`）、`chapter_enter`。在每个静默 `return` 前补一行 `_chapterEvent('chapter_continue_tap', { blocked: '…' })`（只记事件，不改行为）。同一屏内同一个原因 3 秒内被点 3 次以上，额外发一条 `tap_dead`。字段见下面的 Schema。需要同步加进两边的白名单（要先修 P0-1，否则会撞上 ②）。
- **工作量**：1 天（客户端埋点 + 两边白名单 + 契约单测）。**置信度**：高。

### P0-3 没有任何「玩家卡住」的服务端巡检和通知 [LIVE]
- **位置**：数据已经有了：`chengyinhub-admin/sql/migration_20260823_topic_route_graph.sql:25`（`topic_route_session`：`status`、`current_node_id`、`completed_at`、`update_time`）、`:48`（`topic_route_action`：`outcome_code`、`create_time`）。模板：`chengyinhub-system/.../task/AuditBacklogMonitorTask.java:53-65`（Quartz 每 30 分钟跑一次：先写 `log.warn`，再调用 `alarmService.alarmThrottled` 推送 webhook，见第二轮补正 C1）。
- **为什么要紧**：不用新建表，也不依赖客户端，就能在玩家发截图之前发现「同一节点上有 N 个活跃局超过 X 分钟没动」。~~不过现在连 AuditBacklogMonitor 也只是写日志，没有接任何通知渠道~~（第二轮更正：其实已经接了 `AlarmService`，见 C1）。
- **修法**：新增 `playStuckMonitorTask.run()`（照 `migration_audit_backlog_monitor_job.sql` 的写法插一条 `sys_job`），每 10 分钟查一次 `status` 为进行中、`completed_at IS NULL`、`update_time` 在 20–240 分钟之前的局，按 `(topic_id, current_node_id)` 分组。超过阈值就调用现成的 `alarmService.alarmThrottled("monitor.play.stuck", …)` 推送（生产上 `alarm.webhook` 是否已经配置，需要用户确认；地址**不进公开仓**），并写一条 `business_audit_event`。告警规则见 R1 / R3。
- **工作量**：1–1.5 天（SQL + 任务 + migration + 单测；webhook 需要用户提供并在生产配置）。**置信度**：高（字段已核对）；20 分钟这个阈值需要用 P0-2 的数据来校准。

---

## P1

### P1-1 后端完局反馈接口是孤儿：没有客户端调用方，也没有后台读页面
- **位置**：`chengyinhub-admin/.../api/ApiPlayFeedbackController.java:26,36`（`/api/play/feedback/submit`）、`chengyinhub-system/.../support/PlayRunFeedbackService.java:53-119`、`chengyinhub-admin/sql/migration_20261109_play_run_feedback.sql`。`git grep "feedback/submit" -- chengyinhub-xcx chengyinhub-ui` 零命中（r16-z25 和 master 都是）。
- **为什么要紧**：服务端已经做好了归属校验、幂等、内容安全和版本冻结，是现成的「玩家写一句话」通道，但没有开放给玩家。而且它要求带 `runId`，卡在章末、拿不到完局的玩家正好是最需要它的人。
- **修法**：在章末屏和完成屏的角落放一个小入口「遇到问题」，复用 `cy-option-sheet` 选 PLACE / QUESTION / OTHER 后调用这个接口（`runId` 就用当前局的 session id，局没结束也可以提交，服务端只校验归属）。若依后台加一张只读列表，按 `topic_id` 和 `content_revision_id` 分组。
- **工作量**：客户端 0.5 天，后台页 0.5 天。**置信度**：高。

### P1-2 「这一站有问题」只在站内出现，分类里也没有「卡住」 [LIVE]
- **位置**：`pages/play/play-help.wxml:28`（只在提示面板里出现）；`pages/play/utils/stage-events.js:13-18`（`ALT_MATERIAL / NOT_FOUND / UNREADABLE / LOGIC_ERROR`）；服务端 `hasStageIssueKind` 会拒绝其他取值（`ApiAnalyticsController.java:270`）。
- **为什么要紧**：章末、过场、结局和 carol 花环 / 圣诞卡这几屏都没有上报口。就算玩家想举报，也只能选「题目逻辑有误」。
- **修法**：新增分类 `STUCK`（客户端和服务端 `STAGE_ISSUE_KINDS` 同时加）。在章末 / 结局屏的同一个位置复用 `reportStageIssue`（`bizType` 改为 `topic_chapter`）。
- **工作量**：0.5 天。**置信度**：高。

### P1-3 客户端错误只进实时日志：有上限、没有计数、没有告警 [LIVE]
- **位置**：`chengyinhub-xcx/utils/client-error.js:4,20-35`（`MAX_REPORTS = 10`，同一条消息只报一次，只调用 `getRealtimeLogManager().error`）；`app.js:169-173`。全仓只有 `app.js` 调用了它，网络失败（`pages/play/utils/play-net-fail.js`）和 kit 失败都没有接入。
- **为什么要紧**：实时日志适合事后按 openid 或页面去查单个玩家（官方文档：[实时日志](https://developers.weixin.qq.com/miniprogram/dev/framework/realtimelog/)、[wx.getRealtimeLogManager](https://developers.weixin.qq.com/miniprogram/dev/api/base/debug/wx.getRealtimeLogManager.html)），但它不能聚合，也不能告警。微信官方的聚合告警渠道是 [wx.reportMonitor](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/report/wx.reportMonitor.html)（在 We分析 / 运维中心「业务数据监控」里配置阈值告警），本仓库没有使用。
- **修法**：① 在 `reportClientError` 里，除了写实时日志，再调用一次 `wx.reportMonitor('<监控项ID>', 1)`，按 kind 分 3 个监控项（error / rejection / net_fail），在 We分析后台配置告警接收人。② 给实时日志加 `setFilterMsg(topicId)`，排障时可以按路线检索。③ `play-net-fail` 和 kit 失败也接入同一个函数。
- **工作量**：0.5 天（加上在后台配置监控项）。**置信度**：高（API 的用法和配额以官方文档为准，本次没有重新拉取文档核对）。

### P1-4 主漏斗的起点和终点是空的：`play_start` / `route_finish` 没人发
- **位置**：服务端白名单 `ApiAnalyticsController.java:134-135` 里有这两个事件；客户端 `utils/analytics.js:12-109` 里没有，`track` 会直接丢弃；全仓也没有调用方。另外 `play_arrive_success` / `play_arrive_fallback` 在客户端白名单里，但也没有调用方。
- **为什么要紧**：没办法回答「carol 开局多少人、在第几章流失」这类问题。`node_abandon` 只覆盖主动退出的情况。
- **修法**：在建局回执和完局回执里各发一次（`idempotencyKey = sessionId + ':start' / ':finish'`），加进客户端白名单。或者干脆像 `BizFunnelDailyMapper.xml:169` 里的 `play_started` 那样，由服务端从 `topic_route_session` 推导，把客户端那份删掉，免得两边都算一遍。
- **工作量**：0.5 天。**置信度**：高。

### P1-5 体验数据只在体验版采集，release 版没有 kit / 渲染健康信号
- **位置**：`pages/playkit/utils/perf-probe.js:20`（`if (env === 'release') return;`）。
- **为什么要紧**：kit 失败循环、判定迟迟不回这类问题只会在真机、真网、真人身上出现，体验版测不出来。
- **修法**：release 版不开 perf，但开一个低频的 `kit_fail` / `verdict_wait`（见 Schema），只在失败或超时时发，同一局内去重，最多发 3 条。
- **工作量**：0.5 天。**置信度**：中高。

### P1-6 评价和问卷只能从完局流程进入，卡住的人永远到不了
- **位置**：完局流程是「总览 → 排行榜 → 评价 → 分享」（`pages/play/index.wxml:1634` 的注释）；carol 的完成面板由 `_xmasFinale` 接管（`xmas-play.js:1-8`，「无分数」），**很可能**不经过评价这一步（置信度：中，需要在真机上走一遍确认）。
- **为什么要紧**：评分天然只有通关的人才会打，会系统性地高估路线质量。
- **修法**：carol 完成面板加一个一题的满意度（3 档表情），提交走 `/api/comment/add`（现成接口，`pages/topic/index/index.js:1536`）。中途退出时（`node_abandon` 触发的地方）弹一个单选「为什么停下？」（卡住了 / 太冷太远 / 没时间 / 其他），作为 `node_abandon.reason` 枚举一起上报。
- **工作量**：1 天。**置信度**：中。

---

## P2

### P2-1 投诉入口太重，而且离游玩太远
- **位置**：`pages/shezhi/shezhi.js:257-261` → `subpackageMember/complaint`；后端 `ApiCoopController.java:1294`「平台受理即冻结该主题结算放款」。
- **为什么要紧**：「我卡住了」不该走「投诉 → 冻结结算」这条路，但玩家现在除此之外只剩「联系我们」（`pages/shezhi/about/index.wxml:20`，`open-type="contact"`），而且要经过 设置 → 关于 才找得到。
- **修法**：在游玩页菜单里加一个「联系客服」，使用 `button open-type="contact"`，并加上 `show-message-card` + `send-message-title/path`，自动带上当前 `topicId`、章节、节点（[button 组件文档](https://developers.weixin.qq.com/miniprogram/dev/component/button.html)）。这样客服一打开会话就能看到玩家卡在哪里。也可以考虑加 `open-type="feedback"`（会进入官方「反馈与投诉」页，后台能看到日志）。
- **工作量**：0.5 天。**置信度**：高。

### P2-2 退款没有原因码，不能回流到内容
- **位置**：路线票（`solo_ticket_purchase`）退款没有找到结构化的原因字段（只找到活动和 coop 的退款：`pages/activity/utils/refund-tiers.js`、`migration_20261024_coop_original_refund_components.sql`）。
- **为什么要紧**：卡住的玩家最终会走退款或者差评，原因却无法按「路线 × 章节」聚合。
- **修法**：退款申请增加必选的 `reason_code`（STUCK / CONTENT_ERROR / WEATHER / OTHER）和可选的 `node_id`，看板按路线展示退款率。
- **工作量**：1 天（涉及支付和退款，需要先问用户）。**置信度**：中（只做了 grep，可能还有漏看的路径）。

### P2-3 漏斗只按天批量汇总，没有准实时视图
- **位置**：`BizFunnelDailyMapper.xml:44-56`（`biz_funnel_daily` 先删后重算）；后台 `chengyinhub-ui/src/views/business/analytics/index.vue`（增长漏斗 / 完局结果，按天）。
- **修法**：看板第一屏直接查 `biz_event_log` 最近 2 小时的数据（量小，加索引就够），不经过日汇总。
- **工作量**：0.5 天。**置信度**：中高。

---

## IMPROVE（参照产品与可借鉴点）

| 参照 | 借鉴什么 | 落在哪里 |
|---|---|---|
| **Sentry / LogRocket「Dead Click / Rage Click」** | 不靠用户举报，自动识别「点了没反应」和「连续狂点」 | `tap_dead` 事件（P0-2），在 `continueChapterGate` 等闸口统一埋 |
| **Duolingo「Report a problem」** | 每一屏都有一个固定位置的小旗，3 个选项、一次点击，按课程版本聚合 | P1-1 + P1-2：章末和结局也放「这一站有问题」，按 `content_revision_id` 归因 |
| **Steam 退款原因** | 退款时必选原因，开发者后台能按原因看分布 | P2-2 |
| **Pokémon GO / Niantic 现场上报** | 「这个地点有问题」直接进内容队列，并带上位置版本 | 已有的 `ALT_MATERIAL` 分类可以直接接 `cms_topic_content_revision` |
| **Statuspage / PagerDuty** | 告警分级，加静默期，确认后才算闭环 | 告警规则中的 `cooldown` 和 `ack` 字段 |

---

## 最小事件 Schema（复用 `/api/analytics/events/batch` 和 `biz_event_log`，不新建表）

公共字段沿用 `normalizePayload`（`utils/analytics.js:224-240`）：`eventName, actorScope, sessionId, pagePath, bizType, bizId, propertiesJson, idempotencyKey, occurredAt`。新增 `clientNowAtSend`（见 P0-1）。properties 里只放 id 和枚举码，不放正文或坐标（与 `SENSITIVE_PROPERTY_KEY` 的规则一致）。

| eventName | bizType / bizId | properties | 触发时机 | 去重 |
|---|---|---|---|---|
| `chapter_enter` | topic_chapter / chapterId | topicId, runId, chapterIdx, look(`XMAS`…) | 章首门关闭、进入第一行 | runId+chapterId |
| `chapter_end_shown` | topic_chapter / chapterId | topicId, runId, chapterIdx, isFinal | 「第 N 章完成」屏或结局屏真正渲染出来时 | runId+chapterId |
| `chapter_continue_tap` | topic_chapter / chapterId | topicId, runId, blocked(`none/read_cursor/lead_hold/gate_end_only/net`), msSinceShown | 每次点「继续」（被挡住也要记） | 不去重，客户端限制每屏最多 10 条 |
| `tap_dead` | topic_chapter 或 topic_node / id | topicId, runId, control(`chapter_continue/kit_submit/photo_submit`), blocked, taps | 同一控件 3 秒内被挡 3 次以上 | runId+control+bizId，同一局只发 1 条 |
| `kit_fail` | topic_node / nodeId | topicId, runId, kitKey, code(`net/server/render/unknown`), attempt | kit 加载或提交失败 | runId+nodeId+attempt，最多 3 条 |
| `verdict_wait` | topic_node / nodeId | topicId, runId, kind(`photo/answer`), waitedMs(30000/120000), state(`pending/unknown`) | 提交后 30 秒和 120 秒仍未拿到最终回执（照片走 `advanced-photo-pending.js`） | runId+nodeId+waitedMs |
| （扩展）`stage_issue_report.issueKind=STUCK` | topic_chapter 或 topic_node | 同上 | 玩家主动上报 | 沿用现有规则 |

可选：把同名事件再上报一份到 We分析自定义分析（[wx.reportEvent](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/data-analysis/wx.reportEvent.html)，需要先在 [We分析](https://wedata.weixin.qq.com) 后台建事件和字段）。这样可以免费拿到按版本和机型的拆分，但它不能做实时告警，所以只作为副本，以 `biz_event_log` 为准。

## 5 条告警规则

| # | 规则 | 数据源 | 阈值（初值，用两周数据校准） | 通知 / 静默 |
|---|---|---|---|---|
| R1 | **节点停滞**：同一 `(topic_id, current_node_id)` 上进行中的局，`update_time` 在 20–240 分钟前，且没有 `completed_at` | `topic_route_session`（只靠服务端） | 至少 3 局，或者是 carol 主题且至少 1 局超过 45 分钟 | 群机器人；同一节点 2 小时静默 |
| R2 | **章末哑点**：每 10 分钟里 `tap_dead` 或 `chapter_continue_tap(blocked≠none)` 的数量 | `biz_event_log` | 同一 chapterId 上至少 2 个不同 member | 群机器人加 @值班；1 小时静默 |
| R3 | **动作失败循环**：同一局、同一节点 30 分钟内 `topic_route_action.outcome_code` 非成功 | `topic_route_action`（只靠服务端） | 同一局至少 5 次，或同一节点至少 3 个不同局 | 群机器人；同一节点 1 小时静默 |
| R4 | **判定卡住**：照片或答题提交后超过 120 秒没有最终回执 | `verdict_wait(waitedMs=120000)` 加服务端照片任务中状态停留超过 2 分钟的记录 | 15 分钟内至少 2 次 | 群机器人；30 分钟静默 |
| R5 | **管道失明 / 前端异常**：① 晚间高峰时段（18–23 点）有进行中的局，但 30 分钟内没有任何 `stage_enter`；② `wx.reportMonitor` 的 error 计数超过基线的 3 倍 | `biz_event_log` 加 We分析监控告警 | 见左 | ① 群机器人；② 微信后台自带告警 |

R1 和 R3 不依赖新版本小程序，**可以先做先上线**，能直接覆盖 master 上今天这类问题。

## 一页运营看板（若依后台 `business/analytics` 新增一个 tab「游玩健康」）

```
┌ 顶部 KPI（最近 2h / 今日） ───────────────────────────────────────────┐
│ 进行中局  | 停滞局(>20min) | 今日开局→完局率 | 哑点击人数 | 判定>2min | 埋点被拒率 │
├ 左：停滞热力表（R1）                    ┬ 右：告警流（R1–R5，含 ack 按钮） ───┤
│ 路线 × 章节/节点，格子 = 停滞局数，        │ 时间 · 规则 · 路线/节点 · 局数 ·    │
│ 点格子 → 局列表（runId、停滞分钟、         │ 状态(新/已确认/已解决)             │
│ 最近一次 action outcome、member 脱敏 id）  │                                    │
├ 中：章节漏斗（每条路线一行）──────────────────────────────────────────┤
│ chapter_enter → chapter_end_shown → 下一章 enter，标出流失最大的一跳        │
├ 底：玩家声音 ──────────────────────────────────────────────────────┤
│ stage_issue_report 分类计数（含 STUCK）· play_run_feedback 最新 20 条 ·      │
│ 退款原因分布（P2-2 之后）· 按 content_revision_id 聚合                      │
└──────────────────────────────────────────────────────────────────────┘
```
权限沿用 `business:analytics:list`；member 只显示脱敏 id，不展示手机号或昵称。

---

## 建议顺序
1. R1 + R3 服务端巡检加群机器人（P0-3），不依赖发版，最快把今天这类卡死抓出来。
2. 修 P0-1 整批毒丸，否则后面加的所有事件都可能被卡住。
3. 加 P0-2 章节事件和 `tap_dead`，同 P1-2 的 STUCK 一起，跟下一个版本发出。
4. P1-1 接上孤儿反馈接口，P1-3 接 `wx.reportMonitor`，P2-1 加客服卡片。

需要先问用户的项（AGENTS「Ask first」）：新增 Quartz 任务和 webhook 配置（涉及生产配置）、改动埋点接口的拒收语义、退款字段（DDL）。
