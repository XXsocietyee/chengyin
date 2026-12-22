# iPhone push notifications (APNs sender)

Lane be-apns-sender, 2026-12-22. Builds on `POST /api/device/push-token` ([device-push-token.md](device-push-token.md)).
Everything here is **off by default** and sends nothing until the owner switches it on (see the last section).

## What a person receives, and when

| Kind (`kind`) | Settings group | When it is written | Lock-screen text | Tap opens (`page`) | Dropped after |
|---|---|---|---|---|---|
| `BEFORE_START` | event reminders | The existing `beforeStartNotifyTask` sweep (tickets starting within 24 h, paid sign-ups). One per ticket and member. | title `活动即将开始`, body `<活动名> 即将开始，请准时到场` | `subpackageMember/order/order` | the start time |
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
  every chat push carries `apns-collapse-id: im-<conversationId>` so a newer one replaces an older one.

The rules are checked twice: when the row is written (`ChatPushPlanner`) and right before sending
(`AppPushOutboxMapper.chatStillDeliverable`), so a mute, block or deletion that happens in between still stops it.
Images are not pushed when their content check later passes (not in this change).

## Payload

Keys the app already reads: `page` (`MPNotificationTapRouter.routeKeys`). Everything else is standard APNs.

Event / order:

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
| `conversationId` | string (digits) | Chat pushes only. The conversation to reply into. |
| `aps.category` | string | `im.message.reply` on chat pushes only. |
| `aps.thread-id` | string | `im-<conversationId>`, groups one conversation in Notification Center. |

HTTP headers sent to Apple: `apns-topic` = the stored `bundleId`, `apns-push-type: alert`, `apns-priority: 10`,
`apns-expiration` = the row's "dropped after" time, `apns-collapse-id: im-<conversationId>` on chat pushes.

### Category the app registers

| Identifier | Used on | Expected actions |
|---|---|---|
| `im.message.reply` | chat pushes | a `UNTextInputNotificationAction` (reply). The reply is sent with the normal `POST /api/im/send` (`conversationId` from the payload, `msgType` 1, a fresh `clientMessageId`); there is no push-specific send route. |

## Routes

All need a signed-in member (`Authorization` session header); the member always comes from the session. Errors keep
the `AjaxResult` envelope with `data.reasonCode`.

### `POST /api/device/push-token/revoke`

Sign-out. Body is exactly the registration body (`token`, `environment`, `bundleId`; any other key → 400
`INVALID_BODY`). Marks that token `REVOKED` **only if it belongs to the signed-in member**; it works with
`feature.flag.devicePushToken` off. The answer does not say whether a row existed.

```json
{ "code": 200, "msg": "操作成功", "data": { "revoked": true } }
```

Registering the same token again (`POST /api/device/push-token`) makes it `ACTIVE` again.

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

| Status | Set by |
|---|---|
| `ACTIVE` | registration (also re-activates) |
| `REVOKED` | `POST /api/device/push-token/revoke` |
| `INACTIVE` | Apple answered 410, or 400 `BadDeviceToken` / `DeviceTokenNotForTopic`. Only if the token was not registered again after the time Apple reports (410 `timestamp`; for 400 the moment of sending). |
| (row deleted) | account deletion (`AccountDeregistrationServiceImpl`), together with every outbox row and the switches of that member |

## How it works

- `app_push_outbox` (migration `migration_20261222_apns_push_outbox.sql`): business code writes one row inside its
  own transaction through `PushOutboxService`, in a savepoint; if that write fails, only the savepoint is rolled back
  and the business transaction continues. A rolled-back business transaction leaves no row. `event_key` is unique, so
  one event is pushed once (`refund:<id>`, `signup:<registrationId>`, `before-start:<ticketId>:<memberId>`,
  `waitlist-offer:<entryId>:<deadline>`, `im:<messageId>:<memberId>`).
- `apnsPushSenderTask.run()` (sys_job, every 15 s, **paused**) runs only on the scheduler leader. It claims up to 20
  due rows with `FOR UPDATE SKIP LOCKED` and a one-time claim token (2-minute lease), sends outside any transaction,
  and finishes each row with a compare-and-set on that token. Two servers never send the same row.
- Each row goes to every `ACTIVE` token of the member whose `bundleId` is on the configured list. `SANDBOX` tokens go to
  `api.sandbox.push.apple.com`, `PRODUCTION` tokens to `api.push.apple.com`. Tokens that already accepted are recorded
  on the row and are not sent again on a retry.
- 429, 5xx, timeouts and lost connections: retry after 30 s, 60 s, 120 s … (max 30 min), at most 6 attempts. Other
  4xx: no retry. 403 `ExpiredProviderToken`/`InvalidProviderToken`: re-sign once, then retry later.
- Rows past their "dropped after" time become `EXPIRED` and are never sent. Finished rows are deleted after 7 days.
- HTTP/2 with the JDK `HttpClient`; ES256 provider token signed with the JDK (`SHA256withECDSAinP1363Format`),
  reused for 50 minutes. No new dependency.

States: `PENDING` → `SENDING` → `SENT` | `FAILED` | `SKIPPED` (`PREFERENCE_OFF`, `NO_TOKEN`, `CHAT_NOT_DELIVERABLE`) |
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
