-- Questify 2026 L05(2026-12-18):/api/play/arrive 端上定位读数留痕表。只新建表,不改既有表、不回填数据。
-- 读写方:ArriveLocationReadingRecorder(chengyinhub-system),每次带定位的到达请求写一行。
-- 与 play_arrive_guard_log 同口径:不落玩家原始坐标,只记精度、端上定位时间、是否软件模拟定位、坐标系。
-- 表不存在时写入方打 warn 并放行,所以 jar 先于本迁移上线不会拦到达;但留痕会缺失,应先落本迁移。
-- 幂等:表不存在则建;已存在则核对列 fingerprint,不一致时 guard 主键冲突让执行器报错,不改不删。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认,本 PR 不在任何库上执行。
-- 回滚(先回退读写方 jar,或接受留痕日志告警):DROP TABLE play_arrive_reading;
DROP TEMPORARY TABLE IF EXISTS play_arrive_reading_guard;
CREATE TEMPORARY TABLE play_arrive_reading_guard(id TINYINT PRIMARY KEY);
INSERT INTO play_arrive_reading_guard VALUES(1);

CREATE TABLE IF NOT EXISTS play_arrive_reading (
  id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
  member_id BIGINT NOT NULL COMMENT '玩家 member_id',
  activity_id BIGINT NULL COMMENT '活动会话 id(自玩会话为 0)',
  topic_id BIGINT NULL COMMENT '主题 id',
  node_id BIGINT NOT NULL COMMENT '节点 id',
  accuracy_m DECIMAL(10,1) NULL COMMENT '端上上报的水平精度(米),未上报或非法为 null',
  location_at DATETIME(3) NULL COMMENT '端上定位时间,未上报或非法为 null',
  is_simulated TINYINT NULL COMMENT '1 软件模拟定位 0 否;未上报为 null',
  coord_system VARCHAR(8) NULL COMMENT 'WGS84/GCJ02/BD09;未上报为 null',
  created_at DATETIME(3) NOT NULL COMMENT '服务端记录时间',
  PRIMARY KEY (id),
  KEY idx_play_arrive_reading_member_time (member_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='L05 GPS 到达端上定位读数留痕(无玩家坐标)';

SET @play_arrive_reading_columns := (SELECT GROUP_CONCAT(CONCAT_WS(':', column_name, column_type, is_nullable)
    ORDER BY ordinal_position SEPARATOR '|')
  FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_arrive_reading');
INSERT INTO play_arrive_reading_guard
SELECT 1 FROM DUAL WHERE COALESCE(@play_arrive_reading_columns, '') <> CONCAT(
  'id:bigint:NO|member_id:bigint:NO|activity_id:bigint:YES|topic_id:bigint:YES|node_id:bigint:NO',
  '|accuracy_m:decimal(10,1):YES|location_at:datetime(3):YES|is_simulated:tinyint:YES',
  '|coord_system:varchar(8):YES|created_at:datetime(3):NO');
DROP TEMPORARY TABLE play_arrive_reading_guard;

-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS assertion_ok FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'play_arrive_reading'
  AND index_name = 'idx_play_arrive_reading_member_time';
