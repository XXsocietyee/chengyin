# 一起玩·公开队伍 · `/api/play/crew/*`

On the channel page of a game, a player sees free teams of this game that still have a free seat, and joins one with a tap. These are the normal free teams of `docs/api/play-crew.md` (up to 4 people, 12 hours). Who may see whom follows `docs/api/play-presence.md`.

Code: `ApiPlayCrewController` → `PlayOpenTeamService` (list, `teamRef`, remove by `personRef`) → `PlayCrewService` (all writes and locks) → `PlayCrewMapper.xml`. Visibility: `PlayPresenceRules.team`. `teamRef`: `PlayPresenceRefCodec.teamRef`. Table: `play_crew_open` (`chengyinhub-admin/sql/migration_20261222_play_open_team.sql`).

## Switch

Same key as crews, presence and invites: `sys_config` `feature.flag.playTogether`, default `false`. While it is off:
- `open-teams`, `join-open`, `create` with `open: true` and `open` with `open: true` answer `404 CREW_OFF`.
- `open` with `open: false` and `remove` keep working, so a leader can always close the team or remove someone.

## Routes

All routes need a logged-in app user, answer with the usual `{code, msg, data}` envelope, send `Cache-Control: private, no-store`, and carry `errorCode` when refused. Rate limits are per member.

| Route | Body / query | Limit | `data` on success |
|---|---|---|---|
| `POST /api/play/crew/create` | `{"requestId", "scope"?, "open"?}` | 6 / min | Team view |
| `POST /api/play/crew/open` | `{"teamId", "open": true \| false}` | 12 / min | Team view |
| `GET /api/play/crew/open-teams` | `?kind=&id=&city=` | 30 / min | `{"teams": [...]}` |
| `POST /api/play/crew/join-open` | `{"scope", "teamRef"}` | 10 / 10 min | Team view |
| `POST /api/play/crew/remove` | `{"teamId", "personRef"}` | 20 / 10 min | `{"removed": true}` |

`scope` is the presence object (`kind`, `id`, `city?`). Only `TOPIC` and `CITY_GAME`: an `EVENT` has its own event teams. A `TOPIC` must be open for players.

The team view of every crew route (create, join, status, open, join-open, and invite accept) now also has `"open": true | false`: whether the team is in the public list of its game. It stays `true` while the team is full.

### create
- Without `scope` and `open` the answer and the behaviour are exactly as before.
- With `scope`: the team belongs to that game. `open` defaults to `false`.
- `open: true` without `scope` → `CREW_BAD_REQUEST`.
- A retry with the same `requestId` returns the same team and does not change its scope or `open`.

### open
- Leader only. Another member → `403 CREW_NOT_LEADER`. Not in the team → `CREW_GONE`.
- Sending the same value twice is fine.
- A team created without `scope` (also a team made by an invite) cannot be opened: `CREW_BAD_REQUEST`.

### open-teams
```json
{
  "teams": [
    {
      "teamRef": "tr1.Qm9vZ2xlR29vZ2xlR28",
      "count": 2,
      "relation": "FRIEND",
      "members": [ { "nickname": "小林", "avatar": "https://…/a.png" } ]
    }
  ]
}
```
- At most 20 teams: open, running (not ended, not past its 12 hours), with a free seat, of this game (`kind` + `id`, and `city` for city games: one list per city).
- Order: teams with a mutual friend of mine first (`relation: "FRIEND"`), then newest first. Everyone else is `"NONE"`.
- `count`: all current members. `members`: only the members I may see (see below). Others are counted but not named. Empty nickname → `城瘾玩家`, empty avatar → `null`.
- Not listed: my own team, a team I left or was removed from, a team with an open report.
- `teamRef` is opaque. It works only for this viewer, this game (and city) and the current or previous 10-minute window. It is not a team id.
- Never in the answer: team id, member id, place, distance, progress.
- The server looks at the 100 newest open teams of the game per call. SQL: at most 4 statements (topic check, teams, members, one batch query for all people).

