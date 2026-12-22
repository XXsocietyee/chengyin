-- 高频读路径索引补缺:手机号登录 / 绑定、评论、核销流水、主题详情承接商家与阵容、票的报名数、券包、活动点赞、商城单号。
--
-- 每条索引对应的真实查询(括号内为 mapper):
--   ums_member(phone)                    登录与绑定手机号按号查会员(UmsMemberMapper.selectUmsMemberList)。
--                                        普通索引,不是唯一索引:库里可能已有重号,先跑 _precheck_ums_member_phone_duplicates_20261222.sql 看数量。
--   ums_comment(owner_type,owner_id)     主题 / 活动 / 据点的评论列表、均分、回复数(UmsCommentMapper、ViewCommentMapper、RoamMapper.cityNodeSelect)。
--   ums_comment_like(comment_id)         view_comment 对每条评论数一次点赞;点赞去重查询。
--   cms_registration_scan(registration_id) 报名核销流水、按报名撤销、商家赏金与结算证据的 EXISTS。
--   cms_registration_scan(member_id)     商家自己的核销记录、核销风控汇总(VerificationReviewMapper)。
--   cms_registration_merchant(topic_id,status,del_flag) 主题详情承接商家列表与计数,列表按 id 倒序免排序。
--   cms_collaborators(data_type,data_id) 主题 / 活动阵容(view_collaborators)。
--   cms_registration(ticket_id)          主题详情每张票的报名数。
--   sms_coupon_history(member_id)        我的券包、券可用性、到期置位。
--   cms_activity_like(member_id)         活动列表「我赞过」。
--   oms_order(order_sn)                  支付回调与订单页按单号取单;已有 (biz_type,order_sn) 缺最左列,用不上。
--
-- 多数清单查询没有 ORDER BY,现在按主键顺序返回。单列(或全等值)二级索引在同键内仍按主键排列,行序不变;
-- 因此这里刻意不加更宽的列(例如 (registration_id, member_id) 会让流水改按商家排序)。
--
-- 只新增索引:不改列、不回填、不动任何数据。幂等:同名且形状一致则跳过;同名但形状不符不改动,由末尾回读断言报错。
-- 在线 DDL:ALGORITHM=INPLACE, LOCK=NONE;不支持时 MySQL 直接报错,不会退化成锁表。
-- 不执行生产 DDL,须走 chengyin-db-migrate 只读预检 + 用户确认;建议低峰执行,且执行前确认没有长事务占着这些表的元数据锁。
-- 回滚:逐条 ALTER TABLE <表> DROP INDEX <索引>, ALGORITHM=INPLACE, LOCK=NONE;

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND UPPER(engine)='INNODB'
    AND table_name IN ('ums_member','ums_comment','ums_comment_like','cms_registration_scan','cms_registration_merchant','cms_collaborators','cms_registration','sms_coupon_history','cms_activity_like','oms_order'))=10,
  1,JSON_EXTRACT('ASSERT_FAILED_read_path_indexes_preflight','$')) AS UNSIGNED) AS assertion_ok;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='ums_member' AND index_name='idx_ums_member_phone'),
  'SELECT 1',
  'ALTER TABLE ums_member ADD INDEX idx_ums_member_phone (phone), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='ums_comment' AND index_name='idx_ums_comment_owner'),
  'SELECT 1',
  'ALTER TABLE ums_comment ADD INDEX idx_ums_comment_owner (owner_type, owner_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='ums_comment_like' AND index_name='idx_ums_comment_like_comment'),
  'SELECT 1',
  'ALTER TABLE ums_comment_like ADD INDEX idx_ums_comment_like_comment (comment_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_registration_scan' AND index_name='idx_registration_scan_registration'),
  'SELECT 1',
  'ALTER TABLE cms_registration_scan ADD INDEX idx_registration_scan_registration (registration_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_registration_scan' AND index_name='idx_registration_scan_member'),
  'SELECT 1',
  'ALTER TABLE cms_registration_scan ADD INDEX idx_registration_scan_member (member_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_registration_merchant' AND index_name='idx_registration_merchant_topic'),
  'SELECT 1',
  'ALTER TABLE cms_registration_merchant ADD INDEX idx_registration_merchant_topic (topic_id, status, del_flag), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_collaborators' AND index_name='idx_collaborators_data'),
  'SELECT 1',
  'ALTER TABLE cms_collaborators ADD INDEX idx_collaborators_data (data_type, data_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_registration' AND index_name='idx_registration_ticket'),
  'SELECT 1',
  'ALTER TABLE cms_registration ADD INDEX idx_registration_ticket (ticket_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='sms_coupon_history' AND index_name='idx_coupon_history_member'),
  'SELECT 1',
  'ALTER TABLE sms_coupon_history ADD INDEX idx_coupon_history_member (member_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='cms_activity_like' AND index_name='idx_activity_like_member'),
  'SELECT 1',
  'ALTER TABLE cms_activity_like ADD INDEX idx_activity_like_member (member_id), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

SET @read_path_index_sql := IF(
  EXISTS(SELECT 1 FROM information_schema.statistics
         WHERE table_schema=DATABASE() AND table_name='oms_order' AND index_name='idx_oms_order_sn'),
  'SELECT 1',
  'ALTER TABLE oms_order ADD INDEX idx_oms_order_sn (order_sn), ALGORITHM=INPLACE, LOCK=NONE'
);
PREPARE read_path_index_stmt FROM @read_path_index_sql;
EXECUTE read_path_index_stmt;
DEALLOCATE PREPARE read_path_index_stmt;

-- 回读:每条索引都必须存在,且列序、非唯一、BTREE、整列、可见完全一致。
-- runner: assert=scalar-true
SELECT CAST(IF((SELECT COUNT(*) FROM (
    SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS index_columns
    FROM information_schema.statistics
    WHERE table_schema=DATABASE()
    GROUP BY table_name, index_name
    HAVING MIN(non_unique)=1 AND MIN(index_type)='BTREE' AND MAX(index_type)='BTREE'
       AND SUM(sub_part IS NOT NULL)=0 AND MIN(is_visible)='YES'
  ) actual
  WHERE (actual.table_name, actual.index_name, actual.index_columns) IN (
    ('ums_member','idx_ums_member_phone','phone'),
    ('ums_comment','idx_ums_comment_owner','owner_type,owner_id'),
    ('ums_comment_like','idx_ums_comment_like_comment','comment_id'),
    ('cms_registration_scan','idx_registration_scan_registration','registration_id'),
    ('cms_registration_scan','idx_registration_scan_member','member_id'),
    ('cms_registration_merchant','idx_registration_merchant_topic','topic_id,status,del_flag'),
    ('cms_collaborators','idx_collaborators_data','data_type,data_id'),
    ('cms_registration','idx_registration_ticket','ticket_id'),
    ('sms_coupon_history','idx_coupon_history_member','member_id'),
    ('cms_activity_like','idx_activity_like_member','member_id'),
    ('oms_order','idx_oms_order_sn','order_sn')
  ))=11,
  1,JSON_EXTRACT('ASSERT_FAILED_read_path_indexes_readback','$')) AS UNSIGNED) AS assertion_ok;
