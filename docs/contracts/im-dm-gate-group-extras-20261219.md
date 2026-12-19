# IM：私信权限规则 + 群聊编辑/撤回/置顶/搜索/慢速模式（业主 2026-12-19 决定 #46 / #47）

本文件是 App 与小程序接入的接口合同。来源决定：chein-app `handoff/OWNER-DECISIONS-1219.md`（`native/launch-1217` 分支）第 46、47 条。

## 通用约定

- 所有接口都是 `POST`，路径前缀 `/api/im`，参数以表单（`application/x-www-form-urlencoded`）或 query 传，参数名 snake_case，与现有 `/api/im/*` 一致。
- 必须携带 App/小程序登录 token；会员身份一律取自 token，请求里不传 `member_id`。
- 返回统一 `AjaxResult`：成功 `{"code":200,"msg":"操作成功","data":...}`。
- **业务拒绝**：`code` 为下表 HTTP 风格码（400/403/404/409/429），`msg` 是可直接展示给用户的中文；带稳定错误码时另有 `errorCode`（`IM_` 开头），客户端按 `errorCode` 分支，不要解析 `msg`。慢速模式拒绝还带 `data.retryAfterSeconds`。
- 非业务异常只返回 `{"code":500,"msg":"操作失败，请稍后重试"}`，不带 `errorCode`。
- 会员级限流（`@RateLimiter`，按登录会员计数，60 秒窗口）：`/send` 60 次，`/start` 30 次，`/dm/request/accept|decline`、`/message/edit|recall|pin|unpin`、`/group/search` 各 30 次，`/group/slow-mode` 20 次。超限返回 `msg="访问过于频繁，请稍候再试"`（code 500，无 `errorCode`）。

## 错误码一览

| errorCode | code | 含义 |
|---|---|---|
| `IM_DM_REQUEST_NOT_ACCEPTED` | 409 | 你已发出消息请求，对方接受前不能再发（待处理与已拒绝对请求方是同一回答） |
| `IM_DM_REQUEST_NEEDS_ACCEPT` | 409 | 对方给你发了消息请求，先接受才能回复 |
| `IM_DM_REQUEST_TEXT_ONLY` | 403 | 消息请求只能是文字（图片、卡片、投票都不行） |
| `IM_DM_REQUEST_NO_LINKS` | 403 | 消息请求不能含链接/网址/IP |
| `IM_DM_REQUEST_TOO_LONG` | 400 | 消息请求超过 500 字 |
| `IM_DM_REQUEST_RATE_LIMITED` | 429 | 24 小时滚动窗口内已发出 10 条消息请求 |
| `IM_DM_MINOR_CLUB_ONLY` | 403 | 对方是未成年人，只接收同俱乐部成员的消息 |
| `IM_DM_REQUEST_NOT_FOUND` | 404 | 没有发给你的这条请求（不是收件人也是这个回答） |
| `IM_DM_REQUEST_FORBIDDEN` | 409 | 请求状态不允许该操作（如拒绝已接受的会话） |
| `IM_SLOW_MODE` | 429 | 群慢速模式冷却中，`data.retryAfterSeconds` 为剩余秒数 |
| `IM_MESSAGE_NOT_FOUND` | 404 | 消息不存在 |
| `IM_NOT_GROUP_MESSAGE` | 400 | 编辑/撤回/置顶/搜索/慢速模式只支持群聊 |
| `IM_NOT_MESSAGE_SENDER` | 403 | 只能编辑/撤回自己的消息（系统消息不能撤回） |
| `IM_EDIT_TEXT_ONLY` | 400 | 只能编辑文字消息 |
| `IM_EDIT_WINDOW_EXPIRED` | 409 | 发送已超过 15 分钟，不能编辑 |
| `IM_RECALL_WINDOW_EXPIRED` | 409 | 发送已超过 5 分钟，不能撤回（管理员不受限） |
| `IM_MESSAGE_STATE_CONFLICT` | 409 | 消息已撤回/被审核屏蔽/图片待审，不能执行该操作 |
| `IM_GROUP_ADMIN_REQUIRED` | 403 | 只有群管理员可以执行 |
| `IM_PIN_LIMIT` | 409 | 每群最多置顶 20 条 |
| `IM_CONTENT_REJECTED` | 400 | 编辑后的文字未通过内容安全 |
| `IM_BAD_REQUEST` | 400 | 参数不合法（`msg` 说明原因） |
| `IM_LOGIN_REQUIRED` | 401 | 未登录 |
| `IM_BLOCKED` | — | 仅出现在 `/dm/permission` 的 `errorCode` 字段，表示双方存在拉黑 |
| `IM_CONVERSATION_CLOSED` | 409 | （既有）群聊已结束；现在也会作为 `errorCode` 下发 |

