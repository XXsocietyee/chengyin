# Club loop · event RSVP, invite landing and photo wall (be-clubs)

Contract for the iOS lanes. Prototype: `chein-app` branch `proto/bets-clubs-creators`,
`proto/pages/zz-bets-clubs/event.js` → page `club-event` (states `normal`, `going`, `interested`, `cant`,
`from-link`, `link-going`, `full`, `host`, `ended`, `cancelled`) and the `ev-guests` / `ev-link-reply` sheets.

- **Feature flag:** `feature.flag.clubRsvp` in `sys_config`. If the row is missing or isn't `true`/`1`, every endpoint
  below answers `404`. Clients read `clubRsvp` from `POST /api/config/features`.
- **Scope:** club events are `cms_activity` rows with `club_id` set. Series occurrences (`club_event_occurrence`)
  are ordinary activities here.
- **Visibility:** the same rule as the existing club month calendar (`ClubCalendarMapper`). The activity must be
  approved and published, its parent topic must be live, and a members-only topic (`clubMemberOnlyGate`) is visible
  only to members, the author and paid registrants. Anything that fails this is `404 EVENT_NOT_FOUND`, including for
  anonymous link visitors. Club governors also see unpublished events through the read endpoints.
- **What an RSVP is:** a reply only. It doesn't hold a seat or issue a ticket. Paid meetups still use the existing
  registration and order flow, and full events still use the existing waitlist (`club_event_waitlist`).
- **Envelope:** the usual `AjaxResult`: `{"code":200,"msg":"操作成功","data":{…}}`. On errors `code` is the HTTP-like
  status and `data.reason` holds a stable reason code (see the table at the end).
- **Times:** ISO-8601 in UTC (`2026-12-20T11:30:00Z`), plus `event.timezone`, an IANA zone. The zone comes from the
  event's series, and is `Asia/Shanghai` when the event has no series.
- **Auth:** "login" means the App member token (`Authorization: Bearer …`). A call without it returns
  `{"code":401,"msg":"请先登录"}`.
- **Sharing:** sharing earns nothing. `share-link` always returns `"rewarded": false`, and no endpoint here grants
  points, stamps or perks.

## 1. Reply — `POST /api/club/event/rsvp` (login)

Used by `club-event` with states `normal`, `going`, `interested` and `cant`, through the three RSVP pills.

```json
{ "activityId": 501, "response": "GOING", "shareToken": "AbCdEfGhIjKlMnOpQrStUv" }
```
- `response` is one of `GOING`, `INTERESTED` or `CANT` (case-insensitive).
- `shareToken` is optional. If the member arrived through a share link, the server records which link it was (for
  counting only) when that link belongs to the same event.
- **Idempotency:** each member has one row per event (`UNIQUE(activity_id, member_id)`). Repeating the same answer
  changes nothing, and a different answer replaces the old one.

Response: the same payload as the summary below.

