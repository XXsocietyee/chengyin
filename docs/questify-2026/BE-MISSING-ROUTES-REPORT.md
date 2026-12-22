# Lane be-missing-routes — report

2026-12-19 (run started 2026-12-18 20:26 UTC). Backend `XXsocietyee/chengyin` master `ce4fdaddd`; iOS source
`XXsocietyee/chein-app` `origin/native/launch-1217`; rules from `handoff/cloud-1218/BACKEND-COMMON.md`, `AGENTS.md`,
`CONTEXT.md`. No production access was used. Nothing was deployed or merged.

## 1. Inventory

`docs/questify-2026/MISSING-ROUTES.md` lists all 349 `.missing` rows of `Core/ChinaReviewedRouteCapability.swift`, plus
two iOS routes that have no row in that table but are called (`/api/device/push-token`, `/api/live-activity/token`).
Each row has the iOS call-site files, the feature, the closest existing backend route, a fix type and a v1 tag.

| v1 tag | rows | | Fix | rows |
|---|---|---|---|---|
| v1-blocker | 9 (+2 off-table) | | BUILD (backend must add) | 221 |
| v1.1 | 79 | | REMAP (iOS points at an existing route) | 70 |
| later | 259 | | STALE (route now on master; iOS mark is old) | 3 |
| drop | 2 | | PR (open backend PR covers it) | 6 |
| | | | OWNER (auth / money / device trust) | 49 |

Findings that change the picture:

- **None of the 349 breaks 1.0.0 today.** `admitsChinaProductionCall` refuses every `.missing` row before any grant, and
  only one literal (`/api/marketing/product`, a prefix artifact of the existing `GET /api/marketing/product/{id}`)
  appears in a CheinUI live provider. The real breakage is the two off-table token routes: the release app already
  sends `POST /api/live-activity/token` and gets 404s.
- **3 marks are stale**: `/api/club/admission/receipt`, `/api/club/roles/assign-receipt`, `/api/club/roles/revoke-receipt`
  exist on master now. The iOS table should flip them to live after the next production deploy.
- **Block list is already in flight**: `/api/native/blacklist/*` (5 rows) → draft PR #385; `/api/user/follow-list` → draft
  PR #386. This lane did not duplicate them. #385 is the App Review "block / unblock" path and should be finished first.
- `/api/ugc/block` and `/api/user/sms/send` are already handled by iOS `RePoint10Routes` (→ `/api/im/block`, `/api/sms/send`).
- The biggest BUILD families are product decisions, not gaps to fill blindly: the Discord-style channel platform
  (`/api/im/*` governance, `/api/channels/*`, `/api/channel-platform/*`, `/api/guilds/*`, ~100 rows), the CITY board game
  (`/api/city-game/*`, 26), merchant authoring (15), friends (`/api/friend/*`, 32 — backend has a follow graph, not a
  friend graph). All tagged `later` / `v1.1`.

## 2. Implemented (v1-blockers that did not exist)

| Endpoint | Branch | PR | Contract | Table | Flag |
|---|---|---|---|---|---|
| `POST /api/device/push-token` | `feature/device-push-token` | #414 (draft) | `feature/device-push-token` | `POST /api/device/push-token` | Head `cee5c037b` (master merged in): Backend tests green (full suite; `DevicePushTokenServiceTest`, `ApiDevicePushControllerTest`, `NpcFeatureFlagsTest`), migration safety/layout, secret scan, mini tests, Funds IT green. Fast gates red only on the architecture step (`NEW_UNOWNED_BOUNDARY`). |
| #417 (draft) | `feature/live-activity-token` | `POST /api/live-activity/token` | Head `61977b04b`: Backend tests green (incl. `LiveActivityTokenServiceTest` 6, `ApiLiveActivityControllerTest` 3, `NpcFeatureFlagsTest` 11), secret scan, migration layout, mini tests green. Fast gates red only on the architecture step. Migration safety: all five gates OK, but the job hit its 10-min limit twice (runner IO/network: a 23-s step took 5 min; same command runs in 41 s locally) — re-run used; see PR comment. |
| #429 (draft) | `feature/be-missing-routes-arch-owners` | Registers the 6 new classes as `BM_*` technical owners in `ci/architecture/owners.json` + pinned test | Architecture self-tests 334 OK; Fast gates red by design (`POLICY_CHANGE`: a candidate cannot edit trusted policy). |
| #420 (draft) | `feature/be-missing-routes-docs` | This report + `MISSING-ROUTES.md` | green |

**Blocker (needs root/owner):** the Fast-gates architecture verifier is pinned in `ci.yml` to a trusted SHA
(`bf2c50fa…`) and refuses unregistered new Controller/Service/Mapper classes. Same path as #249/#250 → `bf2c50fa2`:
root reviews and lands #429, then repins the verifier ref in `ci.yml` to that SHA. Verified locally: with #429's policy
merged into #414 / #417, `gate.check_source` (simulated PR context) returns `PASS_WITH_REVIEW_ITEMS`, 0 findings.
This lane did not edit `ci.yml`.

Fixes made during CI: fake APNs tokens in tests/docs tripped gitleaks `generic-api-key` (replaced with non-secret-looking
values; branch history rewritten so the literal never appears); new migrations needed entries in
`ci/migration-dependencies.json`; `PlayerMessagePunctuationTest` requires full-width punctuation in player-facing messages.

## 6. Update 2026-12-19

- Root landed the registration as #439 (closing #429) and repinned the verifier in #443. After merging master into #414 / #417, **Fast gates, migration safety, migration layout and secret scan are green on both**. The local source gate also reports 0 findings.
- **Backend tests are red on master too** (`8026a0c96`). All unit tests (≈20,176) and ITs (481) pass. The post-build compiled-ports check then returns `UNKNOWN` (exit 2), because #439 registered classes from several 12-18 lanes (`BP_*`, `BC_*`, `PL_*`, `CT_*`, `BM_*`) and most of those classes are not on master yet. Nothing on #414 / #417 can fix this. Root needs to either land the lane PRs first, or let compiled-ports skip registered types that aren't on master yet.
