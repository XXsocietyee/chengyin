# Sign in with Apple：nonce、令牌换取与注销撤销 —— 接口契约

依据：`docs/questify-2026/AUTH-PROPOSAL.md`（负责人 2026-12-19 批准 A/B/C/D）。分支 `feature/apple-auth-1222`（替代 #436 的 `feature/apple-auth-nonce-revoke`）。
所有接口返回项目统一的 `AjaxResult`（`code` / `msg` / 业务字段）。表单编码：`application/x-www-form-urlencoded`。

## 1. `POST /api/login/apple/nonce`（匿名）

下发一次性 rawNonce（32 字节随机数的 64 位小写 hex）。服务端 Redis 存 `apple:nonce:<sha256hex(rawNonce)>`，5 分钟过期，同一客户端 IP 每分钟最多 120 个（线下场地共用出口地址；与 `/api/login/apple` 的洪泛兜底一致）。

请求：无参数。

成功：
```json
{ "code": 200, "msg": "操作成功", "data": { "rawNonce": "9f2c…（64 位 hex）" } }
```

失败：
| code | errorCode | 含义 | 客户端处理 |
|---|---|---|---|
| 429 | `APPLE_NONCE_RATE_LIMITED` | 同 IP 请求过多 | 稍后重试 |
| 500 | `APPLE_NONCE_UNAVAILABLE` | Redis 不可用 | 不带 nonce 继续登录（服务端 shadow 时放行） |
| HTTP 404 | — | 旧后端没有此接口 | 不带 nonce 继续登录（兼容） |

iOS：`request.nonce = sha256hex(rawNonce)`（小写 hex，UTF-8 输入）。Apple 会把这个值原样写进 identityToken 的 `nonce` claim。

## 2. `POST /api/login/apple`（匿名）

| 字段 | 必填 | 说明 |
|---|---|---|
| `identityToken` | 是 | Apple 回传的 identityToken（JWT） |
| `rawNonce` | enforce 时必填 | 第 1 步拿到的 rawNonce（原文，不是哈希） |
| `authorizationCode` | 否 | Apple 回传的 authorizationCode；用于换 refresh_token，供注销时撤销 |
| `givenName` / `familyName` | 否 | iOS 现有字段，后端行为不变 |

服务端顺序：identityToken 验签（RS256 + JWKS 缓存，`iss`/`aud`/`exp`）→ nonce 判定 → 按 `sub` 找/建会员 → 签发登录 token → 异步用 `authorizationCode` 换 refresh_token（失败只记日志，不影响本次登录）。

nonce 判定：`claims.nonce == sha256hex(rawNonce)`，且 Redis 键被本次请求原子删除（DEL 返回 1）。同一 rawNonce 第二次必失败。

成功（与现状相同）：
```json
{ "code": 200, "msg": "操作成功", "token": "<登录 JWT>", "data": { "id": 42, "userType": 1, "avatar": "…", "nickname": "…", "role": "player" } }
```

失败（新增，只在 `enforce` 下出现）：
```json
{ "code": 500, "msg": "Apple 登录已过期，请重新登录", "errorCode": "APPLE_NONCE_MISSING" }
```
| errorCode | 含义 |
|---|---|
| `APPLE_NONCE_MISSING` | 没传 rawNonce，或 identityToken 里没有 nonce |
| `APPLE_NONCE_MALFORMED` | rawNonce 超长（>128） |
| `APPLE_NONCE_MISMATCH` | sha256hex(rawNonce) 与 claim 不符 |
| `APPLE_NONCE_REPLAYED_OR_EXPIRED` | nonce 已用过或已过 5 分钟 |
| `APPLE_NONCE_STORE_UNAVAILABLE` | Redis 不可用（enforce 下失败关闭） |

既有错误不变：`参数有误`、`Apple登录未配置`、`Apple 身份校验失败`、`账号已被冻结`、`账号已删除`、`注册失败`。客户端遇到任何 `APPLE_NONCE_*` 应重新取 nonce、重新发起 Apple 授权，不要重放旧 identityToken。

