# 一起玩的队伍 · `/api/play/crew/*`

Free private teams for friends who want to play any game or story together without a ticket. Up to 4 people. Each team ends 12 hours after it was created.

Code: `ApiPlayCrewController` → `PlayCrewService` → `PlayCrewMapper.xml` + the existing `PlayTeamMapper.xml`. Table: `play_crew` (`chengyinhub-admin/sql/migration_20261222_play_crew.sql`).

## Switch

| Key | Default | Read by |
|---|---|---|
| `sys_config` `feature.flag.playTogether` | `false` (row seeded by the migration; a missing row also counts as off) | `PlayCrewService.enabled()` and `POST /api/config/features` → `data.playTogether` |

Only `true` or `1` counts as on. A read error counts as off.

While the switch is off:
- `create` and `join` answer `404` with `errorCode: CREW_OFF`.
- `status` and `leave` keep working, so nobody gets stuck in a team.

**The switch must stay off until the age rules of #453 are live.** The age check goes in `PlayCrewService.requireOn()`. Create and join both pass through it first; status and leave do not.

## Routes

All routes need a logged-in app user. They answer with the usual `{code, msg, data}` envelope and send `Cache-Control: private, no-store`. A refused call also carries `errorCode`.

Every route has its own per-member rate limit (`@RateLimiter`, `LimitType.MEMBER`, 60 s window). This is the same layout as the studio controller.

| Route | Body / query | Limit per member | `data` on success |
|---|---|---|---|
| `POST /api/play/crew/create` | `{"requestId": "<UUID>"}` | 6 / min | Team view |
| `POST /api/play/crew/join` | `{"code": "<10 characters>"}` | 12 / min | Team view |
| `GET /api/play/crew/status` | `?teamId=0` (0 = my current team) or the team id | 60 / min | Team view |
| `POST /api/play/crew/leave` | `{"teamId": 123}` | 12 / min | `{"left": true}` |

Team view:

```json
{
  "teamId": 123,
  "conversationId": 456,
  "leader": true,
  "count": 2,
  "code": "7KQ2MZ9WXA",
  "expiresAt": 1798000000000,
  "open": false
}
```

- `open`: whether the team is in the public list of its game (`docs/api/play-open-teams.md`). `false` for every team created without `scope`.

- `conversationId` is the normal team chat (`im_conversation.biz_key = team_<teamId>`). Use the usual `/api/im/*` routes with it.
- `code` is sent to the leader only. Everyone else gets `null`.
- `expiresAt` is in epoch milliseconds: creation time + 12 h. Nothing extends it.
- `count` is the number of current members (1–4).

### create
- Retrying with the same `requestId` returns the same team. This also holds for concurrent retries.
- The key is `SHA-256("play-crew", member id, requestId)`, stored as `play_crew.create_key`. The table does not store a member id.
- If the caller is already in a live team, the answer is `409 ALREADY_IN_CREW`, even with a new `requestId`.

