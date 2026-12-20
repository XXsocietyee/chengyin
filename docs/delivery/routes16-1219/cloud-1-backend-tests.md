# routes16-1219 后端全量单测（cloud-1）

- 被测提交：`origin/fix/routes16-1219` @ `a2ec3e4e`（merge-base 与 master：`8026a0c9`）
- 运行时间：2026-12-20（UTC），云端一次性沙箱，非生产、非测试 VPS
- 环境：OpenJDK 21.0.13、Maven 3.9.11、4 核 / 15 GB；Ubuntu 包 MySQL **8.0.46**（沙箱内一次性实例，`--default-time-zone=+08:00`）、Redis 本地
- 参数照抄 `.github/workflows/ci.yml` backend 步：`TZ=Asia/Shanghai`、`MAVEN_OPTS=-Xmx1024m`、`MAVEN_ARGS=-DargLine=-Xmx2048m -Dspring.test.context.cache.maxSize=4`
- 依据：`ci/backend-test.sh`（主套 + 点名 MyBatis IT + `ci/assert_it_ran.py` 回读）、`ci/funds-mysql-it-gate.sh` 与 `.github/workflows/funds-mysql-it.yml`（资金 IT 门控与 DDL 批准变量）、`ci/real_storage_it.py` / `ci/real-storage-it-registry.json`（longrun 类的门控与库名基）

## 结论

**没有发现分支引入的真实失败（a 类 = 0），本车道未改任何代码。** 失败全部是 (b) master 既有 或 (c) 环境。

## 各模块总数（第 1 段：`mvn -B -fae clean test`，即 CI 主套）

| 模块 | 结果 | Tests | Fail | Error | Skipped |
|---|---|---|---|---|---|
| chengyinhub-common | SUCCESS | 0（无测试源） | 0 | 0 | 0 |
| chengyinhub-system | SUCCESS | 0（无测试源） | 0 | 0 | 0 |
| chengyinhub-framework | SUCCESS | 0（无测试源） | 0 | 0 | 0 |
| chengyinhub-quartz | SUCCESS | 0（无测试源） | 0 | 0 | 0 |
| chengyinhub-generator | SUCCESS | 0（无测试源） | 0 | 0 | 0 |
| chengyinhub-admin | SUCCESS | **20220**（2440 类） | 0 | 0 | 678 |

BUILD SUCCESS，08:18。678 个 skip 全部是环境变量门控的真库用例（70 个类），下面三段把它们实际跑了。

## 真库段

| 段 | 命令依据 | Tests | Fail/Err | 结论 |
|---|---|---|---|---|
| 2 CI 点名 MyBatis IT（84 类） | `ci/backend-test.sh` 第二段 + `assert_it_ran.py` | 475 | 0F / 2E | 2 个类级失败均为 (c) |
| 3 资金 IT 门（64 类） | `bash ci/funds-mysql-it-gate.sh` | 605 | 30F / 5E | 全部 (c)；补齐 CI 的批准变量重跑后只剩版本钉 |
| 3' 资金失败类重跑 | 同上 + `B_PAYMENT_FACT_DDL_APPROVED` 等 3 个变量（与 funds-mysql-it.yml 相同） | 184 | 1F | 仅 `mysqlServerVersionMustBeOracle8045` (c) |
| 4 其余门控类（25 类） | 各类自己的 `EnabledIfEnvironmentVariable` / registry `gates` | 74 + 9 + 5 | 见下 | E01/E04_10 为 (b)，其余全绿 |

## 每个失败的分类与证据

| 类 / 用例 | 分类 | 证据 |
|---|---|---|
| `AppMediaAssetMySqlIT`、`NpcGeneratedAudioMySqlIT`、`RoamLocationRetentionMySqlIT`（@BeforeAll） | (c) 环境 | `assertEquals("8.0.45", select version())`，实际 `8.0.46-0ubuntu0.24.04.6`；沙箱网络拒绝 Docker Hub / cdn.mysql.com，拿不到 8.0.45。**仅本地诊断**把这一行临时放宽为 `startsWith("8.0.")` 后：6/6、2/2、21/21 全绿，随即 `git checkout` 还原，未提交。分支未改这三个文件。 |
| `RegistrationFundsMybatisIntegrationTest.mysqlServerVersionMustBeOracle8045` | (c) 环境 | 同上，版本钉；该类其余 113 条通过 |
| `RegistrationFundsMybatisIntegrationTest`、`RefundNotificationMybatisIntegrationTest`、`RefundPayoutMybatisIntegrationTest`(30)、`RefundRetryAndRemainderMySqlIT`（第 3 段） | (c) 环境 | `expected <1> but was <null>`：`System.getenv("B_PAYMENT_FACT_DDL_APPROVED")` 等批准变量由 funds-mysql-it.yml 注入，gate 脚本本身不设。补齐后 9/9、30/30、10/10 全绿 |
| `E01_06Test`(2)、`E01_09Test`(2)、`E01_18Test`(4) | **(b) master 既有** | `Unknown column 'adult_count'`（`OmsTicketMapper.selectOmsTicketByIdForUpdate`）：测试手写夹具建的 `oms_ticket` 缺列。在 `origin/master@8026a0c9` worktree 用同样环境重跑：**同样 8 个 error、同一原因**。分支未改 `OmsTicketMapper.xml` 也未改 `longrun/` |
| `E04_10Test`(3) | **(b) master 既有** | `Unknown column 'club_id'`（`SettlementDetailMapper.insertAdjustment`）夹具缺列；master 上同样 1F/2E。real-storage registry 以登记时的 `registered_source` 运行这些类，所以 master 尖端的夹具漂移不被 CI 发现 |
| `E04_06/10/13/14` 首次报 `expected <e04_scratch> but was <chengyin_ci>` | (c) 用法 | 这些类要求 `CHENGYIN_TEST_MYSQL_DATABASE_BASE=e04_scratch`（registry `database_base`）；改正后 E04_06/13/14 全绿 |
| `OWN_C01_51Test$RealMysqlRepeatableRead` 1 skip | (c) 用法 | 门控要求值为 `true` 而非 `1`；改正后 5/5 绿 |
| `AppleSignedDataSdkTest` 2 skip | (c) 环境 | 需要 `AppleRootCA-G3.cer`，www.apple.com 被沙箱网络策略拒绝（两份 GitHub 夹具 SHA 校验通过） |
| `QaAudioGuardTest` 1 skip | 不适用 | 需要线上站点导出 `routes16.stations`；本车道禁止接触生产，未跑 |

## 修复

无。没有 (a) 类失败；(b) 类为 master 既有的测试夹具漂移，不在本分支范围，未改动、未削弱任何测试或 ratchet/baseline。

建议（另开工单，非本分支）：把 `longrun/E01_*`、`E04_10Test` 的夹具 DDL 与当前 `OmsTicketMapper.xml`（`adult_count` 等）/`SettlementDetailMapper.xml`（`club_id`）对齐，并让 real-storage registry 能对 master 尖端跑一次，避免夹具漂移长期不可见。
