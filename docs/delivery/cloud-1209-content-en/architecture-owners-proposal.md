# Architecture gate: ownership registration this PR needs (proposal, not applied)

The `Fast gates` job blocks this PR with three `NEW_UNOWNED_BOUNDARY` findings:

- `com.chengyinhub.business.mapper.ContentI18nMapper`
- `com.chengyinhub.business.service.IContentI18nService`
- `com.chengyinhub.business.service.impl.ContentI18nServiceImpl`

The gate reads `ci/architecture/owners.json` from the pinned, trusted verifier and rejects any candidate that edits it (`POLICY_CHANGE`). So this PR can't register its own classes. The registration has to land on master first as a separately reviewed change, then the pin moves in `.github/workflows/ci.yml`. That is how #78 registered the Christmas card code (`43a0d60b`, then pin `c7a3823a`).

`architecture-owners-proposal.diff` (apply from the repository root with `git apply`) adds:

| Owner | Members | Forbidden back-references |
| --- | --- | --- |
| `CI_CONTENT_I18N` (system) | `IContentI18nService`, `ContentI18nServiceImpl` | `ContentLangResponseAdvice`, `PlayNodeQueryApplication` |
| `CI_CONTENT_I18N_STORAGE` (system) | `ContentI18nMapper` | `ContentI18nServiceImpl` |

It adds these allowed directions, taken from the source imports:

- `C_PLAY_NODE_QUERY → CI_CONTENT_I18N` (`PlayNodeQueryApplication` localises node VOs)
- `CI_CONTENT_I18N → CI_CONTENT_I18N_STORAGE`

`ContentLangResponseAdvice` (`web/core/config`) and `ContentI18nResolver` / `ContentLang` (`common/i18n`) are outside the boundary scope roots, so they need no registration.

In the same change, `test_gate.MergedMasterBoundaryPolicyTest.test_exact_34_primary_roles_preserve_all_old_bindings_and_business_contracts` pins the two `CI_` owners and their two edges. It also excludes the `CI_` prefix from the comparison against owners that predate the baseline rebuild, the same way #78 handled `XC_`.

Checked locally on 2026-12-10, with the PR rebased on master `3d2aec10`:

- `gate.py source` with this policy committed on top of the PR head returns `PASS_WITH_REVIEW_ITEMS` with 0 blockers. The verifier's CI-context check was given a synthetic `pull_request` event to run it locally.
- `python3 -m unittest discover -s ci/architecture -p 'test_*.py'` passes all 334 tests with the policy and test change applied.

After the master change merges and the pin moves, rebase this PR. The PR itself does not need to change.