### join
- The code is 10 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`. Lower case and surrounding spaces are accepted.
- Joining the team you are already in returns your view again.
- The following all get the same `404 CREW_GONE` text, so nobody learns about a block: an unknown code, an ended or expired team, a team whose leader left or deleted their account, a team with an open report, and a block in either direction between you and any member.
- A full team answers `409 CREW_FULL`.
- If you left a team, its code never lets you back in (`CREW_GONE`).

### status
- `404 CREW_GONE` means you are not in a live team.

### leave
- A member leaves: their seat is freed and their chat access stops at once.
- The leader leaves: the team ends for everyone (`status=4`), all members are marked as left, and the chat is closed. History is kept.
- Leaving twice, or leaving an ended or expired team, answers `{left: true}`.

## States

The team lives in `play_team` with `owner_type = 91` (`PlayTeam.OWNER_TYPE_CREW`), `owner_id = -leader id`, `join_mode = 1`, `max_members = 4` and `title = 一起玩的队伍`. Members are `play_team_member` rows (role 1 = leader).

| `play_team.status` | Meaning |
|---|---|
| 0 | Open (fewer than 4 members) |
| 1 | Full |
| 3 | Ended. Either `PlayTeamExpireTask` ran (it uses the same `selectExpiredTeamIds` / `endExpiredTeam` as event teams and closes the chat), or someone called leave after the expiry time. |
| 4 | Ended because the leader left |

A team counts as live only while `status` is 0 or 1, `expire_time` is still ahead, the leader is still in it, and both the caller's and the leader's accounts are active. Chat read, send and unread counts follow the same rule, checked live by `PlayCrewService.permits` from `ImServiceImpl`. Access therefore stops at expiry, before the cleanup job runs.

## Error codes

| `errorCode` | HTTP `code` | Text | When |
|---|---|---|---|
| `CREW_GONE` | 404 | 队伍不存在或已结束 | Unknown, ended, expired, blocked, reported, or left before |
| `CREW_FULL` | 409 | 队伍已满 | 4 members already |
| `ALREADY_IN_CREW` | 409 | 你已经在一个队伍里，请先退出 | One free team per person at a time |
| `CREW_CHANGED` | 409 | 队伍刚有变化，请重试 | A concurrent change; retry |
| `CREW_BAD_REQUEST` | 400 | 请检查邀请码或队伍编号 | Missing `requestId`, malformed code, bad `teamId` |
| `CREW_OFF` | 404 | 一起玩暂未开放 | Switch off (create / join only) |
| `CREW_NOT_LEADER` | 403 | 只有队长可以这样做 | `open` / `remove` by a member who is not the leader (`docs/api/play-open-teams.md`) |
| — | 401 | 请先登录 | Not logged in, or the account is disabled or deleted |

## Chat rules

- When someone joins, only the new member's inbox entry is created. A chat another member hid stays hidden.
- No polls in a crew chat. `requireActiveGroupMembership` answers 403.
- Text and photo checks are the normal send path, unchanged. The only exception is the four fixed phrases (see Phrases).

## Phrases

Members of a live team can send one of four fixed sentences into the team chat with one tap. This is for people who cannot send free text yet: someone who only uses the iPhone app has no WeChat openid, so the server cannot check their free text and refuses it.

Code: `ApiPlayCrewController` → `PlayCrewService.phrases` / `sendPhrase` → `IImService.sendCrewPhrase`. The sentences live in `CrewPhrase` (code, not a table). No migration.

| Route | Body / query | Limit per member | `data` on success |
|---|---|---|---|
| `GET /api/play/crew/phrases` | — | 60 requests / min | `{"phrases": [{"phraseId", "text", "textEn"}]}` |
| `POST /api/play/crew/phrases/send` | `{"teamId", "conversationId", "phraseId", "requestId": "<UUID>"}` | 40 requests / min (outer guard); phrase limits below | `{"messageId", "sentAt"}` |

The list is always in this order:

| `phraseId` | `text` | `textEn` |
|---|---|---|
| `READY` | 准备好了 | I'm ready |
| `WAIT` | 等我一下 | Wait for me |
| `ARRIVED` | 我到了 | I'm here |
| `HELP` | 需要帮忙 | I need help |

Rules:
- The client sends only `phraseId` (upper or lower case). The server writes the text. Any other field in the body (`text`, `content`, …) is ignored. An unknown id answers `400 PHRASE_UNKNOWN`.
- The message is a normal text message (`msg_type = 1`) in `im_message`, stored in Chinese, with `extra_json = {"phraseId":"READY"}`. It goes through the same send code as `/api/im/send`, so unread counts, the conversation list, reply, delete, report, platform mute and closed chats all work as usual.
- Clients may show `textEn` instead of the Chinese text, but only if `content` equals the `text` of that `phraseId`. Anyone can put any `extra_json` on a normal text message, so the marker alone proves nothing.
- Only the text check is skipped, and only on this path. The one place that decides it is `ImServiceImpl.textCheckWaived(CrewPhrase)`. It takes the enum, never a string, and the text and marker are rewritten from the enum right before it is used.
- `teamId` and `conversationId` must be the same team's chat, and the caller must be in the live team (`PlayCrewService.permits`) with an active account. Otherwise `404 CREW_GONE`.
- `requestId` becomes the chat's `client_message_id`. The same `requestId` returns the same message, also for concurrent retries: the call first locks the caller's account row and runs in READ_COMMITTED, so a second request waits and then sees the first one's committed message. The same `requestId` with another phrase answers `409` (the chat's normal rule).
- Limits, counted from messages already sent (database clock, `visible_at`): at most 20 phrases per minute per member, and the same phrase at most once every 5 seconds per member and team. Either one answers `429 PHRASE_TOO_FAST`. A retry of an already sent `requestId` never counts.
- `sentAt` is in epoch milliseconds.
- Switch off: both routes answer `404 CREW_OFF`, like `create` and `join`. Sending is new activity, not a way out of a team.

| `errorCode` | HTTP `code` | Text | When |
|---|---|---|---|
| `PHRASE_UNKNOWN` | 400 | 没有这句话 | `phraseId` is missing or not one of the four |
| `PHRASE_TOO_FAST` | 429 | 发得太快了，请稍后再试 | 20 per minute, or the same phrase within 5 seconds |

Refusals from the normal send code (for example `账号已被限制发言`) are passed on as they are, without `errorCode`.

## Not covered by crews

Event-team routes ignore crews: `/api/team/my`, `info`, invite code, `join`, `apply`, `handle`, `quit`, `kick`, `disband`, `join-mode`, the QR code and rotate. Crews never satisfy any ticket, check-in, refund, ranking or statistics rule, because those rules all require `owner_type = 2` and a real activity id.