## 3. 账号注销的本人确认（`/api/user/deregister/precheck` 与 `/apply`，需登录）

Apple 要求在 App 内创建的账号能在 App 内删除。只用 Apple 登录、或在 iPhone 上用微信登录的账号此前 precheck 回 `UNAVAILABLE`，无法注销；现在分别回 `APPLE`、`WECHAT_APP`。

### 3.1 precheck 的 `verificationMethod` 与 `availableMethods`

都由账号决定，precheck 与 apply 共用 `DeregistrationVerification`（`availableMethods` / `methodOf` / `resolve` 三个方法，同一段规则）。只在 `status = ELIGIBLE` 时填；`BLOCKED` 时 `verificationMethod = UNAVAILABLE`、`availableMethods = []`。

**`availableMethods`（新，字符串数组）**：这个账号能用的全部本人确认方式。

| 条件（`ums_member`） | `availableMethods` |
|---|---|
| `phone` 非空 | `["SMS"]`——只有它。绑定手机号的账号永远要短信，别的证明不能代替（不论还有没有 `wx_open_id` / `app_open_id` / `apple_id`） |
| `phone` 为空 | 按固定顺序列出账号真实具备的每一种：`wx_open_id` 非空 → `WECHAT`，`app_open_id` 非空 → `WECHAT_APP`，`apple_id` 非空 → `APPLE` |
| 都没有 | `[]` |

例：小程序注册、没绑手机、后来在 iPhone 上用微信登录的账号（`wx_open_id` + `app_open_id`）→ `["WECHAT","WECHAT_APP"]`；Apple + iPhone 微信 → `["WECHAT_APP","APPLE"]`。

**`verificationMethod`（不变，给老客户端）**：`availableMethods` 的第一个，为空时 `UNAVAILABLE`。即顺序 SMS → WECHAT → WECHAT_APP → APPLE → UNAVAILABLE，与此前逐值相同：

| 顺序 | 条件（`ums_member`） | `verificationMethod` | apply 需要的证明 |
|---|---|---|---|
| 1 | `phone` 非空 | `SMS` | `smscode`（不变） |
| 2 | `wx_open_id` 非空 | `WECHAT` | `wxcode` = 小程序 `wx.login` code（不变） |
| 3 | `app_open_id` 非空 | `WECHAT_APP` | `wxcode` = iPhone App 微信授权 code |
| 4 | `apple_id` 非空 | `APPLE` | `identityToken` + `rawNonce`（+ 可选 `authorizationCode`） |
| 5 | 都没有 | `UNAVAILABLE` | — |

回包示例（`data`）：
```json
{ "status": "ELIGIBLE", "verificationMethod": "WECHAT", "availableMethods": ["WECHAT", "WECHAT_APP"], "executeAfter": null, "blockers": [] }
```

兼容：老版本小程序只认识 `SMS` / `WECHAT` / `UNAVAILABLE`，其余值按 `UNAVAILABLE` 处理（`deregister-flow.js`），且不读 `availableMethods`——对它们完全不变。iPhone App 应读 `availableMethods`，选一种自己能做的（App 做不到 `WECHAT`：那需要小程序的 `wx.login`），在 apply 里用 `method` 指明。

### 3.2 `POST /api/user/deregister/apply`

表单字段（`application/x-www-form-urlencoded` 或 multipart）：

