# 密钥扫描报告（B08，2026-12-18）

只记录 路径 + 提交 + 类型，不记录任何值。两个仓库按 owner 决定（12-18）保持公开。

## 结论

- **没有需要轮换的凭据。** 两个仓库全历史都没有发现真实的 API 密钥、私钥、数据库密码、云 AccessKey 或支付密钥。
- 需要 owner 处理的四项（都不是凭据泄露，详见“Owner 待办”）：
  1. **chein-app 当前 `main` 上有 99 处明文写着生产数据库主机的 IPv4**（用作拒绝名单常量），而仓库是公开的。这是最需要优先处理的一项。
  2. 同一个 IPv4 也在 chengyin 的历史和 5 个远端分支里（master 当前版本已清除）。
  3. RuoYi 默认 admin 密码的 bcrypt 哈希在种子 SQL 里，需确认生产 admin 密码已改。
  4. chein-app 一份 E2E 日志里有一个 TEST 后端的 roam 会话键。

## 方法

| 项 | 内容 |
| --- | --- |
| 工具 | gitleaks 8.24.3（`git` 模式，`--redact`，默认规则集）+ 逐 blob 正则启发式扫描 |
| 范围 | 两个仓库的完整镜像克隆（`git clone --mirror`，所有分支和标签）。本地工作区是 `blob:none` 部分克隆，不能直接扫全历史，所以另克隆了镜像 |
| chengyin | `XXsocietyee/chengyin`，2334 个提交 |
| chein-app | `XXsocietyee/chein-app`（本地 `~/chein-int`），17845 个提交 |
| 启发式规则 | 私钥块头（`BEGIN … PRIVATE KEY`）、阿里云 AccessKey ID 前缀、JDBC 内联密码、YAML 明文 password、RuoYi bcrypt 哈希，以及按 `ci/forbidden_hosts_gate.py` 中的 SHA-256 摘要匹配生产主机 IPv4 |

## chengyin

### gitleaks：40 条命中，全部是误报或测试夹具（类型均为 generic-api-key）

| 路径 | 提交 | 判定 |
| --- | --- | --- |
| `chengyinhub-admin/src/test/.../ComplianceF7MyBatisTest.java`、`FreeSelfPlayCreateRealDbIT.java` | fa8a9d0002 | 测试夹具：全零字节的 base64 密钥 |
| `.../GenericGameplayHttpE2eIT.java` | fa8a9d0002 | 测试夹具：每次运行随机生成的 UUID |
| `.../WithdrawalPiiProtectorTest.java`、`WechatPayCallbackForgedSignatureTest.java`、`PublicReadEndpointsSecurityChainTest.java` | fa8a9d0002 | 测试夹具：`0123456789abcdef` 形式的占位值 |
| `.../VideoBountyServiceTest.java` | fa8a9d0002 | 活动 key（业务标识，不是密钥） |
| `chengyinhub-system/src/main/resources/gameplay-presets/catalog.json`、`chengyinhub-admin/src/test/resources/journey/seventh-pier/state-keys.json`、`docs/handoff/official-20-topics-snapshot.json` | 11add117、3b78e874、f1584eaf | 玩法预设 key / 状态 key |
| `prototype/web/src/data/snap.json` | f7a8ceff | 原型内容 key |
| `scripts/i18n/build_content_en_sql.py` | e37279ee | 内容翻译 key |
| `sql/draft_20261209_content_en_official_3.sql` | 479e8284 | 内容翻译 key |
| `docs/delivery/walk-fix-20261102/*` | fa8a9d0002 | 幂等键（idempotency key） |
| `docs/evidence/popup-style-1003/*.json` | fa8a9d0002 | 文件哈希清单 |
| `chengyinhub-xcx/tests/unit/checkout-in-sheet-profile-1122.test.js` | fa8a9d0002 | 埋点 eventKey |

fa8a9d0002 是公开快照导入提交，大部分命中都来自它。

### 启发式扫描

| 类型 | 路径 | 提交 | 判定 |
| --- | --- | --- | --- |
| 阿里云 AccessKey 形状 | `docs/evidence/popup-style-1003/index.html` | fa8a9d0002 | 误报：落在内联 base64 图片数据里 |
| RuoYi 默认 admin 密码哈希 | `sql/ry_20250522.sql`、`scripts/e2e/seed_fixtures.py` | fa8a9d0002 | 上游默认种子数据。**Owner：确认生产 admin 密码已改** |
| 生产数据库主机 IPv4 | `docs/handoff/2026-12-04-zoucha2-and-20-themes-handoff.md`（3 个历史 blob） | 304ce142、11add117、3b78e874、f1584eaf 前后（2026-12-04） | 不是凭据。master 当前版本已由 64de86c4 清除，但历史里仍在；还在 `briefs/xmas-lanes-1213`、`ci/repin-architecture-verifier`、`city/video-loop-1211`、`cloud/1205-briefs`、`cloud/1209-backend-routes` 这几个分支上。**Owner 待办见下** |
| 私钥块 / YAML 明文 password / JDBC 内联密码 | — | — | 无命中 |

