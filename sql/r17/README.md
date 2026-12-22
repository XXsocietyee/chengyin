# r17 SQL(唯一执行顺序)

**除 C(圣诞拍照题标题,2026-12-22 已在线上执行)外全部未执行**,本仓不连任何库。上线走 chengyin-db-migrate 的只读预检 + 业主确认,一份一份来,不要整目录批跑。
本目录只有这份顺序,没有 SQL 副本;下面的路径就是规范源。

## 1. 上新 jar 之前

| 序 | 文件 | 车道 | 内容 | 注意 |
|---|---|---|---|---|
| 1 | `chengyinhub-admin/sql/migration_20261222_l28_ums_member_phone_index.sql` | L28 | `ums_member` 手机号索引 | 低峰执行;要排在 7e 前面 |
| 2 | `chengyinhub-admin/sql/migration_20261222_l28_play_attempt_member_index.sql` | L28 | `play_attempt_log` 按会员查询索引 | 低峰执行 |
| 3 | `chengyinhub-admin/sql/migration_20261222_play_stuck_monitor_indexes.sql` | L04 | 卡住巡检用的三条索引 | 低峰执行;第 8 步的前置断言会查它们 |
| 3a | `chengyinhub-admin/sql/migration_20261222_follow_peer_index.sql` | master 关注列表 | `ums_member_follow` 加索引 `idx_follow_peer`(被关注者 + 关注者),粉丝列表不再每次走完整条索引 | 低峰执行;先跑下面的只读预检。新 jar 没有它也能用,只是关注越多越慢。回滚写在文件头 |
| 4 | `sql/draft_20261222_r17_l12_finish_grace_guard.sql` | L12 | 活动结束宽限 120 分钟、到站守卫 `off → shadow`、第二条路线折扣 **0(关闭)** | 折扣等 iOS 新版发布后由业主在后台调高 |
| 5 | `sql/draft_20261222_support_feedback_admin_menu.sql` | L16 | 后台「客服工单」「完局反馈」菜单与按钮权限 | 不授予任何角色,业主在后台分配 |
| 6 | `sql/draft_r17_L31_route_pacing.sql` | L31 | 官方路线对外时长 / 里程(`cms_topic` 两列) | 与其它文件无先后关系 |
| 7 | `sql/draft_20261222_r17_l24_gift_buy_entry_flag.sql` | L24 | **可选**:购买层送礼入口开关,种入 `false` | 不跑 = 关闭;跑了只是让业主能在后台改 |
| 7a | `chengyinhub-admin/sql/migration_20261219_apple_token.sql` | L30 | 建表 `ums_member_apple_token`(加密保存 Apple 登录令牌,注销后撤销);登记 `apple.login.nonce.mode` = `shadow` | 旧 jar 不读这张表。这份原来漏列,2026-12-22 补上 |
| 7b | `chengyinhub-admin/sql/migration_20261222_account_media_erasure.sql` | #465 | 建表 `account_media_erasure`(待删照片文件的队列);登记开关 `account.media.erasure.enabled` = `false` | **必须先于新 jar**:没有这张表时注销照常完成,但照片地址不排队,之后再也找不到这些文件。开关由业主另行决定,打开后删掉的文件不能恢复 |
| 7c | `chengyinhub-admin/sql/migration_20261219_support_tickets.sql` | master #438 | 登记开关 `feature.flag.supportTickets` = `false`(App「我的工单」只读列表与详情),只有一行配置,无表结构改动 | 与新 jar 无先后关系:没有这一行也按关闭处理;跑了只是让业主能在后台打开。重跑不会改掉业主已调的值。回滚:`DELETE FROM sys_config WHERE config_key = 'feature.flag.supportTickets';`,以后要重新执行,还要先删 `cy_migration_history` 里 `20261219_support_tickets` 那一行 |
| **7d** | `chengyinhub-admin/sql/migration_20261222_apple_pass.sql` | master #505 | **必须先于新 jar。** 通行证支持 Apple 内购:三张新表,`platform_pass_order` 加 7 列、1 个唯一索引、换两条约束 | 不跑就上新 jar:通行证订单查询全部报错,**每一次账号注销也会失败**。先跑下面的只读预检;低峰执行,换约束时订单表会短暂不能写。旧 jar 在新结构上照常工作。售卖开关 `PLATFORM_PASS_APPLE_ENABLED` 默认关 |
| 7e | `chengyinhub-admin/sql/migration_20261222_account_link.sql` | master #455 | 账号合并审计表 `account_link_audit`;手机号索引(第 1 步已建则跳过) | **第 1 步先跑**:那份写明了在线建索引,建不成会直接报错,这份没写。旧 jar 不读这张表;新 jar 注销账号时会读(查有没有并入的账号),没有表按「没合并过」处理,注销照常完成。回滚:先关开关,表保留、禁止删;文件头写的「删手机号索引」**不要做**,它就是第 1 步那条 |
| 7f | `chengyinhub-admin/sql/migration_20261222_member_login_password.sql` | master #515 | 建表 `member_login_password`(手机号 + 自设密码登录的哈希) | 排在新 jar 之前;**打开登录开关前必须已跑**。没有这张表时注销照常完成(清理会跳过不存在的表),密码登录不能用。有表时,新 jar 注销账号会删掉本人那一行,与开关无关。只建新表,旧 jar 不读也不删。登录开关 `chengyin.password-sign-in.enabled` 默认 `false`,由业主另行决定。回滚:先关开关,表保留;开关打开过又退回旧 jar 的,见下面「7f 的回滚」 |
| 7d-2 | `chengyinhub-admin/sql/migration_20261222_apple_pass_notification_shape.sql` | master #518 | 紧跟 7d:库里若有同名旧版 `platform_pass_apple_notification`,改名保留后按新结构重建 | 有没有旧表都直接跑:没有旧表时什么都不改。有旧表时 7d 自己不会报错,但 Apple 的消息写不进去,跑完这份才行;旧行原样留在 `platform_pass_apple_notification_r6a`。不需要回滚 |
| **7g** | `chengyinhub-admin/sql/migration_20261222_member_age_band.sql` | master #518 | **必须先于新 jar。** `ums_member` 加两列可空的 `age_band`、`adult_from` | 不跑就上新 jar:报名下单、付款、通行证下单、入会、发布主题、发起私聊、商家认领**全部报「系统繁忙」**(在写入之前就失败,不留半条数据);登录、注册、浏览不受影响。补跑后立刻恢复,不用重启。秒级完成,不锁写。存量账号保持 NULL,按成年处理。旧 jar 在新列上照常工作,退回旧 jar 时列留着;文件头的回滚(删列)只能在旧 jar 跑起来之后做 |
| 7h | `chengyinhub-admin/sql/migration_20261219_platform_diagnostics.sql` | master #518 | 建表 `app_diagnostic_report`;登记开关 `feature.flag.appDiagnostics` = `false` | **先于新 jar**:玩家功能不受影响,但每晚的「数据留存清理」任务不看开关,没有这张表就记失败并告警(它是最后一步,前面的清理照常完成)。所以新 jar 在跑时,关着开关也不要删表。回滚后要重新执行,还要先删 `cy_migration_history` 里 `20261219_platform_diagnostics` 那一行 |
| 7i | `chengyinhub-admin/sql/migration_20261222_read_path_indexes.sql`、`chengyinhub-admin/sql/migration_20261222_k1_club_directory_roster_indexes.sql` | master #518 | 高频读路径 10 条、俱乐部目录与名单 2 条索引 | 只加索引,低峰执行,与新 jar 无先后关系。`idx_ums_member_phone` 与第 1 步同名,已建则跳过,**回滚时不要删它**。与第 1、2、3、3a 步没有重复;`idx_club_member_roster` 包住了原有的 `idx_club`,文件有意保留后者。第二份不能重复执行:索引已在时会被自己的断言拦下;回滚后重跑要先删对应的台账行 |
| **7j** | `chengyinhub-admin/sql/migration_content_i18n_preset_tables_20261222.sql` | master #518 | 8 张内容表补可空列 `i18n` | **必须先于新 jar。** `cms_topic` 没有这一列时,用拼音或英文搜主题会报「系统繁忙」(中文搜索正常,英文界面降级为中文)。**跳过旧的 `migration_content_i18n_20261209.sql`**(表名写错,会报错停下)。退回旧 jar 时列留着;文件头说「jar 先发也安全」、回滚文件说「先回滚 jar 与否都可以」,都没算上拼音搜索,新 jar 在跑时不要删列 |
| 7k | `chengyinhub-admin/sql/migration_20261219_club_loop_rsvp.sql`、`chengyinhub-admin/sql/migration_20261219_club_loop_calendar.sql`、`chengyinhub-admin/sql/migration_20261219_club_loop_checkin.sql` | master #426 / #428 | 俱乐部聚会:活动回复与照片墙、日历订阅、到场签到。建 4 张新表;`club_lead_checkin`、`club_lead_state` 各加 2 个可空列;5 条索引;`growth_badge` 加 7 行**停用**的勋章 | 排在新 jar 之前,低峰执行。没跑也不影响现有功能(三个开关都关着时):注销、每晚的数据留存任务、俱乐部页面、领队集合签到、全团结算、商家费用都正常,新接口一律回「暂未开放」。**打开 `clubRsvp`、`clubCalendarFeed`、`clubMeetupCheckin` 任何一个之前必须已跑**,否则对应接口全部报「系统繁忙」;补跑后立刻恢复,不用重启。三份的先后不影响结果。只加索引和可空列,不锁写,与前面各步的索引没有重复。旧 jar 在新结构上照常工作,退回旧 jar 时结构留着。回滚:先关三个开关,再按文件头执行;以后要重跑,还要删 `cy_migration_history` 里 `20261219_club_loop_rsvp`、`20261219_club_loop_calendar`、`20261219_club_loop_checkin` 三行。开关打开过又退回旧 jar 的:旧 jar 注销账号不清这几张表,也不会到期清掉来宾联系方式,尽快回到新 jar;期间注销的账号用 `chengyinhub-admin/sql/_deploy_deregister_footprint_cleanup_20261222.sql` 补清 |
| 7l | `chengyinhub-admin/sql/migration_20261219_usage_records.sql` | master #466 / #470 | 登记开关 `feature.flag.usageRecords` = `false`(App 设置里的「同意记录」只读列表) | 只有一行配置,无表结构改动,与新 jar 无先后关系:没有这一行也按关闭处理;跑了只是让业主能在后台打开。重跑不会多出一行,也不会改掉业主已调的值。回滚:`DELETE FROM sys_config WHERE config_key = 'feature.flag.usageRecords';`,以后要重新执行,还要先删 `cy_migration_history` 里 `20261219_usage_records` 那一行 |
| **7m** | `chengyinhub-admin/sql/migration_20261222_analytics_opt_out.sql` | master #469 | 建表 `member_analytics_preference`(会员「使用数据」开关,一人一行) | **必须先于新 jar。** 没有这张表时,行为事件接口照常回成功(收几条就回几条),但小程序和 App 都**一条不落库**,活动浏览记录也不记,漏斗、卡点和完成率报表从那一刻起缺数且不报错;补跑后立刻恢复,不用重启,但丢掉的事件补不回来。「使用数据」开关读写报「请稍后重试」;「每日推荐打分」任务(默认暂停)启用着的话会失败。不受影响:注销照常完成,活动详情和推荐列表正常。有表之后,没选过的会员:小程序和旧会话照常落库,iPhone App 会话**不落库**,本人同意后才开始(这是设计,上线后 iPhone 的数会变少)。只建一张空表,不改既有表;重跑不会改掉会员已做的选择。旧 jar 不读这张表:退回旧 jar 时表留着,但期间关掉开关的会员也会被照常记录。真要删表,先回退 jar:`DROP TABLE IF EXISTS member_analytics_preference;`(已记录的选择随表删除),以后要重新执行,还要先删 `cy_migration_history` 里 `20261222_analytics_opt_out` 那一行 |

