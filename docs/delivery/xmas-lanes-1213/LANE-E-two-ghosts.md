# Lane E · 两个人走（圣诞颂歌，2026-12-14）

## 这次做了什么：同一部手机，两个人（本 PR）

两个人共用一部手机走完路线后，在最后一棵树下的收尾页上，把两人各自跟的幽灵和结局并排放在一起。

- 收尾页徽章旁边多一个「+ 两个人」。点开是一张底部卡（kicker「两个人」）：
  - 「你」：名字输入框 + 这台手机这一局的结局（服务端判的那条，只读）。
  - 「同行的人」：名字输入框 + 两张幽灵卡（灯 2027 跟未来之灵 / 页 2026 跟过去之灵），默认选另一个，也可以选同一个。
  - 「放在一起」：存到本机。把同行的人的名字清空再点一次，就回到一个人。
- 存好之后，收尾页那一枚徽章换成两枚并排的徽章（名字 + 「2027 年的一盏灯」/「2026 年的一页」）；点它可以再改。
- 圣诞照片卡（白卡）和「保存图片」画出来的图，在“城市 · 圣诞颂歌 · 日期”下面多一行：`小王 · 2027 年的一盏灯　小李 · 2026 年的一页`。照片方阵缩小 53rpx，弹窗仍然一屏放下。
- 数据只存本机（`cy_xmas_duo_v1`，按 runKey 每局一条，最多 20 局），不上传，没有新接口，没有新表，也没有新页面或 app.json 路由。

为什么放在收尾页而不是“跟哪个幽灵走”那一步：那一步（`playkit-branch`）的选择会提交给服务端，决定这部手机读哪一个结局；手机上只能读一个结局。Lane B 也在改这一步的位置和之后各幽灵的内容，两边都改这一个组件容易冲突。收尾页在最后一棵树下，正好是“对一对结局”的地方，第二个人在这里选，选完马上并排看到。

代码：
- `chengyinhub-xcx/pages/playkit/utils/xmas-duo.js`：纯函数（名字清洗、按局存取、`pairView`）。
- `chengyinhub-xcx/pages/playkit/components/xmas-duo/`：入口、并排徽章、底部卡；放在 playkit 分包里，用 componentPlaceholder 按需加载。
- `chengyinhub-xcx/pages/play/components/xmas-finale/`：只加挂钩，包括 `onDuo` / `onDuoOpen` / `_lot`、照片卡多一行、画布多一行。pages/play 包估算 1922.8 KB，上限 1925 KB。

## 联网版（两部手机，各自一局）：设计与缺口

目标：两个人各用自己的手机，各自买票、各自开一局，在“跟哪个幽灵走”时各选一个；走到最后一棵树时，收尾页显示对方的结局。

现有可以直接用的：
- 每人一局：`TopicRouteSession` 按 member + topic + activity 归属，`TopicRouteSessionScope.find` 做归属校验。
- 每局的结局已经上报到服务端：`POST /api/xmas-card/ending(routeSessionId, ending)`（xmas-wish 调用，一局一次）。
- 团票座位：`/api/registration/scan_group_member_ticket` 和 `topic_seat_N` 已经能让一张团票分给多个人，但只用来核销，没有把多个人的局关联起来。

缺口（每一项都需要后端改动，并且按 AGENTS.md 属于 Ask first：鉴权或新存储）：
1. **配对关系**：需要存“局 A ↔ 局 B”。最小做法是在 Redis 存 `xmas:duo:{code}`，TTL 48h，code 是 6 位配对码，不加新表。加新表要写 `sql/migration_*.sql`，还要用户确认。
2. **配对接口**：
   - `POST /api/xmas-card/duo/open(routeSessionId)`：校验这一局属于当前会员，返回配对码，前端做成分享卡或二维码。
   - `POST /api/xmas-card/duo/join(routeSessionId, code)`：校验自己这一局的归属；两局必须是同一个 topic；一个码只能配一次，不能和自己配。
   - `GET /api/xmas-card/duo(routeSessionId)`：只有配对双方能读，返回对方的显示名和结局（`XMAS_FUTURE` / `XMAS_PAST`）；对方没走完时返回空结局，不编数据。
3. **鉴权**：读对方结局等于跨会员读数据，必须同时校验“请求人拥有这一局”和“这一局在配对里”（参照 IDOR 修复的做法，WHERE 带 owner）。只返回结局码和对方愿意显示的名字，不返回 memberId 或头像。
4. **入口**：需要一个邀请或加入的入口。可以复用 `pages/team/join` 和 `team-invite-qr` 的二维码方式，或者用分享卡打开路线页时带上 `duo=code`。不新建页面时，可以放在城市页的路线卡或开局时的底部卡里。**如果要新建页面，必须先问业主。**
5. **收尾页**：本 PR 的 `xmas-duo` 组件可以直接复用：`pairView(endingKey, { a, b, g })` 里的 `b`/`g` 改从 `GET /duo` 读取；读不到就退回现在的同手机模式。
6. **测试**：后端要补归属和配对的负控单测（不是自己的局、码被重复使用、不同 topic、读不是自己配对的局）；前端补读不到和对方没走完两种情况。

估算：后端 1 天（Redis 配对 + 3 个接口 + 负控单测），前端 0.5 天（入口 + 收尾页读取），再加一次小程序上传审核。按 12-15 开玩计算赶不上第一周，所以这次先上同手机版。