既有拒绝不变：拉黑仍为 `msg="对方暂不可联系"`（code 500，无 `errorCode`）；退群/非成员仍为原 403 文案。

---

## 一、私信权限规则（#46）

### 规则

判定顺序（服务端在发送事务的会话行锁内执行）：

1. **拉黑永远优先**：任一方向拉黑 → 不能开启单聊、不能发送（既有行为）。
2. **未成年收件人**（按账号自填出生日期，<18 岁）：发送方必须与其同在一个有效俱乐部（主理人或正常成员），否则 `IM_DM_MINOR_CLUB_ONLY`。此条压过互关、同队、已有会话。出生日期未填不按未成年处理。规则只约束未成年人「收」消息。
3. **自由发送**：以下任一成立即可随意发送（文字、图片、卡片均可）：
   - 互相关注（`ums_member_follow` 双向）；
   - 同俱乐部（俱乐部 status=1 且未删；双方各为主理人或 status=1 的成员）；
   - 同队伍（队伍未结束/未解散；双方都是在队成员）；
   - **已有会话**：该单聊里已经有会员发过消息且没有请求记录（上线前的历史会话），或请求已被接受。
4. **陌生人**：只能发**一条**消息请求 —— 纯文字、不含链接、≤500 字、每人 24 小时滚动窗口内最多 10 条请求。发出后：
   - 请求方在对方接受前不能再发（`IM_DM_REQUEST_NOT_ACCEPTED`）；
   - 收件人必须先接受才能回复（`IM_DM_REQUEST_NEEDS_ACCEPT`）；
   - 收件人可接受或拒绝。拒绝后会话从收件人列表隐藏；请求方看到的始终是「等待中」，不暴露拒绝；
   - 若之后双方成了互关/同俱乐部/同队伍，下一次发送时请求自动转为已接受（`decision_source=RELATION`）。
5. 消息请求那条消息照常走内容安全审核，照常给收件人加未读。

### 既有接口的变化

#### `POST /api/im/start`（变更）
- 新增：对方为未成年且不同俱乐部 → `403 IM_DM_MINOR_CLUB_ONLY`，不创建会话。
- 新增会员限流 30 次/分钟。其余不变（陌生人仍可创建空会话，限制发生在发送时）。

#### `POST /api/im/send`（变更）
- 单聊按上面规则判定；群聊执行慢速模式（见第二部分）。
- 新错误：`IM_DM_REQUEST_*`、`IM_DM_MINOR_CLUB_ONLY`、`IM_SLOW_MODE`（见上表）。
- 同 `client_message_id` 的重试仍返回原消息，**不会**再次判定（第一条请求的重试不会被「已有请求」挡住）。
- 新增会员限流 60 次/分钟。

#### `POST /api/im/conversations`（变更，只增字段）
每行新增 `dmRequest`：没有请求或已接受时为 `null`，否则：
```json
{"requestId": 12, "conversationId": 100, "role": "RECIPIENT", "status": "PENDING", "createTime": "2026-12-19 10:00:00"}
```
- `role`：`REQUESTER`（我发出的）/ `RECIPIENT`（我收到的）。
- `status`：收件人看到 `PENDING` / `DECLINED`；请求方永远看到 `PENDING`。
- 客户端建议：`role=RECIPIENT && status=PENDING` 的会话放进「消息请求」分组。

