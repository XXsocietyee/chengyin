# Creator mini-templates, walk-to-record, fork with credit, creator stats — API contract

Lane: be-creators (bet ⑤). Status: draft contract for the iOS lanes. Backend branches
`feature/mini-template-builder` (§1–§2) and `feature/mini-template-fork-stats` (§3–§4).

Prototype: chein-app `proto/bets-clubs-creators` → `proto/pages/zz-bets-clubs/{mini-template,walk-record,creator}.js`
(the `template-fork` page lives in `creator.js`).

## 0. Common rules

| Item | Rule |
|---|---|
| Base | All endpoints are `POST` with a JSON body (`Content-Type: application/json`) unless noted. |
| Auth | App JWT (`Authorization: Bearer …`) — the same token as every `/api/**` app endpoint. Marked *anon* = works without a token. |
| Envelope | Existing `AjaxResult`: `{"code":200,"msg":"操作成功","data":{…}}`. Errors: `code` ≠ 200 and a user-safe `msg`. |
| Feature flag | `sys_config` key `feature.flag.miniTemplate`, default `false`. Exposed as `data.miniTemplate` in `POST /api/config/features`. When off every endpoint below returns `{"code":404,"msg":"功能未开放","data":{"feature":"miniTemplate"}}` with no side effects. |
| Times | ISO-8601 UTC with zone, e.g. `"2026-12-19T03:04:05Z"`. |
| Coordinates | Requests carry `coordSystem` = `WGS84` (iOS default) / `GCJ02` / `BD09`. Our own stored geometry (walk drafts) is WGS-84 with a `coord_system` column. Topic stops go through the existing node chain, which stores GCJ-02 inside mainland China and WGS-84 elsewhere (GCJ-02 ≡ WGS-84 outside China); the server converts exactly once at the boundary. |
| Region | No WeChat-only assumption: `openid` is optional. Without an openid the existing chain sends media to manual review (`MEDIA_UNCHECKED`) instead of the WeChat media check. |
| Idempotency | `submit` (new template) and `fork` take `requestId` (`[A-Za-z0-9._:-]{8,64}`). The source of truth is the unique key `creator_template_lineage(member_id, request_id)`: a retry with the same id returns `{"topicId", "replayed": true, "lineage"}` without writing; a concurrent duplicate loses on the unique key and gets `409 原请求结果待确认` with everything rolled back. (The shared `app_author_write_receipt` service is restricted to an allow-listed set of callers by the trusted architecture verifier, so this lane does not use it.) |
| Guardrails | No reward for sharing or forking. Forks never copy the author's cover/gallery photos, merchant deals, ticket types, collaborators or income. Walk tracks need their own location-history consent and can be deleted. |

Shared error codes

| code | msg (zh, user-safe) | when |
|---|---|---|
| 401 | 请先登录 | no/invalid token |
| 404 | 功能未开放 | flag off |
| 400 | field message | validation failed (`data.issues[]` when available) |
| 403 | 无权操作 | not the owner |
| 409 | 原请求号对应的内容不一致 / 原请求结果待确认 | requestId reuse |
| 500 | 稳定兜底句 | unexpected |

## 1. Mini template (builder → existing publish/review chain)

A mini template is **not** a new content type. It is a compact authoring payload that the server compiles into the
existing chain:

1. each stop's task → one node 玩法 draft through `POST /api/template/draft` (same content-safety gate,
   `cms_member_template`), validation method `1` text answer / `3` options / `2` photo / `4` scan;
2. the whole template → `POST /api/topic/v2/create` (or `/v2/update`) with one story-flow chapter
   (`schemaVersion=1`, one `node` block per stop). Quota, cover rule, content safety, review state
   (`PENDING`/`ESCALATED`/published) and the `cms_topic_content_revision` row written at publication are all the
   existing behaviour;
3. a `creator_template_lineage` row marks the topic as a mini template (origin, allow-forks, fork parent).

### 1.1 `POST /api/creator/mini-template/validate` — dry run, no writes

Used by `mini-template?state=stops|tasks|info|preview` to show inline errors before publish.

Request (`MiniTemplateRequest`):