第 3a 步的只读预检(看行数和现有索引;应能看到 `uk_member_follow_pair`,没有的话先停下核对,「我关注的」列表靠它):

```sql
SELECT COUNT(*) AS follow_rows FROM ums_member_follow;
SELECT index_name, non_unique, is_visible, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
FROM information_schema.STATISTICS
WHERE table_schema = DATABASE() AND table_name = 'ums_member_follow'
GROUP BY index_name, non_unique, is_visible;
```

第 7d 步的只读预检:

```sql
-- 应为 5;少于 5 说明通行证的两份前置(20261110_platform_pass、20261113_platform_pass_hardening)没跑全,先补,不要跑 7d
SELECT COUNT(*) AS pass_tables FROM information_schema.TABLES WHERE table_schema = DATABASE()
  AND table_name IN ('platform_pass_plan', 'platform_pass_order', 'platform_pass_membership', 'platform_pass_claim', 'platform_pass_member_lock');
-- 应为 16
SELECT COUNT(*) AS hardening_columns FROM information_schema.COLUMNS WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order'
  AND column_name IN ('xpay_product_id', 'xpay_offer_id', 'delivery_status', 'delivery_attempts', 'delivery_next_time', 'coverage_snapshot',
    'refund_terms_ref', 'refund_amount_fen', 'refund_source', 'review_status', 'review_apply_reason', 'review_usage_facts', 'review_handler',
    'review_decision', 'review_time', 'review_channel_receipt');
-- 决定停写多久:测试库 1 万行整份 0.4 秒,30 万行整份约 6 秒(其中两次各约 3.5 秒不能写,能读)
SELECT COUNT(*) AS pass_orders FROM platform_pass_order;
```

