# 扫码收藏品 API(bet ② scan-to-collectible)

Status: draft contract, behind `feature.flag.collectibles` (default **off**). Lane: be-collectibles (2026-12-19).
Prototype: chein-app `proto/bets-scan-collectible` → `proto/pages/scan-collectible/{merchant,player,clip}.js`.
Native AR decisions: chein-app `cursor/ar-creator` (`handoff/CURSOR-AR-CREATOR-REPORT.md`).

The iOS lanes wire to this document. Field names are stable; Chinese `msg` text is for people only. Branch on
`code` + `errorCode`.

## Conventions

| Item | Rule |
| --- | --- |
| Auth | Every endpoint needs the app login token (`Authorization: Bearer …`). There are no anonymous endpoints. WeChat openid is never required. |
| Envelope | RuoYi `AjaxResult`: `{ "code": 200, "msg": "操作成功", "data": … }`. Errors: `{ "code": 4xx, "msg": "…", "errorCode": "COLLECTIBLE_…", "data"?: {…} }`. The HTTP status is 200 in both cases (RuoYi convention); read `code`. |
| Flag | `POST /api/config/features` → `data.collectibles` (boolean). When false every endpoint below returns `code 404, errorCode COLLECTIBLE_DISABLED` and reads/writes nothing. |
| Times | ISO-8601 instants in UTC with `Z` (`2026-12-18T07:42:00Z`). Each item also carries its shop `timeZone` (IANA). Requests must send an offset (`2026-12-20T12:00:00+08:00` or `…Z`). |
| Coordinates | Responses are always WGS-84 with `"coordSystem": "WGS84"`. Requests may send `WGS84` (default), `GCJ02` or `BD09`; the server converts once at the boundary. |
| Media | 3D model and thumbnail are uploaded first through the existing channel `POST /api/common/uploadOSS` (multipart `file`), which returns `assetId` + `reviewState`. Models (`.usdz` primary, `.glb` accepted) are held for manual review in the existing media review queue (`audit_task` `MEDIA_ASSET`, admin `MediaReviewController`). Thumbnails are **PNG with a transparent background** (the app draws an object that is not found yet as an outline from the thumbnail); they pass synchronous image moderation and come back `APPROVED`. The upload channel and the image-size links keep PNG transparency. A `.jpg` can be stored on a draft but is refused at submit with `COLLECTIBLE_THUMBNAIL_NOT_PNG`. The server does not look into the alpha channel: a fully opaque PNG is accepted. Effective upload limit today is **10 MB per file** (`spring.servlet.multipart.max-file-size`, see report). USDZ acceptance ships in PR #412. |
| Guardrails | Not tradable (`"tradable": false` on every item; no sell/transfer/gift endpoint). No random or paid draws: hidden variants appear on fixed conditions only. No reward for sharing (the clip/share flow has no server call). Location of a find is stored only with the player's separate consent and can be deleted. |

### Status machine (merchant item)

```
DRAFT ──submit──▶ REVIEW ──(model + thumbnail APPROVED)──▶ LIVE ◀──resume── PAUSED
  ▲                  │                                      │  └──pause──────▲
  └──update── REJECTED ◀──(any media REJECTED)──────────────┘ (media revoked)
any non-RETIRED ──retire──▶ RETIRED (terminal; players who collected it keep it)
```

`REVIEW → LIVE/REJECTED` happens automatically after the media review decision commits (event listener) and is
re-checked whenever the merchant list is read.

### Error codes

