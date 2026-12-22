# Meetup album API contract (v1)

Status: contract for the app teams. Server code follows this file; any later change is listed at the top of the PR body.

A *meetup* is one activity session (`cms_activity`, `owner_type = 2` registrations). The *host* is the activity's creator (`cms_activity.member_id`, the same owner the existing activity write routes check).

## Switch

Whole feature is behind `sys_config` key `feature.flag.meetupAlbum` (default **off**; only `true` / `1` turn it on).
`POST /api/config/features` returns `meetupAlbum: true|false`. While off, every route below answers `404 ALBUM_FEATURE_OFF`, admin routes included.

## Who took part (rule `ALBUM_PARTICIPANT`)

A member took part in meetup `A` when they hold at least one registration `r` with all of:

1. `r.owner_type = 2 and r.owner_id = A` (a ticket of this session);
2. `r.registration_status = 2` (signed up, not cancelled `3` / expired `4`);
3. `r.payment_status = 2` (paid; free sign-ups are also stored as `2` by the zero-amount path; refunded is `4`);
4. no approved refund for it: no `refund_application` with `source_type = 'registration'`, `source_id = r.id`, `status = 1`, `del_flag = 0`;
5. and they actually were there: `r.verification_status = 1` (checked in) **or** at least one stop played in this session (`player_node_progress.activity_id = A`, `status = 1`, `del_flag = 0`).

The parts are the same columns and status meanings as the existing review rule `UmsCommentMapper.hasValidParticipation` (FX-10). That rule uses "(paid and still valid) **or** checked in", so it lets in a refunded person who checked in, and a paid person who never came. The album needs "not refunded **and** was there", so it uses the stricter AND form above.

The host may always open the album. Everyone else gets `403 ALBUM_NOT_ALLOWED`. A meetup that does not exist gets the same answer, so the error does not show whether a meetup exists.

## Blocks

If either person has blocked the other (`im_block`, either direction), neither sees the other's photos: they are not listed, and any route given that `photoId` answers `404 PHOTO_NOT_FOUND`. This also applies to the host.

## Response style

Same as the rest of `/api`: HTTP 200 with an `AjaxResult` body `{ "code": <int>, "msg": <string>, "data": ..., "err": <string?> }`.
Success is `code = 200`. On failure `code` is from the table below and `err` is a stable machine code. IDs are sent as **strings**. Times are epoch milliseconds (numbers).

## Photo object (`AlbumPhoto`)

| field | type | notes |
|---|---|---|
| `photoId` | string | |
| `activityId` | string | |
| `photographer` | object | `{ memberId: string, nickname: string, avatar: string }`, the person who took it |
| `stop` | object \| null | `{ nodeId: string, name: string }`, the route stop it was taken at. Never coordinates. |
| `width`, `height` | int | pixels of the stored (cleaned) file |
| `createTime` | number | upload time |
| `state` | string | `VISIBLE` or `HIDDEN`. Others only ever see `VISIBLE`; `HIDDEN` reaches only the photographer. |
| `mine` | bool | true if the viewer is the photographer |
| `previewUrl` | string | short-lived signed link to a **reduced** version (max 1080 px on the long side) |
| `originalUrl` | string \| absent | short-lived signed link to the full (cleaned) file. **Only when `mine = true`.** |
| `urlExpiresAt` | number | when the links stop working (10 minutes after the response) |
| `canDelete` | bool | viewer is the photographer or the host |
| `canRequestTakedown` | bool | viewer took part or is the host, is not the photographer, and has not already asked for this photo |

No field ever names who asked to take a photo down.

## App routes

All are `POST`, need app login (`401 LOGIN_REQUIRED` otherwise), and take a JSON body except `/upload`.

### `POST /api/meetup/album/list`
Body `{ activityId, pageNum?=1, pageSize?=20 (1..50) }`.
Returns `data = { rows: AlbumPhoto[], pageNum, pageSize, hasMore }`, newest first.
Lists `VISIBLE` photos, plus the viewer's own `HIDDEN` photos. Photos of blocked people are left out.

