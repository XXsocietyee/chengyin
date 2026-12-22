# be-platform lane report (cloud 12-18)

Scope: B06 analytics (attribution columns on `biz_event_log`, metrics SQL views, METRICS.md) and L09 diagnostics
(`POST /api/app/diagnostics` for iOS MetricKit). Nothing is deployed and no production system was touched. Both
migrations must go through chengyin-db-migrate (read-only precheck plus owner confirmation) **before** the jar.

## PRs

| PR | Branch | Content | CI |
|---|---|---|---|
| [#416](https://github.com/XXsocietyee/chengyin/pull/416) (draft) | `feature/platform-analytics-metrics` | B06: migration, attribution, test-account flag, `v_qm_*` views, admin metrics read, docs, this report | green |
| [#423](https://github.com/XXsocietyee/chengyin/pull/423) (**merged** 2026-12-22) | `feature/platform-diagnostics` | L09: `app_diagnostic_report`, `POST /api/app/diagnostics`, retention step, docs | merged after the owner registered `PL_APP_DIAGNOSTICS*` on master (#439/#443) |

The two PRs touch neighbouring lines in `ApiConfigController.FLAG_KEYS`, `NpcFeatureFlagsTest`,
`ci/backend-test.sh` and `ci/migration-dependencies.json`. Whichever merges second needs a mechanical rebase.

## Endpoints

| Method | Path | Auth | Flag | Contract |
|---|---|---|---|---|
| POST | `/api/analytics/events/batch` (existing) | member JWT | `platformMetrics` (storage only) | [platform-metrics.md §1](../api/platform-metrics.md) — new optional `platform`, `appVersion`, `region`, `entryChannel`, `testBuild`, and per-event `revisionNo`, `entryChannel` |
| POST | `/api/config/features` (existing) | anonymous | — | new keys `platformMetrics` (#416) and `appDiagnostics` (#423) |
| GET | `/business/analytics/platform/questify-metrics` | admin, `business:analytics:list` | `platformMetrics` | [platform-metrics.md §3](../api/platform-metrics.md) |
| PUT | `/business/analytics/platform/test-account` | admin, `business:member:edit`, oper-log | `platformMetrics` | [platform-metrics.md §4](../api/platform-metrics.md) |
| POST | `/api/app/diagnostics` | member JWT, 30/h per member, 512 KB | `appDiagnostics` | [diagnostics.md](../api/diagnostics.md) |

## Schema

`migration_20261219_platform_metrics.sql` (idempotent, rollback in its header):
- `biz_event_log` gains `platform`, `app_version`, `region`, `revision_no`, `entry_channel`,
  `is_test_account TINYINT NOT NULL DEFAULT 0`, and index `idx_biz_event_test_name_time`. The jar writes these
  columns only while the flag is on, so a jar running against an un-migrated database keeps working with the flag off.
- `ums_member.test_account_type TINYINT NOT NULL DEFAULT 0` (0 real / 1 test / 2 internal). The metrics views check
  this flag live, so a later mark also excludes the member's history.
- Read-only views (`SQL SECURITY INVOKER`): `v_qm_client_event`, `v_qm_real_start`, `v_qm_completion`, `v_qm_refund`,
  `v_qm_valid_signup`, `v_qm_second_signup`, `v_qm_second_completion`, `v_qm_second_signup_cohort`,
  `v_qm_second_completion_cohort`. Formulas are in [METRICS.md](METRICS.md).
- `sys_config` row `feature.flag.platformMetrics = false`.

`migration_20261219_platform_diagnostics.sql`:
- **New table `app_diagnostic_report`.** Justification: the repo has no table for client crash or hang diagnostics.
  `biz_event_log` cannot hold them. Its `properties_json` is capped at 4000 characters and rejects nested objects and
  sensitive keys, and it belongs to the 365-day behaviour/recommendation domain. MetricKit call-stack trees are
  routinely tens to hundreds of KB, need a shorter retention (90 days), and must not be linked to a member. The table
  stores no member id, openid or IP, so account deregistration needs no extra cleanup. Idempotency is the unique
  `payload_sha256`.
- `sys_config` row `feature.flag.appDiagnostics = false`.

Reused, not duplicated: `biz_event_log` (attribution); `cms_registration`, `refund_application`,
`topic_route_session` / `topic_route_action` (metric facts, with the same validity rules as `PostGameOutcomeMapper`
and `repeat_signup_v1`); `DataRetentionCleanupTask` (diagnostics retention); the existing `@RateLimiter`, `AjaxResult`,
`sys_config` flags and `/api/config/features`; and the existing permissions `business:analytics:list` and
`business:member:edit` (no new menu rows).

## Feature flags

| Key | Default | Effect when on |
|---|---|---|
| `feature.flag.platformMetrics` | off (migration inserts `false`) | event batches store the attribution columns and the `is_test_account` snapshot; admin metrics and test-account endpoints answer |
| `feature.flag.appDiagnostics` | off (migration inserts `false`) | `/api/app/diagnostics` accepts payloads (otherwise 503) |

## Tests

- #416 unit tests: `AnalyticsAttributionTest`, `AnalyticsQuestifyMetricsTest`, `PlatformMetricsControllerTest`, plus
  new cases in `ApiAnalyticsControllerTest`, `AnalyticsEventServiceImplTest` and `NpcFeatureFlagsTest`.
  Real-MySQL IT: `PlatformMetricsViewsMySqlIT`. It runs both migrations against the production baseline DDL and covers
  test-account exclusion (including retroactive marks), multi-seat orders, full-refund invalidation, free orders,
  mature-only cohorts with 7/28/56 numerators, real starts that require a receipt, and migration idempotency.
- #423 unit tests: `MetricKitEnvelopeParserTest`, `AppDiagnosticsServiceImplTest`, `ApiAppDiagnosticsControllerTest`,
  `DataRetentionDiagnosticsStepTest`, plus `NpcFeatureFlagsTest`. Real-MySQL IT: `AppDiagnosticReportMapperMySqlIT`.
  It covers hash idempotency, UTC wall clock round-trip, a 200 KB payload in MEDIUMTEXT, batched retention deletes and
  migration replay.
- Both ITs are registered by name in `ci/backend-test.sh`. Per AGENTS.md / CONTEXT.md, nothing was built or run
  locally; GitHub Actions CI is the only runner.

## CI status

Recorded when this report was last updated. The PR pages show the live status.

- **#416: green.** On c60fb0bb2 (master merged after #423) all 31 checks passed (3 skipped); earlier also on 8c9f2ca1b: backend tests (20k+ unit tests plus the named
  MySQL ITs, including `PlatformMetricsViewsMySqlIT`), Funds MySQL IT, fast gates including the architecture gate, the
  migration layout and safety gates, and the mini-program shards. No merge conflict; the PR is still a draft.
- **#423: merged on 2026-12-22.** History: green except the architecture gate until the owner landed the registration (#439/#443). On 1331e31fc the backend tests, Funds MySQL IT, migration
  layout/safety and mini static gates all passed. `Fast gates` fails only on `NEW_UNOWNED_BOUNDARY` for its four new
  classes. A PR cannot register those itself: the gate rejects any edit to `ci/architecture/owners.json`. The
  registration needs to land on master as a separately reviewed change. The proposal is in
  `docs/delivery/cloud-1218-be-platform/architecture-owners-proposal.{md,diff}`, and its local check (simulated CI) is:
  334 architecture tests OK, and the gate reports `PASS_WITH_REVIEW_ITEMS` with 0 findings once it is on master.
  "Mini program static checks" is a roll-up of the other jobs, so it stays red for the same reason.

Fixes made while getting CI green:
- #416 first added `PlatformMetricsService`/`PlatformMetricsMapper`, and the architecture gate blocked them as new
  unregistered boundaries plus a new `ums_member` writer. The reads now live in the existing `BizFunnelDailyMapper` /
  `AnalyticsEventServiceImpl`, next to `routeFunnel` and `repeatSignup_v1`. The flag write goes through the existing
  `UmsMemberMapper` owner. The pure pivot helpers moved to `service/support/QuestifyMetricsReport`.
- The admin error message switched to full-width punctuation (`PlayerMessagePunctuationTest`).
- #423: the real retention-task IT (`RoamLocationRetentionMySqlIT`) now covers `app_diagnostic_report`. The new table
  declares `COLLATE=utf8mb4_general_ci` (`test_questo_collation_alignment`).

## Guardrails check

- Region-neutral: no openid in any new field; `region` is ISO 3166-1; diagnostics times stored in UTC; API timestamps
  are ISO-8601 `Z`; no point/coordinate storage in this lane (so no `coord_system` column needed).
- No reward is attached to `entry_channel` (it is counting only, including share links). No collectibles, draws or
  teams in this lane. No location history is stored.

## Not done / proposals (need owner decision)

1. **Anonymous diagnostics upload.** The endpoint requires login, so crashes before the first login wait in the client
   buffer. Allowing anonymous upload would mean adding the path to the permit-all list, an auth change, and is left
   for the owner. The proposal is anonymous access with an IP limit of 10/h and the same 512 KB cap.
2. **XSS filter on `/api/*`.** `XssFilter` covers `/api/*`. For JSON bodies it strips HTML-like tags, which can mangle
   Swift generic symbols such as `Array<Int>` inside call stacks. The stored JSON is still valid, but some frames lose
   text. The proposal is to add `/api/app/diagnostics` to `xss.excludes`. That is a config change, so it is left for
   the owner; it is safe because the payload is never rendered as HTML.
3. **Day boundary for the US region.** Cohort and stat days use the database zone (Asia/Shanghai). For US reporting,
   either add per-region local-day views or move the views to UTC days. Decide before the US launch.
4. **Fraud exclusion.** The iOS `SecondRegistrationReport` has `exclusions.fraud`, but the backend has no fraud fact
   to exclude, so the server leaves it out (unknown). Define a fraud signal, for example from the
   verification-risk queue, before this can be reported.
5. **Second completion of the same topic.** Replays count as completions, and `second_same_topic` lets the dashboard
   split them out. Confirm whether the owner's definition should count only a different topic.
6. **Coordination with backend-crit.** This lane did not touch env separation, `coord_system`/POI, sensor trust or
   arrival fields. If backend-crit adds its own test-account or environment marker, `ums_member.test_account_type`
   should become the single source, or be fed from theirs.
7. **Client wiring.** The iOS lane should (a) send the batch-level attribution fields when `platformMetrics` is true,
   and (b) map MetricKit `MXDiagnosticPayload.jsonRepresentation()` into `payloads[]` when `appDiagnostics` is true,
   keeping a bounded local buffer for 503 and login-required responses.
