# Live Activity token — `POST /api/live-activity/token`

Lane be-missing-routes, 2026-12-19. iOS client: chein-app `Core/QuestPlanActivityTokenService.swift`,
`Core/QuestPlanActivityContent.swift` (`QuestPlanActivityTokenRequest`) and `App/QuestPlanActivityCenter.swift`.
The iOS contract it implements: chein-app `docs/release/receipts/comp-r1-island-steps.md` → "Backend contract".
The release app already installs this sender on `SessionRootView`; until this route exists every call 404s and the
app re-queues the token.

| | |
|---|---|
| Method / path | `POST /api/live-activity/token` |
| Auth | Signed-in member, `Authorization: <session token>`. Member from the session only. |
| Content-Type | `application/json` |
| Flag | `sys_config` `feature.flag.liveActivityToken`, default `false`, exposed as `liveActivityToken` in `POST /api/config/features`. Off ⇒ `403 FEATURE_DISABLED`, nothing written. |
| Table | `app_live_activity_token` (migration `migration_20261219_live_activity_token.sql`) |
| Region | Region-neutral (APNs only). Times stored in UTC. |

## Request

Allowed keys: `scope`, `token`, `attributesType`, `planKey`, `activityId`, `environment`, `bundleId`, `locale`.
Absent optionals are omitted (Swift `Codable`). Any other key is rejected.

```json
{ "scope": "PUSH_TO_START", "token": "<lowercase hex>", "attributesType": "QuestPlanActivityAttributes",
  "environment": "PRODUCTION", "bundleId": "com.chengyinhub.chengyinApp", "locale": "zh_CN" }
```
```json
{ "scope": "ACTIVITY", "token": "<lowercase hex>", "attributesType": "QuestPlanActivityAttributes", "planKey": "offer:7d1e…",
  "activityId": "B1C0…", "environment": "PRODUCTION", "bundleId": "com.chengyinhub.chengyinApp", "locale": "zh_CN" }
```
```json
{ "scope": "ENDED", "attributesType": "QuestPlanActivityAttributes", "planKey": "offer:7d1e…", "activityId": "B1C0…",
  "environment": "PRODUCTION", "bundleId": "com.chengyinhub.chengyinApp", "locale": "zh_CN" }
```

| Field | Rule |
|---|---|
| `scope` | `PUSH_TO_START` (token, no planKey/activityId), `ACTIVITY` (token + planKey), `ENDED` (planKey, no token) — same as `QuestPlanActivityTokenRequest.isValid` |
| `token` | lowercase hex, 32–512 chars |
| `attributesType` | exactly `QuestPlanActivityAttributes` |
| `planKey`, `activityId` | printable ASCII, ≤ 128 |
| `environment` | `SANDBOX` / `PRODUCTION` |
| `bundleId` | printable ASCII, ≤ 255 |
| `locale` | `[A-Za-z0-9_@=-]{0,35}` |

## Response

iOS only checks `code == 200`.

```json
{ "code": 200, "msg": "操作成功", "data": { "scope": "ACTIVITY", "registered": true } }
{ "code": 200, "msg": "操作成功", "data": { "scope": "ENDED", "ended": 1 } }
```

| code | reasonCode | When |
|---|---|---|
| 401 | `UNAUTHORIZED` | No session |
| 403 | `FEATURE_DISABLED` | Flag off |
| 400 | `INVALID_BODY` / `INVALID_SCOPE` / `INVALID_TOKEN` / `INVALID_ATTRIBUTES_TYPE` / `INVALID_PLAN_KEY` / `INVALID_ACTIVITY_ID` / `INVALID_ENVIRONMENT` / `INVALID_BUNDLE_ID` / `INVALID_LOCALE` | Shape |
| 429 | `TOO_MANY_TOKENS` | 50 active tokens already and this key is new |
| 500 | `READBACK_FAILED` | Write did not read back |

## Idempotency

- Key `(member, scope, attributesType, planKey, activityId, environment, bundleId)` (unique index; PUSH_TO_START stores
  `''` for planKey/activityId). The newest token overwrites the older one, as the contract requires.
- `ENDED` marks the member's matching `ACTIVITY` rows `ENDED` (all rows of that planKey when `activityId` is absent).
  Replays return `ended: 0` with code 200.
- No reward or other side effect.

## Open questions

- Push-to-start is one token per account per bundle/environment (contract key has no device). A member on two iPhones
  gets push-to-start on the last one that registered. If both should ring, add the token (or a device id) to the key.
- Sending (APNs `liveactivity` pushes for invites / club events / team status) needs the APNs provider key decision; not in
  this PR.
