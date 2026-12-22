# Usage data switch (analytics opt-out)

Status: draft, 2026-12-22. Server side of the "usage data" switch in the app's privacy settings.

## What it does

A signed-in member can turn usage data on or off. While it is off, the server throws away that
member's usage events **before anything is written** and still answers as if they were stored, so old
app versions empty their queue instead of retrying for ever.

**In the iPhone app, usage data is off until the person turns it on (opt-in).** In the mini-program it
stays on for now for people who never chose. A choice the person made applies on every device.

## Routes

Both routes need the normal member token. They only ever read or write the caller's own row; any
member id in the body is ignored.

### `POST /api/privacy/analytics/state`

No body. The answer is for the **calling session**: for a person who never chose, an iPhone app
session gets

```json
{ "code": 200, "data": { "enabled": false, "changedAt": null, "source": "DEFAULT" } }
```

and a mini-program session gets `"enabled": true` with the same `changedAt` and `source`.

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

**Turning it off also deletes what was worked out from earlier usage data**, in the same database
transaction as the switch itself: the person's interest profile (`member_interest_profile`) and
their personal recommendation scores (`recommendation_score_daily`). If either delete fails, the whole
call fails with `ANALYTICS_PREFERENCE_UNAVAILABLE` and the switch stays as it was. Both are rebuilt by
the daily job from new events after the person turns it back on. The stored events themselves
(`biz_event_log`, `tms_browse_record`) are not deleted at that moment (see "Not covered").

## Recommendations while usage data is off

While the server may not use a person's usage data (they turned it off, or they are in an iPhone app
session and never turned it on, or the switch cannot be read), **recommendations are not personal**:
`/api/recommendation/list` answers with the general list that everyone gets (newest public topics or
activities) and does not read that person's scores. The daily recommendation job also skips everyone
whose switch is off. In the mini-program, a person who never chose still gets personal recommendations
for now, because the mini-program default is "on".

There is one interest profile per person, not one per device. So when someone turns usage data
**off in the iPhone app**, the profile built from their mini-program use is deleted too, and they get
the general list **in the mini-program as well**. A person who never chose keeps their profile and
personal list in the mini-program, and gets the general list only in the app.

## Joining accounts

When a mini-program account and an app account of the same person are joined
(`AccountLinkService.join`), the choice moves to the kept account in the same transaction: if only the
retired account chose, the kept account gets that choice ("on" counts from the moment of joining, so
older queued events are not accepted); if both chose, **"off" wins**, and the kept account's profile
and scores are deleted as with `/set false`. A row in this table alone does not make an account count
as "has data", so it never blocks joining.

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
4. **Never chosen:** the default for the session's sign-in channel applies (see below). In the iPhone
   app that means: dropped, `accepted` = batch size.

The check runs twice: once in the controller (so an opted-out member's batch does no business reads
at all) and again inside the write transaction (`AnalyticsEventServiceImpl.recordBatch`). Both are
plain reads without a lock, so turning the switch off never waits for anyone's event traffic; a
batch that was already being written at the very moment of switching off may still finish, and
every batch after that is dropped. This works for every app and version, because it is decided on the
server from the member id in the session, not from anything the app sends.

## Default

Two configuration values, chosen by the channel the **session** was signed in from
(`LoginAppUser.loginChannel`, written by the server at sign-in, never taken from the app):

