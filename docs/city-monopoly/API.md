# City Monopoly (城市大富翁) backend API

The owner approved this module on 2026-12-19 (decision #60). The rules come from `handoff/CITY-MONOPOLY-PLAN-1204.md` §2 in chein-app, branch `native/launch-1217`. This module is separate from roam fog: it has its own tables (`monopoly_*`), services (`com.chengyinhub.business.service.monopoly`) and controller (`ApiMonopolyController`).

## Common conventions

- **Base path:** `/api/monopoly`. The app and the mini-program use the same paths and the same JWT login (`Authorization: Bearer <token>`). No path is anonymous.
- **Envelope:** the project's `AjaxResult`.
  - Success: `{"code":200,"msg":"操作成功","data":{...}}`.
  - Game-rule error: `{"code":<400|403|404|409>,"msg":"<中文文案>","errorCode":"<STABLE_CODE>"}`. `STAY_LONGER` also carries `data.secondsLeft`.
  - Clients branch on `errorCode`. The `msg` text may change.
- **Not logged in:** `{"code":401,"msg":"请先登录"}`.
- **Bad path ids or coordinates:** `{"code":500,"msg":"参数有误"}` (the project's `error()`), returned before any service call.
- **Every write (POST) requires two headers:**
  - `Idempotency-Key`: 8 to 64 characters from `[A-Za-z0-9_-]`. `body.requestId` is accepted instead. Repeating a key returns the first response with `"replayed":true` and changes nothing. Reusing a key for a different action returns `409 REQUEST_ID_REUSED`.
  - `X-Device-Id`: 8 to 64 characters from `[A-Za-z0-9_-]`. A stable id per install, used by the anti-alt-account rules.
- **Location** for actions that need presence goes in the JSON body:
  - `lat`, `lng`: WGS-84.
  - `accuracy`: metres, required, at most 50.
  - `simulated`: `true` when the OS flags a mock location.
  - The server measures distance to the shop (at most 40 m) and speed between checks. It reuses `ArriveLocationGuardPolicy`: max 8 m/s, 5 s throttle, 40 km per rolling hour. Every decision, accepted or rejected, is written to `monopoly_location_fix`. Only the shop's coordinates are stored, never the raw player track.
- **Times:** ISO-8601 local strings in Asia/Shanghai without an offset, e.g. `2026-12-21T10:00:30`.
- **Coins:**
  - There is no transfer between players. Paying rent destroys the visitor's coins and the system pays the holder the same amount; these are two separate ledger rows.
  - The balance never goes below 0.
  - Each change writes one row to `monopoly_coin_ledger` under a unique key, so a retried event is never applied twice.

### Request body for writes (`ActionBody`)

```json
{
  "requestId": "optional if Idempotency-Key header is sent",
  "lat": 31.2120, "lng": 121.4410, "accuracy": 8, "simulated": false,
  "photoUrl": "https://… (check-in only; an uploaded, moderated image URL)",
  "raise": false
}
```

### Location and anti-alt errors (any endpoint that needs presence)

| HTTP | errorCode | Meaning |
|---|---|---|
| 400 | `LOCATION_REQUIRED` / `LOCATION_INVALID` | No coordinates / invalid coordinates |
| 403 | `LOCATION_SIMULATED` | The OS reports a mock location |
| 403 | `LOCATION_ACCURACY_MISSING` / `LOCATION_ACCURACY_LOW` | Accuracy missing / worse than 50 m |
| 403 | `OUT_OF_RANGE` | More than 40 m from the shop |
| 403 | `ARRIVE_GUARD_THROTTLE` | Less than 5 s since the last check (retry) |
| 403 | `ARRIVE_GUARD_SPEED` / `ARRIVE_GUARD_WINDOW_DISTANCE` | Impossible speed / more than 40 km in an hour |
| 400 | `DEVICE_REQUIRED` | `X-Device-Id` missing or malformed |
| 403 | `ALT_DEVICE_LIMIT` | The device is already linked to 2 accounts in 30 days |
| 403 | `ALT_ACCOUNT_LINKED` | The two accounts share a device, so they cannot pay rent to, attack or buy from each other |
| 400 | `REQUEST_ID_REQUIRED` | Idempotency key missing or malformed |
| 409 | `REQUEST_ID_REUSED` / `REQUEST_IN_PROGRESS` | Key used for another action / the same request is still running |
| 409 | `INSUFFICIENT_COINS` | Not enough coins (nothing written) |
| 404 | `SHOP_NOT_FOUND` | The shop does not exist or is taken down |
| 409 | `SHOP_CHANGED` | The shop changed under you; refresh |

### The `ShopView` object (returned by several reads)

| Field | Meaning |
|---|---|
| `id`, `name`, `category`, `categoryLabel` | Shop identity. `category` is one of RESTAURANT/CAFE/BAKERY/BAR/BOOKSTORE/STORE/LANDMARK/PARK/LANE |
| `tier` | Price tier 1 to 4 |
| `lat`, `lng` | Shop position |
| `coverUrl`, `districtId` | Cover image and district |
| `state` | `EMPTY`, `HELD`, `WEATHERED` or `FADED` |
| `level` | 1 插旗, 2 前哨, 3 据点, 4 地标旗 |
| `ownership` | `MINE`, `OTHER`, `EMPTY` or `FADED` |
| `holderMemberId` | Current holder |
| `claimPrice` | Price to claim |
| `reclaimPrice` | Only for the former holder during the 7-day faded window |
| `reclaimUntil` | End of that window |
| `set` | `{fullCategorySet, halfDistrict, multiplier}` for the holder |
| `nextVisitNo`, `regular` | This viewer's next visit number, and whether it is a regular (3rd+) visit |
| `rentForMe` | What a check-in costs this viewer now |
| `reputationForMe` | 声望 this viewer would gain |
| `weathered` | True when rent is halved |
| `protectedUntil`, `shieldUntil` | Only while active |
| `tendedAt` | Owner only |
| `buyoutPrice` | Offer price if held (value × 1.6) |
| `takeoverFee` | Take-over stake without 加注 |

## Reads

### GET `/api/monopoly/me`
- **Response `data`:**
  - `memberId`, `coins`, `reputation`, `reputationLevel` (1 to 6)
  - `nextLevelAt` (-1 at the top level)
  - `unlocks`: from `TEXT_NOTE`, `PHOTO_POST`, `PIN_3D`, `DICE_PLUS_ONE`, `BUYOUT_OFFER`, `START_TEAM`
  - `title`, `showStatus`, `shopsHeld`
  - `season`: same as `progress` in GET `/season`
  - `incomingBattles`, `incomingOffers`, `chanceDrawsLeft`
- The first call creates the wallet with the starting grant.
- **Errors:** 401.

### GET `/api/monopoly/shops/nearby?lat=&lng=&radius=`
- `radius` is in metres, default 800, clamped to 100 to 3000.
- **Response:** `{radiusM, shops:[ShopView + distanceM]}`, nearest first, at most 300.
- **Errors:** 401; 500 `经纬度格式不正确`.

### GET `/api/monopoly/shops/{shopId}`
- **Response:** `ShopView` plus `districtName`, `checkedInToday`, `openBattle`.
- **Errors:** 401; 404 `SHOP_NOT_FOUND`.

### GET `/api/monopoly/my/shops`
- **Response:** `{marks:[{visitId, shopId, shopName, visitorMemberId|null, anonymous, rentPaid, visitDate}], shops:[ShopView]}`.
- `marks` are the people who left their mark on your shops. Visitors who hid their status show `visitorMemberId:null`.
- **Errors:** 401.

### GET `/api/monopoly/deeds`
- **Response:** `{totalDeeds, districts:[{districtId, districtName, totalShops, collectedShops, deeds:[{id, shopId, shopName, category, districtId, photoUrl, visitNo, createdAt}]}]}`.
- **Errors:** 401.

### GET `/api/monopoly/route/today?lat=&lng=`
- The first call of the day needs `lat`/`lng`. It picks one of your shops, one rival shop and one empty shop within 1.5 km. If a kind is missing, the nearest other shop fills the slot.
- **Response:** `{date, stops:[{slot: OWN|RIVAL|EMPTY, shopId, name, category, lat, lng, done}], bonusGranted, chanceDrawsLeft}`.
- A stop is done by an arrival, check-in or claim at that shop. When all three are done, `bonusGranted` becomes true and you get one extra chance card today.
- **Errors:** 401; 400 `LOCATION_REQUIRED`.

### GET `/api/monopoly/season`
- **Response:** `{seasonNo, startsAt, endsAt, progress:{goals:[{code: OWN_SHOPS|COMPLETE_SET|REPUTATION_LEVEL, value, target, done}], allMet, prizeCoins:500, prizeTitle:"街区之王"}}`.
- **Errors:** 401.

### GET `/api/monopoly/tolls`
- **Response:** `{weekCode, items:[{weekCode, shopsCount, amountDue, amountPaid, createTime}]}`. At most 12 weeks.
- **Errors:** 401.

### GET `/api/monopoly/ledger?beforeId=&limit=`
- `limit` defaults to 30, maximum 100.
- **Response:** `{items:[{id, delta, balanceAfter, reason, refType, refId, createdAt}], nextBeforeId}`.
- `reason` is one of: `STARTING_GRANT`, `CHECKIN_RENT`, `RENT_INCOME`, `CLAIM`, `RECLAIM`, `SHIELD`, `TAKEOVER_STAKE`, `TAKEOVER_REFUND`, `BUYOUT_ESCROW`, `BUYOUT_PROCEEDS`, `BUYOUT_REFUND`, `CHANCE`, `SEASON_PRIZE`, `CITY_TOLL`.
- **Errors:** 401.

### GET `/api/monopoly/battles/{battleId}`
- Only the attacker or the defender can read a battle.
- **Response:** `BattleView`:
  - `id`, `shopId`, `attackerType` (`PLAYER` or `AI`), `attackerMemberId`, `defenderMemberId`
  - `raised`, `stake`
  - `attackRoll`, `attackMod`, `attackTotal`
  - `defendRoll`, `defendMod`, `defendTotal`, `defendAuto`
  - `status`: `OPEN`, `DEFENDED`, `TAKEN` or `VOID`
  - `defendDeadline`, `resolvedAt`
- **Errors:** 401; 404 `BATTLE_NOT_FOUND`.

### GET `/api/monopoly/battles/incoming`
- **Response:** `{items:[BattleView]}`: open battles against your shops.
- **Errors:** 401.

### GET `/api/monopoly/offers?box=in|out`
- **Response:** `{items:[{id, shopId, buyerMemberId, holderMemberId, price, status: PENDING|ACCEPTED|DECLINED|EXPIRED|CANCELLED, expiresAt, resolvedAt}]}`.
- **Errors:** 401; 500 if `box` is not `in` or `out`.

## Writes

All writes need `Idempotency-Key` and `X-Device-Id`, and accept `ActionBody`.

### POST `/api/monopoly/shops/{shopId}/checkin`
Photo check-in at another player's shop or an empty shop.
- **Body:** location plus `photoUrl` (https).
- **Rules:**
  - Once per shop per day.
  - At a rival shop: rent = base rent by tier × level multiplier × colour set (×2 for a full category set in the district, ×1.2 for half the district) × 0.5 if weathered × 0.5 from your 3rd visit (regular). Rounded up, at least 1. A faded shop charges no rent.
  - 声望: +3 at a rival shop, +2 extra on the first visit to any shop.
  - The photo becomes a deed.
- **Response:** `{visitId, shopId, visitNo, regular, rentPaid, setMultiplier, reputationGain, reputation, reputationLevel, canClaim, deed:{…}, wallet:{…}}`.
- **Errors:**
  - the location, anti-alt and idempotency errors above
  - 400 `PHOTO_REQUIRED`
  - 409 `OWN_SHOP` (use arrival), `ALREADY_CHECKED_IN_TODAY`, `INSUFFICIENT_COINS`

### POST `/api/monopoly/shops/{shopId}/claim/start`
- **Body:** location.
- **Rule:** the shop must have no holder (empty or faded) and you must have checked in there today.
- **Response:** `{presenceId, shopId, startedAt, confirmAfter (+60 s), expiresAt (+15 min)}`.
- **Errors:** location and anti-alt errors; 409 `SHOP_HELD`, `CHECKIN_FIRST`.

### POST `/api/monopoly/shops/{shopId}/claim/confirm`
- **Body:** location, still within range.
- **Rules:**
  - Price by tier: ✦60 / 120 / 240 / 400.
  - The former holder of a faded shop pays half within 7 days and keeps the old level. Anyone else gets level 1.
  - 24 h protection starts and the weathering clock restarts.
- **Response:** `{shopId, reclaim, pricePaid, balanceAfter, protectedUntil, level}`.
- **Errors:**
  - location and anti-alt errors
  - 409 `PRESENCE_REQUIRED`, `PRESENCE_EXPIRED`, `STAY_LONGER` (`data.secondsLeft`), `SHOP_HELD`, `INSUFFICIENT_COINS`

### POST `/api/monopoly/shops/{shopId}/arrival/start`
Your own shop; no photo is needed.
- **Body:** location.
- **Response:** `{presenceId, shopId, startedAt, confirmAfter (+30 s), expiresAt}`.
- **Errors:** location and anti-alt errors; 403 `NOT_YOUR_SHOP`.

### POST `/api/monopoly/shops/{shopId}/arrival/confirm`
- **Body:** location.
- **Rule:** after about 30 s within range, refreshes the weathering clock. The shop is weathered after 7 days without a visit (rent halved) and faded after 15 days.
- **Response:** `{shopId, tendedAt, weatheredAt, fadesAt}`.
- **Errors:** location and anti-alt errors; 403 `NOT_YOUR_SHOP`; 409 `PRESENCE_REQUIRED`, `PRESENCE_EXPIRED`, `STAY_LONGER`.

### POST `/api/monopoly/shops/{shopId}/shield`
- **Body:** none needed besides the headers.
- **Rule:** ✦60 for 12 h; extends an active shield.
- **Response:** `{shopId, shieldUntil, balanceAfter}`.
- **Errors:** 403 `NOT_YOUR_SHOP`; 409 `INSUFFICIENT_COINS`.

### POST `/api/monopoly/shops/{shopId}/attack`
- **Body:** location, `raise` (加注).
- **Rules:**
  - The stake is claim price × 25%, doubled with 加注. It is destroyed whatever the outcome.
  - The server rolls a d20 for the attacker, +1 at 声望 Lv4.
  - The defender has 10 minutes to defend. No seconds countdown is shown.
- **Response:** `BattleView` (`status:"OPEN"`).
- **Errors:**
  - location and anti-alt errors
  - 409 `SHOP_EMPTY`, `OWN_SHOP`, `SHOP_PROTECTED`, `SHOP_SHIELDED`, `BATTLE_IN_PROGRESS`, `INSUFFICIENT_COINS`, `SHOP_CHANGED`

### POST `/api/monopoly/battles/{battleId}/defend`
- **Body:** location at the shop.
- **Rules:**
  - The server rolls a d20 for the defender, +1 at Lv4.
  - The attacker wins only with a strictly higher total; a tie goes to the defender.
  - A winning attacker takes the shop with 24 h protection, one level higher if they raised.
  - If the defender does not come, the system rolls one unmodified d20 for them when the window ends (job `settleBattles`).
- **Response:** `BattleView` (`DEFENDED`, `TAKEN` or `VOID`).
- **Errors:** location and anti-alt errors; 404 `BATTLE_NOT_FOUND`; 403 `NOT_DEFENDER`; 409 `BATTLE_CLOSED`, `DEFEND_WINDOW_CLOSED`.

### POST `/api/monopoly/shops/{shopId}/offers`
- **Body:** headers only.
- **Rules:**
  - Needs 声望 Lv5.
  - Price = shop value (claim price × level multiplier) × 1.6. It is taken from the buyer and held in escrow.
  - The holder has 24 h to accept.
- **Response:** `OfferView`.
- **Errors:** 403 `UNLOCK_REQUIRED`, `ALT_ACCOUNT_LINKED`; 409 `SHOP_EMPTY`, `OWN_SHOP`, `OFFER_EXISTS`, `INSUFFICIENT_COINS`.

### POST `/api/monopoly/offers/{offerId}/accept`
- **Rules:**
  - The holder only, within 24 h.
  - The system pays the holder the price and the shop passes to the buyer with its level and 24 h protection.
  - Other pending offers on the shop are cancelled and refunded.
- **Response:** `OfferView` (`ACCEPTED`).
- **Errors:** 404 `OFFER_NOT_FOUND`; 403 `NOT_OFFER_HOLDER`, `ALT_ACCOUNT_LINKED`; 409 `OFFER_CLOSED`, `OFFER_EXPIRED`, `SHOP_CHANGED`.

### POST `/api/monopoly/offers/{offerId}/decline`
- The holder declines and the buyer's escrow is refunded.
- **Response:** `OfferView` (`DECLINED`).
- **Errors:** 404 `OFFER_NOT_FOUND`; 403 `NOT_OFFER_HOLDER`; 409 `OFFER_CLOSED`.

### POST `/api/monopoly/offers/{offerId}/cancel`
- The buyer withdraws and the escrow is refunded.
- **Response:** `OfferView` (`CANCELLED`).
- **Errors:** 404 `OFFER_NOT_FOUND`; 403 `NOT_OFFER_BUYER`; 409 `OFFER_CLOSED`.

### POST `/api/monopoly/chance/draw`
- **Rules:**
  - 2 draws a day, plus 1 when today's route is complete.
  - The card face is a server roll, recorded. The reward is a fixed ✦15.
- **Response:** `{card, reward:15, balanceAfter, drawNo, chanceDrawsLeft}`.
- **Errors:** 400 `DEVICE_REQUIRED`; 409 `NO_DRAWS_LEFT`.

### POST `/api/monopoly/settings`
- **Body:** `{"showStatus": true|false}`. No idempotency key is needed because the call is naturally idempotent.
- **Rule:** with `false`, your check-ins are recorded without your name.
- **Response:** `{showStatus}`.
- **Errors:** 401; 500 `缺少 showStatus`.

## Scheduled jobs (`sys_job`, registered paused by `migration_20261219_city_monopoly_jobs.sql`)

| invoke_target | Cron | What it does |
|---|---|---|
| `monopolyTask.weathering()` | hourly | 7 d → weathered, 15 d → faded (pending offers refunded), +7 d → released |
| `monopolyTask.settleBattles()` | every minute | Auto-rolls for absent defenders after the 10-minute window |
| `monopolyTask.expireOffers()` | every 5 min | Expires offers older than 24 h and refunds the escrow |
| `monopolyTask.aiAttack()` | every 5 min | AI attack, at most once per 1800 s overall and once per shop per 3600 s |
| `monopolyTask.season()` | daily 00:05 | Opens season 1, then settles 28-day seasons (✦500 + 街区之王 for all three goals) and opens the next |
| `monopolyTask.cityToll()` | Mondays 00:10 | Weekly 城市局 toll, once per ISO week; never below 0. There are no daily street tolls |
| `monopolyTask.importShops()` | daily 03:20 | Read-only import from `mms_merchant` and `roam_poi` into open districts, idempotent |

"Game seconds" are server-clock seconds (Asia/Shanghai).

## Values not fixed by the plan (PROPOSED, owner to confirm)

These are constants in `MonopolyRules`:

| Constant | Value |
|---|---|
| `STARTING_COINS` | 200 |
| `TAKEOVER_FEE_RATIO` | 25% of claim price |
| Weekly toll | 1 × (base rent × level multiplier) per held shop |
| AI take-over outcome | The shop loses one level; at level 1 it is released |
| `ROUTE_RADIUS_METERS` | 1500 |
| Device limit | 2 accounts per device in 30 days |
| Faded shop | Anyone may claim it at full price |
