# Usage data switch (analytics opt-out)

Status: draft, 2026-12-22. Server side of the "usage data" switch in the app's privacy settings.

## What it does

A signed-in member can turn usage data off. While it is off, the server throws away that member's
usage events **before anything is written** and still answers as if they were stored, so old app
versions empty their queue instead of retrying for ever.

## Routes

Both routes need the normal member token. They only ever read or write the caller's own row; any
member id in the body is ignored.

### `POST /api/privacy/analytics/state`

No body.

```json
{ "code": 200, "data": { "enabled": true, "changedAt": null, "source": "DEFAULT" } }
```

| field | meaning |
|---|---|
| `enabled` | `true` = usage events are collected, `false` = they are dropped |
| `changedAt` | when the member last really changed the switch; `null` if never |
| `source` | `DEFAULT` = the member never chose, the server default applies; `MEMBER` = the member's own choice |

### `POST /api/privacy/analytics/set`

```json
{ "enabled": false }
```

Answers with the same `data` as `/state`, after the change. Setting the same value again does not
move `changedAt`. Limited to 20 calls per minute per member.

### Errors

Errors have `code` 500 and a machine-readable `errorCode`:

| `errorCode` | when | what the app should do |
|---|---|---|
| `ANALYTICS_LOGIN_REQUIRED` | no valid member session | keep the choice on the phone, send it after sign-in |
| `ANALYTICS_ENABLED_REQUIRED` | body missing, or `enabled` is not a JSON `true`/`false` | fix the request |
| `ANALYTICS_PREFERENCE_UNAVAILABLE` | the server could not read or save the switch | show "not saved", retry later; do not show the new value as saved |

## What the server does with events (`POST /api/analytics/events/batch`)

The batch is validated exactly as today (event names, keys, sizes, sensitive properties). Then:

1. **Switch off:** every event in the batch is dropped. Nothing goes into `biz_event_log`, and the
   recommendation profile is not updated. The answer is `{"accepted": <number of events sent>}`,
   which is what both apps already use to empty their queue.
2. **Switched back on:** events whose `occurredAt` is earlier than the moment the switch was turned
   back on are dropped (they were collected on the phone while it was off, or before the choice).
   Events after that moment are stored as today. Dropped events still count in `accepted`.
3. **Switch cannot be read** (database error, table missing): the whole batch is dropped, never stored.
4. **Never chosen:** the server default applies (see below).

The check runs twice: once in the controller (so an opted-out member's batch does no business reads
at all) and again inside the write transaction (`AnalyticsEventServiceImpl.recordBatch`). Both are
plain reads without a lock, so turning the switch off never waits for anyone's event traffic; a
batch that was already being written at the very moment of switching off may still finish, and
every batch after that is dropped. This works for every app and version, because it is decided on the
server from the member id in the session, not from anything the app sends.

## Default

One configuration value: `privacy.analytics.default-enabled` (environment
`CHENGYIN_ANALYTICS_DEFAULT_ENABLED`), default `true`, which keeps today's behaviour for every member
who has never chosen. Setting it to `false` makes "never chosen" mean "off" for everyone at once; the
members who chose keep their choice.

**Open legal question:** whether the default may be "on" for users in mainland China (PIPL) and in
California (CCPA/CPRA) must be confirmed by the lawyer before release. Nothing in the code needs to
change for either answer; only the configuration value.

## Guests

The server already refuses usage events without a member session (`行为采集需要登录`), so there is
nothing for a guest to switch off on the server. The app must:

- keep a guest's choice on the phone and **stop sending** events while it is off (do not queue them
  for later);
- after sign-in, **send the choice** with `/api/privacy/analytics/set` before sending any queued events,
  so the server knows about it. If the guest had turned it off, the queue on the phone must be
  emptied, not sent.

## Which data is "usage data"

| Table | Treated as | Why |
|---|---|---|
| `biz_event_log` (all events from `/api/analytics/events/batch`, incl. `client_perf`, funnel events like `checkout_open`, `pay_start`, and the client copies `signup_submit` / `payment_success`) | usage data, **dropped** | the app's observations of what a person looked at or tapped |
| `tms_browse_record` (the server logs a member's view of an activity or topic detail page) | usage data, **not written** | same switch, checked in `TmsBrowseRecordServiceImpl.insertTmsBrowseRecord`; the public view counts then simply do not include this member |
| `member_interest_profile` (updated from stored events) | usage data, **not updated** | derived only from the dropped events |
| `biz_funnel_daily` (and the `v_qm_*` views proposed in draft PR #416) | usage data, **less input** | aggregated from `biz_event_log`; an opted-out member simply does not appear |
| `cms_registration`, `oms_order`, `refund_application`, payment facts (`wx_pay_*`, `wx_verified_payment_fact`), tickets, points | needed to work, **kept** | orders, payments and refunds are the service itself; reports of real purchases read these, not the events |
| `sys_logininfor`, `sys_oper_log`, `business_audit_event`, risk and abuse records | needed to work, **kept** | security and audit |
| `consent_record` | needed to work, **kept** | proof of what the person agreed to |

The client `payment_success` event is only a copy of a payment the server already knows from
`cms_registration`; dropping it loses no money facts.

## Account deletion

`member_analytics_preference` is deleted in the same step that deletes the member's addresses and
identity record (`AccountDeregistrationServiceImpl.executeOne`). Tested in
`AccountDeregistrationServiceImplTest` and in the real-MySQL `P0DeregistrationMySqlIT`.

## Storage

Table `member_analytics_preference` (`member_id` primary key, `enabled`, `changed_at`), created by
`chengyinhub-admin/sql/migration_20261222_analytics_opt_out.sql` (undo steps in its header).
No row = the member never chose.

## Not covered

- Events already stored before the member turned the switch off are not deleted. Retention clean-up
  (`dataRetentionCleanupTask`) removes them on its normal schedule. Whether opt-out must also delete
  past events is a question for the lawyer.
- The switch is not written to `consent_record`. If the lawyer wants a full history of changes
  (not only the latest), that is a follow-up.
