# Lane be-routes-v11 — report

2026-12-19 (run started 02:05 UTC). Backend `XXsocietyee/chengyin` master `9e7fa9e7`; iOS source `XXsocietyee/chein-app`
`origin/native/launch-1217`; input `docs/questify-2026/MISSING-ROUTES.md` (branch `feature/be-missing-routes-docs`); rules from
`AGENTS.md` / `CONTEXT.md`. No production access was used. Nothing was deployed or merged. No local Java build or test was run
(AGENTS.md: Java builds/tests run in CI / on the test VPS only); every Java result below comes from GitHub CI.

## 1. Scope

Rows with **Fix = BUILD and v1 = v1.1**: 35. No v1.1 row is tagged OWNER.

| | rows |
|---|---|
| BUILD + v1.1 | 35 |
| excluded by the brief: friend graph `/api/friend/*` | 29 |
| skipped after reading the iOS call sites (§4) | 2 |
| **built** | **4** |

None of the 35 falls in the other excluded families (`/api/im/*` governance, `/api/channels/*`, `/api/channel-platform/*`,
`/api/guilds/*`, `/api/city-game/*`, merchant authoring) except where noted in §4.

## 2. Built — one branch + draft PR per feature

Every feature: flag `feature.flag.<key>` in `sys_config` (default `false`, new migration
`chengyinhub-admin/sql/migration_20261219_<scope>.sql` + `ci/migration-dependencies.json` entry), exposed through
`POST /api/config/features` (`ApiConfigController.FLAG_KEYS`, pinned in `NpcFeatureFlagsTest`), contract in `docs/api/<feature>.md`
written from the Swift call sites/DTOs, session-only member id, owner/scope check in SQL, unit tests next to the existing ones.

| # | Row | Route(s) | Branch | PR | Flag | Reuse | Contract |
|---|---|---|---|---|---|---|---|
| 309 | `/api/support/tickets` | `POST /api/support/tickets/list`, `/detail` | `feature/routes-v11-support-tickets` | #438 | `supportTickets` | `cms_support_ticket` + existing SUP_TICKET classes; no new class | `docs/api/support-tickets.md` |
| 92 | `/api/compliance/usage-records` | `GET /api/compliance/usage-records`, `/usage-records/request` | `feature/routes-v11-usage-records` | #440 | `usageRecords` | `consent_record`, `agreement_doc`, existing consent/agreement classes; no new class | `docs/api/usage-records.md` |
| 87 | `/api/club/settings/notify-level` | `GET` + `POST /api/club/settings/notify-level` | `feature/routes-v11-club-notify-level` | #441 | `clubNotifyLevel` | club / club_member reads via `IClubService` / `IClubMemberService`; **new tables** `club_notify_default`, `club_notify_default_request` | `docs/api/club-notify-level.md` |
| 212 | `/api/map/public-layers` | `POST /api/map/public-layers` | `feature/routes-v11-map-public-layers` | #442 | `mapPublicLayers` | `mms_merchant` public columns via existing ApiMap classes; one new VO | `docs/api/map-public-layers.md` |

Notes per feature:

