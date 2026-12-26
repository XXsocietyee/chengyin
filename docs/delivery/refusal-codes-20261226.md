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
## 3. 报名与票

App 实际调用：`api/registration/quote`、`/create`（`Core/RegistrationProduction.swift:173,191`）、`/pay/app`（`Core/RegistrationPayFlow.swift:9`、`Core/OrderLifecycleCoordinator.swift:8`）、`/cancel`、`/cancel-refund`（`OrderLifecycleCoordinator.swift:9-10`）、候补 `api/club/event-ops/waitlist/join`（`Core/RegistrationWaitlist.swift:150`）、`api/official/signup-command`（`Core/PlayerGapRoutes.swift:173`、`Core/OfficialAttendanceService.swift:18`）、门口核销 `api/registration/scan_dynamic_code`（`Core/ClubGroupCodePort.swift:309,372`）。平台通行证写路由（`orders`、`orders/{}/pay`、`cancel`、`refund-apply`）编译进来但不发送（`Core/PlatformPass.swift:61-69`，`App/MPParityPassSession.swift:352` 拒绝），只读路由与 `api/platform-pass/apple/transactions`（`Core/ApplePass.swift:128,160`）已带 `reasonCode`，不列。票夹只读（`Core/TicketWalletService.swift:25,69`）。

两条通用英文规则：建单/询价：`App/RegistrationSheetView.swift:923-926` 只在 `App/CoreLoopCopy.swift` 有译文时保留服务端句子，否则只显示标题 `mpfresh.registration.submitRefused`（`:1375-1377`）"Registration isn't available right now"（下称 RSV）。取消/退款：`App/CheinDataL13OrdersLive.swift:179`（`:925`）"Not accepted. Contact Support"；旧页 `App/OrderLifecycleView.swift:70` 显示中文原句。支付：`App/RegistrationPaySection.swift:441` 经 `sentence(_:)`（`:465-468`）**原样显示服务端句子**。

CRS = `system/service/impl/CmsRegistrationServiceImpl.java`，GATE = `system/service/impl/RegistrationOrderCreateGateImpl.java`，RRA = `chengyinhub-admin/.../web/service/registration/RegistrationRedemptionApplication.java`，CWS = `system/service/impl/ClubWaitlistServiceImpl.java`。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 3.1 | quote、create | CRS:2998 | 票种已售罄 | 无（推断 SOLD_OUT，500） | RSV | 是：改为候补 | 不确定（页面对已售罄票种是否仍发询价未查；并发下可到达） |
| 3.2 | create | CRS:759；`system/service/support/RegistrationQuantityPolicy.java:44` | 库存不足,请重试 / 库存不足,仅剩 N 张 | 无（推断 SOLD_OUT） | RSV | 是：减少张数或候补 | 已读 |
| 3.3 | create | GATE:136 | 价格已更新，请重新确认（409） | 无（推断 CONFLICT） | `Core/RegistrationCoordinator.swift:355-359` → `RegistrationSheetView.swift:1351-1353` "This registration didn't finish" + "Submit again"（所有无订单码的 409 同此） | 是：先看新价格 | 已读 |
| 3.4 | pay/app | CRS:2348（控制器给 410：`api/ApiRegistrationController.java:292`） | 订单已过期,请重新报名 | 无（推断 BUSINESS_REJECTED，410 无规则） | `RegistrationPaySection.swift:426-428` "The price has changed. Refresh it and try again." + "Place a new order"（原因说错） | 是：重新下单 | 已读 |
| 3.5 | quote、create | CRS:3020 | 该场次已开始，不能再报名 | 无（推断 BUSINESS_REJECTED） | RSV | 是：已开始，别再试 | 已读 |
| 3.6 | quote、create | CRS:2808、3014 | 票种报名已截止 | 无（推断 BUSINESS_REJECTED） | RSV（译表只有「报名已截止」全句） | 是：报名已截止 | 已读 |
| 3.7 | quote、create | CRS:2102 | 请先加入俱乐部再报名 | 无（推断 BUSINESS_REJECTED；403 在 catch 中丢失） | `CoreLoopCopy.swift` **比对中文原句** → "Join the club before registering" | 是：先加入俱乐部 | 已读 |
| 3.8 | quote、create | CRS:1985、757 | 剩余名额已为俱乐部会员保留 | 无（推断 BUSINESS_REJECTED） | `CoreLoopCopy.swift` **比对中文原句** → "Remaining spots are reserved for club members" | 是：入会或等待 | 已读 |
| 3.9 | create | CRS:2594 | 这一场你还有一笔订单没有完成支付 | `PENDING_ORDER_EXISTS`（带 `data.registrationId`） | `RegistrationCoordinator.swift:374-376` 打开该订单 | 是：去付那一单 | 不确定（跳转后页面文案未读） |
| 3.10 | quote、create、pay/app | GATE:110 | 请先绑定手机号，再购买（400） | 无（推断 VALIDATION_FAILED） | 建单：RSV；支付：`RegistrationPaySection.swift:441` **中文原句** | 是：先绑手机号 | 已读 |
| 3.11 | create、pay/app | GATE:125 | 请先补全参与人姓名，再购买 | 无（推断 VALIDATION_FAILED） | 同 3.10 | 是：补姓名 | 已读 |
| 3.12 | quote、create | GATE:99（句子在 `system/service/IMerchantBusinessStatusService.java:15`） | 商家暂停营业，暂不可报名（423） | 无（推断 BUSINESS_REJECTED） | RSV | 是：稍后再来 | 已读 |
| 3.13 | quote、create（候补认领） | CWS:661、636 | 候补名额无效、已过期或不属于当前报名 / 候补名额已被使用 | 无（推断 BUSINESS_REJECTED） | RSV | 是：重新候补 | 已读 |
| 3.14 | waitlist/join | CWS:100、113 | 你已在该票种候补队列中（409） | 无（推断 CONFLICT） | `RegistrationSheetView.swift:916-918` "The waitlist didn't accept this. Try again later." | 是：已在候补，别重试 | 已读 |
| 3.15 | waitlist/join | CWS:95 | 当前仍有名额，请直接报名 | 无（推断 CONFLICT） | 同上 | 是：直接报名 | 已读 |
| 3.16 | waitlist/join | CWS:78、97 | 仅俱乐部正常成员可候补 / 你已有该票种的有效报名 | 无（推断 FORBIDDEN / CONFLICT） | 同上 | 是 | 已读 |
| 3.17 | pay/app | CRS:2669 | 这一场你已有一笔付款成功的订单，这一笔不能再支付 | `ORDER_SUPERSEDED` | `RegistrationPaySection.swift:441` **中文原句**（App 未用此码选句） | 是：去看已付订单 | 已读 |
| 3.18 | pay/app | `system/service/impl/RegistrationCheckoutServiceImpl.java:425` | 该订单需在小程序内支付 | `XPAY_CHANNEL_ONLY` | 同上 **中文原句** | 是：去小程序付 | 已读 |
| 3.19 | cancel | `RegistrationCheckoutServiceImpl.java:315,318,286` | 订单已支付，如需取消请在订单详情申请 / 订单正在支付中… | 无（推断 BUSINESS_REJECTED）；`:286` 的 `XPAY_PAYMENT_IN_PROGRESS` 在 `ApiRegistrationController.java:385-388` 的 `catch (Exception)` 中丢失 | `CheinDataL13OrdersLive.swift:179` "Not accepted. Contact Support" | 是：应申请退款 | 已读 |
| 3.20 | cancel-refund | `system/util/RefundPolicy.java:416,419,210`（`TeamGroupServiceImpl.java:319` 抛出） | 已错过退款截止时间，不可退款 / 场次已开始，不可退款 / 已核销报名不可退款 | 无（推断 BUSINESS_REJECTED） | 同上 | 是：不能退款 | 已读（App 先看 `refundable`，属边缘情况） |
| 3.21 | official/signup-command | `system/service/impl/OfficialEventV2ServiceImpl.java:580`；`OfficialEventServiceImpl.java:144` | 报名人数已满 | 无（code 200 回执 `state: REJECTED`，信封不运行） | `App/CheinDataL11CheckoutLive.swift:876-881` "Signup wasn't accepted" | 是：已满，别再试 | 已读 |
| 3.22 | official/signup-command | `OfficialEventV2ServiceImpl.java:568,570,575` | 活动已暂停 / 活动当前不可报名 / 当前参与资格已失效 | 无（回执） | 同上 | 是：暂停可等，其余终止 | 已读 |
| 3.23 | signup-command（attendance-claim） | `system/service/impl/OfficialEventAttendanceService.java:80,83,84` | 报名资格无效 / 赛事当前不受理签到 / 当前不在签到窗口 | 无（回执） | `CheinUI/Sources/L11Checkout/L11LiveDetail.swift:1151-1153` "The code isn't available right now" | 是：签到开放后再来 | 已读 |
| 3.24 | scan_dynamic_code（主理人门口） | RRA:1096 | 该订单已核销 | 无（推断 BUSINESS_REJECTED；`data.alreadyVerified`） | `CheinUI/Sources/L09ClubOffice/CheckinScan.swift:112,146` **按中文词匹配** → "Ticket already used" | 是：别重复放行 | 已读 |
| 3.25 | scan_dynamic_code | `chengyinhub-common/.../utils/VerifyDynCodeUtil.java:110`（RRA:678 返回） | 已过期 | 无（推断 BUSINESS_REJECTED；`data.notRedeemed`） | `CheckinScan.swift:114,147,161` "Ticket code expired" / "Ask the player to refresh the code" | 是：让玩家刷新码 | 已读 |
| 3.26 | scan_dynamic_code | `chengyinhub-admin/.../web/service/verify/RegistrationDynCodeLedger.java:22`（RRA:92,678） | 入场码已更新，请出示最新入场码 | 无（推断 BUSINESS_REJECTED） | `CheckinScan.swift:117,153` "Check-in not confirmed" | 是：出示最新码 | 已读 |
| 3.27 | scan_dynamic_code | `system/service/RegistrationSeatService.java:59`（RRA:121,806） | 俱乐部场次开始前60分钟内才可核销 | 无（推断 BUSINESS_REJECTED） | "Check-in not confirmed" | 是：临近开场再扫 | 已读 |
| 3.28 | scan_dynamic_code | RRA:543 | 订单未完成支付或已退款，无法核销 | 无（推断 BUSINESS_REJECTED） | "Check-in not confirmed" | 是：不要放行 | 已读 |
| 3.29 | scan_dynamic_code | RRA:833 | 多人订单请逐席位出示核销码，整单码不能代替逐人核销 | 无（推断 BUSINESS_REJECTED） | "Check-in not confirmed" | 是：逐人扫码 | 已读 |

