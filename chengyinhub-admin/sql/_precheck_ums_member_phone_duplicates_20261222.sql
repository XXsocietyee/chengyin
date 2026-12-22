-- 会员手机号重号统计 —— 只读报表,不写任何表。
-- 只输出数量,不输出手机号、会员 id 或任何可还原号码的内容(包括掩码、哈希)。
-- 用途:落 migration_20261222_read_path_indexes.sql 前后了解重号规模。那条迁移建的是普通索引,有重号也能执行;
--       结果全为 0 且业务规则确认后,才谈得上另开迁移改唯一索引。
-- 说明:排除空号(未绑定)。all_accounts 含已注销账号,active_accounts 只看 del_flag=0。

SELECT 'all_accounts' AS scope,
       COUNT(*) AS duplicated_phone_count,
       COALESCE(SUM(accounts), 0) AS accounts_involved,
       COALESCE(SUM(accounts - 1), 0) AS surplus_accounts,
       COALESCE(MAX(accounts), 0) AS max_accounts_on_one_phone
FROM (
    SELECT COUNT(*) AS accounts
    FROM ums_member
    WHERE phone IS NOT NULL AND phone <> ''
    GROUP BY phone
    HAVING COUNT(*) > 1
) all_accounts_duplicated
UNION ALL
SELECT 'active_accounts' AS scope,
       COUNT(*) AS duplicated_phone_count,
       COALESCE(SUM(accounts), 0) AS accounts_involved,
       COALESCE(SUM(accounts - 1), 0) AS surplus_accounts,
       COALESCE(MAX(accounts), 0) AS max_accounts_on_one_phone
FROM (
    SELECT COUNT(*) AS accounts
    FROM ums_member
    WHERE phone IS NOT NULL AND phone <> '' AND del_flag = 0
    GROUP BY phone
    HAVING COUNT(*) > 1
) active_accounts_duplicated;
