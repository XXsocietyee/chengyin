# Play presence: who else is in this game now

The app sends a heartbeat while a game or story is open. The answer lists the other people who have the same game
open and who agreed to be seen. Teammates always see each other. Inviting people is not part of this API yet: the
fields `invite` and `invites` are fixed until the invite change lands.

Switch: `sys_config` key `feature.flag.playTogether`, **off by default**, also returned as `playTogether` by
`POST /api/config/features`. While it is off both routes answer 404 with `errorCode: PLAY_TOGETHER_OFF`.

All answers use the usual envelope `{code, msg, data}`. A logged-in app user is required (401 otherwise).

## POST /api/play/presence

"I am here", returns the list.

```json
{ "scope": { "kind": "TOPIC", "id": 123 }, "visible": true }
```

| field | meaning |
|---|---|
| `scope.kind` | `TOPIC`, `EVENT` or `CITY_GAME` |
| `scope.id` | `TOPIC`: topic id (must exist and be open to players). `EVENT`: activity id (caller needs a valid registration for today). `CITY_GAME`: `monopoly`, `mist` or `orienteering` |
| `scope.city` | `CITY_GAME` only, optional six-digit prefecture-level city code (for example `310000`). With a city there is one list per city, without a city one list for the whole game. Not allowed for `TOPIC` / `EVENT` |
| `visible` | Send **only** when the player has just answered the question "let others see that I am playing this?" or changed the answer. Omit it on ordinary heartbeats |

Answer `data`:

```json
{
  "asked": true,
  "visible": true,
  "nextInSeconds": 60,
  "count": 3,
  "people": [
    { "personRef": "pr1.…", "nickname": "…", "avatar": "https://…", "relation": "TEAM", "invite": "UNAVAILABLE" }
  ],
  "invites": []
}
```

| field | meaning |
|---|---|
| `asked` | the player has a stored answer for this game. If false, show the question once |
| `visible` | the stored answer (false when not asked) |
| `nextInSeconds` | when to send the next heartbeat. 60 normally, 120 when the server is degraded |
| `count` | how many people this player may see right now (may be more than the 20 in `people`) |
| `people` | at most 20: teammates, then friends (mutual follow), then the same club, then others; stable order between calls |
| `people[].personRef` | opaque handle, valid only for this player, this list and about 10 minutes. Not a member id; the same person has a different ref for every viewer |
| `people[].relation` | `TEAM`, `FRIEND`, `CLUB` or `NONE` |
| `people[].invite` | always `UNAVAILABLE` for now |
| `invites` | always `[]` for now |

Nothing else is returned: no member id, location, distance, station, progress or last-seen time.

### Who is listed

1. Only people who said yes for this game. The answer is stored per game (`kind` + `id`), not per city.
   Saying no removes the person from everybody's next answer.
2. Players who said no (or were not asked) still get the list; they are just not in it.
   Exception: current members of the same live team (recruiting, locked or running) always see each other while both
   are in the game.
3. Never listed: blocked in either direction, disabled, deleted, or with an account deletion pending.
4. `EVENT`: only people with a paid, successful registration for today.
5. Age (rules of the age policy): an account without a confirmed adult age gets no strangers (club or other) in its
   list and is not shown to strangers. Teammates and friends stay visible. An age that cannot be read counts as not adult.
6. A person disappears 150 seconds after their last heartbeat.

### Errors

| code | errorCode | when |
|---|---|---|
| 400 | `PLAY_SCOPE_INVALID` | unknown kind, malformed id or city, `visible` not a boolean |
| 404 | `PLAY_SCOPE_NOT_FOUND` | topic missing or closed; event missing, not today, or caller not registered |
| 404 | `PLAY_TOGETHER_OFF` | switch is off. If the request had `visible: false`, the answer was still stored and the player removed from the lists; the answer then also carries `choiceSaved: true` |
| 429 | `PLAY_PRESENCE_RATE_LIMITED` | more than 10 calls in 60 seconds for this account (room for two devices) |

If the server cannot reach its presence store it answers normally with `people: []`, `count: 0` and
`nextInSeconds: 120`. This is not an error page.

## POST /api/play/presence/leave

```json
{ "scope": { "kind": "CITY_GAME", "id": "mist", "city": "310000" } }
```

Send when the game closes. Answer `data`: `{ "left": true }`. Same 400 / 404 rules as above.

## For the invite change (server side)

`IPlayPresenceService.resolvePersonRef(viewerId, scope, personRef)` turns a `personRef` back into a member id. It
only succeeds for people who are present now and whom this viewer may see now, and accepts refs from the current and
the previous 10-minute window. It does not record the viewer as present.

## What is stored

| where | what | how long |
|---|---|---|
| MySQL `play_presence_choice` | member, game (`scope_kind`, `scope_id`), yes/no, time of the answer | until changed or the account is deleted |
| Redis `play:presence:v1:list:<game>[:<city>]` | member ids and last heartbeat time, at most 5000 per list | 150 s after the last write |
| Redis `play:presence:v1:member:<id>` | which lists the member is in (at most 8) | 150 s |
| Redis `play:presence:v1:rate:<id>` | call counter | 60 s |

`personRef` values are computed, never stored. Account deletion deletes the table rows and the member's Redis entries.
