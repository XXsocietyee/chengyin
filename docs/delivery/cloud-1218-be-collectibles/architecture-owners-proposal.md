# Architecture gate: ownership registration this PR needs (proposal, not applied)

The `Fast gates` job blocks #425 with three `NEW_UNOWNED_BOUNDARY` findings:

- `com.chengyinhub.web.controller.api.ApiCollectibleController`
- `com.chengyinhub.web.controller.api.ApiMerchantCollectibleController`
- `com.chengyinhub.business.mapper.CollectibleMapper`

The gate reads `ci/architecture/owners.json` from the pinned, trusted verifier and rejects any candidate that edits it
(`POLICY_CHANGE`), so this PR can't register its own classes. Same process as #78 / bf2c50fa: land the registration
on master as a separately reviewed change, then move the pin in `.github/workflows/ci.yml`.

`architecture-owners-proposal.diff` (apply from the repository root with `git apply`, against master `ce4fdadd`) adds:

| Owner | Module | Members | Forbidden back-references | Allowed consumers |
| --- | --- | --- | --- | --- |
| `BC_COLLECTIBLE_API` | admin | `ApiCollectibleController`, `ApiMerchantCollectibleController` | `ApiMerchantDeskController` | — |
| `BC_COLLECTIBLE_STORAGE` | system | `CollectibleMapper` | `CollectibleMerchantService`, `CollectiblePlayerService` | those two services + `CollectibleAccountErasure` (account deletion) |

No allowed directions are added: the services live in `business/collectible/`, which is outside the boundary scope
roots, so neither owner depends on another registered owner.

`test_gate.MergedMasterBoundaryPolicyTest` pins the two `BC_` owners, their modules, the single storage consumer
list and "no BC_ edges", and excludes the `BC_` prefix from the pre-rebuild owners comparison (as for `XC_`/`CI_`/`CR_`).

Checked locally on 2026-12-18:

- `gate.py source` on #425's head with this diff committed on top returns `PASS_WITH_REVIEW_ITEMS` with 0 findings
  (the CI-context check was given a synthetic `pull_request` event to run locally).
- `python3 -m unittest discover -s ci/architecture -p 'test_*.py'` on master + this diff: 334 tests OK.

After the registration merges and the pin moves, re-run #425's CI; the PR itself needs no change.

The same gate also found a real bug earlier: `member_collectible` already exists on master (FE-01 fragments / eggs /
badges), so the find table was renamed to `merchant_collectible_find` (commit on #425).

**2026-12-22 update:** #483 reverted the combined 12-18 registration (#439). When it is registered again, the storage
owner also needs `com.chengyinhub.business.collectible.CollectibleAccountErasure` as an allowed consumer (added to the
diff above). `AccountFootprintEraser` calls that class, not the mapper.
