# Voice clone agreement: withdrawal, waiting list, provider deletion, support

Status: draft, 2026-12-23. Server side of the "声音克隆" switch on the two voice pages of the mini-program
(shop character `pages/merchant/decor/ai-npc`, route-stop character `topic/components/cy/node-npc-form`).

## Withdrawal stops the voice

The agreement is the consent record `doc_type = voice_clone_processing`, `scene = merchant_voice`.
It is written through the existing route; there is no new route and no extra switch.

### `POST /api/compliance/consents`

```json
{ "docType": "voice_clone_processing", "scene": "merchant_voice", "eventType": "REVOKE", "requestId": "consent-…" }
```

When a `REVOKE` is saved, **the same transaction**:

1. finds every enrollment this person recorded (`npc_voice_enrollment_intent.actor_member_id`);
2. removes each of their voices from **every character that uses it** — shop characters, route-stop
   characters, and copies made by route copy or edition reopen, whoever owns those routes
   (`npc_profile.voice_id`, `voice_status`, `voice_sample` are cleared and `voice_version` moves on);
3. puts each voice on the waiting list (`npc_voice_deletion`, reason `WITHDRAWN`);
4. for an enrollment that is still running or whose result is unknown, writes a waiting-list row by
   enrollment id (`AWAITING_ID`). If its voice id arrives later, it goes onto that row and is **never
   attached** to a character, and the server never asks the provider about it.

If any step fails, the withdrawal is not saved either and the caller gets the normal error
(`授权状态暂不可用`). A withdrawal with no voice, or a repeated one (same or new `requestId`), changes
nothing and succeeds.

A new recording is claimed only while the person's newest voice consent event is `AGREE`; a claim that
races a withdrawal is rolled back.

After a withdrawal:

- a character without a voice answers with text, as a character that never had one (also in voice chat);
- reply audio stored **with a voice that is now stopped** is no longer served (`npc_chat_request.audio_voice_hash`);
  the text answer stays. Reply audio stored before 2026-12-23 has no voice record and stays playable until
  the 90-day chat retention removes it (see open questions in the PR);
- agreeing again does **not** bring the old voice back. The person records a new one; sending the same
  recording again is refused (`这段录音的声音已停用，请重新录制`), so the unique key
  `(npc_id, sample_sha256)` never hands the old voice back;
- enrollment rows stay (the table is never emptied); their voice id is not used from there again.

### `POST /api/compliance/consents/latest`

Unchanged, except that for `voice_clone_processing` the data also carries `currentVersion`, the version the
server currently requires. The switch is **on** only if the newest record is `AGREE` and
`docVersion == currentVersion`.

## Waiting list `npc_voice_deletion`

One row per voice (`voice_hash` = SHA-256 of the voice id, unique). Columns: voice id (until deleted),
source enrollment, reason, requested at, state, attempts, last try, next try, short reason code.

| reason | written by |
|---|---|
| `WITHDRAWN` | withdrawal of the agreement; late result of a withdrawn enrollment |
| `CLEARED` | `/api/merchant/npc/voice/reset`, `/api/merchant/chapter-node/npc/voice/reset`, and replacing a voice by a new recording |
| `ACCOUNT_DELETED` | account deletion, inside the existing deletion transaction |
| `SUPPORT_REQUEST` | the support function below |

| state | meaning |
|---|---|
| `AWAITING_ID` | enrollment was running or unknown when it was stopped; its voice id is not known |
| `WAITING` | voice id known, still to be deleted at the provider |
| `DELETED` | provider confirmed (or answered "not found"); voice id cleared, only the fingerprint stays as proof |

Clear and replace list the old voice **only when no other live character still uses it** (for example a
copied route). Withdrawal, account deletion and a support request always remove the voice everywhere.

Voices whose recorder is unknown (characters older than the enrollment table) are never removed
automatically; they are only counted.

The first reason and request time of a voice stay; listing it again changes nothing.

### Operator figure — `GET /business/merchantNpc/voice/deletion-summary`

Web admin, permission `business:merchantNpc:list`, read only, no voice ids:

```json
{ "waiting": 3, "oldestRequestedAt": "2026-12-23 09:00:00", "awaitingId": 1, "unknownRecorder": 2 }
```

## Deletion at the provider — switch `ai.voice.provider-delete.enabled` (default `false`)

**With the switch off, voices stop being used on our side but still exist at the provider**, and they are
counted in `waiting`. Nothing is ever sent.

With the switch on, a job (`NpcVoiceDeletionJob`, every `ai.voice.provider-delete.delay-ms`, default 5 minutes)
deletes waiting voices in batches of 5 and repeats until the provider confirms:

- confirmed or "not found" → `DELETED`; the voice id is cleared from the row and from any `npc_profile` leftover;
- refusal or unknown answer (timeout, transport, unreadable reply) → stays `WAITING`; the pause doubles from
  5 minutes up to 24 hours;
- several servers at the same time are harmless: each claims different rows with one atomic update, an expired
  claim may be taken over, and a second delete of the same voice is answered "not found";
- the original recording (`sample_reference`, a media asset) is handed to the existing member file deletion
  queue (`account_media_erasure`) under the same switch; that queue still keeps the file if anything else uses it
  and has its own switch `account.media.erasure.enabled`.

The delete call uses `action = delete_voice` with `voice_id` on the same voice-enrollment endpoint as
`create_voice` / `query_voice`. **The action name and answer format are assumed and must be checked against the
provider documentation before switching on.**

## Support — remove one voice without the merchant

The agreement also covers recordings of somebody else's voice. If that person asks to stop:

### `POST /business/merchantNpc/voice/support-remove`

```json
{ "id": 103 }
```

`id` is the character id (`npc_profile.id`) of a shop character **or** a route-stop character. Permission
`business:merchantNpc:edit`; written to the operation log (request body only, no voice id). Removes that voice
from every character that uses it and lists it with reason `SUPPORT_REQUEST`. Cannot be undone. The existing
admin page "门店 AI 形象" has a small "停用声音" button for shop characters; route-stop characters are removed by id.

## Cannot be undone

Withdrawal, clear, replace, account deletion and support removal take the voice off the characters for good.
Once the provider switch is on and the provider confirms, the voice is gone at the provider as well.
