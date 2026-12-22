# 账号关联：绑定手机号与合并账号 —— 接口契约

给 App 和小程序团队。返回统一用 `AjaxResult`（`code` / `msg` / 业务字段），表单编码 `application/x-www-form-urlencoded`。

**开关**：`chengyin.account-link.enabled`，默认 `false`。关闭时两个新接口返回 `ACCOUNT_LINK_DISABLED`，`/api/login/code` 与 `/api/getwxbindphone` 和原来完全一致。App 从 `POST /api/config/features` 的 `accountLink` 读同一个开关：没有这个键或为 `false` 时不显示入口。
**上线顺序**：先手动执行 `migration_20261222_account_link.sql`（审计表 + `ums_member.phone` 普通索引）、`migration_20261222_account_link_support.sql`（客服申请 + 逐行留痕）和 `migration_20261222_account_link_support_permission.sql`（后台权限），再部署 jar（开关保持关闭），最后才打开开关。打开前须已配置 `chengyin.pii.key`，并有两位客服分别拿到提交与复核权限。小程序拿到 unionid 的前提是它与 App 绑定在同一个微信开放平台账号下。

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

开关打开后，只有「号码已属于另一账号」这一种情况的返回变化：原来只有 `msg`，现在带下表的 `errorCode`；可以合并时是 `ACCOUNT_LINK_CONFIRM_REQUIRED` 加 `nextStep: "VERIFY_SMS"` 和 `phone`（本人微信刚验证的号码，用来发短信）。两个账号都有内容时见第 5 节。其余情况不变。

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
| `ACCOUNT_LINK_REVIEW_REQUIRED` | 两个账号都有数据、有账号正在申请注销，或号码下有多个账号 | 按第 5 节看 `nextStep` / `reviewOpen`；两者都没有时引导联系客服。没有任何改动 |
| `ACCOUNT_LINK_IDENTIFIER_CONFLICT` | 两个账号有同类但不同的登录标识（手机号、小程序、App 微信、unionid、Apple） | 引导联系客服 |
| `ACCOUNT_LINK_ACCOUNT_UNAVAILABLE` | 任一账号已冻结或已删除 | 引导联系客服 |
| `ACCOUNT_LINK_BUSY` | 同一账号正在进行另一次变更 | 稍后从第 1 步重来；若登录已失效，先重新登录 |

购票接口另有 `ACCOUNT_LINK_REVIEW_PHONE_REQUIRED`（见第 5 节）。

被限频时没有 `errorCode`，返回现有的限频提示。

## 5. 两个账号都有内容：客服处理，期间可以继续购买

