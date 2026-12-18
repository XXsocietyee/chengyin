# Diagnostics API (be-platform L09)

Status: draft, behind `feature.flag.appDiagnostics` (default **off**). Branch `feature/platform-diagnostics`.
Migration: `chengyinhub-admin/sql/migration_20261219_platform_diagnostics.sql` (must be applied before the jar).
Client: the iOS lane `crit/ci-baseline` keeps its MetricKit uploader behind its own flag until this ships. It should
also read `appDiagnostics` from `/api/config/features`. No prototype page uses this endpoint; it is background
telemetry.

## `POST /api/app/diagnostics`

- **Auth:** App member JWT (`Authorization: Bearer …`). There is no anonymous access. Crashes that happen before
  login stay in the client buffer until the member logs in. See open questions in the lane report.
- **Rate limit:** 30 requests per hour per member (`LimitType.MEMBER`). Over the limit the response is `code` 500,
  `访问过于频繁，请稍候再试`.
- **Size:** the request body is at most **512 KB** (524,288 bytes). The `Content-Length` header is checked first, and
  then the body is read with a hard bound. Each normalized payload is at most **256 KB**. Each request carries at most
  **5** payloads.
- **Content-Type:** `application/json`.
- **Storage:** one row per payload in `app_diagnostic_report`. Rows carry **no member id, openid or IP**. Only the
  normalized MetricKit JSON is kept: `timeStampBegin`, `timeStampEnd`, and the five diagnostic arrays. All other
  top-level keys are dropped.
- **Retention:** 90 days (`chengyin.retention.diagnostics-days`). The existing `dataRetentionCleanupTask` deletes in
  batches by server `create_time`.
- **Idempotency:** the key is the SHA-256 of the normalized payload JSON. A retry or a duplicate within one request is
  acknowledged and counted in `duplicates`. It is never stored twice. Clients can retry safely after a timeout.

### Request

`payloads[]` items are `MXDiagnosticPayload.jsonRepresentation()` decoded as JSON objects. Do not send them as base64
or as strings.

```json
{
  "platform": "ios",
  "appVersion": "1.4.0+212",
  "osVersion": "iOS 18.2 (22C152)",
  "deviceModel": "iPhone16,1",
  "region": "US",
  "testBuild": false,
  "payloads": [
    {
      "timeStampBegin": "2026-12-17 00:00:00",
      "timeStampEnd": "2026-12-17 23:59:59",
      "crashDiagnostics": [ { "version": "1.0.0", "callStackTree": { "…": "…" }, "diagnosticMetaData": { "…": "…" } } ],
      "hangDiagnostics": [],
      "cpuExceptionDiagnostics": [],
      "diskWriteExceptionDiagnostics": [],
      "appLaunchDiagnostics": []
    }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `platform` | yes | `ios` or `android` (case-insensitive) |
| `appVersion` | no | `[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}` |
| `osVersion` | no | printable ASCII, 1–64 characters |
| `deviceModel` | no | hardware identifier `[A-Za-z0-9,._-]{1,32}` (e.g. `iPhone16,1`), **never the user-set device name** |
| `region` | no | 2-letter ISO 3166-1 (`CN`/`US`), case-insensitive |
| `testBuild` | no | boolean. `true` for TestFlight / debug builds |
| `payloads` | yes | 1–5 objects. Each must contain at least one non-empty diagnostic array, and every array element must be an object |

`timeStampBegin` / `timeStampEnd` accept MetricKit's `yyyy-MM-dd HH:mm:ss` (UTC) or an ISO-8601 instant. They are
stored as UTC (`time_begin_utc`, `time_end_utc`). A value that cannot be parsed is stored as NULL, and the payload is
not rejected.

### Responses

Success:
```json
{ "code": 200, "msg": "操作成功", "data": { "accepted": 1, "duplicates": 0 } }
```

| `code` | `msg` | Client action |
|---|---|---|
| 200 | — | Delete the uploaded payloads from the local buffer, including the ones counted in `duplicates`. |
| 500 | `诊断上报需要登录` | Keep the payloads and retry after login. |
| 503 | `诊断上报未开启` | Flag is off. Keep the payloads and retry on the next launch (bounded buffer). |
| 413 | `诊断数据过大` | Split into smaller batches. If one payload alone is too large, drop it. |
| 400 | `诊断数据不是合法 JSON` / `平台取值不合法` / `客户端版本号格式不合法` / `系统版本格式不合法` / `设备型号格式不合法` / `区域必须为两位国家/地区码` / `testBuild 必须为布尔值` / `payloads 不能为空` / `单次最多上报5个诊断 payload` / `诊断 payload 必须是对象` / `诊断 payload 不含任何诊断` / `<key> 必须是数组` / `<key> 的元素必须是对象` / `单个诊断 payload 过大` | The batch is rejected as a whole and nothing is written. Fix the payload or drop it. Do not retry unchanged. |
| 500 | `访问过于频繁，请稍候再试` | Back off and retry within the next hour. |

The `code` is in the JSON body. The HTTP status is 200, which is the repo-wide `AjaxResult` convention.

## Feature flag

`sys_config` `feature.flag.appDiagnostics` (`true`/`false`, default `false`; the migration inserts `false`). It is
exposed as `data.appDiagnostics` on `POST /api/config/features`.
