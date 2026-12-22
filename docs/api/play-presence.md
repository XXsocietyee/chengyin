# 一起玩·在场名单 · `/api/play/presence*`

Shows a player who else has the same game or story open right now. Only people who agreed to be seen are shown; members of the same live team always see each other. Invites, block and report are in `docs/api/play-invites.md`. This answer carries the invite button for each person (`people[].invite`) and the player's open received invites (`invites`).

Code: `ApiPlayPresenceController` → `PlayPresenceServiceImpl` (rules in `PlayPresenceRules`, Redis in `PlayPresenceRedisStore`, `personRef` in `PlayPresenceRefCodec`) → `PlayPresenceMapper.xml`. Table: `play_presence_choice` (`chengyinhub-admin/sql/migration_20261222_play_presence_choice.sql`).

## Switch

| Key | Default | Read by |
|---|---|---|
| `sys_config` `feature.flag.playTogether` | `false` (row seeded by the migration only if missing; a missing row also counts as off) | `PlayTogetherFeatureGate.isEnabled()` and `POST /api/config/features` → `data.playTogether` |

Only `true` or `1` counts as on. A read error counts as off. The same key is used by `/api/play/crew/*` (`docs/api/play-crew.md`).

While the switch is off:
- Both routes answer `404` with `errorCode: PLAY_TOGETHER_OFF`. They read and write neither the presence keys in Redis nor `play_presence_choice`.
- One exception: `POST /api/play/presence` with `"visible": false` still saves the answer and removes the player from every list of that game. The answer is still `404 PLAY_TOGETHER_OFF`, with `choiceSaved: true`.

**The switch must stay off until the age rules of #453 are live.**

## Routes

All routes need a logged-in app user. They answer with the usual `{code, msg, data}` envelope. A refused call also carries `errorCode`.

| Route | Body | Limit per member | `data` on success |
|---|---|---|---|
| `POST /api/play/presence` | `{"scope": {...}, "visible": true}` (`visible` optional) | 10 / 60 s (Redis counter) | Presence view |
| `POST /api/play/presence/leave` | `{"scope": {...}}` | none (only removes; creates no key) | `{"left": true}` |

`scope`:

| Field | Values |
|---|---|
| `kind` | `TOPIC`, `EVENT` or `CITY_GAME` |
| `id` | `TOPIC`: topic id (JSON integer or digit string, 1 … 2^63−1). `EVENT`: activity id (same format). `CITY_GAME`: `monopoly`, `mist` or `orienteering` |
| `city` | `CITY_GAME` only, optional. Six-digit prefecture-level code ending in `00` (for example `310000`). With a city: one list per city. Without: one list for the whole game. Not allowed with `TOPIC` / `EVENT` |

Presence view:

```json
{
  "asked": true,
  "visible": true,
  "nextInSeconds": 60,
  "count": 3,
  "people": [
    {
      "personRef": "pr1.Qm9vZ2xlR29vZ2xlR28",
      "nickname": "小林",
      "avatar": "https://…/a.png",
      "relation": "TEAM",
      "invite": "IN_YOUR_TEAM"
    }
  ],
  "invites": [
    {
      "inviteId": "q3Jx0Wc2mKp9TzA1bLr7Yg",
      "from": { "nickname": "小王", "avatar": null },
      "scope": { "kind": "TOPIC", "id": "880001" },
      "title": "城市寻宝",
      "state": "SENT",
      "expiresAt": 1798000000000
    }
  ]
}
```

- `asked`: an answer is stored for this game. `false` → ask the player once.
- `visible`: the stored answer; `false` when not asked.
- `nextInSeconds`: when to call again. `60` normally, `120` when the server cannot reach Redis.
- `count`: how many people this viewer may see now, after every rule below. It may be larger than `people` (max 20). People who are hidden are never counted.
- `people`: at most 20, in this order: `TEAM`, `FRIEND` (mutual follow), `CLUB` (same club), `NONE`. The order inside a group stays the same between calls.
- `personRef`: opaque. Valid only for this viewer, this list (kind + id + city) and about 10 minutes. The same person has a different ref for every viewer. It is not a member id and cannot be turned into one by the app.
- `nickname` / `avatar`: the public profile fields (`ums_member.nickname` / `avatar`, as on the public profile; flagged avatars are already cleared there). An empty nickname is shown as `城瘾玩家`. An empty avatar is `null`.
- `invite`: `CAN_INVITE`, `SENT` (my open invite; stays `SENT` after a decline until it would have run out), `IN_YOUR_TEAM` (`relation` is `TEAM`) or `UNAVAILABLE` (`EVENT` and I have no event team of this event with a free seat). Rules in `docs/api/play-invites.md`.
- `invites`: my open received invites (any game), newest first, at most 10. Shape and rules in `docs/api/play-invites.md`.
- Never in the answer: member id, location, distance, station, progress, last-seen time.

### presence
- Send it when the game opens, then every `nextInSeconds`.
- Send `visible` **only** when the player has just answered or changed the answer. The answer is stored per member and game (`kind` + `id`); it is the same in every city of a city game. It has nothing to do with any location consent.
- `visible: false` takes the player out of everybody's next answer at once.
- If the server cannot reach Redis, the answer is `people: []`, `count: 0`, `nextInSeconds: 120`. This is not an error. A `visible` sent in that call is still saved.

### leave
- Send it when the game closes. Leaving a list you are not in also answers `{left: true}`.
- It also cancels the invites you sent in this game that are still open.
- Without a call, a player drops off 150 s after their last presence call.