前置没跑就跑 7d,会建好三张新表后报错停下,台账留 `UNKNOWN`,要人工核对那一行才能重跑。

**7d 的回滚:** 退回旧 jar 时结构留着不动就行。只有旧 jar 在跑、而且下面第一句是 0 时,才可以拆(有 Apple 订单后禁止拆,那是付款凭据):

```sql
SELECT COUNT(*) AS must_be_zero FROM platform_pass_order WHERE channel = 'APPLE';
ALTER TABLE platform_pass_order
  DROP CHECK ck_platform_pass_order_price, DROP CHECK ck_platform_pass_order_channel,
  ADD CONSTRAINT ck_platform_pass_order_channel CHECK (channel IN ('JSAPI', 'XPAY')),
  ADD CONSTRAINT ck_platform_pass_order_price CHECK (price_fen > 0),
  DROP INDEX uk_platform_pass_order_apple_tx,
  DROP COLUMN apple_transaction_id, DROP COLUMN apple_product_id, DROP COLUMN apple_price_milliunits, DROP COLUMN apple_currency,
  DROP COLUMN apple_storefront, DROP COLUMN apple_environment, DROP COLUMN is_test;
DROP TABLE platform_pass_apple_account, platform_pass_apple_transaction, platform_pass_apple_notification;
DELETE FROM cy_migration_history WHERE migration_id = '20261222_apple_pass';
```

