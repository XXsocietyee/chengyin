# Questify metrics — `questify_metrics_v1`

Owner lane: be-platform (B06). Views are created by `chengyinhub-admin/sql/migration_20261219_platform_metrics.sql`.
They are read by `GET /business/analytics/platform/questify-metrics` ([contract](../api/platform-metrics.md)).
The real-MySQL test `PlatformMetricsViewsMySqlIT` checks every formula below.

## Principles

1. **Server facts only.** Starts, completions, signups and refunds come from `topic_route_session` /
   `topic_route_action`, `cms_registration` and `refund_application`. Client events (`biz_event_log`) are for
   attribution and diagnostics only. They are never a denominator.
2. **Test and internal accounts are excluded everywhere.** A member is excluded when
   `ums_member.test_account_type <> 0` (1 = test, 2 = internal). The views check the **live** flag, so marking an
   account later removes its whole history. Client events are also excluded when the write-time snapshot
   `biz_event_log.is_test_account = 1` (marked account or `testBuild=true`).
3. **Unknown is not zero.** A failed read is an error. A cohort day whose window has not fully elapsed is left out (not
   immature-as-0). A denominator of 0 gives `rate = null`.
4. **Current state.** The views are not snapshots. If a refund later invalidates a first signup, the member's ranks
   shift on the next read. `asOf` in the response records the read time.
5. **Day boundaries** use the database zone `Asia/Shanghai` (`DATE(...)` on DATETIME columns). The open question about
   per-region local days for the US launch is listed in the lane report.

## Building blocks

| View | Grain | Definition |
|---|---|---|
| `v_qm_client_event` | event | `biz_event_log` rows with `is_test_account = 0` and the member not excluded; exposes `platform`, `app_version`, `region`, `revision_no`, `entry_channel`. |
| `v_qm_real_start` | route session | `topic_route_session` with **at least one** `topic_route_action` receipt from the same member. `real_started_at = MIN(action.create_time)`. Opening a game without a server-accepted action is not a real start. |
| `v_qm_completion` | route session | `topic_route_session.status = 1 AND completed_at IS NOT NULL`. |
| `v_qm_refund` | refund | `refund_application` with `source_type = 'registration'`, `status = 1` (approved), `del_flag = 0`. `refunded_at = COALESCE(reviewed_at, create_time)`. `settled = payout_status IN (1,4)` (money confirmed back). |
| `v_qm_valid_signup` | order | See below. |

### Valid signup (order)

- Order key: `COALESCE(NULLIF(parent_order_no,''), 'registration:'+id)`. All seats of one payment count as **one** order.
- A row is valid when `registration_status = 2 AND payment_status = 2 AND payment_time IS NOT NULL` **and** it is not
  fully refunded. Fully refunded means `paid_base > 0` and settled refunds (`status = 1`, `payout_status IN (1,4)`)
  are at least `paid_base`, where `paid_base = COALESCE(payable_amount, total_amount, 0)`. Rows with
  `payment_status = 4` (refunded) already fail the first condition. Partial refunds stay valid.
- `paid_at = MIN(payment_time)` over the order's valid rows. `pricing = PAID` if `SUM(paid_base) > 0`, else `FREE`.
- `signup_rank = ROW_NUMBER() OVER (PARTITION BY member_id ORDER BY paid_at, order_key)` over the member's full
  history.

This matches `PostGameOutcomeMapper` and `repeat_signup_v1`: valid = paid, signup succeeded, not fully refunded. The
difference is that v1 also counts free orders, and labels them `FREE` instead of dropping them.

## The five metrics

| Metric | Formula |
|---|---|
| **Real start** | `COUNT(*)` / `COUNT(DISTINCT member_id)` of `v_qm_real_start`, bucketed by `DATE(real_started_at)`. |
| **Completion** | Same, over `v_qm_completion` by `DATE(completed_at)`. Replays (`play_instance_id = replay:*`) count as separate completions. |
| **Second signup** | `v_qm_second_signup`: the member's `signup_rank = 2` order joined to rank 1. `seconds_after_first = TIMESTAMPDIFF(SECOND, first.paid_at, second.paid_at)`. |
| **Second completion** | `v_qm_second_completion`: the member's 2nd completed session by `(completed_at, session_id)`. `second_same_topic` = 1 when it is a replay of the first topic (shown separately, not excluded). |
| **Refunds** | `v_qm_refund` by `DATE(refunded_at)`: approved refunds, with the `settled` flag. |

## Mature cohorts (7 / 28 / 56 days)

The windows are the ones the iOS client accepts (`SecondRegistrationWindow` = 7, 28, 56). Any other value is rejected,
not rounded.

`v_qm_second_signup_cohort` (grain: cohort day × window × first-order pricing):

```
cohort       = members whose signup_rank = 1 order has DATE(paid_at) = cohort_date
denominator  = |cohort|
numerator    = |{ m ∈ cohort : second_paid_at ≤ first_paid_at + window_days }|   (exactly N days is inside)
row exists   ⇔ cohort_date + (window_days + 1) days ≤ NOW()
```

The `+1` makes the whole cohort day mature: the last member of the day paid just before `cohort_date + 1`, so their
window ends just before `cohort_date + 1 + window_days`.

`v_qm_second_completion_cohort` is the same, with the cohort set by the first completion's `DATE(completed_at)` and the
numerator counting a second completion within `window_days`. It has no pricing split.

The endpoint sums the mature cohort days in the requested range per window:
`rate = Σnumerator / Σdenominator` (4 decimals, half-up, `null` when Σdenominator = 0). It also reports
`matureCohortDays` / `cohortDays` and `mature` (true only when every day in the range is mature).

## Attribution columns on `biz_event_log`

| Column | Source | Use |
|---|---|---|
| `platform` | batch `platform` (`ios`/`android`/`wechat_mp`/`web`) | split metrics by client |
| `app_version` | batch `appVersion` | regressions per release |
| `region` | batch `region` (`CN`/`US`) | dual-region launch |
| `revision_no` | event `revisionNo` | content revision A/B and rollback checks |
| `entry_channel` | event `entryChannel`, falling back to batch | acquisition channel (share links get **no reward**; channel is for counting only) |
| `is_test_account` | server snapshot | exclusion |

The columns are written only while `feature.flag.platformMetrics = true`. Older jars, and a jar running with the flag
off, never reference them. Retention follows `biz_event_log` (`chengyin.retention.event-days`, default 365 days).

## Exclusion list (what is *not* counted)

- Test (`1`) and internal (`2`) accounts, including retroactive marks. TestFlight / debug builds are excluded at the
  event level.
- Unpaid, cancelled, expired or refunded (`payment_status = 4`) registrations, and fully refunded orders. Partially
  refunded orders still count.
- Rejected or pending refund applications. They do not appear in `v_qm_refund`.
- Route sessions with no server receipt. They do not count as a real start.
- Fraud is **not** modelled yet. The iOS report has an `exclusions.fraud` slot, and the server leaves it out (unknown)
  rather than sending 0. See the open questions in the lane report.