小结：报名区已有 `PENDING_ORDER_EXISTS`、`ORDER_SUPERSEDED`、`XPAY_CHANNEL_ONLY`、`XPAY_PAYMENT_IN_PROGRESS`、`REGISTRATION_SAVED_UNCONFIRMED`，但 App 只用它们决定订单流程，不用来选句子。服务端有两处吞码：`ApiRegistrationController` 的 `/quote` catch（`:122` 重建 `new AjaxResult(code,msg)`）与 `/cancel`、`/cancel-refund` 的 `catch (Exception)`。`official/signup-command` 是回执形态，需在回执上 `put("errorCode", …)`（同 `TeamEventCommandService.java:89` 的做法）。
## 4. 开局与游玩

App 实际调用（均在 `Core/`）：`api/play/nodes`（开局/续局，`PlayExperienceService.swift:99`）、`api/play/arrive|answer|checkin|photo`（`:195`）、`api/play/puzzle/hint`、`api/play/hint/unlock`（`:206`）、`api/play/help/use`（`:509`）、`api/play/advanced/start`（`PlayAdvancedRuntime.swift:246`）。

两处通用英文兜底：问题框 `App/PlayExperienceView.swift:3151-3156`（"This action wasn't accepted" / "We couldn't confirm this. Refresh to check."，调用 `BackendErrorCatalog` 时 `code: nil`，**服务端给的码被忽略**）；未提交行 `App/PlayRecoveryViews.swift:136-141`（"This submission didn't go through. You can submit again."）。PBC = `chengyinhub-admin/.../web/service/play/PlayBasicCommandApplication.java`，PNA = `system/service/support/PlayNodeAccessService.java`，AGR = `system/service/impl/AdvancedGameRuntimeServiceImpl.java`，TRR = `system/service/impl/TopicRouteRuntimeServiceImpl.java`，PEA = `chengyinhub-admin/.../web/service/play/PlayEntryApplication.java`。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 4.1 | api/play/answer | PBC:435 | 答案不正确（带 `data.answerWrong`） | 无（推断 BUSINESS_REJECTED）；`ANSWER_WRONG` 在 `PlayCommandErrorContract.java:96` 已有但此处未用 | `App/PlayExperienceView.swift:2884` → `playx.answer.wrongDefault`（靠 `answerWrong` 字段） | 是：换答案 | 已读 |
| 4.2 | api/play/arrive | PBC:808 | 离起点太远，请到起点 300 米内再开始 | `ARRIVE_TOO_FAR`（对照） | `App/PlayRecoveryViews.swift:42-45` → arrival 文案 + "Locate again" | 是：走近 | 已读 |
| 4.3 | api/play/nodes（自玩） | PEA:137 | 请先购买自玩通行证（code 402） | 无（推断 BUSINESS_REJECTED） | `Core/PlayExperienceCoordinator.swift:486` 把 402 当过期，载入只读历史；问题框通用句 | 是：先买通行证 | 已读 |
| 4.4 | api/play/arrive/answer/checkin/photo/puzzle | PNA:236（经 :302、:122） | 活动未开始 | 无（推断 BUSINESS_REJECTED） | 作答：`PlayExperienceView.swift:2887` "Something went wrong. Please try again."；到达：`PlayRecoveryViews.swift:42` "Your arrival wasn't recorded"；另显示 "You can submit again"（误导） | 是：等活动开始 | 已读 |
| 4.5 | 同上 | PNA:237 | 活动已结束 | `SESSION_ENDED`（经典站点忽略此码，同 4.4 通用句；仅 advanced/action 用：`App/PlayAdvancedView.swift:517` "This run has ended"） | 见左 | 是：本局已结束 | 已读 |
| 4.6 | 同上 | `system/service/support/CurrentPlayRegistration.java:236-237`（经 PNA:294,323） | 请先购买自玩通行证 / 请先报名并完成支付 / 当前自玩资格已失效 / 当前报名资格已失效 | `PASS_REQUIRED` / `QUALIFICATION_LOST` / `SEAT_SOURCE_REFUNDED` | 经典站点忽略码 → 同 4.4；advanced/action → `PlayAdvancedView.swift:518-519` "Your ticket is no longer valid" / "Your registration is no longer valid" | 是：买通行证或报名 | 已读 |
| 4.7 | api/play/advanced/start | AGR:2366 | 这一站还没到开放时间(HH:MM–HH:MM) | 无（推断 BUSINESS_REJECTED） | `PlayAdvancedView.swift:86` → 问题框通用句 | 是：开放时间再来 | 已读 |
| 4.8 | api/play/hint/unlock | `system/service/impl/PuzzlePlayServiceImpl.java:315`（:368；`PlayPuzzleCommandApplication.java:165` 透传） | 积分不足 | 无（推断 BUSINESS_REJECTED） | `PlayExperienceCoordinator.swift:891` → 问题框通用句 | 是：先攒积分 | 已读 |
| 4.9 | api/play/help/use | `system/service/support/PlayHelpCostApplication.java:164` | 积分不足 | `VALIDATION_FAILED` + `reasonCode: POINTS_INSUFFICIENT`（对照） | `App/PlayHelpLadderPanel.swift:300` "Not enough points. This hint is still locked." | 是 | 已读 |
| 4.10 | api/play/advanced/start | AGR:4755、4758 | 活动未开始 / 活动已结束 | 无（推断 BUSINESS_REJECTED），此处不给 `SESSION_ENDED` | `PlayAdvancedView.swift:86` 通用句 | 是 | 已读 |
| 4.11 | api/play/advanced/start | AGR:1612；`CurrentPlayRegistration.java:236-237` | 请先报名并完成支付 / 当前自玩资格已失效 … | 无：`Denied` 的 reasonCode 在 `api/ApiAdvancedPlayController.java:67` 被 `error(msg)` 丢掉 | `PlayAdvancedView.swift:86` 通用句 | 是：买通行证或报名 | 已读 |
| 4.12 | api/play/arrive（自由探索门店站） | PNA:342，PBC:671 返回 | 本场已结束 | **`TEAM_LEAD_REQUIRED`（码错）** | `Core/PlayCommandRefusal.swift:125` → `PlayRecoveryViews.swift:42` "Waiting for the team leader" / "Ask your team leader to release the chapter."（无队长，且本局已结束） | 是：本局已结束 | 已读 |
| 4.13 | api/play/advanced/start | AGR:4743 | 请先完成上一站 | 无（推断 BUSINESS_REJECTED）；经典站点同情形给 `ROUTE_LOCKED` | `PlayAdvancedView.swift:86` 通用句 | 是：先去上一站 | 已读 |
| 4.14 | api/play/advanced/start | TRR:439、450；AGR:346 | 请先完成开局流程 / 这一关要在主题路线开局后才能玩 | 无（推断 BUSINESS_REJECTED） | 通用句 | 是：先完成开局 | 已读 |
| 4.15 | api/play/nodes（活动） | TRR:1983（经 PEA:221） | 活动已取消 | 无（推断 BUSINESS_REJECTED） | `PlayExperienceCoordinator.swift:1379` → 通用句 | 是：活动取消，别再试 | 已读 |
| 4.16 | api/play/nodes（活动） | TRR:1986 | 活动当前不可用 | 无（推断 BUSINESS_REJECTED） | 通用句 | 是 | 已读 |
| 4.17 | api/play/nodes | TRR:2040、296 | 路线尚未发布 | 无（推断 BUSINESS_REJECTED） | 通用句 | 是：路线未上线 | 已读 |
| 4.18 | api/play/nodes | PEA:106、121 | 活动或主题不存在 | 无（推断 BUSINESS_REJECTED） | 通用句 | 是 | 已读 |
| 4.19 | api/play/nodes、advanced/start | `system/service/support/ContentCapabilityRequirements.java:312` | 当前客户端缺少本局所需能力，请升级客户端 | 无（推断 BUSINESS_REJECTED）；orient 开局已给 `CONTENT_CAPABILITY_UNSUPPORTED`（`OrientSessionServiceImpl.java:449`） | `Core/PlayContentCompatibility.swift:79` **比对中文原句** → `PlayExperienceView.swift:753` "This version can't show everything in this run. Update the app…" | 是：升级 App | 已读 |
| 4.20 | api/play/help/use | `chengyinhub-admin/.../web/service/play/PlayHelpApplication.java:430` | 本局已结束，不能使用帮助 | `VALIDATION_FAILED`（400，无 reasonCode） | `PlayHelpLadderPanel.swift:302` "This hint is unavailable right now" | 是：本局已结束 | 已读 |
| 4.21 | api/play/puzzle/hint | `PuzzlePlayServiceImpl.java:106` | 请先查看上一条提示 | 无（推断 BUSINESS_REJECTED） | 通用句 | 是 | 不确定（App 可能只给下一级，此句或不可达） |
| 4.22 | api/play/arrive 等 | PNA:295、325 | 请先报名并完成支付 / 请先购买自玩通行证（402） | 无（推断 BUSINESS_REJECTED） | 同 4.4 | 是 | 不确定（`require()` 似先抛 `Denied`，此两行可能不执行） |
| 4.23 | api/play/nodes | PEA:250；`PlayNodeQueryApplication.java:152` | 路线状态已更新，请重试 / 路线状态暂时不可用，请重试 | 无（推断 BUSINESS_REJECTED） | 通用句（"Refresh to check" 合适） | 否 | 已读 |

