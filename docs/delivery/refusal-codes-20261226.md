# 拒绝原因机器码清单（refusal codes，2026-12-26）

> 只读梳理，本文件不改任何代码。服务端：`chengyin` master `da162c5e`；App：`chein-app` `ui/batch-1222-b34` `c2c59fb38`（只读）。
> 每行标注「代码已读」或「不确定」。未读到的不猜。

## 0. 背景与现状（代码已读）

- 服务端所有错误响应经 `ErrorEnvelope.decorate`（`chengyinhub-common/.../core/domain/ErrorEnvelope.java:35`）补 `errorCode`。调用点没给码时按 `classify`（同文件 `:76`）推断：数字码 401/403/404/400/429/5xx 直接对应；`code=500` 再看少量短语（售罄/名额已满/库存不足/已抢完 → `SOLD_OUT`，已报名/已注册 → `ALREADY_REGISTERED`，过于频繁 → `RATE_LIMITED`，请先登录 → `AUTH_EXPIRED`）；其余落 `BUSINESS_REJECTED`。
- 所以「只有中文句子」的拒绝今天下发的是推断码 `BUSINESS_REJECTED`（或 `VALIDATION_FAILED`/`CONFLICT`/`NOT_FOUND`/`FORBIDDEN`）。这些码说明类别，不说明原因，App 无法据此选出具体英文句子。下文「现有 errorCode」一列写「无（推断 X）」即指这种情况。
- 已有的领域码（不在 `ErrorCode` 枚举里，由调用点直接 `put("errorCode", …)` 或 `ServiceException.detailMessage` 经 `BaseController.codedServiceException`（`chengyinhub-common/.../core/controller/BaseController.java:148`）下发）原样保留，`decorate` 不覆盖。
- App 侧：`Core/BackendErrorCatalog.swift` 是唯一的通用码→英文表（`codes` 约 150 条、`messages` 约 30 条中文原句），但只有少数页面调用它；多数服务自行把错误映射成本地 key 或通用失败句。


## 1. 读法

- 列：`#` · 路由 · Java 文件:行 · 中文句子 · 今天的 errorCode · App 英文页面今天显示什么（Swift 文件:行 → 英文） · 原因是否改变下一步 · 状态（**已读**＝调用链两端都读过；**不确定**＝注明哪一环没读到）。
- 路径缩写：`api/…Controller.java` = `chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/`；`framework/…` = `chengyinhub-framework/src/main/java/com/chengyinhub/framework/`；`system/…` = `chengyinhub-system/src/main/java/com/chengyinhub/business/`。Swift 路径相对 `chein-app` 根目录。
- 「无（推断 X）」：调用点只给中文句子，`ErrorEnvelope.classify` 推断出 X。
- 范围只含 `chein-app` 的 `Core/`、`App/` 里真实出现的路由。

## 2. 登录与注册

