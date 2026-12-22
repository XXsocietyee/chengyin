# 一起玩·邀请、拉黑、举报 · `/api/play/invites*`, `/api/play/people/*`

A player can invite someone from the presence list (`docs/api/play-presence.md`) to play together. They can also block or report someone from that list. An invite lasts 10 minutes. The team is made only when the invite is accepted: a free team (`docs/api/play-crew.md`), or for `EVENT` the sender's event team.

Code: `ApiPlayInviteController` → `PlayInviteServiceImpl` (rules in `PlayInviteRules`) → `PlayInviteMapper.xml`. Teams: `PlayCrewService.admit` (free team) or the existing `IPlayTeamService.join` (event team). Block: the existing `IImService.block` (`im_block`). Report: the existing `CommunityTrustService.submitReport` (target `MEMBER`). Table: `play_invite` (`chengyinhub-admin/sql/migration_20261222_play_invite.sql`).

## Switch

| Key | Default | Read by |
|---|---|---|
| `sys_config` `feature.flag.playTogether` | `false` (row seeded by the play-crew migration; a missing row also counts as off) | `PlayTogetherFeatureGate.isEnabled()` |

Only `true` or `1` counts as on. A read error counts as off. This is the same key as presence and crews.

While the switch is off:
- Send and accept answer `404` with `errorCode: PLAY_TOGETHER_OFF`.
- `GET /api/play/invites` answers `{received: [], sent: []}`.
- Decline, cancel, block and report keep working.

**The switch must stay off until the age rules of #453 are live.**

## Routes

All routes need a logged-in app user. They answer with the usual `{code, msg, data}` envelope and send `Cache-Control: private, no-store`. A refused call also carries `errorCode`.

Every route has its own per-member rate limit (`@RateLimiter`, `LimitType.MEMBER`, 60 s window), as in `ApiPlayCrewController`.

| Route | Body | Limit per member | `data` on success |
|---|---|---|---|
| `POST /api/play/invites` | `{"requestId": "<UUID>", "scope": {...}, "personRef": "pr1…"}` | 20 / min (plus the invite rule below) | `{inviteId, state, expiresAt}` |
| `GET /api/play/invites` | — | 60 / min | `{received: [...], sent: [...]}` |
| `POST /api/play/invites/{inviteId}/accept` | — | 12 / min | Team view (as in `play-crew.md`) |
| `POST /api/play/invites/{inviteId}/decline` | — | 30 / min | `{state}` |
| `POST /api/play/invites/{inviteId}/cancel` | — | 30 / min | `{state}` |
| `POST /api/play/people/{personRef}/block` | `{"scope": {...}}` | 10 / min | `{blocked: true}` |
| `POST /api/play/people/{personRef}/report` | `{"scope": {...}, "reason": "<code>", "note": "…"}` (`note` optional) | 5 / min | `{reported: true}` |

`scope` is the same object as in the presence API (`kind`, `id`, `city?`). `personRef` is the one from the presence answer for that same scope.

An invite in a list:

```json
{
  "inviteId": "q3Jx0Wc2mKp9TzA1bLr7Yg",
  "from": { "nickname": "小林", "avatar": "https://…/a.png" },
  "scope": { "kind": "CITY_GAME", "id": "mist", "city": "310000" },
  "title": "迷雾探索",
  "state": "SENT",
  "expiresAt": 1798000000000
}
```

- `inviteId`: 16 random bytes, base64url (22 characters). Not a counter.
- `from` (in `received`) or `to` (in `sent`): the public nickname and avatar, as in the presence list. Empty nickname → `城瘾玩家`, empty avatar → `null`.
- `title`: the name of the game when the invite was sent. `TOPIC` → `cms_topic.name`, `EVENT` → `cms_activity.name`, city games → `城市大富翁` / `迷雾探索` / `城市定向`. Missing → `一起玩`.
- `expiresAt`: epoch milliseconds, sending time + 10 minutes.
- Never in an answer: member id, place, distance, progress.

### send
- Retrying with the same `requestId` returns the same invite. This also holds for concurrent retries and for a retry after the person has left the list.
- The key is `SHA-256("play-invite", member id, requestId)`, stored as `play_invite.request_key`.
- The person must be someone the sender may see in that list now (all presence rules: present, said yes or teammate, active account, no block, `EVENT` registration, age). Otherwise `PERSON_UNAVAILABLE`.
- One open invite per pair, in either direction:
  - If the sender already has an open invite to this person, the answer is that invite again, with `state: "SENT"`.
  - If the person has an open invite to the sender, the answer is that invite with `state: "RECEIVED"`. The sender can accept it with the normal accept route.
- At most 10 invites per sender in any 10 minutes (counted in the table, under a lock, so it is exact). The 11th answers `429 INVITE_LIMIT`.
- After this person declined an invite from this sender, the sender cannot invite them again for 24 hours. The answer is `PERSON_UNAVAILABLE`, the same as for every other reason.
- `EVENT`: the sender must be in a live event team of that event (`owner_type = 2`, `owner_id` = activity id, `status = 0`, `joined_count < max_members`, `expire_time` empty or ahead), and both people must have a valid registration for today (Asia/Shanghai). Otherwise `PERSON_UNAVAILABLE`. A person who is already in that team also gets `PERSON_UNAVAILABLE`.