另：最新一条消息被撤回时，`lastMsgText` 为 `"[消息已撤回]"`。

#### `POST /api/im/messages`（变更，只增字段）
返回新增 `dmRequest`（结构同上；群聊恒为 `null`）。收件人据此显示「接受 / 拒绝」条，请求方显示「等待对方接受」。

### 新接口

#### `POST /api/im/dm/permission` —— 发消息前预检
请求：`target_member_id`（必填）

响应 `data`：
```json
{
  "targetMemberId": 2,
  "mode": "REQUEST",
  "canSend": true,
  "errorCode": null,
  "reasons": [],
  "conversationId": 100,
  "requestLimits": {"textOnly": true, "linksAllowed": false, "maxLength": 500, "remainingInWindow": 7, "windowHours": 24},
  "request": null
}
```
- `mode`：
  - `FREE`：可自由发送；`reasons` ⊆ `MUTUAL_FOLLOW` / `SAME_CLUB` / `SAME_TEAM` / `EXISTING_CONVERSATION`；
  - `REQUEST`：可发一条消息请求（`requestLimits` 给出限制；额度用完时 `canSend=false`、`errorCode=IM_DM_REQUEST_RATE_LIMITED`）；
  - `REQUEST_PENDING`：已发过请求，等待对方（`canSend=false`）；
  - `NEEDS_ACCEPT`：对方给我发了请求，需先接受（`canSend=false`）；
  - `DENIED`：对方是未成年且不同俱乐部（`errorCode=IM_DM_MINOR_CLUB_ONLY`）；
  - `BLOCKED`：存在拉黑（`errorCode=IM_BLOCKED`）。
- `conversationId` 仅在会话已存在时返回；`request` 仅在 `REQUEST_PENDING` / `NEEDS_ACCEPT` 时返回（结构同 `dmRequest`）。
- 错误：`400 IM_BAD_REQUEST`（目标为空或是自己）、`401 IM_LOGIN_REQUIRED`。

#### `POST /api/im/dm/requests` —— 消息请求列表
请求：`box` = `incoming`（默认，我收到的待处理请求）| `outgoing`（我发出的、未被接受的请求）

响应 `data`（数组，最多 100 条，新的在前）：
```json
[{"requestId": 12, "conversationId": 100, "status": "PENDING", "role": "RECIPIENT",
  "requesterId": 1, "recipientId": 2, "createTime": "2026-12-19 10:00:00",
  "counterpartyId": 1, "nickname": "甲", "avatar": "https://...", "preview": "你好，周末一起骑车吗？"}]
```
- `preview` 为请求那条消息的文字；若被审核屏蔽或已撤回则为 `null`。
- `outgoing` 里的已拒绝请求仍显示为 `PENDING`。
- 错误：`400 IM_BAD_REQUEST`（`box` 不合法）。

#### `POST /api/im/dm/request/accept` —— 接受
请求：`conversation_id`

响应：`{"code":200,"msg":"操作成功"}`。幂等：已接受再调直接成功。之前拒绝过也可以再接受（会话重新出现在列表里）。

错误：`404 IM_DM_REQUEST_NOT_FOUND`（没有请求或你不是收件人）、`409 IM_DM_REQUEST_FORBIDDEN`（并发状态变化）。

#### `POST /api/im/dm/request/decline` —— 拒绝
请求：`conversation_id`

响应：成功无 `data`。会话从收件人会话列表隐藏；请求方不会得知被拒绝。幂等：已拒绝再调直接成功。

错误：`404 IM_DM_REQUEST_NOT_FOUND`、`409 IM_DM_REQUEST_FORBIDDEN`（已接受的会话不能拒绝，请用拉黑或删除会话）。

---

## 二、群聊扩展（#47）

