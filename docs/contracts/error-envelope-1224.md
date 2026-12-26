# 统一错误信封与可观测性合同（wave-1224 K4）

## 1. 错误信封

所有错误响应（控制器直接 `return AjaxResult.error(...)`、抛出的异常、Spring Security 401 入口、幂等过滤器）都是同一个形状：

```json
{
  "code": 500,
  "msg": "票档已售罄",
  "message": "票档已售罄",
  "errorCode": "SOLD_OUT",
  "requestId": "3f0c9a1e2b8d4c51a7e6f0b2c4d6e8fa",
  "fields": [{"field": "phone", "message": "手机号不能为空"}],
  "retryable": true,
  "data": {}
}
```

| 字段 | 状态 | 说明 |
|---|---|---|
| `code` | **原有，取值不变** | 历史数字码（200 成功 / 601 警告 / 401 / 403 / 404 / 409 / 500…）。老客户端、小程序照旧按它分支。 |
| `msg` | **原有，取值不变** | 用户可读文案（已经过 `UserSafeMessage` 脱敏）。 |
| `data` | 原有 | 回执化冲突时把当前状态随包带回（不变）。 |
| `errorCode` | 新增 | 机器码，见下表。**已有的领域专用 errorCode（如短信 `SMS_RATE_LIMITED`）原样保留，不覆盖。** |
| `message` | 新增 | `msg` 的别名，对齐 `{code, message, requestId}` 合同。 |
| `requestId` | 新增 | 等于响应头 `X-Request-Id`；客户端传入安全格式的 `X-Request-Id`（`[A-Za-z0-9_-]{8,64}`）时沿用，否则服务端生成。 |
| `fields` | 新增，仅校验失败 | `[{field, message}]`，列出全部字段错误（原先只给第一条）。 |
| `retryable` | 新增，仅可重试 | `true` 表示同一请求稍后重试有意义。 |

成功响应（`code` 200 / 601）**逐字不变**，不加任何字段。

HTTP 状态码：历史路由保持原样（大多数错误仍是 HTTP 200 + body `code`）。只有新的、需显式开启的路径（幂等键、就绪探针）使用对应的 HTTP 状态。

## 2. 机器码

| errorCode | 语义 | 典型 body `code` | retryable |
|---|---|---|---|
| `AUTH_EXPIRED` | 登录态缺失/过期/被吊销 | 401 | 否 |
| `FORBIDDEN` | 已登录但无权限 | 403 | 否 |
| `NOT_FOUND` | 路由或对象不存在 | 404 | 否 |
| `METHOD_NOT_ALLOWED` | 请求方法不支持 | 500 | 否 |
| `VALIDATION_FAILED` | 参数校验失败（带 `fields`） | 400 / 500 | 否 |
| `CONFLICT` | 状态冲突、版本过期 | 409 | 否 |
| `ALREADY_REGISTERED` | 已报名 / 已注册 | 409 / 500 | 否 |
| `SOLD_OUT` | 已售罄 / 名额已满 / 库存不足 | 409 / 500 | 否 |
| `IDEMPOTENCY_KEY_REUSED` | 同一幂等键用于不同请求体 | 422（HTTP 422） | 否 |
| `IDEMPOTENCY_IN_PROGRESS` | 同一幂等键的首个请求仍在处理 | 409（HTTP 409，`Retry-After: 1`） | 是 |
| `RATE_LIMITED` | 限流 | 500 / 429 | 是 |
| `UPSTREAM_UNAVAILABLE` | DB / Redis / OSS / 第三方连接失败或超时 | 500 | 是 |
| `BUSINESS_REJECTED` | 业务规则拒绝，`msg` 可直接展示 | 500 | 否 |
| `INTERNAL_ERROR` | 未预期的服务端错误 | 500 | 是 |
| `REGISTRATION_SAVED_UNCONFIRMED` | 报名单已保存，其后的确认/支付准备未完成；附 `data.registrationId`，同一 `requestId` 再发可续上（QA-533，仅 `/api/registration/create`，且无更具体机器码时） | 原值（500 / 503 / 400 / 409） | 是 |

推断规则（没有显式给 errorCode 的历史调用点）：先按数字 `code`（401/403/404/400/429/5xx），再按少量稳定短语（售罄/名额已满/库存不足 → `SOLD_OUT`；已报名/已注册 → `ALREADY_REGISTERED`；过于频繁 → `RATE_LIMITED`；请先登录 → `AUTH_EXPIRED`），否则 409 → `CONFLICT`，稳定兜底文案 → `INTERNAL_ERROR`，其余 → `BUSINESS_REJECTED`。新代码请显式给码：`new ServiceException("…", 409).withErrorCode(ErrorCode.SOLD_OUT)`。

