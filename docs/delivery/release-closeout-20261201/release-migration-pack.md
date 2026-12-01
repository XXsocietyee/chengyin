# 发布迁移包（release-closeout-20261201）

生产基线 fa8a9d00；发布集 3 项。基线构成、生产预期与执行顺序见 `migration-ledger.md`；
负控与风险探针的去向见 `release-migration-pack.json` 的 `baselinePhaseChecks`。下面的表由
`python3 -B ci/release_migration_rehearsal.py --refresh-pack` 从 pack 生成，不要手改。

<!-- BEGIN GENERATED RELEASE INVENTORY -->
## 0 来源与覆盖范围

| 项 | 值 |
|---|---|
| 仓库参考基线 | `fa8a9d00021969371333cc3142fc1b59eb93f6fb`；不声明生产已执行 |
| 源提交 | `48471f5eb2d5f21ccf769ceadaf0b51768a6cded` |
| 源 tree | `272c9179f4a4e233d5344cd65fa556fdce740c63` |
| SQL 子树 | `7b7e758a6deaa766ea6fd1f9ea3d0f2b96637a83` |
| 依赖台账 SHA-256 | `3f91a50856df0aa864a757395c48a9fcab8dfeb7f97af5b399f123cd90ed8bb8` |
| 发布集 | 3 项；新增 3、修改 0、删除 0 |
| 生产执行状态 | **UNKNOWN**（每一项均未知） |

## 1 有序迁移清单

order 是源提交全量迁移的拓扑位置；只按 step 从小到大逐项执行。

| step | order | 文件 | 变更 | SHA-256 | dependsOn | phase |
|---|---|---|---|---|---|---|
| 1 | 164 | `chengyinhub-admin/sql/migration_20261126_club_post_hide_lane.sql` | ADDED | `d793f957b52977ec6581f9c791ad153217c5165223538aadf71285a7c119b53a` | club_post | PRE_DEPLOY_REQUIRED |
| 2 | 555 | `chengyinhub-admin/sql/migration_20261127_prefab_life_worldclass.sql` | ADDED | `7b179c57b699ed4e72056600df88f636ec857323b45a15dcb332472b9bf3a9b6` | 20261101_prefab_life_template_copy, 20261101_prefab_life_template_state_keys, seed_prefab_life_20260918, theme_state_key_20260916, topic_journey_rules_20260916, topic_journey_story_20260916 | OWNER_GATED_DATA |
| 3 | 672 | `chengyinhub-admin/sql/migration_20261201_whole_yuan_prices.sql` | ADDED | `c3a67f124ce4357d22a78f24afe90889f7c58d0493c561ad7c3bd7aee08ac006` | 20261124b_seat_products_open_ended | OWNER_GATED_DATA |

### 1.1 变更、守卫与风险

| step | migrationId | 变更 | 幂等/拒绝约定 | 锁与体量风险 |
|---|---|---|---|---|
| 1 | `20261126_club_post_hide_lane` | club_post 加列 hide_lane VARCHAR(16) NULL（AUTHOR 作者/内容安全删除，REPORT 举报下架；举报无效只恢复 REPORT 行）；不回填存量行。生产已存在该列，预期为空操作 | information_schema 守卫：列不存在才 ALTER，否则 SELECT 1；文件末尾 scalar-true 回读列存在。生产预检预期 APPLIED，执行即空操作；重跑零变更 | 低：MySQL 8.0.45 上可空列 ADD COLUMN … AFTER 走 INSTANT（8.0.29+），只改数据字典；生产列已存在时只跑 information_schema 查询 |
| 2 | `20261127_prefab_life_worldclass` | 官方主题《预制人生》（id 990059 或 seed_prefab_life_20260918 种子主题）升级为完整觉醒版：主题文案/journey_rules_json/journey_story_json、5 个节点、5 个模板、4 个章节按 sort_id 整列覆写；幂等补注册 5 个 theme_state_key。纯 DML，无 DDL | 静态幂等：UPDATE 写绝对值（按 id=990059 或种子主题 + sort_id 定位），theme_state_key 用 INSERT…WHERE NOT EXISTS；文件末尾 scalar-true 全量回读。文件不是 requires=transaction：目标主题不是恰好 5 节点 / 4 章节时断言判假而前面的 UPDATE 已提交，预检据此判 BLOCKED_PREREQ，禁止执行。重跑只刷新 update_time | 低：按主键/topic_id 改 1 个主题、5 个节点、5 个模板、4 个章节，另插至多 5 行 theme_state_key；瞬时完成 |
| 3 | `20261201_whole_yuan_prices` | 整元票价（owner 11-30）：范围内官方自玩主题（id 9913000–9914999、9915101，未删除、self_play=1）单人价 29.90 → 29.00；其单主题 SEAT2/SEAT4 多人票按 SeatTicketPricing 整元规则重算（¥29 → 49.00 / 89.00），只改价格确实变化的行，revision + 1。不删行、不改上架状态 | 静态幂等：只改 self_play_price = 29.90 的行与 cash_price 不等于新价的行；重跑零变化。文件头 scalar-true 前置断言表/列存在，末尾三条回读断言（无小数在售多人票、无 29.90、无高于原价的多人票） | 低：cms_topic 按主键范围改少量行；marketing_product 按商品编码改少量行（UPDATE JOIN 派生表，行锁只覆盖被写行） |

### 1.2 演练状态契约与执行后只读回读

expectedAtBaseline 只指仓库重建的合成库，不是生产当前状态；DATA_PREVIEW 不证明数据已完成。

| step | migrationId | 合成基线 | 首次执行后 | 重入策略 | SELECT-only 回读 |
|---|---|---|---|---|---|
| 1 | `20261126_club_post_hide_lane` | NEEDED | APPLIED | EXECUTE | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'club_post' AND column_name = 'hide_lane' AND column_type = 'varchar(16)' AND is_nullable = 'YES'; -- 期望 1` |
| 2 | `20261127_prefab_life_worldclass` | NEEDED | APPLIED | EXECUTE | `SELECT COUNT(*) FROM cms_topic t WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND t.name = '预制人生 · 完整觉醒版' AND JSON_EXTRACT(t.journey_rules_json, '$.checkEnabled') = TRUE; -- 期望 1`<br>`SELECT COUNT(*) FROM theme_state_key s JOIN cms_topic t ON t.id = s.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND s.state_key IN ('counter.energy', 'counter.instability', 'tag.ending_standard', 'tag.ending_together', 'tag.ending_escape'); -- 期望 5`<br>`SELECT COUNT(*) FROM cms_topic_node n JOIN cms_topic t ON t.id = n.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND n.business_time = '00:00-24:00'; -- 期望 5` |
| 3 | `20261201_whole_yuan_prices` | NEEDED | APPLIED | EXECUTE | `SELECT COUNT(*) FROM cms_topic t WHERE t.self_play_price = 29.90 AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND (t.del_flag IS NULL OR t.del_flag <> 2) AND t.self_play = 1; -- 期望 0`<br>`SELECT COUNT(*) FROM marketing_product p JOIN marketing_product_item i ON i.product_id = p.id JOIN cms_topic t ON t.id = i.topic_id WHERE p.product_code = CONCAT('SEAT', p.seat_count, '-T', t.id) AND p.status = 1 AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND p.cash_price <> FLOOR(p.cash_price); -- 期望 0` |
<!-- END GENERATED RELEASE INVENTORY -->
