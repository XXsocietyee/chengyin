-- 圣诞颂歌 · 树下留一句给下一个陌生人(2026-12-14,Lane C 草稿,未执行)。
-- 每棵树拍完后:读一句陌生人留在「第 N 棵树」下的话(同城优先,没有就全国),再留一句给下一个人。
-- 为什么不复用 business_audit_event(最后一棵树的祝福在那里):那张表只追加、不可改,
-- 公开展示的玩家文字必须能「先扣后放」和「事后下架」,所以单独一张带 status 的小表。
-- status:0 = 待人工复核(不展示),1 = 已过机审 / 已人工放行(才会被读到),2 = 已下架。
-- 上线前走 chengyin-db-migrate 只读预检 + 用户确认;本文件不含任何数据。

CREATE TABLE IF NOT EXISTS xmas_tree_line (
  id BIGINT NOT NULL AUTO_INCREMENT,
  member_id BIGINT NOT NULL COMMENT '留言人(只用于排除自己与追责,从不下发)',
  route_session_id BIGINT NOT NULL COMMENT '哪一局',
  topic_id BIGINT NOT NULL,
  node_id BIGINT NOT NULL COMMENT '留在哪个据点',
  stop_no INT NOT NULL COMMENT '第几棵树(路线内据点序,1 起)',
  city_code VARCHAR(12) DEFAULT NULL COMMENT '主题城市码,同城优先',
  text VARCHAR(160) NOT NULL COMMENT '最多 40 字',
  status TINYINT NOT NULL DEFAULT 0 COMMENT '0 待复核 / 1 可展示 / 2 已下架',
  create_time DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_xmas_tree_line_run_stop (route_session_id, node_id),
  KEY idx_xmas_tree_line_pick (stop_no, status, city_code, id),
  KEY idx_xmas_tree_line_member (member_id, create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='圣诞颂歌:树下留给下一个陌生人的一句';

-- 结构读回
-- runner: assert=scalar-true
SELECT
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'xmas_tree_line' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = 'xmas_tree_line'
         AND column_name IN ('member_id','route_session_id','topic_id','node_id','stop_no','city_code','text','status','create_time')) = 9
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'xmas_tree_line' AND index_name = 'uk_xmas_tree_line_run_stop'
         AND non_unique = 0) = 'route_session_id,node_id'
  AS assertion_ok;