| errorCode | code | Meaning |
| --- | --- | --- |
| `COLLECTIBLE_DISABLED` | 404 | Feature flag off |
| `COLLECTIBLE_LOGIN_REQUIRED` | 401 | No member |
| `COLLECTIBLE_BAD_REQUEST` | 400 | Missing/invalid field (msg says which) |
| `COLLECTIBLE_NOT_FOUND` | 404 | Item / find not found **or not yours** (no existence leak) |
| `COLLECTIBLE_MEDIA_INVALID` | 403/422 | Asset not uploaded by this account (403), wrong type, rejected, AI-generated model, or missing at submit (422) |
| `COLLECTIBLE_THUMBNAIL_NOT_PNG` | 422 | At submit: the thumbnail is not a PNG, so it cannot be drawn as an outline; upload a new one |
| `COLLECTIBLE_TEXT_REJECTED` | 422 | Name/story/hint has prices or promotions, or failed text moderation |
| `COLLECTIBLE_LIMIT_REACHED` | 409 | Shop already has 6 non-retired items |
| `COLLECTIBLE_STATE_CONFLICT` | 409 | Action not allowed in current status |
| `COLLECTIBLE_VERSION_CONFLICT` | 409 | Stale `version`; reload and retry |
| `COLLECTIBLE_IN_FLIGHT` | 409 | Same create request racing; re-read the list |
| `COLLECTIBLE_NOT_AVAILABLE` | 409 | Can't be collected now; `data.availability` says why |
| `COLLECTIBLE_NOT_AT_SHOP` | 403 | Location outside the radius, or wrong shop code |
| `COLLECTIBLE_LOCATION_UNKNOWN` | 422 | Location accuracy worse than 100 m; offer the shop code |
| (none) | 401/403 | Merchant permission denied by `IMerchantAccessService` (msg only) |

