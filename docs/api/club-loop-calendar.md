# Club loop · club calendar feed (ICS) and calendar list (be-clubs)

Contract for the iOS lanes. Prototype: `chein-app` branch `proto/bets-clubs-creators`,
`proto/pages/zz-bets-clubs/event.js` → page `club-calendar` (states `normal`, `subscribed`, `empty`), the `cal-sub`
sheet (Subscribe / webcal) and the "添加到日历" action sheet on `club-event`.

- **Feature flag:** `feature.flag.clubCalendarFeed` in `sys_config`. If the row is missing or isn't `true`/`1`,
  every endpoint answers `404`; the ICS endpoint answers a real HTTP 404. Clients read `clubCalendarFeed` from
  `POST /api/config/features`.
- **Dependency:** this feature is stacked on the RSVP feature (`docs/api/club-loop-rsvp.md`, PR #418). Calendar
  entries carry `myResponse`, past entries carry photo counts, and the "all my clubs" feed also includes public
  events you answered Going or Interested.
- **Visibility:** the same rule as the existing month calendar (`ClubCalendarMapper`): approved and published, parent
  topic live, and the members-only topic gate. Cancelled events are still returned, flagged, so subscribed calendars
  mark them cancelled instead of silently dropping them.
- **Times:** ISO-8601 in UTC plus an IANA `timezone`: the event's own zone (`cms_activity.timezone`), else its
  series' zone, else `null` (an invalid stored value counts as missing; the server never guesses from the club). The
  ICS uses UTC `DTSTART`/`DTEND` only, so it doesn't depend on `VTIMEZONE` and works the same in cn and us
  calendars; subscribed calendars show each event in the subscriber's own zone. See **Time zones** at the end.
- **Envelope:** `AjaxResult`. Errors carry `data.reason`.

## 1. Subscribe — `POST /api/club/calendar/feed/subscribe` (login)

Used by the "订阅" pill and the `cal-sub` sheet.

```json
{ "clubId": 77, "rotate": false }
```
- Leave out `clubId` (or send `null`) to subscribe to **all my clubs**: clubs I own, clubs where I'm an active
  member, and public events I answered Going or Interested.

First call, or `rotate: true`:
```json
{ "clubId": 77, "scope": "CLUB", "subscribed": true, "createdAt": "2026-12-18T09:00:00Z", "lastFetchedAt": null,
  "issued": true, "token": "q3V…32 chars…", "path": "/api/club/calendar/feed/q3V….ics" }
```
Repeat call while a subscription is active:
```json
{ "clubId": 77, "scope": "CLUB", "subscribed": true, "createdAt": "2026-12-18T09:00:00Z",
  "lastFetchedAt": "2026-12-18T15:00:00Z", "issued": false, "token": null, "path": null }
```
- **Token storage:** the token is 192 random bits in base64url (32 characters). Only its SHA-256 is stored, so the
  plain token is returned **once**. The client builds the subscription URLs from its own API base:
  `webcal://<api-host><path>` (Apple and Outlook) or `https://<api-host><path>` (Google "From URL"). The same URL
  works in cn and us; there's no WeChat dependency.
- **Repeat calls:** subscribing again never reveals or breaks the active feed. To show the link again on another
  device, call with `rotate: true`; the old URL stops working at once.
- **Idempotency:** each member has one feed per scope (`UNIQUE(member_id, club_key)`).

Errors: `403 MEMBERS_ONLY` (members-only club and the caller isn't a member), `404 CLUB_NOT_FOUND`,
`409 FEED_CHANGED` (a concurrent rotate; retry), `422 CLUB_INVALID`.

## 2. Status — `POST /api/club/calendar/feed/status` (login)

```json
{ "clubId": 77 }
```
```json
{ "clubId": 77, "scope": "CLUB", "subscribed": true, "createdAt": "2026-12-18T09:00:00Z",
  "lastFetchedAt": "2026-12-18T15:00:00Z" }
```
Drives the `subscribed` state ("已订阅 · 新活动会自动出现在你的日历里"). `lastFetchedAt` is written at most once an hour.

## 3. Revoke — `POST /api/club/calendar/feed/revoke` (login)

```json
{ "clubId": 77 }
```
```json
{ "clubId": 77, "revoked": true, "subscribed": false }
```
- Only the caller's own row is touched (`WHERE member_id = ? AND club_key = ?`).
- Calling it again returns `revoked: false`.
- The next fetch by the calendar app gets HTTP 404. Subscribing again issues a new token.

## 4. ICS feed — `GET /api/club/calendar/feed/{token}.ics` (no login; the token is the credential)

- **Response:** `200 text/calendar; charset=utf-8` with `Cache-Control: private, max-age=900`. Feeds also carry
  `REFRESH-INTERVAL` / `X-PUBLISHED-TTL` of 6 hours.
- **Failures:** HTTP `404` with an empty body when the flag is off, or the token is malformed, unknown, revoked or
  rotated. A club feed also turns 404 once the subscriber can no longer see that club (for example, they left a
  members-only club). Every feed also turns 404 once the subscriber has deregistered (`ums_member.del_flag = 2`) or
  the member row is gone. Account deletion deletes the member's `club_calendar_feed` rows as well
  (`AccountFootprintEraser`). The endpoint is rate-limited to 120 requests a minute per IP.
- **Window:** from 30 days ago to 180 days ahead, at most 500 events.

```
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Chengyin//Club Calendar//ZH
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:外滩夜行俱乐部
REFRESH-INTERVAL;VALUE=DURATION:PT6H
X-PUBLISHED-TTL:PT6H
BEGIN:VEVENT
UID:club-event-501@chengyin
DTSTAMP:20261218T090000Z
SEQUENCE:…
DTSTART:20261220T113000Z
DTEND:20261220T133000Z
SUMMARY:外滩夜行 · 周五夜游
LOCATION:外白渡桥北堍\, 黄浦区中山东一路
DESCRIPTION:外滩夜行俱乐部
STATUS:CONFIRMED
END:VEVENT
END:VCALENDAR
```
- `UID` is stable per activity, so updates replace the event instead of duplicating it. `SEQUENCE` rises with the
  activity's update time.
- An event with no end time is shown as 2 hours long.
- Lines use CRLF and are folded at 75 octets. Text is escaped per RFC 5545.
- No coordinates, member data or contact details are included.

## 5. Calendar list — `POST /api/club/calendar/events` (login)

Used by `club-calendar`: the "接下来" (upcoming) rows with your RSVP pill, and past events with photo counts.

```json
{ "clubId": 77, "range": "UPCOMING", "limit": 20 }
```
```json
{
  "clubId": 77, "range": "UPCOMING", "truncated": false,
  "items": [
    { "activityId": 501, "title": "外滩夜行 · 周五夜游", "clubId": 77, "clubName": "外滩夜行俱乐部",
      "startAt": "2026-12-20T11:30:00Z", "endAt": "2026-12-20T13:30:00Z", "timezone": "Asia/Shanghai",
      "placeName": "外白渡桥北堍", "myResponse": "GOING", "cancelled": false }
  ]
}
```
- **`range`:** `UPCOMING` means now to 365 days ahead, soonest first. `PAST` means the last 365 days, newest first,
  and each item adds `photoCount` (approved, visible photo-wall photos).
- **`limit`:** 1–50, default 20. `truncated: true` means more exist.
- Leave out `clubId` to get the all-my-clubs scope, the same as the "all" feed.

Errors: `403 MEMBERS_ONLY`, `404 CLUB_NOT_FOUND`, `422 RANGE_INVALID`, `422 CLUB_INVALID`.

## 6. Month sessions — `POST /api/club/calendar/sessions` (login)

The club month grid. Existing route; the fields marked *new* are optional or added.

```json
{ "clubId": 77, "month": "2027-11", "timezone": "America/Los_Angeles" }
```
- `timezone` (*new*, optional, IANA): the month's first and last day and each entry's `date` are counted in this zone.
  Left out (or `null`/empty): China time, exactly as before. An invalid or offset-style value (`+08:00`, `GMT+8`) is
  refused: `code 400`, `errorCode VALIDATION_FAILED`, `data.errorCode = data.reason = "TIMEZONE_INVALID"`,
  `data.field = "timezone"`.

```json
{ "clubId": 77, "month": "2027-11", "scope": "PUBLIC", "truncated": false, "updatedAt": "2027-11-01 10:00:00",
  "sessions": [
    { "activityId": 900, "topicId": 11, "name": "LA Tue night walk",
      "date": "2027-11-30",
      "startDate": "2027-12-01 11:00:00", "endDate": "2027-12-01 13:00:00",
      "startAt": "2027-12-01T03:00:00Z", "endAt": "2027-12-01T05:00:00Z", "timezone": "America/Los_Angeles",
      "state": "PUBLISHED", "updatedAt": "2027-11-01 10:00:00" } ] }
```
| Field | Zone |
|---|---|
| `date` | The requested `timezone`; China time when none was sent |
| `startDate`, `endDate`, `updatedAt` | China time text `yyyy-MM-dd HH:mm:ss` (unchanged meaning) |
| `startAt`, `endAt` (*new*) | UTC, ISO-8601 |
| `timezone` (*new*) | The event's own zone (event → series → `null`) |

The example is 30 November 2027 19:00 in Los Angeles, which is 1 December 11:00 in China: with
`"timezone": "America/Los_Angeles"` it is in the November grid on the 30th; without `timezone` it is in the December
grid on the 1st.

## Time zones

**Storage.** `cms_activity.start_date` / `end_date` stay the moment written in China time, as before. A new nullable
column `cms_activity.timezone` (migration `chengyinhub-admin/sql/migration_20261222_club_event_timezone.sql`) holds the
event's IANA zone; old rows stay `NULL`. Series keep using `club_event_series.timezone`.

**Switch.** `feature.flag.clubEventTimezone` in `sys_config`, sent as `clubEventTimezone` by
`POST /api/config/features`. It is off by default (no row = off). The app sends `timezone` only when it is `true`.
- Switch off, series request (`series/create`, `series/update-future`) that contains `timezone`: refused before any
  write, `code 400`, `data.errorCode = "TIMEZONE_NOT_AVAILABLE"`. It is never read as China time without a word.
- Switch off, single event outside a series (`open-session`, `activity/publish`, `activity/update`, `lead/edit-ops`,
  admin add/edit): `timezone` is ignored, neither checked nor stored. Its `startDate` is China time in any case.
- Reading does not depend on the switch: `startAt`, `endAt`, `timezone` in `calendar/sessions`, `event.timezone` and
  `eventTimezone` are always sent, and the `timezone` request field of `calendar/sessions` always works.

**Accepted values.** Only region names Java's `ZoneId` knows (`America/Los_Angeles`, `Europe/Berlin`, `Asia/Shanghai`,
`UTC`). Offsets and offset-like names (`+08:00`, `-07:00`, `Z`, `GMT+8`, `UTC+8`, `Etc/GMT-8`), unknown names and
wrong case are refused with `data.errorCode = "TIMEZONE_INVALID"` (HTTP-like `code 400`). Leaving the field out, or
sending `null` or an empty string, means "not sent".

**Where to send it.**

| Route | Field | Meaning of the times in the request |
|---|---|---|
| `POST /api/club/event-ops/series/create` | `timezone` | Every `recurrenceType` (`ONCE`, `WEEKLY`, `CUSTOM_DATES`): `startDate`/`customDates` and `startTime` are **local** times of that zone. Without it the series gets `Asia/Shanghai`, as today |
| `POST /api/club/event-ops/series/update-future` | `timezone` | Must equal the series' zone (else `TIMEZONE_MISMATCH`); dates/time are local times of the series' zone either way. Without it, on a series whose zone is not `Asia/Shanghai`, any change of a date or the time is refused with `TIMEZONE_REQUIRED` and nothing changes; resubmitting the same dates and time works |
| `POST /api/club/event-ops/series/list`, `/series/detail` | (response) `timezone` | The stored zone of the series; `futureDates` and `startTime` are local to it |
| `POST /api/club/open-session` | `timezone` | Stored only; `sessionDate`/`sessionTime` stay **China** time |
| `POST /api/activity/publish`, `POST /api/activity/update` | `timezone` | Stored only (club events); `startDate`/`endDate` stay **China** time |
| `POST /api/club/lead/edit-ops` | `timezone` | Stored only; `startDate`/`endDate` stay **China** time; not blocked by the sold lock (it changes no moment) |
| `POST /api/club/calendar/sessions` | `timezone` | Month borders and `date` in that zone |

**Series rules with a zone.** Each occurrence is the given local date at the given local time, so a weekly 19:00
stays 19:00 local before and after a summer-time change. If the local time does not exist (the skipped hour, e.g.
2027-03-14 02:30 in Los Angeles) the event moves forward by the length of the gap (03:30 PDT). If it exists twice (the
doubled hour, e.g. 2027-11-07 01:30) the earlier one is used (01:30 PDT). "Today", "tomorrow" (update-future accepts
only tomorrow and later) and "not in the past" are judged in the series' zone. The repeat-request fingerprint includes
`timezone` only when it is sent, so old retries still match.

**Los Angeles example.** Weekly series, Sundays 19:00, `"timezone": "America/Los_Angeles"`:

| Local | UTC (`startAt`) | China text (`startDate`) |
|---|---|---|
| Winter: Sun 7 Mar 2027 19:00 PST | `2027-03-08T03:00:00Z` | `2027-03-08 11:00:00` |
| Summer: Sun 14 Mar 2027 19:00 PDT | `2027-03-15T02:00:00Z` | `2027-03-15 10:00:00` |
| Summer: Sun 31 Oct 2027 19:00 PDT | `2027-11-01T02:00:00Z` | `2027-11-01 10:00:00` |
| Winter: Sun 7 Nov 2027 19:00 PST | `2027-11-08T03:00:00Z` | `2027-11-08 11:00:00` |

**Texts shown to people.** Where the server writes an event time into text (roster session labels, the club CRM
session time, the "outside the service window" message when starting a game), an event with a non-China zone shows
local time plus the short zone name (`3月14日 19:00 PDT`). Events without a zone, or in China time, read exactly as
before.

**Still China time.** Money, settlement, refund deadlines ("可免费取消至 …"), sales periods and topic windows.

## Table (migration `chengyinhub-admin/sql/migration_20261219_club_loop_calendar.sql`)

| Table | Purpose | Key constraints |
|---|---|---|
| `club_calendar_feed` | One revocable feed per member per scope (`club_key` 0 = all my clubs) | `UNIQUE(token_hash)`, `UNIQUE(member_id, club_key)` |

Calendar content is read live from `cms_activity`, `club`, `club_member`, `club_event_rsvp` and `club_event_photo`.
No copy of the schedule is stored. The rollback statement is in the migration header.

## Reason codes

`LOGIN_REQUIRED`, `MEMBERS_ONLY`, `CLUB_NOT_FOUND`, `CLUB_INVALID`, `FEED_CHANGED`, `FEED_NOT_FOUND` (ICS answers a
bare 404), `RANGE_INVALID`. Time zone refusals (any route above): `TIMEZONE_INVALID`, `TIMEZONE_MISMATCH` in
`data.errorCode` / `data.reason`:

| errorCode | When |
|---|---|
| `TIMEZONE_INVALID` | Unknown, wrong-case or offset-style name, or not a string (switch on, or `calendar/sessions`) |
| `TIMEZONE_NOT_AVAILABLE` | Switch off and a series request contains `timezone` |
| `TIMEZONE_MISMATCH` | `series/update-future` with a zone other than the series' zone |
| `TIMEZONE_REQUIRED` | `series/update-future` without `timezone` changes a date or the time of a series whose zone is not `Asia/Shanghai` |

All four come with `code 400` and a Chinese `msg` that can be shown as is (the mini-program shows `msg` as a toast).
Series rows that got `Asia/Shanghai` by default stay that way and keep answering it; they are never turned into
`null`. When the flag is off, every endpoint returns `404` with the message `俱乐部日历订阅暂未开放`.
