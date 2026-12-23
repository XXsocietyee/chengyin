# Photo stops when no AI photo check runs

A photo stop with an AI check (`photoCheck`, `mode` empty or `CARD`) normally sends the player's photo to an AI provider and therefore asks for a separate agreement first (`photo_model_processing` / `object_photo`). When no AI check can run for the stop, the server no longer asks for that agreement and the photo stays on our server.

Calls: `POST /api/play/advanced/action` with `SUBMIT_PHOTO_CHECK` or `SUBMIT_PHOTO_RECORD`; the session view comes from `/api/play/advanced/start`, the action reply and the session read.

The plain photo stop (`POST /api/play/photo`) uses no AI and no agreement. Nothing changes there.

## The rule

The server decides in one place (`PhotoAiCheckAvailability`) whether an AI photo check runs for the stop. The answer is **no** when any of these is true:

| # | Condition |
|---|---|
| a | `ai.vision.enabled` is `false`. |
| b | No provider is configured: no vision client, or no API key. |
| c | The country frozen into the route being played (`themeConfig.contentGeography.countryCode`, set at publication) is `US`. |

An unknown country is not `US`. A provider that is configured but does not answer right now is **not** a no: the check is attempted as today, the agreement is still required, and a failed call ends as `DEGRADED` with the author's fallback.

For a team route the country of the shared team run is used; otherwise the country of the player's own run.

## New field in the session view

`playKit.photoCheck.agreementRequired` (boolean):

| Value | Meaning |
|---|---|
| `true` | An AI check runs. Ask for the agreement before submitting, as today. |
| `false` | No AI check runs, or the stop only records (`mode: RECORD`). Do not ask. |

Clients that do not know the field keep asking for the agreement. That still works: the server simply does not need it.

## What the server does when no AI check runs

`SUBMIT_PHOTO_CHECK` with `imageUrl` (the `media-asset:N` reference every app and mini-program version sends):

- No agreement is required. Every other check stays the same, in the same order: right to play, session version, deadline, team session, the picture belongs to this player and passed the upload check, one time only, the same answer for a repeated request.
- The photo is recorded: `verdict: "RECORDED"`, `photoVerified: false`, reward ceiling `XP_BADGE_ONLY`, no extra `xp`, no picture card.
- Nothing is sent to an AI provider: no photo check, no name for a picture card, no cut-out or 3D work. The daily AI photo quota is not used, and no `photo_check_intent` row is written.

`SUBMIT_PHOTO_RECORD` at such a stop accepts a picture (`imageUrl`, an uploaded photo of this player) or `textConfirmed: true` without one. With the AI check on, it still accepts only `textConfirmed: true` without a picture, as today.

### Stops with several outcomes (`outcomeRules.version: 1`)

When no AI check runs, a photo never does worse than no photo: a recorded photo and `textConfirmed: true` both take the **pass branch**, whatever `photoCheck.fallback` says. The result is still `RECORDED`, `photoVerified: false`, `XP_BADGE_ONLY`, with no xp and no card.

`fallback` keeps its meaning only where a check was attempted and failed (`DEGRADED`), as today. When the photo stop is only an evidence step next to another main game, the photo is recorded and the main game decides, as today.

At these stops the server still runs the existing evidence check on the local picture. It only checks where the picture comes from: the link was signed by our storage, the file exists, and its owner tag is this member. It does not look at the content.

### A request repeated after the switch changed

| First request | Repeat | Result |
|---|---|---|
| Check on, result already saved | Check now off | The saved result is applied once; the provider is not called again. A picture card is not made, because that would call outside services. |
| Check on, prepared but never sent | Check now off | Recorded as above; the prepared request is never executed. |
| Check on, sent, result unknown | Check now off | Same as today: the answer stays "result pending", nothing is recorded on top. |
| Check off, recorded | Check now on | The recorded answer is returned again; nothing is sent. |

## Table for the client

| AI check | Photo | Agreement asked | Result | Reward |
|---|---|---|---|---|
| on (not US) | with photo | yes | AI verdict (`PASS` / `REJECT` / `DEGRADED` / `FALLBACK_PASS`), as today | `FULL` only on `PASS`, else `XP_BADGE_ONLY` |
| on (not US) | without photo (`SUBMIT_PHOTO_RECORD`, `textConfirmed: true`) | no | `RECORDED`, stop done | `XP_BADGE_ONLY` |
| off, or no provider | with photo (`SUBMIT_PHOTO_CHECK` or `SUBMIT_PHOTO_RECORD`) | no | `RECORDED`, stop done (several outcomes: pass branch) | `XP_BADGE_ONLY` |
| off, or no provider | without photo (`textConfirmed: true`) | no | `RECORDED`, stop done | `XP_BADGE_ONLY` |
| US route (AI on) | with photo | no | `RECORDED`, stop done (several outcomes: pass branch) | `XP_BADGE_ONLY` |
| US route (AI on) | without photo (`textConfirmed: true`) | no | `RECORDED`, stop done | `XP_BADGE_ONLY` |

A `RECORDED` result at a stop whose `mode` is not `RECORD` must not be shown as "checked" or "passed review". The mini-program treats such a stop as a record-only stop (`agreementRequired: false` ⇒ record mode), so it shows "已记录".

## Errors

No new error codes. With the AI check on and no agreement, `SUBMIT_PHOTO_CHECK` still answers 400 with `data.reason = "PHOTO_MODEL_CONSENT_REQUIRED"` and `data.intentNotExecuted = true`.
