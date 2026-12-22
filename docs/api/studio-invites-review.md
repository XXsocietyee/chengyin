# Studio: tester invites, review notes, appeals

Contract version: 2026-12-22 (draft 4: a reopened version cannot be decided by the reviewer who returned it, new code `423`; `submission-review/queue` and `detail` gain `reopened` and `returnedByMe`. Draft 3 added `POST testers/preview`; every other route and field is unchanged). Base branch: `feature/questify-login-validation-1220`.

Same deployment guard as every other studio route: the beans load only with the `studio-test`
profile, without `prod` / `production`, and with `chengyin.studio.preview-enabled=true`.
Nothing here exists in production.

Conventions shared with the existing `/api/studio` routes (see `docs/studio-test.md`):

- Member routes are relative to `/api/studio`, use the App member token, and answer with `AjaxResult`
  (`{code, msg, data}`). `code` is `200` on success; failures use the numeric codes listed below with the
  exact `msg` text. Every response carries `Cache-Control: private, no-store`.
- Writes are `POST` with `Content-Type: application/json`. Reads are `GET` with query parameters.
- `requestId` is a client UUID. Retrying with the same `requestId` and the same body returns the same
  result; reusing a `requestId` for a different body is `409`.
- The author is always the session member. No route accepts an author, owner or reviewer id from the client.
- A "version" is one frozen submission (`submissionId` from `POST submissions/submit` or `submissions/revise`).
- All times in new fields are epoch milliseconds (`long`).
- Text lengths are counted in Unicode code points (an emoji such as 😀 counts as 1, not 2).

Reviewer routes are relative to `/business/studio`, use the back-office token and the existing permissions
(`business:audit:list` to read, plus `business:audit:review` to decide). App members cannot call them.

Not covered: the block-based story format `chein.studio/3`. Notes only use the scene `id` values and
text fields that `chein.studio/1` and `chein.studio/2` snapshots already have.

---

## 1. Tester invites

One invite per version. The author shares a six-character code; people who enter it join that version's
test run. Joining only records membership in the test run; it grants no release, team, payment or score.

### Code

- 6 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no `0 O 1 I L`), generated with `SecureRandom`.
- Input is trimmed and upper-cased before lookup, so `abc234` and `ABC234` are the same code.
- A code is unique while it is live. After a withdrawal or expiry the code is dead for good on that
  version; a dead code may later be reissued to another version.

### Limits

| Limit | Value |
| --- | --- |
| Testers per version | 36 (same as the largest trial sample in `StudioTrialService`: 24 roster slots, 36 distinct players). The author is never counted |
| Expiry | `expiresInDays` 1 to 30, default 7, counted from the create or renew call |
| Wrong-code tries | 5 failed tries per member per 15 minutes, and 20 per client address per 15 minutes. Failed previews and failed joins count into the same counters. While a counter is over its limit both `join` and `preview` answer `429`, even for a correct code. A correct code never resets a counter |
| Join call rate | 10 per member per minute (existing `@RateLimiter`; its usual "访问过于频繁，请稍候再试" answer) |
| Preview call rate | 20 per member per minute (same `@RateLimiter`, same answer) |

### States (`state`)

| state | meaning |
| --- | --- |
| `NONE` | no invite was ever created for this version |
| `LIVE` | code can be used; `code` and `expiresAt` are set |
| `EXPIRED` | `expiresAt` has passed; `code` is `null` |
| `WITHDRAWN` | the author withdrew it; `code` is `null` |

People who joined stay in the test run after a withdrawal or expiry.

### Routes

| Method | Route | Body / query | Result `data` |
| --- | --- | --- | --- |
| POST | `testers/invite` | `{submissionId, requestId, expiresInDays?}` | `InviteView` |
| POST | `testers/renew` | `{submissionId, requestId, expiresInDays?}` | `InviteView` |
| POST | `testers/withdraw` | `{submissionId, requestId}` | `InviteView` |
| GET | `testers/status` | `submissionId` | `InviteView` (with `testers`) |
| POST | `testers/preview` | `{code}` | `Preview` (see below) |
| POST | `testers/join` | `{code}` | `Joined` |
| GET | `testers/joined` | none | `{items: Joined[]}`, newest first, at most 50 |