### join-open
- Same answer and error codes as `/crew/join`.
- `CREW_GONE` for all of these, with the same text: team closed, ended or expired; `teamRef` expired, made for another viewer or another game, or invented; a team this viewer may not see now; a team I left or was removed from; a team with an open report.
- `CREW_FULL` when the last seat is gone. `ALREADY_IN_CREW` when I am in another live team.
- A second tap after joining returns the same view.
- The `teamRef` is looked up first among the same teams the list shows, then in my current team, then among the newest 100 open teams including full ones (for `CREW_FULL`). A listed team is therefore always found. A full team older than those 100 answers `CREW_GONE` instead of `CREW_FULL`.

### remove
- Leader only, and not the leader (`personRef` of the leader → `CREW_GONE`). Another member → `403 CREW_NOT_LEADER`.
- `personRef` is the one the leader got for that person in the presence list of the team's game (teammates are listed there as `TEAM`). Same windows as presence. Unknown or foreign → `CREW_GONE`.
- The person's seat is freed and their chat access stops at once. Removing them again answers `{removed: true}`.
- For the life of this team the removed person cannot come back: not through the list (it is hidden from them), not with the code, not through an invite (`INVITE_GONE`).
- A team created without `scope` has no list to take a `personRef` from: `CREW_GONE`.

## Who sees a team

The presence rules, applied to every member (`PlayPresenceRules.team`):
1. My own account must be active.
2. A block in either direction between me and **any** member hides the team.
3. If I am not a confirmed adult, I see only teams with a mutual friend of mine in it.
4. A team with a member who is not a confirmed adult is shown only to that member's mutual friends.
5. A member is named only if they are my mutual friend, or both of us are confirmed adults. An account that is not active is never named. Everyone else is counted but not named.

An age that is unknown or cannot be read counts as not adult (#453 `AgeGatePolicy`). Join checks rules 1–5 again inside the transaction, after locking the team row. The existing `/crew/join` block check with all members also runs.

## Rules

- Locks: like `/crew/join`, my account row first, then the team row. `remove` locks both account rows by ascending id, then the team row, as invites do. Two people taking the last seat at once get one join and one `CREW_FULL`.
- A full team leaves the list by itself and comes back when someone leaves or is removed. The `open` flag does not change.
- No new chat line: `/crew/join` writes none, so joining from the list and removing write none either.

## Error codes

| `errorCode` | HTTP `code` | When |
|---|---|---|
| `CREW_GONE` | 404 | See join-open and remove above |
| `CREW_FULL` | 409 | No free seat |
| `ALREADY_IN_CREW` | 409 | Already in another live free team |
| `CREW_NOT_LEADER` | 403 | `open` or `remove` by a member who is not the leader |
| `CREW_BAD_REQUEST` | 400 | Bad or missing `scope` (`EVENT`, unknown topic), `open` without `scope`, missing `teamRef`, `personRef` or `teamId`, opening a team without a game |
| `CREW_CHANGED` | 409 | A concurrent change; retry |
| `CREW_OFF` | 404 | Switch off (see above) |
| — | 401 | Not logged in, or the account is not active |

## Times

| What | How long |
|---|---|
| Team | 12 hours after creation, as every free team |
| `teamRef`, `personRef` | current and previous 10-minute window |
| Removed person kept out | for the life of the team |

## Storage

`play_crew_open`: `team_id`, `scope_kind`, `scope_id`, `scope_city` (`''` when none), `is_open`, `updated_ms`. Index `idx_play_crew_open_list (scope_kind, scope_id, scope_city, is_open, team_id)` for the list. No member id. A removed person is the existing `play_team_member.status = 3`.

Account deletion (`AccountDeregistrationServiceImpl.executeOne`) calls `PlayCrewService.eraseMember`, which deletes the rows of teams the member leads. A deleted member who is not the leader keeps their seat row, as before, and is counted but never named.

## Roll back

- Feature: set `feature.flag.playTogether` to `false`.
- Code: revert the jar. Teams keep working as private free teams.
- Schema (after the jar): `DROP TABLE IF EXISTS play_crew_open;`. The same text is in the migration header.
