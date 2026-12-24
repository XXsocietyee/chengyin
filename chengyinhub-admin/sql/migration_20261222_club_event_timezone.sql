-- 俱乐部活动可保存自己的时区(IANA 名,如 America/Los_Angeles)。
--
-- 做什么(只加一列;不建表,不改不删既有数据,不给旧行猜时区):
--   cms_activity 加 timezone VARCHAR(64) NULL。NULL = 未声明(旧行、国内俱乐部、不传 timezone 的旧客户端),
--   一切行为与加列前相同。start_date / end_date 仍按中国时间(GMT+8)存同一时刻,本列只说明「当地」是哪个时区。
--   系列场次的时区仍在既有 club_event_series.timezone;读取口径 = 本列,否则系列,否则 NULL。
--
-- 前置:cms_activity 来自 sql/base_schema_20260818.sql。
-- 落库顺序:**本迁移先于新 jar 执行**。新 jar 的日历 / 订阅 / 回复 / 签到读这一列;
--   旧 jar 的 SELECT/INSERT 都是显式列名,不读写新列,所以先加列对旧 jar 无影响。
-- 幂等:先查 information_schema,已存在即跳过。可重复执行。
--
-- 回滚(先回退到不读本列的 jar):
--   ALTER TABLE cms_activity DROP COLUMN timezone;

SET @cms_activity_timezone_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND column_name = 'timezone'
);
SET @cms_activity_timezone_sql = IF(
  @cms_activity_timezone_exists = 0,
  'ALTER TABLE cms_activity ADD COLUMN timezone VARCHAR(64) NULL DEFAULT NULL COMMENT ''活动当地时区(IANA);NULL=未声明,按中国时间显示'''
  ,
  'SELECT 1'
);
PREPARE cms_activity_timezone_stmt FROM @cms_activity_timezone_sql;
EXECUTE cms_activity_timezone_stmt;
DEALLOCATE PREPARE cms_activity_timezone_stmt;