枚举名就是线上取值，**只增不改**。

## 3. 与 iOS App（chein-app `ui/preview-1220`，`Core/APIConfiguration.swift`）的映射

App 的通用错误枚举：

```swift
public enum APIError: Error, Equatable {
    case notConfigured, invalidConfiguration, invalidRequest, malformedResponse
    case unauthorized, httpStatus(Int), businessCode(Int)
}
```

各 Core 服务的通用判断是：HTTP 401 或 body `code == 401` → `.unauthorized`；HTTP 非 2xx → `.httpStatus(status)`；body `code != 200` → `.businessCode(code)`。App 目前**不读** `errorCode` / `message` / `requestId` / `fields`。

| errorCode | 今天 App 得到的 | 能否区分 |
|---|---|---|
| `AUTH_EXPIRED` | `.unauthorized` | ✅ 可映射 |
| `FORBIDDEN` | `.businessCode(403)`（部分功能把 `.httpStatus(403)` 映射成 forbidden，body 403 不行） | ⚠️ 部分 |
| `NOT_FOUND` | `.businessCode(404)`；缺路由时是 HTTP 404 → `.httpStatus(404)` | ⚠️ 部分 |
| `VALIDATION_FAILED` | `.businessCode(500)` / `.businessCode(400)`，`fields` 丢失 | ❌ 无法映射 |
| `CONFLICT` | `.businessCode(409)` | ⚠️ 与下两项撞码 |
| `ALREADY_REGISTERED` | `.businessCode(409)` 或 `.businessCode(500)` | ❌ 无法映射 |
| `SOLD_OUT` | `.businessCode(409)` 或 `.businessCode(500)` | ❌ 无法映射 |
| `RATE_LIMITED` | `.businessCode(500)` | ❌ 无法映射 |
| `UPSTREAM_UNAVAILABLE` | `.businessCode(500)` | ❌ 无法映射（与业务拒绝同码） |
| `BUSINESS_REJECTED` | `.businessCode(500)` | ❌ 与系统错误同码 |
| `INTERNAL_ERROR` | `.businessCode(500)` | ❌ 无法映射 |
| `IDEMPOTENCY_KEY_REUSED` | `.httpStatus(422)` | ⚠️ App 尚未发送 `Idempotency-Key`，暂不会出现 |
| `IDEMPOTENCY_IN_PROGRESS` | `.httpStatus(409)` | ⚠️ 同上 |

### 客户端改动建议（不在本 PR 修改 chein-app）

1. 在 `APIError` 加一个带机器码的分支，保留原分支不动：
   ```swift
   case server(ServerError)
   public struct ServerError: Equatable, Sendable {
       public let code: Int            // 原 body code
       public let errorCode: String?   // 未知取值保留原串，不当解码失败
       public let message: String?
       public let requestId: String?
       public let fields: [FieldError]
       public let retryable: Bool
   }
   ```
2. 共享的 envelope 解码器在 `code != 200 && code != 601` 时读取上述字段；`errorCode` 缺失（旧后端）时退回现有 `.businessCode(code)`，兼容线上旧版本后端。
3. 按 `errorCode` 分支：`AUTH_EXPIRED` → 清会话；`SOLD_OUT` / `ALREADY_REGISTERED` → 对应的专用文案与状态；`RATE_LIMITED` / `UPSTREAM_UNAVAILABLE` / `INTERNAL_ERROR`（`retryable == true`）→ 可重试提示与退避；`VALIDATION_FAILED` → 按 `fields` 高亮表单项。
4. 错误页 / 反馈入口展示 `requestId`（或用户点「复制诊断信息」时带上），客服按它查日志。
5. 下单、支付、报名创建请求带 `Idempotency-Key` 头：复用现有 `ClientOperationIDStore`（同一 subject+object+body 返回同一个 id），网络重试和离线队列重放都用同一个键；收到 `Idempotent-Replayed: true` 时按成功处理。

## 4. 请求 ID 与结构化日志

- `RequestIdFilter`（最高优先级）：解析/生成 `requestId`，放进 MDC、请求属性 `RequestIdFilter.ATTRIBUTE`、响应头 `X-Request-Id`；异步任务用既有 `LogCorrelation.wrap` 继承。
- 访问日志：`event=http.request method=… path=… status=… durationMs=…`。路径里 5 位以上的数字串折叠成 `{n}`，不记 query、header、body。5xx、抛异常、≥2s 记 WARN，其余 DEBUG（默认不输出，不放大日志量）。
- 依赖故障：`event=upstream.unavailable dependency=DB|REDIS|OSS|HTTP|NETWORK type=…`。
- PII 脱敏：`logback.xml` 用 `%redactedMsg` / `%redactedEx`（`com.chengyinhub.common.log.LogRedactor`），在输出端遮掉：
  - 大陆手机号 `138****0000`、E.164 号码 `+***`；
  - JWT、`Bearer`/`Basic` 凭证、`token` / `password` / `secret` / `sessionKey` / `sign` / 短信验证码等键值；
  - `lat` / `lng` / `latitude` / `longitude` 等键值及裸坐标对 → `[coord]`。
  订单号、时间戳、金额不受影响（见 `LogRedactorTest`）。