| Session | Setting (environment) | Default |
|---|---|---|
| iPhone app (`IOS_APP`) | `privacy.analytics.default-enabled-app` (`CHENGYIN_ANALYTICS_DEFAULT_ENABLED_APP`) | `false`: not collected until the person turns it on |
| mini-program (`MINI_PROGRAM`) and old sessions without a channel | `privacy.analytics.default-enabled-mini` (`CHENGYIN_ANALYTICS_DEFAULT_ENABLED_MINI`) | `true` for now (today's behaviour) |
| channel cannot be read, or a value the server does not know | treated as the iPhone app | not collected |

- A choice the person made (a row in `member_analytics_preference`) always wins, on every device: "on"
  in the app also collects in the mini-program, "off" in the mini-program also stops the app.
- Turning it on starts collection from that moment; events that happened earlier (queued on the phone
  before consent) are dropped.
- The live mini-program has no switch yet. Whether `default-enabled-mini` also becomes `false` is still
  being decided; it is one value, so changing it changes all mini-program sessions at once.
- The channel is passed in by the code that holds the session: the event batch
  (`ApiAnalyticsController`), `/api/privacy/analytics/state`, and the activity detail page that writes
  `tms_browse_record` (`ApiActivityController`, via `ITmsBrowseRecordService.recordMemberView`). The topic
  detail page only reads view counts and writes nothing.
- Known gap in master's channel tagging: a phone-number sign-in through the generic phone endpoint (also
  used by web registration) creates a session without a channel, so it gets the mini-program default.
  The app's own phone, Apple and WeChat-app sign-ins are tagged `IOS_APP`.

### What gets no app data without consent

Because app sessions without consent write nothing, these get no data from those people:

- **funnels and event reports** built from `biz_event_log` (`biz_funnel_daily`, the client-observed steps of the route funnel such as
  `detail_view` and `checkout_open`, community qualified-view counts, and the `v_qm_*` views proposed in #416);
- **recommendations**: `member_interest_profile` is not updated from their events, so their
  recommendations are not personalised;
- **merchant and organiser view counts**: the activity and topic view counts are counted from
  `tms_browse_record`, so views by these people are not counted.

Orders, payments, tickets and refunds are not affected; reports of real purchases read those tables.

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
| `tms_browse_record` (the server logs a member's view of an activity detail page) | usage data, **not written** | same switch and channel default, checked in `TmsBrowseRecordServiceImpl.recordMemberView`; the public view counts then simply do not include this member |
| `member_interest_profile` (updated from stored events) | usage data, **not updated; deleted when switched off** | derived only from usage events |
| `recommendation_score_daily` (personal scores from the daily job) | usage data, **not read while off; deleted when switched off** | computed from `member_interest_profile` |
| `biz_funnel_daily` (and the `v_qm_*` views proposed in draft PR #416) | usage data, **less input** | aggregated from `biz_event_log`; an opted-out member simply does not appear |
| `cms_registration`, `oms_order`, `refund_application`, payment facts (`wx_pay_*`, `wx_verified_payment_fact`), tickets, points | needed to work, **kept** | orders, payments and refunds are the service itself; reports of real purchases read these, not the events |
| `sys_logininfor`, `sys_oper_log`, `business_audit_event`, risk and abuse records | needed to work, **kept** | security and audit |
| `consent_record` | needed to work, **kept** | proof of what the person agreed to |

The client `payment_success` event is only a copy of a payment the server already knows from
`cms_registration`; dropping it loses no money facts.

## Account deletion

`member_analytics_preference` and `recommendation_score_daily` are deleted by `AccountFootprintEraser`
(next to `member_interest_profile`, which it already deleted), so accounts merged into the deleted one
are covered too. Before this PR nothing deleted `recommendation_score_daily` on account deletion. The
one-off cleanup for already-deleted accounts (`_deploy_deregister_footprint_cleanup_20261222.sql`) has
the same two steps. Tested in `AccountFootprintErasureTest` (H2) and `AccountFootprintErasureMySqlIT`
(real MySQL, also checks that the cleanup script and the live deletion end the same).

## Storage

Table `member_analytics_preference` (`member_id` primary key, `enabled`, `changed_at`), created by
`chengyinhub-admin/sql/migration_20261222_analytics_opt_out.sql` (undo steps in its header).
No row = the member never chose.

## Not covered

- Events already stored before the member turned the switch off (`biz_event_log`, `tms_browse_record`) are not deleted; only the profile and scores derived from them are. Retention clean-up
  (`dataRetentionCleanupTask`) removes them on its normal schedule. Whether opt-out must also delete
  past events is a question for the lawyer.
- The switch is not written to `consent_record`. If the lawyer wants a full history of changes
  (not only the latest), that is a follow-up.