### list
- `received`: open invites to me (`state = SENT`, not run out), newest first, at most 20. Invites from accounts that are no longer active are left out, and so are invites where either person blocked the other in any way (also from a profile or chat, `im_block`). The same holds for `invites` in the presence answer. What the sender sees does not change.
- `sent`: my open invites, newest first, at most 10. An invite the other person declined stays here as `SENT` until it would have run out.

### accept
- Only the invited person can accept. Anyone else gets `INVITE_GONE`.
- Checked again at accept: both accounts active (`status = 1`, `del_flag = 0`, `deregister_status = NORMAL`), no block in either direction, the age rule, and for `EVENT` both registrations. Any failure → `INVITE_GONE`.
- Free team (`TOPIC`, `CITY_GAME`):
  - If the sender is in a live free team, the invited person joins it. A full team → `409 TEAM_FULL`.
  - If not, a new free team is created with the sender as leader, then the invited person joins it. The team gets the usual 12 hours.
  - The invited person is already in another live free team → `409 ALREADY_IN_TEAM`. No team is created for the sender in that case.
  - All checks of `crew/join` still apply: someone who left that team or was removed from it (`crew/remove`, `docs/api/play-open-teams.md`) cannot come back, a team with an open report takes nobody, and a block with any member → `INVITE_GONE`.
- `EVENT`: the invited person joins the sender's event team through the existing `IPlayTeamService.join` with all of its checks (ticket, review, block with the leader, seats). Its `TEAM_FULL` → `TEAM_FULL`, `ALREADY_JOINED` → `ALREADY_IN_TEAM`, everything else → `INVITE_GONE`. If the sender's team filled up in the meantime → `TEAM_FULL`; if the sender has no live event team any more → `INVITE_GONE`. Event teams and free teams are never mixed.
- The answer is the team view of `play-crew.md`. For an event team, `code` is always `null` and `expiresAt` is the team's `expire_time` (0 if it has none).
- Double taps and two devices: the second accept returns the same team view. There is exactly one team and one seat.
- Accept and cancel at the same time: both lock the invite row, and accept checks the state again on the locked row. Exactly one wins. If cancel wins, no team is created.
- Accept and deletion of the sender's account at the same time: both lock the account first, so they never deadlock. Accept answers either the team or `INVITE_GONE`.

### decline
- Only the invited person. Answers `{state: "DECLINED"}`. Declining again also answers `DECLINED`. On an invite that is already accepted, cancelled or run out, the answer is that state (`ACCEPTED`, `CANCELLED` or `EXPIRED`).

### cancel
- Only the sender. Answers `{state: "CANCELLED"}`, also for an invite the other person declined (the sender cannot tell). On an accepted or run-out invite the answer is `ACCEPTED` or `EXPIRED`.
- Cancelling a declined invite keeps the 24-hour rule.

### block
- Uses the existing block list (`im_block`, `IImService.block`). There is no second block list.
- Cancels all open invites between the two people, in both directions.
- From the next presence answer on, both are gone from each other's list (presence rule 4).
- If they are in the same free team, nobody is removed. The team chat follows the existing block rule for group chats: a block only stops 1:1 messages, so both stay in the team chat and still see each other's messages there. Either can leave with `crew/leave`. New members who blocked someone in the team cannot join it (`crew/join` rule).

### report
- `reason` is one of the existing report reasons (`CommunityReportPolicy`: `DANGEROUS`, `MINOR_SAFETY`, `SELF_HARM`, `SEXUAL_CONTENT`, `HARASSMENT`, `HATE`, `FRAUD`, `IMPERSONATION`, `FALSE_INFORMATION`, `SPAM`, `PRIVACY`, `INTELLECTUAL_PROPERTY`, `OTHER`). Lower case is accepted. Anything else → `INVITE_BAD_REQUEST`.
- `note`: optional, at most 200 characters after trimming. Longer → `INVITE_BAD_REQUEST`.
- Goes into the existing community report queue (`community_report_case`, target type `MEMBER`, target id = the reported member). The description starts with `一起玩名单举报 · 游戏 <KIND>:<id>[:<city>] 《<title>》`, then the note. So the review desk sees the member and the game. Urgent reasons get the usual 15-minute first response.
- The same reporter, person, game, reason and note again → the same report (the existing `requestId` replay), so taps do not flood the desk.
- The answer is only `{reported: true}`. The existing community report flow sends the reporter its usual "举报已受理" receipt; nothing else is said about what happens.

### Who can be blocked or reported
Block and report accept a `personRef` this viewer got for this list in the current or previous 10-minute window, for anyone who is still in that list (presence call less than 150 s ago) or is a current teammate. The presence rules are not applied again, so a person who just hid or the switch being off does not stop a block or report. Otherwise → `PERSON_UNAVAILABLE`.

