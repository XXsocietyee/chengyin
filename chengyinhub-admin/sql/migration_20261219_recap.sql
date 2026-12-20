-- ================= migration_20261219_recap.sql =================
-- 回顾 · 故事(bet ④,cloud 1218 be-passport 车道):本局回顾、本周城市日记、年度报告。合同见 docs/api/recap.md。
--
-- 做什么:
--   ① 新表 recap_snapshot:定时任务把各来源算好的聚合落成快照,读接口只读快照(缺了按需补算一次)
--   ② 新表 recap_member_setting:记录玩家「删除我的位置记录」的时刻,之后补算不再写回旧时段的足迹
--   ③ 功能开关 feature.flag.recapStories,默认 false(关)
--   ④ 定时任务 recapSnapshotTask.run(),注册即暂停(status='1')
-- 不改任何存量表。足迹分享同意写既有 consent_record(scene = recap_footprint_share)。
--
-- 为什么要新表:MonthlyRecapService 是按月分页列明细、每次现查,年报 / 周报要跨 6 个来源聚合
--   (路线局、路线推进、漫游里程、迷雾格、邮票、俱乐部),每次打开都现算太贵,且故事页要求同一份数字
--   在分享前后不变。没有现成的「按会员 + 时段」存聚合的表。
-- recap_member_setting 的理由:删除位置记录是一个持久的个人选择(补算任务要读它),consent_record 只记同意
--   / 撤回事件,不适合承载「在此之前的足迹已清除」这个水位。
--
-- 隐私:快照里没有任何原始坐标或轨迹。trace_json 只存站点序列(节点 id / 名称 / 到达时刻)与站间直线
--   里程,删除位置记录时整列置空。图片由客户端渲染,这里只存分享卡元数据。
-- 时间:*_utc 列都是 UTC。
--
-- 【注释与字面量禁 ASCII 分号】沿用 migration_p6_roam_stamp.sql 的约定。
--
-- 可重复执行:建表 IF NOT EXISTS,开关与任务 WHERE NOT EXISTS。
-- 回滚(功能从未开过时):
--   DELETE FROM sys_job WHERE invoke_target = 'recapSnapshotTask.run()'
--   DELETE FROM sys_config WHERE config_key = 'feature.flag.recapStories'
--   DROP TABLE recap_member_setting, recap_snapshot
--   开过之后不要 DROP:置开关为 false 即可停用。快照可随时整表清空,任务会重算(删除水位必须保留)。
-- 顺序:先落本文件,再发包含 RecapService 的 jar。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认。
--
-- 落库前只读预检:
--   SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'recap%'
--   SELECT config_key, config_value FROM sys_config WHERE config_key = 'feature.flag.recapStories'

CREATE TABLE IF NOT EXISTS recap_snapshot (
  id                BIGINT      NOT NULL AUTO_INCREMENT,
  member_id         BIGINT      NOT NULL,
  kind              VARCHAR(8)  NOT NULL COMMENT 'GAME 本局 / WEEK 本周 / YEAR 年度',
  period_key        VARCHAR(40) NOT NULL COMMENT 'route:<局id> / 2026-W51 / 2026',
  source_id         BIGINT      NULL COMMENT 'GAME:topic_route_session.id',
  time_zone         VARCHAR(40) NOT NULL COMMENT '切周 / 切年用的 IANA 时区',
  period_start_utc  DATETIME    NOT NULL,
  period_end_utc    DATETIME    NOT NULL COMMENT '不含',
  schema_version    INT         NOT NULL DEFAULT 1,
  payload_json      JSON        NOT NULL COMMENT '非位置聚合:次数、时长、印章、人设、分享卡元数据',
  trace_json        JSON        NULL COMMENT '位置派生:站点序列与站间直线里程,删除位置记录时置空',
  photo_choice_json JSON        NULL COMMENT 'WEEK:本人选给日记的照片 roam_stamp.id 列表',
  computed_at_utc   DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_recap_member_period (member_id, kind, period_key),
  KEY idx_recap_member_kind (member_id, kind, period_end_utc),
  KEY idx_recap_kind_period (kind, period_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='回顾快照(本局 / 本周 / 年度)';

CREATE TABLE IF NOT EXISTS recap_member_setting (
  member_id              BIGINT   NOT NULL,
  location_purged_at_utc DATETIME NULL COMMENT '玩家删除位置记录的时刻,此前时段的足迹不再生成',
  update_time            DATETIME NOT NULL,
  PRIMARY KEY (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='回顾的个人设置(位置记录删除水位)';

INSERT INTO sys_config (config_name, config_key, config_value, config_type, create_by, create_time, remark)
SELECT '功能开关-回顾故事', 'feature.flag.recapStories', 'false', 'N', 'admin', NOW(),
       '本局回顾 / 本周城市日记 / 年度报告 /api/recap 下全部接口,默认关'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'feature.flag.recapStories');

INSERT INTO sys_job
    (job_name,job_group,invoke_target,cron_expression,misfire_policy,concurrent,status,create_by,create_time,remark)
SELECT '回顾快照计算','DEFAULT','recapSnapshotTask.run()',
       '0 17 * * * ?','3','1','1','system',NOW(),
       '默认暂停。触发时机:开 feature.flag.recapStories 时同步启用。负责人:be-passport 车道。到期日:2027-01-31 前随年报上线启用'
FROM DUAL WHERE NOT EXISTS (
    SELECT 1 FROM sys_job WHERE invoke_target = 'recapSnapshotTask.run()'
);

-- 回读断言:两张表、快照唯一键、开关与任务各一行。
-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
     AND table_name IN ('recap_snapshot','recap_member_setting')) = 2
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE()
     AND table_name = 'recap_snapshot' AND index_name = 'uk_recap_member_period' AND non_unique = 0) = 3
  AND (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.recapStories') = 1
  AND (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'recapSnapshotTask.run()') = 1
) AS migration_assertion;