业主 2026-12-22 决定：由客服决定保留哪个账号，通常是已有手机号的那个；只在付款时才要手机号；客服处理期间本人可以继续付款；客服工具上线之前开关不打开。实现见 [#468](https://github.com/XXsocietyee/chengyin/pull/468)。

1. `getwxbindphone` 返回 `ACCOUNT_LINK_REVIEW_REQUIRED` + `nextStep: "VERIFY_SMS"` + `phone`：还没有短信证明，此时**没有**建申请。客户端征得同意后向 `phone` 发短信，再调 `/api/account/phone/link`。
2. `/api/account/phone/link`（或 `confirm`）返回 `ACCOUNT_LINK_REVIEW_REQUIRED` + `reviewOpen: true`：服务端已登记一张客服申请，30 天有效。重复验证沿用同一张。
3. `reviewOpen: true` 之后登录状态不变，客户端让用户**留在结算页继续付款**：报名请求的 `phone` 必须是刚才验证的号码，姓名仍须是已保存的参与人。之后再进结算页，`getwxbindphone` 会直接返回 `reviewOpen: true` + `phone`，不用再发短信。
4. 其它号码会被拒：`errorCode: "ACCOUNT_LINK_REVIEW_PHONE_REQUIRED"`。申请过期、被驳回或开关关闭后恢复原规则「请先绑定手机号，再购买」，重新做第 1、2 步即可。继续支付看的是报名单上已保存的号码。
5. 合并完成后两个账号的登录都会失效。用原来任何一种方式重新登录都会进到保留的账号。

建议文案：标题「客服会帮你合并账号」，正文「两个账号里都有内容，客服会联系你确认保留哪一个。现在可以继续购买，票不会丢。」，按钮「继续购买」「联系客服」。没有 `reviewOpen` 时（注销中、多个账号、标识冲突、账号不可用）不能显示「继续购买」。

付款路上其它用到会员手机号的地方：

| 位置 | 结论 |
|---|---|
| 单人/多票报名、自玩票、团体与学校结算 | 都走 `validatePurchaseProfile`，已处理 |
| 继续支付、扫码支付、幂等重放 | 同上，用报名单上已保存的号码 |
| 参与人记录 `ums_member_address` | 用用户填写的号码，不读会员手机号，不用改 |
| 商品订单、通行证、虚拟支付 | 不要求会员手机号，不用改 |
| 退款与到账通知 | 走站内/微信订阅消息，不读会员手机号 |
| 发票 | 申请时填写抬头，不读会员手机号 |
| 按手机号领取转赠席位 `claim-phone` | 需要账号已绑定的手机号；等待期间领不到，合并后可领。不影响付款 |

## 6. 客服工具（后台）

接口在 `/business/accountLink`，全部受开关控制，任何接口都不接收会员号：**本人短信验证后产生的申请是唯一入口。**

| 接口 | 权限 | 作用 |
|---|---|---|
| `GET /list?status=` | `business:accountLink:list` | 申请列表 |
| `GET /{id}/preview?keepSide=` | `business:accountLink:list` | 只读预览；`keepSide` = `PHONE_HOLDER`（默认建议）/ `REQUESTER` |
| `POST /{id}/prepare` `{keepSide, fingerprint}` | `business:accountLink:prepare` | 提交复核；有拦截项或预览已过时则拒绝 |
| `POST /{id}/approve` `{fingerprint}` | `business:accountLink:approve` | 另一人复核并执行 |
| `POST /{id}/reject` `{reason}` | `business:accountLink:reject` | 不转移任何内容，关闭申请 |

预览返回：两个账号（会员号、掩码手机号、有哪些登录方式、积分）、`contents`（每类内容转多少行、留多少行、理由）、`blocks`（哪一方、什么原因）、合并后积分、`fingerprint`。

**分类清单**：`chengyinhub-system/src/main/resources/accountlink/member-columns.tsv` 逐列写明转移 / 合并 / 留下 / 拦截与理由。清单之外的列一律拦截；`AccountMergeRulesTest` 对账建表语句，新增会员列没有分类就不通过。

**执行**：结束两个账号的登录 → 按会员号升序锁行 → 重新核对全部条件与指纹 → 在一个事务里逐行转移、转移登录标识、停用另一个账号。任何一步失败全部回滚。

**合并规则**：
- 同一枚徽章、同一格地图、同一个赞等，保留账号那条为准，另一条留在停用账号。
- 同一主题两边都玩过：保留账号的整局为准，另一局整份留下，不拼接，所以成绩与活动名次不变。
- 积分流水逐条转移，只能领一次的奖励只算一次，两个账号的余额与流水都必须仍然相等；合并前就对不上的会拦截。总积分榜、经验榜是实时个人总值，合并后按新总值排。
- 经验相加；打卡数与里程相加，连续天数取最近打卡的一方。
- 单聊与群聊记录、同意记录、通知、浏览与审计留在停用账号。

**退款**：微信退款按订单号找回已验签的原支付事实，用原 `transaction_id` 退，不读会员。虚拟支付退款要用付款时的小程序 openid：报名单与 openid 会转到同一个账号，两边 openid 不同则拦截。

**留痕**：`account_link_review` 记申请、提交人、复核人与时间；`account_link_audit` 记保留与停用的会员号；`account_link_change` 记每一行的表、列、主键和原归属（改数值的记原值）。都不含手机号或第三方标识。

**合错了怎么办**：没有做一键撤销，因为合并后保留账号可能已经用掉积分、退票或再下单，自动改回会弄错账。客服先冻结保留账号，把申请编号交给开发；开发按 `account_link_change` 倒序逐行把 `row_key` 那一行的 `column_name` 改回 `old_member_id`（要求当前仍属于保留账号，否则人工判断），数值列按差额而不是直接覆盖，登录标识按 `account_link_audit.moved_identifiers` 从保留账号移回，最后恢复停用账号。

## 合并规则

- 只有一方被查询证明为空才自动合并；有数据的一方保留。两方都空时保留先注册的（会员号较小的）。
- 保留账号只补上自己缺少的登录标识。昵称、头像、密码和注册赠送积分不转移。
- 「空」是默认拦截：数据库里每个以 `member_id` 结尾的列，加上登记过的、列名不同的会员引用（如单人关卡进度 `game_runtime_session.owner_id`），都查一遍，任何一行都算有数据（含已取消、已删除的记录）。点赞、关注、购物车、收货地址也算。
- 不算数据的只有：注册赠送积分、协议同意、打开通行证页面时自动发的 Apple 账号码（合并时改指保留账号；买过的通行证算数据）、浏览与埋点、推荐画像、收到的系统消息、通知偏好、头像等资料附件、已撤销的注销申请。完整名单与理由在 `AccountDataInspector`；`AccountDataInspectorCoverageTest` 逐列对账建表语句，新增的会员引用列没有登记就不通过。
- 被合并账号标记为已删除并清空登录标识，记录本身保留。审计表 `account_link_audit` 只记会员号和转移的标识类型。
