# iPhone push notifications (APNs sender)

Lane be-apns-sender, 2026-12-22. Builds on `POST /api/device/push-token` ([device-push-token.md](device-push-token.md)).
Everything here is **off by default** and sends nothing until the owner switches it on (see the last section).

## What a person receives, and when

| Kind (`kind`) | Settings group | When it is written | Lock-screen text | Tap opens (`page`) | Dropped after |
|---|---|---|---|---|---|
| `BEFORE_START` | event reminders | The existing `beforeStartNotifyTask` (same run, same 24-hour window), but with its own push query `StartReminderPushSweep`: every non-deleted ticket of **any mode**; for an activity ticket the activity must be published, not deleted and not cancelled. Paid sign-ups, read in pages of 200. One per ticket and member. The WeChat reminder keeps its own `mode = 1` query. | title `<活动名>`; body `今天 19:30 开始 · <集合点名称>` or `明天 10:00 开始 · <集合点名称>` (no ` · …` without a meeting place name). Today/tomorrow are counted in the event's time zone (Asia/Shanghai) at the moment of **sending**. | `subpackageMember/order/order` | the start time: a reminder whose turn to send comes at or after the start is not sent (`SKIPPED`, `STARTED`) |
| `WAITLIST_OFFER` | event reminders | A waiting-list place or host reservation is offered (`ClubWaitlistServiceImpl`, same moment and same sentence as the in-app notice). | `候补名额通知` / `主持已接受预约` + the in-app sentence | `pages/activity/baoming/baoming?activityId=…&ticketId=…` | the offer deadline |
| `SIGNUP_SUCCESS` | orders | Payment confirmed for a sign-up (same transaction as the sign-up IM intent). | `报名成功`, `<活动名> 报名成功` | `subpackageMember/order/order` | 24 h |
| `REFUND` | orders | Refund reaches its final "money returned" state (same place as the refund IM/WeChat notice). | `退款已处理`, `退款 ¥x 已退回，到账时间以支付渠道通知为准。` | `subpackageMember/order/order` | 24 h |
| `IM_MESSAGE` | chat | A chat message becomes visible to the recipient (text, card, poll at send time). | body only: `<昵称或群名>发来一条消息` | `subpackageB/pages/im/chat/index?conversationId=…` (`&type=4` for groups) | 1 h |

No new timings: each push is written at the moment the existing in-app/WeChat notice for the same event is produced.

### Never on a lock screen

- The text of a chat message, image, card or poll. The outbox table has no column for it; the payload is built only from
  the stored nickname/group name and the fixed suffix `发来一条消息`.
- Device tokens, provider tokens and message text never appear in logs (logs carry outbox and token row ids only).

### Chat rules

A chat push is never written or sent:

- to the sender;
- to someone who muted the conversation;
- to someone who deleted the conversation (state before this message arrived, and again at send time);
- when either side has blocked the other, or the sender is blocked by the platform;
- for a message that is not visible yet (image waiting for content check, failed check, recalled or taken down);
- more than once per conversation and member every 30 seconds (database check under the conversation row lock), and
  every chat push carries `apns-collapse-id: im-<conversationId>` so a newer one replaces an older one;
- in a conversation that `ChatPushGate.conversationExcluded(conversationId)` excludes (see below).

The rules are checked twice: when the row is written (`ChatPushPlanner`) and right before sending
(`AppPushOutboxMapper.chatStillDeliverable` + `ChatPushGate`), so a mute, block, deletion or a request that is still
waiting, when any of these happens in between, still stops it.

### Message requests (PR #445) — no chat push until accepted

`ChatPushGate.conversationExcluded(conversationId)` (`chengyinhub-system/.../service/push/ChatPushGate.java`) is the
**one** place where a whole conversation is excluded from chat pushes. `ImServiceImpl.send` passes its answer to
`ChatPushPlanner.plan(..., conversationExcluded, ...)` (no rows written), and `ApnsPushSender` asks it again right
before sending (row finished as `SKIPPED` / `CHAT_CONVERSATION_EXCLUDED`).

Rule, already in force without #445: while the conversation's message request (`im_dm_request`, one row per single
chat, `status` `PENDING` / `ACCEPTED` / `DECLINED`) is **`PENDING` or `DECLINED`, no chat push at all** — neither the
stranger's request nor anything after it. `ACCEPTED`, or no request row, pushes as normal.