| 字段 | 何时需要 | 说明 |
|---|---|---|
| `requestId` | 总是 | ≤ 64 字符（不变） |
| `method` | 可选（新） | `SMS` / `WECHAT` / `WECHAT_APP` / `APPLE` 之一，必须在 precheck 的 `availableMethods` 里（忽略首尾空白与大小写）；服务端只校验这一种证明。不传（或空白）= 旧行为，按 `verificationMethod` 校验 |
| `smscode` | `SMS` | 不变 |
| `wxcode` | `WECHAT` / `WECHAT_APP` | `WECHAT`：小程序 `wx.login` code；`WECHAT_APP`：iPhone App 微信 SDK 授权 code（与 `/api/login/wechat/app` 的 `code` 相同类型） |
| `identityToken` | `APPLE` | 注销页**刚刚**重新发起 Sign in with Apple 拿到的 identityToken |
| `rawNonce` | `APPLE`，**永远必填** | 先调第 1 节 `POST /api/login/apple/nonce` 拿 rawNonce，`request.nonce = sha256hex(rawNonce)`；这里上送原文。**不看 `apple.login.nonce.mode`**，即使登录处于 off/shadow 也必填 |
| `authorizationCode` | 可选 | Apple 回传的 code；申请成功（`PENDING`）后换 refresh_token 加密保存，注销完成后撤销（第 4 节）。不是本人证明，换取失败不影响申请 |

服务端顺序（不变部分照旧）：登录 → 同意《账号注销须知》当前版本 → `requestId` 合法 → **已有 PENDING 则直接回放**（回包丢失的重试不再要证明）→ **确定方式**（带 `method` 时必须在 `availableMethods` 里，否则拒绝；不带时 = `verificationMethod`）→ 校验该方式的证明 → 阻断项 → 写 PENDING，7 天冷静期。

`method` 不在本账号 `availableMethods` 里（包括有手机号的账号带 `method=APPLE` / `WECHAT` / `WECHAT_APP`，没有该绑定的账号，`UNAVAILABLE`，或不认识的值）：
```json
{ "code": 500, "msg": "该确认方式不适用于当前账号，请重新进入注销页", "errorCode": "DEREGISTER_METHOD_NOT_AVAILABLE" }
```
不校验任何证明、不消费验证码 / nonce / 微信 code、不写数据。客户端应重新 precheck 再选。

`APPLE` 证明的判定：
1. identityToken 验签（RS256 + JWKS 缓存）、`iss`、`aud` = sys_config `apple.clientId`、未过期；
2. nonce：`claims.nonce == sha256hex(rawNonce)` 且 Redis 键被本次原子删除（一次性）；验签通过即消费；
3. `sub` 等于本会员 `apple_id`；
4. `iat` 在最近 5 分钟内（允许 60 秒时钟偏差）。

`WECHAT_APP` 证明：用 `app.wechat.app.appid` / `app.wechat.app.appsecret` 走开放平台 `sns/oauth2/access_token`（与 `/api/login/wechat/app` 同一换取），换出的 openid 必须等于本人 `app_open_id`。code 单次有效；同 IP、同账号各每分钟 10 次。只确认本人，不签发会话。

失败返回（任何一种都不写数据、不改账号）：
```json
{ "code": 500, "msg": "Apple 确认已超过 5 分钟，请重新确认本人", "errorCode": "DEREGISTER_APPLE_PROOF_EXPIRED" }
```
| errorCode | msg | 含义 |
|---|---|---|
| `DEREGISTER_APPLE_PROOF_MISSING` | 请先通过 Apple 重新确认本人 | 没传 identityToken |
| `DEREGISTER_APPLE_PROOF_INVALID` | Apple 身份校验失败，请重新确认本人 | 验签 / iss / aud / exp 不通过 |
| `DEREGISTER_APPLE_NONCE_MISSING` | Apple 确认缺少一次性校验，请重新确认本人 | 没传 rawNonce，或 identityToken 里没有 nonce |
| `DEREGISTER_APPLE_NONCE_INVALID` | Apple 确认校验不通过，请重新确认本人 | sha256hex(rawNonce) 与 claim 不符，或 rawNonce 超长 |
| `DEREGISTER_APPLE_NONCE_USED` | Apple 确认已使用或已过期，请重新确认本人 | nonce 已用过、已过 5 分钟，或不是本服务下发的 |
| `DEREGISTER_APPLE_NONCE_UNAVAILABLE` | Apple 确认暂不可用，请稍后重试 | Redis 不可用（失败关闭） |
| `DEREGISTER_APPLE_WRONG_ACCOUNT` | 该 Apple ID 不是当前账号绑定的，请使用登录本账号的 Apple ID 确认 | sub ≠ 本会员 apple_id |
| `DEREGISTER_APPLE_PROOF_EXPIRED` | Apple 确认已超过 5 分钟，请重新确认本人 | iat 早于 5 分钟前（或在未来） |
| `DEREGISTER_APPLE_NOT_CONFIGURED` | Apple 确认暂不可用，请稍后重试 | sys_config 没有 `apple.clientId` |
| `DEREGISTER_WECHAT_APP_FAILED` | 微信身份确认失败，请重新确认本人 | `WECHAT_APP` 的 code 无效 / 已用 / 不是本人 / 限频 / 未配置 |
| `DEREGISTER_METHOD_NOT_AVAILABLE` | 该确认方式不适用于当前账号，请重新进入注销页 | `method` 不在本账号 `availableMethods` 里 |

