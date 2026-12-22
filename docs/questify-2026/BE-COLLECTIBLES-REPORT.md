# be-collectibles — lane report (bet ② merchant scan-to-collectible)

Lane brief: chein-app `cloud/1218-briefs:handoff/cloud-1218/BACKEND-{COMMON,LANES}.md` (be-collectibles).
Prototype: chein-app `proto/bets-scan-collectible` (`proto/pages/scan-collectible/*`, `handoff/BET-SCAN-COLLECTIBLE-REPORT.md`).
Native AR decisions: chein-app `cursor/ar-creator` (`handoff/CURSOR-AR-CREATOR-REPORT.md`).
Nothing was deployed and no production system was touched. Push ≠ deploy.

## PRs

| PR | Branch | What | CI |
| --- | --- | --- | --- |
| [#412](https://github.com/XXsocietyee/chengyin/pull/412) (draft) | `feature/collectible-usdz-upload` | USDZ accepted by the upload channel, media registry and the station-reveal validator | see "CI status" |
| [#425](https://github.com/XXsocietyee/chengyin/pull/425) (draft) | `feature/collectible-items` | Tables, services, controllers, flag, contract, tests, this report | see "CI status" |

Merge order: #412 then #425 (#425 works with GLB without #412). DB: apply the migration before deploying the jar,
then turn the flag on.

## Station-reveal: does it accept USDZ? (asked in the brief)

**Not on master.** USDZ was rejected in four places: `AppUploadService.OSS_EXTENSIONS`, `MimeTypeUtils` (no content
type / header rule), the `upload/<hex>.(…|glb|…)` regexes in `AppMediaAssetService.stage` and
`AppMediaReferenceGuard`, and `AdvancedGameConfigValidator` ("3D 模型只支持 .glb" for `advanced.scan.modelUrl`).
`advanced.scan.arMode` itself is format-neutral, and `AdvancedGameRuntimeServiceImpl` passes `modelUrl` through
unchanged, so nothing else needed to move.

Smallest change, done in #412:
- `MimeTypeUtils`: `usdz` with `model/vnd.usdz+zip`, `model/usd`, `application/zip`, `application/octet-stream`; the
  header must be a **stored** (uncompressed) zip whose first entry is `.usdc/.usda/.usd` (no `..`, no absolute path).
- `usdz` added to `OSS_EXTENSIONS` (still login-only, staged `HOLD`, manual media review — no fake machine pass).
- `.usdz` objects register as `MODEL3D` and resolve through the same review + signing path.
- `scan.modelUrl` accepts `.usdz` or `.glb` (path only; a `.usdz` in the query string doesn't count).
- The mini-program keeps sending `.glb` only (owner: AR is app-first); xcx untouched.

Not done (proposals below): `.reality`, `markerWidthCm` / `modelSizeCm` pass-through, raising the upload size limit.

## Endpoints (contract: `docs/api/collectibles.md`)

Merchant (`merchant:basic:read` for reads, `merchant:profile:write` for writes; shop resolved server-side):

| Method | Path | Prototype |
| --- | --- | --- |
| POST | `/api/merchant/collectible/list` | `sc-merchant-home` (none / review / rejected / live / paused), `scm-stats` |
| POST | `/api/merchant/collectible/stats` | `scm-stats` |
| POST | `/api/merchant/collectible/create` | `sc-make?state=details` (idempotent `requestId`) |
| POST | `/api/merchant/collectible/update` | `sc-make?state=rejected` |
| POST | `/api/merchant/collectible/submit` | `sc-make?state=preview` → `submitted` |
| POST | `/api/merchant/collectible/pause` · `/resume` · `/retire` | 暂停展示 / 下架这个收藏品？ |
| POST | `/api/merchant/collectible/hidden-switch` | 什么时候出现 → 店里有活动时 / 下雨天 |
| POST | `/api/merchant/collectible/shop-code/regenerate` | counter code |

Player (login required, no anonymous endpoints):

| Method | Path | Prototype |
| --- | --- | --- |
| GET | `/api/collectible/shop/{merchantId}` | `sc-find` (coaching / placed / hidden / already / ended) |
| POST | `/api/collectible/collect` | `sc-find` 收下 → consent → `collected`; `not-here` |
| GET | `/api/collectible/collection?city=&district=` | `sc-collection` (normal / district / empty) |
| GET | `/api/collectible/cities` | `sc-collection` city picker |
| GET | `/api/collectible/item/{itemId}` | `sc-item` (normal / hidden / limited / locked / locked-hidden) |
| POST | `/api/collectible/find/delete` | `sc-item` … → 删除找到记录 |
| POST | `/api/collectible/location-history/clear` | consent → 设置 → 位置记录 |

Uploads keep using `POST /api/common/uploadOSS` (model + thumbnail), then pass the returned `assetId`s.

## Tables (migration `chengyinhub-admin/sql/migration_20261219_collectible.sql`)

- `merchant_collectible_item`: one merchant item (name, story, rarity, limited window in UTC, hidden rule JSON + hint +
  merchant switch, shop IANA time zone, city/district, WGS-84 point + `coord_system` + radius, counter shop code,
  `model_asset_id` + format, `thumbnail_asset_id`, status, review reason, monotonic `collector_seq`, version,
  UTC timestamps). Unique `(merchant_id, request_id)` for idempotent create.
- `merchant_collectible_find`: one find (member, item, merchant, collector number, proof `GEOFENCE`/`SHOP_CODE`, UTC time,
  location only with consent). Unique `(member_id, item_id)` (one per member per item) and `(item_id, collector_no)`.
- `sys_config feature.flag.collectibles = 'false'`.

**Why new tables** (reuse searched first; note `member_collectible` is the existing FE-01 fragment/egg/badge ledger
`(member_id, coll_type, topic_id, ref_id, content)` — reusing it would need nullable merchant/number/proof/location
columns on a shared table and per-row privacy deletes inside another feature's ledger): `roam_stamp` is a player-made photo stamp keyed by member and geohash;
`member_badge` is `(member_id, badge_code, unlock_time)`; neither can hold a merchant-defined object with media,
review state, rarity rules, a shop point/radius and a counter code, nor a find with a collector number, a proof and a
deletable location. Folding finds into `member_badge` would mix merchant stats and privacy deletion into the badge
system. `app_media_asset` + `audit_task` are reused for all media and review; `mms_merchant` for shop name/address;
`IMerchantAccessService` for merchant scope; `GeoCoordinates` for GCJ-02/BD-09 → WGS-84.

## Flags

| Key | Default | Read by |
| --- | --- | --- |
| `feature.flag.collectibles` | `false` | `CollectibleFeatureGate` (both controllers + the media-review listener), `/api/config/features` → `data.collectibles` |

Off (or missing, or unreadable) = 404 `COLLECTIBLE_DISABLED`; no reads or writes on the new tables.

## Guardrails (how each is enforced)

- **Non-tradable**: no sell / transfer / gift endpoint or column; every item view has `tradable: false`; merchant stats
  have `sales: null`.
- **No paid or random draws**: hidden variants only on fixed rules (`TIME_OF_DAY`, `WEEKDAY`, `MERCHANT_SWITCH`); a
  rule with any other type (e.g. a probability) is rejected; unreadable rules fail closed.
- **No reward for sharing**: the reveal clip / share sheet has no server call.
- **Location history**: per-collect consent (`recordLocation`); without it the point is used once and not stored;
  per-find delete and clear-all endpoints.
- **No IDOR**: merchant writes filter `merchant_id` from the resolved context + version CAS; player deletes filter
  `member_id`; foreign items/finds answer 404.
- **Media**: only assets uploaded by the same account; model `MODEL3D` (`.usdz`/`.glb`), thumbnail `IMAGE`; rejected
  assets refused; models with AI provenance refused (no AI image-to-3D in v1); players only ever see items whose model
  and thumbnail are both `APPROVED`.
- **Promotions**: name/story/hint reject prices and promo words before the normal text moderation.
- **Region-neutral**: UTC instants + shop IANA zone; WGS-84 storage; openid never required.

## Tests (JUnit, run by CI)

- `CollectiblePolicyTest` — hidden rules in shop-local time (midnight wrap, LA vs Shanghai), weekday/switch rules,
  randomness rejected, limited windows, geofence + accuracy, shop codes, promo detection, week start.
- `CollectibleMerchantServiceTest` — resolved-merchant-only create, request-id replay, foreign/wrong-type/AI media,
  promo + moderation, active limit, every write 404s on another shop's item, submit → LIVE when media approved,
  stays REVIEW while held, stale version, review callback (flag off = no DB access; rejected media → REJECTED/takedown).
- `CollectiblePlayerServiceTest` — shop code / geofence proofs, consent controls stored location, far/wrong code/fuzzy
  fix rejected with no writes, repeat collect returns original, hidden variant secret until its condition, ended
  limited, delete/clear only own rows, collection silhouettes + district counts.
- `CollectibleEndpointGateTest` — flag fail-closed, 404 with no service calls when off, 401 without login, merchant
  permission before service, error envelope with `errorCode` + `data`.
- `CollectibleMigrationContractTest` — additive, idempotent, default-off flag, unique keys, UTC columns,
  `coord_system`, no semicolons in comments/literals.
- `NpcFeatureFlagsTest` — features key set now includes `collectibles` (default false).
- #412: `FileUploadUtilsSecurityTest` (USDZ + 8 negative controls), `AdvancedGameConfigValidatorTest`,
  `AppMediaReferenceGuardTest`.

Local: `ci/migration-layout-check.sh` and `ci/migration-safety-check.sh` pass. Java was not built locally (CI is the
runner).

## CI status

- #412: all required jobs green (backend tests, migration gates, fast gates, mini tests).
- #425: blocked by the architecture gate (`Fast gates`) with three `NEW_UNOWNED_BOUNDARY` findings — new controllers
  and a new mapper need a technical owner registered in the trusted verifier, which a candidate PR can't do
  (`POLICY_CHANGE`). Ready-to-apply registration + local proof (0 findings, 334 tests OK):
  `docs/delivery/cloud-1218-be-collectibles/architecture-owners-proposal.{md,diff}`. Needs root to land it on master and
  repin `.github/workflows/ci.yml`, then re-run #425.
- #425 other jobs on `f8d73b7d`: Backend tests (20,198 tests incl. the new ones), migration layout + safety gates,
  Funds MySQL IT, secret scan — all green. Fixed along the way: tables now declare `COLLATE=utf8mb4_general_ci`
  (collation contract), and a mapper comment no longer trips the Druid `FOR UPDATE OF` scan.
- The same gate caught a real bug: `member_collectible` already exists (FE-01 fragments/eggs/badges). The find table is
  now `merchant_collectible_find`; the migration's read-back assertion checks columns so a name clash would go red.

## Account deletion (added 2026-12-22, backend lead's review on #425)

- `AccountFootprintEraser` → `CollectibleAccountErasure` (depends only on `CollectibleMapper`; the eraser does not call
  the mapper directly because the storage owner allows only collectible classes to use it, and a direct dependency on
  the collectible services would pull media/member services into the deregistration graph).
- `merchant_collectible_find`: every row of the member is deleted (location included). Collector numbers are not
  reused because `collector_seq` only counts up; proven in `AccountFootprintErasureScenarios` (H2 + MySQL).
- `merchant_collectible_item`: the row stays with the shop unchanged — status, model and thumbnail included (backend
  lead's correction: an earlier commit paused items and cleared the two ids; reverted). `created_by_member_id` is now
  nullable and set to NULL.
- Files: with `model_asset_id` / `thumbnail_asset_id` under `[asset-id]`, the photo clean-up keeps both files
  (`STILL_USED`, rows stay `APPROVED`) while an item uses them. Signing still works after the uploader is gone:
  `AppMediaAssetService.approvedUrl` only needs the asset row to be `APPROVED` and its object key; it never looks up the
  uploader. Proven in `AccountMediaErasureScenarios.aShopCollectiblesModelAndThumbnailOutliveTheUploaderAndCanStillBeSigned`
  (H2 + MySQL; the OSS signer is the only stub).
- `media/file-address-columns.txt`: `model_asset_id`, `thumbnail_asset_id` under `[asset-id]`; `hidden_rule_json` under
  `[skip]` (validated rule JSON: type, minutes, weekdays only).
- `AccountDataInspector`: no change. `created_by_member_id` and `merchant_collectible_find.member_id` both end in
  `member_id`, so the inspector's default rule already checks them (the coverage test excludes such columns from
  `OTHER_COLUMNS`).

## Proposals that need the owner (not done)

1. **Upload size.** `spring.servlet.multipart.max-file-size = 10MB` (request 20MB) is the real cap today, and contract
   tests (`AudioUploadBoundaryContractTest`, `GlobalExceptionHandlerErrorMappingTest`) pin it. The native lane blocks at
   50 MB, so a 10–50 MB USDZ will fail with the existing "file too large" error. To allow 50 MB: raise the multipart
   limits, keep a 10 MB cap for non-model types inside `AppUploadService`, update those contract tests, and raise the
   gateway `client_max_body_size`. This is a global config change, so I left it.
2. **`.reality` files and `markerWidthCm` / `modelSizeCm`** (from the AR report): accept `.reality` the same way as
   USDZ (it's also a zip), validate the two numbers in `AdvancedGameConfigValidator` (3–300 / 1–800 cm) and pass them
   through in `AdvancedGameRuntimeServiceImpl` next to `modelUrl`. Small, but outside this lane's brief.
3. **Item-level human review.** v1 reviews the model in the existing media queue and the text by machine (+ promo
   rule). If the owner wants a person to read the story too (the prototype's rejection example is about prices in the
   story), the smallest step is a `COLLECTIBLE_ITEM` `audit_task` biz type wired into `AuditTaskServiceImpl` — a change
   in a 3,000-line shared service, so I didn't do it unasked.
4. **Admin takedown.** There is no admin endpoint to retire a merchant's item; today the media review can revoke the
   model (which takes the item down). An admin `retire` under `business:mediaReview:*` would be a small addition.

## Open questions (carried from the prototype + new)

1. Merchant price: free in v1? Nothing is charged.
2. Gifting: none implemented. If wanted, a one-way gift that doesn't count as "found" fits the non-tradable rule.
3. Hidden variants: fixed rules only. Free randomness was left out on purpose.
4. "In the shop" check: implemented as **either** the counter shop code **or** a GPS fix within the radius
   (accuracy ≤ 100 m). Is a code-only mode wanted for indoor malls?
5. Chains: one item per shop row (`mms_merchant.id`); a chain-wide item would need an item → many shops table.
6. Entry point: the collection is a standalone API; the client decides whether it is a deck in 收藏册 or a row on 我的.
7. Active limit: 6 non-retired items per shop (one signature item + variants, with headroom). Adjust?
8. Edits after going live: v1 requires retire + new item (keeps collectors' records honest). Allow text-only edits?
