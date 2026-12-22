# Recaps · stories — API contract

Lane `be-passport` (bet ④). Prototype: chein-app `origin/proto/bets-passport-recaps` →
`proto/pages/bets-passport/recaps.js` (`game-recap`, `crew-diary`, `year-review`, sheets `bp-share`, `bp-consent`).
Migration: `chengyinhub-admin/sql/migration_20261219_recap.sql`.

## Conventions

- **Auth.** App JWT. The member always comes from the token.
- **Feature flag.** `sys_config` `feature.flag.recapStories`, default `false`. It is exposed as `recapStories` in
  `POST /api/config/features`. When it is off, every endpoint returns `errorCode: "FEATURE_OFF"` and the job does
  nothing.
- **Envelope.** The same as passport: `AjaxResult` plus `errorCode` on errors (see `docs/api/passport.md`).
- **Time.**
  - Instants are ISO-8601 UTC strings.
  - Weeks are ISO weeks (`2026-W51`, Monday to Sunday). Years are calendar years. Both are cut in the recap time
    zone `recap.time-zone` (default `Asia/Shanghai`; a US deployment sets `America/New_York`). The zone is echoed as
    `timeZone`.
- **Snapshots.**
  - The `recapSnapshotTask` job computes everything into `recap_snapshot`, and reads return that snapshot.
  - If a snapshot for a finished game, or a finished week, is missing, the read computes it once and stores it. The
    finish screen's "看故事回顾" button therefore works immediately.
  - The numbers in a snapshot do not change between viewing and sharing.
- **Privacy.**
  - **No raw track.** Recaps contain no GPS points at all. The route is the ordered list of stations (topic nodes)
    the game advanced through. The client draws it from the topic's own node coordinates. Distance is the
    straight-line sum between consecutive stations (`distanceSource: "STATION_TO_STATION"`), plus roam session
    mileage that was already recorded.
  - Share cards are rendered on the client. The server only returns `share` metadata, which tells the client to
    trim 150 m around the start and end. **Nothing is granted for sharing.**
  - Crew diary footprints need their own consent: `consent_record` scene `recap_footprint_share`, doc
    `privacy_policy`, current version. The default is **off** (opt-in, per prototype open question 2).
  - Location records can be deleted (`POST /api/recap/location-history/delete`).

## Snapshot payloads

### GAME (`period_key = route:<topic_route_session.id>`)

```json
{ "kind": "GAME", "routeSessionId": 7001, "topicId": 52, "topicTitle": "外滩夜行",
  "startedAt": "2026-12-18T10:02:11Z", "finishedAt": "2026-12-18T11:48:40Z", "durationSec": 6389,
  "stations": { "count": 6 }, "stamps": { "roamStamps": 2, "passportStamps": 1 },
  "photos": [ { "kind": "ROAM_STAMP", "id": 3301 } ],
  "distanceM": 3420, "distanceSource": "STATION_TO_STATION",
  "persona": { "code": "NIGHT_WALKER", "evidence": { "nightShare": 1.0 } },
  "share": { "title": "外滩夜行", "subtitle": "城瘾 · 本局回顾", "ratios": ["916", "34"], "trimStartEndMeters": 150 },
  "trace": { "stations": [ { "nodeId": 901, "name": "外白渡桥", "arrivedAt": "2026-12-18T10:05:00Z" } ] } }
```

`trace` is `null` after the member deletes their location records. The pages are `game-recap` states route,
stations, stamps, photos, numbers and persona.

### WEEK (`period_key = 2026-W51`)

```json
{ "kind": "WEEK", "week": "2026-W51", "games": 2, "stations": 9, "roamPois": 3, "stamps": 4, "fogTiles": 41,
  "distanceM": 8120, "activeDays": [true, false, false, true, false, true, true],
  "photos": [ { "kind": "ROAM_STAMP", "id": 3301 } ], "photoChoice": [3301],
  "persona": { "code": "STATION_HOPPER", "evidence": { "stations": 9 } },
  "share": { "…": "…" },
  "trace": { "stations": [ { "nodeId": 901, "name": "外白渡桥" } ], "places": [ { "poiId": 77, "name": "外滩源" } ] } }
```

### YEAR (`period_key = 2026`)

```json
{ "kind": "YEAR", "year": 2026, "few": false, "games": 31, "stations": 142, "roamPois": 40, "stamps": 63,
  "fogTiles": 1204, "distanceM": 186400, "clubs": 3, "activeDays": 88, "topMonth": 10,
  "firsts": { "firstGameAt": "2026-03-02T06:11:00Z", "firstGameTitle": "老城厢", "firstStampAt": "2026-03-09T09:00:00Z" },
  "persona": { "code": "NIGHT_WALKER", "evidence": { "nightShare": 0.61 } },
  "share": { "…": "…" } }
```

