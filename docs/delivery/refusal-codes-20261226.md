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
