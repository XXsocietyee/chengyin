-- 只把 cms_activity.description 从 varchar(500) 放宽到 varchar(8000)。字符集、可空、默认值、注释照旧,数据不动。
-- INPLACE + LOCK=NONE:做不到边用边改就直接报错,不会退成锁表重建。重复跑没有影响。
SET SESSION lock_wait_timeout = 5;
ALTER TABLE cms_activity
  MODIFY COLUMN description varchar(8000) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '活动描述',
  ALGORITHM = INPLACE, LOCK = NONE;