`SMS`、`WECHAT` 的失败文案不变（`验证码输入有误`、`微信身份确认失败，请重新确认本人`），不带 errorCode。客户端遇到任何 `DEREGISTER_APPLE_*`：重新取 nonce、重新发起 Apple 授权、换新的 `requestId` 再提交。

日志：每次 Apple 确认一行 `apple deregister proof member=<id> outcome=<OK|…>`，不含令牌、nonce 或 Apple id；不计入第 7 节登录 nonce 占比。

### 3.3 iPhone App 需要改的地方

对照 `XXsocietyee/chein-app` 的 `native/launch-1217` 与 `ui/preview-1220`（两条分支这部分代码相同）：

1. **注销页 Apple 重新授权要带 nonce**：`DeregistrationAppleReauthSection.swift`（及 `CheinDataL15SettingsLive.swift` 的 Apple 重新授权）现在 `request.requestedScopes = []`、不设 `request.nonce`。改为先 `POST api/login/apple/nonce` 取 `rawNonce`，`request.nonce = sha256hex(rawNonce)`，并在 apply 表单里加 `rawNonce`。不带它，后端一律回 `DEREGISTER_APPLE_NONCE_MISSING`。
2. **apply 的传输白名单放行 Apple 表单**：`AccountComplianceContractGlue.acceptsApply` 只接受键集合恰为 `["requestId","smscode"]` 的表单；`requestId` + `identityToken` + `rawNonce`（+ `authorizationCode`）会被拒在本地（`APIError.notConfigured`），请求根本到不了后端。
3. **读 `availableMethods` 并上送 `method`**：只看 `verificationMethod` 时，同时有 `wx_open_id` 与 `app_open_id` 的账号（小程序注册、没绑手机、后来在 iPhone 上微信登录）拿到 `WECHAT`，App 做不到；同时有 Apple 与微信、但手机没装微信的人也一样。App 应在 `availableMethods` 里选一个能做的（优先 `APPLE` 或 `WECHAT_APP`），表单加 `method=<所选>`，白名单同样放行 `method`。有手机号的账号 `availableMethods` 只有 `SMS`。
4. **`WECHAT_APP`**：两个解析器（`ComplianceDeregistration` 与 `AccountPublishGapModels.deregisterPrecheck`）把它当 `UNAVAILABLE`。要支持 iPhone 微信账号注销：识别 `WECHAT_APP`，在注销页拉起微信 SDK 授权，把 code 作为 `wxcode` 上送（构造器已有 `wxCode:` 参数，但没有调用者），白名单同样放行 `requestId` + `wxcode`。
5. **errorCode**：`deregisterApplyRefusal` 只读 `msg`；可直接展示 `msg`（已是给用户看的中文）。若要分支处理（例如 `DEREGISTER_APPLE_NONCE_USED` 自动重新授权），读 `errorCode`。
6. 字段名已对齐：`identityToken`、`authorizationCode`、`requestId`、`verificationMethod`、`APPLE` 与 App 现有命名一致，后端未改名；新增 `availableMethods`（precheck）与 `method`（apply）。