- `few` is true when the year had fewer than 3 games and fewer than 5 stamps. That is the prototype state `few`.
- Persona codes (provisional, owner question 6): `NIGHT_WALKER`, `EARLY_BIRD`, `STATION_HOPPER`, `LONG_HAULER`,
  `STAMP_COLLECTOR`, `EXPLORER` (default). The client maps each code to copy such as 夜行收藏家 or 弄堂考古家.
- The rules are deterministic, and `evidence` carries the numbers that decided the code.

## Endpoints

### `GET /api/recap/games/{routeSessionId}`

Returns the GAME payload for the member's own completed session. It is computed on demand if it is missing.

| errorCode | When |
|---|---|
| `NOT_FOUND` | Not the member's own session |
| `NOT_FINISHED` | Session not completed |

### `GET /api/recap/games?limit=20`

Returns the member's latest GAME recaps, newest first: `{ items: [payload…] }`.

### `GET /api/recap/week?week=2026-W51`

Returns the member's WEEK payload. `week` defaults to the last finished ISO week.

| errorCode | When |
|---|---|
| `BAD_PERIOD` | Malformed week |
| `NOT_READY` | Current or future week |

### `PUT /api/recap/week/photos` — `{ "week": "2026-W51", "roamStampIds": [3301, 3302] }`

Chooses up to 9 photos for the crew diary. Each id must be the member's own machine-approved `roam_stamp` from that
week. Errors: `BAD_PHOTO`, `TOO_MANY`.

### `GET /api/recap/crew?groupType=CLUB&groupId=12&week=2026-W51`

The page `crew-diary` uses this (states: normal (club), friends, empty, not-sharing).

`groupType` is `CLUB` (`club_member`, status 1) or `TEAM` (a `play_team` friend squad of ≤ 4, member status 1). The
viewer must belong to the group, or the response is `NOT_FOUND`.

```json
{ "code": 200, "data": {
  "group": { "type": "CLUB", "id": 12, "name": "外滩夜行俱乐部", "memberCount": 23 },
  "week": "2026-W51", "viewerSharing": true, "sharingCount": 5,
  "totals": { "stations": 31, "stamps": 12, "distanceM": 40210, "activeDays": [true, true, false, true, false, true, true] },
  "members": [ { "memberId": 9, "nickname": "林夕", "avatar": "https://…", "stations": 9, "stamps": 4,
                 "activeDays": [true, false, false, true, false, true, true],
                 "places": ["外白渡桥", "外滩源"], "photos": [ { "kind": "ROAM_STAMP", "id": 3301 } ] } ] } }
```

- **Only members whose current consent is AGREE are included.** Everyone else counts toward `memberCount` only.
- `places` lists station or place names only, never coordinates.
- `photos` contains only photos the member chose (`photoChoice`).
- `viewerSharing: false` maps to the prototype state `not-sharing`. The viewer still sees the others who share.
- At most 50 members are listed.

### `GET /api/recap/footprint-consent`

Returns `{ "sharing": false, "updatedAt": null }`.

### `POST /api/recap/footprint-consent` — `{ "share": true, "requestId": "uuid" }`

Appends an AGREE or REVOKE event to `consent_record`. The request is idempotent per `requestId`. After a REVOKE, the
member drops out of every crew diary at once.

### `POST /api/recap/location-history/delete`

The `bp-consent` sheet uses this ("删除我的位置记录"). In one transaction it:
1. Clears `trace_json` on all of the member's snapshots.
2. Sets the purge watermark in `recap_member_setting`.
3. Revokes footprint sharing.

Later recomputation never writes footprints for periods that end before the watermark. Stamps and other counters
stay. The response is `{ "purgedSnapshots": 12, "purgedAt": "…" }`.

Scope note: this deletes the location-derived data that recaps own. Deleting roam fog tiles, visited POIs and track
drafts belongs to those features. A single "delete all my location history" across domains is proposed in the lane
report as an ask-first change.

### `GET /api/recap/year?year=2026`

Returns the YEAR payload. It is available from **28 December, local time** of that year (prototype copy "12月28日";
owner question 6).

| errorCode | When |
|---|---|
| `NOT_READY` | Before the ready date. `data.readyAt` is returned (prototype state `not-ready`) |

## Job

`recapSnapshotTask.run()` (`sys_job`, registered paused, hourly at minute 17). Each run does three passes, at most
500 rows each:
1. **GAME** for sessions completed in the last 7 days that have no snapshot.
2. **WEEK** for the last finished week, for members active in it.
3. From 28 Dec: **YEAR** for members active that year.

Each pass is idempotent (`uk_recap_member_period`, `INSERT … ON DUPLICATE KEY UPDATE`). A failure for one member is
logged and skipped.
