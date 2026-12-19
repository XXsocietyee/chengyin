# Passport 2.0 · seasonal stamp sets — API contract

Lane `be-passport` (bet ①). Prototype: chein-app `origin/proto/bets-passport-recaps` →
`proto/pages/bets-passport/passport.js` (`passport-sets`, `stamp-set`, `stamp-earn`, `set-reward`).
Migration: `chengyinhub-admin/sql/migration_20261219_passport.sql`.

## Conventions

- **Auth.** Player endpoints use the app JWT (`Authorization: Bearer <token>`, same as every `/api/**` route). The
  server takes the member from the token, never from the body. Merchant endpoints also need an active merchant
  relationship with the `merchant:verify` permission (owner or `CHECKIN` operator), resolved by the existing
  `IMerchantAccessService`.
- **Feature flag.** `sys_config` `feature.flag.passportSets`, default `false`. It is sent as `passportSets` in
  `POST /api/config/features`. When it is off, every endpoint below returns `errorCode: "FEATURE_OFF"`.
- **Envelope.** The existing `AjaxResult`: `{ "code": 200, "msg": "操作成功", "data": … }`. Errors are
  `{ "code": 500, "msg": "<human text>", "errorCode": "<MACHINE_CODE>" }`. Clients branch on `errorCode` only. `msg`
  is Chinese display copy and may change.
- **Time.** All instants are ISO-8601 UTC strings (`"2026-12-01T00:00:00Z"`). Each set also carries its IANA
  `timeZone`, which the client uses for display and the server uses for hidden-stamp time windows.
- **Coordinates.** The client sends `lat`, `lng` and `coordSystem` (`WGS84` | `GCJ02` | `BD09`). The server converts
  once at the boundary (`GeoCoordinates.parse`). Station points are stored in WGS-84. **Player coordinates are never
  stored**: only the judged distance and accuracy (whole metres) are kept on the stamp.
- **Region.** There are no WeChat-only fields. `openid` is never needed. Sets carry `regionCode` (`CN` | `US`).
- **Fairness guardrails (enforced on the server):**
  - Base stamps are free: location plus the station plate code. No purchase is involved.
  - A set completes on base stamps only. The merchant colour version never counts toward completion or reward tier.
  - The reward tier depends only on the hidden stamp (`GOLD`) versus no hidden stamp (`WHITE`).
  - Rewards are free, one per member per set, and not tradable. A reward can be gifted once to a mutual follower.
  - Nothing is granted for sharing. There are no paid or random draws.

## Data model (summary)

| Table | What it is |
|---|---|
| `passport_set` | Set definition: code, names, `region_code`, `city_code`, `time_zone`, `kind` (`LIMITED` / `ALWAYS`), UTC window, `status` (`DRAFT` / `LIVE` / `ARCHIVED`), glyph and tone |
| `passport_set_station` | A station in a set: glyph, WGS-84 point plus `coord_system`, `radius_m` (default 50), `plate_code_sha256`, `hidden` flag, `hint` and `reveal_rule_json`, optional colour-version `merchant_id` with two tones |
| `passport_stamp` | One row per member × station × variant (`BASE` / `MERCHANT`). Unique `(member_id, station_id, variant)` and `(member_id, idem_key)` |
| `passport_set_reward` | Per set × tier (`WHITE` / `GOLD`): item kind, `stock`, atomic `issued` counter, `hold_days`, pickup merchants |
| `passport_reward_claim` | A numbered claim: `claim_no`, status `HELD` / `PICKED_UP` / `EXPIRED` / `FORFEITED`, 6-digit pickup code, hold deadline, gift trail. The unique key `(set_id, member_id)` allows one claim per member per set, ever. The generated `active_no` / `active_pickup_code` columns plus unique keys stop two live claims from sharing a number or a code |
| `member_badge` (existing) | On completion: `badge_code = passport:<setCode>` (and `passport:<setCode>:gold` when the hidden stamp is found), `source_type = PASSPORT_SET` |
| `business_audit_event` (existing) | Merchant actions: `PASSPORT_COLOUR_UNLOCK`, `PASSPORT_REWARD_PICKUP` |

### Hidden stamp `reveal_rule_json`

```json
{ "windows": [ { "from": "18:00", "to": "02:00" } ], "dateFrom": "2026-12-15", "dateTo": "2027-02-28" }
```

- Each `windows[]` entry is a local wall-clock range in the set's `timeZone`. A range where `from > to` crosses
  midnight.