- Works whether or not #445 is merged. The gate first checks `information_schema.tables` for `im_dm_request` in the
  current schema (cached 10 min when present, 60 s when absent); without the table nothing is excluded and the table
  is never queried. With the table it runs `select count(1) from im_dm_request where conversation_id = ? and status in
  ('PENDING','DECLINED')` (unique key on `conversation_id`).
- Independent of `feature.flag.imMessageRequests`: a request row that is not accepted keeps the conversation quiet
  even if the flag is switched off later (conservative).
- A failed query is never read as "allowed": on write the chat push is skipped (sending the message is unaffected),
  on send the row is retried later.
- #445's `afterSend` writes the `PENDING` row inside the same `send` transaction before the push row is planned, so
  the first request message is excluded at write time.

**What the second PR to merge must do** (whichever of #445 / #474 merges last): nothing in Java or SQL is required.
It must keep `ChatPushGate` as the only exclusion point — do not add a request check to `ChatPushPlanner` or
`ImServiceImpl` separately — and, if #445 renames `im_dm_request` or its statuses, change the two statements
`countDmRequestTable` / `countDmRequestNotAccepted` in `AppPushOutboxMapper.xml` in the same PR and keep
`ApnsPushOutboxMySqlIT.chatPushGateWorksWithAndWithoutTheMessageRequestTable` green (it creates the table with
#445's columns). Optional after both are in: replace the `information_schema` check with a direct query.
Images are not pushed when their content check later passes (not in this change).

## Payload

Keys the app already reads: `page` (`MPNotificationTapRouter.routeKeys`). Everything else is standard APNs.

Reminder before an event (`BEFORE_START`):

```json
{
  "aps": {
    "alert": { "title": "外滩夜行", "body": "今天 19:30 开始 · 外滩观景台" },
    "sound": "default",
    "category": "event.start"
  },
  "page": "subpackageMember/order/order",
  "activityId": "21",
  "ticketId": "31"
}
```

Other event / order pushes:

```json
{
  "aps": { "alert": { "title": "退款已处理", "body": "退款 ¥12.50 已退回，到账时间以支付渠道通知为准。" }, "sound": "default" },
  "page": "subpackageMember/order/order"
}
```

Chat:

```json
{
  "aps": {
    "alert": { "body": "小王发来一条消息" },
    "sound": "default",
    "category": "im.message.reply",
    "thread-id": "im-55"
  },
  "page": "subpackageB/pages/im/chat/index?conversationId=55",
  "conversationId": "55"
}
```

| Key | Type | Meaning |
|---|---|---|
| `page` | string | Mini-program page path, routed by `MPNotificationTapRouter` / `PushTapRouter` (all paths above are already in `MiniProgramPageLink`). |
| `conversationId` | string (digits) | Chat pushes only. The conversation a tap opens. |
| `activityId` | string (digits) | `BEFORE_START` only, and only when the ticket belongs to an activity (`oms_ticket.owner_type = 2`, the id is `owner_id`). A ticket that belongs to a topic has no activity id and the key is left out. For the app's meeting place, 导航过去 and 打开票. |
| `ticketId` | string (digits) | `BEFORE_START` only. The ticket (`oms_ticket.id`). |
| `aps.category` | string | `im.message.reply` on chat pushes; on the reminder before an event (`BEFORE_START`) `event.start` when the payload has `activityId`, `ticket.start` when it has none (a topic ticket). No other push has one. |
| `aps.thread-id` | string | `im-<conversationId>`, groups one conversation in Notification Center. |

HTTP headers sent to Apple: `apns-topic` = the stored `bundleId`, `apns-push-type: alert`, `apns-priority: 10`,
`apns-expiration` = the row's "dropped after" time, `apns-collapse-id: im-<conversationId>` on chat pushes.

### Reminder text (`BEFORE_START`)

- Title: the event name — the sign-up's own `cms_registration.activity_title`; if that is blank, the activity's name (`cms_activity.name`, ticket `owner_type = 2`) or the topic's name (`cms_topic.name`, `owner_type = 1`); only then the ticket name (`oms_ticket.name`, e.g. `早鸟票`). At most 64 characters; longer names are cut and end with `…`. The WeChat template keeps its own wording.
- Body: `今天 HH:mm 开始` or `明天 HH:mm 开始` (within the 24-hour window it is always one of the two), plus ` · <集合点名称>` when the ticket has a meeting place (`oms_ticket.meeting_point`, at most 30 characters, cut with `…`).
- Worked out when the push is **sent**, not when it is queued, in Asia/Shanghai (`BeforeStartText.EVENT_ZONE`). A reminder queued at 23:50 and sent at 00:05 says `今天`, not `明天`.
- Members who switched off event reminders get nothing. The WeChat subscribe-message template for the same reminder is unchanged.
- Which tickets: the push uses `AppPushOutboxMapper.selectStartReminderTickets` (any `mode`, `del_flag = 0`, start within the next 24 h; `owner_type = 2` needs `cms_activity` `status = 1`, `publish_status = 1`, `del_flag = 0`, `cancel_time is null`). The WeChat reminder still uses `OmsTicketMapper.selectTeamFormedStartingSoon` (`mode = 1`) and is unchanged, so a `mode = 1` ticket gets both, every other ticket only the push. Tickets and sign-ups are read in id order in pages of 200; a failing row is skipped and the rest continue. It runs only when `beforeStartNotifyTask` runs (its sys_job must be active) and `feature.flag.apnsPush` is on.

### Category the app registers

| Identifier | Used on | Expected actions |
|---|---|---|
| `im.message.reply` | chat pushes | no actions: the app deliberately offers no reply from the lock screen. A tap opens the conversation (`page` / `conversationId`), where the normal `POST /api/im/send` is used. The identifier stays `im.message.reply`. |
| `event.start` | the reminder before an event | the app decides, for example opening the ticket or the route. All of them open the app; there is no push-specific route. |
| `ticket.start` | the reminder before an event whose ticket belongs to a topic (no `activityId`) | same as `event.start` but without navigation to a meeting place; iOS fixes the buttons per category, so this needs its own identifier. Everything else in the payload is the same. |

## Routes

All need a signed-in member (`Authorization` session header); the member always comes from the session. Errors keep
the `AjaxResult` envelope with `data.reasonCode`.

### `POST /api/device/push-token/revoke`

Sign-out. Body is exactly the registration body (`token`, `environment`, `bundleId`; any other key → 400
`INVALID_BODY`). Deletes that token **only if it belongs to the signed-in member**; it works with
`feature.flag.devicePushToken` off. The answer does not say whether a row existed.

```json
{ "code": 200, "msg": "操作成功", "data": { "revoked": true } }
```

Registering the same token again (`POST /api/device/push-token`) stores it again.

### `GET /api/device/push-preferences`

```json
{ "code": 200, "msg": "操作成功", "data": { "eventReminders": true, "orders": true, "chat": true } }
```

No row = everything on.

### `POST /api/device/push-preferences`

Partial update; only the three boolean keys above, at least one. Returns the full set.

```json
{ "chat": false }
```

`400 INVALID_BODY` for unknown keys, non-boolean values or an empty body. The switches are checked when sending.
(`community_notification_preference` was not reused: it holds community interaction/mention/follow notices, a
different contract.)

## Token lifecycle

A stored token is always `ACTIVE`. No unused device identifier is kept.

| The row is deleted by | When |
|---|---|
| sign-out | `POST /api/device/push-token/revoke` |
| the sender | Apple answered 410, or 400 `BadDeviceToken` / `DeviceTokenNotForTopic`. Only if the token was not registered again after the time Apple reports (410 `timestamp`; for 400 the moment of sending). |
| account deletion | `AccountDeregistrationServiceImpl`, together with every outbox row and the switches of that member |
| joining two accounts | `AccountLinkService`, the same three kinds of rows of the account that is closed. The phone signs in again and registers its token for the kept account. |

## How it works

- `app_push_outbox` (migration `migration_20261222_apns_push_outbox.sql`): business code writes one row inside its
  own transaction through `PushOutboxService`, in a savepoint; if that write fails, only the savepoint is rolled back
  and the business transaction continues. A rolled-back business transaction leaves no row. `event_key` is unique, so
  one event is pushed once (`refund:<id>`, `signup:<registrationId>`, `before-start:<ticketId>:<memberId>`,
  `waitlist-offer:<entryId>:<deadline>`, `im:<messageId>:<memberId>`).
- `apnsPushSenderTask.run()` (sys_job, every 15 s, **paused**) runs only on the scheduler leader. Each run claims
  batches of 20 due rows with `FOR UPDATE SKIP LOCKED` and a one-time claim token per batch (2-minute lease), in a
  short transaction with no network call, and keeps claiming the next batch while rows are due and the run is younger
  than 30 s. The rows of a batch are sent in parallel, at most 8 at a time (`ApnsPushSender.PARALLEL`, fixed; one
  HTTP/2 connection multiplexes them), and each row is finished with a compare-and-set on its own batch's token.
  Two servers never send the same row. Order inside one conversation does not matter (collapse id).
- Time limits that keep a run inside the lease: one Apple request is hard-capped at 10 s including the body
  (`ApnsClient`, `sendAsync` + cancel); no new Apple request starts after 45 s, and the rows still in hand are put
  back at once (`PENDING`, due now, tokens already sent kept on the row, so nobody gets it twice). Worst case a run ends
  at 45 s + 2 × 10 s = 65 s, well inside the 120 s lease of any batch it claimed.
- Shutdown (`@PreDestroy`): stops claiming and starting requests, puts back every row in hand (`SHUTDOWN`, due now),
  waits up to 25 s for requests in flight, then stops the 8 worker threads. Nothing is lost; a row still `SENDING`
  after a crash is re-claimed when its lease ends.
- Measured against the local fake APNs with a 100 ms answer time: 200 rows in 3.3 s, about 3,600 per minute
  (previously at most 80 per minute: 20 rows every 15 s). Real throughput depends on Apple's answer time.
- Each row goes to every `ACTIVE` token of the member whose `bundleId` is on the configured list. `SANDBOX` tokens go to
  `api.sandbox.push.apple.com`, `PRODUCTION` tokens to `api.push.apple.com`. Tokens that already accepted are recorded
  on the row and are not sent again on a retry.
- 429, 5xx, timeouts and lost connections: retry after 30 s, 60 s, 120 s … (max 30 min), at most 6 attempts. Other
  4xx: no retry. 403 `ExpiredProviderToken`/`InvalidProviderToken`: re-sign once, then retry later.
- Rows past their "dropped after" time become `EXPIRED` and are never sent. Finished rows are deleted after 7 days.
- HTTP/2 with the JDK `HttpClient`; ES256 provider token signed with the JDK (`SHA256withECDSAinP1363Format`),
  reused for 50 minutes. No new dependency.

States: `PENDING` → `SENDING` → `SENT` | `FAILED` | `SKIPPED` (`PREFERENCE_OFF`, `NO_TOKEN`, `CHAT_NOT_DELIVERABLE`,
`CHAT_CONVERSATION_EXCLUDED`) | back to `PENDING` (`LEASE_RELEASE`, `SHUTDOWN`: due now; retry reasons: backed off) |
`EXPIRED` (`EXPIRED`, or `EXPIRED_NOT_CONFIGURED` while the key was missing).

## Switching it on

What the owner provides (by name only; none of it goes into this repository):

| Setting | Content |
|---|---|
| `chengyin.push.apns.key-file` | path on the application server to the APNs auth key (`.p8`, PKCS#8) |
| `chengyin.push.apns.key-id` | the key's 10-character Key ID |
| `chengyin.push.apns.team-id` | the 10-character Team ID |
| `chengyin.push.apns.bundle-ids` | comma-separated bundle ids allowed as `apns-topic` (the app's own) |

Empty or invalid ⇒ nothing is sent. Rows are not lost silently: each run logs which setting names are missing, how
many rows are waiting and how many expired (`EXPIRED_NOT_CONFIGURED`).

Order:

1. Apply `migration_20261219_device_push_token.sql`, then `migration_20261222_apns_push_outbox.sql` (both before the
   jar; account deletion removes rows from these tables). Production needs the owner's approval.
2. Deploy the jar and set the four `chengyin.push.apns.*` settings. Restart.
3. Switch on `feature.flag.devicePushToken` so iOS registers tokens (app side must also admit the route).
4. Resume the sys_job `APNs 推送发送` (`apnsPushSenderTask.run()`).
5. Switch on `feature.flag.apnsPush`. From now on business events write rows and the job sends them.

Switching off: set `feature.flag.apnsPush` to `false` (nothing new is written, nothing is sent), then pause the job.
