-- 普通发布者解锁「分支 / 条件玩法」(剧情选择)。2026-12-23 业主批准:剧情选择对所有发布者放开。
--
-- 改什么:user_permission 普通默认档位(role='player' AND membership_level IS NULL)一行 can_branch 0 → 1。
--   俱乐部默认档位本来就是 1,商家在 20261030_merchant_game_mechanics 已改成 1。
-- 谁读它:编辑页「选择玩法」(/api/role/info → canBranch)与保存时的 CapabilityGuardImpl,同一格。
-- 不改什么:can_game_mechanic 等其他列;club / merchant 行;带 membership_level 的会员档位行。
--
-- 可重跑:写绝对值,第二次执行结果相同。前置断言:普通默认档位恰好 1 行。
-- 回退:UPDATE user_permission SET can_branch = 0 WHERE role = 'player' AND membership_level IS NULL;
-- 上线走 chengyin-db-migrate 只读预检,由负责人执行。

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS player_default_permission_row_unique
  FROM user_permission WHERE role = 'player' AND membership_level IS NULL;

UPDATE user_permission
   SET can_branch = 1
 WHERE role = 'player' AND membership_level IS NULL;

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS player_can_branch
  FROM user_permission
 WHERE role = 'player' AND membership_level IS NULL AND can_branch = 1;
