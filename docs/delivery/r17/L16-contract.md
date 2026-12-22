# r17-L16 共享契约（后端 ↔ 小程序 ↔ iOS）

本文件是 L16 各子任务的唯一接口约定。字段只增不减，老客户端不读新字段即可继续工作。所有时间按服务器时钟、`Asia/Shanghai` 计算，不信客户端时间。

## 0. 不新建表的原则
- 节日日历：内置默认值（Java 常量）+ 可选 `sys_config` 键 `chengyin.festival.calendar`（JSON 覆盖，见 §1）。
- 每日城谜题库：`sys_config` 键 `chengyin.daily.question.pool`（JSON 数组，样例只写进 `sql/draft_*.sql`）。
- 每日作答记录 / 连签来源：复用 `biz_event_log`（服务端写入，`event_name='daily_question_answer'`，`idempotency_key='dq:'+yyyy-MM-dd`，唯一键 `uk_biz_event_idem` 天然保证一天一次）。
- 连签：每次读取时从已有权威记录推导（每日城谜作答、路线节点完成、dailysign），不落新表；冻结卡由推导规则产生，**没有任何购买 / 兑换接口**。

## 1. 节日覆盖层 + 城市节日日历
内置日历（可被 sys_config 覆盖，窗口为 `[startAt, endAt)`，+08:00）：

| key | name | startAt | endAt | 说明 |
|---|---|---|---|---|
| xmas2026 | 圣诞 | 2026-12-01 00:00 | 2027-01-04 00:00 | 第一个租户；结束后圣诞模块退役 |
| yuanxiao2027 | 元宵 | 2027-02-17 00:00 | 2027-02-22 00:00 | 正月十五 = 2027-02-20 |
| qixi2027 | 七夕 | 2027-08-06 00:00 | 2027-08-09 00:00 | 七月初七 = 2027-08-08 |
| zhongyuan2027 | 中元 | 2027-08-14 00:00 | 2027-08-17 00:00 | 七月十五 = 2027-08-16 |
| zhongqiu2027 | 中秋 | 2027-09-12 00:00 | 2027-09-16 00:00 | 八月十五 = 2027-09-15 |

（农历换算用 `lunardate` 核过，春节 2027-02-06。）

覆盖层只**叠加**到已有路线，不复制路线：
```json
{"key":"yuanxiao2027","name":"元宵","startAt":"2027-02-17T00:00:00+08:00","endAt":"2027-02-22T00:00:00+08:00",
 "cities":["*"], "topicIds":[], "lines":{"enter":[],"checkin_success":[],"finish":[]}, "badgeSet":"festival:yuanxiao2027"}
```
- `topicIds` 为空 = 该城市全部路线都叠加；`cities` 含 `*` = 全部城市。
- 规则叠加：主题开了 `journeyRules.rpg.environment` 时，`TopicEnvironmentService` 额外写入环境键 `festival`（取值 = 当前生效的 key，没有则 `none`），作者可用现有 `ENV_IN festival yuanxiao2027` 分支；不改任何路线正文（D5）。
- 台词叠加：`lines` 只在覆盖层配置里，客户端在对应时机以「节日旁白条」展示，不进剧情正文。

接口（无需登录也可读）：
- `GET /api/festival/calendar?city=` →
```json
{"now":"2026-12-22T16:11:00+08:00","active":{"key":"xmas2026","name":"圣诞","startAt":"…","endAt":"…","endsInSec":1036740},
 "upcoming":[{"key":"yuanxiao2027","name":"元宵","startAt":"…","endAt":"…"}],
 "xmasRetired":false,"xmasEndsAt":"2027-01-04T00:00:00+08:00"}
```
- `GET /api/festival/overlay?topicId=&city=` → `{"active":{…同上…}|null,"lines":{"enter":[],"checkin_success":[],"finish":[]}}`；该路线不在覆盖范围时 `active=null`。

圣诞退役：`xmasRetired = now >= 2027-01-04T00:00+08:00`。退役后 `ApiXmasCardController` 的**写接口**返回 `AjaxResult.error("圣诞季已结束")`，`data.code="SEASON_ENDED"`；读接口照常（玩家还能看自己的卡）。客户端在 `xmasRetired=true` 时隐藏圣诞入口模块；在此之前 carol 照常运行，任何代码都不得提前关闭它。