适用于全部群会话：俱乐部群（`club_<id>`）、队伍群（`team_<id>`）、局群（`hangout_<id>`）。所有操作都要求当前仍是该群的有效成员（俱乐部/队伍/局关系实时判定），群已结束则拒绝。单聊、系统、客服会话返回 `400 IM_NOT_GROUP_MESSAGE`。

**群管理员**（置顶、管理员撤回、慢速模式设置、慢速模式豁免）：
- 俱乐部群：主理人，或有效的 `CLUB_CO_OWNER` / `CLUB_OPERATOR` 授权（未过期且仍为正常成员）；
- 队伍群：在队的队长；
- 局群：局主。

### 消息上的新标记（`extraJson`）

`/api/im/messages`、`/send` 回包、搜索和置顶列表里的消息对象不新增字段，新状态放在既有的 `status` 和 `extraJson`：
- **已编辑**：`extraJson` = `{"edited":true,"editedAt":"2026-12-19 10:05:00","editCount":1}`，`content` 为新文字。
- **已撤回**：`status=1`，`content=""`，`extraJson` = `{"recalled":true,"recalledAt":"2026-12-19 10:06:00","recalledBy":"SENDER"|"ADMIN"}`。撤回消息仍在消息列表里占位，客户端渲染为「消息已撤回」/「管理员撤回了一条消息」，**必须先看 `status` 再决定是否按 `msgType` 渲染图片/卡片**。
- 原文只保存在审核表 `im_message_revision`，任何接口都不返回原文。

### `POST /api/im/message/edit` —— 编辑
请求：`message_id`、`content`（1–2000 字，前后空白会去掉）

规则：只能编辑**自己**发的**文字**消息；发送后 15 分钟内；消息必须是正常状态；新文字走内容安全检查。管理员不能编辑别人的消息。

响应 `data`：更新后的消息对象（含 `senderName`、`senderAvatar`、`extraJson.edited`）。

错误：`IM_MESSAGE_NOT_FOUND`、`IM_NOT_GROUP_MESSAGE`、`IM_NOT_MESSAGE_SENDER`、`IM_EDIT_TEXT_ONLY`、`IM_MESSAGE_STATE_CONFLICT`、`IM_EDIT_WINDOW_EXPIRED`、`IM_CONTENT_REJECTED`、`IM_BAD_REQUEST`（空/过长）、非成员 403。

### `POST /api/im/message/recall` —— 撤回（对所有人删除）
请求：`message_id`

规则：发送者 5 分钟内可撤回自己的任意类型消息；群管理员任何时候可撤回任何会员消息；系统消息不能撤回；被审核屏蔽的消息不能撤回。撤回同时取消该消息的置顶。重复撤回返回当前终态，不报错。

响应 `data`：撤回后的消息对象（`status=1`）。

错误：`IM_MESSAGE_NOT_FOUND`、`IM_NOT_GROUP_MESSAGE`、`IM_NOT_MESSAGE_SENDER`、`IM_RECALL_WINDOW_EXPIRED`、`IM_MESSAGE_STATE_CONFLICT`、非成员 403。

### `POST /api/im/message/pin` —— 置顶（管理员）
请求：`message_id`

规则：仅管理员；消息须为正常状态（待审图片、已撤回、已屏蔽不可置顶）；每群最多 20 条；重复置顶幂等。

响应 `data`：
```json
{"id": 3, "conversationId": 200, "messageId": 500, "pinnedBy": 9, "createTime": "2026-12-19 10:07:00", "message": { ...消息对象... }}
```
错误：`IM_GROUP_ADMIN_REQUIRED`、`IM_PIN_LIMIT`、`IM_MESSAGE_STATE_CONFLICT`、`IM_MESSAGE_NOT_FOUND`、`IM_NOT_GROUP_MESSAGE`。

### `POST /api/im/message/unpin` —— 取消置顶（管理员）
请求：`message_id`

响应：成功无 `data`；未置顶也返回成功。错误：`IM_GROUP_ADMIN_REQUIRED`、`IM_MESSAGE_NOT_FOUND`、`IM_NOT_GROUP_MESSAGE`。

