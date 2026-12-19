# BE Apple 登录加固 —— 实施报告（2026-12-19，定时任务 cloud-1219 be-apple-auth）

依据：`docs/questify-2026/AUTH-PROPOSAL.md`（`origin/feature/questify-backend-crit-docs`），负责人 2026-12-19 批准 A/B/C/D。
后端：分支 `feature/apple-auth-nonce-revoke`（自 `origin/master` 6b612138），草稿 PR XXsocietyee/chengyin#436。
iOS：分支 `crit/apple-nonce`（自 `origin/native/launch-1217` 24e16020），草稿 PR XXsocietyee/chein-app#488。
契约：`docs/api/apple-auth.md`。生产：未触碰（未执行迁移、未配密钥、未部署）。

## 1. 实现

| 项 | 位置 | 说明 |
|---|---|---|
| A nonce 接口 | `ApiLoginController#appleLoginNonce`、`AppleLoginNonceService` | `POST /api/login/apple/nonce` 匿名；64 hex rawNonce；Redis `apple:nonce:<sha256hex>` 5 分钟；同 IP 30 次/分钟；`SecurityConfig` 精确放行 |
| A 登录判定 | `ApiLoginController#loginApple(identityToken, rawNonce, authorizationCode)` | `claims.nonce == sha256hex(rawNonce)` 且 `DEL` 返回 1（一次性）；sys_config `apple.login.nonce.mode` off/shadow/enforce，缺省/非法 = shadow；enforce 失败返回 `errorCode=APPLE_NONCE_*` |
| B 换 token | `AppleSignInClient`（`/auth/token`）、`AppleClientSecret`（ES256，现有 jjwt 0.9.1）、`AppleTokenService#captureFromCode` | 密钥只读 `APPLE_TEAM_ID` / `APPLE_SIGNIN_KEY_ID` / `APPLE_SIGNIN_KEY_P8`（或同名 `chengyin.apple.signin.*`）；Apple 回传 `id_token.sub` 必须等于会员 appleId；`PiiCryptoService` 加密；登录时异步（`AsyncManager`），失败只记日志 |
| B 存储 | `ums_member_apple_token` + `UmsMemberAppleTokenMapper`（新 namespace，system 模块） | 迁移 `chengyinhub-admin/sql/migration_20261219_apple_token.sql`：`CREATE TABLE IF NOT EXISTS` + sys_config `NOT EXISTS` 插入，含回滚注释与结构读回断言；依赖声明 `ci/migration-dependencies.json`：`20261219_apple_token: []` |
| C 注销撤销 | `ApiAccountDeregistrationController#apply(..., authorizationCode, ...)`、`AccountDeregistrationJob`、`AppleTokenService#revokeDue` | apply 成功（PENDING）后用注销页 code 换 token（只作撤销材料，验证方式不变）；作业在 `executeDue` 之后（`finally`，且自身异常被吞）撤销 `del_flag=2` 账号令牌；200/`invalid_grant` 结案并清空密文，其他退避重试（5 分钟 × 2^(n-1)，上限 24h），第 10 次 FAILED + 告警；每次尝试写 `business_audit_event`（domain `ACCOUNT`，不含令牌/appleId） |
| D JWKS 缓存 | `AppleIdTokenVerifier` | 按 kid 缓存 24h；未命中/过期整体刷新；未知 kid 强制刷新 60s 节流；过期且刷新失败则失败关闭 |

无新 Maven 依赖（HTTP 用 JDK `java.net.http.HttpClient`，ES256 用现有 jjwt）。

## 2. 测试

新增（全部 mock，不联网）：`AppleIdTokenVerifierCacheTest`、`AppleClientSecretTest`、`AppleLoginNonceServiceTest`、`AppleSignInClientTest`、`AppleTokenServiceTest`、`ApiLoginControllerAppleNonceTest`、`ApiAccountDeregistrationAppleTokenTest`。
更新：`AccountDeregistrationJobTest`（顺序、撤销失败不外抛、批次异常仍撤销）、`BackgroundJobsDisabledTest`（新构造参数）、`UpgradeAuthorizationBoundaryTest`（新匿名路径）、`chengyinhub-xcx/tests/unit/get-auth-matrix-contract.test.js`（权限矩阵登记新路径，本地 `node --test` 55/55 通过）。
按 AGENTS.md 不在本地跑 Java；Java 结果以 PR #436 的 GitHub CI 为准（见第 4 节）。

iOS（chein-app#488）：`Tests/CoreTests/AppleLoginNonceTests.swift`（nonce 读取、404/坏包/离线回退、登录字段、协调器一次性使用、路由授权）。本机无 macOS，未跑；App 目标编译检查通过（第 4 节）。

## 3. iOS 改动