`availability` values: `AVAILABLE`, `NOT_STARTED` (limited, before window), `ENDED` (limited, after window),
`HIDDEN_NOT_NOW` (hidden variant's condition not met), `NOT_FINDABLE` (paused / retired / in review).

---

## Merchant endpoints — `/api/merchant/collectible/*`

Merchant identity comes only from the login + `IMerchantAccessService` (owner/staff relation). A `merchantId` in the
body is ignored. Reads need `merchant:basic:read`; writes need `merchant:profile:write` (owner, manager).
All writes are `POST` with a JSON body and use optimistic `version`.

### Item object (merchant view)

```json
{
  "itemId": 42,
  "status": "LIVE",
  "name": "河畔铜壶",
  "story": "老板从苏州河边的旧货摊淘来的手冲壶，每天第一壶都用它。",
  "rarity": "COMMON",
  "variantOfItemId": null,
  "window": { "startsAt": "2026-12-01T00:00:00Z", "endsAt": "2026-12-15T16:00:00Z" },
  "hiddenRule": { "type": "TIME_OF_DAY", "fromMinute": 1200, "toMinute": 1440 },
  "hiddenHint": "有人在晚上 8 点以后见过它",
  "hiddenSwitchOn": false,
  "timeZone": "Asia/Shanghai",
  "cityName": "上海",
  "districtName": "静安",
  "location": { "lat": 31.2421, "lng": 121.4605, "coordSystem": "WGS84", "radiusM": 100 },
  "shopCode": "AB3C9D",
  "model": { "assetId": 100, "format": "USDZ", "reviewState": "APPROVED" },
  "thumbnail": { "assetId": 101, "reviewState": "APPROVED", "url": "https://…signed" },
  "reviewReason": null,
  "collectors": 118,
  "weekFinds": 23,
  "tradable": false,
  "version": 5,
  "submittedAt": "2026-12-18T07:00:00Z",
  "liveAt": "2026-12-18T09:12:00Z",
  "retiredAt": null,
  "createdAt": "2026-12-18T06:40:00Z",
  "updatedAt": "2026-12-18T09:12:00Z"
}
```

`window` appears only for `LIMITED`; `hiddenRule`/`hiddenHint`/`hiddenSwitchOn` only for `HIDDEN`.
`weekFinds` counts finds since Monday 00:00 in the shop's time zone.

### POST `/api/merchant/collectible/list`
Body: none. Returns `{ "items": [Item…], "activeLimit": 6, "tradable": false }` (non-retired first, newest first,
max 50). Used by `sc-merchant-home` (states `none` = empty list, `review`, `rejected`, `live`, `paused`) and the stats
sheet `scm-stats`.

### POST `/api/merchant/collectible/stats`
Body `{ "itemId": 42 }` → `{ "itemId": 42, "weekFinds": 23, "collectors": 118, "weekStartsAt": "2026-12-13T16:00:00Z", "timeZone": "Asia/Shanghai", "sales": null }`.
`sales` is always null: nothing is sold. Page: `scm-stats`.

### POST `/api/merchant/collectible/create`
Idempotent by `requestId` (8–64 `[A-Za-z0-9_-]`, unique per shop): the same id returns the same draft.
Rate-limited 20/min per member. Page: `sc-make?state=details` → 保存.

```json
{
  "requestId": "6f1c2d9e-make-001",
  "name": "河畔铜壶",
  "story": "老板从苏州河边的旧货摊淘来的手冲壶，每天第一壶都用它。",
  "rarity": "HIDDEN",
  "variantOfItemId": 41,
  "hiddenRule": { "type": "WEEKDAY", "days": [5] },
  "hiddenHint": "周五晚上的唱片行会换一张碟",
  "window": null,
  "timeZone": "Asia/Shanghai",
  "cityName": "上海",
  "districtName": "静安",
  "location": { "lat": 31.2442, "lng": 121.4651, "coordSystem": "GCJ02", "radiusM": 100 },
  "modelAssetId": 100,
  "thumbnailAssetId": 101
}
```

Rules:
- `name` ≤ 20 chars, `story` ≤ 120, `hiddenHint` ≤ 40, `cityName`/`districtName` ≤ 20. Story/name/hint must not contain
  prices or promotions (¥/$, "8 折", 优惠, coupon, "% off" …) → `COLLECTIBLE_TEXT_REJECTED`; then the normal text
  moderation runs.
- `rarity`: `COMMON` | `LIMITED` (needs `window.startsAt` < `window.endsAt`, ≤ 120 days) | `HIDDEN` (needs
  `hiddenRule`; optional `variantOfItemId` = a non-hidden, non-retired item of the same shop).
- `hiddenRule.type`: `TIME_OF_DAY` `{fromMinute,toMinute}` (0–1440, shop-local, may wrap midnight) | `WEEKDAY`
  `{days:[1..7]}` (ISO, 1–6 days) | `MERCHANT_SWITCH` `{}` (staff turns it on for event days / rain). No probability field
  exists — hidden items are never random.
- `location`: required; `radiusM` 30–300 (default 100). Stored as WGS-84.
- `timeZone`: IANA name, default `Asia/Shanghai` (US shops send e.g. `America/Los_Angeles`).
- `modelAssetId` / `thumbnailAssetId`: optional for a draft, required to submit. Must be uploaded by **this** account
  (`app_media_asset.member_id`), model `mediaType = MODEL3D` (`.usdz`/`.glb`), thumbnail `IMAGE`, not `REJECTED`, and
  the model must not declare an AI generator (`aiModel` provenance) — AI image-to-3D is not accepted in v1.
- A new 6-character shop code (`A–Z`/`2–9`, no 0/O/1/I) is generated for the counter.

Response: Item (status `DRAFT`). Errors: `BAD_REQUEST`, `MEDIA_INVALID`, `TEXT_REJECTED`, `LIMIT_REACHED`, `IN_FLIGHT`.

### POST `/api/merchant/collectible/update`
Body = create fields + `itemId` + `version`. Only `DRAFT`/`REJECTED`, or `PAUSED` with a missing model or thumbnail
(see "Account deletion"); goes back to `DRAFT` and clears `reviewReason`.
Page: `sc-make?state=rejected` → edit. Errors: `NOT_FOUND`, `STATE_CONFLICT` (live items can't be edited — retire and
make a new one), `VERSION_CONFLICT`.

### POST `/api/merchant/collectible/submit`
Body `{ "itemId": 42, "version": 3 }`. `DRAFT`/`REJECTED` → `REVIEW`; if both media are already `APPROVED` the item goes
`LIVE` in the same call. Page: `sc-make?state=preview` → 提交审核 → `submitted`. Errors: `THUMBNAIL_NOT_PNG`, `MEDIA_INVALID` (missing or
rejected media), `BAD_REQUEST` (limited window already over), `STATE_CONFLICT`, `VERSION_CONFLICT`.

### POST `/api/merchant/collectible/pause` · `/resume` · `/retire`
Body `{ "itemId": 42, "version": 5 }`. `pause`: `LIVE → PAUSED` ("暂停展示", players can't find it; collected copies
stay). `resume`: `PAUSED → LIVE` (re-checks media; `MEDIA_INVALID` 422 when the model or thumbnail was removed —
upload new files with `update`, then `submit`). `retire`: any → `RETIRED` (下架, terminal; idempotent on an
already-retired item). Pages: `sc-merchant-home?state=live|paused`, sheet 「下架这个收藏品？」.

### POST `/api/merchant/collectible/hidden-switch`
Body `{ "itemId": 43, "version": 2, "on": true }`. Only for `HIDDEN` items; drives the `MERCHANT_SWITCH` rule.
Page: `sc-make` 什么时候出现 → 店里有活动时 / 下雨天.

### POST `/api/merchant/collectible/shop-code/regenerate`
Body `{ "itemId": 42, "version": 5 }` → Item with a new `shopCode`; the old one stops working at once.

---

## Player endpoints — `/api/collectible/*`

### Item object (player view)

```json
{
  "itemId": 42,
  "rarity": "COMMON",
  "availability": "AVAILABLE",
  "locked": false,
  "silhouette": false,
  "name": "河畔铜壶",
  "story": "老板从苏州河边的旧货摊淘来的手冲壶，每天第一壶都用它。",
  "hint": null,
  "thumbnailUrl": "https://…signed",
  "model": { "format": "USDZ", "url": "https://…signed" },
  "window": { "startsAt": "…Z", "endsAt": "…Z" },
  "place": { "merchantId": 5, "merchantName": "河畔咖啡", "address": "静安区南苏州路 1247 号", "cityName": "上海",
             "districtName": "静安", "lat": 31.2421, "lng": 121.4605, "coordSystem": "WGS84", "timeZone": "Asia/Shanghai" },
  "found": { "findId": 900, "collectorNo": 23, "foundAt": "2026-12-18T07:42:00Z" },
  "tradable": false
}
```

- `locked = true` for a hidden variant the player hasn't found whose condition isn't met now: `name`, `story`,
  `thumbnailUrl` and `model.url` are null, `hint` is set (`sc-collection` locked hidden cell, `sc-item?state=locked-hidden`).
  `place` then has only `cityName`, `districtName` and `timeZone`; `merchantId`, `merchantName`, `address`, `lat` and
  `lng` are null, because they are the hiding place.
- `silhouette = true` when not found: draw the thumbnail as a silhouette.
- `model.url` is given in the shop/item views only when the item can be collected now or is already found; never in the
  collection grid (keeps the grid light). URLs are short-lived signed OSS URLs; re-fetch the item instead of caching.
- Only items whose model **and** thumbnail are `APPROVED` are ever returned; a revoked asset hides the item immediately.

### GET `/api/collectible/shop/{merchantId}`
At the shop, before AR. Returns `{ "merchantId": 5, "merchantName": "河畔咖啡", "items": [Item…], "serverTime": "…Z" }`
— LIVE items of this shop plus any the player already has (max 20). No location needed. Pages: `sc-find` (coaching →
placed), `sc-find?state=hidden|already|ended|not-here`.

### POST `/api/collectible/collect`
Rate-limited 20/min per member.

```json
{
  "itemId": 42,
  "requestId": "c0ffee-collect-0001",
  "shopCode": "AB3C9D",
  "location": { "lat": 31.2421, "lng": 121.4605, "accuracyM": 15, "coordSystem": "WGS84" },
  "recordLocation": true
}
```

- Proof of presence: a matching `shopCode` (counter code; case/space/dash-insensitive) **or** `location` within
  `radiusM` (+ accuracy) with `accuracyM ≤ 100`. AR placement is never a proof.
- `recordLocation` is the separate location-history consent (`sc-find?state=consent`, 「只收下，不记地点」 = false).
  When false the location is used once for the presence check and not stored.
- One per member per item. A repeat (or a concurrent double tap) returns the original record with `already: true`.
- Collector numbers increase per item and are never reused (a deleted find doesn't free its number).

Response:
```json
{ "already": false, "findId": 900, "collectorNo": 23, "foundAt": "2026-12-18T07:42:00Z",
  "proof": "SHOP_CODE", "locationRecorded": false, "item": { …player Item… } }
```
Errors: `NOT_FOUND`, `NOT_AVAILABLE` (+ `data.availability`), `NOT_AT_SHOP` (403), `LOCATION_UNKNOWN` (422 → show the
shop-code field), `BAD_REQUEST` (neither code nor location). Pages: `sc-find` 收下 → `collected` / `hidden`;
`not-here`, `ended`, `already` states map to the errors above.

### GET `/api/collectible/collection?city=上海&district=静安`
`city` optional (defaults to the city with most finds, then most live items); `district` optional filter.

```json
{ "cityName": "上海", "districtName": null,
  "districts": [ { "districtName": "黄浦", "total": 7, "found": 5 }, { "districtName": "静安", "total": 2, "found": 1 } ],
  "total": 12, "found": 8, "items": [Item…], "tradable": false }
```
Found items first (newest first), then the rest as silhouettes. Includes LIVE + PAUSED items and anything the player
found (even if later retired). Pages: `sc-collection?state=normal|district|empty` (`total = 0`), district chips.

### GET `/api/collectible/cities`
`{ "cities": [ { "cityName": "上海", "liveCount": 12, "foundCount": 8 } ] }` — the city picker on `sc-collection`.

### GET `/api/collectible/item/{itemId}`
Player Item; when found, `found` also has `"proof"` and `"locationRecorded"`. 404 if the item is not live/paused and
the player never found it. Pages: `sc-item?state=normal|hidden|limited|locked|locked-hidden`.

### POST `/api/collectible/find/delete`
Body `{ "findId": 900 }` → `{ "deleted": true, "findId": 900 }`. Deletes the find (and its location). Someone else's
find → 404. Page: `sc-item` … → 删除找到记录 → 「删除这条找到记录？」.

### POST `/api/collectible/location-history/clear`
Body none → `{ "cleared": 4 }`. Removes the stored location of every find of this member (the collectibles stay).
Linked from the consent sheet → 设置 → 隐私 → 位置记录.

---

## Account deletion

Runs inside the existing deregistration transaction (`AccountFootprintEraser` → `CollectibleAccountErasure`), whether
the feature flag is on or off:

- The member's finds (`merchant_collectible_find`, including any stored location) are deleted. Collector numbers are not
  reused: `collector_seq` only counts up, so the next collector after a deleted #1 still gets the next new number.
- Items the member created stay with the shop; `created_by_member_id` becomes `null`.
- Items that use the member's own uploads (model or thumbnail) drop those asset ids: `LIVE → PAUSED`,
  `REVIEW → DRAFT`, `reviewReason` says the uploader's account was deleted. Another staff member of the shop uploads new
  files with `update` and submits again. The member's files are then deleted by `AccountMediaErasureService` once no row
  uses them (`model_asset_id` / `thumbnail_asset_id` are listed under `[asset-id]` in `media/file-address-columns.txt`).
- Players who had found such an item stop seeing it until it has approved files again (player reads only return items
  whose model and thumbnail are both `APPROVED`).

## Not in this contract (on purpose)

- Reveal clip export (`sc-clip`): rendered on device, shared through the system share sheet; no server call, no reward.
- Gifting / transfer: none (owner question 3 in the prototype report).
- Admin review UI: the existing media review queue reviews the model; there is no separate item review queue.
