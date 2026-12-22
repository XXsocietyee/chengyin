# 账号关联：绑定手机号与合并账号 —— 接口契约

给 App 和小程序团队。返回统一用 `AjaxResult`（`code` / `msg` / 业务字段），表单编码 `application/x-www-form-urlencoded`。

**开关**：`chengyin.account-link.enabled`，默认 `false`。关闭时两个新接口返回 `ACCOUNT_LINK_DISABLED`，`/api/login/code` 与 `/api/getwxbindphone` 和原来完全一致。App 从 `POST /api/config/features` 的 `accountLink` 读同一个开关：没有这个键或为 `false` 时不显示入口。
**上线顺序**：先手动执行 `migration_20261222_account_link.sql`（审计表 + `ums_member.phone` 普通索引），再部署 jar（开关保持关闭），最后才打开开关。小程序拿到 unionid 的前提是它与 App 绑定在同一个微信开放平台账号下。

判断失败原因只看 `errorCode`，不要解析 `msg`。

## 流程

```
App：    POST /api/sms/send → POST /api/account/phone/link
           ├─ 200 LINKED / ALREADY_LINKED              完成
           └─ ACCOUNT_LINK_CONFIRM_REQUIRED + linkTicket
                └─ 用户确认 → POST /api/account/phone/link/confirm → 200 JOINED

小程序：  POST /api/getwxbindphone
           ├─ 200                                       完成（与现在相同）
           └─ ACCOUNT_LINK_CONFIRM_REQUIRED，nextStep=VERIFY_SMS + phone（没有 linkTicket）
                └─ 先问用户是否合并 → 对返回的 phone 走上面 App 的流程
```

微信换号不保证号码此刻仍在本人手里，所以合并账号前必须再验证一次短信。

## 1. `POST /api/account/phone/link`（需登录）

给当前登录账号绑定手机号。同 IP 每分钟最多 10 次；验证码用现有 `/api/sms/send` 发送，沿用其全部频率与次数限制。

| 参数 | 必填 | 说明 |
|---|---|---|
| `phone` | 是 | 11 位大陆手机号 |
| `code` | 是 | 短信验证码；校验通过即失效 |

成功：

```json
{ "code": 200, "msg": "手机号已绑定", "result": "LINKED", "token": "<新登录 JWT>",
  "data": { "id": 42, "userType": 1, "avatar": "", "nickname": "城瘾用户", "role": "player" } }
```

| `result` | 含义 | `token` / `data` |
|---|---|---|
| `LINKED` | 号码空闲，已绑定 | 有。**旧 token 已全部失效，必须换成新 token** |
| `ALREADY_LINKED` | 号码本来就是当前账号的 | 无，继续用原 token |

号码属于另一个账号，且可以合并：

```json
{ "code": 500, "msg": "该手机号已有账号，确认后可合并为一个账号",
  "errorCode": "ACCOUNT_LINK_CONFIRM_REQUIRED", "nextStep": "CONFIRM", "linkTicket": "<一次性票据>" }
```

`linkTicket` 10 分钟有效、只能用一次、只对当前登录账号有效。此时还没有任何改动，用户取消不需要通知后端。

## 2. `POST /api/account/phone/link/confirm`（需登录）

| 参数 | 必填 | 说明 |
|---|---|---|
| `linkTicket` | 是 | 上一步返回的票据 |

成功返回 `result: "JOINED"` 与 `token`、`data`，字段同上。**`data.id` 可能与原登录账号不同**：有数据的账号保留，另一个停用。两个账号在所有设备上的旧登录都会失效；客户端应清掉按旧会员号缓存的内容。

请求超时或没收到响应时，不要重发票据：让用户用该手机号重新登录即可，无论合并是否已完成都会进入正确的账号。

## 3. `POST /api/getwxbindphone`（需登录，已有接口）

开关打开后，只有「号码已属于另一账号」这一种情况的返回变化：原来只有 `msg`，现在带下表的 `errorCode`；可以合并时是 `ACCOUNT_LINK_CONFIRM_REQUIRED` 加 `nextStep: "VERIFY_SMS"` 和 `phone`（本人微信刚验证的号码，用来发短信）。其余情况不变。

小程序在发短信之前就说明「两个账号会合并」并取得同意，所以验证码通过后拿到 `linkTicket` 可以直接确认，不必再问第二次。

## 4. `POST /api/login/code`（匿名，已有接口）

请求与返回字段不变。开关打开后：

- 微信返回 unionid 时补存到该会员；会员已有 unionid，或该 unionid 已属于别的会员，都不写。
- 没有会员持有此 openid，但恰好一个会员持有此 unionid 且没有小程序 openid 时，登录到那个会员并补上 openid。该会员已冻结则照常返回「账号已被冻结」。

## errorCode

失败时 `code` 均为 500。

| errorCode | 含义 | 客户端处理 |
|---|---|---|
| `ACCOUNT_LINK_DISABLED` | 功能未开放 | 隐藏入口 |
| `ACCOUNT_LINK_PHONE_INVALID` | 手机号格式不正确 | 提示修改 |
| `ACCOUNT_LINK_CODE_INVALID` | 验证码错误、过期或尝试次数过多 | 重新输入或重新获取 |
| `ACCOUNT_LINK_CONFIRM_REQUIRED` | 号码属于另一账号，可合并 | 按 `nextStep`：`CONFIRM` 让用户确认；`VERIFY_SMS` 先走第 1 步 |
| `ACCOUNT_LINK_TICKET_INVALID` | 票据过期、已用过、不属于当前账号，或号码归属已变 | 回到第 1 步 |
| `ACCOUNT_LINK_REVIEW_REQUIRED` | 两个账号都有数据、有账号正在申请注销，或号码下有多个账号 | 引导联系客服；没有任何改动 |
| `ACCOUNT_LINK_IDENTIFIER_CONFLICT` | 两个账号有同类但不同的登录标识（手机号、小程序、App 微信、unionid、Apple） | 引导联系客服 |
| `ACCOUNT_LINK_ACCOUNT_UNAVAILABLE` | 任一账号已冻结或已删除 | 引导联系客服 |
| `ACCOUNT_LINK_BUSY` | 同一账号正在进行另一次变更 | 稍后从第 1 步重来；若登录已失效，先重新登录 |

被限频时没有 `errorCode`，返回现有的限频提示。

## 合并规则

- 只有一方被查询证明为空才自动合并；有数据的一方保留。两方都空时保留先注册的（会员号较小的）。
- 保留账号只补上自己缺少的登录标识。昵称、头像、密码和注册赠送积分不转移。
- 「空」是默认拦截：数据库里每个以 `member_id` 结尾的列，加上登记过的、列名不同的会员引用（如单人关卡进度 `game_runtime_session.owner_id`），都查一遍，任何一行都算有数据（含已取消、已删除的记录）。点赞、关注、购物车、收货地址也算。
- 不算数据的只有：注册赠送积分、协议同意、打开通行证页面时自动发的 Apple 账号码（合并时改指保留账号；买过的通行证算数据）、Apple 登录换得的加密令牌（原行不动；保留账号注销后才撤销，见 `apple-auth.md` 第 4 节）、浏览与埋点、推荐画像、收到的系统消息、通知偏好、头像等资料附件、已撤销的注销申请。完整名单与理由在 `AccountDataInspector`；`AccountDataInspectorCoverageTest` 逐列对账建表语句，新增的会员引用列没有登记就不通过。
- 被合并账号标记为已删除并清空登录标识，记录本身保留。审计表 `account_link_audit` 只记会员号和转移的标识类型。