不是拒绝：活动窗口未开或未报名时 `api/play/nodes` 返回成功 + `registered:false` / `playable:false` + `timeNote`（`PlayNodeQueryApplication.java:918-919`），不在表内。

小结：游玩区已有成套领域码（`PlayCommandErrorContract`：`ARRIVE_*`、`SCAN_CODE_*`、`INTENT_*`、`ROUTE_LOCKED`…；`CurrentPlayRegistration`：`PASS_REQUIRED`…；`PNA`：`SESSION_ENDED`），缺口集中在**开局**（`api/play/nodes`、`api/play/advanced/start`）用 `IllegalStateException` 只带句子。4.12 是现有码用错。App 的问题框不读 errorCode，需要一起改才会生效。
## 5. 组队

App 实际调用：`api/team/command`（join/quit/handle/disband/join-mode，`Core/TeamHTTPService.swift:80`，发起于 `App/CheinDataL10TeamsLive.swift:253,464,673`）、`api/team/info`（邀请码查询，`CheinDataL10TeamsLive.swift:194`）、`api/team/apply`（附近队伍，`Core/NearbyTeamHTTPWriteAdapter.swift:187`）、`api/team/create`（`TeamHTTPService.swift:70`）。PTS = `system/service/impl/PlayTeamServiceImpl.java`；L10 = `CheinUI/Sources/L10Teams/`。

注意：`api/team/command` 拒绝时返回 code 200 + `state: REJECTED` 回执（`system/service/impl/TeamEventCommandService.java:83-89`），`ErrorEnvelope` 不运行，**没有推断码**。只有抛 `TeamRejection(code,msg)`（`IPlayTeamService.java:65`）的地方才带码；抛普通 `IllegalStateException` 的地方回执只有句子。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 5.1 | api/team/command join | PTS:287 | 持有这一场的票才能加入 | `TICKET_REQUIRED` | `CheinDataL10TeamsLive.swift:288` → `L10/MyTeamsView.swift:402` "A ticket for this session is needed to join" | 是：先买票 | 已读 |
| 5.2 | api/team/command join | PTS:291 | 队伍已满或已停止招募 | `TEAM_FULL` | `MyTeamsView.swift:405` "Team is full" | 是：换队 | 已读 |
| 5.3 | api/team/info（邀请码） | PTS:158-159（`api/ApiPlayTeamController.java:108-111` 捕获） | 邀请已失效 | `TEAM_INFO_REFUSED`（与 PTS:165「无权查看该队伍」共用） | `CheinDataL10TeamsLive.swift:200` 丢码 → `MyTeamsView.swift:320-321` "That code didn't match — check it and try again" | 是：应找队长要新链接，不是重输 | 已读 |
| 5.4 | api/team/command join（被队长拉黑） | PTS:278 | 暂时无法加入该队伍 | 无（回执无码） | `MyTeamsView.swift:409-411` "Can't join right now. Try again later" | 是：重试无用 | 已读 |
| 5.5 | api/team/command join（曾被拒/踢） | PTS:308 | 暂时无法加入该队伍 | `APPLY_REJECTED` | `L10/L10LiveCopy.swift:165` "Your request was declined" | 是：换队 | 已读 |
| 5.6 | api/team/command join | PTS:275 | 你已在队伍中 | 无（回执无码） | `L10LiveCopy.swift:183` **比对中文原句** → "You're already on this team" | 否 | 已读 |
| 5.7 | api/team/apply | PTS:513 | 持有这一场的票才能申请加入 | `TICKET_REQUIRED` | `L10TablesModel.swift:225` → `L10LiveCopy.swift:158` "Buy a ticket for this session first" | 是 | 已读 |
| 5.8 | api/team/apply | PTS:497 | 队伍已满或已停止招募 | `TEAM_FULL` | "Team is full" | 是 | 已读 |
| 5.9 | api/team/apply | PTS:540 | 已申请，等待队长同意 | `APPLY_PENDING` | "Request under review" | 是：等队长 | 已读 |
| 5.10 | api/team/apply | PTS:489、762 | 队伍不存在 | 无（推断 BUSINESS_REJECTED） | `L10LiveCopy.swift:193` **比对中文原句** → "This team no longer exists" | 是 | 已读 |
| 5.11 | api/team/create | PTS:110 | 报名成功后才能建队 | 无（推断 BUSINESS_REJECTED） | `TeamHTTPService.swift:137` 变成 `.rejectedCode("BUSINESS_REJECTED")` 并丢句子 → `L10/TeamLiveViews.swift:277-278` "Couldn't create the team. Try again later"（中文页同样是通用句） | 是：需先完成报名 | 已读 |
| 5.12 | api/team/create | PTS:103 | 该主题未开放组队 | 无（推断 BUSINESS_REJECTED） | 同上通用句 | 是：此处不开放组队 | 已读 |
| 5.13 | api/team/command quit | PTS:353 | 你不在该队伍中 | 无（回执无码） | `TeamLiveViews.swift:752` "Something went wrong. Try again later"（App 已备 `TEAM_NOT_MEMBER` 文案，服务端从未发） | 是：已不在队，刷新 | 已读 |
| 5.14 | api/team/command quit（队长） | PTS:368、372 | 队长移交失败，请重试 | `LEADER_HANDOVER_FAILED` | "Couldn't hand off captain" | 否：重试 | 已读 |
| 5.15 | api/team/command handle（队长审批） | PTS:332 | 对方已不再持有这一场的票 | `TICKET_REQUIRED`（与玩家自己没票同码） | `TeamLiveViews.swift:878` → "Buy a ticket for this session first"（**对队长说买票，错**） | 是：应拒绝该申请 | 已读 |
| 5.16 | api/team/command handle | PTS:322、340 | 申请已处理或已失效 | `APPLY_NOT_PENDING` | "This request was already handled" | 是 | 已读 |
| 5.17 | api/team/command disband/join-mode/handle | PTS:749（`requireLeader`） | 只有队长可以操作 | 无（回执无码） | `TeamLiveViews.swift:898/918/878` "Something went wrong. Try again later"（App 句子表只认 不是队长/非队长） | 是：已不是队长 | 已读 |
| 5.18 | api/team/command disband | PTS:407 | 队伍已结束或已解散 | 无（回执无码） | `TeamLiveViews.swift:918` 通用句 | 是 | 已读 |
| 5.19 | api/team/command join-mode | PTS:148 | 组队方式更新失败，请刷新后重试 | 无（回执无码） | `TeamLiveViews.swift:898` 通用句 | 是：刷新 | 已读 |

另：App 调用 `api/team/pool`、`/pool/hint`、`/pool/skip`、`/pool/timer/start`（`Core/TeamPool.swift:138-160`），chengyin 里没有这些路由（已 grep 确认），不列。

小结：组队区码体系齐全（`TICKET_REQUIRED`、`TEAM_FULL`、`APPLY_*`、`TEAM_STATE_CHANGED`…），缺口是仍抛 `IllegalStateException` 的几处；App 已备好 `TEAM_NOT_MEMBER`、`NOT_CAPTAIN`、`TEAM_CLOSED` 英文（`L10LiveCopy.swift:156-177`），服务端只需在这几处改抛 `TeamRejection`，**App 不用改**即可生效。
## 6. 俱乐部

App 实际调用：`api/club/join`、`api/club/quit`（`Core/ClubActionService.swift:25`，发起于 `App/CheinDataL08ClubsLive.swift:421`）、`api/club/join-request/approve|reject`、`api/club/remove-member`（`Core/ClubManagementContracts.swift:32-34`，`ClubManagementService.swift:52`）、`api/club/lead/checkin`（`Core/ClubLoopClient.swift:338`）、`api/club/event/rsvp`（`ClubLoopClient.swift:224`）。CLUB = `api/ApiClubController.java`。俱乐部动态与评论见第 7 节。

