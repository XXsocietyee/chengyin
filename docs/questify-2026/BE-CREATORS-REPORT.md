# be-creators lane report (bet ⑤: mini-templates, walk-to-record, fork with credit, creator stats)

Date: 2026-12-19 (cloud lane, brief `handoff/cloud-1218/BACKEND-LANES.md` on chein-app `cloud/1218-briefs`).
Prototype read: chein-app `proto/bets-clubs-creators` → `proto/pages/zz-bets-clubs/{mini-template,walk-record,creator}.js`
and `handoff/BET-CLUBS-CREATORS-REPORT.md`.

## Pull requests

| PR | Branch | Scope | CI |
|---|---|---|---|
| #421 (draft) | `feature/mini-template-builder` | contract, migration, flag, mini-template builder via the existing publish chain, walk-to-record | see "CI status" |
| #427 (draft, stacked on #421) | `feature/mini-template-fork-stats` | fork to my city, credit chain / running-in-N-cities, creator stats and template lists | see "CI status" |

Nothing was deployed and no production resource was touched. Push ≠ deploy.

## Contract

`docs/api/mini-template.md` — every endpoint with method, path, auth, request/response JSON, error codes,
idempotency and the prototype page/state it serves.

## Endpoints (all `POST`, JSON, behind `feature.flag.miniTemplate`)

| Path | Auth | Prototype |
|---|---|---|
| `/api/creator/mini-template/validate` | login | `mini-template` stops/tasks/info/preview |
| `/api/creator/mini-template/submit` | login, `requestId` | preview → submitted / rejected / from-walk / from-fork |
| `/api/creator/mini-template/allow-forks` | owner | info toggle, `template-fork?state=no-fork` |
| `/api/creator/walk/consent`, `/walk/consent-status` | login | `walk-record` consent sheet / `no-consent` |
| `/api/creator/walk/save` | login + walk consent, optional `requestId` | `walk-record` recording / paused / finished |
| `/api/creator/walk/list`, `/walk/detail`, `/walk/delete`, `/walk/to-mini` | owner | finished, delete alert, "make a mini template" |
| `/api/creator/fork` | login, `requestId` | `template-fork` city picker → forked |
| `/api/creator/fork/credits` | anonymous (published only) | "based on @author", "running in N cities" |
| `/api/creator/stats` | anonymous (public counts) | `creator-page` stat strip, `new` |
| `/api/creator/templates` | login | `creator-page` tabs My templates / Forked from me |

`/api/config/features` now also returns `miniTemplate` (default `false`).

## How the existing chain is reused (no parallel publisher)

- **Mini template** = compact payload compiled by `business/creator/MiniTemplateCompiler` into exactly the two
  existing requests: one node 玩法 draft per stop through `ApiTemplateController.draft` (validation method 1 text /
  3 options / 2 photo / 4 scan; same content-safety gate) and one story-flow chapter through
  `ApiTopicController.createTopicV2` / `updateTopicV2` (quota, cover rule, content safety, review state, publication
  and the `cms_topic_content_revision` row are all decided there). A unit test feeds the compiled chapter to the
  existing `ChapterFlowCompiler`. The whole submit runs in one transaction
  (`CreatorTemplateService.inWriteTransaction`), so a failed stop or topic leaves nothing behind. Idempotency is the
  unique key `creator_template_lineage(member_id, request_id)` (same id → replay). The shared author write-receipt
  service was tried first, but the trusted compiled-reference verifier allows only listed callers
  (`EXACT_STORAGE_PORT_CONSUMER`), so it is not used.
- **Fork** = existing adoption copy `copyCmsTopic` (copyType 2) pinned to the source's current published revision
  (`sourceContentRevisionId`), `NEW_CITY` binding intent for another city; rebinding stops uses the existing
  `/api/template/topic-template/binding`. Author cover/gallery are cleared; ticket types, collaborators, merchant
  supply and income are never copied (copyType 2 excludes them).
- **Walk-to-record** reuses `track_draft` and `consent_record` (separate scene `walk_record_location`).

## Tables and migration

`chengyinhub-admin/sql/migration_20261219_mini_template.sql` (idempotent, rollback note in the header; ledger entry
`20261219_mini_template` → `m8_track_draft`):

- **New table `creator_template_lineage`** (one row per mini-template topic: origin, allow_fork, difficulty,
  forked_from_topic_id, forked_from_revision_id, root_topic_id, depth, track_draft_id). Justification: lineage and the
  allow-forks switch are 1:1 side facts that must be indexed by `root_topic_id` / `forked_from_topic_id` to count
  "running in N cities" and forks. `cms_topic` has 100+ columns and a hand-copied field list in the copy chain, and the
  revision migration explicitly kept `cms_topic` free of new columns; `content_contract_json` already records the
  source revision but as JSON that cannot be indexed. No content is duplicated into this table.
