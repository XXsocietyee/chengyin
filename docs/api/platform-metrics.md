# Platform metrics API (be-platform B06)

Status: draft, behind `feature.flag.platformMetrics` (default **off**). Branch `feature/platform-analytics-metrics`.
Metric definitions: [`docs/questify-2026/METRICS.md`](../questify-2026/METRICS.md).
Migration: `chengyinhub-admin/sql/migration_20261219_platform_metrics.sql` (must be applied before the jar).

Who uses it:
- **iOS / Android / mini-program**: send attribution fields on the existing event upload (section 1). The App reads
  `platformMetrics` from `/api/config/features` and only sends the new fields when it is `true`. The server accepts the
  fields either way, but stores them only when the flag is on.
- **Admin (RuoYi UI)**: the metrics read endpoint and the test-account marking endpoint (sections 3 and 4). No
  prototype page uses these. They feed the owner's metrics review (B06).

All times in responses are ISO-8601 in UTC (`...Z`). Cohort and stat dates are calendar days in the database zone
`Asia/Shanghai`, and the response says so in `timeZone`.

---

## 1. `POST /api/analytics/events/batch` — new optional attribution fields

This is the existing endpoint. Login is required, rate limit 30/min per member, max 50 events, and every event needs
an `idempotencyKey`. Nothing about existing fields changes. New fields:

| Level | Field | Type | Rule | Stored in `biz_event_log` |
|---|---|---|---|---|
| batch | `platform` | string | `ios` / `android` / `wechat_mp` / `web`, case-insensitive | `platform` |
| batch | `appVersion` | string | `[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}`, e.g. `1.4.0+212` | `app_version` |
| batch | `region` | string | 2-letter ISO 3166-1, case-insensitive (`CN`, `US`) | `region` |
| batch | `entryChannel` | string | `[a-z0-9][a-z0-9_.:-]{0,39}`, lower-cased; default for every event | `entry_channel` |
| batch | `testBuild` | bool | `true` from TestFlight / debug / 体验版 builds | `is_test_account = 1` |
| event | `entryChannel` | string | same rule; overrides the batch default | `entry_channel` |
| event | `revisionNo` | int | > 0; the content revision number (topic/template publish revision) | `revision_no` |

All are optional. Blank strings are treated as absent. Any invalid value rejects the **whole batch** before anything
is written. There are no partial writes.

`is_test_account` is a server-side snapshot. It is `1` when the member is marked test or internal
(`ums_member.test_account_type <> 0`) **or** `testBuild=true`. A client cannot clear the flag for a marked account.

Request:
```json
{
  "platform": "ios",
  "appVersion": "1.4.0+212",
  "region": "US",
  "entryChannel": "home_feed",
  "testBuild": false,
  "events": [
    {
      "eventName": "content_view",
      "idempotencyKey": "content_view:topic-300:7f1c…",
      "bizType": "topic",
      "bizId": 300,
      "revisionNo": 5,
      "entryChannel": "share_link",
      "occurredAt": "2026-12-18T04:00:00.000Z"
    }
  ]
}
```
Response (unchanged): `{"code":200,"msg":"操作成功","data":{"accepted":1}}`

Errors (`code` 500, `msg`):

| msg | When |
|---|---|
| `平台取值不合法` | `platform` not in the list |
| `客户端版本号格式不合法` | `appVersion` fails the pattern or is longer than 32 characters |
| `区域必须为两位国家/地区码` | `region` is not 2 letters |
| `入口渠道码格式不合法` | batch or event `entryChannel` fails the pattern |
| `修订号必须为正整数` | `revisionNo` ≤ 0 |
| existing messages | unchanged (`事件不能为空`, `埋点必须携带幂等键`, …) |

Idempotency is unchanged: `(event_name, actor_scope, idempotency_key)`. Replaying the same key returns `accepted`
and does not compare the attribution fields.

## 2. `POST /api/config/features` — new key

`data.platformMetrics: boolean`. This is `false` unless `sys_config` has `feature.flag.platformMetrics = true`.

## 3. `GET /business/analytics/platform/questify-metrics` (admin)

- Auth: admin JWT + permission `business:analytics:list`. When the flag is off it returns `平台指标未开启`.
- Query: `startDate`, `endDate` (`yyyy-MM-dd`, inclusive). Default is the last 90 days. Maximum 366 days. Years
  2000–9000.
- Read-only. Every value comes from the `v_qm_*` views, which already exclude test and internal accounts.

Response `data`:
```json
{
  "metricVersion": "questify_metrics_v1",
  "asOf": "2026-12-18T04:00:00Z",
  "timeZone": "Asia/Shanghai",
  "startDate": "2026-09-20",
  "endDate": "2026-12-18",
  "isTest": false,
  "daily": [
    {"statDate": "2026-12-01", "realStarts": 12, "realStartMembers": 11,
     "completions": 7, "completionMembers": 7, "refunds": 1, "refundMembers": 1}
  ],
  "secondSignup": {
    "windows": [
      {"days": 7,  "mature": false, "matureCohortDays": 82, "cohortDays": 90,
       "denominator": 240, "numerator": 31, "rate": 0.1292},
      {"days": 28, "mature": false, "matureCohortDays": 61, "cohortDays": 90,
       "denominator": 180, "numerator": 40, "rate": 0.2222},
      {"days": 56, "mature": false, "matureCohortDays": 33, "cohortDays": 90,
       "denominator": 0, "numerator": 0, "rate": null}
    ],
    "cohorts": [
      {"cohortDate": "2026-09-20", "days": 7, "firstPricing": "PAID", "denominator": 4, "numerator": 1}
    ]
  },
  "secondCompletion": {"windows": [ ... same shape ... ], "cohorts": [
      {"cohortDate": "2026-09-20", "days": 7, "denominator": 3, "numerator": 0}
  ]},
  "exclusions": {"testMembers": 12, "internalMembers": 4}
}
```
Rules the client must keep:
- `cohorts` holds only **mature** rows. An immature cohort day is missing; it is not reported as zero.
- `windows[].denominator`/`numerator` add up the mature cohort days in the range. `mature` is `true` only when every
  day in the range is mature. `rate` is `null` when the denominator is 0, which means no mature sample. It is not 0%.
- `daily` lists only days that have facts. A missing day means no facts that day, and the query succeeded.
- If the read fails, the response is `code` 500 with `指标视图读取失败`. It never returns zeros in that case.

Errors: `平台指标未开启`, `日期格式必须为 yyyy-MM-dd`, `开始日期不能晚于结束日期`, `查询窗口不能超过366天`,
`日期超出可查询范围`, `指标视图读取失败`.

## 4. `PUT /business/analytics/platform/test-account` (admin)

- Auth: admin JWT + permission `business:member:edit`. Logged to `sys_oper_log` as `指标测试账号标记`. When the flag is
  off it returns `平台指标未开启`.
- Body: `{"memberId": 123, "type": 1}`. `type`: `0` real, `1` test, `2` internal.
- Idempotent: setting the same type again writes nothing and returns the same result.
- Effect: the change applies retroactively. Every metric view excludes the member's history from the next read on.
  Event rows written while the account was unmarked keep `is_test_account = 0`, but the views also filter on the live
  member flag.

Response: `{"code":200,"data":{"memberId":123,"previousType":0,"type":1}}`

Errors: `参数不合法:memberId 必填,type 只能是 0/1/2`, `会员不存在`, `平台指标未开启`.