本区写入路径**只保留 msg**（`Core/ClubActionService.swift:55-56`、`Core/ClubManagementService.swift:58`）。入会/退出走 `CheinUI/Sources/L08Clubs/ClubDetail.swift:4120` 的 `L08LiveMap.copy(text)`（`L08LiveClubs.swift:12`），**英文页直接显示中文原句**；管理操作走 `ClubRest.swift:537` 的 `L08LiveMap.server`，英文页是通用句。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 6.1 | api/club/join | `system/service/impl/ClubParticipationGuardImpl.java:42`（经 `ClubMemberServiceImpl.java:397`；CLUB:1136 → 403） | 你当前无法参与该俱乐部 | 无（推断 FORBIDDEN） | `ClubDetail.swift:4120` **显示中文原句** | 是：受限，别重试 | 已读（无原始头路径经全局处理器的形状未核） |
| 6.2 | api/club/join | CLUB:1149 | 俱乐部不存在或未开放 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：俱乐部未开放 | 已读 |
| 6.3 | api/club/join | CLUB:1153 | 俱乐部入会方式已变化，请刷新后重试（409） | 无（推断 CONFLICT） | **中文原句** | 是：刷新后申请 | 已读 |
| 6.4 | api/club/join（需审批） | CLUB:1158 | 请先给主理人写一句申请留言 | 无（推断 BUSINESS_REJECTED） | **中文原句**（通常被 `Core/ClubActionContracts.swift:18-19` 本地拦住） | 是：写留言 | 已读 |
| 6.5 | api/club/quit | CLUB:1524 | 主理人不能直接退出；请先在成员治理中转让主理人，或解散俱乐部 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：先转让主理人 | 不确定（UI 是否对主理人隐藏退出未查） |
| 6.6 | api/club/join-request/approve、reject | `ClubMemberServiceImpl.java:487` | 入会申请不存在或已处理 | 无（推断 BUSINESS_REJECTED） | `App/CheinDataL08ClubsLive.swift:680` → `ClubRest.swift:537` "Not accepted. Try again later" | 是：已处理，无需重试 | 已读 |
| 6.7 | api/club/join-request/approve（申请人已被限制） | `ClubParticipationGuardImpl.java:42`（经 `ClubMemberServiceImpl.java:490`） | 你当前无法参与该俱乐部（主理人看到「你」） | 不确定（推测 FORBIDDEN） | `ClubRest.swift:537` 通用句 | 是：应拒绝该申请 | 不确定（全局处理器形状未读） |
| 6.8 | api/club/remove-member | CLUB:1088、1091 | 只有主理人可以移除管理员 / 只有主理人可以移除持有角色的成员 | 无（推断 BUSINESS_REJECTED） | `ClubRest.swift:498` → `:537` 通用句 | 是：只有主理人能做 | 已读 |
| 6.9 | api/club/lead/checkin | `system/service/support/ClubMeetupCheckinPolicy.java:134` | 请到集合点 | `CHECKIN_TOO_FAR` | `Core/ClubLoopClient.swift:102-106` "{N m} from the meeting point" | 是：走近 | 已读 |
| 6.10 | api/club/lead/checkin | `system/service/support/ClubMeetupCheckinFlow.java:323` | 仅本场已报名成员或领队可签到 | `CHECKIN_NOT_ELIGIBLE` | `ClubLoopClient.swift:89` "Register for this event to check in" | 是：先报名 | 已读 |
| 6.11 | api/club/event/rsvp | `system/service/impl/ClubEventRsvpServiceImpl.java:188` | 这场活动只对俱乐部成员开放 | `MEMBERS_ONLY` | `ClubLoopClient.swift:57` "For club members only" | 是：先加入 | 已读（CheinUI 消费端未追） |

未找到「俱乐部规则筛选」路由（两仓都没有）。俱乐部活动报名走官方报名命令，见第 3 节。

小结：签到与 RSVP 已有码；入会、退出、主理人管理完全无码，而且入会页在英文下直接露出中文。
## 7. 帖子与评论（广场、俱乐部动态）

App 实际调用：广场 v1 `api/v1/community/posts`（建、改、`/publish`、`/{id}/comments`、`/{id}/actions`）、`api/common/uploadOSS` + `media/register`（`Core/SquareWorkspaceService.swift:117,141,151,158`），赞与评论 `Core/SocialActionContracts.swift:186,204`（发起于 `App/CheinDataCommunityLive.swift:22,28,52`），关注 `api/user/follow/action`（`SocialActionContracts.swift:168`），举报 `api/v1/community/reports`（`Core/SquareReportService.swift:77`）；俱乐部动态 `api/club/post/create`、`api/club/post/comment/create`（`Core/ClubCommunityService.swift:99`，发起于 `App/CheinDataL08ClubAdminLive.swift:639`）。

本区 App **不读 errorCode**：评论/赞/关注走 `Core/SquareCommunityActionAccess.swift:155` / `Core/SocialActionService.swift:26` → `.failed(message:)`，英文页固定显示 `CheinUI/Sources/CheinRoute/CheinSafety.swift:115-123` 的 "That didn't go through. Try again later."（下称 SAFE）；发帖固定显示 `CheinUI/Sources/L06Messages/U3PostEditor.swift:103` 的 "The post wasn't accepted. Edit it and try again."（下称 PED）；俱乐部动态显示 `CheinUI/Sources/L08Clubs/L08PostTalk.swift:188/168`（下称 L08）。CPS = `system/service/impl/CommunityPostServiceImpl.java`，CLUB = `api/ApiClubController.java`，WXS = `system/service/impl/WxContentSecurityServiceImpl.java`。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 7.1 | POST api/v1/community/posts/{id}/comments | CPS:703 | 回复未通过安全检查，请修改后重试（400） | 无（推断 VALIDATION_FAILED） | `CheinUI/Sources/L06Messages/PostViews.swift:1676` → SAFE "Try again later." | 是：原文重试必败，需改字 | 已读 |
| 7.2 | POST api/v1/community/posts、/publish、PATCH 编辑 | CPS:357（发布）、CPS:284（编辑） | 内容未通过安全检查，请修改后重试（400） | 无（推断 VALIDATION_FAILED） | `App/CheinDataL06MessagesLive.swift:572-576` → PED | 是：改文字或图片 | 已读 |
| 7.3 | POST api/common/uploadOSS（COMMUNITY_POST） | `api/AppUploadService.java:521`（微信检测）、`:392`（已知违规图） | 图片包含违法违规内容，请重新选择 / 图片未通过内容安全检查，请更换后重试（HTTP 400） | 无（推断 VALIDATION_FAILED） | `Core/SquareWorkspaceService.swift:43` 非 2xx 当作未知 → `CheinDataL06MessagesLive.swift:597-610` "Photo didn't upload: the server didn't take it (it may be busy)… tap Publish to try again." | 是：应换图，App 却提示重试 | 已读 |
| 7.4 | POST …/comments | CPS:639 | 当前账号暂不可回复（403） | 无（推断 FORBIDDEN） | SAFE | 是：账号受限，重试无用 | 已读 |
| 7.5 | POST api/v1/community/posts、/publish | CPS:2205（经 :225、:325） | 当前账号暂不可发布（403） | 无（推断 FORBIDDEN） | PED "Edit it and try again"（建议错误） | 是：改内容无用 | 已读 |
| 7.6 | POST api/v1/community/posts、/publish | CPS:2208 | 发布过于频繁，请稍后再试（429） | 无（推断 RATE_LIMITED） | PED（建议错误） | 是：等待，不必改 | 已读 |
| 7.7 | POST …/comments | CPS:2182 | 该对话开启了慢速模式，请稍后再回复（429） | 无（推断 RATE_LIMITED） | SAFE | 是：等慢速间隔 | 已读 |
| 7.8 | POST …/comments | CPS:660 | 作者限制了谁可以回复（403） | 无（推断 FORBIDDEN） | SAFE | 是：先关注/加入 | 不确定（App 是否按 `viewerCanComment` 隐藏回复框未查） |
| 7.9 | POST …/comments（@RateLimiter 20/60s） | `framework/aspectj/RateLimiterAspect.java:69` | 访问过于频繁，请稍候再试 | `RATE_LIMITED`（显式） | SAFE（App 未读码） | 是：等一分钟 | 已读 |
| 7.10 | POST …/{id}/actions（赞） | CPS:594 | 该帖文已关闭互动（409） | 无（推断 CONFLICT） | `PostViews.swift:1647` → SAFE；信息流卡片 `CheinUI/Sources/L02Discover/Square.swift:448` "Something went wrong. Try again later." | 是：已关闭，别重试 | 已读 |
| 7.11 | POST …/actions、…/comments | CPS:588、CPS:656 | 帖文不存在或不可见（404） | 无（推断 NOT_FOUND） | SAFE / `Square.swift:448` | 是：刷新 | 已读 |
| 7.12 | PATCH/publish/delete 帖文 | CPS:2379（`stale()`） | 数据已变化，请刷新后重试（409） | 无（推断 CONFLICT） | PED "Edit it and try again" | 是：刷新，不是改 | 已读 |
| 7.13 | POST api/club/post/create | CLUB:2893 → WXS:211/284/325 | 内容包含违规信息，请修改后重试（500） | 无（推断 BUSINESS_REJECTED） | `CheinDataL08ClubAdminLive.swift:643` → L08:188 "Post not accepted. Edit it and try again." | 是：改字 | 已读 |
| 7.14 | POST api/club/post/comment/create | CLUB:3019 → WXS 同上 | 内容包含违规信息，请修改后重试（500） | 无（推断 BUSINESS_REJECTED） | L08:168 "Comment not accepted. Edit it and try again." | 是：改字 | 已读 |
| 7.15 | 俱乐部发帖与评论 | CLUB:2893/3019 → WXS:243/265/305（繁忙）、:313（人工复核） | 内容审核服务繁忙，请稍后重试 / 内容需要人工复核，请稍后查看 | 无（推断 BUSINESS_REJECTED） | L08 "…Edit it and try again."（建议错误） | 是：等待，不必改 | 已读 |
| 7.16 | POST api/club/post/create | CLUB:2884（另 `system/service/impl/ClubPostServiceImpl.java` "加入俱乐部后才能发动态"） | 加入俱乐部后才能在这里发帖（500） | 无（推断 BUSINESS_REJECTED） | L08:188 | 是：先加入俱乐部 | 已读（UI 可能对非成员隐藏发帖入口） |
| 7.17 | POST api/club/post/comment/create | CLUB:3026 | 加入俱乐部后才能评论（500） | 无（推断 BUSINESS_REJECTED） | L08:168 | 是：先加入俱乐部 | 已读 |
| 7.18 | POST api/club/post/create | CLUB:2889 | 这个俱乐部当前只有管理员能发帖（500） | 无（推断 BUSINESS_REJECTED） | L08:188 | 是：只有管理员能发 | 已读 |
| 7.19 | 俱乐部发帖与评论 | `system/service/impl/ClubParticipationGuardImpl.java:42`（CLUB:2871/3013 转发） | 你当前无法参与该俱乐部（403） | 无（推断 FORBIDDEN） | L08 | 是：受限，重试无用 | 已读 |
| 7.20 | POST api/v1/community/reports（@RateLimiter 10/60s） | `RateLimiterAspect.java:69`；`system/service/impl/CommunityTrustServiceImpl.java:87-160` | 访问过于频繁，请稍候再试 / 举报规则版本已更新，请刷新后重试（400） | `RATE_LIMITED` / 无（推断 VALIDATION_FAILED） | `Square.swift:1148` → SAFE | 是：等待 / 刷新 | 不确定（`App/CheinDataSafetyLive.swift:54` 是否调到此路由未追） |
| 7.21 | POST api/user/follow/action | `api/ApiUmsMemberController.java:995,997` | 不能关注自己 / 用户不存在（500） | 无（推断 BUSINESS_REJECTED） | SAFE | 否：少见 | 不确定（资料页调用点未追） |
| 7.22 | 任一 v1 写入（`withWritePrincipal`） | `api/ApiCommunityPostController.java:281` | 社区广场尚未对当前账号开放（404） | 无（推断 NOT_FOUND） | SAFE / PED | 是：广场未开放 | 不确定（App 可能按能力位隐藏写入口） |

