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