**7f 的回滚:** 登录开关从没打开过,表里就没有数据,关着开关换回旧 jar 即可。打开过的:旧 jar 注销账号时不会删密码哈希,再次上新 jar 并健康之后,先看行数再清掉已注销账号留下的行(新 jar 不会自己补清):

```sql
SELECT COUNT(*) AS leftover FROM member_login_password p LEFT JOIN ums_member m ON m.id = p.member_id WHERE m.id IS NULL OR m.del_flag = 2;
DELETE p FROM member_login_password p LEFT JOIN ums_member m ON m.id = p.member_id WHERE m.id IS NULL OR m.del_flag = 2;
```

业主以后决定删表的,要同时删 `cy_migration_history` 里 `20261222_member_login_password` 那一行;只删表的话,重跑会被台账拒绝,表建不回来。

现在的线上 jar 就能跑、与上面各步无先后关系的几份(L10 / L11 内容,业主 2026-12-22 批准;细节见第 5 节)。**C 已执行(2026-12-22,C-1 到 C-4 全过:预检 19 行都是 BEFORE,备份 19 行,8 条守卫都成立,回读 19 个都是新标题、标题以外没变),不要再跑;回滚文件和备份表 `bak_r17_c_photo_title` 留着。C-0 是给 A、B 用的,等它们要跑时再跑:**

| 序 | 文件 | 执行方式 | 内容 |
|---|---|---|---|
| C-1 | `sql/draft_20261222_r17_l10_l11_c_preflight.sql` | `--read-only` | 列出要改的 19 行(主题、站点、站名、模板、现在的标题)和 17 条路线的已发布配置,再做三条断言。断言失败就停 |
| C-2 | `sql/draft_20261222_r17_l10_l11_c_backup.sql` | **不带** `--transaction`(含建表) | 19 行备份到 C 自己的表 `bak_r17_c_photo_title`;已有的备份行不覆盖 |
| C-3 | `sql/draft_20261222_r17_l10_l11_c_photo_title.sql` | `--transaction` | 17 条圣诞颂歌最后一站的拍照题标题改成「最后一棵树」;9921621 改「愚园路 · 江苏路一带 · 自己找一棵树」,9921622 改「中山公园一带 · 自己找一棵树」 |
| C-4 | `sql/draft_20261222_r17_l10_l11_c_readback.sql` | `--read-only` | 断言 19 个都是新标题、标题以外与备份逐字节相同 |
| C-0 | `sql/draft_20261222_r17_l10_l11_0_backup.sql` | **不带** `--transaction`(含建表) | 备份 A / B 会动的 8 行到两张 `bak_r17_l10l11_*` 表。A、B 之前必须先跑;与 C 无关 |

## 2. 新 jar 上线并健康之后(POST_DEPLOY)

