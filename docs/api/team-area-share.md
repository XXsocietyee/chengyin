# Team area sharing — API contract for the app

Approved 2026-12-22. During an event run a player can share an approximate area (one 500 m grid cell) with **their own teammates only**, for 30 minutes at a time, and only while at least one teammate is also sharing. It never sends a route, an exact position, or anything to other teams.

This is a separate feature from the same-event route (`/api/team/trail/*`). That one shows a route, rounded to about 11 m, to other teams. Consent, storage and routes are kept apart: agreeing to one never counts as agreeing to the other. **The app must stop calling `/api/team/trail/*` for team area sharing and use the routes below.**

## Switch

`chengyin.team-area.enabled` (default `false`). While it is off, every route answers `{"available": false}` and stores nothing. A stop request (`consent` with `share=false`, or `sync` with `finished=true`) still deletes anything the caller had stored while the switch was on.

## Routes

Authentication, parameter names and rate limits are the same as the trail routes. Only the path changes.

| Route | Body / query | Rate limit (per member) |
|---|---|---|
| `GET /api/team/area/state` | `activityId` | none (same as `trail/state`) |
| `POST /api/team/area/consent` | `{activityId, share}` | 20 / 60 s |
| `POST /api/team/area/sync` | `{activityId, pts: [[lat, lng]], done, finished}` | 12 / 60 s |

If the caller is not signed in, the reply is the usual error `请先登录`. Coordinates are in the same frame the app already uses for the trail routes. `done` is accepted but ignored: progress always comes from the server.

## Reply fields

All three routes reply with `AjaxResult`. `data` contains:

| Field | Meaning |
|---|---|
| `available` | `false`: switch off, not signed in, not a paid player of this event, event not started or already ended, or the theme author set `teamTrail=false` (single-player themes are off unless the author turns it on). When `false`, no other field is present. |
| `share` | The caller's own consent is active right now. |
| `decided` | The caller has answered: yes (still active) or no (remembered until the end of the event, at most 6 h). It is `false` after the 30 minutes run out or after `finished`, so the app should ask again. |
| `mutual` | At least one **other** current member of the caller's team in this event has active consent right now. This is worked out on every call. |
| `expiresAt` | When the caller's consent ends, in epoch milliseconds. `null` when not sharing. |
| `teams` | `sync` only. One entry per current teammate who has active consent and a stored area. Never the caller, never anyone from another team, and empty unless the caller is sharing. |

Each `teams` entry uses the same shape as the trail reply, so `shapeTeams` decodes it unchanged:

```json
{"key": "<opaque>", "name": "<nickname>", "avatar": "https://…", "done": 3, "pts": [[31.20125, 121.40275]], "ago": 12}
```

- `key` is opaque and stable within the event. It is an HMAC with a random per-event secret kept in Redis, so it cannot be turned back into a member id.
- `pts` always holds exactly one point: the centre of the teammate's cell.
- `done` is the server's own count of completed stops.
- `ago` is the number of seconds since the area was stored.

## Timing

- `consent share=true` starts 30 minutes from now (shortened if the event ends sooner). Saying yes again starts a new 30 minutes. A `sync` never extends it.
- When the 30 minutes are up, the server ends sharing by itself, whatever the app does. The consent key and the stored area both expire in Redis.
- The stored area never outlives the caller's consent.

## What the server guarantees

1. With no answer, the player is **not** sharing. There is no configurable default.
2. An area is stored only while the caller's consent is active **and** at least one other current teammate has active consent. Otherwise points in the request are dropped and nothing is written.
3. Only the newest usable point of a request is used. Before anything is stored, the server snaps it to the centre of its 500 m cell, using the same grid as `CoarseArea` (500/111 320° rows; the longitude step is fixed per row from the row centre's cosine, with a floor of 0.05; latitude ±85, longitude ±180). A centre sent by the app maps to itself. Only that one centre and the time are kept, and each new one overwrites the previous one.
4. Empty `pts`, which the app sends while the player stays in the same cell, keeps the stored area.
5. Team membership, paid registration and the event window are checked again on every call. Leaving a team, being removed, a refund or the end of the event takes effect for reading at once. The player's own stored area is deleted on their next call.
6. `consent share=false` and `sync finished=true` delete consent and area at once and answer `share=false`. Both can be repeated safely. If Redis fails, or the data is still there after the delete, the reply is an **error**, never a successful stop. The app should keep retrying until it gets a `data` object with `share != true`.
7. Coordinates, cells, nicknames and teammates' member ids are never written to logs, exceptions or metrics.

## What the app has to change

- Point `teamTrailState`, `teamTrailConsent` and `teamTrailSync`, as used by `TeamAreaShareSession` and the team share model, to `api/team/area/state`, `api/team/area/consent` and `api/team/area/sync`. The bodies stay the same.
- Optionally read `expiresAt` to show the remaining time instead of relying only on the local 30-minute timer.