- `testers/invite`: author only. The version must be the author's own and not `WITHDRAWN`. Fails with `409`
  if the version already has a `LIVE` invite (use `renew`). After `EXPIRED` or `WITHDRAWN` it behaves like `renew`.
- `testers/renew`: author only. Sets a new expiry. If the invite is still `LIVE` the code stays the same;
  otherwise a new code is issued and the state becomes `LIVE`.
- `testers/withdraw`: author only. Idempotent; withdrawing a non-`LIVE` invite returns the current view.
- `testers/status`: author only. Every author route returns the full `InviteView`, roster included.
- Each author write stores its `requestId`. Repeating any earlier `requestId` (not only the latest) returns the
  current view without acting again, so a delayed withdraw retry cannot undo a later renew.
- `testers/join`: any signed-in member. Joining twice returns the first `joinedAt` and changes nothing.

```
InviteView {
  submissionId: UUID, version: int,
  state: "NONE" | "LIVE" | "EXPIRED" | "WITHDRAWN",
  code: string | null,          // only while LIVE
  expiresAt: long | null,
  testerCount: int, maxTesters: 36,
  testers: [{ nickname: string, avatar: string | null, joinedAt: long }]   // oldest first; [] for NONE
}
Joined { submissionId: UUID, version: int, joinedAt: long }
```

`testers` shows only the public nickname and avatar of active accounts; nothing else about a tester is returned.
`testerCount` counts every joined row, including accounts that are no longer active.

### Errors

| code | msg | when |
| --- | --- | --- |
| 401 | 请先登录 | no member session or the account is disabled |
| 400 | 请核对邀请参数 | missing `submissionId` / `requestId`, `expiresInDays` outside 1..30 |
| 404 | 送审版本不可用 | the version is not the caller's own, or does not exist |
| 409 | 该版本已有有效邀请码，请续期或撤回 | `testers/invite` while `LIVE` |
| 409 | 邀请状态已变化，请刷新后重试 | version withdrawn, `requestId` reused with another body |
| 404 | 邀请码无效或已失效 | `testers/join`: wrong, malformed, expired or withdrawn code, withdrawn version, unavailable author, or a block between the caller and the author in either direction. One answer for all of these |
| 409 | 不能加入自己作品的试玩 | `testers/join`: the author entered their own code |
| 409 | 试玩名额已满 | `testers/join`: 36 testers already joined |
| 429 | 尝试次数过多，请稍后再试 | `testers/join`: wrong-code limit reached |

### Preview before joining: `POST testers/preview`

Any signed-in member, body `{code}` exactly as for `join`. It shows what the code invites to. It never joins,
never uses up the code, takes no lock and writes no row; the same code can be joined afterwards.

```
Preview {
  state: "OPEN" | "FULL" | "JOINED" | "OWN",
  title: string | null,          // title of the frozen version the code names
  cover: null,                   // always null, see below
  author: { nickname: string | null, avatar: string | null },
  version: int,
  chapterCount: int | null,      // number of scenes in that frozen version
  distanceMeters: null,          // always null, see below
  durationMinutes: null,         // always null, see below
  testerCount: int, maxTesters: 36,
  testers: [{ nickname: string | null, avatar: string | null }],   // up to 3, newest first
  expiresAt: long
}
```

| state | when (first match wins) |
| --- | --- |
| `OWN` | the caller is the author of the version |
| `JOINED` | the caller already joined (also when the run is full) |
| `FULL` | `testerCount >= maxTesters`; the same count and the same constant `join` compares |
| `OPEN` | `join` would add the caller |

