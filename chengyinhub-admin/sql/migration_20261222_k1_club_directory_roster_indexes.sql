-- K1(wave-1224 app 接口性能):俱乐部目录 / 成员名单两个热读面的索引补缺。
--
-- 为什么必须新增:
--   1) club 只有 PRIMARY 与 idx_club_member(member_id)。目录 /api/club/list
--      (ClubMapper.selectClubList:where del_flag=0 and status=1 order by create_time desc)
--      没有可用索引,每次全表扫描 + filesort。新增 idx_club_directory(del_flag, status, create_time)。
--   2) club_member 只有 uk_club_member_uniq(club_id, member_id)、idx_club(club_id)、idx_member(member_id)。
--      成员名单 /api/club/members(ClubMemberMapper.selectClubMemberList:club_id=? and status=1 and del_flag=0
--      order by join_time desc[, id desc])与成员数(countByClub / countEffectiveByClubs)按 club_id 取到全部行后
--      再过滤 status/del_flag 并 filesort。新增 idx_club_member_roster(club_id, status, del_flag, join_time):
--      计数走覆盖索引,名单按索引倒序取、键集分页可直接定位。
--
-- 只新增索引:不改列、不回填、不动任何数据;不删除既有索引(idx_club 留给其它读面)。
-- 不执行生产 DDL,须走 chengyin-db-migrate 只读预检 + 用户确认。
-- 回滚:ALTER TABLE club DROP INDEX idx_club_directory;
--       ALTER TABLE club_member DROP INDEX idx_club_member_roster;
-- runner: assert=scalar-true
SELECT CAST(IF(DATABASE() IS NOT NULL
  AND (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()
    AND table_name IN ('club','club_member') AND UPPER(engine)='INNODB')=2
  AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='club' AND column_name IN ('del_flag','status','create_time'))=3
  AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE()
    AND table_name='club_member' AND column_name IN ('club_id','status','del_flag','join_time'))=4
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE()
    AND table_name='club' AND index_name='idx_club_directory')=0
  AND (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE()
    AND table_name='club_member' AND index_name='idx_club_member_roster')=0,
  1,JSON_EXTRACT('ASSERT_FAILED_k1_club_indexes_preflight','$')) AS UNSIGNED) AS assertion_ok;

ALTER TABLE club
  ADD KEY idx_club_directory (del_flag, status, create_time);

ALTER TABLE club_member
  ADD KEY idx_club_member_roster (club_id, status, del_flag, join_time);

-- runner: assert=scalar-true
SELECT CAST(IF(
  (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
    WHERE table_schema=DATABASE() AND table_name='club' AND index_name='idx_club_directory' AND non_unique=1)
    = 'del_flag,status,create_time'
  AND (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
    WHERE table_schema=DATABASE() AND table_name='club_member' AND index_name='idx_club_member_roster' AND non_unique=1)
    = 'club_id,status,del_flag,join_time',
  1,JSON_EXTRACT('ASSERT_FAILED_k1_club_indexes_readback','$')) AS UNSIGNED) AS assertion_ok;