```json
{
  "topicId": null,
  "title": "外滩老建筑 20 分钟",
  "description": "三栋楼三个问题",
  "coverUrl": "https://oss.example/cover.jpg",
  "difficulty": "EASY",
  "cityCode": "310100",
  "allowForks": true,
  "coordSystem": "WGS84",
  "trackDraftId": null,
  "stops": [
    {"name": "和平饭店", "lng": 121.4905, "lat": 31.2400, "address": "南京东路20号",
     "task": {"type": "QUESTION", "prompt": "门口铜牌上写的年份?", "answer": "1929"}},
    {"name": "海关大楼", "lng": 121.4912, "lat": 31.2385,
     "task": {"type": "QUESTION", "prompt": "钟楼几面钟?", "options": ["2", "4", "6"], "correctOption": "B"}},
    {"name": "外滩源", "lng": 121.4890, "lat": 31.2425,
     "task": {"type": "PHOTO", "prompt": "拍下拱门和天空"}},
    {"name": "情人墙", "lng": 121.4930, "lat": 31.2360,
     "task": {"type": "SCAN", "prompt": "找到站牌二维码扫一扫"}}
  ]
}
```

Rules (also enforced by `submit`):

| field | rule | issue code |
|---|---|---|
| `stops` | 3–5 items | `STOPS_COUNT` |
| `stops[i].name` | 1–30 chars | `STOP_NAME` |
| `stops[i].lng/lat` | finite, in range, not 0/0, parsed by `GeoCoordinates.parse` | `STOP_COORD` |
| two stops | ≥ 20 m apart | `STOP_TOO_CLOSE` |
| `task.type` | `QUESTION` / `PHOTO` / `SCAN` | `TASK_TYPE` |
| `QUESTION` | `prompt` 1–200; either `answer` (1–50, text check) **or** `options` 2–4 items (1–40 each) + `correctOption` `A`–`D` within range | `TASK_PROMPT` / `TASK_ANSWER` / `TASK_OPTIONS` |
| `PHOTO` | `prompt` 1–200 (shown as the photo requirement; photos are taken by players, never supplied by the author) | `TASK_PROMPT` |
| `SCAN` | `prompt` 0–200; the code itself is the station code generated by the existing chain | — |
| `title` | 1–30 | `TITLE` |
| `description` | 0–500 | `DESCRIPTION` |
| `coverUrl` | required (existing rule D-78: no cover → no save) | `COVER` |
| `difficulty` | `EASY`/`NORMAL`/`HARD` (default `NORMAL`) | `DIFFICULTY` |
| `coordSystem` | `WGS84`/`GCJ02`/`BD09` | `COORD_SYSTEM` |

Response:

```json
{"code":200,"data":{"valid":false,"issues":[{"field":"stops[1].task.correctOption","code":"TASK_OPTIONS","message":"正确选项超出范围"}]}}
```

### 1.2 `POST /api/creator/mini-template/submit`

`mode`: `DRAFT` (save, not public) or `SUBMIT` (publish → review). Body = `MiniTemplateRequest` + `requestId` + `mode`.
For an edit/resubmit (`mini-template?state=rejected`) pass `topicId`, and per stop the `templateId`/`nodeId`
returned earlier so the existing chain updates in place.

```json
{"requestId":"mt-7f3c2a9e-01","mode":"SUBMIT", "...": "MiniTemplateRequest fields"}
```

Response (`data`):

```json
{
  "topicId": 7002,
  "mode": "SUBMIT",
  "message": "已提交审核",
  "reviewState": "PENDING",
  "published": false,
  "stops": [{"index":0,"templateId":88101},{"index":1,"templateId":88102},{"index":2,"templateId":88103},{"index":3,"templateId":88104}],
  "lineage": {"origin":"BUILDER","allowForks":true,"forkedFromTopicId":null,"forkedFromRevisionId":null,"rootTopicId":7002,"depth":0}
}
```

