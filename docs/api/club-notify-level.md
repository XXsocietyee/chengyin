# 俱乐部默认通知级别 — `GET` / `POST /api/club/settings/notify-level`

routes-v11 · 2026-12-19 · 分支 `feature/routes-v11-club-notify-level`

iOS 调用方（chein-app `origin/native/launch-1217`）：`Core/NativeChannelNotificationService.swift`（`clubDefault(scope:)`、
`submit(_:)` 的 `.clubDefault` 分支、信封与错误头解析）、`Core/NativeChannelNotificationContracts.swift`
（`NativeClubNotificationDefault`、`NativeChannelNotificationCommand(clubDefault:level:)`、`NativeChannelNotificationReceipt`）、
`Core/NativeChannelNotificationCoordinator.swift`（保存前版本比对，`CLUB_DEFAULT_VERSION_CONFLICT`）。

## 开关

`sys_config` `feature.flag.clubNotifyLevel`，默认 `false`，经 `POST /api/config/features` 下发为 `clubNotifyLevel`。
关时读写都返回 `{"code":403,"errorCode":"FEATURE_DISABLED"}`，不读写库。

## 权限与归属

- 必须登录。会员只取自登录态。
- 读：俱乐部主理人（`club.member_id`）或在册成员（`club_member.status = 1`）。其他人 403 `CLUB_DEFAULT_FORBIDDEN`。
- 写：**只有主理人**（与「开放设置」`requireOwnedForOpenSettings` 同一口径；管理员是否也能改是产品决定，未放开）。
- 俱乐部不存在或已删除：404 `CLUB_NOT_FOUND`。

## 读 `GET /api/club/settings/notify-level?clubId=5`

`clubId` 必须是无前导零的十进制正整数串。

```json
{"code":200,"data":{"club_id":"5","level":0,"version":3,"configured":true,"updated_at":"2026-12-19T10:00:00+08:00"}}
```

未配置过：`{"club_id":"5","level":1,"version":0,"configured":false,"updated_at":null}`（iOS 要求未配置时恰为「仅提及我 / 版本 0 / 无时间」）。

`level`：`0` 所有消息、`1` 仅提及我（与 iOS `NativeChannelNotificationLevel` 同值；`2/3` 不是俱乐部默认可选值）。

## 写 `POST /api/club/settings/notify-level`

请求体（`Content-Type: application/json`，恰好四个键，多一个少一个都 400）：

```json
{"request_id":"<16–96 位 [A-Za-z0-9_-]>","clubId":"5","level":0,"version":3}
```

`version` 为客户端读到的当前版本（未配置为 0）。

- 版本相等：写入，新版本 = 旧版本 + 1（首次为 1），返回 `APPLIED`。
- 版本不等（或 CAS 抢输）：不写，返回 `REJECTED` + `CLUB_DEFAULT_VERSION_CONFLICT`，`result.version` 为服务端当前版本。
- 版本已到 `Long.MAX_VALUE`：`REJECTED` + `CLUB_DEFAULT_VERSION_EXHAUSTED`。

成功信封（`code` 恒 200，回执在 `data`）：

```json
{"code":200,"data":{
  "request_id":"…","status":"APPLIED","operation":"CLUB_DEFAULT","scope_type":2,"scope_id":"5",
  "result_redacted":false,"must_refresh_state":false,"outcome":"APPLIED","result":{"version":4}
}}
```

版本冲突：`"status":"REJECTED","outcome":"REJECTED","must_refresh_state":true,"result":{"version":4,"rejection_code":"CLUB_DEFAULT_VERSION_CONFLICT"}`。

### 幂等

`(会员, request_id)` 唯一（`club_notify_default_request`）。同一 `request_id` 重放：返回第一次的回执原样，不再写；
同一 `request_id` 换了 `clubId/level/version`：409 `REQUEST_ID_REUSED`。并发重放时后到的一笔整体回滚，返回先到那笔的回执。

### 错误头

写接口的拒绝都发生在写库之前，信封顶层带 `errorCode`、`outcome_known: true`、`request_id`：

| code | errorCode | 场景 |
|---|---|---|
| 400 | `INVALID_INPUT` | 请求体不合 iOS 合同 |
| 401 | `UNAUTHORIZED` | 未登录 |
| 403 | `FEATURE_DISABLED` | 开关关 |
| 403 | `CLUB_DEFAULT_FORBIDDEN` | 不是主理人 |
| 404 | `CLUB_NOT_FOUND` | 俱乐部不存在 |
| 409 | `REQUEST_ID_REUSED` | request_id 被另一项设置用过 |
| 500 | `UNAVAILABLE` | 事务结果不确定：`outcome_known: false`，客户端用同一 request_id 重试即可（幂等） |

## 不在本接口内

- `GET /api/im/notification-requests/{id}`（iOS 的回执恢复查询）属于频道通知平台（`/api/im/*` 治理族），本批不做；
  POST 本身同步返回回执，iOS 只有在 POST 结果未知时才走恢复查询。
- 这个默认级别目前**只存不推**：后端还没有 APNs 发送端，级别不会改变任何实际推送。接上推送发送端时由发送端读取 `club_notify_default`。