小结：本区几乎全无领域码；`ApiCommunityPostController.serviceError`（`:289`）把 `ServiceException` 重建成 `new AjaxResult(code,msg)`，即便服务层补了码也会丢，需要一起改。已有命名可参照：`CLUB_POST_REF_*`（CLUB:2906）、`IM_TEXT_REJECTED` / `IM_TEXT_CHECK_UNAVAILABLE`（`ImServiceImpl.java:938-950`）。内容安全的 `SafetyDecision` 已带 `TEXT_RISK` / `MEDIA_RISK`（`ContentSafetyGateImpl`），可直接映射。App 侧必须让 `CheinSafetyResult.failed`、`SocialActionRefusal`、`ClubCommunityFailure` 带上 errorCode，英文页才会变化。
## 8. 发布（作者、主理人、主办方）

App 实际调用：`api/activity/publish_precheck`（`Core/PlayerGapRoutes.swift:220`）、`api/activity/publish`（`Core/PublishModesService.swift:348`）、`api/activity/update`（`Core/ActivityEditing.swift:294`）、`api/activity/update_publish_status`、`api/activity/delete`（`Core/MyProjectMutations.swift:63,70`）、`api/topic/create|update|v2/*`（`Core/ProjectEditStoryContract.swift:7,42`）、`api/template/draft|publish`（`Core/OfflineIdempotentWriteQueue.swift:135-136`）、`api/publisher/identity`（`Core/PublisherIdentityRegistration.swift:22`）、`api/common/uploadOSS`（活动封面，`App/CheinDataL18PublishLive.swift:433`）。ACT = `api/ApiActivityController.java`，QUOTA = `system/service/impl/QuotaServiceImpl.java`。

发布页的 `L18Reason`、`L17Reason` 在英文页**丢弃所有中文原因**，只显示通用句。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 8.1 | activity/publish_precheck | ACT:827 | 仅俱乐部主理人或商家可发布活动（403） | 无（推断 FORBIDDEN） | `Core/PlayerGapRoutes.swift:872` → `CheinUI/Sources/L18Publish/PublishActivityScreen.swift:364-367` "Only hosts can publish events" + "Become a host" | 是：先成为主理人 | 已读 |
| 8.2 | activity/publish_precheck | ACT:830 | 商家未通过入驻审核，暂不能发布活动 | 无（推断 FORBIDDEN） | 同上 "Become a host"（对商家建议错误） | 是：等入驻审核 | 已读 |
| 8.3 | activity/publish_precheck | QUOTA:77（ACT:835 返回） | 已达到当前身份活动数量上限（N） | 无（推断 FORBIDDEN） | `PublishActivityScreen.swift:352-356` **比对中文「数量上限」** → "Event limit reached (N)" + "View my projects" | 是：先下架旧活动 | 已读 |
| 8.4 | activity/publish | ACT:930 | 活动内容包含违规信息，请修改后重试 | 无（推断 BUSINESS_REJECTED） | `Core/PublishModesService.swift:378` → `CheinDataL18PublishLive.swift:257` → `PublishActivityScreen.swift:2223` → "Couldn't publish. Please try again."（`:3170`） | 是：改内容，不是重试 | 已读 |
| 8.5 | activity/publish | QUOTA:77/182（经 ACT:911） | 已达到当前身份活动数量上限（N） | 无（推断 BUSINESS_REJECTED） | 同 8.4 通用句 | 是：重试无用 | 已读 |
| 8.6 | activity/publish | ACT:1339（:905 返回） | 商家主办活动不能挂到俱乐部 | 无（推断 BUSINESS_REJECTED） | 同 8.4 | 是：去掉俱乐部关联 | 已读 |
| 8.7 | activity/update | ACT:1032（另 `system/service/impl/CmsActivityServiceImpl.java:1719,1726`） | 活动已售出，X不能修改；文字、图片、音频仍可改 / 该活动已有用户下单… | 无（推断 BUSINESS_REJECTED） | `Core/ActivityEditing.swift:420` → `PublishActivityScreen.swift:2208-2209` 英文丢原因 → 只有 "Event not published yet"（`:3162`） | 是：只能改文字图片 | 已读 |
| 8.8 | activity/update | ACT:1066 | 活动内容包含违规信息，请修改后重试 | 无（推断 BUSINESS_REJECTED） | 同 8.7 | 是：改内容 | 已读 |
| 8.9 | activity/update_publish_status | ACT:727 | 活动内容待审核，请编辑保存后等待审核 | 无（推断 BUSINESS_REJECTED） | `Core/MyProjectMutations.swift:172` → `CheinUI/Sources/L17Topics/Projects.swift:529` "Couldn't finish. Please try again" | 是：等审核，不是重试 | 已读 |
| 8.10 | activity/update_publish_status | ACT:741、751 | 状态已变化，请刷新后重试 | 无（推断 BUSINESS_REJECTED，实为冲突） | `Projects.swift:2005-2018` 先重读列表，再 `:529` 通用句 | 部分：列表已重读 | 已读 |
| 8.11 | activity/delete | `CmsActivityServiceImpl.java:1087` | 该活动已有用户付费报名，不能直接删除。请先「取消活动」…再删除。 | 无（推断 BUSINESS_REJECTED） | `Projects.swift:529` 通用句 | 是：先取消活动 | 已读 |
| 8.12 | activity/delete | `CmsActivityServiceImpl.java:1090,1092` | 该活动有用户正在支付，暂时不能删除… / …约 30 分钟…届时即可删除。 | 无（推断 BUSINESS_REJECTED） | 通用句 | 是：约 30 分钟后再删 | 已读 |
| 8.13 | topic/create、update、v2 | `api/ApiTopicController.java:555,561`（`TopicTextSafety.java:34`） | 主题内容包含违规信息，请修改后重试（400） | 无（推断 VALIDATION_FAILED） | `Core/ProjectEditHTTPService.swift:205` → `CheinDataL18PublishLive.swift:573-574` → `TopicEditorScreen.swift:2394-2396` "The example was rejected. Nothing was published."（措辞不对） | 是：改主题文字 | 已读 |
| 8.14 | topic/create | `ApiTopicController.java:567` | 请上传主题封面 | 无（推断 BUSINESS_REJECTED） | 同 8.13 | 是：加封面 | 不确定（编辑器可能先拦住缺封面） |
| 8.15 | topic/create（上架） | QUOTA:146/167（经 `ApiTopicController.java:589` → `:680` `error(msg)`，400 丢失） | 同时上架的主题已达上限（N），请先下架其他主题或保存为草稿 | 无（推断 BUSINESS_REJECTED） | 同 8.13 | 是：下架或存草稿 | 已读 |
| 8.16 | template/draft、publish | `api/ApiTemplateController.java:133` | 模板名称 X 已存在 | 无（推断 BUSINESS_REJECTED） | `CheinDataL18PublishLive.swift:1547` → `TemplateEditorScreen.swift:2398` "Your changes are kept. Try again" | 是：改名 | 已读 |
| 8.17 | publisher/identity | `system/service/impl/MemberIdentityService.java:87`（`api/ApiMemberIdentityController.java:55`） | 身份证号格式不正确，请核对后重填 | 无（推断 BUSINESS_REJECTED） | `App/CheinDataL18TopicSendLive.swift:75` → `L18TopicSend.swift:452` "Registration didn't complete. Try again."（中文页也丢原因） | 是：改号码 | 已读 |
| 8.18 | publisher/identity | `MemberIdentityService.java:104` | 实名信息已登记，如需变更请联系平台客服 | 无（推断 BUSINESS_REJECTED；「已登记」不在短语表） | 同上 | 是：已完成，联系客服 | 已读 |
| 8.19 | common/uploadOSS（封面） | `api/AppUploadService.java:392` → `api/ApiCommonController.java:155` | 图片未通过内容安全检查，请更换后重试（400） | 无（推断 VALIDATION_FAILED） | `CheinDataL18PublishLive.swift:451` → `PublishActivityScreen.swift:1977` "Cover upload failed. Try again" | 是：换图 | 不确定（`ActivityCoverFailure.rejected` 如何从 400 构造未读） |

