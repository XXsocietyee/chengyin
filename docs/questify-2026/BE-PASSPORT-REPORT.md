# be-passport lane report: passport 2.0 (bet ①) and recaps (bet ④)

Cloud lane 12-18. The briefs are on chein-app `cloud/1218-briefs`: `handoff/cloud-1218/BACKEND-COMMON.md` and
`BACKEND-LANES.md`. The prototype is chein-app `proto/bets-passport-recaps` (`proto/pages/bets-passport/*`, together
with `handoff/BET-PASSPORT-RECAPS-REPORT.md`).

**Outcome:** two feature PRs and one registration PR are open as drafts.
- Both feature PRs sit behind flags that default to off.
- Their migrations are idempotent and include rollback notes.
- No database was touched, and nothing was deployed.
- The Java build and tests ran only on GitHub CI, as `CONTEXT.md` requires.

| PR | Branch | What |
|---|---|---|
| [#424](https://github.com/XXsocietyee/chengyin/pull/424) | `feature/passport-seasonal-sets` | Passport 2.0: seasonal sets, stamp earning, hidden stamps, merchant colour version, numbered set rewards |
| [#430](https://github.com/XXsocietyee/chengyin/pull/430) | `feature/recap-stories` | Recaps: game recap, weekly crew diary, year review, footprint consent and delete |
| [#431](https://github.com/XXsocietyee/chengyin/pull/431) | `feature/passport-recap-arch-owners` | Registers the 7 new boundary types in `ci/architecture/owners.json` (needs root, see CI) |

## Contracts

The iOS lanes wire to these two documents:
- `docs/api/passport.md` lists every endpoint with its method, path, auth, JSON examples, `errorCode`s, idempotency
  rule and prototype state. It also covers the data model, the hidden-stamp rule format and ops seeding.
- `docs/api/recap.md` covers the payload shapes for GAME, WEEK and YEAR, every endpoint and error code, the privacy
  rules and the job.

## Endpoints

Passport (`feature.flag.passportSets`):

| Method | Path | Page / state |
|---|---|---|
| GET | `/api/passport/sets?cityCode=` | `passport-sets` |
| GET | `/api/passport/sets/{setId}` | `stamp-set` (all states and sheets) |
| POST | `/api/passport/stamps/earn` | `stamp-earn` (normal/earned/far/already/bad-code/loc-denied) |
| GET | `/api/passport/stations/{stationId}/merchant-code` | `stamp-set` `sheet-base` (到店核销) |
| GET | `/api/passport/sets/{setId}/rewards` | `set-reward` |
| POST | `/api/passport/sets/{setId}/rewards/claim` | `set-reward` claim alert, `claim-gold` |
| GET | `/api/passport/claims/mine` | `set-reward` claimed / picked-up |
| POST | `/api/passport/claims/{id}/shop` · `/forfeit` · `/gift` | 换一家店领取 · 放弃领取 · 转赠给好友 |
| POST | `/api/passport/merchant/colour-unlock` | merchant scans the member's code |
| POST | `/api/passport/merchant/pickup/lookup` · `/pickup/redeem` | merchant pickup verification |

Recaps (`feature.flag.recapStories`):

| Method | Path | Page / state |
|---|---|---|
| GET | `/api/recap/games/{routeSessionId}`, `/api/recap/games` | `game-recap` (6 story pages) |
| GET | `/api/recap/week?week=` | own week |
| PUT | `/api/recap/week/photos` | choose diary photos |
| GET | `/api/recap/crew?groupType=CLUB\|TEAM&groupId=&week=` | `crew-diary` (club, friends, empty, not-sharing) |
| GET/POST | `/api/recap/footprint-consent` | `bp-consent` toggle |
| POST | `/api/recap/location-history/delete` | `bp-consent` 删除我的位置记录 |
| GET | `/api/recap/year?year=` | `year-review` (all 9 pages, few, not-ready) |

## Tables

### Existing tables reused

| Table | Used for |
|---|---|
| `member_badge` | Set completion badge (`passport:<setCode>[:gold]`). Written with `INSERT IGNORE`; no other code writes this table yet |
| `business_audit_event` | Merchant colour unlock and reward pickup |
| `mms_merchant`, `merchant_operator` | Merchant auth through `IMerchantAccessService` with `merchant:verify` |
| `ums_member_follow` | Gift recipient must be a mutual follower |
| `consent_record` | Footprint-sharing consent, scene `recap_footprint_share` |
| `club_member`, `play_team_member` | Crew diary groups |
| `topic_route_session`/`_action`, `cms_topic(_node)`, `roam_session`, `roam_fog_tile`, `roam_poi_found`, `roam_stamp` | Recap sources, read-only |

### New tables

Each new table has the justification the brief asks for:

- **`passport_set`, `passport_set_station`, `passport_stamp`**: Seasonal sets, stations and earned stamps.
  - `roam_stamp` was the candidate to extend, but it holds user-generated photo stamps: `pic_url NOT NULL`, they go
    through machine review, and "投一张换一张" can exchange them away.
  - Station stamps have no image and must never be tradable. Putting them in `roam_stamp` would need a `kind`
    filter on the album, exchange and review read paths. Missing one filter would hand a station stamp to a
    stranger.
  - `passport_stamp` stores the judged distance and accuracy, never the member's coordinates. A unique key allows
    one stamp per member, per station, per variant.
- **`passport_set_reward`, `passport_reward_claim`**: Numbered physical rewards.
  - No existing table holds an atomic per-set counter, a reusable number pool, a pickup code, a hold deadline and a
    gift trail.
  - Generated columns with unique keys (`active_no`, `active_pickup_code`) make it impossible for two live claims to
    share a number or a code.
  - The older pattern of storing claims in `business_audit_event` (as the Xmas card does) can't express a numbered,
    limited and reusable stock.
- **`recap_snapshot`**: Year and week recaps aggregate across 6 sources.
  - Computing that on every open is too expensive, and the story/share flow needs stable numbers.
  - `MonthlyRecapService` is a different shape: live, paged detail lists.
- **`recap_member_setting`**: A one-row-per-member watermark for "delete my location records". The recompute job has
  to honour it. `consent_record` stores consent events, not a data-purge watermark.

## Flags and jobs

| Key | Default | Read by |
|---|---|---|
| `feature.flag.passportSets` | `false` (row inserted by the migration) | `PassportFeatureGate`. Exposed as `passportSets` in `/api/config/features` |
| `feature.flag.recapStories` | `false` (row inserted by the migration) | `RecapFeatureGate`. Exposed as `recapStories` |
| `sys_job` `passportRewardExpiryTask.run()` | paused, hourly :07 | Releases rewards held past 14 days |
| `sys_job` `recapSnapshotTask.run()` | paused, hourly :17 | Computes game, last-week and (from 28 Dec) year snapshots. Does nothing while the flag is off |
| `recap.time-zone` (application property) | `Asia/Shanghai` | Week and year cut. A US deployment sets `America/New_York` |

## Guardrails, and where they are enforced

- **Base stamps are free.**
  - The server checks arrival: 50 m by default, and accuracy worse than 80 m is not judged. This is the same
    baseline as `ArriveLocationGuardPolicy`.
  - GCJ-02 and BD-09 are converted once at the boundary.
  - The station plate code is compared as a SHA-256 hash.
  - A set completes on base stamps only. The merchant colour version never counts.
  - The reward tier depends only on the hidden stamp.
- **No reward for sharing.** Share endpoints return metadata only. A test asserts that the share block has no
  reward or points field.
- **Collectibles cannot be traded.**
  - One claim per member per set, ever.
  - A claim can be gifted once, only to a mutual follower, and gets a new pickup code.
  - There is no transfer endpoint beyond that.
- **No paid random draws.** Nothing in either feature charges money, and nothing is random. The persona rules are
  deterministic and return their evidence.
- **Teams ≤ 5.** The crew diary reads `play_team` (`max_members` defaults to 4). It creates no teams.
- **Location history has its own consent and delete.**
  - Footprint sharing is opt-in (`consent_record`), and the diary shows only members whose current consent is
    AGREE.
  - Delete clears every recap trace and sets a watermark, so later recomputation never regenerates old footprints.
  - Recaps never store GPS points. The route is the list of stations.
- **Region-neutral.**
  - No openid is used, and there are no WeChat-only fields.
  - Times are UTC with an explicit zone.
  - Station points are WGS-84, with a `coord_system` column.
  - Sets carry `region_code`.

## Tests

The tests are JUnit (Mockito) unit tests, MyBatis XML parse tests, and real MySQL 8 ITs registered in
`ci/backend-test.sh` `MYBATIS_ITS`:

| Test | What it covers |
|---|---|
| `PassportServiceTest` | Feature off; fence, accuracy, coordinate system and plate checks; GCJ-02 conversion; replay, race and idempotency-key reuse; completion badge; hidden stamp window and fail-closed rule; masked hidden stamp; colour version merchant scope, expiry, forgery and idempotency |
| `PassportRewardServiceTest` | Eligibility; numbering; reuse of returned numbers; sold out; pickup-code collision retry; claim window; holder scope; gift rules; merchant pickup; expiry batching |
| `HiddenRevealRuleTest`, `PassportCodesTest`, `PassportMapperXmlTest` | Rule parsing, code signing and the passport mapper XML |
| `PassportMySqlIT` | Migration runs twice; unique keys; atomic numbering, sold out and reuse; generated-column release; expiry job; pickup CAS; badge `INSERT IGNORE`; mutual follow |
| `RecapCalculatorTest` | ISO weeks per zone (including 53-week years and New York); GMT+8 wall-clock conversion; station distance; active days; persona; share block |
| `RecapServiceTest` | Ownership; on-demand compute without coordinates; delete watermark and revoke; week readiness; photo choice; crew consent and membership; consent idempotency; year ready date; job isolation |
| `RecapMapperXmlTest` | Recap mapper XML: no raw coordinate columns read, writes only to `recap_*` |
| `RecapMySqlIT` | Migration runs twice; upsert keeps the photo choice; purge clears only traces; job candidates; station ordering and owner scope; group membership |
| `NpcFeatureFlagsTest` | Both new keys, both default false |

These gates were run locally and all passed: `ci/migration-layout-check.sh`, `ci/migration-safety-check.sh`,
`ci/test_ci_cost_contract.py`, `roam-redline-gate.js`, `api-existence-gate.js`, `silent-error-gate.js`,
`forbidden_hosts_gate.py`, `python3 -m unittest discover -s ci/architecture`, plus `gate.py source` with a simulated
pull_request context against each PR merged with #431.

## CI status

Status at the end of the run (2026-12-18, around 23:10 UTC):

| Check | #424 passport | #430 recaps |
|---|---|---|
| Backend tests (Java compile, all unit tests, `MYBATIS_ITS`) | ✅ (`PassportMySqlIT` 7/7 on MySQL 8) | ✅ (`RecapMySqlIT` 4/4) |
| Funds MySQL IT | ✅ (the first attempt hit a Maven Central 429; the rerun passed) | ✅ |
| Migration layout / safety | ✅ / ✅ | ✅ / rerun pending (the first attempt was cancelled by the runner) |
| Mini program static gates | ✅ | ✅ |
| Detect changed areas, gitleaks | ✅ | ✅ |
| Fast gates (architecture step) | ❌ `NEW_UNOWNED_BOUNDARY`, only fixable by root via #431 | ❌ same |

Issues fixed along the way:
- **H11 retired term.** The field `unlockedAt` is now `colourEarnedAt`.
- **Missing table collation.** New tables now declare `COLLATE=utf8mb4_general_ci`, which
  `test_questo_collation_alignment` requires.
- **Comment parsed as code.** A `/**` inside a `//` comment in `ApiConfigController` made the U1 static gate treat
  the rest of the file as a block comment, so it lost the `/api/config/features` mapping.
- **Mockito default return.** Mockito returns an empty `Map`, not `null`. The crew-diary membership check now treats
  both as "not a member".

**Architecture gate.**
- The "Fast gates" architecture step reports `NEW_UNOWNED_BOUNDARY` for every new public Service, Controller or
  Mapper.
- Candidate branches can't edit the policy themselves, so the registration is in #431, following the precedent of
  #429.
- Until root reviews #431, merges it and repins the verifier ref in `ci.yml`, that one step stays red on #424 and
  #430.
- With #431 applied, the gate returns `PASS_WITH_REVIEW_ITEMS` with no findings (checked locally with a simulated
  pull_request context).

## Ask-first proposals (not done)

1. **Admin console for sets.**
   - Ops currently seed sets by SQL, with the recipe in `docs/api/passport.md`.
   - A RuoYi admin page needs new permission strings (`business:passport:*`), a `sys_menu` row and a Vue page.
     That is an RBAC change, so it needs approval first.
2. **"Delete all my location history" across domains.**
   - The recap delete covers only data the recap feature owns.
   - The prototype's wording ("会删除你所有的行走轨迹和足迹记录") suggests also clearing `roam_fog_tile`,
     `member_visited_poi`, `track_draft` and roam session distances. That would reset the fog map and other
     features.
   - It is a cross-module, irreversible change and needs the owner's decision.
3. **Root repin of the architecture verifier** for #431. This is a CI config change.
4. **Merge order.**
   - #424 and #430 touch adjacent lines in `ApiConfigController.FLAG_KEYS`, `NpcFeatureFlagsTest`,
     `ci/backend-test.sh` and `ci/migration-dependencies.json`. So do the other lanes' PRs.
   - Whichever merges later needs a trivial rebase.

## Open questions for the owner

These follow the prototype report's numbering where one applies.

1. **US city content (Q1).** The schema is ready (`region_code`, IANA `time_zone`, WGS-84). Should we seed a US set,
   such as a New York winter set?
2. **Footprint sharing default (Q2).** It is implemented as opt-in (off). Please confirm.
3. **Merchant colour version (Q3).**
   - Unlock currently happens when shop staff (`merchant:verify`) scan the member's 10-minute code after any
     purchase. That scan is the verification.
   - There is one colour version per merchant per station per member.
   - Is a minimum purchase amount needed? If so, it would have to come from an order or verification fact, which
     we don't currently link.
4. **Physical rewards (Q4).**
   - Stock is per tier (`WHITE` / `GOLD`), the hold is 14 days, and pickup shops are listed per reward.
   - Gifting is allowed only while `HELD`, once, to a mutual follower.
   - Do we need per-shop stock, which the prototype shows as "剩 41 份"? It isn't modelled yet.
5. **Hidden stamp trigger (Q5).** Only local time windows and date ranges are supported. Weather ("下雪的夜里") is
   rejected on purpose, because the server can't verify it.
6. **Persona labels and the year-review date (Q6).**
   - The codes are provisional: `NIGHT_WALKER`, `EARLY_BIRD`, `STATION_HOPPER`, `LONG_HAULER`, `STAMP_COLLECTOR`,
     `EXPLORER`. The client maps codes to copy.
   - The year review opens on 28 December, local time.
7. **Recap route coordinates.** Recaps give station ids and names in order, and the client draws them using the
   topic's own node coordinates. If iOS wants a server-side simplified polyline instead, note that `cms_topic_node`
   doesn't declare its coordinate system.
8. **Passport stamps in recaps.** Recaps count `passport_stamp` only while `feature.flag.passportSets` is on. Because
   of that, the two PRs can merge in either order.
