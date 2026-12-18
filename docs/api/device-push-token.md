# Device push token — `POST /api/device/push-token`

Lane be-missing-routes, 2026-12-19. iOS client: chein-app `Core/DevicePushTokenUpload.swift`
(`DevicePushTokenUpload`, `DevicePushTokenUploadRequest`) and `App/RemotePushRegistrationClient.swift`.
iOS only calls `registerForRemoteNotifications` once this route is admitted, so this is the first step before any
remote push in build 24+.

| | |
|---|---|
| Method / path | `POST /api/device/push-token` |
| Auth | Signed-in member. `Authorization: <session token>` (same header as every `/api/**` route). The member comes from the session only. |
| Content-Type | `application/json` |
| Flag | `sys_config` `feature.flag.devicePushToken`, default `false`, exposed as `devicePushToken` in `POST /api/config/features`. Off ⇒ `403 FEATURE_DISABLED`, nothing written. |
| Table | `app_device_push_token` (migration `migration_20261219_device_push_token.sql`) |
| Region | Region-neutral: no WeChat field, APNs token only. Times stored in UTC. |

## Request

Exactly these three keys (sorted keys, as iOS encodes them). Any extra key — including a member id — is rejected.

```json
{
  "bundleId": "com.chengyinhub.chengyinApp",
  "environment": "PRODUCTION",
  "token": "<64 lowercase hex digits>"
}
```

| Field | Rule |
|---|---|
| `token` | APNs device token, 32 bytes as 64 lowercase hex digits. `fixture-…` values are rejected. |
| `environment` | `SANDBOX` or `PRODUCTION` — the `aps-environment` the build was signed with. |
| `bundleId` | 1–255 printable ASCII characters, no spaces. |

## Response

Success (`code` 200). The token is not echoed.

```json
{ "code": 200, "msg": "操作成功",
  "data": { "registered": true, "platform": "IOS", "environment": "PRODUCTION", "bundleId": "com.chengyinhub.chengyinApp" } }
```

Errors keep the envelope; `data.reasonCode` is stable:

| code | reasonCode | When |
|---|---|---|
| 401 | `UNAUTHORIZED` | No session |
| 403 | `FEATURE_DISABLED` | Flag off |
| 400 | `INVALID_BODY` | Missing / extra keys, non-object body |
| 400 | `INVALID_TOKEN` | Not 64 lowercase hex |
| 400 | `INVALID_ENVIRONMENT` | Not `SANDBOX` / `PRODUCTION` |
| 400 | `INVALID_BUNDLE_ID` | Empty, too long, whitespace or non-ASCII |
| 429 | `TOO_MANY_DEVICES` | Member already has 20 active tokens and this one is new to them |
| 500 | `READBACK_FAILED` | Write did not read back as active for this member |

```json
{ "code": 403, "msg": "功能未开放", "data": { "reasonCode": "FEATURE_DISABLED" } }
```

## Idempotency and ownership

- Natural key `(token, environment, bundle_id)` with a unique index. Re-sending the same body is a no-op that refreshes
  `update_time`.
- The same device token sent by a different signed-in account moves to that account (the device now belongs to whoever
  signed in last); the previous account stops receiving pushes for that device.
- No reward or other side effect hangs off registration.

## Not in this route (follow-ups)

- Unregister on sign-out: iOS has no call yet. Proposed `POST /api/device/push-token/revoke` with the same body; until
  then a re-registration by the next account moves the token.
- Sending pushes (APNs provider key, `.p8`) and `/api/im/device/attempts` need an owner decision on where the APNs key
  lives; not part of this lane.
- Token retention: rows of deregistered accounts should be removed by the existing account-deregistration job (owner to
  confirm the hook).

## Prototype / screen

Settings → notifications and the system permission prompt (`permissions.yaml` QA flow). No prototype page; this is plumbing.