`reviewState` / `published` / `message` are passed through unchanged from `/api/topic/v2/create|update`
(`已提交审核` → prototype "under review" timeline; a later rejection shows as the existing topic review reason →
`state=rejected`). Errors from any existing gate (content safety, quota, cover, chapter-flow validation) are returned
as-is with `data.stage` = `TEMPLATE` (with `data.stopIndex`) or `TOPIC`. Because the whole submit runs inside one
transaction, a failure leaves no half-created stop drafts. Edits (`topicId` set) are not replayed; re-sending an edit
re-applies it.

Prototype: `mini-template?state=preview` → publish; `submitted`; `rejected` (resubmit); `from-walk` (`trackDraftId`
set → origin `WALK`, the walk draft is marked converted); `from-fork` (topic created by §3, then edited here).

### 1.3 `POST /api/creator/mini-template/allow-forks`

```json
{"topicId":7002,"allowForks":false}
```

Owner only (`403` otherwise; `404 模板不存在` if not a mini template). Response `data`: `{"topicId":7002,"allowForks":false}`.
Prototype: `template-fork?state=no-fork`, and the "allow forks" toggle on `mini-template?state=info`.

## 2. Walk to record (reuses `track_draft`)

Location history has its **own** consent (scene `walk_record_location`, stored in the existing `consent_record`
table against the current privacy-policy version). In `cn` the client shows the PIPL separate-consent line; the API is
the same in both regions. Only a simplified polyline is stored: the server runs Douglas–Peucker (tolerance 8 m) on the
submitted points and caps the result at 500 points; the raw points are never persisted (`raw_oss_url` stays NULL).

### 2.1 `POST /api/creator/walk/consent`

```json
{"event":"AGREE","requestId":"walk-consent-01"}
```

`event` = `AGREE` | `REVOKE`. `REVOKE` also purges the geometry of every walk draft of the member in the same
transaction (status → deleted, polyline and stops wiped). Response `data`:
`{"agreed":true,"docVersion":"2026-11-01","occurredAt":"2026-12-19T03:04:05Z","purgedDrafts":0}`.
Prototype: the consent sheet on `walk-record?state=normal`; `no-consent` when not agreed.

### 2.2 `POST /api/creator/walk/consent-status` (no body)

`data`: `{"agreed":false,"docVersion":"2026-11-01"}`.

### 2.3 `POST /api/creator/walk/save`

```json
{
  "name": "周六外滩",
  "coordSystem": "WGS84",
  "durationS": 1260,
  "points": [[121.4905,31.2400],[121.4906,31.2401],"… up to 20000 [lng,lat] pairs"],
  "stops": [{"lng":121.4905,"lat":31.2400,"name":"和平饭店","note":"铜牌"}]
}
```