### `POST /api/im/group/pins` —— 置顶列表（全体成员）
请求：`conversation_id`

响应 `data`：置顶对象数组（结构同上，最新置顶在前，最多 20 条），已撤回/被屏蔽的消息自动不出现。

错误：非成员 403、群不存在或已结束 404。

### `POST /api/im/group/search` —— 群内搜索
请求：
| 参数 | 说明 |
|---|---|
| `conversation_id` | 必填 |
| `keyword` | 可选，≤50 字，按包含匹配文字/卡片摘要/投票标题；`%`、`_` 按字面匹配 |
| `sender_id` | 可选，只看某位成员 |
| `from_date` / `to_date` | 可选，`yyyy-MM-dd`，含首尾两天（服务器时区 Asia/Shanghai） |
| `cursor_id` | 可选，上一页的 `nextCursor` |
| `size` | 可选，默认 20，最大 50 |

`keyword`、`sender_id`、`from_date`、`to_date` 至少给一个。

响应 `data`：
```json
{"list": [ ...消息对象，按 id 倒序... ], "hasMore": true, "nextCursor": 481}
```
只返回正常状态且对当前读者可见的消息（别人的待审图片不可见、已撤回/已屏蔽不返回）。

错误：`IM_BAD_REQUEST`（无筛选条件、日期格式错、开始晚于结束、关键词过长）、非成员 403。

### `POST /api/im/group/slow-mode` —— 设置慢速模式（管理员）
请求：`conversation_id`、`seconds`（0–3600 整数，0 = 关闭）

规则：仅管理员。开启后，非管理员成员在本群两条消息（任意类型，含投票卡片）之间至少间隔 `seconds` 秒，服务端在 `/api/im/send` 强制，超出返回 `429 IM_SLOW_MODE` + `data.retryAfterSeconds`。管理员不受限。

响应 `data`：同 `/group/settings`。

错误：`IM_GROUP_ADMIN_REQUIRED`、`IM_BAD_REQUEST`（范围外）、`IM_NOT_GROUP_MESSAGE`、非成员 403。

### `POST /api/im/group/settings` —— 群设置（全体成员）
请求：`conversation_id`

响应 `data`：
```json
{"conversationId": 200, "slowModeSeconds": 30, "viewerIsAdmin": false, "viewerRetryAfterSeconds": 12,
 "editWindowSeconds": 900, "recallWindowSeconds": 300, "maxPins": 20, "maxSlowModeSeconds": 3600}
```
客户端用 `viewerIsAdmin` 决定是否展示置顶/管理员撤回/慢速模式入口，用 `viewerRetryAfterSeconds` 显示发送冷却。

---

## 数据与审计

新迁移 `chengyinhub-admin/sql/migration_20261219_im_dm_gate_group_extras.sql`（只新增表和一个索引，不改既有列）：

| 表 | 用途 | 审计字段 |
|---|---|---|
| `im_dm_request` | 每个单聊最多一行消息请求（PENDING/ACCEPTED/DECLINED） | `requester_id`、`recipient_id`、`first_message_id`、`decided_by`、`decision_source`（RECIPIENT/RELATION）、`decided_at`、`create_time`、`update_time` |
| `im_message_revision` | 编辑/撤回留痕（原文只给审核） | `actor_member_id`、`action`、`actor_role`（SENDER/ADMIN）、`previous_content`、`previous_extra_json`、`new_content`、`create_time` |
| `im_message_pin` | 群置顶，`(conversation_id, message_id)` 唯一 | `pinned_by`、`create_time` |
| `im_group_setting` | 慢速模式秒数（CHECK 0–3600） | `update_by`、`create_time`、`update_time` |
| `im_message` 索引 `idx_im_message_conv_sender` | 慢速模式/按发送者搜索 | — |

闸上线前已存在的单聊没有请求行：只要里面有会员消息就按「已有会话」自由发送；空会话（只 `start` 过）在第一条消息时按规则判定。