App 实际调用：`api/sms/send`、`api/login/phone`、`api/login/password`、`api/login/apple/nonce`、`api/login/apple`、`api/login/wechat/app`、`api/account/phone/link(/confirm)`、`api/user/login-password/send-code|set`（`Core/APIConfiguration.swift:28-38`、`Core/AccountPhoneLink.swift:12-13`；调用点 `Core/AuthChannelService.swift:261/283/285-310`、`Core/WeChatAppAuth.swift:137`）。App 没有调用 `/api/register`、`/api/register/web`、`/api/login/code`、`/api/findpass`，不列。登录页错误统一走 `Core/AuthChannelService.swift:241-257` → `Core/AuthChannelCoordinator.swift:208-240` → `App/LoginView.swift:681`，英文在 `Resources/Localizable.xcstrings`。`api/us/auth/apple/*` 在 chengyin 没有控制器，App 按 `US_APPLE_*` 处理，不在本表。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 2.1 | api/login/phone | `api/ApiLoginController.java:677`（多次错误后同句：`framework/web/service/SmsVerificationService.java:118-146`） | 验证码错误或已过期 | 无（推断 BUSINESS_REJECTED） | `Core/AuthChannelService.swift:255` **比对中文原句** → `auth.channels.codeRejected` "The code is wrong or has expired." | 是：重输或重发验证码 | 已读 |
| 2.2 | api/sms/send | `framework/web/service/SmsVerificationService.java:70,77` | 发送过于频繁，请稍后再试 | `SMS_RATE_LIMITED` | `AuthChannelService.swift:27` → "Too many requests. Wait a moment, then try again." | 是：等待 | 已读 |
| 2.3 | api/login/password | `framework/web/service/PasswordSignInError.java:6`（`PasswordSignInService.java:80,97`） | 手机号或密码错误 | `PASSWORD_INCORRECT` | `Core/PasswordSignIn.swift:102` → "Incorrect phone number or password" | 是：改密码或用验证码 | 已读 |
| 2.4 | api/login/password | `PasswordSignInError.java:7`（`PasswordSignInService.java:194`） | 尝试次数过多，请稍后再试 | `PASSWORD_LOCKED`（带 `data.retryAfterSeconds`） | `PasswordSignIn.swift:103-105` → "Too many attempts. Try again later."，`App/LoginView.swift:692` 显示分钟数 | 是：等待或用验证码 | 不确定（分钟数文案未读） |
| 2.5 | api/sms/send | `SmsVerificationService.java:83` | 今日验证码发送次数已达上限，请明天再试 | `SMS_DAILY_LIMIT` | `AuthChannelService.swift:28` → "You've reached today's limit for verification codes. Try again tomorrow." | 是：明天或改用 Apple/密码 | 已读 |
| 2.6 | api/login/phone（及 api/login/apple、api/account/phone/link） | `framework/aspectj/RateLimiterAspect.java:69`（注解 `ApiLoginController.java:661`） | 访问过于频繁，请稍候再试 | `RATE_LIMITED`（显式，body code 仍 500） | **未映射**：`AuthChannelService.swift:254` 只认 `SMS_RATE_LIMITED` → "This request wasn't accepted. Check your details or try again later."；Apple 显示 "Apple sign-in didn't finish. Try again."；绑定手机显示 "Request failed. Try again later."（`Core/AccountPhoneLink.swift:253`） | 是：应提示等待，而非检查信息 | 已读 |
| 2.7 | api/sms/send | `SmsVerificationService.java:101` | 验证码发送失败 | `SMS_SEND_FAILED` | 未单独映射 → `AuthChannelCoordinator.swift:232` "Couldn't send the code. Try again later." | 否：重试 | 已读 |
| 2.8 | api/sms/send | `SmsVerificationService.java:54`（`+` 号码） | 手机号格式不正确 | `SMS_INTL_NOT_CONFIGURED` | `AuthChannelService.swift:29` → "Codes can't be sent to this number's region yet. Try another number or sign in with Apple." | 是：换号或用 Apple | 已读 |
| 2.9 | api/sms/send | `SmsVerificationService.java:54`（非 1 开头 11 位） | 手机号格式不正确 | `SMS_INVALID_PHONE` | `AuthChannelService.swift:31` → "Enter an 11-digit phone number." | 是：改号码 | 已读 |
| 2.10 | api/login/phone、api/login/apple | `ApiLoginController.java:687,1049` | 账号已被冻结 | 无（推断 BUSINESS_REJECTED） | `AuthChannelService.swift:19,256` **比对中文原句** → "This account is frozen" | 是：停止重试，联系客服 | 已读 |
| 2.11 | api/login/phone、api/login/apple | `ApiLoginController.java:690,1052` | 账号已删除 | 无（推断 BUSINESS_REJECTED） | `AuthChannelService.swift:20,256` **比对中文原句** → "This account was deleted" | 是：停止重试 | 已读 |
| 2.12 | api/login/password | `PasswordSignInError.java:9-10`（`PasswordSignInService.java:101,104`） | 账号已被冻结 / 账号已删除 | `ACCOUNT_FROZEN` / `ACCOUNT_DELETED` | `PasswordSignIn.swift:109-110` → 同 2.10/2.11 | 是 | 已读 |
| 2.13 | api/login/password | `PasswordSignInError.java:5,8` | 密码登录暂未开放 / 暂时无法使用密码登录，请稍后重试或使用验证码登录 | `PASSWORD_SIGN_IN_DISABLED` / `PASSWORD_SIGN_IN_UNAVAILABLE` | `PasswordSignIn.swift:107-108` → "Password sign-in is unavailable. Use a code." | 是：改用验证码 | 已读 |
| 2.14 | api/login/apple | `ApiLoginController.java:1034` | Apple 登录已过期，请重新登录 | `APPLE_NONCE_*`（MISSING/MALFORMED/MISMATCH/REPLAYED_OR_EXPIRED/STORE_UNAVAILABLE） | 未映射 → `AuthChannelCoordinator.swift:367` "Apple sign-in didn't finish. Try again." | 否：重试即正确 | 已读 |
| 2.15 | api/login/apple | `ApiLoginController.java:1023,1028` | Apple 身份校验失败 | 无（推断 BUSINESS_REJECTED） | 同上 "Apple sign-in didn't finish. Try again." | 否 | 已读 |
| 2.16 | api/login/apple | `ApiLoginController.java:1015` | Apple登录未配置 | 无（推断 BUSINESS_REJECTED） | 同上 "Apple sign-in didn't finish. Try again." | 是：重试无用，应改用手机号 | 已读 |
| 2.17 | api/login/phone、api/login/apple | `ApiLoginController.java:733,1081` | 注册失败 | 无（推断 BUSINESS_REJECTED） | 手机："This request wasn't accepted. Check your details or try again later."；Apple：同 2.14 | 否：稍后重试 | 已读 |
| 2.18 | api/login/wechat/app | `ApiLoginController.java:832,840,884,887` | 微信服务暂时不可用，请稍后重试 / 微信 errmsg / 账号已被冻结 / 账号已删除 | 无（推断 BUSINESS_REJECTED） | `Core/WeChatAppAuth.swift:147` 任何非 200 → "WeChat sign-in was rejected" | 是：冻结/删除的原因丢失 | 已读 |
| 2.19 | api/account/phone/link | `ApiLoginController.java:258` → `AccountLinkOutcome.java:10` | 验证码错误或已过期 | `ACCOUNT_LINK_CODE_INVALID` | `AccountPhoneLink.swift:245` → `App/AccountPhoneLinkView.swift:79` "The code is wrong or has expired" | 是 | 已读 |
| 2.20 | api/account/phone/link | `AccountLinkOutcome.java:11` | 该手机号已有账号，确认后可合并为一个账号 | `ACCOUNT_LINK_CONFIRM_REQUIRED` | 合并确认框 `CheinUI/Sources/L01Frame/L01PhoneLink.swift:53-57` | 是：确认合并或取消 | 已读 |
| 2.21 | api/account/phone/link(/confirm) | `AccountLinkOutcome.java:13-15` | 两个账号都有数据，请联系客服处理 等三句 | `ACCOUNT_LINK_REVIEW_REQUIRED` / `_IDENTIFIER_CONFLICT` / `_ACCOUNT_UNAVAILABLE` | `AccountPhoneLink.swift:250-251` → "Please contact support. Nothing has changed yet." 或变体 | 是：联系客服 | 不确定（各码对应哪个变体未追） |
| 2.22 | api/account/phone/link/confirm | `AccountLinkOutcome.java:12` | 确认已过期，请重新验证手机号 | `ACCOUNT_LINK_TICKET_INVALID` | `AccountPhoneLink.swift:249` → `Core/AccountPhoneLinkFlow.swift:340` `.expired` | 是：重新验证 | 不确定（`.expired` 英文未找到） |
| 2.23 | api/account/phone/link(/confirm) | `AccountLinkOutcome.java:16` | 操作正在处理，请稍后重试 | `ACCOUNT_LINK_BUSY` | `AccountPhoneLinkView.swift:85` "Your account is busy. Verify again in a moment." | 是：稍候 | 已读 |
| 2.24 | api/user/login-password/set | `PasswordSignInError.java:13-14` | 验证码错误或已过期 / 密码需为 8 到 64 个字符… | `SMS_CODE_INCORRECT` / `PASSWORD_INVALID` | `App/LoginPasswordPage.swift:85` "Incorrect or expired code"；`.tooSimple` "Use at least 8 characters and avoid common passwords" | 是 | 已读 |
| 2.25 | api/user/login-password/send-code | `PasswordSignInService.java:123,131-134` | （转发短信服务句子） | `SMS_RATE_LIMITED` / `SMS_DAILY_LIMIT` / `SMS_NOT_SENT` | `LoginPasswordPage.swift:86-88` 三句对应英文 | 是 | 已读 |

小结：登录区多数已有领域码；缺码且重要的是 2.1、2.10/2.11、2.16、2.18，App 目前靠**比对中文原句**兜住 2.1/2.10/2.11，服务端改一个字就会失效。2.6 服务端已给 `RATE_LIMITED`，缺的是 App 映射（见第 10 节）。
