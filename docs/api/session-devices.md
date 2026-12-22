# 登录设备：查看与下线 —— 接口契约

给 App 和小程序团队。三个接口都要登录（`Authorization: Bearer <token>`），只作用于当前登录会员自己的会话；未登录返回 HTTP 401。返回统一用 `AjaxResult`（`code` / `msg` / 业务字段）。判断失败原因只看 `errorCode`，不要解析 `msg`。

数据就是现有的登录会话（Redis），没有新表、没有开关：会话过期就自动从列表消失。设置或修改登录密码（`/api/user/login-password/set`）结束的其他会话也立即从列表消失。

## 1. `POST /api/session/devices/list`

无参数。成功：

```json
{ "code": 200, "msg": "操作成功",
  "devices": [
    { "deviceId": "q3Jx0nV1d8bQ1c6m7Zk4Aw", "deviceName": "iPhone 15 Pro", "clientType": "APP",
      "system": "iOS 18.2", "signedInAt": 1766390400000, "lastActiveAt": 1766400000000, "current": true },
    { "deviceId": "Hn2bWm0Tq9LxYv5sC1dE7g", "deviceName": "iPhone", "clientType": "MINI_PROGRAM",
      "system": "iOS 17.4.1", "signedInAt": 1766300000000, "lastActiveAt": 1766300000000, "current": false },
    { "deviceId": "Zr8kP3yQ0aV6nM2wX4tB9c", "deviceName": null, "clientType": "UNKNOWN",
      "system": null, "signedInAt": 1766200000000, "lastActiveAt": 1766280000000, "current": false }
  ] }
```

| 字段 | 说明 |
|---|---|
| `deviceId` | 22 位不透明 id（`[A-Za-z0-9_-]`）。同一会话不变；不是 token，也推不出 token。只用来调下面的 `revoke` |
| `deviceName` | 设备名，可能为 `null`（旧客户端 / 旧会话）→ 显示「未知设备」 |
| `clientType` | `APP`（iPhone App 登录端点）/ `MINI_PROGRAM`（小程序 `/api/login/code`）/ `UNKNOWN`（本功能上线前、或渠道未记录的会话） |
| `system` | 如 `iOS 18.2`、`Android 14`，可能为 `null` |
| `signedInAt` | 首次登录时间，毫秒时间戳，取整到分钟。旧会话由「绝对过期时间 − 该渠道最长有效期」推出 |
| `lastActiveAt` | 最近使用，毫秒时间戳，**向下取整到小时**。会话最多每小时记一次使用，所以只精确到小时级；当前设备为现在 |
| `current` | 是否就是发请求的这个会话 |

排序：当前设备第一，其余按 `lastActiveAt` 倒序，最多 100 条。

**不返回**：token 或其任何片段、IP / 网络地址、位置。服务端拿不到可靠的位置，所以不给位置字段。

## 2. `POST /api/session/devices/revoke`

下线自己的另一台设备。参数 `deviceId`，可以是 JSON 体 `{"deviceId":"..."}`，也可以是表单字段。

成功：`{ "code": 200, "msg": "已下线该设备", "revoked": 1 }`。被下线的设备从**下一次请求**起就是未登录（HTTP 401），与同时进行中的自动续期也不会让它复活。

| `errorCode` | `code` | 含义 |
|---|---|---|
| `SESSION_DEVICE_IS_CURRENT` | 500 | 这是正在用的设备。没有下线；请用现有的退出登录 `POST /api/logout` |
| `SESSION_DEVICE_NOT_FOUND` | 500 | 不存在、已下线、已过期、格式不对或不是你的设备。刷新列表即可 |
| `SESSION_DEVICES_RATE_LIMITED` | 429 | 太频繁，稍后再试 |

## 3. `POST /api/session/devices/revoke-others`

无参数。下线除当前设备外的全部会话（App 与小程序都算）。成功：`{ "code": 200, "msg": "已下线其它设备", "revoked": 2 }`；没有其它设备时 `revoked` 为 `0`，仍是 200。

## 限频

按会员、固定 1 分钟窗口：`list` 30 次；`revoke` 与 `revoke-others` 合计 10 次。超出返回 `code` 429 + `SESSION_DEVICES_RATE_LIMITED`。

## 设备名与系统版本从哪来（App 需要加）

现有 App 登录请求只有默认的 `CFNetwork/Darwin` User-Agent，没有设备型号或系统版本，所以服务端不猜。所有建立会话的登录请求现在都多收两个**可选**表单字段（multipart 或 urlencoded 均可）；App 在三个 iPhone 登录端点（`/api/login/phone`、`/api/login/apple`、`/api/login/wechat/app`）带上即可；JSON 的 `/api/login/password` 放在请求体里，规则相同：

| 字段 | 规则 | 例 |
|---|---|---|
| `deviceName` | 去控制符，只留字母、数字、空格和 `()-_.,+'`，最多 40 字；清完为空就当没传 | `iPhone 15 Pro` |
| `systemVersion` | 1–3 段数字，否则丢弃；App 会话显示为 `iOS <版本>` | `18.2` |

建议 App 用机型标识（`utsname.machine`，如 `iPhone16,1`）映射成型号名再发，不要发用户自定义的设备名。不发这两个字段的旧版本照常登录，列表里显示为未知设备。

小程序不用改：服务端只从微信小程序的 User-Agent 里取设备类型（`iPhone` / `iPad` / `Android`）和系统版本。

## 日志

下线成功在现有的用户日志（`sys-user`）记一行：会员 id、范围（`ONE` / `OTHERS`）、客户端类型、数量。不记 token、设备 id 或地址。
