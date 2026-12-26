# 迁移台账（release-closeout-20261222）

## 0 生产基线

| 项 | 值 |
|---|---|
| 生产代码 | master `fa8a9d00021969371333cc3142fc1b59eb93f6fb`（旧仓公开快照 7e524aa0c 的导入提交，11-26 部署），与 12-01 包相同 |
| 基线迁移数 | 673（`ci/release_manifest.migrations_at(fa8a9d00)`） |
| 构成 | 10-29 包参考基线（19408d49 重建清单）+ 10-29 包 166 项 + 其后 22 项（11-13 至 11-24） |
| 发布集 | `migration_diff(fa8a9d00, HEAD)`：52 项（第一次刷新：合入 #440 `20261219_usage_records`、#469 `20261222_analytics_opt_out`；12-26 第二次刷新：一起玩 4 项、俱乐部活动 / 订单时区 2 项、俱乐部徽章回执、IM 私信闸与群扩展），全部 ADDED，无修改、无删除（数字随刷新变化，以 `release-migration-pack.md` 生成表为准） |
| 生产执行状态 | **UNKNOWN**：12-01 包的 3 项从未记录执行，所以 fa8a9d00 之后的每一项都按未知处理，以 `release-migration-precheck.sql` 为准 |

## 1 取代关系

本包取代 `docs/delivery/release-closeout-20261201/`，方式与 12-01 取代 10-29 相同：同一生产基线，发布集由 `migration_diff` 从基线算到 HEAD，
所以 12-01 的 3 项（`20261126_club_post_hide_lane`、`20261127_prefab_life_worldclass`、`20261201_whole_yuan_prices`）原样在本包里，
其合成行、负控与回读也原样并入。12-01 包的四个文件与 10-29 包的 pack / 预检按字节钉在 `release-migration-pack.json` 的
`baseline.phases.historicalPackSha256`，被改动即演练失败；10-22、10-28、10-29、12-01 都保留为历史，不再刷新。

## 2 发布集分轮（详细表见 `release-migration-pack.md`，步骤见 `RELEASE-STEPS.md`）

| 轮次 | 何时 | 项数 | 说明 |
|---|---|---|---|
| A PRE_DEPLOY_REQUIRED | 新代码之前 | 14 | 新代码在开关关闭时也读写这些表 / 列；含 `20261222_apple_pass` 后紧跟 `_notification_shape` |
| B PRE_DEPLOY | 新代码之前 | 18 | 新代码可容忍缺失或在关闭的开关后面；统一先落库 |
| C OWNER_GATED_DATA | 新代码之前，需人确认 | 18 | 圣诞颂歌文字链 16 项、预制人生、整元票价 |
| — | **部署新代码** | — | |
| D POST_DEPLOY | 新代码健康之后 | 1 | `20261222_account_media_erasure_job_post_deploy`（sys_job 行） |
| 永不执行 | — | 1 | `content_i18n_20261209`（DO_NOT_RUN，由 `content_i18n_preset_tables_20261222` 取代） |

不在正常顺序里的两件事（各需单独批准）：`_deploy_deregister_footprint_cleanup_20261222.sql`、开启 `dataRetentionCleanupTask`。
只读一看：`_precheck_ums_member_phone_duplicates_20261222.sql`（在 `20261222_read_path_indexes` / `20261222_account_link` 之前）。

## 3 演练

`.github/workflows/release-migration-rehearsal.yml` → `ci/release_migration_rehearsal.py`：在一次性 MySQL 8.0.45 上按台账序建出 fa8a9d00 基线，
写入 12-14 版圣诞种子（`baselineSeeds`，钉住提交与每份 SHA-256）与合成行，按 A→B→C→（部署）→D 执行发布集，
第二遍重跑（只允许声明的 `update_time` 刷新；只跑一次的 9 项在新鲜预检 APPLIED 后跳过），跑负控、直接重跑探针与探针库。