## 5. 健康与就绪

挂在既有匿名前缀 `/api/common/**` 下，未改鉴权配置：

| 路由 | 行为 |
|---|---|
| `GET /api/common/health/live` | 恒 200 `{"status":"UP"}`，不访问任何依赖。 |
| `GET /api/common/health/ready` | DB（`Connection.isValid(2)`）与 Redis（`PING`）各 2s 硬超时，结果缓存 2s；任一不可用 → HTTP 503。`oss` 只报 `CONFIGURED` / `NOT_CONFIGURED`（不发网络请求，不影响就绪）；`im` 为站内实现，随 DB/Redis 推导。 |

输出只有组件名和枚举状态，不含主机、库名或异常文案。`/actuator/health` 的详情仍只对授权用户可见。

依赖故障的超时与重试：

- 数据库：既有 Druid `maxWait`（默认 5s）；连接失败统一回 `UPSTREAM_UNAVAILABLE`。
- Redis：既有连接池 `max-wait`（默认 3s，F-W3-05）；同上。
- 第三方 HTTP（`HttpUtils`）：既有连接 3s / 读 5s / 总 10s 上限，只对 GET 重试（幂等）；可重试失败回 `UPSTREAM_UNAVAILABLE`。
- OSS：本 PR 把 SDK 默认的 50s 连接/读超时收紧到连接 5s、读 30s、取连接 5s，最多重试 3 次（SDK 只重试可重试错误，对象键由服务端随机生成，重复 PUT 幂等）。
- IM：站内实现（DB + Redis），没有独立的外部依赖。

## 6. 幂等键

在下列 POST 路由带 `Idempotency-Key`（或 `X-Idempotency-Key`）头即启用。不带头的请求行为不变：

| 路由 | 重放窗口 | 原因 |
|---|---|---|
| `/api/registration/create`、`/api/registration/pay{,/app,/web}`、`/api/platform-pass/orders/*/pay`、`/api/marketing/product/orders/*/pay`、`/api/marketing/group-checkout/create`、`/api/merchant/commerce/order` | 5 分钟 | 响应带微信/虚拟支付参数；报名单支付窗自建单起 30 分钟（候补认领可更短） |
| `/api/registration/merchant/create`、`/api/platform-pass/orders`、`/api/cart/order/settlement`、`/api/official/signup-command` | 24h | 只建单/报名，不带支付参数 |

不覆盖：`/api/register`、`/api/register/web`（响应带登录令牌）、`/api/marketing/product/order`（积分礼品单响应带只下发一次的明文领取码）。这些路由带不带头行为都不变，重复保护靠短信验证码/手机号查重和业务 `requestId`。

- 键格式 `[A-Za-z0-9_-]{8,128}`，格式错误 → HTTP 400 `VALIDATION_FAILED`。
- 作用域 =（登录主体 `m:<会员>` / `u:<后台用户>` / `anon`）+ 路径 + 键，存 Redis 时用 SHA-256 摘要。
- 指纹 = 方法 + 路径 + query + 请求体（表单请求用排序后的参数）。
- 首个请求只有**成功**（HTTP 2xx 且 body `code == 200`）才缓存，窗口见上表；窗口内原样重放首个响应，并带 `Idempotent-Replayed: true`。窗口过后同键请求重新执行：业务层复用待支付单和已冻结的微信商户单号，不会重复扣款。任何错误都会释放键，客户端可以用同一个键重试。
- 同一个键配不同的请求体 → HTTP 422 `IDEMPOTENCY_KEY_REUSED`；首个请求仍在处理（处理中记录最多保留 2 分钟）→ HTTP 409 `IDEMPOTENCY_IN_PROGRESS` + `Retry-After: 1`。
- Redis 不可用时放行并记 WARN，不阻断下单；既有业务级幂等（如报名 `requestId` 的 `createOrReplay`）照常生效。
- 开关：`chengyin.idempotency.enabled`（默认 true）；`chengyin.idempotency.paths` 可以覆盖路由列表（逗号分隔，Ant 风格）；覆盖后窗口仍按路径定：命中上表支付参数路由的是 5 分钟，其余 24h。不要把上面「不覆盖」的路由加回去。
