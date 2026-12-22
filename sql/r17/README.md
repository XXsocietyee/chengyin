# r17 SQL(唯一执行顺序)

**全部未执行**,本仓不连任何库。上线走 chengyin-db-migrate 的只读预检 + 业主确认,一份一份来,不要整目录批跑。
本目录只有这份顺序,没有 SQL 副本;下面的路径就是规范源。

## 1. 上新 jar 之前

| 序 | 文件 | 车道 | 内容 | 注意 |
|---|---|---|---|---|
| 1 | `chengyinhub-admin/sql/migration_20261222_l28_ums_member_phone_index.sql` | L28 | `ums_member` 手机号索引 | 低峰执行 |
| 2 | `chengyinhub-admin/sql/migration_20261222_l28_play_attempt_member_index.sql` | L28 | `play_attempt_log` 按会员查询索引 | 低峰执行 |
| 3 | `chengyinhub-admin/sql/migration_20261222_play_stuck_monitor_indexes.sql` | L04 | 卡住巡检用的三条索引 | 低峰执行;第 8 步的前置断言会查它们 |
| 4 | `sql/draft_20261222_r17_l12_finish_grace_guard.sql` | L12 | 活动结束宽限 120 分钟、到站守卫 `off → shadow`、第二条路线折扣 **0(关闭)** | 折扣等 iOS 新版发布后由业主在后台调高 |
| 5 | `sql/draft_20261222_support_feedback_admin_menu.sql` | L16 | 后台「客服工单」「完局反馈」菜单与按钮权限 | 不授予任何角色,业主在后台分配 |
| 6 | `sql/draft_r17_L31_route_pacing.sql` | L31 | 官方路线对外时长 / 里程(`cms_topic` 两列) | 与其它文件无先后关系 |
| 7 | `sql/draft_20261222_r17_l24_gift_buy_entry_flag.sql` | L24 | **可选**:购买层送礼入口开关,种入 `false` | 不跑 = 关闭;跑了只是让业主能在后台改 |

## 2. 新 jar 上线并健康之后(POST_DEPLOY)

| 序 | 文件 | 车道 | 内容 | 注意 |
|---|---|---|---|---|
| 8 | `chengyinhub-admin/sql/migration_20261222_play_stuck_monitor_job.sql` | L04 | 卡住巡检定时任务,注册为**暂停** | **不能先于新 jar 跑**:旧 jar 没有这个 bean,会停掉全部定时任务。启用由业主做(先确认告警 webhook)。回滚到旧 jar 前先删这一行 |

## 3. 业主开关(默认不跑,想打开时才跑)

| 文件 | 车道 | 打开后 |
|---|---|---|
| `sql/draft_20261222_r17_branch_choice_lint_on.sql` | L11 | 发布时拦「选什么都一样」的分支;打开前先把现有路线各预发布一次 |
| `sql/draft_20261222_author_clear_gate_switch.sql` | L16 | 首次发布前作者须自己通关;会拦住现在能发布的草稿。文件随 L16 合入 |

## 4. 不要执行

**这七份按 12-04 的路线内容写,线上内容 12-19 已被业主整体替换。** 守卫保证它们在恢复后的内容上 0 行生效;不要放宽守卫硬跑,要用就按线上现行内容重写。

| 文件 | 车道 |
|---|---|
| `sql/draft_20261222_r17_l02_stopgames_reviewed.sql` | L02 |
| `sql/draft_20261222_r17_l02_weak5_onsite.sql` | L02 |
| `sql/draft_r17_content_align.sql` | L01 |
| `sql/draft_r17_l19_content.sql` | L19 |
| `sql/draft_20261222_r17_mystery_meta_finale.sql` | L11 |
| `sql/draft_r17_L18_hangman_pool.sql` | L18 |
| `sql/draft_20261222_r17_l10_corridor_beats.sql` | L10 |

它们之间的顺序(只在 12-04 内容的测试库里有意义):L02 stopgames → L02 weak5 → L01 → L19 → L11;L18 的改动已并入 L02。

另外两份也不要执行:
- `sql/draft_20261222_daily_question_pool_sample.sql`(L16):每日城谜题库的格式样例,三道都是占位题,换成真题之前不要跑。
- `sql/draft_20261207_stopgames_content.sql`:已被 L02 那份取代。

不在 r17 范围、按各自上线单处理:`migration_20261222_review1221_route_data.sql`、`draft_20261220_match_fail_reply_count_neutral.sql`、`draft_20261222_kits_photo_allowskip_estimate_tolerance.sql`(r16-z25 基线)。