- `track_draft` + nullable `coord_system`, `source` (`WALK` rows are walk-to-record; old M8 rows stay NULL).
- `sys_config` row `feature.flag.miniTemplate = false`.

Deploy order: migration first, then the jar (the new `TrackDraftMapper` reads the two new columns).

## Feature flag

`feature.flag.miniTemplate` (default off). When off every new endpoint returns `404 功能未开放` with no side effects
(tested). Old `/api/track/*` behaviour is unchanged except for WALK rows (below).

## Guardrails

- No reward for sharing or forking anywhere; forks earn nothing.
- Location history: separate consent scene; `REVOKE` purges all walk geometry in the same transaction; delete wipes
  polyline and stops; raw high-frequency points are never stored (server-side Douglas–Peucker, ≤ 500 points,
  WGS-84 + `coord_system`). The old `/api/track/draft` and `/to-topic` refuse WALK rows; `/api/track/delete` purges them.
- Region-neutral: no openid requirement in new APIs (the existing chain falls back to manual media review without
  one); times returned as ISO-8601 UTC; coordinates accepted as WGS84/GCJ02/BD09 and converted once.
- Write endpoints are owner-scoped (`WHERE member_id` in every new UPDATE; lineage edits require ownership);
  idempotency through `requestId` + the lineage unique key `(member_id, request_id)` and the lineage primary key.

## Tests (run only in CI, per repo rules)

`MiniTemplateCompilerTest`, `MiniTemplateChapterFlowTest` (existing `ChapterFlowCompiler` accepts the output),
`WalkTrackSimplifierTest`, `CreatorTemplateServiceTest`, `ApiCreatorMiniTemplateTest`,
`ApiTrackControllerWalkRowGuardTest`, `CreatorForkAndStatsTest`, `ApiCreatorForkStatsTest`; updated
`NpcFeatureFlagsTest` (feature key set) and `anonymous-endpoints-reviewed.txt` (two reviewed anonymous reads).

Local checks that are allowed here (Python only): `ci/migration-layout-check.sh` and `ci/migration-safety-check.sh`
pass; the trusted architecture verifier (`bf2c50fa`) run with a simulated push event returns
`PASS_WITH_REVIEW_ITEMS` with no blockers for both branches.

## CI status (2026-12-18)

- #421 at `20e94589`: every required check is green (backend tests, migration layout/safety, fast gates incl. the
  trusted architecture gate, mini static, funds IT, secret scan).
- #427 at `ab850de7` (code identical to this report's commit apart from this file): all checks green.
- New test classes confirmed in the backend logs, all 0 failures: MiniTemplateChapterFlowTest (1),
  MiniTemplateCompilerTest (8), WalkTrackSimplifierTest (4), CreatorTemplateServiceTest (7), ApiCreatorMiniTemplateTest (6),
  ApiTrackControllerWalkRowGuardTest (3), CreatorForkAndStatsTest (6), ApiCreatorForkStatsTest (3); updated
  NpcFeatureFlagsTest (11) and AnonymousEndpointReviewTest (3) pass.
- Fixed along the way: explicit `COLLATE` on the new table (collation gate); dropped the use of
  `AuthorWriteReceiptService` (trusted compiled-reference verifier `EXACT_STORAGE_PORT_CONSUMER`); merged `master`
  after it moved mid-run (architecture gate needs the event base to equal the synthetic merge parent).
- Both PRs remain **drafts**; merging needs the owner. Merge order: #421 first, then #427.

## Open questions / proposals for root and the owner

1. **Boundary registration.** New Spring types live in a domain package `business/creator/` (same pattern as
   `business/platformpass/`), outside the four boundary-ratchet scope roots. Root should register
   `CreatorTemplateService` and `CreatorTemplateLineageMapper` in the next trusted verifier revision.
2. **Controller-to-controller call.** `ApiCreatorCenterController` injects `ApiTemplateController` and
   `ApiTopicController` so mini templates go through byte-for-byte the same publish path. Moving topic creation out of
   the 3,500-line controller into a service would be a cross-module refactor and needs approval.
3. **City codes outside China.** The existing contract only accepts 6-digit adcodes (`TopicLocationContract.cityCode`).
   US cities need a decided code scheme before US forks can name a city.
4. **Club leaders.** Mini templates use product type 1 (city orienteering, node based). The existing gate makes club
   leaders bind a club for that type; decide whether mini templates should be exempt.
5. **Plays/completions source.** Stats use `topic_route_session` (one row per member per topic run; `status=1` =
   finished). If another run table should count, say which.
6. **Fork photos at node level.** The builder never attaches author photos to stops, so forks of mini templates carry
   none; forks of other topics are not offered by this endpoint.
7. **Consent race.** A walk save racing a concurrent revoke could commit after the purge. The roam lane solves this
   with a member row lock (`RoamMapper.lockClaimOwner`); adopting it here touches roam code, so it is a proposal.