- `dateFrom` and `dateTo` are optional local dates, both inclusive.
- `null` means the stamp can be found any time during the set window.
- Weather rules (for example "下雪的夜里") are **not supported**. The server rejects unknown keys when loading the
  rule. This is owner question 5.

## Player endpoints

### `GET /api/passport/sets?cityCode=310100`

The page `passport-sets` uses this (states: normal, empty, error, signed-out). The list returns `LIVE` sets plus
`ARCHIVED` sets the member has stamps in ("往季"), ordered by `sortNo`. `cityCode` is optional.

```json
{ "code": 200, "data": { "items": [
  { "setId": 11, "setCode": "sh-winter-old-2026", "name": "冬季·老城", "nameEn": "Old Town · Winter",
    "regionCode": "CN", "cityCode": "310100", "timeZone": "Asia/Shanghai",
    "kind": "LIMITED", "phase": "LIVE", "startsAt": "2026-11-30T16:00:00Z", "endsAt": "2027-02-28T16:00:00Z",
    "glyph": "园", "tone": "#C8102E", "coverUrl": null,
    "total": 12, "got": 9, "hasHidden": true, "hiddenFound": false, "completed": false }
] } }
```

`phase` is one of `UPCOMING`, `LIVE` or `ENDED`. It is computed from the window and `status` at request time.
`total` counts non-hidden stations only.

### `GET /api/passport/sets/{setId}`

The page `stamp-set` uses this (states: normal, complete, complete-hidden, ended, and every `sheet-*`).

```json
{ "code": 200, "data": {
  "set": { "setId": 11, "name": "冬季·老城", "phase": "LIVE", "…": "same fields as the list item" },
  "progress": { "got": 9, "total": 12, "completed": false, "hiddenFound": false, "tier": null },
  "stations": [
    { "stationId": 101, "code": "yuyuan", "name": "豫园", "placeName": "豫园站", "glyph": "园", "sortNo": 1,
      "lat": 31.2272, "lng": 121.4921, "coordSystem": "WGS84", "radiusM": 50,
      "got": true, "earnedAt": "2026-12-10T07:42:00Z", "collectors": 2318,
      "merchant": { "merchantId": 7, "name": "绿波廊", "tone1": "#1F6E5A", "tone2": "#C9A227",
                    "unlocked": true, "colourEarnedAt": "2026-12-14T06:00:00Z" } }
  ],
  "hidden": { "stationId": 113, "found": false, "glyph": "?", "name": null, "hint": "下雪的夜里，去九曲桥走一走",
              "collectors": 37, "activeNow": false },
  "rewards": [ { "tier": "WHITE", "itemKind": "PIN", "name": "珐琅徽章", "stock": 500, "left": 123,
                 "soldOut": false, "eligible": false } ],
  "myClaim": null
} }
```

- `hidden.name`, `hidden.glyph` and the point stay masked (`null` / `"?"`) until this member has found the hidden
  stamp.
- `activeNow` reports whether the reveal rule matches at request time.
- `merchant` is `null` when the station has no colour version.
- `collectors` counts members with the base stamp.

### `POST /api/passport/stamps/earn`

The page `stamp-earn` uses this (states: locating, normal, scan, earned, far, already, bad-code, loc-denied).

The client requests location once, for this press only, and sends the scanned plate code.

```json
{ "stationId": 101, "plateCode": "YY-7Q2K", "lat": 31.22715, "lng": 121.49204, "coordSystem": "GCJ02",
  "accuracyM": 12, "idemKey": "6b0c8f5e-…" }
```

Success (also returned unchanged for a retry with the same `idemKey`, or a second press at the same station):

```json
{ "code": 200, "data": {
  "already": false,
  "stamp": { "stampId": 9001, "stationId": 101, "variant": "BASE", "earnedAt": "2026-12-18T08:20:00Z",
             "distanceM": 12 },
  "progress": { "got": 10, "total": 12, "completed": false, "hiddenFound": false, "tier": null },
  "newlyCompleted": false, "newlyGold": false } }
```

- `already: true` maps to the prototype state `already` ("今天已经盖过了").
- `newlyCompleted` / `newlyGold` are true only on the press that completed the set. That press also writes the
  `member_badge` row.

