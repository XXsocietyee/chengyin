# 手机号 + 密码登录 —— 接口契约

给 App 团队。会员自己设置一个登录密码，之后可以用手机号和密码登录 iPhone App。对所有会员一视同仁。

**开关**：`chengyin.password-sign-in.enabled`（环境变量 `PASSWORD_SIGN_IN_ENABLED`），默认 `false`。App 从 `POST /api/config/features` 的 `passwordSignIn` 读同一个开关：没有这个键或为 `false` 时不显示入口。
**上线顺序**：先手动执行 `migration_20261222_member_login_password.sql`，再部署 jar（开关保持关闭），最后才打开开关。

## 通用约定

- 请求体是 JSON，`Content-Type: application/json`。「无请求体」的接口发空体或 `{}` 都可以。
- 返回用 `AjaxResult`。HTTP 状态为 200；成功 `code` 为 200，失败 `code` 为 500，并带顶层 `errorCode`。
- 判断失败原因只看 `errorCode`，不要解析 `msg`；`msg` 可以直接显示给用户。遇到不认识或缺失的 `errorCode`（如服务器内部错误）就显示 `msg`。
- 只有登录会话本身缺失或失效才返回 401（HTTP 401，与其他需登录接口相同；极少数情况下为 HTTP 200 且 `code` 401，即设置密码期间该会话刚被退出或撤销）。密码或验证码错误永远不是 401。
- 密码按原文传，不要裁剪空格、转义或做 Unicode 归一化。

## 1. `POST /api/login/password`（无需登录）

```json
{ "phone": "13800000000", "password": "..." }
```

可选 `deviceName`、`systemVersion`（与其他登录相同的清洗和长度限制）只用于登录设备列表，见 [session-devices.md](session-devices.md)；不传照常登录。

成功与 `/api/login/phone` 完全相同，会话时长也相同：

```json
{ "code": 200, "msg": "操作成功", "token": "<登录 JWT>",
  "data": { "id": 42, "userType": 1, "avatar": "", "nickname": "城瘾用户", "role": "player" } }
```

| errorCode | 含义 | 客户端处理 |
|---|---|---|
| `PASSWORD_SIGN_IN_DISABLED` | 功能未开放 | 隐藏入口 |
| `PASSWORD_INCORRECT` | 手机号或密码错误。号码不存在、该会员没设过密码、密码错、参数缺失或格式不对，都是这一个，不做区分 | 提示重输，或改用验证码登录 |
| `PASSWORD_LOCKED` | 尝试过多，带 `data.retryAfterSeconds`（正整数，秒） | 倒计时结束前禁用按钮；仍可用验证码登录 |
| `PASSWORD_SIGN_IN_UNAVAILABLE` | 暂时无法核对尝试次数，因此拒绝登录 | 稍后重试，或改用验证码登录 |
| `ACCOUNT_FROZEN` / `ACCOUNT_DELETED` | 密码正确，但账号已冻结 / 已删除；`msg` 与 `/api/login/phone` 相同 | 显示 `msg` |

```json
{ "code": 500, "msg": "尝试次数过多，请稍后再试", "errorCode": "PASSWORD_LOCKED", "data": { "retryAfterSeconds": 600 } }
```

- 同一号码连续错 5 次，锁 10 分钟；锁定期间密码正确也拒绝。号码不存在时规则相同。登录成功清零。未满 5 次时，从第一次尝试起 10 分钟后清零。
- 同一地址每分钟最多 10 次，超出也返回 `PASSWORD_LOCKED`，此时 `retryAfterSeconds` 不超过 60。
- 此接口从不新建会员。

## 2. `POST /api/user/login-password/status`（需登录，无请求体）

```json
{ "code": 200, "msg": "操作成功",
  "data": { "enabled": true, "available": true, "set": false, "phoneMasked": "138****0000" } }
```

| 字段 | 说明 |
|---|---|
| `enabled` | 开关是否打开 |
| `available` | 会员已绑定能收短信验证码的手机号。为 `false` 时先引导绑定手机号 |
| `set` | 是否已设置登录密码。`enabled` 为 `false` 时恒为 `false` |
| `phoneMasked` | 已绑定号码的掩码；`available` 为 `false` 时为 `null` |

## 3. `POST /api/user/login-password/send-code`（需登录，无请求体）

把短信验证码发到本人已绑定的号码。号码由服务端决定，请求里传了也不看。成功为 `{ "code": 200, "msg": "验证码已发送" }`。

| errorCode | 含义 |
|---|---|
| `PASSWORD_SIGN_IN_DISABLED` | 功能未开放 |
| `PASSWORD_PHONE_REQUIRED` | 会员没有绑定可收短信的手机号 |
| `SMS_RATE_LIMITED` | 短信服务拒绝：发送太勤；`msg` 是短信服务的原话（2026-12-26 起） |
| `SMS_DAILY_LIMIT` | 短信服务拒绝：本号今日次数已达上限；`msg` 是短信服务的原话（2026-12-26 起） |
| `SMS_NOT_SENT` | 其余没发出去的原因；`msg` 是短信服务的原话 |

频率与次数限制和 `/api/sms/send` 共用。验证码 5 分钟有效。

## 4. `POST /api/user/login-password/set`（需登录）

```json
{ "code": "123456", "password": "..." }
```

首次设置和修改是同一个接口，不需要旧密码。成功时 `data` 与第 2 节相同，`set` 为 `true`。

| errorCode | 含义 |
|---|---|
| `PASSWORD_SIGN_IN_DISABLED` | 功能未开放 |
| `PASSWORD_PHONE_REQUIRED` | 会员没有绑定可收短信的手机号 |
| `PASSWORD_INVALID` | 密码不符合下面的规则。先于验证码检查，所以不消耗验证码 |
| `SMS_CODE_INCORRECT` | 验证码错误、过期或尝试次数过多 |

**会话**：成功后该会员在其他设备和小程序上的登录全部失效；发起请求的这个会话保留，**继续用原 token**，返回里没有新 token。

### 密码规则

客户端可以先自查，以服务端结果为准：

- 8 到 64 个字符（按 Unicode 码点计，Swift 用 `password.unicodeScalars.count`），且 UTF-8 编码不超过 72 字节。
- 不含控制字符（换行、制表符等）。空格、标点、中文、表情都可以，首尾空格算密码的一部分。
- 不能是本人手机号，不能是同一个字符重复，不能是常见密码（如 `12345678`、`password1`，不分大小写）。

## 5. `POST /api/config/features`（已有接口）

`data` 增加 `passwordSignIn`（布尔），仅在开关打开时为 `true`。

## 与其他功能的关系

- 只有用第 4 节设置的密码有效。以前在网页注册、找回密码时设的密码不能用于第 1 节，也不受影响。
- 注销账号会删除登录密码。合并账号时，被停用账号的登录密码删除，保留账号的不变；保留账号没设过的，需要重新设置。
- 一个号码对应多个历史账号时，登录到哪一个与 `/api/login/phone` 相同，密码也以那个账号设置的为准。