小结：已有 `ACTIVITY_CANCELLED`（ACT:1618）、`ATTRIBUTE_*` / `STATE_KEY_*`（`ApiTopicController.authorAttributeError`，`:1693`）。配额四处（8.3、8.5、8.15、9.17）都经 `QuotaServiceImpl`，一处给码即可覆盖。
## 9. 商家（核销、优惠券、认领）

App 实际调用：`api/registration/scan_qr_code`、`scan_dynamic_code`、`api/coupon/verification`、`api/verify/groupcode/redeem`（`Core/MerchantRedemptionContext.swift:34-36`）、`api/merchant/desk/redeem/resolve`（`Core/MerchantDeskManualCode.swift:30`）、`api/merchant/claims/submit`（`App/MerchantClaimSheet.swift:202`）、`api/coupon/publish`（`Core/CouponManagementContract.swift:39`）、`api/marketing/product/gifts/claim`（`Core/PlatformPassGiftClaimSource.swift:43`）。RRA = `chengyinhub-admin/.../web/service/registration/RegistrationRedemptionApplication.java`，CPN = `api/ApiCouponController.java`。

核销结果页 `App/NativeVerificationView.swift:137` 用 `Text(verbatim: message)` **原样显示中文**（`BackendErrorCatalog` 有「核销码无效」等英文，但此页未调用）。主理人在俱乐部门口扫码的同类拒绝见 3.24-3.29。

不列：`api/activity/cancel`、`api/merchant/commerce/order`、商品询价/下单、购物车写入在 App 中被开关关闭或适配器未装；`api/merchant/shop/apply`、`api/activity/create-requests/submit` 服务端没有控制器（`Core/ChinaReviewedRouteCapability.swift:1676,1090`）。

| # | 路由 | Java 文件:行 | 中文句子 | errorCode 今天 | App 英文页面 | 改变下一步？ | 状态 |
|---|---|---|---|---|---|---|---|
| 9.1 | scan_qr_code、scan_dynamic_code | RRA:1040、533 | 核销码无效 | 无（推断 BUSINESS_REJECTED；`data.notRedeemed`） | `MerchantRedemptionContext.swift:86` → `NativeVerificationView.swift:137` **中文原句** | 是：让顾客刷新码 | 已读 |
| 9.2 | scan_qr_code | RRA:1096（:482、858、1028 返回） | 该订单已核销 | 无（推断 BUSINESS_REJECTED；`data.alreadyVerified`） | **中文原句** | 是：已核销，放行 | 已读 |
| 9.3 | scan_qr_code | RRA:543 | 订单未完成支付或已退款，无法核销 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：先付款 | 已读 |
| 9.4 | scan_qr_code | RRA:1038 | 本店不是这张票的核销店铺 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：指引去对的店 | 已读 |
| 9.5 | scan_qr_code | RRA:1036、818 | 本主题由俱乐部带团，请扫领队出示的团码 / 该店无权核销本场玩家票；俱乐部带队请扫描领队团码 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：扫领队团码 | 已读 |
| 9.6 | scan_qr_code | RRA:833 | 多人订单请逐席位出示核销码，整单码不能代替逐人核销 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：逐席位扫 | 已读 |
| 9.7 | scan_qr_code | RRA:827（句子疑来自 `system/service/RegistrationSeatService.java:59`） | 俱乐部场次开始前60分钟内才可核销 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：开场前 60 分钟内 | 不确定（句子来源未追到） |
| 9.8 | coupon/verification | CPN:549 | 二维码已过期或无效，请让顾客刷新券码后重试 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：顾客刷新 | 已读 |
| 9.9 | coupon/verification | CPN:579 | 该优惠券已过期 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：不能用，别重试 | 已读 |
| 9.10 | coupon/verification | CPN:587 | 该优惠券于 {time} 起可使用 / 该优惠券尚未到可用时间 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：到时再用 | 已读 |
| 9.11 | coupon/verification | CPN:561、577 | 无权核销该优惠券 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：别家店的券 | 已读 |
| 9.12 | verify/groupcode/redeem | `system/service/impl/GroupCodeServiceImpl.java:119` | 团码版本已过期,请领队重新出码 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：领队重新出码 | 已读 |
| 9.13 | verify/groupcode/redeem | `GroupCodeServiceImpl.java:147` | 您在本主题没有生效的合作单,无法核销 | 无（推断 BUSINESS_REJECTED） | **中文原句** | 是：本店未合作 | 已读 |
| 9.14 | merchant/desk/redeem/resolve | `system/service/support/MerchantDeskCodePolicy.java:126`（及 :112、129、142） | 这是据点核销码，请从「城市据点」页扫码核销 / 未识别到核销码 / 二维码格式错误 | `F4_WRONG_DESK` / `F4_CODE_INVALID` / `F4_CODE_UNSUPPORTED`（在 `data` 里，App 不读） | `Core/MerchantDeskManualCode.swift:62-64` → `App/MerchantVerifyRecordsSections.swift:344,356` **中文原句**（兜底也只有中文） | 是：改用据点入口 | 已读 |
| 9.15 | 扫码/券/团码（商家角色） | `system/access/merchant/MerchantAccessServiceImpl.java:98` | 商家身份无效或权限不足（403） | 无（推断 FORBIDDEN） | `MerchantRedemptionContext.swift:84` → `.denied` 本地 key | 是：店员无核销权限 | 不确定（`.denied` 英文与全局处理路径未读） |
| 9.16 | merchant/claims/submit | `system/service/impl/MerchantClaimServiceImpl.java:74、65` | 该商家已有所有者 / 当前账号已有互斥的商家或主理人身份 | 无（推断 CONFLICT）；`MerchantClaimException` 自带的 `MERCHANT_ALREADY_OWNED` / `IDENTITY_CONFLICT` 在 `api/ApiMerchantClaimController.java:28` 被 `new AjaxResult(httpCode,msg)` 丢掉 | `Core/MerchantClaimFlow.swift:100` → `MerchantClaimSheet.swift:305` **中文原句** | 是：联系客服或换账号 | 已读 |
| 9.17 | coupon/publish | QUOTA:90（经 CPN:194；另 CPN:177 商家未通过入驻审核，暂不能发布优惠券） | 已达到当前身份优惠券数量上限（N） | 无（推断 BUSINESS_REJECTED） | `CouponManagementContract.swift:136` → `App/CouponManagementView.swift:266` **中文原句** | 是：先停用旧券 | 不确定（写入租约可能整体关闭此路由） |
| 9.18 | marketing/product/gifts/claim | `system/service/impl/GiftEntitlementServiceImpl.java:126,133` | 礼品已被领取 / 礼品领取码已过期 | 推断 CONFLICT；`reasonCode: GIFT_ALREADY_CLAIMED / GIFT_CLAIM_EXPIRED` | `App/MPParityPassSession.swift:764,767` "This gift has already been claimed" / "This gift's claim code has expired" | 是（已处理好，对照） | 已读 |

小结：商家区几乎全无码，且 App 核销页在英文下露出中文。`RRA.notRedeemed(msg)`（`:1064`）与 `GroupCodeServiceImpl.refused`（`:191`）加一个带码重载即可覆盖 9.1-9.13 与 3.24-3.29。
## 10. 建议：最小的增量 errorCode

原则：

- **只增不改**：不改任何既有 `code`、`msg`、`data`，只在拒绝响应上补 `errorCode`。旧客户端、小程序不受影响。
- **能复用就复用**：先用 `ErrorCode.java` 已有的名字（`SOLD_OUT`、`ALREADY_REGISTERED`、`CONFLICT`、`RATE_LIMITED`、`UPSTREAM_UNAVAILABLE`），再用各领域已有、App 已经认识的名字（`ACCOUNT_FROZEN`、`SESSION_ENDED`、`TEAM_NOT_MEMBER`、`OFFER_EXPIRED`…），最后才新起名。新名沿用 UPPER_SNAKE、主语在前的风格。
- **不改 `ErrorCode.java` 枚举**：`ErrorEnvelope.decorate` 原样保留调用点给的任何字符串码（`ErrorEnvelope.java:39-41`），领域码一直放在各自的常量处（如 `PasswordSignInError`、`PlayCommandErrorContract`、`TeamRejection`）。这样四个 PR 不会同时改这个文件。
- **英文句子用 App 已有的词**：sign in、sign up、event、run、stop、theme、club、host、redeem。能直接用 App 现成句子的，标「App 已有」。
- 推断码已经足够、App 只需读码的行，不新增服务端码，见 10.2。

### 10.1 新增或改发的码