`chengyinhub-admin/src/main/resources/application.yml` 里有微信支付的公钥 ID、商户号和商户证书序列号。这些是标识符，不是密钥。API v3 密钥和商户私钥都从环境变量读取；`cert/` 目录下只有 `证书使用说明.txt`。

## chein-app

### gitleaks：159 条命中，全部是误报或测试夹具（类型均为 generic-api-key）

| 路径 | 判定 |
| --- | --- |
| `Tests/.../K60StripePayContractTests.swift` | 测试夹具：27 字符的伪 Stripe PaymentIntent client secret（真实值远比这长，且只能在客户端使用） |
| `Tests/.../K60IMWebhookContractTests.swift` | 测试夹具：15 字符的 `whsec` 形状占位值 |
| `Tests/.../AccountDeregistrationAppleReauthTests.swift` | 测试夹具：46 字符的伪 JWT（太短，不可能是真实 identity token） |
| `Tests/.../CouponRuntimeFixture.swift` | 测试夹具：`syn…` 前缀的合成 token |
| `Tests/.../WorkshopCommerceNativeContractsTests.swift` | appAccountToken，本身就是 UUID 标识符 |
| `App/.../RoamSubpagePresentation.swift` | `0123…` / `fed…` 形式的占位 token |
| `docs/**/*.json`、`tools/**/*.json` | 文件哈希清单 |
| 其余 `Tests/**` | 字典 key / 夹具 key |
| `docs/release/e2e/20261113/requests.03-roam.log`（a44526611） | E2E 请求日志里有一个 **TEST 后端**的 roam `clientSessionKey`。不能用于生产；风险低。**Owner：可选择在 TEST 后端让它过期，或确认它只是测试数据** |

### 启发式扫描

逐 blob 扫描了 87998 个 blob，跳过 10383 个二进制或超过 5 MB 的 blob。

| 类型 | 路径 | 提交 | 判定 |
| --- | --- | --- | --- |
| 私钥块头 | `tools/tests/test_release_prep.py`（8 个历史版本） | 2af67b58f 起（2026-11-13） | 测试夹具：BEGIN/END 之间只有 6 个字符，不是真实密钥 |
| **生产数据库主机 IPv4（明文）** | 59 个路径、159 个 blob。**当前 `main` 上仍有 99 处**，例如 `App/RegionalEndpointAllowlistSectionView.swift`、`App/ReleaseArchiveChecklistSectionView.swift`、`App/ReleasePreflightDiagnosticsView.swift`、`Core/EndToEndReleaseCandidateReadinessGate.swift`、`Core/MasterReleaseSignoffDashboardContract.swift`、`Core/DeepLinkAndUniversalLinkSafetyAudit.swift`、`Tests/ContractChecks/test_sign_in_with_apple_flow.py`、`PROGRESS.md` | 57af9d446（2026-10-20）起；`PROGRESS.md` 从 4c3b22f55（2026-10-01）就有 | 不是凭据，用作 `forbiddenLegacyHost` 拒绝名单常量和文案（“严禁指向历史 IP”）。但仓库是公开的，等于把生产库地址公开了。**Owner 待办见下** |
| 阿里云 AccessKey / JDBC 内联密码 / RuoYi 哈希 | — | — | 无命中 |

## Owner 待办

1. **生产数据库 IPv4 明文出现在 chein-app 当前 `main` 上（99 处）。** 建议：
   - 先确认生产 MySQL 端口不对公网开放（同下一条）。
   - 在 chein-app 里把明文常量换成 SHA-256 摘要比较，做法和 chengyin 的 `ci/forbidden_hosts_gate.py` 一样，再删掉文案和 `PROGRESS.md` 里的明文。本轮只出报告，没有改 chein-app。
   - 是否改写历史由 owner 决定，理由同下一条。
2. **生产数据库 IPv4 留在历史里（chengyin）。** 这不是凭据，但会暴露攻击面。建议：
   - 确认生产 MySQL 端口不对公网开放，只允许应用机和运维白名单访问。这一步不改写历史就能消除主要风险。
   - 删除或变基上面列出的 5 个分支，让当前分支不再包含该文件版本。
   - 是否改写历史（filter-repo + force-push）由 owner 决定：已有的 fork 和克隆仍会保留旧数据，所以收益有限。
3. **RuoYi 默认 admin 密码。** 确认生产 `sys_user` 里 admin 的密码已改，不是上游默认值。
4. **TEST roam 会话键（chein-app）。** 可选：在 TEST 后端让它过期。
5. **轮换：** 根据这两次扫描，没有凭据需要轮换。

## 复现

```bash
git clone --mirror https://github.com/XXsocietyee/chengyin.git /tmp/secscan/chengyin.git
gitleaks git /tmp/secscan/chengyin.git --redact --report-format json --report-path /tmp/secscan/chengyin.json
# chein-app 同理
```

报告文件留在本机 `/tmp/secscan`，不提交（就算已经 redact，也不把原始报告放进公开仓）。