（另见第 7 节：App 登录现在也不发 nonce，切 enforce 前必须先发版。）

## 4. 令牌存储与撤销（无对外接口）

- 表 `ums_member_apple_token`（迁移 `chengyinhub-admin/sql/migration_20261219_apple_token.sql`）：每会员一行，`refresh_token_enc` 为 `PiiCryptoService` 的 `v1:` 密文。新的一次换取覆盖旧值。
- 换取：`POST https://appleid.apple.com/auth/token`，`grant_type=authorization_code`，`client_secret` 为 ES256 JWT（kid=Key ID，iss=Team ID，sub=`sys_config apple.clientId`，aud=`https://appleid.apple.com`，5 分钟有效）。Apple 回传 `id_token.sub` 必须等于会员 appleId，否则丢弃。
- 撤销：每次 `AccountDeregistrationJob.executeDueDeregistrations()`（现为每天 03:15）在注销批次之后执行 `AppleTokenService.revokeDue`：挑出 `ums_member.del_flag = 2` 且仍有密文、未结案、**且没有任何 `del_flag = 0` 的会员仍持有同一 Apple id（`ums_member.apple_id = apple_sub`）** 的行，调用 `POST https://appleid.apple.com/auth/revoke`（`token_type_hint=refresh_token`）。
  - 200 → `REVOKED`，清空密文和 apple_sub；`400 invalid_grant` → 同样结案（令牌已失效，无可撤销）。
  - 其他（网络、5xx、`invalid_client`、未配置密钥）→ `PENDING`，次数 +1，退避 5 分钟 × 2^(n-1)，最长 24 小时；第 10 次仍失败置 `FAILED` 并告警。
  - 每次尝试写一条 `business_audit_event`（domain `ACCOUNT`，action `APPLE_TOKEN_REVOKED` / `APPLE_TOKEN_ALREADY_INVALID` / `APPLE_TOKEN_REVOKE_RETRY` / `APPLE_TOKEN_REVOKE_FAILED`，只含次数和 Apple 错误码，不含令牌或 appleId）。
  - 注销结论先提交，撤销失败从不回滚、不阻塞注销；撤销步骤自身异常被吞掉只记日志。
  - 账号关联（#455「空账号合并」）：空账号退役时 `del_flag = 2`，`apple_id` 挪到存活账号。这时它的令牌行**不撤销**（撤销会让仍在用 App 的那个人掉 Apple 授权），只是一直跳过；存活账号日后注销（`anonymizeMember` 清空 `apple_id`）后，下一轮作业才撤销这一行，且只撤销一次。真库用例：`AppleTokenRevocationMySqlIT`。

## 5. JWKS 缓存

Apple 公钥按 kid 进程内缓存 24 小时；kid 未命中或过期时拉一次 JWKS 整体替换。未知 kid 触发的强制刷新最短间隔 60 秒（防随机 kid 放大请求）。过期后刷新失败则失败关闭，不用过期公钥。

## 6. 配置

| 位置 | 键 | 说明 |
|---|---|---|
| sys_config | `apple.clientId` | 既有。bundleId / Service ID |
| sys_config | `apple.login.nonce.mode` | 新增：`off` / `shadow`（默认，缺省或非法值都按 shadow）/ `enforce` |
| 环境变量 / Spring 配置 | `APPLE_TEAM_ID`（`chengyin.apple.signin.team-id`） | Team ID |
| 环境变量 / Spring 配置 | `APPLE_SIGNIN_KEY_ID`（`chengyin.apple.signin.key-id`） | Sign in with Apple Key ID |
| 环境变量 / Spring 配置 | `APPLE_SIGNIN_KEY_P8`（`chengyin.apple.signin.private-key`） | `.p8` 全文（PEM，可用字面 `\n`）。**不进仓库** |
| 环境变量 / Spring 配置 | `chengyin.pii.key` | 既有。未配时不保存令牌（只记日志） |