Requires current consent (`403 请先同意记录行走轨迹`). `points` 2–20 000; `stops` 0–5 (dropped with "drop a stop
here"). Not deduplicated: a retry after a lost response saves a second draft (delete it with §2.6). Response `data`:
`{"trackDraftId":501,"pointCount":2380,"storedPointCount":214,"distanceM":1834,"durationS":1260,"stops":1}`.
`distanceM` is computed server-side from the submitted points.
Prototype: `walk-record?state=recording|paused|finished`.

### 2.4 `POST /api/creator/walk/list` (no body)

`data`: `[{"trackDraftId":501,"name":"周六外滩","distanceM":1834,"durationS":1260,"stops":1,"status":"DRAFT","createdAt":"…Z"}]`
(`status`: `DRAFT` / `CONVERTED`; deleted drafts are not listed; geometry is not included).

### 2.5 `POST /api/creator/walk/detail`

`{"trackDraftId":501}` → owner only. `data`: list row + `"coordSystem":"WGS84","polyline":[[lng,lat],…],"stops":[…]`.

### 2.6 `POST /api/creator/walk/delete`

`{"trackDraftId":501}` → owner only; wipes polyline and stops and marks deleted. Idempotent (deleting twice → 200).
Prototype: the "delete track" alert on `walk-record?state=finished`.

### 2.7 `POST /api/creator/walk/to-mini`

`{"trackDraftId":501}` → owner only. Returns a `MiniTemplateRequest` prefill (no write):
`{"trackDraftId":501,"coordSystem":"WGS84","title":"周六外滩","stops":[{"name":"和平饭店","lng":…,"lat":…,"task":null}],"routeGeometry":[[lng,lat],…]}`.
The draft is marked `CONVERTED` only when `submit` succeeds with that `trackDraftId`.
Prototype: "Make a mini template" on `walk-record?state=finished` → `mini-template?state=from-walk`.

## 3. Fork with credit chain

### 3.1 `POST /api/creator/fork`

```json
{"requestId":"fork-0001","sourceTopicId":7002,"targetCityCode":"110100"}
```

Copies the **currently published revision** (`cms_topic_content_revision`) of a mini template into a new draft owned
by the caller through the existing adoption copy (`copyCmsTopic`, copyType 2 = chapters + nodes + story; never ticket
types or collaborators), with `bindingIntent=NEW_CITY` when `targetCityCode` differs from the source city
(else `SAME_CITY`). The author's cover and gallery are cleared; the forker uploads their own cover before submitting.
Same `requestId` → replay (see §0). Writes `creator_template_lineage` with `forked_from_topic_id`, `forked_from_revision_id`, `root_topic_id`, `depth`.

Errors: `404 模板不存在` (not a published mini template), `403 作者关闭了复刻` (allowForks=false),
`400 不能复刻自己的模板`, `400 来源尚无可采用的真实发布修订`, copy-chain messages as-is.

Response `data`:

```json
{"topicId":7105,"forkedFromTopicId":7002,"forkedFromRevisionId":3301,"rootTopicId":7002,"depth":1,
 "cityCode":"110100","bindingIntent":"NEW_CITY","pendingRebindSlotKeys":["n1","n2","n3","n4"]}
```

Stops are rebound to the new city with the existing `POST /api/template/topic-template/binding`, then submitted with
§1.2 (`topicId` = 7105). Prototype: `template-fork?state=normal` (city picker) → `forked`.

### 3.2 `POST /api/creator/fork/credits` — *anon*

`{"topicId":7105}` → `data`:

```json
{
  "topicId": 7105, "allowForks": true,
  "chain": [
    {"topicId":7002,"revisionId":3301,"authorMemberId":12,"authorNickname":"小鹿","authorAvatar":"https://…","cityCode":"310100"},
    {"topicId":7105,"revisionId":null,"authorMemberId":34,"authorNickname":"阿森","authorAvatar":"https://…","cityCode":"110100"}
  ],
  "runningCities": {"count": 6, "cities": [{"cityCode":"310100","topicId":7002,"authorNickname":"小鹿"}]},
  "forkCount": 9
}
```

`chain` is root → … → this topic (max 16 hops). `runningCities` counts distinct `city_code` of published
(non-deleted, `published_config_version > 0`) topics in the same root family. Drafts are never listed to others.
Prototype: "based on @author" chain and "running in N cities" on `template-fork`, `creator-page`.

## 4. Creator page

### 4.1 `POST /api/creator/stats` — *anon* for public numbers

`{"memberId":12}` (omit = me). `data`:

```json
{"memberId":12,"templates":4,"plays":312,"completions":201,"cities":6,"forks":9,"isNewCreator":false}
```

| stat | source |
|---|---|
| templates | published mini templates of the member (`creator_template_lineage` × `cms_topic`, own view also counts drafts in `templatesIncludingDrafts`) |
| plays / completions | `topic_route_session` rows / rows with `status=1` on those topics |
| cities | distinct cities the member's templates and their forks run in |
| forks | lineage rows whose `root_topic_id` is one of the member's templates, excluding the member's own topics |

### 4.2 `POST /api/creator/templates`

`{"tab":"MINE"}` or `{"tab":"FORKED_FROM_ME"}` → me only. `data`: rows
`{"topicId","title","cityCode","coverUrl","origin","allowForks","reviewState","published","forkedFromTopicId","createdAt"}`.
`reviewState` = `DRAFT` / `PENDING` / `REJECTED` / `PUBLISHED` from the existing topic `check_status`/draft/publication
fields. `FORKED_FROM_ME` lists only published forks (other people's drafts stay private).
Prototype: `creator-page?state=normal` tabs; `new` when both are empty.
