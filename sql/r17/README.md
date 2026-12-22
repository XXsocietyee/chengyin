# r17 SQL 汇总(执行顺序)

integ/r17 汇总。**全部未执行**,本仓不连任何库。上线走 chengyin-db-migrate 的只读预检 + 业主确认,一份一份来,不要整目录批跑。

- 本目录里的 `NN_draft_*.sql` 是各车道草稿的**逐字副本**,只为按顺序审阅。规范源仍是原路径(单测 / 生成器读原路径),改动只改原文件,再重新复制。
- 迁移(`migration_*.sql`)不能放子目录(`ci/migration-layout-check.sh` 拦,发布清单只扫 `chengyinhub-admin/sql` 一层),所以 01–03 只在这里列出,不复制。
- 核对副本未漂移:`for f in sql/r17/*.sql; do n=${f#sql/r17/??_}; cmp -s "$f" "$(git ls-files "*/$n" "$n" | grep -v '^sql/r17/' | head -1)" || echo "漂移: $f"; done`

**内容草稿的真实执行顺序(r17-L34 集成 QA 更正):09 → 10 → 08 → 11 → 12 → 13 → 14 → 15。** 序号沿用(副本文件名不改),但 08 要等 09、10 执行完再执行:L01 草稿文件头写明「先执行 L02 两份」,并带闸门。若业主不采用 L02,08 一行都不会改,12(L19)里依赖 L01 的选项题行也随之不改 —— 那时需要 L01 重新生成不带闸门的版本。路线走查夹具 `ci/route-playthrough/build-fixture.js` 按这个顺序重放 08–13。

| 序 | 文件(规范源) | 车道 | 类型 | 内容 | 前提 / 注意 |
|---|---|---|---|---|---|
| 01 | `chengyinhub-admin/sql/migration_20261222_l28_ums_member_phone_index.sql` | L28 | 迁移(索引) | `ums_member` 手机号查询索引(压测热点) | 大表加索引,低峰执行;`ci/migration-dependencies.json` 已登记 |
| 02 | `chengyinhub-admin/sql/migration_20261222_l28_play_attempt_member_index.sql` | L28 | 迁移(索引) | 作答记录按会员查询索引 | 同上 |
| 03 | `chengyinhub-admin/sql/migration_20261222_play_stuck_monitor_job.sql` | L04 | 迁移(Quartz 任务) | 「卡住」巡检任务,每 10 分钟 | 随 jar 部署前执行;生产告警 webhook 是否已配需业主读回(未配只写日志) |
| 04 | `sql/draft_20261222_r17_l12_finish_grace_guard.sql` | L12 | sys_config | D8 活动结束宽限(默认 120 分钟)、D10 到站守卫 `off → shadow`(只在当前仍为 off 时改)、第二条 8 折参数 | D10:只 shadow,不改半径、不封号;附只读分析 SQL |
| 05 | `sql/draft_20261222_support_feedback_admin_menu.sql` | L16 | sys_menu | 后台「客服工单」「完局反馈」菜单与按钮权限 | 未授予任何角色,业主在后台分配 |
| 06 | `sql/draft_20261222_daily_question_pool_sample.sql` | L16 | sys_config | 每日城谜题库**格式样例**(三道「示例」占位题) | **内容组必须整份替换成真题后再执行**,否则不要执行 |
| 07 | `chengyinhub-admin/sql/draft_20261222_play_stuck_monitor_indexes.sql` | L04 | 索引(可选) | 卡住巡检查询用索引 | 先在生产只读跑文件里的 EXPLAIN / COUNT,超过约 10 万行才建 |
| 08 | `sql/draft_r17_content_align.sql` | L01 | 内容 | 选项问答提示 / 揭晓 / 判错回复对齐(#1) | 生成文件(`scripts/content/r17_content_align.py`),勿手改;按整列 MD5 守卫,必须在 12 之前。**必须在 09、10 之后执行**:文件自带 `@r17_l02_applied = 2` 闸门,L02 两份没执行时每条 UPDATE 都不生效(静默 0 行) |
| 09 | `sql/draft_20261222_r17_l02_stopgames_reviewed.sql` | L02 | 内容 | 14 站玩法换装(审过 12-07 草稿后的可上版本) | 取代 `draft_20261207_stopgames_content.sql`(12-07 那份不要再执行) |
| 10 | `sql/draft_20261222_r17_l02_weak5_onsite.sql` | L02 | 内容 | 最弱 5 条路线谜题 / 提示 / 揭晓重做(#14、D3) | **必须在 08 之前**(见 08);必须在 12 之前 |
| 11 | `sql/draft_r17_L18_hangman_pool.sql` | L18 | 内容 | 七封信 2 号站逐字猜词字符池 / 判错回复 | 只在 09 已执行(hangman 已启用且答案未变)时生效,否则什么都不改 |
| 12 | `sql/draft_r17_l19_content.sql` | L19 | 内容 | 非选项题旧提示、罗盘方位、史实与指向错误、答案来源标签 | 文件头写明:**08 → 09/10 → 本文件**;生成文件(`scripts/content/r17_l19_content.py`) |
| 13 | `sql/draft_20261222_r17_mystery_meta_finale.sql` | L11 | 内容 | 5 条悬疑线终局站加一道汇总 meta 谜题(#12) | 文件头标「只读审阅,勿直接上生产」:业主审过答案取字后再执行;带幂等守卫,文末有回滚段 |
| 14 | `sql/draft_20261222_r17_l10_corridor_beats.sql` | L10 | 内容 | 定位触发沿途语音 `journey_story_json.corridorBeats`(#11,3 条线) | **台词待业主审**(`docs/delivery/r17/L10-corridor-beats-draft.json`;L29 另写的 87 条在 `docs/delivery/r17/L29-*`,未出 SQL);只在主题还没有 corridorBeats 时写 |
| 15 | `sql/draft_r17_L31_route_pacing.sql` | L31 | 数据列 | 官方 20 条路线对外时长 / 里程按坐标复算对齐 | 只改 `cms_topic` 两列,不改文案(D5);口径 `docs/contracts/route-pacing.v1.json` |

另:`sql/migration_20261222_review1221_route_data.sql` 属 r16-z25 基线(review-1221),不在 r17 范围,按基线自己的上线单处理。PR #459(卖票第一批)若有 SQL 随 #459 自己的上线单。

所有草稿都不改任何路线的剧情 / 旁白 / 故事正文(D5);内容类只动谜题 / 提示 / 揭晓 / 判错回复与配置。
