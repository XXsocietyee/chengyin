# Account deletion coverage: follows, club membership, points, reports, time capsules

Code: `AccountRelationEraser`, called by `AccountDeregistrationServiceImpl` in the same transaction as the other erasure steps, after `AccountFootprintEraser`.

## Switches (application properties)

| Property | Default | Meaning |
|---|---|---|
| `chengyin.deregistration.erase-relations.enabled` | `false` | Off: nothing is read or written; account deletion behaves exactly as before. |
| `chengyin.deregistration.erase-relations.count-only` | `true` | With `enabled=true`: only counts and logs one line per account (`注销关系清理 ... countOnly=true`), writes nothing. |

Both `enabled=true` and `count-only=false` are needed for any write. Before that, run `chengyinhub-admin/sql/migration_20261222_account_relation_followup.sql` (without the table, deletion still works, but club rows kept for owners and open reports are not finished later).

## What happens with the switch on

| Table | Action |
|---|---|
| `ums_member_follow` | Rows in both directions deleted. Follower / following numbers are counted at read time, so the other people's numbers are right without further writes. |
| `club_member` | Each club is locked first (same order as join review and quit). Active membership deleted and `club.member_count` decreased by one; pending or rejected rows deleted without changing the count. Active `club_role_assignment` rows of the person in that club set to `REVOKED` (rows kept). |
| `club_member` (owner) | If the person is `club.member_id` of a club with `del_flag = 0`, that club is not touched. A row in `account_relation_erasure_followup` (member id and counts only) and an alarm (club ids only) report it; the deregistration job's follow-up step finishes it once the club has another owner or is deleted. |
| `ums_member_points_detail` | Rows of the person deleted. Rows of other people whose `event_id` points at the person (invite rewards) stay. |
| `community_report_case` (person as reporter) | Not `CLOSED`: unchanged, counted in the follow-up table. `CLOSED`: `reporter_member_id = 0`, `description = ''`, `request_id = 'erased-report-<id>'`; target, stage, decision and version stay. Appeals the reporter wrote on those cases: `appellant_member_id = 0`, `reason = ''`. The follow-up step finishes cases that close later, only for accounts with `ums_member.del_flag = 2`. |
| `member_time_capsule` | Photo keys queued through `AccountMediaErasureService` (`account_media_erasure`), then the rows deleted. Without the queue table the capsules stay as they are. |

## Accounts deleted before this change: counting only

Read-only. No write is planned for these accounts in this change.

```sql
-- Accounts whose deletion completed: same set as _deploy_deregister_footprint_cleanup_20261222.sql.
SELECT 'ums_member_follow (member_id)' AS item, COUNT(*) AS leftover_rows FROM ums_member_follow
  WHERE member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                      WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'ums_member_follow (follow_member_id)', COUNT(*) FROM ums_member_follow
  WHERE follow_member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                             WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'club_member', COUNT(*) FROM club_member
  WHERE member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                      WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'club owned by a deleted account (del_flag = 0)', COUNT(*) FROM club
  WHERE del_flag = 0 AND member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                                       WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'ums_member_points_detail', COUNT(*) FROM ums_member_points_detail
  WHERE member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                      WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'community_report_case CLOSED (reporter)', COUNT(*) FROM community_report_case
  WHERE stage = 'CLOSED' AND reporter_member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                                                    WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'community_report_case not CLOSED (reporter)', COUNT(*) FROM community_report_case
  WHERE stage <> 'CLOSED' AND reporter_member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                                                     WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2))
UNION ALL
SELECT 'member_time_capsule', COUNT(*) FROM member_time_capsule
  WHERE member_id IN (SELECT DISTINCT d.member_id FROM account_deregistration d LEFT JOIN ums_member m ON m.id = d.member_id
                      WHERE d.status = 'COMPLETED' AND (m.id IS NULL OR m.del_flag = 2));
```

`community_report_case` and `member_time_capsule` exist only after their migrations; drop those parts of the query on a database without them. `ums_member_follow.follow_member_id` and `community_report_case.stage` have no leading index here, so run it off-peak.
