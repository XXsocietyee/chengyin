# Data retention end dates: payment identifiers, consent IPs, support tickets

Four steps, each with its own switches: player payments, payouts to people,
consent IPs, support tickets.

Job: `dataRetentionEndDateTask.run()` (class `DataRetentionEndDateTask`, work in
`DataRetentionEndDateService`). It is a separate job. The existing
`dataRetentionCleanupTask` and its periods are not changed.

## What is cleared, and when

| Field | Period starts | Period | Switch (`chengyin.retention.end-date.`) |
|---|---|---|---|
| Payments made by players: `wx_pay_order_intent.payer_openid` and its copies | — | — | `player-payment-openid.enabled` / `.count-only` / `.days`. The step exists, but every table is left out (see "Never touched"), so it changes nothing and says why. It never touches a payout row. |
| Payouts to people: `member_cash_withdraw.openid` (set to NULL) | last event of a finished withdrawal (see below) | 1096 days, configurable, never less | `payout-openid.enabled` / `.count-only` / `.days`. **Stays off until the rules for payout records are confirmed.** It never touches a player payment row. |
| `consent_record.ip_address` (set to NULL) on the agreeing row and its withdrawal row | the withdrawal (`occurred_at` and `create_time`) | 1096 days, configurable, never less | `consent-ip.enabled` / `.count-only` / `.days` |
| `consent_record.ip_address` on all rows of a deleted account | `account_deregistration.complete_time` (status `COMPLETED`) | same | same |
| `consent_record` rows with `doc_type = 'usage_data'` (row deleted) | `account_deregistration.complete_time` | same | same |
| `cms_support_ticket.contact` (set to `''`, the column is NOT NULL) and `source_ip` (set to NULL) | `closed_time`, and `update_time` must be older too | 180 days, configurable, never less | `support-ticket.enabled` / `.count-only` / `.days` |

Shared: `batch-size` (default 500 rows per statement) and `max-batches`
(default 200 statements per step and run). Each statement commits by itself.
Rows left over when the limit is reached wait for the next run.

### Finished withdrawal

All of these must hold, otherwise the row is not finished and is skipped:

- `status` 1 (paid, with a WeChat batch number) or 2 (failed and the balance put back);
- not frozen;
- `finish_time` set, and `create_time`, `submit_time`, `last_query_time`,
  `audit_time`, `frozen_at` and every `member_cash_withdraw_fund_fact` row are
  older than the cutoff (the period counts from the last event);
- no fund fact `UNKNOWN` without a later `SUCCESS`, `FINAL_FAIL` or `REFUND`;
- a failed withdrawal with a `DEBIT` fact also has a `REFUND` fact.

If `member_cash_withdraw_fund_fact` does not exist the step does nothing.

### Consent

A consent that was never withdrawn is never touched. "Before the withdrawal"
means earlier by id and not later by `occurred_at`; a new consent given after
the withdrawal stays as it is. An account counts as deleted only if no
consent row was written after `complete_time`.

### Support tickets

The job never closes a ticket. The table cannot tell whether the person or the
staff acted last, so open tickets without activity for `support-ticket.inactive-days`
(default 90, never less) are only counted; refund, complaint and report tickets
are counted again on their own. Closed tickets without `closed_time` (closed
outside the code) get the current time as closing time when the step runs
for real; the period starts then. All writes keep `update_time`.
Tickets of guests (`member_id = 0`) are included.

## Switches and counting first

Every step defaults to `enabled: false` and `count-only: true`. Switching a
step on still changes nothing until `count-only` is switched off as well.
A configured period below the minimum makes the step refuse to run (logged
as `period_below_minimum`); it is not raised silently.

Recommended order per step: enable with counting only, read the summary lines
for a few days, then switch counting off.

```yaml
chengyin:
  retention:
    end-date:
      consent-ip:
        enabled: true
        count-only: true
```

Each run writes one line per step, never the values:

```
留存到期清理 step=player_payment_openid candidates=0 changed=0 skipped={step_disabled=1} detail={}
留存到期清理 step=payout_openid candidates=12 changed=0 skipped={not_finished_or_open_items=3, count_only=12} detail={count_only=1, period_days=1096}
```

Skip reasons: `step_disabled`, `period_below_minimum`, `inactive_period_below_minimum`,
`invalid_arguments`, `count_only`, `fund_fact_table_missing`,
`not_finished_or_open_items`, `batch_limit_next_run`, `changed_by_another_run`,
`open_inactive_not_closed_by_job`, `closed_without_closing_time`,
`wx_pay_order_intent_left_out_request_hash_checked_again`.
A failing step does not stop the others; the run then fails in `sys_job_log`
and raises the alarm `job.data_retention_end_date.failed`.

## sys_job entry

Not registered by migration. Add it by hand in the job management screen, or
run `sql/ops_sys_job_data_retention_end_date_20261222.sql` (paused, not
concurrent, repeatable):

| Field | Value |
|---|---|
| job name | 数据留存到期清理 |
| group | COMPLIANCE |
| invoke target | `dataRetentionEndDateTask.run()` |
| cron | `0 50 3 * * ?` (after `dataRetentionCleanupTask`) |
| misfire policy | 3 (do nothing) |
| concurrent | 1 (not allowed) |
| status | 1 (paused) until the switches are reviewed |

Two servers running at the same time is harmless: every statement re-checks
its condition, so a row is changed once.

The migration `chengyinhub-admin/sql/migration_20261222_data_retention_end_dates.sql`
adds `cms_support_ticket.closed_time` (closed tickets are filled with the later of
the migration day and `update_time`) and four indexes for the candidate queries.
It must run before any step is switched on.

## Never touched

- Amounts, times, order and batch numbers, WeChat transaction / batch / detail
  numbers, tax and settlement facts.
Payment tables (player payments step):

- `wx_pay_order_intent.payer_openid`: part of `request_hash`, which is checked
  again on replay and copied into `wx_verified_payment_fact`.
Payout tables (payouts step):

- `member_cash_withdraw_transfer_intent.openid`: part of `request_hash`; the
  mapper is owned by the withdrawal admission classes.
- `member_cash_withdraw_fund_fact.request_openid`: append-only, protected by
  triggers.
- `ecom_personal_receiver.openid`: the receiver binding for future payouts;
  the openid is treated as immutable.
- `ecom_profit_share_line.receiver_mchid` / `ecom_profit_share_return.return_mchid`
  (openid for personal receivers): part of `plan_hash`, a unique key and
  `out_return_no`.
No table is used for both directions; withdrawals and personal receivers
only pay money to people.

Other:

- Consent rows themselves (except `usage_data` rows of deleted accounts) and any
  consent that is still valid.
- Open support tickets.

## Undo

Switch the steps off (or pause the job). Cleared values cannot come back.
The migration can be rolled back with the statements in its header.
