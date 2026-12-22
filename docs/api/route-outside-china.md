# Routes outside China (for example the United States)

The iPhone app uses this page to publish a route whose stops are outside mainland China.

## Order of calls

Always save a draft first. Then set the country, check, and publish.

| # | Call | What it does |
|---|---|---|
| 1 | `POST /api/topic/v2/create` (JSON body, `saveDraft: 1`) | Saves the route as a draft. Stops keep the `latitude` / `longitude` text exactly as sent. |
| 2 | `POST /api/template/topic-template/place-country` (form: `topicId`, `scope`, `placeCountryCode`) | Stores the country of the route. |
| 3 | `GET /api/topic/publish-check?topicId=…&scope=…` | Lists what would block publishing. Read-only. |
| 4 | `POST /api/topic/publish-draft` (form: `id`, `scope`, …) | Publishes the draft (pro mode sends it to review, simple modes publish it immediately). |
| — | `POST /api/topic/v2/update` | Edits the draft. You can call it between any of these steps. |
| — | `POST /api/template/topic-template/binding-status` (form: `topicId`, `scope`) | Reads the stored `placeCountryCode` back. |

**Why the draft comes first.** The country can only be changed while the route is a draft, waiting for review, or refused. If you create a simple route with `saveDraft: 0`, it goes live right away without a country, and `place-country` then answers 403 `主题已过审，地点结构只能在草稿/待审/驳回时修改`.

## Fields

