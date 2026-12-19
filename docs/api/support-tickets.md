# 我的工单（只读）— `POST /api/support/tickets/list` · `POST /api/support/tickets/detail`

routes-v11 · 2026-12-19 · 分支 `feature/routes-v11-support-tickets`

iOS 调用方（chein-app `origin/native/launch-1217`）：`Core/SupportTicketReadContracts.swift`（路由、请求体、DTO 校验）、
`Core/SupportTicketReadReader.swift`（信封、分页校验、拒绝处理）。

## 开关

`sys_config` `feature.flag.supportTickets`，默认 `false`，经 `POST /api/config/features` 下发为 `supportTickets`。
关时两个接口都返回 `{"code":409,"msg":"CS_CAPABILITY_NOT_ENABLED"}`，不查库；iOS 把这个 409 当成读取权限被收回。

## 鉴权与归属

- 必须登录（`Authorization` 原样 token）。未登录 → `{"code":401}`。
- 会员只取自登录态；请求体里的任何会员字段都忽略。
- SQL 一律 `WHERE member_id = 当前会员 AND member_id > 0`：匿名提交（member_id=0）的工单永不出现在任何人的列表里；
  他人工单与不存在的工单都返回 `{"code":404,"msg":"工单不存在"}`，不区分。
- 不返回 `contact`、`source_ip`。

## 列表

请求（`Content-Type: application/json`）：

```json
{"cursor": 0}
```

`cursor` 为 JSON 非负整数（否则 `{"code":400}`）；0 = 第一页，否则只返回 `id < cursor` 的工单（keyset，id 倒序）。

响应 `data`：

```json
{
  "list": [
    {
      "ticket_no": "CK20261219-123456",
      "requester_role": "PLAYER",
      "category": "REFUND",
      "subject": "退款没到账",
      "status": "PENDING_AGENT",
      "version": 1,
      "create_time": "2026-12-19T10:00:00+08:00",
      "related_reference": null
    }
  ],
  "has_more": false,
  "next_cursor": 4
}
```

- 每页最多 30 条；恰好满 30 且还有更早的才 `has_more=true`。
- `next_cursor` = 本页最后一条的内部 id；空页为 `0`。
- `category`：`consult→OTHER`、`refund→REFUND`、`complaint→OTHER`、`report→CONTENT`。
- `status`：`0 待处理→OPEN`、`1 处理中→PENDING_AGENT`、`2 已完结→RESOLVED`。
- `subject`：正文第一行，超过 40 字截断加「…」；空则为「客服工单」。
- `version` 恒为 `1`：现表无版本列，会员侧也没有任何写操作，它不是 CAS 依据。
- `timezone / locale / sla_* / resolved_at / closed_at` 不下发（iOS 均为可选）：现表没有这些事实，不编造。

## 详情 / 时间线

请求：`{"ticket_no":"CK…","cursor":0}`（详情），或 `{"ticket_no":"CK…","cursor":0,"event_cursor":0}`（时间线，`cursor` 必须为 0）。

响应 `data`：

```json
{
  "ticket": { "…": "同列表一项" },
  "messages": [
    {"id":1,"sender_type":"MEMBER","content":"…","content_type":"TEXT","create_time":"…","attachments":[]}
  ],
  "has_more": false,
  "next_cursor": 1,
  "business_result": "NO_FINANCIAL_ACTION",
  "timeline": {
    "resource_type": "CS_TICKET", "ticket_no": "CK…", "audience": "MEMBER", "source": "cs_ticket_event",
    "events": [{"id":1,"event_type":"CREATED","actor_type":"MEMBER","created_at":"…","result_state":"APPLIED"}],
    "has_more": false, "next_before": 1
  }
}
```

- `cms_support_ticket` 只有会员提交的一条正文，没有坐席回复表与事件表：消息只有这一条（`id=1`），时间线只有「创建」一条（`id=1`）。
  `cursor >= 1` 时消息为空，`next_cursor` 回原值；`event_cursor = 1` 时事件为空，`next_before` 回原值。
- 无 `event_cursor` 时 `timeline` 为 `null`。
- 消息不带 `is_internal`（iOS 遇到这个键整页拒收）。
- 时间为 ISO-8601 带时区偏移（服务器时区）。

## 与 iOS 尚未对齐的一处（需 iOS 改）

`SupportTicketReadRoute.validNumber` 只接受 `CS` 开头的工单号；后端（官网/小程序/App 共用的 `CmsSupportTicketServiceImpl.createTicket`）
一直发 `CK` 开头的编号（如 `CK20261219-123456`）。本接口按库里原编号返回，不改写：改编号会让用户手里已有的回执对不上。
iOS 需把前缀判断放宽为 `CK`（或 `CS`/`CK` 都收），否则 iOS 会把整页判为 malformed。