- `title`, `chapterCount` and `version` come from the frozen version the invite belongs to, never from a newer draft.
- Nullable fields: `cover`, `distanceMeters` and `durationMinutes` are always `null` today, because the frozen
  studio format holds only a title, a style and scenes, and the server keeps no route length or play time for a
  version. They are not guessed. `title` and `chapterCount` are `null` only if the stored version cannot be read.
  A `nickname` or `avatar` is `null` when the account has none; an avatar that is still an unresolved
  `media-asset:` reference is `null` as well.
- Nicknames and avatars are what other members see elsewhere: the account row of an active account, where content
  safety has already cleared a rejected avatar. No member id, story text, payoff, answer, place or coordinate is returned.
- `testers` lists only current testers (active accounts, never the author), newest first, without anyone who blocked
  the caller or whom the caller blocked. `testerCount` counts every joined row, as `join` does.
- Refusals are the `join` refusals: `401 请先登录`; `429 尝试次数过多，请稍后再试` before any lookup when the shared
  counter is over its limit; and `404 邀请码无效或已失效` for a wrong, malformed, expired or withdrawn code, a withdrawn
  version, an unavailable author, or a block in either direction. Each such 404 counts one failed try and does the
  same reads, so the reasons cannot be told apart. `OWN` is not a failure and does not count.
- Work per call: one account read, one Redis read, one SQL read for the code and, on success, one SQL read for the
  three testers. A refusal adds one Redis write (the failed try).

---

## 2. Review notes

When a reviewer returns a version (`REJECTED`) they may add per scene ("chapter") one note anchored to a
marked range of one text field of that scene. The single `feedback` text stays required for `REJECTED`
and is still returned by `GET submissions/status` for old clients.

### Reviewer: `POST /business/studio/submission-review/decide`

Existing body `{submissionId, digest, requestId, status, feedback}` gains an optional `notes` array:

```
notes: [{
  sceneId: UUID,      // a scene "id" in the reviewed snapshot
  field: "prompt" | "items" | "payoff" | "hint" | "clueA" | "clueB",
  start: int,         // >= 0, Unicode code points from the start of that field's text
  length: int,        // 1..200 code points; start + length <= code point length of the field
  note: string        // 1..300 code points, no control characters except line breaks
}]
```

- Only with `status: "REJECTED"`. At most one note per `sceneId`, at most 128 notes.
- The server stores `quote`, the exact marked text (`length` code points from `start`), so the note still reads
  correctly after the draft changes. Clients do not send `quote`.
- Old clients that send no `notes` keep working unchanged. The decide result is unchanged
  (`{submissionId, digest, status, feedback}`).

| code | msg | when |
| --- | --- | --- |
| 400 | 只有退回时可以附批注 | `notes` with `APPROVED` |
| 400 | 审核批注无效 | `sceneId` not a UUID, bad field name, duplicate scene, empty or too long note, control characters, `start` < 0, `length` out of 1..200, more than 128 notes |
| 400 | 批注场景不存在于该版本 | `sceneId` is not in the reviewed snapshot |
| 400 | 批注范围超出该段原文 | `start + length` is past the end of the field text, or the field is absent / not text |
| 423 | 该版本申诉已通过，请由另一位审核员处理 | the version was put back into review by an accepted appeal and the caller is the reviewer who returned it. Applies to `APPROVED` and `REJECTED`, to a retry of the old request and to a new one. Checked inside the decision's transaction, under the same row lock |

#### Reopened versions in the reviewer queue

`GET /business/studio/submission-review/queue` items and `GET .../detail` gain two booleans; no reviewer id is returned:

```
{ id, submissionId, version, submittedAt, reopened: boolean, returnedByMe: boolean }
```

- `reopened`: an accepted appeal put this version back into review.
- `returnedByMe`: the caller returned it before, so `decide` answers `423`. Show it as "needs another reviewer".
- Once another reviewer decides the version, both flags go away; versions never appealed behave as before.