| 序 | 文件 | 车道 | 内容 | 注意 |
|---|---|---|---|---|
| 8 | `chengyinhub-admin/sql/migration_20261222_play_stuck_monitor_job.sql` | L04 | 卡住巡检定时任务,注册为**暂停** | **不能先于新 jar 跑**(原因见下)。启用由业主做(先确认告警 webhook) |
| 8a | `chengyinhub-admin/sql/migration_20261222_account_media_erasure_job_post_deploy.sql` | #465 | 照片文件删除任务,每小时一轮,注册即**启用**;开关为 `false` 时只在日志里报数,不删文件 | **不能先于新 jar 跑**(原因见下);先跑 7b。抢在 7b 之前跑会被文件自己的断言拦下,并在台账留下 `UNKNOWN`,之后要先人工核对这一行才能重跑 |
| 9 | `sql/draft_20261222_r17_l10_l11_a_finales.sql` | L11 | 五条悬疑线的终局 | `--transaction`;先跑 C-0。**不能先于新 jar 跑**:旧 jar 会让 9913901、9914101 的终局打不开。回滚到旧 jar 前先跑它的 rollback |
| 10 | `sql/draft_20261222_r17_l10_l11_b_walking_lines.sql` | L10 | 沿途台词 15 条 | `--transaction`;先跑 C-0。等小程序和 App 也上线,否则有两句会提前说 |

**8 和 8a 为什么必须等新 jar 健康之后:** 旧 jar 没有这两个 bean,调度器会校验 `sys_job` 的每一行,暂停的行也算。2026-12-22 在测试库上用线上版本源码构建的 jar 实测:

- 旧 jar **正在运行**时出现任意一行:全部定时任务停止;删掉那一行后几秒内自己恢复,不用重启。
- 旧 jar **启动**时存在任意一行(哪怕是暂停的):**应用起不来**,报「任务调用目标或参数无效」。

### 回滚到旧 jar

顺序不能换。1 和 2 都在新 jar 还在运行时做,做完再换 jar。

1. 删掉两行定时任务,同时删掉它们的台账记录(不删台账,下次再上新 jar 时 runner 会认为已执行过而跳过):

   ```sql
   DELETE FROM sys_job WHERE invoke_target IN ('playStuckMonitorTask.run()', 'accountMediaErasureTask.run()');
   DELETE FROM cy_migration_history WHERE migration_id IN ('20261222_play_stuck_monitor_job', '20261222_account_media_erasure_job_post_deploy');
   SELECT COUNT(*) AS must_be_zero FROM sys_job WHERE invoke_target IN ('playStuckMonitorTask.run()', 'accountMediaErasureTask.run()');
   ```

2. 跑过第 9 步的,先跑它的 rollback。
3. 换回旧 jar。

第 1 节的索引、表和配置都留着,旧 jar 不受影响。`account_media_erasure` 里还有等待中的行时不要删表:队列一删,剩下的照片文件就找不到了。再次上新 jar 并健康之后,重跑 8 和 8a。

### 收到「Apple 令牌撤销失败」告警时

账号注销后,系统每晚向 Apple 撤销登录令牌一次。连续 10 次不成功就告警,`ums_member_apple_token` 那一行变成 `FAILED`,不再自动重试;`apple_sub` 和加密令牌会留着,因为撤销还要用。处理:

1. 看 `last_revoke_error`,先把原因修好。`not_configured` 表示服务器上没有配置 Apple 密钥。
2. 把这一行改回等待重试,下一晚会再撤销;成功后 `apple_sub` 和令牌会自动清空:

   ```sql
   UPDATE ums_member_apple_token
   SET revoke_status = 'PENDING', revoke_attempts = 0, next_revoke_at = NULL, updated_at = NOW()
   WHERE id = <告警对应的行 id> AND revoke_status = 'FAILED';
   ```

   应改 1 行。告警里给的是会员 id,用 `SELECT id, revoke_status, last_revoke_error FROM ums_member_apple_token WHERE member_id = <会员 id>` 查行 id。

## 3. 业主开关(默认不跑,想打开时才跑)

| 文件 | 车道 | 打开后 |
|---|---|---|
| `sql/draft_20261222_r17_branch_choice_lint_on.sql` | L11 | 发布时拦「选什么都一样」的分支;打开前先把现有路线各预发布一次 |
| `sql/draft_20261222_author_clear_gate_switch.sql` | L16 | 首次发布前作者须自己通关;会拦住现在能发布的草稿。文件随 L16 合入 |