## States

| Stored `play_invite.state` | Sender sees | Invited person sees |
|---|---|---|
| `SENT`, not run out | `SENT` | `SENT` (`RECEIVED` in a send answer) |
| `SENT`, run out | `EXPIRED` | `EXPIRED` |
| `DECLINED`, not run out | `SENT` | `DECLINED` |
| `DECLINED`, run out | `EXPIRED` | `DECLINED` |
| `ACCEPTED` | `ACCEPTED` | `ACCEPTED` |
| `CANCELLED` | `CANCELLED` | `CANCELLED` |

`EXPIRED` is never stored; it is computed from `expires_ms`. A decline looks exactly like an invite nobody answered, also in time: the sender sees the change only at `expiresAt`.

The sender leaving the game (`POST /api/play/presence/leave`) cancels the sender's open invites in that game.

## Presence answer

`POST /api/play/presence` now fills:

- `people[].invite`:
  - `IN_YOUR_TEAM`: `relation` is `TEAM`.
  - `SENT`: I have an open invite to this person. It stays `SENT` after a decline until the invite would have run out.
  - `UNAVAILABLE`: `EVENT` and I have no live event team of this event with a free seat.
  - `CAN_INVITE`: everyone else on the list. (If this person has an open invite to me, sending answers `RECEIVED` with that invite.)
- `invites`: my open received invites (any game), newest first, at most 10, in the list shape above.

This costs exactly one more SQL statement per presence call (`PlayInviteMapper.selectOpen`: received + sent + for `EVENT` my free seat, in one `UNION ALL`). There is no query per person. If that statement fails, the presence answer is sent anyway with `UNAVAILABLE` and `[]`.

## Error codes

| `errorCode` | HTTP `code` | Text | When |
|---|---|---|---|
| `INVITE_GONE` | 404 | 邀请已失效 | Unknown invite, not yours, run out, declined, cancelled, sender left the game, either account no longer active, block, age rule at accept, no event team any more |
| `TEAM_FULL` | 409 | 队伍已满 | The team the invited person would join is full |
| `ALREADY_IN_TEAM` | 409 | 你已经在一个队伍里，请先退出 | The invited person is already in another live free team, or already in that event team |
| `INVITE_LIMIT` | 429 | 邀请太频繁，请稍后再试 | 10 invites in the last 10 minutes |
| `PERSON_UNAVAILABLE` | 404 | 这位玩家暂时不在名单里 | Blocked, hidden, under age, gone, declined in the last 24 h, no event seat, bad or foreign `personRef` — always the same text |
| `INVITE_BAD_REQUEST` | 400 | 参数有误 | No body, bad `requestId` (not a UUID), bad `scope`, malformed `inviteId`, unknown `reason`, `note` too long or not text |
| `PLAY_TOGETHER_OFF` | 404 | 功能未开放 | Switch off (send and accept only) |
| `UNAUTHORIZED` | 401 | 请先登录 | Not logged in, or the sender's own account is not active |

## Locks

All write paths lock in the same order as account deletion: both member rows (`ums_member … FOR UPDATE`) by ascending id, then the invite row, then team rows inside `PlayCrewService` / `PlayTeamServiceImpl`. Accept first reads the invite without a lock to learn the two member ids, locks the accounts, then locks the invite row and checks state, receiver and expiry again on it. Decline and cancel lock only the invite row. Send, accept, decline and cancel run with `READ_COMMITTED`: after waiting for a lock they read the rows the other transaction committed. MySQL's default `REPEATABLE READ` would not see the winner of a concurrent same-`requestId` send.

## Storage

| Where | What | How long |
|---|---|---|
| MySQL `play_invite` | `invite_ref`, `request_key`, sender and receiver member id, scope, title, state, `team_id`, `created_ms`, `expires_ms`, `declined_ms`, `closed_ms` | Removed 48 h after sending |

Clean-up is lazy: every send deletes up to 20 rows older than 48 hours. Sending is the only way rows are created (at most 10 per sender per 10 minutes), so this always keeps up; no job and no `sys_job` row are needed. The 24-hour rule needs a declined row for 24 hours after the decline, which is less than 48 hours after sending.

Account deletion (`AccountDeregistrationServiceImpl.executeOne`) calls `IPlayInviteService.eraseMember`, in the same place as presence. It deletes every row where the member is sender or receiver, inside the deletion transaction.

## Push

No push and no chat message in this change. `PlayInviteServiceImpl.notifyReceiver` is the one place where a push for #474 goes (register it `afterCommit`; send only the `inviteId`).

## Roll back

- Feature: set `feature.flag.playTogether` to `false`. Send and accept stop; lists answer empty.
- Code: revert the jar. Teams made by accepted invites are normal free or event teams and keep working.
- Schema (after the jar): `DROP TABLE IF EXISTS play_invite;`. The same text is in the migration header.

## Not covered

No push, no chat message, no location, distance or progress. An invite never satisfies any ticket, check-in, refund, ranking or statistics rule.
