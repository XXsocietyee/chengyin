# Sign in with Apple：nonce 与令牌撤销 —— 提案（待负责人批准）

状态：**提案，未改代码**。本仓 AGENTS.md 把鉴权改动列为 Ask first，所以这里只写方案，批准后再开 `feature/apple-auth-nonce-revoke`。

## 现状（2026-12-18，`origin/master` ce4fdadd）

| 项 | 现状 | 位置 |
|---|---|---|
| identityToken 验签 | RS256 + Apple JWKS（按 kid）、`iss`、`aud == sys_config apple.clientId`、`exp` | `chengyinhub-common/.../apple/AppleIdTokenVerifier.java` |
| nonce | **不校验**。连本后端的 iOS 登录按钮未设置 `request.nonce`，后端也不读 `nonce` claim。（iOS 另有 US 通道已带服务端下发的 64 位 hex nonce + state，可作形状参考） | 后端 `ApiLoginController#loginApple`（只收 `identityToken`）；iOS `App/AuthChannelAppleButton.swift`（无 nonce）、`App/USAppleNativeAuthorizer.swift`（有 nonce）@ chein-app `24e16020` |
| authorizationCode | 登录不收；注销页 iOS 已发送 `identityToken + authorizationCode`，后端**不用** | iOS `App/DeregistrationAppleReauthSection.swift`；后端无对应参数 |
| refresh_token 保存 | 无（没做 code 换 token） | — |
| 注销时撤销 | **无**。注销流程不调用 `https://appleid.apple.com/auth/revoke` | `ApiAccountDeregistrationController` / `AccountDeregistrationJob` |
| JWKS 缓存 | 无，每次登录都拉一次 Apple 公钥 | `AppleIdTokenVerifier#findJwkByKid` |

## 风险

1. **重放**：没有 nonce，截获的 identityToken 在 `exp`（约 10 分钟）内可被重放登录。
2. **App Store 合规**：支持账号注销的 App 使用 Sign in with Apple 时，须在注销时用 REST API 撤销用户令牌（App Store Review Guideline 5.1.1(v)，Apple 2022-06 起要求）。目前不撤销，属于审核风险。
3. **可用性**：每次登录拉 JWKS，Apple 端抖动时登录全部失败。

## 方案

### A. nonce（防重放）
- 新接口 `POST /api/login/apple/nonce`：生成 32 字节随机 rawNonce，Redis `apple:nonce:<sha256(rawNonce)>` 存 5 分钟，返回 rawNonce。
- iOS：`request.nonce = sha256(rawNonce)`；登录时把 rawNonce 一起发给 `/api/login/apple`。
- 后端：要求 `claims.nonce == sha256(rawNonce)`，并原子删除 Redis 键（`GETDEL`，一次性）。
- 兼容：sys_config `apple.login.nonce.mode` = `off | shadow | enforce`，默认 `shadow`（缺 nonce 只记日志）；iOS 新版铺开后切 `enforce`。

### B. authorizationCode 换 refresh_token（为撤销做准备）
- 登录时 iOS 同时发送 `authorizationCode`；后端用 client_secret（ES256 JWT，由 Apple 私钥 `.p8` 签发）调 `POST https://appleid.apple.com/auth/token` 换得 `refresh_token`。
- `refresh_token` 用现有 `PiiCryptoService` 加密后存新表 `ums_member_apple_token(member_id, apple_sub, refresh_token_enc, created_at, revoked_at)`（新迁移）。
- 换取失败不拦登录，只记日志，注销时退回到用注销页新拿的 authorizationCode 现场换。

### C. 注销时撤销
- 注销提交（`ApiAccountDeregistrationController`）对 APPLE 账号：优先用注销页刚拿到的 `authorizationCode` 换 token 后立即 `POST /auth/revoke`；没有则用存量 `refresh_token` 撤销。
- 撤销走现有注销作业（`AccountDeregistrationJob`）的可重试步骤，失败重试、记审计，不阻塞注销本身。

### D. JWKS 缓存
- 按 kid 缓存 Apple 公钥 24 小时；kid 未命中时强制刷新一次。

## 需要负责人决定 / 提供

1. **批准**改动鉴权（A、C 为必需；B 是 C 的前提；D 可单独先做）。
2. **新增密钥材料**：Apple Developer 后台生成 Sign in with Apple Key（`.p8`）、Key ID、Team ID。只能放生产/测试主机的环境变量（如 `APPLE_SIGNIN_KEY_P8`、`APPLE_SIGNIN_KEY_ID`、`APPLE_TEAM_ID`），**不进仓库**。
3. **新依赖**：签 ES256 client_secret 用现有 jjwt 即可，预计不新增依赖；如需新依赖会另行申请。
4. iOS 侧排期：登录请求设置 nonce 并上送 rawNonce + authorizationCode（chein-app 改动，由 iOS lane 承接）。

## 验收（批准后）

- 同一 identityToken + rawNonce 第二次登录被拒；`enforce` 下缺 nonce 被拒，`shadow` 下放行并留日志。
- TEST 环境注销 APPLE 账号后，Apple 返回 200，且该 Apple ID 在「设置 → 使用 Apple 登录的 App」里不再列出本 App。
- Apple JWKS 不可达时，缓存期内登录仍成功。
