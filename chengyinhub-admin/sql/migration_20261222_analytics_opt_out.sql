-- 2026-12-22 隐私：会员「使用数据」开关（关掉后服务端在写库前丢弃该会员的行为事件）。
-- 只新增一张表，不改既有表；没有行 = 本人没选过，按会话登录渠道取缺省值：
--   iPhone App 会话 privacy.analytics.default-enabled-app（缺省 false：先征得同意，没同意就不采集），
--   小程序与没有渠道的旧会话 privacy.analytics.default-enabled-mini（缺省 true，暂沿用今天的行为）。
-- 接口合同：docs/api/analytics-opt-out.md。账号注销时整行删除（AccountDeregistrationMapper.deleteAnalyticsPreference）。
-- 生产执行必须走 chengyin-db-migrate；可重复执行（IF NOT EXISTS）。
--
-- 回滚（先回退 jar，再执行；回退后所有会员回到「开」，已记录的选择随表一起删除）：
--   DROP TABLE IF EXISTS member_analytics_preference;

CREATE TABLE IF NOT EXISTS member_analytics_preference (
  member_id bigint NOT NULL COMMENT '会员 id（ums_member.id）',
  enabled tinyint NOT NULL COMMENT '1 允许采集使用数据 / 0 关闭',
  changed_at datetime(3) NOT NULL COMMENT '本人最后一次改动开关的时间',
  create_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  update_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (member_id),
  CONSTRAINT ck_member_analytics_preference_enabled CHECK (enabled IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='会员使用数据（行为事件）采集开关';

-- runner: assert=scalar-true
SELECT COUNT(*) = 3 AS assertion_ok FROM information_schema.columns
 WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference'
   AND column_name IN ('member_id', 'enabled', 'changed_at');