- **support-tickets** — read-only, own tickets only (`member_id = me AND member_id > 0`; anonymous and other members' tickets → 404).
  `contact` / `source_ip` never selected. The table has no reply/event tables, so detail returns the member's text as message 1 and a
  single CREATED timeline event; `version` is constant 1. Flag off → `409 CS_CAPABILITY_NOT_ENABLED` (the reason iOS treats as
  "capability withdrawn"). **iOS change needed:** `SupportTicketReadRoute.validNumber` accepts only `CS…`; the backend issues `CK…`.
- **usage-records** — own `app_launch` consent events; original text only when an `agreement_doc` row with the exact type+version is
  published and complete, else `MISSING / MISMATCH / UNPUBLISHED / INCOMPLETE`. Heads-up: config says `privacy_policy v2.1` /
  `user_service_agreement v2.2` but `agreement_doc` only seeds `v1.0-draft`, so production will show `MISMATCH` until matching
  documents are published.
- **club-notify-level** — read: owner or active member; write: owner only, version CAS, idempotent on `(member_id, request_id)` with a
  stored receipt (replay returns it; reused id with another payload → 409). Pre-write rejections carry `errorCode` +
  `outcome_known: true`; unexpected failure `outcome_known: false`. The level is stored only — there is no push sender yet.
- **map-public-layers** — `store` layer served from `mms_merchant` (approved, enabled, located; `update_time` as visibility version;
  `business_status` → open/closed; `navigate` only). `roam_poi` is returned `UNAVAILABLE / VISIBILITY_VERSION_ABSENT` because the table
  has no version column and the iOS adapter refuses defaulted versions; `activity / theme / story_node` are `UNAVAILABLE /
  SOURCE_NOT_SERVED` in this slice. Partial build of the row.

## 3. CI status

Final state at 02:55 UTC (GitHub CI, `ci.yml` + Funds MySQL IT). All four PRs are drafts with no merge conflict; "blocked" only
because they are drafts awaiting review.

| PR | Head | Result | Notes |
|---|---|---|---|
| #438 support-tickets | `eeeacdcd` | **green** (31 success, 3 skipped) | Backend tests (incl. `CmsSupportTicketReadTest`, `ApiSupportTicketReadControllerTest`, `NpcFeatureFlagsTest`), Fast gates incl. architecture, migration safety/layout, secret scan, mini, Funds IT |
| #440 usage-records | `016aaa1a` | **green** (31 / 3) | Backend tests incl. `ConsentUsageRecordReadTest`, `ApiComplianceUsageRecordsControllerTest` |
| #441 club-notify-level | `3f53fba4` | green **except the architecture owner step** | Backend tests (incl. `ClubNotifyDefaultServiceTest`, `ApiClubNotifyLevelControllerTest`), migration safety/layout, mini, Funds IT green. Fast gates red only on `NEW_UNOWNED_BOUNDARY` for the 3 new classes (reproduced with pinned verifier `bf2c50fa`; nothing else found), and "Mini program static checks" is red only because it rolls up `fast_gates`. Proposed `owners.json` entries are in the PR body and a PR comment. |
| #442 map-public-layers | `d3935a50` | **green** (31 / 3) | Backend tests incl. `ApiMapPublicLayersTest`, `ApiMapControllerSecurityContractTest` |

What failed during the run and how it was handled:

- **Migration safety gate** on #438 / #440 first heads: the PR bodies lacked a 「## 影响分类」 section with ③. Bodies were fixed;
  the gate reads the body from the push event, so it re-ran green on the next real commit (bad-input responses moved from 500 to 400 to
  match the other two features).
- **Funds MySQL IT** on #438 first head: Maven Central returned "absent" for the Spring Boot / Jackson BOMs (same commit graph passed on
  #440 minutes later). One re-run: green.
- **Mini impacted tests** shard 4 on #441 and shard 3 on #440: `actions/checkout` timed out reaching github.com (300 s), before any
  test ran. One re-run each: green.


### 3a. After the owner's master merge (04:30–05:15 UTC)

The owner merged master into all four branches after #439/#443 repinned the architecture verifier to `ab0c282e`. On the new
heads (#438 `8d2c606b`, #440 `942646e4`, #441 `1d6ac24b`, #442 `c72ea3db`) every test still passes, but **Backend tests** exits 2 on
"Check private Mapper compiled references" (`gate.py compiled-ports`, verdict `UNKNOWN`, 39 `OWNER_SOURCE_ROWS_MISSING`). The new
`owners.json` registers ~40 classes from other lanes (e.g. `ApiAppDiagnosticsController`, `CreatorTemplateService`) that do not exist
on master. **Master's own run is red the same way** (run 50443075209). Base issue: commented once on each PR; clears when those
lanes land or the verifier is repinned to owner rows that match master. #441 additionally still needs its own three classes
registered (`NEW_UNOWNED_BOUNDARY`; reproduced against `ab0c282e`, unchanged).


### 3b. 2026-12-22 (after master repinned the verifier to `9850b48b`)

Master's compiled-ports step is green again. The owner merged master plus #385 / #386 into #438 and marked it ready for review;
this lane merged master into #440 / #441 / #442 to pick up the fix (no conflicts).

| PR | Head | Result |
|---|---|---|
| #438 | `966b2572` | **merged by the owner 2026-12-22 18:52 UTC** (green, `clean`). Backend job was once cancelled at its 20-min `timeout-minutes` with every test passed (master runs 12–19 min); one re-run green. |
| #440 | `a7d9f99d` | **merged by the owner 2026-12-22 22:23 UTC** (green) |
| #441 | `8b92436c` | green except Fast gates architecture step: still `NEW_UNOWNED_BOUNDARY` for its 3 classes under `9850b48b` (re-verified); "Mini program static checks" only rolls that up. Needs root to register the owners proposed in the PR body. |
| #442 | `025758fb` | **green** (draft) |

## 4. Rows not built, and why

### Excluded by the brief — friend graph (29 rows, product decision)

`/api/friend/`, `/accept`, `/cancel`, `/channel-invite/batch`, `/channel-invite/command`, `/channel-invite/landing`,
`/channel-invite/mine`, `/channel-invite/notice`, `/channel-invite/picker`, `/channel-invite/receipt`, `/directory`,
`/directory/detail`, `/group/delete`, `/group/list`, `/group/save`, `/list`, `/metadata`, `/metadata/receipt`, `/metadata/settle`,
`/progress`, `/receipt`, `/reject`, `/relationship`, `/remark`, `/removal/receipt`, `/removal/settle`, `/remove`, `/request`,
`/requests`. The backend has a one-way follow graph (`/api/user/follow/*`, PR #386), not a mutual-friend graph. Decision needed:
map friends onto mutual follows, or build a friend table + request flow. Several rows (`channel-invite/*`) also depend on the
excluded channel platform.

### Skipped after reading the iOS call sites (2 rows)

| Row | Route | Reason |
|---|---|---|
| 147 | `/api/im/device/attempts` | `Core/NativePushAttemptRead.swift` reads a per-installation APNs delivery-attempt log (`source: original-im-push-attempts-v1`, `installation_id`, read proofs). The backend has no push sender, so there are no attempts to log; an always-empty endpoint would be hollow. It also sits in the `/api/im/*` family and touches device/installation identity (device trust). Build after the APNs sender exists and the owner approves the installation-id model. |
| 244 | `/api/merchant/shop/apply` | iOS already re-points it: `Core/Adapt2MerchantTopicRoutes.swift` `legacyReplacements["api/merchant/shop/apply"] = .merchantRegistration` → `POST /api/merchant/merchant_registration`, which exists (`ApiMerchantController`). Effectively REMAP; it is also merchant onboarding, in the excluded merchant-authoring area. No backend work. |

### Dependencies left out of the built features

- `GET /api/im/notification-requests/{id}` (receipt recovery used by the notify-level flow when a POST result is unknown) — channel
  platform `/api/im/*` family, excluded.
- Other map layers (`roam_poi` needs a maintained version column on `roam_poi`; `theme` / `story_node` need a server public-read
  capability decision).

## 5. Ask-first items (not coded)

- **Architecture owner registration** for the three new classes of #441 (`ApiClubNotifyLevelController`, `ClubNotifyDefaultService`,
  `ClubNotifyDefaultMapper`). Proposed `ci/architecture/owners.json` additions are in the PR body; trusted policy was not edited.
  #438 / #440 / #442 add no Controller/Service/Mapper class.
- **Who may change the club default** — implemented as owner-only (same rule as 开放设置). Opening it to club admins is a product call.
- **Production migrations** — four new migrations (three flag rows, one with two new tables) need the usual owner-approved
  migrate step before any deploy. All flags stay off until then.
- **iOS follow-ups** — accept `CK…` ticket numbers; flip the four rows' capability marks only after deploy + flag on.