| errorCode | 新/复用 | 覆盖行 | 英文短句 |
|---|---|---|---|
| `SMS_CODE_INCORRECT` | 复用（`PasswordSignInError`） | 2.1 | The code is wrong or has expired.（App 已有） |
| `ACCOUNT_FROZEN` | 复用 | 2.10、2.18 | This account is frozen（App 已有） |
| `ACCOUNT_DELETED` | 复用 | 2.11、2.18 | This account was deleted（App 已有） |
| `APPLE_SIGN_IN_UNAVAILABLE` | 新 | 2.16 | Sign in with Apple is unavailable right now. |
| `PRICE_CHANGED` | 新 | 3.3 | The price has changed. Refresh it and try again.（App 已有） |
| `ORDER_EXPIRED` | 新 | 3.4 | This order has expired. Place a new order. |
| `SIGNUP_CLOSED` | 新 | 3.5、3.6、3.22（不可报名） | Sign-up for this event has closed. |
| `CLUB_MEMBERSHIP_REQUIRED` | 新 | 3.7、3.16（候补）、7.16、7.17 | Join this club first. |
| `SPOTS_RESERVED_FOR_MEMBERS` | 新 | 3.8 | Remaining spots are reserved for club members（App 已有） |
| `PHONE_REQUIRED` | 新 | 3.10 | Add a phone number before you buy. |
| `PARTICIPANT_NAME_REQUIRED` | 新 | 3.11 | Add the participant's name before you buy. |
| `MERCHANT_PAUSED` | 新 | 3.12 | This place is closed for now. Try again later. |
| `WAITLIST_OFFER_EXPIRED` | 新 | 3.13 | This waitlist spot has expired. Join the waitlist again. |
| `WAITLIST_ALREADY_JOINED` | 新 | 3.14 | You're already on the waitlist. |
| `WAITLIST_SPOTS_OPEN` | 新 | 3.15 | Spots are open. Sign up now. |
| `ORDER_ALREADY_PAID` | 新 | 3.19 | This order is paid. Ask for a refund from the order. |
| `XPAY_PAYMENT_IN_PROGRESS` | 复用，改为透传 | 3.19 | We're still checking the result. Refresh to see its status before trying again.（App 已有，同 `OUTCOME_UNKNOWN`） |
| `REFUND_WINDOW_CLOSED` | 新 | 3.20 | This order can't be refunded anymore. |
| `SOLD_OUT` | 复用（ErrorCode） | 3.21（回执） | This event is full. |
| `EVENT_PAUSED` | 新 | 3.22（暂停） | This event is paused. Try again later. |
| `CHECKIN_WINDOW_CLOSED` | 新 | 3.23 | Check-in isn't open right now. |
| `EVENT_NOT_STARTED` | 新 | 4.4、4.10 | This event hasn't started yet. |
| `SESSION_ENDED` | 复用 | 4.10、4.12（替换错发的 `TEAM_LEAD_REQUIRED`）、4.20 | This run has ended（App 已有） |
| `PASS_REQUIRED` / `QUALIFICATION_LOST` | 复用，改为透传 | 4.3、4.11 | Your ticket is no longer valid / Your registration is no longer valid（App 已有） |
| `STOP_NOT_OPEN` | 新 | 4.7 | This stop isn't open yet. Come back during its opening hours. |
| `POINTS_INSUFFICIENT` | 复用 | 4.8 | Not enough points. This hint is still locked.（App 已有） |
| `ROUTE_LOCKED` | 复用 | 4.13 | Refresh to see which stop comes first.（App 已有） |
| `OPENING_REQUIRED` | 新 | 4.14 | Finish the opening of this route first. |
| `EVENT_CANCELLED` | 新 | 4.15 | This event was canceled. |
| `EVENT_UNAVAILABLE` | 新 | 4.16 | This event isn't available right now. |
| `THEME_UNAVAILABLE` | 新 | 4.17、4.18 | This theme isn't available right now. |
| `CONTENT_CAPABILITY_UNSUPPORTED` | 复用（orient 已用） | 4.19 | This version can't show everything in this run. Update the app.（App 已有） |
| `TEAM_NOT_MEMBER` | 复用（App 已有英文，服务端未发） | 5.13 | You're no longer on this team |
| `NOT_CAPTAIN` | 复用（同上） | 5.17 | You're no longer the captain |
| `TEAM_CLOSED` | 复用（同上） | 5.18 | The team stopped recruiting |
| `TEAM_STATE_CHANGED` | 复用 | 5.19 | The team changed. Refresh |
| `APPLY_BLOCKED` | 复用 | 5.4 | You can't join this team right now |
| `INVITE_EXPIRED` | 复用，从 `TEAM_INFO_REFUSED` 拆出 | 5.3 | Invitation expired |
| `TEAM_NOT_FOUND` | 复用 | 5.10 | This team no longer exists |
| `REGISTRATION_REQUIRED` | 新 | 5.11 | Sign up for this session before starting a team. |
| `TEAM_MODE_OFF` | 新 | 5.12 | Teams aren't open for this event. |
| `APPLICANT_TICKET_MISSING` | 新 | 5.15 | They no longer have a ticket for this session. |
| `CLUB_PARTICIPATION_RESTRICTED` | 新 | 6.1、6.7、7.19 | You can't take part in this club right now. |
| `CLUB_UNAVAILABLE` | 新 | 6.2 | This club isn't open. |
| `HOST_CANNOT_LEAVE` | 新 | 6.5 | Hand off the host role before you leave. |
| `APPLY_NOT_PENDING` | 复用（组队同名） | 6.6 | This request was already handled（App 已有） |
| `HOST_ONLY` | 新 | 6.8 | Only the host can do this. |
| `CLUB_POSTING_ADMINS_ONLY` | 新 | 7.18 | Only club admins can post here right now. |
| `CONTENT_BLOCKED` | 新 | 7.1、7.2、7.13、7.14、8.4、8.8、8.13 | That content was blocked. Change it and send again.（App 已有，见 `WEBHOOK_CONTENT_BLOCKED`） |
| `UPSTREAM_UNAVAILABLE` | 复用（ErrorCode） | 7.15（审核繁忙） | The service is unavailable right now. Please try again.（App 已有） |
| `CONTENT_UNDER_REVIEW` | 新 | 7.15（人工复核）、8.9 | This is waiting for review. Check back later. |
| `COMMUNITY_ACCOUNT_RESTRICTED` | 新 | 7.4、7.5 | Your account can't post or reply on the Square right now. |
| `COMMUNITY_REPLY_RESTRICTED` | 新 | 7.8 | The author limits who can reply to this post. |
| `COMMUNITY_INTERACTION_CLOSED` | 新 | 7.10 | Likes are turned off for this post. |
| `IMAGE_BLOCKED` | 新 | 7.3、8.19 | This photo can't be used. Choose a different one. |
| `MERCHANT_NOT_APPROVED` | 新 | 8.2、9.17（入驻未审） | Your store isn't approved yet. |
| `QUOTA_REACHED`（`data.kind` = event/theme/coupon，`data.limit`） | 新 | 8.3、8.5、8.15、9.17 | Limit reached (N). Take one offline first. |
| `MERCHANT_CLUB_LINK_NOT_ALLOWED` | 新 | 8.6 | Store events can't be linked to a club. |
| `EVENT_SOLD_LOCKED` | 新 | 8.7 | Tickets have sold, so only text, images and audio can change. |
| `EVENT_HAS_PAID_SIGNUPS` | 新 | 8.11 | Players have paid. Cancel the event first, then delete it. |
| `EVENT_PAYMENT_PENDING` | 新 | 8.12 | A payment is still open. Try again in about 30 minutes. |
| `TEMPLATE_NAME_TAKEN` | 新 | 8.16 | A template with this name already exists. |
| `ID_NUMBER_INVALID` | 新 | 8.17 | Check the ID number and try again. |
| `ALREADY_REGISTERED` | 复用（ErrorCode） | 8.18 | Your real name is already registered. Contact support to change it. |
| `REDEEM_CODE_INVALID` | 新 | 9.1、9.8 | That redemption code is not valid.（App 已有） |
| `ALREADY_REDEEMED` | 新 | 9.2、3.24 | Ticket already used（App 已有） |
| `REDEEM_CODE_EXPIRED` | 新 | 3.25、9.12 | Ask the player to refresh the code（App 已有） |
| `REDEEM_CODE_REPLACED` | 新 | 3.26 | Ask the player to show their newest code. |
| `ORDER_NOT_PAID` | 新 | 3.28、9.3 | This order isn't paid or was refunded. |
| `WRONG_STORE` | 新 | 9.4、9.11 | This is redeemed at another store. |
| `GROUP_CODE_REQUIRED` | 新 | 9.5 | This theme is club-led. Scan the leader's group code. |
| `SEAT_CODE_REQUIRED` | 新 | 3.29、9.6 | Scan each player's own code. |
| `REDEEM_TOO_EARLY` | 新 | 3.27、9.7 | Check-in opens 60 minutes before the start. |
| `OFFER_EXPIRED` | 复用（App 已有） | 9.9 | This offer has expired. |
| `NOT_YET_VALID` | 复用（App 已有） | 9.10 | This offer is not valid yet. |
| `NO_ACTIVE_PARTNERSHIP` | 新 | 9.13 | Your store has no active partnership on this theme. |
| `F4_WRONG_DESK` 等 | 复用，从 `data` 提到顶层 | 9.14 | This is a spot code. Redeem it from the spot page. |
| `MERCHANT_ALREADY_OWNED` / `IDENTITY_CONFLICT` | 复用，改为透传 | 9.16 | This store already has an owner. / This account already has another store or host role. |