| errorCode | When | Prototype state |
|---|---|---|
| `FEATURE_OFF` | Flag is off | — |
| `NOT_FOUND` | Unknown station, or set not `LIVE` | error |
| `SET_NOT_ACTIVE` | Outside the set window | ended |
| `LOCATION_REQUIRED` | lat/lng/coordSystem missing or dirty | loc-denied |
| `ACCURACY_LOW` | accuracy > 80 m (missing accuracy counts as 80 m) | far ("再走近一点") |
| `TOO_FAR` | Distance > station `radius_m` (default 50 m). `data.distanceM` is returned | far |
| `BAD_PLATE_CODE` | Code does not match this station | bad-code |
| `HIDDEN_NOT_ACTIVE` | Hidden station outside its reveal rule | sheet-hidden ("还没出现") |

Idempotency: `uk_passport_stamp_member_station` (one per member per station) plus `uk_passport_stamp_member_idem`.
On a duplicate key, the server re-reads which key collided before it answers.

### `GET /api/passport/stations/{stationId}/merchant-code`

The page `stamp-set` uses this (`sheet-base`, "到店核销"). It returns a short-lived signed code that the member
shows at the partner shop after any purchase. The shop scans it to unlock the colour version.

```json
{ "code": 200, "data": { "code": "CYP1-35-9-1BQ4L8-K3J9QW7M2P", "expiresAt": "2026-12-18T08:30:00Z",
                         "merchantName": "绿波廊" } }
```

| errorCode | When |
|---|---|
| `NO_MERCHANT_VERSION` | Station has no colour version |
| `BASE_REQUIRED` | Member has no base stamp here yet |
| `ALREADY_UNLOCKED` | Colour version already unlocked (data carries `colourEarnedAt`) |

The code is stateless: HMAC-SHA256 under the existing `verify.dyncode-secret` (falling back to `token.secret`). It is
valid for 10 minutes and bound to station × member.

### `GET /api/passport/sets/{setId}/rewards`

The page `set-reward` uses this (states: normal, locked, claimed, picked-up, sold-out, expired).

```json
{ "code": 200, "data": {
  "progress": { "got": 12, "total": 12, "completed": true, "hiddenFound": true, "tier": "GOLD" },
  "rewards": [ { "rewardId": 21, "tier": "WHITE", "itemKind": "PIN", "name": "珐琅徽章 · 白卡", "stock": 500,
                 "left": 123, "soldOut": false, "eligible": true, "holdDays": 14, "claimEndsAt": null },
               { "rewardId": 22, "tier": "GOLD", "…": "…" } ],
  "shops": [ { "merchantId": 7, "name": "城隍庙文创店", "address": "方浜中路 249 号", "businessTime": "10:00 – 21:00" } ],
  "myClaim": null } }
```

### `POST /api/passport/sets/{setId}/rewards/claim`

The page `set-reward` uses this (the claim alert "领取 #378 / 500？", `claim-gold`).

```json
{ "tier": "GOLD", "pickupMerchantId": 7, "idemKey": "c1d2…" }
```

```json
{ "code": 200, "data": { "claim": {
  "claimId": 501, "setId": 11, "tier": "GOLD", "itemKind": "PIN", "claimNo": 378, "stock": 500,
  "status": "HELD", "pickupCode": "739201", "holdUntil": "2027-01-01T08:20:00Z",
  "pickupMerchant": { "merchantId": 7, "name": "城隍庙文创店", "address": "方浜中路 249 号" },
  "gifted": false, "mine": true } } }
```

**Numbering.**
1. Claims for one set are serialised by `SELECT … FOR UPDATE` on that set's reward rows.
2. A new number comes from `UPDATE passport_set_reward SET issued = LAST_INSERT_ID(issued + 1) WHERE issued < stock`.
3. When fresh numbers run out, the lowest number freed by an `EXPIRED` or `FORFEITED` claim is reused. That is the
   prototype's "退回给其他人".
4. `uk_passport_claim_active_no` keeps two live claims from holding the same number.

A repeat call by the same member returns the existing claim (`uk_passport_claim_set_member`).

| errorCode | When |
|---|---|
| `NOT_ELIGIBLE` | Set not complete, or GOLD without the hidden stamp |
| `SOLD_OUT` | No fresh or returned numbers left |
| `CLAIM_CLOSED` | After `claimEndsAt`, or the set is `ARCHIVED` |
| `BAD_SHOP` | `pickupMerchantId` is not one of the reward's shops |
| `ALREADY_CLAIMED_SET` | Member already has a claim in this set that is `EXPIRED` / `FORFEITED` (one per season, ever) |