### Author: `GET /api/studio/submissions/review?submissionId=`

Own versions only (`404 送审版本不可用` otherwise).

```
ReviewResult {
  submissionId: UUID, version: int,
  status: "PENDING" | "WITHDRAWN" | "APPROVED" | "REJECTED",
  feedback: string | null,
  notes: [{ sceneId, field, start, length, quote, note }],   // notes of the current decision, in scene order
  appeal: Appeal | null
}
```

`notes` belong to the decision currently shown. After an accepted appeal the version is `PENDING` again and
`notes` is empty until the next decision.

---

## 3. Appeal

For one `REJECTED` version the author can send one appeal. A withdrawn appeal uses up the one appeal.
A new version (`submissions/revise`) starts without an appeal.

### States (`Appeal.status`)

| status | meaning |
| --- | --- |
| `PENDING` | waiting for a decision; the author may withdraw |
| `WITHDRAWN` | withdrawn by the author |
| `ACCEPTED` | accepted; the version is back to `PENDING` review. It is not approved or published |
| `DECLINED` | declined; the version stays `REJECTED` |

```
Appeal { appealId: UUID, submissionId: UUID, status, text: string, reason: string | null,
         createdAt: long, decidedAt: long | null }
```

### Author routes

| Method | Route | Body | Result `data` |
| --- | --- | --- | --- |
| POST | `appeals/submit` | `{submissionId, requestId, text}` | `Appeal` |
| POST | `appeals/withdraw` | `{submissionId, requestId}` | `Appeal` |

The result is also part of `GET submissions/review`.

`text`: 1..1000 code points, no control characters except line breaks.

| code | msg | when |
| --- | --- | --- |
| 401 | 请先登录 | no member session |
| 400 | 请核对申诉参数 | missing ids, bad `text` |
| 404 | 送审版本不可用 | not the caller's own version |
| 409 | 只有被退回的版本可以申诉 | version is not `REJECTED` |
| 409 | 该版本已申诉过 | an appeal already exists (any status), or the `requestId` was used for another version or text |
| 409 | 申诉状态或请求不匹配，请刷新后重试 | the return has no recorded reviewer (cannot apply the maker-checker rule) |
| 409 | 申诉已有结论，无法撤回 | withdraw after `ACCEPTED` / `DECLINED` |
| 404 | 申诉不存在 | withdraw without an appeal |

### Reviewer routes: `/business/studio/appeal-review`

| Method | Route | Body / query | Result `data` |
| --- | --- | --- | --- |
| GET | `queue` | `beforeId?` | `{items: [{id, appealId, submissionId, version, createdAt: long}], nextBeforeId: string \| null}`, 20 per page, `PENDING` only |
| GET | `detail` | `appealId` | `{appeal, version, feedback, notes, document, digest, returnedByMe}` |
| POST | `decide` | `{appealId, requestId, outcome: "ACCEPTED" \| "DECLINED", reason}` | `Appeal` |

`reason`: 1..200 code points. The reviewer who returned the version cannot decide its appeal; the server
enforces it with `MakerCheckerGuard.requireDistinct(returnedBy, decider)`.

| code | msg | when |
| --- | --- | --- |
| 401 | 请先登录后台 | no back-office session |
| 400 | 申诉结论参数无效 | bad ids, outcome or reason |
| 403 | 退回该版本的审核员不能处理此申诉 | the decider returned this version |
| 404 | 申诉不存在 | unknown `appealId` |
| 409 | 申诉状态或请求不匹配，请刷新队列 | appeal no longer `PENDING`, version no longer `REJECTED`, `requestId` reused |

After an accepted appeal the reviewer who returned the version cannot decide it again, neither with a retry of the
original request nor with a new one: `submission-review/decide` answers `423 该版本申诉已通过，请由另一位审核员处理`.
Another reviewer with `business:audit:review` must decide it. There is no bypass.