合计约 50 个新名，其余是复用或透传。不建议加码的行：2.7、2.14、2.15、2.17、4.21、4.22、4.23、5.6、5.14、7.21，以及标「不确定」的 7.22、8.14：要么已有码，要么原因不改变下一步，要么还没确认可达。

### 10.2 服务端不需要改、只需 App 读码的行

| 行 | 今天的码 | App 应显示 |
|---|---|---|
| 2.6、7.6、7.7、7.9、7.20 | `RATE_LIMITED`（显式或推断） | Too many attempts. Please wait and try again.（`backendError.status.429`） |
| 3.1、3.2 | 推断 `SOLD_OUT` | This ticket is sold out. Join the waitlist. |
| 4.5、4.6（经典站点） | `SESSION_ENDED`、`PASS_REQUIRED`… | 同 advanced/action 的已有句子 |
| 5.15 以外的组队码 | 已有 | 已有 |
| 6.3、7.12、8.10 | 推断 `CONFLICT` | This item changed. Refresh and try again. |
| 7.11 | 推断 `NOT_FOUND` | That item was not found. Refresh and try again. |
| 3.17、3.18 | `ORDER_SUPERSEDED`、`XPAY_CHANNEL_ONLY` | 需要 App 新增英文句子 |

### 10.3 App 侧配套（不在本仓，供 App 团队参考）

服务端加码后，以下几处不改，英文页不会变化：

- 问题框 `App/PlayExperienceView.swift:3137-3156` 用 `code: nil` 调 `BackendErrorCatalog`，`PlayExperienceError.rejected(Int, String?)` 没有放码的位置。
- `CheinSafetyResult.failed(message:)`、`SocialActionRefusal`、`ClubCommunityFailure.rejected(Int)`、`Core/ClubActionService.swift:55-56`、`Core/ClubManagementService.swift:58` 只带 msg 或数字。
- `Core/RegistrationPayFlow.swift:98-106`、`App/RegistrationSheetView.swift:923`（只认 `CoreLoopCopy` 中文表）、`CheinUI/Sources/L09ClubOffice/CheckinScan.swift:109-118`（按中文词猜）。
- `App/NativeVerificationView.swift:137`、`App/MerchantVerifyRecordsSections.swift:344`、`App/MerchantClaimSheet.swift:305` 原样显示 msg。
- 登录页 `AuthChannelError.sms(errorCode:)`（`Core/AuthChannelService.swift:25-33`）不认 `RATE_LIMITED`。
- 发布页 `L18Reason`、`L17Reason` 丢弃中文后没有按码查表。
- 统一做法：把 `errorCode` 一路带到页面，查 `BackendErrorCatalog.codes`（在其中补上 10.1 的英文）；查不到时保留今天的兜底句。今天比对中文原句的地方（2.1、2.10、2.11、3.7、3.8、4.19、5.6、5.10、8.3、3.24）应在服务端发码后改为按码判断，中文比对留作旧后端兜底。
## 11. 后续服务端 PR 拆分（四个，互不触碰同一 Java 文件）

每个 PR 只加 `errorCode`（或透传已有码），不改 `code`、`msg`、`data`。每个 PR 都在自己拥有的文件里放常量，不改 `ErrorCode.java` 和 `ErrorEnvelope.java`。文件归属如下，一个文件只出现在一个 PR 里。

### PR 1：登录与报名

覆盖：2.1、2.10、2.11、2.16、2.18、3.3-3.20。

- `chengyinhub-admin/.../web/controller/api/ApiLoginController.java`
- `chengyinhub-admin/.../web/controller/api/ApiRegistrationController.java`：修 `/quote` 的 catch 重建与 `/cancel`、`/cancel-refund` 的 `catch (Exception)` 吞码。
- `chengyinhub-admin/.../web/controller/api/ApiClubEventOpsController.java`
- `chengyinhub-system/.../service/impl/CmsRegistrationServiceImpl.java`
- `chengyinhub-system/.../service/impl/RegistrationOrderCreateGateImpl.java`
- `chengyinhub-system/.../service/impl/RegistrationCheckoutServiceImpl.java`
- `chengyinhub-system/.../service/support/RegistrationQuantityPolicy.java`
- `chengyinhub-system/.../service/IMerchantBusinessStatusService.java`
- `chengyinhub-system/.../service/impl/ClubWaitlistServiceImpl.java`
- `chengyinhub-system/.../util/RefundPolicy.java`
- `chengyinhub-system/.../service/impl/TeamGroupServiceImpl.java`

### PR 2：开局、游玩、组队与官方报名回执

覆盖：3.21-3.23、4.3-4.20、5.3、5.4、5.10-5.19。

- `chengyinhub-admin/.../web/service/play/PlayEntryApplication.java`
- `chengyinhub-admin/.../web/service/play/PlayBasicCommandApplication.java`：4.12 改发 `SESSION_ENDED`。
- `chengyinhub-admin/.../web/service/play/PlayPuzzleCommandApplication.java`
- `chengyinhub-admin/.../web/service/play/PlayHelpApplication.java`
- `chengyinhub-admin/.../web/service/play/PlayCommandErrorContract.java`：新常量放这里。
- `chengyinhub-admin/.../web/controller/api/ApiAdvancedPlayController.java`
- `chengyinhub-admin/.../web/controller/api/ApiPlayTeamController.java`
- `chengyinhub-system/.../service/support/PlayNodeAccessService.java`
- `chengyinhub-system/.../service/support/ContentCapabilityRequirements.java`
- `chengyinhub-system/.../service/impl/TopicRouteRuntimeServiceImpl.java`
- `chengyinhub-system/.../service/impl/AdvancedGameRuntimeServiceImpl.java`
- `chengyinhub-system/.../service/impl/PuzzlePlayServiceImpl.java`
- `chengyinhub-system/.../service/impl/PlayTeamServiceImpl.java`
- `chengyinhub-system/.../service/impl/TeamEventCommandService.java`：回执上 `put("errorCode", …)`。
- `chengyinhub-system/.../service/impl/OfficialEventServiceImpl.java`
- `chengyinhub-system/.../service/impl/OfficialEventV2ServiceImpl.java`
- `chengyinhub-system/.../service/impl/OfficialEventAttendanceService.java`

### PR 3：俱乐部与帖子评论

覆盖：6.1-6.8、7.1、7.2、7.4、7.5、7.8、7.10、7.13-7.19。

- `chengyinhub-admin/.../web/controller/api/ApiClubController.java`
- `chengyinhub-admin/.../web/controller/api/ApiCommunityPostController.java`：`serviceError`（`:289`）要带上码。
- `chengyinhub-system/.../service/impl/ClubMemberServiceImpl.java`
- `chengyinhub-system/.../service/impl/ClubParticipationGuardImpl.java`
- `chengyinhub-system/.../service/impl/ClubPostServiceImpl.java`
- `chengyinhub-system/.../service/impl/CommunityPostServiceImpl.java`
- `chengyinhub-system/.../service/impl/WxContentSecurityServiceImpl.java`、`chengyinhub-system/.../service/IWxContentSecurityService.java`：新增「审核结果 → `CONTENT_BLOCKED` / `UPSTREAM_UNAVAILABLE` / `CONTENT_UNDER_REVIEW`」的静态映射，供 PR 4 调用。

### PR 4：发布、商家核销与上传

覆盖：3.24-3.29、7.3、8.2-8.19、9.1-9.17。在 PR 3 之后合并，因为要调用 PR 3 加的审核结果映射，但不改 PR 3 的文件。

- `chengyinhub-admin/.../web/controller/api/ApiActivityController.java`
- `chengyinhub-admin/.../web/controller/api/ApiTopicController.java`
- `chengyinhub-admin/.../web/controller/api/ApiTemplateController.java`
- `chengyinhub-admin/.../web/controller/api/ApiMemberIdentityController.java`
- `chengyinhub-admin/.../web/controller/api/ApiCommonController.java`
- `chengyinhub-admin/.../web/controller/api/AppUploadService.java`
- `chengyinhub-admin/.../web/controller/api/ApiCouponController.java`
- `chengyinhub-admin/.../web/controller/api/ApiMerchantClaimController.java`
- `chengyinhub-admin/.../web/service/registration/RegistrationRedemptionApplication.java`
- `chengyinhub-admin/.../web/service/verify/RegistrationDynCodeLedger.java`
- `chengyinhub-system/.../service/impl/QuotaServiceImpl.java`
- `chengyinhub-system/.../service/impl/CmsActivityServiceImpl.java`
- `chengyinhub-system/.../service/impl/MemberIdentityService.java`
- `chengyinhub-system/.../service/impl/GroupCodeServiceImpl.java`
- `chengyinhub-system/.../service/RegistrationSeatService.java`
- `chengyinhub-system/.../service/support/MerchantDeskCodePolicy.java`
- `chengyinhub-system/.../access/merchant/MerchantAccessServiceImpl.java`
- `chengyinhub-system/.../service/support/TopicTextSafety.java`
- `chengyinhub-common/.../utils/VerifyDynCodeUtil.java`

### 校验

- 合并前按 AGENTS.md 只跑所改模块的单测。
- 每个新码至少补一个「拒绝时带该 errorCode，`code` 与 `msg` 不变」的断言。
- 四个 PR 的文件清单按上面列出，提 PR 前用 `git diff --name-only` 对照，确认没有交叉。