## Who is listed

A person is listed to a viewer only if all of these hold:

1. They are present: a presence call for this list less than 150 s ago.
2. They said yes for this game. **Exception:** current members of the same live team see each other while both are present. A team is live when `play_team.status` is 0, 1 or 2 and it is not over by the same rule as `PlayTeamExpireTask` (`PlayTeamMapper.selectExpiredTeamIds`), evaluated with the server clock, so it also holds before the job runs. A team is over when `expire_time` (the event start) is set and has passed, **and** either the event has no game (no `game_session` row and the topic's `game_module_config_json` is empty) or `cms_activity.end_date` has passed. An empty `end_date` never ends a team by date. Teams without an event (topic teams, free crews) end at `expire_time`.
3. Their account is active: `status = 1`, `del_flag = 0`, `deregister_status = NORMAL`.
4. There is no block in either direction (`im_block`). This also applies to teammates.
5. `EVENT` only: they have a paid, successful registration (`payment_status = 2`, `registration_status = 2`) whose `participate_date` is empty or today (Asia/Shanghai). This also applies to teammates.
6. Age (#453 `AgeGatePolicy`): if either the viewer or the person is not a confirmed adult, the person is shown only as `TEAM` or `FRIEND`, never as `CLUB` or `NONE`. An age that cannot be read counts as not adult.

The viewer never sees themselves. Players who said no, or were not asked, still get the list.

## Error codes

| `errorCode` | HTTP `code` | Text | When |
|---|---|---|---|
| `PLAY_SCOPE_INVALID` | 400 | 参数有误 | Unknown `kind`; `id` not a positive whole number within `long`, a fraction such as `1.5`, or an unknown city game; bad `city`; `city` on `TOPIC` / `EVENT`; `visible` not a boolean; no body |
| `PLAY_SCOPE_NOT_FOUND` | 404 | 游戏不存在 | `TOPIC`: missing, deleted, not approved or not on sale for players. `EVENT`: missing, not live, cancelled, today outside its dates, or the caller has no valid registration for today |
| `PLAY_TOGETHER_OFF` | 404 | 功能未开放 | Switch off. With `visible: false` the answer was saved and `choiceSaved: true` is added |
| `PLAY_PRESENCE_RATE_LIMITED` | 429 | 操作太频繁,请稍后再试 | More than 10 presence calls in 60 s for this account |
| — | 401 | 请先登录 | Not logged in |

A 400 or 404 never creates a list or a stored answer, so invented games cannot fill Redis or the table.

## Limits and cost

| What | Limit |
|---|---|
| People returned | 20 |
| Candidates looked at per call | 200 most recently present + up to 50 live teammates |
| Entries per Redis list | 5000 (oldest dropped on write) |
| Lists one member can be in | 8 |
| Presence lifetime | 150 s after the last call |
| `personRef` lifetime | current and previous 10-minute window |
| Rate | 10 presence calls / 60 s / member |
| SQL per presence call | at most 5: game check (0 for `CITY_GAME`), answer read or write, teammates, one batch query for all candidates, one query for invites (`PlayInviteMapper.selectOpen`) |
| Redis per presence call | 2 scripts (rate, heartbeat + list) + the existing `sys_config` cache read |
| Redis outage | after one failure Redis is not tried for 30 s; at most 4 presence requests use Redis at the same time, the rest answer degraded at once |

## Storage

| Where | What | How long |
|---|---|---|
| MySQL `play_presence_choice` | `member_id`, `scope_kind`, `scope_id`, `visible` (0/1), `update_time`; unique per member and game | until changed or the account is deleted |
| Redis `play:presence:v1:list:<KIND>:<id>[:<city>]` | sorted set: member id → last call time | key expires 150 s after the last write |
| Redis `play:presence:v1:member:<memberId>` | which lists the member is in | 150 s |
| Redis `play:presence:v1:rate:<memberId>` | call counter | 60 s |

`personRef` is an HMAC of viewer, person, list and 10-minute window. Its key is derived from the existing `token.secret` for this purpose only. Nothing is stored per person shown.

Account deletion (`AccountDeregistrationServiceImpl.executeOne`) calls `IPlayPresenceService.eraseMember`. That deletes the member's rows inside the deletion transaction, then removes the member from every list and deletes their member and rate keys (best effort; entries expire within 150 s anyway).

## Used by invites

`IPlayPresenceService.resolvePersonRef(viewerId, scope, personRef)` returns the member id behind a `personRef`, or `null`. It accepts refs from the current and the previous 10-minute window. It only resolves people who are present now and whom this viewer may still see under the rules above. It does not record the viewer as present. Sending an invite uses it.

`IPlayPresenceService.resolveShownPersonRef(viewerId, scope, personRef)` is for block and report. It only checks that the ref was made for this viewer and this person (same two windows), for anyone in the list in the last 150 s or a current teammate. It ignores the switch and the list rules.

## Roll back

- Feature: set `feature.flag.playTogether` to `false`. Both routes answer 404 and stop using Redis and the table.
- Code: revert the jar. Redis keys disappear by themselves within 150 s.
- Schema (after the jar): `DROP TABLE IF EXISTS play_presence_choice;`. Delete the switch row (`DELETE FROM sys_config WHERE config_key = 'feature.flag.playTogether' AND config_value = 'false';`) only if `/api/play/crew/*` is not deployed. The same text is in the migration header.

## Not covered

No chat, no location, distance or progress. Presence never satisfies any ticket, check-in, refund, ranking or statistics rule.