- `App/AuthChannelAppleButton.swift`：点按 → `coordinator.prepareAppleNonce(attempt)` → `request.nonce = sha256hex(rawNonce)`（CryptoKit）→ 打开系统面板；回调同时上送 `authorizationCode`。取消/关闭期间不打开面板。
- `Core/AuthChannelService.swift`：`appleLoginNonce()`（4 秒超时，任何失败含旧后端 404 返回 nil）、`loginWithApple(..., rawNonce:, authorizationCode:)`；协议默认实现让现有 fake 不改也能编译。
- `Core/AuthChannelCoordinator.swift`：rawNonce 跟随当前 attempt，用一次即清，cancel/finish 清。
- `Core/ChinaReviewedRouteCapability.swift`：新 `appleLoginNonceGrant`（仅 `/api/login/apple/nonce`）。**需负责人确认**：不加它，中国生产传输会拒绝该路由，所有登录都会走无 nonce 回退，enforce 永远开不了。

## 4. CI 状态（报告写入时）

后端 PR #436 已修：secret-file-gate（去掉 PEM 头尾字面量，改为通用剥离规则）、迁移依赖声明、PR 正文「影响分类 ③」、小程序权限矩阵契约。

**仍红：`Secret scan (gitleaks)`**。原因：本分支早期提交 `bfabfbaa` 的测试里有 `-----BEGIN PRIVATE KEY-----` 字面量包裹测试运行时现生成的 P-256 key（无固定或真实密钥），gitleaks 扫 PR 全部提交历史。当前源码已无该字面量。两种修法都被本次运行的 auto mode 拦下，需负责人选一：
1. 允许把本分支压成一个提交后 `--force-with-lease` 推送（仅本 PR 分支，自己的提交）；或
2. 在 `.gitleaksignore` 按仓库既有「PR 分支历史的精确指纹」惯例加一行：
   `bfabfbaa8bc9e9f770c8fc97e744d2e0d09c350f:chengyinhub-admin/src/test/java/com/chengyinhub/common/utils/apple/AppleClientSecretTest.java:private-key:24`
（若合并方式是 squash，master 上的提交本身不含该字面量。）

PR #436 的 GitHub CI（代码最终版 `186cd35d`；之后只改了本报告）：
- 绿：Backend tests（20206 个用例，含全部新增/更新单测）、Fast gates（含架构门禁 source 检查）、Funds MySQL IT、Migration layout gate、**Migration safety gate**（含迁移声明门、依赖声明门）、Mini impacted tests 1–20 等 28 项。
- 修过的红：`BackgroundJobsDisabledTest` 3 例（mock 进上下文的 `AppleTokenService` 被字段注入）→ 改构造注入后通过。
- 期间的基础设施问题：几次 runner 到 github.com 的 git fetch 超时（`Connection timed out after 300000 ms`），导致 Migration safety gate / Mini impacted tests (9) 被取消或失败；网络恢复后同一代码通过。`704b84b6` 上一次 Backend tests 报 `PlatformCodeServiceTest.concurrentDoubleRedeemGrantsExactlyOnce` 的 `ConcurrentModificationException`（该测试自身 fixture 的 ArrayList 并发，本 PR 未碰），重跑一次通过——该测试本身是不稳定用例，建议另开工单。
- **仍红 `Secret scan (gitleaks)`**：见上，等负责人选修法。
- 红 `Mini program static checks`：只是汇总 gitleaks lane 的结果（`CI lane failed: secret_scan`），无独立失败。

架构门禁：source 检查通过，没有要求新增边界登记，所以**不需要改 owners.json**。新表 `ums_member_apple_token` 只有新 namespace `UmsMemberAppleTokenMapper`（system 模块）一个写入口；审计复用既有 `BusinessAuditEventMapper.insertBusinessAuditEvent`，未新增写语句。

iOS chein-app#488：`gh workflow run cheinui-compile.yml --ref crit/apple-nonce` 等价的 REST dispatch 已触发（run 50427453013），**编译通过（success）**。iOS 单测（含新 `AppleLoginNonceTests`）不在该 workflow 内，未跑。

## 5. 未包含 / 发现的缺口

- **纯 Apple 账号注销验证**：iOS 对无手机号、无微信的账号期待 `verificationMethod == "APPLE"` 并上送 `identityToken`；后端 precheck 仍返回 `UNAVAILABLE`，`apply` 不接受 identityToken 作验证。属新增验证方式（鉴权），未在批准范围，需另行批准。在它补齐前，这类账号走不到 C 的撤销（因为无法提交注销）。
- 注销作业每天 03:15 跑一次，所以「退避重试」实际粒度是天；第 10 次失败约在 10 天后。
- 撤销对象按 `ums_member.del_flag = 2` 挑选，后台手工删除（del_flag=2）的 Apple 账号也会被撤销——这符合「账号不在了就撤销」的意图，记录在此。
- shadow 模式下 nonce 不匹配/重放同样只记日志放行（与「shadow = 只观察」一致）；切 enforce 前应看日志 `apple login nonce check failed mode=SHADOW outcome=…`。

## 6. 上线步骤（负责人操作）

1. 迁移走 chengyin-db-migrate 只读预检 + 确认；`apple.login.nonce.mode = shadow`。
2. 测试/生产主机配 `APPLE_TEAM_ID`、`APPLE_SIGNIN_KEY_ID`、`APPLE_SIGNIN_KEY_P8`（.p8 来自 Apple Developer 后台 Sign in with Apple Key），以及既有 `chengyin.pii.key`。
3. 部署后端 → 发 iOS → 观察 shadow 日志 → 切 `enforce`。回退改回 `shadow`/`off`，无需发版。