**账号关联开关 `chengyin.account-link.enabled`(jar 配置,默认 `false`)最后才开:** 第 1、7d、7e 步 → 新 jar 健康 → 业主决定后再开。7d 也是前提:确认合并时会改 `platform_pass_apple_account`,没有这张表合并会报错。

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

**存量注销账号的清理也不在本次发布里:** `chengyinhub-admin/sql/_deploy_deregister_footprint_cleanup_20261222.sql`(#465)。它会删除和清空已注销账号的旧数据,**不可回滚**,需要业主看过行数后**单独批准**,并先有可恢复的备份。文件默认 `@owner_approved = 0`,只输出行数;演练也只跑过这种只读方式(前后全库逐表校验一致)。要用时排在 7b 和新 jar 之后。

## 5. L10 / L11 内容(步骤 C-0 到 C-4、9、10)

文字逐字取自业主批准的审阅页(C 取自业主 2026-12-22 当天给的原文)。A、B 的守卫只认 12-19 恢复后、加上之后已执行补丁的内容(存 MD5,不存原文);任何一条不成立,整份回滚,报错里写明是哪一条。

**A、B 先跑只读回读** `sql/draft_20261222_r17_l10_l11_readback.sql`(`--read-only`),执行后再跑一次。执行前应为:

- A、B 共 8 行的 `state` 都是 `BEFORE`(出现 `OTHER` 就别跑);
- 9915101 的 `version_state` 是 `3/3 published NULL`;
- 圣诞颂歌·上海的顺序是 9920021 → 9920024 → 9920022 → 9920023。

**不点「发布」、不改版本号。** A、B 的七条路线都是线性路线,没有已发布的路线图;玩家打开某一站时直接读模板,台词直接读 `journey_story_json`。9915101 的旧草稿不能发布:A 在改它之前和之后都断言「已发布运行时配置是 NULL」,否则整份回滚。

| 文件 | 线上旧 jar + 旧客户端 | r17 jar + 旧客户端 | 三端都是 r17 |
|---|---|---|---|
| A 五条终局 | **不行**。9913901、9914101 开终局报「不支持的配置字段: slots」(旧 `AccusationTemplateSupport.BLOCK_FIELDS`)。另外三条能玩 | 能玩。旧客户端只交「谁」(`SUBMIT_QA`),照旧过关,看不到陈述槽 | 完整 |
| B 沿途台词 | 不报错,但旧 jar 剥掉 `phase` / `nodeId` / `dwellSec` / `once`,旧 `walking-sync.js` 也不看它们:`r17_n2` 一到站就说(本应停 60 秒),`r17_m6` 会在上一站附近提前说 | 同左(旧客户端不看) | 完整。App 需含 L10 的 `CorridorVoiceEngine`,目前只在 `integ/r17-app` |
| C 拍照题标题 | **可以** | 可以 | 可以 |

**C 的细节:**

- 只改 `cms_member_template.advanced_config_json` 里的 `$.photoCheck.title`,连 `update_by` / `update_time` 都不动。最后一站按线上站点顺序找(章序、站序、id),不写死 id。
- 原标题取自仓库里已执行过的 SQL,并与 2026-12-19 的线上回读逐站核对过(75 站全部一致)。每行只认自己的原标题或新标题,多一个空格也会停;一行不对,整份不改。
- runner 的事务模式不收 `SELECT`,所以 C-3 里的前后断言写成守卫(不成立就 1062 报错并整份回滚),`scalar-true` 断言在 C-1、C-2、C-4。
- 17 条路线都有已发布运行时配置(主题卡片等),这是正常的;里面若自带拍照题,玩家看到的就是那一份,改模板没用,所以 C-1 和 C-3 都会停。
- **玩家第一次打开某条路线的游玩页时,整条路线的站点配置会存进这一局。** 所以改之前打开过的局,到最后一站仍是旧标题;之后新开的局才是新标题。用线上版本源码构建的 jar 实测过,不用重启。
- 若之后导入英文译文(`photoCheck.title` 的英文没有过期检查),英文界面会继续显示旧地名,到时要一起改。

A 改之前已经开着的局:终局站已打开的,继续用旧内容走完;还没走到终局的,会看到新内容。两种都能通关。

**回滚**:各自的 `*_rollback.sql`(`--transaction`),从备份表原样恢复。C 回滚后要再执行,从 C-1 重新开始即可,备份还在。若之后有人又改过同一行,回滚会停下,不覆盖别人的改动。备份表确认不再需要后由业主决定删除时间。