## 2. 徽章引擎 v2（`RuleEvaluator`）
`unlock_rule_json` 新增可选字段（老规则不变，解析失败永不授予）：
- `aggregate`: `count` | `sum` | `distinct_count`（配 `aggregate_field`）
- `window`: `natural_day_streak` | `iso_week_streak` | `rolling_days`（配 `window_days`）
- `type: "set"` + `items: ["medal:CODE","card:ID","stamp:ID", …]`：全部拥有才授予。
纯函数 `evaluate(rule, events, owned, now)`；授予仍走原有幂等 `(member, source)` 路径。

## 3. 每周城市连签
`GET /api/retention/streak` →
```json
{"weekKey":"2026-W52","current":3,"best":5,"freezes":1,"freezeMax":2,"thisWeekDone":true,
 "weeks":[{"weekKey":"2026-W45","state":"DONE"}, … 共 8 周, state ∈ DONE|FROZEN|MISS|OPEN]}
```
规则：单位 = ISO 周；本周任一合格动作（每日城谜作答 / 路线节点完成 / dailysign）即算 DONE；每连续 4 个 DONE 周得 1 张冻结卡，最多 2 张；某周缺勤且有卡时自动消耗 1 张标 FROZEN，连签不断；当前周未完成标 OPEN，不算断。冻结卡**永不出售**，没有购买接口。

## 4. 每日城谜 + 无剧透格
- `GET /api/retention/daily-question?city=` →
  `{"date":"2026-12-22","no":7,"city":"深圳","prompt":"…","options":[{"id":"a","text":"…"}],"answered":false,"result":null}`
  作答前**绝不**下发答案；只下发 `date <= 服务器今天` 的题。
- `POST /api/retention/daily-question/answer`（JSON `{"date":"2026-12-22","optionId":"b"}`，需登录）→
  `{"correct":true,"correctOptionId":"b","teaseTopicId":123,"grid":{…见下…}}`；`date` 必须等于服务器今天；同一天第二次作答返回第一次的结果（幂等，不可改答）。
- `GET /api/retention/daily-question/grid` →
  `{"text":"城瘾日课 #7 · 连签3周\n🟩🟥⬜🟩🟩⬜⬜","cells":["HIT","MISS","NONE",…7 天, 周一起],"streak":3}`；只含对错，不含题目和答案。

## 5. 作者节点漏斗
`GET /api/author/topic/{topicId}/funnel`（需登录，只有路线作者本人）→
`{"topicId":1,"runs":120,"finished":40,"nodes":[{"nodeId":11,"title":"…","order":1,"reached":120,"passed":110,"hintUsed":12,"dropAfter":10}]}`
非作者 → `AjaxResult.error("无权查看")`。

## 6. UGC 先通关再发布
作者提交发布 / 上架市场时，服务端检查作者本人在这条路线上至少有一局已完成；没有 → `AjaxResult.error("请先自己完整玩一遍这条路线再发布")`，`data.code="AUTHOR_CLEAR_REQUIRED"`。官方 / 运营账号路径保持原样。

## 7. 反馈与工单
- 玩家端已有：`POST /api/play/feedback/submit`（PLACE/QUESTION/OTHER，带 runId=当前局 session id，未完局也可）、`POST /api/support/ticket`（type=consult，content 里附 topicId/chapterId/nodeId）。
- 游玩页菜单新增「遇到问题」：选类别 → 写一句话 → 同时提交上面两个接口 → 提示可进入客服会话（小程序 `open-type="contact"`）。
- 后台（RuoYi 管理端）：`GET /business/supportTicket/list`、`PUT /business/supportTicket/status`（0 待处理 / 1 处理中 / 2 已关闭）、`GET /business/playFeedback/list`（按 topic_id、content_revision_id 过滤），配套 `chengyinhub-ui` 页面和菜单 SQL（draft）。

## 8. 纯客户端项（两端同行为）
- 抬头安全层：走路中（定位速度 ≥ 0.8 m/s）首次点屏提示一次「抬头看路，停下再点」（本地记住，只提示一次）；速度 > 25 km/h（6.94 m/s）连续 2 次采样 → 暂停到站触发并弹「你是乘客吗？」：「我是乘客」→ 本局恢复触发；「不是」→ 保持暂停直到速度回落到 25 km/h 以下。
- 定向模式（mode 1）离线缓存：`/api/play/nodes` 成功后按 账号+session 存储；离线时只读打开并显示离线条，写操作仍要网络。
- Skyline 过渡：故事 ↔ 全屏游戏补交叉淡入（worklet）；开启「减少动态效果」时直接切换。系统大字号时在出发前建议开启。
- 进度钟常驻顶栏：`JourneyRpg.clocks`（已有字段）在顶栏显示为小环形进度，不遮挡原有控件。
