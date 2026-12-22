# Owner decisions 2026-12-19 — backend endpoints (games/AR import, merchant invites, roster privacy, owned play)

Source: chein-app `handoff/OWNER-DECISIONS-1219.md` (branch `native/launch-1217`) decisions #16, #30, #39, #43, #44, #50, #51.
All endpoints below are app-facing (`/api/**`, app JWT required unless noted) and return the usual `AjaxResult`
(`{code, msg, data}`). HTTP status is 200; the business code is in `code` (400/401/403/404/409/413/503 as noted).

Deploy order: run the two new migrations **before** the jar —
`chengyinhub-admin/sql/migration_20261219_ar_model_import.sql`, then
`chengyinhub-admin/sql/migration_20261219_external_game_link_kinds.sql`
(the external-game mapper now selects the new columns).

---

## A. Game import — link external games or upload packages (#16, #50)

Game kinds (`gameKind`) and the sources each accepts:

| gameKind | sources | runtime (client container) |
| --- | --- | --- |
| `HTML5_LINK` | LINK | `WEBVIEW` |
| `WEBGL_LINK` (Unity WebGL / Cocos / Three.js / PlayCanvas / Godot Web) | LINK | `WEBVIEW` |
| `HTML_PACKAGE` (existing JSON package) | PACKAGE | `WEBVIEW_OFFLINE` |
| `STORY_GAME` (Twine / Ink / Ren'Py web export) | PACKAGE, LINK | `WEBVIEW_OFFLINE` |
| `AR_SCENE` | LINK (WebXR page), AR_MODEL (an imported AR model, see B) | `AR` |

### `GET /api/external-game/kinds` (new)
Kinds, sources, default sandbox per kind, `linkSchemes: ["https"]`, `linkAllowedHosts`.

### `POST /api/external-game/submissions/link` (new)
JSON body:
```json
{ "requestId": "8–64 chars", "url": "https://someone.itch.io/game", "gameKind": "WEBGL_LINK",
  "gameId": "optional, 3–64 [a-z0-9._-]", "name": "optional", "summary": "optional",
  "contentRating": "4+|9+|12+|17+ (default 4+)", "arModelId": "optional, instead of url" }
```
- Exactly one of `url` / `arModelId`. `arModelId` must be an import owned by the caller (403 otherwise) and requires `gameKind` `AR_SCENE`.
- URL rules (server side): `https` only; no user-info, IP literal, localhost or non-443 port; no `..` path segment; ≤ 2048 chars;
  host must match the allow-list (`chengyin.external-game.link.allowed-hosts`, comma list; exact host or `*.suffix`).
  Default list: itch.io, *.itch.io, *.itch.zone, *.github.io, *.gitee.io, *.netlify.app, *.vercel.app, *.pages.dev,
  *.glitch.me, *.playcanvas.com, playcanv.as, *.newgrounds.com, *.gamejolt.net, html5.gamedistribution.com, *.chengyinhub.com.
  Violations → `400` with a machine code in the message (`LINK_SCHEME`, `LINK_HOST`, `LINK_HOST_NOT_ALLOWED`, …).
- Metadata fetch (title, description, https cover, `embeddable` from X-Frame-Options / CSP frame-ancestors): SSRF-guarded
  (public DNS answers only, manual redirects ≤ 3 re-validated each hop, 5 s, 512 KB). Failure is recorded as
  `linkMetadata.status = UNAVAILABLE` and does not block the submission (manual review decides).
- `name` / `summary` default to the fetched title / description. `gameId` defaults to `link-<16 hex of sha256(url)>`.
- Sandbox recorded on the row (`sandbox`): iframe tokens, permissions policy (AR adds `xr-spatial-tracking`, `camera`,
  gyroscope/accelerometer; WebGL adds `gamepad`), `forbidden` (top navigation, popups, forms, downloads, modals, payment,
  in-app purchase), `navigation: SAME_HOST_ONLY`, `referrerPolicy: no-referrer`.
- Idempotent per author + `requestId` + same input (receipt `EXTERNAL_GAME_LINK_SUBMIT`). Starts `PENDING`; review, publish,
  takedown and reports are the existing flow.

### `POST /api/external-game/submissions/{id}/resubmit-link` (new)
Same body; only for `LINK` / `AR_MODEL` submissions in `REJECTED` / `CANCELLED`, same `gameId`. Package submissions keep
using `/resubmit`; mixing returns `409`.

### `POST /api/external-game/submissions` (changed)
Multipart as before, plus optional `gameKind` (`HTML_PACKAGE` default, or `STORY_GAME`). Any other kind → `400`.

### `GET /api/external-game/catalog/{gameId}/ar-model?target=IOS|MINI_PROGRAM` (new)
For a published `AR_SCENE` built from an AR model: short-lived (600 s) signed URL for the target's READY variant.
`409` if the game is not a model scene or the variant is not READY.

### Changed response fields (submission facts and catalog facts)
Added: `sourceKind` (`PACKAGE|LINK|AR_MODEL`), `gameKind`, `runtime`, `sandbox`; submissions also `linkUrl`, `linkHost`,
`linkMetadata`, `arModelId`. Catalog adds `launch`:
`{type: "LINK", url, embeddable}` · `{type: "PACKAGE", downloadPath}` · `{type: "AR_MODEL", arModelPath, variants[]}`,
and `coverUrl` for links. `downloadPath` is `null` for non-package games, and
`GET /catalog/{gameId}/package` returns `409` for them. Existing rows read as `PACKAGE` / `HTML_PACKAGE`.

---

## B. AR model import (#16, #51)

Accepted formats: USDZ, GLB, glTF (embedded buffers/images only), Reality, OBJ, FBX, STL.
Limits: app source ≤ **50 MB** and ≤ **300 000 faces**; mini-program GLB ≤ **10 MB**.

| source | iOS variant | mini-program variant |
| --- | --- | --- |
| USDZ | READY (as is) | PENDING → GLB |
| Reality | READY (as is, iOS only) | UNSUPPORTED (`REALITY_IOS_ONLY`) |
| GLB ≤ 10 MB | PENDING → USDZ | READY (as is) |
| GLB > 10 MB | PENDING → USDZ | PENDING → compressed GLB (`COMPRESS_TO_10MB`) |
| glTF / OBJ / FBX / STL | PENDING → USDZ | PENDING → GLB |

Face counts are checked at import for GLB, glTF, OBJ, STL and text USDA; for USDC, FBX and Reality they are checked on the
converter output. Conversion runs in `arModelConvertTask.run()` (sys_job registered **paused**) through the tools configured in
`chengyin.ar-model.converter.to-usdz` / `to-glb` (command templates with `{in}` `{out}`, executed without a shell, 180 s).
With no tool configured, variants stay `PENDING` (never faked). Converter output is re-validated: > 300k faces → `FAILED`
(`TOO_MANY_FACES`); mini-program GLB > 10 MB → `TOO_LARGE`; 3 failed attempts → `FAILED`.

Variant `status`: `READY | PENDING | UNSUPPORTED | FAILED | TOO_LARGE`. Import `status` (aggregate): `READY` (all),
`PROCESSING` (any pending), `PARTIAL` (some ready, none pending), `FAILED`.

| Method & path | Notes |
| --- | --- |
| `GET /api/ar-model/formats` | Formats, per-target handling, limits. |
| `PUT /api/ar-model/imports?requestId=&fileName=` | Body = raw file, `Content-Type: application/octet-stream`, ≤ 50 MB (`413` above). Not subject to the 10 MB multipart limit. Format from the file extension, verified against the content. |
| `POST /api/ar-model/imports` | Multipart `requestId`, `file` (≤ 10 MB; for mini-program `wx.uploadFile`). |
| `GET /api/ar-model/imports/mine?cursor=&limit=` | Own imports, newest first. |
| `GET /api/ar-model/imports/{id}` | Own import with variants (no storage keys). |
| `GET /api/ar-model/imports/{id}/variants/{IOS\|MINI_PROGRAM}` | Own READY variant: signed URL (600 s). `409` if not READY. |

Import response `data`: `importId, sourceFormat, sourceName, sourceBytes, sha256, faceCount, faceCountVerified, note, status,
variants[{target, format, status, bytes, faceCount, reason}], createTime`. Invalid files → `400` with a code
(`UNSUPPORTED_FORMAT`, `FILE_TOO_LARGE`, `TOO_MANY_FACES`, `EXTERNAL_RESOURCES`, `MALFORMED_MODEL`, …); nothing is stored.
Idempotent per owner + `requestId` (unique key on `app_ar_model_import`): the same file replays the original result; a different file under the same `requestId` returns `409`. Files live in OSS as private,
content-addressed objects `ar_model/{sha256}.{ext}`.

---

## C. Merchant invitations — 5 states, 72 h expiry (#44)

No new endpoint; existing coop invite endpoints changed:
- Every invite object (`CoopInvite` JSON), the official-invite rows and the merchant relation items now carry
  `state` next to the numeric `status`:

  | status | state |
  | --- | --- |
  | 0 | `INVITED` |
  | 1 | `ACCEPTED` |
  | 2 | `DECLINED` |
  | 3 | `WITHDRAWN` (row kept; invites are never deleted — the mapper has no delete) |
  | 5 (and 4 = slot taken by another merchant) | `EXPIRED` |

- Pending invites expire **72 h** after creation (was 48 h), or earlier at the topic's recruit deadline. Applied in Java and in
  every SQL predicate (`CoopInviteMapper.xml`, `CoopInviteRequestReceiptMapper.xml`). The existing job
  `coopInviteExpireTask.run()` (every 10 min) terminalizes them; accept/decline paths also check under row lock.

---

## D. Club roster privacy and admin redemption (#30, #43)

- Roster personal data (phone, sign-up real name, ID number) is visible to the **club owner only**
  (`ClubRosterPrivacy`, `club.member_id`). Co-owners, admins, event leads and check-in staff get the nickname and
  `phoneText = "由俱乐部带团，请联系领队"` (no masked number either), `phoneCallable = false`. The old per-session
  "check-in staff may see phones" toggle no longer reveals numbers.
  Affected responses: `POST /api/club/crm/customers/list`, `/customers/detail`, `/topic-customers`, `/checkin/detail`;
  `POST /api/club/event-ops/roster` (`phone` and `phoneIncluded` only for the owner; `idCard`/`idNumber` always stripped);
  `POST /api/club/members` (sign-up real names owner-only); `POST /api/club/topic-registrations`.
- Club **admins may redeem player tickets** on the club's led sessions: `POST /api/registration/scan_qr_code`
  (`type=topic`, `activityId`), `/scan_group_member_ticket`, and per-seat codes. The redemption fact and settlement stay
  under the club owner (unchanged money path); the acting admin is written to `business_audit_event` with
  `actor_member_id = admin`, `actor_role_code = CLUB_ADMIN` (owner redemptions keep `CLUB_OWNER`).
  Admins of another club, or plain members, are still refused. Rejection text is now
  `仅俱乐部主理人或管理员可核销玩家票`.

---

## E. Everything bought in the mini-program is playable in the app (#39)

### `GET /api/play/owned` (new)
All of the caller's playable tickets — `registration_status = 2` and paid or free (`payment_status` 2 or null), refunded
and cancelled excluded — **regardless of purchase channel**. Each item: `registration`, `ticket`, `topic`, `activity`,
`playEntry`, `nodeCount`, `taskTypes`, `missingTemplateNodeIds`, `complete`.

### `GET /api/play/owned-manifest?registrationId=` (new)
Owner only (`404` for others, `409` if refunded/unpaid). Same as one `owned` item plus `nodes[]`:
`{nodeId, name, chapterId, sortId, unlockAfterNodeId, templateId, task, config}` for **every enabled node** of the topic
(nothing hidden by app support level).
- `task`: `validationMethod` (0–10), `label`, `completesOnArrive`, `sensorType`, `photoReview`, `advancedSections`
  (configured public sections such as `estimate`, `pricePair`, `hiddenObject`, `predict`, …), `hasQuestion`,
  `hasPreferenceGroup`, `hasStory`, `taskKey`.
- `config`: the full task template stripped by `TemplateSecrets.strip` (no answers, hints, merchant guide or unrevealed
  advanced config — judging stays on the server).
- `playEntry`: `{activityId (0 = self-play), topicId, selfPlay, nodesPath}` — runtime state, coordinates and hidden locations
  still come from `GET /api/play/nodes`.
- Nodes whose template is missing or deleted are listed in `missingTemplateNodeIds` and make `complete = false`.