### `POST /api/meetup/album/upload` (multipart)
Fields: `file` (required), `activityId` (required), `nodeId` (optional; must be a stop on this meetup's route).
- Allowed: real JPEG or PNG only (the file content is checked, not the file name), at most 15 MB and 40 million pixels.
- The server decodes and re-encodes the image. EXIF, XMP, GPS and all other metadata are dropped whatever the app sends. Only the cleaned copy is stored; the original bytes are never stored or served.
- The existing image content check (known-bad image library + WeChat `img_sec_check`) runs **before** storing. A photo that fails is not stored. If the check service is unavailable, the upload is refused (`503`) and nothing is stored. So a stored photo has always passed the check before anyone else can see it.
- At most 100 photos per person per meetup (counted under a row lock, so two uploads at once cannot go over).
- At most 30 uploads per member per minute (repo-wide `@RateLimiter`). Over that, the answer is the repo's shared rate-limit reply `{ code: 500, msg: "访问过于频繁，请稍候再试" }` with **no** `err`. The app should treat it as "try again shortly".
Returns `data = AlbumPhoto`.

### `POST /api/meetup/album/delete`
Body `{ photoId }`. Allowed for the photographer (any state) or the host (only photos the host can see, so not hidden ones; those wait for support). The photo disappears at once. Its stored file is deleted with the repo's existing stored-file delete (`FileOssUploadUtils.deleteOwnedObjectIfPresent`) right after the change is saved; if that fails, a queued retry deletes it later.
Returns `data = { photoId, deleted: true }`.

### `POST /api/meetup/album/takedown`
Body `{ photoId }`. Any participant or the host, except the photographer (who uses `/delete`).
- The photo is hidden for everyone as soon as the request is saved. It stays hidden until support decides; the host cannot bring it back.
- The answer is always `data = { photoId, accepted: true }`, whether the photo was hidden by this request or not. No answer, photo state or log line says who asked.
- Asking again for the same photo is accepted and counts once.
- At most **5** different photos per person per meetup (`429 TAKEDOWN_LIMIT`).
- If support has restored the photo, a new request from someone who already asked is accepted but does **not** hide it again. A first request from another participant does hide it again and goes back to support.

### `POST /api/meetup/album/appeal`
Body `{ photoId, text }` (`text` 1..500 characters). Photographer only, only while the photo is hidden, **one appeal per photo** (`409 APPEAL_EXISTS`).
Returns `data = { photoId, appeal: { text, createTime } }`.

### `POST /api/meetup/album/mine`
Body `{ pageNum?=1, pageSize?=20 }`. The viewer's own photos that were ever hidden, across all meetups, newest first.
Returns `data = { rows: MineItem[], pageNum, pageSize, hasMore }` where `MineItem` is:

| field | type | notes |
|---|---|---|
| `photoId`, `activityId` | string | |
| `state` | string | `HIDDEN` or `VISIBLE` (visible again after a restore) |
| `hiddenAt` | number | |
| `review` | object | `{ status: PENDING \| KEPT_HIDDEN \| RESTORED, reason: string \| null, decidedAt: number \| null }`; `reason` is support's short reason, written for the photographer |
| `appeal` | object \| null | `{ text, createTime }` |
| `canAppeal` | bool | hidden and no appeal yet |
| `previewUrl`, `urlExpiresAt` | | as in `AlbumPhoto` |

### `POST /api/meetup/album/share/create`
Body `{ activityId, expiresInHours?=168 (1..720) }`. Host only (`403 SHARE_NOT_ALLOWED`).
Returns `data = { shareId, token, expiresAt }`. `token` is 43 random URL-safe characters. Only its SHA-256 is stored, so the server cannot show it again. The app builds the link from `token`.

### `POST /api/meetup/album/share/revoke`
Body `{ shareId }`. Host only. Takes effect at once. Returns `data = { shareId, revoked: true }`.

### `POST /api/meetup/album/share/open`
Body `{ token }`. If the link is valid, not expired, not revoked, and the viewer took part or is the host, returns `data = { activityId }`. The app then calls `/list`.
In **every** other case (unknown, expired, revoked, viewer did not take part) the answer is the same `403 SHARE_UNAVAILABLE` with no data, so a stranger learns nothing about the meetup, its people or its photos.

## Support (admin) routes

RuoYi admin token, own permissions; the migration grants them to **no role**.

| route | permission | what |
|---|---|---|
| `GET /business/meetup/album/takedowns?status=PENDING\|DECIDED&pageNum&pageSize` | `business:meetupAlbum:list` | photos with take-down requests: `photoId, activityId, activityTitle, photographerMemberId, state, hiddenAt, requestCount, supportDecision, supportReason, decidedAt, appealText, appealTime` (`TableDataInfo`) |
| `GET /business/meetup/album/photos/{photoId}` | `business:meetupAlbum:list` | the same fields plus `requests: [{ requesterMemberId, createTime }]` and short-lived `previewUrl` / `originalUrl` |
| `POST /business/meetup/album/photos/{photoId}/decision` | `business:meetupAlbum:review` | body `{ decision: KEEP_HIDDEN \| RESTORE, reason }` (`reason` 1..200, shown to the photographer). Only for a hidden photo (`409 PHOTO_NOT_HIDDEN`). A photo kept hidden can be decided again after an appeal. |

Every decision is written to `business_audit_event` (`domain_type = 'MEETUP_ALBUM'`, `action = 'ALBUM_PHOTO_KEEP_HIDDEN' | 'ALBUM_PHOTO_RESTORE'`, actor is the support user). The audit row holds the photo, the state before and after, and the reason. It does not hold who asked for the take-down.

## Photo states

```
upload (check passed) ──► VISIBLE ──takedown──► HIDDEN (review PENDING)
                             ▲                     │ support KEEP_HIDDEN ─► HIDDEN (KEPT_HIDDEN, can be decided again)
                             └── support RESTORE ◄─┘
VISIBLE / HIDDEN ──delete by photographer or host / account deletion──► gone (file deleted or queued for deletion)
```

## Error codes

| code | err | when |
|---|---|---|
| 401 | `LOGIN_REQUIRED` | no app login |
| 404 | `ALBUM_FEATURE_OFF` | switch off |
| 400 | `PARAM_INVALID` | missing or bad parameter |
| 403 | `ALBUM_NOT_ALLOWED` | not a participant or the host (also for a meetup that does not exist) |
| 404 | `PHOTO_NOT_FOUND` | photo does not exist, is deleted, hidden from you, in another album, or its photographer and you have blocked each other |
| 400 | `PHOTO_INVALID` | not a real JPEG/PNG, too large, too many pixels, unreadable |
| 400 | `PHOTO_REJECTED` | content check rejected the image |
| 503 | `PHOTO_CHECK_UNAVAILABLE` | content check service unavailable; nothing stored |
| 503 | `STORAGE_UNAVAILABLE` | file storage unavailable; nothing stored |
| 400 | `STOP_INVALID` | `nodeId` is not a stop on this meetup's route |
| 429 | `UPLOAD_LIMIT` | 100 photos per person per meetup reached |
| 403 | `DELETE_NOT_ALLOWED` | neither photographer nor host |
| 400 | `OWN_PHOTO` | take-down of your own photo (use `/delete`) |
| 429 | `TAKEDOWN_LIMIT` | 5 take-down requests per person per meetup reached |
| 409 | `APPEAL_NOT_ALLOWED` | not your photo, or not hidden |
| 409 | `APPEAL_EXISTS` | already appealed this photo |
| 403 | `SHARE_NOT_ALLOWED` | create or revoke by someone other than the host |
| 403 | `SHARE_UNAVAILABLE` | `/share/open` for any reason the link does not open |
| 409 | `PHOTO_NOT_HIDDEN` | support decision on a photo that is not hidden |

## Account deletion

When an account deletion runs (`AccountDeregistrationServiceImpl.executeOne`, the step that removes other personal content), the same transaction removes the person's album photos (their files go to the deletion queue), their take-down requests and quota rows, their appeals and the share links they created. A photo that this person's request had hidden stays hidden until support decides.

## Photos of deleted or cancelled meetups

The repo has no existing retention rule for event photos, so the album uses this one: when a meetup is deleted or cancelled, its photos stay for **30 days** (the owner still has to confirm this number). After that a scheduled cleanup removes them, together with their take-down requests and appeals, and hands their files to the same deletion queue. A cancelled meetup counts from `cancel_time`. A deleted meetup counts from the first time the cleanup sees it deleted, because deletion leaves no timestamp. If the meetup is restored, the 30-day clock is dropped. A deleted meetup's album is already closed to everyone (`ALBUM_NOT_ALLOWED`) during those 30 days. A cancelled meetup's album stays open to people who took part until the photos are removed.

## Routes that should get the age check of draft PR #453 (not on master)

`/upload`, `/list`, `/share/create`, `/share/open`.
