# Chat change records: end dates, account deletion, support view

Group messages can be edited and recalled (switch `feature.flag.imGroupExtras`,
off). Each edit or recall writes one row into `im_message_revision` with the
text before and after. This page covers how long those rows are kept, what
account deletion does to them and to the other group-chat and message-request
tables, and how support reads them.

The text in a change record belongs to the **sender of the message**
(`im_message.sender_id`), not to `actor_member_id`: a group admin can recall
somebody else's message.

## What is kept how long

| What | Period starts | Period | Then |
|---|---|---|---|
| `previous_content`, `previous_extra_json`, `new_content` | `create_time` of the change record | 90 days (`text.days`, never longer than the row period) | set to NULL; a file named in the text (recalled picture) is queued for deletion first |
| the change record row | `create_time` | 180 days (`row.days`, never less) | row deleted, only once its text is already NULL |

While a report on the message is open, text and row stay. When the report is
closed and the periods are over, the next run clears them.

- A chat report (`POST /api/im/report`) goes through
  `AuditTaskServiceImpl.reportContent("IM_MESSAGE", message_id, ...)`: it is an
  `audit_task` row with `biz_type = 'IM_MESSAGE'` and `biz_id = message_id`.
- Open means `audit_task.status` 0 (pending) or 3 (escalated). Closed means 1
  (approved), 2 (rejected) or 4 (cancelled). A decision can be reverted for
  10 minutes (`AuditTaskServiceImpl.REVERT_WINDOW_MINUTES`), so a report changed
  in the last 10 minutes still counts as open.
- Any open `audit_task` on the message counts, whatever its source.
- Support tickets (`cms_support_ticket`) cannot be tied to a message: the table
  has no message or conversation column (only free text and an optional order
  number). Tickets therefore do not hold change records. If a ticket is about a
  chat message, support files a report on that message, or reads the records
  with the support route below before the period ends.

### Files of recalled pictures

The only exit for files is `AccountMediaErasureService`. The job and account
deletion call `collectChatRevisionMedia` with the rows before they clear the
text: every file address in the three text columns is queued with the sender
as owner (source `im_message_revision.<column>`). The file service then deletes
a file only if the upload belongs to the sender (or an account joined into the
sender) and no registered column anywhere still uses it; otherwise it keeps
the file and records why. Deletion of files needs its own switch
`account.media.erasure.enabled`.

If the queue table `account_media_erasure` does not exist, the text step stops
(`file_queue_missing`) and account deletion keeps the text, so no address is
lost.

### Change feed

`/api/im/messages` with `after_change_id` reads only ids of this table
(`selectRevisionsAfter`: `id > after_change_id` in the conversation). Deleting
old rows only removes ids the client has already passed or that are older than
its position; the answer is still the current state of every message changed
after the position, and `nextChangeId` never goes backwards. InnoDB in MySQL 8
does not reuse deleted ids. A client whose position is older than every row
left gets the rows that remain. `ChatRevisionRetentionMySqlIT` covers this.

## Switches (all off)

Job `chatRevisionRetentionTask.run()` (class `ChatRevisionRetentionTask`, work
in `ChatRevisionRetentionService`). Prefix `chengyin.retention.chat-revision.`:

| Key | Default | Meaning |
|---|---|---|
| `text.enabled` | false | text step |
| `text.count-only` | true | text step only counts |
| `text.days` | 90 | text period; above `row.days` the step refuses (`text_period_longer_than_row_period`) |
| `row.enabled` | false | row step |
| `row.count-only` | true | row step only counts |
| `row.days` | 180 | row period; below 180 the step refuses (`period_below_minimum`), the value is never raised silently |
| `deleted-account-count.enabled` | false | read-only count for accounts deleted before this change |
| `batch-size` | 500 | rows per statement |
| `max-batches` | 200 | statements per step and run |

Account deletion (`AccountFootprintEraser`), prefix `chengyin.deregistration.chat-records.`:

| Key | Default | Meaning |
|---|---|---|
| `enabled` | false | chat steps during account deletion |
| `count-only` | true | only count, write nothing |

Each statement commits by itself (job). Two servers running at the same time
change a row once: every statement checks its condition again. Rows left at
the batch limit wait for the next run.

## Counting first

Every run writes one line per step, never any text:

```
消息修改记录期限 step=revision_text candidates=12 changed=0 skipped={open_report=1, count_only=12} detail={count_only=1, period_days=90}
```