### `GET /api/passport/claims/mine`

Returns the claims the member currently **holds**, including gifts received. Each item has the same shape as
`claim`, with `mine: false` when it was gifted in.

### `POST /api/passport/claims/{claimId}/shop` — `{ "pickupMerchantId": 9 }`

"换一家店领取". This is only allowed for the holder while the claim is `HELD`. The pickup code is unchanged.
Errors: `NOT_FOUND`, `NOT_HELD`, `BAD_SHOP`.

### `POST /api/passport/claims/{claimId}/forfeit`

"放弃领取". The holder releases the number (status `FORFEITED`), and it becomes available to others. The member can't
claim this set again. Errors: `NOT_FOUND`, `NOT_HELD`.

### `POST /api/passport/claims/{claimId}/gift` — `{ "toMemberId": 88 }`

"转赠给好友". This is only allowed for the original claimant, while the claim is `HELD` and has not been gifted
before. The recipient must be a mutual follower (`ums_member_follow` both ways). A new pickup code is issued and the
old code stops working. The hold deadline is unchanged.

| errorCode | When |
|---|---|
| `NOT_FOUND` | — |
| `NOT_HELD` | — |
| `ALREADY_GIFTED` | — |
| `NOT_FRIENDS` | — |
| `SELF_GIFT` | — |

## Merchant endpoints

All merchant endpoints need `merchant:verify`. They never return the player's identity, only the claim number, tier
and set.

### `POST /api/passport/merchant/colour-unlock` — `{ "code": "CYP1-…" }`

The shop scans the member's code after a purchase. On success the shop's colour version is unlocked for that member
(`passport_stamp` variant `MERCHANT`, source `MERCHANT_VERIFY`), and `business_audit_event` gets
`PASSPORT_COLOUR_UNLOCK`.

```json
{ "code": 200, "data": { "already": false, "stationName": "豫园", "setName": "冬季·老城",
                         "colourEarnedAt": "2026-12-18T08:22:00Z" } }
```

| errorCode | When |
|---|---|
| `BAD_CODE` | Bad signature or format |
| `CODE_EXPIRED` | — |
| `WRONG_MERCHANT` | The station's colour merchant is not the scanning merchant |
| `BASE_REQUIRED` | — |

### `POST /api/passport/merchant/pickup/lookup` — `{ "pickupCode": "739201" }`

This is read-only.

```json
{ "code": 200, "data": { "claimNo": 378, "stock": 500, "tier": "GOLD", "itemKind": "PIN",
                         "setName": "冬季·老城", "status": "HELD", "holdUntil": "2027-01-01T08:20:00Z",
                         "thisShop": true } }
```

### `POST /api/passport/merchant/pickup/redeem` — `{ "pickupCode": "739201" }`

This hands over the item: a CAS from `HELD` to `PICKED_UP`, plus `business_audit_event` `PASSPORT_REWARD_PICKUP`.

| errorCode | When |
|---|---|
| `BAD_CODE` | No live claim with that code (this also covers a code already picked up, expired or forfeited) |
| `WRONG_MERCHANT` | This shop is not the claim's chosen shop |
| `EXPIRED` | Hold deadline passed (the job has not flipped it yet) |

## Job

`passportRewardExpiryTask.run()` (`sys_job`, registered paused, hourly at minute 7). It flips `HELD` claims whose
`hold_until_utc` has passed to `EXPIRED` and stamps `released_at_utc`. The generated `active_no` / `active_pickup_code`
columns then free the number and the code.

## Seeding a set (ops, until an admin console exists)

There is no admin UI yet. Adding one needs new RBAC permission strings, which is an ask-first change (see the lane
report). Ops can insert a `DRAFT` set with SQL, review it, then flip it to `LIVE`:

```sql
INSERT INTO passport_set (set_code,name,name_en,region_code,city_code,time_zone,kind,starts_at_utc,ends_at_utc,status,glyph,tone,sort_no,create_time,update_time)
VALUES ('sh-winter-old-2026','冬季·老城','Old Town · Winter','CN','310100','Asia/Shanghai','LIMITED',
        '2026-11-30 16:00:00','2027-02-28 16:00:00','DRAFT','园','#C8102E',10,UTC_TIMESTAMP(),UTC_TIMESTAMP())
-- stations: plate_code_sha256 = SHA2(UPPER(TRIM('YY-7Q2K')),256), lat/lng already WGS-84
```
