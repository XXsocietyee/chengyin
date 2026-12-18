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
| `POST /api/device/push-token` | `feature/device-push-token` | #414 (draft) | `docs/api/device-push-token.md` | `app_device_push_token` | `feature.flag.devicePushToken` → `devicePushToken` |
| `POST /api/live-activity/token` | `feature/live-activity-token` | #417 (draft) | `docs/api/live-activity-token.md` | `app_live_activity_token` | `feature.flag.liveActivityToken` → `liveActivityToken` |

Both: thin controller in `controller/api/`, service in `business/service/push/`, MyBatis XML, member only from the
session (extra keys such as `memberId` are rejected), idempotent by unique key, write-then-readback, per-member cap,
flag default off and listed in `/api/config/features` (`NpcFeatureFlagsTest` key-set updated), UTC timestamps, no reward
or side effect. Migrations `migration_20261219_device_push_token.sql` / `migration_20261219_live_activity_token.sql`
are idempotent (`IF NOT EXISTS`, `WHERE NOT EXISTS`) with rollback in the header; both pass `ci/migration_gates.py sql`.
PR bodies declare ③ under 影响分类. The two PRs each add one line to `FLAG_KEYS` and the test; the second to merge
resolves a two-line conflict.

New-table justification: there is no device or push-token storage anywhere in the repo (no `apns`, `push_token`,
`device_token`). Device tokens are unique per `(token, environment, bundle)` and move to whichever account signs in;
Live Activity tokens are unique per `(member, scope, attributesType, planKey, activityId)` and are replaced/ended. The
keys and lifecycles differ, so they are two tables rather than columns on member or IM tables.

CI status: see the PR pages (updated in §5 below).

## 3. Not implemented — owner approval needed

From the `OWNER` rows of the inventory (49 rows):

- **Auth / JWT**: `/api/us/auth/apple/challenges|exchange`, `/api/us/auth/session` (US Sign in with Apple session).
- **Device trust**: `/api/native/device/enrollment-challenge|enroll|status|revoke` (App Attest). Not wired in the app
  (`NativeEnrollmentService` is only built in tests). Needs an attestation verifier (CBOR + Apple App Attest root CA) —
  either hand-written security code or a new Maven dependency; both need approval.
- **Payments / payouts / settlement**: `/api/pay/create`, `/api/asset/withdraw`, `/api/club/settlements*`,
  `/api/club-compensation/quality/evidence`, `/api/mod-commerce|mod-installation|mod-settlement|mod-upgrade|mod-owned-report/*`,
  `/api/workshop/purchased/professional-*`, `/api/free-explore/bundle/transfer`.
- **Rewards with fulfilment**: `/api/reward-pledge/*` (17), `/api/rewards/noncash/*` (7).

## 4. Proposals / open questions

1. **APNs sender**: storing tokens is done; sending needs an APNs provider key (`.p8`) on the server and a decision on
   where it lives. `/api/im/device/attempts` depends on that.
2. **Sign-out**: iOS has no unregister call. Proposed `POST /api/device/push-token/revoke` (same body). Until then the
   next account's registration moves the token.
3. **Deregistration retention**: rows of deregistered members should be deleted by the existing deregistration job —
   owner to confirm the hook.
4. **Live Activity push-to-start on two devices**: the contract key has no device, so the last device wins. Add the token
   to the key if both should ring.
5. **iOS follow-ups** (chein-app, not this repo): add `/api/device/push-token` and `/api/live-activity/token` to the reviewed
   route table once #414/#417 deploy and the flags are on; flip the 3 STALE marks; drop the bare `/api/marketing/product`
   row; apply the REMAP list in `MISSING-ROUTES.md`.
6. **Friends**: decide whether "friends" = mutual follows (then most `/api/friend/*` reads remap to follow-list #386) or a
   separate friend graph.

## 5. PRs and CI

| PR | Branch | What | CI on current head |
|---|---|---|---|
| #414 (draft) | `feature/device-push-token` | `POST /api/device/push-token` | Secret scan, migration gates, Funds IT green. Backend suite: 20,175 tests, the only failure was this lane's own negative test, fixed in `6e7e27e6f` (re-run pending at report time). Fast gates red only on the architecture step (`NEW_UNOWNED_BOUNDARY`). |
| #417 (draft) | `feature/live-activity-token` | `POST /api/live-activity/token` | Backend tests green (incl. `LiveActivityTokenServiceTest` 6, `ApiLiveActivityControllerTest` 3, `NpcFeatureFlagsTest` 11), mini tests green after one re-run of a runner checkout timeout, secret scan / migration gates green. Fast gates red only on the architecture step. |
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