Errors: `404 EVENT_NOT_FOUND` (not a club event, deleted, or not approved and published), `403 MEMBERS_ONLY`
(members-only club and the caller isn't an active member), `409 EVENT_CANCELLED`, `409 EVENT_ENDED` (after
`end_date`, or after `start_date` + 4 h when there's no end date), `422 RESPONSE_INVALID`.

## 2. Summary — `POST /api/club/event/rsvp/summary` (login)

Used by `club-event` (all states) for the "12 人去 · 5 人感兴趣" row, the faces row and the host stats.

```json
{ "activityId": 501 }
```
```json
{
  "activityId": 501,
  "myResponse": "GOING",
  "counts": { "going": 12, "interested": 5, "cant": 3 },
  "faces": [ { "nickname": "阿柚", "avatar": "https://…/a.jpg" } ],
  "canSeeGuests": true,
  "host": false,
  "checkedIn": false,
  "openForReplies": true,
  "event": {
    "id": 501, "title": "外滩夜行 · 周五夜游", "coverUrl": "https://…/cover.jpg",
    "startAt": "2026-12-20T11:30:00Z", "endAt": "2026-12-20T13:30:00Z", "timezone": "Asia/Shanghai",
    "placeName": "外白渡桥北堍", "address": "黄浦区中山东一路", "cancelled": false, "ended": false
  }
}
```
- `faces` holds up to 8 logged-in members who answered `GOING`, earliest first. Guests who replied through a link
  never appear in it.
- `host` is true for the club owner and club admins (`canGovernClub`). They also see unpublished events.
- `checkedIn` comes from `club_lead_checkin`, which the check-in lane writes.

## 3. Guest list — `POST /api/club/event/rsvp/guests` (login)

Used by the `ev-guests` sheet tabs 去 / 感兴趣 / 下次吧. The prototype's rule is that only people who replied can see
the list, and the host can always see it.

```json
{ "activityId": 501, "response": "GOING", "beforeId": null }
```
```json
{
  "response": "GOING",
  "items": [
    { "rsvpId": 88, "guest": false, "nickname": "阿柚", "avatar": "https://…", "host": true, "repliedAt": "2026-12-18T09:00:00Z" },
    { "rsvpId": 87, "guest": true, "nickname": "小*", "avatar": null, "repliedAt": "2026-12-18T08:00:00Z" }
  ],
  "nextBeforeId": null
}
```
- Pages hold 30 items, newest first. Pass `nextBeforeId` as `beforeId` to get the next page.
- Guests who replied through a link show as their first character + `*` to everyone except the host. Contact details
  are never returned by any endpoint.

Errors: `403 GUESTS_HIDDEN` (the caller hasn't replied and isn't the host), `403 MEMBERS_ONLY`, `404 EVENT_NOT_FOUND`,
`422 RESPONSE_INVALID`.

## 4. My share link — `POST /api/club/event/share-link` (login)

Used by the share button (`bcshare`) and the link row "chein.app/e/7K3Q".

```json
{ "activityId": 501, "rotate": false }
```
```json
{ "activityId": 501, "token": "AbCdEfGhIjKlMnOpQrStUv", "path": "/e/AbCdEfGhIjKlMnOpQrStUv",
  "createdAt": "2026-12-18T09:00:00Z", "rewarded": false }
```
- Each member gets one link per event (`UNIQUE(activity_id, created_by_member_id)`), and calling again returns the
  same token. `rotate: true` issues a new token, and the old one stops working at once.
- The token is 128 random bits in base64url (22 characters). The web host is a client or deploy setting: the app
  builds `https://<share-host>` + `path`.

Errors: `403 MEMBERS_ONLY`, `404 EVENT_NOT_FOUND`, `409 EVENT_CANCELLED`, `409 LINK_CHANGED` (a concurrent rotate;
retry).

## 5. Invite landing — `GET /api/club/event/invite/{token}` (no login)

Used by `club-event` with state `from-link`: a web page opened without the app installed, plus the app's universal
link handler. It's rate-limited to 60 requests a minute per IP.

```json
{
  "token": "AbCdEfGhIjKlMnOpQrStUv",
  "event": { "id": 501, "title": "外滩夜行 · 周五夜游", "coverUrl": "https://…", "startAt": "2026-12-20T11:30:00Z",
             "endAt": "2026-12-20T13:30:00Z", "timezone": "Asia/Shanghai", "placeName": "外白渡桥北堍",
             "address": "黄浦区中山东一路", "cancelled": false, "ended": false },
  "club": { "id": 77, "name": "外滩夜行俱乐部", "logo": "https://…", "city": "上海" },
  "host": { "nickname": "阿柚", "avatar": "https://…" },
  "counts": { "going": 12, "interested": 5 },
  "faces": [ { "nickname": "阿柚", "avatar": "https://…" } ],
  "membersOnly": false,
  "guestReplyAllowed": true,
  "contactTypes": ["PHONE", "EMAIL"]
}
```
- The landing page never returns coordinates, member ids, the "can't" count or contact details.
- For a members-only club (`club.public_visible = 0`), `faces` is empty, `membersOnly` is true and
  `guestReplyAllowed` is false. The page should then ask the visitor to open the app and log in.
- A cancelled event still loads, with `event.cancelled: true`, so the page can show the banner.

Errors: `404 LINK_NOT_FOUND` (malformed, unknown, rotated or revoked token), `404 EVENT_NOT_FOUND`.

## 6. Reply through a link — `POST /api/club/event/invite/{token}/rsvp` (no login)

Used by the `ev-link-reply` sheet: "回复：我去" with a name, and a phone number in cn or an email in us. It also
covers the interested / can't pills on `from-link`. It's rate-limited to 10 requests a minute per IP.

```json
{ "response": "GOING", "name": "小鹿", "contactType": "PHONE", "contact": "+86 138 0000 0000" }
```
```json
{ "activityId": 501, "myResponse": "GOING", "counts": { "going": 13, "interested": 5 } }
```
- `name` is 1–32 characters and is checked against the platform sensitive-word library. No WeChat call is made, so
  this works without an openid in every region.
- `contactType` is `PHONE` or `EMAIL`. Phone numbers have spaces, dashes and brackets removed and must match
  `+?[0-9]{6,20}`. Emails are lowercased.
- **Idempotency:** one row per event and contact (`UNIQUE(activity_id, guest_key)`, where
  `guest_key = SHA-256("<TYPE>:<normalized contact>")`). Replying again with the same contact updates the answer and
  the name.
- The contact is stored only to tell this guest about changes to this event. The host sees the masked name only, and
  the contact is never returned. A retention rule is an open question (see the lane report).

Errors: `404 LINK_NOT_FOUND`, `403 LOGIN_REQUIRED` (members-only club), `409 EVENT_CANCELLED`, `409 EVENT_ENDED`,
`422 RESPONSE_INVALID`, `422 NAME_INVALID`, `422 NAME_REJECTED`, `422 CONTACT_TYPE_INVALID`, `422 CONTACT_INVALID`.

## 7. Photo wall — `POST /api/club/event/photos` (login)

Used by `club-event` with state `ended` ("照片墙 · 28 张"). The prototype says the wall is visible only to people who
came and to club members.

```json
{ "activityId": 501, "beforeId": null }
```
```json
{
  "activityId": 501, "total": 28,
  "items": [ { "photoId": 70, "url": "https://…signed…", "nickname": "阿柚", "avatar": "https://…", "mine": false,
               "createdAt": "2026-12-20T14:02:00Z" } ],
  "nextBeforeId": 41, "canUpload": true, "canModerate": false
}
```
- **Who can see the wall:** active members, the owner and admins, anyone who answered `GOING`, and anyone with a
  check-in row.
- **Which photos show:** only `VISIBLE` photos whose `app_media_asset.review_state = 'APPROVED'`. The existing media
  review queue (`audit_task`) does the moderation, and there's no separate queue. A photo that fails review is
  removed from the wall automatically.
- Pages hold 30 items. `url` is the existing signed or public URL from `AppMediaAssetService.approvedUrl`.

Errors: `403 WALL_HIDDEN`, `403 MEMBERS_ONLY`, `404 EVENT_NOT_FOUND`.

## 8. Add a photo — `POST /api/club/event/photos/add` (login)

Used by the "上传我拍的照片" button. Upload first through the existing media channel to get a `mediaAssetId`, then:

```json
{ "activityId": 501, "mediaAssetId": 3301 }
```
```json
{ "photoId": 71, "reviewState": "HOLD", "visible": false }
```
- The media asset must belong to the caller (`owner_type = APP`, `member_id` = caller) and be an `IMAGE` that is
  pending (`HOLD`) or `APPROVED`.
- Uploads are open from the event's start until 30 days after it ends. Each member can post up to 20 photos per event.
- **Idempotency:** a media asset can be on one wall only once (`UNIQUE(media_asset_id)` → `409 PHOTO_ALREADY_POSTED`).

Errors: `403 WALL_HIDDEN`, `403 MEDIA_NOT_OWNED`, `409 UPLOAD_CLOSED`, `409 PHOTO_LIMIT`, `409 PHOTO_ALREADY_POSTED`,
`422 MEDIA_REQUIRED`, `422 MEDIA_TYPE`, `422 MEDIA_REJECTED`.

## 9. Remove a photo — `POST /api/club/event/photos/remove` (login)

```json
{ "photoId": 70 }
```
```json
{ "photoId": 70, "state": "DELETED" }
```
- The uploader deletes their own photo (`state = DELETED`).
- The club owner or an admin hides someone else's photo (`state = HIDDEN`, and `hidden_by_member_id` is recorded).
- Anyone else gets `403 NOT_ALLOWED`.

Errors: `404 PHOTO_NOT_FOUND`, `403 NOT_ALLOWED`, `409 PHOTO_NOT_VISIBLE`.

## Tables (migration `chengyinhub-admin/sql/migration_20261219_club_loop_rsvp.sql`)

| Table | Purpose | Key constraints |
|---|---|---|
| `club_event_rsvp` | One reply per member (or per guest contact) per event | `UNIQUE(activity_id, member_id)`, `UNIQUE(activity_id, guest_key)`, CHECK that exactly one of member and guest is set |
| `club_event_share_link` | Share-link tokens | `UNIQUE(token)`, `UNIQUE(activity_id, created_by_member_id)` |
| `club_event_photo` | Photo-wall entries that point at reviewed media | `UNIQUE(media_asset_id)`, state `VISIBLE`/`HIDDEN`/`DELETED` |

The rollback statements are in the migration header. No existing table is altered.

## Reason codes

`EVENT_NOT_FOUND`, `MEMBERS_ONLY`, `EVENT_CANCELLED`, `EVENT_ENDED`, `RESPONSE_INVALID`, `GUESTS_HIDDEN`,
`LINK_NOT_FOUND`, `LINK_CHANGED`, `LOGIN_REQUIRED`, `NAME_INVALID`, `NAME_REJECTED`, `CONTACT_TYPE_INVALID`,
`CONTACT_INVALID`, `WALL_HIDDEN`, `UPLOAD_CLOSED`, `MEDIA_REQUIRED`, `MEDIA_NOT_OWNED`, `MEDIA_TYPE`,
`MEDIA_REJECTED`, `PHOTO_LIMIT`, `PHOTO_ALREADY_POSTED`, `PHOTO_NOT_FOUND`, `NOT_ALLOWED`, `PHOTO_NOT_VISIBLE`.
When the flag is off, every endpoint returns `404` with the message `活动回复功能暂未开放`.