| Field | Where | Rule |
|---|---|---|
| `nodes[].latitude`, `nodes[].longitude` | create / update | Decimal text. Outside China, send **WGS-84** (Apple's MapKit gives WGS-84 outside China). The server never shifts these values and stores them byte for byte. |
| `nodes[].name`, `nodes[].address` | create / update | Both required for every stop that has a place. |
| `placeCountryCode` | place-country | ISO 3166-1 alpha-2, **upper case** (`US`, `JP`, `HK`). Lower case (`us`) is refused with 400. An empty value clears the country. The server never guesses a country. |
| `cityCode` | — | Chinese 6-digit codes only. Leave it out for a US route. |

## Which positions are accepted (pro mode)

| Chosen country | Accepted stop positions |
|---|---|
| none, or `CN` | Inside the China box (lat 0.8293–55.8271, lng 72.004–137.8347), the same as before. |
| `US` | The 48 states, Alaska (including the Aleutians west of 180°), Hawaii (including the Northwestern islands), Puerto Rico and the US Virgin Islands. |
| any other code (`HK`, `MO`, `TW`, `JP`, `GB`, …) | Any valid position on Earth (lat −90…90, lng −180…180), except 0/0. |

Every country refuses the untouched map default of the editor (`31.230416, 121.473701`).

## Error codes

Publish answers with the existing error shape: `code` ≠ 200, `msg`, and `data.issues[]` = `{level, code, nodeId, field, message}`. `publish-check` returns the same `code` and `nodeId` in its list. `message` names the stop.

| `code` | When | `message` (example) |
|---|---|---|
| `NODE_COUNTRY_REQUIRED` | A stop is outside China and no country is set. | `站点「Statue of Liberty」不在中国境内，请先选择路线所在的国家或地区` |
| `NODE_POSITION_OUTSIDE_COUNTRY` | A stop does not fit the chosen country: swapped latitude and longitude, or a pin in the wrong place. | `站点「Statue of Liberty」的位置不在所选国家或地区（US）范围内，请检查地图选点，或经纬度是否填反` |
| `NODE_POSITION_INVALID` | Country set (not `CN`) and the stop is at 0/0. | `站点「…」的坐标是 0/0，请在地图上选定真实地点` |
| `TOPIC_BUNDLE_INVALID` | Unchanged older cases: missing name or address (`节点缺少真实地点名称或地址`), number not readable or out of range (`节点纬度无效` / `节点经度无效`), editor default (`站点「…」还在地图默认位置，请在地图上选定真实地点`). | — |

What the app should do:

- `NODE_COUNTRY_REQUIRED`: open the country picker, then call `place-country`.
- `NODE_POSITION_OUTSIDE_COUNTRY` and `NODE_POSITION_INVALID`: jump to the stop with `nodeId` and ask for a new pin.

## Simple modes (`publish_mode` `simple` / `ai_simple`)

These modes do not run the country check.

- `simple`: no position check at publish.
- `ai_simple`: each stop needs a readable position within lat −90…90 and lng −180…180 (`AI_SIMPLE_LOCATION_INVALID`).

So a US route publishes in both modes even without a country. Still set the country (draft first, see above), because statistics by country read it.

## Playing a US route

Start and arrival checks compare the player's position with the stop's position by plain distance (300 m at start). Both are WGS-84 outside China, so send the phone's position as it is.

## Not available for places outside China

- The server's address search and address lookup (`/api/map/place-search`, geocode) only cover China. Take US places from the phone's own map.
- The route line on the detail page uses a China-only provider. Outside China there is no line, and the app falls back to straight lines between stops.

## Selling a US self-play route with a pass

Proved on the server by `UsRoutePassSaleMySqlIT` (real MySQL, real mappers and services; payment, notices, media and maps are doubles). The app sends `v2/create` → `place-country` → `publish-draft` and then only reads `publish-status`. It never calls `/api/topic/pricing/confirm`. Players open the route with a platform pass.

### What happens after each step

`GET /api/topic/publish-status?topicId=…&scope=…` returns `publicationStatus`. The `publish-draft` response carries the same values at the top level: `saleOpen` = `sale.onSale`, `commercialNextStep` = `sale.nextStep`, `commercialAwaitingReview` = `sale.awaitingReview`.

| After | `lifecycle` | `sale.onSale` | `sale.lifecycleSaleOpen` | `sale.awaitingReview` | `sale.nextStep` | `sale.blockReason` | `review.state` | `visibility.visible` | `playable.playable` |
|---|---|---|---|---|---|---|---|---|---|
| 1 `v2/create` (`saveDraft: 1`) + `place-country` `US` | 0 DRAFT | false | false | false | — | `lifecycle 必须为 SELLING` | DRAFT | false | false |
| 2 `publish-draft` | 7 PENDING_REVIEW | false | false | true | `已提交立项审核，审核与定价完成前尚未开售` | `lifecycle 必须为 SELLING` | PENDING | true | true |
| 3 platform approves the project review | 2 PRICING | false | false | true | `请在定价工作台保存完整开售参数，保存后自动提交开售审核` (see open point 3) | `lifecycle 必须为 SELLING` | PENDING | true | true |
| 4 platform approves the sale review | 3 SELLING | true | true | false | — | — | PENDING | true | true |
| 5 a pass member takes the route | 3 SELLING | true | true | false | — | — | PENDING | true | true |

- Step 2 opens two review tasks: the content review (`TOPIC`) and the project review (`TOPIC_PROJECT_REVIEW`). The route is public right away ("publish first, review after").
- Step 3: approving the project review moves the route to PRICING and, in the same transaction, submits the sale review (`TOPIC_SALE_REVIEW`) with the saved `selfPlayPrice`. No `pricing/confirm` is needed. The sale review snapshot has `feePlatformRate: null` and no tickets.
- Step 4: approving the sale review runs the final sale check and sets SELLING with `sellingStartedAt`. It passes although `fee_platform_rate` is empty, because the route has no tickets.
- Up to one second right after step 4, `sale.onSale` can still be `false` with `blockReason` `sellingStartedAt 尚未到达，拒绝售卖` (the start time is stored in whole seconds and may round up). Poll again.
- `review.state` stays PENDING until the content review is approved. It does not block selling or playing; do not wait for `review.passed`.

### Players

| Player | `POST /api/registration/create` with `ownerType: 1`, `ownerId: <topicId>` | Result |
|---|---|---|
| Has a running platform pass | order of 0 (original price 29), finished at once | Can start the route and read all chapters. Exactly one `platform_pass_claim` row. Sending the same `requestId` again returns the same order. |
| No pass | refused: `支付费率快照缺失或非法,暂不可支付` | No order row, no claim row. See open point 2. |

The buyer must have a bound phone number (`请先绑定手机号，再购买`) and a participant record whose name equals `realName`. The pass order is valid until the earliest of: 90 days after the order, the end of the route, the end of the pass segment.

### What the author has to send

| Field | Call | Rule | Refused where, if wrong |
|---|---|---|---|
| `productType: 1`, `publishMode: "pro"`, `saveDraft: 1` | `v2/create` | City orienteering, professional mode, draft first. | — |
| `clubId` = the author's **own** club | `v2/create` | The author must be a club leader and own this club. A club leader who leaves it out gets `请选择发起经典定向团的合作俱乐部` at create (controller check, read from code). Without an own club the route can never reach SELLING (see below). | sale-review approval |
| `selfPlay: 1`, `selfPlayPrice` > 0 (e.g. `29`) | `v2/create` | The price is frozen into the sale review as saved. | — |
| `tickets: []` | `v2/create` | No tickets. With paid tickets, the sale check also needs a platform fee rate. | — |
| `recruitDeadline` | `v2/create` | Leave it out. | — |
| `startDate`, `endDate` | `v2/create` | **Required.** Text `yyyy-MM-dd HH:mm:ss`, China time (GMT+8). Sent without them (and without `saleEndAt`), the sale review approval fails with `主题没有售票截止时间`: no sale end can be derived. | sale-review approval |
| `saleEndAt` | `v2/create` | Must not be later than the end of the route (`endDate`, whole day, China time): `售票截止时间不能晚于主题结束时间`. If left out on a club route, the server sets it to `endDate`. Without a club it stays empty: `主题没有售票截止时间`. | sale-review approval |
| `imgUrl` | `v2/create` | Required (`请上传主题封面`, controller). Must be a URL returned by the media upload API; other URLs are refused by the service (`imgUrl：媒体来源未经审核，请重新上传`). | `v2/create` |
| stops: `name`, `address`, `latitude`, `longitude` | `v2/create` | See "Fields" above. | `publish-draft` |
| `placeCountryCode: "US"` | `place-country` | See above. | `publish-draft` |
| publisher identity | — | A paid route needs the author's publisher identity record (controller check, read from code). | `publish-draft` |

Author without an own club (plain member publishing without `clubId`): publishing and the project review pass, the sale review approval always fails and the whole approval is rolled back:

| Sent | Sale-review approval answer |
|---|---|
| `openClubPool` left out (server opens the club pool) | `开放商家或俱乐部承接的主题必须有招商截止日期` |
| `openClubPool: 0` | `GUIDED_TICKET 必须恰好一个 ORGANIZER，当前=0` |
| `openClubPool: 0`, no `saleEndAt` | `主题没有售票截止时间` |

A stop outside the chosen country (for example Mexico City with `US`) is refused at `publish-draft` with `NODE_POSITION_OUTSIDE_COUNTRY`; nothing is written (still a draft, no review task, no activity).

### What `publish-check` reports before publishing

| Problem | `publish-check` | Refused at |
|---|---|---|
| No country for stops outside China (`NODE_COUNTRY_REQUIRED`) | yes | `publish-draft` |
| Stop outside the chosen country (`NODE_POSITION_OUTSIDE_COUNTRY`), 0/0, editor default, missing name/address | yes | `publish-draft` |
| Missing `startDate` / `endDate` | **no** | sale-review approval |
| Missing `saleEndAt` (route without club) | **no** | sale-review approval |
| `saleEndAt` later than `endDate` | **no** | sale-review approval |
| No own club / club pool open without `recruitDeadline` / no organizer | **no** | sale-review approval |
| Missing or unregistered `imgUrl` | no (refused earlier, at `v2/create`) | `v2/create` |
| Publisher identity | no | `publish-draft` |
| Platform fee rate for non-pass buyers | no | `/api/registration/create` |

Open point: every "no" in the sale-review rows is found only when the platform tries to approve the sale review. The approval is rolled back, the author still sees `awaitingReview: true` with the PRICING text, and nothing tells the author what to fix. `publish-check` is not changed here.
