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
- **Times:** ISO-8601 in UTC plus an IANA `timezone` (from the event's series; `null` when the event has no series or
  the zone is invalid, because neither club nor event has a country field). The
  ICS uses UTC `DTSTART`/`DTEND` only, so it doesn't depend on `VTIMEZONE` and works the same in cn and us
  calendars.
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

## Table (migration `chengyinhub-admin/sql/migration_20261219_club_loop_calendar.sql`)

| Table | Purpose | Key constraints |
|---|---|---|
| `club_calendar_feed` | One revocable feed per member per scope (`club_key` 0 = all my clubs) | `UNIQUE(token_hash)`, `UNIQUE(member_id, club_key)` |

Calendar content is read live from `cms_activity`, `club`, `club_member`, `club_event_rsvp` and `club_event_photo`.
No copy of the schedule is stored. The rollback statement is in the migration header.

## Reason codes

`LOGIN_REQUIRED`, `MEMBERS_ONLY`, `CLUB_NOT_FOUND`, `CLUB_INVALID`, `FEED_CHANGED`, `FEED_NOT_FOUND` (ICS answers a
bare 404), `RANGE_INVALID`. When the flag is off, every endpoint returns `404` with the message `俱乐部日历订阅暂未开放`.
