-- 订单保存下单时活动 / 路线的当地时区(IANA 名,如 America/Los_Angeles)。
--
-- 做什么(只加一列;不建表,不改不删既有数据,不给旧行猜时区,不设默认值):
--   cms_registration 加 timezone VARCHAR(64) NULL,类型与 cms_activity.timezone 相同。
--   NULL = 未声明(旧行、国内活动 / 路线、下单时没有时区),一切行为与加列前相同。
--   下单时从活动(活动列,否则系列)或已发布路线复制一次,之后路线再发布也不改这一列。
--   所有时间列仍按中国时间(GMT+8)存同一时刻;金额、结算、退款截止、售卖期、提醒与定时任务的计算都不读本列。
--
-- 前置:cms_registration 来自 sql/base_schema_20260818.sql。
-- 落库顺序:**本迁移先于新 jar 执行**。新 jar 的订单列表 / 详情读这一列;
--   旧 jar 的 SELECT/INSERT 都是显式列名,不读写新列,所以先加列对旧 jar 无影响。
-- 幂等:先查 information_schema,已存在即跳过。可重复执行。
--
-- 回滚(先回退到不读本列的 jar):
--   ALTER TABLE cms_registration DROP COLUMN timezone;

SET @cms_registration_timezone_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'cms_registration' AND column_name = 'timezone'
);
SET @cms_registration_timezone_sql = IF(
  @cms_registration_timezone_exists = 0,
  'ALTER TABLE cms_registration ADD COLUMN timezone VARCHAR(64) NULL COMMENT ''下单时活动/路线的当地时区(IANA);NULL=未声明,按中国时间显示'''
  ,
  'SELECT 1'
);
PREPARE cms_registration_timezone_stmt FROM @cms_registration_timezone_sql;
EXECUTE cms_registration_timezone_stmt;
DEALLOCATE PREPARE cms_registration_timezone_stmt;