三项 Apple 密钥缺任何一项：不换取、不撤销（撤销行停在待处理，配好后下一轮继续），登录与注销照常。

## 7. 上线顺序（shadow → enforce）

**默认且必须先停在 `shadow`。** 切到 `enforce` 后，凡是不带 nonce 的 Apple 登录都会被拒（`APPLE_NONCE_MISSING`）。截至 2026-12-22，`XXsocietyee/chein-app` 的 `native/launch-1217` 与 `ui/preview-1220`（版本 1.0.0，build 24）登录时**都不取 nonce、不传 `rawNonce`**（只传 `identityToken`/`givenName`/`familyName`），带 nonce 的改动在 chein-app#488（`crit/apple-nonce`）里尚未合入。这时开 enforce = 所有 iPhone 用户都无法用 Apple 登录。

1. 执行迁移（chengyin-db-migrate 只读预检 + 负责人确认）；`apple.login.nonce.mode` 写入 `shadow`。
   **迁移必须先于 jar 部署落库。** 反过来（先部署 jar、表还没建）时：登录与注销照常（nonce 模式缺省按 shadow；换取与撤销的读写都被捕获只记日志），但这段时间换到的 refresh_token 存不下来，这些账号日后注销时无法撤销 Apple 授权；撤销作业每轮记一条 `apple token revoke scan failed`。
2. 生产主机配置三项 Apple 密钥（`APPLE_TEAM_ID`、`APPLE_SIGNIN_KEY_ID`、`APPLE_SIGNIN_KEY_P8`），部署后端。旧版 iOS 不受影响。
3. 发布带 nonce 的 iOS 版本，即**第一个包含 chein-app#488 的版本**（高于 1.0.0 build 24；以 App Store Connect 里实际上架的版本号为准，记入本节）。
4. 观察日志。每次 Apple 登录（mode 不是 off 时）恰好打一行：
   ```
   apple login nonce check mode=SHADOW outcome=<OK|MISSING|MALFORMED|MISMATCH|REPLAYED_OR_EXPIRED|STORE_UNAVAILABLE>
   ```
   OK 是 INFO，其余是 WARN（所以日志级别要保留 INFO）。按最近 7 天统计：
   - 不带 nonce 占比 = `outcome=MISSING` 行数 ÷ 全部 `apple login nonce check` 行数；
   - `MISMATCH` + `MALFORMED` + `REPLAYED_OR_EXPIRED` 占比（非 0 先查客户端哈希格式或重复提交）。
   服务端看不到客户端版本号（App 不发版本头），所以只能用 MISSING 占比判断旧版还剩多少。
5. **同时满足以下全部条件才可改 `enforce`：**
   - 带 nonce 的 iOS 版本（第 3 步）已上架至少 14 天，并已在 App Store Connect 设为最低支持版本，或旧版有强制升级提示；
   - 最近 7 天 `outcome=MISSING` 占比 **低于 1%**，且连续 3 天不升；
   - 最近 7 天 `MISMATCH` + `MALFORMED` + `REPLAYED_OR_EXPIRED` 合计 **低于 0.5%**；
   - 最近 7 天 `STORE_UNAVAILABLE` 为 0（enforce 下 Redis 不可用即失败关闭）。
   改动即时生效，无需重启；若 sys_config 有缓存按现有刷新方式刷新。
6. 回退：改回 `shadow` 或 `off` 即可，无需发版。

注销页的 Apple 本人确认（`verificationMethod=APPLE`）**不看这个开关**，nonce 永远必填，见第 3 节。

验收（TEST 环境）：同一 identityToken + rawNonce 第二次登录被拒（enforce）；enforce 缺 nonce 被拒、shadow 放行留日志；注销 APPLE 账号后作业日志/审计出现 `APPLE_TOKEN_REVOKED`，且「设置 → 使用 Apple 登录的 App」不再列出本 App；断开 Apple JWKS 时缓存期内登录仍成功。