Skip reasons: `step_disabled`, `invalid_period`, `period_below_minimum`,
`text_period_longer_than_row_period`, `invalid_arguments`, `tables_missing`,
`count_only`, `open_report`, `text_not_cleared_yet`, `file_queue_missing`,
`batch_limit_next_run`, `changed_by_another_run_or_reported`.
A failing step does not stop the others; the run then fails in `sys_job_log`
and raises the alarm `job.chat_revision_retention.failed`.

Account deletion in count-only mode logs one line per part:
`注销聊天记录 只计数 part=sent_revision_text rows=3`.

`deleted-account-count.enabled` adds the line
`step=deleted_accounts_earlier` with the rows that accounts deleted earlier
(`account_deregistration.status = 'COMPLETED'`) still have: `pins`,
`settings`, `sent_revision_text`, `actor_revisions`, `requests_sent_pending`,
`requests_received`. Nothing is written for those accounts.

## Order for switching on

1. The privacy text names the 90 days for edited and recalled message text
   (and the 180 days for the record itself).
2. Run the migration `migration_20261222_im_revision_support_permission.sql`
   and register the job (below). Switch the job steps and the account deletion
   steps on with `count-only: true`, read the lines for a few days, then switch
   counting off: text step first, then row step.
3. Only then switch `feature.flag.imGroupExtras` on.

```yaml
chengyin:
  retention:
    chat-revision:
      text:
        enabled: true
        count-only: true
  deregistration:
    chat-records:
      enabled: true
      count-only: true
```

## Account deletion

With `chat-records.enabled: true` and `count-only: false`, each deleted
account (and each account joined into it) goes through these steps; each runs
only if its tables exist, and a repeated run changes nothing more:

| Table | Rows | Change |
|---|---|---|
| `im_message_pin` | `pinned_by` = person | `pinned_by` = 0; the pin stays for the group |
| `im_group_setting` | `update_by` = person | `update_by` = NULL; the setting stays |
| `im_message_revision` | message sent by the person (whoever edited or recalled it) | text columns NULL at once (files queued first); the row stays for its 180 days |
| `im_message_revision` | message sent by the person, open report on it | unchanged; the job clears it when the report is closed and the period is over |
| `im_message_revision` | `actor_member_id` = person (also as admin on somebody else's message) | `actor_member_id` = 0; somebody else's text keeps its normal period |
| `im_dm_request` | person asked, `PENDING` | `status` DECLINED, `decision_source` ACCOUNT_DELETED, `decided_by` 0; the recipient's conversation is hidden as after a decline; the request message (`first_message_id`) loses its text |
| `im_dm_request` | person was asked | row deleted; if it was not accepted, the asker's conversation is hidden |

The other person is never told why. A request closed this way cannot be
accepted (same answer as "no request") and is not opened by a later relation.
New direct messages to a deleted account are refused with the same answer as a
block (`对方暂不可联系`), also when starting a chat; so the conversation does
not become open again.

## Support view

`GET /business/im/messages/{messageId}/revisions`, permission
`business:im:revision`.

- The migration adds the permission as a button under the audit workbench
  (`business:audit:list`) and gives it to **no role**. It belongs to the role
  that handles reports; an administrator grants it there.
- Admin login only. A member (app) login cannot reach it.
- Answer: `messageId`, `textDays`, `rowDays`, `openReport` and `revisions`,
  one entry per change in order: `revisionId`, `conversationId`, `senderId`,
  `action` (EDIT / RECALL), `actorRole` (SENDER / ADMIN), `actorMemberId`
  (0 after account deletion), `previousContent`, `previousExtraJson`,
  `newContent` (NULL once the period is over), `createTime`, `textUntil`,
  `rowUntil`.
- Every call writes an operation log entry (`查看消息修改记录`) with operator,
  time, route and `messageId=<id>` only; request and response bodies are not
  saved.

## sys_job entry

Not registered by migration. Add it by hand, or run
`sql/ops_sys_job_chat_revision_retention_20261222.sql` (paused, not
concurrent, repeatable):

| Field | Value |
|---|---|
| job name | 消息修改记录期限 |
| group | COMPLIANCE |
| invoke target | `chatRevisionRetentionTask.run()` |
| cron | `0 20 4 * * ?` |
| misfire policy | 3 (do nothing) |
| concurrent | 1 (not allowed) |
| status | 1 (paused) until the switches are reviewed |

## Undo

Switch the steps off (or pause the job). Cleared text and deleted rows cannot
come back. The permission migration can be rolled back with the statements in
its header.
