# 迁移台账（release-closeout-20261201）

## 0 生产基线

| 项 | 值 |
|---|---|
| 生产代码 | master `fa8a9d00021969371333cc3142fc1b59eb93f6fb`（旧仓公开快照 7e524aa0c 的导入提交，11-26 部署） |
| 基线迁移数 | 673（`ci/release_manifest.migrations_at(fa8a9d00)`） |
| 构成 | 10-29 包参考基线（19408d49 重建清单）+ 10-29 包 166 项 + 其后 22 项（11-13 至 11-24） |
| 发布集 | `migration_diff(fa8a9d00, HEAD)`：3 项，全部 ADDED，无修改、无删除 |

上一个包 `docs/delivery/release-closeout-20261029/` 保留为历史记录，不再随 HEAD 刷新；它的预检和负控在演练的基线阶段继续执行（见 pack 的 `baselinePhaseChecks`）。

## 1 发布集

| step | 迁移 | phase | 生产预检预期 |
|---|---|---|---|
| 1 | `migration_20261126_club_post_hide_lane.sql` | PRE_DEPLOY_REQUIRED | **APPLIED**：生产已有 `club_post.hide_lane`，执行为空操作 |
| 2 | `migration_20261127_prefab_life_worldclass.sql` | OWNER_GATED_DATA | NEEDED；判 BLOCKED_PREREQ（目标主题不是恰好 5 节点 / 4 章节）时禁止执行 |
| 3 | `migration_20261201_whole_yuan_prices.sql` | OWNER_GATED_DATA | NEEDED（或 PARTIAL：只剩多人票待重算） |

执行：先跑 `release-migration-precheck.sql`（只读）留存回执；按 step 执行；执行后再跑一次，三项都应为 APPLIED。生产执行由 owner 走 chengyin-db-migrate，CI 演练不连任何真实主机。

## 2 演练

`.github/workflows/release-migration-rehearsal.yml` → `ci/release_migration_rehearsal.py`：在一次性 MySQL 8.0.45 上按台账序建出 fa8a9d00 基线，执行发布集两遍（第二遍只允许 pack 声明的 `update_time` 刷新），并跑发布集与基线阶段负控、20261013 风险探针。
