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

## 3. `POST /api/user/deregister/apply`（需登录，新增可选字段）

新增可选字段 `authorizationCode`：Sign in with Apple 账号在注销页重新授权拿到的 code。只作撤销材料，**不是**本人验证方式（验证仍是 SMS / 微信，规则不变）。申请成功（`PENDING`）且会员有 appleId 时，后端立即用它换 refresh_token 并加密保存；换取失败不影响申请结果，响应与现状相同。

> 现状缺口（本次未改）：iOS 对「无手机号、无微信」的纯 Apple 账号期待 `verificationMethod == "APPLE"` 并上送 `identityToken`，后端 precheck 目前对这类账号返回 `UNAVAILABLE`，`apply` 也不接受 identityToken 作为验证方式。补齐属于新的验证方式，需另行批准。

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

验收（TEST 环境）：同一 identityToken + rawNonce 第二次登录被拒（enforce）；enforce 缺 nonce 被拒、shadow 放行留日志；注销 APPLE 账号后作业日志/审计出现 `APPLE_TOKEN_REVOKED`，且「设置 → 使用 Apple 登录的 App」不再列出本 App；断开 Apple JWKS 时缓存期内登录仍成功。
